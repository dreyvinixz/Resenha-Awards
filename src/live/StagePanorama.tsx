import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three'
import { liveStore } from './state'
import { roomTime } from './multiplayer/connection'
import { effectWeight } from './show/effects'
import { showStore } from './show/showState'
import { paintPanorama } from './show/panorama-art'
import { cycleFadeMs, cyclePhaseMs, sampleStageCycle } from './show/stage-cycle.mjs'

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')!
}

const PanoramaContext = createContext<ReturnType<typeof makePanorama>['uniforms'] | null>(null)
const panelMix = (look: string) => look === 'bronze' ? .56 : look === 'indigo' ? .65 : .87
function makePanorama() {
  const canvas = surface(896, 288)
  const texture = new CanvasTexture(canvas.canvas)
  texture.colorSpace = SRGBColorSpace
  texture.generateMipmaps = false
  texture.minFilter = LinearFilter
  return {
    canvas, previous: surface(896, 288), texture,
    uniforms: { panorama: { value: texture }, outputLevel: { value: 1 }, artMix: { value: .76 } },
  }
}

export function useStagePanorama() {
  const uniforms = useContext(PanoramaContext)
  if (!uniforms) throw new Error('Missing stage panorama')
  return uniforms
}

export function StagePanorama({ children }: { children: ReactNode }) {
  const media = useMemo(makePanorama, [])
  const reduced = useRef(window.matchMedia('(prefers-reduced-motion: reduce)'))
  const last = useRef({ key: '', frame: -1, fading: false })
  useEffect(() => () => media.texture.dispose(), [media])
  useFrame(({ gl }) => {
    const program = showStore.getState().program
    const base = program?.panorama
    const now = roomTime()
    const at = Math.max(program?.lightCycle?.at ?? 0, program?.ceremony?.pausedAt ?? now)
    const cycle = program?.lightCycle ? sampleStageCycle(program.lightCycle.at, at) : null
    const cue = cycle ? {
      look: cycle.current.look, at: cycle.startedAt,
      previous: cycle.previous ? { look: cycle.previous.look, at: cycle.startedAt - cyclePhaseMs } : base,
      transition: { ms: cycle.previous ? cycleFadeMs : (program?.lightTransition.ms ?? 0) },
    } : base
    const { lighting, quality } = liveStore.getState().show
    const motion = lighting.settings.motion
    const freeze = motion === 'reduced' || (motion === 'system' && reduced.current.matches)
    const time = freeze || !cue ? 0 : Math.max(0, (at - cue.at) / 1000)
    const duration = cue?.transition.ms ?? 0
    const blend = cue?.previous && duration > 0 ? Math.max(0, Math.min(1, (at - cue.at) / duration)) : 1
    const look = cue?.look ?? 'bronze'
    const key = look + ':' + (cue?.at ?? 0)
    const frame = Math.floor(time * (quality === 'low' ? 12 : 20))
    const fade = cycle?.previous ? 1 - cycle.blend : cycle ? 1 - blend * blend * (3 - 2 * blend) : (1 - blend) ** 2
    const copy = cue?.previous
    media.uniforms.outputLevel.value = (lighting.cue.preset === 'blackout' ? .14 : 1) * (1 - .92 * effectWeight(program, 'blackout', now))
    media.uniforms.artMix.value = program?.youtubeId ? .3
      : panelMix(look) * (1 - fade) + (copy ? panelMix(copy.look) * fade : 0)
    if (gl.domElement.dataset.panorama !== look) gl.domElement.dataset.panorama = look
    if (key === last.current.key && frame === last.current.frame && !fade && !last.current.fading) return
    paintPanorama(media.canvas, look, time)
    if (copy && fade > .001) {
      paintPanorama(media.previous, copy.look, freeze ? 0 : Math.max(0, (at - copy.at) / 1000))
      media.canvas.globalAlpha = fade
      media.canvas.drawImage(media.previous.canvas, 0, 0)
      media.canvas.globalAlpha = 1
    }
    media.texture.needsUpdate = true
    last.current = { key, frame, fading: fade > 0 }
  }, -.8)
  return <PanoramaContext.Provider value={media.uniforms}>{children}</PanoramaContext.Provider>
}

export const panoramaVertex = `
  varying vec2 materialUv;
  varying vec2 panoramaUv;
  void main() {
    materialUv = uv;
    vec4 local = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
    #endif
    vec4 world = modelMatrix * local;
    panoramaUv = vec2((world.x + 13.6) / 27.2, (world.y - 1.0) / 8.4);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`
