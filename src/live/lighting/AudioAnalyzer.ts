import { createStore } from 'zustand/vanilla'
import { createBeatDetector, damp, measureSpectrum, silentBands, type AudioBands } from './AudioAnalysis.ts'

const trackUrl = '/assets/live/lighting-demo.webm'
type Playback = 'idle' | 'loading' | 'playing' | 'paused' | 'error'

export const lightingAudioStore = createStore(() => ({
  status: 'idle' as Playback,
  bands: { ...silentBands },
}))

class AudioAnalyzer {
  private graph: {
    context: AudioContext
    track: HTMLAudioElement
    source: MediaElementAudioSourceNode
    analyzer: AnalyserNode
    spectrum: Float32Array<ArrayBuffer>
    wave: Float32Array<ArrayBuffer>
  } | null = null
  private bands: AudioBands = { ...silentBands }
  private target: AudioBands = { ...silentBands }
  private detector = createBeatDetector()
  private nextUpdate = 0
  private lastSample = 0
  private generation = 0

  private handleError = () => {
    this.dispose()
    lightingAudioStore.setState({ status: 'error' })
  }

  private open() {
    const context = new AudioContext()
    const track = new Audio()
    try {
      const source = context.createMediaElementSource(track)
      const analyzer = context.createAnalyser()
      analyzer.fftSize = 2048
      analyzer.smoothingTimeConstant = 0
      source.connect(analyzer)
      analyzer.connect(context.destination)
      track.loop = true
      track.volume = 0.57
      track.preload = 'auto'
      track.addEventListener('error', this.handleError)
      track.src = trackUrl
      this.graph = { context, track, source, analyzer, spectrum: new Float32Array(analyzer.frequencyBinCount),
        wave: new Float32Array(analyzer.fftSize) }
      return this.graph
    } catch (error) {
      void context.close().catch(() => {})
      throw error
    }
  }

  async play() {
    const generation = ++this.generation
    lightingAudioStore.setState({ status: 'loading' })
    try {
      const { context, track } = this.graph ?? this.open()
      await Promise.all([context.resume(), track.play()])
      if (generation === this.generation) lightingAudioStore.setState({ status: 'playing' })
    } catch {
      if (generation === this.generation) this.handleError()
    }
  }

  pause() {
    this.generation++
    if (!this.graph) return
    this.graph.track.pause()
    this.clearSignal()
    lightingAudioStore.setState({ status: 'paused', bands: { ...silentBands } })
    void this.graph.context.suspend().catch(() => {})
  }

  private clearSignal() {
    Object.assign(this.bands, silentBands)
    Object.assign(this.target, silentBands)
    this.detector = createBeatDetector()
    this.lastSample = 0
    this.nextUpdate = 0
  }

  sample(now: number): Readonly<AudioBands> {
    const graph = this.graph
    if (!graph || lightingAudioStore.getState().status !== 'playing') return silentBands
    if (this.lastSample && now - this.lastSample < 1000 / 35) return this.bands
    const dt = this.lastSample ? Math.min((now - this.lastSample) / 1000, 0.18) : 1 / 35
    this.lastSample = now
    graph.analyzer.getFloatFrequencyData(graph.spectrum)
    graph.analyzer.getFloatTimeDomainData(graph.wave)
    measureSpectrum(graph.spectrum, graph.context.sampleRate / graph.analyzer.fftSize, graph.wave, this.target)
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
    this.generation++
    const graph = this.graph
    this.graph = null
    if (graph) {
      graph.track.removeEventListener('error', this.handleError)
      graph.track.pause()
      graph.track.removeAttribute('src')
      graph.track.load()
      graph.source.disconnect()
      graph.analyzer.disconnect()
      void graph.context.close().catch(() => {})
    }
    this.clearSignal()
    lightingAudioStore.setState({ status: 'idle', bands: { ...silentBands } })
  }
}

export const lightingAudio = new AudioAnalyzer()
