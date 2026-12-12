import { useEffect } from 'react'
import { lightingAudio } from '../lighting/AudioAnalyzer'
import { roomTime } from '../multiplayer/connection'
import { liveStore } from '../state'
import { channels } from './catalog.mjs'
import { cueMap } from './cues.mjs'
import type { AssetId, Channel } from './model'
import { MediaDriver, mediaElement, releaseMedia } from './player'
import { audioPreferences, showStore, type MediaStatus } from './showState'

const pool = new Map<AssetId, HTMLMediaElement>()
let video: HTMLVideoElement | null = null
const gains = { music: 0, video: 0, ambience: 0, sfx: 0 }
const drivers = Object.fromEntries(channels.map(name => [name, new MediaDriver()])) as Record<Channel, MediaDriver>
const active = new Map<Channel, HTMLMediaElement>()

export const showVideo = () => video

function obtain(id: AssetId) {
  let node = pool.get(id)
  if (!node) { node = mediaElement(id); pool.set(id, node) }
  return node
}

export function toggleShowAudio() {
  const { unlocked, muted } = audioPreferences.getState()
  if (unlocked) audioPreferences.setState({ muted: !muted })
  else {
    void lightingAudio.unlock().catch(() => { /* Native media volume still works. */ })
    audioPreferences.setState({ unlocked: true, muted: false })
  }
  sync(performance.now(), true)
}

let last = 0
let lastReport = 0
function sync(clock: number, gesture = false) {
  const { program, pending, preload } = showStore.getState()
  const { unlocked, muted, volume } = audioPreferences.getState()
  const elapsed = Math.min(150, clock - last)
  last = clock
  const keep = new Set<AssetId>()
  const hint = cueMap.get(preload ?? '')
  const forPreload = [...Object.values(hint?.tracks ?? {}), ...Object.values(pending?.media ?? {}).map(track => track.asset)]
  for (const id of forPreload) if (id) { keep.add(id); obtain(id) }
  const now = roomTime()
  const stats: Partial<Record<Channel, MediaStatus>> = {}
  let videoStatus = 'idle' as 'idle' | 'loading' | 'playing' | 'error' | 'paused'

  for (const channel of channels) {
    const track = program?.media[channel]
    const asset = track?.asset
    if (!track || !asset) {
      active.get(channel)?.pause()
      active.delete(channel)
      if (channel === 'music') lightingAudio.bind(null)
      if (channel === 'video') video = null
      continue
    }
    keep.add(asset)
    const node = obtain(asset)
    const prior = active.get(channel)
    if (prior !== node) {
      prior?.pause()
      active.set(channel, node)
      gains[channel] = 0
    }
    const audibleSource = !program?.youtubeId || channel === 'sfx'
    const level = unlocked && !muted && audibleSource && !track.mute ? track.volume * volume : 0
    gains[channel] += (level - gains[channel]) * (gesture || !track.fadeMs ? 1 : 1 - Math.exp(-elapsed * 3 / track.fadeMs))
    const analysis = channel === 'music' && unlocked && lightingAudio.bind(node)
    node.muted = !unlocked || (muted && !analysis)
    node.volume = analysis ? 1 : gains[channel]
    if (analysis) lightingAudio.setGain(gains[channel])
    const info = drivers[channel].sync(node, track, now)
    stats[channel] = info
    if (channel === 'video') {
      video = node as HTMLVideoElement
      videoStatus = node.error ? 'error' : !info.ready ? 'loading' : info.playing ? 'playing' : 'paused'
    }
  }
  for (const [asset, node] of pool) if (!keep.has(asset)) { releaseMedia(node); pool.delete(asset) }
  if (liveStore.getState().video !== videoStatus) liveStore.setState({ video: videoStatus })
  if (clock - lastReport >= 200) {
    lastReport = clock
    audioPreferences.setState({ stats })
  }
}

export function useAudienceMedia(suspended: boolean) {
  useEffect(() => {
    if (suspended) return
    last = performance.now()
    const update = () => sync(performance.now())
    const timer = setInterval(update, 55)
    return () => {
      clearInterval(timer)
      for (const node of pool.values()) releaseMedia(node)
      pool.clear()
      active.clear()
      video = null
      lightingAudio.dispose()
      audioPreferences.setState({ unlocked: false, muted: false, stats: {} })
    }
  }, [suspended])
}
