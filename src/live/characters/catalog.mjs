// Catalog IDs may cross the network. Account bindings stay in the server environment.
export const clips = /** @type {const} */ ({
  Idle: 2400, Walk: 760, Turn: 360, SitDown: 620, SeatedIdle: 2600, StandUp: 880,
  Clap: 2200, Wave: 1700, Speaking: 2800, Celebrate: 2000,
  SeatedClap: 2200, SeatedWave: 1700, SeatedCelebrate: 2000,
  TrophyOffer: 950, TrophyReceive: 950, Photo: 2100,
})
export const reactions = /** @type {const} */ ({
  clap: { label: 'Aplaudir', standing: 'Clap', seated: 'SeatedClap', duration: clips.Clap },
  wave: { label: 'Acenar', standing: 'Wave', seated: 'SeatedWave', duration: clips.Wave },
  celebrate: { label: 'Comemorar', standing: 'Celebrate', seated: 'SeatedCelebrate', duration: clips.Celebrate },
})
export const reactionCooldown = 2900
export const defaultCharacter = 'visitor'
export const audienceAvatars = /** @type {const} */ (['digo', 'thigas', 'jota'])
export const seatedHip = 0.51
export const presenterAvatars = /** @type {const} */ (['presenter1', 'presenter2'])
export const isPresenterAvatar = key => presenterAvatars.some(id => id === key)

const rig = Object.freeze({ root: 'Hips', head: 'Head', rightHand: 'Hand_R', leftHand: 'Hand_L', grip: 'Grip_R' })
/**
 * @typedef {{
 *   id: string, name: string, model: string, portrait: string, scale: number, height: number,
 *   materials: {accent: string, vertexColors: boolean}, rig: typeof rig, clips: typeof clips,
 *   seated: {hip: number, eye: number, offsetZ: number}, origin: [number, number, number],
 *   collider: {radius: number, height: number},
 *   lod: {model: string, medium: number, high: number, far: number, farInterval: number}
 * }} CharacterDefinition
 */
/** @param {string} id @param {string} name @param {string} accent @returns {Readonly<CharacterDefinition>} */
function definition(id, name, accent) {
  const prefix = '/assets/live/characters/' + id
  return Object.freeze({
    id, name, model: prefix + '.glb', portrait: prefix + '.webp', scale: 1, height: 1.79,
    materials: { accent, vertexColors: true }, rig, clips,
    seated: { hip: seatedHip, eye: 1.23, offsetZ: 0 }, origin: [0, 0, 0],
    collider: { radius: 0.34, height: 1.79 },
    lod: { model: prefix + '-lod.glb', medium: 14, high: 21, far: 24, farInterval: 1 / 15 },
  })
}
export const characters = Object.freeze({
  visitor: definition('visitor', 'Visitante', '#49a5dd'),
  digo: definition('digo', 'Digo · piloto', '#d0a54a'),
  thigas: definition('thigas', 'Thigas · piloto', '#b42c3f'),
  jota: definition('jota', 'Jota · piloto', '#2964d7'),
  presenter1: definition('presenter1', 'Apresentador 1', '#e9ba66'),
  presenter2: definition('presenter2', 'Apresentador 2', '#51b9cc'),
})
export const isCharacter = key => typeof key === 'string' && Object.hasOwn(characters, key)
