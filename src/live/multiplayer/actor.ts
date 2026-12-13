import { spawn } from '../configuration'

export const actor = {
  position: [...spawn] as [number, number, number],
  yaw: 0,
  heading: 0,
  pitch: -0.025,
  gait: 0,
  moving: 0,
  walking: false,
  jumpAt: undefined as number | undefined,
}
