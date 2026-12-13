import { useFrame, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { MathUtils } from 'three'
import { cameraModes } from './configuration'
import { direct, liveStore, nearestSeat } from './state'
import { actor } from './multiplayer/actor'
import { canEnterStage, canWalk, connectionStore, correctPosition, inHandoff, inRehearsal, jumpInRoom, roomTime, setMovement } from './multiplayer/connection'
import { jumpDuration, move } from './multiplayer/rules.mjs'
import { clearTouchMovement, interactWithSeat, touchMovement } from './playerInput'

export { actor } from './multiplayer/actor'

const movementKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD']

const pressed = new Set<string>()

export function PlayerController() {
  const canvas = useThree(state => state.gl.domElement)

  useEffect(() => {
    let drag: number | null = null
    let lastX = 0
    let lastY = 0
    const active = () => liveStore.getState().show.camera !== 'official'
    const clear = () => { pressed.clear(); clearTouchMovement(); drag = null }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey
        || (event.target instanceof HTMLElement && event.target.closest('select, input, textarea, [contenteditable="true"]'))) return
      if (!event.repeat && /^[1-3]$/.test(event.key)) {
        direct({ type: 'camera', value: cameraModes[Number(event.key) - 1] })
      }
      if (!active()) return
      if (movementKeys.includes(event.code)) {
        event.preventDefault()
        pressed.add(event.code)
      }
      if (event.code === 'Space') {
        event.preventDefault()
        if (!event.repeat) jumpInRoom()
      }
      if (event.code === 'KeyE' && !event.repeat) interactWithSeat()
    }
    const onKeyUp = (event: KeyboardEvent) => { pressed.delete(event.code) }
    const look = (dx: number, dy: number, sensitivity = 0.00255) => {
      if (!active()) return
      const seat = liveStore.getState().seated
      actor.yaw -= dx * sensitivity
      if (seat) actor.yaw = MathUtils.clamp(actor.yaw, seat.yaw - 1.35, seat.yaw + 1.35)
      actor.pitch = MathUtils.clamp(actor.pitch - dy * sensitivity, -0.92, 0.75)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || drag !== null || !active()) return
      canvas.focus({ preventScroll: true })
      if (event.pointerType === 'mouse' && event.shiftKey && canvas.requestPointerLock) {
        try { void Promise.resolve(canvas.requestPointerLock()).catch(() => {}) } catch { /* Drag remains available. */ }
        return
      }
      drag = event.pointerId
      lastX = event.clientX
      lastY = event.clientY
      canvas.setPointerCapture(event.pointerId)
    }
    const onPointerMove = (event: PointerEvent) => {
      if (document.pointerLockElement === canvas) look(event.movementX, event.movementY)
      else if (drag === event.pointerId) {
        const sensitivity = event.pointerType === 'touch' ? 0.004 : undefined
        look(event.clientX - lastX, event.clientY - lastY, sensitivity)
        lastX = event.clientX
        lastY = event.clientY
      }
    }
    const onPointerUp = (event: PointerEvent) => { if (event.pointerId === drag) drag = null }
    const onLock = () => liveStore.setState({ captured: document.pointerLockElement === canvas })
    const unsubscribe = liveStore.subscribe((next, previous) => {
      if (next.show.camera !== previous.show.camera) clear()
    })
    canvas.tabIndex = 0
    canvas.setAttribute('aria-label', 'Cena tridimensional do auditório')
    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerUp)
    canvas.addEventListener('lostpointercapture', onPointerUp)
    document.addEventListener('pointerlockchange', onLock)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', clear)
    return () => {
      unsubscribe()
      if (document.pointerLockElement === canvas) document.exitPointerLock()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('lostpointercapture', onPointerUp)
      document.removeEventListener('pointerlockchange', onLock)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', clear)
      clear()
    }
  }, [canvas])

  useFrame((_, delta) => {
    const { position } = actor
    const { show, seated, seats, nearby } = liveStore.getState()
    const dt = Math.min(delta, 0.15)
    const transition = connectionStore.getState().animation
    const standingUp = transition?.clip === 'StandUp' && roomTime() < (transition.until ?? 0)
    const active = canWalk() && show.camera !== 'official' && !standingUp && !inHandoff(roomTime())
    let forward = 0
    let strafe = 0
    if (active && !seated) {
      forward = Number(pressed.has('KeyW')) - Number(pressed.has('KeyS'))
      strafe = Number(pressed.has('KeyD')) - Number(pressed.has('KeyA'))
      if (!forward && !strafe) ({ forward, strafe } = touchMovement)
    }
    setMovement(forward, strafe, actor.yaw)
    let moving = false
    if (forward || strafe) {
      const [oldX, , oldZ] = position
      moving = move(position, { forward, strafe, yaw: actor.yaw }, dt, seats, canEnterStage(), inRehearsal())
      if (moving) actor.heading = Math.atan2(oldX - position[0], oldZ - position[2])
    }
    correctPosition(dt)
    actor.walking = moving
    actor.moving = MathUtils.damp(actor.moving, moving ? 1 : 0, 12, dt)
    actor.gait += dt * 11 * actor.moving
    const jumping = actor.jumpAt !== undefined && roomTime() < actor.jumpAt + jumpDuration
    const candidate = active && !seated && !jumping ? nearestSeat(seats, position[0], position[2]) ?? null : null
    if (candidate !== nearby) liveStore.setState({ nearby: candidate })
  }, -3)

  return null
}
