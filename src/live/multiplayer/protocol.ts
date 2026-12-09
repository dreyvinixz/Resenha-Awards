import type { Slide } from '../configuration'
import type { DeskRequest, DeskState, Program } from '../show/model'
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
export type SharedPresentation = Program
export interface Welcome {
  self: string
  role: Role
  hz: number
  roster: Roster
  frame: Frame
  presentation: SharedPresentation
  pending: Program | null
  preload: string | null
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
  'show:scheduled': (state: Program) => void
  'show:preload': (cueId: string | null) => void
  'show:desk': (state: DeskState) => void
  'show:welcome': (data: { desk: DeskState; roster: Roster; at: number }) => void
  'room:closed': (reason: string) => void
}

export interface ClientEvents {
  'room:input': (input: [number, number, number, number]) => void
  'room:seat': (request: { action: 'sit' | 'stand'; id?: string }, ack: (result: Ack) => void) => void
  'room:show': (request: SharedCommand, ack: (result: Ack) => void) => void
  'show:command': (request: DeskRequest, ack: (result: Ack) => void) => void
  'show:request': (ack: (result: Ack) => void) => void
  'room:clock': (ack: (now: number) => void) => void
}
