import { createHash } from 'node:crypto'
import { audienceAvatars, clips, defaultCharacter, reactionCooldown, reactions, isCharacter, isPresenterAvatar, presenterAvatars } from '../src/live/characters/catalog.mjs'
import { awardMarks, nearAwardMark } from '../src/live/ceremony/catalog.mjs'
import { marks as presenterMarks, nearMark } from '../src/live/show/catalog.mjs'
const awardMarksList = [awardMarks.host, awardMarks.winner]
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
    const index = createHash('sha256').update(who.key).digest()[0] % audienceAvatars.length
    const audienceOutfit = audienceAvatars[index]
    const fallback = (presenter ? presenterAvatars.find(id => !taken(id)) : undefined) ?? audienceOutfit
    const assigned = bound && (!isPresenterAvatar(bound) || (presenter && !taken(bound))) ? bound : fallback
    const available = [...new Set([
      ...audienceAvatars, ...(presenter ? presenterAvatars : []), assigned,
      ...(allowDemo && requestIsLocal ? [defaultCharacter] : []),
    ])]
    return { assigned, available }
  }
}

export const newAnimation = (at, clip = 'Idle', speed = 1, options) => ({ clip, at, speed, ...options })

export function ceremonyMotion(p, state, now, publish) {
  p.directedGesture = !state?.pausedAt && state?.gesture?.id === p.id && p.socket && !p.seatId && !p.moving
    && (state.entry && state.presenters.includes(p.id) || state.winner?.actorId === p.id && state.winner.invite === 'accepted')
    && [...awardMarksList, ...presenterMarks].some(mark => nearAwardMark(p.position, mark, .85)) ? state.gesture : null
  if (!state || state.pausedAt || !p.socket || p.moving || p.animation.seat && p.animation.until > now) return
  const trophy = state.trophy
  const transferring = trophy.status === 'winner' && (trophy.id === p.id || trophy.from === p.id) && now < trophy.at + clips.TrophyReceive
  if (transferring && trophy.at !== p.lastHandoff) {
    p.lastHandoff = trophy.at
    p.animation = newAnimation(trophy.at, trophy.id === p.id ? 'TrophyReceive' : 'TrophyOffer', 1, { until: trophy.at + clips.TrophyReceive })
    return publish(p)
  }
  const applause = state.collective
  if (applause && now < applause.until && p.lastCollective !== applause.at && !p.directedGesture && !p.speaking && !p.animation.reaction) {
    p.lastCollective = applause.at
    p.animation = newAnimation(applause.at, p.seatId ? 'SeatedClap' : 'Clap', 1, {
      until: applause.until, reaction: 'clap', collective: true,
    })
    publish(p)
  }
}

export function updateAnimation(p, now, priorYaw, publish) {
  const current = p.animation
  if (current.until > now && (current.seat || current.clip === 'TrophyOffer' || current.clip === 'TrophyReceive' || (current.reaction && !p.moving) || (current.clip === 'Turn' && !p.moving))) return
  const [x, y, z] = p.position
  if (!p.socket || p.moving || p.seatId || y < 1 || !nearMark(x, z, 1.45)) p.speaking = false
  const clip = p.seatId ? 'SeatedIdle' : p.moving ? 'Walk' : p.directedGesture ? p.directedGesture.clip : p.speaking ? 'Speaking'
    : p.socket && Math.abs(wrapAngle(p.yaw - priorYaw)) > 0.12 ? 'Turn' : 'Idle'
  if (current.clip !== clip || current.until <= now) {
    p.animation = newAnimation(p.directedGesture?.clip === clip ? p.directedGesture.at : now, clip, clip === 'Walk' ? 1.08 : 1, clip === 'Turn' ? { until: now + clips.Turn } : undefined)
    publish(p)
  }
}

export function react(p, key, now) {
  if (typeof key !== 'string' || !Object.hasOwn(reactions, key)) return 'BAD_REACTION'
  if (now < p.nextReaction) return 'TOO_FAST'
  if (p.moving || (p.animation.seat || ['TrophyOffer', 'TrophyReceive'].includes(p.animation.clip)) && p.animation.until > now || p.speaking) return 'BUSY'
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
