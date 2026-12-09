import { useState } from 'react'
import { useStore } from 'zustand'
import { characters, defaultCharacter, reactions } from './catalog.mjs'
import { connectionStore, reactInRoom, selectCharacter, setPresentationGesture } from '../multiplayer/connection'
import type { CharacterId, ReactionId } from '../multiplayer/protocol'

const reactionIds = Object.keys(reactions) as ReactionId[]

export function CharacterControls() {
  const [open, setOpen] = useState(false)
  const online = useStore(connectionStore, state => state.status === 'online')
  const role = useStore(connectionStore, state => state.role)
  const available = useStore(connectionStore, state => state.available)
  const animation = useStore(connectionStore, state => state.animation)
  const id = useStore(connectionStore, state => state.people.find(person => person.id === state.self)?.avatar ?? defaultCharacter)
  if (!online) return null

  return <div className="live-character">
    <button type="button" aria-expanded={open} aria-controls="live-character-panel" onClick={() => setOpen(value => !value)}>Reações</button>
    {open && <section id="live-character-panel" aria-label="Personagem e reações">
      <div className="live-character-identity">
        <img src={characters[id].portrait} alt="" width={40} height={40} />
        {available.length > 1 ? <label>Personagem
          <select value={id} onChange={event => selectCharacter(event.target.value as CharacterId)}>
            {available.map(key => <option key={key} value={key}>{characters[key].name}</option>)}
          </select>
        </label> : <span>{characters[id].name}</span>}
      </div>
      <div className="live-character-reactions">
        {reactionIds.map(key => <button key={key} type="button" aria-pressed={animation?.reaction === key}
          onClick={event => { reactInRoom(key); event.currentTarget.blur() }}>{reactions[key].label}</button>)}
      </div>
      {role === 'Presenter' && <button type="button" aria-pressed={animation?.clip === 'Speaking'}
        onClick={() => setPresentationGesture(animation?.clip !== 'Speaking')}>Gestos de apresentação</button>}
    </section>}
  </div>
}
