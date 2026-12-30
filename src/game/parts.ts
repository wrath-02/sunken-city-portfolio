import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DISPLAY, Kit, TEXT, canvasTexture, fit, pick, rnd } from './kit'

export const MARBLE = ['#e6e3d6', '#d8d6c8', '#cfd2c4', '#dcd2bd']
export const BRONZE = '#b07a34'
export const VERDIGRIS = '#5f9a86'
export const YELLOW = '#f0ad22'
export const RED = '#9c3a22'
const CORAL = ['#e2694a', '#e79a4e', '#c9506a', '#d9b356', '#a85a86']

/** letters cut into stone */
export const carve = (w: number, h: number, title: string, sub = '', bg = '#cfcbb9', fg = '#1f3a3a', px = 180) =>
  canvasTexture(w * px, h * px, (g, W, H) => {
    g.fillStyle = bg
    g.fillRect(0, 0, W, H)
    for (let i = 0; i < 7000; i++) {
      g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,240' : '40,60,55'},${rnd(0.13)})`
      g.fillRect(rnd(W), rnd(H), rnd(6), rnd(5))
    }
    g.strokeStyle = fg
    g.lineWidth = H * 0.018
    g.strokeRect(H * 0.08, H * 0.08, W - H * 0.16, H * 0.84)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const y = H * (sub ? 0.43 : 0.53)
    fit(g, title, W * 0.84, H * (sub ? 0.5 : 0.62), DISPLAY)
    g.fillStyle = 'rgba(255,255,245,.75)'
    g.fillText(title, W / 2 + H * 0.012, y + H * 0.012)
    g.fillStyle = fg
    g.fillText(title, W / 2, y)
    if (sub) {
      fit(g, sub, W * 0.8, H * 0.18, TEXT, '800')
      g.fillText(sub, W / 2, H * 0.77)
    }
    for (let i = 0; i < 22; i++) {
      const r = rnd(H * 0.05, H * 0.2)
      g.fillStyle = `rgba(60,100,80,${rnd(0.05, 0.18)})`
      g.beginPath()
      g.ellipse(rnd(W), rnd() > 0.5 ? 0 : H, r * 1.6, r, 0, 0, 7)
      g.fill()
    }
  })

/** fluted shaft with a slight belly, optionally snapped off at the top */
export function shaft(r: number, h: number, broken: boolean) {
  const g = new THREE.CylinderGeometry(r * 0.84, r, h, 80, 10), p = g.attributes.position, o = rnd(9)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = Math.hypot(x, z)
    const a = Math.atan2(z, x), t = y / h + 0.5
    const f = d < 0.01 ? 1 : (1 - 0.09 * Math.abs(Math.cos(a * 10))) * (1 + 0.05 * Math.sin(t * Math.PI))
    const cut = broken && t > 0.95 ? r * (0.7 * Math.sin(a * 2 + o) + 0.3 * Math.sin(a * 5 + o)) : 0
    p.setXYZ(i, x * f, y + cut, z * f)
  }
  g.computeVertexNormals()
  return g
}
export function column(k: Kit, x: number, y: number, z: number, h: number, r = 0.6, broken = false) {
  const c = pick(MARBLE)
  k.box(r * 2.9, 0.4, r * 2.9, MARBLE[1], x, y + 0.2, z, 'stone', 0.05)
  k.torus(r * 1.08, r * 0.2, c, x, y + 0.5, z, 'stone', Math.PI / 2, 0, 0, 32)
  k.geo(shaft(r, h, broken), c, 'stone', x, y + 0.5 + h / 2, z, 0, rnd(6))
  if (broken) return
  k.wild?.push({ kind: 'capital', x, y: y + 0.65 + h + r * 0.7, z, s: r })
  k.cyl(r * 1.35, r * 0.86, r * 0.8, c, x, y + 0.5 + h + r * 0.3, z, 'stone', 0, 0, 0, 32)
  for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) k.torus(r * 0.3, r * 0.13, c, x + dx * r * 0.95, y + 0.5 + h + r * 0.45, z + dz * r * 0.95, 'stone', 0, (Math.PI / 4) * dx * dz, 0, 16)
  k.box(r * 2.8, 0.3, r * 2.8, MARBLE[1], x, y + 0.65 + h + r * 0.7, z, 'stone', 0.05)
}
/** a column lying in pieces */
export function fallen(k: Kit, x: number, y: number, z: number, ry: number, r = 0.6) {
  k.at(x, y, z, ry, () => {
    for (let i = 0; i < 4; i++) k.geo(shaft(r, 1.9, i === 3), pick(MARBLE), 'stone', i * 2.15 + rnd(0.2), r * 0.72, rnd(-0.25, 0.25), 0, rnd(-0.15, 0.15), Math.PI / 2)
  })
}
/** round pavilion with a bronze dome gone green */
export function rotunda(k: Kit, x: number, y: number, z: number, r: number, h: number, open = true) {
  k.cyl(r * 1.35, r * 1.45, 0.5, MARBLE[1], x, y + 0.25, z, 'stone', 0, 0, 0, 40)
  if (!open) k.cyl(r * 0.86, r * 0.9, h, pick(MARBLE), x, y + 0.5 + h / 2, z, 'stone', 0, 0, 0, 32)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    k.geo(shaft(r * 0.12, h, false), pick(MARBLE), 'stone', x + Math.cos(a) * r, y + 0.5 + h / 2, z + Math.sin(a) * r)
  }
  k.cyl(r * 1.26, r * 1.2, 0.5, MARBLE[0], x, y + 0.75 + h, z, 'stone', 0, 0, 0, 40)
  k.cyl(r * 1.1, r * 1.16, 0.35, MARBLE[2], x, y + 1.15 + h, z, 'stone', 0, 0, 0, 40)
  const p: THREE.Vector2[] = []
  for (let i = 0; i <= 14; i++) p.push(new THREE.Vector2(r * 1.05 * Math.cos((i / 14) * 1.57), r * 0.92 * Math.sin((i / 14) * 1.57)))
  k.geo(new THREE.LatheGeometry(p, 40), VERDIGRIS, 'metal', x, y + 1.3 + h, z)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, rib: number[][] = []
    for (let j = 0; j <= 6; j++) rib.push([x + Math.cos(a) * r * 1.06 * Math.cos((j / 6) * 1.5), y + 1.3 + h + r * 0.93 * Math.sin((j / 6) * 1.5), z + Math.sin(a) * r * 1.06 * Math.cos((j / 6) * 1.5)])
    k.tube(rib, r * 0.022, BRONZE, 'metal', 8)
  }
  k.ball(r * 0.12, BRONZE, x, y + 1.35 + h + r * 0.95, z, 'metal')
}

const leaf = new THREE.BufferGeometry()
leaf.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.3, -0.08, 0.03, 0.66, 0.05, 0, 0.66, 0.05, 0, 0.3, 0.1, 0.03, 0, 0, 0]), 3))
leaf.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(12), 2))
leaf.computeVertexNormals()

/** store height-above-root in uv.y: the weed shader sways by it */
function rooted(g: THREE.BufferGeometry, base: number) {
  const p = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0, base + p.getY(i))
  return g
}
export function weed(k: Kit, x: number, y: number, z: number, h: number, col = ['#6f8a35', '#8a9a3c', '#4f7038']) {
  if (k.wild) { // noted for the real ones; the randomness moves on exactly as if it had been built
    k.wild.push({ kind: 'weed', x, y, z, s: h })
    for (let j = 0; j < 5; j++) { rnd(); rnd(); const n = Math.round(6 + h * rnd(0.6, 1) * 1.5); for (let i = 1; i < n; i++) for (let q = 0; q < 5; q++) rnd() }
    return
  }
  for (let j = 0; j < 5; j++) {
    const a = rnd(6.3), d = rnd(0.4), H = h * rnd(0.6, 1)
    const pts = [...Array(6)].map((_, i) => new THREE.Vector3(Math.cos(a) * d + (Math.sin(i * 1.1 + a) * 0.16 * i) / 2, (H * i) / 5, Math.sin(a) * d + Math.cos(i + a) * 0.1 * i))
    const curve = new THREE.CatmullRomCurve3(pts)
    k.geo(rooted(new THREE.TubeGeometry(curve, 10, 0.03, 4), 0), '#5d7034', 'weed', x, y, z)
    const n = Math.round(6 + H * 1.5)
    for (let i = 1; i < n; i++) {
      const q = curve.getPoint(i / n)
      const l = leaf.clone().applyMatrix4(new THREE.Matrix4().compose(q, new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(-0.6, 0.6), rnd(6.3), rnd(0.2, 0.9))), new THREE.Vector3().setScalar(rnd(0.7, 1.4))))
      k.geo(rooted(l, 0), pick(col), 'weed', x, y, z)
    }
  }
}
/** takes calls and builds nothing */
const nobody = Object.fromEntries(['geo', 'tube', 'cyl', 'ball'].map((n) => [n, () => nobody])) as unknown as Kit
export function coral(k: Kit, x: number, y: number, z: number, s: number, glow?: string) {
  if (k.wild) { k.wild.push({ kind: 'coral', x, y, z, s, glow }); k = nobody }
  const c = glow ? '#27424a' : pick(CORAL), t = rnd()
  if (t < 0.45) {
    const branch = (p: number[], d: number[], l: number, r: number, n: number) => {
      const e = [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l]
      k.tube([p, [(p[0] + e[0]) / 2 + rnd(-0.04, 0.04), (p[1] + e[1]) / 2, (p[2] + e[2]) / 2], e], r, c, 'plain', 3)
      k.geo(tip, glow && !n ? glow : c, glow && !n ? 'glow' : 'plain', e[0], e[1], e[2], 0, 0, 0, r * (glow && !n ? 1.5 : 1.2))
      if (n) for (let i = 0; i < 3; i++) branch(e, [d[0] + rnd(-0.8, 0.8), Math.max(0.35, d[1]), d[2] + rnd(-0.8, 0.8)], l * 0.72, r * 0.75, n - 1)
    }
    for (let i = 0; i < 3; i++) branch([x, y, z], [rnd(-0.6, 0.6), 1, rnd(-0.6, 0.6)], 0.42 * s, 0.07 * s, 2)
  } else if (t < 0.78 || glow) {
    for (let i = 0; i < 8; i++) {
      const a = rnd(6.3), d = rnd(0.4) * s, h = rnd(0.4, 1.1) * s, X = Math.cos(a), Z = Math.sin(a)
      k.cyl(0.13 * s, 0.09 * s, h, c, x + X * d, y + h / 2, z + Z * d, 'plain', Z * 0.25, 0, -X * 0.25, 12)
      k.cyl(0.09 * s, 0.09 * s, 0.02, glow ?? '#4a2230', x + X * d * 1.18 + X * h * 0.12, y + h * 0.985, z + Z * d * 1.18 + Z * h * 0.12, glow ? 'glow' : 'plain', 0, 0, 0, 12)
    }
  } else for (let i = 0; i < 4; i++) k.ball(0.4 * s, c, x + rnd(-0.5, 0.5) * s, y + 0.12, z + rnd(-0.5, 0.5) * s, 'plain', rnd(0.6, 1.1), rnd(0.5, 0.9), rnd(0.6, 1))
}
const tip = new THREE.SphereGeometry(1, 8, 6)

/** even all round, unlike a sphere, whose poles show up as pinched stars */
const pebble = (() => {
  const g = new THREE.IcosahedronGeometry(1, 9)
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  const m = mergeVertices(g), p = m.attributes.position, uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) uv.set([p.getX(i) * 0.6 + p.getZ(i) * 0.3, p.getY(i) * 0.6 + p.getZ(i) * 0.4], i * 2)
  return m.setAttribute('uv', new THREE.BufferAttribute(uv, 2)) as THREE.BufferGeometry
})()
export function rock(k: Kit, x: number, y: number, z: number, s: number, tall = 0.7) {
  if (k.wild) { k.wild.push({ kind: 'rock', x, y, z, s, tall }); for (let i = 0; i < 3; i++) rnd(); return }
  const g = pebble.clone(), p = g.attributes.position, o = rnd(9)
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i)
    const n = 1 + 0.2 * Math.sin(X * 3 + o) * Math.cos(Z * 4 + o) + 0.12 * Math.sin(Y * 7 + X * 5 + o) + 0.05 * Math.sin(X * 13 + Z * 11)
    p.setXYZ(i, X * n, Y * n * tall, Z * n)
  }
  g.computeVertexNormals()
  k.geo(g, pick(['#7d8078', '#8b8674', '#69756c']), 'stone', x, y + s * 0.1, z, 0, rnd(6), 0, s)
}

/* ------------------------------------------------------------- the sub --- */
/** hull, tower, fins and fittings. MATSYA-01 is the same boat, with its name further aft. */
export function subBody(k: Kit, plate: THREE.Texture, plateAt = -0.2, fine = 48) {
  const hull = [[0, -2.1], [0.5, -2.02], [0.92, -1.6], [1.1, -0.9], [1.12, 0.3], [0.95, 1.3], [0.55, 2.1], [0.2, 2.45], [0, 2.5]].map((a) => new THREE.Vector2(a[0], a[1]))
  k.geo(new THREE.LatheGeometry(new THREE.SplineCurve(hull).getPoints(fine === 48 ? 40 : fine).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y)), fine), YELLOW, 'paint', 0, 0, 0, Math.PI / 2)
  for (const z of [-0.95, 0.55]) k.torus(1.12, 0.05, RED, 0, 0, z, 'paint')
  // rivets
  for (const z of [-0.8, 0.4, 0.7]) for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283; k.geo(tip, '#c98a16', 'metal', Math.cos(a) * 1.115, Math.sin(a) * 1.115, z, 0, 0, 0, 0.024) }
  k.cyl(0.55, 0.62, 0.75, YELLOW, 0, 1.25, 0.1, 'paint', 0, 0, 0, 32)
  k.cyl(0.64, 0.64, 0.1, RED, 0, 1.62, 0.1, 'paint', 0, 0, 0, 32)
  k.ball(0.52, '#33525a', 0, 1.64, 0.1, 'glass', 1, 0.55, 1)
  k.tube([[0.2, 1.6, 0.4], [0.2, 2.5, 0.4], [0.2, 2.62, 0.25], [0.2, 2.62, 0.05]], 0.055, BRONZE, 'metal')
  for (const s of [-1, 1]) {
    for (const z of [-0.45, 0.1, 0.95]) {
      const r = z > 0.5 ? 1.03 : z < -0.2 ? 1.09 : 1.1
      k.torus(0.2, 0.05, BRONZE, s * r * 1.02, 0.22, z, 'metal', 0, Math.PI / 2, 0, 28)
      k.cyl(0.19, 0.19, 0.06, '#ffd38a', s * r * 1.01, 0.22, z, 'lit', 0, 0, Math.PI / 2)
    }
    k.box(1, 0.07, 0.7, RED, s * 1.1, -0.25, 1.6, 'paint', 0.03)
    k.tube([[s * 0.75, -0.9, -1], [s * 0.8, -1.25, -0.9], [s * 0.8, -1.3, 0], [s * 0.8, -1.25, 1], [s * 0.7, -0.85, 1.1]], 0.06, '#4b5450', 'metal')
    k.cyl(0.2, 0.15, 0.3, '#4b5450', s * 0.62, -0.55, -1.95, 'metal', Math.PI / 2)
    k.cyl(0.17, 0.17, 0.04, '#fff0c8', s * 0.62, -0.55, -2.12, 'lit', Math.PI / 2)
  }
  k.box(0.07, 1.5, 0.7, RED, 0, 0.3, 2, 'paint', 0.03)
  k.ball(0.78, '#29454d', 0, 0.1, -1.5, 'glass', 1, 1, 0.85)
  k.torus(0.8, 0.07, BRONZE, 0, 0.1, -1.62)
  for (const s of [-1, 1]) k.panel(1.25, 0.3, plate, s * 1.125, -0.2, plateAt, { ry: (s * Math.PI) / 2, glow: 0 })
}

export function buildSub(name: string) {
  const sub = new THREE.Group(), k = new Kit()
  const paint = (g: CanvasRenderingContext2D, w: number, h: number, name: string) => {
    g.fillStyle = YELLOW
    g.fillRect(0, 0, w, h)
    g.font = `130px ${DISPLAY}`
    g.textAlign = 'center'
    g.fillStyle = RED
    g.fillText(name, w / 2, 142, 760)
  }
  const plate = canvasTexture(800, 190, (g, w, h) => paint(g, w, h, name))
  const rename = (n: string) => {
    const c = plate.image as HTMLCanvasElement
    paint(c.getContext('2d')!, c.width, c.height, n)
    plate.needsUpdate = true
  }
  subBody(k, plate)
  sub.add(k.build())

  const p = new Kit()
  for (let i = 0; i < 4; i++) p.box(0.2, 0.8, 0.05, BRONZE, Math.sin(i * 1.571) * 0.36, Math.cos(i * 1.571) * 0.36, 0, 'metal', 0.02, 0, 0.5, -i * 1.571)
  const prop = p.build()
  prop.position.z = 2.62
  sub.add(prop)

  // headlights: two beams, one real light each
  const lamps: THREE.SpotLight[] = []
  const beam = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA: { value: 0.09 } },
    vertexShader: 'varying float z;void main(){z=-position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying float z;uniform float uA;void main(){gl_FragColor=vec4(1.,.87,.6,uA*pow(max(0.,1.-z/9.),1.6));}',
  })
  for (const s of [-1, 1]) {
    const l = new THREE.SpotLight('#ffe6b4', 160, 46, 0.4, 0.8, 1.25)
    l.position.set(s * 0.62, -0.55, -2.3)
    l.target.position.set(s * 1.1, -1, -10)
    sub.add(l, l.target)
    lamps.push(l)
    const c = new THREE.Mesh(new THREE.ConeGeometry(2.3, 9, 32, 1, true).translate(0, -4.5, 0).rotateX(Math.PI / 2), beam)
    c.position.set(s * 0.62, -0.55, -2.2)
    c.rotation.x = -0.06
    sub.add(c)
  }
  return { sub, prop, lamps, beam, rename }
}

export function fishGeometry() {
  const clean = (g: THREE.BufferGeometry) => { const n = g.toNonIndexed(); n.deleteAttribute('uv'); return n }
  return mergeGeometries([
    clean(new THREE.SphereGeometry(0.2, 12, 8).scale(0.35, 0.62, 1.25)),
    clean(new THREE.ConeGeometry(0.15, 0.24, 4).rotateX(-Math.PI / 2).scale(0.2, 1, 1).translate(0, 0, 0.33)),
    clean(new THREE.ConeGeometry(0.07, 0.2, 4).rotateX(0.7).scale(0.2, 1, 1).translate(0, 0.14, 0.02)),
  ])
}
