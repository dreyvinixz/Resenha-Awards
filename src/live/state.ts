import { createStore } from 'zustand/vanilla'
import { showStore } from './show/showState.ts'
import { cameras, qualities, seating, slides, type CameraMode, type Slide, type Vec3 } from './configuration.ts'
import { createSeats, hasBackgroundSpectator, seatReach } from './multiplayer/rules.mjs'

export { createSeats, walkable } from './multiplayer/rules.mjs'

import { createLightingState, selectLightingPreset, setLightingParameter, type LightingSetting, type LightingState } from './lighting/LightingState.ts'
import type { LightingPreset } from './lighting/LightingPresets.ts'

export interface Seat {
  readonly id: string
  readonly row: string
  readonly number: number
  readonly position: Vec3
  readonly yaw: number
  readonly anchor: Vec3
  readonly exit: Vec3
  readonly occupant: string | null
}

export function nearestSeat(seats: readonly Seat[], x: number, z: number) {
  let nearest: Seat | undefined
  let best = seatReach
  for (const seat of seats) {
    const distance = Math.hypot(seat.position[0] - x, seat.position[2] - z)
    if (!seat.occupant && !hasBackgroundSpectator(seat.id) && distance <= best) {
      nearest = seat
      best = distance
    }
  }
  return nearest
}

// The local controller supplies the position. A server can apply this command
// to its own authoritative position and occupancy snapshot.
export type SeatCommand = { type: 'sit' | 'stand'; seatId: string; participantId: string }
export function applySeatCommand(seats: readonly Seat[], command: SeatCommand, position: Vec3): readonly Seat[] {
  const seat = seats.find(item => item.id === command.seatId)
  if (!seat) return seats
  if (command.type === 'sit') {
    if (seat.occupant || hasBackgroundSpectator(seat.id) || seats.some(item => item.occupant === command.participantId)
      || Math.abs(position[1] - seat.position[1]) > 0.3
      || Math.hypot(position[0] - seat.position[0], position[2] - seat.position[2]) > seatReach) return seats
  } else if (seat.occupant !== command.participantId) return seats

  return seats.map(item => item === seat ? { ...seat, occupant: command.type === 'sit' ? command.participantId : null } : item)
}

export interface Presentation {
  camera: CameraMode
  lighting: LightingState
  slide: Slide
  quality: keyof typeof qualities
  effects: boolean
}

export type ShowCommand =
  | { type: 'camera'; value: CameraMode }
  | { type: 'lighting'; value: LightingPreset; at: number }
  | { type: 'lightingParameter'; value: LightingSetting; at: number }
  | { type: 'slide'; value: Slide }
  | { type: 'quality'; value: keyof typeof qualities }
  | { type: 'effects'; value: boolean }

export function applyShowCommand(show: Presentation, command: ShowCommand): Presentation {
  switch (command.type) {
    case 'camera': return Object.hasOwn(cameras, command.value) ? { ...show, camera: command.value } : show
    case 'lighting':
    case 'lightingParameter': {
      const next = command.type === 'lighting'
        ? selectLightingPreset(show.lighting, command.value, command.at)
        : setLightingParameter(show.lighting, command.value, command.at)
      return next === show.lighting ? show : { ...show, lighting: next }
    }
    case 'slide': return Object.hasOwn(slides, command.value) ? { ...show, slide: command.value } : show
    case 'quality': return Object.hasOwn(qualities, command.value) ? { ...show, quality: command.value } : show
    case 'effects': return typeof command.value === 'boolean' ? { ...show, effects: command.value } : show
    default: return show
  }
}

export function createLiveStore(layout = seating) {
  return createStore(() => ({
    show: { camera: 'official', lighting: createLightingState(Date.now()), slide: 'logo', quality: 'medium', effects: true } as Presentation,
    seats: createSeats(layout) as readonly Seat[],
    seated: null as Seat | null,
    nearby: null as Seat | null,
    captured: false,
    position: [0, 0, 0] as Vec3,
    fps: 0,
    frameMs: 0,
    calls: 0,
    triangles: 0,
    video: 'idle' as 'idle' | 'loading' | 'playing' | 'paused' | 'error',
  }))
}

export const liveStore = createLiveStore()

export function direct(command: ShowCommand) {
  const { show } = liveStore.getState()
  if (command.type === 'camera') {
    if (showStore.getState().youtubeFocus !== null) showStore.setState({ youtubeFocus: null })
    if (command.value === 'official' && document.pointerLockElement) document.exitPointerLock()
  }
  liveStore.setState({ show: applyShowCommand(show, command) })
}
