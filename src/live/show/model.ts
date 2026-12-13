import type { LightingCue } from '../lighting/LightingState'
import type { LightingPreset } from '../lighting/LightingPresets'
import type { Slide } from '../configuration'
import type { Ceremony, CeremonyCommand, CeremonyPreview, Phase } from '../ceremony/model'
import type { ShowCue } from './cues.mjs'
import type { stageLooks } from './panorama-catalog.mjs'
import { assets, channels, shots, specialEffects } from './catalog.mjs'

export type Channel = typeof channels[number]
export type AssetId = keyof typeof assets
export type Shot = keyof typeof shots
export type Effect = keyof typeof specialEffects
export type Transition = { type: 'cut' | 'dissolve'; ms: number }
export type StageLook = keyof typeof stageLooks
export interface PanoramaCue {
  look: StageLook; at: number; previous: { look: StageLook; at: number } | null; transition: Transition
}
export interface Track {
  asset: AssetId | null; at: number; playing: boolean; position: number
  loop: boolean; volume: number; mute: boolean; fadeMs: number
}
export interface CameraShot { shot: Shot; startedAt: number; transition: Transition }
export interface ShowEvent { id: string; kind: Effect; at: number; until: number }
export interface Program {
  version: number; eventId: string; issuedAt: number; startsAt: number; transition: Transition
  scene: { id: string; name: string; startedAt: number; duration: number | null }
  youtubeId?: string | null
  panorama?: PanoramaCue
  ceremonyArt?: boolean
  lightCycle?: { at: number } | null
  slide: Slide; screenAt: number; screenTransition: Transition; screenCopy?: { title: string; subtitle: string }
  cue: LightingCue; previous: LightingCue | null; lightTransition: Transition
  intensity: number; speed: number; motionAt: number; motionSeconds: number
  camera: CameraShot & { previous: CameraShot | null }
  media: Record<Channel, Track>; effects: ShowEvent[]
  ceremony?: Ceremony | null
}
export type Draft = Omit<ShowCue, 'id' | 'name' | 'duration'>
export interface DeskState {
  revision: number; auto: boolean; queue: string[]
  requests: { id: string; presenter: string; name: string; at: number }[]
  audit: { id: string; at: number; actor: string; action: string; result: string }[]
  program: Program; pending: Program | null
  officialAvailable: boolean
  officialSuspended?: boolean
  ceremony: CeremonyPreview | null
}
export type DeskAction =
  | { action: 'youtube'; youtubeId: string | null }
  | ({ action: 'ceremony'; scene?: { phase: Phase; draft: Draft; phaseScreen: boolean } } & CeremonyCommand)
  | { action: 'take'; cueId: string; draft?: Draft }
  | { action: 'next' | 'stop' }
  | { action: 'auto'; enabled: boolean }
  | { action: 'order'; order: string[] }
  | { action: 'approve' | 'dismiss'; requestId: string }
  | { action: 'camera'; shot: Shot; transitionMs: number }
  | { action: 'lighting'; preset: LightingPreset | 'cycle'; intensity: number; speed: number; transitionMs: number }
  | { action: 'effect'; kind: Effect; duration: number }
  | { action: 'media'; channel: Channel; op: 'play' | 'pause' | 'restart' | 'seek' | 'loop' | 'mute' | 'volume' | 'fade' | 'load'; value?: number | boolean | AssetId }
export type DeskRequest = DeskAction & { id: string; revision: number }
