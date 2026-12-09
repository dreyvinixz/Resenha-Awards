import { useStore } from 'zustand'
import { direct } from '../state'
import { roomTime, sendShared } from '../multiplayer/connection'
import { lightingAudio, lightingAudioStore } from './AudioAnalyzer'
import { lightingPresets, type LightingPreset } from './LightingPresets'
import { parameterBounds, type LightingSetting, type LightingSettings, type LightingState } from './LightingState'
import { activeLightingPreset } from './LightingTimeline'

const presetKeys = Object.keys(lightingPresets) as LightingPreset[]
const ranges = {
  intensity: 'Intensidade global',
  speed: 'Velocidade dos refletores',
  atmosphere: 'Intensidade atmosférica',
  sensitivity: 'Sensibilidade musical',
} as const
const rangeKeys = Object.keys(ranges) as Array<keyof typeof ranges>
const bands = { bass: 'Graves', mid: 'Médios', treble: 'Agudos' } as const

function setting(value: LightingSetting) {
  if (value.key === 'intensity' || value.key === 'speed') sendShared(value)
  else direct({ type: 'lightingParameter', value, at: roomTime() })
}

function TrackControls() {
  const { status, bands: levels } = useStore(lightingAudioStore)
  const playing = status === 'playing'
  return <>
    <div className="live-track">
      <button type="button" onClick={() => playing ? lightingAudio.pause() : void lightingAudio.play()} disabled={status === 'loading'}>
        {playing ? 'Pausar trilha' : 'Reproduzir trilha'}
      </button>
      <span role="status">{{
        idle: 'Trilha de demonstração', loading: 'Carregando…', playing: 'Em reprodução', paused: 'Pausada', error: 'Trilha indisponível',
      }[status]}</span>
    </div>
    <div className="live-bands">
      {(Object.keys(bands) as Array<keyof typeof bands>).map(key => <div key={key}>
        <span>{bands[key]}</span>
        <meter min={0} max={1} value={levels[key]} aria-label={bands[key]} />
      </div>)}
    </div>
  </>
}

export function LightingControls({ state, canDirect }: { state: LightingState; canDirect: boolean }) {
  const { cue, settings } = state
  const active = activeLightingPreset(cue, roomTime())
  return <>
    <label>Iluminação
      <select value={active} disabled={!canDirect} onChange={event => sendShared({ key: 'preset', value: event.target.value as LightingPreset })}>
        {presetKeys.map(key => <option key={key} value={key}>{lightingPresets[key].title}</option>)}
      </select>
    </label>
    {active === 'winner' && <p className="live-lighting-note">Retorno automático a Presentation</p>}
    <details className="live-lighting-advanced">
      <summary>Ajustes de iluminação</summary>
      {rangeKeys.map(key => <label key={key}>
        <span>{ranges[key]} <output>{Math.round(settings[key] * 100)}%</output></span>
        <input type="range" min={parameterBounds[key][0]} max={parameterBounds[key][1]} step={0.05}
          value={settings[key]} disabled={!canDirect && (key === 'intensity' || key === 'speed')} aria-label={ranges[key]}
          onChange={event => setting({ key, value: event.target.valueAsNumber })} />
      </label>)}
      <label>Movimento reduzido
        <select value={settings.motion} onChange={event => setting({ key: 'motion', value: event.target.value as LightingSettings['motion'] })}>
          <option value="system">Preferência do sistema</option>
          <option value="reduced">Ativado</option>
          <option value="full">Desativado</option>
        </select>
      </label>
      <label className="live-check">
        <input type="checkbox" checked={settings.reactive}
          onChange={event => setting({ key: 'reactive', value: event.target.checked })} />
        Reatividade no Music Reactive
      </label>
      <TrackControls />
    </details>
  </>
}
