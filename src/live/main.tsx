import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { CeremonyAudience } from './ceremony/Audience'
import { YouTubeAudience } from './show/YouTubePlayer'
import { ShowControls } from './ShowControls'
import { SceneMessage } from './SceneMessage'
import { lightingAudio } from './lighting/AudioAnalyzer'
import { applyShow, startRoom } from './multiplayer/connection'
import { ConnectionHud } from './multiplayer/ConnectionHud'
import { previewProgram, type PreviewCue } from './show/preview-state'
import { useAudienceMedia } from './show/audienceMedia'
import { direct } from './state'
import { CharacterControls } from './characters/CharacterControls'
import { benchmarkCount, demoPresenters } from './characters/benchmark'
import './live.css'

const Scene = lazy(() => import('./Scene'))

class SceneBoundary extends Component<{ children: ReactNode; onFailure?: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { lightingAudio.dispose(); this.props.onFailure?.() }
  render() { return this.state.failed ? <SceneMessage kind="unavailable" /> : this.props.children }
}

function Live() {
  const [lost, setLost] = useState(false)
  useAudienceMedia(lost)
  useEffect(() => () => lightingAudio.dispose(), [])
  useEffect(() => {
    if (demoPresenters) direct({ type: 'lighting', value: 'presentation', at: Date.now() })
    else if (!lost && !benchmarkCount) return startRoom()
  }, [lost])
  const onContextLost = useCallback(() => {
    lightingAudio.dispose()
    setLost(true)
  }, [])
  const preview = demoPresenters || benchmarkCount > 0
  return <main className="live-room" aria-label="Resenha Awards · Auditório virtual">
    <SceneBoundary>
      {lost ? <SceneMessage kind="lost" /> : <Suspense fallback={<SceneMessage kind="loading" />}><Scene onContextLost={onContextLost} /></Suspense>}
    </SceneBoundary>
    {!lost && <>
      <ShowControls audienceTools={!preview && <><YouTubeAudience /><CharacterControls /><ConnectionHud /></>} />
      {demoPresenters ? <span className="live-benchmark">Prévia dos apresentadores</span>
        : benchmarkCount ? <span className="live-benchmark">Benchmark local · {benchmarkCount} avatares</span> : <CeremonyAudience />}
    </>}
  </main>
}

function deskPreviewFailed() {
  window.parent.postMessage({ type: 'resenha-preview-failed' }, location.origin)
}

function DeskPreview() {
  const [loaded, setLoaded] = useState(false)
  useAudienceMedia(false)
  useEffect(() => {
    let version = 0
    let lastCue = ''
    let lastReplay = -1
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== window.parent
        || event.data?.type !== 'resenha-preview-cue' || typeof event.data.content !== 'string') return
      const { content, replay } = event.data
      if (lastCue === content && lastReplay === replay) return
      try {
        const cue: PreviewCue = JSON.parse(content)
        applyShow(previewProgram(cue, ++version, Date.now()))
        lastCue = content
        lastReplay = replay
        setLoaded(true)
        window.parent.postMessage({ type: 'resenha-preview-ready' }, location.origin)
      } catch { deskPreviewFailed() }
    }
    window.addEventListener('message', receive)
    window.parent.postMessage({ type: 'resenha-preview-ready' }, location.origin)
    return () => window.removeEventListener('message', receive)
  }, [])
  return <main className="live-room" aria-label="Prévia 3D do palco">
    <SceneBoundary onFailure={deskPreviewFailed}>
      {loaded ? <Suspense fallback={<SceneMessage kind="loading" />}>
        <Scene monitor onContextLost={deskPreviewFailed} />
      </Suspense> : <SceneMessage kind="loading" />}
    </SceneBoundary>
  </main>
}

const deskPreview = window.parent !== window && new URLSearchParams(location.search).get('desk-preview') === '1'
createRoot(document.getElementById('root')!).render(deskPreview ? <DeskPreview /> : <Live />)
