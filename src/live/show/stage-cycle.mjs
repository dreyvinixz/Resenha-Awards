export const cyclePhaseMs = 8000
export const cycleFadeMs = 1850

export const stageCycle = /** @type {const} */ ([
  { preset: 'reception', look: 'bronze' },
  { preset: 'music', look: 'prism' },
  { preset: 'presentation', look: 'pearl' },
  { preset: 'nominees', look: 'cobalt' },
  { preset: 'winner', look: 'gold' },
  { preset: 'suspense', look: 'indigo' },
])

/** @param {number} start @param {number} now */
export function sampleStageCycle(start, now) {
  const elapsed = Math.max(0, now - start)
  const step = Math.floor(elapsed / cyclePhaseMs)
  const index = step % stageCycle.length
  const startedAt = start + step * cyclePhaseMs
  const t = Math.min(1, (elapsed % cyclePhaseMs) / cycleFadeMs)
  return {
    current: stageCycle[index],
    previous: step ? stageCycle[(index + stageCycle.length - 1) % stageCycle.length] : null,
    startedAt,
    blend: t * t * (3 - 2 * t),
  }
}
