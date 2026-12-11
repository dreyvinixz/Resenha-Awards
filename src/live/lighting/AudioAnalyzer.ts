import { createStore } from 'zustand/vanilla'
import { createBeatDetector, damp, measureSpectrum, silentBands, type AudioBands } from './AudioAnalysis.ts'

export const lightingAudioStore = createStore(() => ({ bands: { ...silentBands } }))

class AudioAnalyzer {
  private context: AudioContext | null = null
  private analyzer: AnalyserNode | null = null
  private gain: GainNode | null = null
  private source: MediaElementAudioSourceNode | null = null
  private nodes = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>()
  private spectrum = new Float32Array(1024)
  private wave = new Float32Array(2048)
  private bands: AudioBands = { ...silentBands }
  private target: AudioBands = { ...silentBands }
  private detector = createBeatDetector()
  private nextUpdate = 0
  private lastSample = 0

  async unlock() {
    if (!this.context) {
      this.context = new AudioContext()
      this.analyzer = this.context.createAnalyser()
      this.analyzer.fftSize = 2048
      this.analyzer.smoothingTimeConstant = 0
      this.gain = this.context.createGain()
      this.gain.gain.value = 0
      this.analyzer.connect(this.gain)
      this.gain.connect(this.context.destination)
    }
    await this.context.resume()
  }

  bind(node: HTMLMediaElement | null) {
    if (!this.context || !this.analyzer) return false
    let next = node ? this.nodes.get(node) : undefined
    if (node && !next) {
      next = this.context.createMediaElementSource(node)
      this.nodes.set(node, next)
    }
    if (this.source !== (next ?? null)) {
      this.source?.disconnect()
      this.source = next ?? null
      this.source?.connect(this.analyzer)
    }
    return Boolean(next)
  }

  setGain(value: number) {
    if (this.gain && this.context) this.gain.gain.setTargetAtTime(value, this.context.currentTime, 0.025)
  }

  sample(now: number): Readonly<AudioBands> {
    if (!this.analyzer || !this.context || this.context.state !== 'running') return silentBands
    if (this.lastSample && now - this.lastSample < 1000 / 35) return this.bands
    const dt = this.lastSample ? Math.min((now - this.lastSample) / 1000, 0.18) : 1 / 35
    this.lastSample = now
    this.analyzer.getFloatFrequencyData(this.spectrum)
    this.analyzer.getFloatTimeDomainData(this.wave)
    measureSpectrum(this.spectrum, this.context.sampleRate / this.analyzer.fftSize, this.wave, this.target)
    this.target.beat = this.detector(this.target.bass, this.target.energy, now / 1000, dt)
    for (const key of ['bass', 'mid', 'treble', 'energy', 'beat'] as const) {
      this.bands[key] = damp(this.bands[key], this.target[key], this.bands[key] < this.target[key] ? 7 : 3.5, dt)
    }
    if (now >= this.nextUpdate) {
      this.nextUpdate = now + 95
      lightingAudioStore.setState({ bands: { ...this.bands } })
    }
    return this.bands
  }

  dispose() {
    this.source?.disconnect()
    this.analyzer?.disconnect()
    this.gain?.disconnect()
    void this.context?.close().catch(() => {})
    this.source = this.analyzer = this.gain = this.context = null
    this.nodes = new WeakMap()
    Object.assign(this.bands, silentBands)
    Object.assign(this.target, silentBands)
    this.detector = createBeatDetector()
    this.lastSample = this.nextUpdate = 0
    lightingAudioStore.setState({ bands: { ...silentBands } })
  }
}

export const lightingAudio = new AudioAnalyzer()
