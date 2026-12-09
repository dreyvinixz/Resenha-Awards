import { useState } from 'react'
import { useStore } from 'zustand'
import { characters, defaultCharacter, isPresenterAvatar, reactions } from './catalog.mjs'
import { connectionStore, reactInRoom, selectCharacter, setPresentationGesture } from '../multiplayer/connection'
import type { CharacterId, ReactionId } from '../multiplayer/protocol'

const reactionIds = Object.keys(reactions) as ReactionId[]
const avatarIds = Object.keys(characters).filter(id => !isPresenterAvatar(id))

export function CharacterControls() {
  const [open, setOpen] = useState(false)
  const online = useStore(connectionStore, state => state.status === 'online')
  const role = useStore(connectionStore, state => state.role)
  const available = useStore(connectionStore, state => state.available)
  const animation = useStore(connectionStore, state => state.animation)
  const id = useStore(connectionStore, state => state.people.find(person => person.id === state.self)?.avatar ?? defaultCharacter)
  if (!online) return null

  return <div className="live-character">
    <button className="live-icon-button" type="button" aria-label="Reações" title="Reações"
      aria-expanded={open} aria-controls={open ? 'live-character-panel' : undefined} onClick={() => setOpen(value => !value)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="8.75" />
        <path d="M8.5 11h.01m7 0h.01M8.75 14.5c1.75 2.2 4.75 2.2 6.5 0" />
      </svg>
    </button>
    {open && <section id="live-character-panel" aria-label="Personagem e reações">
      {available.length > 1 && <label className="live-character-identity">Personagem
        <select value={id} onChange={event => selectCharacter(event.target.value as CharacterId)}>
          {available.map(key => <option key={key} value={key}>{isPresenterAvatar(key) ? characters[key].name : 'Avatar ' + (avatarIds.indexOf(key) + 1)}</option>)}
        </select>
      </label>}
      <div className="live-character-reactions">
        {reactionIds.map(key => <button key={key} type="button" aria-pressed={animation?.reaction === key}
          onClick={event => { reactInRoom(key); event.currentTarget.blur() }}>{reactions[key].label}</button>)}
      </div>
      {role === 'Presenter' && <button type="button" aria-pressed={animation?.clip === 'Speaking'}
        onClick={() => setPresentationGesture(animation?.clip !== 'Speaking')}>Gestos de apresentação</button>}
    </section>}
  </div>
}
