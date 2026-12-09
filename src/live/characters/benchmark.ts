import type { ActorAnimation, CharacterId } from '../multiplayer/protocol'
import type { AvatarPose } from '../multiplayer/interpolation'
import { createSeats } from '../multiplayer/rules.mjs'

const count = Number(new URLSearchParams(location.search).get('avatars'))
export const benchmarkCount = import.meta.env.DEV && ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
  && [1, 8, 16, 32].includes(count) ? count : 0

export interface Fixture { pose: AvatarPose; id: CharacterId; animation: ActorAnimation }
const ids: CharacterId[] = ['visitor', 'jota', 'digo', 'thigas']
const states: ActorAnimation['clip'][] = ['SeatedIdle', 'SeatedClap', 'SeatedWave', 'SeatedCelebrate']
const seats = createSeats()
export const fixtures: Fixture[] = seats.slice(0, benchmarkCount).map((seat, index) => ({
  pose: { x: seat.anchor[0], y: seat.anchor[1], z: seat.anchor[2], yaw: seat.yaw, moving: 0, seated: true, visible: true },
  id: ids[index % ids.length],
  animation: { clip: states[index % states.length], at: index * 138, speed: .85 + index % 5 * .07 },
}))
