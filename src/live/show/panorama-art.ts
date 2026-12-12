import type { StageLook } from './model'

const palettes: Record<StageLook, readonly [string, string, string, string]> = {
  bronze: ['#110b18', '#572e29', '#b57b46', '#edc497'],
  prism: ['#110a26', '#482583', '#82d8ff', '#ff89ae'],
  pearl: ['#170e1b', '#563747', '#c5a3ba', '#ffc58c'],
  cobalt: ['#030b24', '#07358f', '#197ff2', '#66e6ef'],
  indigo: ['#040619', '#101943', '#36528f', '#7580e9'],
  gold: ['#1c0d05', '#8f3d14', '#e18a2b', '#ffdd8f'],
  ember: ['#1c0715', '#5f1d39', '#f16c50', '#ffc17a'],
}

// All surfaces reference the same normalized panorama coordinates.
export function paintPanorama(ctx: CanvasRenderingContext2D, look: StageLook, seconds: number) {
  const [dark, base, stroke, light] = palettes[look]
  const { width, height } = ctx.canvas
  ctx.save()
  ctx.setTransform(width, 0, 0, height, 0, 0)
  const gradient = ctx.createLinearGradient(0, 1, 1, 0)
  gradient.addColorStop(0, dark)
  gradient.addColorStop(.38, base)
  gradient.addColorStop(.67, dark)
  gradient.addColorStop(1, base)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 1, 1)

  if (look === 'prism' || look === 'pearl' || look === 'ember') {
    for (let band = -3; band < 8; band++) {
      const offset = band * .105
      const bend = Math.sin(seconds * .42 + band * .58) * .17
      const ink = ctx.createLinearGradient(0, 0, 1, 1)
      ink.addColorStop(0, dark)
      ink.addColorStop(.31, band % 2 ? light : stroke)
      ink.addColorStop(.6, band % 2 ? stroke : light)
      ink.addColorStop(1, dark)
      ctx.beginPath()
      ctx.moveTo(-.05, offset + .74)
      ctx.bezierCurveTo(.24, offset - .52 + bend, .68, offset + .94 - bend, 1.05, offset + .05)
      ctx.globalAlpha = look === 'prism' ? .82 : .58
      ctx.strokeStyle = ink
      ctx.lineWidth = .052
      ctx.stroke()
      ctx.globalAlpha = .7
      ctx.lineWidth = .005
      ctx.stroke()
    }
  } else if (look === 'gold') {
    const pulse = .54 + .35 * Math.sin(seconds * .45)
    for (let beam = -14; beam <= 14; beam++) {
      const end = .5 + beam * .054
      ctx.globalAlpha = (beam % 3 === 0 ? .48 : .24) * pulse
      ctx.fillStyle = beam % 3 === 0 ? light : stroke
      ctx.beginPath()
      ctx.moveTo(.5 - beam * .006, 1.03)
      ctx.lineTo(end, -.04)
      ctx.lineTo(end + (beam % 2 ? .027 : .008), -.04)
      ctx.closePath()
      ctx.fill()
    }
  } else if (look === 'indigo') {
    for (let line = -1; line < 8; line++) {
      const baseline = line * .18
      ctx.beginPath()
      for (let i = 0; i <= 14; i++) {
        const x = i / 14
        const y = baseline + Math.sin(i * 1.8 + line * 1.4 + seconds * .22) * .12
        if (i) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      }
      ctx.strokeStyle = stroke
      ctx.globalAlpha = .34
      ctx.lineWidth = .027
      ctx.stroke()
      ctx.strokeStyle = light
      ctx.globalAlpha = .33
      ctx.lineWidth = .004
      ctx.stroke()
    }
  } else {
    for (let panel = -3; panel < 22; panel++) {
      const width = look === 'bronze' ? .046 : .078
      const x = (panel * .063 + (seconds * .011) % .063)
      const lean = look === 'bronze' ? .035 : .24
      ctx.globalAlpha = panel % 3 === 0 ? .43 : .21
      ctx.fillStyle = panel % 2 ? stroke : light
      ctx.beginPath()
      ctx.moveTo(x + lean, 0)
      ctx.lineTo(x + lean + width, 0)
      ctx.lineTo(x + width, 1)
      ctx.lineTo(x, 1)
      ctx.closePath()
      ctx.fill()
    }
  }
  ctx.restore()
}
