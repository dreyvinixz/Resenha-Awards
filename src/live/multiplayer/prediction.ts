import { move } from './rules.mjs'

export interface MovementInput { forward: number; strafe: number; yaw: number }
export interface TimedInput extends MovementInput { at: number }

export function replayMovement(
  position: [number, number, number], acknowledged: TimedInput, sent: Iterable<TimedInput>,
  current: TimedInput, until: number, seats: Parameters<typeof move>[3], privileged: boolean, ceremony: boolean,
) {
  if (until - acknowledged.at > 500) return
  let active = acknowledged
  for (const sample of sent) {
    if (sample.at <= active.at) continue
    if (sample.at >= until) break
    move(position, active, (sample.at - active.at) / 1000, seats, privileged, ceremony)
    active = sample
  }
  if (current.at > active.at && current.at < until) {
    move(position, active, (current.at - active.at) / 1000, seats, privileged, ceremony)
    active = current
  }
  move(position, active, (until - active.at) / 1000, seats, privileged, ceremony)
}
