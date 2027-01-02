import * as THREE from 'three'
import { MARBLE, VERDIGRIS, coral, rock, shaft, weed } from './parts'
import { Kit, pick, reseed, rnd } from './kit'
import { floorAt } from './layout'
import { scroll, type Work } from './sculpt'
import { guardian } from './statues'
import type { Solid } from './world'

/* The way into the city: a palace gate under gilded domes, at the head of a broad stair. Its two
 * carved doors are as tall as a house and stand half open, with a bronze giant on guard at each side. */

const GOLD = '#d09a48', STONE = ['#c9c8ba', '#b9bcae', '#aeb5a6']
const HALF = 6.6, SPRING = 14, C = 3 // the pointed arch: half width, where it starts to curve, how pointed
const FLOOR = 1.1, BACK = -9.2
/** the gatehouse: half width, where the gable starts, where it ends */
const W = 13.2, EAVES = 22.6, TOP = 33

/** the line of the arch, `off` outside the opening */
function arch(off: number, n = 14) {
  const R = HALF + C + off, end = Math.acos(C / R), right: number[][] = []
  for (let i = 0; i <= n; i++) { const a = (i / n) * end; right.push([Math.cos(a) * R - C, SPRING + Math.sin(a) * R]) }
  return [[HALF + off, FLOOR], [HALF + off, (FLOOR + SPRING) / 2], ...right, ...right.slice(0, -1).reverse().map(([x, y]) => [-x, y]), [-HALF - off, (FLOOR + SPRING) / 2], [-HALF - off, FLOOR]]
}
function pierced(outline: number[][], depth: number) {
  const s = new THREE.Shape()
  outline.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)))
  for (const [x, y] of arch(0, 22)) s.lineTo(x, y)
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 }), uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 21 + 0.5, uv.getY(i) / 21) // the stone keeps its grain
  return g
}

/** drum and onion dome, ribbed in gilt, with a lantern and a spike */
function dome(k: Kit, x: number, y: number, z: number, r: number, h: number) {
  const N = 12
  k.cyl(r * 1.16, r * 1.24, r * 0.22, STONE[0], x, y + r * 0.11, z, 'stone', 0, 0, 0, 40)
  k.cyl(r * 0.94, r * 0.94, h, STONE[2], x, y + h / 2, z, 'stone', 0, 0, 0, 40)
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.283, b = a + Math.PI / N
    k.geo(shaft(r * 0.085, h * 0.86, false), STONE[0], 'stone', x + Math.cos(a) * r, y + r * 0.2 + h * 0.43, z + Math.sin(a) * r)
    // tall dark windows between the columns
    k.box(r * 0.24, h * 0.52, r * 0.1, '#152a30', x + Math.cos(b) * r * 0.93, y + h * 0.5, z + Math.sin(b) * r * 0.93, 'plain', 0.02, 0, Math.PI / 2 - b, 0)
    k.cyl(r * 0.12, r * 0.12, r * 0.1, '#152a30', x + Math.cos(b) * r * 0.93, y + h * 0.76, z + Math.sin(b) * r * 0.93, 'plain', Math.PI / 2, 0, b - Math.PI / 2, 14)
  }
  let t = y + h
  for (const [w, d, c, m] of [[1.12, 0.12, STONE[0], 'stone'], [1.2, 0.1, STONE[1], 'stone'], [1.24, 0.05, GOLD, 'metal'], [1.08, 0.16, STONE[0], 'stone'], [1.12, 0.05, GOLD, 'metal']] as const) { k.cyl(r * w, r * (w - 0.04), r * d, c, x, t + (r * d) / 2, z, m, 0, 0, 0, 48); t += r * d }
  // onion profile
  const line = new THREE.CatmullRomCurve3([[1.0, 0], [1.1, 0.24], [1.08, 0.52], [0.9, 0.86], [0.6, 1.14], [0.3, 1.36], [0.12, 1.58], [0.05, 1.8]].map(([a, b]) => new THREE.Vector3(a * r, b * r, 0))).getPoints(30)
  k.geo(new THREE.LatheGeometry(line.map((p) => new THREE.Vector2(p.x, p.y)), 48), VERDIGRIS, 'metal', x, t, z)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 6.283
    k.tube(line.filter((_, j) => j % 3 === 0).map((p) => [x + Math.cos(a) * p.x * 1.01, t + p.y, z + Math.sin(a) * p.x * 1.01]), r * 0.022, GOLD, 'metal', 16)
  }
  for (const j of [9, 17]) k.torus(line[j].x * 1.01, r * 0.03, GOLD, x, t + line[j].y, z, 'metal', Math.PI / 2, 0, 0, 48)
  // gilt cap
  k.geo(new THREE.LatheGeometry(line.slice(19).map((p) => new THREE.Vector2(p.x * 1.03 + 0.01, p.y)), 32), GOLD, 'metal', x, t, z)
  t += r * 1.8
  k.cyl(r * 0.025, r * 0.045, r * 0.6, GOLD, x, t + r * 0.25, z, 'metal')
  for (const [q, s] of [[0.06, 0.1], [0.27, 0.065]]) k.ball(r * s, GOLD, x, t + r * q, z, 'metal')
  k.geo(new THREE.ConeGeometry(r * 0.04, r * 0.3, 8), GOLD, 'metal', x, t + r * 0.68, z)
}

/** a column big enough to lose the top of */
function giant(k: Kit, x: number, z: number, h: number, r: number, broken = false) {
  const y = floorAt(x, z) - 0.5
  k.box(r * 3, 1.1, r * 3, STONE[1], x, y + 0.5, z, 'stone', 0.1)
  k.torus(r * 1.12, r * 0.2, STONE[0], x, y + 1.25, z, 'stone', Math.PI / 2, 0, 0, 40)
  k.geo(shaft(r, h, broken), STONE[1], 'stone', x, y + 1.3 + h / 2, z)
  for (const q of [0.34, 0.7]) {
    k.cyl(r * 1.06, r * 1.06, r * 0.5, STONE[0], x, y + 1.3 + h * q, z, 'stone', 0, 0, 0, 40)
    for (const e of [-1, 1]) k.torus(r * 1.06, r * 0.07, GOLD, x, y + 1.3 + h * q + e * r * 0.26, z, 'metal', Math.PI / 2, 0, 0, 40)
  }
  if (broken) return
  let t = y + 1.3 + h
  for (const [w, d] of [[1.0, 0.2], [1.25, 0.28], [1.12, 0.16], [1.5, 0.42], [1.34, 0.18], [1.7, 0.4]]) { k.cyl(r * w, r * (w - 0.14), r * d, STONE[0], x, t + (r * d) / 2, z, 'stone', 0, 0, 0, 40); t += r * d }
  k.torus(r * 1.52, r * 0.06, GOLD, x, t - r * 0.62, z, 'metal', Math.PI / 2, 0, 0, 48)
}

function front(k: Kit, z: number, face: 1 | -1) {
  const at = z + face * 0.08
  // mouldings that follow the arch
  for (const [off, r, c, m] of [[0.12, 0.13, GOLD, 'metal'], [0.42, 0.2, STONE[0], 'stone'], [0.74, 0.08, GOLD, 'metal'], [1.05, 0.24, STONE[0], 'stone'], [1.38, 0.1, GOLD, 'metal']] as const) k.tube(arch(off).map(([x, y]) => [x, y, at + face * r * 0.5]), r, c, m, 90)
  for (const [x, y] of new THREE.CatmullRomCurve3(arch(0.9, 14).map(([x, y]) => new THREE.Vector3(x, y, 0))).getSpacedPoints(70).map((p) => [p.x, p.y])) k.ball(0.1, GOLD, x, y, at + face * 0.2, 'metal')
  // raking cornice, with leaves climbing it
  const rise = TOP - EAVES, L = Math.hypot(W, rise), a = Math.atan2(rise, W)
  for (const q of [-1, 1]) {
    const cx = (q * W) / 2, cy = (TOP + EAVES) / 2
    k.box(L + 0.6, 0.75, 1.4, STONE[0], cx, cy + 0.1, z, 'stone', 0.08, 0, 0, -q * a)
    k.box(L + 0.2, 0.4, 1, STONE[1], cx - q * 0.3, cy - 0.45, z + face * 0.1, 'stone', 0.05, 0, 0, -q * a)
    for (const o of [0.55, -0.85]) k.tube([[q * (W + 0.1), EAVES - 0.1 + o, z + face * 0.66], [0, TOP + 0.05 + o, z + face * 0.66]], 0.1, GOLD, 'metal', 2)
    for (let i = 1; i < 11; i++) {
      const t = i / 11, x = q * W * (1 - t), y = EAVES + 0.45 + rise * t
      k.tube([[x, y, z], [x + q * 0.12, y + 0.7, z], [x + q * 0.52, y + 0.95, z], [x + q * 0.7, y + 0.62, z]], 0.11, GOLD, 'metal', 10)
    }
    // tall shafts either side of the opening
    for (const dx of [9.1, 11.9]) {
      k.box(1.8, 1, 1.7, STONE[0], q * dx, FLOOR + 0.5, z + face * 0.7, 'stone', 0.06)
      k.geo(shaft(0.6, 18.4, false), STONE[1], 'stone', q * dx, FLOOR + 10.2, z + face * 0.7)
      for (const y of [FLOOR + 1.2, 7.4, 13.8, FLOOR + 19.2]) k.torus(0.65, 0.12, GOLD, q * dx, y, z + face * 0.7, 'metal', Math.PI / 2, 0, 0, 28)
      k.cyl(1.12, 0.6, 1, STONE[0], q * dx, 21, z + face * 0.7, 'stone', 0, 0, 0, 28)
      k.box(2.2, 0.42, 2, STONE[0], q * dx, 21.7, z + face * 0.65, 'stone', 0.05)
    }
    for (let i = 0; i < 5; i++) k.tube(scroll(q * 10.5, 19 - i * 3.3, 0.62, 2.1, i % 2 ? q as 1 | -1 : (-q) as 1 | -1, 1.57, (u, v) => [u, v, at + face * 0.05]), 0.065, GOLD, 'metal', 60)
  }
  // medallion in the gable: a trident inside a ring of waves
  const y = 27.9, s = 1.3
  k.cyl(1.5 * s, 1.5 * s, 0.3, STONE[0], 0, y, at, 'stone', Math.PI / 2, 0, 0, 48)
  k.torus(1.5 * s, 0.14, GOLD, 0, y, at + face * 0.16, 'metal', 0, 0, 0, 56)
  k.torus(0.98 * s, 0.07, GOLD, 0, y, at + face * 0.16, 'metal', 0, 0, 0, 48)
  for (let i = 0; i < 12; i++) { const t = (i / 12) * 6.283; k.tube(scroll(Math.cos(t) * 1.23 * s, y + Math.sin(t) * 1.23 * s, 0.25, 1.1, 1, t, (u, v) => [u, v, at + face * 0.18]), 0.04, GOLD, 'metal', 16) }
  k.tube([[0, y - 1, at + face * 0.2], [0, y + 1, at + face * 0.2]], 0.08, GOLD, 'metal', 2)
  k.tube([[-0.55, y + 0.8, at + face * 0.2], [-0.52, y + 0.15, at + face * 0.2], [0, y - 0.1, at + face * 0.2], [0.52, y + 0.15, at + face * 0.2], [0.55, y + 0.8, at + face * 0.2]], 0.07, GOLD, 'metal', 20)
  for (const q of [-1, 1]) k.tube(scroll(q * 4.1, 25.9, 1, 2.2, q as 1 | -1, 1.57, (u, v) => [u, v, at + face * 0.05]), 0.08, GOLD, 'metal', 60)
  k.geo(new THREE.LatheGeometry([[0, 0], [0.5, 0.05], [0.3, 0.35], [0.42, 0.7], [0.18, 1.15], [0.05, 2.2], [0, 2.3]].map(([a, b]) => new THREE.Vector2(a * 1.4, b * 1.4)), 20), GOLD, 'metal', 0, TOP + 0.5, z)
}

/** how wide one door is, and how far it stands open */
const DOOR = HALF - 0.08, AJAR = 1.17
/** The left door, hinged at x = 0 and reaching to +x, carved on the side that faces out (+z). Together the two
 *  make one picture: a great ring of waves where they meet, and sea-grass curling up and down from it. */
function door(k: Kit) {
  const R = HALF + C, rim = (x: number) => SPRING - FLOOR + Math.sqrt(R * R - (HALF - x + C) ** 2), D = 0.55, F = D + 0.05
  const edge = (off: number, n = 16) => [[off, off], [DOOR - off, off], [DOOR - off, rim(DOOR - off) - off * 1.2], ...Array.from({ length: n }, (_, i) => { const x = DOOR - off - ((DOOR - 2 * off) * (i + 1)) / n; return [x, rim(x) - off * 1.1] })]
  const slab = (pts: number[][], d: number, col: string, z: number) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); k.geo(new THREE.ExtrudeGeometry(s, { depth: d, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 }), col, 'metal', 0, 0, z) }
  const OLD = '#8a6c3e', DULL = '#4d7568'
  slab(edge(0.03), D, DULL, 0)
  const loop = (off: number, r: number, col: string, z = F) => { const e = edge(off); for (let i = 0; i < e.length; i++) k.tube([e[i], e[(i + 1) % e.length]].map(([x, y]) => [x, y, z]), r, col, 'metal', 1) }
  for (const y of [5, 12.5]) k.box(DOOR - 0.5, 0.5, 0.16, OLD, DOOR / 2, y, -0.08, 'metal', 0.03)
  loop(0.22, 0.17, OLD); loop(0.62, 0.07, GOLD); loop(0.3, 0.16, OLD, -0.05)
  for (let y = 0.9; y < 21; y += 0.95) for (const x of [0.42, DOOR - 0.42]) if (y < rim(x) - 0.6) k.ball(0.1, GOLD, x, y, F, 'metal', 1, 1, 0.7)
  // the ring: half of it on each door
  const X = DOOR - 0.12, Y = 9.6, half = (r: number, t: number, col: string) => k.tube(Array.from({ length: 33 }, (_, i) => { const a = Math.PI / 2 + (i / 32) * Math.PI; return [X + Math.cos(a) * r, Y + Math.sin(a) * r, F] }), t, col, 'metal', 48)
  half(5.1, 0.2, OLD); half(4.65, 0.07, GOLD); half(3.3, 0.07, GOLD); half(2.9, 0.16, OLD); half(1.25, 0.12, GOLD)
  for (let i = 0; i < 7; i++) { const a = Math.PI / 2 + ((i + 0.5) / 7) * Math.PI; k.tube(scroll(X + Math.cos(a) * 3.97, Y + Math.sin(a) * 3.97, 0.6, 1.9, 1, a, (u, v) => [u, v, F]), 0.075, GOLD, 'metal', 40) }
  for (let i = 0; i < 6; i++) { // spear points round the boss
    const a = Math.PI / 2 + ((i + 0.5) / 6) * Math.PI, at = (r: number, b: number) => [X + Math.cos(a + b) * r, Y + Math.sin(a + b) * r, F]
    k.tube([at(1.4, 0), at(2.75, 0)], 0.07, GOLD, 'metal', 1)
    k.tube([at(1.5, -0.16), at(2.0, -0.17), at(2.7, 0)], 0.05, OLD, 'metal', 8); k.tube([at(1.5, 0.16), at(2.0, 0.17), at(2.7, 0)], 0.05, OLD, 'metal', 8)
  }
  // sea-grass: a stem with curls to both sides, above the ring and below it
  for (const [from, to] of [[4.2, 0.9], [15, 20.6]]) {
    const dir = Math.sign(to - from), sway = (t: number) => 3.5 + Math.sin(t * 3) * 0.7 * dir
    const y = (t: number) => from + (to - from) * t
    k.tube(Array.from({ length: 12 }, (_, i) => [sway(i / 11), y(i / 11), F]), 0.1, OLD, 'metal', 24)
    const n = dir > 0 ? 5 : 3
    for (let i = 0; i < n; i++) for (const q of [-1, 1] as const) {
      const t = (i + 0.35 + (q > 0 ? 0.3 : 0)) / n, r = dir > 0 ? 0.72 - i * 0.05 : 0.62, x = sway(t) + q * (r + 0.55), v = y(t) + dir * 0.25
      if (v + r > rim(Math.max(0.3, x - r)) - 0.9 || x + r > DOOR - 0.7 || x - r < 0.7) continue
      k.tube([[sway(t), y(t) - dir * 0.3, F], [sway(t) + q * 0.3, y(t) - dir * 0.45, F], ...scroll(x, v, r, 1.9, (q * dir) as 1 | -1, -dir * 1.57, (a, b) => [a, b, F])], 0.07, GOLD, 'metal', 50)
    }
  }
  // the ring to pull it by, twice as high as a submarine
  k.cyl(0.34, 0.42, 0.3, GOLD, DOOR - 1.15, 5.6, F + 0.1, 'metal', Math.PI / 2, 0, 0, 24)
  k.torus(0.62, 0.1, GOLD, DOOR - 1.15, 5.0, F + 0.26, 'metal', 0.12, 0, 0, 36)
}

export function* gate(k: Kit, solids: Solid[], lite = false): Work {
  // gatehouse: a front, a back, and a high hall between them where the doors swing
  const gable = [[-W, FLOOR], [-W, EAVES], [0, TOP], [W, EAVES], [W, FLOOR]]
  k.geo(pierced(gable, 1.7), STONE[2], 'stone', 0, 0, -1.7)
  k.geo(pierced(gable, 1.4), STONE[2], 'stone', 0, 0, BACK)
  const deep = -BACK - 2.9, mid = BACK + 1.3 + deep / 2
  for (const q of [-1, 1]) k.box(W - 7.6, 24, deep, STONE[2], (q * (W + 6.4)) / 2, FLOOR + 12, mid, 'stone', 0.05)
  k.box(W * 2 - 1, 1.6, deep, STONE[2], 0, 25.3, mid, 'stone', 0.05)
  front(k, 0, 1)
  front(k, BACK, -1)
  yield
  const leaf = new Kit()
  door(leaf)
  k.at(HALF, FLOOR, -1.75, -AJAR, () => k.twin(leaf))
  k.at(-HALF, FLOOR, -1.75, AJAR, () => k.take(leaf))
  for (const q of [-1, 1]) for (const y of [2.4, 8, 13.4]) k.cyl(0.3, 0.3, 1.3, GOLD, q * (HALF - 0.05), y, -1.95, 'metal')
  yield
  // floor of the passage and the two stairs
  k.box(17, FLOOR, -BACK + 3.6, STONE[1], 0, FLOOR / 2, BACK / 2 + 1, 'stone', 0.05)
  for (let i = 0; i < 6; i++) {
    const y = FLOOR * (1 - (i + 1) / 7)
    k.box(17 + i * 0.5, y + 0.3, 1.5, MARBLE[i % 2 ? 1 : 2], 0, (y - 0.3) / 2, 3.4 + i * 1.25, 'stone', 0.04)
    if (i < 4) k.box(15, FLOOR * (1 - (i + 1) / 5) + 0.3, 0.9, MARBLE[i % 2 ? 1 : 2], 0, (FLOOR * (1 - (i + 1) / 5) - 0.3) / 2, BACK - 1.1 - i * 0.7, 'stone', 0.04)
  }
  yield
  // domes, in tiers
  k.box(11.4, 7, 6, STONE[2], 0, 28.4, BACK / 2, 'stone', 0.1)
  dome(k, 0, 31.4, BACK / 2 - 0.1, 4.7, 4.8)
  for (const [x, z, r, h, top] of [[-17.6, -4.6, 3.3, 5, 19.5], [17.8, -5.2, 3.5, 5.8, 23.5], [-25, -3, 2.3, 3.6, 12], [25.4, -6, 2.5, 4, 15]]) {
    const y = floorAt(x, z) - 0.6
    k.cyl(r * 1.02, r * 1.12, top - y, STONE[2], x, (top + y) / 2, z, 'stone', 0, 0, 0, 40)
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; k.geo(shaft(r * 0.11, top - y - 0.6, false), STONE[1], 'stone', x + Math.cos(a) * r * 1.08, (top + y) / 2, z + Math.sin(a) * r * 1.08) }
    for (const t of [0.3, 0.66, 0.97]) k.torus(r * 1.16, r * 0.05, GOLD, x, y + (top - y) * t, z, 'metal', Math.PI / 2, 0, 0, 40)
    dome(k, x, top, z, r, h)
    solids.push({ x, z, hx: r * 1.1, hz: r * 1.1, top: top + h * 2.6 })
  }
  for (const q of [-1, 1]) dome(k, q * 12.1, 23.1, -1.6, 1.25, 2)
  // jambs and open doors; the vault; the floor
  for (const x of [-8.7, 8.7]) solids.push({ x, z: BACK / 2, hx: 4.5, hz: 5.1, top: 40 })
  solids.push({ x: 0, z: BACK / 2, hx: W, hz: 5.1, top: 40, low: 21 }, { x: 0, z: BACK / 2 + 1, hx: 8.5, hz: 6.2, top: FLOOR })

  // one giant on each side, turned in a little towards whoever is coming up the stair
  const own = new Kit()
  yield* guardian(own, lite)
  for (const [x, z, face] of [[13.6, 7.4, -0.3], [-13.6, 7.4, 0.3]] as const) {
    k.box(8.4, 2, 7.6, STONE[2], x, 0.7, z, 'stone', 0.14, 0, face)
    k.box(7.6, 0.8, 6.8, STONE[0], x, 2, z, 'stone', 0.1, 0, face)
    k.at(x, 2.4, z - 0.3, face, () => (x > 0 ? k.twin(own, 1.36) : k.take(own, 1.36)))
    solids.push({ x, z, hx: 3.6, hz: 3.4, top: 21 })
    const Q = Math.sign(x)
    for (const [dx, dz, r] of [[4.9, 3.2, 1.7], [5.3, -1.6, 2.1], [2.8, 4.9, 1.2], [-3.7, 4.5, 0.75], [5.9, 5.6, 1.4], [-4.2, -3.6, 0.6], [7.6, 1.4, 2.4]]) rock(k, x + Q * dx, floorAt(x + Q * dx, z + dz), z + dz, r, 0.8)
    for (let i = 0; i < 13; i++) { const a = rnd(6.3), d = rnd(4.9, 6.6), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (Math.abs(X) > 8.6) coral(k, X, floorAt(X, Z) + rnd(0.6), Z, rnd(0.8, 1.7)) }
    for (let i = 0; i < 6; i++) { const X = x + Q * rnd(4.4, 7.2), Z = z + rnd(-4, 4.5); weed(k, X, floorAt(X, Z), Z, rnd(2.5, 6)) }
  }
  yield
  // columns that once held a roof over the stair
  for (const [x, z, h, r, b] of [[-22.5, 16, 31, 2, 0], [22.7, 15, 31, 2, 0], [-22.4, 4.4, 24, 1.7, 0], [22.6, 3.6, 13, 1.7, 1]]) {
    giant(k, x, z, h, r, !!b)
    solids.push({ x, z, hx: r * 1.2, hz: r * 1.2, top: b ? 15 : h + 4 })
  }
  // the reef has taken the ground either side of the road
  for (const [x, z, r] of [[8.6, 22.5, 1.3], [11.2, 24.2, 2.2], [14.6, 22.8, 2.6], [7.4, 25.6, 0.8], [-9.4, 23.4, 1.7], [-12.6, 24.6, 2.6], [-7.6, 26, 0.9]]) {
    rock(k, x, floorAt(x, z) - 0.1, z, r, 0.72)
    for (let i = 0; i < 5; i++) { const a = rnd(6.3), d = r * rnd(0.2, 1.1); coral(k, x + Math.cos(a) * d, floorAt(x, z) + Math.max(0, r * 0.62 * (1 - (d / r) ** 2)), z + Math.sin(a) * d, rnd(0.7, 1.5)) }
    weed(k, x + r * 0.8, floorAt(x, z), z - r, rnd(2, 4.5))
  }
  for (const [x, z, a] of [[12.8, 19, 0.4], [-13.6, 21, 1.2], [15.4, 21, 2]]) k.box(1.9, 1.1, 1.5, pick(MARBLE), x, floorAt(x, z) + 0.35, z, 'stone', 0.08, 0.2, a, 0.15)
  // everything beyond the gate keeps the layout it has always had
  reseed(509502890)
}
