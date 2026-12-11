import type { ActorAnimation } from '../multiplayer/protocol'
import type { Seat } from '../state'
import { clips } from './catalog.mjs'

const ease = (t: number) => t * t * (3 - 2 * t)
export function seatMotion(animation: ActorAnimation, now: number, seats: readonly Seat[]) {
  if (!animation.seat || !animation.until || now >= animation.until) return null
  const seat = seats.find(item => item.id === animation.seat)
  if (!seat) return null
  const sitting = animation.clip === 'SitDown'
  const elapsed = Math.max(0, now - animation.at)
  const progress = Math.min(1, (elapsed + (animation.phase ?? 0) * 1000) / clips[sitting ? 'SitDown' : 'StandUp'])
  const travel = Math.min(1, elapsed / (animation.until - animation.at))
  const standMove = sitting ? 0 : ease(Math.max(0, (travel - 0.34) / 0.66))
  return {
    floor: seat.position[1],
    x: seat.anchor[0] + (seat.exit[0] - seat.anchor[0]) * standMove,
    z: seat.anchor[2] + (seat.exit[2] - seat.anchor[2]) * standMove,
    blend: ease(sitting ? progress : 1 - progress),
  }
}
