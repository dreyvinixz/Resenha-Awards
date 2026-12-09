import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimationMixer, LoopOnce, LoopRepeat, type AnimationAction, type Object3D, type SkinnedMesh } from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { ActorAnimation, ClipId } from '../multiplayer/protocol'

export class CharacterAssets {
  private loader = new GLTFLoader()
  private loads = new Map<string, Promise<GLTF>>()
  load(url: string) {
    let promise = this.loads.get(url)
    if (!promise) {
      promise = this.loader.loadAsync(url)
      this.loads.set(url, promise)
    }
    return promise
  }

  dispose() {
    for (const promise of this.loads.values()) void promise.then(asset => {
      asset.scene.traverse(node => {
        const mesh = node as SkinnedMesh
        if (!mesh.isMesh) return
        mesh.geometry.dispose()
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const material of materials) material.dispose()
        mesh.skeleton?.dispose()
      })
    }, () => {})
    this.loads.clear()
  }
}

export function useCharacterModel(assets: CharacterAssets, url: string) {
  const [loaded, setLoaded] = useState<{ url: string; asset: GLTF | null }>()
  useEffect(() => {
    let current = true
    void assets.load(url).then(asset => { if (current) setLoaded({ url, asset }) },
      () => { if (current) setLoaded({ url, asset: null }) })
    return () => { current = false }
  }, [assets, url])
  return loaded?.url === url ? loaded.asset : undefined
}

interface Animator {
  root: Object3D
  set: (state: ActorAnimation, now: number, dt: number) => void
  dispose: () => void
}
export function useAnimator(asset: GLTF | null | undefined): Animator | null {
  const rig = useMemo(() => {
    if (!asset) return null
    const root = clone(asset.scene)
    const mixer = new AnimationMixer(root)
    const actions = new Map(asset.animations.map(clip => [clip.name, mixer.clipAction(clip)]))
    let active: { action: AnimationAction; clip: ClipId; at: number } | null = null
    let previous: AnimationAction | undefined
    let fade = 0
    const set: Animator['set'] = (state, now, elapsed) => {
      const action = actions.get(state.clip) ?? actions.get('Idle')
      if (!action) return
      const dt = Math.min(.25, elapsed)
      const oneShot = Boolean(state.until)
      if (active?.clip !== state.clip || active.at !== state.at) {
        previous?.stop()
        previous = active?.action !== action ? active?.action : undefined
        fade = previous ? .14 : 0
        action.reset().setEffectiveWeight(1).setLoop(oneShot ? LoopOnce : LoopRepeat, oneShot ? 1 : Infinity)
        action.clampWhenFinished = oneShot
        action.play()
        action.paused = true
        if (previous) action.crossFadeFrom(previous, fade, false)
        active = { action, clip: state.clip, at: state.at }
      }
      const duration = action.getClip().duration
      const time = Math.max(0, ((now - state.at) / 1000 + (state.phase ?? 0)) * state.speed)
      action.time = oneShot ? Math.min(time, duration) : time % duration
      mixer.update(dt)
      fade -= dt
      if (previous && fade <= 0) { previous.stop(); previous = undefined }
    }
    root.traverse(node => {
      const mesh = node as SkinnedMesh
      if (mesh.isSkinnedMesh) mesh.frustumCulled = false
    })
    return { root, set, dispose: () => {
      mixer.stopAllAction()
      mixer.uncacheRoot(root)
      root.traverse(node => (node as SkinnedMesh).skeleton?.dispose())
    } }
  }, [asset])
  useEffect(() => () => rig?.dispose(), [rig])
  return rig
}
