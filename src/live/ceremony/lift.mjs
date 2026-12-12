import { marks } from '../show/catalog.mjs'

export const liftMarks = marks.map(mark => ({ ...mark, y: 1.05, radius: 1.14 }))
export const liftAvatars = /** @type {const} */ (['presenter1', 'presenter2'])
export const liftYaw = Math.PI
export const liftRiseMs = 3300
export const liftSmokeMs = 4500
export const liftDepth = 2.05

/**
 * @param {{ at: number }} lift
 * @param {number | null} pausedAt
 * @param {number} now
 */
export function liftElapsed(lift, pausedAt, now) {
  return (pausedAt ?? now) - lift.at
}

/** @param {number} elapsed */
export function liftOffset(elapsed) {
  const t = Math.max(0, Math.min(1, (elapsed - 360) / (liftRiseMs - 360)))
  return (t * t * (3 - 2 * t) - 1) * liftDepth
}

/**
 * @param {{ lift?: { at: number, slots: ReadonlyArray<{id: string | null} | null> } | null, pausedAt: number | null } | null | undefined} ceremony
 * @param {string | null} id
 * @param {number} now
 */
export function ridingLift(ceremony, id, now) {
  if (!id || !ceremony?.lift) return -1
  const elapsed = liftElapsed(ceremony.lift, ceremony.pausedAt, now)
  return elapsed >= 0 && elapsed < liftRiseMs ? ceremony.lift.slots.findIndex(slot => slot?.id === id) : -1
}
