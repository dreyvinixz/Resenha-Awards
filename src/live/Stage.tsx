import { RoundedBox } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import { BufferGeometry, ExtrudeGeometry, Shape, Vector3 } from 'three'
import { screen, stageBack, stageTiers } from './configuration'
import { series } from './geometry'
import { StageScreen } from './StageScreen'
import type { LightingAccents } from './lighting/LightingController'

function deckShape(width: number, front: number, radius: number) {
  const left = -width / 2
  const right = width / 2
  const near = -front
  const far = -stageBack
  const shape = new Shape()
  shape.moveTo(left + radius, near)
  shape.lineTo(right - radius, near)
  shape.quadraticCurveTo(right, near, right, near + radius)
  shape.lineTo(right, far - radius)
  shape.quadraticCurveTo(right, far, right - radius, far)
  shape.lineTo(left + radius, far)
  shape.quadraticCurveTo(left, far, left, far - radius)
  shape.lineTo(left, near + radius)
  shape.quadraticCurveTo(left, near, left + radius, near)
  return shape
}

function Deck({ width, height, front, radius, main, accent }: {
  width: number; height: number; front: number; radius: number; main: boolean; accent: LightingAccents['stairs'][number]
}) {
  const [surface, lip] = useMemo(() => {
    const shape = deckShape(width, front, radius)
    return [new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 16 }),
      new BufferGeometry().setFromPoints(shape.getPoints(20).map(p => new Vector3(p.x, p.y, height - 0.055)))]
  }, [front, height, radius, width])
  useEffect(() => () => { surface.dispose(); lip.dispose() }, [surface, lip])
  return <group rotation={[-Math.PI / 2, 0, 0]}>
    <mesh geometry={surface} receiveShadow>
      <meshStandardMaterial color={main ? '#282834' : '#18283b'} roughness={0.34} metalness={0.37} />
    </mesh>
    <lineLoop geometry={lip} material={accent.line} />
    <mesh position={[0, -front - 0.004, height - 0.065]} material={accent.lip} rotation={[Math.PI / 2, 0, 0]}>
      <boxGeometry args={[width - radius * 2, 0.035, 0.016]} />
    </mesh>
  </group>
}

function PresenterPortal({ side, lighting }: { side: number; lighting: LightingAccents }) {
  const lane = side < 0 ? 0 : 1
  return <group position={[side * 10.3, 3.02, -12.55]} rotation={[0, -side * 0.16, 0]}>
    <mesh position={[0, 0, -1.49]} scale={[1, 1.22, 1]}>
      <circleGeometry args={[1.68, 56]} />
      <meshStandardMaterial color="#060811" roughness={0.66} />
    </mesh>
    {series(7).map(index => <mesh key={index} position={[0, 0, -index * 0.23]} scale={[1, 1.22, 1]}>
      <torusGeometry args={[1.64 - index * 0.072, index === 0 ? 0.14 : 0.05, 10, 56]} />
      <meshStandardMaterial color={index % 2 ? '#525d89' : '#353951'} metalness={0.66} roughness={0.36} />
    </mesh>)}
    <mesh position={[0, 0, 0.1]} scale={[1, 1.22, 1]} rotation={[0, 0, 0.24]} material={lighting.portals[lane]}>
      <torusGeometry args={[1.66, 0.028, 8, 58, Math.PI * 1.59]} />
    </mesh>
    {series(15).map(index => {
      const phase = Math.PI * (0.12 + index * 0.055)
      return <mesh key={index} position={[1.75 * Math.cos(phase), 2.12 * Math.sin(phase), 0.11]} material={lighting.portalDetail[lane][index % 3 === 0 ? 0 : 1]}>
        <sphereGeometry args={[0.034, 6, 6]} />
      </mesh>
    })}
    {[-1, 1].map(edge => <mesh key={edge} position={[edge * 0.8, -1.701, -0.39]} rotation={[0, edge * 0.29, 0]} material={lighting.portalDetail[lane][2]}>
      <boxGeometry args={[0.033, 0.023, 1.82]} />
    </mesh>)}
    <mesh position={[0, -1.75, -0.52]}><boxGeometry args={[2.7, 0.10, 1.75]} />
      <meshStandardMaterial color="#232f43" metalness={0.28} roughness={0.55} />
    </mesh>
    <RoundedBox position={[0, -1.87, 0.67]} args={[3.06, 0.16, 2.2]} radius={0.058} smoothness={2}>
      <meshStandardMaterial color="#33354b" roughness={0.45} metalness={0.52} />
    </RoundedBox>
    <mesh position={[0, -1.788, 1.42]} material={lighting.portalDetail[lane][0]}>
      <boxGeometry args={[2.7, 0.012, 0.031]} />
    </mesh>
  </group>
}

function Proscenium({ side, lighting }: { side: number; lighting: LightingAccents }) {
  return <group scale={[side, 1, 1]}>
    {series(8).map(index => {
      const radius = 2.7 + index * 0.29
      const start = -0.83
      return <group key={index} position={[10.38 + index * 0.22, 3.03 + index * 0.13, -14.23 + index * 0.62]}
        rotation={[0, -0.14 - index * 0.02, -0.08]} scale={[1, 1, 0.72]}>
        <mesh rotation={[0, 0, start]} castShadow={index < 3}>
          <torusGeometry args={[radius, 0.16 + index * 0.01, 8, 64, Math.PI * 1.04]} />
          <meshStandardMaterial color={index % 2 ? '#323a58' : '#202c42'} metalness={0.59} roughness={0.36} />
        </mesh>
        <mesh position={[0, 0, 0.11]} rotation={[0, 0, start + 0.21]} material={lighting.arches[side < 0 ? 0 : 1][index % 2]}>
          <torusGeometry args={[radius, 0.023, 7, 64, Math.PI * 0.84]} />
        </mesh>
      </group>
    })}
  </group>
}

export function Stage({ lighting }: { lighting: LightingAccents }) {
  return <group>
    {stageTiers.map((tier, i) => <Deck key={tier.height} {...tier} accent={lighting.stairs[i]} main={i === stageTiers.length - 1} />)}
    {[-1, 1].map(side => <group key={side} position={[side * 5.2, 1.057, -9.77]} rotation={[0, side * 0.34, 0]}>
      {series(3).map(index => <mesh key={index} position={[side * index * 0.19, 0, 0]} material={lighting.floorTrim[index === 0 ? 0 : 1]}>
        <boxGeometry args={[0.023, 0.013, 4.28 - index * 0.3]} />
      </mesh>)}
    </group>)}
    <Proscenium side={-1} lighting={lighting} /><Proscenium side={1} lighting={lighting} />
    <PresenterPortal side={-1} lighting={lighting} /><PresenterPortal side={1} lighting={lighting} />
    <group position={screen.position}>
      <RoundedBox args={[14.12, 5.88, 0.45]} position={[0, 0, -0.27]} radius={0.15} smoothness={3}>
        <meshStandardMaterial color="#373a50" metalness={0.71} roughness={0.48} />
      </RoundedBox>
      <RoundedBox args={[13.88, 5.64, 0.16]} position={[0, 0, -0.09]} radius={0.08} smoothness={2}>
        <meshStandardMaterial color="#111726" metalness={0.65} roughness={0.43} />
      </RoundedBox>
      <mesh position={[0, -2.86, 0]} material={lighting.screenTrim[0]}><boxGeometry args={[13.78, 0.035, 0.05]} /></mesh>
      <mesh position={[0, 2.83, -0.02]} material={lighting.screenTrim[1]}><boxGeometry args={[13.7, 0.028, 0.05]} /></mesh>
      <StageScreen />
    </group>
    <group position={[0, 8.55, -10.45]} rotation={[-Math.PI / 2, 0, 0]}>
      {[2.6, 4.16, 5.67].map((radius, index) => <mesh key={radius} scale={[1.38, 0.64, 1]} position={[0, 0, index * 0.13]} material={lighting.rings[index]}>
        <torusGeometry args={[radius, 0.065, 8, 72]} />
      </mesh>)}
    </group>
  </group>
}
