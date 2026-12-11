export type Vec3 = readonly [number, number, number]

import { slides } from './multiplayer/rules.mjs'
export { floorHeight, room, seating, stageBack, stageTiers, slides } from './multiplayer/rules.mjs'

export const screen = { position: [0, 5.05, -13.98] as Vec3, width: 13.6, height: 5.35 }
export const spawn: Vec3 = [0, 0, 11.3]

export const qualities = {
  low: { dpr: 0.75, shadowMap: 0, beams: false, particles: 0 },
  medium: { dpr: 1, shadowMap: 1024, beams: true, particles: 70 },
  high: { dpr: 1.65, shadowMap: 2048, beams: true, particles: 150 },
} as const

export const cameras = {
  official: 'Câmera oficial',
  first: '1ª pessoa',
  third: '3ª pessoa',
} as const
export type CameraMode = keyof typeof cameras
export const cameraModes = Object.keys(cameras) as CameraMode[]

export type Slide = keyof typeof slides
