import { seatRequest } from './multiplayer/connection'
import { liveStore } from './state'

export const touchMovement = { forward: 0, strafe: 0 }

export function clearTouchMovement() {
  touchMovement.forward = 0
  touchMovement.strafe = 0
}

export function interactWithSeat() {
  const { seated, nearby } = liveStore.getState()
  const target = seated ?? nearby
  if (target) seatRequest(seated ? 'stand' : 'sit', target.id)
}
