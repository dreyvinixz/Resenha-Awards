/** @param {{position:number, at:number, playing:boolean, loop:boolean}} track @param {number} now @param {number} duration */
export function mediaPosition(track, now, duration) {
  const position = Math.max(0, track.position + (track.playing ? Math.max(0, now - track.at) / 1000 : 0))
  if (!Number.isFinite(duration) || duration <= 0) return position
  return track.loop ? position % duration : Math.min(position, duration)
}

/** @param {number} drift @param {boolean} playing */
export function playbackCorrection(drift, playing) {
  if (!playing || Math.abs(drift) > 0.30) return { seek: Math.abs(drift) > (playing ? 0.30 : 0.028), rate: 1 }
  return { seek: false, rate: Math.abs(drift) <= 0.028 ? 1 : 1 + Math.max(-0.09, Math.min(0.09, drift * 0.55)) }
}

/** @param {number} target @param {number} current @param {number} duration @param {boolean} loop */
export function playbackDrift(target, current, duration, loop) {
  const delta = target - current
  if (!loop || !Number.isFinite(duration) || duration <= 0) return delta
  return delta - Math.round(delta / duration) * duration
}
