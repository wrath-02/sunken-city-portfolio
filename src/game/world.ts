import * as THREE from 'three'
import { signs } from '../content'
import { skills } from '../data/skills'
import { projects } from '../data/projects'
import { experience } from '../data/experience'
import { carved, engraved, face, nameplate, stencil } from './sign'
import { BRONZE, MARBLE, VERDIGRIS, column, coral, fallen, rock, rotunda, weed } from './parts'
import { Kit, OLD, STENCIL, canvasTexture, pick, reseed, rnd, underwaterMaterial, type Spot } from './kit'
import { BEACON, DISCOVERIES, EDGE, HAB, QUARTERS, ROUTE, TABLET_GAP, TEMPLE_DOORS, WRECK, baseFloor, floorAt, valley, type Discovery } from './layout'
import { farBed, outer } from './outer'
import { abyss, plain } from './abyss'
import { BERTH, chest, galleon, perch } from './galleon'
import { gate } from './gate'
import { atOnce, bitByBit, type Work } from './sculpt'
import { seabedMaterial, shipSolids } from './real'
import { flat } from './surface'
import { picture } from './warm'

/** axis-aligned blocker: centre x/z, half extents, top and bottom height */
/** firm: the sub stops here, and never lifts itself over */
export interface Solid { x: number; z: number; hx: number; hz: number; top: number; low?: number; firm?: boolean }
export interface World {
  group: THREE.Group
  solids: Solid[]
  rings: THREE.Object3D[]
  beaconLamp: THREE.MeshBasicMaterial
  /** the one light still on inside K-129 */
  wreckLamp: THREE.PointLight
  /** where the lamps of the city hang; the scene has one light, which goes to the nearest */
  lamps: THREE.PointLight[]
  /** the simple K-129, until the real one arrives */
  first: THREE.Object3D
  /** the plain ribs, until the real whale arrives */
  ribs: THREE.Object3D
  /** what stands out in the far water; cleared away in the dark, so nothing stands between you and her */
  landmarks: THREE.Object3D[]
  /** plain furniture in the habitat and at the beacon, until the real things arrive */
  simple: THREE.Object3D
  /** where rocks and corals go around the ship */
  spots: Spot[]
  /** and everywhere else */
  wild: Spot[]
  /** the shipwreck, or everything that grows elsewhere, built from code: for when the real models cannot be loaded */
  spare: (ship: boolean) => void
}

const upper = (s: string) => s.toUpperCase()

function* avenue(k: Kit, solids: Solid[]): Work {
  for (let z = 22; z > -58; z -= 2.1)
    for (let x = -2; x < 3; x++)
      if (rnd() < 0.88) k.box(1.96, 0.26, 2, pick(MARBLE), x * 2.05, rnd(-0.07, 0.04), z, 'stone', 0.06, rnd(-0.02, 0.02), rnd(-0.03, 0.03), rnd(-0.02, 0.02))
  yield
  for (const [i, d] of DISCOVERIES.filter((d) => d.kind === 'skill').entries()) {
    const [x, , z] = d.at, s = Math.sign(x), skill = skills.find((q) => q.id === d.ref)!
    k.at(x, 0, z, d.face, () => {
      k.box(4.7, 0.5, 2.4, MARBLE[1], 0, 0.25, 0, 'stone', 0.06)
      k.box(4.1, 0.45, 1.6, MARBLE[0], 0, 0.7, -0.2, 'stone', 0.06)
      k.box(3.7, 4, 0.6, pick(MARBLE), 0, 2.9, -0.4, 'stone', 0.06)
      for (const q of [-1, 1]) k.box(0.36, 4, 0.8, MARBLE[0], q * 1.86, 2.9, -0.35, 'stone', 0.05)
      const ped = new THREE.Shape()
      ped.moveTo(-2.35, 0); ped.lineTo(2.35, 0); ped.lineTo(0, 1.15)
      k.geo(new THREE.ExtrudeGeometry(ped, { depth: 0.95, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), MARBLE[0], 'stone', 0, 4.95, -0.85)
      k.torus(0.28, 0.06, BRONZE, 0, 5.36, 0.18, 'metal', 0, 0, 0, 24)
      carved(k, 3.2, 1.45, skill.name, upper(skill.category), 0, 3.5, -0.085, '#c9c6b8', 0.07, 260)
      // level shown as inlaid bronze studs
      for (let j = 0; j < 10; j++) k.ball(0.1, j < Math.round(skill.level / 10) ? BRONZE : '#8f958a', -1.35 + j * 0.3, 2.35, -0.08, 'metal', 1, 1, 0.5)
      k.cyl(0.4, 0.2, 0.42, BRONZE, 0, 1.12, 0.62, 'metal')
      k.ball(0.28, '#ffd9a0', 0, 1.42, 0.62, 'lit', 1, 0.7, 1)
    })
    solids.push({ x: x + s * 0.3, z, hx: 1.7, hz: 1.9, top: 6, firm: true })
    column(k, s * 11.6, 0, z - 3.4, i % 3 === 1 ? rnd(2, 4) : 7.4, 0.62, i % 3 === 1)
    if (i % 4 < 2) {
      const X = s * 18, y = floorAt(X, z) - 0.4
      rotunda(k, X, y, z - 1, 3.2, i % 3 ? 4.6 : 6, i % 8 < 2)
      solids.push({ x: X, z: z - 1, hx: 4.2, hz: 4.2, top: y + 11 })
    }
    yield true
  }
  // runs of architrave still bridging columns
  for (const s of [-1, 1]) for (const r of [0, 3]) k.box(1.3, 0.8, TABLET_GAP + 0.4, MARBLE[1], s * 11.6, 9.1, -17.4 - (r + 0.5) * TABLET_GAP, 'stone', 0.06)
  fallen(k, 11, 0.1, -9, 0.5)
  fallen(k, -17, 0.4, -46, -0.7)
}

function armillary(solids: Solid[]) {
  const g = new THREE.Group(), rings: THREE.Object3D[] = []
  const post = new Kit(), y = floorAt(0, -62)
  for (const s of [-1, 1]) {
    post.box(2.6, 1.2, 2.6, MARBLE[1], s * 7.4, y + 0.5, -62, 'stone', 0.08)
    post.tube([[s * 7.4, y + 1, -62], [s * 8.6, 3.5, -62], [s * 7.2, 7, -62]], 0.34, VERDIGRIS, 'metal', 20)
    solids.push({ x: s * 7.6, z: -62, hx: 0.9, hz: 1.1, top: 8 })
  }
  g.add(post.build())
  ;[6.9, 6.2, 5.6].forEach((r, i) => {
    const k = new Kit()
    k.torus(r, 0.2 - i * 0.03, i ? BRONZE : VERDIGRIS, 0, 0, 0, 'metal', 0, 0, 0, 96)
    for (let j = 0; j < 24; j++) { const a = (j / 24) * 6.283; k.box(0.16, j % 6 ? 0.34 : 0.7, 0.5 - i * 0.06, i === 1 ? VERDIGRIS : BRONZE, Math.cos(a) * r, Math.sin(a) * r, 0, 'metal', 0.02, 0, 0, a + Math.PI / 2) }
    const m = k.build()
    m.position.set(0, 7, -62)
    g.add(m)
    rings.push(m)
  })
  return { g, rings }
}

function wreck(k: Kit, solids: Solid[], models: boolean) {
  if (models) shipSolids(solids)
  else galleon(k, solids)
  DISCOVERIES.filter((d) => d.kind === 'project' && !d.hidden).forEach((d, i) => {
    const p = projects.find((q) => q.id === d.ref)!, [x, y, z] = d.at, lean = [0.05, -0.04, 0.03, -0.05][i % 4]
    if (y > -13 && !models) perch(k, x, y - 1.4, z - 1.3)
    k.at(x, y - 1.5, z, d.face, () => k.pose(new THREE.Matrix4().makeRotationZ(lean), () => {
      if (!models) chest(k, 6, [0.62, 0, 0.5, 0][i % 4])
      nameplate(k, p.title, p.stack)
    }))
    solids.push({ x, z: z - 1, hx: 2.5, hz: 1.4, top: y + 1.4 })
  })
  // everything past here keeps the layout it has always had
  reseed(2077401005)
}

/** a bronze double door with the company carved above it; k is at its threshold */
function door(k: Kit, d: Discovery) {
  const e = experience.find((q) => q.id === d.ref)!
  k.box(6.8, 9.2, 0.5, MARBLE[0], 0, 4.6, 0.1, 'stone', 0.06)
  k.box(7.6, 0.6, 1, MARBLE[1], 0, 9.4, 0.3, 'stone', 0.06)
  for (const s of [-1, 1]) {
    k.box(2.55, 6.1, 0.3, VERDIGRIS, s * 1.32, 3.1, 0.4, 'metal', 0.05)
    for (let r = 0; r < 3; r++) {
      k.box(2, 1.55, 0.14, '#4c8272', s * 1.32, 1.15 + r * 1.95, 0.56, 'metal', 0.05)
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.ball(0.09, BRONZE, s * 1.32 + a * 0.8, 1.15 + r * 1.95 + b * 0.58, 0.66, 'metal')
    }
    k.torus(0.3, 0.06, BRONZE, s * 0.42, 3, 0.78, 'metal', 0, 0, 0, 24)
  }
  const company = e.company.match(/\(([^)]+)\)/)?.[1] ?? e.company
  carved(k, 5.5, 2.2, upper(company), upper(e.duration), 0, 7.7, 0.36, '#c9c6b8', 0.1)
}

/** a small temple of its own, for a job from before the newest three */
function shrine(k: Kit, d: Discovery, solids: Solid[]) {
  const [x, , z] = d.at, y = floorAt(x, z), wild = k.wild
  k.wild = undefined // its columns are placed relative to itself
  k.at(x, y, z, d.face, () => {
    k.box(12, 3.6, 10.4, MARBLE[1], 0, -1.3, -3.6, 'stone', 0.08)
    k.box(11, 0.5, 9.4, MARBLE[0], 0, 0.7, -3.6, 'stone', 0.06)
    k.box(8.4, 9.6, 6, '#a9b0a4', 0, 5.6, -4, 'stone', 0.08)
    k.at(0, 0.9, -1, 0, () => door(k, d))
    for (const s of [-1, 1]) column(k, s * 4.5, 0.9, 0.2, 7.9, 0.55)
    k.box(11, 1.1, 8.6, MARBLE[1], 0, 11, -3.4, 'stone', 0.08)
    const ped = new THREE.Shape()
    ped.moveTo(-5.7, 0); ped.lineTo(5.7, 0); ped.lineTo(0, 2.3)
    k.geo(new THREE.ExtrudeGeometry(ped, { depth: 8.6, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }), MARBLE[2], 'stone', 0, 11.6, -7.7)
    k.torus(0.5, 0.08, BRONZE, 0, 12.4, 1.05, 'metal', 0, 0, 0, 28)
    k.ball(0.3, '#ffd38a', 0, 12.4, 1.02, 'lit', 1, 1, 0.4)
  })
  k.wild = wild
  solids.push({ x: x + Math.sign(x) * 3, z: z - 1.6, hx: 5.6, hz: 5.6, top: y + 14 })
}

function temple(k: Kit, solids: Solid[]) {
  // w: how much wider than the two-door temple this one is, each side
  const F = -38, Z = -202, jobs = DISCOVERIES.filter((d) => d.kind === 'job'), front = jobs.slice(0, TEMPLE_DOORS)
  const w = TEMPLE_DOORS === 3 ? 3.4 : 0
  for (let i = 0; i < 4; i++) k.box(31 + w * 2 - i * 1.6, 0.55, 25 - i * 1.6, pick(MARBLE), 0, F + 0.2 + i * 0.5, Z - 7, 'stone', 0.05)
  const y = F + 1.95
  for (const x of [-11.6 - w, ...(w ? [-4.6, 4.6] : [-8.9, ...(TEMPLE_DOORS === 2 ? [0] : [-4.6, 4.6]), 8.9]), 11.6 + w]) column(k, x, y, Z + 2.6, 9.4, 0.85)
  for (const s of [-1, 1]) for (let i = 1; i < 5; i++) column(k, s * (12 + w), y, Z + 2.6 - i * 4.4, 9.4, 0.85, s > 0 && i === 3)
  const top = y + 11.5
  k.box(27.6 + w * 2, 1.5, 21, MARBLE[1], 0, top + 0.5, Z - 7, 'stone', 0.08)
  for (let i = -(w ? 2 : 0); i < (w ? 19 : 17); i++) for (const q of [-0.22, 0, 0.22]) k.box(0.14, 0.95, 0.1, MARBLE[0], -12.8 + i * 1.6 + q, top + 0.5, Z + 3.56, 'stone', 0.02)
  k.box(29 + w * 2, 0.4, 22.4, MARBLE[0], 0, top + 1.4, Z - 7, 'stone', 0.06)
  const ped = new THREE.Shape()
  ped.moveTo(-14.4 - w, 0); ped.lineTo(14.4 + w, 0); ped.lineTo(0, 5)
  k.geo(new THREE.ExtrudeGeometry(ped, { depth: 21, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2 }), MARBLE[2], 'stone', 0, top + 1.6, Z - 17.6)
  for (const s of [-1, 1]) k.box(Math.hypot(14.4 + w, 5) + 0.4, 0.45, 1.2, MARBLE[0], s * (7.2 + w / 2), top + 4.3, Z + 3.7, 'stone', 0.06, 0, 0, -s * Math.atan2(5, 14.4 + w))
  // bronze sun in the pediment
  k.torus(1.05, 0.13, BRONZE, 0, top + 3.4, Z + 3.7, 'metal')
  k.ball(0.62, '#ffd38a', 0, top + 3.4, Z + 3.6, 'lit', 1, 1, 0.4)
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; k.box(0.1, 0.55, 0.08, BRONZE, Math.cos(a) * 1.5, top + 3.4 + Math.sin(a) * 1.5, Z + 3.65, 'metal', 0.02, 0, 0, a + Math.PI / 2) }
  // inner wall with a door for each job
  k.box(21.5 + w * 2, 11.6, 14, '#a9b0a4', 0, y + 5.7, Z - 7, 'stone', 0.08)
  front.forEach((d) => k.at(d.at[0], y, Z, 0, () => door(k, d)))
  jobs.slice(TEMPLE_DOORS).forEach((d) => shrine(k, d, solids))
  // braziers on the steps
  for (const x of [-13.4 - w, 0, 13.4 + w]) {
    k.cyl(0.8, 0.35, 0.7, BRONZE, x, F + 3.1, Z + 5, 'metal', 0, 0, 0, 24)
    k.cyl(0.14, 0.5, 1.4, BRONZE, x, F + 2.1, Z + 5, 'metal')
    k.ball(0.62, '#ffcf8c', x, F + 3.5, Z + 5, 'lit', 1, 0.7, 1)
  }
  solids.push({ x: 0, z: Z - 6.5, hx: 14.6 + w, hz: 10.6, top: top + 3.6 }, { x: 0, z: Z - 6.5, hx: 8, hz: 10.6, top: top + 5.3 }, { x: 0, z: Z - 6.5, hx: 3.6, hz: 10.6, top: top + 7 })
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, z = -164 - i * 5; if (jobs.length <= TEMPLE_DOORS) column(k, s * rnd(17, 24), floorAt(s * 20, z) - 0.4, z, rnd(2, 7), 0.8, true) }
  if (jobs.length <= TEMPLE_DOORS) fallen(k, -21, floorAt(-20, -186), -186, 0.4, 0.85)
  rotunda(k, -27, floorAt(-27, -200) - 0.5, -200, 4, 6)
}

/** the same surface seen from the inside */
function inside(g: THREE.BufferGeometry) {
  const q = g.toNonIndexed(), n = q.attributes.normal
  for (const a of Object.values(q.attributes) as THREE.BufferAttribute[]) {
    for (let i = 0; i < a.count; i += 3) for (let c = 0; c < a.itemSize; c++) { const v = a.getComponent(i + 1, c); a.setComponent(i + 1, c, a.getComponent(i + 2, c)); a.setComponent(i + 2, c, v) }
  }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
  return q
}
/** drop every triangle that touches the hole; a seam covers the rough edge */
function cut(g: THREE.BufferGeometry, hole: (x: number, y: number, z: number) => boolean) {
  const q = g.toNonIndexed(), p = q.attributes.position, keep: number[] = []
  for (let i = 0; i < p.count; i += 3) if (![0, 1, 2].some((j) => hole(p.getX(i + j), p.getY(i + j), p.getZ(i + j)))) keep.push(i, i + 1, i + 2)
  q.setIndex(keep)
  return q.toNonIndexed()
}

/** The way in: a tunnel from the dome to the sleeping quarters, open at both ends.
 *  It leaves between two ribs, back and to the left, so you can see into it from the front. */
const WAY = 0.31 + (5.5 / 10) * 6.283, IN = 1.7, OUT = 1.85, TY = 3.6
function tunnel(k: Kit, R: number) {
  const FROM = 5.2, MID = 12.4, r = 3.2, TO = MID - 2.5, L = TO - FROM
  const cream = '#c4c0b0', orange = '#e08a22', dark = '#5b6764'
  // in here z is the distance from the middle of the dome, and x is across the tunnel
  k.at(0, 0, 0, Math.PI / 2 - WAY, () => {
    const pipe = (rad: number) => new THREE.CylinderGeometry(rad, rad, L, 48, 1, true)
    k.geo(pipe(OUT), '#cfd6d2', 'paint', 0, TY, FROM + L / 2, Math.PI / 2)
    k.geo(inside(pipe(IN)), '#d9cfb8', 'plain', 0, TY, FROM + L / 2, Math.PI / 2)
    k.torus(IN + 0.08, 0.17, orange, 0, TY, FROM, 'paint', 0, 0, 0, 56)
    for (const z of [7.3, 8.2]) k.torus(OUT + 0.02, 0.1, orange, 0, TY, z, 'paint', 0, 0, 0, 56)
    for (const z of [6, 7.4, 8.8]) k.torus(IN - 0.02, 0.045, '#ffd9a0', 0, TY, z, 'lit', 0, 0, 0, 48)
    // a floor level with the dome, and a runner along it
    k.box(2.12, 0.08, L + 0.5, '#8a6a48', 0, 2.24, FROM + L / 2, 'plain', 0.01)
    k.box(1.1, 0.03, L + 1.6, '#8d3a2c', 0, 2.29, FROM + L / 2 - 0.5, 'plain', 0.01)
    for (const x of [-1, 1]) k.tube([[x * 0.9, 2.1, 7.75], [x * 1.5, 0.8, 7.75], [x * 1.7, -0.8, 7.75]], 0.17, dark, 'metal', 8)
    // welded seams where it goes through the glass and the wall
    const seam = (z: (x: number, y: number) => number, t: number, col: string) => {
      const pts: number[][] = []
      for (let i = 0; i <= 48; i++) { const a = (i / 48) * 6.2832, x = Math.cos(a) * (OUT + 0.06), y = TY + Math.sin(a) * (OUT + 0.06); pts.push([x, y, z(x, y)]) }
      k.tube(pts, t, col, 'paint', 96)
    }
    seam((x, y) => Math.sqrt(R * R - x * x - (y - 2.1) ** 2), 0.15, cream)
    seam((x) => MID - Math.sqrt(r * r - x * x), 0.18, orange)

    // the hatch, swung open into the room
    k.at(-IN - 0.25, TY, FROM - 0.12, 1.75, () => {
      const c = IN + 0.22
      k.cyl(0.09, 0.09, 1.1, dark, 0, 0, 0, 'metal')
      for (const y of [-0.35, 0.35]) k.box(0.6, 0.16, 0.12, dark, 0.3, y, 0, 'metal')
      k.cyl(IN, IN, 0.16, cream, c, 0, 0, 'paint', Math.PI / 2, 0, 0, 56)
      k.torus(IN - 0.02, 0.1, orange, c, 0, 0, 'paint', 0, 0, 0, 56)
      for (const z of [-0.2, 0.2]) {
        k.torus(0.5, 0.055, '#9c3a22', c, 0, z, 'paint', 0, 0, 0, 32)
        for (let i = 0; i < 3; i++) k.box(0.96, 0.06, 0.05, '#9c3a22', c, 0, z, 'paint', 0.02, 0, 0, (i / 3) * Math.PI)
      }
      k.cyl(0.1, 0.1, 0.5, dark, c, 0, 0, 'metal', Math.PI / 2)
    })

    // sleeping quarters
    const wall = new THREE.CylinderGeometry(r, r, 5, 128, 40, true).translate(0, 3.4, MID)
    k.geo(cut(wall, (x, y, z) => z < MID && Math.hypot(x, y - TY) < OUT), cream, 'paint')
    k.ball(r, cream, 0, 5.9, MID, 'paint', 1, 0.4, 1)
    k.geo(inside(new THREE.CylinderGeometry(r - 0.1, r - 0.1, 5, 48, 1, true)), '#c9b48f', 'plain', 0, 3.4, MID)
    k.cyl(r - 0.1, r - 0.1, 0.08, '#8a6a48', 0, 2.24, MID, 'plain', 0, 0, 0, 48)
    k.cyl(r - 0.1, r - 0.1, 0.08, '#c9b48f', 0, 5.8, MID, 'plain', 0, 0, 0, 48)
    k.box(3.4, 0.7, 1.3, '#6a432a', 0, 2.6, MID + 1.9, 'plain', 0.03)
    k.box(3.2, 0.26, 1.2, '#24607a', 0, 3.06, MID + 1.88, 'plain', 0.1)
    k.box(0.8, 0.24, 0.9, '#e8e2cf', -1.15, 3.28, MID + 1.9, 'plain', 0.1)
    k.cyl(0.62, 0.62, 0.1, '#ffd38a', 0, 4.5, MID + 2.95, 'lit', Math.PI / 2, 0, 0, 32)
    k.torus(0.68, 0.1, dark, 0, 4.5, MID + 2.9, 'metal', 0, 0, 0, 32)
    k.cyl(0.4, 0.4, 0.1, '#ffd9a0', 0, 5.7, MID, 'lit', 0, 0, 0, 24)
    k.cyl(r - 0.35, r + 0.25, 1.9, dark, 0, 0.1, MID, 'metal', 0, 0, 0, 48)
    // portholes all round, except where the tunnel comes in
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + 0.95 + i * 0.73, x = Math.sin(a), z = Math.cos(a)
      k.cyl(0.5, 0.5, 0.12, '#ffd38a', x * r, 3.9, MID + z * r, 'lit', Math.PI / 2, 0, -a, 24)
      k.torus(0.55, 0.09, dark, x * (r + 0.02), 3.9, MID + z * (r + 0.02), 'metal', 0, a, 0, 28)
    }
  })
}

function habitat(k: Kit, q: Kit, group: THREE.Group, solids: Solid[]) {
  const [X, Y, Z] = HAB, R = 6.4
  // plain furniture, until the real things arrive (room.ts)
  q.at(X, Y, Z, 0.35, () => {
    q.cyl(R, R, 0.1, '#8a6a48', 0, 2.2, 0, 'plain', 0, 0, 0, 64)
    q.cyl(3.1, 3.1, 0.06, '#8d3a2c', 0.3, 2.27, 0.6, 'plain', 0, 0, 0, 48)
    q.cyl(2.6, 2.6, 0.07, '#d8b98c', 0.3, 2.275, 0.6, 'plain', 0, 0, 0, 48)
    // desk with two monitors
    q.box(4.4, 0.14, 1.5, '#7a4d2c', 0, 3.7, -1.2, 'plain', 0.03)
    for (const x of [-2, 2]) q.box(0.14, 1.4, 1.3, '#4a2f1d', x, 3, -1.2, 'plain')
    const code = canvasTexture(640, 400, (g, w, h) => {
      g.fillStyle = '#0f2329'; g.fillRect(0, 0, w, h)
      const c = ['#f0ad22', '#8fd0b4', '#e8e2cf', '#e2694a']
      for (let r = 0; r < 13; r++) { let x = 28 + (r % 4) * 26; for (let j = 0; j < 4; j++) { const l = rnd(30, 120); g.fillStyle = pick(c); g.fillRect(x, 24 + r * 28, l, 11); x += l + 12 } }
    })
    for (const s of [-1, 1]) {
      q.box(1.75, 1.12, 0.08, '#1d2426', s * 0.98, 4.62, -1.6, 'plain', 0.04, 0, -s * 0.2)
      q.panel(1.62, 0.99, code, s * 0.98 - s * 0.012, 4.62, -1.55, { ry: -s * 0.2, glow: 0.9 })
      q.cyl(0.06, 0.06, 0.4, '#1d2426', s * 0.98, 3.95, -1.65)
    }
    q.box(1.5, 0.06, 0.45, '#ded9c8', 0, 3.8, -0.9, 'plain')
    q.cyl(0.13, 0.11, 0.28, '#9c3a22', 1.6, 3.9, -0.85, 'paint')
    // chair
    q.box(1.1, 0.18, 1, '#24505a', 0.5, 3.15, 0.5, 'plain', 0.08, 0, 0.5)
    q.box(1.1, 1.3, 0.18, '#24505a', 0.74, 3.9, 0.92, 'plain', 0.08, -0.12, 0.5)
    q.cyl(0.07, 0.07, 0.8, '#1d2426', 0.5, 2.7, 0.5)
    q.cyl(0.5, 0.55, 0.08, '#1d2426', 0.5, 2.33, 0.5)
    // bookshelf, plant, floor lamp
    q.box(2.6, 3.4, 0.7, '#6a432a', 2.9, 3.95, -3.2, 'plain', 0.03, 0, -0.6)
    q.at(2.9, 2.2, -3.2, -0.6, () => { for (let r = 0; r < 3; r++) for (let j = 0; j < 9; j++) { const h = rnd(0.55, 0.82); q.box(0.2, h, 0.4, pick(['#9c3a22', '#24607a', '#d39a35', '#2f6d4c', '#e8e2cf']), -1 + j * 0.25, 0.35 + r * 1.08 + h / 2, 0.3, 'plain', 0.02) } })
    q.cyl(0.42, 0.32, 0.6, '#b5563a', 4.7, 2.55, -1.5)
    q.cyl(0.05, 0.05, 3, BRONZE, 1, 3.7, -4.3, 'metal')
    q.cyl(0.25, 0.55, 0.6, '#ffd9a0', 1, 5.3, -4.3, 'lit')
  })
  k.at(X, Y, Z, 0.35, () => {
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.tube([[Math.cos(a) * 5.4, 1.4, Math.sin(a) * 5.4], [Math.cos(a) * 7, 0.6, Math.sin(a) * 7], [Math.cos(a) * 7.3, -0.6, Math.sin(a) * 7.3]], 0.22, '#5b6764', 'metal', 8) }
    k.cyl(R + 0.5, R + 0.1, 0.9, '#c4c0b0', 0, 1.7, 0, 'paint', 0, 0, 0, 64)
    k.torus(R + 0.45, 0.16, '#e08a22', 0, 1.75, 0, 'paint', Math.PI / 2, 0, 0, 80)
    // plates and bolts round the rim
    for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.283; k.ball(0.06, '#8d8b80', Math.cos(a) * (R + 0.32), 2.15, Math.sin(a) * (R + 0.32), 'metal', 1, 0.6, 1) }
    for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283 + 0.1; k.box(0.06, 0.8, 0.05, '#cfccc0', Math.cos(a) * (R + 0.33), 1.7, Math.sin(a) * (R + 0.33), 'paint', 0.01, 0, Math.PI / 2 - a, 0) }
    // dome ribs
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283 + 0.31, rib: number[][] = []
      for (let j = 0; j <= 10; j++) rib.push([Math.cos(a) * R * Math.cos((j / 10) * 1.571), 2.1 + R * Math.sin((j / 10) * 1.571), Math.sin(a) * R * Math.cos((j / 10) * 1.571)])
      k.tube(rib, 0.085, '#c4c0b0', 'paint', 24)
      k.at(Math.cos(a) * R, 2.2, Math.sin(a) * R, Math.PI / 2 - a, () => {
        k.box(0.52, 0.07, 0.42, '#d9d6ca', 0, 0, 0.02, 'paint', 0.02)
        k.box(0.3, 0.4, 0.22, '#d9d6ca', 0, 0.2, -0.02, 'paint', 0.03)
        for (const u of [-0.19, 0.19]) for (const v of [-0.12, 0.16]) k.cyl(0.035, 0.035, 0.06, '#7d7a6e', u, 0.05, v, 'metal', 0, 0, 0, 6)
      })
    }
    k.torus(R * 0.71, 0.07, '#c4c0b0', 0, 2.1 + R * 0.707, 0, 'paint', Math.PI / 2, 0, 0, 64)
    k.cyl(0.9, 1, 0.5, '#e08a22', 0, 2.1 + R + 0.1, 0, 'paint', 0, 0, 0, 32)
    // achievement board
    k.at(0.35, 6.02, -2.75, 0, () => {
      k.box(3.3, 1.72, 0.12, '#4a2c18', 0, 0, -0.1, 'wood', 0.03)
      for (const [w, h, y, { title: a, sub: b }] of [[3, 0.7, 0.4, signs.plaques[0]], [3, 0.7, -0.4, signs.plaques[1]]] as const)
        engraved(k, w, h, (W, H) => [{ text: a, x: W / 2, y: H * 0.41, size: H * 0.42, max: W * 0.84, track: 0.02 }, { text: b, x: W / 2, y: H * 0.74, size: H * 0.21, max: W * 0.8, track: 0.06, bold: 0.045 }], 0, y, -0.02, { glow: 0.12, px: 300 })
      for (const x of [-1.3, 1.3]) k.tube([[x, 0.86, -0.1], [x * 0.9, 1.5, 0.2]], 0.025, '#5b4a30', 'metal', 4)
    })
    tunnel(k, R)
  })
  // his portrait, taken under water; the dry one is in the panel that opens on a scan
  const photo = flat()
  k.at(X, Y, Z, 0.35, () => k.at(4.3, 0, 0.3, -0.4, () => {
    k.box(1.98, 2.18, 0.1, BRONZE, 0, 4.5, 0, 'metal', 0.03)
    const m = k.panel(1.78, 1.977, photo, 0, 4.5, 0.06, { glow: 0.7 }).material
    void picture('/anshul-kumar-underwater.jpg').then((t) => {
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      // a little closer in, so the face reads from outside the dome
      t.repeat.set(0.78, 0.78)
      t.offset.set(0.11, 0.14)
      m.map = m.emissiveMap = t
    }).catch(() => {})
    k.cyl(0.04, 0.04, 1.4, BRONZE, 0, 2.95, -0.03, 'metal')
    k.cyl(0.4, 0.45, 0.07, BRONZE, 0, 2.29, -0.03, 'metal', 0, 0, 0, 32)
  }))
  const dx = Math.cos(WAY), dz = Math.sin(WAY)
  const glass = new THREE.Mesh(
    cut(new THREE.SphereGeometry(R - 0.02, 144, 48, 0, Math.PI * 2, 0, Math.PI / 2), (x, y, z) => x * dx + z * dz > 0 && Math.hypot(x * dz - z * dx, y + 2.1 - TY) < OUT),
    new THREE.MeshPhysicalMaterial({ color: '#cfeee6', transparent: true, opacity: 0.1, roughness: 0.04, metalness: 0, clearcoat: 1, depthWrite: false }),
  )
  glass.position.set(X, Y + 2.1, Z)
  glass.rotation.y = 0.35
  const lamp = new THREE.PointLight('#ffcf94', 13, 26, 1.2)
  lamp.position.set(X + 0.6, Y + 6.6, Z + 1.5)
  group.add(glass)
  LAMPS.push(lamp)
  solids.push({ x: X, z: Z, hx: 6.8, hz: 6.8, top: Y + 9.6 }, { x: QUARTERS[0], z: QUARTERS[1], hx: 3.3, hz: 3.3, top: Y + 7.4 }, { x: X - 7.6, z: Z - 2.2, hx: 1.8, hz: 2.4, top: Y + 5.6 })
}

/** Lights of three places that never see each other. One real light stands in for whichever is nearest:
 *  every light in the scene is paid for by every pixel. */
const LAMPS: THREE.PointLight[] = []
export const BIG = 1.55 // the beacon is a landmark: it has to read from across the basin
function beacon(k: Kit, q: Kit, solids: Solid[]) {
  const [X, Y, Z] = BEACON
  k.pose(new THREE.Matrix4().makeScale(BIG, BIG, BIG).setPosition(X, Y, Z), () => {
    k.cyl(5, 5.8, 1, MARBLE[1], 0, 0.3, 0, 'stone', 0, 0, 0, 48)
    k.cyl(4, 4.6, 0.8, MARBLE[2], 0, 1.1, 0, 'stone', 0, 0, 0, 48)
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5; k.tube([[Math.cos(a) * 3, 1.4, Math.sin(a) * 3], [Math.cos(a) * 1.5, 6, Math.sin(a) * 1.5], [Math.cos(a) * 0.35, 12, Math.sin(a) * 0.35]], 0.16, '#d98a24', 'paint', 12) }
    for (let i = 1; i < 6; i++) k.torus(2.75 - i * 0.44, 0.07, '#d98a24', 0, 1.4 + i * 2, 0, 'paint', Math.PI / 2, 0, 0, 32)
    k.cyl(0.07, 0.07, 5, '#dcd8c8', 0, 14, 0, 'metal')
    k.geo(new THREE.SphereGeometry(1.8, 32, 12, 0, Math.PI * 2, 0, 0.9), '#c4c0b0', 'paint', 1.3, 8.6, 1, 2.2, 0, -0.3)
    // console
    q.pose(new THREE.Matrix4().makeScale(BIG, BIG, BIG).setPosition(X, Y, Z), () => q.box(3, 1.9, 1.4, '#6f7f5c', 0, 3, 3, 'paint', 0.12))
    k.box(3.5, 0.62, 1.9, '#5f6a63', 0, 1.75, 3, 'paint', 0.04)
    for (const x of [-1.6, 1.6]) for (const z of [2.2, 3.8]) k.cyl(0.07, 0.07, 0.1, '#3a3a34', x, 2.08, z, 'metal', 0, 0, 0, 6)
    for (const s of [-1, 1]) k.cyl(0.06, 0.06, 3.4, '#5b5a4c', s * 1.5, 3.5, 2.12, 'metal')
    k.box(3.5, 1.06, 0.07, '#3a4640', 0, 4.9, 2.2, 'metal', 0.02)
    const board: [number, number][] = [[0.03, 0.1], [0.97, 0.1], [0.03, 0.9], [0.97, 0.9], [0.5, 0.06]]
    face(k, stencil(3.4, 0.96, 260, (W, H) => [
      { text: signs.beacon.title, x: W / 2, y: H * 0.41, size: H * 0.68, max: W * 0.8, font: STENCIL, weight: '800', track: 0.08 },
      { text: signs.beacon.sub, x: W / 2, y: H * 0.79, size: H * 0.22, max: W * 0.7, font: STENCIL, weight: '800', track: 0.18 },
    ], { bolts: board, frame: 0.022 }), { kind: 'enamel', w: 3.4, h: 0.96, col: '#12343c', second: '#e2cf9b', glow: 0.3 }, 0, 4.9, 2.24)
    for (const [u, v] of board) k.ball(0.035, '#4a4436', (u - 0.5) * 3.4, 4.9 + (v - 0.5) * 0.96, 2.245, 'metal', 1, 1, 0.6)
  })
  // it tapers, so what stops you tapers with it
  solids.push({ x: X, z: Z, hx: 5.4, hz: 5.8, top: Y + 5 }, { x: X, z: Z, hx: 2.8, hz: 3, top: Y + 8.5 }, { x: X + 1, z: Z + 0.6, hx: 2.6, hz: 2.6, top: Y + 14 }, { x: X, z: Z, hx: 0.7, hz: 0.7, top: Y + 21 })
  // a paved round about it, and lamps that lead in from the canyon
  for (let r = 0; r < 3; r++) {
    const R = 11.6 + r * 2.7, n = 22 + r * 5
    for (let i = 0; i < n; i++) if (rnd() < 0.86) { const a = ((i + (r % 2) / 2) / n) * 6.283, x = X + Math.cos(a) * R, z = Z + Math.sin(a) * R; k.box((R * 6.283) / n - 0.16, 0.34, 2.5, pick(MARBLE), x, floorAt(x, z) + 0.06, z, 'stone', 0.06, rnd(-0.03, 0.03), Math.PI / 2 - a, rnd(-0.03, 0.03)) }
  }
  const post = (x: number, z: number) => {
    const y = floorAt(x, z)
    k.cyl(0.5, 0.7, 0.6, MARBLE[1], x, y + 0.2, z, 'stone', 0, 0, 0, 20)
    k.cyl(0.1, 0.15, 4.2, VERDIGRIS, x, y + 2.4, z, 'metal')
    k.torus(0.42, 0.06, BRONZE, x, y + 4.6, z, 'metal', Math.PI / 2, 0, 0, 24)
    k.ball(0.36, '#ffcf8c', x, y + 4.9, z, 'lit')
    k.geo(new THREE.ConeGeometry(0.55, 0.5, 14), BRONZE, 'metal', x, y + 5.5, z)
  }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; post(X + Math.cos(a) * 20.5, Z + Math.sin(a) * 20.5) }
  for (const z of [-306, -318, -330]) for (const s of [-1, 1]) post(4 + s * 9.5, z)
}

/** keep a lane open wherever the sub travels low */
function nearRoute(x: number, z: number) {
  for (let i = 1; i < ROUTE.length; i++) {
    const [ax, , az] = ROUTE[i - 1], [bx, , bz] = ROUTE[i], dx = bx - ax, dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 4.5) return true
  }
  return false
}

function wild(k: Kit, z0: number, z1: number, deep: number, spread = 1, spots?: Spot[]) {
  const L = z0 - z1, side = () => pick([-1, 1])
  const clear = (x: number, z: number) => {
    if (Math.hypot(x - HAB[0], z - HAB[2]) < 12 || Math.hypot(x + 35, z + 262) < 12) return false
    if (Math.hypot(x - BEACON[0], z - BEACON[2]) < 22.5) return false
    if (Math.abs(x) < 17 && z < -186 && z > -224) return false
    if (z < -99 && z > -124 && x > -15 && x < 27) return false
    if (Math.hypot(x - BERTH.x, z - BERTH.z) < 23 && Math.abs((x - BERTH.x) * Math.sin(BERTH.yaw) + (z - BERTH.z) * Math.cos(BERTH.yaw)) < 8.5) return false
    return !nearRoute(x, z)
  }
  const place = (n: number, f: (x: number, y: number, z: number) => void, a: number, b: number) => {
    for (let i = 0; i < n; i++) { const x = side() * rnd(a, b) * spread, z = rnd(z1, z0); if (clear(x, z)) f(x, floorAt(x, z), z) }
  }
  const GLOW = ['#59e0c0', '#4fb6e8', '#f2c14e']
  const stone = (x: number, y: number, z: number, s: number, tall?: number) => (spots ? void spots.push({ kind: 'rock', x, y, z, s }) : rock(k, x, y, z, s, tall))
  place(L * 0.32, (x, y, z) => stone(x, y, z, rnd(0.6, 3)), 13, 34)
  place(L * 0.18, (x, y, z) => stone(x, y - 1, z, rnd(3, 7), rnd(0.8, 1.7)), 33, 44)
  place(L * (deep > 0.6 ? 0.35 : 0.95), (x, y, z) => { const s = rnd(0.7, 1.7); if (spots) spots.push({ kind: 'coral', x, y, z, s }); else coral(k, x, y, z, s) }, deep > 0 ? 3 : 5.6, 20)
  if (deep > 0.3) place(L * 0.7, (x, y, z) => coral(k, x, y, z, rnd(0.8, 2.2), pick(GLOW)), 4, 26)
  place(L * (deep > 0.6 ? 0.16 : 0.42), (x, y, z) => spots ? void spots.push({ kind: 'weed', x, y, z, s: rnd(2.4, 8) }) : weed(k, x, y, z, rnd(2, deep ? 8 : 6), deep > 0.3 ? ['#2f5a4c', '#3f7058', '#294a48'] : undefined), 6.4, 26)
}

function sand(lite: boolean) {
  // 60 in front of the gate, to well past K-129
  const W = 170, H = 1200, g = new THREE.PlaneGeometry(W, H, 144, 1000).rotateX(-Math.PI / 2).translate(0, 0, 60 - H / 2)
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color()
  const shallow = new THREE.Color('#c2c6b8'), low = new THREE.Color('#7f929f'), cliff = new THREE.Color('#5f7480')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = floorAt(x, z)
    p.setY(i, y)
    const steep = THREE.MathUtils.smoothstep(Math.abs(x), valley(z) - 4, valley(z) + 6) * 0.8 + Math.min(0.5, Math.abs(baseFloor(z + 1) - baseFloor(z - 1)) * 0.35)
    c.copy(shallow).lerp(low, THREE.MathUtils.smoothstep(-y, 0, 60)).lerp(cliff, Math.min(1, steep))
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  const old = () => { const map = canvasTexture(1024, 1024, (q, w, h) => {
    q.fillStyle = '#eee'
    q.fillRect(0, 0, w, h)
    for (let i = 0; i < 50000; i++) { const v = rnd(150, 255); q.fillStyle = `rgba(${v},${v},${v},.35)`; q.fillRect(rnd(w), rnd(h), 2, 2) }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(21, 147.5)
  return underwaterMaterial(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1 })) }
  // the drawn sand used this many random numbers; the city after it depends on them
  if (!OLD) for (let i = 0; i < 150000; i++) rnd()
  // one floor, drawn in strips: only those in view cost anything
  const mat = OLD ? old() : seabedMaterial(lite), all = g.index!, bed = new THREE.Group(), ROWS = 25, row = 144 * 6
  for (let r = 0; r < 1000; r += ROWS) {
    const s = new THREE.BufferGeometry(), box = new THREE.Box3(), v = new THREE.Vector3()
    for (const k of Object.keys(g.attributes)) s.setAttribute(k, g.attributes[k])
    s.setIndex(new THREE.BufferAttribute(all.array.slice(r * row, (r + ROWS) * row), 1))
    for (let i = r * 145; i < (r + ROWS + 1) * 145; i++) box.expandByPoint(v.fromBufferAttribute(p, i))
    s.boundingBox = box
    s.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
    const m = new THREE.Mesh(s, mat)
    m.receiveShadow = true
    m.matrixAutoUpdate = false
    m.userData.murk = true
    bed.add(m)
  }
  bed.add(farBed(mat, W / 2, 60 - H))
  return bed
}

/** Builds zone by zone, yielding between them so the title screen stays alive. */
export async function buildWorld(onProgress: (p: number) => void, alive: () => boolean, lite = false): Promise<World | null> {
  reseed(7)
  const group = new THREE.Group(), solids: Solid[] = [], spots: Spot[] = [], wilds: Spot[] = []
  let rings: THREE.Object3D[] = [], first = new THREE.Object3D(), ribs = new THREE.Object3D(), far = new THREE.Object3D()
  const simple = new Kit()
  const zone = (fn: (k: Kit) => void | Work, built = OLD) => function* (): Work { const k = new Kit(); if (!built) k.wild = wilds; const more = fn(k); if (more) yield* more; yield; group.add(k.build(24)) }
  const beaconLamp = new THREE.MeshBasicMaterial({ color: '#ff5a36' })
  const wreckLamp = new THREE.PointLight('#ffb866', 0, 24, 1.3)
  wreckLamp.position.set(WRECK[0] - 0.9, WRECK[1] + 2.2, WRECK[2] + 1.6)
  LAMPS.length = 0
  LAMPS.push(wreckLamp)
  const steps: (() => void | Work)[] = [
    () => void group.add(sand(lite)),
    zone((k) => gate(k, solids, lite)),
    zone((k) => avenue(k, solids)),
    zone((k) => wild(k, 24, -30, 0)),
    zone((k) => wild(k, -30, -88, 0)),
    () => { const a = armillary(solids); rings = a.rings; group.add(a.g) },
    zone((k) => wreck(k, solids, !OLD)),
    zone((k) => { wild(k, -90, -155, 0.2, 1, OLD ? undefined : spots); reseed(1753848134) }),
    zone((k) => temple(k, solids)),
    zone((k) => wild(k, -155, -235, 0.5)),
    zone((k) => habitat(k, simple, group, solids)),
    zone((k) => beacon(k, simple, solids)),
    () => void group.add(simple.build()),
    zone((k) => wild(k, -235, -300, 0.7)),
    zone((k) => wild(k, -300, EDGE + 6, 1, 1.7)),
    zone((k) => { ribs = abyss(k, solids, beaconLamp) }),
    zone((k) => { first = plain(k, solids) }),
    () => void group.add(far = outer(solids, wilds, beaconLamp)),
  ]
  for (let i = 0; i < steps.length; i++) {
    const work = steps[i]()
    if (work) await bitByBit(work, alive)
    if (!alive()) return null
    onProgress((i + 1) / steps.length)
    await new Promise((r) => setTimeout(r))
    if (!alive()) return null
  }
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42 * BIG, 20, 14), beaconLamp)
  bulb.position.set(BEACON[0], BEACON[1] + 16.7 * BIG, BEACON[2])
  group.add(bulb)
  // and the light it throws over the basin
  const glow = new THREE.PointLight('#ffb37a', 120, 52, 1.35)
  glow.position.set(BEACON[0] - 3, BEACON[1] + 15, BEACON[2] + 12)
  LAMPS.push(glow)
  return { group, solids, rings, beaconLamp, wreckLamp, lamps: LAMPS, spots, wild: wilds, first, ribs, landmarks: [far], simple: simple.group,
    spare: (ship) => atOnce(zone((k) => {
      if (ship) wreck(k, [], false)
      for (const s of ship ? spots : wilds) if (s.kind === 'rock') rock(k, s.x, s.y, s.z, s.s, s.tall); else if (s.kind === 'weed') weed(k, s.x, s.y, s.z, s.s); else if (s.kind === 'coral') coral(k, s.x, s.y, s.z, s.s, s.glow)
    }, true)()),
  }
}
