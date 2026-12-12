import { useEffect, useRef, type PointerEvent } from 'react'
import { clearTouchMovement, touchMovement } from './playerInput'

export function TouchMovement() {
  const pointer = useRef<number | null>(null)
  const thumb = useRef<HTMLSpanElement>(null)

  function reset() {
    pointer.current = null
    clearTouchMovement()
    if (thumb.current) thumb.current.style.transform = ''
  }

  useEffect(() => {
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('blur', reset)
      reset()
    }
  }, [])

  function move(event: PointerEvent<HTMLDivElement>) {
    if (pointer.current !== event.pointerId) return
    const box = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - (box.left + box.width / 2)
    const y = event.clientY - (box.top + box.height / 2)
    const radius = box.width * .32
    const distance = Math.hypot(x, y)
    const scale = distance > radius ? radius / distance : 1
    if (thumb.current) thumb.current.style.transform = `translate(${x * scale}px, ${y * scale}px)`
    const deadZone = radius * .18
    if (distance <= deadZone) {
      clearTouchMovement()
      return
    }
    const strength = Math.min(1, (distance - deadZone) / (radius - deadZone))
    touchMovement.forward = Math.round(-y * strength / distance * 1000) / 1000
    touchMovement.strafe = Math.round(x * strength / distance * 1000) / 1000
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (pointer.current !== null || event.button !== 0) return
    pointer.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    move(event)
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (pointer.current === event.pointerId) reset()
  }

  return <div className="live-touch-move" role="group" aria-label="Controle de movimento"
    onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
    <span className="live-touch-thumb" ref={thumb} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 7l3-3 3 3m-6 10 3 3 3-3M7 9l-3 3 3 3m10-6 3 3-3 3" />
      </svg>
    </span>
  </div>
}
