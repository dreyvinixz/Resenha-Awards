import { clips, characters, defaultCharacter, reactionCooldown, reactions, isCharacter, isPresenterAvatar, presenterAvatars } from '../src/live/characters/catalog.mjs'
import { nearMark } from '../src/live/show/catalog.mjs'
import { wrapAngle } from '../src/live/multiplayer/rules.mjs'

export function characterAccess(env, allowDemo) {
  const bindings = new Map()
  for (const pair of (env.RESENHA_LIVE_CHARACTER_BINDINGS || '').split(',')) {
    const [account, id] = pair.trim().split('=')
    if (/^\d{17,20}$/.test(account) && isCharacter(id)) bindings.set('discord:' + account, id)
  }
  return (who, requestIsLocal, taken = () => false) => {
    const presenter = who.role === 'Presenter'
    const bound = bindings.get(who.key)
    const fallback = presenter ? presenterAvatars.find(id => !taken(id)) ?? defaultCharacter : defaultCharacter
    const assigned = bound && (!isPresenterAvatar(bound) || (presenter && !taken(bound))) ? bound : fallback
    const outfits = presenter ? presenterAvatars : []
    const available = allowDemo && requestIsLocal ? Object.keys(characters).filter(id => presenter || !isPresenterAvatar(id))
      : [...new Set([assigned, ...outfits, defaultCharacter])]
    return { assigned, available }
  }
}

export const newAnimation = (at, clip = 'Idle', speed = 1, options) => ({ clip, at, speed, ...options })

export function updateAnimation(p, now, priorYaw, publish) {
  const current = p.animation
  if (current.until > now && (current.seat || (current.reaction && !p.moving) || (current.clip === 'Turn' && !p.moving))) return
  const [x, y, z] = p.position
  if (!p.socket || p.moving || p.seatId || y < 1 || !nearMark(x, z, 1.45)) p.speaking = false
  const clip = p.seatId ? 'SeatedIdle' : p.moving ? 'Walk' : p.speaking ? 'Speaking'
    : p.socket && Math.abs(wrapAngle(p.yaw - priorYaw)) > 0.12 ? 'Turn' : 'Idle'
  if (current.clip !== clip || current.until <= now) {
    p.animation = newAnimation(now, clip, clip === 'Walk' ? 1.08 : 1, clip === 'Turn' ? { until: now + clips.Turn } : undefined)
    publish(p)
  }
}

export function react(p, key, now) {
  if (typeof key !== 'string' || !Object.hasOwn(reactions, key)) return 'BAD_REACTION'
  if (now < p.nextReaction) return 'TOO_FAST'
  if (p.moving || p.animation.seat && p.animation.until > now || p.speaking) return 'BUSY'
  const item = reactions[key]
  p.nextReaction = now + reactionCooldown
  p.animation = newAnimation(now, p.seatId ? item.seated : item.standing, 1, { reaction: key, until: now + item.duration })
}

export function speak(p, enabled, now) {
  const [x, y, z] = p.position
  if (p.role !== 'Presenter') return 'FORBIDDEN'
  if (typeof enabled !== 'boolean') return 'BAD_ANIMATION'
  if (enabled && (p.seatId || p.moving || y < 1 || !nearMark(x, z, 1.45) || p.animation.until > now)) return 'STAGE_REQUIRED'
  p.speaking = enabled
}
