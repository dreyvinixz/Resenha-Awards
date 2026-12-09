import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { useStore } from 'zustand'
import { BoxGeometry, CanvasTexture, CylinderGeometry, MeshBasicMaterial, MeshStandardMaterial, SphereGeometry, SRGBColorSpace, type Group, type Sprite } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { actor } from './multiplayer/actor'
import { connectionStore, remotePose } from './multiplayer/connection'
import type { AvatarPose } from './multiplayer/interpolation'
import type { Person } from './multiplayer/protocol'
import { liveStore } from './state'

function makeAvatarAssets() {
  return {
    torso: new RoundedBoxGeometry(0.49, 0.57, 0.29, 3, 0.105),
    backpack: new RoundedBoxGeometry(0.27, 0.33, 0.065, 2, 0.026),
    accent: new BoxGeometry(0.16, 0.027, 0.016),
    neck: new CylinderGeometry(0.135, 0.175, 0.11, 18),
    helmet: new RoundedBoxGeometry(0.34, 0.35, 0.31, 4, 0.126),
    visor: new RoundedBoxGeometry(0.27, 0.099, 0.14, 3, 0.045),
    arm: new RoundedBoxGeometry(0.16, 0.41, 0.16, 2, 0.067),
    hand: new SphereGeometry(0.078, 12, 10),
    thigh: new RoundedBoxGeometry(0.197, 0.44, 0.21, 2, 0.065),
    shin: new RoundedBoxGeometry(0.172, 0.35, 0.17, 2, 0.058),
    boot: new RoundedBoxGeometry(0.198, 0.122, 0.31, 2, 0.05),
    jacket: new MeshStandardMaterial({ color: '#39244d', roughness: 0.58, metalness: 0.18 }),
    pack: new MeshStandardMaterial({ color: '#172b4b', roughness: 0.46, metalness: 0.55 }),
    gold: new MeshBasicMaterial({ color: '#e9ae6d' }),
    collar: new MeshStandardMaterial({ color: '#453a57' }),
    shell: new MeshStandardMaterial({ color: '#353954', metalness: 0.48, roughness: 0.31 }),
    glass: new MeshStandardMaterial({ color: '#315686', emissive: '#4378bc', emissiveIntensity: 0.72, metalness: 0.65, roughness: 0.24 }),
    sleeve: new MeshStandardMaterial({ color: '#2e2645' }),
    glove: new MeshStandardMaterial({ color: '#34384d' }),
    trousers: new MeshStandardMaterial({ color: '#24233b' }),
    leather: new MeshStandardMaterial({ color: '#34374f', roughness: 0.38, metalness: 0.3 }),
  }
}

type Assets = ReturnType<typeof makeAvatarAssets>

function nameTexture(name: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 282
  canvas.height = 52
  const ctx = canvas.getContext('2d')!
  ctx.beginPath()
  ctx.roundRect(2, 3, 278, 46, 12)
  ctx.fillStyle = '#111528e8'
  ctx.fill()
  ctx.strokeStyle = '#d9b183ad'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.fillStyle = '#fff3dc'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '600 25px system-ui'
  ctx.fillText(name, 141, 26, 255)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

/** The rig reads a mutable pose, allowing a future GLB to use the same state. */
function AvatarRig({ kit, person }: { kit: Assets; person?: Person }) {
  const root = useRef<Group>(null!)
  const body = useRef<Group>(null!)
  const legs = [useRef<Group>(null!), useRef<Group>(null!)]
  const arms = [useRef<Group>(null!), useRef<Group>(null!)]
  const name = useRef<Sprite>(null)
  const remote = useRef<AvatarPose>({ x: 0, y: 0, z: 0, yaw: 0, moving: 0, seated: false, visible: false })
  const gait = useRef(0)
  const label = useMemo(() => person ? nameTexture(person.name + (person.role === 'Presenter' ? ' · Presenter' : '')) : null, [person?.name, person?.role])
  useEffect(() => () => label?.dispose(), [label])
  useFrame(({ camera }, delta) => {
    const pose = remote.current
    if (person) {
      remotePose(person.id, pose)
      gait.current += Math.min(delta, 0.075) * 11 * pose.moving
    } else {
      const { seated, show } = liveStore.getState()
      pose.visible = show.camera === 'third' || Boolean(seated && show.camera === 'overview')
      const [x, y, z] = actor.position
      pose.x = x
      pose.y = y
      pose.z = z
      pose.yaw = seated?.yaw ?? actor.yaw
      pose.seated = Boolean(seated)
      pose.moving = actor.moving
      gait.current = actor.gait
    }
    root.current.visible = pose.visible
    if (!pose.visible) return
    root.current.position.set(pose.x, pose.y, pose.z)
    root.current.rotation.y = pose.yaw
    const wave = Math.sin(gait.current)
    body.current.position.y = pose.seated ? 0 : 0.83 + Math.abs(wave) * pose.moving * 0.043
    const swing = wave * pose.moving * 0.53
    legs.forEach((leg, index) => {
      leg.current.rotation.x = pose.seated ? Math.PI / 2.15 : swing * (index === 0 ? 1 : -1)
      leg.current.children[1].rotation.x = pose.seated ? -Math.PI / 2.15 : -Math.max(0, -leg.current.rotation.x * 0.72)
    })
    arms.forEach((arm, index) => { arm.current.rotation.x = pose.seated ? 0.26 : swing * (index === 0 ? -0.67 : 0.67) })
    if (name.current) {
      const distance = camera.position.distanceToSquared(root.current.position)
      name.current.visible = distance < 24 ** 2
      name.current.position.y = pose.seated ? 1.17 : 1.99
      const scale = Math.max(0.76, Math.min(1.44, Math.sqrt(distance) * 0.087))
      name.current.scale.set(scale, scale * 52 / 282, 1)
    }
  }, -2)

  return <group ref={root} visible={false}>
    {label && <sprite ref={name}>
      <spriteMaterial map={label} color={person?.connected ? '#ffffff' : '#aaa9ba'} transparent depthWrite={false} toneMapped={false} />
    </sprite>}
    <group ref={body}>
      <mesh geometry={kit.torso} material={kit.jacket} position={[0, 0.28, 0]} />
      <mesh geometry={kit.backpack} material={kit.pack} position={[0, 0.30, 0.15]} />
      <mesh geometry={kit.accent} material={kit.gold} position={[0, 0.39, 0.188]} />
      <mesh geometry={kit.neck} material={kit.collar} position={[0, 0.56, 0]} />
      <mesh geometry={kit.helmet} material={kit.shell} position={[0, 0.759, 0]} />
      <mesh geometry={kit.visor} material={kit.glass} position={[0, 0.79, -0.105]} />
      {[-1, 1].map((side, index) => <group key={side}>
        <group position={[side * 0.29, 0.45, 0]} ref={arms[index]}>
          <mesh geometry={kit.arm} material={kit.sleeve} position={[0, -0.162, 0]} />
          <mesh geometry={kit.hand} material={kit.glove} position={[0, -0.373, -0.021]} />
        </group>
        <group position={[side * 0.122, 0, 0]} ref={legs[index]}>
          <mesh geometry={kit.thigh} material={kit.trousers} position={[0, -0.20, 0]} />
          <group position={[0, -0.41, 0]}>
            <mesh geometry={kit.shin} material={kit.trousers} position={[0, -0.125, 0]} />
            <mesh geometry={kit.boot} material={kit.leather} position={[0, -0.355, -0.067]} />
          </group>
        </group>
      </group>)}
    </group>
  </group>
}

export function Avatar() {
  const people = useStore(connectionStore, state => state.people)
  const self = useStore(connectionStore, state => state.self)
  const kit = useMemo(makeAvatarAssets, [])
  useEffect(() => () => { Object.values(kit).forEach(resource => resource.dispose()) }, [kit])
  return <>
    <AvatarRig kit={kit} />
    {people.filter(person => person.id !== self).map(person => <AvatarRig key={person.id} kit={kit} person={person} />)}
  </>
}
