import { Component, lazy, Suspense, useCallback, useState, type ReactNode } from 'react'
import { useStore } from 'zustand'
import { roomTime } from '../multiplayer/connection'
import { direct, liveStore } from '../state'
import { toggleShowAudio, useAudienceMedia } from './audienceMedia'
import { audioPreferences } from './showState'

const Scene = lazy(() => import('../Scene'))

class MonitorBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFailure() }
  render() { return this.state.failed ? null : this.props.children }
}

export function ProgramMonitor({ fallback }: { fallback: ReactNode }) {
  const [failed, setFailed] = useState(false)
  const audioOn = useStore(audioPreferences, state => state.unlocked && !state.muted)
  const motion = useStore(liveStore, state => state.show.lighting.settings.motion)
  const [systemReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const motionOn = motion === 'full' || (motion === 'system' && !systemReduced)
  const onFailure = useCallback(() => setFailed(true), [])
  useAudienceMedia(false)

  return <>
    {failed ? <>{fallback}<p role="status">Monitor 3D indisponível. Exibindo o conteúdo do telão.</p></>
      : <div className="desk-feed desk-stage" aria-label="Retorno da câmera oficial">
        <MonitorBoundary onFailure={onFailure}>
          <Suspense fallback={<p role="status">Carregando monitor 3D…</p>}>
            <Scene onContextLost={onFailure} monitor />
          </Suspense>
        </MonitorBoundary>
      </div>}
    <div className="desk-monitor-tools">
      <button type="button" aria-pressed={audioOn} onClick={toggleShowAudio}>{audioOn ? 'Silenciar monitor' : 'Ouvir monitor'}</button>
      {!failed && <label>
        <input type="checkbox" checked={motionOn} onChange={event => direct({
          type: 'lightingParameter',
          value: { key: 'motion', value: event.target.checked ? 'full' : 'reduced' },
          at: roomTime(),
        })} />
        Mostrar movimento
      </label>}
    </div>
  </>
}
