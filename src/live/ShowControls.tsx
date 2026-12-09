import { useState } from 'react'
import { useStore } from 'zustand'
import { cameras, playerCamera, qualities, slides, type CameraMode, type Slide } from './configuration'
import { direct, liveStore } from './state'
import { LightingControls } from './lighting/LightingControls'
import { connectionStore, requestCueAdvance, sendShared } from './multiplayer/connection'
import { audioPreferences, showStore } from './show/showState'
import { unlockShowAudio } from './show/audienceMedia'

const presets = Object.keys(cameras) as CameraMode[]
const media = Object.keys(slides) as Slide[]
const qualityPresets = Object.keys(qualities) as Array<keyof typeof qualities>
const format = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function ShowControls() {
  const [open, setOpen] = useState(false)
  const { show, nearby, seated, captured, position, fps, frameMs, calls, triangles, video } = useStore(liveStore)
  const online = useStore(connectionStore, state => state.status === 'online')
  const role = useStore(connectionStore, state => state.role)
  const canDirect = online && role === 'Director'
  const follow = useStore(showStore, state => state.follow)
  const cinematic = useStore(showStore, state => state.cinematic)
  const unlocked = useStore(audioPreferences, state => state.unlocked)
  const volume = useStore(audioPreferences, state => state.volume)
  const exploring = !follow && playerCamera(show.camera)

  return <>
    <header className="live-header">
      <a className="live-brand" href="/" aria-label="Voltar ao Resenha Awards">
        <span className="live-brand-icon" aria-hidden="true"><i /><i /><i /></span>
        <span>RESENHA <strong>AWARDS</strong><small>AUDITÓRIO VIRTUAL · 2026</small></span>
      </a>
      <button className="live-toggle" type="button" aria-controls="show-controls" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        <span aria-hidden="true">≡</span> Direção
      </button>
    </header>
    <aside className="live-controls" id="show-controls" aria-label="Direção da cerimônia" hidden={!open}>
      <h1>Direção da cerimônia</h1>
      {canDirect && <a className="live-desk-link" href="/live/controle/" target="_blank" rel="noopener">Abrir central de direção</a>}
      {role === 'Presenter' && <button className="live-desk-link" type="button" onClick={requestCueAdvance}>Solicitar avanço da cena</button>}
      <label className="live-check">
        <input type="checkbox" checked={cinematic} onChange={event => showStore.setState({ cinematic: event.target.checked })} />
        Transições da câmera oficial
      </label>
      <label>Volume local
        <input type="range" min={0} max={1} step={0.05} value={volume} onChange={event => audioPreferences.setState({ volume: event.target.valueAsNumber })} />
      </label>
      <label>Câmera
        <select value={show.camera} onChange={event => direct({ type: 'camera', value: event.target.value as CameraMode })}>
          {presets.map(key => <option key={key} value={key}>{cameras[key]}</option>)}
        </select>
      </label>
      <LightingControls state={show.lighting} canDirect={canDirect} />
      <label>Conteúdo do telão
        <select value={show.slide} disabled={!canDirect} onChange={event => sendShared({ key: 'slide', value: event.target.value as Slide })}>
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
    {!follow && show.camera === 'first' && <span className="live-reticle" aria-hidden="true" />}
    {exploring && (seated || nearby) && <div className="live-seat" role="status">
      <kbd>E</kbd> {seated ? `Levantar · assento ${seated.id}` : `Sentar · assento ${nearby!.id}`}
    </div>}
    <footer className="live-hud">
      <nav aria-label="Câmeras do auditório">
        <button type="button" aria-pressed={follow} onClick={event => {
          showStore.setState({ follow: !follow })
          if (document.pointerLockElement) document.exitPointerLock()
          event.currentTarget.blur()
        }}><span>Câmera oficial</span></button>
        {seated && <button type="button" onClick={event => { direct({ type: 'camera', value: 'first' }); event.currentTarget.blur() }}>Minha cadeira</button>}
        {!unlocked && <button type="button" onClick={() => void unlockShowAudio()}>Ativar áudio</button>}
        {presets.map((key, index) => <button key={key} type="button" aria-label={cameras[key]} aria-pressed={!follow && show.camera === key}
          onClick={event => { direct({ type: 'camera', value: key }); event.currentTarget.blur() }}>
          <kbd>{index + 1}</kbd><span>{key === 'first' ? '1ª pessoa' : key === 'third' ? '3ª pessoa' : cameras[key]}</span>
        </button>)}
      </nav>
      <p className="live-help">
        {follow ? 'Acompanhando a câmera oficial' : exploring
          ? <><kbd>WASD</kbd> Mover <b>·</b> {captured ? 'Mouse livre com Esc' : 'Arraste para olhar · Shift + clique captura o mouse'} <b>·</b> <kbd>E</kbd> Assento</>
          : <>Escolha uma câmera ou clique no cenário para explorar</>}
      </p>
    </footer>
  </>
}
