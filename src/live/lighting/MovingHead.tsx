import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { AdditiveBlending, type CanvasTexture, type Group, type Mesh, type MeshBasicMaterial, type SpriteMaterial } from 'three'
import { floorHeight, type Vec3 } from '../configuration'
import { type makeLightGeometry, useBeamMaterial } from './LightBeam'
import type { LightingFrame } from './LightingController'

export const fixtures: { from: Vec3; width: number }[] = [
  { from: [-9.3, 8.82, -12.1], width: 1.64 },
  { from: [-6.76, 8.68, -8.3], width: 1.18 },
  { from: [-3.9, 8.89, -9.2], width: 1.02 },
  { from: [3.9, 8.89, -9.2], width: 1.02 },
  { from: [6.76, 8.68, -8.3], width: 1.18 },
  { from: [9.3, 8.82, -12.1], width: 1.64 },
]

export function MovingHead({ index, frame, geometry, halo, effects }: {
  index: number
  frame: LightingFrame
  geometry: ReturnType<typeof makeLightGeometry>
  halo: CanvasTexture
  effects: boolean
}) {
  const { from, width } = fixtures[index]
  const pan = useRef<Group>(null!)
  const tilt = useRef<Group>(null!)
  const lens = useRef<MeshBasicMaterial>(null!)
  const glow = useRef<SpriteMaterial>(null)
  const pool = useRef<Mesh>(null)
  const poolMaterial = useRef<MeshBasicMaterial>(null)
  const volume = useRef<Mesh>(null)
  const material = useBeamMaterial()

  useFrame(() => {
    const side = index < 3 ? -1 : 1
    const aim = frame.aim[Math.min(index, 5 - index)]
    const x = side * aim.x
    const z = aim.z
    const floor = floorHeight(x, z)
    const dx = x - from[0]
    const dy = floor - from[1]
    const dz = z - from[2]
    const azimuth = Math.atan2(dx, dz)
    const pitch = Math.atan2(Math.hypot(dx, dz), dy)
    pan.current.rotation.y = azimuth
    tilt.current.rotation.x = pitch

    const tint = index === 2 || index === 3 ? frame.colors.key : side < 0 ? frame.colors.left : frame.colors.right
    lens.current.color.copy(tint).multiplyScalar(Math.min(1.6, frame.lens))
    if (!volume.current || !glow.current || !pool.current || !poolMaterial.current) return
    const spread = width * frame.width
    volume.current.visible = frame.atmosphere > 0.004
    volume.current.scale.set(spread, Math.hypot(dx, dy, dz) - 0.065, spread)
    material.uniforms.lightColor.value.copy(tint)
    material.uniforms.density.value = frame.atmosphere
    glow.current.color.copy(tint)
    glow.current.opacity = Math.min(0.78, frame.atmosphere * 3.35)
    pool.current.visible = frame.pool > 0.004
    pool.current.position.set(x, floor + 0.018, z)
    pool.current.rotation.y = azimuth
    pool.current.scale.set(spread * 2.1, 1, spread * (2.05 + Math.abs(pitch - Math.PI) * 1.4))
    poolMaterial.current.color.copy(tint)
    poolMaterial.current.opacity = frame.pool
  }, -2)

  return <>
    <group position={from}>
      <mesh geometry={geometry.mount} material={geometry.metal} position={[0, 0.24, 0]} />
      <group ref={pan} name={`Moving head ${index + 1}`}>
        <group ref={tilt}>
          <mesh geometry={geometry.housing} material={geometry.metal} position={[0, -0.18, 0]} />
          <mesh geometry={geometry.lens} position={[0, 0.058, 0]}>
            <meshBasicMaterial ref={lens} toneMapped={false} />
          </mesh>
          {effects && <>
            <mesh ref={volume} geometry={geometry.cone} material={material} position={[0, 0.065, 0]} frustumCulled={false} />
            <sprite position={[0, 0.105, 0]} scale={[1.15, 1.15, 1]}>
              <spriteMaterial ref={glow} map={halo} transparent depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
            </sprite>
          </>}
        </group>
      </group>
    </group>
    {effects && <mesh ref={pool} geometry={geometry.surface} frustumCulled={false}>
      <meshBasicMaterial ref={poolMaterial} map={halo} transparent depthWrite={false}
        blending={AdditiveBlending} toneMapped={false} />
    </mesh>}
  </>
}
