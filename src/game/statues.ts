import { Kit } from './kit'
import { blade, carveOut, carving, egg, inlay, join, limb, scroll, type Field, type Work } from './sculpt'

/* The giant that keeps the city gate; it stands on both sides, once mirrored. Modelled about
 * thirteen units tall, standing on y = 0 and facing +z: hooded, helmed, both fists on a planted sword. */

const GOLD = '#c8954a', OLD = '#8a6c3e'
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** a torn edge: 0..1, pointed */
const torn = (a: number) => 0.6 * Math.abs(((a * 1.7 + 9) % 1) * 2 - 1) + 0.4 * Math.abs(((a * 4.1 + 9.3) % 1) * 2 - 1)
/** one plate lapping over the next: thickens towards its edge, then steps back */
const lap = (t: number) => { const u = ((t % 1) + 1) % 1; return u < 0.8 ? u / 0.8 : (1 - u) / 0.2 }
/** fish-scale mail, 0..1: u runs round the body, v down it */
const mail = (u: number, v: number) => { const a = u + 0.5 * (Math.floor(v) & 1), f = a - Math.floor(a) - 0.5; return lap(v - Math.floor(v) + 1.5 * f * f - 0.1) * (1 - 1.6 * f * f) }
type V = [number, number, number]

/** A closed war helm inside a deep hood. Nothing of a face but two slits. About two units tall. */
const helm: Field = (X, y, z) => {
  const x = Math.abs(X)
  let d = egg(x, y, z, 0, 0.14, -0.06, 0.62, 0.88, 0.8)
  d = join(d, egg(x, y, z, 0, -0.5, 0.16, 0.45, 0.74, 0.62), 0.14)
  // temple plate, riveted over the skull
  d = Math.min(d, Math.max(egg(x, y, z, 0, 0.12, -0.05, 0.665, 0.92, 0.85), 0.2 + 0.5 * (x - 0.3) - y, y - 0.62 - 0.25 * x, 0.1 - x))
  d = join(d, limb(x, y, z, [0.36, 0.0, 0.48], [0.15, -1.24, 0.68], 0.17, 0.07), 0.08) // cheek plates, down to two points
  d = join(d, limb(x, y, z, [0.4, -0.15, 0.52], [0.2, -1.1, 0.74], 0.05, 0.03), 0.03) // with a raised edge
  d = join(d, limb(x, y, z, [0, 1.02, 0.1], [0, 0.18, 0.88], 0.05, 0.085), 0.05) // ridge over the brow
  d = join(d, limb(x, y, z, [0, 1.02, 0.1], [0, 0.75, -0.75], 0.05, 0.06), 0.05)
  d = join(d, limb(x, y, z, [0.02, 0.04, 0.93], [0.62, 0.46, 0.5], 0.105, 0.07), 0.04) // the brow itself: one hard V
  d = join(d, limb(x, y, z, [0.05, 0.19, 0.9], [0.56, 0.58, 0.5], 0.05, 0.035), 0.03) // and a second over it
  d = join(d, limb(x, y, z, [0, 0.1, 0.9], [0, -0.44, 0.97], 0.07, 0.045), 0.04) // nose guard
  // what is cut out of it goes deep, and stays dark
  const ex = clamp((x - 0.12) / 0.34, 0, 1), eye = Math.hypot(x - 0.12 - ex * 0.34, (y + 0.14 - ex * 0.22) * 1.2) - (0.082 - 0.035 * ex)
  d = carveOut(d, Math.max(eye, 0.42 - z), 0.02)
  d = carveOut(d, Math.max(x - (0.03 + 0.09 * clamp((-0.5 - y) / 0.7, 0, 1)), y + 0.5, 0.36 - z), 0.02)
  for (let i = 0; i < 4; i++) d = carveOut(d, limb(x, y, z, [0.17 + i * 0.012, -0.52 - i * 0.13, 0.95], [0.3 - i * 0.02, -0.42 - i * 0.13, 0.6], 0.018, 0.018), 0.015) // breaths
  // hood: a heavy shell with a peak, a rolled edge and folds that run back from it
  const fold = 0.035 * Math.sin(y * 6 + x * 5 - z * 2) + 0.03 * Math.sin(z * 9 - y * 4) + 0.012 * Math.sin(z * 21 + y * 9)
  const out = join(egg(x, y, z, 0, 0.1, -0.28, 0.88, 1.24, 1.08), limb(x, y, z, [0, 1.1, -0.3], [0, 1.3, 0.5], 0.18, 0.05), 0.3) + fold
  const rim = z - (0.5 + 0.32 * clamp(y, 0, 1.3) - 0.35 * clamp(-y - 0.4, 0, 1))
  let hood = Math.max(out - 0.05 * Math.exp(-((rim + 0.1) ** 2) / 0.012), -egg(x, y, z, 0, 0.02, 0.1, 0.73, 1.12, 1.2), rim * 0.8)
  hood = join(hood, Math.max(Math.hypot(x, z + 0.3) - (0.66 + 0.5 * clamp(-y - 0.7, 0, 1.2)) + fold, y + 0.7, -y - 1.75, z - 0.35), 0.2)
  return Math.min(d, hood)
}

/** the smooth cap under the shoulder plates; the lames step down it, one every LAME */
const SHOULDER = 1.9, LAME = 1 / 1.9
const capOf = (px: number, y: number, z: number) => egg(px * 0.97 + (y - 9.3) * 0.22, y, z, 0, 9.2, 0, 0.9, 1.4, 1.08)
const S: V = [0, 0, 1.86] // the sword stands here
const WAIST = 6.95
const body: Field = (x, y, z) => {
  const ax = Math.abs(x), th = Math.atan2(z, x), sx = x < 0 ? -1 : 1, r = Math.hypot(x, z * 1.1)
  let d = 99
  if (y < 7.6) {
    // armoured legs: fluted greaves, winged knees, jointed feet
    d = limb(ax, y, z, [0.62, 6.3, 0], [0.84, 3.7, 0.12], 0.7, 0.5)
    d = join(d, limb(ax, y, z, [0.84, 3.5, 0.02], [0.96, 0.75, -0.05], 0.5, 0.33) - 0.025 * Math.abs(Math.sin(Math.atan2(z, ax - 0.9) * 4)), 0.08)
    d = join(d, egg(ax, y, z, 0.86, 3.62, 0.44, 0.34, 0.5, 0.3), 0.04)
    d = join(d, limb(ax, y, z, [0.86, 4.2, 0.55], [0.86, 3.1, 0.7], 0.05, 0.05), 0.05)
    d = join(d, egg(ax, y, z, 1.2, 3.6, 0.2, 0.1, 0.36, 0.34), 0.05)
    for (const h of [1.3, 2.6]) d = join(d, Math.max(Math.abs(limb(ax, y, z, [0.84, 3.5, 0.02], [0.96, 0.75, -0.05], 0.5, 0.33) - 0.03) - 0.04, Math.abs(y - h) - 0.07), 0.02)
    d = join(d, limb(ax, y, z, [0.96, 0.36, -0.3], [1.12, 0.22, 1.2], 0.38, 0.22), 0.1)
    if (y < 0.9) d -= 0.05 * lap(z * 2.6)
    // long coat: torn at the hem, open in front over the legs
    const u = clamp((WAIST - y) / 6.6, 0, 1), pleat = Math.sin(th * 9 + Math.sin(y * 0.5) * 0.5) * 0.6 + Math.sin(th * 17 + 1 + y * 0.2) * 0.4
    const R = 1.06 + 0.88 * Math.pow(u, 0.9) + pleat * (0.03 + 0.13 * u)
    let coat = Math.max((Math.abs(r - R) - 0.1) * 0.7, y - WAIST, (0.3 + 1.7 * torn(th * 1.3) - y) * 0.6)
    coat = Math.max(coat, -Math.max(Math.abs(ax - 0.95) - 0.55 * clamp((5.2 - y) / 2.8, 0, 1), -z, y - 5.2) * 0.8)
    d = Math.min(d, coat)
    // three rows of straps over it, each with a raised spine
    for (let i = 0; i < 3; i++) {
      const p = th * 7 + i * 1.57, s = Math.pow(Math.abs(Math.sin(p)), 0.3), b = 5.95 - i * 0.72
      d = Math.min(d, Math.max((r - (1.25 + 0.17 * clamp(WAIST - y, 0, 3) - i * 0.06 + 0.08 * s + 0.035 * clamp(Math.abs(Math.sin(p)) * 12 - 11, 0, 1))) * 0.8, y - WAIST, (b + 0.34 * (1 - Math.abs(Math.sin(p))) - y) * 0.7, 0.85 - r))
    }
    const tab = S[2] - 0.47 - 0.42 * (1 - u)
    d = Math.min(d, Math.max(ax - (0.44 + 0.2 * u), Math.abs(z - tab - 0.05 * Math.cos(x * 11 + y * 0.3) * u) - 0.07, y - 6.8, (0.6 + 1.3 * torn(x * 0.6) - y) * 0.7))
  }
  // trunk: a narrow waist in mail, a cuirass over it, bands of plate between
  let t = join(egg(x, y, z, 0, 7.4, 0, 0.98, 1.25, 0.76), egg(x, y, z, 0, 9.0, 0, 1.52, 1.36, 0.98), 0.35)
  const cut = 8.25 + 0.24 * ax
  if (y < cut) t -= ax < 0.62 ? 0.07 * lap((cut - y) * 2.3) : 0.06 * mail(th * 3.6, (cut - y) * 2.5)
  t = join(t, Math.max(ax * 0.42 + z * 0.9 - 1.1, ax - 1.3, cut - y, y - 10.1, -z), 0.08)
  // ribs fanning out from the keel, and a raised border
  if (z > 0 && y > cut && y < 10) { t -= 0.03 * clamp(1 - Math.abs(y - cut - 0.12) * 9, 0, 1); const a = Math.atan2(ax, 10.6 - y); if (y < 9 && ax > 0.34) t -= 0.03 * Math.abs(Math.sin(a * 11)) }
  d = join(d, t, 0.06)
  d = join(d, Math.max(Math.abs(r - 1.16) - 0.14, Math.abs(y - WAIST) - 0.25), 0.03)
  d = join(d, Math.max(Math.abs(r - 1.2) - 0.15, Math.abs(Math.abs(y - WAIST) - 0.2) - 0.05), 0.02)
  // cloak, from the shoulders to the plinth, in deep hanging folds
  const low = clamp((10.4 - y) / 6, 0, 1), w = 1.46 + 0.8 * clamp((10 - y) / 10, 0, 1) + (Math.sin(th * 11 + y * 0.1) * 0.6 + Math.sin(th * 19 + 1) * 0.3 + Math.sin(th * 31 - y * 0.15) * 0.14) * 0.19 * low
  const c = (Math.hypot(x * 0.9, (z + 0.45) * 1.05) - w) * 0.7
  d = join(d, Math.max(c, -c - 0.24, z - 0.1 - 0.25 * clamp((7 - y) / 6.6, 0, 1), y - 10.2, (-0.4 + 1.5 * torn(th * 1.1 + 2) - y) * 0.6), 0.1)
  if (y < 6) return d
  // the cowl: the hood comes down over neck and collar in heavy rolls
  const roll = 0.085 * Math.sin((y + 0.4 * ax + 0.25 * z) * 6.2) + 0.03 * Math.sin(th * 8 + y * 2) + 0.012 * Math.sin(th * 21)
  d = join(d, limb(x, y * 0.9, z, [0, 10.2, -0.82], [0, 8.85, -0.3], 0.8, 1.3) + roll, 0.05)
  // arms: mail to the elbow, then a fluted vambrace in to the hilt
  const arm = limb(ax, y, z, [1.8, 9.4, 0], [2.14, 7.6, 0.3], 0.5, 0.4)
  d = join(d, arm - (y > 7.3 && arm < 0.3 ? 0.055 * mail(Math.atan2(z - 0.15, ax - 1.97) * 1.6, (9.4 - y) * 2.5) : 0), 0.08)
  const hy = sx > 0 ? 7.72 : 7.12, L: V = [2.14, 7.52, 0.3], H: V = [0.46, hy, S[2] - 0.1]
  const dx = H[0] - L[0], dz = H[2] - L[2], along = clamp(((ax - L[0]) * dx + (z - L[2]) * dz) / (dx * dx + dz * dz), 0, 1)
  let fore = limb(ax, y, z, L, H, 0.45, 0.25)
  if (fore < 0.3) { fore -= along > 0.22 && along < 0.74 ? 0.03 + 0.03 * Math.abs(Math.sin(Math.atan2(y - hy, 0.5) * 2 + (y - hy) * 9)) : 0.05 * lap(along * 9); for (const q of [0.2, 0.48, 0.76]) fore -= 0.05 * clamp(1 - Math.abs(along - q) * 28, 0, 1) }
  d = join(d, fore, 0.06)
  d = join(d, egg(ax, y, z, 2.25, 7.5, 0.16, 0.4, 0.46, 0.46), 0.03) // elbow
  d = join(d, limb(ax, y, z, [2.45, 7.5, 0.0], [2.86, 7.58, -0.34], 0.17, 0.02), 0.06)
  if (z > 0.9 && y > 6.2 && y < 8.6 && ax < 1.3) for (const [q, h] of [[1, 7.72], [-1, 7.12]]) {
    d = join(d, egg(x, y, z, q * 0.16, h, S[2] - 0.06, 0.36, 0.28, 0.27), 0.05)
    d = Math.min(d, egg(x, y, z, q * 0.5, h + 0.06, S[2] + 0.05, 0.2, 0.27, 0.24)) // the plate on the back of the hand
    for (let i = 0; i < 4; i++) {
      const Y = h + 0.205 - i * 0.138
      d = Math.min(d, join(limb(x, y, z, [q * 0.42, Y, S[2] + 0.08], [q * 0.2, Y, S[2] + 0.34], 0.088, 0.09), limb(x, y, z, [q * 0.2, Y, S[2] + 0.34], [-q * 0.22, Y - 0.02, S[2] + 0.23], 0.08, 0.066), 0.02))
      d = join(d, egg(x, y, z, q * 0.22, Y, S[2] + 0.38, 0.085, 0.062, 0.085), 0.015) // knuckles
    }
  }
  // shoulder plates: five lames down from a keeled cap, and an upright guard beside the neck
  const px = ax - SHOULDER, cap = capOf(px, y, z), lame = (10.0 - y - px * 0.4) * 1.9
  if (cap < 0.5) {
    const edge = 8.3 - 0.35 * px + 0.2 * Math.abs(z)
    let p = cap - (lame > 0 ? 0.12 * lap(lame) : 0)
    p = join(p, limb(ax, y, z, [1.38, 10.6, 0], [2.64, 9.55, 0], 0.11, 0.07), 0.07)
    for (const q of [-1, 1]) p = join(p, limb(ax, y, z, [1.4, 10.48, q * 0.25], [2.48, 9.5, q * 0.58], 0.045, 0.035), 0.04) // flutes either side of the keel
    d = Math.min(d, Math.max(p, (edge - y) * 0.85, -cap - 0.36))
  }
  const g = Math.hypot(ax - 1.42, z * 0.75)
  return Math.min(d, Math.max(Math.abs(Math.hypot(x, z * 1.1 + 0.1) - 1.42 - (y - 10) * 0.28) - 0.065, g - 0.86, y - 11.1 + g * 0.55, 9.8 - y))
}
/** long straight blade, a fuller down the middle */
const sword: Field = (x, y, z) => {
  const ax = Math.abs(x), dz = Math.abs(z - S[2]), w = 0.43 - 0.15 * clamp((6 - y) / 6, 0, 1) - Math.max(0, 0.8 - y) * 0.36
  let d = Math.max((ax + dz * 2.6 - w) * 0.36, y - 6.3, -y - 0.05)
  d = carveOut(d, Math.max(ax - 0.07, 0.055 - dz, 1.5 - y, y - 5.4), 0.02)
  d = Math.min(d, Math.max((ax + dz * 1.4 - 0.34) * 0.6, Math.abs(y - 5.85) - 0.32)) // a collar below the guard
  d = Math.min(d, Math.max(Math.hypot(x, z - S[2]) - 0.125 - 0.022 * Math.sin(y * 26 + Math.atan2(z - S[2], x)), Math.abs(y - 7.3) - 1.1)) // wire-bound grip
  d = join(d, limb(ax, y, z, [0, 6.38, S[2]], [1.05, 6.28, S[2]], 0.17, 0.1), 0.05)
  d = join(d, limb(ax, y, z, [1.05, 6.28, S[2]], [1.36, 5.9, S[2]], 0.11, 0.05), 0.04)
  d = join(d, limb(ax, y, z, [1.05, 6.28, S[2]], [1.34, 6.56, S[2]], 0.09, 0.04), 0.04)
  d = join(d, egg(x, y, z, 0, 6.36, S[2], 0.3, 0.34, 0.25), 0.04)
  d = join(d, egg(x, y, z, 0, 8.44, S[2], 0.25, 0.25, 0.25), 0.03)
  d = join(d, limb(x, y, z, [0, 8.6, S[2]], [0, 8.86, S[2]], 0.1, 0.02), 0.04)
  return Math.min(d, Math.hypot(Math.hypot(x, z - S[2]) - 0.25, y - 8.44) - 0.045)
}

/** `lite`: coarser skin for phones, where he is small on the screen */
export function* guardian(k: Kit, lite = false): Work {
  const q = lite ? 1.45 : 1
  k.geo(yield* carving(body, [-3.2, -0.1, -2.8], [3.2, 6.55, 2.7], 0.085 * q, 0.04), '', 'metal')
  k.geo(yield* carving(body, [-3.2, 6.35, -2.4], [3.2, 11.9, 2.6], 0.058 * q, 0.03), '', 'metal')
  k.geo(yield* carving(sword, [-1.55, -0.15, S[2] - 0.42], [1.55, 9, S[2] + 0.42], 0.042 * q, 0.018), '', 'metal')
  // the head hangs a little: it looks down at whoever comes
  const at: V = [0, 11.55, 0.28], s = 0.98, nod = 0.24, c = Math.cos(nod), n = Math.sin(nod)
  const on = (x: number, y: number, z: number): V => [at[0] + x * s, at[1] + (y * c - z * n) * s, at[2] + (y * n + z * c) * s]
  k.geo(yield* carving(helm, [-1.45, -1.8, -1.6], [1.45, 1.55, 1.15], 0.03 * q, 0.014), '', 'metal', ...at, nod, 0, 0, s)
  for (const q of [-1, 1]) k.geo(blade([on(q * 0.16, -0.14, 0.47), on(q * 0.27, -0.06, 0.47), on(q * 0.42, 0.04, 0.43)], 0.036, 0.02, [0, 0, 1], 6), '#ffb04a', 'glow')
  yield
  const F: V = [0, 0, -1]
  const line = (pts: number[][], r = 0.035, col = GOLD) => inlay(k, body, pts, F, r, col)
  /** points found by going in from all round, `a` from +z */
  const from = (a: number, y: number, cx = 0, cz = 0): V | null => { let t = 5; for (let i = 0; i < 60; i++) { const d = body(cx + Math.sin(a) * t, y, cz + Math.cos(a) * t); if (d < 0.01) return [cx + Math.sin(a) * t, y, cz + Math.cos(a) * t]; if ((t -= d * 0.8) < 0) break } return null }
  const wrap = (to: (i: number) => V | null, n: number, r: number, col = GOLD) => { let run: V[] = []; const end = () => { if (run.length > 2) k.tube(run, r, col, 'metal', run.length * 2); run = [] }
    for (let i = 0; i <= n; i++) { const p = to(i), l = run[run.length - 1]; if (!p || (l && Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > 0.5)) end(); if (p) run.push(p) } end() }
  const stud = (p: V | null, r = 0.055, col = GOLD) => p && k.ball(r, col, ...p, 'metal')
  for (const q of [-1, 1] as const) {
    // every lame of the shoulder edged, the lowest heavy and studded
    for (let j = 0; j < 4; j++) {
      const hem = (a: number, up = 0): V | null => { // where one lame ends and the next begins, all the way round
        let y = 9, px = 0, z = 0
        for (let n = 0; n < 12; n++) {
          let t = 2
          for (let i = 0; i < 24; i++) t -= (capOf(Math.sin(a) * t, y, Math.cos(a) * t) - 0.1) * 0.8
          px = Math.sin(a) * t; z = Math.cos(a) * t
          y = (j ? 10 - px * 0.4 - (4 - j) * LAME + 0.09 : 8.33 - 0.35 * px + 0.2 * Math.abs(z)) + up
        }
        return [q * (SHOULDER + px), y, z]
      }
      k.tube(Array.from({ length: 41 }, (_, i) => hem(-0.5 + (i / 40) * 4.1)!), j ? 0.032 : 0.058, GOLD, 'metal', 70)
      for (let i = 0; i < 10; i++) stud(hem(-0.1 + i * 0.36, 0.17), j ? 0.036 : 0.05, j ? OLD : GOLD)
      yield
    }
    // breastplate: border, and a wave curling out of the trident
    line(Array.from({ length: 24 }, (_, i) => [q * (0.03 + i * 0.054), 8.3 + 0.24 * (0.03 + i * 0.054), 4]), 0.045)
    line(Array.from({ length: 14 }, (_, i) => { const t = i / 13; return [q * 0.25 * Math.sin(Math.min(1, t * 1.6) * 1.57), 9.0 + 0.6 * t * t, 4] }), 0.034)
    for (let i = 0; i < 5; i++) line(Array.from({ length: 12 }, (_, j) => { const t = j / 11; return [q * (0.12 + (1.08 - i * 0.14) * t), 8.72 + i * 0.05 + (0.95 - i * 0.2) * t * t + 0.1 * Math.sin(t * 3.1), 4] }), 0.024, i % 2 ? OLD : GOLD) // wings
    for (let i = 0; i < 6; i++) stud(from(q * (0.16 + i * 0.17), 8.52 + i * 0.045), 0.038)
    yield
    // belt: studs, then tassets of chain at each hip
    for (let i = 0; i < 9; i++) stud(from(q * (0.34 + i * 0.3), WAIST), 0.06)
    for (let h = 0; h < 2; h++) wrap((i) => { const t = i / 16, a = q * (0.42 + h * 0.5 + t * 0.55), p = from(a, WAIST - 0.25 - 0.55 * Math.sin(t * Math.PI)); return p && [p[0] * 1.02, p[1], p[2] * 1.02] }, 16, 0.03, OLD)
    // rivets down the straps
    for (let j = 0; j < 3; j++) for (let i = -1; i < 8; i++) { const th = (Math.PI / 2 + i * Math.PI - j * 1.57) / 7, a = Math.PI / 2 - th; if (Math.cos(a) > -0.3) { const p = from(q > 0 ? a : -a, 6.22 - j * 0.72); stud(p, 0.036) } }
    // embroidery on the front panel, and the edge of the coat
    line(Array.from({ length: 40 }, (_, i) => [q * (0.36 + 0.2 * (i / 39)), 5.2 - i * 0.1, 4]), 0.026)
    for (let i = 0; i < 4; i++) line(scroll(q * 0.38, 4.9 - i * 0.95, 0.13, 1.5, q, 1.57, (u, v) => [u, v, 4]), 0.02)
    yield
    // greaves: a ridge and two bands
    line(Array.from({ length: 20 }, (_, i) => [q * (0.88 + i * 0.004), 3.1 - i * 0.11, 4]), 0.035)
    line(scroll(q * 0.86, 3.66, 0.2, 1.6, q, 1.57, (u, v) => [u, v, 4]), 0.026)
    // helm: a gilt edge to the brow, rivets on the temple, a line along the hood
    k.tube([on(q * 0.03, 0.12, 1.01), on(q * 0.3, 0.33, 0.83), on(q * 0.63, 0.53, 0.53)], 0.022 * s, GOLD, 'metal', 12)
    for (let i = 0; i < 4; i++) k.ball(0.028, GOLD, ...on(q * (0.24 + i * 0.1), 0.5 + i * 0.055, 0.76 - i * 0.1), 'metal')
    for (let i = 0; i < 4; i++) k.ball(0.024, GOLD, ...on(q * (0.4 - i * 0.055), -0.3 - i * 0.2, 0.69 + i * 0.03), 'metal')
  }
  line(Array.from({ length: 12 }, (_, i) => [0, 8.72 + i * 0.085, 4]), 0.036)
  // buckle: a ring of waves with a boss
  k.cyl(0.3, 0.33, 0.1, OLD, 0, WAIST, 1.27, 'metal', Math.PI / 2, 0, 0, 28)
  k.torus(0.28, 0.05, GOLD, 0, WAIST, 1.33, 'metal', 0, 0, 0, 28)
  // runes cut along the blade
  const glyphs = [[[-1, 1], [0, 0], [1, 1]], [[-1, -1], [-1, 1], [1, 0]], [[0, 1], [0, -1], [1, 0]], [[-1, 0], [1, 1], [1, -1]], [[-1, 1], [1, -1]]]
  for (let i = 0; i < 13; i++) k.tube(glyphs[(i * 3) % 5].map(([a, b]) => [a * 0.045, 5.15 - i * 0.27 + b * 0.085, S[2] + 0.06]), 0.014, GOLD, 'metal', 6)
  k.tube(scroll(0, 6.36, 0.17, 1.6, 1, 1.57, (u, v) => [u, v, S[2] + 0.25]), 0.022, GOLD, 'metal', 30)
  for (const q of [-1, 1]) k.torus(0.13, 0.03, GOLD, q * 0.72, 6.31, S[2], 'metal', 0, Math.PI / 2, 0, 20)
}
