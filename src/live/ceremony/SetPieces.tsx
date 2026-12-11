import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { CanvasTexture, Shape, SRGBColorSpace, Vector2, Vector3, type Group } from 'three'
import { useStore } from 'zustand'
import { connectionStore, roomTime } from '../multiplayer/connection'
import { showStore } from '../show/showState'
import { avatarRoots } from '../characters/roots'
import { awardMarks } from './catalog.mjs'

const profile = [[.02, 0], [.15, 0], [.16, .025], [.12, .045], [.11, .08], [.058, .11],
  [.041, .32], [.06, .37], [.093, .39], [.085, .42], [.028, .45]].map(([x,y]) => new Vector2(x,y))

function AwardModel() {
  const emblem = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 64
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#d9ad63'
    ctx.fillRect(0, 0, 256, 64)
    ctx.fillStyle = '#332015'
    ctx.font = 'bold 28px system-ui'
    ctx.textAlign = 'center'
    ctx.fillText('RESENHA AWARDS', 128, 41)
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    return texture
  }, [])
  useEffect(() => () => emblem.dispose(), [emblem])
  const blade = useMemo(() => {
    const shape = new Shape()
    shape.moveTo(-.04, -.17)
    shape.bezierCurveTo(-.065, -.018, -.18, .032, -.145, .17)
    shape.bezierCurveTo(-.03, .126, .055, .218, .15, .26)
    shape.bezierCurveTo(.123, .104, .07, -.01, .03, -.16)
    shape.closePath()
    return shape
  }, [])
  return <>
    <mesh position={[0, .038, 0]}>
      <cylinderGeometry args={[.125, .151, .076, 32]} />
      <meshStandardMaterial color="#252738" metalness={.48} roughness={.32} />
    </mesh>
    <mesh position={[0, .041, .136]}>
      <boxGeometry args={[.143, .032, .017]} />
      <meshStandardMaterial color="#e9b778" metalness={.52} roughness={.30} />
    </mesh>
    <mesh position={[0, .041, .146]}>
      <planeGeometry args={[.138, .031]} />
      <meshBasicMaterial map={emblem} />
    </mesh>
    <mesh position={[0,.06,0]}>
      <latheGeometry args={[profile, 32]} />
      <meshStandardMaterial color="#eac26b" metalness={.72} roughness={.24} emissive="#a25d19" emissiveIntensity={.27} />
    </mesh>
    {[-1, 1].map(side => <mesh key={side} position={[side * .064, .46, -.017]} scale={[side, 1, 1]} rotation={[0, side * .36, side * -.11]}>
      <extrudeGeometry args={[blade, { depth: .028, bevelEnabled: true, bevelThickness: .017, bevelSize: .014, bevelSegments: 2, curveSegments: 12 }]} />
      <meshStandardMaterial color={side < 0 ? '#be8039' : '#f1c673'} metalness={.74} roughness={.24} emissive="#8d4913" emissiveIntensity={.21} />
    </mesh>)}
    <mesh position={[0, .52, .025]} rotation={[0, .34, .78]}>
      <boxGeometry args={[.089, .089, .065]} />
      <meshStandardMaterial color="#fff4ba" metalness={.48} roughness={.20} emissive="#fec36c" emissiveIntensity={.48} />
    </mesh>
  </>
}

export function CeremonySet() {
  const state = useStore(showStore, state => state.program?.ceremony)
  const self = useStore(connectionStore, state => state.self)
  const role = useStore(connectionStore, state => state.role)
  const trophy = useRef<Group>(null)
  const ring = useRef<Group>(null)
  const scratch = useMemo(() => ({ current: new Vector3(), prior: new Vector3(), fallback: new Vector3(.21, 1.04, -.18) }), [])

  useFrame(() => {
    if (!trophy.current || !ring.current || !state) return
    const { stand } = awardMarks
    const actor = (id: string | null | undefined) => id ? avatarRoots.get(id) : undefined
    const corresponding = actor(state.trophy.id)
    const hand = state.trophy.status === 'host' ? corresponding?.userData.leftHand : corresponding?.userData.rightHand
    const now = roomTime()
    const progress = Math.max(0, Math.min(1, (now - state.trophy.at) / 620))
    if (state.trophy.status === 'stage') {
      trophy.current.visible = true
      trophy.current.position.set(stand.x, stand.y + .76, stand.z)
    } else {
      trophy.current.visible = Boolean(corresponding?.visible)
      if (corresponding?.visible) {
        if (hand) hand.getWorldPosition(scratch.current)
        else corresponding.getWorldPosition(scratch.current).add(scratch.fallback)
        const from = progress < 1 ? actor(state.trophy.from)?.userData.leftHand : null
        if (from) {
          from.getWorldPosition(scratch.prior)
          scratch.current.lerpVectors(scratch.prior, scratch.current, progress * progress * (3 - 2 * progress))
        }
        trophy.current.position.copy(scratch.current)
        trophy.current.position.y -= .11
      }
    }
    trophy.current.scale.setScalar(state.trophy.status === 'stage' ? 1 : .71)
    const winner = actor(state.winner?.actorId)
    ring.current.visible = Boolean(winner?.visible && ['reveal', 'invitation', 'trophy', 'speech'].includes(state.phase))
    if (winner?.visible) { ring.current.position.copy(winner.position); ring.current.position.y += .018 }
  }, -1)

  if (!state || !['entrance', 'category', 'nominees', 'suspense', 'reveal', 'invitation', 'trophy', 'speech', 'return'].includes(state.phase)) return null
  const { stand, host, winner } = awardMarks
  const canSee = role === 'Director' || role === 'Presenter' && self !== null && state.presenters.includes(self) || state.winner?.actorId === self
  return <>
    <group position={[stand.x, stand.y, stand.z]}>
      <mesh position={[0, .045, 0]}><cylinderGeometry args={[.27, .33, .09, 24]} /><meshStandardMaterial color="#272737" metalness={.64} /></mesh>
      <mesh position={[0, .38, 0]}><cylinderGeometry args={[.16, .20, .68, 24]} /><meshStandardMaterial color="#272737" metalness={.55} /></mesh>
      <mesh position={[0, .72, 0]}><cylinderGeometry args={[.25, .205, .08, 24]} /><meshStandardMaterial color="#b98c55" metalness={.66} emissive="#503117" /></mesh>
    </group>
    {canSee && [host, winner].map((mark, i) => <mesh key={i} position={[mark.x, mark.y + .008, mark.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[.33, .35, 32]} /><meshBasicMaterial color={i ? '#a5cced' : '#efba77'} transparent opacity={.72} />
    </mesh>)}
    <group ref={trophy}><AwardModel /></group>
    <group ref={ring} visible={false}><mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[.49, .514, 40]} />
      <meshBasicMaterial color="#ffde8c" transparent opacity={.75} toneMapped={false} /></mesh></group>
  </>
}
