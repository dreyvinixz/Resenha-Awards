import { randomUUID } from 'node:crypto'
import { awardCategories, awardMarks, nearAwardMark, phases } from '../src/live/ceremony/catalog.mjs'
import { liftAvatars } from '../src/live/ceremony/lift.mjs'
import { marks } from '../src/live/show/catalog.mjs'

const safeRepeat = new Set(['reception', 'opening', 'entrance', 'category', 'nominees', 'suspense', 'intermission', 'closing'])
const shown = new Set(['reveal', 'invitation', 'trophy', 'speech', 'return'])
const activeInvite = new Set(['reveal', 'invitation', 'trophy'])
const human = index => awardCategories[index]?.kind === 'people'
const connected = actor => Boolean(actor?.socket)
const canAct = state => state && !state.pausedAt
const onStage = actor => connected(actor) && !actor.seatId && !actor.moving && actor.position[1] >= .95
const holder = (status = 'stage', id = null, at = 0) => ({ status, id, at })
const nextCategory = state => state.category + 1 < awardCategories.length ? state.category + 1 : null
const validCategory = index => Number.isInteger(index) && index >= 0 && index < awardCategories.length
const regularCategory = state => state && validCategory(state.category) && state.phase !== 'closing'

export function previewPhase(state) {
  if (!state) return 'reception'
  if (state.phase === 'closing') return null
  if (state.phase === 'intermission') return nextCategory(state) === null ? 'closing' : 'category'
  return phases[phases.indexOf(state.phase) + 1] ?? null
}

export function stageAccess(state, actor) {
  if (!state) return { privileged: actor.role !== 'Participant', rehearsal: false }
  return { rehearsal: true, privileged: actor.role === 'Director'
    || (state.entry && state.presenters.includes(actor.id) && actor.role === 'Presenter')
    || (state.winner?.actorId === actor.id && state.winner.invite === 'accepted'
      && ['invitation', 'trophy', 'speech', 'reveal'].includes(state.phase)) }
}

export function newCeremony(officialResults = null, presenterCast = () => [null, null]) {
  let cast = new Map()

  function enter(state, phase, at, lookup) {
    let next = { ...state, phase, enteredAt: at, lift: null }
    if (phase === 'category') {
      next = { ...next, category: state.phase === 'intermission' ? nextCategory(state) : state.category,
        winner: null, card: 0, cardOrder: [], trophy: holder('stage', null, at), gesture: null }
    }
    if (phase === 'entrance') {
      next.entry = true
      const configured = presenterCast()
      next.presenters = state.presenters.map((id, index) =>
        id ?? (state.presenters.includes(configured[index]) ? null : configured[index]))
      next.lift = { id: randomUUID(), at, slots: next.presenters.map((id, index) => {
        const actor = id ? lookup(id) : null
        if (connected(actor) && actor.role === 'Presenter') {
          return { id, avatar: liftAvatars.includes(actor.avatar) ? actor.avatar : liftAvatars[index] }
        }
        return state.mode === 'official' ? null : { id: null, avatar: liftAvatars[index] }
      }) }
    }
    if (phase === 'nominees') next.card = 0
    if (phase === 'reveal') {
      const nominee = selectedNominee(state)
      if (nominee == null) return leaders(state).length ? 'TIE_UNRESOLVED' : 'NO_OFFICIAL_RESULT'
      const chosen = cast.get(state.category)?.actorId
      const actorId = human(state.category) && !state.presenters.includes(chosen) ? chosen ?? null : null
      const candidate = actorId ? lookup(actorId) : null
      next.winner = { nominee, actorId, invite: actorId ? connected(candidate) ? 'offered' : 'offline' : 'none', revealAt: at }
      next.collective = { at, until: at + 2200 }
    }
    if (phase === 'trophy' && next.winner?.invite === 'offered') next.winner = { ...next.winner, invite: 'skipped' }
    if (phase === 'speech' && next.winner?.invite === 'accepted' && next.trophy.status !== 'winner' && !connected(lookup(next.winner.actorId))) {
      next.winner = { ...next.winner, invite: 'offline' }
      next.trophy = holder('stage', null, at)
    }
    if (phase === 'return') next.gesture = null
    if (phase === 'intermission' || phase === 'closing') {
      next = { ...next, winner: null, gesture: null, trophy: holder('stage', null, at) }
      if (phase === 'closing') next.entry = false
    }
    return { state: next, scene: true }
  }

  const leaders = state => officialResults?.[state.category] ?? []
  function selectedNominee(state) {
    const selection = cast.get(state.category)?.nominee
    if (state.mode !== 'official') return selection ?? state.category % awardCategories[state.category].nominees.length
    const eligible = leaders(state)
    return eligible.length === 1 ? eligible[0] : selection ?? null
  }

  function command(state, req, at, lookup) {
    switch (req.op) {
      case 'start':
        if (state) return 'CEREMONY_STATE'
        if (req.mode !== undefined && !['rehearsal', 'official'].includes(req.mode)) return 'BAD_CEREMONY'
        if (req.mode === 'official' && !officialResults) return 'NO_OFFICIAL_RESULT'
        cast = new Map()
        return { scene: true, state: {
          id: randomUUID(), mode: req.mode ?? 'rehearsal', phase: 'reception', category: 0, enteredAt: at, pausedAt: null,
          presenters: presenterCast(), entry: false, winner: null, trophy: holder('stage', null, at),
          card: 0, cardMs: 4200, cardOrder: [], gesture: null, collective: null,
        } }
      case 'finish':
        return state?.phase === 'closing' ? { state: null } : 'CEREMONY_STATE'
      case 'pause':
        return canAct(state) ? { state: { ...state, pausedAt: at, collective: null }, pause: true } : 'CEREMONY_STATE'
      case 'resume':
        return state?.pausedAt ? { state: { ...state, pausedAt: null, enteredAt: state.enteredAt + at - state.pausedAt,
          lift: state.lift ? { ...state.lift, at: state.lift.at + at - state.pausedAt } : null },
          resume: at - state.pausedAt } : 'CEREMONY_STATE'
    }
    if (!canAct(state)) return 'CEREMONY_STATE'
    switch (req.op) {
      case 'advance': {
        const phase = previewPhase(state)
        if (!phase) return 'CEREMONY_STATE'
        if (state.phase === 'trophy' && state.winner?.invite === 'accepted' && state.trophy.status !== 'winner'
          && connected(lookup(state.winner.actorId))) return 'AWARD_PENDING'
        return enter(state, phase, at, lookup)
      }
      case 'phase': {
        if (state.mode !== 'rehearsal' || !phases.includes(req.phase)) return 'BAD_CEREMONY'
        const reset = { ...state, phase: req.phase, winner: null, trophy: holder('stage', null, at),
          gesture: null, collective: null }
        if (shown.has(req.phase) && req.phase !== 'reveal') {
          const revealed = enter(reset, 'reveal', at, lookup)
          if (typeof revealed === 'string') return revealed
          return enter({ ...revealed.state, collective: null }, req.phase, at, lookup)
        }
        return enter(reset, req.phase, at, lookup)
      }
      case 'repeat':
        if (state.phase === 'entrance') return enter(state, 'entrance', at, lookup)
        return safeRepeat.has(state.phase) ? { scene: true, state: { ...state, enteredAt: at } } : 'CEREMONY_STATE'
      case 'skip':
        if (!regularCategory(state) || phases.indexOf(state.phase) < 3 || !validCategory(req.category)) return 'BAD_CEREMONY'
        return { scene: true, state: { ...state, phase: 'category', category: req.category, enteredAt: at,
          winner: null, card: 0, cardOrder: [], trophy: holder('stage', null, at), gesture: null } }
      case 'cast': {
        if (!validCategory(req.category) || !Number.isInteger(req.nominee) || !awardCategories[req.category].nominees[req.nominee]
          || (req.category === state.category && shown.has(state.phase))) return 'BAD_CEREMONY'
        if (state.mode === 'official' && !officialResults[req.category]?.includes(req.nominee)) return 'BAD_CAST'
        if (req.actorId !== null && (!human(req.category) || !lookup(req.actorId) || state.presenters.includes(req.actorId))) return 'BAD_CAST'
        cast.set(req.category, { nominee: req.nominee, actorId: req.actorId })
        return { deskOnly: true }
      }
      case 'presenter': {
        if (req.slot !== 0 && req.slot !== 1) return 'BAD_CEREMONY'
        const actor = lookup(req.actorId)
        if (req.actorId !== null && (!connected(actor) || actor.role !== 'Presenter'
          || state.presenters[1 - req.slot] === req.actorId || state.winner?.actorId === req.actorId
          || cast.get(state.category)?.actorId === req.actorId)) return 'BAD_CAST'
        const presenters = state.presenters.map((id, i) => i === req.slot ? req.actorId : id)
        const removed = state.presenters[req.slot]
        return { state: { ...state, presenters, gesture: state.gesture?.id === removed ? null : state.gesture,
          trophy: state.trophy.status === 'host' && state.trophy.id === removed ? holder('stage', null, at) : state.trophy } }
      }
      case 'entry':
        return typeof req.enabled === 'boolean' ? { state: { ...state, entry: req.enabled } } : 'BAD_CEREMONY'
      case 'cards': {
        const nominees = awardCategories[state.category].nominees
        const order = req.order ?? state.cardOrder
        if (state.phase !== 'nominees' || !Number.isInteger(req.card) || !nominees[req.card]
          || !Number.isInteger(req.ms) || req.ms < 1800 || req.ms > 25000 || !Array.isArray(order)
          || (req.order !== undefined && (order.length !== nominees.length
            || new Set(order).size !== nominees.length || !order.every(index => Number.isInteger(index) && nominees[index])))) return 'BAD_CEREMONY'
        return { screen: true, state: { ...state, card: req.card, cardMs: req.ms, cardOrder: [...order] } }
      }
      case 'pickup': {
        if (state.phase !== 'trophy' || state.trophy.status !== 'stage' || !state.entry
          || state.winner?.invite !== 'accepted') return 'CEREMONY_STATE'
        const slot = awardCategories[state.category].presenterSlot
        const hostId = state.presenters[slot] ?? state.presenters[1 - slot]
        const host = lookup(hostId)
        if (!onStage(host) || host.role !== 'Presenter' || !nearAwardMark(host.position, awardMarks.host, .56)) return 'AWARD_POSITION'
        return { state: { ...state, trophy: holder('host', hostId, at) } }
      }
      case 'transfer': {
        if (state.phase !== 'trophy' || state.trophy.status !== 'host' || state.winner?.invite !== 'accepted'
          || !state.entry) return 'CEREMONY_STATE'
        const host = lookup(state.trophy.id), winner = lookup(state.winner.actorId)
        if (!onStage(host) || !onStage(winner) || host.role !== 'Presenter' || !state.presenters.includes(host.id)
          || !nearAwardMark(host.position, awardMarks.host, .50)
          || !nearAwardMark(winner.position, awardMarks.winner, .50)
          || Math.hypot(host.position[0] - winner.position[0], host.position[2] - winner.position[2]) < .65) return 'AWARD_POSITION'
        return { state: { ...state, trophy: { ...holder('winner', winner.id, at), from: host.id } } }
      }
      case 'bypass':
        if (!shown.has(state.phase) || !state.winner || state.trophy.status === 'winner') return 'CEREMONY_STATE'
        return { state: { ...state, winner: { ...state.winner, invite: 'skipped' }, trophy: holder('stage', null, at), gesture: null } }
      case 'gesture': {
        if (req.actorId === null) return { state: { ...state, gesture: null } }
        if (!['Speaking', 'Photo'].includes(req.clip)) return 'BAD_CEREMONY'
        const actor = lookup(req.actorId)
        const winner = state.winner?.actorId === req.actorId && state.winner.invite === 'accepted' && ['trophy', 'speech'].includes(state.phase)
        if (!onStage(actor) || !(winner ? nearAwardMark(actor.position, awardMarks.winner, .68)
          : state.entry && state.presenters.includes(actor.id) && actor.role === 'Presenter'
            && [marks[state.presenters.indexOf(actor.id)], awardMarks.host].some(mark => nearAwardMark(actor.position, mark, .85)))) return 'AWARD_POSITION'
        return { state: { ...state, gesture: { id: actor.id, clip: req.clip, at } } }
      }
      case 'applause':
        if (state.collective && at - state.collective.at < 2900) return 'TOO_FAST'
        return { applause: true, state: { ...state, collective: { at, until: at + 2200 } } }
      default: return 'BAD_CEREMONY'
    }
  }

  function respond(state, actor, enabled) {
    if (typeof enabled !== 'boolean' || !canAct(state) || !state.winner || state.winner.actorId !== actor?.id
      || state.winner.invite !== 'offered' || !activeInvite.has(state.phase)) return 'FORBIDDEN'
    return { ...state, winner: { ...state.winner, invite: enabled ? 'accepted' : 'declined' } }
  }
  function desk(state) {
    return state ? { next: previewPhase(state), nextCategory: nextCategory(state),
      eligible: state.mode === 'official' ? leaders(state) : undefined,
      cast: { nominee: selectedNominee(state), actorId: cast.get(state.category)?.actorId ?? null } } : null
  }
  return { command, respond, desk }
}
