import { useEffect, useRef } from 'react'
import type { Slide } from '../configuration'
import { createScreenAssets, paintSlide } from '../media'
import { roomTime } from '../multiplayer/connection'
import { MediaDriver, mediaElement, releaseMedia } from './player'
import type { Track } from './model'

export function Monitor({ slide, track, startedAt, copy, preview = false }: {
  slide: Slide; track: Track | null; startedAt: number; preview?: boolean; copy?: { title: string; subtitle: string }
}) {
  const canvas = useRef<HTMLCanvasElement>(null!)
  const current = useRef({ slide, track, startedAt, copy })
  current.current = { slide, track, startedAt, copy }
  const asset = slide === 'video' ? track?.asset : null

  useEffect(() => {
    const ctx = canvas.current.getContext('2d')!
    const driver = new MediaDriver()
    const node = asset ? mediaElement(asset) as HTMLVideoElement : null
    const start = roomTime()
    const sources = createScreenAssets(draw)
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
      paintSlide(ctx, setting.slide, Math.max(0, now - (preview ? start : setting.startedAt)) / 1000, sources, node, setting.copy)
    }
    function tick(time: number) {
      if (time - painting > 39) { draw(); painting = time }
      nextId = requestAnimationFrame(tick)
    }
    nextId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(nextId)
      sources.dispose()
      if (node) releaseMedia(node)
    }
  }, [asset, preview])

  return <canvas ref={canvas} width={1024} height={404} className="desk-feed"
    aria-label={preview ? 'Prévia local do telão' : 'Conteúdo atual do telão'} />
}
