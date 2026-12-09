import { RoundedBox } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import { BoxGeometry, MeshBasicMaterial, MeshStandardMaterial } from 'three'
import { room } from './configuration'
import { Batch, series, type Placement } from './geometry'

const aisleLights: Placement[] = series(24).flatMap(index =>
  [-8.45, -0.98, 0.98, 8.45].map(x => ({ position: [x, 0.014, -2.9 + index * 0.76] })))
const ceilingLights: Placement[] = series(8).flatMap(index =>
  [-12.55, -9.35, 9.35, 12.55].map(x => ({ position: [x, 8.69, -13.1 + index * 3.8] })))
const acousticPanels: Placement[] = series(42).flatMap(index => [-1, 1].map(side => ({
  position: [side * 13.81, 4.45, -15.7 + index * 0.75],
  rotation: [0, side * 0.26, 0],
  scale: [1, 0.85 + (index % 4) * 0.045, 1],
})))

export function Auditorium() {
  const kit = useMemo(() => ({
    dash: new BoxGeometry(0.05, 0.018, 0.32),
    ceiling: new BoxGeometry(0.04, 0.036, 2.8),
    panel: new BoxGeometry(0.28, 5.7, 0.42),
    light: new MeshBasicMaterial({ color: '#5686cd' }),
    wash: new MeshBasicMaterial({ color: '#397ccf' }),
    acoustic: new MeshStandardMaterial({ color: '#151d30', roughness: 0.72, metalness: 0.35 }),
  }), [])
  useEffect(() => () => { Object.values(kit).forEach(asset => asset.dispose()) }, [kit])

  return <group>
    <mesh position={[0, -0.12, -0.5]} receiveShadow>
      <boxGeometry args={[28, 0.24, 33]} />
      <meshStandardMaterial color="#1c2534" roughness={0.54} metalness={0.37} />
    </mesh>
    <mesh position={[0, 0.008, 5.46]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[1.86, 17.5]} />
      <meshStandardMaterial color="#161724" roughness={0.95} />
    </mesh>
    {[-1, 1].map(side => <group key={side}>
      <mesh position={[side * 14, 5, -0.5]}>
        <boxGeometry args={[0.32, room.height, 33]} />
        <meshStandardMaterial color="#111522" roughness={0.87} />
      </mesh>
      <mesh position={[side * 13.75, 1.4, -0.5]}>
        <boxGeometry args={[0.15, 0.09, 32]} />
        <meshBasicMaterial color="#425993" />
      </mesh>
      <mesh position={[side * 13.72, 7.72, -0.5]}>
        <boxGeometry args={[0.10, 0.05, 32]} />
        <meshBasicMaterial color="#4a396e" />
      </mesh>
      <mesh position={[side * 10.9, 0.005, 4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.8, 21]} />
        <meshStandardMaterial color="#111825" roughness={0.75} />
      </mesh>
    </group>)}
    <mesh position={[0, 5, -17]}><boxGeometry args={[28, 10, 0.28]} /><meshStandardMaterial color="#101326" /></mesh>
    <mesh position={[0, 5, 16]}><boxGeometry args={[28, 10, 0.28]} /><meshStandardMaterial color="#111724" /></mesh>
    <mesh position={[0, 9.84, -0.5]}><boxGeometry args={[28, 0.28, 33]} /><meshStandardMaterial color="#121521" /></mesh>
    <Batch geometry={kit.panel} material={kit.acoustic} placements={acousticPanels} />
    <Batch geometry={kit.dash} material={kit.light} placements={aisleLights} />
    <Batch geometry={kit.ceiling} material={kit.wash} placements={ceilingLights} />
    {series(7).map(index => <RoundedBox key={index} args={[27.5, 0.3, 0.45]} radius={0.09} smoothness={2} position={[0, 9.22, -14 + index * 4.48]}>
      <meshStandardMaterial color="#232839" metalness={0.72} roughness={0.42} />
    </RoundedBox>)}
    <group position={[0, 4.3, 15.79]}>
      <mesh><boxGeometry args={[10, 2, 0.11]} /><meshStandardMaterial color="#171e30" metalness={0.45} /></mesh>
      {[-1, 1].map(side => <mesh key={side} position={[side * 2.5, 0, -0.075]}>
        <boxGeometry args={[3.5, 0.025, 0.04]} /><meshBasicMaterial color="#b18959" />
      </mesh>)}
    </group>
  </group>
}
