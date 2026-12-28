import { create } from 'zustand'
import type { ZoneId } from './layout'

export type Phase = 'loading' | 'title' | 'play' | 'failed'

interface GameState {
  phase: Phase
  /** 0..1 while the world is being built */
  progress: number
  zone: ZoneId
  /** discovery the sub is close enough to scan */
  near: string | null
  /** discovery being scanned right now */
  scanning: string | null
  /** discovery whose entry is open */
  open: string | null
  found: string[]
  logbook: boolean
  autopilot: boolean
  touring: boolean
  sound: boolean
  touch: boolean
  /** what VEX or ZYREX is saying right now */
  line: { who: 'VEX' | 'ZYREX'; text: string } | null
  /** ZYREX has taken over the radio */
  possessed: boolean
  /** hull number of the current submarine */
  vessel: number
  /** past the beacon, before the end: free, being eaten, or already in the dark */
  fate: 'free' | 'taken' | 'gone'
  /** 'lost' past the edge; 'call' once MATSYA-01 is the only thing on the air */
  signal: 'ok' | 'lost' | 'call'
  /** depth in metres where the last submarine was taken */
  lostAt: number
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
  zone: 'hero',
  near: null,
  scanning: null,
  open: null,
  found: saved(),
  logbook: false,
  autopilot: false,
  touring: false,
  sound: true,
  touch: window.matchMedia('(pointer: coarse)').matches,
  line: null,
  possessed: false,
  vessel: savedVessel(),
  fate: 'free',
  signal: 'ok',
  lostAt: 0,
  set,
}))

/** the old submarine is gone; the next one gets the next number */
export function nextVessel() {
  const { vessel, set } = useGame.getState(), n = vessel + 1
  set({ vessel: n, possessed: false })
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
