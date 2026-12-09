import { lightingPresets, type LightingLook, type LightingPreset } from './LightingPresets.ts'
import type { LightingCue } from './LightingState.ts'

export const cueTransitionMs = 1850
export const winnerReturnMs = 6300
export const winnerFinishedMs = 10200

export const unit = (value: number) => Math.max(0, Math.min(1, value))
export const mix = (from: number, to: number, amount: number) => from + (to - from) * amount
export const smooth = (value: number) => {
  const t = unit(value)
  return t * t * (3 - 2 * t)
}

export function cueBlend(ageMs: number) {
  return smooth(ageMs / cueTransitionMs)
}

export interface LightingMoment {
  look: LightingLook
  preset: LightingPreset
  gain: number
  expansion: number
  returnBlend: number
}

/** Evaluate using clock time so peers can resume an uninterrupted cue mid-animation. */
export function sampleLightingCue(cue: LightingCue, now: number, out: LightingMoment): LightingMoment {
  const age = Math.max(0, now - cue.startedAt)
  const { preset } = cue
  out.preset = preset
  out.look = lightingPresets[preset]
  out.gain = 1
  out.expansion = 1
  out.returnBlend = 0
  if (preset === 'nominees') out.gain = mix(0.66, 1, smooth(age / 4800))
  if (preset === 'suspense') out.gain = mix(0.45, 1, smooth(age / 9200))
  if (preset === 'winner') {
    out.expansion = smooth(age / 4300)
    out.gain = mix(0.62, 1, out.expansion)
    out.returnBlend = smooth((age - winnerReturnMs) / (winnerFinishedMs - winnerReturnMs))
  }
  return out
}

export function activeLightingPreset(cue: LightingCue, now: number): LightingPreset {
  return cue.preset === 'winner' && now - cue.startedAt >= winnerFinishedMs ? 'presentation' : cue.preset
}
