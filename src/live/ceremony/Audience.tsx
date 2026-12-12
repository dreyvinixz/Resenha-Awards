import { useStore } from 'zustand'
import { answerCeremonyInvite, connectionStore } from '../multiplayer/connection'
import { showStore } from '../show/showState'
import { awardCategories } from './catalog.mjs'

export function CeremonyAudience() {
  const self = useStore(connectionStore, state => state.self)
  const state = useStore(showStore, state => state.program?.ceremony)
  if (!state) return null
  const invitation = state.winner?.actorId === self ? state.winner?.invite : null
  const presenter = self === null ? -1 : state.presenters.indexOf(self)
  const title = awardCategories[state.category]?.name
  const label = state.mode === 'official' ? 'Cerimônia oficial' : 'Ensaio da cerimônia'
  return <section className="live-ceremony" data-phase={state.phase} data-trophy={state.trophy.status} aria-label={label}>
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
}
