import type { Ceremony } from '../ceremony/model'
import { liftAvatars } from '../ceremony/lift.mjs'
import { channels, effectDurations } from './catalog.mjs'
import type { Channel, Draft, Program, Track } from './model'

export interface PreviewCue {
  id: string
  name: string
  draft: Draft
  ceremony?: Ceremony | null
}

export function previewProgram(cue: PreviewCue, version: number, at: number): Program {
  const { draft } = cue
  const eventId = 'preview-' + version
  const transition = { type: 'cut', ms: 0 } as const
  const media = Object.fromEntries(channels.map(channel => {
    const asset = channel === 'video' && draft.screen === 'video' ? draft.tracks.video ?? null : null
    return [channel, { asset, playing: Boolean(asset), at, position: 0, loop: true, volume: 0, mute: true, fadeMs: 0 }]
  })) as Record<Channel, Track>
  const state = cue.ceremony
  const ceremony = state ? { ...state, pausedAt: null, poll: null, lift: state.phase === 'entrance'
    ? { id: eventId, at, slots: liftAvatars.map(avatar => ({ id: null, avatar })) } : null } : null

  return {
    version, eventId, issuedAt: at, startsAt: at, transition,
    scene: { id: cue.id, name: cue.name, startedAt: at, duration: null },
    slide: draft.screen, screenAt: at, screenTransition: transition, screenCopy: draft.copy,
    youtubeId: draft.screen === 'youtube' ? draft.youtubeId : null,
    panorama: { look: draft.panorama ?? 'bronze', at, previous: null, transition },
    cue: { preset: draft.light, startedAt: at }, previous: null, lightTransition: transition,
    intensity: draft.intensity, speed: draft.speed, motionAt: at, motionSeconds: 0,
    camera: { shot: draft.camera, startedAt: at, previous: null, transition },
    media, ceremony,
    effects: draft.effect ? [{ id: eventId, kind: draft.effect, at, until: at + effectDurations[draft.effect] }] : [],
  }
}
