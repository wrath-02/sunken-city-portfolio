import * as THREE from 'three'
import { DISPLAY, Kit, TEXT, canvasTexture, fit, rnd } from './kit'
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
  const face = canvasTexture(1260, 630, (g, w, h) => {
    g.fillStyle = '#d9a02a'; g.fillRect(0, 0, w, h)
    g.strokeStyle = '#231a10'; g.lineWidth = 16; g.strokeRect(26, 26, w - 52, h - 52)
    g.textBaseline = 'middle'; g.textAlign = 'left'
    lines.forEach((l, i) => {
      const plain = l.replace(/_/g, ''), cy = (h * (i + 0.5 + (lines.length === 2 ? 0.12 : 0) * (i ? -1 : 1))) / lines.length
      fit(g, plain, w * 0.84, i ? 170 : 250, i ? TEXT : DISPLAY, i ? '800' : '')
      let cx = (w - g.measureText(plain).width) / 2
      for (let c = 0; c < l.length; c++) {
        const gone = l[c] === '_'
        if (gone) c++
        g.fillStyle = gone ? 'rgba(60,36,14,.16)' : '#231a10'
        g.fillText(l[c], cx, cy + (gone ? 0 : rnd(-3, 3)))
        cx += g.measureText(l[c]).width
      }
    })
    // rust creeping in from the edges, and runs below it
    for (let i = 0; i < 240; i++) {
      const e = rnd(), px = e < 0.5 ? rnd(w) : rnd() < 0.5 ? rnd(70) : w - rnd(70), py = e < 0.5 ? (rnd() < 0.5 ? rnd(60) : h - rnd(60)) : rnd(h), r = rnd(6, 60)
      const q = g.createRadialGradient(px, py, 0, px, py, r)
      q.addColorStop(0, `rgba(74,34,14,${rnd(0.3, 0.8)})`); q.addColorStop(1, 'rgba(74,34,14,0)')
      g.fillStyle = q; g.fillRect(px - r, py - r, r * 2, r * 2)
      if (i % 5 === 0) { g.fillStyle = `rgba(74,34,14,${rnd(0.1, 0.35)})`; g.fillRect(px, py, rnd(2, 8), rnd(40, 200)) }
    }
  })
  const mat = new THREE.MeshStandardMaterial({ map: face, roughness: 0.6, emissive: '#fff', emissiveMap: face, emissiveIntensity: 0.16 })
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

/** MATSYA-01, bitten in half and left open */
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
    g.font = `130px ${DISPLAY}`; g.textAlign = 'center'; g.fillStyle = '#4d1d12'
    g.fillText('MATSYA-01', w / 2, 142, 760)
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

export function abyss(k: Kit, solids: Solid[], lamp: THREE.Material) {
  notice(k, ['NO SIGNAL', 'PAST THIS DEPTH'], -6, EDGE + 5, 0.24, 0.75, lamp)
  notice(k, ['NO SIG_N_AL', 'T_URN BA_CK'], 8.5, -384, -0.32, 1.1, lamp)
  notice(k, ['IT HEARS', 'THE MOTOR'], -8.5, -411, 0.4, 0.35, lamp)
  for (const [x, z] of [[-6, EDGE + 5], [8.5, -384], [-8.5, -411]]) solids.push({ x, z, hx: 4.6, hz: 1.6, top: floorAt(x, z) + 7.6 })
  bones(k, -388, 7)
  const [X, Y, Z] = WRECK
  for (const [x, z, s] of [[0, 0, 5.2], [4.6, -2, 3.4], [-4.8, 1.4, 3.6], [-1, -4, 4], [7.4, 2, 2]]) rock(k, X + x, floorAt(X, Z) - 1.4, Z + z, s, 0.62)
  firstSub(k)
  solids.push({ x: X, z: Z, hx: 5.4, hz: 2.6, top: Y + 3.4 })
  for (let i = 0; i < 64; i++) {
    const z = rnd(-520, -372), s = rnd() < 0.5 ? -1 : 1, x = s * rnd(11, 34)
    rock(k, x, floorAt(x, z) - 0.6, z, rnd(1, 4.6), rnd(0.6, 2))
  }
}
