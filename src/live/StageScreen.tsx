import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three'
import { useStore } from 'zustand'
import { screen, type Slide } from './configuration'
import { paintSlide, stageMedia } from './media'
import { liveStore } from './state'

function makeCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 404
  return canvas.getContext('2d')!
}

export function StageScreen() {
  const slide = useStore(liveStore, state => state.show.slide)
  const { output, next, previous, map, video, logo, gallery } = useMemo(() => {
    const output = makeCanvas()
    const map = new CanvasTexture(output.canvas)
    map.colorSpace = SRGBColorSpace
    map.minFilter = LinearFilter
    map.generateMipmaps = false
    return { output, next: makeCanvas(), previous: makeCanvas(), map, video: document.createElement('video'),
      logo: new Image(), gallery: stageMedia.images.map(() => new Image()) }
  }, [])
  const transition = useRef({ slide: null as Slide | null, age: 0, lastFrame: -1 })
  const dirty = useRef(true)

  useEffect(() => {
    const markDirty = () => { dirty.current = true }
    logo.onload = markDirty
    logo.src = stageMedia.logo
    gallery.forEach(image => { image.onload = markDirty })
    return () => {
      map.dispose()
      logo.onload = null
      gallery.forEach(image => { image.onload = null })
    }
  }, [gallery, logo, map])

  useEffect(() => {
    if (slide === 'gallery') gallery.forEach((image, index) => { if (!image.src) image.src = stageMedia.images[index] })
  }, [gallery, slide])

  useEffect(() => {
    if (slide !== 'video') return
    let active = true
    const update = (status: 'loading' | 'playing' | 'error') => {
      if (active) liveStore.setState({ video: status })
    }
    const onError = () => update('error')
    const onPlaying = () => update('playing')
    update('loading')
    video.muted = true
    video.loop = true
    video.playsInline = true
    video.addEventListener('error', onError)
    video.addEventListener('playing', onPlaying)
    video.src = stageMedia.video
    void video.play().catch(onError)
    return () => {
      active = false
      video.removeEventListener('error', onError)
      video.removeEventListener('playing', onPlaying)
      video.pause()
      video.removeAttribute('src')
      video.load()
      liveStore.setState({ video: 'idle' })
    }
  }, [slide, video])

  useFrame((_, delta) => {
    const state = transition.current
    if (state.slide !== slide) {
      previous.drawImage(output.canvas, 0, 0)
      state.age = state.slide === null ? 0.55 : 0
      state.slide = slide
      state.lastFrame = -1
      dirty.current = true
    }
    const previousAge = state.age
    state.age += Math.min(delta, 0.075)
    if (slide === 'gallery' && Math.floor(previousAge / 4) !== Math.floor(state.age / 4)) {
      previous.drawImage(output.canvas, 0, 0)
    }
    const frame = slide === 'gallery' ? Math.floor(state.age / 4) : slide === 'video' ? video.currentTime : 0
    const fadeAge = slide === 'gallery' ? state.age % 4 : state.age
    const previousFadeAge = slide === 'gallery' ? previousAge % 4 : previousAge
    const fading = fadeAge < 0.55 || previousFadeAge < 0.55
    if (!dirty.current && frame === state.lastFrame && !fading) return
    paintSlide(next, slide, state.age, logo, gallery, video)
    output.drawImage(next.canvas, 0, 0)
    if (fadeAge < 0.55) {
      output.globalAlpha = (1 - fadeAge / 0.55) ** 2
      output.drawImage(previous.canvas, 0, 0)
      output.globalAlpha = 1
    }
    map.needsUpdate = true
    state.lastFrame = frame
    dirty.current = false
  })

  return <mesh>
    <planeGeometry args={[screen.width, screen.height]} />
    <meshBasicMaterial map={map} toneMapped={false} />
  </mesh>
}
