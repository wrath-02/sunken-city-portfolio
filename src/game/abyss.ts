import * as THREE from 'three'
import { LOST, signs } from '../content'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Kit, STENCIL, burn, canvasTexture, rnd } from './kit'
import { lettered, stencil } from './sign'
import { BRONZE, rock } from './parts'
import { EDGE, WRECK, floorAt } from './layout'
import type { Solid } from './world'

/** Everything past the last notice: dying signs, bones, and what is left of
 *  the first submarine. */
const RUST = new THREE.Color('#4a2415'), ENAMEL = new THREE.Color('#b27c1c'), DARK = new THREE.Color('#1c1712')

/** An enamel warning board, snapped down the middle. A letter written as "_x"
 *  has flaked off and only its ghost is left. */
function notice(k: Kit, lines: string[], x: number, z: number, ry: number, drop: number, lamp: THREE.Material) {
  const W = 8.4, H = 4.2, y = floorAt(x, z) - 0.3
  // draws the old lettering took, so the rocks stay put
  burn(lines === signs.warnings[0] ? 1608 : lines === signs.warnings[2] ? 1601 : 1598)
  const words = stencil(W, H, 120, (w, h) => lines.map((l, i) => ({
    text: l.replace(/_/g, ''), gone: [...l].flatMap((c, j) => (c === '_' ? [j - l.slice(0, j).split('_').length + 1] : [])),
    x: w / 2, y: h * (i ? 0.7 : 0.33), size: h * 0.4, max: w * 0.82, font: STENCIL, weight: '800', track: 0.03,
  })), { frame: 0.03, bolts: [[0.04, 0.07], [0.96, 0.07], [0.04, 0.93], [0.96, 0.93]] })
  const mat = lettered(words, { kind: 'enamel', w: W, h: H, col: '#a8791f', second: '#17110b', glow: 0.17 })
  const crack = [...Array(9)].map((_, i) => [Math.sin(i * 2.6 + x) * 0.38 + (i % 2 ? 0.22 : -0.16), (H * i) / 8] as [number, number])
  const piece = (side: 1 | -1, rot: number, dx: number, dy: number) => {
    const s = new THREE.Shape()
    s.moveTo((side * W) / 2, 0); s.lineTo((side * W) / 2, H)
    for (const [cx, cy] of [...crack].reverse()) s.lineTo(cx + side * 0.05, cy)
    s.closePath()
    const front = new THREE.ShapeGeometry(s), uv = front.attributes.uv, p = front.attributes.position
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H)
    // swing each half about its outer top corner, where the chain still holds
    const hx = (side * W) / 2
    const place = (g: THREE.BufferGeometry) => g.translate(-hx, -H, 0).rotateZ(rot).translate(hx + dx, H + 2.1 + dy, 0)
    place(front).translate(0, 0, 0.09)
    k.geo(place(new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false }).translate(0, 0, -0.06)), '#4a2c17', 'metal')
    const m = new THREE.Mesh(front, mat)
    m.applyMatrix4(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z))
    k.group.add(m)
  }
  k.at(x, y, z, ry, () => {
    piece(-1, 0.04, 0, 0)
    piece(1, 0.1 + drop * 0.5, 0.2, -drop)
    for (const s of [-1, 1]) {
      k.cyl(0.13, 0.17, 8, '#4a3a2a', s * 4.35 + s * 0.2, 3.7, -0.15, 'metal', 0.03, 0, s * (s > 0 ? 0.1 : -0.03))
      for (let i = 0; i < 5; i++) k.torus(0.13, 0.035, '#6b5a40', s * 4.3, 6.4 + i * 0.2 - (s > 0 ? drop * 0.6 : 0), 0, 'metal', 0, i % 2 ? 0 : 1.57, 0, 14)
    }
    k.cyl(0.2, 0.24, 0.24, BRONZE, -4.4, 7.7, -0.15, 'metal')
  })
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), lamp)
  bulb.position.set(-4.4, 8, -0.15).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry).add(new THREE.Vector3(x, y, z))
  k.group.add(bulb)
}

/** ribs of something large, picked clean */
function bones(k: Kit, z0: number, n: number) {
  const BONE = ['#b9b39a', '#a8a48e', '#c4bda2']
  for (let i = 0; i < n; i++) {
    const z = z0 - i * 5, r = 9.5 - Math.abs(i - n * 0.4) * 0.7, y = floorAt(0, z)
    k.ball(0.95, BONE[i % 3], 1 + Math.sin(i) * 0.4, y + 0.3, z, 'plain', 1.2, 0.8, 1.5)
    for (const s of [-1, 1]) {
      const cut = (i * 7 + (s > 0 ? 3 : 0)) % 5 === 0 ? 0.55 : 1, pts: number[][] = []
      for (let j = 0; j <= 7; j++) { const a = (j / 7) * 2.35 * cut; pts.push([1 + s * Math.sin(a) * r, y + 0.2 + (1 - Math.cos(a)) * r * 0.62, z - Math.sin(a) * 1.6]) }
      k.tube(pts, 0.34 - i * 0.012, BONE[(i + (s > 0 ? 1 : 0)) % 3], 'plain', 22)
    }
  }
}

/** K-129, bitten in half and left open */
export function firstSub(k: Kit) {
  const S = 1.7, [X, Y, Z] = WRECK
  const hull = new THREE.SplineCurve([[0, -2.1], [0.5, -2.02], [0.92, -1.6], [1.1, -0.9], [1.12, 0.3], [0.95, 1.3], [0.55, 2.1], [0.2, 2.45], [0, 2.5]].map((a) => new THREE.Vector2(a[0], a[1]))).getPoints(48)
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.2, side: THREE.DoubleSide })
  /** part of the hull from a to b along its length; the bitten end is left ragged */
  const shell = (a: number, b: number, torn: 'a' | 'b', phi: number, arc: number) => {
    const pts = hull.filter((p) => p.y >= a && p.y <= b).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y))
    const g = new THREE.LatheGeometry(pts, 72, phi, arc), p = g.attributes.position, c = new Float32Array(p.count * 3), q = new THREE.Color()
    const end = torn === 'a' ? a : b, sign = torn === 'a' ? 1 : -1
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ang = Math.atan2(z, x), near = Math.max(0, 1 - Math.abs(y - end) / 0.75)
      // a row of tooth marks, with the metal peeled outwards between them
      const bite = Math.abs(Math.sin(ang * 4.5 + 0.4)) * (0.6 + 0.3 * Math.sin(ang * 2)) + Math.sin(ang * 23) * 0.05, out = 1 + near * near * (0.16 + 0.3 * Math.sin(ang * 9))
      p.setXYZ(i, x * out, y + sign * near * bite, z * out)
      const rust = THREE.MathUtils.clamp(Math.sin(x * 5 + y * 3) * Math.cos(z * 6 - y * 4) * 0.5 + Math.sin(y * 11 + ang * 3) * 0.25 + 0.55 + near * 0.8, 0, 1)
      q.copy(ENAMEL).lerp(RUST, rust).lerp(DARK, near * 0.55)
      c.set([q.r, q.g, q.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    g.computeVertexNormals()
    return new THREE.Mesh(g.rotateX(Math.PI / 2), skin)
  }
  const part = (shellMesh: THREE.Mesh, extra: (q: Kit) => void, x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
    const q = new Kit(), g = new THREE.Group()
    extra(q)
    g.add(shellMesh, q.build())
    g.traverse((o) => { o.castShadow = o.receiveShadow = true })
    g.position.set(X + x, Y + y, Z + z)
    g.rotation.set(rx, ry, rz, 'YXZ')
    g.scale.setScalar(S)
    k.group.add(g)
  }
  const plate = canvasTexture(800, 190, (g, w, h) => {
    g.fillStyle = '#a8741f'; g.fillRect(0, 0, w, h)
    g.font = `800 130px ${STENCIL}`; g.textAlign = 'center'; g.fillStyle = '#4d1d12'
    g.fillText(LOST, w / 2, 142, 760)
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(60,30,14,${rnd(0.1, 0.5)})`; g.beginPath(); g.arc(rnd(w), rnd(h), rnd(2, 16), 0, 7); g.fill() }
  })
  // stern: tower, fin and name, its torn mouth turned towards you
  part(shell(-0.35, 2.5, 'a', 0, Math.PI * 2), (q) => {
    q.cyl(0.55, 0.62, 0.75, '#9a6a22', 0, 1.25, 0.5, 'metal', 0, 0, 0, 32)
    q.cyl(0.64, 0.64, 0.1, '#5e2417', 0, 1.62, 0.5, 'metal', 0, 0, 0, 32)
    q.tube([[0.2, 1.6, 0.7], [0.25, 2.2, 0.8], [0.7, 2.5, 1.1]], 0.055, BRONZE, 'metal')
    q.box(0.07, 1.5, 0.7, '#5e2417', 0, 0.3, 2, 'metal', 0.03)
    for (const s of [-1, 1]) {
      q.box(1, 0.07, 0.7, '#5e2417', s * 1.1, -0.25, 1.6, 'metal', 0.03, 0, 0, s * 0.3)
      q.torus(0.2, 0.05, BRONZE, s * 1.12, 0.32, 0.85, 'metal', 0, Math.PI / 2, 0, 28)
    }
    q.panel(1.25, 0.3, plate, 1.14, -0.2, 0.72, { ry: Math.PI / 2, glow: 0.3 })
    q.panel(1.25, 0.3, plate, -1.14, -0.2, 0.72, { ry: -Math.PI / 2, glow: 0.3 })
    // ribs, bent pipes and hanging cable inside
    for (const z of [0.35, 0.9, 1.4]) q.torus(1 - z * 0.13, 0.05, '#2c2119', 0, 0, z, 'metal', 0, 0, 0, 36)
    for (const [a, b] of [[0.6, 0.5], [-0.5, 0.7], [0.1, -0.8]]) q.tube([[a, b, 1.6], [a * 1.1, b, 0.4], [a * 1.5, b * 0.9 - 0.2, -0.5], [a * 1.9, b * 0.5 - 0.5, -0.9]], 0.035, '#2c2119', 'metal')
    q.box(0.7, 0.1, 0.6, '#3a4a48', 0, -0.55, 0.8, 'plain', 0.03)
    q.box(0.7, 0.7, 0.1, '#3a4a48', 0, -0.2, 1.12, 'plain', 0.03)
    q.ball(0.13, '#ffcf8c', 0, 0.75, 0.6, 'lit')
  }, 1.3, 1.5, -0.6, -0.12, Math.PI - 0.95, 0.2)
  // bow: rolled away, one side of it missing
  part(shell(-2.1, -0.35, 'b', 0.5, 4.5), (q) => {
    q.torus(0.8, 0.07, BRONZE, 0, 0.1, -1.62)
    q.torus(1.02, 0.05, '#2c2119', 0, 0, -0.95, 'metal', 0, 0, 0, 36)
    for (const s of [-1, 1]) q.cyl(0.2, 0.15, 0.3, '#3a3a34', s * 0.62, -0.55, -1.95, 'metal', Math.PI / 2)
  }, -3.7, 0.8, 0.6, 0.1, 0.55, 1.2)
  // one tooth never came out
  k.geo(new THREE.ConeGeometry(0.42, 2.3, 6).scale(1, 1, 0.4), '#e6dcc0', 'plain', X + 0.35, Y + 2.5, Z + 0.45, Math.PI - 0.35, 0.4, 0.3)
  for (let i = 0; i < 16; i++) {
    const a = rnd(6.3), d = rnd(3, 6.5)
    k.box(rnd(0.2, 0.9), 0.05, rnd(0.2, 0.7), i % 3 ? '#8a5f22' : '#3a2a1c', X + Math.cos(a) * d, floorAt(X, Z) + rnd(0.1, 0.35) + Math.max(0, 5 - d) * 0.4, Z + Math.sin(a) * d * 0.8, 'metal', 0.02, rnd(-0.5, 0.5), rnd(6), rnd(-0.5, 0.5))
  }
}

/** The gantry that marks the end of the chart, whole and lit, with a chain of
 *  buoys running from wall to wall. */
function lastLine(k: Kit, solids: Solid[], lamp: THREE.Material) {
  const Z = EDGE, W = 21, H = 6.4, y = floorAt(0, Z), foot = y + 14
  burn(780)
  // five sheets of steel, bolted to a frame and painted where they hang
  const SHEETS = 5, w = W - 0.3, h = H - 0.3, bolts: [number, number][] = []
  for (let i = 0; i < SHEETS; i++) for (const u of [0.05, 0.5, 0.95]) for (const v of [0.035, 0.965]) bolts.push([(i + u) / SHEETS, v])
  const words = stencil(w, h, 104, (a, b) => [
    { text: signs.lastLine.title, x: a / 2, y: b * 0.405, size: b * 0.34, max: a * 0.9, font: STENCIL, weight: '800', track: 0.05 },
    // { text: signs.lastLine.sub, x: a / 2, y: b * 0.7, size: b * 0.18, max: a * 0.74, font: STENCIL, weight: '800', track: 0.09 },
  ], { hazard: 0.115, bolts, seams: [0.2, 0.4, 0.6, 0.8] })
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 1.6), b = floorAt(x, Z)
    k.box(4.2, 1.6, 4.2, '#77796c', x, b + 0.4, Z, 'stone', 0.12)
    // lattice legs
    for (const a of [-1, 1]) for (const c of [-1, 1]) k.cyl(0.13, 0.17, 21.6, '#8a6a34', x + a * 0.75, b + 11.3, Z + c * 0.75, 'metal', 0, 0, 0, 8)
    for (let i = 0; i < 10; i++) { const h = b + 1.8 + i * 2; for (const c of [-1, 1]) { k.box(2.55, 0.12, 0.12, '#8a6a34', x, h + 1, Z + c * 0.75, 'metal', 0.02, 0, 0, i % 2 ? 0.92 : -0.92); k.box(0.12, 0.12, 2.55, '#8a6a34', x + c * 0.75, h + 1, Z, 'metal', 0.02, i % 2 ? 0.92 : -0.92) } }
    k.ball(0.55, '#c9a25a', x, b + 22.4, Z, 'metal')
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), lamp); m.position.set(x, b + 22.8, Z); k.group.add(m)
    solids.push({ x, z: Z, hx: 1.6, hz: 1.6, top: b + 22 })
  }
  for (const h of [foot + H + 0.7, foot - 0.4]) k.box(W + 4, 0.4, 0.5, '#8a6a34', 0, h, Z, 'metal', 0.06)
  for (const x of [-8, 0, 8]) k.box(0.3, H + 1, 0.4, '#8a6a34', x, foot + H / 2, Z - 0.3, 'metal', 0.05)
  k.box(W, H, 0.3, '#5a3a1c', 0, foot + H / 2, Z, 'metal', 0.06)
  const sheets: THREE.BufferGeometry[] = []
  for (let i = 0; i < SHEETS; i++) {
    const sw = w / SHEETS, g = new THREE.PlaneGeometry(sw - 0.05, h, 26, 34), p = g.attributes.position, uv = g.attributes.uv
    // something has leaned on them since: dents, a bulge between the bolts, one corner prised up
    const dents = [0, 1, 2].map((j) => [Math.sin(i * 7.3 + j * 2.1) * sw * 0.36, Math.sin(i * 3.7 + j * 4.4) * h * 0.34, 0.45 + 0.4 * Math.abs(Math.sin(i + j * 5)), 0.05 + 0.06 * Math.abs(Math.cos(i * 2 + j))])
    for (let v = 0; v < p.count; v++) {
      const x = p.getX(v), y = p.getY(v)
      let z = 0.09 + 0.05 * Math.sin((x / sw + 0.5) * Math.PI * 2 + i) * Math.cos((y / h) * Math.PI)
      for (const [dx, dy, r, d] of dents) z -= d * Math.exp(-((x - dx) ** 2 + (y - dy) ** 2) / (r * r))
      if (i === SHEETS - 1) z += 0.5 * Math.max(0, (x / sw + 0.5) * 0.9 - (y / h + 0.5) * 1.6 - 0.28) ** 1.4
      uv.setX(v, (i + 0.5 + x / sw) / SHEETS)
      p.setZ(v, Math.max(0.01, z))
    }
    g.computeVertexNormals()
    sheets.push(g.rotateZ(Math.sin(i * 5.1) * 0.004).translate((i + 0.5) * sw - w / 2, foot + H / 2 + Math.sin(i * 2.9) * 0.035, Z + 0.16))
  }
  const skin = new THREE.Mesh(mergeGeometries(sheets), lettered(words, { kind: 'enamel', w, h, col: '#c18a1f', second: '#15100b', glow: 0.5, lamps: 3 }))
  skin.receiveShadow = skin.castShadow = true
  k.group.add(skin)
  for (const [u, v] of bolts) k.cyl(0.085, 0.085, 0.1, '#6b5232', (u - 0.5) * w, foot + H / 2 + (v - 0.5) * h, Z + 0.3, 'metal', Math.PI / 2, 0, u * 40, 6)
  for (const y of [foot + 0.02, foot + H - 0.02]) k.box(W + 0.1, 0.16, 0.42, '#6e5024', 0, y, Z + 0.08, 'metal', 0.03)
  for (const x of [-W / 2, W / 2]) k.box(0.16, H + 0.1, 0.42, '#6e5024', x, foot + H / 2, Z + 0.08, 'metal', 0.03)
  for (const x of [-7, 0, 7]) { k.tube([[x, foot + H + 0.8, Z + 0.2], [x, foot + H + 1.5, Z + 1], [x, foot + H + 1.2, Z + 1.7]], 0.08, '#8a6a34', 'metal', 10); k.cyl(0.2, 0.5, 0.5, '#8a6a34', x, foot + H + 1.05, Z + 1.75, 'metal', 0.5); k.ball(0.26, '#ffd9a0', x, foot + H + 0.85, Z + 1.7, 'lit') }
  solids.push({ x: 0, z: Z, hx: W / 2 + 1.6, hz: 0.6, top: foot + H + 1, low: foot })
  // the line itself: buoys on a chain, either side of the opening
  for (const s of [-1, 1]) {
    let last: number[] | null = [s * (W / 2 + 2.4), y + 5, Z]
    for (let i = 0; i < 5; i++) {
      const x = s * (18.5 + i * 6), b = floorAt(x, Z), h = Math.max(b + 2.4, y + 4.6)
      k.wire([x, b, Z], [x, h, Z], 0, 0.05, '#4b4236')
      k.ball(0.85, i % 2 ? '#d8d2bf' : '#b5452c', x, h + 0.5, Z, 'paint', 1, 1.15, 1)
      k.torus(0.87, 0.09, '#2c2a24', x, h + 0.5, Z, 'metal', Math.PI / 2, 0, 0, 26)
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), lamp); m.position.set(x, h + 1.6, Z); k.group.add(m)
      if (last) k.wire(last, [x, h + 0.4, Z], 0.9, 0.09, '#5d4f3a')
      last = [x, h + 0.4, Z]
    }
  }
}

/** returns the plain ribs, which give way to a real skeleton */
export function abyss(k: Kit, solids: Solid[], lamp: THREE.Material) {
  lastLine(k, solids, lamp)
  // further out, what is left of the older warnings
  const old: [string[], number, number, number, number][] = [
    [signs.warnings[0], -7, EDGE - 92, 0.24, 0.75], [signs.warnings[1], 9, EDGE - 114, -0.32, 1.1], [signs.warnings[2], -8.5, EDGE - 136, 0.4, 0.35],
  ]
  for (const [lines, x, z, ry, drop] of old) { notice(k, lines, x, z, ry, drop, lamp); solids.push({ x, z, hx: 4.6, hz: 1.6, top: floorAt(x, z) + 7.6 }) }
  const carcass = new Kit()
  bones(carcass, EDGE - 146, 6)
  const ribs = carcass.build()
  k.group.add(ribs)
  for (let i = 0; i < 70; i++) {
    const z = rnd(EDGE - 200, EDGE - 14), s = rnd() < 0.5 ? -1 : 1, x = s * rnd(12, 34)
    rock(k, x, floorAt(x, z) - 0.6, z, rnd(1, 4.6), rnd(0.6, 2))
  }
  return ribs
}

/** Open sea floor behind the pass: a few boulders, and K-129 a long way in.
 *  Returns the simple wreck, which gives way to the real one (deep.ts) once that has loaded. */
export function plain(k: Kit, solids: Solid[]) {
  const [X, Y, Z] = WRECK, old = new Kit()
  for (const [x, z, s] of [[0, 0, 5.2], [4.6, -2, 3.4], [-4.8, 1.4, 3.6], [-1, -4, 4], [7.4, 2, 2]]) rock(old, X + x, floorAt(X, Z) - 1.4, Z + z, s, 0.62)
  firstSub(old)
  const first = old.build()
  k.group.add(first)
  solids.push({ x: X, z: Z, hx: 5.4, hz: 2.6, top: Y + 3.4 })
  for (let i = 0; i < 110; i++) {
    const z = rnd(Z - 190, EDGE - 205), s = rnd() < 0.5 ? -1 : 1, x = s * rnd(10, 66)
    rock(k, x, floorAt(x, z) - 0.6, z, rnd(0.8, 4.2), rnd(0.4, 1.5))
  }
  return first
}
