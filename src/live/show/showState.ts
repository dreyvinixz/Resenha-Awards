import { createStore } from 'zustand/vanilla'
import type { Channel, Program } from './model'

export interface MediaStatus { position: number; drift: number; ready: boolean; playing: boolean; blocked: boolean }
export const showStore = createStore(() => ({
  program: null as Program | null,
  pending: null as Program | null,
  preload: null as string | null,
  follow: false,
  cinematic: true,
}))
export const audioPreferences = createStore(() => ({
  unlocked: false,
  volume: 0.8,
  stats: {} as Partial<Record<Channel, MediaStatus>>,
}))
