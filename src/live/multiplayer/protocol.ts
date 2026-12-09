import type { Slide } from '../configuration'
import type { LightingCue } from '../lighting/LightingState'
import type { LightingPreset } from '../lighting/LightingPresets'

export type Role = 'Participant' | 'Presenter' | 'Director'
export interface Person {
  id: string
  name: string
  role: Role
  avatar: 'helmet'
  connected: boolean
  seatId: string | null
}

export interface Roster {
  version: number
  capacity: number
  people: Person[]
  occupied: number
}

export type Pose = [id: string, x: number, y: number, z: number, yaw: number, animation: 0 | 1 | 2, input: number]
export interface Frame { tick: number; at: number; poses: Pose[] }
export interface SharedPresentation {
  version: number
  slide: Slide
  cue: LightingCue
  previous: LightingCue | null
  intensity: number
  speed: number
  motionAt: number
  motionSeconds: number
}
export interface Welcome {
  self: string
  role: Role
  hz: number
  roster: Roster
  frame: Frame
  presentation: SharedPresentation
}

export type SharedCommand =
  | { key: 'preset'; value: LightingPreset }
  | { key: 'slide'; value: Slide }
  | { key: 'intensity' | 'speed'; value: number }

export type Ack = { ok: true } | { ok: false; code: string }

export interface ServerEvents {
  'room:welcome': (welcome: Welcome) => void
  'room:state': (state: Roster) => void
  'room:frame': (frame: Frame) => void
  'room:pose': (frame: Frame) => void
  'room:show': (state: SharedPresentation) => void
  'room:closed': (reason: string) => void
}

export interface ClientEvents {
  'room:input': (input: [number, number, number, number]) => void
  'room:seat': (request: { action: 'sit' | 'stand'; id?: string }, ack: (result: Ack) => void) => void
  'room:show': (request: SharedCommand, ack: (result: Ack) => void) => void
  'room:clock': (ack: (now: number) => void) => void
}
