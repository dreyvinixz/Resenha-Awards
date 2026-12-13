import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { CanvasTexture, LinearFilter, SRGBColorSpace, type ShaderMaterial } from 'three'
import { screen, type Slide } from './configuration'
import { createScreenAssets, paintSlide } from './media'
import { roomTime } from './multiplayer/connection'
import { showVideo } from './show/audienceMedia'
import { showStore } from './show/showState'
import { CeremonyArt, ceremonyCard } from './ceremony/screen'
import { liveStore } from './state'
import { YouTubeSurface } from './show/YouTubeSurface'
import { cueMap } from './show/cues.mjs'
import { panoramaVertex, useStagePanorama } from './StagePanorama'

const fullScreenSlides = new Set<Slide>(['video', 'youtube', 'gif', 'gallery', 'text'])
const screenFragment = `
  varying vec2 materialUv;
  varying vec2 panoramaUv;
  uniform sampler2D panorama;
  uniform sampler2D content;
  uniform float blendArt;
  uniform float outputLevel;
  void main() {
    vec3 slide = texture2D(content, materialUv).rgb;
    vec3 art = texture2D(panorama, panoramaUv).rgb * outputLevel;
    float light = max(slide.r, max(slide.g, slide.b));
    float edge = smoothstep(.10, .46, abs(materialUv.x - .5));
    float emphasis = blendArt * mix(.36, .83, edge) * (1.0 - smoothstep(.08, .35, light));
    gl_FragColor = vec4(mix(slide, art, emphasis), 1.0);
    #include <colorspace_fragment>
  }
`

export function screenCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 404
  return canvas.getContext('2d')!
}

export function StageScreen() {
  const panorama = useStagePanorama()
  const { output, next, previous, map } = useMemo(() => {
    const output = screenCanvas()
    const map = new CanvasTexture(output.canvas)
    map.colorSpace = SRGBColorSpace
    map.minFilter = LinearFilter
    map.generateMipmaps = false
    return { output, next: screenCanvas(), previous: screenCanvas(), map }
  }, [])
  const uniforms = useMemo(() => ({ ...panorama, content: { value: map }, blendArt: { value: 1 } }), [map, panorama])
  const material = useRef<ShaderMaterial>(null!)
  const art = useRef<CeremonyArt | null>(null)
  const reduced = useRef(window.matchMedia('(prefers-reduced-motion: reduce)'))
  const sources = useRef<ReturnType<typeof createScreenAssets> | null>(null)
  const last = useRef({ key: '', at: -1, version: '', fading: false, galleryIndex: -1 })
  const dirty = useRef(true)
  useEffect(() => {
    art.current = new CeremonyArt()
    sources.current = createScreenAssets(() => { dirty.current = true })
    return () => {
      map.dispose()
      art.current?.dispose()
      art.current = null
      sources.current?.dispose()
      sources.current = null
    }
  }, [map])
  useFrame(() => {
    if (!sources.current) return
    const { program, pending, preload } = showStore.getState()
    const hinted = pending?.slide ?? cueMap.get(preload ?? '')?.screen
    if (hinted) sources.current.ensure(hinted)
    const slide = program?.youtubeId ? 'youtube' : program?.slide ?? 'logo'
    const at = program?.screenAt ?? -1
    const state = last.current
    const clock = roomTime()
    const ceremony = program?.youtubeId || program?.ceremonyArt === false ? null : program?.ceremony
    const age = Math.max(0, (program?.ceremony?.pausedAt ?? clock) - at)
    const card = ceremony ? ceremonyCard(ceremony, age) : null
    material.current.uniforms.blendArt.value = card || fullScreenSlides.has(slide) ? 0 : 1
    art.current?.preload(pending?.ceremonyArt === false ? ceremony : pending?.ceremony ?? ceremony)
    const nextSlide = state.at !== at || state.key !== slide
    if (nextSlide) {
      previous.drawImage(output.canvas, 0, 0)
      sources.current.ensure(slide)
      state.key = slide
      state.at = at
      dirty.current = true
    }
    const video = showVideo()
    const galleryIndex = slide === 'gallery' ? Math.floor(age / 4000) : -1
    const gallerySwap = galleryIndex >= 0 && galleryIndex !== state.galleryIndex && !nextSlide
    if (gallerySwap) previous.drawImage(output.canvas, 0, 0)
    state.galleryIndex = galleryIndex
    const dynamic = slide === 'video' ? [video?.src, video?.readyState, video?.currentTime].join('|') : slide === 'gallery' ? galleryIndex
      : slide === 'gif' ? Math.floor(age / 140) : 0
    const frame = card ? ceremony?.phase + ':' + Math.floor(clock / 45) : slide + dynamic
    const cycleFade = galleryIndex > 0 && age % 4000 < 550 && !nextSlide
    const duration = cycleFade ? 550 : program?.screenTransition.ms ?? 0
    const elapsed = cycleFade ? age % 4000 : age
    const fading = duration > elapsed
    if (!dirty.current && !fading && !state.fading && state.version === frame) return
    const motion = liveStore.getState().show.lighting.settings.motion
    if (!art.current?.paint(next, ceremony, age, motion === 'reduced' || motion === 'system' && reduced.current.matches)) {
      paintSlide(next, slide, age / 1000, sources.current, video, program?.screenCopy)
    }
    output.drawImage(next.canvas, 0, 0)
    if (fading) {
      output.globalAlpha = (1 - elapsed / duration) ** 2
      output.drawImage(previous.canvas, 0, 0)
      output.globalAlpha = 1
    }
    dirty.current = false
    state.version = frame
    state.fading = fading
    map.needsUpdate = true
  })
  return <>
    <mesh>
      <planeGeometry args={[screen.width, screen.height]} />
      <shaderMaterial ref={material} uniforms={uniforms} vertexShader={panoramaVertex} fragmentShader={screenFragment} toneMapped={false} />
    </mesh>
    <YouTubeSurface />
  </>
}
