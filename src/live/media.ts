import type { Slide } from './configuration'
import { showVisuals } from './show/catalog.mjs'

export const stageMedia = {
  logo: '/assets/Logo%20Neon%20RESENHA%20AWARDS.png',
  opening: { eyebrow: 'RESENHA AWARDS 2026', title: 'Boa noite, Resenha!', subtitle: 'A cerimônia vai começar.' },
  category: { eyebrow: 'CATEGORIA DEMONSTRATIVA', title: 'Momento da Resenha', subtitle: 'Prévia da apresentação' },
  text: { eyebrow: 'RESENHA AWARDS', title: 'E o prêmio vai para…', subtitle: 'Demonstração · Aguarde a revelação' },
  waiting: { eyebrow: 'INTERVALO', title: 'Voltamos em breve', subtitle: 'Resenha Awards 2026' },
  presenters: { eyebrow: 'NO PALCO', title: 'Apresentadores', subtitle: 'Bem-vindos à cerimônia virtual' },
  finalists: { eyebrow: 'FINALISTAS DEMONSTRATIVOS', title: 'Neon · Horizonte · Aurora', subtitle: 'Nomes fictícios para ensaio técnico' },
  winner: { eyebrow: 'REVELAÇÃO DEMONSTRATIVA', title: 'Aurora', subtitle: 'Exemplo de premiação' },
  closing: { eyebrow: 'RESENHA AWARDS 2026', title: 'Até a próxima!', subtitle: 'Obrigado por participar da cerimônia' },
}

export function createScreenAssets(dirty: () => void) {
  const logo = new Image()
  const gallery = showVisuals.images.map(() => new Image())
  const strip = new Image()
  const images = [logo, ...gallery, strip]
  images.forEach(image => { image.onload = dirty })
  logo.src = stageMedia.logo
  return {
    logo, gallery, strip,
    ensure(slide: Slide) {
      if (slide === 'gallery' || slide === 'image') gallery.forEach((image, index) => {
        if (!image.src) image.src = showVisuals.images[index]
      })
      if (slide === 'gif' && !strip.src) strip.src = showVisuals.gifStrip
    },
    dispose() { images.forEach(image => { image.onload = null }) },
  }
}

export function paintSlide(ctx: CanvasRenderingContext2D, slide: Slide, time: number,
  { logo, gallery, strip }: ReturnType<typeof createScreenAssets>, video: HTMLVideoElement | null, custom?: { title: string; subtitle: string }) {
  const { width, height } = ctx.canvas
  ctx.fillStyle = '#0b1027'
  ctx.fillRect(0, 0, width, height)
  const gradient = ctx.createLinearGradient(0, height, width, 0)
  gradient.addColorStop(0, '#111a3b')
  gradient.addColorStop(0.52, '#20224a')
  gradient.addColorStop(1, '#362040')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)

  const visual = slide === 'gallery' ? gallery[Math.floor(time / 4) % gallery.length]
    : slide === 'image' ? gallery[0] : slide === 'video' && video && video.readyState >= 2 ? video : null
  if (slide === 'gif' && strip.naturalWidth) {
    const frame = Math.floor(time / 0.14) % 8
    const cellWidth = strip.naturalWidth / 4
    const cellHeight = strip.naturalHeight / 2
    ctx.drawImage(strip, (frame % 4) * cellWidth, Math.floor(frame / 4) * cellHeight, cellWidth, cellHeight, 0, 0, width, height)
  } else if (visual instanceof HTMLVideoElement || visual?.naturalWidth) {
    ctx.drawImage(visual, 0, 0, width, height)
  } else if (slide === 'video' || slide === 'gallery' || slide === 'image' || slide === 'gif') {
    ctx.font = '500 37px Arial'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#cdd8f9'
    ctx.fillText(slide === 'video' ? 'VINHETA DA CERIMÔNIA' : 'GALERIA DA CERIMÔNIA', width / 2, height / 2)
  } else {
    for (const side of [-1, 1]) {
      for (let index = 0; index < 12; index++) {
        ctx.beginPath()
        ctx.ellipse(width / 2 + side * (480 + index * 11), height * 0.55, 255 + index * 10, 425,
          side * 0.32, 0, Math.PI * 2)
        ctx.strokeStyle = index % 3 ? 'rgba(94,145,246,.17)' : 'rgba(245,181,98,.28)'
        ctx.lineWidth = index % 3 ? 1 : 2
        ctx.stroke()
      }
    }
    ctx.strokeStyle = '#9f754f'
    ctx.lineWidth = 1.5
    ctx.strokeRect(35, 31, width - 70, height - 62)
    ctx.textAlign = 'center'
    if (slide === 'logo') {
      if (logo.naturalWidth) {
        ctx.filter = 'saturate(0.7) sepia(0.23)'
        ctx.drawImage(logo, width / 2 - 329, 73, 658, 220)
        ctx.filter = 'none'
        ctx.fillStyle = '#e6be94'
        ctx.font = '500 26px Arial'
        ctx.fillText('2 0 2 6', width / 2, 310)
      }
      else {
        ctx.font = 'bold 67px Georgia'
        ctx.fillStyle = '#ffd58f'
        ctx.fillText('RESENHA AWARDS', width / 2, 202)
      }
      ctx.fillStyle = '#d9d1e6'
      ctx.font = '500 23px Arial'
      ctx.fillText('C E R I M Ô N I A   V I R T U A L', width / 2, 361)
    } else {
      const copy = slide === 'youtube' ? { eyebrow: 'TRANSMISSÃO OFICIAL', title: 'YouTube ao vivo', subtitle: 'Use Assistir no telão para enquadrar o palco' }
        : slide === 'text' && custom ? { ...stageMedia.text, ...custom } : stageMedia[slide]
      ctx.fillStyle = '#ecc598'
      ctx.font = '600 24px Arial'
      ctx.fillText(copy.eyebrow, width / 2, 112)
      ctx.font = 'bold 70px Georgia'
      ctx.fillStyle = '#ffe3b4'
      ctx.fillText(copy.title, width / 2, 228, width - 135)
      ctx.font = '400 26px Arial'
      ctx.fillStyle = '#c8cbe8'
      ctx.fillText(copy.subtitle, width / 2, 296, width - 145)
    }
  }
  ctx.fillStyle = 'rgba(1,5,16,.14)'
  for (let y = 0; y < height; y += 3) ctx.fillRect(0, y, width, 1)
}
