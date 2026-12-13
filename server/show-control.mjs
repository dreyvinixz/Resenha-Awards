import { randomUUID } from 'node:crypto'
import { isYouTubeId } from '../src/live/show/youtube.mjs'
import { newCeremony, previewPhase } from './ceremony.mjs'
import { phaseLabels } from '../src/live/ceremony/catalog.mjs'
import { assets, channels, effectDurations, screenItems, shots, specialEffects } from '../src/live/show/catalog.mjs'
import { ceremonyDraft, cueMap, showCues } from '../src/live/show/cues.mjs'
import { cueLooks, stageLooks } from '../src/live/show/panorama-catalog.mjs'
import { sampleStageCycle, stageCycle } from '../src/live/show/stage-cycle.mjs'
import { mediaPosition } from '../src/live/show/timing.mjs'
import { lightingKeys } from '../src/live/multiplayer/rules.mjs'

const allowed = (catalog, value) => typeof value === 'string' && Object.hasOwn(catalog, value)
const inRange = (number, min, max) => Number.isFinite(number) && number >= min && number <= max
const range = (key, n) => key === 'speed' ? inRange(n, 0.25, 1.8) : inRange(n, 0.15, 1.4)
const cleanId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{12,64}$/.test(value)
const leadMs = 430
const volumes = { video: 0.68, music: 0.50, sfx: 0.68, ambience: 0.28 }
const fade = (type, ms) => ({ type, ms: type === 'cut' ? 0 : ms })
const track = (channel, asset, at, mix) => ({
  asset: asset || null, at, playing: Boolean(asset), position: 0,
  loop: Boolean(asset && (channel === 'music' || channel === 'ambience')),
  volume: mix?.volume ?? volumes[channel], mute: mix?.mute ?? false, fadeMs: mix?.fadeMs ?? 650,
})
const phaseAt = (program, at) => program.motionSeconds + Math.max(0, at - program.motionAt) * program.speed / 1000

function initial(at) {
  const camera = { shot: 'overview', startedAt: at, previous: null, transition: fade('cut', 0) }
  return {
    version: 0, eventId: randomUUID(), issuedAt: at, startsAt: at, transition: fade('cut', 0),
    scene: { id: 'reception', name: 'Recepção', startedAt: at, duration: null },
    slide: 'logo', screenAt: at, screenTransition: fade('cut', 0),
    panorama: { look: 'bronze', at, previous: null, transition: fade('cut', 0) },
    cue: { preset: 'reception', startedAt: at }, previous: null, lightTransition: fade('dissolve', 1850),
    intensity: 1, speed: 1, motionAt: at, motionSeconds: 0, camera,
    media: Object.fromEntries(channels.map(channel => [channel, track(channel, null, at)])), effects: [],
  }
}

function changeCamera(program, shot, at, transition) {
  const { previous, ...prior } = program.camera
  return { shot, startedAt: at, transition, previous: prior }
}

function light(program, preset, at, transition) {
  return { cue: { preset, startedAt: at }, previous: program.cue, lightTransition: transition }
}

function effect(program, kind, duration, at) {
  const effects = program.effects.filter(item => item.until > at && item.kind !== kind)
  effects.push({ id: randomUUID(), kind, at, until: at + duration })
  return effects
}

const validText = (value, max) => typeof value === 'string' && value.length <= max && !/[\p{C}]/u.test(value)

function validDraft(draft, { allowEmptyVideo = false } = {}) {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return false
  const keys = ['screen', 'light', 'intensity', 'speed', 'camera', 'tracks', 'effect', 'transition', 'transitionMs', 'copy', 'youtubeId', 'panorama']
  if (Object.keys(draft).some(key => !keys.includes(key))) return false
  return allowed(screenItems, draft.screen) && lightingKeys.includes(draft.light)
    && (draft.panorama === undefined || allowed(stageLooks, draft.panorama))
    && range('intensity', draft.intensity) && range('speed', draft.speed) && allowed(shots, draft.camera)
    && (draft.copy === undefined || (draft.screen === 'text' && draft.copy && typeof draft.copy === 'object'
      && Object.keys(draft.copy).length === 2 && validText(draft.copy.title, 65) && validText(draft.copy.subtitle, 96)))
    && (draft.effect == null || allowed(specialEffects, draft.effect))
    && ['cut', 'dissolve'].includes(draft.transition) && inRange(draft.transitionMs, 0, 2500)
    && draft.tracks && !Array.isArray(draft.tracks) && typeof draft.tracks === 'object'
    && Object.entries(draft.tracks).every(([channel, id]) => channels.includes(channel) && allowed(assets, id) && assets[id].channel === channel)
    && (draft.screen === 'youtube' ? isYouTubeId(draft.youtubeId) : draft.youtubeId === undefined)
    && (draft.screen !== 'video' || allowed(assets, draft.tracks.video) || (allowEmptyVideo && draft.tracks.video === undefined))
}

function activePanorama(program, at) {
  if (!program.lightCycle) return { look: program.panorama.look, at: program.panorama.at }
  const cycle = sampleStageCycle(program.lightCycle.at, program.ceremony?.pausedAt ?? at)
  return { look: cycle.current.look, at: cycle.startedAt }
}

function cueProgram(program, cue, at, { automaticApplause = true } = {}) {
  const transition = fade(cue.transition, cue.transitionMs)
  const previousPanorama = activePanorama(program, at)
  const media = Object.fromEntries(channels.map(channel => [channel, {
    ...track(channel, cue.screen === 'youtube' ? null : cue.tracks[channel], at, program.media[channel]), fadeMs: transition.ms,
  }]))
  if (automaticApplause && (cue.effect === 'applause' || cue.effect === 'confetti')) media.sfx = track('sfx', 'applause', at, media.sfx)
  return {
    ...program, ...light(program, cue.light, at, transition), lightCycle: null,
    scene: { id: cue.id, name: cue.name, startedAt: at, duration: cue.duration ?? null },
    slide: cue.screen, youtubeId: cue.screen === 'youtube' ? cue.youtubeId : null, screenAt: at, screenTransition: transition, screenCopy: cue.copy,
    panorama: { look: cue.panorama ?? cueLooks[cue.id] ?? 'bronze', at, previous: previousPanorama, transition },
    intensity: cue.intensity, speed: cue.speed, motionAt: at, motionSeconds: phaseAt(program, at),
    camera: changeCamera(program, cue.camera, at, transition), media,
    effects: cue.effect ? effect({ effects: [] }, cue.effect, effectDurations[cue.effect], at) : [],
  }
}

function ceremonyProgram(program, state, at, scene) {
  const phase = state.phase
  const draft = scene?.draft ?? ceremonyDraft(phase)
  const cues = {
    ...draft, id: 'ceremony-' + phase,
    name: phase === 'reveal' && state.mode === 'official' ? 'Revelação oficial' : phaseLabels[phase],
  }
  const next = cueProgram(program, cues, at, { automaticApplause: false })
  next.ceremonyArt = scene?.phaseScreen ?? true
  if (phase === 'reveal' && draft.effect === 'confetti') next.effects = effect(next, 'gold', effectDurations.gold, at)
  return next
}

function pausedProgram(program, now) {
  return {
    ...program, youtubeId: null, effects: [],
    media: Object.fromEntries(channels.map(channel => {
      const state = program.media[channel]
      return [channel, { ...state, position: mediaPosition(state, now, assets[state.asset]?.duration), at: now, playing: false }]
    })),
  }
}

function quietReception(program, at) {
  return cueProgram(program, { ...cueMap.get('reception'), tracks: {}, duration: undefined }, at)
}

function transport(program, command, at) {
  const { channel, op: action, value } = command
  if (!channels.includes(channel)) return
  const previous = program.media[channel]
  const oldAsset = previous.asset && assets[previous.asset]
  const position = oldAsset ? mediaPosition(previous, at, oldAsset.duration) : 0
  let next = { ...previous, position, at }
  if (action === 'load' && allowed(assets, value) && assets[value].channel === channel) {
    next = track(channel, value, at, previous)
  } else if (!oldAsset && !['volume', 'mute', 'fade'].includes(action)) return
  else if (action === 'play') {
    next.playing = true
    if (position >= oldAsset.duration) next.position = 0
  } else if (action === 'pause') next.playing = false
  else if (action === 'restart') { next.position = 0; next.playing = true }
  else if (action === 'seek' && inRange(value, 0, oldAsset.duration)) next.position = value
  else if (action === 'loop' && typeof value === 'boolean') next.loop = value
  else if (action === 'mute' && typeof value === 'boolean') next.mute = value
  else if (action === 'volume' && inRange(value, 0, 1)) next.volume = value
  else if (action === 'fade' && inRange(value, 0, 2500)) next.fadeMs = value
  else return
  return { ...program, media: { ...program.media, [channel]: next } }
}

export function createShowControl({ onProgram, onScheduled, onDesk, startupYouTubeId, officialResults = null, clock = Date.now, lead = leadMs, actorById = () => undefined, presenterCast }) {
  const ceremony = newCeremony(officialResults, presenterCast)
  let pausedTracks = []
  let officialSuspended = null
  let program = initial(clock())
  if (isYouTubeId(startupYouTubeId)) {
    program = { ...program, slide: 'youtube', youtubeId: startupYouTubeId, camera: { ...program.camera, shot: 'screen' } }
  }
  let pending = null
  let tasks = null
  let autoTimer = null
  let revision = 0
  let programRevision = 0
  let auto = false
  let queue = showCues.map(cue => cue.id)
  let requests = []
  let audit = []
  const seen = new Map()

  const nextCue = () => cueMap.get(queue[queue.indexOf(program.scene.id) + 1])
  const desk = () => ({ revision, auto, queue, requests, audit, program, pending,
    officialAvailable: Boolean(officialResults), officialSuspended: Boolean(officialSuspended), ceremony: ceremony.desk(program.ceremony) })
  const publicPending = () => pending?.ceremony?.winner?.revealAt > clock() ? null : pending
  const preload = () => program.ceremony ? (program.ceremony.phase === 'reception' ? 'opening' : null) : nextCue()?.id ?? null
  const audience = () => ({ program, pending: publicPending(), preload: preload() })
  const publishDesk = () => onDesk(desk())

  function log(actor, action, result, at = clock(), id = randomUUID()) {
    audit = [...audit.slice(-79), { id, at, actor: actor?.name || 'Servidor', action, result }]
  }

  function planAuto() {
    clearTimeout(autoTimer)
    if (!auto || pending || program.ceremony) return
    const next = nextCue()
    const duration = program.scene.duration
    if (!next) { auto = false; return }
    if (duration === null) return
    const at = Math.max(clock(), program.scene.startedAt + duration - lead)
    autoTimer = setTimeout(() => scheduleCue(next, null, clock()), Math.max(0, at - clock()))
    autoTimer.unref?.()
  }

  function commit() {
    if (!pending) return
    if (clock() < pending.startsAt) {
      tasks = setTimeout(commit, Math.max(1, pending.startsAt - clock()))
      tasks.unref?.()
      return
    }
    program = pending
    pending = null
    onProgram(program, preload())
    planAuto()
    publishDesk()
  }

  function schedule(next, actor, action, issuedAt, at, transition) {
    revision++
    pending = { ...next, version: ++programRevision, eventId: randomUUID(), issuedAt, startsAt: at, transition }
    log(actor, action, 'OK', issuedAt, pending.eventId)
    if (publicPending()) onScheduled(pending)
    if (at <= clock()) commit()
    else {
      tasks = setTimeout(commit, at - clock())
      tasks.unref?.()
      publishDesk()
    }
  }

  function scheduleCue(cue, actor, now) {
    const at = now + lead
    schedule(cueProgram(program, cue, at), actor, 'TAKE ' + cue.name, now, at, fade(cue.transition, cue.transitionMs))
  }

  function reject(actor, action, code) {
    log(actor, action, code)
    publishDesk()
    return code
  }

  function deskUpdate(actor, action) {
    revision++
    log(actor, action, 'OK')
    planAuto()
    publishDesk()
    return null
  }

  const methods = new Set(['youtube', 'ceremony', 'take', 'next', 'order', 'auto', 'media', 'effect', 'stop', 'camera', 'lighting', 'approve', 'dismiss'])
  function command(actor, request) {
    const action = methods.has(request?.action) ? request.action : null
    if (actor?.role !== 'Director') return reject(actor, action ?? 'comando', 'FORBIDDEN')
    if (!action || !cleanId(request.id) || !Number.isSafeInteger(request.revision)) return reject(actor, action ?? 'comando', 'BAD_SHOW')
    const identity = actor.key + ':' + request.id
    if (seen.has(identity)) return reject(actor, action, 'DUPLICATE')
    seen.set(identity, true)
    if (seen.size > 512) seen.delete(seen.keys().next().value)
    if (request.revision !== revision) return reject(actor, action, 'STALE')

    if (action === 'ceremony' || action === 'approve' && program.ceremony) {
      if (action === 'approve' && !requests.some(item => item.id === request.requestId)) return reject(actor, action, 'BAD_SHOW')
      const next = ceremonyCommand(actor, action === 'approve' ? { op: 'advance' } : request)
      if (!next && action === 'approve') {
        requests = requests.filter(item => item.id !== request.requestId)
        publishDesk()
      }
      return next
    }
    if (program.ceremony && ['take', 'next', 'auto', 'order'].includes(action)) return reject(actor, action, 'CEREMONY_STATE')

    if (action === 'order') {
      if (!Array.isArray(request.order) || request.order.length !== showCues.length
        || new Set(request.order).size !== showCues.length || !request.order.every(id => cueMap.has(id))) {
        return reject(actor, action, 'BAD_SHOW')
      }
      queue = [...request.order]
      return deskUpdate(actor, action)
    }
    if (action === 'auto') {
      if (typeof request.enabled !== 'boolean') return reject(actor, action, 'BAD_SHOW')
      auto = request.enabled
      return deskUpdate(actor, action)
    }
    if (action === 'dismiss') {
      if (!requests.some(item => item.id === request.requestId)) return reject(actor, action, 'BAD_SHOW')
      requests = requests.filter(item => item.id !== request.requestId)
      return deskUpdate(actor, action)
    }
    if (action === 'stop') {
      clearTimeout(tasks)
      clearTimeout(autoTimer)
      pending = null
      auto = false
      const now = clock()
      if (program.ceremony && !program.ceremony.pausedAt) return ceremonyCommand(actor, { op: 'pause' })
      const media = Object.fromEntries(channels.map(channel => {
        const state = program.media[channel]
        return [channel, { ...state, position: mediaPosition(state, now, assets[state.asset]?.duration), at: now, playing: false, fadeMs: 220 }]
      }))
      schedule({ ...program, ...(program.slide === 'youtube' ? { slide: 'logo', screenAt: now } : {}), youtubeId: null, media, effects: [] }, actor, action, now, now, fade('cut', 0))
      return null
    }
    if (pending) return reject(actor, action, 'BUSY')
    const now = clock()
    if (action === 'take' || action === 'next' || action === 'approve') {
      const cue = action === 'take' ? cueMap.get(request.cueId) : nextCue()
      if (!cue || (request.draft !== undefined && (action !== 'take' || !validDraft(request.draft)))) {
        return reject(actor, action, 'BAD_SHOW')
      }
      if (action === 'approve') {
        if (!requests.some(item => item.id === request.requestId)) return reject(actor, action, 'BAD_SHOW')
        requests = requests.filter(item => item.id !== request.requestId)
      }
      clearTimeout(autoTimer)
      scheduleCue(request.draft ? { ...cue, ...request.draft } : cue, actor, now)
      return null
    }
    const at = now + lead
    const transition = fade('dissolve', 650)
    let next
    if (action === 'youtube') {
      if (request.youtubeId !== null && !isYouTubeId(request.youtubeId)) return reject(actor, action, 'BAD_SHOW')
      const camera = request.youtubeId
        ? changeCamera(program, 'screen', at, fade('cut', 0))
        : program.camera
      next = { ...program, youtubeId: request.youtubeId, camera }
      if (request.youtubeId === null && program.slide === 'youtube') next = { ...next, slide: 'logo', screenAt: at }
    } else if (action === 'media') {
      next = transport(program, request, at)
      if (next && request.channel === 'video' && request.op === 'load') {
        next = { ...next, slide: 'video', youtubeId: null, screenAt: at, screenTransition: transition }
      }
    } else if (action === 'lighting' && (request.preset === 'cycle' || lightingKeys.includes(request.preset))
      && range('intensity', request.intensity) && range('speed', request.speed) && inRange(request.transitionMs, 0, 2500)) {
      const lightingTransition = fade(request.transitionMs ? 'dissolve' : 'cut', request.transitionMs)
      const cycle = request.preset === 'cycle'
      const preset = cycle ? stageCycle[0].preset : request.preset
      const panorama = !cycle && program.lightCycle
        ? { ...program.panorama, at, previous: activePanorama(program, at), transition: lightingTransition }
        : program.panorama
      next = {
        ...program, ...light(program, preset, at, lightingTransition), panorama, lightCycle: cycle ? { at } : null,
        intensity: request.intensity, speed: request.speed, motionAt: at, motionSeconds: phaseAt(program, at),
      }
    } else if (action === 'camera' && allowed(shots, request.shot) && inRange(request.transitionMs, 0, 2500)) {
      next = { ...program, camera: changeCamera(program, request.shot, at,
        fade(request.transitionMs ? 'dissolve' : 'cut', request.transitionMs)) }
    } else if (action === 'effect' && allowed(specialEffects, request.kind) && inRange(request.duration, 800, 12000)) {
      next = { ...program, effects: effect(program, request.kind, request.duration, at) }
      if (request.kind === 'applause') next.media = { ...program.media, sfx: track('sfx', 'applause', at, program.media.sfx) }
    }
    if (!next) return reject(actor, action, 'BAD_SHOW')
    clearTimeout(autoTimer)
    const label = action === 'lighting' ? 'Iluminação ao vivo'
      : action === 'camera' ? 'Câmera · ' + shots[request.shot]
      : action === 'effect' ? 'Efeito · ' + specialEffects[request.kind] : action
    schedule(next, actor, label, now, at,
      action === 'lighting' ? next.lightTransition : transition)
    return null
  }

  function ceremonyCommand(actor, request) {
    if (pending && request.op !== 'pause') return reject(actor, 'cerimônia', 'BUSY')
    const now = clock()
    const at = ['pause', 'resume', 'cast', 'openpoll', 'closepoll', 'manualtie'].includes(request.op) ? now : now + lead
    const scene = request.scene
    if (scene !== undefined) {
      const phase = request.op === 'advance' ? previewPhase(program.ceremony) : request.op === 'phase' ? request.phase : null
      const defaults = phase && ceremonyDraft(phase)
      if (!defaults || scene?.phase !== phase || typeof scene.phaseScreen !== 'boolean' || !validDraft(scene.draft, { allowEmptyVideo: true })
        || (scene.phaseScreen && scene.draft.screen !== defaults.screen)
        || (program.ceremony?.mode === 'official' && phase === 'reveal' && !scene.phaseScreen)) {
        return reject(actor, 'Prévia da cerimônia', 'BAD_SHOW')
      }
    }
    if (request.op === 'exitofficial') {
      if (program.ceremony?.mode !== 'official') return reject(actor, 'Sair da cerimônia oficial', 'CEREMONY_STATE')
      const frozen = program.ceremony.pausedAt
      officialSuspended = {
        program: { ...pausedProgram(program, now), ceremony: { ...program.ceremony, pausedAt: frozen ?? now, collective: null } },
        tracks: frozen ? pausedTracks : channels.filter(channel => program.media[channel].playing),
      }
      pausedTracks = []
      clearTimeout(autoTimer)
      auto = false
      const reception = quietReception(program, now)
      schedule({ ...reception, ceremony: null }, actor, 'Sair da cerimônia oficial', now, now, reception.screenTransition)
      return null
    }
    if (request.op === 'restoreofficial') {
      if (!officialSuspended || program.ceremony?.mode === 'official') return reject(actor, 'Reabrir cerimônia oficial', 'CEREMONY_STATE')
      const stored = officialSuspended
      officialSuspended = null
      pausedTracks = stored.tracks
      clearTimeout(autoTimer)
      auto = false
      schedule(stored.program, actor, 'Reabrir cerimônia oficial', now, now, fade('cut', 0))
      return null
    }
    if (request.op === 'start' && request.mode === 'official' && officialSuspended) {
      return reject(actor, 'Iniciar cerimônia oficial', 'OFFICIAL_SUSPENDED')
    }
    const outcome = ceremony.command(program.ceremony, request, at, actorById)
    const label = request.op === 'manualtie' ? 'Desempate manual'
      : 'Cerimônia · ' + (typeof request.op === 'string' && /^[a-z]+$/.test(request.op) ? request.op.slice(0, 18) : 'comando')
    if (typeof outcome === 'string') return reject(actor, label, outcome)
    if (outcome.deskOnly) return deskUpdate(actor, label)
    clearTimeout(tasks)
    clearTimeout(autoTimer)
    if (outcome.scene || outcome.pause) auto = false
    const leavingRehearsal = request.op === 'finish' && program.ceremony?.mode === 'rehearsal'
    let next = outcome.scene ? ceremonyProgram(program, outcome.state, at, scene) : { ...program }
    if (leavingRehearsal) {
      next = quietReception(program, at)
      pausedTracks = []
    }
    if (outcome.pause) {
      pausedTracks = channels.filter(channel => program.media[channel].playing)
      next = pausedProgram(next, now)
    } else if (outcome.resume !== undefined) {
      if (next.lightCycle) {
        const shift = Math.min(outcome.resume, Math.max(0, at - next.lightCycle.at))
        next.lightCycle = { at: next.lightCycle.at + shift }
        next.motionAt += shift
      }
      next.screenAt += outcome.resume
      const panorama = next.panorama
      next.panorama = { ...panorama, at: panorama.at + outcome.resume,
        previous: panorama.previous ? { ...panorama.previous, at: panorama.previous.at + outcome.resume } : null }
      if (next.camera.startedAt < program.ceremony.pausedAt) {
        next.camera = { ...next.camera, startedAt: next.camera.startedAt + outcome.resume,
          previous: next.camera.previous ? { ...next.camera.previous, startedAt: next.camera.previous.startedAt + outcome.resume } : null }
      }
      next.scene = { ...next.scene, startedAt: next.scene.startedAt + outcome.resume }
      next.media = Object.fromEntries(channels.map(channel => [channel, { ...program.media[channel],
        at: now, playing: pausedTracks.includes(channel) && Boolean(program.media[channel].asset) }]))
      pausedTracks = []
    }
    if (outcome.screen) { next.screenAt = at; next.screenTransition = fade('dissolve', 420) }
    if (outcome.applause) next.media = { ...next.media, sfx: track('sfx', 'applause', at, next.media.sfx) }
    const transition = outcome.scene || leavingRehearsal ? next.screenTransition : fade('cut', 0)
    schedule({ ...next, ceremony: outcome.state }, actor, label, now, at, transition)
    return null
  }

  function voteTie(voter, request) {
    const reason = ceremony.vote(program.ceremony, voter, request)
    if (!reason) publishDesk()
    return reason
  }

  function respondToWinner(actor, answer) {
    if (pending) return 'BUSY'
    const state = ceremony.respond(program.ceremony, actor, answer)
    if (typeof state === 'string') return state
    const now = clock()
    schedule({ ...program, ceremony: state }, actor, 'Responder convocação', now, now, fade('cut', 0))
    return null
  }

  // Existing auditorium controls share the same authority and commit path.
  function legacy(actor, request) {
    if (actor?.role !== 'Director') return reject(actor, 'ajuste do auditório', 'FORBIDDEN')
    if (pending) return reject(actor, 'ajuste do auditório', 'BUSY')
    const now = clock()
    const { key, value } = request ?? {}
    const transition = fade('dissolve', 550)
    let next
    if (key === 'preset' && lightingKeys.includes(value)) {
      const transition = fade('dissolve', 1850)
      const panorama = program.lightCycle ? { ...program.panorama, at: now, previous: activePanorama(program, now), transition } : program.panorama
      next = { ...program, ...light(program, value, now, transition), panorama, lightCycle: null }
    } else if (key === 'slide' && value !== 'youtube' && allowed(screenItems, value)) {
      next = { ...program, slide: value, youtubeId: null, screenAt: now, screenTransition: transition, screenCopy: undefined }
      if (value === 'video') next.media = { ...program.media, video: { ...track('video', 'silent', now, program.media.video), loop: true } }
      else if (program.slide === 'video') next.media = { ...program.media, video: track('video', null, now, program.media.video) }
    } else if (key === 'intensity' && range(key, value)) next = { ...program, intensity: value }
    else if (key === 'speed' && range(key, value)) next = { ...program, speed: value, motionAt: now, motionSeconds: phaseAt(program, now) }
    else return reject(actor, 'ajuste do auditório', 'BAD_SHOW')
    clearTimeout(autoTimer)
    schedule(next, actor, 'ajuste do auditório', now, now, transition)
    return null
  }

  function requestNext(actor, onMark) {
    if (actor?.role !== 'Presenter' || !onMark) return reject(actor, 'solicitar avanço', 'FORBIDDEN')
    if (requests.some(item => item.presenter === actor.id)) return reject(actor, 'solicitar avanço', 'DUPLICATE')
    if (requests.length >= 20) return reject(actor, 'solicitar avanço', 'BUSY')
    requests = [...requests, { id: randomUUID(), presenter: actor.id, name: actor.name, at: clock() }]
    return deskUpdate(actor, 'solicitar avanço')
  }

  return { desk, audience, command, legacy, requestNext, reject, respondToWinner, voteTie,
    tieVoted: voter => ceremony.voted(program.ceremony, voter),
    ceremonyState: () => program.ceremony }
}
