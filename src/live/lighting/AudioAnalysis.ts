export interface AudioBands {
  bass: number
  mid: number
  treble: number
  energy: number
  beat: number
}

export const silentBands: Readonly<AudioBands> = { bass: 0, mid: 0, treble: 0, energy: 0, beat: 0 }

export function damp(current: number, target: number, response: number, dt: number) {
  return current + (target - current) * (1 - Math.exp(-response * dt))
}

export function measureSpectrum(spectrum: Float32Array, hzPerBin: number, wave: Float32Array, out: AudioBands) {
  const band = (low: number, high: number, reference: number) => {
    const first = Math.max(1, Math.ceil(low / hzPerBin))
    const last = Math.min(spectrum.length, Math.ceil(high / hzPerBin))
    let power = 0
    for (let bin = first; bin < last; bin++) power += 10 ** (spectrum[bin] / 10)
    return Math.min(1, Math.sqrt(power / Math.max(1, last - first)) * reference)
  }
  out.bass = band(35, 180, 32)
  out.mid = band(180, 2400, 210)
  out.treble = band(2400, 11000, 2550)
  let power = 0
  for (const sample of wave) power += sample * sample
  out.energy = Math.min(1, Math.sqrt(power / Math.max(1, wave.length)) * 4)
}

export function createBeatDetector() {
  let baseline = 0
  let previous = 0
  let last = -Infinity
  return (bass: number, energy: number, time: number, dt: number) => {
    const attack = bass - previous
    const detected = bass > Math.max(0.18, baseline * 1.38) && attack > 0.022 && energy > 0.09 && time - last >= 0.48
    baseline = damp(baseline, bass, 2.1, dt)
    previous = bass
    if (detected) last = time
    const age = time - last
    // Deliberate attack and decay keep beat accents gradual.
    return Math.min(1, age / 0.14) * Math.exp(-Math.max(0, age - 0.14) / 0.42)
  }
}
