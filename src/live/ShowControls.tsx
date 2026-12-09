import { useState } from 'react'
import { useStore } from 'zustand'
import { cameras, lighting, playerCamera, qualities, slides, type CameraMode, type Slide } from './configuration'
import { direct, liveStore } from './state'

const presets = Object.keys(cameras) as CameraMode[]
const lightPresets = Object.keys(lighting) as Array<keyof typeof lighting>
const media = Object.keys(slides) as Slide[]
const qualityPresets = Object.keys(qualities) as Array<keyof typeof qualities>
const format = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function ShowControls() {
  const [open, setOpen] = useState(false)
  const { show, nearby, seated, captured, position, fps, frameMs, calls, triangles, video } = useStore(liveStore)
  const exploring = playerCamera(show.camera)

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
      <label>Câmera
        <select value={show.camera} onChange={event => direct({ type: 'camera', value: event.target.value as CameraMode })}>
          {presets.map(key => <option key={key} value={key}>{cameras[key]}</option>)}
        </select>
      </label>
      <label>Iluminação
        <select value={show.lighting} onChange={event => direct({ type: 'lighting', value: event.target.value as keyof typeof lighting })}>
          {lightPresets.map(key => <option key={key} value={key}>{lighting[key].title}</option>)}
        </select>
      </label>
      <label>Conteúdo do telão
        <select value={show.slide} onChange={event => direct({ type: 'slide', value: event.target.value as Slide })}>
          {media.map(key => <option key={key} value={key}>{slides[key]}</option>)}
        </select>
      </label>
      {show.slide === 'video' && <p className="live-media-state" role="status">{{
        idle: 'Preparando vídeo', loading: 'Carregando vídeo', playing: 'Vídeo em reprodução', error: 'Vídeo indisponível',
      }[video]}</p>}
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
    {show.camera === 'first' && <span className="live-reticle" aria-hidden="true" />}
    {exploring && (seated || nearby) && <div className="live-seat" role="status">
      <kbd>E</kbd> {seated ? `Levantar · assento ${seated.id}` : `Sentar · assento ${nearby!.id}`}
    </div>}
    <footer className="live-hud">
      <nav aria-label="Câmeras do auditório">
        {presets.map((key, index) => <button key={key} type="button" aria-label={cameras[key]} aria-pressed={show.camera === key}
          onClick={event => { direct({ type: 'camera', value: key }); event.currentTarget.blur() }}>
          <kbd>{index + 1}</kbd><span>{key === 'first' ? '1ª pessoa' : key === 'third' ? '3ª pessoa' : cameras[key]}</span>
        </button>)}
      </nav>
      <p className="live-help">
        {exploring
          ? <><kbd>WASD</kbd> Mover <b>·</b> {captured ? 'Mouse livre com Esc' : 'Arraste para olhar · Shift + clique captura o mouse'} <b>·</b> <kbd>E</kbd> Assento</>
          : <>Escolha uma câmera ou clique no cenário para explorar</>}
      </p>
    </footer>
  </>
}
