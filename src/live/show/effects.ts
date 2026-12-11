import type { Effect, Program } from './model'

export function effectWeight(program: Program | null, kind: Effect, now: number) {
  const cue = program?.effects.find(effect => effect.kind === kind && now >= effect.at && now < effect.until)
  if (!cue) return 0
  const attack = Math.min(1, (now - cue.at) / 370)
  const release = Math.min(1, (cue.until - now) / 680)
  return attack * release
}
