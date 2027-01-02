import { LOST, fill, ui } from '../content'
import { skills } from '../data/skills'
import { projects, treasure } from '../data/projects'
import { experience } from '../data/experience'

/** Single source of truth for where everything is. No three.js in here, so the
 *  HUD can import it without pulling in the 3D bundle. -z is forward/deeper. */
export type ZoneId = 'hero' | 'skills' | 'projects' | 'experience' | 'about' | 'contact'
export type Vec3 = [number, number, number]

const KNOTS: [number, number][] = [
  [60, 0], [-58, 0], [-90, -16], [-142, -16], [-174, -38],
  [-232, -38], [-254, -52], [-280, -52], [-314, -82], [-440, -82], [-580, -90], [-660, -94], [-780, -98], [-1100, -106], [-1420, -118],
]
const smooth = (t: number) => t * t * (3 - 2 * t)

/** The last line of exploration. Past this z there is no signal, and something is hungry. */
export const EDGE = -424

/** seabed level down the middle of the route */
export function baseFloor(z: number) {
  if (z >= KNOTS[0][0]) return KNOTS[0][1]
  for (let i = 1; i < KNOTS.length; i++) {
    const [za, ya] = KNOTS[i - 1]
    const [zb, yb] = KNOTS[i]
    if (z >= zb) return ya + (yb - ya) * smooth((z - za) / (zb - za))
  }
  return KNOTS[KNOTS.length - 1][1]
}

const ramp = (z: number, from: number, to: number) => smooth(Math.max(0, Math.min(1, (from - z) / (from - to))))
/** Past the edge the valley runs on, narrows to a pass, and behind the pass the
 *  walls fall away into open black water: the plain where K-129 lies. */
const PASS_IN = EDGE - 104, PASS_OUT = EDGE - 176
export const PLAIN = EDGE - 216
/** where the last stretch of open water ends, and how far to either side the floor is laid */
export const FAR_END = EDGE - 970, BED = 280
/** Half width of the valley. It opens into a wide basin around the beacon, and into another
 *  behind the last line. */
export function valley(z: number) {
  if (z > EDGE) return 34 + 24 * ramp(z, -292, -326) * (1 - ramp(z, -400, EDGE))
  return 34 + 54 * ramp(z, EDGE - 10, EDGE - 48) * (1 - ramp(z, EDGE - 92, EDGE - 136)) - 12 * ramp(z, PASS_IN, EDGE - 148) + 170 * ramp(z, PASS_OUT, PLAIN)
}

/** How far to either side the sub may go. Mostly the canyon walls decide; the open plain
 *  has a wide round edge of its own. */
export function roam(z: number) {
  if (z > EDGE) return Math.max(40, valley(z) - 2)
  if (z > PLAIN - 20) return 160
  return 160 * Math.sqrt(Math.max(0.05, 1 - Math.max(0, (FAR_END + 170 - z) / 175) ** 2))
}

/** the habitat's sleeping quarters, which sit in a hollow cut into the canyon wall */
export const QUARTERS: [number, number] = [-33.9, -267.4]

/** seabed height anywhere, including dunes and the canyon walls */
export function floorAt(x: number, z: number) {
  const side = Math.max(0, Math.abs(x) - 13)
  const wall = Math.max(0, Math.abs(x) - valley(z))
  const dug = smooth(Math.max(0, Math.min(1, (Math.hypot(x - QUARTERS[0], z - QUARTERS[1]) - 4.6) / 4.4)))
  const n = Math.sin(x * 0.13 + z * 0.05) * Math.cos(z * 0.11 - x * 0.04)
  const open = 1 - ramp(z, PASS_OUT, PLAIN)
  const crag = Math.sin(z * 0.21 + x * 0.1) * 1.6 + Math.sin(z * 0.47) * 0.8
  // the open plain rolls a little, away from the middle
  const swell = open < 1 ? (1 - open) * smooth(Math.max(0, Math.min(1, (Math.abs(x) - 34) / 50))) * 2.6 * (Math.sin(x * 0.047 + z * 0.021) * Math.cos(z * 0.036 - x * 0.012) + 0.5 * Math.sin(x * 0.11 - z * 0.07)) : 0
  return (
    baseFloor(z) + swell + 0.05 * Math.sin(x * 1.3 + z * 0.6) +
    dug * Math.min(side, 14) * 0.07 * (1 + n) +
    dug * open * Math.min(wall * 1.5 + (wall > 0 ? crag * Math.min(1, wall / 4) : 0), z > EDGE ? 34 : 34 + Math.min(26, EDGE - z))
  )
}

/** How high the sub may climb: the surface over the city, and further down never
 *  above the canyon walls, so the deep stays deep. */
export const ceilingAt = (z: number) => Math.min(15, baseFloor(z) + 31)

/** what the depth gauge shows */
export const depthOf = (y: number) => Math.round(100 + (16 - y) * 3)

export interface Zone {
  id: ZoneId
  name: string
  holds: string
  /** arrival spot for the sub and the direction it faces */
  stop: Vec3
  heading: number
  /** zone begins once the sub is past this z */
  from: number
}

export const ZONES: Zone[] = [
  { id: 'hero', ...ui.places.hero, stop: [0, 4, 19], heading: 0, from: 999 },
  { id: 'skills', ...ui.places.skills, stop: [0, 3.6, -7], heading: 0, from: -6 },
  { id: 'projects', ...ui.places.projects, stop: [-1, -11, -94], heading: 0, from: -72 },
  { id: 'experience', ...ui.places.experience, stop: [0, -31, -176], heading: 0, from: -152 },
  { id: 'about', ...ui.places.about, stop: [-13, -46, -250], heading: 0.57, from: -230 },
  { id: 'contact', ...ui.places.contact, stop: [2, -73, -330], heading: 0, from: -292 },
]

/** The sub's clear path through the city; autopilot follows it. */
export const ROUTE: Vec3[] = [
  [0, 4, 24], [0, 4, 10], [0, 3.8, -4], [0, 3.8, -20], [0, 3.8, -44], [0, 6, -62], [-1, -4, -78], [-1, -11, -94],
  [-22, -7, -104], [-25, -6, -122], [-10, -14, -146], [0, -28, -166], [0, -31, -176],
  [24, -24, -190], [26, -24, -221], [4, -34, -234], [-13, -46, -250],
  [6, -44, -262], [8, -52, -286], [5, -69, -310], [2, -73, -330],
]

export type Kind = 'skill' | 'project' | 'job' | 'about' | 'contact' | 'secret' | 'wreck'
export interface Discovery {
  id: string
  ref: string
  kind: Kind
  zone: ZoneId
  title: string
  prompt: string
  /** centre of the thing being scanned */
  at: Vec3
  /** direction it faces (rotation about y; 0 faces +z, back toward the gate) */
  face: number
  size: [number, number]
  /** where the camera sits to look at it, measured outward from its face */
  dist: number
  reach: number
  /** the sub parks to the left instead of the right: something stands there */
  left?: boolean
  /** not there until the logbook is full */
  hidden?: boolean
}

/* Everything below is laid out from the data files, so a new skill, project or
 * job finds its own place. Room for about 20 skills, 7 projects and 7 jobs. */

/** distance between tablets; they close up when there are more of them */
export const TABLET_GAP = Math.min(7, 42 / Math.max(1, Math.ceil(skills.length / 2) - 1))
const tablets: Discovery[] = skills.map((s, i) => {
  const side = i % 2 ? 1 : -1
  return {
    id: `skill:${s.id}`, ref: s.id, kind: 'skill', zone: 'skills', title: s.name, prompt: fill(ui.finds.skill.prompt, { name: s.name }),
    at: [side * 7.6, 3.3, -14 - Math.floor(i / 2) * TABLET_GAP], face: -side * (Math.PI / 2 - 0.5), size: [3.6, 2.2], dist: 6.4, reach: 8.6,
  }
})

const F = -16
const CRATES: [number, number, number, number][] = [[-9.6, F + 1.5, -107.2, 0.42], [-1.6, F + 1.5, -108.2, 0.1], [5.8, F + 1.5, -106.6, -0.14], [13, F + 1.5, -103.8, -0.5],
  [-16.6, F + 1.9, -105.4, 0.66], [2.2, F + 5.2, -112, 0], [10.4, F + 5, -110.4, -0.3]]
const containers: Discovery[] = projects.map((p, i) => ({
  id: `project:${p.id}`, ref: p.id, kind: 'project', zone: 'projects', title: p.title, prompt: fill(ui.finds.project.prompt, { name: p.title }),
  at: [CRATES[i % 7][0], CRATES[i % 7][1], CRATES[i % 7][2]], face: CRATES[i % 7][3], size: [6, 2.6], dist: 9, reach: 15,
}))

/** The newest three jobs share the temple front, which widens to fit. Older ones
 *  each get a small shrine along the approach, left and right in turn. */
export const TEMPLE_DOORS = Math.min(3, experience.length)
function doorSpot(i: number): Pick<Discovery, 'at' | 'face' | 'size' | 'dist' | 'reach'> {
  if (i < TEMPLE_DOORS) return { at: [(i - (TEMPLE_DOORS - 1) / 2) * (TEMPLE_DOORS === 3 ? 9.2 : 10.8), -31.4, -200.6], face: 0, size: [5.4, 8], dist: 13.5, reach: 26 }
  const n = i - TEMPLE_DOORS, side = n % 2 ? 1 : -1, x = side * 18.5, z = -170 + Math.floor(n / 2) * 13
  return { at: [x, floorAt(x, z) + 4.6, z], face: -side * 1.05, size: [4.6, 6.4], dist: 10, reach: 15 }
}
const doors: Discovery[] = experience.map((e, i) => ({
  id: `job:${e.id}`, ref: e.id, kind: 'job', left: i > 0, zone: 'experience', title: e.company, prompt: fill(ui.finds.job.prompt, { name: e.company.replace(/\s*\(.*\)/, '') }),
  ...doorSpot(i),
}))

/** habitat dome centre */
export const HAB: Vec3 = [-22, -52, -264]
/** beacon base */
export const BEACON: Vec3 = [8, -82, -364]

/** where K-129 ended up */
export const WRECK: Vec3 = [0, -94.4, EDGE - 430]
/** the head at the end of the road */
export const HEAD: Vec3 = [0, 0, WRECK[2] - 322]

/** the last chest lies under the sand on the open side of the wreck, and comes up when everything else is found */
const HOARD: [number, number] = [21.5, -94.5]
export const TREASURE: Discovery = {
  id: `project:${treasure.id}`, ref: treasure.id, kind: 'project', zone: 'projects', title: treasure.title, prompt: ui.finds.treasure.prompt, hidden: true,
  at: [HOARD[0], floorAt(...HOARD) + 1.4, HOARD[1]], face: -0.95, size: [6, 2.6], dist: 9, reach: 15,
}

export const DISCOVERIES: Discovery[] = [
  ...tablets, ...containers, TREASURE, ...doors,
  { id: 'about:me', ref: 'me', kind: 'about', zone: 'about', ...ui.finds.about, at: [HAB[0], HAB[1] + 4.2, HAB[2] + 1], face: 0.35, size: [9, 6], dist: 13, reach: 20 },
  { id: 'contact:beacon', ref: 'beacon', kind: 'contact', zone: 'contact', ...ui.finds.contact, at: [BEACON[0], BEACON[1] + 8.5, BEACON[2]], face: 0, size: [8, 12.5], dist: 21, reach: 36 },
  { id: 'secret:zyrex', ref: 'zyrex', kind: 'secret', zone: 'contact', ...ui.finds.zyrex, at: [0, -999, 0], face: 0, size: [6, 4], dist: 15, reach: 18 },
  { id: 'wreck:matsya-01', ref: 'matsya-01', kind: 'wreck', zone: 'contact', title: LOST, ...ui.finds.wreck, at: [WRECK[0], WRECK[1] + 1.6, WRECK[2]], face: 0, size: [11, 5], dist: 11, reach: 21 },
]
/** Where the marker floats over each stop, and the z at which that stop lies behind you.
 *  The marker stays on a stop until you are past it, and only then moves to the next. */
export const MARKS: { zone: ZoneId; at: Vec3; past: number }[] = [
  { zone: 'skills', at: [0, 6.1, -14 - TABLET_GAP], past: Math.min(...tablets.map((d) => d.at[2])) },
  { zone: 'projects', at: [2, -3, -106], past: -124 },
  { zone: 'experience', at: [0, -19, -199], past: -214 },
  { zone: 'about', at: [HAB[0], HAB[1] + 9, HAB[2]], past: HAB[2] - 6 },
  { zone: 'contact', at: [BEACON[0], BEACON[1] + 17, BEACON[2]], past: BEACON[2] },
]

/** One line of the logbook, done once any of its discoveries is scanned. */
export interface LogLine { id: string; zone: ZoneId; title: string; any: string[]; hidden?: boolean }
/** The skills share one line: any tablet will do. K-129 and the creature are not in the book, they are surprises. */
export const LOG: LogLine[] = [
  ...(tablets.length ? [{ id: tablets[0].id, zone: 'skills' as const, title: ui.logbook.skills, any: tablets.map((d) => d.id) }] : []),
  ...DISCOVERIES.filter((d) => d.kind !== 'skill' && d.kind !== 'secret' && d.kind !== 'wreck').map((d) => ({ id: d.id, zone: d.zone, title: d.title, any: [d.id], hidden: d.hidden })),
]
export const logged = (l: LogLine, found: string[]) => l.any.some((id) => found.includes(id))
/** what the logbook lists and counts right now; the last chest joins once it has come up */
export const logLines = (revealed: boolean) => LOG.filter((l) => !l.hidden || revealed)
export const byId = (id: string | null) => DISCOVERIES.find((d) => d.id === id) ?? null
