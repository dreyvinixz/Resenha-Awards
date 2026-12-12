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

function fit(ctx: CanvasRenderingContext2D, text: string, width: number, initial: number, minimum = 19) {
  let size = initial
  do { ctx.font = '700 ' + size + 'px Georgia, serif'; if (ctx.measureText(text).width <= width) return } while (--size > minimum)
}
function cover(ctx: CanvasRenderingContext2D, img: CanvasImageSource, iw: number, ih: number, x: number, y: number, width: number, height: number) {
  const scale = Math.min(width / iw, height / ih)
  ctx.drawImage(img, x + (width - iw * scale) / 2, y + (height - ih * scale) / 2, iw * scale, ih * scale)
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
    const x = 53, y = 80, width = 329, height = 252
    ctx.fillStyle = '#0a1021'
    ctx.fillRect(x, y, width, height)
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
        cover(ctx, this.video, this.video.videoWidth, this.video.videoHeight, x, y, width, height)
        return
      }
    } else this.stopVideo()
    const picture = this.image(nominee.strip ?? nominee.art)
    if (picture && nominee.strip) {
      const i = Math.floor(time / 130) % nominee.frameCount
      ctx.drawImage(picture, i % 6 * 200, Math.floor(i / 6) * 142, 200, 142, x, y + 8, width, height - 16)
    } else if (picture && nominee.crop) {
      const crop = nominee.crop
      ctx.drawImage(picture, crop.x, crop.y, crop.width, crop.height, x, y, width, height)
    } else if (picture) cover(ctx, picture, picture.naturalWidth, picture.naturalHeight, x, y, width, height)
    else {
      ctx.fillStyle = '#e9c18b'
      ctx.font = 'bold 76px Georgia, serif'
      ctx.textAlign = 'center'
      ctx.fillText(nominee.initials, x + width / 2, y + height / 2 + 28)
    }
  }

  paint(ctx: CanvasRenderingContext2D, state: Ceremony | null | undefined, age: number, reduced = false) {
    const card = state ? ceremonyCard(state, age) : null
    if (!state || !card) { this.stopVideo(); return false }
    const { category, nominee, time } = card
    const gradient = ctx.createLinearGradient(0, h, w, 0)
    gradient.addColorStop(0, '#10192b')
    gradient.addColorStop(.62, '#141326')
    gradient.addColorStop(1, state.winner ? '#39251b' : '#291d36')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = category.accent + '95'
    ctx.lineWidth = 2
    ctx.strokeRect(24, 23, 976, 355)
    ctx.fillStyle = category.accent
    ctx.textAlign = 'left'
    ctx.font = '600 16px system-ui'
    ctx.fillText(state.mode === 'official' ? 'RESENHA AWARDS 2026   /   OFICIAL' : 'RESENHA AWARDS 2026   /   ENSAIO', 51, 58)
    ctx.textAlign = 'right'
    ctx.fillText(String(state.category + 1).padStart(2, '0') + ' / ' + awardCategories.length, 975, 58)
    ctx.textAlign = 'left'
    if (nominee) {
      const animate = !reduced && state.phase === 'nominees'
      ctx.save()
      if (animate) {
        const t = Math.min(1, time / 340)
        ctx.translate(16 * (1 - t) ** 2, 0)
        ctx.globalAlpha = .42 + .58 * t
      }
      this.portrait(ctx, nominee, reduced ? 0 : time, Boolean(state.pausedAt) || reduced)
      ctx.strokeStyle = category.accent + '9a'
      ctx.strokeRect(53, 80, 329, 252)
      ctx.fillStyle = category.accent
      ctx.font = '600 20px system-ui'
      const phaseTitle = state.mode === 'official' && state.phase === 'reveal' ? 'Revelação oficial' : phaseLabels[state.phase]
      ctx.fillText(state.winner ? phaseTitle : ('FINALISTA ' + (nominee.entry + 1) + ' / ' + category.nominees.length), 415, 122)
      ctx.fillStyle = '#fff1d4'
      fit(ctx, nominee.name, 540, 58)
      ctx.fillText(nominee.name, 415, 198, 540)
      ctx.font = '600 24px system-ui'
      ctx.fillText(category.name, 415, 244, 540)
      if (state.winner) {
        ctx.fillStyle = category.accent
        ctx.font = '500 17px system-ui'
        ctx.fillText(state.phase === 'speech' ? 'Obrigado por fazer parte da resenha'
          : state.mode === 'official' ? 'Resultado da votação final' : 'Vencedor fictício do ensaio', 415, 288)
      }
      ctx.restore()
    } else {
      this.stopVideo()
      ctx.textAlign = 'center'
      ctx.font = '600 21px system-ui'
      ctx.fillText(state.phase === 'suspense' ? 'O PRÓXIMO PRÊMIO VAI PARA…' : 'APRESENTAÇÃO DA CATEGORIA', 512, 140)
      ctx.fillStyle = '#fff1d4'
      fit(ctx, category.name, 882, 66)
      ctx.fillText(category.name, 512, 215, 882)
      ctx.font = '500 22px system-ui'
      ctx.fillText(category.description, 512, 269)
    }
    return true
  }
  dispose() {
    this.stopVideo()
    this.images.clear()
  }
}
