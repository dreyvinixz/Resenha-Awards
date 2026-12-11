import assert from 'node:assert/strict'
import test from 'node:test'
import { createBeatDetector, damp, measureSpectrum, silentBands } from './AudioAnalysis.ts'
import { lightingPresets } from './LightingPresets.ts'
import { createLightingState, lightingMotionTime, selectLightingPreset, setLightingParameter } from './LightingState.ts'
import { activeLightingPreset, cueBlend, cueTransitionMs, sampleLightingCue, winnerFinishedMs, winnerReturnMs } from './LightingTimeline.ts'
import { applyShowCommand, createLiveStore } from '../state.ts'

test('selects every lighting cue and serializes its time and previous cue', () => {
  const initial = createLightingState(1000)
  assert.equal(initial.cue.preset, 'reception')
  for (const preset of Object.keys(lightingPresets)) {
    const state = selectLightingPreset(initial, preset, 2400)
    assert.deepEqual(state.cue, { preset, startedAt: 2400 })
    assert.deepEqual(state.previous, initial.cue)
    assert.deepEqual(JSON.parse(JSON.stringify(state)), state)
  }
  assert.equal(selectLightingPreset(initial, 'bad', 2400), initial)
  assert.equal(selectLightingPreset(initial, 'winner', 999), initial)
  assert.equal(selectLightingPreset(initial, 'winner', NaN), initial)
})

test('bounds the settings and preserves continuous phase when changing speed', () => {
  const state = createLightingState(5000)
  const fast = setLightingParameter(state, { key: 'speed', value: 3 }, 7000)
  assert.equal(fast.settings.speed, 1.8)
  assert.equal(lightingMotionTime(fast, 7000), lightingMotionTime(state, 7000))
  assert.equal(lightingMotionTime(fast, 8000), 3.8)
  assert.equal(setLightingParameter(fast, { key: 'speed', value: 1 }, 6999), fast)
  assert.equal(setLightingParameter(fast, { key: 'motion', value: 'unknown' }, 7100), fast)
  assert.equal(setLightingParameter(fast, { key: 'reactive', value: 'false' }, 7100), fast)
  assert.equal(setLightingParameter(fast, { key: 'intensity', value: NaN }, 7100), fast)
  assert.equal(setLightingParameter(fast, { key: 'invalid', value: 1 }, 7100), fast)
  assert.equal(setLightingParameter(fast, { key: 'atmosphere', value: -2 }, 7100).settings.atmosphere, 0)
  assert.equal(setLightingParameter(fast, { key: 'motion', value: 'reduced' }, 7100).settings.motion, 'reduced')
})

test('uses smooth cue transitions, progressive looks and timed return to Presentation', () => {
  const sample = (preset, age) => sampleLightingCue({ preset, startedAt: 1000 }, 1000 + age, {})
  assert.equal(cueBlend(-1), 0)
  assert.equal(cueBlend(cueTransitionMs / 2), 0.5)
  assert.equal(cueBlend(cueTransitionMs + 1), 1)
  assert.ok(cueBlend(10) < 0.001)
  assert.ok(sample('nominees', 0).gain < sample('nominees', 4800).gain)
  assert.ok(sample('suspense', 1800).gain < sample('suspense', 9000).gain)
  assert.equal(sample('winner', 0).expansion, 0)
  assert.equal(sample('winner', 4300).expansion, 1)
  assert.equal(sample('winner', winnerReturnMs).returnBlend, 0)
  assert.equal(sample('winner', (winnerFinishedMs + winnerReturnMs) / 2).returnBlend, 0.5)
  assert.equal(sample('winner', winnerFinishedMs).returnBlend, 1)
  assert.equal(activeLightingPreset({ preset: 'winner', startedAt: 1000 }, 9999), 'winner')
  assert.equal(activeLightingPreset({ preset: 'winner', startedAt: 1000 }, 1000 + winnerFinishedMs), 'presentation')
  assert.equal(sample('blackout', 5000).look.key, 0)
  assert.ok(sample('blackout', 5000).look.ambient > 0)
})

test('routes lighting commands without replacing other presentation fields', () => {
  const show = createLiveStore().getState().show
  const at = show.lighting.cue.startedAt + 1200
  const winner = applyShowCommand(show, { type: 'lighting', value: 'winner', at })
  assert.equal(winner.lighting.cue.preset, 'winner')
  assert.equal(winner.camera, show.camera)
  assert.equal(winner.slide, show.slide)
  assert.equal(winner.quality, show.quality)
  const adjusted = applyShowCommand(winner, { type: 'lightingParameter', value: { key: 'speed', value: 1.4 }, at })
  assert.equal(adjusted.lighting.settings.speed, 1.4)
  assert.equal(adjusted.lighting.cue, winner.lighting.cue)
})

test('FFT bins map to individual bands and RMS follows the time domain', () => {
  const spectrum = new Float32Array(1024).fill(-Infinity)
  const wave = new Float32Array(1024)
  const out = { ...silentBands }
  measureSpectrum(spectrum, 48000 / 2048, wave, out)
  assert.deepEqual(out, silentBands)
  spectrum[4] = -30
  spectrum[47] = -40
  spectrum[230] = -50
  wave.fill(0.125)
  measureSpectrum(spectrum, 48000 / 2048, wave, out)
  assert.ok(out.bass > out.mid && out.mid > 0 && out.treble > 0)
  assert.equal(out.energy, 0.5)
})

test('limits beat accents and temporal damping agrees across frame rates', () => {
  const detect = createBeatDetector()
  assert.equal(detect(0.02, 0.15, 1, 0.03), 0)
  assert.equal(detect(0.75, 0.3, 1.03, 0.03), 0)
  const peak = detect(0.2, 0.3, 1.17, 0.03)
  assert.ok(peak > 0.99)
  assert.ok(detect(0.95, 0.3, 1.3, 0.03) < peak)
  assert.ok(detect(0.05, 0.3, 2.5, 0.03) < 0.06)
  const run = fps => Array.from({ length: fps }).reduce(value => damp(value, 1, 4.2, 1 / fps), 0)
  assert.ok(Math.abs(run(30) - run(120)) < 1e-12)
})
