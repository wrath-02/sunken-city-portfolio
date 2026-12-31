import { Kit } from './kit'
import { blade, carveOut, egg, inlay, join, limb, scroll, carving, type Field, type Work } from './sculpt'

/* The two colossi at the city gate. Both are modelled about twelve units tall,
 * standing on y = 0 and facing +z. */

const GOLD = '#c8954a', OLD = '#8a6c3e'
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
type V = [number, number, number]

/** A gaunt Atlantean head: heavy scowl, sunken eyes, hollow cheeks, gills. About two units tall. */
function face(stern: number): Field {
  return (X, y, z) => {
    const x = Math.abs(X)
    let d = egg(x, y, z, 0, 0.32, -0.12, 0.66, 0.74, 0.84)
    d = join(d, egg(x, y, z, 0, -0.26, 0.17, 0.47, 0.7, 0.55), 0.22)
    d = join(d, limb(x, y, z, [0.45, -0.32, -0.05], [0.14, -0.86, 0.46], 0.13, 0.13), 0.16) // jaw
    d = join(d, egg(x, y, z, 0, -0.86, 0.54, 0.17, 0.13, 0.15), 0.12) // chin
    d = join(d, limb(x, y, z, [0.55, -0.02, 0.18], [0.27, -0.17, 0.62], 0.09, 0.1), 0.13) // cheekbone
    d = carveOut(d, egg(x, y, z, 0.5, -0.46, 0.46, 0.13, 0.24, 0.2), 0.16)
    d = carveOut(d, egg(x, y, z, 0.26, 0.04, 0.78, 0.17, 0.115, 0.2), 0.08) // socket
    d = join(d, limb(x, y, z, [0.05, 0.13 - stern * 0.04, 0.78], [0.52, 0.34 + stern * 0.06, 0.44], 0.085, 0.08), 0.07) // brow, dragged down in the middle
    d = join(d, egg(x, y, z, 0.25, 0.03, 0.55, 0.14, 0.115, 0.12), 0.02)
    d = join(d, limb(x, y, z, [0.1, -0.05, 0.68], [0.4, -0.07, 0.56], 0.035, 0.03), 0.05) // lower lid
    d = join(d, limb(x, y, z, [0, 0.16, 0.73], [0, -0.2, 0.93], 0.065, 0.085), 0.09) // nose
    d = join(d, egg(x, y, z, 0.085, -0.23, 0.82, 0.07, 0.06, 0.09), 0.05)
    d = join(d, egg(x, y, z, 0, -0.42, 0.68, 0.24, 0.08, 0.1), 0.06)
    d = join(d, egg(x, y, z, 0, -0.57, 0.67, 0.19, 0.075, 0.1), 0.06)
    d = carveOut(d, limb(x, y, z, [0, -0.48, 0.8], [0.28, -0.57, 0.6], 0.022, 0.03), 0.035) // mouth, turned down
    d = carveOut(d, limb(x, y, z, [0.15, -0.22, 0.79], [0.36, -0.58, 0.55], 0.012, 0.022), 0.07)
    d = carveOut(d, limb(x, y, z, [0.03, 0.2, 0.87], [0.045, 0.42, 0.76], 0.012, 0.01), 0.05) // frown lines
    d = join(d, limb(x, y, z, [0, -0.6, -0.2], [0, -1.8, -0.3], 0.4, 0.46), 0.14)
    d = join(d, limb(x, y, z, [0.42, -0.42, -0.2], [0.1, -1.6, 0.12], 0.09, 0.1), 0.1)
    for (let i = 0; i < 3; i++) d = carveOut(d, limb(x, y, z, [0.36, -0.86 - i * 0.17, -0.42], [0.4, -0.98 - i * 0.17, 0.0], 0.02, 0.028), 0.05)
    return d
  }
}
function* head(k: Kit, at: V, s: number, nod: number, stern: number): Work<(x: number, y: number, z: number) => V> {
  const f = face(stern), c = Math.cos(nod), n = Math.sin(nod)
  const place = (x: number, y: number, z: number): V => [at[0] + x * s, at[1] + (y * c - z * n) * s, at[2] + (y * n + z * c) * s]
  k.geo(yield* carving(f, [-0.85, -1.75, -1.1], [0.85, 1.2, 1.15], 0.032, 0.018), '', 'metal', at[0], at[1], at[2], nod, 0, 0, s)
  for (const q of [-1, 1]) {
    const e = place(q * 0.25, 0.022, 0.655)
    k.ball(0.052 * s, '#ffad3b', e[0], e[1], e[2], 'glow', 1.5, 0.5, 0.45)
    // webbed fins where ears would be
    for (let i = 0; i < 6; i++) {
      const a = -0.55 + i * 0.36, l = (0.85 + 0.35 * Math.sin(i * 0.62)) * 0.95
      const p = [0, 0.4, 0.75, 1].map((t) => place(q * (0.6 + 0.42 * l * t * (1 - t * 0.25)), -0.12 + Math.sin(a) * l * t * 0.85, -0.12 - Math.cos(a) * l * t * 0.8))
      k.geo(blade(p, 0.1 * s, 0.03 * s, [q * 0.8, 0, 0.6], 8), '', 'metal')
    }
  }
  return (x: number, y: number, z: number): V => { const c = Math.cos(nod), n = Math.sin(nod); return [at[0] + x * s, at[1] + (y * c - z * n) * s, at[2] + (y * n + z * c) * s] }
}

/** The Oracle: robed, crowned with two great fins, the drowned world held in both hands. */
export function* oracle(k: Kit): Work {
  const O: V = [0, 6.75, 1.62], R = 0.92
  const fingers: [V, V, V][] = []
  for (const q of [-1, 1]) for (let i = 0; i < 5; i++) {
    const on = (a: number, b: number, r: number): V => [O[0] + q * Math.cos(b) * Math.cos(a) * r, O[1] + Math.sin(b) * r, O[2] + Math.cos(b) * Math.sin(a) * r]
    const b = i === 4 ? 0.95 : 0.42 - i * 0.3
    fingers.push(i === 4 ? [on(0.05, 0.25, R + 0.12), on(0.35, 0.62, R + 0.1), on(0.7, b, R + 0.05)] : [on(0.12, b * 0.7 - 0.12, R + 0.14), on(0.62, b, R + 0.17), on(1.12 - i * 0.04, b * 1.12, R + 0.05)])
  }
  const f: Field = (x, y, z) => {
    // robe: hangs from the waist in deep folds that open towards the floor
    const th = Math.atan2(z, x), u = clamp(1 - y / 7.2, 0, 1)
    const fold = Math.sin(th * 11 + Math.sin(y * 0.45) * 0.5) * 0.6 + Math.sin(th * 17 + 1.3 + y * 0.12) * 0.4
    const wide = 0.98 + 1.0 * Math.pow(u, 1.25) + fold * (0.035 + 0.17 * u)
    let d = Math.max((Math.hypot(x, z * 1.16) - wide) * 0.72, y - 7.9, -y - 0.2)
    d = join(d, egg(x, y, z, 0, 8.55, 0, 1.28, 1.55, 0.86), 0.5)
    const ax = Math.abs(x)
    d = join(d, limb(ax, y, z, [0, 9.75, -0.08], [1.4, 9.62, -0.05], 0.52, 0.5), 0.4)
    d = join(d, limb(ax, y, z, [0, 9.9, -0.12], [0, 10.7, -0.05], 0.6, 0.42), 0.35)
    // mantle over the shoulders and down the back
    const mt = Math.sin(th * 9 + 0.6) * 0.05 * clamp((10 - y) / 6, 0, 1)
    const cloak = Math.max((Math.hypot(x * 0.86, (z + 0.35) * 1.15) - (1.3 + 0.95 * clamp((9.8 - y) / 9.8, 0, 1) + mt * 2.2)) * 0.75, z + 0.1 - 0.5 * Math.abs(x) * 0.35, y - 9.35 + 0.12 * x * x * 0.5, -y - 0.2)
    d = join(d, cloak, 0.3)
    // arms in wide sleeves
    d = join(d, limb(ax, y, z, [1.6, 9.5, -0.05], [2.0, 7.75, 0.15], 0.5, 0.44), 0.25)
    const crease = 0.045 * Math.sin((y * 0.9 + z * 1.6) * 6)
    d = join(d, limb(ax, y, z, [2.0, 7.75, 0.15], [1.28, 6.95, 1.15], 0.46, 0.42) + crease, 0.16)
    d = join(d, limb(ax, y, z, [1.75, 7.1, 0.45], [1.62, 5.2, 0.42], 0.42, 0.13) + crease, 0.28)
    d = join(d, limb(ax, y, z, [1.35, 6.95, 1.0], [0.98, 6.72, 1.55], 0.23, 0.2), 0.06)
    // a broad ridged collar, scalloped at the hem
    const q = Math.hypot(x * 0.92, (y - 10.5) * 1.05, z * 1.1) + 0.1 * clamp((10.3 - y) * 0.9, 0, 1) * Math.cos(Math.atan2(x, 10.6 - y) * 12) * (z > 0 ? 1 : 0)
    if (q < 2.25) d -= 0.13 * clamp((2.2 - q) * 7, 0, 1) + 0.04 * Math.sin(q * 15)
    d = Math.min(d, egg(x, y, z, O[0], O[1], O[2], R, R, R))
    if (z > 1 && Math.abs(y - O[1]) < 1.6) for (const [a, b, c] of fingers) d = join(Math.min(limb(x, y, z, a, b, 0.13, 0.115), limb(x, y, z, b, c, 0.115, 0.06)), d, 0.05)
    return d
  }
  k.geo(yield* carving(f, [-2.9, -0.1, -2.7], [2.9, 10.9, 2.9], 0.085, 0.05), '', 'metal')
  // the world it holds: bands and a scroll of current
  k.torus(R * 1.01, 0.045, GOLD, ...O, 'metal', 1.2, 0.3, 0)
  k.torus(R * 1.01, 0.035, GOLD, ...O, 'metal', 1.75, -0.5, 0)
  // stole: two gilt edges down the front, scrolls beside and between them
  const F: V = [0, 0, -1]
  for (const q of [-1, 1] as const) {
    const S: V = [-q, 0, 0]
    yield
    inlay(k, f, Array.from({ length: 22 }, (_, i) => [q * (0.44 + i * 0.014), 5.6 - i * 0.26, 4]), F, 0.055, GOLD)
    for (let i = 0; i < 4; i++) inlay(k, f, scroll(q * (1.12 + i * 0.1), 5.0 - i * 1.28, 0.46 + i * 0.06, 2.1, q, 1.57, (u, v) => [u, v, 4]), F, 0.045, GOLD)
    for (let i = 0; i < 4; i++) inlay(k, f, scroll(-0.75, 7.4 - i * 1.75, 0.66 + i * 0.07, 2.2, i % 2 ? 1 : -1, 1.57, (u, v) => [q * 4, v, u]), S, 0.055, GOLD)
  }
  for (let i = 0; i < 4; i++) inlay(k, f, scroll(0, 4.7 - i * 1.2, 0.33, 1.7, i % 2 ? 1 : -1, 1.57, (u, v) => [u, v, 4]), F, 0.04, GOLD)
  for (let i = 0; i < 4; i++) inlay(k, f, scroll(0, 7.9 - i * 1.85, 0.72 + i * 0.05, 2.4, i % 2 ? 1 : -1, i % 2 ? -1.57 : 1.57, (u, v) => [u, v, -5]), [0, 0, 1], 0.06, GOLD)
  yield
  // stiff collar of fins behind the neck
  for (let i = 0; i < 13; i++) {
    const a = -1.25 + (i / 12) * 2.5 + Math.PI / 2, l = 1.25 + 0.3 * Math.cos((i - 6) * 0.35)
    k.geo(blade([[Math.cos(a) * 0.85, 9.95, -0.35 - Math.abs(Math.sin(a)) * 0.2], [Math.cos(a) * 1.25, 10.2 + Math.sin(a) * 0.35, -0.75], [Math.cos(a) * (0.9 + l), 10.1 + Math.sin(a) * l * 0.95, -0.8]], 0.17, 0.05, [0, 0.3, 1], 8), '', 'metal')
  }
  const on = yield* head(k, [0, 11.45, 0.18], 0.86, 0.2, 1)
  // diadem and the two tall fins that sweep up and back from it
  k.tube(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 6.283; return on(Math.cos(a) * 0.68, 0.46 + 0.1 * Math.sin(a), -0.12 + Math.sin(a) * 0.86) }), 0.075, GOLD, 'metal', 48)
  k.geo(blade([on(0, 0.36, 0.82), on(0, 0.95, 0.86), on(0, 1.55, 0.62)], 0.16, 0.08, [0, 0, 1], 8, 0.8), '', 'metal')
  for (const q of [-1, 1]) for (let i = 0; i < 11; i++) {
    const t = i / 10, z0 = 0.62 - t * 1.25, l = 3.9 - 2.35 * Math.pow(t, 1.15), lean = 0.35 + t * 1.15
    k.geo(blade([on(q * (0.3 + 0.32 * Math.sin((t * 0.8 + 0.2) * 3)), 0.55, z0), on(q * (0.62 + t * 0.12), 0.75 + l * 0.32, z0 + 0.14 - lean * 0.35), on(q * (0.78 + t * 0.12), 0.8 + l * 0.68, z0 - 0.15 - lean * 0.85), on(q * 0.62, 0.75 + l * 0.92, z0 - 0.75 - lean * 1.55)], 0.2, 0.05, [1, 0, q * 0.12], 16, i ? 0 : 0.7), '', 'metal')
  }
}

/** The Warden: a crested giant in scrollwork armour, leaning on a trident. */
export function* warden(k: Kit): Work {
  const G: V = [-2.75, 8.25, 1.55]
  const f: Field = (x, y, z) => {
    const ax = Math.abs(x), th = Math.atan2(z, x)
    // legs in greaves
    let d = limb(ax, y, z, [0.62, 6.1, 0], [0.88, 3.45, 0.12], 0.72, 0.5)
    d = join(d, limb(ax, y, z, [0.88, 3.3, 0.02], [0.98, 0.7, -0.12], 0.5, 0.32), 0.15)
    d = join(d, egg(ax, y, z, 0.92, 2.55, -0.18, 0.44, 0.75, 0.44), 0.2)
    d = join(d, egg(ax, y, z, 0.88, 3.45, 0.42, 0.36, 0.42, 0.26), 0.08)
    d = join(d, limb(ax, y, z, [0.98, 0.32, -0.25], [1.08, 0.2, 0.95], 0.36, 0.3), 0.15)
    // trunk
    d = join(d, egg(x, y, z, 0, 6.3, 0, 1.1, 0.75, 0.8), 0.3)
    d = join(d, egg(x, y, z, 0, 7.35, 0.02, 1.0, 1.05, 0.72), 0.3)
    d = join(d, egg(x, y, z, 0, 8.8, 0, 1.52, 1.2, 0.98), 0.35)
    d = join(d, egg(ax, y, z, 0.68, 9.2, 0.6, 0.86, 0.5, 0.36), 0.2)
    for (let i = 0; i < 3; i++) d = join(d, egg(ax, y, z, 0.32, 8.12 - i * 0.48, 0.68, 0.3, 0.22, 0.16), 0.07)
    d = join(d, limb(ax, y, z, [0.2, 10.65, -0.1], [1.35, 9.85, -0.12], 0.44, 0.42), 0.3)
    d = join(d, limb(x, y, z, [0, 9.3, 0], [0, 10.7, 0], 0.7, 0.5), 0.2)
    // war skirt: overlapping straps
    const s = clamp((6.9 - y) / 2.9, 0, 1), strap = Math.abs(Math.sin(th * 8)), tier = 0.09 * ((y * 0.95) % 1)
    d = Math.min(d, Math.max((Math.hypot(x, z * 1.2) - (1.12 + 0.55 * s + 0.09 * Math.pow(strap, 0.35) - tier)) * 0.8, y - 6.75, 4.05 + 0.25 * (1 - strap) - y))
    d = join(d, Math.max(Math.abs(Math.hypot(x, z * 1.25) - 1.12) - 0.16, Math.abs(y - 6.78) - 0.24), 0.04)
    // cloak down the back
    const w = 1.45 + 0.85 * clamp((9.9 - y) / 9.9, 0, 1) + Math.sin(th * 10 + y * 0.1) * 0.13 * clamp((10 - y) / 7, 0, 1)
    d = join(d, Math.max((Math.hypot(x * 0.92, (z + 0.5) * 1.12) - w) * 0.75, -((Math.hypot(x * 0.92, (z + 0.42) * 1.12) - w + 0.32) * 0.75), z + 0.25, y - 9.75 + 0.16 * x * x * 0.5, -y - 0.2), 0.25)
    // near arm hangs with a closed fist, far arm grips the trident
    d = join(d, limb(x, y, z, [1.95, 9.45, 0], [2.42, 7.75, -0.1], 0.6, 0.45), 0.2)
    d = join(d, limb(x, y, z, [2.42, 7.75, -0.1], [2.42, 6.2, 0.5], 0.46, 0.28), 0.12)
    d = join(d, egg(x, y, z, 2.4, 5.78, 0.68, 0.3, 0.36, 0.36), 0.1)
    if (y < 6.4 && x > 1.8) for (let i = 0; i < 4; i++) d = join(d, limb(x, y, z, [2.2, 5.92 - i * 0.14, 0.98 - i * 0.02], [2.6, 5.92 - i * 0.14, 0.94 - i * 0.02], 0.095, 0.1), 0.035)
    d = join(d, limb(x, y, z, [-1.95, 9.45, 0], [-2.75, 7.95, 0.0], 0.6, 0.45), 0.2)
    d = join(d, limb(x, y, z, [-2.75, 7.95, 0.0], [-2.72, 8.2, 1.3], 0.45, 0.27), 0.12)
    d = join(d, egg(x, y, z, G[0] + 0.1, G[1], G[2] - 0.1, 0.3, 0.38, 0.32), 0.1)
    if (x < -2 && y > 7.5) for (let i = 0; i < 4; i++) d = join(d, limb(x, y, z, [G[0] - 0.28, G[1] + 0.27 - i * 0.18, G[2] + 0.12], [G[0] + 0.18, G[1] + 0.27 - i * 0.18, G[2] + 0.3], 0.1, 0.09), 0.035)
    // layered pauldrons
    for (let i = 0; i < 3; i++) {
      const p = egg(ax, y, z, 1.86 + i * 0.12, 9.78 - i * 0.42, 0, 0.92 - i * 0.05, 0.62, 0.9 - i * 0.05)
      d = Math.min(d, Math.max(p, 9.45 - i * 0.42 - y))
    }
    // fish-scale mail on the thighs and arms
    if (y < 9.2 && ax > 0.4 && y > 3.6) d -= 0.018 * Math.abs(Math.sin(y * 7) * Math.cos(th * 9))
    return d
  }
  k.geo(yield* carving(f, [-3.4, -0.1, -2.8], [3.3, 11, 2.3], 0.085, 0.05), '', 'metal')
  const line = (pts: number[][], way: V, r = 0.055) => inlay(k, f, pts, way, r, GOLD)
  const F: V = [0, 0, -1], B: V = [0, 0, 1]
  // breastplate: one great whorl, with a wave running out of it to each shoulder
  line(scroll(0, 8.72, 0.5, 2.6, 1, 1.57, (u, v) => [u, v, 4]), F, 0.065)
  for (const q of [-1, 1] as const) {
    const S: V = [-q, 0, 0]
    yield
    line(Array.from({ length: 16 }, (_, i) => [q * (0.42 + i * 0.075), 9.0 + Math.sin(i * 0.28) * 0.5, 4]), F, 0.05)
    line(Array.from({ length: 16 }, (_, i) => [q * (0.5 + i * 0.05), 8.6 - Math.sin(i * 0.21) * 0.55, 4]), F, 0.05)
    line(scroll(q * 0.45, 7.55, 0.32, 1.8, q, 1.57, (u, v) => [u, v, 4]), F, 0.045)
    line(scroll(0, 9.72, 0.5, 2.3, q, 1.57, (u, v) => [q * 5, v, u]), S, 0.065)
    line(scroll(-0.05, 7.05, 0.26, 1.6, q, 1, (u, v) => [q * 5, v, u + 0.15]), S, 0.045)
    line(scroll(q * 0.97, 2.0, 0.27, 1.8, q, 1.5, (u, v) => [u, v, 4]), F, 0.045)
    line(scroll(q * 0.92, 2.75, 0.24, 1.6, q > 0 ? -1 : 1, 1.5, (u, v) => [u, v, 4]), F, 0.045)
    // rims of the shoulder plates
    for (let i = 0; i < 3; i++) k.tube(Array.from({ length: 33 }, (_, j) => { const t = (j / 32) * 6.283; return [q * (1.86 + i * 0.12) + Math.cos(t) * (0.92 - i * 0.05) * 0.86, 9.46 - i * 0.42, Math.sin(t) * (0.9 - i * 0.05) * 0.86] }), 0.05, GOLD, 'metal', 64)
    // the cloak is one long rolling wave
    for (let i = 0; i < 5; i++) {
      const y = 8.1 - i * 1.62, r = 0.74 + i * 0.05
      yield
      line(scroll(q * (0.74 + i * 0.07), y, r * 0.88, 2.4, i % 2 ? 1 : -1, i % 2 ? -1.57 : 1.57, (u, v) => [u, v, -5]), B, 0.065)
      if (i) line(scroll(-1.0 - i * 0.04, y + 0.5, r * 0.78, 2.2, i % 2 ? -1 : 1, i % 2 ? 1.57 : -1.57, (u, v) => [q * 5, v, u]), S, 0.06)
    }
    // fins along the forearms
    for (let i = 0; i < 4; i++) {
      const b: V = q > 0 ? [2.5, 7.6 - i * 0.32, -0.45 + i * 0.12] : [-2.85, 7.75 + i * 0.05, -0.2 + i * 0.3]
      k.geo(blade(q > 0 ? [b, [2.75, b[1] + 0.1, b[2] - 0.45], [2.85, b[1] + 0.45, b[2] - 0.95]] : [b, [-3.05, b[1] - 0.5, b[2] - 0.1], [-3.2, b[1] - 0.85, b[2] - 0.45]], 0.15, 0.045, [1, 0, 0], 8), '', 'metal')
    }
  }
  k.tube(Array.from({ length: 27 }, (_, i) => { const a = (i / 26) * 6.283; return [Math.cos(a) * 1.29, 6.98, Math.sin(a) * 1.04] }), 0.055, GOLD, 'metal', 60)
  k.torus(0.3, 0.09, GOLD, 0, 6.78, 1.06, 'metal', 0, 0, 0, 24)
  // trident
  k.cyl(0.115, 0.13, 13.2, OLD, G[0], 6.5, G[2], 'metal')
  for (const y of [0.4, 6.2, 10.2, 12.9]) k.torus(0.16, 0.06, GOLD, G[0], y, G[2], 'metal', Math.PI / 2, 0, 0, 20)
  k.geo(blade([[G[0], 13, G[2]], [G[0], 14.2, G[2]], [G[0], 15.7, G[2]]], 0.24, 0.12, [0, 0, 1], 12, 0.7), '', 'metal')
  for (const q of [-1, 1]) {
    k.tube([[G[0], 12.95, G[2]], [G[0] + q * 0.55, 12.95, G[2]], [G[0] + q * 0.86, 13.35, G[2]], [G[0] + q * 0.82, 14, G[2]]], 0.1, GOLD, 'metal', 16)
    k.geo(blade([[G[0] + q * 0.82, 13.9, G[2]], [G[0] + q * 0.76, 14.5, G[2]], [G[0] + q * 0.84, 15.2, G[2]]], 0.2, 0.1, [0, 0, 1], 10, 0.7), '', 'metal')
  }
  const on = yield* head(k, [0, 11.55, 0.22], 0.86, 0.24, 1.5)
  // war helm: browband, cheek guards, and a crest of blades down the middle
  k.tube(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 6.283; return on(Math.cos(a) * 0.69, 0.44 + 0.08 * Math.sin(a), -0.12 + Math.sin(a) * 0.87) }), 0.085, GOLD, 'metal', 48)
  for (const q of [-1, 1]) {
    k.geo(blade([on(q * 0.66, 0.42, 0.18), on(q * 0.6, -0.1, 0.3), on(q * 0.42, -0.62, 0.5)], 0.15, 0.06, [q, 0, 0.5], 10, 0.3), '', 'metal')
    for (let i = 0; i < 7; i++) {
      const t = i / 6
      k.geo(blade([on(q * 0.5, 0.55, 0.3 - t * 0.85), on(q * (0.82 + t * 0.1), 1.05 + (1 - t) * 0.3, -0.05 - t * 1.0), on(q * (0.95 + t * 0.12), 1.5 + (1 - t) * 0.85, -0.75 - t * 1.05)], 0.17, 0.05, [1, 0, q * 0.4], 10), '', 'metal')
    }
  }
  for (let i = 0; i < 13; i++) {
    const t = i / 12, a = 0.95 + t * 2.15, l = 1.5 + 1.0 * Math.sin((t * 0.75 + 0.22) * 3.1)
    const b: V = [0, 0.32 + Math.sin(a) * 0.76, -0.12 + Math.cos(a) * 0.86]
    k.geo(blade([on(...b), on(0, b[1] + Math.sin(a) * l * 0.5 + 0.12, b[2] + Math.cos(a) * l * 0.4 - 0.2), on(0, b[1] + Math.sin(a) * l * 0.75 + 0.22, b[2] + Math.cos(a) * l * 0.6 - 0.95 - 0.2 * t)], 0.19, 0.07, [1, 0, 0], 12, i ? 0 : 0.7), '', 'metal')
  }
}
