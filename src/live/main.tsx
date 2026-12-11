import { Component, lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { CeremonyAudience } from './ceremony/Audience'
import { YouTubeAudience } from './show/YouTubePlayer'
import { ShowControls } from './ShowControls'
import { SceneMessage } from './SceneMessage'
import { lightingAudio } from './lighting/AudioAnalyzer'
import { startRoom } from './multiplayer/connection'
import { ConnectionHud } from './multiplayer/ConnectionHud'
import { useAudienceMedia } from './show/audienceMedia'
import { direct } from './state'
import { CharacterControls } from './characters/CharacterControls'
import { benchmarkCount, demoPresenters } from './characters/benchmark'
import './live.css'

const Scene = lazy(() => import('./Scene'))

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { lightingAudio.dispose() }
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

createRoot(document.getElementById('root')!).render(<Live />)
