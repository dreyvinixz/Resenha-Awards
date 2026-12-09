export type Vec3 = readonly [number, number, number]

export const room = { halfWidth: 14, front: -17, rear: 16, height: 10 }
export const screen = { position: [0, 5.05, -13.98] as Vec3, width: 13.6, height: 5.35 }
export const spawn: Vec3 = [0, 0, 11.3]

export const stageTiers = [
  { width: 18, front: -4.6, height: 0.21, radius: 1.4 },
  { width: 17.3, front: -5.03, height: 0.42, radius: 1.4 },
  { width: 16.6, front: -5.46, height: 0.63, radius: 1.4 },
  { width: 15.9, front: -5.89, height: 0.84, radius: 1.4 },
  { width: 25, front: -6.32, height: 1.05, radius: 1.6 },
] as const

export const seating = { rows: 4, perSide: 4, firstRowZ: 0.8, rowSpacing: 2.25, firstSeatX: 1.95, seatSpacing: 1.38 }
export const playerRadius = 0.27
export const stageBack = -16.5

export function roundedDistance(x: number, z: number, width: number, back: number, front: number, radius: number) {
  const qx = Math.abs(x) - width / 2 + radius
  const qz = Math.abs(z - (back + front) / 2) - (front - back) / 2 + radius
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - radius
}

export function floorHeight(x: number, z: number) {
  return stageTiers.reduce((height, tier) =>
    roundedDistance(x, z, tier.width, stageBack, tier.front, tier.radius) <= 0 ? tier.height : height, 0)
}

export const qualities = {
  low: { dpr: 0.75, shadowMap: 0, beams: false, particles: 0 },
  medium: { dpr: 1, shadowMap: 1024, beams: true, particles: 70 },
  high: { dpr: 1.65, shadowMap: 2048, beams: true, particles: 150 },
} as const

export const cameras = {
  overview: 'Auditório',
  first: 'Primeira pessoa',
  third: 'Terceira pessoa',
  stage: 'Palco',
  screen: 'Telão',
} as const
export type CameraMode = keyof typeof cameras
export const playerCamera = (camera: CameraMode) => camera === 'first' || camera === 'third'

export const lighting = {
  ceremony: { title: 'Cerimônia', blue: '#559cff', gold: '#ffc376', violet: '#a87cff', ambient: '#b5bbf2', intensity: 0.78 },
  rehearsal: { title: 'Ensaio', blue: '#a9d9ff', gold: '#ffe3b2', violet: '#adbfff', ambient: '#eff3ff', intensity: 1.3 },
  finale: { title: 'Finale', blue: '#657aff', gold: '#ffc47f', violet: '#e25eff', ambient: '#d0aaff', intensity: 0.67 },
} as const

export const slides = {
  logo: 'Logotipo',
  opening: 'Abertura',
  category: 'Categoria',
  gallery: 'Imagens',
  video: 'Vídeo local',
} as const
export type Slide = keyof typeof slides
