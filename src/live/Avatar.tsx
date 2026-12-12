import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { useStore } from 'zustand'
import { CanvasTexture, SRGBColorSpace, type Group, type Mesh, type Sprite } from 'three'
import { actor } from './multiplayer/actor'
import { jumpHeight, wrapAngle } from './multiplayer/rules.mjs'
import { avatarAnimation, avatarTime, connectionStore, remotePose, roomTime } from './multiplayer/connection'
import type { AvatarPose } from './multiplayer/interpolation'
import type { ActorAnimation, CharacterId, Person } from './multiplayer/protocol'
import { showStore } from './show/showState'
import { liveStore } from './state'
import { audienceAvatars, characters, seatedHip } from './characters/catalog.mjs'
import { avatarRoots } from './characters/roots'
import { CharacterAssets, useAnimator, useCharacterModel } from './characters/models'
import { benchmarkCount, fixtures, type Fixture } from './characters/benchmark'
import { liftElapsed, liftMarks, liftOffset, liftRiseMs, liftYaw, ridingLift } from './ceremony/lift.mjs'
import { seatMotion } from './characters/motion'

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

const fallbackIdle: ActorAnimation = { clip: 'Idle', at: 0, speed: 1 }
const fallbackSeat: ActorAnimation = { clip: 'SeatedIdle', at: 0, speed: 1 }
const locomotion = new Set(['Idle', 'Walk', 'Turn'])

function AvatarRig({ assets, id, self, person, fixture, liftIndex, monitorLift = false }: {
  assets: CharacterAssets; id: CharacterId; self?: string | null; person?: Person; fixture?: Fixture; liftIndex?: number; monitorLift?: boolean
}) {
  const root = useRef<Group>(null!)
  const fallback = useRef<Group>(null!)
  const gesture = useRef<Mesh>(null!)
  const name = useRef<Sprite>(null)
  const pose = useRef<AvatarPose>({ x: 0, y: 0, z: 0, yaw: 0, moving: 0, seated: false, visible: false })
  const updateElapsed = useRef(0)
  const lastAnimator = useRef<ReturnType<typeof useAnimator>>(null)
  const lastState = useRef<ActorAnimation | undefined>(undefined)
  const localWalk = useRef<ActorAnimation | null>(null)
  const quality = useStore(liveStore, state => state.show.quality)
  const def = characters[id]
  const reduced = useRef(window.matchMedia('(prefers-reduced-motion: reduce)'))
  const detailed = useCharacterModel(assets, quality === 'low' ? def.lod.model : def.model)
  const simple = useCharacterModel(assets, def.lod.model)
  const main = useAnimator(quality === 'low' ? undefined : detailed)
  const lite = useAnimator(simple)
  const tag = person?.role === 'Presenter' ? person.name + ' · Apresentador' : person?.name
  const label = useMemo(() => tag ? nameTexture(tag) : null, [tag])
  useEffect(() => () => label?.dispose(), [label])
  const participant = person?.id ?? self
  useEffect(() => {
    if (!participant) return
    const view = root.current
    avatarRoots.set(participant, view)
    return () => { if (avatarRoots.get(participant) === view) avatarRoots.delete(participant) }
  }, [participant])

  useFrame(({ camera, gl }, delta) => {
    const p = fixture?.pose ?? pose.current
    const { show, seated, seats } = liveStore.getState()
    const now = fixture ? performance.now() : avatarTime(Boolean(person))
    const state = fixture?.animation ?? avatarAnimation(person?.id ?? self ?? null, now)
    const ceremony = showStore.getState().program?.ceremony
    const lift = ceremony?.lift
    const slot = liftIndex === undefined ? undefined : lift?.slots[liftIndex]
    const elapsed = lift && liftIndex !== undefined ? liftElapsed(lift, ceremony.pausedAt, roomTime()) : -1
    const transition = seatMotion(state, now, seats)
    if (person) remotePose(person.id, p)
    else if (!fixture && liftIndex === undefined) {
      const onCeremonyStage = Boolean(self && actor.position[1] >= .95 && (ceremony?.presenters.includes(self) || ceremony?.winner?.actorId === self))
      p.visible = show.camera === 'third' || (show.camera === 'official' && Boolean(seated || transition || onCeremonyStage))
      const [x, y, z] = actor.position
      p.x = x; p.y = y + jumpHeight(actor.jumpAt, now); p.z = z
      p.yaw = seated?.yaw ?? actor.yaw
      p.heading = actor.moving > .15 ? actor.heading : undefined
      p.seated = Boolean(seated)
      p.moving = actor.moving
    }

    if (liftIndex !== undefined) {
      const mark = liftMarks[liftIndex]
      p.visible = Boolean(slot && elapsed >= 0 && (!slot.id || elapsed < liftRiseMs || monitorLift))
      p.x = mark.x; p.y = mark.y + liftOffset(elapsed); p.z = mark.z; p.yaw = liftYaw
    }
    const inLift = ridingLift(ceremony, participant ?? null, roomTime()) >= 0
    root.current.visible = p.visible && !inLift
    if (!root.current.visible) return
    const sitting = transition?.blend ?? Number(p.seated)
    const floor = transition?.floor ?? (p.seated ? p.y - .47 : p.y)
    root.current.position.set(transition?.x ?? p.x, floor + (def.seated.hip - seatedHip) * sitting, (transition?.z ?? p.z) + (p.seated ? def.seated.offsetZ : 0))
    const rotation = root.current.rotation
    if (p.seated || transition || fixture || liftIndex !== undefined) rotation.y = p.yaw
    else {
      const heading = p.heading ?? p.yaw
      rotation.y += wrapAngle(heading - rotation.y) * (1 - Math.exp(-delta * 18))
    }
    const distance = camera.position.distanceToSquared(root.current.position)
    const threshold = quality === 'medium' ? def.lod.medium : def.lod.high
    const active = quality === 'low' || distance > threshold ** 2 ? lite ?? main : main ?? lite
    if (main) main.root.visible = active === main
    if (lite) lite.root.visible = active === lite
    const motion = show.lighting.settings.motion
    const avoidCollective = state.collective && (motion === 'reduced' || motion === 'system' && reduced.current.matches)
    let animation = avoidCollective || state.until && now >= state.until ? p.seated ? fallbackSeat : fallbackIdle : state
    if (!person && !fixture && !p.seated && locomotion.has(animation.clip)) {
      if (actor.walking) {
        localWalk.current ??= { clip: 'Walk', at: now, speed: 1.08 }
        animation = localWalk.current
      } else {
        localWalk.current = null
        if (animation.clip === 'Walk') animation = fallbackIdle
      }
    } else localWalk.current = null
    if (lastAnimator.current !== active) {
      root.current.userData.rightHand = active?.root.getObjectByName(def.rig.rightHand)
      root.current.userData.leftHand = active?.root.getObjectByName(def.rig.leftHand)
    }
    if (active) {
      updateElapsed.current += delta
      if (distance <= def.lod.far ** 2 || updateElapsed.current >= def.lod.farInterval
        || lastAnimator.current !== active || lastState.current !== animation) {
        active.set(animation, now, updateElapsed.current)
        updateElapsed.current = 0
        lastAnimator.current = active
        lastState.current = animation
      }
    }
    fallback.current.visible = !active
    if (!active) {
      fallback.current.position.y = -.4 * sitting + (p.moving > .1 ? Math.sin(now / 95) * .035 : 0)
      gesture.current.rotation.x = animation.reaction || animation.clip === 'Speaking' ? Math.sin(now / 130) * .5 + .7 : 0
    }
    root.current.userData.avatarLoaded = !!active
    root.current.userData.animation = animation.clip
    root.current.userData.character = id
    root.current.userData.avatarLOD = active ? active === lite ? 'low' : 'full' : 'fallback'
    if (fixture && benchmarkCount && gl.domElement.dataset.avatarBenchmark !== String(benchmarkCount)) gl.domElement.dataset.avatarBenchmark = String(benchmarkCount)
    if (name.current) {
      name.current.visible = distance < 24 ** 2
      name.current.position.y = def.height + .19 - sitting * .40
      const scale = Math.max(.76, Math.min(1.44, Math.sqrt(distance) * .087))
      name.current.scale.set(scale, scale * 52 / 282, 1)
    }
  }, -2)

  return <group ref={root} visible={false} name={liftIndex === undefined ? "LiveAvatar" : `Apresentador do elevador ${liftIndex + 1}`}>
    {label && <sprite ref={name}>
      <spriteMaterial map={label} color={person?.connected ? '#ffffff' : '#aaa9ba'} transparent depthWrite={false} toneMapped={false} />
    </sprite>}
    <group scale={def.scale} position={def.origin}>
      {main && <primitive key="full" object={main.root} dispose={null} />}
      {lite && <primitive key="low" object={lite.root} dispose={null} />}
    </group>
    <group ref={fallback}>
      <mesh position={[0, 1.05, 0]}>
        <capsuleGeometry args={[.23, .37, 4, 8]} /><meshStandardMaterial color="#30354c" />
      </mesh>
      <mesh position={[0, 1.60, 0]}>
        <sphereGeometry args={[.18, 12, 8]} /><meshStandardMaterial color={def.materials.accent} />
      </mesh>
      <mesh ref={gesture} position={[.27, 1.15, -.08]}>
        <capsuleGeometry args={[.065, .30, 4, 8]} /><meshStandardMaterial color="#44516d" />
      </mesh>
    </group>
  </group>
}

export function Avatar() {
  const people = useStore(connectionStore, state => state.people)
  const self = useStore(connectionStore, state => state.self)
  const assets = useMemo(() => new CharacterAssets(), [])
  useEffect(() => () => assets.dispose(), [assets])
  if (fixtures.length) return <>{fixtures.map((fixture, index) =>
    <AvatarRig key={index} assets={assets} fixture={fixture} id={fixture.id} />)}</>

  const mine = people.find(person => person.id === self)
  return <>
    <AvatarRig assets={assets} self={self} id={mine?.avatar ?? audienceAvatars[0]} />
    {people.filter(person => person.id !== self).map(person =>
      <AvatarRig key={person.id} assets={assets} person={person} id={person.avatar} />)}
  </>
}

export function LiftAvatars({ monitor }: { monitor: boolean }) {
  const slots = useStore(showStore, state => state.program?.ceremony?.lift?.slots)
  const assets = useMemo(() => new CharacterAssets(), [])
  useEffect(() => () => assets.dispose(), [assets])
  return <>{slots?.map((slot, index) => slot &&
    <AvatarRig key={index + ':' + slot.avatar} assets={assets} liftIndex={index} monitorLift={monitor} id={slot.avatar} />)}</>
}
