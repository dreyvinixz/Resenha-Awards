import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { io, type Socket } from 'socket.io-client'
import { lightingPresets, type LightingPreset } from '../lighting/LightingPresets'
import { applyShow, learnClock, roomTime, seedClock } from '../multiplayer/connection'
import type { ClientEvents, Roster, ServerEvents } from '../multiplayer/protocol'
import { liveSocketPath } from '../multiplayer/rules.mjs'
import { RehearsalDesk } from '../ceremony/Desk'
import { awardCategories, phaseLabels, phases } from '../ceremony/catalog.mjs'
import type { Ceremony, Phase } from '../ceremony/model'
import { assets, channels, effectDurations, screenItems, shots, specialEffects } from './catalog.mjs'
import { ceremonyDraft, cueMap, showCues, type ShowCue } from './cues.mjs'
import type { AssetId, Channel, DeskAction, DeskState, Draft, Effect, Program, Shot, Track } from './model'
import { YouTubePlayer } from './YouTubePlayer'
import { parseYouTubeId } from './youtube.mjs'
import { Monitor } from './monitor'
import { PreviewMonitor } from './PreviewMonitor'
import { ProgramMonitor } from './ProgramMonitor'
import { showStore } from './showState'
import { cueLooks, stageLooks } from './panorama-catalog.mjs'
import { sampleStageCycle } from './stage-cycle.mjs'
import type { StageLook } from './model'
import { mediaPosition } from './timing.mjs'
import './desk.css'

type Send = (action: DeskAction) => Promise<boolean>
const channelNames = { video: 'Áudio do vídeo', music: 'Trilha sonora', sfx: 'Efeitos sonoros', ambience: 'Áudio ambiente' }
const reasons: Record<string, string> = {
  BUSY: 'Há uma entrada agendada. Aguarde a transição.',
  DUPLICATE: 'O comando já foi recebido.',
  STALE: 'A central já recebeu uma revisão mais recente. Tente de novo.',
  FORBIDDEN: 'Sua sessão não tem acesso à direção.',
  BAD_SHOW: 'O servidor rejeitou os valores do comando.',
  CEREMONY_STATE: 'Esta ação está indisponível na fase atual da cerimônia.',
  OFFICIAL_SUSPENDED: 'Use Reabrir cerimônia oficial para voltar à sessão guardada.',
  NO_OFFICIAL_RESULT: 'A apuração oficial está indisponível ou a categoria não recebeu votos válidos.',
  TIE_UNRESOLVED: 'Conclua o desempate ao vivo ou confirme uma escolha manual antes do TAKE.',
  TIE_OPEN: 'Encerre a votação de desempate antes de avançar.',
  BAD_CEREMONY: 'Confira a categoria, a ordem e a duração informadas.',
  BAD_CAST: 'Confira a escalação e os papéis dos integrantes.',
  AWARD_PENDING: 'Conclua a entrega ou prossiga sem a entrega presencial.',
  AWARD_POSITION: 'Aguarde os avatares parados nas marcas indicadas no palco.',
  TOO_FAST: 'Aguarde um instante antes de repetir a ação.',
}
const catalogKeys = Object.keys(assets) as AssetId[]
const available = (channel: Channel) => catalogKeys.filter(id => assets[id].channel === channel)
const timeLabel = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour12: false })
const initialDraft = (cue: ShowCue): Draft => {
  const { id, name, duration, ...draft } = cue
  const panorama = cue.panorama ?? cueLooks[id as keyof typeof cueLooks] ?? 'bronze'
  return { ...draft, panorama, tracks: { ...draft.tracks } }
}

type PhaseEdit = { draft: Draft; phaseScreen: boolean }
function Fields({ value, update, phase }: {
  value: Draft
  update: (draft: Draft) => void
  phase?: { defaultScreen: Draft['screen']; useDefault: boolean; locked: boolean; change: (draft: Draft, useDefault: boolean) => void }
}) {
  const [youtubeLink, setYouTubeLink] = useState(value.youtubeId ?? '')
  const set = <K extends keyof Draft>(key: K, item: Draft[K]) => update({ ...value, [key]: item })
  return <div className="desk-fields">
    <label>Telão
      <select value={phase?.useDefault ? 'phase' : value.screen} disabled={phase?.locked} onChange={event => {
        const useDefault = event.target.value === 'phase' && Boolean(phase)
        const item = useDefault && phase ? phase.defaultScreen : event.target.value as Draft['screen']
        const next = { ...value, screen: item, copy: item === 'text' ? value.copy : undefined,
          youtubeId: item === 'youtube' ? parseYouTubeId(youtubeLink) : undefined,
          camera: item === 'youtube' ? 'screen' as const : value.camera,
          tracks: item === 'video' ? { ...value.tracks, video: value.tracks.video ?? (useDefault ? 'silent' : 'clip') } : value.tracks }
        if (phase) phase.change(next, useDefault)
        else update(next)
      }}>
        {phase && <option value="phase">Conteúdo da fase</option>}
        {Object.entries(screenItems).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </label>
    {value.screen === 'youtube' && <div>
      <label>Link do YouTube
        <input type="url" value={youtubeLink} maxLength={250} placeholder="https://www.youtube.com/watch?v=…"
          onChange={event => { setYouTubeLink(event.target.value); set('youtubeId', parseYouTubeId(event.target.value)) }} />
      </label>
      {youtubeLink.trim() && !value.youtubeId && <small>Cole um link válido de um vídeo ou live do YouTube.</small>}
    </div>}
    {value.screen === 'text' && <>
      <label>Título do telão<input type="text" maxLength={65} value={value.copy?.title ?? ''}
        onChange={event => set('copy', { title: event.target.value, subtitle: value.copy?.subtitle ?? '' })} /></label>
      <label>Subtítulo do telão<input type="text" maxLength={96} value={value.copy?.subtitle ?? ''}
        onChange={event => set('copy', { title: value.copy?.title ?? '', subtitle: event.target.value })} /></label>
    </>}
    <label>Arte dos painéis
      <select value={value.panorama} onChange={event => set('panorama', event.target.value as StageLook)}>
        {Object.entries(stageLooks).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    <label>Iluminação
      <select value={value.light} onChange={event => set('light', event.target.value as Draft['light'])}>
        {Object.entries(lightingPresets).map(([id, item]) => <option key={id} value={id}>{item.title}</option>)}
      </select>
    </label>
    <label>Intensidade
      <input type="number" min={0.15} max={1.4} step={0.05} value={value.intensity} onChange={event => set('intensity', event.target.valueAsNumber)} />
    </label>
    <label>Velocidade da luz
      <input type="number" min={0.25} max={1.8} step={0.05} value={value.speed} onChange={event => set('speed', event.target.valueAsNumber)} />
    </label>
    <label>Câmera oficial
      <select value={value.camera} onChange={event => set('camera', event.target.value as Shot)}>
        {Object.entries(shots).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    <label>Efeito
      <select value={value.effect ?? ''} onChange={event => set('effect', (event.target.value || undefined) as Effect | undefined)}>
        <option value="">Sem efeito</option>
        {Object.entries(specialEffects).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    <label>Transição
      <select value={value.transition} onChange={event => set('transition', event.target.value as Draft['transition'])}>
        <option value="dissolve">Dissolver</option><option value="cut">Corte</option>
      </select>
    </label>
    <label>Transição (ms)
      <input type="number" min={0} max={2500} step={50} disabled={value.transition === 'cut'}
        value={value.transitionMs} onChange={event => set('transitionMs', event.target.valueAsNumber)} />
    </label>
    {channels.map(channel => <label key={channel}>{channelNames[channel]}
      <select value={value.tracks[channel] ?? ''} onChange={event => {
        const tracks = { ...value.tracks }
        if (event.target.value) tracks[channel] = event.target.value as AssetId
        else delete tracks[channel]
        update({ ...value, tracks })
      }}>
        <option value="">Sem mídia</option>
        {available(channel).map(id => <option key={id} value={id}>{assets[id].title}</option>)}
      </select>
    </label>)}
  </div>
}

function MixerRow({ channel, track, send, busy, now }: {
  channel: Channel; track: Track; send: Send; busy: boolean; now: number
}) {
  const [seek, setSeek] = useState('')
  const [fadeDraft, setFadeDraft] = useState<number | null>(null)
  const duration = track.asset ? assets[track.asset].duration : 0
  const position = mediaPosition(track, now, duration)
  const playing = track.playing && (track.loop || position < duration)
  const fire = (op: 'play' | 'pause' | 'restart' | 'seek' | 'loop' | 'mute' | 'volume' | 'fade' | 'load', value?: number | boolean | AssetId) =>
    void send({ action: 'media', channel, op, value })
  return <section className="desk-strip" aria-label={channelNames[channel]}>
    <label><strong>{channelNames[channel]}</strong>
      <select aria-label={'Mídia ' + channelNames[channel]} disabled={busy} value={track.asset ?? ''}
        onChange={event => fire('load', event.target.value as AssetId)}>
        <option value="" disabled>Selecione a mídia</option>
        {available(channel).map(id => <option key={id} value={id}>{assets[id].title}</option>)}
      </select>
    </label>
    <span className="desk-time" data-position={position.toFixed(3)}>{position.toFixed(2)} / {duration.toFixed(1)} s</span>
    <div className="desk-group">
      <button type="button" disabled={busy || !track.asset} onClick={() => fire(playing ? 'pause' : 'play')}>{playing ? 'Pausar' : 'Reproduzir'}</button>
      <button type="button" disabled={busy || !track.asset} onClick={() => fire('restart')}>Reiniciar</button>
      <button type="button" disabled={busy} aria-pressed={track.mute} onClick={() => fire('mute', !track.mute)}>Mute</button>
      <label className="desk-inline"><input type="checkbox" disabled={busy || !track.asset} checked={track.loop}
        onChange={event => fire('loop', event.target.checked)} /> Repetir</label>
    </div>
    <div className="desk-group">
      <input aria-label={'Posição em segundos ' + channelNames[channel]} type="number" min={0} max={duration} step={0.1}
        value={seek} placeholder="0,0 s" onChange={event => setSeek(event.target.value)} />
      <button type="button" disabled={busy || !track.asset || !seek || !Number.isFinite(Number(seek)) || Number(seek) < 0 || Number(seek) > duration}
        onClick={() => fire('seek', Number(seek))}>Buscar</button>
      <label className="desk-inline">Volume
        <input key={track.volume} type="range" min={0} max={1} step={0.02} defaultValue={track.volume} disabled={busy}
          onPointerUp={event => fire('volume', event.currentTarget.valueAsNumber)}
          onKeyUp={event => fire('volume', event.currentTarget.valueAsNumber)} />
        <output>{Math.round(track.volume * 100)}%</output>
      </label>
    </div>
    <div className="desk-group">
      <label className="desk-inline">Fade do canal (ms)
        <input aria-label={'Fade ' + channelNames[channel]} type="number" min={0} max={2500} step={50}
          value={fadeDraft ?? track.fadeMs} onChange={event => setFadeDraft(event.target.valueAsNumber)} />
      </label>
      <button type="button" disabled={busy || fadeDraft === null || !Number.isFinite(fadeDraft) || fadeDraft < 0 || fadeDraft > 2500}
        onClick={() => { if (fadeDraft !== null) fire('fade', fadeDraft); setFadeDraft(null) }}>Aplicar fade</button>
    </div>
  </section>
}

function LiveLighting({ program, busy, send }: { program: Program; busy: boolean; send: Send }) {
  const [preset, setPreset] = useState<LightingPreset | 'cycle'>(program.lightCycle ? 'cycle' : program.cue.preset)
  const [intensity, setIntensity] = useState(program.intensity)
  const [speed, setSpeed] = useState(program.speed)
  const [transitionMs, setTransitionMs] = useState('900')
  const transition = Number(transitionMs)
  return <form className="desk-group desk-live-lighting" onSubmit={event => {
    event.preventDefault()
    void send({ action: 'lighting', preset, intensity, speed, transitionMs: transition })
  }}>
    <label>Preset de luz
      <select value={preset} onChange={event => setPreset(event.target.value as LightingPreset | 'cycle')}>
        <option value="cycle">Ciclo automático</option>
        {Object.entries(lightingPresets).map(([id, item]) => <option key={id} value={id}>{item.title}</option>)}
      </select>
    </label>
    <label>Intensidade · {Math.round(intensity * 100)}%
      <input aria-label="Intensidade da iluminação" type="range" min={.15} max={1.4} step={.01} value={intensity}
        onChange={event => setIntensity(event.target.valueAsNumber)} />
    </label>
    <label>Velocidade · {Math.round(speed * 100)}%
      <input aria-label="Velocidade da iluminação" type="range" min={.25} max={1.8} step={.01} value={speed}
        onChange={event => setSpeed(event.target.valueAsNumber)} />
    </label>
    <label>Transição da luz (ms)
      <input type="number" min={0} max={2500} value={transitionMs} onChange={event => setTransitionMs(event.target.value)} />
    </label>
    <button type="submit" disabled={busy || !transitionMs || !Number.isFinite(transition) || transition < 0 || transition > 2500}>Aplicar iluminação</button>
  </form>
}

function Desk() {
  const socket = useRef<Socket<ServerEvents, ClientEvents> | null>(null)
  const live = useRef<DeskState | null>(null)
  const [desk, setDesk] = useState<DeskState | null>(null)
  const [roster, setRoster] = useState<Roster | null>(null)
  const [latency, setLatency] = useState<number | null>(null)
  const [status, setStatus] = useState('Conectando')
  const [message, setMessage] = useState('')
  const [liveAction, setLiveAction] = useState(false)
  const [pendingRequest, setPending] = useState(false)
  const [now, setNow] = useState(Date.now)
  const [selection, select] = useState('opening')
  const [draft, setDraft] = useState(() => initialDraft(showCues[1]))
  const [fx, setFx] = useState<Effect>('confetti')
  const [officialShot, setOfficialShot] = useState<Shot>('stage')
  const [cameraTransition, setCameraTransition] = useState(900)
  const [preview3D, setPreview3D] = useState(false)
  const [prepared, setPrepared] = useState<Phase | null>(null)
  const [phaseEdits, setPhaseEdits] = useState<Record<string, PhaseEdit>>({})
  const [editQueue, setEditQueue] = useState(false)
  const [liveLink, setLiveLink] = useState('')
  const [livePreview, setLivePreview] = useState(false)
  const liveId = parseYouTubeId(liveLink)
  const cue = cueMap.get(selection) ?? showCues[1]
  const online = status === 'Conectado'
  const pending = desk?.pending
  const program = desk?.program
  const busy = !online || !desk || Boolean(pending) || pendingRequest
  const rehearsal = program?.ceremony
  const cycle = program?.lightCycle ? sampleStageCycle(program.lightCycle.at, rehearsal?.pausedAt ?? now) : null
  const onAirEffects = program?.effects.filter(effect => effect.at <= now && now < effect.until) ?? []
  const upcoming = desk?.ceremony?.next
  const official = rehearsal?.mode === 'official'
  const selectable = desk?.ceremony?.selectable ?? (official ? (upcoming ? [upcoming] : []) : phases)
  const previewPhase = prepared && selectable.includes(prepared) ? prepared : upcoming
  const plannedNominee = desk?.ceremony?.cast.nominee
  const blockedReveal = Boolean(official && previewPhase === 'reveal' && plannedNominee == null)
  const phaseTitle = (phase: (typeof phases)[number]) => official && phase === 'reveal' ? 'Revelação oficial' : phaseLabels[phase]
  const previewCategory = previewPhase === upcoming && rehearsal?.phase === 'intermission'
    ? desk?.ceremony?.nextCategory ?? rehearsal.category : rehearsal?.category
  const showWinner = previewPhase && ['reveal', 'invitation', 'trophy', 'speech', 'return'].includes(previewPhase)
  const previewNominee = plannedNominee ?? (!official && previewCategory !== undefined
    ? previewCategory % awardCategories[previewCategory].nominees.length : null)
  const rehearsalPreview: Ceremony | undefined = rehearsal && previewPhase ? { ...rehearsal,
    phase: previewPhase, category: previewCategory ?? 0, pausedAt: null,
    winner: showWinner ? (prepared === null && rehearsal.winner ? rehearsal.winner
      : previewNominee == null ? null : { nominee: previewNominee, actorId: null, invite: 'none', revealAt: 0 }) : null,
  } : undefined
  const defaultPhaseDraft = previewPhase ? ceremonyDraft(previewPhase) : undefined
  const phaseKey = rehearsal && previewPhase ? `${rehearsal.id}:${previewCategory}:${previewPhase}` : null
  const edit = phaseKey ? phaseEdits[phaseKey] : undefined
  const previewDraft = edit?.draft ?? defaultPhaseDraft ?? draft
  const phaseScreen = edit?.phaseScreen ?? true
  const previewLook = previewDraft.panorama
  const savePhase = (next: Draft, useDefault = phaseScreen) => {
    if (phaseKey) setPhaseEdits(current => ({ ...current, [phaseKey]: { draft: next, phaseScreen: useDefault } }))
  }
  const resetPhase = () => {
    if (!phaseKey) return
    setPhaseEdits(current => {
      const next = { ...current }
      delete next[phaseKey]
      return next
    })
  }

  function choose(id: string) {
    const next = cueMap.get(id)
    if (next) { select(id); setDraft(initialDraft(next)) }
  }

  useEffect(() => {
    const connection: Socket<ServerEvents, ClientEvents> = io({
      path: liveSocketPath, transports: ['websocket'], auth: { mode: 'control' },
      reconnectionDelay: 500, autoConnect: false,
    })
    let clockTimer: ReturnType<typeof setInterval> | undefined
    let first = true
    const clock = () => {
      const sent = Date.now()
      connection.timeout(1500).emit('room:clock', (error, serverTime) => {
        if (!error) setLatency(Math.round(learnClock(serverTime, sent)))
      })
    }
    const receive = (snapshot: DeskState, reset = false) => {
      applyShow(snapshot.program, reset)
      showStore.setState({ pending: snapshot.pending })
      if (live.current?.program.ceremony?.id !== snapshot.program.ceremony?.id) {
        setPrepared(null)
        setPhaseEdits({})
      }
      live.current = snapshot
      setDesk(snapshot)
    }
    socket.current = connection
    connection.on('show:welcome', welcome => {
      seedClock(welcome.at)
      receive(welcome.desk, true)
      setRoster(welcome.roster)
      setStatus('Conectado')
      if (first) {
        first = false
        const order = welcome.desk.queue
        choose(order[order.indexOf(welcome.desk.program.scene.id) + 1] ?? order[0])
      }
      clearInterval(clockTimer)
      clock()
      clockTimer = setInterval(clock, 1200)
    })
    connection.on('show:desk', receive)
    connection.on('room:state', setRoster)
    connection.on('connect_error', error =>
      setStatus(error.data?.code === 'FORBIDDEN' || error.data?.code === 'AUTH_REQUIRED' ? 'Acesso negado' : 'Reconectando'))
    connection.on('disconnect', reason => {
      clearInterval(clockTimer)
      setStatus(reason === 'io server disconnect' ? 'Sessão encerrada' : 'Reconectando')
    })
    connection.connect()
    const timeline = setInterval(() => setNow(roomTime()), 150)
    return () => {
      clearInterval(timeline)
      clearInterval(clockTimer)
      connection.removeAllListeners()
      connection.disconnect()
      socket.current = null
    }
  }, [])

  const send: Send = async action => {
    if (!socket.current?.connected || !live.current || pendingRequest) return false
    setPending(true)
    setLiveAction(action.action === 'camera' || action.action === 'effect')
    setMessage('')
    try {
      const result = await socket.current.timeout(2600).emitWithAck('show:command', {
        ...action, revision: live.current.revision, id: crypto.randomUUID(),
      })
      if (!result.ok) setMessage(reasons[result.code] ?? 'Comando rejeitado pela sala.')
      return result.ok
    } catch {
      setMessage('Sem confirmação do servidor.')
      return false
    } finally { setPending(false) }
  }

  const advance = (from: string) => {
    const order = desk?.queue ?? []
    const next = order[order.indexOf(from) + 1]
    if (next) choose(next)
  }

  const take = async () => {
    if (livePreview && liveId) {
      if (await send({ action: 'youtube', youtubeId: liveId })) setLivePreview(false)
    } else if (rehearsal) {
      const command = previewPhase && previewPhase !== upcoming
        ? { op: 'phase', phase: previewPhase } as const : { op: 'advance' } as const
      const scene = previewPhase && edit ? { phase: previewPhase, ...edit } : undefined
      if (await send({ action: 'ceremony', ...command, scene })) {
        setPrepared(null)
        resetPhase()
      }
    } else if (await send({ action: 'take', cueId: cue.id, draft })) advance(cue.id)
  }

  const reorder = (index: number, direction: number) => {
    if (!desk) return
    const next = index + direction
    if (next < 0 || next >= desk.queue.length) return
    const order = [...desk.queue]
    ;[order[index], order[next]] = [order[next], order[index]]
    void send({ action: 'order', order })
  }

  const previewVideo = previewDraft.tracks.video
  const clip: Track | null = previewVideo ? {
    asset: previewVideo, at: now, position: 0, playing: false, loop: true, mute: true, volume: 0, fadeMs: 0,
  } : null

  const preview2D = livePreview && liveId ? <YouTubePlayer id={liveId} />
    : previewDraft.screen === 'youtube' && previewDraft.youtubeId ? <YouTubePlayer id={previewDraft.youtubeId} />
    : <Monitor key={phaseKey} slide={previewDraft.screen} track={clip}
      startedAt={now} copy={previewDraft.copy} ceremony={phaseScreen ? rehearsalPreview : null} look={previewLook} preview />

  return <main className="desk">
    <header className="desk-top">
      <div><a href="/live/">Resenha Awards</a><h1>Central de direção</h1></div>
      <div className="desk-connection">
        <span data-online={roster?.people.filter(person => person.connected).length ?? 0}>{roster?.people.filter(person => person.connected).length ?? 0} no auditório</span>
        <span role="status" data-state={status}>{status} · {latency === null ? 'relógio pendente' : latency + ' ms RTT'}</span>
      </div>
    </header>
    <div className="desk-layout">
      <aside className="desk-queue">
        <div className="desk-heading"><h2>{rehearsal ? 'Fases da cerimônia' : 'Fila de cenas'}</h2>
          {!rehearsal && <button type="button" aria-pressed={editQueue} onClick={() => setEditQueue(value => !value)}>Editar fila</button>}
        </div>
        {!rehearsal && editQueue && <label className="desk-inline">
          <input type="checkbox" checked={Boolean(desk?.auto)} disabled={busy} onChange={event => void send({ action: 'auto', enabled: event.target.checked })} />
          Execução sequencial
        </label>}
        {rehearsal && <p>{official ? 'Selecione uma fase disponível para preparar na prévia.' : 'Selecione uma fase para preparar na prévia.'}</p>}
        {rehearsal ? <ol>{phases.map(phase => <li key={phase} data-on-air={rehearsal.phase === phase}
          className={phase === previewPhase && !livePreview ? 'desk-selected' : ''}>
          <button type="button" className="desk-cue" aria-pressed={phase === previewPhase && !livePreview}
            disabled={!selectable.includes(phase)}
            title={selectable.includes(phase) ? undefined : 'Disponível na sequência oficial'}
            onClick={() => { setLivePreview(false); setPrepared(phase === upcoming ? null : phase) }}>{phaseTitle(phase)}</button>
        </li>)}</ol> : <ol>
          {(desk?.queue ?? showCues.map(item => item.id)).map((id, index, list) => <li key={id}
            className={id === selection ? 'desk-selected' : ''} data-on-air={program?.scene.id === id}>
            <button type="button" className="desk-cue" aria-pressed={id === selection} onClick={() => choose(id)}>
              <span>{cueMap.get(id)?.name}</span>
            </button>
            {editQueue && <>
              <button type="button" aria-label={'Subir ' + cueMap.get(id)?.name} disabled={busy || index === 0} onClick={() => reorder(index, -1)}>↑</button>
              <button type="button" aria-label={'Descer ' + cueMap.get(id)?.name} disabled={busy || index === list.length - 1} onClick={() => reorder(index, 1)}>↓</button>
            </>}
          </li>)}
        </ol>}
        <details className="desk-requests" open={desk?.requests.length ? true : undefined}>
        <summary>Solicitações do palco {desk?.requests.length ? `(${desk.requests.length})` : ''}</summary>
        {desk?.requests.length ? desk.requests.map(request => <div className="desk-request" key={request.id}>
          <strong>{request.name}</strong><span> solicita avanço</span>
          <div className="desk-group">
            <button type="button" disabled={busy} onClick={() => void send({ action: 'approve', requestId: request.id })}>Autorizar</button>
            <button type="button" disabled={busy} onClick={() => void send({ action: 'dismiss', requestId: request.id })}>Dispensar</button>
          </div>
        </div>) : <p>Nenhuma solicitação</p>}
        </details>
      </aside>
      <section className="desk-main">
        <div className="desk-monitors">
          <section className="desk-monitor desk-preview">
            <header><b>PRÉVIA</b><h2>{livePreview ? 'YouTube' : rehearsal ? (previewPhase ? phaseTitle(previewPhase) : 'Fim da cerimônia') : cue.name}</h2></header>
            <div className="desk-monitor-tools desk-preview-modes" role="group" aria-label="Visualização da prévia">
              <button type="button" aria-pressed={!preview3D} onClick={() => setPreview3D(false)}>2D</button>
              <button type="button" aria-pressed={preview3D} onClick={() => setPreview3D(true)}>3D</button>
            </div>
            {preview3D ? <PreviewMonitor cue={{
              id: livePreview && liveId ? 'youtube' : previewPhase ?? cue.id,
              name: livePreview && liveId ? 'YouTube' : previewPhase ? phaseTitle(previewPhase) : cue.name,
              draft: livePreview && liveId ? { ...previewDraft, screen: 'youtube', camera: 'screen', youtubeId: liveId } : previewDraft,
              ceremony: phaseScreen && !livePreview ? rehearsalPreview : null,
            }} fallback={preview2D} /> : preview2D}
            <p>{lightingPresets[previewDraft.light].title} · {shots[previewDraft.camera]}
              {' · ' + stageLooks[previewLook ?? 'bronze']}
              {rehearsal && previewCategory !== undefined ? ' · ' + awardCategories[previewCategory].name : ''}</p>
          </section>
          <section className="desk-monitor desk-program" data-revision={program?.version} data-cue={program?.scene.id}>
            <header><b>NO AR</b><h2>{program?.scene.name ?? 'Aguardando servidor'}</h2></header>
            {program ? <ProgramMonitor fallback={program.youtubeId ? <YouTubePlayer id={program.youtubeId} />
              : <Monitor slide={program.slide} track={program.media.video} startedAt={program.screenAt} copy={program.screenCopy}
                ceremony={program.ceremonyArt === false ? null : rehearsal} look={cycle?.current.look ?? program.panorama?.look} lookAt={cycle?.startedAt ?? program.panorama?.at} />} />
              : <div className="desk-feed" />}
            <p>{program ? `${cycle ? 'Ciclo automático · ' : ''}${lightingPresets[cycle?.current.preset ?? program.cue.preset].title} · ${shots[program.camera.shot]} · rev. ${program.version}` : 'Sem estado confirmado'}</p>
          </section>
        </div>
        <section className="desk-take" aria-label="Operação da transmissão">
          <button type="button" aria-label="NEXT" title="Preparar a próxima cena na prévia" disabled={busy || (rehearsal ? !upcoming : desk?.queue.at(-1) === selection)} onClick={() => { setLivePreview(false); if (rehearsal) setPrepared(null); else advance(selection) }}>Próxima cena</button>
          <button type="button" aria-label="TAKE" className="desk-hot" disabled={busy || (livePreview ? !liveId : blockedReveal || Boolean(rehearsal && (!previewPhase || rehearsal.pausedAt)) || (previewDraft.screen === 'youtube' && !previewDraft.youtubeId))} onClick={() => void take()}>Transmitir · TAKE</button>
          <button type="button" className="desk-stop" disabled={!online || pendingRequest} onClick={() => void send({ action: 'stop' })}>Pausar mídias e efeitos</button>
          {(message && !liveAction || pending || !livePreview && (rehearsal?.pausedAt || blockedReveal || prepared)) &&
            <p role="status">{(!liveAction && message) || (pending ? `Entrada agendada · ${timeLabel(pending.startsAt)}`
              : rehearsal?.pausedAt ? 'Cerimônia pausada. Use Retomar cerimônia para liberar o TAKE.'
              : blockedReveal ? 'Conclua o desempate ao vivo, confirme uma escolha manual ou pule a categoria se ela não recebeu votos.'
              : 'Fase preparada. Use TAKE para transmitir.')}</p>}
        </section>
        {(!rehearsal || defaultPhaseDraft) && <details className="desk-card desk-disclosure">
          <summary>Editar prévia</summary>
          {rehearsal && defaultPhaseDraft ? <>
            <Fields key={phaseKey} value={previewDraft} update={savePhase} phase={{
              defaultScreen: defaultPhaseDraft.screen, useDefault: phaseScreen,
              locked: Boolean(official && previewPhase === 'reveal'), change: savePhase,
            }} />
            {edit && <button type="button" className="desk-preview-reset" onClick={resetPhase}>Restaurar padrão da fase</button>}
          </> : <Fields key={selection} value={draft} update={setDraft} />}
        </details>}
        <RehearsalDesk state={rehearsal} plan={desk?.ceremony} people={roster?.people ?? []} busy={busy} officialAvailable={Boolean(desk?.officialAvailable)} officialSuspended={Boolean(desk?.officialSuspended)}
          send={request => send({ action: 'ceremony', ...request })} />
        <details className="desk-card desk-disclosure">
          <summary>Iluminação ao vivo</summary>
          {program && <LiveLighting key={`${program.cue.startedAt}:${program.intensity}:${program.speed}`}
            program={program} busy={busy} send={send} />}
        </details>
        <details className="desk-card desk-disclosure">
          <summary>YouTube</summary>
          <div className="desk-group">
            <label>Link do vídeo ou da live<input type="url" value={liveLink} maxLength={250}
              placeholder="Cole um link do YouTube"
              onChange={event => { setLiveLink(event.target.value); setLivePreview(false) }} /></label>
            <button type="button" disabled={!liveId} onClick={() => setLivePreview(true)}>Preparar na prévia</button>
            {program?.youtubeId && <button type="button" disabled={busy}
              onClick={() => void send({ action: 'youtube', youtubeId: null })}>Retirar do ar</button>}
          </div>
        </details>
        <details className="desk-card desk-disclosure">
          <summary>Câmera e efeitos ao vivo</summary>
          <p className="desk-live-status">
            <span role="status">{program ? `Câmera no ar · ${shots[program.camera.shot]}` : 'Câmera aguardando conexão'}
              {' · '}{onAirEffects.length ? onAirEffects.map(effect => specialEffects[effect.kind]).join(', ') : 'Sem efeitos ativos'}</span>
            <a href="/live/" target="_blank" rel="noopener">Ver no auditório</a>
          </p>
          {liveAction && message && <p role="alert">{message}</p>}
          <div className="desk-group">
            <label>Plano oficial
              <select value={officialShot} onChange={event => setOfficialShot(event.target.value as Shot)}>
                {Object.entries(shots).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label>Transição (ms)
              <input type="number" min={0} max={2500} step={50} value={cameraTransition} onChange={event => setCameraTransition(event.target.valueAsNumber)} />
            </label>
            <button type="button" disabled={busy || !Number.isFinite(cameraTransition) || cameraTransition < 0 || cameraTransition > 2500} onClick={() => void send({ action: 'camera', shot: officialShot, transitionMs: cameraTransition })}>Transmitir câmera</button>
            <label>Efeito temporário
              <select value={fx} onChange={event => setFx(event.target.value as Effect)}>
                {Object.entries(specialEffects).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <button type="button" disabled={busy} onClick={() => void send({ action: 'effect', kind: fx, duration: effectDurations[fx] })}>Disparar efeito</button>
          </div>
        </details>
        <details className="desk-card desk-disclosure">
          <summary>Mídia e áudio ao vivo</summary>
          <div className="desk-mixer">{program && channels.map(channel =>
            <MixerRow key={channel} channel={channel} track={program.media[channel]} send={send} busy={busy} now={now} />)}</div>
        </details>
        <details className="desk-card desk-disclosure">
          <summary>Registro de operações</summary>
          <ol className="desk-log">
            {[...(desk?.audit ?? [])].reverse().map(item => <li key={item.id}>
              <time>{timeLabel(item.at)}</time><span>{item.actor}</span><span>{item.action}</span><b data-ok={item.result === 'OK'}>{item.result}</b>
            </li>)}
          </ol>
        </details>
      </section>
    </div>
  </main>
}

createRoot(document.getElementById('root')!).render(<Desk />)
