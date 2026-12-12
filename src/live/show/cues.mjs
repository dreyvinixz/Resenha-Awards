import { ceremonyCueIds } from '../ceremony/catalog.mjs'
import { cueLooks } from './panorama-catalog.mjs'

/**
 * @typedef {object} ShowCue
 * @property {string} id
 * @property {string} name
 * @property {keyof typeof import('./catalog.mjs').screenItems} screen
 * @property {typeof import('../multiplayer/rules.mjs').lightingKeys[number]} light
 * @property {number} intensity
 * @property {number} speed
 * @property {keyof typeof import('./catalog.mjs').shots} camera
 * @property {Partial<Record<typeof import('./catalog.mjs').channels[number], keyof typeof import('./catalog.mjs').assets>>} tracks
 * @property {{title:string, subtitle:string}} [copy]
 * @property {string} [youtubeId]
 * @property {keyof typeof import('./panorama-catalog.mjs').stageLooks} [panorama]
 * @property {keyof typeof import('./catalog.mjs').specialEffects} [effect]
 * @property {number} [duration]
 * @property {'cut' | 'dissolve'} transition
 * @property {number} transitionMs
 */

/** @type {ShowCue[]} */
export const showCues = [
  { id: 'reception', name: 'Recepção', screen: 'logo', light: 'reception', intensity: 1, speed: 1, camera: 'overview', tracks: { ambience: 'roomtone' }, duration: 7000, transition: 'dissolve', transitionMs: 650 },
  { id: 'opening', name: 'Abertura', screen: 'video', light: 'music', intensity: 1.1, speed: 1, camera: 'sweep', tracks: { video: 'clip', music: 'theme' }, duration: 12000, transition: 'dissolve', transitionMs: 800 },
  { id: 'presenters', name: 'Apresentadores', screen: 'presenters', light: 'presentation', intensity: 1, speed: 0.75, camera: 'presenters', tracks: {}, effect: 'highlight', duration: 9000, transition: 'dissolve', transitionMs: 900 },
  { id: 'category', name: 'Introdução da categoria', screen: 'category', light: 'presentation', intensity: 0.92, speed: 0.8, camera: 'stage', tracks: {}, duration: 8500, transition: 'dissolve', transitionMs: 650 },
  { id: 'finalists', name: 'Exibição dos finalistas', screen: 'finalists', light: 'nominees', intensity: 1, speed: 1.1, camera: 'stage', tracks: { music: 'theme' }, duration: 9000, transition: 'dissolve', transitionMs: 750 },
  { id: 'suspense', name: 'Suspense', screen: 'text', light: 'suspense', intensity: 0.85, speed: 0.72, camera: 'stage', tracks: { ambience: 'roomtone' }, effect: 'smoke', duration: 9000, transition: 'dissolve', transitionMs: 1050 },
  { id: 'reveal', name: 'Revelação demonstrativa', screen: 'winner', light: 'winner', intensity: 1.12, speed: 1, camera: 'stage', tracks: {}, effect: 'gold', duration: 6500, transition: 'dissolve', transitionMs: 550 },
  { id: 'applause', name: 'Aplausos', screen: 'winner', light: 'winner', intensity: 1.1, speed: 1, camera: 'audience', tracks: {}, effect: 'confetti', duration: 6500, transition: 'dissolve', transitionMs: 650 },
  { id: 'break', name: 'Intervalo', screen: 'waiting', light: 'reception', intensity: 0.65, speed: 0.55, camera: 'overview', tracks: { ambience: 'roomtone' }, duration: 9000, transition: 'dissolve', transitionMs: 900 },
  { id: 'close', name: 'Encerramento', screen: 'closing', light: 'presentation', intensity: 0.75, speed: 0.65, camera: 'overview', tracks: { music: 'theme' }, transition: 'dissolve', transitionMs: 1000 },
]

export const cueMap = new Map(showCues.map(cue => [cue.id, cue]))

/** @param {typeof import('../ceremony/catalog.mjs').phases[number]} phase
 * @returns {Omit<ShowCue, 'id' | 'name' | 'duration'> | undefined} */
export function ceremonyDraft(phase) {
  const base = cueMap.get(ceremonyCueIds[phase])
  if (!base) return undefined
  const { id, name, duration, ...draft } = base
  return {
    ...draft,
    tracks: phase === 'opening' ? { video: 'silent' } : {},
    panorama: cueLooks[id],
    camera: phase === 'trophy' || phase === 'speech' ? 'award' : phase === 'entrance' ? 'stage' : base.camera,
    effect: phase === 'reveal' ? 'confetti' : base.effect,
  }
}
