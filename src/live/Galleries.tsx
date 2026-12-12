import { RoundedBox } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import { BoxGeometry, CapsuleGeometry, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry } from 'three'
import type { Vec3 } from './configuration'
import { Batch, series } from './geometry'

const balconies = [-6.5, 6.5]
const balconyFloor = 4.48
export const gallerySeats = balconies.flatMap(center => series(5).map(index => {
  const x = center + (index - 2) * 1.42
  return { position: [x, balconyFloor, 13.48] as Vec3, yaw: Math.atan2(x, 27.5) }
}))
const posts = balconies.flatMap(center => series(9).map(index => ({
  position: [center + (index - 4) * .93, balconyFloor + .39, 13.94 - 1.98] as Vec3,
})))

export function Galleries() {
  const rail = useMemo(() => ({ geometry: new BoxGeometry(.025, .39, .035), material: new MeshBasicMaterial({ color: '#75606a' }) }), [])
  useEffect(() => () => { rail.geometry.dispose(); rail.material.dispose() }, [rail])
  return <group>
    <Batch geometry={rail.geometry} material={rail.material} placements={posts} />
    {balconies.map(x => <group key={x} position={[x, balconyFloor, 13.94]}>
      <RoundedBox args={[8.1, .44, 3.83]} position={[0, -.22, 0]} radius={.15} smoothness={2}>
        <meshStandardMaterial color="#282637" metalness={.48} roughness={.56} />
      </RoundedBox>
      <RoundedBox args={[8.06, .25, .3]} position={[0, .10, -1.83]} radius={.08} smoothness={2}>
        <meshStandardMaterial color="#35293d" metalness={.56} roughness={.43} />
      </RoundedBox>
      <mesh position={[0, .59, -2.0]}>
        <boxGeometry args={[7.9, .034, .046]} />
        <meshBasicMaterial color="#bd895d" />
      </mesh>
      <mesh position={[0, -.24, -1.93]}>
        <boxGeometry args={[7.88, .041, .05]} />
        <meshBasicMaterial color="#577da7" />
      </mesh>
      {[-3.15, 3.15].map(offset => <mesh key={offset} position={[offset, -.5, -.9]} rotation={[.23, 0, 0]}>
        <boxGeometry args={[.25, .75, 1.6]} />
        <meshStandardMaterial color="#202638" metalness={.55} roughness={.6} />
      </mesh>)}
    </group>)}
  </group>
}

const figures = [
  { offset: [0, 1.18, .04], size: [.17, .19, .16], material: 'skin' },
  { offset: [0, 1.28, .07], size: [.175, .10, .167], material: 'hair' },
  { offset: [0, .79, .06], size: [.25, .32, .16], material: 'jacket' },
  { offset: [-.243, .76, .025], size: [.084, .22, .082], material: 'jacket' },
  { offset: [.243, .76, .025], size: [.084, .22, .082], material: 'jacket' },
  { offset: [-.105, .51, -.23], size: [.09, .099, .25], material: 'pants' },
  { offset: [.105, .51, -.23], size: [.09, .099, .25], material: 'pants' },
  { offset: [-.105, .29, -.41], size: [.078, .22, .088], material: 'pants' },
  { offset: [.105, .29, -.41], size: [.078, .22, .088], material: 'pants' },
] as const

export function BackgroundSpectators({ seats }: { seats: readonly { position: Vec3; yaw: number }[] }) {
  const kit = useMemo(() => ({
    skin: new MeshStandardMaterial({ color: '#bd8369', emissive: '#4e3029', emissiveIntensity: .18, roughness: .78 }),
    hair: new MeshStandardMaterial({ color: '#2e2230', roughness: .85 }),
    jackets: ['#325074', '#5f3c64', '#3b5360'].map(color => new MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: .13, roughness: .76,
    })),
    pants: new MeshStandardMaterial({ color: '#262b3f', roughness: .83 }),
    geometry: new SphereGeometry(1, 8, 6),
    clothing: new CapsuleGeometry(1, .45, 2, 8),
  }), [])
  useEffect(() => () => {
    kit.jackets.forEach(material => material.dispose())
    for (const asset of [kit.skin, kit.hair, kit.pants, kit.geometry, kit.clothing]) asset.dispose()
  }, [kit])

  return <group>
    {(['skin', 'hair', 'pants', 'jacket'] as const).flatMap(material => {
      const variants = material === 'jacket' ? kit.jackets : [kit[material]]
      return variants.map((finish, index) => <Batch key={material + index}
        geometry={material === 'skin' || material === 'hair' ? kit.geometry : kit.clothing} material={finish}
        placements={seats.flatMap(({ position: [x, y, z], yaw }, i) => {
          if (i % variants.length !== index) return []
          return figures.filter(part => part.material === material).map(({ offset: [dx, dy, dz], size }) => ({
            position: [x + dx * Math.cos(yaw) + dz * Math.sin(yaw), y + dy, z - dx * Math.sin(yaw) + dz * Math.cos(yaw)] as Vec3,
            rotation: [0, yaw, 0] as Vec3,
            scale: [...size] as Vec3,
          }))
        })} />)
    })}
  </group>
}
