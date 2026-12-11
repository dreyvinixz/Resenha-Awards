import type { ActorAnimation, CharacterId } from '../multiplayer/protocol'
import type { AvatarPose } from '../multiplayer/interpolation'
import { createSeats } from '../multiplayer/rules.mjs'

const params = new URLSearchParams(location.search)
const count = Number(params.get('avatars'))
const local = import.meta.env.DEV && ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
export const demoPresenters = local && params.get('demo') === 'presenters'
export const benchmarkCount = local && [1, 8, 16, 32].includes(count) ? count : 0

export interface Fixture { pose: AvatarPose; id: CharacterId; animation: ActorAnimation }
const ids: CharacterId[] = ['visitor', 'jota', 'digo', 'thigas']
const states: ActorAnimation['clip'][] = ['SeatedIdle', 'SeatedClap', 'SeatedWave', 'SeatedCelebrate']
const seats = createSeats()
export const fixtures: Fixture[] = demoPresenters ? (['presenter1', 'presenter2'] as const).map((id, index) => ({
  pose: { x: index === 0 ? -1.25 : 1.25, y: 1.05, z: -7.2, yaw: Math.PI, moving: 0, seated: false, visible: true },
  id, animation: { clip: 'Speaking', at: index * 450, speed: 1 },
})) : seats.slice(0, benchmarkCount).map((seat, index) => ({
  pose: { x: seat.anchor[0], y: seat.anchor[1], z: seat.anchor[2], yaw: seat.yaw, moving: 0, seated: true, visible: true },
  id: ids[index % ids.length],
  animation: { clip: states[index % states.length], at: index * 138, speed: .85 + index % 5 * .07 },
}))
