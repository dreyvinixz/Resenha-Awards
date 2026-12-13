import { liftMarks, liftYaw, ridingLift } from '../ceremony/lift.mjs'
import { io, type Socket } from 'socket.io-client'
import { createStore } from 'zustand/vanilla'
import { liveStore, type Seat } from '../state'
import { actor } from './actor'
import { showStore } from '../show/showState'
import { type AvatarPose, poseAt, type TimedPose } from './interpolation'
import { floorHeight, liveSocketPath, scheduleTicks, canTraverse, wrapAngle } from './rules.mjs'
import { replayMovement, type TimedInput } from './prediction'
import type { Ack, ActorAnimation, CharacterId, ClientEvents, Frame, ReactionId, Person, Role, Roster, ServerEvents, SharedCommand, SharedPresentation, Welcome } from './protocol'

type Status = 'connecting' | 'online' | 'reconnecting' | 'auth' | 'full' | 'closed'
export const connectionStore = createStore(() => ({
  status: 'connecting' as Status,
  self: null as string | null,
  role: null as Role | null,
  canRename: false,
  canTieVote: false, canDemoTieVote: false, tieVoted: null as string | null,
  people: [] as Person[],
  occupied: 0, capacity: 32, latency: null as number | null,
  available: [] as CharacterId[],
  animation: null as ActorAnimation | null,
  message: '',
}))

const animations = new Map<string, { current: ActorAnimation; previous?: ActorAnimation }>()
const idleAnimation: ActorAnimation = { clip: 'Idle', at: 0, speed: 1 }
const copies = new Map<string, TimedPose[]>()
const noPoses: readonly TimedPose[] = []
let remoteIds = new Set<string>()
const input: TimedInput = { forward: 0, strafe: 0, yaw: 0, at: 0 }
const sent = new Map<number, TimedInput>()
let simulatedAt = 0
let socket: Socket<ServerEvents, ClientEvents> | undefined
let stopInputs: (() => void) | undefined
let clockTimer: ReturnType<typeof setInterval> | undefined
let offset = 0
let rtt = 60
let lastTick = -1
let lastRoster = -1
let showVersion = -1
let seq = 0
let lastClock = performance.now()
let targetOffset = 0
let seatBusy = false
let shown: SharedPresentation | undefined
let correction: [number, number, number] | null = null
let pendingShow: SharedCommand | undefined
let showTimer: ReturnType<typeof setTimeout> | undefined
let scheduledTimer: ReturnType<typeof setTimeout> | undefined

export function roomTime() {
  const now = performance.now()
  offset += (targetOffset - offset) * (1 - Math.exp(-Math.min(250, now - lastClock) / 480))
  lastClock = now
  return Date.now() + offset
}

const blankSeat = (seats: readonly Seat[], id: string | null) => id ? seats.find(seat => seat.id === id) ?? null : null
const status = () => connectionStore.getState().status
export const canWalk = () => status() === 'online'
export const inRehearsal = () => Boolean(showStore.getState().program?.ceremony)
export function canEnterStage() {
  const { self, role } = connectionStore.getState()
  const state = showStore.getState().program?.ceremony
  if (!state) return role === 'Presenter' || role === 'Director'
  return Boolean(state.publicStage) || role === 'Director' || (role === 'Presenter' && state.entry && self !== null && state.presenters.includes(self))
    || (self !== null && state.winner?.actorId === self && state.winner.invite === 'accepted'
      && ['reveal', 'invitation', 'trophy', 'speech'].includes(state.phase))
}
export function inHandoff(now: number) {
  const ceremony = showStore.getState().program?.ceremony
  const trophy = ceremony?.trophy
  const self = connectionStore.getState().self
  return ridingLift(ceremony, self, now) >= 0 || Boolean(trophy?.status === 'winner' && (trophy.id === self || trophy.from === self) && now - trophy.at < 900)
}

function snap(position: readonly [number, number, number], yaw: number) {
  actor.position[0] = position[0]
  actor.position[1] = position[1]
  actor.position[2] = position[2]
  actor.yaw = yaw
  actor.heading = yaw
  correction = null
}

function applyRoster(roster: Roster) {
  if (roster.version <= lastRoster) return
  lastRoster = roster.version
  remoteIds = new Set(roster.people.map(person => person.id))
  for (const id of copies.keys()) if (!remoteIds.has(id)) copies.delete(id)
  for (const id of animations.keys()) if (!remoteIds.has(id)) animations.delete(id)
  const self = connectionStore.getState().self
  const me = roster.people.find(person => person.id === self)
  const claims = new Map(roster.people.filter(person => person.seatId).map(person => [person.seatId, person.id]))
  const old = liveStore.getState()
  const seats = old.seats.map(seat => {
    const occupant = claims.get(seat.id) ?? null
    return occupant === seat.occupant ? seat : { ...seat, occupant }
  })
  const seated = blankSeat(seats, me?.seatId ?? null)
  if (old.seated?.id !== seated?.id) {
    const leaving = !seated && old.seated
    if (seated) snap(seated.anchor, seated.yaw)
    else if (leaving) snap(leaving.exit, leaving.yaw)
    actor.pitch = -0.07
  }
  liveStore.setState({ seats, seated, nearby: null, position: [...actor.position] })
  connectionStore.setState({ people: roster.people, occupied: roster.occupied, capacity: roster.capacity })
}

function forgetRoom() {
  actor.jumpAt = undefined
  copies.clear()
  animations.clear()
  remoteIds.clear()
  liveStore.setState(state => ({
    seated: null, nearby: null,
    seats: state.seats.map(seat => seat.occupant ? { ...seat, occupant: null } : seat),
  }))
  connectionStore.setState({ self: null, role: null, canRename: false, people: [], occupied: 0, latency: null, available: [], animation: null })
}

export function applyShow(show: SharedPresentation, reset = false) {
  if (!reset && show.version <= showVersion) return
  showVersion = show.version
  showStore.setState(state => ({ program: show, pending: state.pending && state.pending.version > show.version ? state.pending : null }))
  const current = liveStore.getState().show
  const self = connectionStore.getState().self
  const lift = show.ceremony?.lift
  const slot = lift && lift.id !== shown?.ceremony?.lift?.id
    ? ridingLift(show.ceremony, self, Math.max(lift.at, roomTime())) : -1
  if (slot >= 0) {
    const mark = liftMarks[slot]
    snap([mark.x, mark.y, mark.z], liftYaw)
    liveStore.setState({ seated: null, nearby: null })
    correction = null
  }
  const cue = !reset && shown?.cue.startedAt === show.cue.startedAt && shown.cue.preset === show.cue.preset ? current.lighting.cue : show.cue
  shown = show
  liveStore.setState({ show: { ...current, slide: show.slide, lighting: {
    ...current.lighting, cue, previous: show.previous, motionAt: show.motionAt, motionSeconds: show.motionSeconds,
    settings: { ...current.lighting.settings, intensity: show.intensity, speed: show.speed },
  } } })
}

function scheduleProgram(program: SharedPresentation | null) {
  clearTimeout(scheduledTimer)
  showStore.setState({ pending: program })
  const run = () => {
    if (!program || program.version <= showVersion || showStore.getState().pending?.version !== program.version) return
    const wait = program.startsAt - roomTime()
    if (wait > 2) scheduledTimer = setTimeout(run, Math.min(wait, 100))
    else applyShow(program)
  }
  run()
}

export function seedClock(serverTime: number) {
  offset = targetOffset = serverTime - Date.now()
}
export function learnClock(serverTime: number, sentAt: number) {
  const elapsed = Date.now() - sentAt
  if (elapsed >= 0 && elapsed <= rtt * 1.5 + 35) targetOffset = serverTime - sentAt - elapsed / 2
  if (elapsed >= 0) rtt = rtt * 0.62 + elapsed * 0.38
  return rtt
}

function acceptFrame(frame: Frame, forced = false) {
  if ((!forced && frame.tick <= lastTick) || frame.tick < lastTick) return
  lastTick = frame.tick
  const { self } = connectionStore.getState()
  for (const pose of frame.poses) {
    const [id, x, y, z, yaw, , seq, jumpAt] = pose
    if (id === self) {
      actor.jumpAt = jumpAt
      if (forced) snap([x / 1000, y / 1000, z / 1000], yaw / 1000)
      if (liveStore.getState().seated) continue
      const predicted: [number, number, number] = [x / 1000, y / 1000, z / 1000]
      const acknowledged = sent.get(seq)
      if (acknowledged && !forced) {
        replayMovement(predicted, acknowledged, sent.values(), input, simulatedAt,
          liveStore.getState().seats, canEnterStage(), inRehearsal())
      }
      const [localX, localY, localZ] = actor.position
      correction = [predicted[0] - localX, predicted[1] - localY, predicted[2] - localZ]
    } else if (remoteIds.has(id)) {
      const buffer = copies.get(id) ?? []
      if (buffer.at(-1)?.at === frame.at) buffer[buffer.length - 1] = { at: frame.at, value: pose }
      else buffer.push({ at: frame.at, value: pose })
      if (buffer.length > 18) buffer.shift()
      copies.set(id, buffer)
    }
  }
}

function stopTimers() {
  stopInputs?.()
  stopInputs = undefined
  if (clockTimer) clearInterval(clockTimer)
  if (showTimer) clearTimeout(showTimer)
  clockTimer = showTimer = undefined
  pendingShow = undefined
  seatBusy = false
  correction = null
}

function clockSync(connection: Socket<ServerEvents, ClientEvents>) {
  const start = Date.now()
  connection.timeout(1800).emit('room:clock', (error, serverTime) => {
    if (error || !canWalk() || connection !== socket) return
    connectionStore.setState({ latency: Math.round(learnClock(serverTime, start)) })
  })
}

function join(connection: Socket<ServerEvents, ClientEvents>, welcome: Welcome) {
  stopTimers()
  lastTick = lastRoster = showVersion = -1
  shown = undefined
  copies.clear()
  animations.clear()
  sent.clear()
  seq = 0
  rtt = 60
  simulatedAt = performance.now()
  Object.assign(input, { strafe: 0, forward: 0, yaw: 0, at: simulatedAt })
  seedClock(welcome.frame.at)
  connectionStore.setState({ status: 'online', self: welcome.self, role: welcome.role, message: '', latency: null,
    available: welcome.available ?? [], animation: null, canRename: Boolean(welcome.canRename), canTieVote: Boolean(welcome.canTieVote),
    canDemoTieVote: Boolean(welcome.canDemoTieVote), tieVoted: welcome.tieVoted ?? null })
  applyRoster(welcome.roster)
  for (const [id, value] of welcome.animations ?? []) receiveAnimation(id, value)
  applyShow(welcome.presentation)
  scheduleProgram(welcome.pending)
  showStore.setState({ preload: welcome.preload })
  acceptFrame(welcome.frame, true)
  input.yaw = actor.yaw
  stopInputs = scheduleTicks(welcome.hz, () => {
    if (!connection.connected) return
    const current = { ...input, yaw: wrapAngle(input.yaw), at: performance.now() }
    seq++
    sent.set(seq, current)
    sent.delete(seq - 60)
    connection.volatile.emit('room:input', [seq, current.forward, current.strafe, current.yaw])
  })
  clockSync(connection)
  clockTimer = setInterval(() => clockSync(connection), 1600)
}

const messages: Record<string, string> = {
  REPLACED: 'O auditório foi aberto em outra aba desta sessão.',
  EXPIRED: 'A sessão expirou. Entre novamente.',
  RATE_LIMIT: 'Conexão encerrada por excesso de mensagens.',
  ROOM_FULL: 'A capacidade da sala foi atingida.',
  OCCUPIED: 'O assento já está ocupado.',
  TOO_FAR: 'Aproxime-se do assento antes de sentar.',
  STAGE_REQUIRED: 'Fique parado em uma marca do palco para iniciar a apresentação.',
  CHARACTER_TAKEN: 'Este visual já está em uso pelo outro apresentador.',
  BAD_CHARACTER: 'Este personagem não está disponível nesta sessão.',
  TOO_FAST: 'Aguarde alguns instantes antes de repetir a ação.',
  BUSY: 'Aguarde o movimento atual terminar.',
  FORBIDDEN: 'Somente a direção pode alterar a apresentação.',
}

async function enterAudience() {
  try {
    const result = await fetch('/api/live/audience', { method: 'POST', signal: AbortSignal.timeout(3500) })
    return result.ok
  } catch { return false }
}

export function startRoom() {
  const connection: Socket<ServerEvents, ClientEvents> = io({
    path: liveSocketPath, transports: ['websocket'], autoConnect: false,
    reconnectionDelay: 500, reconnectionDelayMax: 3200,
    auth: send => {
      let nickname = null
      try { nickname = localStorage.getItem('resenha.live.nickname') } catch { /* Storage may be disabled. */ }
      send({ nickname })
    },
  })
  socket = connection
  let refreshed = false
  connection.on('room:welcome', welcome => {
    refreshed = false
    join(connection, welcome)
  })
  connection.on('room:state', applyRoster)
  connection.on('room:animation', receiveAnimation)
  connection.on('room:show', applyShow)
  connection.on('show:scheduled', scheduleProgram)
  connection.on('show:preload', preload => showStore.setState({ preload }))
  connection.on('room:frame', frame => acceptFrame(frame))
  connection.on('room:pose', frame => acceptFrame(frame, true))
  connection.on('room:closed', code => {
    forgetRoom()
    connectionStore.setState({ status: code === 'ROOM_FULL' ? 'full' : 'closed', message: messages[code] ?? 'Conexão encerrada.' })
  })
  connection.on('disconnect', reason => {
    stopTimers()
    if (reason !== 'io server disconnect') {
      connectionStore.setState({ status: 'reconnecting', message: 'Tentando restabelecer a conexão…' })
    } else if (status() === 'online') connectionStore.setState({ status: 'closed', message: 'Conexão encerrada.' })
  })
  connection.on('connect_error', error => {
    const data = error.data
    if (data?.code === 'AUTH_REQUIRED') {
      if (!refreshed) {
        refreshed = true
        void enterAudience().then(ok => {
          if (socket !== connection) return
          if (ok) connection.connect()
          else connectionStore.setState({ status: 'auth', message: 'A entrada pública está indisponível.' })
        })
        return
      }
      forgetRoom()
      connectionStore.setState({ status: 'auth', message: 'O navegador não confirmou a entrada na plateia.' })
    } else if (data?.code === 'ROOM_FULL') {
      forgetRoom()
      connectionStore.setState({ status: 'full', message: messages.ROOM_FULL })
    }
    else connectionStore.setState({ status: 'reconnecting', message: 'Tentando restabelecer a conexão…' })
  })
  void enterAudience().then(() => { if (socket === connection) connection.connect() })
  return () => {
    stopTimers()
    clearTimeout(scheduledTimer)
    connection.removeAllListeners()
    connection.disconnect()
    forgetRoom()
    if (socket === connection) socket = undefined
  }
}

export function retryRoom() {
  connectionStore.setState({ status: 'connecting', message: '' })
  const connection = socket
  void enterAudience().then(() => { if (connection && socket === connection) connection.connect() })
}

export function setMovement(forward: number, strafe: number, yaw: number) {
  simulatedAt = performance.now()
  if (input.forward !== forward || input.strafe !== strafe || input.yaw !== yaw) {
    Object.assign(input, { forward, strafe, yaw, at: simulatedAt })
  }
}

export function correctPosition(delta: number) {
  if (!correction || !canWalk() || liveStore.getState().seated) return
  const { position } = actor
  const [dx, dy, dz] = correction
  const horizontal = Math.hypot(dx, dz)
  if (horizontal > 1.2 || Math.abs(dy) > 0.25) {
    snap([position[0] + dx, position[1] + dy, position[2] + dz], actor.yaw)
  } else if (horizontal > 0.025) {
    const weight = 1 - Math.exp(-delta * 9)
    const nx = position[0] + dx * weight
    const nz = position[2] + dz * weight
    if (canTraverse(nx, nz, position[1], liveStore.getState().seats, canEnterStage(), inRehearsal())) {
      position[0] = nx
      position[1] = floorHeight(nx, nz)
      position[2] = nz
      correction[0] -= dx * weight
      correction[2] -= dz * weight
    }
  }
}

export function remotePose(id: string, out: AvatarPose) {
  poseAt(copies.get(id) ?? noPoses, roomTime() - Math.max(115, rtt / 2 + 95), out)
}

function receiveAnimation(id: string, value: ActorAnimation) {
  const before = animations.get(id)
  if (before && before.current.at > value.at) return
  animations.set(id, { current: value, previous: before?.current })
  if (connectionStore.getState().self === id) connectionStore.setState({ animation: value })
}

export function avatarTime(remote: boolean) {
  return roomTime() - (remote ? Math.max(115, rtt / 2 + 95) : 0)
}

export function avatarAnimation(id: string | null, time: number) {
  const state = id ? animations.get(id) : undefined
  return state ? (state.current.at > time && state.previous ? state.previous : state.current) : idleAnimation
}

function actionResult(error: Error | null, result?: Ack) {
  if (error || !result?.ok) connectionStore.setState({
    message: !error && result && !result.ok ? (messages[result.code] ?? 'A ação não está disponível.') : 'A sala não respondeu.',
  })
}

export async function voteInCeremony(id: string, nominee: number): Promise<string | null> {
  if (!socket?.connected || !canWalk()) return 'Conexão indisponível. Tente novamente.'
  try {
    const result = await socket.timeout(2200).emitWithAck('ceremony:vote', { id, nominee })
    if (result.ok || result.code === 'ALREADY_VOTED') {
      connectionStore.setState({ tieVoted: id })
      return null
    }
    if (result.code === 'DISCORD_REQUIRED') return 'Entre com Discord para votar.'
    if (result.code === 'POLL_CLOSED') return 'A votação está pausada ou encerrada.'
    return 'O voto não pôde ser confirmado.'
  } catch {
    return 'Sem confirmação do voto. Tente novamente.'
  }
}

export function answerCeremonyInvite(enabled: boolean) {
  if (canWalk()) socket?.timeout(2200).emit('ceremony:answer', enabled, actionResult)
}

export function selectCharacter(id: CharacterId) {
  if (canWalk()) socket?.timeout(2200).emit('room:character', id, actionResult)
}

export async function changeDisplayName(name: string): Promise<string | null> {
  if (!socket?.connected || !canWalk()) return 'Conexão indisponível. Tente novamente.'
  try {
    const result = await socket.timeout(2200).emitWithAck('room:nickname', name)
    if (!result.ok) return result.code === 'BAD_NICKNAME'
      ? 'Use até 24 caracteres com letras, números, espaços, ponto, hífen ou sublinhado.'
      : result.code === 'TOO_FAST' ? messages.TOO_FAST : 'O apelido não pôde ser alterado.'
    try { localStorage.setItem('resenha.live.nickname', name) } catch { /* The room can keep the name for this session. */ }
    return null
  } catch { return 'Sem confirmação do servidor. Tente novamente.' }
}
export function reactInRoom(id: ReactionId) {
  if (canWalk()) socket?.timeout(2200).emit('room:react', id, actionResult)
}

export function jumpInRoom() {
  const { seated, show } = liveStore.getState()
  if (canWalk() && !seated && show.camera !== 'official') socket?.emit('room:jump')
}
export function setPresentationGesture(enabled: boolean) {
  if (canWalk()) socket?.timeout(2200).emit('room:speak', enabled, actionResult)
}

export function seatRequest(action: 'sit' | 'stand', id?: string) {
  if (!canWalk() || seatBusy) return
  seatBusy = true
  socket?.timeout(2200).emit('room:seat', { action, id }, (error, result) => {
    seatBusy = false
    if (error || !result.ok) connectionStore.setState({
      message: error ? 'O pedido do assento demorou demais.' : messages['code' in result ? result.code : ''] ?? 'O assento não pôde ser alterado.',
    })
    else connectionStore.setState({ message: '' })
  })
}

function transmitShow(command: SharedCommand) {
  if (!canWalk() || connectionStore.getState().role !== 'Director') return
  socket?.timeout(2200).emit('room:show', command, (error, result) => {
    if (error || !result.ok) connectionStore.setState({
      message: error ? 'Sem resposta da direção.' : messages['code' in result ? result.code : ''] ?? 'O ajuste não foi aplicado.',
    })
  })
}

export function requestCueAdvance() {
  if (connectionStore.getState().role !== 'Presenter') return
  socket?.timeout(2400).emit('show:request', (error, response) => connectionStore.setState({
    message: !error && response.ok ? 'Solicitação enviada à direção.' : 'Use uma das marcas no palco para solicitar o avanço.',
  }))
}

export function sendShared(command: SharedCommand) {
  if (command.key === 'intensity' || command.key === 'speed') {
    pendingShow = command
    showTimer ??= setTimeout(() => {
      showTimer = undefined
      if (pendingShow) transmitShow(pendingShow)
      pendingShow = undefined
    }, 125)
  } else {
    if (showTimer) clearTimeout(showTimer)
    showTimer = undefined
    pendingShow = undefined
    transmitShow(command)
  }
}
