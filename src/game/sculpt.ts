import * as THREE from 'three'
import { Kit, type Mat } from './kit'

/* A small sculptor. Figures are described as distances to soft, blended forms and
 * then skinned, which gives carved-looking anatomy without any model files. */

export type Field = (x: number, y: number, z: number) => number
type P3 = [number, number, number]

/* ---- forms ---- */
export const join = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
export const carveOut = (a: number, b: number, k: number) => -join(-a, b, k)
export function egg(x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz
  const l = Math.sqrt(a * a + b * b + c * c), m = Math.sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2)
  return m < 1e-6 ? -Math.min(rx, ry, rz) : (l * (l - 1)) / m
}
/** a limb: from a to b, with a radius at each end */
export function limb(x: number, y: number, z: number, a: P3, b: P3, ra: number, rb: number) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2]
  const h = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)))
  return Math.sqrt((px - dx * h) ** 2 + (py - dy * h) ** 2 + (pz - dz * h) ** 2) - (ra + (rb - ra) * h)
}

const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
export function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t: number) => t * t * (3 - 2 * t)
  const u = s(x - i), v = s(y - j), w = s(z - k), mix = (a: number, b: number, t: number) => a + (b - a) * t
  const face = (q: number) => mix(mix(hash(i, j, q), hash(i + 1, j, q), u), mix(hash(i, j + 1, q), hash(i + 1, j + 1, q), u), v)
  return mix(face(k), face(k + 1), w)
}

const slope = (f: Field, x: number, y: number, z: number, e: number, out: THREE.Vector3) =>
  out.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize()

/** aged bronze: gilt where hands and currents have rubbed it, green and black in the hollows */
const GILT = new THREE.Color('#d9a95a'), DARK = new THREE.Color('#75603f'), GREEN = new THREE.Color('#5a8478'), PIT = new THREE.Color('#1c2a26')

/** Work that may stop at every `yield`, so that it can be spread over many frames. `yield true` always stops:
 *  the browser paints a canvas only once we let go, and many of them at once would hold everything up. */
export type Work<T = void> = Generator<true | void, T>
/** do it all now */
export function atOnce<T>(work: Work<T>) { for (;;) { const r = work.next(); if (r.done) return r.value } }
/** do it a few milliseconds at a time and let the page breathe in between */
export async function bitByBit<T>(work: Work<T>, alive: () => boolean, ms = 8): Promise<T | null> {
  // a message comes back at once; a timer would wait, and for a whole second in a hidden tab
  const line = new MessageChannel()
  try {
    while (alive()) {
      const until = performance.now() + ms
      for (let rest = false; !rest;) { const r = work.next(); if (r.done) return r.value; rest = r.value === true || performance.now() >= until }
      await new Promise<void>((r) => { line.port1.onmessage = () => r(); line.port2.postMessage(0) })
    }
    return null
  } finally { line.port1.close() }
}

export const sculpt = (...how: Parameters<typeof carving>) => atOnce(carving(...how))
/** Skin a field with "surface nets": one vertex per crossed cell, pulled onto the surface. */
export function* carving(f: Field, lo: P3, hi: P3, step: number, fine = step * 0.5, coat?: readonly [string, string, string, string]): Work<THREE.BufferGeometry> {
  const [gilt, dark, green, pit] = coat ? coat.map((c) => new THREE.Color(c)) : [GILT, DARK, GREEN, PIT]
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / step) + 1), [X, Y, Z] = n, B = 6
  const val = new Float32Array(X * Y * Z), at = (i: number, j: number, k: number) => i + X * (j + Y * k)
  const px = (i: number) => lo[0] + i * step, py = (j: number) => lo[1] + j * step, pz = (k: number) => lo[2] + k * step
  // whole blocks far from the surface are filled in one go
  const far = B * step * 0.95
  for (let k0 = 0; k0 < Z; k0 += B) for (let j0 = 0; j0 < Y; j0 += B) { yield; for (let i0 = 0; i0 < X; i0 += B) {
    const c = f(px(i0 + B / 2), py(j0 + B / 2), pz(k0 + B / 2)), skip = Math.abs(c) > far
    for (let k = k0; k < Math.min(Z, k0 + B); k++) for (let j = j0; j < Math.min(Y, j0 + B); j++) for (let i = i0; i < Math.min(X, i0 + B); i++)
      val[at(i, j, k)] = skip ? c : f(px(i), py(j), pz(k))
  } }
  const cell = new Int32Array(X * Y * Z).fill(-1), pos: number[] = []
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) { if (!j) yield; for (let i = 0; i < X - 1; i++) {
    let sx = 0, sy = 0, sz = 0, m = 0
    const edge = (ai: number, aj: number, ak: number, bi: number, bj: number, bk: number) => {
      const a = val[at(i + ai, j + aj, k + ak)], b = val[at(i + bi, j + bj, k + bk)]
      if (a < 0 === b < 0) return
      const t = a / (a - b)
      sx += ai + (bi - ai) * t; sy += aj + (bj - aj) * t; sz += ak + (bk - ak) * t; m++
    }
    const o = at(i, j, k), inside = val[o] < 0
    if (inside === val[o + 1] < 0 && inside === val[o + X] < 0 && inside === val[o + X + 1] < 0 && inside === val[o + X * Y] < 0 && inside === val[o + X * Y + 1] < 0 && inside === val[o + X * Y + X] < 0 && inside === val[o + X * Y + X + 1] < 0) continue
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { edge(0, a, b, 1, a, b); edge(a, 0, b, a, 1, b); edge(a, b, 0, a, b, 1) }
    cell[o] = pos.length / 3
    pos.push(px(i) + (sx / m) * step, py(j) + (sy / m) * step, pz(k) + (sz / m) * step)
  } }
  const idx: number[] = []
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d) }
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) { if (j === 1) yield; for (let i = 1; i < X - 1; i++) {
    const o = at(i, j, k), v = val[o] < 0
    if (v !== val[o + 1] < 0) quad(cell[o - X - X * Y], cell[o - X * Y], cell[o], cell[o - X], !v)
    if (v !== val[o + X] < 0) quad(cell[o - 1 - X * Y], cell[o - 1], cell[o], cell[o - X * Y], !v)
    if (v !== val[o + X * Y] < 0) quad(cell[o - 1 - X], cell[o - X], cell[o], cell[o - 1], !v)
  } }
  const count = pos.length / 3, nor = new Float32Array(count * 3), col = new Float32Array(count * 3), g = new THREE.Vector3(), c = new THREE.Color()
  for (let i = 0; i < count; i++) {
    if (i % 128 === 0) yield
    let x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]
    slope(f, x, y, z, fine, g)
    const d = Math.max(-step * 0.5, Math.min(step * 0.5, f(x, y, z)))
    x -= g.x * d; y -= g.y * d; z -= g.z * d
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z
    nor.set([g.x, g.y, g.z], i * 3)
    // how open the spot is: ridges read above 1, hollows towards 0
    const r = step * 3.2, near = Math.max(0.3, f(x + g.x * fine, y + g.y * fine, z + g.z * fine) / fine), open = f(x + g.x * r, y + g.y * r, z + g.z * r) / r / near
    const grime = noise(x * 1.1 + 7, y * 0.5, z * 1.1) * 0.6 + noise(x * 4.3, y * 1.3, z * 4.3) * 0.4
    c.copy(dark).lerp(green, THREE.MathUtils.smoothstep(grime, 0.42, 0.74) * 0.75)
    c.lerp(gilt, THREE.MathUtils.smoothstep(open + (0.5 - grime) * 0.2, 0.99, 1.12) * 0.8)
    c.lerp(pit, (1 - THREE.MathUtils.smoothstep(open, 0.25, 0.92)) * 0.92)
    col.set([c.r, c.g, c.b], i * 3)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2))
  geo.setIndex(idx)
  return geo
}

/** Lay a raised line of metal over a sculpted surface: the drawing is pressed on
 *  along `way`, so it keeps its shape. Where it misses the figure the line breaks. */
export function inlay(k: Kit, f: Field, pts: number[][], way: P3, r: number, col: string, mat: Mat = 'metal') {
  let run: number[][] = [], last = NaN
  const flush = () => { if (run.length > 2) k.tube(run, r, col, mat, run.length * 2); run = []; last = NaN }
  for (const [x, y, z] of pts) {
    let t = 0, d = 1
    for (let i = 0; i < 40 && t < 5 && (d = f(x + way[0] * t, y + way[1] * t, z + way[2] * t)) > 0.012; i++) t += d * 0.95
    if (d > 0.05 || Math.abs(t - last) > 0.45) flush()
    if (d <= 0.05) { run.push([x + way[0] * t, y + way[1] * t, z + way[2] * t]); last = t }
  }
  flush()
}
/** points of a scroll that winds in from `r`; `turn` picks the hand it winds to */
export function scroll(cx: number, cy: number, r: number, turns: number, turn: 1 | -1, from: number, to: (u: number, v: number) => number[]) {
  const n = Math.round(turns * 13)
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = from + turn * t * turns * 6.283, q = r * (1 - 0.9 * t); return to(cx + Math.cos(a) * q, cy + Math.sin(a) * q) })
}

/** one long feather of a crest: ridged down the middle, tapering to a point */
export function blade(pts: number[][], width: number, thick: number, flat: number[], seg = 14, gilt = 0) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), N = new THREE.Vector3(...(flat as P3)).normalize()
  const T = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Vector3(), M = new THREE.Vector3(), ring: THREE.Vector3[][] = []
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, w = width * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9) ** 1.2)) * Math.sqrt(Math.max(0, 1 - t ** 5)), th = thick * (1 - 0.75 * t)
    curve.getPoint(t, Q); curve.getTangent(t, T)
    S.crossVectors(N, T).normalize(); M.crossVectors(T, S).normalize()
    ring.push([Q.clone().addScaledVector(S, w), Q.clone().addScaledVector(M, th), Q.clone().addScaledVector(S, -w), Q.clone().addScaledVector(M, -th)])
  }
  // four long faces, smooth along their length and crisp across the ridge
  const v: number[] = [], nor: number[] = [], col: number[] = [], C = new THREE.Color()
  const faces = ring.map((r, i) => r.map((_, j) => {
    const a = ring[Math.max(0, i - 1)], b = ring[Math.min(seg, i + 1)], q = (j + 1) % 4
    T.copy(r[q]).sub(r[j]); S.copy(b[j]).add(b[q]).sub(a[j]).sub(a[q])
    if (T.lengthSq() < 1e-8) T.copy(ring[i - 1]?.[q] ?? r[q]).sub(ring[i - 1]?.[j] ?? r[j])
    return new THREE.Vector3().crossVectors(T, S).normalize()
  }))
  const push = (i: number, j: number, f: number) => {
    const q = ring[i][j % 4], n = faces[i][f], t = i / seg, ridge = j % 2
    v.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z)
    C.copy(GREEN).lerp(DARK, 0.25 + 0.75 * t).lerp(GILT, ridge ? 0.25 + 0.75 * t : 0.55 * t * t).lerp(PIT, (ridge ? 0.2 : 0.75) * (1 - t))
    if (gilt) C.lerp(GILT, gilt)
    col.push(C.r, C.g, C.b)
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < 4; j++) { push(i, j, j); push(i, j + 1, j); push(i + 1, j + 1, j); push(i, j, j); push(i + 1, j + 1, j); push(i + 1, j, j) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((v.length / 3) * 2), 2))
  return g
}
