import { useLayoutEffect, useRef } from 'react'
import type { ThreeElements } from '@react-three/fiber'
import { Euler, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material } from 'three'
import type { Vec3 } from './configuration'

export interface Placement { position: Vec3; rotation?: Vec3; scale?: Vec3 }

export function Batch({ geometry, material, placements, ...props }: {
  geometry: BufferGeometry
  material: Material
  placements: readonly Placement[]
} & Pick<ThreeElements['instancedMesh'], 'castShadow' | 'receiveShadow'>) {
  const mesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const matrix = new Matrix4()
    const point = new Vector3()
    const rotation = new Quaternion()
    const scale = new Vector3()
    const euler = new Euler()
    placements.forEach((item, index) => {
      point.set(...item.position)
      rotation.setFromEuler(euler.set(...(item.rotation ?? [0, 0, 0])))
      scale.set(...(item.scale ?? [1, 1, 1]))
      mesh.current?.setMatrixAt(index, matrix.compose(point, rotation, scale))
    })
    if (mesh.current) {
      mesh.current.instanceMatrix.needsUpdate = true
      mesh.current.computeBoundingSphere()
    }
  }, [placements])

  return <instancedMesh key={placements.length} ref={mesh} args={[geometry, material, placements.length]} {...props} />
}

export function series(count: number) {
  return Array.from({ length: count }, (_, index) => index)
}
