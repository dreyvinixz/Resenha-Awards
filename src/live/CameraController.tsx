import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { CatmullRomCurve3, Euler, MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { floorHeight, room, screen, type CameraMode, type Vec3 } from './configuration'
import { actor } from './PlayerController'
import { liveStore } from './state'
import { avatarAnimation, connectionStore, roomTime } from './multiplayer/connection'
import { jumpHeight } from './multiplayer/rules.mjs'
import { characters, defaultCharacter } from './characters/catalog.mjs'
import { demoPresenters } from './characters/benchmark'
import { seatMotion } from './characters/motion'
import { showStore } from './show/showState'
import type { CameraShot, Shot } from './show/model'

const shots: Record<Exclude<Shot, 'sweep' | 'dolly'>, { eye: Vec3; target: Vec3; fov: number }> = {
  overview: { eye: [0, 6.0, 15.28], target: [0, 3.21, -6.6], fov: 50 },
  stage: { eye: [0, 3.25, 1.2], target: [0, 4.64, -12.72], fov: 55 },
  screen: { eye: [0, 4.65, -6.75], target: screen.position, fov: 54 },
  award: { eye: [0, 2.61, -3.9], target: [0, 2.05, -7.95], fov: 45 },
  presenters: { eye: [7.95, 3.95, -3.5], target: [3.75, 2.72, -10.9], fov: 50 },
  audience: { eye: [-0.72, 3.6, -7.9], target: [0, 1.45, 5.65], fov: 67 },
}

const presenterPreview = { eye: [0, 2.8, -2.9] as Vec3, target: [0, 2.32, -7.2] as Vec3, fov: 51 }
const dollyStart = new Vector3(...shots.overview.eye)
const dollyEnd = new Vector3(...shots.stage.eye)
const travel = new CatmullRomCurve3([
  new Vector3(-8.9, 5.5, 10.1), new Vector3(-4.1, 4.7, 7.8),
  new Vector3(1.1, 3.85, 5.0), new Vector3(4.8, 3.5, 1.1),
])
const fallbackShot = { shot: demoPresenters ? 'stage' : 'overview', startedAt: 0, transition: { type: 'cut', ms: 0 }, previous: null } as const
const cinematicTarget = new Vector3(0, 3.1, -10.3)
function easedProgress(elapsed: number, duration: number) {
  const t = MathUtils.clamp(elapsed / duration, 0, 1)
  return t * t * (3 - 2 * t)
}

function officialPose(shot: CameraShot, now: number, motion: boolean, eye: Vector3, compass: PerspectiveCamera) {
  const elapsed = now - shot.startedAt
  if (shot.shot === 'dolly' && motion) {
    const progress = easedProgress(elapsed, 8000)
    const from = shots.overview
    const to = shots.stage
    eye.lerpVectors(dollyStart, dollyEnd, progress)
    compass.position.copy(eye)
    compass.lookAt(0, MathUtils.lerp(from.target[1], to.target[1], progress), MathUtils.lerp(from.target[2], to.target[2], progress))
    return MathUtils.lerp(from.fov, to.fov, progress)
  }
  if (shot.shot === 'sweep' && motion) {
    travel.getPointAt(easedProgress(elapsed, 10500), eye)
    compass.position.copy(eye)
    compass.lookAt(cinematicTarget)
    return 56
  }
  const name = shot.shot === 'sweep' ? 'overview' : shot.shot === 'dolly' ? 'stage' : shot.shot
  const fixed = demoPresenters ? presenterPreview : shots[name]
  eye.set(...fixed.eye)
  compass.position.copy(eye)
  compass.lookAt(...fixed.target)
  return fixed.fov
}

export function CameraController() {
  const work = useRef({
    desired: new Vector3(), pivot: new Vector3(), direction: new Vector3(),
    check: new Vector3(), rotator: new PerspectiveCamera(), euler: new Euler(0, 0, 0, 'YXZ'),
    priorEye: new Vector3(), priorLook: new Quaternion(), announced: '',
    previousMode: null as CameraMode | null, age: 0, from: new Vector3(), orientation: new Quaternion(), fov: 49,
  })

  const reduce = useRef(window.matchMedia('(prefers-reduced-motion: reduce)'))
  useFrame(({ camera, size, gl }, delta) => {
    if (!(camera instanceof PerspectiveCamera)) return
    const { show, seated, seats } = liveStore.getState()
    const mode = show.camera
    const dt = Math.min(delta, 0.075)
    const w = work.current
    const narrow = Math.min(1, size.width / size.height / 1.26)
    const { program, cameraTransitions, youtubeFocus } = showStore.getState()
    const current = program?.camera ?? fallbackShot
    const stageVideo = Boolean(program?.youtubeId &&
      (current.shot === 'screen' || youtubeFocus === program.youtubeId + ':' + current.startedAt))
    const label = mode === 'official' ? 'official:' + (stageVideo ? 'screen' : current.shot) : 'personal:' + mode
    if (w.announced !== label) {
      w.announced = label
      gl.domElement.dataset.shot = label
    }
    if (mode === 'official' && stageVideo) {
      const fov = 54
      const aspect = size.width / size.height
      const compactLandscape = size.height <= 420 && aspect > 1.3
      const framedHeight = compactLandscape ? size.height * .6 : Math.max(size.height * .52, Math.min(size.height * .88, 210))
      const framedWidth = Math.max(size.width * .86, Math.min(size.width - 4, 210 * screen.width / screen.height))
      const distance = Math.max(screen.height * size.height / framedHeight, screen.width * size.width / (framedWidth * aspect))
        / (2 * Math.tan(MathUtils.degToRad(fov / 2)))
      camera.position.set(screen.position[0], screen.position[1], screen.position[2] + distance)
      camera.lookAt(...screen.position)
      if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
      w.previousMode = 'official'
      return
    }
    if (mode === 'official') {
      const pausedAt = program?.ceremony?.pausedAt
      const now = pausedAt && current.startedAt < pausedAt ? pausedAt : roomTime()
      const preference = show.lighting.settings.motion
      const motion = preference === 'full' || (preference === 'system' && !reduce.current.matches)
      const animateTransitions = cameraTransitions && motion
      let fov = officialPose(current, now, motion, w.desired, w.rotator)
      const transition = current.transition.ms
      const progress = MathUtils.clamp((now - current.startedAt) / Math.max(1, transition), 0, 1)
      if (animateTransitions && transition && current.previous && progress < 1) {
        w.priorLook.copy(w.rotator.quaternion)
        const before = officialPose(current.previous,
          pausedAt && current.previous.startedAt < pausedAt ? Math.min(pausedAt, current.startedAt) : current.startedAt,
          motion, w.priorEye, w.rotator)
        const eased = progress * progress * (3 - 2 * progress)
        w.desired.lerpVectors(w.priorEye, w.desired, eased)
        w.rotator.quaternion.slerp(w.priorLook, eased)
        fov = MathUtils.lerp(before, fov, eased)
      }
      if (w.previousMode !== 'official') {
        w.from.copy(camera.position)
        w.orientation.copy(camera.quaternion)
        w.fov = camera.fov
        w.age = 0
      }
      w.age += dt
      const joining = animateTransitions && program ? Math.min(1, w.age / 0.52) : 1
      const entry = joining * joining * (3 - 2 * joining)
      camera.position.lerpVectors(w.from, w.desired, entry)
      camera.quaternion.slerpQuaternions(w.orientation, w.rotator.quaternion, entry)
      const finalFov = Math.min(86, MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov / 2)) / narrow)))
      const adapted = MathUtils.lerp(w.fov, finalFov, entry)
      if (camera.fov !== adapted) { camera.fov = adapted; camera.updateProjectionMatrix() }
      w.previousMode = 'official'
      return
    }
    let fov = 63
    const { position, yaw, pitch } = actor
    const now = roomTime()
    const connection = connectionStore.getState()
    const transition = seatMotion(avatarAnimation(connection.self, now), now, seats)
    const blend = transition?.blend ?? Number(Boolean(seated))
    const eye = characters[connection.people.find(person => person.id === connection.self)?.avatar ?? defaultCharacter].seated.eye
    const motion = show.lighting.settings.motion
    const cameraLift = motion === 'reduced' || (motion === 'system' && reduce.current.matches) ? 0 : jumpHeight(actor.jumpAt, now)
    w.pivot.set(transition?.x ?? position[0],
      (transition?.floor ?? (seated ? position[1] - .47 : position[1])) + MathUtils.lerp(1.66, eye, blend) + cameraLift,
      transition?.z ?? position[2])
    w.euler.set(pitch, yaw, 0, 'YXZ')
    if (mode === 'first') {
      w.desired.copy(w.pivot)
      w.rotator.quaternion.setFromEuler(w.euler)
    } else {
      w.direction.set(.52 + .26 * blend, .55 + .33 * blend, 3.55 - 1.07 * blend).applyEuler(w.euler)
      w.desired.copy(w.pivot)
      for (let step = 1; step <= 18; step++) {
        w.check.copy(w.pivot).addScaledVector(w.direction, step / 18)
        const { x, y, z } = w.check
        if (Math.abs(x) > room.halfWidth - 0.52 || z > room.rear - 0.52 || z < -13.3
          || y < floorHeight(x, z) + 0.22 || y > room.height - 0.7
          || (y < 1.35 && seats.some(seat => seat.id !== seated?.id && Math.abs(x - seat.position[0]) < 0.55 && Math.abs(z - seat.position[2]) < 0.44))) break
        w.desired.copy(w.check)
      }
      w.check.set(.25, -.08 + .18 * blend, -3.2 + .85 * blend).applyEuler(w.euler).add(w.pivot)
      w.rotator.position.copy(w.desired)
      w.rotator.lookAt(w.check)
      fov = 57
    }

    if (mode !== w.previousMode) {
      w.from.copy(camera.position)
      w.orientation.copy(camera.quaternion)
      w.fov = camera.fov
      w.age = w.previousMode === null ? 0.78 : 0
      w.previousMode = mode
    }
    w.age += dt
    const progress = Math.min(w.age / 0.78, 1)
    if (progress < 1) {
      const eased = progress * progress * (3 - 2 * progress)
      camera.position.lerpVectors(w.from, w.desired, eased)
      camera.quaternion.slerpQuaternions(w.orientation, w.rotator.quaternion, eased)
      camera.fov = MathUtils.lerp(w.fov, fov, eased)
      camera.updateProjectionMatrix()
    } else {
      if (mode === 'first' && !transition) {
        camera.position.lerp(w.desired, 1 - Math.exp(-dt * 30))
        camera.quaternion.copy(w.rotator.quaternion)
      } else {
        camera.position.lerp(w.desired, 1 - Math.exp(-dt * 20))
        camera.quaternion.slerp(w.rotator.quaternion, 1 - Math.exp(-dt * 26))
      }
      if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
    }
  }, -1)

  return null
}
