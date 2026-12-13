import { useEffect, useRef } from 'react'
import type { Slide } from '../configuration'
import { createScreenAssets, paintSlide } from '../media'
import { roomTime } from '../multiplayer/connection'
import { MediaDriver, mediaElement, releaseMedia } from './player'
import { CeremonyArt } from '../ceremony/screen'
import type { Ceremony } from '../ceremony/model'
import type { StageLook, Track } from './model'
import { paintPanorama } from './panorama-art'

export function Monitor({ slide, track, startedAt, copy, ceremony, look = 'bronze', lookAt, preview = false }: {
  slide: Slide; track: Track | null; startedAt: number; ceremony?: Ceremony | null; preview?: boolean; copy?: { title: string; subtitle: string }
  look?: StageLook; lookAt?: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null!)
  const current = useRef({ slide, track, startedAt, copy, ceremony, look, lookAt })
  current.current = { slide, track, startedAt, copy, ceremony, look, lookAt }
  const asset = slide === 'video' ? track?.asset : null

  useEffect(() => {
    const ctx = canvas.current.getContext('2d')!
    const center = document.createElement('canvas')
    center.width = 1024
    center.height = 404
    const screen = center.getContext('2d')!
    const driver = new MediaDriver()
    const node = asset ? mediaElement(asset) as HTMLVideoElement : null
    const start = roomTime()
    const sources = createScreenAssets(draw)
    const art = new CeremonyArt()
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let nextId = 0
    let painting = -Infinity
    function draw() {
      const setting = current.current
      const now = roomTime()
      if (node && setting.track) {
        const transport = preview ? { ...setting.track, at: start, position: 0, playing: true, loop: true } : setting.track
        driver.sync(node, transport, now)
      }
      sources.ensure(setting.slide)
      const age = Math.max(0, (setting.ceremony?.pausedAt ?? now) - (preview ? start : setting.startedAt))
      if (art.paint(screen, setting.ceremony, age, reduced.matches)) {
        ctx.drawImage(center, 0, 0)
        return
      }
      paintSlide(screen, setting.slide, age / 1000, sources, node, setting.copy)
      const artAge = Math.max(0, (setting.ceremony?.pausedAt ?? now) - (preview ? start : setting.lookAt ?? setting.startedAt))
      paintPanorama(ctx, setting.look, reduced.matches ? 0 : artAge / 1000)
      ctx.fillStyle = '#382e36'
      ctx.fillRect(208, 80, 608, 244)
      ctx.drawImage(center, 212, 84, 600, 236)
    }
    function tick(time: number) {
      if (time - painting > 39) { draw(); painting = time }
      nextId = requestAnimationFrame(tick)
    }
    nextId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(nextId)
      sources.dispose()
      art.dispose()
      if (node) releaseMedia(node)
    }
  }, [asset, preview])

  return <canvas ref={canvas} width={1024} height={404} className="desk-feed"
    aria-label={preview ? 'Prévia local do telão' : 'Conteúdo atual do telão'} />
}
