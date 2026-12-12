import { createHash, createHmac } from 'node:crypto'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { io } from 'socket.io-client'
import { liveSocketPath } from '../../src/live/multiplayer/rules.mjs'

const fixtureSecret = 'resenha-live02-test-signing-secret'
export const testDirector = '123456789012345670'
export const testPresenter = '123456789012345671'
export const testParticipant = '123456789012345672'

export function discordCookie(id, name = 'Participante de teste', expiration = Date.now() + 60000) {
  const payload = Buffer.from(JSON.stringify({ id, name, exp: expiration })).toString('base64url')
  const key = createHash('sha256').update(fixtureSecret).digest()
  const mac = createHmac('sha256', key).update(payload).digest('base64url')
  return `resenha_session=${payload}.${mac}`
}

export async function startServer(options = {}, seed = async () => {}) {
  const temporaryRoot = await realpath(tmpdir())
  const directory = await mkdtemp(join(temporaryRoot, 'resenha-live02-'))
  const removeFixture = async () => {
    if (directory.startsWith(join(temporaryRoot, 'resenha-live02-')) && directory.startsWith(temporaryRoot + sep)) {
      await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    }
  }
  try { await seed(directory) } catch (error) { await removeFixture(); throw error }
  const child = fork(new URL('../../server.js', import.meta.url), [], {
    cwd: new URL('../../', import.meta.url),
    execArgv: ['--import', new URL('./metrics-preload.mjs', import.meta.url).href],
    env: { ...process.env, NODE_ENV: 'development', HOST: '127.0.0.1', PORT: '0', RENDER: '', DATABASE_URL: '',
      DISCORD_CLIENT_SECRET: fixtureSecret, DISCORD_CLIENT_ID: '123456789012345679',
      DISCORD_GUILD_ID: '123456789012345680', DISCORD_REDIRECT_URI: 'http://localhost:5173/api/auth/discord/callback',
      RESENHA_DATA_DIR: directory, RESENHA_VOTING_CLOSED: 'false', RESENHA_LIVE_OFFICIAL_LEADERS: '',
      RESENHA_LIVE_LOCAL_GUESTS: 'true', RESENHA_LIVE_GUEST_DIRECTOR_FIRST: 'true',
      RESENHA_LIVE_CAPACITY: '32', RESENHA_LIVE_HZ: '20', RESENHA_LIVE_GRACE_MS: '1500',
      RESENHA_LIVE_DIRECTORS: testDirector, RESENHA_LIVE_PRESENTERS: testPresenter, ...options },
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  })
  let failures = ''
  child.stderr.setEncoding('utf8').on('data', data => { failures = (failures + data).slice(-2000) })
  const close = async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit')
      child.kill()
      await exited
    }
    await removeFixture()
  }
  try {
    const base = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`Servidor de teste demorou: ${failures}`)), 7000)
      child.once('error', error => { clearTimeout(timeout); reject(error) })
      child.once('exit', code => { clearTimeout(timeout); reject(new Error(`Servidor de teste terminou (${code}): ${failures}`)) })
      child.stdout.setEncoding('utf8').on('data', chunk => {
        const match = /Resenha Awards: (http:\/\/127\.0\.0\.1:\d+)/.exec(chunk)
        if (match) { clearTimeout(timeout); resolve(match[1]) }
      })
    })
    let measureId = 0
    const measure = () => new Promise((resolve, reject) => {
      const id = ++measureId
      const listener = result => {
        if (result?.type !== 'measure' || result.id !== id) return
        clearTimeout(timeout)
        child.off('message', listener)
        resolve(result)
      }
      const timeout = setTimeout(() => { child.off('message', listener); reject(new Error('Métrica IPC indisponível')) }, 1500)
      child.on('message', listener)
      child.send({ type: 'measure', id })
    })
    return { base, close, measure }
  } catch (error) {
    await close()
    throw error
  }
}

export async function guest(base) {
  const response = await fetch(base + '/api/live/guest', { method: 'POST' })
  if (!response.ok) throw new Error(`Convidado local indisponível (${response.status})`)
  return response.headers.get('set-cookie').split(';')[0]
}

export function trackedClient(base, cookie, extra = {}) {
  const client = io(base, {
    path: liveSocketPath, transports: ['websocket'], autoConnect: false, reconnection: false,
    forceNew: true, timeout: 2500, ...extra,
    extraHeaders: { ...(cookie ? { Cookie: cookie } : {}), ...extra.extraHeaders },
  })
  const read = { welcome: null, roster: null, frame: null, presentation: null, seq: 0 }
  const network = { received: 0, sent: 0, receivedBytes: 0, sentBytes: 0 }
  const bytes = packet => Buffer.byteLength(typeof packet.data === 'string' ? packet.data : '') + 1
  client.io.on('open', () => {
    const engine = client.io.engine
    engine.on('packet', packet => { network.received++; network.receivedBytes += bytes(packet) })
    engine.on('packetCreate', packet => { network.sent++; network.sentBytes += bytes(packet) })
  })
  client.on('room:welcome', welcome => Object.assign(read, {
    welcome, roster: welcome.roster, frame: welcome.frame, presentation: welcome.presentation, seq: 0,
  }))
  client.on('room:state', roster => { read.roster = roster })
  client.on('room:show', presentation => { read.presentation = presentation })
  client.on('room:frame', frame => { read.frame = frame })
  client.on('room:pose', frame => { read.frame = frame })
  const connect = () => new Promise((resolve, reject) => {
    const fail = error => { client.off('room:welcome', welcome); clearTimeout(timeout); reject(error) }
    const welcome = value => { client.off('connect_error', fail); clearTimeout(timeout); resolve(value) }
    const timeout = setTimeout(() => { client.off('connect_error', fail); client.off('room:welcome', welcome); reject(new Error('Snapshot inicial ausente')) }, 4000)
    client.once('room:welcome', welcome)
    client.once('connect_error', fail)
    client.connect()
  })
  const input = (forward, strafe, yaw) => client.volatile.emit('room:input', [++read.seq, forward, strafe, yaw])
  const selfPose = () => read.frame?.poses.find(pose => pose[0] === read.welcome?.self)
  const request = (event, payload) => client.timeout(2000).emitWithAck(event, payload)
  const rtt = async () => {
    const start = performance.now()
    await client.timeout(1500).emitWithAck('room:clock')
    return performance.now() - start
  }
  return { client, read, network, connect, input, selfPose, request, rtt }
}

export async function eventually(ready, description, max = 3500) {
  const deadline = Date.now() + max
  do {
    const value = ready()
    if (value) return value
    await wait(25)
  } while (Date.now() < deadline)
  throw new Error(description)
}

export async function walkTo(client, x, z) {
  const deadline = Date.now() + 6500
  while (Date.now() < deadline) {
    const pose = client.selfPose()
    if (pose) {
      const dx = x - pose[1] / 1000
      const dz = z - pose[3] / 1000
      const yaw = Math.atan2(-dx, -dz)
      if (Math.hypot(dx, dz) <= 0.085) {
        client.input(0, 0, 0)
        return
      }
      client.input(1, 0, yaw)
    }
    await wait(45)
  }
  throw new Error(`Não chegou a ${x}, ${z}: ${client.selfPose()}`)
}
