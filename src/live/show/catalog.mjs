export const channels = /** @type {const} */ (['video', 'music', 'sfx', 'ambience'])
export const shots = /** @type {const} */ ({
  overview: 'Geral do auditório', stage: 'Frontal do palco', screen: 'Close do telão',
  presenters: 'Apresentadores', audience: 'Plateia', sweep: 'Travelling', dolly: 'Travelling frontal', award: 'Entrega do troféu',
})
export const specialEffects = /** @type {const} */ ({
  confetti: 'Confetes', applause: 'Aplausos', smoke: 'Fumaça', blackout: 'Blackout',
  gold: 'Revelação dourada', highlight: 'Destaque do palco',
})
export const screenItems = /** @type {const} */ ({
  logo: 'Logotipo', opening: 'Abertura', category: 'Categoria', gallery: 'Galeria de slides',
  youtube: 'Vídeo ou live do YouTube', video: 'Vídeo sincronizado', text: 'Texto de apresentação', image: 'Imagem da cerimônia',
  gif: 'Vinheta animada (GIF)', waiting: 'Tela de espera', presenters: 'Apresentadores',
  finalists: 'Finalistas demonstrativos', winner: 'Vencedor demonstrativo', closing: 'Encerramento',
})
export const assets = /** @type {const} */ ({
  clip: { channel: 'video', title: 'Vinheta audiovisual', src: '/assets/live/show-vinheta.webm', duration: 12 },
  silent: { channel: 'video', title: 'Vinheta sem áudio', src: '/assets/live/vinheta.webm', duration: 4 },
  sherex: { channel: 'video', title: 'Quem é o Sherex?', src: '/assets/live/ceremony/clips/sherex.mp4', duration: 52.66 },
  endgame: { channel: 'video', title: 'Endgame Final Scene', src: '/assets/live/ceremony/clips/endgame.mp4', duration: 42.86 },
  artificialProductions: { channel: 'video', title: 'Epstein vs Diddy · Artificial Productions', src: '/assets/live/ceremony/clips/artificial-productions.mp4', duration: 161.75 },
  bobEsponja: { channel: 'video', title: 'Bob Esponja: Eu estou pro~', src: '/assets/live/ceremony/clips/bob-esponja.mp4', duration: 17.97 },
  theme: { channel: 'music', title: 'Trilha da cerimônia', src: '/assets/live/lighting-demo.webm', duration: 18.46 },
  applause: { channel: 'sfx', title: 'Aplausos de plateia', src: '/assets/live/ceremony/audio/aplausos.wav', duration: 7 },
  ceremonyOpening: { channel: 'music', title: 'Ensaio · abertura', src: '/assets/live/ceremony/audio/abertura.wav?v=uprising-30', duration: 30 },
  ceremonyNominees: { channel: 'music', title: 'Ensaio · finalistas', src: '/assets/live/ceremony/audio/finalistas.wav', duration: 16 },
  ceremonySuspense: { channel: 'music', title: 'Ensaio · suspense', src: '/assets/live/ceremony/audio/suspense.wav', duration: 8 },
  ceremonyReveal: { channel: 'music', title: 'Ensaio · revelação', src: '/assets/live/ceremony/audio/revelacao.wav', duration: 6 },
  ceremonyClosing: { channel: 'music', title: 'Ensaio · encerramento', src: '/assets/live/ceremony/audio/encerramento.wav', duration: 20 },
  ceremonyRoom: { channel: 'ambience', title: 'Ensaio · ambiente', src: '/assets/live/ceremony/audio/ambiente.wav', duration: 24 },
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
export const effectDurations = { confetti: 6500, applause: 3400, smoke: 4500, blackout: 3200, gold: 6200, highlight: 5500 }
