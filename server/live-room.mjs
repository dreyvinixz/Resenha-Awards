import { Server } from 'socket.io'
import { randomBytes } from 'node:crypto'
import { liftMarks, liftYaw, ridingLift } from '../src/live/ceremony/lift.mjs'
import { stageAccess } from './ceremony.mjs'
import { createShowControl } from './show-control.mjs'
import { ceremonyMotion, characterAccess, newAnimation, react, speak, updateAnimation } from './live-characters.mjs'
import { clips, isCharacter, isPresenterAvatar } from '../src/live/characters/catalog.mjs'
import { createLiveTickets } from './live-tickets.mjs'
import { nearMark } from '../src/live/show/catalog.mjs'
import { createSeats, hasBackgroundSpectator, jumpDuration, liveSocketPath, move, scheduleTicks, seatReach, wrapAngle } from '../src/live/multiplayer/rules.mjs'

const channel = 'auditorium'
const controlChannel = 'show-control'
const defaultGraceMs = 12000
const localHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])
const localAddress = address => localHosts.has(address) || address === '::ffff:127.0.0.1'
const idList = value => new Set((value || '').split(',').map(id => id.trim()).filter(id => /^\d{17,20}$/.test(id)))
const integer = (value, fallback, low, high) => {
  const number = Number(value || fallback)
  return Number.isInteger(number) && number >= low && number <= high ? number : fallback
}
const currentOrigin = req => {
  const origin = req.headers.origin
  if (!origin) return true
  try {
    const url = new URL(origin)
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.host === req.headers.host
  } catch { return false }
}
const localRequest = req => {
  try {
    return localAddress(req.socket.remoteAddress) && localHosts.has(new URL(`http://${req.headers.host}`).hostname) && currentOrigin(req)
  } catch { return false }
}
const safeName = name => Array.from(String(name ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim()).slice(0, 28).join('') || 'Participante'
function visitorNickname(value) {
  if (typeof value !== 'string' || value.length > 64) return null
  const name = value.normalize('NFC').trim().replace(/ +/g, ' ')
  return name.length <= 24 && /^[\p{L}\p{N}][\p{L}\p{N}\p{M} _.-]*$/u.test(name) ? name : null
}
const axis = value => Number.isFinite(value) && Math.abs(value) <= 1
const q = value => Math.round(value * 1000)
const reply = (ack, code) => { if (typeof ack === 'function') ack(code ? { ok: false, code } : { ok: true }) }

/** Attaches the room transport to the application's existing HTTP server. */
export function attachLiveRoom(http, { session, host, env = process.env, officialResults = null }) {
  const capacity = integer(env.RESENHA_LIVE_CAPACITY, 32, 1, 128)
  const hz = integer(env.RESENHA_LIVE_HZ, 20, 5, 40)
  const graceMs = integer(env.RESENHA_LIVE_GRACE_MS, defaultGraceMs, 500, 60000)
  const localMode = env.NODE_ENV !== 'production' && !env.RENDER && localHosts.has(host)
  const guestsEnabled = localMode && env.RESENHA_LIVE_LOCAL_GUESTS === 'true'
  const canLocalDirect = req => localMode && env.RESENHA_LIVE_LOCAL_DIRECTOR === 'true' && localRequest(req)
  const tickets = createLiveTickets(env.NODE_ENV === 'production' || Boolean(env.RENDER))
  const access = characterAccess(env, localMode && env.RESENHA_LIVE_LOCAL_CHARACTERS === 'true')
  const directorGuest = guestsEnabled && env.RESENHA_LIVE_GUEST_DIRECTOR_FIRST === 'true'
  const directors = idList(env.RESENHA_LIVE_DIRECTORS)
  const presenters = idList(env.RESENHA_LIVE_PRESENTERS)
  const aliases = new Map()
  for (const pair of (env.RESENHA_LIVE_PRESENTER_ALIASES || '').split(',')) {
    const [alias, primary, extra] = pair.trim().split('=')
    if (extra === undefined && /^\d{17,20}$/.test(alias) && alias !== primary
      && !directors.has(alias) && !directors.has(primary) && !presenters.has(alias) && presenters.has(primary)) {
      aliases.set(alias, primary)
    }
  }
  const [castA, castB] = (env.RESENHA_LIVE_PRESENTER_CAST || '').split(',').map(id => id.trim())
  const guests = new Map()
  const participants = new Map()
  const seats = createSeats()
  const seatById = new Map(seats.map(seat => [seat.id, seat]))
  let nextId = 1
  let nextGuest = 1
  let tick = 0
  let stateVersion = 0
  let stopTick
  const stagedLifts = new Map()
  const io = new Server(http, {
    path: liveSocketPath, serveClient: false, transports: ['websocket'],
    pingInterval: 10000, pingTimeout: 5000, connectTimeout: 8000, maxHttpBufferSize: 2048,
    allowRequest: (req, callback) => callback(null, currentOrigin(req)),
  })

  const show = createShowControl({
    officialResults,
    presenterCast: () => [castA, castB === castA ? undefined : castB].map(id => {
      const person = presenters.has(id) && participants.get('discord:' + id)
      return person?.role === 'Presenter' && person.socket ? person.id : null
    }),
    startupYouTubeId: env.RESENHA_LIVE_STARTUP_YOUTUBE_ID,
    actorById: id => typeof id === 'string' ? Array.from(participants.values()).find(person => person.id === id) : undefined,
    onProgram: (program, preload) => {
      const lift = program.ceremony?.lift
      const mode = program.ceremony?.mode
      if (lift && lift.id !== stagedLifts.get(mode)) {
        stagedLifts.set(mode, lift.id)
        let staged = false
        lift.slots.forEach((slot, index) => {
          const p = slot?.id && Array.from(participants.values()).find(person => person.id === slot.id)
          if (!p || p.role !== 'Presenter') return
          release(p)
          const mark = liftMarks[index]
          p.position = [mark.x, mark.y, mark.z]
          p.yaw = liftYaw
          p.jumpAt = 0
          p.animation = newAnimation(lift.at, 'Idle')
          publishAnimation(p)
          staged = true
        })
        if (staged) broadcastRoster()
      }
      io.to(channel).emit('room:show', program)
      io.to(channel).emit('show:preload', preload)
    },
    onScheduled: state => io.to(channel).emit('show:scheduled', state),
    onDesk: state => io.to(controlChannel).emit('show:desk', state),
  })

  function guestFromRequest(req) {
    if (!guestsEnabled || !localRequest(req)) return null
    const match = /(?:^|;\s*)resenha_live_guest=([A-Za-z0-9_-]{32})(?:;|$)/.exec(req.headers.cookie || '')
    const guest = match && guests.get(match[1])
    return guest && guest.exp > Date.now() ? guest : null
  }

  function identity(req) {
    const member = session(req)
    if (member && /^\d{17,20}$/.test(member.id) && Number.isFinite(member.exp)) {
      const primary = aliases.get(member.id) ?? member.id
      const role = directors.has(member.id) ? 'Director' : presenters.has(primary) ? 'Presenter' : 'Participant'
      if (role !== 'Participant') return { key: `discord:${primary}`, name: safeName(member.name), exp: member.exp, role }
      const local = canLocalDirect(req) ? tickets.read(req, 'director') : null
      return local ?? { key: `discord:${member.id}`, name: safeName(member.name), exp: member.exp, role }
    }
    const local = canLocalDirect(req) ? tickets.read(req, 'director') : null
    return local ?? guestFromRequest(req) ?? tickets.read(req, 'audience')
  }

  function audienceTicket(req, res) {
    if (!currentOrigin(req)) return false
    if (!identity(req)) tickets.issue(req, res, 'audience')
    return true
  }

  function localDirectorTicket(req, res) {
    if (!canLocalDirect(req)) return false
    tickets.issue(req, res, 'director')
    return true
  }

  function guestTicket(req, res) {
    if (!guestsEnabled || !localRequest(req)) return { status: 403, body: { ok: false } }
    if (guestFromRequest(req) || session(req)) return { status: 200, body: { ok: true } }
    for (const [token, guest] of guests) if (guest.exp <= Date.now()) guests.delete(token)
    if (guests.size >= 512) return { status: 429, body: { ok: false } }
    const token = randomBytes(24).toString('base64url')
    const index = nextGuest++
    const age = 6 * 60 * 60
    guests.set(token, { key: `guest:${index}`, name: `Convidado ${index}`,
      role: directorGuest && index === 1 ? 'Director' : 'Participant', exp: Date.now() + age * 1000 })
    res.appendHeader('Set-Cookie', `resenha_live_guest=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}`)
    return { status: 200, body: { ok: true } }
  }

  function roster() {
    const people = Array.from(participants.values(), p => ({
      id: p.id, name: p.name, role: p.role, avatar: p.avatar, connected: Boolean(p.socket), seatId: p.seatId,
    }))
    return { version: stateVersion, capacity, people, occupied: people.filter(p => p.seatId).length }
  }

  function frame(now) {
    return { tick, at: now, poses: Array.from(participants.values(), p => {
      const pose = [p.id, ...p.position.map(q), q(p.yaw), p.seatId ? 2 : p.moving ? 1 : 0, p.processed]
      if (isJumping(p, now)) pose.push(p.jumpAt)
      return pose
    }) }
  }

  const isJumping = (person, now) => now < person.jumpAt + jumpDuration
  const inTrophyHandoff = (rehearsal, person, now) => rehearsal?.trophy.status === 'winner'
    && (rehearsal.trophy.id === person.id || rehearsal.trophy.from === person.id) && now - rehearsal.trophy.at < 900

  function publishAnimation(p) {
    io.to(channel).emit('room:animation', p.id, p.animation)
  }

  function broadcastRoster() {
    stateVersion++
    io.to([channel, controlChannel]).emit('room:state', roster())
  }

  function release(p) {
    if (p.seatId) {
      const seat = seatById.get(p.seatId)
      seat.occupant = null
      p.seatId = null
      p.position = [...seat.exit]
    }
    p.input = null
    p.moving = false
  }

  function remove(p) {
    release(p)
    participants.delete(p.key)
  }

  function step() {
    const now = Date.now()
    let changed = false
    const rehearsal = show.ceremonyState()
    for (const p of participants.values()) {
      if (p.exp <= now) {
        const connection = p.socket && io.sockets.sockets.get(p.socket)
        remove(p)
        if (connection) {
          connection.emit('room:closed', 'EXPIRED')
          connection.disconnect()
        }
        changed = true
        continue
      }
      if (!p.socket && now >= p.reserveUntil) {
        remove(p)
        changed = true
        continue
      }
      const priorYaw = p.yaw
      if (ridingLift(rehearsal, p.id, now) >= 0) continue
      const input = p.input
      const changingSeat = p.animation.seat && p.animation.until > now
      if (input && !changingSeat) {
        p.processed = input.seq
        p.yaw = p.seatId ? 0 : input.yaw
      }
      const awarded = inTrophyHandoff(rehearsal, p, now)
      const valid = p.socket && input && !p.seatId && !changingSeat && !awarded && now - p.lastUpdate <= 350
      const access = stageAccess(rehearsal, p)
      p.moving = Boolean(valid && move(p.position, input, 1 / hz, seats, access.privileged, access.rehearsal))
      ceremonyMotion(p, rehearsal, now, publishAnimation)
      updateAnimation(p, now, priorYaw, publishAnimation)
    }
    if (changed) broadcastRoster()
    tick++
    io.to(channel).volatile.emit('room:frame', frame(now))
    if (!participants.size) { stopTick?.(); stopTick = undefined }
  }

  io.use((socket, next) => {
    const who = identity(socket.request)
    const control = socket.handshake.auth?.mode === 'control'
    const code = !who ? 'AUTH_REQUIRED'
      : control && who.role !== 'Director' ? 'FORBIDDEN'
      : !control && !participants.has(who.key) && participants.size >= capacity ? 'ROOM_FULL' : null
    if (code) {
      const error = new Error(code)
      error.data = { code, localGuest: guestsEnabled && localRequest(socket.request) }
      return next(error)
    }
    socket.data.who = who
    socket.data.control = control
    next()
  })

  function connectDesk(socket, who) {
    let lastClick = -Infinity
    let lastClock = 0
    let rateWindow = Date.now()
    let count = 0
    socket.use((_, next) => {
      const now = Date.now()
      if (now - rateWindow >= 1000) { rateWindow = now; count = 0 }
      if (++count <= 24) next()
      else {
        show.reject(who, 'comando', 'RATE_LIMIT')
        socket.disconnect()
      }
    })
    const expiration = setTimeout(() => socket.disconnect(), Math.max(0, who.exp - Date.now()))
    expiration.unref?.()
    socket.on('disconnect', () => clearTimeout(expiration))
    socket.on('room:clock', ack => {
      const now = Date.now()
      if (typeof ack === 'function' && now - lastClock >= 350 && who.exp > now) {
        lastClock = now
        ack(now)
      }
    })
    socket.on('show:command', (request, ack) => {
      const now = Date.now()
      if (who.exp <= now) return reply(ack, show.reject(who, 'comando', 'EXPIRED'))
      if (now - lastClick < 95) return reply(ack, show.reject(who, 'comando', 'TOO_FAST'))
      lastClick = now
      reply(ack, show.command(who, request))
    })
    socket.join(controlChannel)
    socket.emit('show:welcome', { desk: show.desk(), roster: roster(), at: Date.now() })
  }

  io.on('connection', socket => {
    const who = socket.data.who
    if (socket.data.control) return connectDesk(socket, who)
    let p = participants.get(who.key)
    if (p && !p.socket && p.reserveUntil <= Date.now()) { remove(p); p = undefined }
    if (!p && participants.size >= capacity) {
      socket.emit('room:closed', 'ROOM_FULL')
      socket.disconnect()
      return
    }
    const costumeTaken = id => Array.from(participants.values()).some(other =>
      other.key !== who.key && other.role === 'Presenter' && other.avatar === id)
    const { assigned, available } = access(who, localRequest(socket.request), costumeTaken)
    if (!p) {
      const id = String(nextId++)
      const slot = (Number(id) - 1) % 32
      const x = slot === 0 ? 0 : ((slot % 8) - 3.5) * 1.04
      p = { key: who.key, id, avatar: assigned, animation: newAnimation(Date.now()), nextReaction: 0, speaking: false, position: [x, 0, 11.3 + Math.floor(slot / 8) * 0.8], yaw: 0,
        socket: null, seatId: null, moving: false, jumpAt: 0, lastUpdate: 0, processed: 0, input: null, reserveUntil: 0 }
      participants.set(who.key, p)
    }
    if (!available.includes(p.avatar)) p.avatar = assigned
    const old = p.socket && io.sockets.sockets.get(p.socket)
    const visitor = who.key.startsWith('audience:')
    const name = visitor ? visitorNickname(socket.handshake.auth?.nickname) ?? p.name ?? who.name : who.name
    Object.assign(p, { socket: socket.id, role: who.role, name, exp: who.exp, input: null, processed: 0, reserveUntil: 0 })
    if (old) { old.emit('room:closed', 'REPLACED'); old.disconnect() }

    const active = () => p.socket === socket.id && participants.get(p.key) === p && p.exp > Date.now()
    let lastIntent = 0
    let lastClock = 0
    let lastShow = 0
    let windowAt = Date.now()
    let packets = 0
    socket.use((_, next) => {
      const now = Date.now()
      if (now - windowAt >= 1000) { windowAt = now; packets = 0 }
      if (++packets > hz * 4 + 16) {
        if (packets === hz * 4 + 17) {
          socket.emit('room:closed', 'RATE_LIMIT')
          socket.disconnect()
        }
        return
      }
      if (active()) next()
    })

    socket.on('room:nickname', (value, ack) => {
      if (!visitor) return reply(ack, 'FORBIDDEN')
      const nickname = visitorNickname(value)
      if (nickname === null) return reply(ack, 'BAD_NICKNAME')
      if (nickname !== p.name) {
        const now = Date.now()
        if (now - (p.renamedAt ?? 0) < 1000) return reply(ack, 'TOO_FAST')
        p.renamedAt = now
        p.name = nickname
        broadcastRoster()
      }
      reply(ack, null)
    })

    socket.on('room:input', value => {
      if (!Array.isArray(value) || value.length !== 4) return
      const [seq, forward, strafe, yaw] = value
      if (!Number.isSafeInteger(seq) || seq <= (p.input?.seq ?? p.processed) || seq > 1000000000
        || !axis(forward) || !axis(strafe) || !Number.isFinite(yaw) || Math.abs(yaw) > Math.PI + 0.001) return
      p.lastUpdate = Date.now()
      if (ridingLift(show.ceremonyState(), p.id, p.lastUpdate) >= 0) return
      p.input = { seq, forward, strafe, yaw: wrapAngle(yaw) }
    })

    socket.on('room:jump', () => {
      const now = Date.now()
      if (p.seatId || isJumping(p, now) || (p.animation.seat && p.animation.until > now)
        || inTrophyHandoff(show.ceremonyState(), p, now) || ridingLift(show.ceremonyState(), p.id, now) >= 0) return
      p.jumpAt = now + 70
    })

    socket.on('room:seat', (request, ack) => {
      const now = Date.now()
      if (now - lastIntent < 200) return reply(ack, 'TOO_FAST')
      lastIntent = now
      if (request?.action === 'stand') {
        if (!p.seatId) return reply(ack, 'NOT_SEATED')
        const seat = p.seatId
        const phase = p.animation.clip === 'SitDown'
          ? clips.StandUp * Math.max(0, 1 - (now - p.animation.at) / clips.SitDown) : 0
        release(p)
        p.animation = newAnimation(now, 'StandUp', 1, { seat, phase: phase / 1000, until: now + Math.max(200, clips.StandUp - phase) })
      } else if (request?.action === 'sit') {
        if (isJumping(p, now)) return reply(ack, 'BUSY')
        const seat = seatById.get(request.id)
        if (!seat) return reply(ack, 'BAD_SEAT')
        if (p.seatId || seat.occupant || hasBackgroundSpectator(seat.id)) return reply(ack, 'OCCUPIED')
        const [x, y, z] = p.position
        if (Math.abs(y - seat.position[1]) > 0.3 || Math.hypot(x - seat.position[0], z - seat.position[2]) > seatReach) return reply(ack, 'TOO_FAR')
        seat.occupant = p.id
        p.seatId = seat.id
        p.position = [...seat.anchor]
        p.yaw = seat.yaw
        p.input = null
        p.moving = false
        p.animation = newAnimation(now, 'SitDown', 1, { seat: seat.id, until: now + clips.SitDown })
      } else return reply(ack, 'BAD_SEAT')
      p.speaking = false
      publishAnimation(p)
      broadcastRoster()
      socket.emit('room:pose', frame(now))
      reply(ack)
    })

    let lastCharacterChange = 0
    socket.on('room:character', (id, ack) => {
      if (!isCharacter(id) || !available.includes(id)) return reply(ack, 'BAD_CHARACTER')
      if (isPresenterAvatar(id) && costumeTaken(id)) return reply(ack, 'CHARACTER_TAKEN')
      if (id === p.avatar) return reply(ack)
      const now = Date.now()
      if (now - lastCharacterChange < 800) return reply(ack, 'TOO_FAST')
      lastCharacterChange = now
      p.avatar = id
      broadcastRoster()
      reply(ack)
    })
    socket.on('room:react', (key, ack) => {
      const code = react(p, key, Date.now())
      if (!code) publishAnimation(p)
      reply(ack, code)
    })
    const canDemoTieVote = guestsEnabled && localRequest(socket.request)
    const tieVoter = p.key.startsWith('discord:') || (canDemoTieVote && p.key.startsWith('guest:')) ? p.key : null
    socket.on('ceremony:vote', (request, ack) => reply(ack, show.voteTie(tieVoter, request)))
    socket.on('ceremony:answer', (enabled, ack) => reply(ack, show.respondToWinner(p, enabled)))
    socket.on('room:speak', (enabled, ack) => {
      const now = Date.now()
      const code = enabled && !stageAccess(show.ceremonyState(), p).privileged ? 'FORBIDDEN' : speak(p, enabled, now)
      if (!code) updateAnimation(p, now, p.yaw, publishAnimation)
      reply(ack, code)
    })

    socket.on('room:show', (request, ack) => {
      const now = Date.now()
      if (now - lastShow < 75) return reply(ack, show.reject(p, 'ajuste do auditório', 'TOO_FAST'))
      lastShow = now
      reply(ack, show.legacy(p, request))
    })
    socket.on('show:command', (_, ack) => reply(ack, show.reject(p, 'comando da central', 'FORBIDDEN')))
    socket.on('show:request', ack => {
      const [x, y, z] = p.position
      reply(ack, show.requestNext(p, stageAccess(show.ceremonyState(), p).privileged && y > 1 && nearMark(x, z, 1.45)))
    })

    socket.on('room:clock', ack => {
      const now = Date.now()
      if (typeof ack === 'function' && now - lastClock >= 350) {
        lastClock = now
        ack(now)
      }
    })

    socket.on('disconnect', reason => {
      if (p.socket !== socket.id || participants.get(p.key) !== p) return
      p.socket = null
      p.speaking = false
      p.input = null
      p.moving = false
      if (reason === 'client namespace disconnect' || reason === 'server namespace disconnect') remove(p)
      else p.reserveUntil = Date.now() + graceMs
      broadcastRoster()
    })

    socket.join(channel)
    const { program, pending, preload } = show.audience()
    socket.emit('room:welcome', { self: p.id, role: p.role, canRename: visitor, hz, roster: roster(), frame: frame(Date.now()),
      presentation: program, pending, preload, available,
      canTieVote: Boolean(tieVoter), canDemoTieVote, tieVoted: show.tieVoted(tieVoter),
      animations: Array.from(participants.values(), person => [person.id, person.animation]) })
    broadcastRoster()
    stopTick ??= scheduleTicks(hz, step)
  })

  return { guestTicket, audienceTicket, localDirectorTicket, canLocalDirect, canDirect: req => identity(req)?.role === 'Director' }
}
