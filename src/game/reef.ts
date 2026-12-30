import * as THREE from 'three'
import type { Spot } from './kit'
import { floorAt } from './layout'

/** Hundreds of scanned corals, stones and plants over the whole length of the city.
 *  Only those near enough to see are drawn, and only the closest in full detail. */

const NEAR = 24
interface Look { geo: THREE.BufferGeometry; mat: THREE.Material }
export class Thicket {
  readonly group = new THREE.Group()
  private where: THREE.Matrix4[] = []
  private tint: THREE.Color[] = []
  private near: THREE.InstancedMesh[] = []
  private far: THREE.InstancedMesh[] = []
  private spot = new Float32Array(0)
  constructor(private close: Look[], private distant: Look[], private shadow = false, private reach = 100, private detail = NEAR) {}
  add(m: THREE.Matrix4, tint = WHITE) { this.where.push(m); this.tint.push(tint) }
  /** make room for everything added so far */
  seal() {
    for (const m of [...this.near, ...this.far]) { this.group.remove(m); m.dispose() }
    const n = this.where.length, make = (l: Look[]) => l.map((p) => {
      const m = new THREE.InstancedMesh(p.geo, p.mat, Math.max(1, n))
      m.setColorAt(0, WHITE)
      m.frustumCulled = false
      m.castShadow = this.shadow
      m.receiveShadow = true
      m.count = 0
      this.group.add(m)
      return m
    })
    this.near = make(this.close)
    this.far = make(this.distant)
    this.spot = new Float32Array(n * 4)
    this.where.forEach((m, i) => { const e = m.elements; this.spot.set([e[12], e[13], e[14], Math.hypot(e[4], e[5], e[6]) + Math.hypot(e[0], e[1], e[2])], i * 4) })
  }
  /** choose what to draw from here, looking along `dir` */
  sort(eye: THREE.Vector3, dir: THREE.Vector3) {
    let a = 0, b = 0
    const s = this.spot
    for (let i = 0; i < this.where.length; i++) {
      const x = s[i * 4] - eye.x, y = s[i * 4 + 1] - eye.y, z = s[i * 4 + 2] - eye.z, r = s[i * 4 + 3], d = Math.hypot(x, y, z) - r * 0.5, along = x * dir.x + y * dir.y + z * dir.z
      // out of sight in the murk, behind, or well off to the side; big ones last longer
      if (d > this.reach + r * 2 || along < -r - 9) continue
      const wide = Math.max(0, along) * 1.9 + r + 10
      if (x * x + y * y + z * z - along * along > wide * wide) continue
      const full = d < this.detail + r * 0.8 || !this.far.length, list = full ? this.near : this.far, at = full ? a++ : b++
      for (const m of list) { m.setMatrixAt(at, this.where[i]); m.setColorAt(at, this.tint[i]) }
    }
    for (const [list, n] of [[this.near, a], [this.far, b]] as const) for (const m of list) {
      m.count = n
      m.visible = n > 0
      for (const q of [m.instanceMatrix, m.instanceColor!]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * q.itemSize); q.needsUpdate = true }
    }
  }
}
const WHITE = new THREE.Color('#ffffff')

/** re-sorts the thickets, but only once the view has really changed */
export function gardener(all: Thicket[]) {
  const eye = new THREE.Vector3(1e6, 0, 0), dir = new THREE.Vector3(), now = new THREE.Vector3()
  return (cam: THREE.Camera, force = false) => {
    cam.getWorldDirection(now)
    if (!force && eye.distanceToSquared(cam.position) < 2.2 && dir.dot(now) > 0.985) return
    eye.copy(cam.position); dir.copy(now)
    for (const t of all) t.sort(eye, dir)
  }
}

/** Where everything that was noted down while the city was built goes. */
export function sow(spots: Spot[], put: {
  stone: (kind: 'stone' | 'slate' | 'cliffA', m: THREE.Matrix4) => void
  coral: (p: [number, number, number], s: number, glow?: string) => void
  weed: (m: THREE.Matrix4, deep: boolean) => void
  capital: (m: THREE.Matrix4) => void
}, rnd: (a: number, b: number) => number) {
  const at = (x: number, y: number, z: number, ry: number, sx: number, sy: number, sz: number, rx = 0, rz = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz))
  for (const s of spots) {
    if (s.kind === 'capital') { const k = s.s * 3.35; put.capital(at(s.x, s.y - k * 0.965, s.z, 0, k, k, k)); continue }
    if (s.kind === 'weed') { const k = 0.9 + s.s * 0.2; put.weed(at(s.x, s.y - 0.1, s.z, rnd(0, 6.3), k, s.s * rnd(0.85, 1.2), k), s.y < -30); continue }
    if (s.kind === 'coral') { put.coral([s.x, s.y, s.z], s.s * rnd(0.85, 1.35), s.glow); continue }
    const tall = s.tall ?? 0.7
    if (s.s < 3.1 || Math.abs(s.x) < 30) {
      const kind = s.s < 0.9 || rnd(0, 1) < 0.62 ? 'stone' : 'slate', k = s.s * 2.1, h = kind === 'stone' ? Math.min(1.5, tall * 1.45) : Math.min(2.2, tall * 1.9)
      put.stone(kind, at(s.x, Math.min(s.y, floorAt(s.x, s.z) + 0.4) - s.s * 0.22, s.z, rnd(0, 6.3), k, k * h, k, rnd(-0.16, 0.16), rnd(-0.16, 0.16)))
    } else put.stone('cliffA', at(s.x, s.y - s.s * 0.4, s.z, (s.x > 0 ? -1.57 : 1.57) + rnd(-0.5, 0.5), s.s * 2.6, s.s * 2.6 * Math.min(1.5, 0.6 + tall * 0.5), s.s * 2.2))
  }
}
