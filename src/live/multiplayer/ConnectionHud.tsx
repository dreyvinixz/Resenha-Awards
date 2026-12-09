import { useState } from 'react'
import { useStore } from 'zustand'
import { connectionStore, retryRoom } from './connection'

const labels = {
  connecting: 'Conectando',
  online: 'Conectado',
  reconnecting: 'Reconectando',
  auth: 'Entrada indisponível',
  full: 'Sala cheia',
  closed: 'Desconectado',
} as const

export function ConnectionHud() {
  const state = useStore(connectionStore)
  const [open, setOpen] = useState(false)
  const online = state.people.filter(person => person.connected).length

  return <aside className="live-connection" aria-label="Conexão do auditório">
    <div className="live-connection-bar" role="status">
      <span className="live-connection-dot" data-status={state.status} aria-hidden="true" />
      <span>{labels[state.status]}</span>
      {(state.status === 'online' || state.status === 'reconnecting') && <>
        <span data-online={online}>{online}/{state.capacity} online</span>
        <span data-occupied={state.occupied}>{state.occupied} {state.occupied === 1 ? 'assento' : 'assentos'}</span>
        {state.latency !== null && <span data-latency={state.latency}>{state.latency} ms</span>}
      </>}
      {state.status === 'online' && <button type="button" aria-expanded={open} aria-controls="live-roster"
        onClick={() => setOpen(value => !value)}>Participantes</button>}
    </div>
    {state.message && <p className="live-connection-note" role="status">{state.message}</p>}
    {state.status === 'auth' && <div className="live-connection-actions">
      <button type="button" onClick={retryRoom}>Tentar novamente</button>
    </div>}
    {(state.status === 'full' || state.status === 'closed') && <div className="live-connection-actions">
      <button type="button" onClick={retryRoom}>Tentar novamente</button>
      {state.status === 'closed' && <a href="/api/auth/discord?returnTo=%2Flive%2F">Entrar com Discord</a>}
    </div>}
    {open && state.status === 'online' && <ul id="live-roster" className="live-roster">
      <li className="live-connection-actions">
        <a href="/api/auth/discord?returnTo=%2Flive%2F">Entrar como equipe</a>
        <a href="/live/controle/" target="_blank" rel="noopener">Central de direção</a>
      </li>
      {state.people.map(person => <li key={person.id} data-person={person.id}>
        <span className="live-connection-dot" data-status={person.connected ? 'online' : 'reconnecting'} aria-label={person.connected ? 'Conectado' : 'Reconectando'} />
        <strong>{person.name}{person.id === state.self ? ' (você)' : ''}</strong>
        {person.role !== 'Participant' && <small>{person.role}</small>}
        {person.seatId && <small>{person.seatId}</small>}
      </li>)}
    </ul>}
  </aside>
}
