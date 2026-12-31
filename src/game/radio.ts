import { LOST, fill, vesselName, vex } from '../content'
import type { ZoneId } from './layout'
import { useGame } from './store'

export { vesselName }

/** What VEX, the onboard computer, says; the words are in content/vex.json. Text only, by choice: no spoken voice. */
export const LINES = {
  ...vex.lines,
  wreck: fill(vex.lines.wreck, { lost: LOST }),
  reborn: (n: number) => fill(vex.lines.reborn, { vessel: vesselName(n), last: vesselName(n - 1) }),
}
export const zoneLine = (id: ZoneId) => vex.zones[id]

/** the text breaks up once the signal is gone */
export const breakUp = (t: string) => t.split('').map((c, i) => (/[a-z]/i.test(c) && Math.abs(Math.sin(i * 12.9898 + t.length) * 43758.5) % 1 < 0.13 ? '–' : c)).join('')

let queue: string[] = []
let timer = 0

function next() {
  const item = queue.shift()
  clearTimeout(timer)
  useGame.getState().set({ line: item ?? null })
  // leave it up long enough to read
  if (item) timer = window.setTimeout(next, 2200 + item.length * 55)
}
/** `now` replaces whatever is on screen; otherwise the line waits its turn */
export function say(text: string, now = false) {
  queue = now ? [text] : [...queue.slice(-1), text]
  if (now || !useGame.getState().line) next()
}
export function hush() {
  queue = []
  next()
}
