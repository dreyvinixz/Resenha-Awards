import { lightingKeys } from '../multiplayer/rules.mjs'

export type LightingPreset = typeof lightingKeys[number]

export interface LightingPalette {
  left: number
  right: number
  key: number
  ambient: number
  trim: number
}

export interface LightingLook {
  title: string
  palette: LightingPalette
  ambient: number
  audience: number
  key: number
  side: number
  beam: number
  width: number
  stair: number
  architecture: number
  aim: readonly [readonly [number, number], readonly [number, number], readonly [number, number]]
  sweep: number
  depth: number
  rate: number
}

export const lightingPresets = {
  reception: {
    title: 'Reception',
    palette: { left: 0x559cff, right: 0xa87cff, key: 0xffc376, ambient: 0xb5bbf2, trim: 0x6da5ff },
    ambient: 1.93, audience: 0.78, key: 0.78, side: 0.78, beam: 1, width: 1, stair: 1, architecture: 1,
    aim: [[5.2, -6.7], [2.1, -4.3], [0.7, -10.4]], sweep: 2, depth: 6.4, rate: 0.30,
  },
  presentation: {
    title: 'Presentation',
    palette: { left: 0xffd8a5, right: 0xffbe82, key: 0xffead1, ambient: 0xe1d3ca, trim: 0xeab57b },
    ambient: 1.44, audience: 0.19, key: 1.18, side: 0.65, beam: 0.92, width: 0.82, stair: 0.78, architecture: 0.64,
    aim: [[8.9, -10.5], [3.1, -9.7], [1.1, -8.4]], sweep: 0.52, depth: 0.48, rate: 0.36,
  },
  nominees: {
    title: 'Nominees',
    palette: { left: 0x62bbff, right: 0xbc86ff, key: 0xffd7ad, ambient: 0xb9b8ef, trim: 0x8ebdff },
    ambient: 1.58, audience: 0.37, key: 0.91, side: 0.96, beam: 1.14, width: 0.82, stair: 0.88, architecture: 1.13,
    aim: [[6.3, -11.8], [3.8, -11.55], [1.72, -12.4]], sweep: 2.3, depth: 0.91, rate: 0.70,
  },
  suspense: {
    title: 'Suspense',
    palette: { left: 0x415cdd, right: 0xab69e8, key: 0xcad6ff, ambient: 0x626ea3, trim: 0x536fb3 },
    ambient: 0.83, audience: 0.13, key: 0.81, side: 0.37, beam: 0.94, width: 0.43, stair: 0.45, architecture: 0.52,
    aim: [[4.5, -8.9], [2.6, -10.6], [0.75, -11.6]], sweep: 0.86, depth: 1.18, rate: 0.44,
  },
  winner: {
    title: 'Winner Reveal',
    palette: { left: 0xffb759, right: 0xffc37b, key: 0xffdfa2, ambient: 0xf9dbba, trim: 0xf1ab62 },
    ambient: 1.63, audience: 0.49, key: 1.34, side: 1.03, beam: 1.37, width: 1.08, stair: 1.08, architecture: 1.18,
    aim: [[8.2, -4.25], [5.9, -5.9], [2.65, -8.8]], sweep: 0.86, depth: 1.85, rate: 0.60,
  },
  music: {
    title: 'Music Reactive',
    palette: { left: 0x4899ff, right: 0xcc76ff, key: 0xffc489, ambient: 0xafaff0, trim: 0x7d92ff },
    ambient: 1.46, audience: 0.45, key: 0.73, side: 0.75, beam: 1.04, width: 0.91, stair: 0.86, architecture: 0.91,
    aim: [[5.75, -5.3], [3.05, -4.1], [1.25, -9.1]], sweep: 2.6, depth: 6.9, rate: 0.66,
  },
  blackout: {
    title: 'Blackout',
    palette: { left: 0x3955a4, right: 0x574591, key: 0xb4a0d1, ambient: 0x7985b1, trim: 0x456ea6 },
    ambient: 0.25, audience: 0.04, key: 0, side: 0, beam: 0, width: 0.62, stair: 0.17, architecture: 0.04,
    aim: [[5.2, -9], [2.8, -10], [1.1, -11]], sweep: 0, depth: 0, rate: 0,
  },
} as const satisfies Record<LightingPreset, LightingLook>
