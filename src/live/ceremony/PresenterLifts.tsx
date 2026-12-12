import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { CanvasTexture, DoubleSide, type Group, type Sprite } from 'three'
import { liveStore } from '../state'
import { roomTime } from '../multiplayer/connection'
import { showStore } from '../show/showState'
import { liftElapsed, liftMarks, liftOffset, liftRiseMs, liftSmokeMs } from './lift.mjs'

function smokeTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const lobes = [[64, 64, 57, .8], [45, 66, 35, .65], [68, 40, 34, .65], [86, 67, 31, .65], [59, 87, 32, .6]]
  for (const [x, y, radius, strength] of lobes) {
    const ink = ctx.createRadialGradient(x, y, 0, x, y, radius)
    ink.addColorStop(0, `rgba(255,255,255,${strength})`)
    ink.addColorStop(.38, `rgba(255,255,255,${strength * .68})`)
    ink.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = ink
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  return new CanvasTexture(canvas)
}

function LiftStation({ index, smoke }: { index: number; smoke: CanvasTexture }) {
  const mark = liftMarks[index]
  const side = index ? 1 : -1
  const nozzleX = mark.x + side * 1.52
  const nozzleZ = mark.z + .45
  const deck = useRef<Group>(null!)
  const jet = useRef<Sprite>(null!)
  const puffs = useRef<Array<Sprite | null>>([])
  const reduced = useRef(matchMedia('(prefers-reduced-motion: reduce)'))

  useFrame(() => {
    const program = showStore.getState().program
    const show = liveStore.getState().show
    const now = roomTime()
    const ceremony = program?.ceremony
    const lift = ceremony?.lift
    const elapsed = lift ? liftElapsed(lift, ceremony.pausedAt, now) : -1
    const rise = lift?.slots[index] && elapsed >= 0 && elapsed < liftRiseMs
    deck.current.position.y = mark.y + (rise ? liftOffset(elapsed) : 0)
    const manual = program?.effects.find(effect => effect.kind === 'smoke' && effect.at <= now && now < effect.until)
    const entranceSmoke = Boolean(lift?.slots.some(Boolean) && elapsed >= 0 && elapsed < liftSmokeMs)
    const smokeTime = manual ? now - manual.at : entranceSmoke ? elapsed : -1
    const motion = show.lighting.settings.motion
    const quiet = motion === 'reduced' || (motion === 'system' && reduced.current.matches)
    const count = show.quality === 'high' ? 16 : show.quality === 'medium' ? 12 : 7
    const pressure = Math.max(0, Math.min(1, (smokeTime - 240) / 210, (2200 - smokeTime) / 520))
    jet.current.visible = show.effects && pressure > 0
    jet.current.material.opacity = pressure * (quiet ? .4 : .76)
    puffs.current.forEach((puff, i) => {
      if (!puff) return
      const age = (smokeTime - 240 - i * 1770 / (count - 1)) / 1000
      const life = 2.12 + (i % 3) * .17
      puff.visible = show.effects && i < count && age > 0 && age < life
      if (!puff.visible) return
      const t = age / life
      const swirl = Math.sin(i * 2.4 + age * 2) * t
      const size = .43 + age * (1.08 + (i % 4) * .12)
      puff.position.set(nozzleX + side * (age * .68 + swirl * .48),
        mark.y + .16 + age * (quiet ? 1.14 : 2.34) - age * age * .23,
        nozzleZ - age * .33 + Math.cos(i * 1.9) * t * .62)
      puff.scale.set(size, size * 1.23, 1)
      puff.material.rotation = i * 1.9 + (quiet ? 0 : t * .8)
      puff.material.opacity = (quiet ? .42 : .78) * Math.min(1, age * 9) * (1 - t * t)
    })
  }, -2)

  return <>
    <mesh position={[mark.x, mark.y - 1.04, mark.z]}>
      <cylinderGeometry args={[mark.radius, mark.radius, 2.08, 48, 1, true]} />
      <meshStandardMaterial color="#13131b" side={DoubleSide} roughness={.84} />
    </mesh>
    <group ref={deck} position={[mark.x, mark.y, mark.z]} name={`Elevador ${index + 1}`}>
      <mesh position={[0, -.085, 0]} receiveShadow>
        <cylinderGeometry args={[1.122, 1.103, .17, 48]} />
        <meshStandardMaterial color="#322a36" roughness={.37} metalness={.63} />
      </mesh>
      <mesh position={[0, .003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.045, 1.067, 48]} />
        <meshBasicMaterial color="#c4976a" />
      </mesh>
    </group>
    <mesh position={[nozzleX, mark.y + .048, nozzleZ]}>
      <cylinderGeometry args={[.11, .145, .096, 18]} />
      <meshStandardMaterial color="#1c1c28" roughness={.5} metalness={.68} />
    </mesh>
    <sprite ref={jet} position={[nozzleX + side * .14, mark.y + .67, nozzleZ]} scale={[.48, 1.47, 1]} visible={false}>
      <spriteMaterial map={smoke} color="#e0e8fc" rotation={-side * .26} transparent depthWrite={false} opacity={0} />
    </sprite>
    {Array.from({ length: 16 }, (_, i) =>
      <sprite key={i} name={`Fumaça ${index + 1}.${i + 1}`} ref={node => { puffs.current[i] = node }} visible={false}>
        <spriteMaterial map={smoke} color={index ? '#ddd1ff' : '#d9ecff'} transparent depthWrite={false} opacity={0} />
      </sprite>)}
  </>
}

export function PresenterLifts() {
  const smoke = useMemo(smokeTexture, [])
  useEffect(() => () => smoke.dispose(), [smoke])
  return <>{liftMarks.map((_, index) => <LiftStation key={index} index={index} smoke={smoke} />)}</>
}
