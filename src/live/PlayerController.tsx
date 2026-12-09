import { useFrame, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { MathUtils } from 'three'
import { cameras, playerCamera } from './configuration'
import { direct, liveStore, nearestSeat } from './state'
import { actor } from './multiplayer/actor'
import { canPresent, canWalk, correctPosition, seatRequest, setMovement } from './multiplayer/connection'
import { move } from './multiplayer/rules.mjs'
import { showStore } from './show/showState'

export { actor } from './multiplayer/actor'

const movementKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD']
const cameraKeys = Object.keys(cameras) as Array<keyof typeof cameras>

function interact() {
  const { seats, seated, nearby } = liveStore.getState()
  const target = seated ?? nearby
  if (!target) return
  seatRequest(seated ? 'stand' : 'sit', target.id)
}

const pressed = new Set<string>()

export function PlayerController() {
  const canvas = useThree(state => state.gl.domElement)

  useEffect(() => {
    let drag: number | null = null
    let lastX = 0
    let lastY = 0
    const active = () => !showStore.getState().follow && playerCamera(liveStore.getState().show.camera)
    const clear = () => { pressed.clear(); drag = null }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey
        || (event.target instanceof HTMLElement && event.target.closest('button, a, select, input, textarea, summary'))) return
      const cameraIndex = Number(event.key) - 1
      if (!event.repeat && /^[1-5]$/.test(event.key)) direct({ type: 'camera', value: cameraKeys[cameraIndex] })
      if (!active()) return
      if (movementKeys.includes(event.code)) {
        event.preventDefault()
        pressed.add(event.code)
      }
      if (event.code === 'KeyE' && !event.repeat) interact()
    }
    const onKeyUp = (event: KeyboardEvent) => { pressed.delete(event.code) }
    const look = (dx: number, dy: number) => {
      if (!active()) return
      const seat = liveStore.getState().seated
      actor.yaw -= dx * 0.00255
      if (seat) actor.yaw = MathUtils.clamp(actor.yaw, seat.yaw - 1.35, seat.yaw + 1.35)
      actor.pitch = MathUtils.clamp(actor.pitch - dy * 0.00255, -0.92, 0.75)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || showStore.getState().follow) return
      if (!active()) direct({ type: 'camera', value: 'first' })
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
        look(event.clientX - lastX, event.clientY - lastY)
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
    const dt = Math.min(delta, 0.075)
    const active = canWalk() && !showStore.getState().follow && playerCamera(show.camera)
    const forward = active ? Number(pressed.has('KeyW')) - Number(pressed.has('KeyS')) : 0
    const strafe = active ? Number(pressed.has('KeyD')) - Number(pressed.has('KeyA')) : 0
    setMovement(seated ? 0 : forward, seated ? 0 : strafe, actor.yaw)
    let moving = false
    if (active && !seated && (forward || strafe)) {
      moving = move(position, { forward, strafe, yaw: actor.yaw }, dt, seats, canPresent())
    }
    correctPosition(dt)
    actor.moving = MathUtils.damp(actor.moving, moving ? 1 : 0, 12, dt)
    actor.gait += dt * 11 * actor.moving
    const candidate = active && !seated ? nearestSeat(seats, position[0], position[2]) ?? null : null
    if (candidate !== nearby) liveStore.setState({ nearby: candidate })
  }, -3)

  return null
}
