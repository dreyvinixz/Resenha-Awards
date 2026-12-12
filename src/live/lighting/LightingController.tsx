import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { useStore } from 'zustand'
import { Color, LineBasicMaterial, MeshBasicMaterial, type DirectionalLight, type Group, type HemisphereLight, type PointLight, type PointsMaterial, type SpotLight } from 'three'
import { Auditorium } from '../Auditorium'
import { qualities } from '../configuration'
import { series } from '../geometry'
import { Stage } from '../Stage'
import { liveStore } from '../state'
import { roomTime } from '../multiplayer/connection'
import { effectWeight } from '../show/effects'
import { cyclePhaseMs, sampleStageCycle } from '../show/stage-cycle.mjs'
import { showStore } from '../show/showState'
import { damp, silentBands, type AudioBands } from './AudioAnalysis'
import { lightingAudio } from './AudioAnalyzer'
import { makeHalo, makeLightGeometry } from './LightBeam'
import { lightingPresets } from './LightingPresets'
import { lightingMotionTime, type LightingCue } from './LightingState'
import { cueBlend, mix, sampleLightingCue, unit, type LightingMoment } from './LightingTimeline'
import { fixtures, MovingHead } from './MovingHead'
import { createRoomWash } from './RoomWash'

const colorKeys = ['left', 'right', 'key', 'ambient', 'trim'] as const
const audioKeys = ['bass', 'mid', 'treble', 'energy', 'beat'] as const
const channels = ['ambient', 'audience', 'key', 'side', 'atmosphere', 'width', 'lens', 'pool', 'stair', 'architecture', 'ripple', 'spark'] as const

function frameBuffer() {
  return {
    colors: { left: new Color(), right: new Color(), key: new Color(), ambient: new Color(), trim: new Color() },
    aim: series(3).map(() => ({ x: 0, z: 0 })),
    ambient: 0, audience: 0, key: 0, side: 0, atmosphere: 0, width: 1, lens: 0, pool: 0,
    stair: 0, architecture: 0, ripple: 0, spark: 0,
  }
}

export type LightingFrame = ReturnType<typeof frameBuffer>

function mixFrame(out: LightingFrame, from: LightingFrame, to: LightingFrame, amount: number) {
  for (const key of colorKeys) out.colors[key].lerpColors(from.colors[key], to.colors[key], amount)
  for (const key of channels) out[key] = mix(from[key], to[key], amount)
  out.aim.forEach((aim, i) => {
    aim.x = mix(from.aim[i].x, to.aim[i].x, amount)
    aim.z = mix(from.aim[i].z, to.aim[i].z, amount)
  })
}

function paintLook(out: LightingFrame, moment: LightingMoment, phase: number, movement: number,
  intensity: number, atmosphere: number, sensitivity: number, audio: Readonly<AudioBands>) {
  const { look, preset, gain, expansion } = moment
  const musical = preset === 'music' ? audio : silentBands
  const music = {
    bass: unit(musical.bass * sensitivity),
    mid: unit(musical.mid * sensitivity),
    treble: unit(musical.treble * sensitivity),
    energy: unit(musical.energy * sensitivity),
    beat: unit(musical.beat * sensitivity),
  }
  const wave = phase * look.rate
  const strength = intensity * gain
  const bass = music.bass * 0.27 + music.beat * 0.16
  for (const key of colorKeys) out.colors[key].setHex(look.palette[key])
  out.ambient = Math.max(0.17, look.ambient * intensity)
  out.audience = look.audience * intensity
  out.key = look.key * strength * (1 + bass)
  out.side = look.side * strength * (1 + music.mid * 0.12)
  out.atmosphere = Math.min(0.31, look.beam * strength * atmosphere * (0.21 + music.energy * 0.06))
  out.pool = Math.min(0.20, look.beam * strength * atmosphere * 0.105)
  out.lens = Math.min(1.42, look.beam * strength * (1 + music.treble * 0.12))
  out.width = look.width * mix(0.52, 1, expansion)
  out.stair = look.stair * strength * (1 + bass * 0.58)
  out.architecture = look.architecture * strength * (1 + music.mid * 0.22)
  out.ripple = wave * 2.15
  out.spark = movement * Math.min(0.2, look.beam * (0.08 + music.treble * 0.12))
  out.aim.forEach((aim, index) => {
    const [x, z] = look.aim[index]
    const arc = Math.sin(wave - index * 0.60)
    const forward = (1 - Math.cos(wave + index * 0.34)) / 2
    const pan = look.sweep * arc * (1 + music.mid * 0.34)
    aim.x = Math.max(0.16, Math.min(11.9, x * mix(0.37, 1, expansion) + pan * movement))
    aim.z = z - 2.8 * (1 - expansion) + look.depth * forward * movement
  })
}

function createAccentMaterials() {
  const basic = (hex: number) => new MeshBasicMaterial({ color: hex })
  const line = (hex: number) => new LineBasicMaterial({ color: hex })
  return {
    stairs: series(5).map(i => ({ line: line(i === 4 ? 0xfac489 : 0x6da5ff), lip: basic(i === 4 ? 0xf4bc7f : 0x437cde) })),
    arches: [[basic(0x4581cb), basic(0x406caa)], [basic(0x9673c9), basic(0x8045a8)]],
    portals: [basic(0x83bafb), basic(0xc59cfa)],
    portalDetail: series(2).map(side => [basic(0xedb884), basic(0x7ba5f9), basic(side === 0 ? 0x4c85ce : 0xa77fd7)]),
    floorTrim: [basic(0xb08867), basic(0x655b73)],
    rings: [basic(0x644b62), basic(0xb8713c), basic(0x644b62)],
    screenTrim: [basic(0xe2a365), basic(0x9b8ec6)],
    aisle: series(6).map(() => basic(0x5686cd)),
    ceiling: series(6).map(() => basic(0x397ccf)),
    wall: series(4).map(() => basic(0x425993)),
    wash: [createRoomWash(false), createRoomWash(true)],
  }
}

export type LightingAccents = ReturnType<typeof createAccentMaterials>

function updateAccents(accents: LightingAccents, frame: LightingFrame, base: Color) {
  const tint = (material: MeshBasicMaterial | LineBasicMaterial, hex: number, color: Color, mixAmount: number, brightness: number) => {
    material.color.copy(base.setHex(hex)).lerp(color, mixAmount).multiplyScalar(brightness)
  }
  const { colors, spark, ripple } = frame
  accents.stairs.forEach(({ line, lip }, i) => {
    const gold = i === accents.stairs.length - 1
    const wave = 1 + spark * 2.3 * Math.sin(ripple - i * .9)
    const brightness = Math.max(.10, frame.stair * wave)
    const palette = gold ? colors.key : colors.trim
    tint(line, 0xe5d9d4, palette, .94, brightness)
    tint(lip, 0xcab7aa, palette, .94, brightness * .86)
  })
  accents.arches.forEach((rails, side) => {
    const color = side === 0 ? colors.left : colors.right
    const brightness = frame.architecture * (1 + spark * Math.sin(ripple + 0.8))
    rails.forEach((material, i) => {
      const offset = 1 + spark * Math.cos(ripple - i * 1.1)
      tint(material, (side === 0 ? [0x4581cb, 0x406caa] : [0x9673c9, 0x8045a8])[i], color, 0.47, brightness * offset)
    })
    tint(accents.portals[side], side === 0 ? 0x83bafb : 0xc59cfa, color, 0.46, frame.architecture)
    const [lamp, jewel, threshold] = accents.portalDetail[side]
    tint(lamp, 0xedb884, colors.key, 0.42, frame.architecture * (1 + spark))
    tint(jewel, 0x7ba5f9, color, 0.42, frame.architecture * (1 + spark * 0.57))
    tint(threshold, side === 0 ? 0x4c85ce : 0xa77fd7, color, 0.42, frame.architecture)
  })
  tint(accents.floorTrim[0], 0xb08867, colors.key, 0.31, frame.architecture)
  tint(accents.floorTrim[1], 0x655b73, colors.right, 0.21, frame.architecture)
  accents.rings.forEach((material, i) =>
    tint(material, i === 1 ? 0xb8713c : 0x644b62, colors.key, i === 1 ? 0.40 : 0.23, frame.architecture * (1 + spark * 0.5)))
  tint(accents.screenTrim[0], 0xe2a365, colors.key, 0.42, frame.architecture)
  tint(accents.screenTrim[1], 0x9b8ec6, colors.right, 0.30, frame.architecture)
  for (let index = 0; index < accents.aisle.length; index++) {
    const side = index < 3 ? colors.left : colors.right
    const depth = index % 3
    const phase = ripple - depth * 1.65 + (index < 3 ? 0 : .48)
    const wave = Math.sin(phase) * spark
    const aisle = accents.aisle[index]
    aisle.color.copy(colors.trim).lerp(side, .36 + wave)
      .multiplyScalar(Math.max(.16, frame.architecture * (.60 + 1.3 * wave)))
    const ceiling = accents.ceiling[index]
    ceiling.color.copy(side).lerp(colors.key, .40 + wave * 1.35)
      .multiplyScalar(frame.architecture * (.72 + 1.45 * wave))
  }
  for (let side = 0; side < 2; side++) {
    const palette = side === 0 ? colors.left : colors.right
    accents.wall[side * 2].color.copy(colors.trim).lerp(palette, .48)
      .multiplyScalar(Math.max(.16, frame.architecture * .48))
    accents.wall[side * 2 + 1].color.copy(palette).lerp(colors.key, .16)
      .multiplyScalar(frame.architecture * (.44 + spark * Math.cos(ripple + side * 1.65)))
  }
  accents.wash.forEach(({ uniforms }, index) => {
    uniforms.left.value.copy(colors.left).lerp(colors.trim, index ? .12 : .50)
    uniforms.right.value.copy(colors.right).lerp(colors.trim, index ? .12 : .50)
    uniforms.level.value = frame.architecture * (index ? .17 : .105)
    uniforms.phase.value = ripple
    uniforms.motion.value = Math.min(1, spark * 6)
  })
}

function Dust({ count, frame }: { count: number; frame: LightingFrame }) {
  const points = useRef<Group>(null)
  const material = useRef<PointsMaterial>(null!)
  const positions = useMemo(() => new Float32Array(series(count).flatMap(index => [
    Math.sin(index * 13.21) * 12, 1.7 + ((index * 53) % 101) / 14, -13.3 + ((index * 41) % 109) / 10,
  ])), [count])
  useFrame((_, delta) => {
    if (points.current) {
      points.current.visible = frame.atmosphere > 0.004
      points.current.rotation.y += Math.min(delta, 0.05) * frame.spark * 0.21
    }
    material.current.opacity = Math.min(0.48, frame.atmosphere * 1.95)
  }, -2)
  return <group ref={points}>
    <points>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial ref={material} color="#ffd7b1" size={0.028} transparent opacity={0} depthWrite={false} />
    </points>
  </group>
}

function makeRuntime() {
  return {
    current: frameBuffer(), origin: frameBuffer(), target: frameBuffer(), backToPresentation: frameBuffer(), cue: null as LightingCue | null,
    moment: { look: lightingPresets.reception, preset: 'reception', gain: 1, expansion: 1, returnBlend: 0 } as LightingMoment,
    base: new Color(), audio: { ...silentBands }, movement: 1, intensity: 1, atmosphere: 1, sensitivity: 1,
  }
}

export function LightingController() {
  const quality = useStore(liveStore, state => state.show.quality)
  const effects = useStore(liveStore, state => state.show.effects)
  const setup = qualities[quality]
  const hardware = useMemo(makeLightGeometry, [])
  const halo = useMemo(makeHalo, [])
  const accents = useMemo(createAccentMaterials, [])
  const runtime = useMemo(makeRuntime, [])
  const prefersReduced = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const ambient = useRef<HemisphereLight>(null!)
  const fill = useRef<DirectionalLight>(null!)
  const main = useRef<SpotLight>(null!)
  const left = useRef<PointLight>(null!)
  const right = useRef<PointLight>(null!)
  const audience = useRef<PointLight>(null!)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const changed = () => { prefersReduced.current = media.matches }
    media.addEventListener('change', changed)
    return () => media.removeEventListener('change', changed)
  }, [])
  useEffect(() => () => {
    Object.values(hardware).forEach(asset => asset.dispose())
    halo.dispose()
    accents.stairs.forEach(({ line, lip }) => { line.dispose(); lip.dispose() })
    const materials = [...accents.arches.flat(), ...accents.portals, ...accents.portalDetail.flat(), ...accents.floorTrim,
      ...accents.rings, ...accents.screenTrim, ...accents.wall, ...accents.aisle, ...accents.ceiling, ...accents.wash]
    materials.forEach(material => material.dispose())
  }, [hardware, halo, accents])

  useFrame((_, delta) => {
    const now = roomTime()
    const lighting = liveStore.getState().show.lighting
    const { cue, previous, settings } = lighting
    const r = runtime
    const dt = Math.min(delta, 0.1)
    const reduced = settings.motion === 'reduced' || (settings.motion === 'system' && prefersReduced.current)
    const movement = reduced ? 0 : 1
    r.movement = r.cue ? damp(r.movement, movement, 4.2, dt) : movement
    r.intensity = damp(r.intensity, settings.intensity, 6, dt)
    r.atmosphere = damp(r.atmosphere, settings.atmosphere, 5, dt)
    r.sensitivity = damp(r.sensitivity, settings.sensitivity, 6, dt)
    const program = showStore.getState().program
    const cycleTime = Math.max(program?.lightCycle?.at ?? 0, program?.ceremony?.pausedAt ?? now)
    const cycle = program?.lightCycle ? sampleStageCycle(program.lightCycle.at, cycleTime) : null
    const phase = lightingMotionTime(lighting, cycle ? cycleTime : now)
    const bands = lightingAudio.sample(performance.now())
    const signal = settings.reactive ? bands : silentBands
    for (const key of audioKeys) r.audio[key] = damp(r.audio[key], signal[key], 5.5, dt)
    const evaluate = (shot: LightingCue, frame: LightingFrame) => {
      const moment = sampleLightingCue(shot, cycle ? cycleTime : now, r.moment)
      paintLook(frame, moment, phase, r.movement, r.intensity, r.atmosphere, r.sensitivity, r.audio)
      if (!cycle && moment.returnBlend > 0) {
        const amount = moment.returnBlend
        sampleLightingCue({ preset: 'presentation', startedAt: shot.startedAt }, now, moment)
        paintLook(r.backToPresentation, moment, phase, r.movement, r.intensity, r.atmosphere, r.sensitivity, r.audio)
        mixFrame(frame, frame, r.backToPresentation, amount)
      }
    }
    if (cycle?.previous) {
      evaluate({ preset: cycle.current.preset, startedAt: cycle.startedAt }, r.target)
      if (cycle.blend < 1) {
        evaluate({ preset: cycle.previous.preset, startedAt: cycle.startedAt - cyclePhaseMs }, r.origin)
        mixFrame(r.current, r.origin, r.target, cycle.blend)
      } else mixFrame(r.current, r.target, r.target, 1)
    } else {
      const duration = program?.lightTransition.ms ?? 1850
      const startedAt = cycle?.startedAt ?? cue.startedAt
      const elapsed = (cycle ? cycleTime : now) - startedAt
      const cross = duration ? cueBlend(elapsed * 1850 / duration) : 1
      evaluate(cycle ? { preset: cue.preset, startedAt } : cue, r.target)
      if (r.cue !== cue) {
        if (r.cue) mixFrame(r.origin, r.current, r.current, 1)
        else if (previous && cross < 1) evaluate(previous, r.origin)
        else mixFrame(r.origin, r.target, r.target, 1)
      }
      mixFrame(r.current, r.origin, r.target, cross)
    }
    r.cue = cue
    const frame = r.current
    const dark = effectWeight(program, 'blackout', now)
    const gold = effectWeight(program, 'gold', now)
    const emphasis = effectWeight(program, 'highlight', now)
    if (gold || dark) {
      if (gold) {
        r.base.set('#ffcc84')
        frame.colors.key.lerp(r.base, gold * 0.85)
        frame.colors.left.lerp(r.base, gold * 0.72)
        frame.colors.right.lerp(r.base, gold * 0.72)
        frame.colors.trim.lerp(r.base, gold * 0.78)
      }
      frame.ambient = Math.max(0.22, frame.ambient * (1 - dark * 0.87))
      frame.audience *= 1 - dark * 0.95
      frame.side *= 1 - dark
      frame.atmosphere *= 1 - dark
      frame.architecture *= 1 - dark
      frame.stair *= 1 - dark * 0.84
    }
    frame.key *= (1 - dark) * (1 + emphasis * 0.34 + gold * 0.21)
    ambient.current.color.copy(frame.colors.ambient)
    ambient.current.intensity = frame.ambient
    fill.current.color.copy(frame.colors.ambient)
    fill.current.intensity = 0.62 * frame.audience
    main.current.color.copy(frame.colors.key)
    main.current.intensity = frame.key * 148
    left.current.color.copy(frame.colors.left)
    left.current.intensity = frame.side * 110
    right.current.color.copy(frame.colors.right)
    right.current.intensity = frame.side * 104
    audience.current.color.copy(frame.colors.left)
    audience.current.intensity = frame.audience * 88
    updateAccents(accents, frame, r.base)
  }, -4)

  return <>
    <Auditorium lighting={accents} />
    <Stage lighting={accents} />
    <hemisphereLight ref={ambient} args={['#b5bbf2', '#252335', 1.93]} />
    <directionalLight ref={fill} position={[2, 6, 11]} />
    <spotLight ref={main} key={setup.shadowMap} position={[0, 8.95, -4.6]} distance={24} angle={0.84} penumbra={0.74}
      castShadow={setup.shadowMap > 0} shadow-mapSize={[setup.shadowMap || 512, setup.shadowMap || 512]}
      shadow-autoUpdate={false} shadow-needsUpdate shadow-bias={-0.00028} shadow-normalBias={0.025} />
    <pointLight ref={left} position={[-9, 4.8, -10]} distance={19} />
    <pointLight ref={right} position={[9, 4.8, -10]} distance={19} />
    <pointLight ref={audience} position={[0, 6, 6]} distance={23} />
    {fixtures.map((_, index) => <MovingHead key={index} index={index} frame={runtime.current}
      geometry={hardware} halo={halo} effects={effects && setup.beams} />)}
    {effects && setup.particles > 0 && <Dust key={setup.particles} count={setup.particles} frame={runtime.current} />}
  </>
}
