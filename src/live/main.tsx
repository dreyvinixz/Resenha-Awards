import { Component, lazy, Suspense, useCallback, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ShowControls } from './ShowControls'
import { SceneMessage } from './SceneMessage'
import './live.css'

const Scene = lazy(() => import('./Scene'))

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <SceneMessage kind="unavailable" /> : this.props.children }
}

function Live() {
  const [lost, setLost] = useState(false)
  const onContextLost = useCallback(() => setLost(true), [])
  return <main className="live-room" aria-label="Resenha Awards · Auditório virtual">
    <SceneBoundary>
      {lost ? <SceneMessage kind="lost" /> : <Suspense fallback={<SceneMessage kind="loading" />}><Scene onContextLost={onContextLost} /></Suspense>}
    </SceneBoundary>
    {!lost && <ShowControls />}
  </main>
}

createRoot(document.getElementById('root')!).render(<Live />)
