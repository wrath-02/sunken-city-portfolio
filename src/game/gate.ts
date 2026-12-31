import * as THREE from 'three'
import { MARBLE, VERDIGRIS, coral, rock, shaft, weed } from './parts'
import { Kit, pick, reseed, rnd } from './kit'
import { floorAt } from './layout'
import { scroll, type Work } from './sculpt'
import { oracle, warden } from './statues'
import type { Solid } from './world'

/* The way into the city: a palace gate under gilded domes, at the head of a
 * broad stair, with two bronze giants standing over everyone who comes in. */

const GOLD = '#d09a48', STONE = ['#c9c8ba', '#b9bcae', '#aeb5a6']
const HALF = 4.6, SPRING = 5.4, C = 2.3 // the pointed arch: half width, where it starts to curve, how pointed
const FLOOR = 1.1, BACK = -8.6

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
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 21 + 0.5, uv.getY(i) / 21)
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
  for (const [x, y] of new THREE.CatmullRomCurve3(arch(0.9, 14).map(([x, y]) => new THREE.Vector3(x, y, 0))).getSpacedPoints(46).map((p) => [p.x, p.y])) k.ball(0.085, GOLD, x, y, at + face * 0.2, 'metal')
  // raking cornice, with leaves climbing it
  const L = Math.hypot(9.6, 7.6), a = Math.atan2(7.6, 9.6)
  for (const q of [-1, 1]) {
    const cx = q * 4.8, cy = 15.5
    k.box(L + 0.5, 0.55, 1.1, STONE[0], cx, cy + 0.1, z, 'stone', 0.08, 0, 0, -q * a)
    k.box(L + 0.2, 0.3, 0.8, STONE[1], cx - q * 0.28, cy - 0.32, z + face * 0.1, 'stone', 0.05, 0, 0, -q * a)
    for (const o of [0.42, -0.62]) k.tube([[q * 9.7, 11.7 + o, z + face * 0.52], [0, 19.35 + o, z + face * 0.52]], 0.075, GOLD, 'metal', 2)
    for (let i = 1; i < 9; i++) {
      const t = i / 9, x = q * 9.6 * (1 - t), y = 12.1 + 7.6 * t
      k.tube([[x, y, z], [x + q * 0.1, y + 0.55, z], [x + q * 0.42, y + 0.75, z], [x + q * 0.55, y + 0.5, z]], 0.09, GOLD, 'metal', 10)
    }
    // slim shafts either side of the opening
    for (const dx of [6.55, 8.5]) {
      k.box(1.25, 0.7, 1.3, STONE[0], q * dx, FLOOR + 0.35, z + face * 0.6, 'stone', 0.06)
      k.geo(shaft(0.42, 9.2, false), STONE[1], 'stone', q * dx, FLOOR + 5.3, z + face * 0.6)
      for (const y of [FLOOR + 0.85, 5, 8.2, FLOOR + 9.7]) k.torus(0.46, 0.09, GOLD, q * dx, y, z + face * 0.6, 'metal', Math.PI / 2, 0, 0, 24)
      k.cyl(0.8, 0.42, 0.7, STONE[0], q * dx, 11.1, z + face * 0.6, 'stone', 0, 0, 0, 24)
      k.box(1.55, 0.3, 1.5, STONE[0], q * dx, 11.6, z + face * 0.55, 'stone', 0.05)
    }
    for (let i = 0; i < 3; i++) k.tube(scroll(q * 7.52, 9.6 - i * 2.1, 0.66, 2.1, i % 2 ? q as 1 | -1 : (-q) as 1 | -1, 1.57, (u, v) => [u, v, at + face * 0.05]), 0.055, GOLD, 'metal', 60)
  }
  // medallion in the gable: a trident inside a ring of waves
  const y = 14.9
  k.cyl(1.5, 1.5, 0.3, STONE[0], 0, y, at, 'stone', Math.PI / 2, 0, 0, 48)
  k.torus(1.5, 0.12, GOLD, 0, y, at + face * 0.16, 'metal', 0, 0, 0, 56)
  k.torus(0.98, 0.06, GOLD, 0, y, at + face * 0.16, 'metal', 0, 0, 0, 48)
  for (let i = 0; i < 12; i++) { const t = (i / 12) * 6.283; k.tube(scroll(Math.cos(t) * 1.23, y + Math.sin(t) * 1.23, 0.2, 1.1, 1, t, (u, v) => [u, v, at + face * 0.18]), 0.035, GOLD, 'metal', 16) }
  k.tube([[0, y - 0.8, at + face * 0.2], [0, y + 0.8, at + face * 0.2]], 0.06, GOLD, 'metal', 2)
  k.tube([[-0.42, y + 0.62, at + face * 0.2], [-0.4, y + 0.12, at + face * 0.2], [0, y - 0.08, at + face * 0.2], [0.4, y + 0.12, at + face * 0.2], [0.42, y + 0.62, at + face * 0.2]], 0.055, GOLD, 'metal', 20)
  for (const q of [-1, 1]) k.tube(scroll(q * 2.6, 13.7, 0.7, 2.2, q as 1 | -1, 1.57, (u, v) => [u, v, at + face * 0.05]), 0.06, GOLD, 'metal', 60)
  k.geo(new THREE.LatheGeometry([[0, 0], [0.5, 0.05], [0.3, 0.35], [0.42, 0.7], [0.18, 1.15], [0.05, 2.2], [0, 2.3]].map(([a, b]) => new THREE.Vector2(a, b)), 20), GOLD, 'metal', 0, 19.7, z)
}

export function* gate(k: Kit, solids: Solid[]): Work {
  // gatehouse
  const gable = [[-9.4, FLOOR], [-9.4, 11.8], [0, 19.3], [9.4, 11.8], [9.4, FLOOR]]
  k.geo(pierced(gable, 1.7), STONE[2], 'stone', 0, 0, -1.7)
  k.geo(pierced(gable, 1.4), STONE[2], 'stone', 0, 0, BACK)
  k.geo(pierced([[-8.8, FLOOR], [-8.8, 13], [8.8, 13], [8.8, FLOOR]], 5.7), STONE[2], 'stone', 0, 0, BACK + 1.3)
  front(k, 0, 1)
  front(k, BACK, -1)
  yield
  // floor of the passage and the two stairs
  k.box(12.6, FLOOR, -BACK + 3.6, STONE[1], 0, FLOOR / 2, BACK / 2 + 1, 'stone', 0.05)
  for (let i = 0; i < 6; i++) {
    const y = FLOOR * (1 - (i + 1) / 7)
    k.box(12.6 + i * 0.7, y + 0.3, 1.5, MARBLE[i % 2 ? 1 : 2], 0, (y - 0.3) / 2, 3.4 + i * 1.25, 'stone', 0.04)
    if (i < 4) k.box(12.2, FLOOR * (1 - (i + 1) / 5) + 0.3, 0.9, MARBLE[i % 2 ? 1 : 2], 0, (FLOOR * (1 - (i + 1) / 5) - 0.3) / 2, BACK - 1.1 - i * 0.7, 'stone', 0.04)
  }
  yield
  // domes, in tiers
  k.box(8.4, 5.4, 5.2, STONE[2], 0, 15.2, BACK / 2, 'stone', 0.1)
  dome(k, 0, 17.6, BACK / 2 - 0.1, 3.5, 3.6)
  for (const [x, z, r, h, top] of [[-12, -4.6, 2.7, 4, 11.4], [12.2, -5.2, 2.9, 4.6, 14.6], [-18.6, -3, 1.9, 3, 7.2], [18.8, -6, 2.1, 3.4, 9]]) {
    const y = floorAt(x, z) - 0.6
    k.cyl(r * 1.02, r * 1.12, top - y, STONE[2], x, (top + y) / 2, z, 'stone', 0, 0, 0, 40)
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; k.geo(shaft(r * 0.11, top - y - 0.6, false), STONE[1], 'stone', x + Math.cos(a) * r * 1.08, (top + y) / 2, z + Math.sin(a) * r * 1.08) }
    for (const t of [0.3, 0.66, 0.97]) k.torus(r * 1.16, r * 0.05, GOLD, x, y + (top - y) * t, z, 'metal', Math.PI / 2, 0, 0, 40)
    dome(k, x, top, z, r, h)
    solids.push({ x, z, hx: r * 1.1, hz: r * 1.1, top: top + h * 2.6 })
  }
  for (const q of [-1, 1]) dome(k, q * 8.6, 12.2, -1.6, 0.95, 1.5)
  for (const x of [-7.2, 7.2]) solids.push({ x, z: BACK / 2, hx: 2.7, hz: 4.9, top: 30 })
  solids.push({ x: 0, z: BACK / 2, hx: 9.4, hz: 4.9, top: 30, low: 10.2 }, { x: 0, z: BACK / 2 + 1, hx: 6.3, hz: 6, top: FLOOR })

  // the two giants, turned in towards whoever is coming up the stair
  for (const [x, z, face, s, who] of [[-9.4, 10, 0.98, 1.02, oracle], [9.6, 10, -0.92, 1.02, warden]] as const) {
    k.box(6, 1.5, 6, STONE[2], x, 0.5, z, 'stone', 0.14, 0, face)
    k.box(5.4, 0.5, 5.4, STONE[0], x, 1.5, z, 'stone', 0.1, 0, face)
    const own = new Kit()
    yield* who(own)
    k.at(x, 1.72, z, face, () => k.take(own, s))
    solids.push({ x, z, hx: 2.7, hz: 2.7, top: 18 })
    const Q = Math.sign(x)
    for (const [dx, dz, r] of [[3.9, 2.6, 1.7], [4.3, -1.6, 2.1], [2.2, 3.9, 1.2], [-2.9, 3.6, 0.75], [4.9, 5, 1.4], [-3.4, -2.9, 0.6], [6.6, 1.4, 2.4]]) rock(k, x + Q * dx, floorAt(x + Q * dx, z + dz), z + dz, r, 0.8)
    for (let i = 0; i < 13; i++) { const a = rnd(6.3), d = rnd(3.5, 5.2), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (Math.abs(X) > 5.6) coral(k, X, floorAt(X, Z) + rnd(0.6), Z, rnd(0.8, 1.7)) }
    for (let i = 0; i < 6; i++) { const X = x + Q * rnd(2.8, 5.5), Z = z + rnd(-4, 4.5); weed(k, X, floorAt(X, Z), Z, rnd(2.5, 6)) }
  }
  yield
  // columns that once held a roof over the stair
  for (const [x, z, h, r, b] of [[-16.4, 15, 25, 1.7, 0], [16.6, 14, 25, 1.7, 0], [-15.6, 3.4, 19, 1.45, 0], [15.8, 2.6, 11, 1.45, 1]]) {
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
