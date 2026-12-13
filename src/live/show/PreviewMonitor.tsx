import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { PreviewCue } from './preview-state'

export function PreviewMonitor({ cue, fallback }: { cue: PreviewCue; fallback: ReactNode }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [replay, setReplay] = useState(0)
  const content = JSON.stringify(cue)

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === 'resenha-preview-ready') setReady(true)
      if (event.data?.type === 'resenha-preview-failed') setFailed(true)
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])

  const update = useCallback(() => {
    frame.current?.contentWindow?.postMessage({ type: 'resenha-preview-cue', content, replay }, location.origin)
  }, [content, replay])

  useEffect(() => {
    if (ready && !failed) update()
  }, [update, ready, failed])

  if (failed) return <>{fallback}<p role="status">Prévia 3D indisponível. Exibindo o conteúdo do telão.</p></>
  return <>
    <iframe ref={frame} className="desk-feed desk-preview-frame" title="Prévia 3D do auditório" src="/live/?desk-preview=1" onLoad={update} />
    <div className="desk-monitor-tools">
      <button type="button" disabled={!ready} onClick={() => setReplay(value => value + 1)}>Rever prévia</button>
    </div>
  </>
}
