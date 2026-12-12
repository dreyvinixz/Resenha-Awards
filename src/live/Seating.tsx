import { useStore } from 'zustand'
import { useEffect, useMemo } from 'react'
import { BoxGeometry, CylinderGeometry, MeshBasicMaterial, MeshStandardMaterial } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Vec3 } from './configuration'
import { Batch } from './geometry'
import { BackgroundSpectators, gallerySeats } from './Galleries'
import { hasBackgroundSpectator } from './multiplayer/rules.mjs'
import { benchmarkCount, demoPresenters } from './characters/benchmark'
import { liveStore } from './state'

const backrestPitch = -Math.PI / 180

const chairParts = [
  { name: 'shell', size: [0.97, 0.79, 0.19], offset: [0, 0.89, 0.3], angle: backrestPitch, color: '#343747', radius: 0.085 },
  { name: 'upholstered-back', size: [0.83, 0.66, 0.16], offset: [0, 0.89, 0.205], angle: backrestPitch, color: '#462e58', radius: 0.074 },
  { name: 'cushion', size: [0.84, 0.19, 0.69], offset: [0, 0.43, -0.025], angle: 0, color: '#443254', radius: 0.09 },
  { name: 'piping', size: [0.74, 0.026, 0.02], offset: [0, 1.04, 0.414], angle: 0, color: '#9b7453', radius: 0.008 },
  { name: 'lower-trim', size: [0.43, 0.026, 0.022], offset: [0, 0.74, 0.397], angle: 0, color: '#523c54', radius: 0.009 },
  { name: 'arm-left', size: [0.13, 0.107, 0.74], offset: [-0.49, 0.67, -0.018], angle: 0, color: '#343140', radius: 0.05 },
  { name: 'arm-right', size: [0.13, 0.107, 0.74], offset: [0.49, 0.67, -0.018], angle: 0, color: '#343140', radius: 0.05 },
] as const

export function Seating() {
  const seats = useStore(liveStore, state => state.seats)
  const available = useStore(liveStore, state => state.nearby)
  const layout = useMemo(() => [...seats, ...gallerySeats], [seats])
  const spectators = useMemo(() => [...seats.filter(seat => hasBackgroundSpectator(seat.id)), ...gallerySeats], [seats])
  const kit = useMemo(() => ({
    parts: chairParts.map(part => ({
      ...part,
      geometry: new RoundedBoxGeometry(...part.size, 2, part.radius),
      material: new MeshStandardMaterial({ color: part.color, roughness: part.name.startsWith('upholstered') ? 0.92 : 0.63, metalness: part.name === 'piping' ? 0.45 : 0.1 }),
    })),
    base: new CylinderGeometry(0.14, 0.23, 0.35, 12),
    support: new BoxGeometry(0.075, 0.45, 0.08),
    alloy: new MeshStandardMaterial({ color: '#282c37', roughness: 0.51, metalness: 0.65 }),
    trim: new MeshBasicMaterial({ color: '#ffc57d' }),
  }), [])
  useEffect(() => () => {
    kit.parts.forEach(({ geometry, material }) => { geometry.dispose(); material.dispose() })
    kit.base.dispose()
    kit.support.dispose()
    kit.alloy.dispose()
    kit.trim.dispose()
  }, [kit])

  const chairPositions = (offset: Vec3, pitch = 0) => layout.map(({ position: [x, y, z], yaw }) => {
    const [dx, dy, dz] = offset
    return { position: [x + dx * Math.cos(yaw) + dz * Math.sin(yaw), y + dy, z - dx * Math.sin(yaw) + dz * Math.cos(yaw)] as Vec3,
      rotation: [pitch, yaw, 0] as Vec3 }
  })

  return <group>
    {!benchmarkCount && !demoPresenters && <BackgroundSpectators seats={spectators} />}
    {kit.parts.map(part => <Batch key={part.name} geometry={part.geometry} material={part.material}
      placements={chairPositions(part.offset, part.angle)} receiveShadow castShadow={part.name === 'shell'} />)}
    <Batch geometry={kit.base} material={kit.alloy} placements={chairPositions([0, 0.19, 0.06])} />
    <Batch geometry={kit.support} material={kit.alloy} placements={[-0.49, 0.49].flatMap(x => chairPositions([x, 0.42, 0.1]))} />
    {available && <mesh position={[available.position[0], 0.018, available.position[2] - 0.03]} rotation={[-Math.PI / 2, 0, 0]} material={kit.trim}>
      <ringGeometry args={[0.66, 0.68, 44]} />
    </mesh>}
  </group>
}
