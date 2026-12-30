import type { ZoneId } from './layout'
import { ZONES } from './layout'
import { useGame } from './store'

/** What VEX, the onboard computer, says. Text only, by choice: no spoken voice. */

export const vesselName = (n: number) => `K-${128 + n}`

export const LINES = {
  edge: 'That was the last line of exploration. No map out here, and the signal is fading.',
  lost: 'I am losing the surface. Turn back while I can still hear you.',
  bounds: 'Nothing that way but rock and cold current. I’m bringing us round.',
  call: 'Wait. There is one signal, a long way ahead. It is using our own call sign.',
  wreck: 'That is K-129. They told me it was never launched.',
  pass: 'Two lights, straight ahead. They are not on any chart. Did they just blink?',
  flee: 'The lights are backing away from us. Nothing that big should be afraid.',
  missed: 'It missed us. The hull is holding. I can’t see where it',
  whole: 'That was the last one. The logbook is full.',
  stirs: 'Hold on. Something is moving under the sand by the wreck.',
  hoard: 'One more chest, and it was under us the whole time.',
  reborn: (n: number) => `This is VEX, now aboard ${vesselName(n)}. ${vesselName(n - 1)} is not coming back. Same city, same rule. Stay on this side of the last line, where there is a signal.`,
}
export const zoneLine = (id: ZoneId) => ZONES.find((z) => z.id === id)!.line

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
