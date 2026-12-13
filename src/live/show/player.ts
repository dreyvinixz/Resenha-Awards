import { assets } from './catalog.mjs'
import { mediaPosition, playbackCorrection, playbackDrift } from './timing.mjs'
import type { AssetId, Track } from './model'
import type { MediaStatus } from './showState'

export function mediaElement(asset: AssetId) {
  const item = assets[asset]
  const node = document.createElement(item.channel === 'video' ? 'video' : 'audio')
  if (node instanceof HTMLVideoElement) node.playsInline = true
  node.muted = true
  node.preload = 'auto'
  node.src = item.src
  return node
}

export function releaseMedia(node: HTMLMediaElement) {
  node.pause()
  node.removeAttribute('src')
  node.load()
}

export class MediaDriver {
  private through: HTMLMediaElement | null = null
  private attempting = false
  private blockedUntil = 0
  private deadline = 0
  private anchor = -1

  sync(node: HTMLMediaElement, track: Track, now: number): MediaStatus {
    const changed = this.through !== node
    const anchorChanged = this.anchor !== track.at
    if (changed || anchorChanged) {
      this.through = node
      this.anchor = track.at
      this.attempting = false
      this.blockedUntil = 0
      this.deadline = 0
    }
    const duration = node.duration
    const ready = Number.isFinite(duration) && duration > 0 && node.readyState >= 1
    const target = mediaPosition(track, now, duration)
    const playing = track.playing && now >= track.at && (track.loop || !ready || target < duration - 0.022)
    node.loop = track.loop
    if (!playing && !node.paused) node.pause()
    const delta = playbackDrift(target, node.currentTime, duration, track.loop)
    if (ready) {
      const { seek, rate } = playbackCorrection(delta, playing)
      const preroll = node.paused && Math.abs(delta) > 0.055
      // Let the browser buffer the frame requested by the previous seek.
      const canSeek = this.deadline === 0 || node.readyState >= 2
      if ((seek || preroll) && canSeek && !node.seeking && now >= this.deadline) {
        node.currentTime = Math.min(target, duration - 0.001)
        this.deadline = now + (playing ? 360 : 95)
      }
      if (node.playbackRate !== rate) node.playbackRate = rate
    }
    if (playing && node.paused && !this.attempting && now >= this.blockedUntil) {
      const anchor = this.anchor
      this.attempting = true
      void node.play().catch(() => {
        if (this.through === node && this.anchor === anchor) this.blockedUntil = now + 1400
      }).finally(() => {
        if (this.through === node && this.anchor === anchor) this.attempting = false
      })
    }
    return { position: node.currentTime, drift: delta, ready: node.readyState >= 2, playing: !node.paused, blocked: now < this.blockedUntil }
  }
}
