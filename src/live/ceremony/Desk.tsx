import { useEffect, useState } from 'react'
import type { Person } from '../multiplayer/protocol'
import { awardCategories, phaseLabels } from './catalog.mjs'
import type { Ceremony, CeremonyCommand, CeremonyPreview } from './model'

const inviteLabels = {
  offered: 'Convite enviado', offline: 'Vencedor desconectado', none: 'Sem avatar vinculado',
  accepted: 'Convite aceito', declined: 'Convite recusado', skipped: 'Entrega presencial dispensada',
}
export function RehearsalDesk({ state, plan, people, busy, officialAvailable, officialSuspended, send }: {
  state?: Ceremony | null; plan?: CeremonyPreview | null; people: Person[]; busy: boolean
  officialAvailable: boolean; officialSuspended: boolean
  send: (command: CeremonyCommand) => Promise<boolean>
}) {
  const [skip, setSkip] = useState(0)
  const [castName, setCastName] = useState<number | null>(null)
  const [castActor, setCastActor] = useState('')
  const [manualNominee, setManualNominee] = useState<number | null>(null)
  const [card, setCard] = useState(0)
  const [cardSeconds, setCardSeconds] = useState(4.2)
  const [cardOrder, setCardOrder] = useState<number[]>([])
  useEffect(() => {
    setCastName(plan?.cast.nominee ?? null)
    setCastActor(plan?.cast.actorId ?? '')
  }, [state?.category, plan?.cast.nominee, plan?.cast.actorId])
  useEffect(() => {
    setManualNominee(null)
  }, [state?.id, state?.category, state?.phase, state?.poll?.id])
  useEffect(() => {
    setCard(state?.card ?? 0)
    setCardSeconds((state?.cardMs ?? 4200) / 1000)
    setCardOrder(state?.cardOrder?.length ? state.cardOrder : state ? awardCategories[state.category].nominees.map(item => item.entry) : [])
  }, [state?.category, state?.card, state?.cardMs, state?.cardOrder])

  const reorder = (index: number, offset: number) => setCardOrder(order => {
    const revised = [...order]
    ;[revised[index], revised[index + offset]] = [revised[index + offset], revised[index]]
    return revised
  })
  const action = (request: CeremonyCommand) => { void send(request) }
  if (!state) return <section className="desk-card desk-ceremony">
    <h2>Cerimônia</h2>
    <div className="desk-group">
      {officialSuspended
        ? <button type="button" disabled={busy} onClick={() => action({ op: 'restoreofficial' })}>Reabrir cerimônia oficial</button>
        : <button type="button" disabled={busy || !officialAvailable} onClick={() => action({ op: 'start', mode: 'official' })}>Iniciar cerimônia oficial</button>}
      <button type="button" disabled={busy} onClick={() => action({ op: 'start' })}>Iniciar ensaio</button>
    </div>
    {!officialAvailable && <small>Apuração oficial indisponível. A votação precisa estar encerrada.</small>}
  </section>
  const category = awardCategories[state.category]
  const official = state.mode === 'official'
  const shortlist = official ? category.nominees.filter(item => plan?.eligible?.includes(item.entry)) : category.nominees
  const nominee = state.winner ? category.nominees[state.winner.nominee] : null
  const tie = plan?.tie
  const needsTie = official && shortlist.length > 1
  const tieResolved = needsTie && plan?.cast.nominee != null
  const manualOptions = shortlist.filter(item => plan?.manualCandidates?.includes(item.entry))
  const manualChoice = manualOptions.some(item => item.entry === manualNominee) ? manualNominee : null
  const castOpen = ['category','nominees','suspense'].includes(state.phase)
  const presenterPool = people.filter(person => person.role === 'Presenter' && person.connected)
  const announce = ['reveal','invitation','trophy','speech'].includes(state.phase)
  const buttonsDisabled = busy || Boolean(state.pausedAt)
  const holder = state.trophy.id ? people.find(person => person.id === state.trophy.id)?.name ?? 'avatar desconectado' : null

  return <section className="desk-card desk-ceremony" data-phase={state.phase}>
    <div className="desk-heading"><h2>{official ? 'Cerimônia oficial' : 'Ensaio da cerimônia'}</h2><span className="desk-rehearsal-label">{official ? 'Apuração da votação final' : 'Vencedores fictícios'}</span></div>
    <p><strong>{state.category + 1}/{awardCategories.length} · {category.name}</strong> · {official && state.phase === 'reveal' ? 'Revelação oficial' : phaseLabels[state.phase]}</p>
    {plan?.nextCategory != null && <small>Próxima categoria · {awardCategories[plan.nextCategory].name}</small>}
    <div className="desk-group">
      <button type="button" disabled={busy} onClick={() => action({ op: state.pausedAt ? 'resume' : 'pause' })}>{state.pausedAt ? 'Retomar cerimônia' : 'Pausar cerimônia'}</button>
      {['reception','opening','entrance','category','nominees','suspense','intermission','closing'].includes(state.phase)
        && <button type="button" disabled={buttonsDisabled} onClick={() => action({ op: 'repeat' })}>{state.phase === 'entrance' ? 'Repetir entrada' : 'Repetir cena'}</button>}
      <button type="button" disabled={buttonsDisabled} onClick={() => action({ op: 'applause' })}>Aplauso coletivo</button>
      {(!official || state.phase === 'closing') &&
        <button type="button" disabled={busy} onClick={() => action({ op: 'finish' })}>{official ? 'Encerrar cerimônia' : 'Sair do ensaio'}</button>}
      {official && state.phase !== 'closing' &&
        <button type="button" disabled={busy} onClick={() => action({ op: 'exitofficial' })}>Sair da cerimônia oficial</button>}
      {!official && officialAvailable && <button type="button" disabled={busy}
        onClick={() => action(officialSuspended ? { op: 'restoreofficial' } : { op: 'start', mode: 'official' })}>
        {officialSuspended ? 'Encerrar ensaio e reabrir cerimônia oficial' : 'Encerrar ensaio e iniciar cerimônia oficial'}
      </button>}
      {['category','nominees','suspense','reveal','invitation','trophy','speech','return','intermission'].includes(state.phase) && <>
        <label htmlFor="award-skip">Saltar para categoria</label>
        <select id="award-skip" value={skip} onChange={event => setSkip(Number(event.target.value))}>
          {awardCategories.map(item => <option key={item.index} value={item.index}>{item.name}</option>)}
        </select>
        <button type="button" disabled={buttonsDisabled} onClick={() => action({ op: 'skip', category: skip })}>Confirmar salto</button>
      </>}
    </div>
    <div className="desk-group">
      {state.presenters.map((id, index) => <label key={index}>Apresentador {index + 1} · marca {index === 0 ? 'A' : 'B'}
        <select value={id ?? ''} disabled={buttonsDisabled} onChange={event => action({ op: 'presenter', slot: index, actorId: event.target.value || null })}>
          <option value="">Sem apresentador</option>
          {id && !presenterPool.some(person => person.id === id) && <option value={id}>Apresentador desconectado</option>}
          {presenterPool.map(person => <option key={person.id} value={person.id} disabled={state.presenters[1 - index] === person.id}>{person.name}</option>)}
        </select>
      </label>)}
      <button type="button" disabled={buttonsDisabled} onClick={() => action({ op: 'entry', enabled: !state.entry })}>
        {state.entry ? 'Liberar saída do palco' : 'Autorizar entrada no palco'}
      </button>
      <label>
        <span><input type="checkbox" checked={Boolean(state.publicStage)} disabled={buttonsDisabled}
          onChange={event => action({ op: 'publicstage', enabled: event.target.checked })} /> Palco aberto ao público</span>
      </label>
    </div>
    {castOpen && official && shortlist.length === 0 && <p>Categoria sem votos válidos. Salte para outra categoria.</p>}
    {needsTie && state.phase === 'suspense' && <div className="desk-group" aria-label="Desempate ao vivo">
      <button type="button" disabled={buttonsDisabled || tieResolved}
        onClick={() => action({ op: tie?.open ? 'closepoll' : 'openpoll' })}>
        {tie?.open ? 'Encerrar desempate' : tieResolved ? 'Desempate concluído' : tie ? 'Abrir nova rodada' : 'Abrir desempate'}
      </button>
      {tie && <span role="status">{tie.total} {tie.total === 1 ? 'voto' : 'votos'}
        {tie.votes.map(({ nominee, votes }) => ` · ${category.nominees[nominee].name} ${votes}`).join('')}
        {!tie.open && !tieResolved && ' · Abra outra rodada ou escolha manualmente.'}</span>}
    </div>}
    {manualOptions.length > 0 && <div className="desk-group">
      <label>Escolher vencedor do empate
        <select value={manualChoice ?? ''} disabled={buttonsDisabled}
          onChange={event => setManualNominee(event.target.value === '' ? null : Number(event.target.value))}>
          <option value="">Selecione um finalista</option>
          {manualOptions.map(item => <option key={item.entry} value={item.entry}>{item.name}</option>)}
        </select>
      </label>
      <button type="button" disabled={buttonsDisabled || manualChoice === null} onClick={() => {
        if (manualChoice !== null) action({ op: 'manualtie', nominee: manualChoice })
      }}>Confirmar desempate manual</button>
    </div>}
    {castOpen && shortlist.length > 0 && (!official || plan?.cast.nominee != null) && <div className="desk-group">
      <label>{!official ? 'Vencedor fictício' : 'Vencedor apurado'}
        <select value={castName ?? ''} disabled={official} onChange={event => setCastName(event.target.value === '' ? null : Number(event.target.value))}>
          {castName === null && <option value="">Selecione</option>}
          {shortlist.map(item => <option key={item.entry} value={item.entry}>{item.name}</option>)}
        </select>
      </label>
      {category.kind === 'people' && <label>Avatar convidado
        <select value={castActor} onChange={event => setCastActor(event.target.value)}>
          <option value="">Sem avatar</option>
          {castActor && !people.some(person => person.id === castActor) && <option value={castActor}>Avatar desconectado</option>}
          {people.filter(person => !state.presenters.includes(person.id)).map(person => <option key={person.id} value={person.id}>{person.name}{person.connected ? '' : ' · desconectado'}</option>)}
        </select>
      </label>}
      <button type="button" disabled={buttonsDisabled || castName === null} onClick={() => {
        if (castName !== null) action({ op: 'cast', category: state.category, nominee: castName, actorId: category.kind === 'people' ? castActor || null : null })
      }}>{official ? 'Confirmar seleção privada' : 'Salvar escalação privada'}</button>
    </div>}
    {state.phase === 'nominees' && <div className="desk-group">
      <label>Começar por
        <select value={card} onChange={event => setCard(Number(event.target.value))}>
          {category.nominees.map(item => <option key={item.entry} value={item.entry}>{item.name}</option>)}
        </select>
      </label>
      <label>Segundos por card <input type="number" min={1.8} max={25} step=".1" value={cardSeconds} onChange={event => setCardSeconds(event.target.valueAsNumber)} /></label>
      <button type="button" disabled={buttonsDisabled} onClick={() => action({ op: 'cards', card, ms: Math.round(cardSeconds * 1000), order: cardOrder })}>Aplicar cards</button>
    </div>}
    {state.phase === 'nominees' && <ol className="desk-finalist-order" aria-label="Sequência dos finalistas">
      {cardOrder.map((entry, index) => <li key={entry}><span>{category.nominees[entry].name}</span>
        <button type="button" disabled={buttonsDisabled || index === 0} aria-label={'Subir ' + category.nominees[entry].name} onClick={() => reorder(index, -1)}>↑</button>
        <button type="button" disabled={buttonsDisabled || index === cardOrder.length - 1} aria-label={'Descer ' + category.nominees[entry].name} onClick={() => reorder(index, 1)}>↓</button>
      </li>)}
    </ol>}
    {nominee && <p><strong>{nominee.name}</strong> · {state.winner && inviteLabels[state.winner.invite]} · Troféu {holder ? 'com ' + holder : 'no pedestal'}</p>}
    {announce && <div className="desk-group">
      {state.phase === 'trophy' && <><button type="button" disabled={buttonsDisabled || state.trophy.status !== 'stage'}
        onClick={() => action({ op: 'pickup' })}>Pegar troféu</button>
      <button type="button" disabled={buttonsDisabled || state.trophy.status !== 'host'} onClick={() => action({ op: 'transfer' })}>Entregar troféu</button></>}
      {state.winner?.actorId && state.trophy.status !== 'winner' && <button type="button" disabled={buttonsDisabled}
        onClick={() => action({ op: 'bypass' })}>Prosseguir sem entrega</button>}
      {state.winner?.actorId && <><button type="button" disabled={buttonsDisabled || state.trophy.status !== 'winner'} onClick={() => action({ op: 'gesture', actorId: state.winner?.actorId ?? null, clip: 'Photo' })}>Pose para foto</button>
        <button type="button" disabled={buttonsDisabled || state.phase !== 'speech'} onClick={() => action({ op: 'gesture', actorId: state.winner?.actorId ?? null, clip: 'Speaking' })}>Discurso do vencedor</button></>}
    </div>}
    {state.phase === 'trophy' && <small>Apresentador na marca dourada. Vencedor na marca azul.</small>}
    <div className="desk-group">
      {state.presenters.map((id, index) => id && <button type="button" key={id} disabled={buttonsDisabled}
        onClick={() => action({ op: 'gesture', actorId: id, clip: 'Speaking' })}>Discurso do apresentador {index + 1}</button>)}
      {state.gesture && <button type="button" disabled={buttonsDisabled} onClick={() => action({ op: 'gesture', actorId: null, clip: 'Speaking' })}>Encerrar gesto</button>}
    </div>
  </section>
}
