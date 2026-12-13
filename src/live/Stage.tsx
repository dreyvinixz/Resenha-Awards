import { RoundedBox } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import { BufferGeometry, ExtrudeGeometry, Path, Shape, Vector3 } from 'three'
import { screen, stageBack, stageTiers } from './configuration'
import { series } from './geometry'
import { StageScreen } from './StageScreen'
import { StageScenography } from './StageScenography'
import { StagePanorama } from './StagePanorama'
import { liftMarks } from './ceremony/lift.mjs'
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
    liftMarks.forEach(mark => {
      const hole = new Path()
      hole.absarc(mark.x, -mark.z, mark.radius, 0, Math.PI * 2, true)
      shape.holes.push(hole)
    })
    return [new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 16 }),
      new BufferGeometry().setFromPoints(shape.getPoints(20).map(p => new Vector3(p.x, p.y, height - 0.055)))]
  }, [front, height, radius, width])
  useEffect(() => () => { surface.dispose(); lip.dispose() }, [surface, lip])
  return <group rotation={[-Math.PI / 2, 0, 0]}>
    <mesh geometry={surface} receiveShadow>
      <meshStandardMaterial color={main ? '#252230' : '#2b2330'} roughness={0.30} metalness={0.46} />
    </mesh>
    <lineLoop geometry={lip} material={accent.line} />
    <mesh position={[0, -front - 0.004, height - 0.065]} material={accent.lip} rotation={[Math.PI / 2, 0, 0]}>
      <boxGeometry args={[width - radius * 2, 0.035, 0.016]} />
    </mesh>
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
    <StagePanorama>
      <StageScenography lighting={lighting} />
      <group position={screen.position}>
        <RoundedBox args={[14.12, 5.88, 0.45]} position={[0, 0, -0.27]} radius={0.15} smoothness={3}>
          <meshStandardMaterial color="#795c49" metalness={0.58} roughness={0.39} />
        </RoundedBox>
        <RoundedBox args={[13.88, 5.64, 0.16]} position={[0, 0, -0.09]} radius={0.08} smoothness={2}>
          <meshStandardMaterial color="#21182b" metalness={0.53} roughness={0.45} />
        </RoundedBox>
        <mesh position={[0, -2.86, 0]} material={lighting.screenTrim[0]}><boxGeometry args={[13.78, 0.035, 0.05]} /></mesh>
        <mesh position={[0, 2.83, -0.02]} material={lighting.screenTrim[1]}><boxGeometry args={[13.7, 0.028, 0.05]} /></mesh>
        <StageScreen />
      </group>
    </StagePanorama>
  </group>
}
