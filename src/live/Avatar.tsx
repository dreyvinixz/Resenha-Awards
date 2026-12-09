import { RoundedBox } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import { actor } from './PlayerController'
import { liveStore } from './state'

/** The visual rig can be swapped for a GLB driven by the same pose state. */
export function Avatar() {
  const root = useRef<Group>(null!)
  const body = useRef<Group>(null!)
  const legs = [useRef<Group>(null!), useRef<Group>(null!)]
  const arms = [useRef<Group>(null!), useRef<Group>(null!)]

  useFrame(() => {
    const { seated, show } = liveStore.getState()
    root.current.visible = show.camera === 'third' || Boolean(seated && show.camera === 'overview')
    root.current.position.copy(actor.position)
    root.current.rotation.y = seated?.yaw ?? actor.yaw
    body.current.position.y = seated ? 0 : 0.83 + Math.abs(Math.sin(actor.gait)) * actor.moving * 0.043
    const swing = Math.sin(actor.gait) * actor.moving * 0.53
    legs.forEach((leg, index) => {
      leg.current.rotation.x = seated ? Math.PI / 2.15 : swing * (index === 0 ? 1 : -1)
      leg.current.children[1].rotation.x = seated ? -Math.PI / 2.15 : -Math.max(0, -leg.current.rotation.x * 0.72)
    })
    arms.forEach((arm, index) => { arm.current.rotation.x = seated ? 0.26 : swing * (index === 0 ? -0.67 : 0.67) })
  }, -2)

  return <group ref={root} visible={false}>
    <group ref={body}>
      <RoundedBox args={[0.49, 0.57, 0.29]} radius={0.105} smoothness={3} position={[0, 0.28, 0]}>
        <meshStandardMaterial color="#39244d" roughness={0.58} metalness={0.18} />
      </RoundedBox>
      <RoundedBox args={[0.27, 0.33, 0.065]} radius={0.026} smoothness={2} position={[0, 0.30, 0.15]}>
        <meshStandardMaterial color="#172b4b" roughness={0.46} metalness={0.55} />
      </RoundedBox>
      <mesh position={[0, 0.39, 0.188]}><boxGeometry args={[0.16, 0.027, 0.016]} /><meshBasicMaterial color="#e9ae6d" /></mesh>
      <mesh position={[0, 0.56, 0]}><cylinderGeometry args={[0.135, 0.175, 0.11, 18]} /><meshStandardMaterial color="#453a57" /></mesh>
      <RoundedBox args={[0.34, 0.35, 0.31]} radius={0.126} smoothness={4} position={[0, 0.759, 0]}>
        <meshStandardMaterial color="#353954" metalness={0.48} roughness={0.31} />
      </RoundedBox>
      <RoundedBox args={[0.27, 0.099, 0.14]} radius={0.045} smoothness={3} position={[0, 0.79, -0.105]}>
        <meshStandardMaterial color="#315686" emissive="#4378bc" emissiveIntensity={0.72} metalness={0.65} roughness={0.24} />
      </RoundedBox>
      {[-1, 1].map((side, index) => <group key={side}>
        <group position={[side * 0.29, 0.45, 0]} ref={arms[index]}>
          <RoundedBox args={[0.16, 0.41, 0.16]} radius={0.067} smoothness={2} position={[0, -0.162, 0]}>
            <meshStandardMaterial color="#2e2645" />
          </RoundedBox>
          <mesh position={[0, -0.373, -0.021]}><sphereGeometry args={[0.078, 12, 10]} /><meshStandardMaterial color="#34384d" /></mesh>
        </group>
        <group position={[side * 0.122, 0, 0]} ref={legs[index]}>
          <RoundedBox args={[0.197, 0.44, 0.21]} radius={0.065} smoothness={2} position={[0, -0.20, 0]}>
            <meshStandardMaterial color="#24233b" />
          </RoundedBox>
          <group position={[0, -0.41, 0]}>
            <RoundedBox args={[0.172, 0.35, 0.17]} radius={0.058} smoothness={2} position={[0, -0.125, 0]}>
              <meshStandardMaterial color="#24233b" />
            </RoundedBox>
            <RoundedBox args={[0.198, 0.122, 0.31]} radius={0.05} smoothness={2} position={[0, -0.355, -0.067]}>
              <meshStandardMaterial color="#34374f" roughness={0.38} metalness={0.3} />
            </RoundedBox>
          </group>
        </group>
      </group>)}
    </group>
  </group>
}
