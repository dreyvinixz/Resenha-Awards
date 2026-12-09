import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { Euler, MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { floorHeight, room, screen, type CameraMode, type Vec3 } from './configuration'
import { actor } from './PlayerController'
import { liveStore } from './state'

const shots: Record<'overview' | 'stage' | 'screen', { eye: Vec3; target: Vec3; fov: number }> = {
  overview: { eye: [0, 7.7, 15.28], target: [0, 2.1, -3.0], fov: 56 },
  stage: { eye: [0, 2.72, 1.2], target: [0, 4.36, -12.72], fov: 55 },
  screen: { eye: [0, 4.65, -6.75], target: screen.position, fov: 54 },
}

export function CameraController() {
  const work = useRef({
    desired: new Vector3(), pivot: new Vector3(), direction: new Vector3(),
    check: new Vector3(), rotator: new PerspectiveCamera(), euler: new Euler(0, 0, 0, 'YXZ'),
    previousMode: null as CameraMode | null, age: 0, from: new Vector3(), orientation: new Quaternion(), fov: 49,
  })

  useFrame(({ camera, size }, delta) => {
    if (!(camera instanceof PerspectiveCamera)) return
    const { show: { camera: mode }, seated, seats } = liveStore.getState()
    const dt = Math.min(delta, 0.075)
    const w = work.current
    const narrow = Math.min(1, size.width / size.height / 1.26)
    let fov = 63
    if (mode === 'first' || mode === 'third') {
      const { position, yaw, pitch } = actor
      w.pivot.set(...position)
      w.pivot.y += seated ? 0.76 : 1.66
      w.euler.set(pitch, yaw, 0, 'YXZ')
      if (mode === 'first') {
        w.desired.copy(w.pivot)
        w.rotator.quaternion.setFromEuler(w.euler)
      } else {
        w.direction.set(seated ? 0.78 : 0.52, seated ? 0.88 : 0.55, seated ? 2.48 : 3.55).applyEuler(w.euler)
        w.desired.copy(w.pivot)
        for (let step = 1; step <= 18; step++) {
          w.check.copy(w.pivot).addScaledVector(w.direction, step / 18)
          const { x, y, z } = w.check
          if (Math.abs(x) > room.halfWidth - 0.52 || z > room.rear - 0.52 || z < -13.3
            || y < floorHeight(x, z) + 0.22 || y > room.height - 0.7
            || (y < 1.35 && seats.some(seat => seat.id !== seated?.id && Math.abs(x - seat.position[0]) < 0.55 && Math.abs(z - seat.position[2]) < 0.44))) break
          w.desired.copy(w.check)
        }
        w.check.set(0.25, seated ? 0.1 : -0.08, seated ? -2.35 : -3.2).applyEuler(w.euler).add(w.pivot)
        w.rotator.position.copy(w.desired)
        w.rotator.lookAt(w.check)
        fov = 57
      }
    } else {
      const shot = shots[mode]
      w.desired.set(...shot.eye)
      w.rotator.position.copy(w.desired)
      w.rotator.lookAt(...shot.target)
      fov = Math.min(86, MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(shot.fov / 2)) / narrow)))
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
      camera.position.lerp(w.desired, 1 - Math.exp(-dt * (mode === 'first' ? 26 : 14)))
      camera.quaternion.slerp(w.rotator.quaternion, 1 - Math.exp(-dt * 26))
      if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
    }
  }, -1)

  return null
}
