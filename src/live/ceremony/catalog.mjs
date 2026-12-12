import { finalCategories, gameArt, gifPreviews } from '../../finalBallot.js'
import { finalistPortrait, finalistMonogram } from '../../ballotData.js'

export const phases = /** @type {const} */ ([
  'reception', 'opening', 'entrance', 'category', 'nominees', 'suspense', 'reveal', 'invitation',
  'trophy', 'speech', 'return', 'intermission', 'closing',
])
export const phaseLabels = /** @type {const} */ ({
  reception: 'Recepção', opening: 'Abertura', entrance: 'Entrada dos apresentadores',
  category: 'Introdução da categoria', nominees: 'Apresentação dos finalistas', suspense: 'Suspense',
  reveal: 'Revelação do ensaio', invitation: 'Convocação do vencedor', trophy: 'Entrega do troféu',
  speech: 'Agradecimento', return: 'Retorno à plateia', intermission: 'Intervalo', closing: 'Encerramento',
})
export const ceremonyCueIds = {
  reception: 'reception', opening: 'opening', entrance: 'presenters', category: 'category', nominees: 'finalists',
  suspense: 'suspense', reveal: 'reveal', invitation: 'presenters', trophy: 'presenters',
  speech: 'presenters', return: 'category', intermission: 'break', closing: 'close',
}
const descriptions = {
  people: 'Os finalistas desta categoria do Resenha Awards 2026',
  jokes: 'As frases e momentos que fizeram a call rir',
  games: 'Os jogos que reuniram a gurizada neste ano',
  stories: 'As histórias que marcaram a resenha',
  media: 'As produções e reações que circularam pela comunidade',
  bots: 'Os bots indicados pela comunidade',
}
const stripFrames = { 2: 1, 3: 15, 4: 21, 5: 15 }
const palette = { people: '#dcae71', jokes: '#f2a871', games: '#6fc8e3', stories: '#c095ee', media: '#eca6c7', bots: '#82dbc8' }
export const awardCategories = finalCategories.map(({ name, kind, options }, index) => ({
  index, name, kind, description: descriptions[kind], accent: palette[kind], trophy: 'resenha-2026',
  presenterSlot: index % 2, sequence: phases.slice(3, 11),
  nominees: options.map((title, entry) => {
    const portrait = finalistPortrait(title)
    const art = portrait?.image ?? (gameArt[title] ? '/assets/votacao/games/' + gameArt[title] + '.webp' : null)
    const media = gifPreviews[title] ?? null
    return { entry, name: title, art, crop: portrait?.ceremonyCrop, media, initials: finalistMonogram(title),
      strip: media?.endsWith('.gif') ? '/assets/live/ceremony/gif-' + (entry + 1) + '.webp' : null,
      frameCount: stripFrames[entry + 1] ?? 1 }
  }),
}))

export const awardMarks = Object.freeze({
  stand: { x: -0.54, y: 1.05, z: -8.7 },
  host: { x: -0.62, y: 1.05, z: -7.85 },
  winner: { x: 0.62, y: 1.05, z: -7.85 },
})
export const nearAwardMark = (position, mark, radius) =>
  Boolean(position && position[1] >= .95 && Math.hypot(position[0] - mark.x, position[2] - mark.z) <= radius)
