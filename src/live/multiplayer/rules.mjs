import { awardMarks } from '../ceremony/catalog.mjs'
import { nearMark, screenItems } from '../show/catalog.mjs'

/** @typedef {[number, number, number]} Position */

export const liveSocketPath = '/socket.io/live'
export const room = { halfWidth: 14, front: -17, rear: 16, height: 10 }
export const stageTiers = [
  { width: 18, front: -4.6, height: 0.21, radius: 1.4 },
  { width: 17.3, front: -5.03, height: 0.42, radius: 1.4 },
  { width: 16.6, front: -5.46, height: 0.63, radius: 1.4 },
  { width: 15.9, front: -5.89, height: 0.84, radius: 1.4 },
  { width: 25, front: -6.32, height: 1.05, radius: 1.6 },
]
export const seating = { rows: 4, perSide: 4, firstRowZ: 0.8, rowSpacing: 2.25, firstSeatX: 1.95, seatSpacing: 1.38 }
export const stageBack = -16.5
export const playerSpeed = 3.4
export const seatReach = 1.06
const backgroundSeats = new Set(['C-1', 'C-2', 'C-3', 'C-6', 'C-7', 'C-8', 'D-1', 'D-2', 'D-7', 'D-8'])
export const hasBackgroundSpectator = id => backgroundSeats.has(id)
export const jumpDuration = 580

/** @param {number | undefined} start @param {number} now */
export function jumpHeight(start, now) {
  if (start === undefined || now <= start || now >= start + jumpDuration) return 0
  const progress = (now - start) / jumpDuration
  return 2.8 * progress * (1 - progress)
}
export const lightingKeys = /** @type {const} */ (['reception', 'presentation', 'nominees', 'suspense', 'winner', 'music', 'blackout'])
export const slides = screenItems

/** @returns {{id:string, row:string, number:number, position:Position, yaw:number, anchor:Position, exit:Position, occupant:string|null}[]} */
export function createSeats(layout = seating) {
  return Array.from({ length: layout.rows }, (_, rowIndex) => {
    const row = String.fromCharCode(65 + rowIndex)
    const z = layout.firstRowZ + rowIndex * layout.rowSpacing
    return Array.from({ length: layout.perSide * 2 }, (_, index) => {
      const side = index < layout.perSide ? -1 : 1
      const offset = side < 0 ? layout.perSide - index - 1 : index - layout.perSide
      const x = side * (layout.firstSeatX + offset * layout.seatSpacing)
      const number = index + 1
      return { id: `${row}-${number}`, row, number, position: [x, 0, z], yaw: 0,
        anchor: [x, 0.47, z - 0.09], exit: [x, 0, z - 0.97], occupant: null }
    })
  }).flat()
}

/** @param {number} x @param {number} z */
export function floorHeight(x, z) {
  return stageTiers.reduce((height, tier) => {
    const qx = Math.abs(x) - tier.width / 2 + tier.radius
    const qz = Math.abs(z - (stageBack + tier.front) / 2) - (tier.front - stageBack) / 2 + tier.radius
    const distance = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - tier.radius
    return distance <= 0 ? tier.height : height
  }, 0)
}

/** @param {number} x @param {number} z @param {number} height @param {readonly {position: readonly number[]}[]} seats */
export function walkable(x, z, height, seats, privileged = false) {
  return canTraverse(x, z, height, seats, privileged, false)
}

export function canTraverse(x, z, height, seats, privileged = false, rehearsal = false) {
  if (rehearsal && height < .95 && floorHeight(x, z) >= .95 && !privileged) return false
  if (!privileged && (!rehearsal || height < .95) && nearMark(x, z)) return false
  if (rehearsal && Math.hypot(x - awardMarks.stand.x, z - awardMarks.stand.z) < .44) return false
  if (Math.abs(x) > room.halfWidth - 0.66 || z < -13.15 || z > room.rear - 0.65) return false
  if (Math.abs(floorHeight(x, z) - height) > 0.25) return false
  if (Math.abs(x) > 7.1 && z < -11.2 && z > -13.15) return false
  return !seats.some(seat => Math.abs(seat.position[0] - x) < 0.73 && Math.abs(seat.position[2] - z) < 0.73)
}

/** @param {Position} position @param {{forward:number, strafe:number, yaw:number}} input @param {number} dt @param {readonly {position: readonly number[]}[]} seats */
export function move(position, { forward, strafe, yaw }, dt, seats, privileged = false, rehearsal = false) {
  if ((!forward && !strafe) || dt <= 0) return false
  const steps = Math.ceil(dt * 90)
  const distance = dt * playerSpeed / (Math.max(1, Math.hypot(forward, strafe)) * steps)
  const dx = (strafe * Math.cos(yaw) - forward * Math.sin(yaw)) * distance
  const dz = (-strafe * Math.sin(yaw) - forward * Math.cos(yaw)) * distance
  const [oldX, , oldZ] = position
  for (let i = 0; i < steps; i++) {
    if (canTraverse(position[0] + dx, position[2], position[1], seats, privileged, rehearsal)) {
      position[0] += dx
      position[1] = floorHeight(position[0], position[2])
    }
    if (canTraverse(position[0], position[2] + dz, position[1], seats, privileged, rehearsal)) {
      position[2] += dz
      position[1] = floorHeight(position[0], position[2])
    }
  }
  return Math.hypot(position[0] - oldX, position[2] - oldZ) > 0.0001
}

/** @param {number} angle */
export const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle))

/** Schedule against a monotonic deadline instead of accumulating timer jitter.
 * @param {number} hz @param {() => void} step
 */
export function scheduleTicks(hz, step) {
  const period = 1000 / hz
  let due = performance.now() + period
  let stopped = false
  let timer
  function plan() {
    timer = setTimeout(run, Math.max(1, Math.ceil(due - performance.now())))
    timer.unref?.()
  }
  function run() {
    if (stopped) return
    step()
    if (stopped) return
    due += period
    if (due < performance.now() - period) due = performance.now() + period
    plan()
  }
  plan()
  return () => { stopped = true; clearTimeout(timer) }
}
