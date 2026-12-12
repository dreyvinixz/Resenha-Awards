import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Box3, Frustum, Matrix4, Scene, Vector3 } from 'three'
import { CSS3DObject, CSS3DRenderer } from 'three/addons/renderers/CSS3DRenderer.js'
import { useStore } from 'zustand'
import { screen } from '../configuration'
import { showStore } from './showState'
import { bindYouTubeAudio } from './youtube-audio'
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
  ].map(([a, b]) => new Vector3(a, b, plane.position.z))
  const bounds = new Box3().setFromPoints(corners)
  const frustum = new Frustum()
  const viewProjection = new Matrix4()
  const projected = new Vector3()
  let width = 0
  let height = 0
  let mounted = false
  let releaseAudio: (() => void) | undefined
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined

  function toggle(visible: boolean) {
    if (fallbackTimer !== undefined) { clearTimeout(fallbackTimer); fallbackTimer = undefined }
    if (visible === mounted) return
    mounted = visible
    if (!visible) {
      releaseAudio?.()
      releaseAudio = undefined
      element.replaceChildren()
      return
    }
    const frame = document.createElement('iframe')
    frame.title = youtubeTitle
    frame.allow = 'autoplay; ' + youtubePermissions
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    frame.allowFullscreen = true
    const url = new URL(youtubeEmbed(id))
    url.search = new URLSearchParams({ autoplay: '1', mute: '1', playsinline: '1', enablejsapi: '1', origin: location.origin }).toString()
    frame.src = url.href
    element.appendChild(frame)
    releaseAudio = bindYouTubeAudio(frame)
  }

  function onFrame(camera: Parameters<CSS3DRenderer['render']>[1], nextWidth: number, nextHeight: number) {
    if (width !== nextWidth || height !== nextHeight) {
      width = nextWidth
      height = nextHeight
      renderer.setSize(width, height)
    }
    camera.updateMatrixWorld()
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(viewProjection)
    const inView = camera.position.z > plane.position.z && frustum.intersectsBox(bounds)
    // Start autoplay with the full player on screen, then let the viewport clip
    // the already playing surface as the camera moves.
    const visible = inView && (mounted || corners.every(corner => {
      projected.copy(corner).applyMatrix4(viewProjection)
      return Math.abs(projected.x) < .998 && Math.abs(projected.y) < .998 && projected.z > -1 && projected.z < 1
    }))
    const visibility = visible ? 'visible' : 'hidden'
    if (element.style.visibility !== visibility) element.style.visibility = visibility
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
    const parent = gl.domElement.closest<HTMLElement>('.live-room, .desk-stage')
    if (!id || !parent) return
    const current = createSurface(parent, id)
    surface.current = current
    return () => { current.dispose(); surface.current = null }
  }, [gl, id])

  useFrame(({ camera, size }) => surface.current?.onFrame(camera, size.width, size.height), -.5)
  return null
}
