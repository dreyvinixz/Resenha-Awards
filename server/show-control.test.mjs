import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { io } from 'socket.io-client'
import { cycleFadeMs, cyclePhaseMs, sampleStageCycle, stageCycle } from '../src/live/show/stage-cycle.mjs'
import { parseYouTubeId } from '../src/live/show/youtube.mjs'
import { createShowControl } from './show-control.mjs'
import { playbackCorrection, playbackDrift, mediaPosition } from '../src/live/show/timing.mjs'
import { liveSocketPath } from '../src/live/multiplayer/rules.mjs'
import { discordCookie, eventually, startServer, testDirector, testParticipant, testPresenter, trackedClient, walkTo } from '../scripts/live/harness.mjs'

test('transport computes pause, loop and late joins from the same timeline', () => {
  const source = { at: 10000, position: 2, playing: true, loop: false }
  assert.equal(mediaPosition(source, 9500, 12), 2)
  assert.equal(mediaPosition(source, 13000, 12), 5)
  assert.equal(mediaPosition(source, 30000, 12), 12)
  assert.equal(mediaPosition({ ...source, loop: true }, 25000, 12), 5)
  assert.equal(mediaPosition({ ...source, playing: false }, 134000, 12), 2)
  assert.ok(Math.abs(playbackDrift(0.01, 11.99, 12, true) - 0.02) < 0.001)
  assert.ok(playbackCorrection(0.13, true).rate > 1)
  assert.equal(playbackCorrection(-0.4, true).seek, true)
  assert.equal(playbackCorrection(0.01, false).seek, false)
})

function makeUnit(lead = 15, clock = Date.now) {
  const frames = []
  const plans = []
  const controller = createShowControl({ lead, clock, onProgram: state => frames.push(state), onScheduled: state => plans.push(state), onDesk: () => {} })
  const director = { key: 'test-director', name: 'Diretora', role: 'Director' }
  const post = (value, actor = director) => controller.command(actor, { id: randomUUID(), revision: controller.desk().revision, ...value })
  return { frames, plans, controller, post, director }
}

test('plays the four ceremony MP4s on the synchronized video channel', () => {
  const { controller, post } = makeUnit(0)
  for (const id of ['sherex', 'endgame', 'artificialProductions', 'bobEsponja']) {
    assert.equal(post({ action: 'media', channel: 'video', op: 'load', value: id }), null)
    const program = controller.audience().program
    assert.equal(program.slide, 'video')
    assert.equal(program.media.video.asset, id)
    assert.equal(program.media.video.at, program.screenAt)
    assert.equal(program.media.video.playing, true)
  }
})

test('queue changes leave Program intact and scheduled TAKE has immutable time and metadata', async () => {
  const { controller, frames, plans, post } = makeUnit(35)
  const initial = controller.desk().program
  assert.equal(post({ action: 'order', order: controller.desk().queue.toReversed() }), null)
  assert.equal(controller.desk().program, initial)
  assert.equal(plans.length, 0)
  assert.equal(post({ action: 'take', cueId: 'opening' }), null)
  assert.equal(controller.desk().program, initial)
  assert.equal(plans[0].startsAt - plans[0].issuedAt, 35)
  await eventually(() => frames.length === 1, 'TAKE não chegou')
  assert.equal(frames[0].scene.id, 'opening')
  assert.equal(frames[0].panorama.look, 'prism')
  assert.equal(frames[0].panorama.at, frames[0].startsAt)
  assert.equal(frames[0].panorama.previous.look, 'bronze')
  assert.equal(frames[0].media.video.asset, 'clip')
  assert.equal(frames[0].media.music.at, frames[0].startsAt)
  assert.ok(frames[0].eventId)
})

test('rejects unauthorized, duplicate, stale and non-catalog commands and aborts pending transforms resource-free', async () => {
  const { controller, post, director, frames } = makeUnit(140)
  const initial = controller.desk().program
  assert.equal(post({ action: 'take', cueId: 'opening' }, { ...director, role: 'Participant' }), 'FORBIDDEN')
  assert.equal(post({ action: 'media', channel: 'video', op: 'load', value: 'https://example.invalid/movie' }), 'BAD_SHOW')
  const identifier = randomUUID()
  assert.equal(post({ action: 'take', cueId: 'opening', id: identifier }), null)
  assert.equal(post({ action: 'take', cueId: 'opening', id: identifier }), 'DUPLICATE')
  assert.equal(post({ action: 'stop', revision: 0 }), 'STALE')
  assert.equal(post({ action: 'stop' }), null)
  await wait(180)
  assert.equal(frames.length, 1)
  assert.equal(frames[0].scene.id, initial.scene.id)
  assert.equal(frames[0].media.music.playing, false)
  assert.equal(frames[0].version, 2)
  assert.ok(controller.desk().audit.some(item => item.result === 'FORBIDDEN'))
})

test('takes a YouTube source live, rejects raw URLs and clears it when stopped', () => {
  const { controller, director, post } = makeUnit(0)
  const id = 'JwnIia1VOjw'
  assert.equal(parseYouTubeId('https://www.youtube.com/watch?v=' + id), id)
  assert.equal(parseYouTubeId('https://youtu.be/' + id), id)
  assert.equal(parseYouTubeId('https://www.youtube.com/live/' + id), id)
  assert.equal(parseYouTubeId('https://www.youtube.com/shorts/' + id), id)
  assert.equal(parseYouTubeId('https://www.youtube.com/shorts/' + id + '/extra'), undefined)
  assert.equal(parseYouTubeId('https://www.youtube.com.evil.invalid/watch?v=' + id), undefined)
  const draft = { screen: 'youtube', light: 'presentation', intensity: 1, speed: 1, camera: 'screen',
    tracks: { music: 'theme' }, transition: 'cut', transitionMs: 0, youtubeId: id }
  assert.equal(post({ action: 'take', cueId: 'opening', draft }, { ...director, role: 'Participant' }), 'FORBIDDEN')
  assert.equal(post({ action: 'take', cueId: 'opening', draft: { ...draft, youtubeId: 'https://youtu.be/' + id } }), 'BAD_SHOW')
  assert.equal(post({ action: 'take', cueId: 'opening', draft: { ...draft, panorama: 'url-arbitraria' } }), 'BAD_SHOW')
  assert.equal(post({ action: 'take', cueId: 'opening', draft: { ...draft, panorama: 'cobalt' } }), null)
  assert.equal(controller.audience().program.youtubeId, id)
  assert.equal(controller.audience().program.panorama.look, 'cobalt')
  assert.equal(controller.audience().program.media.music.asset, null)
  assert.equal(post({ action: 'stop' }), null)
  assert.equal(controller.audience().program.youtubeId, null)
  assert.equal(controller.audience().program.slide, 'logo')
})

test('offers an external live preview while retaining the rehearsal phase', () => {
  const { post, controller } = makeUnit(0)
  assert.equal(post({ action: 'ceremony', op: 'start' }), null)
  const before = controller.audience().program
  assert.equal(post({ action: 'youtube', youtubeId: 'JwnIia1VOjw' }), null)
  const live = controller.audience().program
  assert.equal(live.youtubeId, 'JwnIia1VOjw')
  assert.deepEqual(live.ceremony, before.ceremony)
  assert.deepEqual(live.media, before.media)
  assert.equal(post({ action: 'youtube', youtubeId: null }), null)
  assert.equal(controller.audience().program.slide, before.slide)
  assert.deepEqual(controller.audience().program.ceremony, before.ceremony)
})

test('adjusts only the live lighting while a ceremony and its media are running', () => {
  const { controller, director, post } = makeUnit(0)
  assert.equal(post({ action: 'ceremony', op: 'start' }), null)
  assert.equal(post({ action: 'ceremony', op: 'advance' }), null)
  const before = controller.audience().program
  const lighting = { action: 'lighting', preset: 'winner', intensity: 1.15, speed: .65, transitionMs: 900 }
  assert.equal(post(lighting, { ...director, role: 'Participant' }), 'FORBIDDEN')
  assert.equal(post({ ...lighting, speed: 2 }), 'BAD_SHOW')
  assert.equal(post(lighting), null)
  const after = controller.audience().program
  assert.equal(after.cue.preset, 'winner')
  assert.equal(after.intensity, 1.15)
  assert.equal(after.speed, .65)
  assert.deepEqual(after.lightTransition, { type: 'dissolve', ms: 900 })
  assert.equal(after.previous, before.cue)
  for (const field of ['scene', 'ceremony', 'slide', 'screenAt', 'screenTransition', 'panorama', 'media', 'effects', 'camera', 'youtubeId']) {
    assert.equal(after[field], before[field], field)
  }
})

test('cycles existing stage looks with a shared clock and dissolves at wraparound', () => {
  const start = 10000
  const first = sampleStageCycle(start, start - 20)
  assert.equal(first.current, stageCycle[0])
  assert.equal(first.previous, null)
  for (let i = 1; i <= stageCycle.length; i++) {
    const onset = start + i * cyclePhaseMs
    const fade = sampleStageCycle(start, onset + cycleFadeMs / 2)
    assert.equal(fade.startedAt, onset)
    assert.equal(fade.current, stageCycle[i % stageCycle.length])
    assert.equal(fade.previous, stageCycle[i - 1])
    assert.equal(fade.blend, 0.5)
    assert.equal(sampleStageCycle(start, onset + cycleFadeMs).blend, 1)
  }
})

test('authorizes the live cycle and keeps media and camera running until a fixed preset or TAKE', () => {
  let now = 10000
  const { controller, director, post } = makeUnit(0, () => now)
  const lighting = { action: 'lighting', preset: 'cycle', intensity: 1, speed: 1, transitionMs: 900 }
  assert.equal(post({ action: 'take', cueId: 'opening' }), null)
  const before = controller.audience().program
  assert.equal(post(lighting, { ...director, role: 'Participant' }), 'FORBIDDEN')
  assert.equal(post({ ...lighting, preset: 'unknown' }), 'BAD_SHOW')
  assert.equal(post(lighting), null)
  const running = controller.audience().program
  assert.deepEqual(running.lightCycle, { at: now })
  for (const field of ['scene', 'slide', 'screenAt', 'panorama', 'media', 'camera', 'effects']) {
    assert.equal(running[field], before[field], field)
  }
  now += cyclePhaseMs * 2 + cycleFadeMs
  assert.equal(post({ ...lighting, preset: 'presentation' }), null)
  const fixed = controller.audience().program
  assert.equal(fixed.lightCycle, null)
  assert.equal(fixed.panorama.look, before.panorama.look)
  assert.equal(fixed.panorama.previous.look, stageCycle[2].look)
  assert.equal(post(lighting), null)
  now += cyclePhaseMs * 3 + cycleFadeMs
  assert.equal(post({ action: 'take', cueId: 'suspense' }), null)
  const take = controller.audience().program
  assert.equal(take.lightCycle, null)
  assert.equal(take.panorama.previous.look, stageCycle[3].look)
})

test('resumes a lighting cycle at the same phase after a ceremony pause', () => {
  let now = 10000
  const { controller, post } = makeUnit(0, () => now)
  assert.equal(post({ action: 'ceremony', op: 'start' }), null)
  assert.equal(post({ action: 'lighting', preset: 'cycle', intensity: 1, speed: 1, transitionMs: 500 }), null)
  now += cyclePhaseMs * 2 + 600
  assert.equal(post({ action: 'ceremony', op: 'pause' }), null)
  const paused = controller.audience().program
  const frozen = sampleStageCycle(paused.lightCycle.at, paused.ceremony.pausedAt)
  const pauseMs = cyclePhaseMs * 4
  now += pauseMs
  assert.equal(post({ action: 'ceremony', op: 'resume' }), null)
  const resumed = controller.audience().program
  const current = sampleStageCycle(resumed.lightCycle.at, now)
  assert.equal(current.current, frozen.current)
  assert.equal(current.blend, frozen.blend)
  assert.equal(resumed.motionAt, paused.motionAt + pauseMs)
})

test('schedules the frontal travelling for Director using the Program clock', async () => {
  const { controller, frames, post, director } = makeUnit(35)
  const command = { action: 'camera', shot: 'dolly', transitionMs: 800 }
  assert.equal(post(command, { ...director, role: 'Participant' }), 'FORBIDDEN')
  assert.equal(post(command), null)
  assert.equal(controller.desk().program.camera.shot, 'overview')
  await eventually(() => frames.length === 1, 'Frontal travelling did not go live')
  const { camera, startsAt } = frames[0]
  assert.equal(camera.shot, 'dolly')
  assert.equal(camera.startedAt, startsAt)
  assert.equal(camera.previous.shot, 'overview')
  assert.deepEqual(camera.transition, { type: 'dissolve', ms: 800 })
})

test('live camera and effects stay available while the ceremony is paused', () => {
  let now = 10000
  const { controller, post } = makeUnit(0, () => now)
  assert.equal(post({ action: 'ceremony', op: 'start' }), null)
  now += 1000
  assert.equal(post({ action: 'ceremony', op: 'pause' }), null)
  const pausedAt = now
  now += 1500
  assert.equal(post({ action: 'youtube', youtubeId: 'JwnIia1VOjw' }), null)
  assert.equal(controller.audience().program.camera.shot, 'screen')
  assert.equal(post({ action: 'camera', shot: 'dolly', transitionMs: 900 }), null)
  const startedAt = now
  assert.equal(controller.audience().program.camera.shot, 'dolly')
  assert.equal(controller.audience().program.youtubeId, 'JwnIia1VOjw')
  now += 2000
  assert.equal(post({ action: 'effect', kind: 'confetti', duration: 6500 }), null)
  const live = controller.audience().program
  assert.equal(live.ceremony.pausedAt, pausedAt)
  assert.equal(live.effects[0].at, now)
  assert.equal(live.effects[0].until, now + 6500)
  assert.ok(controller.desk().audit.some(item => item.action === 'Efeito · Confetes'))
  assert.equal(post({ action: 'ceremony', op: 'resume' }), null)
  assert.equal(controller.audience().program.camera.startedAt, startedAt)
})

test('sets channel fades separately and validates staged text', async () => {
  const { controller, post, frames } = makeUnit(0)
  assert.equal(post({ action: 'take', cueId: 'suspense' }), null)
  assert.equal(post({ action: 'media', channel: 'music', op: 'fade', value: 1250 }), null)
  assert.equal(post({ action: 'media', channel: 'music', op: 'volume', value: 0.3 }), null)
  assert.equal(frames.at(-1).media.music.fadeMs, 1250)
  assert.equal(frames.at(-1).media.ambience.fadeMs, 1050)
  const draft = {
    screen: 'text', light: 'reception', intensity: 1, speed: 1, camera: 'overview',
    tracks: {}, transition: 'cut', transitionMs: 0,
    copy: { title: 'Cena de teste', subtitle: 'Conteúdo fictício' },
  }
  assert.equal(post({ action: 'take', cueId: 'suspense', draft }), null)
  assert.deepEqual(controller.desk().program.screenCopy, draft.copy)
  draft.copy.title = 'A'.repeat(66)
  assert.equal(post({ action: 'take', cueId: 'suspense', draft }), 'BAD_SHOW')
})

test('auto uses the demo queue and survives without a director connection', async () => {
  const now = Date.now()
  let elapsed = 0
  const frames = []
  const control = createShowControl({ lead: 0, clock: () => now + elapsed,
    onProgram: program => frames.push(program), onScheduled: () => {}, onDesk: () => {} })
  const who = { key: 'demo', name: 'Diretor de teste', role: 'Director' }
  const post = request => control.command(who, { id: randomUUID(), revision: control.desk().revision, ...request })
  assert.equal(post({ action: 'take', cueId: 'reception' }), null)
  elapsed = 7500
  assert.equal(post({ action: 'auto', enabled: true }), null)
  await eventually(() => frames.some(program => program.scene.id === 'opening'), 'O modo sequencial não avançou')
  assert.equal(post({ action: 'auto', enabled: false }), null)
})

test('real Socket.IO control keeps audience capacity, authenticates Director and restores media to late and reconnecting viewers', { timeout: 16000 }, async t => {
  const server = await startServer({ RESENHA_LIVE_CAPACITY: '2' })
  const sockets = []
  t.after(async () => { sockets.forEach(socket => socket.disconnect()); await server.close() })
  const cookies = {
    participant: discordCookie(testParticipant),
    presenter: discordCookie(testPresenter),
    director: discordCookie(testDirector),
  }
  const openControl = cookie => {
    const c = io(server.base, { path: liveSocketPath, transports: ['websocket'], forceNew: true,
      reconnection: false, autoConnect: false, auth: { mode: 'control', role: 'Director' }, extraHeaders: { Cookie: cookie } })
    sockets.push(c)
    return c
  }
  for (const url of ['/api/live/control-access', '/live/controle/', '/live/%63ontrole/index.html']) {
    const response = await fetch(server.base + url, { headers: { Cookie: cookies.participant } })
    assert.equal(response.status, 403)
  }
  const access = await fetch(server.base + '/api/live/control-access', { headers: { Cookie: cookies.director } })
  assert.equal(access.status, 200)
  const refused = openControl(cookies.presenter)
  const error = once(refused, 'connect_error')
  refused.connect()
  assert.equal((await error)[0].data.code, 'FORBIDDEN')
  function audience(cookie) {
    const client = trackedClient(server.base, cookie)
    sockets.push(client.client)
    return client
  }
  const viewer = audience(cookies.participant)
  await viewer.connect()
  const director = openControl(cookies.director)
  let revision = -1
  director.on('show:welcome', value => { revision = value.desk.revision })
  director.on('show:desk', value => { revision = value.revision })
  const welcome = once(director, 'show:welcome')
  director.connect()
  assert.equal((await welcome)[0].roster.people.length, 1)
  const call = params => director.timeout(2100).emitWithAck('show:command', { id: randomUUID(), revision, ...params })
  await wait(110)
  const scheduled = once(viewer.client, 'show:scheduled')
  assert.deepEqual(await call({ action: 'take', cueId: 'opening' }), { ok: true })
  const [pending] = await scheduled
  assert.equal(viewer.read.presentation.version, 0)
  assert.equal(pending.cue.preset, 'music')
  await eventually(() => viewer.read.presentation.version === 1, 'Program não foi confirmado')
  const presenter = audience(cookies.presenter)
  await presenter.connect()
  assert.equal(presenter.read.welcome.roster.people.length, 2)
  assert.equal(presenter.read.presentation.media.video.at, pending.startsAt)
  assert.equal(presenter.read.presentation.media.video.playing, true)
  assert.equal((await viewer.request('show:command', { action: 'stop' })).code, 'FORBIDDEN')
  assert.equal((await presenter.client.timeout(1600).emitWithAck('show:request')).code, 'FORBIDDEN')
  await wait(100)
  assert.equal((await call({ action: 'media', channel: 'video', op: 'seek', value: 3 })).ok, true)
  await eventually(() => presenter.read.presentation.media.video.position === 3, 'Busca não chegou')
  await wait(115)
  assert.equal((await call({ action: 'media', channel: 'video', op: 'pause' })).ok, true)
  await eventually(() => presenter.read.presentation.media.video.playing === false, 'Pausa não chegou')
  const held = presenter.read.presentation.media.video
  director.disconnect()
  viewer.client.io.engine.close()
  const reconnect = audience(cookies.participant)
  await reconnect.connect()
  assert.deepEqual(reconnect.read.presentation.media.video, held)
})

test('Presenter can submit next from a stage mark and only the desk can approve', { timeout: 19000 }, async t => {
  const server = await startServer()
  const presenter = trackedClient(server.base, discordCookie(testPresenter))
  const director = io(server.base, {
    path: liveSocketPath, transports: ['websocket'], autoConnect: false, auth: { mode: 'control' },
    extraHeaders: { Cookie: discordCookie(testDirector) },
  })
  t.after(async () => { presenter.client.disconnect(); director.disconnect(); await server.close() })
  await presenter.connect()
  const hello = once(director, 'show:welcome')
  director.connect()
  await hello
  await walkTo(presenter, 0, -2)
  await walkTo(presenter, 0, -10.4)
  await walkTo(presenter, 6.17, -10.4)
  const request = once(director, 'show:desk')
  assert.equal((await presenter.client.timeout(1600).emitWithAck('show:request')).ok, true)
  const [desk] = await request
  assert.equal(desk.requests.length, 1)
  assert.equal(presenter.read.presentation.version, 0)
  assert.equal((await director.timeout(2000).emitWithAck('show:command', {
    action: 'approve', requestId: desk.requests[0].id, id: randomUUID(), revision: desk.revision,
  })).ok, true)
  await eventually(() => presenter.read.presentation.scene.id === 'opening', 'Avanço aprovado não chegou')
})
