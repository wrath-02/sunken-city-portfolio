import * as THREE from 'three'
import { coral, rock, weed } from './parts'
import { Kit, pick, rnd } from './kit'
import { floorAt } from './layout'
import { carveOut, egg, join, limb, scroll, sculpt, type Field } from './sculpt'

/* A galleon that went down with everything aboard, built the way a real one is:
 * keel, frames, then planks laid one by one, with some of them gone.
 * Modelled with the bow at +x, the deck facing up and the keel on y = 0. */

const WOOD = ['#9c7a57', '#866746', '#a88c62', '#745a40', '#92784e'], PALE = ['#b39b72', '#a28a60', '#bba780'], DARK = '#33281d', HOLE = '#0d1213'
const GOLD = '#b98a42', IRON = '#3f423e', ROPE = '#4c4232', MOSS = new THREE.Color('#4b6350'), MUD = new THREE.Color('#2c342e')
type P3 = [number, number, number]
const smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp

/* ---- the lines of the hull: u runs stern to bow, v keel to rail ---- */
const keel = (u: number) => 1.6 * (1 - smooth(u, 0, 0.18)) + 2.4 * smooth(u, 0.8, 1)
const rail = (u: number) => 6.4 + 5.4 * Math.pow(Math.max(0, (0.44 - u) / 0.44), 1.25) + 2.9 * Math.pow(Math.max(0, (u - 0.62) / 0.38), 1.4)
function hull(u: number, v: number, side: number): P3 {
  const half = u < 0.4 ? lerp(0.68, 1, Math.sin((u / 0.4) * 1.5708)) : Math.pow(Math.max(0, 1 - ((u - 0.4) / 0.6) ** 2.5), 0.62)
  const fine = Math.max(0.55 * (1 - smooth(u, 0, 0.24)), smooth(u, 0.66, 1))
  const w = 4.8 * half * Math.pow(v, lerp(0.36, 0.95, fine)) * (1 - 0.2 * smooth(v, 0.55, 1) * (1 - smooth(u, 0.7, 0.95)))
  return [-15 + 30 * u + smooth(u, 0.68, 1) * v * v * 3.4 - (1 - smooth(u, 0, 0.2)) * v * 2.6, keel(u) + v * (rail(u) - keel(u)), side * w]
}
/** height to v at a station, and the half width there */
const vAt = (u: number, y: number) => Math.min(1, Math.max(0.02, (y - keel(u)) / (rail(u) - keel(u))))
const wide = (u: number, y: number) => hull(u, vAt(u, y), 1)[2]
const uOf = (x: number) => (x + 15) / 30

/** a board bent over any surface: s runs along the grain, t across it */
function board(k: Kit, at: (s: number, t: number) => P3, col: string, thick: number, seg = 5, long = 1.2, low = 0) {
  const v: number[] = [], uv: number[] = [], cs: number[] = [], A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3()
  const off = rnd(9), band = Math.floor(rnd(8)) / 8, tone = new THREE.Color(col), mossy = rnd(0.45), c = new THREE.Color()
  const rows: { p: THREE.Vector3; t: number; edge: boolean }[][] = []
  for (let i = 0; i <= seg; i++) {
    const s = i / seg, a = new THREE.Vector3(...at(s, 0)), b = new THREE.Vector3(...at(s, 1))
    const e = s < 1 ? new THREE.Vector3(...at(s + 0.02, 0.5)).sub(A.set(...at(s, 0.5))) : new THREE.Vector3(...at(1, 0.5)).sub(A.set(...at(0.98, 0.5)))
    N.crossVectors(e, B.copy(b).sub(a)).normalize().multiplyScalar(thick)
    rows.push([{ p: a, t: 0, edge: true }, { p: a.clone().add(N), t: 0.02, edge: false }, { p: b.clone().add(N), t: 0.98, edge: false }, { p: b, t: 1, edge: true }])
  }
  const put = (i: number, j: number) => {
    const q = rows[i][j % 4]
    v.push(q.p.x, q.p.y, q.p.z); uv.push(off + (i / seg) * long, band + 0.01 + q.t * 0.105)
    c.copy(tone).lerp(MOSS, mossy * (0.5 + 0.5 * Math.sin(q.p.x * 1.7 + q.p.y))).multiplyScalar(q.edge ? 0.4 : 1).lerp(MUD, low ? 0.75 * (1 - smooth(q.p.y, low - 3.4, low + 0.6)) : 0)
    cs.push(c.r, c.g, c.b)
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < 4; j++) { put(i, j); put(i + 1, j); put(i + 1, j + 1); put(i, j); put(i + 1, j + 1); put(i, j + 1) }
  for (const i of [0, seg]) for (const j of i ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) put(i, j)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cs), 3))
  g.computeVertexNormals()
  k.geo(g, '', 'wood')
}
const flat = (a: P3, b: P3, c: P3, d: P3) => (s: number, t: number): P3 => [0, 1, 2].map((i) => lerp(lerp(a[i], b[i], s), lerp(d[i], c[i], s), t)) as P3

/** where the reef opened her: u and v of the breach on the near side */
const torn = (u: number, v: number, side: number) => (side > 0 ? ((u - 0.6) / 0.1) ** 2 + ((v - 0.42) / 0.2) ** 2 < 1 : ((u - 0.35) / 0.07) ** 2 + ((v - 0.5) / 0.16) ** 2 < 1)

function shell(k: Kit) {
  const N = 19
  for (const side of [-1, 1]) {
    for (let r = 0; r < N; r++) {
      const v0 = 0.05 + (r / N) * 0.95, v1 = 0.05 + ((r + 1) / N) * 0.95 - 0.004, wale = r === 9 || r === 13 || r === N - 1
      let u = 0
      while (u < 0.995) {
        const e = Math.min(1, u + rnd(0.1, 0.2)), m = (u + e) / 2
        let a = u, b = e
        // boards stop, splintered, at the edge of the breach
        const inA = torn(a, (v0 + v1) / 2, side), inB = torn(b, (v0 + v1) / 2, side), inM = torn(m, (v0 + v1) / 2, side)
        if (inA && inB) { u = e; continue }
        while ((inA || inM) && !inB && a < b && torn(a, (v0 + v1) / 2, side)) a += 0.008
        if (inB || (inM && !inA)) { b = a; while (b < e && !torn(b, (v0 + v1) / 2, side)) b += 0.008 }
        const lost = !wale && r > 11 && rnd() < 0.045
        if (b - a > 0.012 && !lost) {
          const lift = rnd(-0.02, 0.05), A = a + 0.0012, B = b
          const f = (s: number, t: number) => hull(lerp(A, B, s), lerp(v0, v1, side > 0 ? t : 1 - t), side)
          board(k, f, pick(wale ? PALE : WOOD), (wale ? 0.24 : 0.1) + lift, Math.max(3, Math.round((b - a) * 34)), (b - a) * 8, 3.6)
        }
        u = e
      }
    }
    // frames, seen through the gaps and standing above the broken rail
    for (let u = 0.05; u < 0.95; u += 0.034) {
      const top = u > 0.46 && u < 0.72 ? rnd(1.0, 1.16) : 1.02
      k.tube(Array.from({ length: 9 }, (_, i) => { const p = hull(u, 0.05 + (i / 8) * (top - 0.05), side); return [p[0], p[1], p[2] - side * 0.2] }), 0.15, DARK, 'wood', 12)
    }
    // a gilt moulding under the rail, and carving along the after castle
    for (const [v, r] of [[0.985, 0.13], [0.8, 0.07]]) k.tube(Array.from({ length: 25 }, (_, i) => { const p = hull(0.002 + (i / 24) * 0.42, v, side); return [p[0], p[1], p[2] + side * 0.17] }), r, GOLD, 'metal', 40)
    for (let i = 0; i < 7; i++) k.tube(scroll(0.045 + i * 0.053, 0.893, 1, 1.7, i % 2 ? 1 : -1, i % 2 ? -1.57 : 1.57, (a, b) => [a, b]).map(([a, b]) => { const cu = 0.045 + i * 0.053, p = hull(Math.max(0.004, cu + (a - cu) * 0.024), 0.893 + (b - 0.893) * 0.07, side); return [p[0], p[1], p[2] + side * 0.16] }), 0.045, GOLD, 'metal', 34)
    // gun ports with their lids up; a few guns still run out
    for (let i = 0; i < 8; i++) {
      const u = 0.16 + i * 0.075, v = vAt(u, 4.25 + (u < 0.3 ? 0.5 : 0) + (u > 0.6 ? 0.2 : 0))
      if (torn(u, v, side) || torn(u - 0.03, v, side) || torn(u + 0.03, v, side)) continue
      const p = hull(u, v, side), q = hull(u + 0.02, v, side), a = Math.atan2(-(q[2] - p[2]), q[0] - p[0]) + (side > 0 ? 0 : Math.PI)
      k.at(p[0], p[1], p[2] + side * 0.1, a, () => {
        k.box(0.95, 0.85, 0.24, HOLE, 0, 0, 0.02)
        for (const s of [-1, 1]) { k.box(0.13, 1.05, 0.3, PALE[1], s * 0.52, 0, 0.05, 'wood', 0.02); k.box(1.16, 0.13, 0.3, PALE[1], 0, s * 0.47, 0.05, 'wood', 0.02) }
        if (i !== 5) k.box(1.0, 0.1, 0.85, WOOD[i % 4], 0, 0.66, 0.5, 'wood', 0.02, -0.35 + (i % 3) * 0.3)
        if (i % 3 !== 1) { k.cyl(0.17, 0.25, 1.7, IRON, 0, 0, 0.55, 'metal', Math.PI / 2 + 0.06); k.torus(0.2, 0.05, IRON, 0, -0.04, 1.38, 'metal', 0, 0, 0, 18) }
      })
    }
  }
  // keel, stem, and the beak with its bowsprit
  k.tube([[-15, 1.3, 0], [-12, 0.1, 0], [0, -0.1, 0], [9, 0, 0], [13, 1.4, 0], [15.6, 4.2, 0], [18.2, 8.8, 0], [18.6, 10.1, 0]], 0.36, DARK, 'wood', 50)
  k.tube([[14.6, 5.4, 0], [18.6, 7.2, 0], [21.4, 9.2, 0], [22, 10.5, 0], [21.3, 11, 0], [21, 10.4, 0]], 0.24, GOLD, 'metal', 30)
  for (const s of [-1, 1]) for (const y of [0, 0.9]) k.tube([[15.6, 7 + y, s * 1.5], [18.4, 7.8 + y, s * 0.8], [21.2, 9.4 + y * 0.5, s * 0.12]], 0.11, y ? GOLD : PALE[1], y ? 'metal' : 'wood', 16)
  k.geo(new THREE.CylinderGeometry(0.16, 0.42, 13, 12), PALE[1], 'wood', 21.6, 12.1, 0, 0, 0, -1.05)
}

function decks(k: Kit) {
  const lay = (x0: number, x1: number, y0: number, y1: number, gaps: number) => {
    for (let z = -4.8; z < 4.8; z += 0.48) for (let x = x0; x < x1; x += 2.6) {
      const e = Math.min(x1, x + 2.56), y = (q: number) => lerp(y0, y1, (q - x0) / (x1 - x0)), w = Math.min(wide(uOf(x + 0.2), y(x)), wide(uOf(e), y(e))) - 0.1
      const a = Math.max(-w, z), b = Math.min(w, z + 0.46)
      if (b - a < 0.1 || rnd() < gaps) continue
      const h = rnd(0.04)
      board(k, flat([x, y(x) + h, b], [e, y(e) + h, b], [e, y(e) + h, a], [x, y(x) + h, a]), pick(PALE), 0.09, 1, 0.8)
    }
  }
  lay(-3, 8.2, 4.9, 4.9, 0.09)
  lay(-9.5, -3, 7.2, 7, 0.05)
  lay(-16.4, -9.5, 9.6, 9.3, 0.04)
  lay(8.2, 14.6, 7.0, 7.6, 0.05)
  // bulkheads where the decks step, with doors standing open on the dark
  for (const [x, y0, y1, face] of [[-3, 4.9, 7.1, 1], [-9.5, 7.2, 9.4, 1], [8.2, 4.9, 7.1, -1]]) {
    const w = wide(uOf(x), y0 + 1) - 0.15
    for (let z = -w; z < w - 0.1; z += 0.5) {
      const c = Math.abs(z + 0.25)
      if (c < 0.75 || (c > 1.7 && c < 2.3)) { k.box(0.06, 0.45, 0.5, WOOD[1], x, y1 - 0.2, z + 0.25, 'wood'); if (c > 1) k.box(0.06, 0.8, 0.5, WOOD[1], x, y0 + 0.4, z + 0.25, 'wood'); continue }
      board(k, face > 0 ? flat([x, y0, z + 0.48], [x, y1, z + 0.48], [x, y1, z], [x, y0, z]) : flat([x, y0, z], [x, y1, z], [x, y1, z + 0.48], [x, y0, z + 0.48]), pick(WOOD), 0.09, 1, 0.6)
    }
    k.box(0.05, y1 - y0, w * 2 - 0.3, HOLE, x - face * 0.5, (y0 + y1) / 2, 0)
    // breast rail
    k.box(0.22, 0.16, w * 2, PALE[0], x, y1 + 1.1, 0, 'wood', 0.04)
    for (let z = -w + 0.2; z < w; z += 0.52) if (rnd() > 0.14) k.geo(baluster, PALE[1], 'wood', x, y1 + 0.55, z)
  }
  // hatch and its grating
  for (const s of [-1, 1]) { k.box(3, 0.4, 0.2, PALE[1], 2.8, 5.15, s * 1.2, 'wood', 0.03); k.box(0.2, 0.4, 2.6, PALE[1], 2.8 + s * 1.5, 5.15, 0, 'wood', 0.03) }
  k.box(2.9, 0.06, 2.3, HOLE, 2.8, 5.02, 0)
  for (let i = 0; i < 8; i++) { k.box(0.1, 0.1, 2.3, WOOD[3], 1.55 + i * 0.36, 5.28, 0, 'wood'); if (i < 6) k.box(2.9, 0.1, 0.1, WOOD[3], 2.8, 5.28, -0.95 + i * 0.38, 'wood') }
  // the wheel
  k.torus(0.72, 0.07, PALE[1], -5.6, 8.35, 0, 'wood', 0, Math.PI / 2, 0, 28)
  for (let i = 0; i < 5; i++) k.cyl(0.045, 0.045, 2, PALE[1], -5.6, 8.35, 0, 'wood', (i / 5) * Math.PI, 0, 0, 8)
  k.box(0.5, 1.4, 0.5, WOOD[1], -6, 7.8, 0, 'wood', 0.05)
}
const baluster = new THREE.LatheGeometry([[0.05, -0.55], [0.08, -0.5], [0.05, -0.4], [0.12, -0.12], [0.06, 0.2], [0.09, 0.3], [0.05, 0.4], [0.08, 0.55]].map(([a, b]) => new THREE.Vector2(a, b)), 8)

/** the show end: two storeys of windows, balconies, carving and three lanterns. Faces +z here. */
function stern(k: Kit) {
  k.at(-15, 0, 0, -Math.PI / 2, () => {
    // planked transom
    for (let i = 0; i < 17; i++) {
      const v = 0.12 + i * 0.052, w = (q: number) => hull(0, q, 1)[2] + 0.05, y = (q: number) => hull(0, q, 1)[1], z = (q: number) => -15 - hull(0, q, 1)[0]
      board(k, flat([-w(v), y(v), z(v)], [w(v), y(v), z(v)], [w(v + 0.05), y(v + 0.05), z(v + 0.05)], [-w(v + 0.05), y(v + 0.05), z(v + 0.05)]), pick(WOOD), 0.12, 2, 1.6, 3.6)
    }
    k.box(0.3, 6.4, 1.5, DARK, 0, 3.2, 1.2, 'wood', 0.08, 0.2)
    for (const y of [2, 3.6, 5]) k.box(0.42, 0.18, 1.7, IRON, 0, y, 1 + y * 0.12, 'metal', 0.03, 0.2)
    const storey = (y: number, w: number, z: number, h: number, n: number) => {
      k.box(w, h, 2.4, WOOD[3], 0, y + h / 2, z - 1.2, 'wood', 0.05)
      for (const [dy, e, c, m] of [[0, 0.5, PALE[1], 'wood'], [0.16, 0.36, GOLD, 'metal'], [h, 0.34, GOLD, 'metal'], [h + 0.14, 0.56, PALE[1], 'wood']] as const) k.box(w + e, m === 'metal' ? 0.1 : 0.2, 2.4 + e, c, 0, y + dy, z - 1.2, m, 0.04)
      const gap = (w - 0.5) / n
      for (let i = 0; i <= n; i++) { // carved pilasters
        const x = -w / 2 + 0.25 + i * gap
        k.box(0.2, h - 0.3, 0.16, GOLD, x, y + h / 2, z + 0.04, 'metal', 0.05)
        k.ball(0.17, GOLD, x, y + h - 0.35, z + 0.1, 'metal', 1, 1.3, 0.7)
        k.tube(scroll(x, y + 0.55, 0.16, 1.3, i % 2 ? 1 : -1, 1.57, (a, b) => [a, b, z + 0.15]), 0.035, GOLD, 'metal', 20)
      }
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 0.25 + (i + 0.5) * gap, r = gap * 0.32, top = y + h - 0.5 - r, lit = (i * 7 + n) % 5 > 1
        const s = new THREE.Shape()
        s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, top - y - 0.6); s.absarc(0, top - y - 0.6, r, 0, Math.PI, false); s.lineTo(-r, 0)
        k.geo(new THREE.ShapeGeometry(s, 10), lit ? '#c98a3c' : HOLE, lit ? 'glow' : 'glass', x, y + 0.6, z + 0.03)
        k.tube([[-r, 0], [-r, top - y - 0.6], ...Array.from({ length: 9 }, (_, j) => { const a = Math.PI - (j / 8) * Math.PI; return [Math.cos(a) * r, top - y - 0.6 + Math.sin(a) * r] }), [r, 0]].map(([a, b]) => [x + a, y + 0.6 + b, z + 0.07]), 0.055, GOLD, 'metal', 30)
        for (const q of [-0.33, 0.33]) k.box(0.035, top - y - 0.4 + r * 0.6, 0.05, DARK, x + q * r, y + 0.6 + (top - y - 0.4 + r * 0.6) / 2, z + 0.06)
        for (let j = 1; j < 4; j++) k.box(r * 2, 0.035, 0.05, DARK, x, y + 0.6 + j * (top - y - 0.4) * 0.27, z + 0.06)
      }
    }
    storey(5.3, 6.5, 2.0, 2.5, 5)
    storey(8.5, 6.2, 3.1, 2.5, 5)
    // balcony along the upper storey
    k.box(7.2, 0.22, 1.5, PALE[1], 0, 8.4, 3.6, 'wood', 0.05)
    k.box(7.2, 0.16, 0.2, GOLD, 0, 9.45, 4.25, 'metal', 0.05)
    for (let i = 0; i < 17; i++) if (i !== 5 && i !== 12) k.geo(baluster, GOLD, 'metal', -3.45 + i * 0.431, 8.93, 4.25, 0, 0, 0, 1, 0.92, 1)
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.tube([[s * (3.2 - i * 0.7), 6.9, 2.2], [s * (3.2 - i * 0.7), 7.4, 3.2], [s * (3.2 - i * 0.7), 8.25, 3.9]], 0.13, GOLD, 'metal', 10)
    // crown board
    const c = new THREE.Shape()
    c.moveTo(-3.5, 0); c.lineTo(3.5, 0); c.quadraticCurveTo(3.6, 0.9, 2.5, 1.1); c.quadraticCurveTo(1.7, 1.2, 1.4, 1.9); c.quadraticCurveTo(0.8, 2.6, 0, 2.6); c.quadraticCurveTo(-0.8, 2.6, -1.4, 1.9); c.quadraticCurveTo(-1.7, 1.2, -2.5, 1.1); c.quadraticCurveTo(-3.6, 0.9, -3.5, 0)
    k.geo(new THREE.ExtrudeGeometry(c, { depth: 0.3, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 14 }), WOOD[1], 'wood', 0, 11.15, 2.7)
    k.tube(c.getPoints(14).map((p) => [p.x, 11.15 + p.y, 3.08]), 0.1, GOLD, 'metal', 110)
    for (const s of [-1, 1] as const) { k.tube(scroll(s * 2.35, 11.65, 0.42, 2.2, s, 0, (a, b) => [a, b, 3.12]), 0.07, GOLD, 'metal', 50); k.tube(scroll(s * 1.05, 12.1, 0.42, 2, s > 0 ? -1 : 1, 1, (a, b) => [a, b, 3.12]), 0.06, GOLD, 'metal', 50) }
    k.geo(skull(), '', 'plain', 0, 12.55, 3.1, 0, 0, 0, 0.62)
    for (const x of [-2.7, 0, 2.7]) { // lanterns
      const y = x ? 12.9 : 14.6
      k.tube([[x, y - 1.2, 2.8], [x, y - 0.7, 3.4], [x, y - 0.3, 3.4]], 0.06, IRON, 'metal', 10)
      k.cyl(0.36, 0.24, 0.8, x ? '#4d4a38' : '#e0a24c', x, y + 0.15, 3.4, x ? 'glass' : 'glow', 0, 0, 0, 6)
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.52; k.tube([[x + Math.cos(a) * 0.25, y - 0.25, 3.4 + Math.sin(a) * 0.25], [x + Math.cos(a) * 0.38, y + 0.55, 3.4 + Math.sin(a) * 0.38]], 0.035, GOLD, 'metal', 1) }
      k.geo(new THREE.ConeGeometry(0.48, 0.45, 6), GOLD, 'metal', x, y + 0.77, 3.4)
      k.ball(0.1, GOLD, x, y + 1.05, 3.4, 'metal')
    }
  })
}

const rope = (k: Kit, a: number[], b: number[], sag = 0, r = 0.045) => k.wire(a, b, sag, r, ROPE)
/** torn canvas, hung from its top edge; it stirs in the current */
function sail(k: Kit, x: number, y: number, z: number, w: number, h: number, ry: number, rags: number) {
  const nx = 18, ny = 12, v: number[] = [], uv: number[] = [], o = rnd(9)
  const hem = Array.from({ length: nx + 1 }, (_, i) => 1 - rags * (0.5 + 0.5 * Math.sin(i * 1.9 + o) * Math.sin(i * 0.7 + o * 2)))
  const at = (i: number, j: number) => { const s = i / nx, t = (j / ny) * hem[i]; return [(s - 0.5) * w * (1 + 0.06 * t), -t * h, Math.sin(s * 3.14) * Math.sin(t * 2.4) * 1.1 + Math.sin(s * 14 + o) * 0.1 * t, t * h * 0.62] }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (Math.hypot(i - nx * 0.3 - o * 0.3, (j - ny * 0.5) * 1.3) < 2.1 || Math.hypot(i - nx * 0.75, j - ny * 0.7 + o * 0.2) < 1.6 || rnd() < 0.015) continue
    for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { const p = at(i + a, j + b); v.push(p[0], p[1], p[2]); uv.push(0, p[3]) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2))
  g.computeVertexNormals()
  k.geo(g, '#8d8a72', 'weed', x, y, z, 0, ry)
}

function top(k: Kit, x: number, y: number, r: number) {
  k.cyl(r, r * 0.72, 0.45, WOOD[1], x, y, 0, 'wood', 0, 0, 0, 20)
  k.torus(r, 0.09, PALE[1], x, y + 1.05, 0, 'wood', Math.PI / 2, 0, 0, 28)
  k.torus(r * 1.01, 0.07, GOLD, x, y + 0.22, 0, 'metal', Math.PI / 2, 0, 0, 28)
  for (let i = 0; i < 14; i++) if (i % 5 !== 3) k.geo(baluster, PALE[1], 'wood', x + Math.cos(i * 0.4488) * r * 0.97, y + 0.68, Math.sin(i * 0.4488) * r * 0.97, 0, 0, 0, 0.9, 0.7, 0.9)
}
/** shrouds: a fan of ropes from the ship's side to the mast head, with ratlines */
function shrouds(k: Kit, x: number, deck: number, y: number, side: number, n: number, torn: boolean) {
  const foot = (i: number): P3 => { const X = x - 0.6 - i * 0.62, u = uOf(X); return [X, rail(u) - 0.2, hull(u, 0.98, side)[2] + side * 0.35] }, head: P3 = [x - 0.1, y, side * 0.45]
  const on = (i: number, t: number): P3 => { const f = foot(i); return [lerp(f[0], head[0], t), lerp(f[1], head[1], t), lerp(f[2], head[2], t)] }
  for (let i = 0; i < n; i++) { rope(k, foot(i), torn && i === n - 2 ? on(i, 0.55) : head, 0.05, 0.05); k.ball(0.14, DARK, ...foot(i), 'wood', 1, 1.2, 0.5) }
  const a = foot(0), b = foot(n - 1)
  k.box(Math.abs(a[0] - b[0]) + 0.6, 0.14, 0.6, PALE[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.18, (a[2] + b[2]) / 2, 'wood', 0.03, 0, Math.atan2(-(a[2] - b[2]), a[0] - b[0]))
  const rows = Math.round((y - deck) / 0.62)
  for (let j = 1; j < rows - 1; j++) if (rnd() > (torn ? 0.22 : 0.08)) rope(k, on(0, j / rows), on(n - 1 - (torn && rnd() < 0.3 ? 2 : 0), j / rows), 0.03, 0.03)
}
function yard(k: Kit, x: number, y: number, len: number, tilt: number, yaw: number) {
  k.at(x + 0.35, y, 0, Math.PI / 2 + yaw, () => {
    for (const s of [-1, 1]) k.geo(new THREE.CylinderGeometry(0.11, 0.24, len / 2, 10), PALE[1], 'wood', s * Math.cos(tilt) * len * 0.25, s * Math.sin(tilt) * len * 0.25, 0, 0, 0, tilt - (s * Math.PI) / 2)
    k.torus(0.3, 0.07, IRON, 0, 0, 0, 'metal', 0, Math.PI / 2, 0, 16)
  })
}
function rigging(k: Kit) {
  // main mast, whole
  k.geo(new THREE.CylinderGeometry(0.34, 0.52, 17, 16), PALE[1], 'wood', 0.6, 11.2, 0)
  k.geo(new THREE.CylinderGeometry(0.15, 0.3, 9.6, 12), PALE[0], 'wood', 0.75, 24, 0)
  for (const y of [7, 9.4, 11.8, 14.2, 16.6]) k.torus(0.45, 0.06, IRON, 0.6, y, 0, 'metal', Math.PI / 2, 0, 0, 20)
  top(k, 0.6, 19.2, 1.55)
  yard(k, 0.6, 16.6, 14.5, 0.1, 0.14)
  yard(k, 0.7, 24.4, 9.5, -0.13, 0.05)
  sail(k, 1.05, 16.3, 0, 11.6, 7.4, Math.PI / 2 + 0.14, 0.75)
  sail(k, 1.1, 24.1, 0, 7.4, 4.6, Math.PI / 2 + 0.05, 0.9)
  // fore mast, snapped; the upper half hangs in its own rigging
  k.geo(new THREE.CylinderGeometry(0.36, 0.46, 9, 16), PALE[1], 'wood', 10.2, 11.5, 0)
  for (let i = 0; i < 7; i++) k.geo(new THREE.ConeGeometry(0.12, rnd(0.7, 1.7), 5), PALE[2], 'wood', 10.2 + Math.cos(i) * 0.2, 16.4, Math.sin(i) * 0.2, rnd(-0.15, 0.15), 0, rnd(-0.15, 0.15))
  k.geo(new THREE.CylinderGeometry(0.17, 0.33, 9.4, 12), PALE[1], 'wood', 12.4, 13.1, 2.4, 1.0, 0, -0.5)
  k.geo(new THREE.CylinderGeometry(0.12, 0.2, 9, 10), PALE[1], 'wood', 12.6, 12.4, 2.8, 0.35, 0.5, 1.25)
  sail(k, 12.7, 12.3, 2.9, 6.4, 5, 0.5, 0.95)
  // mizzen
  k.geo(new THREE.CylinderGeometry(0.22, 0.36, 13, 14), PALE[1], 'wood', -8.3, 14, 0, 0, 0, 0.03)
  top(k, -8.4, 17.6, 1.05)
  k.geo(new THREE.CylinderGeometry(0.1, 0.19, 4.4, 10), PALE[0], 'wood', -8.5, 20.4, 0, 0, 0, 0.03)
  yard(k, -8.4, 15.6, 8, 0.24, -0.2)
  sail(k, -8, 15.3, 0, 6, 4.4, Math.PI / 2 - 0.2, 0.9)
  for (const s of [-1, 1]) {
    shrouds(k, 0.4, 6.6, 19, s, 7, s > 0)
    shrouds(k, -8.6, 9.8, 17.4, s, 5, false)
    shrouds(k, 10, 8, 15.4, s, 5, s > 0)
    rope(k, [0.7, 28.4, 0], [-9.6, 9.6, s * 3.2], 0.35)
    rope(k, [0.9, 16.8, s * 7], [-6, 8.4, s * 3.7], 0.5, 0.035)
    rope(k, [0.6, 19.4, 0], [1.2 - s, 16.7 + s * 0.65, s * 6.6], 0.15, 0.035)
  }
  rope(k, [0.7, 19.3, 0], [18.4, 10.4, 0], 0.7, 0.07)
  rope(k, [0.8, 28.2, 0], [26, 14.8, 0], 0.9, 0.05)
  rope(k, [10.2, 15.8, 0], [26, 14.8, 0], 0.5, 0.05)
  rope(k, [-8.5, 21.9, 0], [0.6, 19.4, 0], 0.8, 0.04)
  // loose ends
  for (const [x, y, z, l] of [[1.2, 17.4, 5.8, 7], [1, 15.6, -4, 5], [-8, 16.4, 3, 5], [12.8, 11, 4.6, 5], [0.9, 24, 3.6, 4]]) k.tube([[x, y, z], [x + 0.2, y - l * 0.4, z + 0.3], [x - 0.3, y - l * 0.75, z + 0.1], [x + 0.2, y - l, z + 0.4]], 0.04, ROPE, 'plain', 14)
}

const BONE = ['#cfc4a0', '#a89a74', '#6f7a5e', '#17150f'] as const
let bone: THREE.BufferGeometry | null = null
/** a human skull, about two units across, face to +z */
export function skull() {
  if (bone) return bone
  const f: Field = (X, y, z) => {
    const x = Math.abs(X)
    let d = egg(x, y, z, 0, 0.28, -0.18, 0.76, 0.72, 0.92)
    d = join(d, egg(x, y, z, 0, -0.18, 0.36, 0.5, 0.52, 0.42), 0.25)
    d = join(d, limb(x, y, z, [0.62, -0.12, 0.1], [0.34, -0.2, 0.62], 0.08, 0.1), 0.1)
    d = join(d, limb(x, y, z, [0.08, 0.2, 0.74], [0.52, 0.16, 0.52], 0.08, 0.07), 0.12)
    d = join(d, limb(x, y, z, [0, -0.48, 0.62], [0.26, -0.46, 0.44], 0.12, 0.12), 0.08)
    d = carveOut(d, egg(x, y, z, 0.27, -0.02, 0.72, 0.2, 0.18, 0.34), 0.05)
    d = carveOut(d, limb(x, y, z, [0.02, -0.16, 0.86], [0.09, -0.32, 0.86], 0.03, 0.075), 0.03)
    d = carveOut(d, egg(x, y, z, 0.72, -0.34, 0.12, 0.18, 0.3, 0.3), 0.12)
    // teeth, then the jaw
    if (z > 0.2 && y < -0.4) d = Math.min(d, Math.max(egg(x, y, z, 0, -0.62, 0.4, 0.3, 0.2, 0.3) + 0.03 * Math.abs(Math.sin(Math.atan2(x, z - 0.35) * 9)), -0.74 - y))
    d = carveOut(d, limb(x, y, z, [0, -0.7, 0.8], [0.34, -0.68, 0.45], 0.02, 0.02), 0.02)
    return d
  }
  return (bone = sculpt(f, [-0.95, -1.0, -1.25], [0.95, 1.15, 1.0], 0.05, 0.03, BONE))
}

/** a sea chest, bound in brass. `size` wide; the name plate goes on its front by the caller. */
export function chest(k: Kit, w: number, open: number) {
  const h = 2.0, d = 2.7, L = d / 2
  for (let i = 0; i < 4; i++) board(k, flat([-w / 2, i * 0.5, 0], [w / 2, i * 0.5, 0], [w / 2, i * 0.5 + 0.485, 0], [-w / 2, i * 0.5 + 0.485, 0]), pick(WOOD), 0.06, 1, 1.6)
  k.box(w - 0.04, h, d - 0.04, WOOD[3], 0, h / 2, -L, 'wood', 0.04)
  const band = (x: number, t: number) => { k.box(t, h + 0.04, d + 0.14, GOLD, x, h / 2, -L, 'metal', 0.05); for (const y of [0.25, 1, 1.75]) k.ball(0.075, '#d8ac5e', x, y, 0.09, 'metal') }
  for (const x of [-w / 2 + 0.16, w / 2 - 0.16]) band(x, 0.36)
  for (const y of [0.1, h - 0.06]) k.box(w + 0.06, 0.2, d + 0.1, GOLD, 0, y, -L, 'metal', 0.05)
  for (const s of [-1, 1]) { k.torus(0.32, 0.06, IRON, s * (w / 2 + 0.12), 1.1, -L, 'metal', 0, Math.PI / 2, 0, 20); for (const q of [0, 1]) for (const y of [0.18, h - 0.2]) k.box(0.62, 0.5, 0.62, '#a67a38', s * (w / 2 - 0.22), y, -0.22 - q * (d - 0.44), 'metal', 0.1) }
  // curved lid, hinged along the back edge
  const inner = new Kit(), seg = 9, ry = 0.85
  const arc = (i: number): [number, number] => { const a = (i / seg) * Math.PI; return [L + Math.cos(a) * L, Math.sin(a) * ry] }
  for (let i = 0; i < seg; i++) { const [z0, y0] = arc(i), [z1, y1] = arc(i + 1); board(inner, flat([-w / 2, y0, z0], [w / 2, y0, z0], [w / 2, y1, z1], [-w / 2, y1, z1]), pick(WOOD), 0.06, 1, 1.6) }
  const cap = new THREE.Shape(); for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI, z = Math.cos(a) * L, y = Math.sin(a) * ry; if (i) cap.lineTo(z, y); else cap.moveTo(z, y) }
  for (const x of [-w / 2 + 0.02, w / 2 - 0.1]) inner.geo(new THREE.ExtrudeGeometry(cap, { depth: 0.08, bevelEnabled: false }), WOOD[3], 'wood', x, 0, L, 0, Math.PI / 2, 0)
  inner.box(w - 0.1, 0.05, d - 0.1, HOLE, 0, 0.02, L)
  for (const x of [-w / 2 + 0.16, -w * 0.2, w * 0.2, w / 2 - 0.16]) for (let i = 0; i < 14; i++) { const a = ((i + 0.5) / 14) * Math.PI; inner.box(0.36, 0.09, 0.36, GOLD, x, Math.sin(a) * (ry + 0.08), L + Math.cos(a) * (L + 0.08), 'metal', 0.03, Math.PI / 2 - Math.atan2(Math.sin(a) * L, Math.cos(a) * ry)) }
  inner.box(w + 0.08, 0.16, 0.14, GOLD, 0, 0.08, d + 0.04, 'metal', 0.04)
  k.pose(new THREE.Matrix4().makeTranslation(0, h + 0.05, -d).multiply(new THREE.Matrix4().makeRotationX(-open)), () => k.take(inner))
  // lock plate and hasp
  k.box(0.7, 0.42, 0.1, '#c99a4c', 0, h - 0.1, 0.12, 'metal', 0.08)
  k.torus(0.15, 0.045, IRON, 0, h - 0.26, 0.2, 'metal', 0, 0, 0, 18)
  if (open < 0.1) return
  // what is inside
  k.box(w - 0.5, 0.3, d - 0.5, '#d09a3a', 0, h - 0.1, -L, 'metal', 0.1)
  for (let i = 0; i < 150; i++) { const x = rnd(-0.5, 0.5), z = rnd(-0.5, 0.5); k.geo(coin, pick(['#ffd467', '#f0b443', '#ffe39a']), 'metal', x * (w - 0.7), h + 0.06 + 0.3 * (1 - 4 * x * x) * (1 - 4 * z * z) + rnd(0.05), -L + z * (d - 0.7), rnd(-0.6, 0.6), 0, rnd(-0.6, 0.6)) }
}
const coin = new THREE.CylinderGeometry(0.13, 0.13, 0.04, 10)

/** where she lies: position, bearing, list to starboard, bow a little up */
export const BERTH = { x: 13.5, y: -17.5, z: -130, yaw: 0.72, list: 0.2, trim: 0.055, size: 1.2 }

export function galleon(k: Kit, solids: { x: number; z: number; hx: number; hz: number; top: number; low?: number }[]) {
  const B = BERTH
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, B.yaw, 0)).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(B.list, 0, B.trim))).scale(new THREE.Vector3(B.size, B.size, B.size)).setPosition(B.x, B.y, B.z)
  k.pose(m, () => { shell(k); decks(k); stern(k); rigging(k); growth(k) })
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(m)
  for (let x = -16; x <= 17; x += 3.6) { const p = at(x, 5, 0), t = x < -9 ? 11 : x < -2 ? 8.6 : x < 8 ? 6.6 : 8.6; solids.push({ x: p.x, z: p.z, hx: x > 13 ? 2 : 4, hz: x > 13 ? 2 : 4, top: B.y + t * B.size }) }
  for (const [x, h] of [[0.6, 28], [-8.3, 22], [10.2, 16]]) for (let y = 8; y < h; y += 4) { const p = at(x, y, 0); solids.push({ x: p.x, z: p.z, hx: 0.5, hz: 0.5, top: p.y + 3, low: p.y - 3 }) }
  // broken off and scattered: planks, a gun, shot, barrels, the anchor
  const bed = (x: number, z: number) => floorAt(x, z)
  for (let i = 0; i < 26; i++) { const x = rnd(-13, 24), z = rnd(-116, -101), a = rnd(6.3), l = rnd(1.5, 4.5); k.box(l, 0.12, rnd(0.3, 0.55), pick(WOOD), x, bed(x, z) + 0.12, z, 'wood', 0.02, rnd(-0.12, 0.12), a, rnd(-0.1, 0.1)) }
  for (const [x, z, a] of [[17.5, -108.5, 0.7], [-13.4, -110.5, 2.2]]) k.at(x, bed(x, z) + 0.32, z, a, () => {
    k.geo(new THREE.LatheGeometry([[0, -1.6], [0.16, -1.55], [0.12, -1.4], [0.4, -1.3], [0.42, -0.9], [0.36, -0.86], [0.33, 0.2], [0.36, 0.24], [0.27, 1.3], [0.34, 1.45], [0.32, 1.6], [0.15, 1.6], [0.14, 1.2]].map(([r, y]) => new THREE.Vector2(r, y)), 20), IRON, 'metal', 0, 0, 0, 0, 0, 1.48)
    for (let i = 0; i < 7; i++) k.ball(0.17, '#34362f', 1.6 + (i % 3) * 0.36, -0.14 + (i > 5 ? 0.26 : 0), 0.6 + Math.floor(i / 3) * 0.35, 'metal')
  })
  for (let i = 0; i < 7; i++) { const x = rnd(-17, 22), z = rnd(-104, -98), up = rnd() < 0.35; if (Math.abs(x + 5) > 5) k.at(x, bed(x, z) + (up ? 0.75 : 0.5), z, rnd(6), () => barrel(k, up)) }
  k.at(22.5, bed(22.5, -118) + 0.2, -118, -0.5, () => {
    k.tube([[0, 0.2, 0], [0.5, 4.6, -0.9]], 0.2, IRON, 'metal', 2)
    k.tube([[-1.9, 1.6, 0.1], [-1.4, 0.5, 0], [0, 0, 0], [1.4, 0.5, 0], [1.9, 1.6, 0.1]], 0.22, IRON, 'metal', 24)
    for (const s of [-1, 1]) k.geo(new THREE.ConeGeometry(0.42, 0.9, 4), IRON, 'metal', s * 1.95, 1.75, 0.1, 0, 0, s * 0.3)
    k.box(3, 0.3, 0.3, WOOD[1], 0.45, 4.1, -0.8, 'wood', 0.05, 0.2, 1.2)
    k.torus(0.42, 0.08, IRON, 0.55, 5, -1, 'metal', 0, 0.4, 0, 22)
    for (let i = 0; i < 16; i++) k.torus(0.2, 0.06, IRON, 0.6 - i * 0.42, Math.max(0.1, 4.8 - i * 0.75), -1.2 - i * 0.1, 'metal', i % 2 ? 1.4 : 0, 0.3, 0.5, 14)
  })
  // the dead
  for (const [x, z, s, a, r] of [[-4.6, -104.4, 0.5, 0.5, 0.15], [10, -103.8, 0.55, -0.4, -0.3], [24, -107, 1.9, -0.8, 0.12], [-13.6, -105.4, 0.45, 1, 0.5], [3.4, -103.2, 0.4, 0.2, 1.2]]) k.geo(skull(), '', 'plain', x, bed(x, z) + s * 0.62, z, -0.18, a, r, s)
}
function barrel(k: Kit, up: boolean) {
  const b = new Kit(), side = new THREE.LatheGeometry([[0, -0.72], [0.42, -0.72], [0.52, -0.35], [0.55, 0], [0.52, 0.35], [0.42, 0.72], [0, 0.72]].map(([r, y]) => new THREE.Vector2(r, y)), 18)
  b.geo(side, pick(WOOD), 'wood', 0, 0, 0)
  for (const y of [-0.55, -0.22, 0.22, 0.55]) b.torus(0.54 - Math.abs(y) * 0.14, 0.035, IRON, 0, y, 0, 'metal', Math.PI / 2, 0, 0, 24)
  k.pose(new THREE.Matrix4().makeRotationZ(up ? 0.12 : 1.5), () => k.take(b))
}
/** coral and weed that have taken hold of her */
function growth(k: Kit) {
  for (let i = 0; i < 46; i++) { const u = rnd(0.02, 0.9), side = rnd() < 0.75 ? 1 : -1, v = i % 3 ? rnd(0.25, 0.5) : 0.99; if (torn(u, v, side)) continue; const p = hull(u, v, side); coral(k, p[0], p[1] - (i % 3 ? 0.2 : 0), p[2] + side * 0.12, rnd(0.45, 1)) }
  for (let i = 0; i < 16; i++) { const x = rnd(-14, 13), y = x < -9.5 ? 9.6 : x < -3 ? 7.2 : x < 8.2 ? 5 : 7.4, w = wide(uOf(x), y) - 0.6; weed(k, x, y, rnd(-w, w), rnd(0.8, 2.6)) }
}
/** rocks and reef that hold a chest up off the seabed */
export function perch(k: Kit, x: number, y: number, z: number) {
  for (const [dx, dz, s] of [[0, -1, 3], [-1.9, 0, 2], [2, -0.6, 2.2]]) rock(k, x + dx, y - s * 0.72, z + dz, s, 0.7)
}
