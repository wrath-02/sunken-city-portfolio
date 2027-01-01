import { create } from 'zustand'
import type { ZoneId } from './layout'

export type Phase = 'loading' | 'title' | 'play' | 'failed'

interface GameState {
  phase: Phase
  /** 0..1 while the world is being built */
  progress: number
  /** the city is drawn: until then the loader's video is in front of it */
  live: boolean
  zone: ZoneId
  /** the first stop not passed yet: where the marker points */
  aim: ZoneId | null
  /** discovery the sub is close enough to scan */
  near: string | null
  /** discovery being scanned right now */
  scanning: string | null
  /** discovery whose entry is open */
  open: string | null
  found: string[]
  logbook: boolean
  autopilot: boolean
  sound: boolean
  touch: boolean
  /** what VEX is saying right now */
  line: string | null
  /** hull number of the current submarine */
  vessel: number
  /** past the beacon, before the end: free, being eaten, or already in the dark */
  fate: 'free' | 'taken' | 'gone'
  /** 'weak' past the last line, 'lost' further out; 'call' once K-129 is the only thing on the air */
  signal: 'ok' | 'weak' | 'lost' | 'call'
  /** depth in metres where the last submarine was taken */
  lostAt: number
  /** the logbook was completed and the last chest has come up */
  revealed: boolean
  /** the film of that: off, black, running, or running with its title on */
  film: 0 | 1 | 2 | 3
  /** she is right in front of you: the instruments step back */
  awe: boolean
  /** offer to go to the new chest */
  invite: boolean
  set: (patch: Partial<GameState>) => void
}

const KEY = 'sunken-city:found'
const saved = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

const HOARD = 'sunken-city:treasure'
const kept = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const VESSEL = 'sunken-city:vessel'
const savedVessel = () => {
  try {
    return Math.max(2, Math.min(99, parseInt(localStorage.getItem(VESSEL) ?? '2') || 2))
  } catch {
    return 2
  }
}

export const useGame = create<GameState>((set) => ({
  phase: 'loading',
  progress: 0,
  live: false,
  zone: 'hero',
  aim: 'skills',
  near: null,
  scanning: null,
  open: null,
  found: saved(),
  logbook: false,
  autopilot: false,
  sound: true,
  touch: window.matchMedia('(pointer: coarse)').matches,
  line: null,
  vessel: savedVessel(),
  fate: 'free',
  signal: 'ok',
  lostAt: 0,
  revealed: kept(HOARD) === '1',
  film: 0,
  awe: false,
  invite: false,
  set,
}))

/** the old submarine is gone; the next one gets the next number */
export function nextVessel() {
  const { vessel, set } = useGame.getState(), n = vessel + 1
  set({ vessel: n })
  try {
    localStorage.setItem(VESSEL, String(n))
  } catch {
    /* private mode */
  }
  return n
}

export function discover(id: string) {
  const { found, set } = useGame.getState()
  if (found.includes(id)) return
  const next = [...found, id]
  set({ found: next })
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* private mode: progress just lasts for this visit */
  }
}

export function reveal() {
  useGame.getState().set({ revealed: true })
  try {
    localStorage.setItem(HOARD, '1')
  } catch {
    /* private mode */
  }
}
