import { useEffect, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { showStore } from './showState'
import './youtube.css'
import { gameAwardsStreams } from './youtube.mjs'

export function YouTubePlayer({ id }: { id: string }) {
  const label = gameAwardsStreams.find(item => item.id === id)?.label ?? 'Transmissão do YouTube'
  return <section className="youtube-player" aria-label={label}>
    <iframe key={id} title={label} src={'https://www.youtube.com/embed/' + id}
      allow="encrypted-media; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
    <a href={'https://www.youtube.com/watch?v=' + id} target="_blank" rel="noopener noreferrer">Abrir no YouTube</a>
  </section>
}

function YouTubeDialog({ id, close }: { id: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    node?.showModal()
    return () => { node?.close() }
  }, [])
  return <dialog className="live-youtube-dialog" ref={dialog} onClose={close} aria-labelledby="live-youtube-title">
    <header><h2 id="live-youtube-title">Telão ao vivo</h2>
      <button type="button" autoFocus onClick={close}>Voltar ao auditório</button></header>
    <YouTubePlayer id={id} />
  </dialog>
}

export function YouTubeAudience() {
  const id = useStore(showStore, state => state.program?.slide === 'youtube' ? state.program.youtubeId : null)
  return id ? <LiveScreen id={id} key={id} /> : null
}

function LiveScreen({ id }: { id: string }) {
  const [watching, setWatching] = useState(false)
  return <>
    <button type="button" className="live-youtube-toggle" onClick={() => setWatching(true)}>Assistir no telão</button>
    {watching && <YouTubeDialog id={id} close={() => setWatching(false)} />}
  </>
}
