import { lightingPresets, type LightingPreset } from './LightingPresets.ts'

export interface LightingSettings {
  intensity: number
  speed: number
  atmosphere: number
  sensitivity: number
  reactive: boolean
  motion: 'system' | 'reduced' | 'full'
}

export type LightingSetting = { [K in keyof LightingSettings]: { key: K; value: LightingSettings[K] } }[keyof LightingSettings]

export interface LightingCue {
  preset: LightingPreset
  startedAt: number
}

export interface LightingState {
  cue: LightingCue
  previous: LightingCue | null
  settings: LightingSettings
  motionAt: number
  motionSeconds: number
}

export const parameterBounds = {
  intensity: [0.15, 1.4],
  speed: [0.25, 1.8],
  atmosphere: [0, 1.4],
  sensitivity: [0.25, 1.8],
} as const

export function createLightingState(at: number): LightingState {
  return {
    cue: { preset: 'reception', startedAt: at },
    previous: null,
    settings: { intensity: 1, speed: 1, atmosphere: 1, sensitivity: 1, reactive: true, motion: 'system' },
    motionAt: at,
    motionSeconds: 0,
  }
}

export function lightingMotionTime(state: LightingState, at: number) {
  return state.motionSeconds + Math.max(0, at - state.motionAt) * state.settings.speed / 1000
}

export function selectLightingPreset(state: LightingState, preset: LightingPreset, at: number): LightingState {
  if (!Object.hasOwn(lightingPresets, preset) || !Number.isFinite(at) || at < state.cue.startedAt) return state
  return { ...state, cue: { preset, startedAt: at }, previous: state.cue }
}

export function setLightingParameter(state: LightingState, change: LightingSetting, at: number): LightingState {
  if (!Object.hasOwn(state.settings, change.key) || !Number.isFinite(at) || at < state.motionAt) return state
  const { key, value } = change
  if (key === 'reactive') return typeof value === 'boolean' ? { ...state, settings: { ...state.settings, reactive: value } } : state
  if (key === 'motion') return ['system', 'reduced', 'full'].includes(value) ? { ...state, settings: { ...state.settings, motion: value } } : state
  if (!Number.isFinite(value)) return state
  const [min, max] = parameterBounds[key]
  const settings = { ...state.settings, [key]: Math.max(min, Math.min(max, value)) }
  return key === 'speed'
    ? { ...state, settings, motionAt: at, motionSeconds: lightingMotionTime(state, at) }
    : { ...state, settings }
}
