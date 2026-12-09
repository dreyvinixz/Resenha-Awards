import { createStore } from 'zustand/vanilla'
import { cameras, floorHeight, playerCamera, playerRadius, qualities, room, seating, slides, type CameraMode, type Slide, type Vec3 } from './configuration.ts'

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

export function createSeats(layout: typeof seating = seating): Seat[] {
  return Array.from({ length: layout.rows }, (_, rowIndex) => {
    const row = String.fromCharCode(65 + rowIndex)
    const z = layout.firstRowZ + rowIndex * layout.rowSpacing
    return Array.from({ length: layout.perSide * 2 }, (_, index): Seat => {
      const side = index < layout.perSide ? -1 : 1
      const offset = side < 0 ? layout.perSide - index - 1 : index - layout.perSide
      const x = side * (layout.firstSeatX + offset * layout.seatSpacing)
      const number = index + 1
      return { id: `${row}-${number}`, row, number, position: [x, 0, z], yaw: 0,
        anchor: [x, 0.47, z - 0.09], exit: [x, 0, z - 0.97], occupant: null }
    })
  }).flat()
}

export function nearestSeat(seats: readonly Seat[], x: number, z: number) {
  let nearest: Seat | undefined
  let best = 1.06
  for (const seat of seats) {
    const distance = Math.hypot(seat.position[0] - x, seat.position[2] - z)
    if (!seat.occupant && distance <= best) {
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
    if (seat.occupant || seats.some(item => item.occupant === command.participantId)
      || Math.abs(position[1] - seat.position[1]) > 0.3
      || Math.hypot(position[0] - seat.position[0], position[2] - seat.position[2]) > 1.06) return seats
  } else if (seat.occupant !== command.participantId) return seats

  return seats.map(item => item === seat ? { ...seat, occupant: command.type === 'sit' ? command.participantId : null } : item)
}

export function walkable(x: number, z: number, height: number, seats: readonly Seat[]) {
  if (Math.abs(x) > room.halfWidth - 0.66 || z < -13.15 || z > room.rear - 0.65) return false
  if (Math.abs(floorHeight(x, z) - height) > 0.25) return false
  if (Math.abs(x) > 7.1 && z < -11.2 && z > -13.15) return false
  return !seats.some(seat => Math.abs(seat.position[0] - x) < 0.46 + playerRadius
    && Math.abs(seat.position[2] - z) < 0.46 + playerRadius)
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
    show: { camera: 'overview', lighting: createLightingState(Date.now()), slide: 'logo', quality: 'medium', effects: true } as Presentation,
    seats: createSeats(layout) as readonly Seat[],
    seated: null as Seat | null,
    nearby: null as Seat | null,
    captured: false,
    position: [0, 0, 0] as Vec3,
    fps: 0,
    frameMs: 0,
    calls: 0,
    triangles: 0,
    video: 'idle' as 'idle' | 'loading' | 'playing' | 'error',
  }))
}

export const liveStore = createLiveStore()
export const participantId = 'local-participant'

export function direct(command: ShowCommand) {
  const { show } = liveStore.getState()
  if (command.type === 'camera' && !playerCamera(command.value) && document.pointerLockElement) {
    document.exitPointerLock()
  }
  liveStore.setState({ show: applyShowCommand(show, command) })
}
