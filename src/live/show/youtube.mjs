export const gameAwardsStreams = [
  { id: '2BzzL39yxYU', label: 'The Game Awards 2026 · transmissão principal' },
  { id: 'JwnIia1VOjw', label: 'The Game Awards 2026 · ASL' },
]
export const youtubeEmbed = id => 'https://www.youtube.com/embed/' + id
export const youtubeWatch = id => 'https://www.youtube.com/watch?v=' + id
export const youtubeTitle = id => gameAwardsStreams.find(item => item.id === id)?.label ?? 'Transmissão do YouTube'
export const youtubePermissions = 'encrypted-media; picture-in-picture; fullscreen'
export const isYouTubeId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{11}$/.test(value)

/** @param {string} input */
export function parseYouTubeId(input) {
  const value = input.trim()
  if (isYouTubeId(value)) return value
  let url
  try { url = new URL(value) } catch { return undefined }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return undefined
  const [first, second, extra] = url.pathname.split('/').slice(1)
  const id = url.hostname === 'youtu.be' ? (!second ? first : null)
    : ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)
      ? first === 'watch' && !second ? url.searchParams.get('v')
        : (first === 'live' || first === 'embed') && !extra ? second : null
      : null
  return typeof id === 'string' && isYouTubeId(id) ? id : undefined
}
