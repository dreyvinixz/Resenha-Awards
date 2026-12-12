import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, Color, Object3D, type InstancedMesh, type MeshBasicMaterial, type SpriteMaterial } from 'three'
import { useStore } from 'zustand'
import { liveStore } from '../state'
import { roomTime, connectionStore } from '../multiplayer/connection'
import { makeHalo } from '../lighting/LightBeam'
import { marks } from './catalog.mjs'
import { effectWeight } from './effects'
import { showStore } from './showState'

function Confetti() {
  const mesh = useRef<InstancedMesh>(null!)
  const material = useRef<MeshBasicMaterial>(null!)
  const pose = useMemo(() => new Object3D(), [])
  const quality = useStore(liveStore, state => state.show.quality)
  const count = quality === 'low' ? 14 : quality === 'medium' ? 54 : 98
  const colors = useMemo(() => ['#ffd497', '#ffe4ad', '#57a6ff', '#9e7eee'].map(value => new Color(value)), [])
  useEffect(() => {
    for (let index = 0; index < count; index++) mesh.current.setColorAt(index, colors[index % colors.length])
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
  }, [colors, count])
  useFrame(() => {
    const now = roomTime()
    const program = showStore.getState().program
    const alpha = effectWeight(program, 'confetti', now)
    const cue = program?.effects.find(item => item.kind === 'confetti')
    const motion = liveStore.getState().show.lighting.settings.motion
    const reduced = motion === 'reduced' || (motion === 'system' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    mesh.current.visible = alpha > 0 && !reduced && liveStore.getState().show.effects
    if (!mesh.current.visible || !cue) return
    const t = (now - cue.at) / 1000
    material.current.opacity = alpha * 0.9
    for (let index = 0; index < count; index++) {
      const seed = ((index * 97) % 101) / 101
      pose.position.set(Math.sin(index * 53.2) * (3.5 + 2.9 * seed) + Math.sin(t + index) * 0.42,
        8.45 + seed - t * (0.78 + seed * 0.9), -8.8 + Math.sin(index * 6.92) * 3.6 + t * 0.23)
      if (pose.position.y < 0.1) pose.position.y = -4
      pose.rotation.set(t * 2.1 + index, t + seed, t * -2.4)
      pose.updateMatrix()
      mesh.current.setMatrixAt(index, pose.matrix)
    }
    mesh.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh name="Confetes da cerimônia" key={count} ref={mesh} args={[undefined, undefined, count]} visible={false} frustumCulled={false}>
    <boxGeometry args={[0.09, 0.024, 0.145]} />
    <meshBasicMaterial ref={material} transparent depthWrite={false} toneMapped={false} />
  </instancedMesh>
}

function Smoke() {
  const material = useRef<SpriteMaterial>(null!)
  const halo = useMemo(makeHalo, [])
  useEffect(() => () => halo.dispose(), [halo])
  useFrame(() => {
    const { effects, quality } = liveStore.getState().show
    material.current.opacity = effects && quality !== 'low'
      ? effectWeight(showStore.getState().program, 'smoke', roomTime()) * 0.32 : 0
    material.current.visible = material.current.opacity > 0.004
  })
  return <sprite position={[0, 2.6, -10.2]} scale={[15.8, 3.7, 1]}>
    <spriteMaterial ref={material} map={halo} color="#a7a1cf" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} />
  </sprite>
}

export function ShowEffects() {
  const role = useStore(connectionStore, state => state.role)
  return <>
    <Confetti />
    <Smoke />
    {role && role !== 'Participant' && marks.map(mark => <mesh key={mark.name} position={[mark.x, 1.065, mark.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.48, 0.507, 30]} />
      <meshBasicMaterial color="#dbb98e" opacity={0.6} transparent />
    </mesh>)}
  </>
}
