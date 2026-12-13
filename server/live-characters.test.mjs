import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { audienceAvatars, clips, characters, isPresenterAvatar } from '../src/live/characters/catalog.mjs'
import { characterAccess } from './live-characters.mjs'
import { discordCookie, eventually, startServer, testDirector, testParticipant, testPresenter, trackedClient, walkTo } from '../scripts/live/harness.mjs'

test('all pilot and LOD GLBs include the compatible skin and authored clips', async () => {
  for (const def of Object.values(characters)) {
    for (const url of [def.model, def.lod.model]) {
      const bytes = await readFile(new URL('..' + url, import.meta.url))
      assert.equal(bytes.toString('ascii', 0, 4), 'glTF')
      assert.equal(bytes.readUInt32LE(8), bytes.length)
      const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
      assert.deepEqual(gltf.animations.map(a => a.name).sort(), Object.keys(clips).sort())
      assert.ok(gltf.skins[0].joints.length >= 15)
      assert.equal(gltf.nodes.some(n => n.name === def.rig.grip), true)
      const attributes = gltf.meshes[0].primitives[0].attributes
      assert.ok(attributes.WEIGHTS_0 >= 0)
      const gripNode = gltf.nodes.findIndex(n => n.name === def.rig.grip)
      const gripJoint = gltf.skins[0].joints.indexOf(gripNode)
      const joints = gltf.bufferViews[gltf.accessors[attributes.JOINTS_0].bufferView]
      const start = 28 + bytes.readUInt32LE(12) + joints.byteOffset
      assert.equal(bytes.subarray(start, start + joints.byteLength).includes(gripJoint), isPresenterAvatar(def.id))
      assert.ok(gltf.animations.every(a => a.channels.every(ch => ch.target.path !== 'translation' || ch.target.node === 0)))
    }
  }
})

test('character bindings derive from the signed identity and simulator access is per request', () => {
  const access = characterAccess({ RESENHA_LIVE_CHARACTER_BINDINGS: testPresenter + '=thigas,invalid=jota,' + testParticipant + '=missing' }, true)
  assert.deepEqual(access({ key: 'discord:' + testPresenter }, false), { assigned: 'thigas', available: audienceAvatars })
  const unbound = { key: 'discord:' + testParticipant }
  assert.ok(audienceAvatars.includes(access(unbound, false).assigned))
  assert.deepEqual(access(unbound, false).available, audienceAvatars)
  assert.deepEqual(access(unbound, true).available, [...audienceAvatars, 'visitor'])
})

test('two Presenters receive exclusive microphone avatars and retain them on reconnect', async t => {
  const secondPresenter = '123456789012345674'
  const { base, close } = await startServer({
    RESENHA_LIVE_PRESENTERS: testPresenter + ',' + secondPresenter,
    RESENHA_LIVE_LOCAL_CHARACTERS: 'true',
  })
  t.after(close)
  const first = trackedClient(base, discordCookie(testPresenter))
  const second = trackedClient(base, discordCookie(secondPresenter))
  const audience = trackedClient(base, discordCookie(testParticipant))
  t.after(() => [first, second, audience].forEach(actor => actor.client.disconnect()))
  const a = await first.connect()
  const b = await second.connect()
  const visitor = await audience.connect()
  const avatar = (state, id) => state.roster.people.find(person => person.id === id)?.avatar
  assert.equal(avatar(a, a.self), 'presenter1')
  assert.equal(avatar(b, b.self), 'presenter2')
  assert.equal(visitor.available.includes('presenter1'), false)
  assert.equal((await audience.request('room:character', 'presenter1')).code, 'BAD_CHARACTER')
  assert.equal((await first.request('room:character', 'presenter2')).code, 'CHARACTER_TAKEN')
  first.client.io.engine.close()
  await eventually(() => second.read.roster.people.some(p => p.id === a.self && !p.connected), 'first presenter did not disconnect')
  const restored = await first.connect()
  assert.equal(restored.self, a.self)
  assert.equal(avatar(restored, a.self), 'presenter1')
})

test('a configured presenter alias keeps one identity, outfit and ceremony slot', async t => {
  const primary = '123456789012345674'
  const alias = '123456789012345675'
  const { base, close } = await startServer({
    RESENHA_LIVE_PRESENTERS: testPresenter + ',' + primary,
    RESENHA_LIVE_PRESENTER_ALIASES: alias + '=' + primary + ',' + testParticipant + '=' + testDirector,
    RESENHA_LIVE_PRESENTER_CAST: testPresenter + ',' + primary,
    RESENHA_LIVE_CHARACTER_BINDINGS: testPresenter + '=presenter1,' + primary + '=presenter2',
  })
  t.after(close)
  const main = trackedClient(base, discordCookie(primary))
  const first = trackedClient(base, discordCookie(testPresenter))
  const alternative = trackedClient(base, discordCookie(alias))
  const audience = trackedClient(base, discordCookie(testParticipant))
  const director = trackedClient(base, discordCookie(testDirector), { auth: { mode: 'control' } }).client
  t.after(() => { [main, first, alternative, audience].forEach(actor => actor.client.disconnect()); director.disconnect() })
  const b = await main.connect()
  const a = await first.connect()
  const alternate = await alternative.connect()
  assert.equal(b.role, 'Presenter')
  assert.equal(alternate.role, 'Presenter')
  assert.equal(alternate.self, b.self)
  assert.equal(alternate.roster.people.filter(person => person.role === 'Presenter').length, 2)
  assert.equal(alternate.roster.people.find(person => person.id === a.self).avatar, 'presenter1')
  assert.equal(alternate.roster.people.find(person => person.id === b.self).avatar, 'presenter2')
  assert.equal((await audience.connect()).role, 'Participant')
  await eventually(() => !main.client.connected, 'main session stayed open after alias took over')

  let desk
  director.on('show:welcome', message => { desk = message.desk })
  director.on('show:desk', message => { desk = message })
  director.connect()
  await eventually(() => desk, 'director welcome missing')
  const result = await director.timeout(2000).emitWithAck('show:command', {
    id: randomUUID(), revision: desk.revision, action: 'ceremony', op: 'start',
  })
  assert.equal(result.ok, true, result.code)
  await eventually(() => desk.program.ceremony, 'ceremony did not start')
  assert.deepEqual(desk.program.ceremony.presenters, [a.self, b.self])
})

test('real actors synchronize authoritative selection, seated reactions, late join, reconnect and stage gestures', async t => {
  const { base, close } = await startServer({ RESENHA_LIVE_LOCAL_CHARACTERS: 'true', RESENHA_LIVE_CHARACTER_BINDINGS: testPresenter + '=thigas' })
  t.after(close)
  const participantCookie = discordCookie(testParticipant)
  const participant = trackedClient(base, participantCookie)
  const presenter = trackedClient(base, discordCookie(testPresenter))
  const other = trackedClient(base, discordCookie('123456789012345676'))
  const actors = [participant, presenter, other]
  t.after(() => actors.forEach(actor => actor.client.disconnect()))
  const first = await participant.connect()
  const cast = await presenter.connect()
  assert.equal(cast.roster.people.find(p => p.id === cast.self).avatar, 'thigas')
  assert.equal((await participant.request('room:character', 'other')).code, 'BAD_CHARACTER')
  assert.equal((await participant.request('room:character', 'jota')).ok, true)
  assert.equal((await participant.request('room:speak', true)).code, 'FORBIDDEN')
  assert.equal((await presenter.request('room:speak', true)).code, 'STAGE_REQUIRED')
  await walkTo(participant, 0, 2.09)
  await walkTo(participant, 1.94, 2.09)
  const heard = new Map()
  presenter.client.on('room:animation', (id, value) => heard.set(id, value))
  assert.equal((await participant.request('room:seat', { action: 'sit', id: 'B-5' })).ok, true)
  await eventually(() => heard.get(first.self)?.clip === 'SeatedIdle', 'chair animation lacked confirmed transition')
  assert.equal((await participant.request('room:react', 'clap')).ok, true)
  await eventually(() => heard.get(first.self)?.clip === 'SeatedClap', 'reaction did not reach observer')
  assert.equal((await participant.request('room:react', 'wave')).code, 'TOO_FAST')
  const late = await other.connect()
  assert.equal(late.animations.find(([id]) => id === first.self)[1].clip, 'SeatedClap')
  assert.equal(late.roster.people.find(p => p.id === first.self).seatId, 'B-5')
  participant.client.io.engine.close()
  await eventually(() => presenter.read.roster.people.some(p => p.id === first.self && !p.connected), 'transport did not close')
  const restored = trackedClient(base, participantCookie)
  actors.push(restored)
  const recovered = await restored.connect()
  assert.equal(recovered.self, first.self)
  assert.equal(recovered.roster.people.find(p => p.id === first.self).avatar, 'jota')
  assert.equal(recovered.animations.find(([id]) => id === first.self)[1].clip, 'SeatedClap')
  assert.equal((await restored.request('room:seat', { action: 'stand' })).ok, true)
  await eventually(() => heard.get(first.self)?.clip === 'StandUp' || heard.get(first.self)?.clip === 'Idle', 'stand animation missing')
  await eventually(() => presenter.read.roster.people.some(p => p.id === first.self && p.seatId === null), 'seat release did not reach observer')
  await walkTo(presenter, 0, 11.3)
  await walkTo(presenter, 0, 0)
  await walkTo(presenter, 0, -10.35)
  await walkTo(presenter, -6.15, -10.35)
  await new Promise(resolve => setTimeout(resolve, 420))
  other.client.on('room:animation', (id, value) => heard.set(id, value))
  assert.equal((await presenter.request('room:speak', true)).ok, true)
  await eventually(() => heard.get(cast.self)?.clip === 'Speaking', 'stage gesture did not synchronize')
  assert.equal((await presenter.request('room:speak', false)).ok, true)
})
