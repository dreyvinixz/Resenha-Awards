import type { liftAvatars } from './lift.mjs'
import type { phases } from './catalog.mjs'

export type Phase = typeof phases[number]
export type Invitation = 'offered' | 'offline' | 'none' | 'accepted' | 'declined' | 'skipped'
export interface Ceremony {
  mode?: 'rehearsal' | 'official'
  id: string; phase: Phase; enteredAt: number; category: number; pausedAt: number | null
  poll?: { id: string; nominees: number[]; at: number } | null
  lift?: { id: string; at: number; slots: Array<{ id: string | null; avatar: typeof liftAvatars[number] } | null> } | null
  presenters: [string | null, string | null]; entry: boolean; publicStage?: boolean; card: number; cardMs: number; cardOrder: number[]
  winner: { nominee: number; actorId: string | null; invite: Invitation; revealAt: number } | null
  trophy: { status: 'stage' | 'host' | 'winner'; id: string | null; at: number; from?: string }
  gesture: { id: string; clip: 'Speaking' | 'Photo'; at: number } | null
  collective: { at: number; until: number } | null
}
export interface Cast { nominee: number | null; actorId: string | null }
export interface CeremonyPreview { next: Phase | null; nextCategory: number | null; selectable?: Phase[]; cast: Cast; eligible?: number[]; manualCandidates?: number[]; tie?: { open: boolean; total: number; resolved: boolean; votes: { nominee: number; votes: number }[] } | null }
export type CeremonyCommand =
 | { op: 'start'; mode?: 'rehearsal' | 'official' }
 | { op: 'finish' | 'advance' | 'repeat' | 'pause' | 'resume' | 'pickup' | 'transfer' | 'bypass' | 'applause' | 'openpoll' | 'closepoll' | 'exitofficial' | 'restoreofficial' }
 | { op: 'entry' | 'publicstage'; enabled: boolean }
 | { op: 'skip'; category: number }
 | { op: 'phase'; phase: Phase }
 | { op: 'cast'; category: number; nominee: number; actorId: string | null }
 | { op: 'manualtie'; nominee: number }
 | { op: 'presenter'; slot: number; actorId: string | null }
 | { op: 'cards'; card: number; ms: number; order?: number[] }
 | { op: 'gesture'; actorId: string | null; clip: 'Speaking' | 'Photo' }
