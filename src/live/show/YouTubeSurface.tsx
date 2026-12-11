import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Scene, Vector3 } from 'three'
import { CSS3DObject, CSS3DRenderer } from 'three/addons/renderers/CSS3DRenderer.js'
import { useStore } from 'zustand'
import { screen } from '../configuration'
import { showStore } from './showState'
import { youtubeEmbed, youtubePermissions, youtubeTitle } from './youtube.mjs'

const playerWidth = 960
const playerHeight = 540
const halfWidth = screen.width / 2
const halfHeight = screen.height / 2
const [x, y, z] = screen.position

function createSurface(parent: HTMLElement, id: string) {
  const renderer = new CSS3DRenderer()
  renderer.domElement.className = 'live-youtube-layer'
  renderer.domElement.dataset.screen = 'youtube'
  parent.appendChild(renderer.domElement)

  const element = document.createElement('div')
  element.className = 'live-youtube-surface'
  element.style.width = playerWidth + 'px'
  element.style.height = playerHeight + 'px'
  const plane = new CSS3DObject(element)
  plane.position.set(x, y, z + .012)
  // Preserve the complete native player while fitting the wider LED surface.
  plane.scale.set(screen.width / playerWidth, screen.height / playerHeight, 1)
  const scene = new Scene().add(plane)

  const corners = [
    [x - halfWidth, y + halfHeight], [x + halfWidth, y + halfHeight],
    [x - halfWidth, y - halfHeight], [x + halfWidth, y - halfHeight],
  ].map(([a, b]) => ({ position: new Vector3(a, b, z), projected: new Vector3() }))
  let width = 0
  let height = 0
  let mounted = false
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined

  function toggle(visible: boolean) {
    if (fallbackTimer !== undefined) { clearTimeout(fallbackTimer); fallbackTimer = undefined }
    if (visible === mounted) return
    mounted = visible
    if (!visible) { element.replaceChildren(); return }
    const frame = document.createElement('iframe')
    frame.title = youtubeTitle(id)
    frame.allow = 'autoplay; ' + youtubePermissions
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    frame.allowFullscreen = true
    frame.src = youtubeEmbed(id) + '?autoplay=1&mute=1&playsinline=1'
    element.appendChild(frame)
  }

  function onFrame(camera: Parameters<CSS3DRenderer['render']>[1], nextWidth: number, nextHeight: number) {
    if (width !== nextWidth || height !== nextHeight) {
      width = nextWidth
      height = nextHeight
      renderer.setSize(width, height)
    }
    camera.updateMatrixWorld()
    const front = camera.position.z > z
    for (const { position, projected } of corners) projected.copy(position).project(camera)
    const [tl, tr, bl, br] = corners.map(corner => corner.projected)
    const inside = front && corners.every(({ projected }) =>
      Math.abs(projected.x) < .998 && Math.abs(projected.y) < .998 && projected.z > -1 && projected.z < 1)
    const minWidth = Math.min(Math.abs(tr.x - tl.x), Math.abs(br.x - bl.x)) * width / 2
    const minHeight = Math.min(Math.abs(tl.y - bl.y), Math.abs(tr.y - br.y)) * height / 2
    const visible = inside && minWidth >= 200 && minHeight >= 200
    element.style.visibility = visible ? 'visible' : 'hidden'
    if (visible) {
      if (!mounted || fallbackTimer !== undefined) toggle(true)
      renderer.render(scene, camera)
    } else if (mounted && fallbackTimer === undefined) {
      // Keep the player stable through a brief camera transition.
      fallbackTimer = setTimeout(() => toggle(false), 300)
    }
  }

  return { onFrame, dispose() {
    toggle(false)
    renderer.domElement.remove()
  } }
}

export function YouTubeSurface() {
  const id = useStore(showStore, state => state.program?.youtubeId)
  const gl = useThree(state => state.gl)
  const surface = useRef<ReturnType<typeof createSurface> | null>(null)

  useEffect(() => {
    const parent = gl.domElement.closest<HTMLElement>('.live-room')
    if (!id || !parent) return
    const current = createSurface(parent, id)
    surface.current = current
    return () => { current.dispose(); surface.current = null }
  }, [gl, id])

  useFrame(({ camera, size }) => surface.current?.onFrame(camera, size.width, size.height), -.5)
  return null
}
