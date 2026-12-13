import type { Pose } from './protocol'
import { jumpHeight, wrapAngle } from './rules.mjs'

export interface TimedPose { at: number; value: Pose }
export interface AvatarPose {
  x: number; y: number; z: number
  yaw: number; heading?: number; moving: number; seated: boolean
  visible: boolean
}

export function poseAt(samples: readonly TimedPose[], at: number, out: AvatarPose) {
  if (!samples.length) { out.visible = false; return }
  let previous = samples[0]
  let next = previous
  for (const sample of samples) {
    next = sample
    if (sample.at >= at) break
    previous = sample
  }
  const span = next.at - previous.at
  const changeSeat = (previous.value[5] === 2) !== (next.value[5] === 2)
  const t = span > 0 ? Math.max(0, Math.min(1, (at - previous.at) / span)) : 0
  const [a, b] = changeSeat ? [t < 1 ? previous.value : next.value, t < 1 ? previous.value : next.value] : [previous.value, next.value]
  const blend = (index: 1 | 2 | 3) => (a[index] + (b[index] - a[index]) * t) / 1000
  out.x = blend(1)
  out.y = blend(2) + jumpHeight(a[7] ?? b[7], at)
  out.z = blend(3)
  out.yaw = a[4] / 1000 + wrapAngle((b[4] - a[4]) / 1000) * t
  const firstMoving = Number(a[5] === 1)
  out.moving = firstMoving + (Number(b[5] === 1) - firstMoving) * t
  out.seated = a[5] === 2
  const dx = b[1] - a[1]
  const dz = b[3] - a[3]
  if (!out.seated && out.moving > 0.15 && (dx || dz)) out.heading = Math.atan2(-dx, -dz)
  else if (out.moving <= 0.15 || out.seated) out.heading = undefined
  out.visible = true
}
