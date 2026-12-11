import { useState } from 'react'
import { useStore } from 'zustand'
import { audienceAvatars, characters, reactions } from './catalog.mjs'
import { connectionStore, reactInRoom, selectCharacter, setPresentationGesture } from '../multiplayer/connection'
import type { CharacterId, ReactionId } from '../multiplayer/protocol'

const reactionIds = Object.keys(reactions) as ReactionId[]
const avatarIds: readonly string[] = audienceAvatars

export function CharacterControls() {
  const [panel, setPanel] = useState<'outfits' | 'reactions' | null>(null)
  const online = useStore(connectionStore, state => state.status === 'online')
  const role = useStore(connectionStore, state => state.role)
  const available = useStore(connectionStore, state => state.available)
  const animation = useStore(connectionStore, state => state.animation)
  const id = useStore(connectionStore, state => state.people.find(person => person.id === state.self)?.avatar)
  if (!online) return null

  const toggle = (next: 'outfits' | 'reactions') => setPanel(current => current === next ? null : next)
  return <div className="live-character">
    <div className="live-character-actions">
      {available.length > 1 && <button className="live-outfit-button" type="button" aria-label="Trocar roupa"
        aria-expanded={panel === 'outfits'} aria-controls={panel === 'outfits' ? 'live-outfit-panel' : undefined}
        onClick={() => toggle('outfits')}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
          <path d="M8.5 4 3 7l2.2 4.2L8 10v10h8V10l2.8 1.2L21 7l-5.5-3a3.5 3.5 0 0 1-7 0Z" />
        </svg>
        Roupa
      </button>}
      <button className="live-icon-button" type="button" aria-label="Reações" title="Reações"
        aria-expanded={panel === 'reactions'} aria-controls={panel === 'reactions' ? 'live-reaction-panel' : undefined}
        onClick={() => toggle('reactions')}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="8.75" />
          <path d="M8.5 11h.01m7 0h.01M8.75 14.5c1.75 2.2 4.75 2.2 6.5 0" />
        </svg>
      </button>
    </div>
    {panel === 'outfits' && <section id="live-outfit-panel" aria-label="Figurino do personagem">
      <label className="live-character-identity">Figurino
        <select value={id} onChange={event => selectCharacter(event.target.value as CharacterId)}>
          {available.map(key => <option key={key} value={key}>{avatarIds.includes(key) ? 'Avatar ' + (avatarIds.indexOf(key) + 1) : characters[key].name}</option>)}
        </select>
      </label>
    </section>}
    {panel === 'reactions' && <section id="live-reaction-panel" aria-label="Reações e gestos">
      <div className="live-character-reactions">
        {reactionIds.map(key => <button key={key} type="button" aria-pressed={animation?.reaction === key}
          onClick={event => { reactInRoom(key); event.currentTarget.blur() }}>{reactions[key].label}</button>)}
      </div>
      {role === 'Presenter' && <button type="button" aria-pressed={animation?.clip === 'Speaking'}
        onClick={() => setPresentationGesture(animation?.clip !== 'Speaking')}>Gestos de apresentação</button>}
    </section>}
  </div>
}
