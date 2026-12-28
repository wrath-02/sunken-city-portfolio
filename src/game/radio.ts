import type { ZoneId } from './layout'
import { ZONES } from './layout'
import { useGame } from './store'

/** What VEX and ZYREX say over the radio. Text only, by choice: no spoken voice. */
export type Speaker = 'VEX' | 'ZYREX'

export const vesselName = (n: number) => `MATSYA-${String(n).padStart(2, '0')}`

/** follow ZYREX past the edge and he has the radio; then he does the tour, in his own way */
const ZYREX_ZONES: Record<ZoneId, string> = {
  hero: 'The gate. You stand exposed at the edge of my city. Go on. I will be watching.',
  skills: 'Every tablet here is a weapon in Anshul’s arsenal. Touch one, if you dare.',
  projects: 'His cargo, sunk and caged. Crack open a container, if your nerves can withstand the briefing.',
  experience: 'The temple. Each door is a conquest, and the freshest kill is still warm.',
  about: 'Behold the mind that built this city, kept behind glass. Do not tap on it.',
  contact: 'Send your message. I shall deliver it to Anshul myself. Then come past the beacon. There is someone I want you to meet.',
}
export const LINES = {
  edge: { VEX: 'We just lost the surface. No map, no signal. Turn back while I can still hear you.', ZYREX: 'You followed me. Good. There is no signal down here, only me. I am ZYREX. Keep going.' },
  call: { VEX: 'Wait. There is one signal ahead of us. It is using our own call sign.', ZYREX: 'Do you hear that? The first one is still calling for help.' },
  wreck: { VEX: 'That is MATSYA-01. They told me it was never launched.', ZYREX: 'MATSYA-01. They also thought there was time to turn around.' },
  pass: { VEX: 'That is not a wall. It is moving. Turn around, now!', ZYREX: 'There she is. Hold still for her.' },
  eaten: 'She liked that one. Send another.',
  reborn: (n: number) => `This is VEX, now aboard ${vesselName(n)}. ${vesselName(n - 1)} is not coming back. Same city, same rule. Stay on this side of the beacon, where there is a signal.`,
}
export const zoneLine = (id: ZoneId, who: Speaker) => (who === 'ZYREX' ? ZYREX_ZONES[id] : ZONES.find((z) => z.id === id)!.line)

/** VEX breaks up once the signal is gone. ZYREX never does. */
export const breakUp = (t: string) => t.split('').map((c, i) => (/[a-z]/i.test(c) && Math.abs(Math.sin(i * 12.9898 + t.length) * 43758.5) % 1 < 0.13 ? '–' : c)).join('')

let queue: [Speaker, string][] = []
let timer = 0

function next() {
  const item = queue.shift()
  clearTimeout(timer)
  useGame.getState().set({ line: item ? { who: item[0], text: item[1] } : null })
  // leave it up long enough to read
  if (item) timer = window.setTimeout(next, 2200 + item[1].length * 55)
}
/** `now` replaces whatever is on screen; otherwise the line waits its turn */
export function say(who: Speaker, text: string, now = false) {
  queue = now ? [[who, text]] : [...queue.slice(-1), [who, text]]
  if (now || !useGame.getState().line) next()
}
export function hush() {
  queue = []
  next()
}
