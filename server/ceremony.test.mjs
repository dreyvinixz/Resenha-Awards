import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import test from 'node:test'
import { ceremonyMotion, newAnimation } from './live-characters.mjs'
import { ceremonyDraft } from '../src/live/show/cues.mjs'
import { createShowControl } from './show-control.mjs'
import { stageAccess } from './ceremony.mjs'
import { createBallotStore } from '../storage.js'
import { finalCategories } from '../src/finalBallot.js'
import { liftElapsed, liftMarks, liftOffset, liftRiseMs, ridingLift } from '../src/live/ceremony/lift.mjs'
import { awardCategories, awardMarks } from '../src/live/ceremony/catalog.mjs'
import { canTraverse, createSeats } from '../src/live/multiplayer/rules.mjs'
import { discordCookie, eventually, startServer, testDirector, testParticipant, testPresenter, trackedClient } from '../scripts/live/harness.mjs'

const director = { role: 'Director', key: 'director', name: 'Direção' }
const mark = m => [m.x, m.y, m.z]
const position = (id, role, location) => ({ id, role, name: id, socket: id, position: mark(location), seatId: null, moving: false })
function suite(lead = 0, officialResults = null) {
  let now = 1_300_000
  const host = position('host', 'Presenter', awardMarks.host)
  const winner = position('winner', 'Participant', awardMarks.winner)
  const presenter2 = position('second', 'Presenter', awardMarks.host)
  const identities = new Map([host, winner, presenter2].map(actor => [actor.id, actor]))
  const scheduled = []
  const show = createShowControl({ lead, officialResults, clock: () => now, actorById: id => identities.get(id),
    onProgram: () => {}, onScheduled: value => scheduled.push(value), onDesk: () => {} })
  const post = (op, data = {}, who = director) => show.command(who,
    { action: 'ceremony', op, revision: show.desk().revision, id: randomUUID(), ...data })
  const state = () => show.audience().program.ceremony
  const go = () => { assert.equal(post('advance'), null) }
  const setup = () => { assert.equal(post('start'), null); go(); go(); go() }
  return { show, host, winner, presenter2, post, state, setup, go, scheduled, changeClock: value => { now += value } }
}

test('runs all 15 finalist categories in order through manual TAKE, from reception to closing', () => {
  const c = suite()
  c.setup()
  assert.equal(c.state().phase, 'category')
  assert.equal(awardCategories.length, 15)
  const presented = []
  for (let i = 0; i < awardCategories.length; i++) {
    assert.equal(c.state().category, i)
    for (const phase of ['nominees', 'suspense', 'reveal', 'invitation', 'trophy', 'speech', 'return', 'intermission']) {
      c.go()
      assert.equal(c.state().phase, phase)
      if (phase === 'suspense') assert.equal(c.state().winner, null)
      if (phase === 'reveal') presented.push(awardCategories[i].nominees[c.state().winner.nominee].name)
    }
    c.go()
  }
  assert.equal(presented.length, 15)
  assert.equal(c.state().phase, 'closing')
  assert.equal(c.post('advance'), 'CEREMONY_STATE')
  assert.equal(c.post('finish'), null)
  assert.equal(c.state(), null)
})

test('ceremony phase takes start silently and allow operator-selected audio', () => {
  for (const mode of ['rehearsal', 'official']) {
    const c = suite(0, awardCategories.map(() => [0]))
    const program = () => c.show.audience().program
    const noPresetAudio = () => {
      for (const channel of ['music', 'sfx', 'ambience']) {
        assert.equal(program().media[channel].asset, null, channel)
        assert.equal(program().media[channel].playing, false, channel)
      }
      assert.equal(program().media.video.asset, c.state().phase === 'opening' ? 'silent' : null)
    }
    assert.equal(c.post('start', { mode }), null)
    noPresetAudio()
    const load = c.show.command(director, { action: 'media', op: 'load', channel: 'music', value: 'ceremonyOpening',
      revision: c.show.desk().revision, id: randomUUID() })
    assert.equal(load, null)
    assert.equal(program().media.music.asset, 'ceremonyOpening')
    assert.equal(program().media.music.playing, true)
    for (const phase of ['opening', 'entrance', 'category', 'nominees', 'suspense', 'reveal', 'invitation', 'trophy',
      'speech', 'return', 'intermission']) {
      c.go()
      assert.equal(c.state().phase, phase)
      noPresetAudio()
      if (phase === 'reveal') {
        assert.deepEqual(program().effects.map(effect => effect.kind), ['confetti', 'gold'])
        c.changeClock(3000)
        assert.equal(c.post('applause'), null)
        assert.equal(program().media.sfx.asset, 'applause')
      }
    }
  }
})

test('presenter entrance issues two rehearsal slots and resumes the same lift after a pause', () => {
  const c = suite()
  assert.equal(c.post('start'), null)
  assert.equal(c.post('presenter', { slot: 0, actorId: c.host.id }), null)
  c.go()
  c.go()
  const started = c.state().lift
  assert.deepEqual(started.slots, [{ id: c.host.id, avatar: 'presenter1' }, { id: null, avatar: 'presenter2' }])
  assert.equal(c.show.audience().program.camera.shot, 'stage')
  assert.equal(ridingLift(c.state(), c.host.id, started.at), 0)
  assert.equal(ridingLift(c.state(), c.winner.id, started.at), -1)
  assert.ok(liftOffset(0) < liftOffset(1500))
  assert.equal(liftOffset(liftRiseMs), 0)
  c.changeClock(1400)
  assert.equal(c.post('pause'), null)
  c.changeClock(5000)
  assert.equal(liftElapsed(started, c.state().pausedAt, started.at + 6400), 1400)
  assert.equal(c.post('resume'), null)
  assert.equal(c.state().lift.id, started.id)
  assert.equal(c.state().lift.at, started.at + 5000)
  assert.equal(c.post('repeat'), null)
  assert.notEqual(c.state().lift.id, started.id)
  c.go()
  assert.equal(c.state().lift, null)
})

test('edited previews apply only on TAKE and protect the official result screen', () => {
  const c = suite(0, awardCategories.map(() => [0]))
  const program = () => c.show.audience().program
  assert.equal(c.post('start', { mode: 'official' }), null)
  const opening = { ...ceremonyDraft('opening'), screen: 'text', copy: { title: 'Pronto para o show', subtitle: '' },
    tracks: {}, camera: 'dolly', light: 'nominees' }
  const before = program()
  assert.equal(c.post('advance', { scene: { phase: 'entrance', draft: opening, phaseScreen: false } }), 'BAD_SHOW')
  assert.equal(program(), before)
  assert.equal(c.post('advance', { scene: { phase: 'opening', draft: opening, phaseScreen: false } }), null)
  assert.equal(program().ceremony.phase, 'opening')
  assert.equal(program().slide, 'text')
  assert.equal(program().ceremonyArt, false)
  assert.deepEqual(program().screenCopy, opening.copy)
  assert.equal(program().camera.shot, 'dolly')
  assert.equal(program().cue.preset, 'nominees')
  for (let i = 0; i < 4; i++) c.go()
  assert.equal(c.state().phase, 'suspense')
  assert.equal(c.post('advance', { scene: { phase: 'reveal', draft: opening, phaseScreen: false } }), 'BAD_SHOW')
  assert.equal(c.state().winner, null)
  const reveal = { ...ceremonyDraft('reveal'), camera: 'screen', tracks: { music: 'ceremonyReveal' } }
  assert.equal(c.post('advance', { scene: { phase: 'reveal', draft: reveal, phaseScreen: true } }), null)
  assert.equal(c.state().winner.nominee, 0)
  assert.equal(program().ceremonyArt, true)
  assert.equal(program().camera.shot, 'screen')
  assert.equal(program().media.music.asset, 'ceremonyReveal')
})

test('the director can leave a rehearsal or switch to official without reaching the closing phase', () => {
  const c = suite(0, awardCategories.map(() => [0]))
  assert.equal(c.post('start'), null)
  assert.equal(c.post('phase', { phase: 'reveal' }), null)
  assert.ok(c.state().winner)
  assert.equal(c.post('pause'), null)
  assert.equal(c.post('finish', {}, c.winner), 'FORBIDDEN')
  assert.equal(c.post('finish'), null)
  const reception = c.show.audience().program
  assert.equal(reception.ceremony, null)
  assert.equal(reception.slide, 'logo')
  assert.deepEqual(reception.effects, [])
  assert.equal(reception.media.music.asset, null)
  assert.equal(c.post('start'), null)
  assert.equal(c.post('phase', { phase: 'reveal' }), null)
  assert.equal(c.post('start', { mode: 'official' }), null)
  assert.equal(c.state().mode, 'official')
  assert.equal(c.state().phase, 'reception')
  assert.equal(c.state().winner, null)
  assert.equal(c.post('finish'), 'CEREMONY_STATE')
})

test('official exit returns to reception and preserves the round through an intervening rehearsal', () => {
  const c = suite(0, [[1, 2]])
  assert.equal(c.post('start', { mode: 'official' }), null)
  assert.equal(c.post('phase', { phase: 'suspense' }), null)
  assert.equal(c.post('openpoll'), null)
  const { id } = c.state().poll
  assert.equal(c.show.voteTie('first', { id, nominee: 2 }), null)
  assert.equal(c.post('exitofficial', {}, c.winner), 'FORBIDDEN')
  assert.equal(c.post('exitofficial'), null)
  assert.equal(c.state(), null)
  assert.equal(c.show.audience().program.slide, 'logo')
  assert.equal(c.show.desk().officialSuspended, true)
  assert.equal(c.show.voteTie('second', { id, nominee: 2 }), 'POLL_CLOSED')
  assert.equal(c.post('start', { mode: 'official' }), 'OFFICIAL_SUSPENDED')

  assert.equal(c.post('start'), null)
  assert.equal(c.post('cast', { category: 0, nominee: 0, actorId: null }), null)
  assert.equal(c.post('restoreofficial'), null)
  assert.equal(c.show.desk().officialSuspended, false)
  assert.equal(c.state().mode, 'official')
  assert.equal(c.state().phase, 'suspense')
  assert.ok(c.state().pausedAt)
  assert.equal(c.state().poll.id, id)
  assert.equal(c.show.desk().ceremony.tie.total, 1)
  assert.equal(c.show.voteTie('second', { id, nominee: 2 }), 'POLL_CLOSED')

  c.changeClock(5000)
  assert.equal(c.post('resume'), null)
  assert.equal(c.show.voteTie('first', { id, nominee: 2 }), 'ALREADY_VOTED')
  assert.equal(c.show.voteTie('second', { id, nominee: 2 }), null)
  assert.equal(c.post('closepoll'), null)
  assert.equal(c.state().winner, null)
  c.go()
  assert.equal(c.state().winner.nominee, 2)
})

test('the public can walk onto the official stage while show privileges stay with their assigned roles', () => {
  const c = suite(0, awardCategories.map(() => [0]))
  assert.equal(c.post('start', { mode: 'official' }), null)
  assert.equal(c.state().publicStage, true)

  const canClimb = () => {
    const access = stageAccess(c.state(), c.winner)
    return canTraverse(0, -6.35, .84, createSeats(), access.canEnter, access.rehearsal)
  }
  assert.equal(canClimb(), true)
  assert.equal(stageAccess(c.state(), c.winner).privileged, false)
  assert.equal(c.post('publicstage', { enabled: false }, c.winner), 'FORBIDDEN')
  assert.equal(c.post('publicstage', { enabled: 'false' }), 'BAD_CEREMONY')
  assert.equal(c.post('publicstage', { enabled: false }), null)
  assert.equal(canClimb(), false)
  assert.equal(stageAccess(c.state(), director).canEnter, true)
  assert.equal(c.post('publicstage', { enabled: true }), null)
  assert.equal(canClimb(), true)
})

test('direct phase selection in official mode is limited to preparation', () => {
  const demo = suite()
  assert.equal(demo.post('start'), null)
  assert.equal(demo.post('phase', { phase: 'unknown' }), 'BAD_CEREMONY')
  assert.equal(demo.post('skip', { category: 6 }), 'BAD_CEREMONY')
  assert.equal(demo.post('phase', { phase: 'category' }), null)
  assert.equal(demo.post('skip', { category: 6 }), null)
  assert.equal(demo.post('phase', { phase: 'speech' }), null)
  assert.equal(demo.state().phase, 'speech')
  assert.equal(demo.state().category, 6)
  assert.ok(awardCategories[6].nominees[demo.state().winner.nominee])
  assert.equal(demo.post('phase', { phase: 'entrance' }), null)
  assert.ok(demo.state().lift)
  assert.equal(demo.state().winner, null)
  demo.go()
  assert.equal(demo.state().phase, 'category')
  assert.equal(demo.state().category, 6)
  assert.equal(demo.post('pause'), null)
  assert.equal(demo.post('phase', { phase: 'opening' }), 'CEREMONY_STATE')

  const official = suite(0, awardCategories.map(() => [0]))
  assert.equal(official.post('start', { mode: 'official' }), null)
  assert.equal(official.post('phase', { phase: 'reveal' }), 'BAD_CEREMONY')
  assert.equal(official.state().phase, 'reception')
  assert.equal(official.post('phase', { phase: 'nominees' }), null)
  assert.equal(official.state().phase, 'nominees')
  assert.equal(official.state().winner, null)
  assert.ok(official.show.desk().ceremony.selectable.includes('entrance'))
  assert.equal(official.post('phase', { phase: 'suspense' }), null)
  assert.equal(official.post('phase', { phase: 'trophy' }), 'BAD_CEREMONY')
  official.go()
  assert.equal(official.state().phase, 'reveal')
  assert.equal(official.post('phase', { phase: 'opening' }), 'BAD_CEREMONY')
  assert.deepEqual(official.show.desk().ceremony.selectable, ['invitation'])
})

test('private casting, stage rights, pause and restart protect the reveal and category flow', () => {
  const c = suite()
  c.setup()
  assert.equal(c.post('advance', {}, c.winner), 'FORBIDDEN')
  assert.equal(c.post('presenter', { slot: 0, actorId: c.winner.id }), 'BAD_CAST')
  assert.equal(c.post('presenter', { slot: 0, actorId: c.host.id }), null)
  assert.equal(c.post('cast', { category: 0, nominee: 2, actorId: c.winner.id }), null)
  assert.equal(c.state().winner, null)
  assert.equal(JSON.stringify(c.scheduled).includes('"actorId":"winner"'), false)
  assert.equal(c.show.desk().ceremony.cast.actorId, c.winner.id)
  assert.equal(stageAccess(c.state(), c.winner).privileged, false)
  assert.equal(canTraverse(0, -6.35, .84, createSeats(), false, true), false)
  assert.equal(canTraverse(0, -6.35, .84, createSeats(), true, true), true)
  c.go()
  assert.equal(c.post('cards', { card: 2, ms: 2199, order: [3, 1, 2, 0] }), null)
  assert.deepEqual(c.state().cardOrder, [3, 1, 2, 0])
  assert.equal(c.post('cards', { card: 2, ms: 2199, order: [3, 1, 2, 2] }), 'BAD_CEREMONY')
  const before = c.show.audience().program.screenAt
  assert.equal(c.post('pause'), null)
  assert.equal(c.post('advance'), 'CEREMONY_STATE')
  c.changeClock(8000)
  assert.equal(c.post('resume'), null)
  assert.equal(c.show.audience().program.screenAt, before + 8000)
  c.go(); c.go()
  assert.equal(c.state().winner.nominee, 2)
  assert.equal(c.show.audience().program.cue.preset, 'winner')
  assert.deepEqual(c.show.audience().program.effects.map(effect => effect.kind), ['confetti', 'gold'])
  assert.equal(c.post('repeat'), 'CEREMONY_STATE')
  assert.equal(c.show.respondToWinner(c.host, true), 'FORBIDDEN')
  assert.equal(c.show.respondToWinner(c.winner, false), null)
  assert.equal(stageAccess(c.state(), c.winner).privileged, false)
})

test('records one trophy handoff, validates positions, and recovers an unavailable presenter', () => {
  const c = suite()
  c.setup()
  c.post('presenter', { slot: 0, actorId: c.host.id })
  c.post('cast', { category: 0, nominee: 0, actorId: c.winner.id })
  c.go(); c.go(); c.go(); c.go()
  assert.equal(c.show.respondToWinner(c.winner, true), null)
  assert.equal(stageAccess(c.state(), c.winner).privileged, true)
  c.go()
  assert.equal(c.post('transfer'), 'CEREMONY_STATE')
  assert.equal(c.post('advance'), 'AWARD_PENDING')
  assert.equal(c.post('pickup'), null)
  assert.equal(c.post('pickup'), 'CEREMONY_STATE')
  c.host.socket = null
  assert.equal(c.post('transfer'), 'AWARD_POSITION')
  assert.equal(c.post('presenter', { slot: 0, actorId: c.presenter2.id }), null)
  assert.equal(c.state().trophy.status, 'stage')
  assert.equal(c.post('pickup'), null)
  c.winner.position[0] += 3
  assert.equal(c.post('transfer'), 'AWARD_POSITION')
  c.winner.position = mark(awardMarks.winner)
  assert.equal(c.post('transfer'), null)
  assert.equal(c.post('transfer'), 'CEREMONY_STATE')
  assert.equal(c.state().trophy.id, c.winner.id)
  assert.equal(c.state().trophy.from, c.presenter2.id)
  c.winner.animation = newAnimation(0)
  let clip
  ceremonyMotion(c.winner, c.state(), c.state().trophy.at, p => { clip = p.animation.clip })
  assert.equal(clip, 'TrophyReceive')
  c.go()
  assert.equal(c.post('gesture', { actorId: c.winner.id, clip: 'Speaking' }), null)
  c.go()
  assert.equal(stageAccess(c.state(), c.winner).privileged, false)
  c.go()
  assert.equal(c.state().trophy.status, 'stage')
})

test('supports offline winners, skipping a category, and nonhuman awards without synthetic participants', () => {
  const c = suite()
  c.setup()
  c.post('cast', { category: 0, nominee: 1, actorId: c.winner.id })
  c.winner.socket = null
  c.go(); c.go(); c.go()
  assert.equal(c.state().winner.invite, 'offline')
  assert.equal(c.show.respondToWinner(c.winner, true), 'FORBIDDEN')
  c.go(); c.go(); c.go()
  assert.equal(c.state().phase, 'speech')
  assert.equal(c.post('skip', { category: 8 }), null)
  assert.equal(c.post('cast', { category: 8, nominee: 0, actorId: c.winner.id }), 'BAD_CAST')
  c.go(); c.go(); c.go()
  assert.equal(c.state().winner.actorId, null)
  assert.equal(c.state().winner.invite, 'none')
})

test('official live tiebreaks keep results private and run another round when needed', () => {
  assert.equal(suite().post('start', { mode: 'official' }), 'NO_OFFICIAL_RESULT')
  const c = suite(0, [[1, 2, 3], []])
  assert.equal(c.post('start', { mode: 'official' }, c.winner), 'FORBIDDEN')
  assert.equal(c.post('start', { mode: 'official' }), null)
  for (let i = 0; i < 5; i++) c.go()
  assert.equal(c.state().phase, 'suspense')
  assert.equal(c.post('advance'), 'TIE_UNRESOLVED')
  assert.equal(c.post('openpoll', {}, c.winner), 'FORBIDDEN')
  assert.equal(c.post('cast', { category: 0, nominee: 2, actorId: null }), 'BAD_CAST')
  assert.equal(c.post('openpoll'), null)
  const first = c.state().poll
  assert.deepEqual(first.nominees, [1, 2, 3])
  assert.equal(c.post('advance'), 'TIE_OPEN')
  assert.equal(c.post('manualtie', { nominee: 2 }), 'TIE_OPEN')
  assert.equal(c.post('phase', { phase: 'nominees' }), 'TIE_OPEN')
  assert.deepEqual(c.show.desk().ceremony.selectable, ['reveal'])
  assert.equal(c.post('skip', { category: 1 }), 'TIE_OPEN')
  assert.equal(c.show.voteTie(null, { id: first.id, nominee: 2 }), 'DISCORD_REQUIRED')
  assert.equal(c.show.voteTie('a', { id: first.id, nominee: 0 }), 'BAD_CEREMONY')
  assert.equal(c.show.voteTie('a', { id: first.id, nominee: 1 }), null)
  assert.equal(c.show.voteTie('a', { id: first.id, nominee: 2 }), 'ALREADY_VOTED')
  assert.equal(c.show.tieVoted('a'), first.id)
  assert.equal(c.show.voteTie('b', { id: first.id, nominee: 2 }), null)
  assert.equal(c.show.desk().ceremony.tie.total, 2)
  assert.equal('votes' in c.state().poll, false)
  assert.equal(c.state().winner, null)
  assert.equal(c.post('closepoll'), null)
  assert.equal(c.post('advance'), 'TIE_UNRESOLVED')
  assert.deepEqual(c.show.desk().ceremony.manualCandidates, [1, 2])
  assert.equal(c.post('manualtie', { nominee: 3 }), 'BAD_CAST')
  assert.equal(c.post('openpoll'), null)
  const second = c.state().poll
  assert.deepEqual(second.nominees, [1, 2])
  assert.notEqual(second.id, first.id)
  assert.equal(c.show.voteTie('a', { id: first.id, nominee: 2 }), 'POLL_CLOSED')
  assert.equal(c.show.voteTie('a', { id: second.id, nominee: 2 }), null)
  assert.equal(c.post('closepoll'), null)
  assert.equal(c.state().poll, null)
  assert.equal(c.show.desk().ceremony.cast.nominee, 2)
  assert.equal(c.post('manualtie', { nominee: 1 }), 'BAD_CAST')
  assert.equal(c.state().winner, null)
  assert.equal(c.post('cast', { category: 0, nominee: 1, actorId: null }), 'BAD_CAST')
  c.go()
  assert.equal(c.state().winner.nominee, 2)
  assert.equal(c.post('skip', { category: 1 }), null)
  c.go(); c.go()
  assert.equal(c.post('advance'), 'NO_OFFICIAL_RESULT')
})

test('Director can resolve every tied category privately and proceed to the reveal', () => {
  const ties = new Map([
    ['Foid do Ano', ['Debora', 'Pati']],
    ['Resenhudo do Ano', ['Andrey', 'Digo', 'Giani']],
    ['GIFs do Ano', ['GIF 3', 'GIF 8']],
  ])
  const entries = awardCategories
    .filter(category => ties.has(category.name))
    .map(category => [category.index, category.nominees
      .filter(nominee => ties.get(category.name).includes(nominee.name))
      .map(nominee => nominee.entry)])
  assert.equal(entries.length, ties.size)
  const results = awardCategories.map((_, index) => new Map(entries).get(index) ?? [0])
  const c = suite(0, results)
  assert.equal(c.post('start', { mode: 'official' }), null)
  for (let i = 0; i < 3; i++) c.go()
  for (const [category, eligible] of entries) {
    assert.equal(eligible.length, ties.get(awardCategories[category].name).length)
    assert.equal(c.post('skip', { category }), null)
    assert.equal(c.post('manualtie', { nominee: eligible[0] }), 'BAD_CAST')
    c.go()
    c.go()
    const suspense = c.state()
    assert.equal(c.post('advance'), 'TIE_UNRESOLVED')
    assert.deepEqual(c.show.desk().ceremony.manualCandidates, eligible)
    assert.equal(c.post('manualtie', { nominee: eligible[0] }, c.winner), 'FORBIDDEN')
    assert.equal(c.post('manualtie', { nominee: -1 }), 'BAD_CAST')
    assert.equal(c.post('manualtie', { nominee: eligible[0] }), null)
    assert.equal(c.show.desk().ceremony.cast.nominee, eligible[0])
    assert.deepEqual(c.state(), suspense)
    assert.equal(c.post('openpoll'), 'BAD_CEREMONY')
    assert.equal(c.post('manualtie', { nominee: eligible[1] }), 'BAD_CAST')
    c.go()
    assert.equal(c.state().winner.nominee, eligible[0])
  }
})

test('Socket.IO reveals a seeded official ballot only after TAKE and restores Program on reconnect', async t => {
  const { base, close } = await startServer({ RESENHA_VOTING_CLOSED: 'true' }, async dataDir => {
    const store = await createBallotStore({ dataDir })
    try {
      const choices = Object.fromEntries(finalCategories.map(({ name, options }) => [name, options[1]]))
      await store.save({ id: 'fixture', voterHash: 'fixture', selections: JSON.stringify(choices), updatedAt: new Date().toISOString() })
    } finally { await store.close() }
  })
  t.after(close)
  const directorSocket = trackedClient(base, discordCookie(testDirector), { auth: { mode: 'control' } }).client
  const audience = trackedClient(base, discordCookie(testParticipant))
  const presenter = trackedClient(base, discordCookie(testPresenter))
  t.after(() => [directorSocket, audience.client, presenter.client].forEach(socket => socket.disconnect()))
  const a = await audience.connect()
  const h = await presenter.connect()
  let desk
  directorSocket.on('show:welcome', message => { desk = message.desk })
  directorSocket.on('show:desk', message => { desk = message })
  directorSocket.connect()
  await eventually(() => desk, 'director welcome missing')
  const post = async (op, data) => {
    const status = await directorSocket.timeout(2100).emitWithAck('show:command', {
      action: 'ceremony', op, ...data, id: randomUUID(), revision: desk.revision,
    })
    assert.equal(status.ok, true, status.code)
    await eventually(() => !desk.pending, 'program stayed pending')
    await wait(100)
  }
  assert.equal((await fetch(base + '/api/votacao', { method: 'POST' })).status, 423)
  assert.equal(desk.officialAvailable, true)
  await post('start', { mode: 'official' })
  await post('presenter', { slot: 0, actorId: h.self })
  await post('advance')
  await post('advance')
  assert.equal(desk.program.ceremony.lift.slots[0].id, h.self)
  assert.equal(desk.program.ceremony.lift.slots[1], null)
  await eventually(() => {
    const pose = audience.read.frame?.poses.find(p => p[0] === h.self)
    return pose && pose[1] === Math.round(liftMarks[0].x * 1000)
      && pose[2] === Math.round(liftMarks[0].y * 1000) && pose[3] === Math.round(liftMarks[0].z * 1000)
  }, 'presenter was not staged at the lift')
  await post('advance')
  await post('cast', { category: 0, nominee: 1, actorId: a.self })
  assert.equal(audience.read.presentation.ceremony?.winner, null)
  assert.deepEqual(desk.ceremony.eligible, [1])
  assert.equal('eligible' in audience.read.presentation.ceremony, false)
  await post('advance')
  await post('advance')
  const leaked = []
  audience.client.on('show:scheduled', candidate => { if (candidate.ceremony?.winner) leaked.push(candidate) })
  const start = Date.now()
  await post('advance')
  await eventually(() => audience.read.presentation.ceremony.phase === 'reveal', 'audience never received reveal')
  assert.equal(leaked.length, 0)
  assert.ok(audience.read.presentation.ceremony.winner.revealAt >= start + 400)
  assert.equal(audience.read.presentation.ceremony.winner.nominee, 1)
  directorSocket.disconnect()
  audience.client.io.engine.close()
  await eventually(() => presenter.read.roster.people.some(person => person.id === a.self && !person.connected), 'transport stayed open')
  const restored = await audience.connect()
  assert.equal(restored.self, a.self)
  assert.equal(restored.presentation.ceremony.winner.actorId, a.self)
  assert.equal((await audience.request('ceremony:answer', true)).ok, true)
  assert.equal(presenter.read.presentation.ceremony.phase, 'reveal')
  const late = trackedClient(base, discordCookie('123456789012345674'))
  t.after(() => late.client.disconnect())
  const snapshot = await late.connect()
  assert.equal(snapshot.presentation.ceremony.winner.invite, 'accepted')
  assert.equal((await late.request('ceremony:answer', true)).code, 'FORBIDDEN')
})
