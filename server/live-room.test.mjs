import assert from 'node:assert/strict'
import test from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { audienceAvatars } from '../src/live/characters/catalog.mjs'
import { discordCookie, eventually, guest, startServer, testDirector, testParticipant, testPresenter, trackedClient, walkTo } from '../scripts/live/harness.mjs'

async function setup(t, options) {
  const server = await startServer(options)
  const clients = []
  t.after(async () => {
    clients.forEach(item => item.client.disconnect())
    await server.close()
  })
  return {
    ...server,
    async make(cookie, extra) {
      const client = trackedClient(server.base, cookie === undefined ? await guest(server.base) : cookie, extra)
      clients.push(client)
      return client
    },
  }
}

test('authenticates signed Discord sessions and keeps guests disabled in production', async t => {
  const { make, base } = await setup(t, { NODE_ENV: 'production' })
  const denied = await fetch(base + '/api/live/guest', { method: 'POST' })
  assert.equal(denied.status, 403)
  for (const target of ['/live/', '/votacao/', '/indicacoes/', '/other/']) {
    const redirect = await fetch(base + '/api/auth/discord?returnTo=' + encodeURIComponent(target), { redirect: 'manual' })
    assert.equal(redirect.status, 302)
    const location = new URL(redirect.headers.get('location'))
    assert.equal(location.host, 'discord.com')
    const oauth = redirect.headers.get('set-cookie').split(';')[0].split('=')[1]
    const state = JSON.parse(Buffer.from(oauth.split('.')[0], 'base64url').toString('utf8'))
    assert.equal(state.state, location.searchParams.get('state'))
    assert.equal(state.destination, target === '/other/' ? '/indicacoes/' : target)
  }
  for (const cookie of ['', 'resenha_voting_code=abcdefghijabcdefghijabcd',
    discordCookie(testDirector, 'Expirado', Date.now() - 1), discordCookie(testDirector).replace(/.$/, 'q')]) {
    const client = await make(cookie)
    await assert.rejects(client.connect(), error => error.data?.code === 'AUTH_REQUIRED' && error.data.localGuest === false)
  }
  const director = await make(discordCookie(testDirector, '  Direção  '))
  const presenter = await make(discordCookie(testPresenter, 'Apresentação'))
  const participant = await make(discordCookie(testParticipant, 'Equipe'), { auth: { role: 'Director', id: testDirector } })
  assert.equal((await director.connect()).role, 'Director')
  assert.equal((await presenter.connect()).role, 'Presenter')
  assert.equal((await participant.connect()).role, 'Participant')
  assert.equal(participant.read.roster.people[0].name, 'Direção')
  assert.ok(!JSON.stringify(participant.read.welcome).includes(testDirector))
  const wrongOrigin = await make(discordCookie(testDirector), { extraHeaders: { Origin: 'http://example.invalid' } })
  await assert.rejects(wrongOrigin.connect())
})

test('shares versioned cues, authority, capacity and fresh snapshots', async t => {
  const { make } = await setup(t, { RESENHA_LIVE_CAPACITY: '3' })
  const director = await make()
  const participant = await make()
  const late = await make()
  const overflow = await make()
  assert.equal((await director.connect()).role, 'Director')
  await participant.connect()
  assert.deepEqual(await participant.request('room:show', { key: 'slide', value: 'category' }), { ok: false, code: 'FORBIDDEN' })
  const cue = await director.request('room:show', { key: 'preset', value: 'nominees' })
  assert.equal(cue.ok, true)
  await eventually(() => participant.read.presentation.version === 1, 'Preset não chegou ao participante')
  await wait(85)
  assert.equal((await director.request('room:show', { key: 'speed', value: 90 })).code, 'BAD_SHOW')
  await wait(85)
  assert.equal((await director.request('room:show', { key: 'slide', value: 'category' })).ok, true)
  const snapshot = await late.connect()
  assert.equal(snapshot.presentation.version, 2)
  assert.equal(snapshot.presentation.cue.preset, 'nominees')
  assert.ok(Math.abs(snapshot.presentation.cue.startedAt - Date.now()) < 2000)
  assert.equal(snapshot.presentation.slide, 'category')
  assert.equal(snapshot.roster.people.length, 3)
  await assert.rejects(overflow.connect(), error => error.data?.code === 'ROOM_FULL')
  late.client.disconnect()
  await eventually(() => participant.read.roster.people.length === 2, 'Saída voluntária não liberou vaga')
  await overflow.connect()
})

test('applies bounded movement, rejects out-of-order messages and stops on stale input', async t => {
  const { make } = await setup(t)
  const first = await make()
  const second = await make()
  await first.connect()
  await second.connect()
  const initial = first.selfPose()
  assert.equal((await first.request('room:seat', { action: 'sit', id: 'B-5' })).code, 'TOO_FAR')
  assert.equal((await second.request('room:seat', { action: 'sit', id: 'D-5' })).code, 'OCCUPIED')
  first.client.emit('room:input', [50, 999, 0, 0])
  first.client.emit('room:input', [51, 1, 0, 200])
  first.client.emit('room:input', { position: [500, 1, 500] })
  await wait(160)
  assert.deepEqual(first.selfPose(), initial)
  first.client.emit('room:input', [6, 1, 0, 0])
  first.client.emit('room:input', [5, -1, 0, 0])
  await eventually(() => first.selfPose()[6] === 6, 'Comando válido não foi processado')
  await wait(470)
  const moved = first.selfPose()
  assert.ok(moved[3] < initial[3] - 100 && moved[3] >= initial[3] - 1250, [moved, initial])
  assert.equal(moved[5], 0)
  assert.deepEqual(second.read.frame.poses.find(p => p[0] === initial[0]), moved)
})

test('broadcasts a single jump timestamp and clears it on landing without moving the ground position', async t => {
  const { make } = await setup(t)
  const actor = await make()
  const observer = await make()
  const { self } = await actor.connect()
  await observer.connect()
  const floor = actor.selfPose()[2]
  const seen = () => observer.read.frame.poses.find(pose => pose[0] === self)
  actor.client.emit('room:jump')
  const airborne = await eventually(() => seen()?.[7] && seen(), 'Observador não recebeu o pulo')
  actor.client.emit('room:jump')
  await wait(120)
  assert.equal(seen()[7], airborne[7])
  assert.equal(seen()[2], floor)
  await eventually(() => seen()?.[7] === undefined, 'Pulo não encerrou')
})

test('reserves seats atomically across requests and restores or releases after interruption', { timeout: 20000 }, async t => {
  const { make, base } = await setup(t)
  const firstCookie = await guest(base)
  const secondCookie = await guest(base)
  const first = await make(firstCookie)
  const second = await make(secondCookie)
  await first.connect()
  await second.connect()
  await Promise.all([first, second].map(async item => {
    await walkTo(item, 0, 11.3)
    await walkTo(item, 0, 2.09)
    await walkTo(item, 1.94, 2.09)
  }))
  const results = await Promise.all([first, second].map(item => item.request('room:seat', { action: 'sit', id: 'B-5' })))
  assert.equal(results.filter(item => item.ok).length, 1)
  assert.equal(results.find(item => !item.ok).code, 'OCCUPIED')
  const index = results[0].ok ? 0 : 1
  const owner = [first, second][index]
  const observer = [second, first][index]
  const cookie = [firstCookie, secondCookie][index]
  const id = owner.read.welcome.self
  await eventually(() => observer.read.roster.people.some(p => p.id === id && p.seatId === 'B-5'), 'Assento não sincronizado')
  owner.client.emit('room:jump')
  await wait(110)
  assert.equal(observer.read.frame.poses.find(p => p[0] === id)[7], undefined)
  owner.client.io.engine.close()
  await eventually(() => observer.read.roster.people.some(p => p.id === id && !p.connected && p.seatId === 'B-5'), 'Reserva temporária desapareceu')
  const restored = await make(cookie)
  const snapshot = await restored.connect()
  assert.equal(snapshot.self, id)
  assert.equal(snapshot.roster.people.find(p => p.id === id).seatId, 'B-5')
  assert.equal((await restored.request('room:seat', { action: 'stand' })).ok, true)
  await eventually(() => observer.read.roster.occupied === 0, 'Levantar não liberou o assento')
  await wait(210)
  assert.equal((await observer.request('room:seat', { action: 'sit', id: 'B-5' })).ok, true)
  const watcher = await make()
  await watcher.connect()
  observer.client.io.engine.close()
  await eventually(() => watcher.read.roster.occupied === 0 && watcher.read.roster.people.length === 2, 'Reserva não expirou', 3500)
})

test('public spectators receive the startup broadcast and cannot gain crew access locally in production', async t => {
  const startupVideo = 'JwnIia1VOjw'
  const { make, base } = await setup(t, {
    NODE_ENV: 'production', RESENHA_LIVE_LOCAL_DIRECTOR: 'true', RESENHA_LIVE_STARTUP_YOUTUBE_ID: startupVideo,
  })
  assert.equal((await fetch(base + '/api/live/audience', {
    method: 'POST', headers: { Origin: 'https://example.invalid' },
  })).status, 403)
  const admission = await fetch(base + '/api/live/audience', { method: 'POST' })
  assert.equal(admission.status, 200)
  const cookieHeader = admission.headers.get('set-cookie')
  assert.match(cookieHeader, /HttpOnly; SameSite=Strict/)
  assert.match(cookieHeader, /Secure/)
  const cookie = cookieHeader.split(';')[0]
  const attendee = await make(cookie, { auth: { role: 'Director' } })
  const initial = await attendee.connect()
  assert.equal(initial.role, 'Participant')
  assert.equal(initial.canRename, true)
  assert.equal(initial.presentation.slide, 'youtube')
  assert.equal(initial.presentation.youtubeId, startupVideo)
  assert.match(initial.roster.people[0].name, /^Visitante /)
  const member = await make(discordCookie(testDirector, 'Conta do Discord'), { auth: { nickname: 'Direção na plateia' } })
  const authenticated = await member.connect()
  assert.equal(authenticated.role, 'Director')
  assert.equal(authenticated.canRename, true)
  assert.equal(authenticated.roster.people.find(person => person.id === authenticated.self).name, 'Direção na plateia')
  assert.equal((await member.request('room:nickname', 'Direção ao vivo')).ok, true)
  await eventually(() => attendee.read.roster.people.some(person =>
    person.id === authenticated.self && person.name === 'Direção ao vivo' && person.role === 'Director'))
  assert.equal((await attendee.request('room:nickname', '<b>Nome</b>')).code, 'BAD_NICKNAME')
  assert.equal((await attendee.request('room:nickname', 'x'.repeat(25))).code, 'BAD_NICKNAME')
  assert.equal((await attendee.request('room:nickname', '  João  da Silva  ')).ok, true)
  await eventually(() => member.read.roster.people.some(person => person.id === initial.self && person.name === 'João da Silva'))
  const initialAvatar = initial.roster.people[0].avatar
  assert.ok(audienceAvatars.includes(initialAvatar))
  assert.deepEqual(initial.available, audienceAvatars)
  const outfit = audienceAvatars.find(id => id !== initialAvatar)
  assert.equal((await attendee.request('room:character', 'presenter1')).code, 'BAD_CHARACTER')
  assert.equal((await attendee.request('room:character', outfit)).ok, true)
  assert.equal((await attendee.request('room:show', { key: 'slide', value: 'opening' })).code, 'FORBIDDEN')
  const tampered = await make(cookie.replace(/.$/, c => c === '0' ? '1' : '0'))
  await assert.rejects(tampered.connect(), error => error.data?.code === 'AUTH_REQUIRED')
  const admissionAgain = await fetch(base + '/api/live/audience', { method: 'POST', headers: { Cookie: cookie } })
  assert.equal(admissionAgain.headers.has('set-cookie'), false)
  const restricted = await fetch(base + '/live/controle/', { headers: { Cookie: cookie } })
  assert.equal(restricted.status, 403)
  assert.doesNotMatch(await restricted.text(), /Entrar como diretor local/)
  await assert.rejects((await make(cookie, { auth: { mode: 'control', role: 'Director' } })).connect(), error => error.data?.code === 'FORBIDDEN')
  assert.equal((await fetch(base + '/api/live/local-director', { method: 'POST', headers: { Cookie: cookie } })).status, 403)
  attendee.client.io.engine.close()
  const returning = await make(cookie)
  const restored = await returning.connect()
  assert.equal(restored.self, initial.self)
  assert.equal(restored.presentation.youtubeId, startupVideo)
  assert.equal(restored.roster.people.find(person => person.id === restored.self).avatar, outfit)
  assert.equal(restored.roster.people.find(person => person.id === restored.self).name, 'João da Silva')
})

test('local Director uses an explicit loopback login after spectators are already online', async t => {
  const { make, base } = await setup(t, {
    RESENHA_LIVE_LOCAL_DIRECTOR: 'true',
    RESENHA_LIVE_LOCAL_GUESTS: 'false',
    RESENHA_LIVE_GUEST_DIRECTOR_FIRST: 'false',
  })
  const ticket = await fetch(base + '/api/live/audience', { method: 'POST' })
  const audienceCookie = ticket.headers.get('set-cookie').split(';')[0]
  const attendee = await make(audienceCookie)
  assert.equal((await attendee.connect()).role, 'Participant')
  const denied = await fetch(base + '/live/controle/', { headers: { Cookie: audienceCookie } })
  assert.equal(denied.status, 403)
  assert.match(await denied.text(), /Entrar como diretor local/)
  assert.equal((await fetch(base + '/api/live/local-director', {
    method: 'POST', headers: { Origin: 'http://example.invalid' },
  })).status, 403)
  const login = await fetch(base + '/api/live/local-director', {
    method: 'POST', redirect: 'manual', headers: { Origin: base, Cookie: audienceCookie },
  })
  assert.equal(login.status, 303)
  assert.equal(login.headers.get('location'), '/live/controle/')
  const localCookie = login.headers.get('set-cookie').split(';')[0]
  const movedCookie = audienceCookie.replace('resenha_live_audience=', 'resenha_live_local_director=')
  assert.equal((await fetch(base + '/api/live/control-access', { headers: { Cookie: movedCookie } })).status, 403)
  const authorized = await fetch(base + '/api/live/control-access', { headers: { Cookie: audienceCookie + '; ' + localCookie } })
  assert.equal(authorized.status, 200)
  assert.equal((await (await make(audienceCookie + '; ' + localCookie)).connect()).role, 'Director')
})
