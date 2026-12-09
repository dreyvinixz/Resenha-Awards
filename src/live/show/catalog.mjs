export const channels = /** @type {const} */ (['video', 'music', 'sfx', 'ambience'])
export const shots = /** @type {const} */ ({
  overview: 'Geral do auditório', stage: 'Frontal do palco', screen: 'Close do telão',
  presenters: 'Apresentadores', audience: 'Plateia', sweep: 'Travelling', dolly: 'Travelling frontal',
})
export const specialEffects = /** @type {const} */ ({
  confetti: 'Confetes', applause: 'Aplausos', smoke: 'Fumaça', blackout: 'Blackout',
  gold: 'Revelação dourada', highlight: 'Destaque do palco',
})
export const screenItems = /** @type {const} */ ({
  logo: 'Logotipo', opening: 'Abertura', category: 'Categoria', gallery: 'Galeria de slides',
  video: 'Vídeo sincronizado', text: 'Texto de apresentação', image: 'Imagem da cerimônia',
  gif: 'Vinheta animada (GIF)', waiting: 'Tela de espera', presenters: 'Apresentadores',
  finalists: 'Finalistas demonstrativos', winner: 'Vencedor demonstrativo', closing: 'Encerramento',
})
export const assets = /** @type {const} */ ({
  clip: { channel: 'video', title: 'Vinheta audiovisual', src: '/assets/live/show-vinheta.webm', duration: 12 },
  silent: { channel: 'video', title: 'Vinheta sem áudio', src: '/assets/live/vinheta.webm', duration: 4 },
  theme: { channel: 'music', title: 'Trilha da cerimônia', src: '/assets/live/lighting-demo.webm', duration: 18.46 },
  applause: { channel: 'sfx', title: 'Aplausos de demonstração', src: '/assets/live/show-aplausos.wav', duration: 3.4 },
  roomtone: { channel: 'ambience', title: 'Ambiente do auditório', src: '/assets/live/show-ambiente.wav', duration: 8 },
})
export const showVisuals = {
  gif: '/assets/live/show-vinheta.gif',
  gifStrip: '/assets/live/show-vinheta-strip.webp',
  images: ['/assets/live/noite-azul.webp', '/assets/live/noite-dourada.webp'],
}
export const marks = /** @type {const} */ ([
  { name: 'Apresentação A', x: -6.2, z: -10.4 },
  { name: 'Apresentação B', x: 6.2, z: -10.4 },
])
export const nearMark = (x, z, radius = 1.2) => marks.some(mark => Math.hypot(x - mark.x, z - mark.z) < radius)
export const effectDurations = { confetti: 6500, applause: 3400, smoke: 8000, blackout: 3200, gold: 6200, highlight: 5500 }
