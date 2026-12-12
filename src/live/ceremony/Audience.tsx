import { useState } from 'react'
import { useStore } from 'zustand'
import { answerCeremonyInvite, connectionStore, voteInCeremony } from '../multiplayer/connection'
import { showStore } from '../show/showState'
import type { Ceremony } from './model'
import { awardCategories } from './catalog.mjs'

function TieVote({ poll, category, paused }: { poll: NonNullable<Ceremony['poll']>; category: number; paused: boolean }) {
  const { canTieVote, canDemoTieVote, tieVoted } = useStore(connectionStore)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const award = awardCategories[category]
  const send = async (nominee: number) => {
    setBusy(true)
    setMessage('')
    setMessage(await voteInCeremony(poll.id, nominee) ?? '')
    setBusy(false)
  }

  return <section className="live-tie" aria-label={`Desempate de ${award.name}`}>
    <strong>Desempate ao vivo · {award.name}</strong>
    {tieVoted === poll.id ? <p role="status">Voto confirmado.</p>
      : canTieVote ? <div className="live-tie-options">{poll.nominees.map(nominee =>
        <button key={nominee} type="button" disabled={busy || paused} onClick={() => void send(nominee)}>{award.nominees[nominee].name}</button>)}</div>
      : <a href="/api/auth/discord?returnTo=%2Flive%2F">Entrar com Discord para votar</a>}
    {!canTieVote && canDemoTieVote && <button type="button" disabled={busy} onClick={async () => {
      setBusy(true)
      try {
        const response = await fetch('/api/live/guest', { method: 'POST' })
        if (!response.ok) throw new Error()
        location.reload()
      } catch {
        setMessage('O acesso de teste está indisponível.')
        setBusy(false)
      }
    }}>Votar como convidado local</button>}
    {paused && <p role="status">Votação pausada.</p>}
    {message && <p role="status">{message}</p>}
  </section>
}

export function CeremonyAudience() {
  const self = useStore(connectionStore, state => state.self)
  const state = useStore(showStore, state => state.program?.ceremony)
  if (!state) return null
  const invitation = state.winner?.actorId === self ? state.winner?.invite : null
  const presenter = self === null ? -1 : state.presenters.indexOf(self)
  const title = awardCategories[state.category]?.name
  const label = state.mode === 'official' ? 'Cerimônia oficial' : 'Ensaio da cerimônia'
  return <>
  {state.poll && <TieVote key={state.poll.id} poll={state.poll} category={state.category} paused={Boolean(state.pausedAt)} />}
  <section className="live-ceremony" data-phase={state.phase} data-trophy={state.trophy.status} aria-label={label}>
    <strong>{label} {state.pausedAt ? '· pausa' : ''}</strong>
    {state.phase !== 'reception' && title && <span>{title}</span>}
    {presenter >= 0 && state.entry && state.phase === 'entrance' && <p>Vá até a marca {presenter === 0 ? 'A' : 'B'} do palco.</p>}
    {invitation === 'offered' && <><p>Você foi convidado a subir ao palco.</p><div>
      <button type="button" disabled={Boolean(state.pausedAt)} onClick={() => answerCeremonyInvite(true)}>Aceitar convite</button>
      <button type="button" disabled={Boolean(state.pausedAt)} onClick={() => answerCeremonyInvite(false)}>Recusar</button>
    </div></>}
    {invitation === 'accepted' && ['invitation','reveal','trophy','speech'].includes(state.phase)
      && <p>Use uma câmera pessoal e caminhe até a marca azul no palco.</p>}
    {invitation === 'accepted' && state.phase === 'return' && <p>Você já pode voltar à plateia.</p>}
  </section>
  </>
}
