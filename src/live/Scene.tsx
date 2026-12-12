import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { useStore } from 'zustand'
import { PCFShadowMap } from 'three'
import { PresenterLifts } from './ceremony/PresenterLifts'
import { CeremonySet } from './ceremony/SetPieces'
import { Avatar, LiftAvatars } from './Avatar'
import { CameraController } from './CameraController'
import { qualities } from './configuration'
import { LightingController } from './lighting/LightingController'
import { actor, PlayerController } from './PlayerController'
import { ShowEffects } from './show/ShowEffects'
import { Seating } from './Seating'
import { liveStore } from './state'
import { SceneMessage } from './SceneMessage'

function Runtime({ onContextLost }: { onContextLost: () => void }) {
  const gl = useThree(state => state.gl)
  const sample = useRef({ elapsed: 0, frames: 0 })

  useEffect(() => {
    const canvas = gl.domElement
    const lost = (event: Event) => {
      event.preventDefault()
      onContextLost()
    }
    canvas.addEventListener('webglcontextlost', lost)
    return () => canvas.removeEventListener('webglcontextlost', lost)
  }, [gl, onContextLost])

  useFrame((_, delta) => {
    if (delta > 1) { sample.current = { elapsed: 0, frames: 0 }; return }
    sample.current.elapsed += delta
    sample.current.frames++
    if (sample.current.elapsed < 0.75) return
    const { frames, elapsed } = sample.current
    liveStore.setState({
      position: [...actor.position],
      fps: Math.round(frames / elapsed),
      frameMs: Math.round(elapsed * 10000 / frames) / 10,
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
    })
    sample.current = { elapsed: 0, frames: 0 }
  })

  return null
}

export default function Scene({ onContextLost, monitor = false }: { onContextLost: () => void; monitor?: boolean }) {
  const quality = qualities[useStore(liveStore, state => state.show.quality)]
  return <Canvas
    className="live-canvas"
    camera={{ position: [0, 7.7, 15.28], fov: 56, near: 0.08, far: 65 }}
    gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
    dpr={monitor ? 1 : Math.min(window.devicePixelRatio, quality.dpr)}
    shadows={!monitor && quality.shadowMap ? { type: PCFShadowMap } : false}
    fallback={<SceneMessage kind="unavailable" />}
  >
    <color attach="background" args={['#0b1120']} />
    <fog attach="fog" args={['#151b2d', 28, 53]} />
    <LightingController />
    <Seating />
    {!monitor && <Avatar />}
    <PresenterLifts />
    <LiftAvatars monitor={monitor} />
    <CeremonySet />
    <ShowEffects />
    {!monitor && <PlayerController />}
    <CameraController />
    <Runtime onContextLost={onContextLost} />
  </Canvas>
}
