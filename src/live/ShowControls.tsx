import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { useStore } from 'zustand'
import { cameraModes, cameras, qualities, slides, type CameraMode, type Slide } from './configuration'
import { direct, liveStore } from './state'
import { LightingControls } from './lighting/LightingControls'
import { changeDisplayName, connectionStore, jumpInRoom, requestCueAdvance, roomTime, sendShared } from './multiplayer/connection'
import { audioPreferences, showStore } from './show/showState'
import { shots } from './show/catalog.mjs'
import { toggleShowAudio } from './show/audienceMedia'
import { interactWithSeat } from './playerInput'
import { TouchMovement } from './TouchMovement'
import type { LightingSettings } from './lighting/LightingState'

const media = (Object.keys(slides) as Slide[]).filter(key => key !== 'youtube')
const qualityPresets = Object.keys(qualities) as Array<keyof typeof qualities>
const format = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const prefersReducedMotion = () => reducedMotion.matches
function subscribeToReducedMotion(change: () => void) {
  reducedMotion.addEventListener('change', change)
  return () => reducedMotion.removeEventListener('change', change)
}

function NicknameForm({ name }: { name: string }) {
  const [draft, setDraft] = useState(name)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return <form className="live-nickname" onSubmit={async event => {
    event.preventDefault()
    setSaving(true)
    setError(await changeDisplayName(draft))
    setSaving(false)
  }}>
    <label>Seu apelido
      <input type="text" value={draft} required maxLength={24} autoComplete="nickname"
        disabled={saving} onChange={event => { setDraft(event.target.value); setError(null) }} />
    </label>
    <button type="submit" disabled={saving || !draft.trim() || draft === name}>Salvar apelido</button>
    {error && <p role="status">{error}</p>}
  </form>
}

export function ShowControls({ audienceTools }: { audienceTools?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const { show, nearby, seated, captured, position, fps, frameMs, calls, triangles, video } = useStore(liveStore)
  const online = useStore(connectionStore, state => state.status === 'online')
  const role = useStore(connectionStore, state => state.role)
  const displayName = useStore(connectionStore, state => state.canRename
    ? state.people.find(person => person.id === state.self)?.name : undefined)
  const canDirect = online && role === 'Director'
  const cameraTransitions = useStore(showStore, state => state.cameraTransitions)
  const shot = useStore(showStore, state => state.program?.camera.shot)
  const openingMusic = useStore(showStore, state => state.program?.media.music.asset === 'ceremonyOpening')
  const systemReduced = useSyncExternalStore(subscribeToReducedMotion, prefersReducedMotion)
  const motion = show.lighting.settings.motion
  const staticTravelling = (shot === 'sweep' || shot === 'dolly') && (motion === 'reduced' || (motion === 'system' && systemReduced))
  const audioEnabled = useStore(audioPreferences, state => state.unlocked && !state.muted)
  const audioLabel = audioEnabled ? 'Silenciar áudio' : 'Ativar áudio'
  const volume = useStore(audioPreferences, state => state.volume)
  const exploring = show.camera !== 'official'
  const seatLabel = seated ? `Levantar · assento ${seated.id}` : nearby ? `Sentar · assento ${nearby.id}` : null

  return <>
    <header className="live-header">
      <a className="live-brand" href="/" aria-label="Voltar ao Resenha Awards">
        <span className="live-brand-icon" aria-hidden="true"><i /><i /><i /></span>
        <span>RESENHA <strong>AWARDS</strong><small>AUDITÓRIO VIRTUAL · 2026</small></span>
      </a>
      <button className="live-toggle" type="button" aria-controls="live-options" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        Menu
      </button>
    </header>
    <div className="live-options" id="live-options" data-open={open}>
    {audienceTools}
    <aside className="live-controls" id="show-controls" aria-label="Direção da cerimônia" hidden={!open}>
      <h1>Direção da cerimônia</h1>
      {online && displayName && <NicknameForm key={displayName} name={displayName} />}
      {canDirect && <a className="live-desk-link" href="/live/controle/" target="_blank" rel="noopener">Abrir central de direção</a>}
      {role === 'Presenter' && <button className="live-desk-link" type="button" onClick={requestCueAdvance}>Solicitar avanço da cena</button>}
      <label className="live-check">
        <input type="checkbox" checked={cameraTransitions} onChange={event => showStore.setState({ cameraTransitions: event.target.checked })} />
        Transições da câmera oficial
      </label>
      <label>Movimento reduzido
        <select value={motion} onChange={event => direct({
          type: 'lightingParameter',
          value: { key: 'motion', value: event.target.value as LightingSettings['motion'] },
          at: roomTime(),
        })}>
          <option value="system">Preferência do sistema</option>
          <option value="reduced">Ativado</option>
          <option value="full">Desativado</option>
        </select>
      </label>
      <label>Volume local
        <input type="range" min={0} max={1} step={0.05} value={volume} onChange={event => audioPreferences.setState({ volume: event.target.valueAsNumber })} />
      </label>
      <label>Câmera
        <select value={show.camera} onChange={event => direct({ type: 'camera', value: event.target.value as CameraMode })}>
          {cameraModes.map(key => <option key={key} value={key}>{cameras[key]}</option>)}
        </select>
      </label>
      <LightingControls state={show.lighting} canDirect={canDirect} />
      <label>Conteúdo do telão
        <select value={show.slide} disabled={!canDirect} onChange={event => sendShared({ key: 'slide', value: event.target.value as Slide })}>
          {show.slide === 'youtube' && <option value="youtube" disabled>YouTube</option>}
          {media.map(key => <option key={key} value={key}>{slides[key]}</option>)}
        </select>
      </label>
      {show.slide === 'video' && <p className="live-media-state" role="status">{{
        idle: 'Preparando vídeo', loading: 'Carregando vídeo', playing: 'Vídeo em reprodução', paused: 'Vídeo pausado', error: 'Vídeo indisponível',
      }[video]}</p>}
      {online && !canDirect && <p className="live-lighting-note">A apresentação é controlada pela Direção.</p>}
      <label>Qualidade gráfica
        <select value={show.quality} onChange={event => direct({ type: 'quality', value: event.target.value as keyof typeof qualities })}>
          {qualityPresets.map(key => <option key={key} value={key}>{key[0].toUpperCase() + key.slice(1)}</option>)}
        </select>
      </label>
      <label className="live-check">
        <input type="checkbox" checked={show.effects} onChange={event => direct({ type: 'effects', value: event.target.checked })} />
        Efeitos atmosféricos
      </label>
      <div className="live-stats">
        <p><strong data-fps={fps}>{fps ? `${fps} FPS` : 'Medindo FPS…'}</strong><span>{frameMs ? `${format.format(frameMs)} ms/quadro` : '—'}</span></p>
        <p><span data-calls={calls}>{calls} chamadas</span><span data-triangles={triangles}>{triangles.toLocaleString('pt-BR')} triângulos</span></p>
        <output aria-label="Posição do personagem" data-position={position.join(',')}>X {format.format(position[0])} · Y {format.format(position[1])} · Z {format.format(position[2])}</output>
      </div>
    </aside>
    </div>
    {show.camera === 'first' && <span className="live-reticle" aria-hidden="true" />}
    {exploring && online && !seated && <>
      <TouchMovement />
      <button className="live-touch-jump" type="button" aria-label="Pular" onClick={jumpInRoom}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 11l6-6 6 6m-6-6v13M7 20h10" />
        </svg>
      </button>
    </>}
    {exploring && seatLabel && <>
      <div className="live-seat" role="status"><kbd>E</kbd> {seatLabel}</div>
      <button className="live-touch-seat" type="button" onClick={interactWithSeat}>{seatLabel}</button>
    </>}
    <footer className="live-hud">
      <nav aria-label="Câmeras do auditório">
        {cameraModes.map((key, index) => <button key={key} type="button" aria-label={cameras[key]} aria-pressed={show.camera === key}
          onClick={event => { direct({ type: 'camera', value: key }); event.currentTarget.blur() }}>
          <kbd>{index + 1}</kbd><span className="live-camera-label">{cameras[key]}</span>
          <span className="live-camera-short" aria-hidden="true">{key === 'official' ? 'Oficial' : key === 'first' ? '1ª' : '3ª'}</span>
        </button>)}
      </nav>
      <button className="live-audio-unlock live-icon-button" type="button"
        aria-label={audioLabel} title={audioLabel} onClick={toggleShowAudio}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3.5 9H7l5-4.25v14.5L7 15H3.5z" />
          <path d={audioEnabled ? 'M16 9a4 4 0 0 1 0 6m2.5-8a7 7 0 0 1 0 10' : 'M16 9l5 6m0-6-5 6'} />
        </svg>
      </button>
      <p className="live-help live-keyboard-help">
        {exploring
          ? <><kbd>WASD</kbd> Mover <b>·</b> {captured ? 'Mouse livre com Esc' : 'Arraste para olhar · Shift + clique captura o mouse'} <b>·</b> <kbd>Espaço</kbd> Pular <b>·</b> <kbd>E</kbd> Assento</>
          : staticTravelling ? `${shots[shot]} em plano fixo · movimento reduzido` : 'Acompanhando a câmera oficial'}
      </p>
      {openingMusic && <p className="live-help live-music-credit">
        <a href="https://www.scottbuckley.com.au/library/uprising/" target="_blank" rel="noreferrer">Uprising · Scott Buckley</a>
        {' · trecho editado · '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
      </p>}
    </footer>
  </>
}
