import { useStore } from 'zustand'
import { direct } from '../state'
import { showStore } from './showState'
import './youtube.css'
import { youtubeEmbed, youtubePermissions, youtubeTitle, youtubeWatch } from './youtube.mjs'

export function YouTubePlayer({ id }: { id: string }) {
  const label = youtubeTitle(id)
  return <section className="youtube-player" aria-label={label}>
    <iframe key={id} title={label} src={youtubeEmbed(id)}
      allow={youtubePermissions} referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
    <a href={youtubeWatch(id)} target="_blank" rel="noopener noreferrer">Abrir no YouTube</a>
  </section>
}

export function YouTubeAudience() {
  const id = useStore(showStore, state => state.program?.youtubeId)
  if (!id) return null
  return <div className="live-youtube-toggle">
    <button type="button" onClick={() => {
      const program = showStore.getState().program
      direct({ type: 'camera', value: 'official' })
      if (program?.youtubeId) showStore.setState({ youtubeFocus: program.youtubeId + ':' + program.camera.startedAt })
    }}>Assistir no telão</button>
    <a href={youtubeWatch(id)} target="_blank" rel="noopener noreferrer">Abrir no YouTube</a>
  </div>
}
