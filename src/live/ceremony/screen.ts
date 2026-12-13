import { wrapText } from '../../canvasUtils.js'
import { awardCategories, phaseLabels } from './catalog.mjs'
import type { Ceremony, Phase } from './model'

const screenPhases = new Set<Phase>(['category', 'nominees', 'suspense', 'reveal', 'invitation', 'trophy', 'speech', 'return'])
const w = 1024, h = 404
type Nominee = typeof awardCategories[number]['nominees'][number]
export function ceremonyCard(state: Ceremony, age: number) {
  const category = awardCategories[state.category]
  if (!category || !screenPhases.has(state.phase)) return null
  const order = state.cardOrder?.length ? state.cardOrder : category.nominees.map(item => item.entry)
  const start = Math.max(0, order.indexOf(state.card))
  const nominee = state.phase === 'nominees' ? category.nominees[order[(start + Math.floor(age / state.cardMs)) % order.length]]
    : state.winner ? category.nominees[state.winner.nominee] : null
  return { category, nominee, time: state.phase === 'nominees' ? age % state.cardMs : age }
}

function title(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, height: number, initial: number) {
  for (let size = initial; size >= 24; size -= 2) {
    ctx.font = '750 ' + size + 'px system-ui, sans-serif'
    const lines = wrapText(ctx, text, width, Infinity)
    const leading = size * 1.12
    if (size > 25 && (lines.length * leading > height || lines.some(line => ctx.measureText(line).width > width))) continue
    lines.forEach((line, index) => ctx.fillText(line, x, y + (index - (lines.length - 1) / 2) * leading))
    return
  }
}

function contain(ctx: CanvasRenderingContext2D, img: CanvasImageSource, iw: number, ih: number,
  x: number, y: number, width: number, height: number, sourceX = 0, sourceY = 0) {
  const scale = Math.min(width / iw, height / ih)
  ctx.drawImage(img, sourceX, sourceY, iw, ih, x + (width - iw * scale) / 2, y + (height - ih * scale) / 2, iw * scale, ih * scale)
}

export class CeremonyArt {
  private images = new Map<string, HTMLImageElement>()
  private video = document.createElement('video')
  private src = ''
  constructor() {
    this.video.muted = true
    this.video.loop = true
    this.video.playsInline = true
    this.video.preload = 'auto'
  }
  preload(state: Ceremony | null | undefined) {
    if (state?.phase !== 'category' && state?.phase !== 'nominees') return
    for (const option of awardCategories[state.category]?.nominees ?? []) this.image(option.strip ?? option.art)
  }
  private image(url: string | null) {
    if (!url) return null
    let image = this.images.get(url)
    if (!image) {
      if (this.images.size >= 20) this.images.delete(this.images.keys().next().value!)
      image = new Image()
      image.src = url
      this.images.set(url, image)
    }
    return image.complete && image.naturalWidth ? image : null
  }
  private stopVideo() {
    if (!this.src) return
    this.video.pause()
    this.video.removeAttribute('src')
    this.video.load()
    this.src = ''
  }
  private portrait(ctx: CanvasRenderingContext2D, nominee: Nominee, time: number, paused: boolean) {
    const x = 60, y = 47, width = 354, height = 310
    const videoURL = nominee.media?.endsWith('.mp4') ? nominee.media : ''
    if (videoURL) {
      if (this.src !== videoURL) {
        this.video.src = videoURL
        this.src = videoURL
      }
      if (this.video.readyState >= 2 && Number.isFinite(this.video.duration) && this.video.duration > 0) {
        const wanted = (time / 1000) % this.video.duration
        if (Math.abs(wanted - this.video.currentTime) > .30) this.video.currentTime = wanted
        if (paused) this.video.pause()
        else if (this.video.paused) void this.video.play().catch(() => {})
        contain(ctx, this.video, this.video.videoWidth, this.video.videoHeight, x, y, width, height)
        return true
      }
    } else this.stopVideo()
    const picture = this.image(nominee.strip ?? nominee.art)
    if (!picture) return false
    if (nominee.strip) {
      const i = Math.floor(time / 130) % nominee.frameCount
      contain(ctx, picture, 200, 142, x, y, width, height, i % 6 * 200, Math.floor(i / 6) * 142)
    } else if (nominee.crop) {
      const crop = nominee.crop
      contain(ctx, picture, crop.width, crop.height, x, y, width, height, crop.x, crop.y)
    } else {
      contain(ctx, picture, picture.naturalWidth, picture.naturalHeight, x, y, width, height)
    }
    return true
  }

  paint(ctx: CanvasRenderingContext2D, state: Ceremony | null | undefined, age: number, reduced = false) {
    const card = state ? ceremonyCard(state, age) : null
    if (!state || !card) { this.stopVideo(); return false }
    const { category, nominee, time } = card
    const background = ctx.createLinearGradient(0, 0, 0, h)
    background.addColorStop(0, '#111827')
    background.addColorStop(1, '#090e19')
    ctx.fillStyle = background
    ctx.fillRect(0, 0, w, h)
    ctx.save()
    ctx.textBaseline = 'middle'

    const artwork = nominee ? this.portrait(ctx, nominee, reduced ? 0 : time, Boolean(state.pausedAt) || reduced) : false
    if (!nominee) this.stopVideo()
    const x = artwork ? 453 : w / 2
    const width = artwork ? 509 : 872
    ctx.textAlign = artwork ? 'left' : 'center'

    if (nominee) {
      ctx.fillStyle = '#f3cc92'
      title(ctx, category.name, x, 77, width, 56, 31)
      ctx.fillStyle = '#fff8ed'
      title(ctx, nominee.name, x, 204, width, 185, artwork ? 74 : 88)
    } else {
      ctx.fillStyle = '#fff8ed'
      title(ctx, category.name, x, 198, width, 170, 92)
    }

    const status = nominee
      ? state.winner
        ? state.phase === 'reveal' ? 'Vencedor' : phaseLabels[state.phase]
        : 'Finalista ' + (nominee.entry + 1) + ' de ' + category.nominees.length
      : state.phase === 'suspense' ? 'O próximo prêmio vai para…' : 'A seguir'
    ctx.fillStyle = '#ccd5e6'
    title(ctx, status + (state.mode === 'official' ? '' : ' · Ensaio'), x, 334, width, 63, 28)
    ctx.restore()
    return true
  }
  dispose() {
    this.stopVideo()
    this.images.clear()
  }
}
