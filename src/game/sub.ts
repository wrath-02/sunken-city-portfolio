import * as THREE from 'three'
import { DISPLAY, Kit, OLD, canvasTexture, materials, underwaterMaterial } from './kit'
import { BRONZE, RED, buildSub as oldSub } from './parts'

/** MATSYA-02. She is on screen all the time, so she gets the most care: plated and riveted
 *  hull, brass fittings, tanks along her sides and a proper propeller in a guard ring.
 *  Nose towards -z. */
const TAU = Math.PI * 2
/** warmer than it should be, because the water takes the red out */
const YELLOW = '#ffa51c'
/** nose to tail: how far along, how thick */
const LINE = new THREE.SplineCurve([[-2.02, 0.5], [-1.9, 0.68], [-1.55, 0.94], [-0.9, 1.1], [0.2, 1.13], [1.05, 1.02], [1.75, 0.74], [2.2, 0.42], [2.5, 0.23]].map((a) => new THREE.Vector2(a[0], a[1])))
const [FROM, TO] = [-2.02, 2.5]
const table = LINE.getPoints(300)
const thick = (z: number) => { const i = table.findIndex((p) => p.x >= z); if (i <= 0) return table[i ? 300 : 0].y; const a = table[i - 1], b = table[i]; return a.y + ((z - a.x) / (b.x - a.x)) * (b.y - a.y) }

/** skin stretched over a row of outlines */
function loft(rows: THREE.Vector3[][], caps = true) {
  const n = rows[0].length, pos: number[] = [], uv: number[] = [], idx: number[] = []
  rows.forEach((row, j) => row.forEach((p, i) => { pos.push(p.x, p.y, p.z); uv.push(i / (n - 1), j / (rows.length - 1)) }))
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n) }
  if (caps) for (const [j, flip] of [[0, 1], [rows.length - 1, 0]]) {
    const c = pos.length / 3, m = rows[j].reduce((q, p) => q.add(p), new THREE.Vector3()).divideScalar(n)
    pos.push(m.x, m.y, m.z); uv.push(0.5, j ? 1 : 0)
    for (let i = 0; i < n - 1; i++) idx.push(c, j * n + i + (flip ? 1 : 0), j * n + i + (flip ? 0 : 1))
  }
  // whichever way round the outlines were drawn, the outside faces out
  let volume = 0
  const P = (i: number) => new THREE.Vector3().fromArray(pos, i * 3)
  for (let i = 0; i < idx.length; i += 3) volume += P(idx[i]).dot(P(idx[i + 1]).cross(P(idx[i + 2])))
  if (volume < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // close the seam where the outline meets itself
  const N = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3()
  rows.forEach((_, j) => { a.fromBufferAttribute(N, j * n).add(b.fromBufferAttribute(N, j * n + n - 1)).normalize(); N.setXYZ(j * n, a.x, a.y, a.z); N.setXYZ(j * n + n - 1, a.x, a.y, a.z) })
  return g
}
/** outline of a wing or blade: round in front, thin behind */
const section = (chord: number, thickness: number, n = 20) => [...Array(n + 1)].map((_, i) => {
  const a = (i / n) * TAU, x = Math.cos(a) * 0.5
  return [x * chord, Math.sin(a) * 0.5 * thickness * (0.35 + 0.65 * Math.sqrt(Math.max(0, 0.5 - x + 0.08)))]
})

/** a tail fin standing on the hull: swept, thinner towards the tip */
function fin(reach: number, root: number, tip: number, sweep: number, fat = 0.13) {
  const rows: THREE.Vector3[][] = []
  for (let j = 0; j <= 10; j++) {
    const t = j / 10, round = j > 7 ? Math.sqrt(1 - ((t - 0.7) / 0.32) ** 2) : 1, c = (root + (tip - root) * t) * (0.55 + 0.45 * round), h = fat * (1 - 0.55 * t) * (0.2 + 0.8 * round)
    rows.push(section(c, h).map(([x, y]) => new THREE.Vector3(y, t * reach, x * -1 + sweep * t)))
  }
  return loft(rows)
}
/** one blade: wide, swept back, twisted the way a real one is */
function blade() {
  const rows: THREE.Vector3[][] = []
  for (let j = 0; j <= 16; j++) {
    const t = j / 16, r = 0.1 + t * 0.5, chord = 0.13 + 0.3 * Math.sin(Math.min(1, t * 1.02) * 2.75) ** 0.8, pitch = Math.atan(0.24 / r), skew = 0.55 * t * t
    rows.push(section(Math.max(0.02, chord), 0.045 * (1 - 0.7 * t), 16).map(([x, y]) => {
      const across = x * Math.cos(pitch) - y * Math.sin(pitch), along = x * Math.sin(pitch) + y * Math.cos(pitch), a = across / r + skew
      return new THREE.Vector3(Math.sin(a) * r, Math.cos(a) * r, along)
    }))
  }
  return loft(rows)
}

export function buildSub(name: string, lite = false): ReturnType<typeof oldSub> {
  if (OLD) return oldSub(name)
  const sub = new THREE.Group(), k = new Kit()
  let seed = 4242
  const rnd = (a: number, b: number) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a) }

  /* ---- hull: one picture for paint, one for the plates and rivets ---- */
  const Q = lite ? 0.5 : 1, W = 2048, H = 1360, PX = H / (TO - FROM)
  const row = (z: number) => H - (z - FROM) * PX
  const SEAMS = [-1.62, -0.95, -0.15, 0.62, 1.35, 1.95], BANDS = [-0.95, 0.62], LONG = [0.09, 0.36, 0.64, 0.91]
  const PORTS = [-0.52, 0.06, 1.0]
  const paint = (g: CanvasRenderingContext2D, title: string) => {
    seed = 4242
    g.setTransform(Q, 0, 0, Q, 0, 0)
    g.fillStyle = YELLOW
    g.fillRect(0, 0, W, H)
    // each plate took the paint a little differently
    for (let i = 0; i < SEAMS.length - 1; i++) for (let j = 0; j < 4; j++) {
      g.fillStyle = rnd(0, 1) > 0.5 ? `rgba(255,225,150,${rnd(0, 0.12)})` : `rgba(120,60,0,${rnd(0, 0.11)})`
      const x = LONG[j] * W, w = j < 3 ? (LONG[j + 1] - LONG[j]) * W : W * 0.18
      g.fillRect(x, row(SEAMS[i + 1]), w, row(SEAMS[i]) - row(SEAMS[i + 1]))
    }
    // red lead below, with a boot-top line, as on any working boat
    const keel = (w: number, c: string) => { g.fillStyle = c; g.fillRect(W * (0.5 - w), 0, W * w * 2, H) }
    keel(0.152, '#e9e0c6'); keel(0.143, '#7d2b1b')
    for (const z of BANDS) { g.fillStyle = RED; g.fillRect(0, row(z) - 0.115 * PX, W, 0.23 * PX) }
    // her name, both sides, reading towards the nose on the right and the tail on the left
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (const s of [1, -1]) {
      const u = s > 0 ? 0.276 : 0.724
      g.setTransform(0, s * Q, s * Q, 0, u * W * Q, row(-0.16) * Q)
      let size = 104
      do g.font = `${(size -= 2)}px ${DISPLAY}`
      while (g.measureText(title).width > 1.36 * PX && size > 20)
      g.fillStyle = '#5d1c10'
      g.fillText(title, 0, 0)
    }
    g.setTransform(Q, 0, 0, Q, 0, 0)
    // grime gathers along the seams and runs down from every fitting
    for (const z of SEAMS) { const y = row(z), q = g.createLinearGradient(0, y - 26, 0, y + 26); q.addColorStop(0, 'rgba(50,34,14,0)'); q.addColorStop(0.5, 'rgba(50,34,14,.42)'); q.addColorStop(1, 'rgba(50,34,14,0)'); g.fillStyle = q; g.fillRect(0, y - 26, W, 52) }
    const run = (u: number, y: number, long: number, wide: number, a: number) => {
      const down = u < 0.5 ? 1 : -1, x = u * W, q = g.createLinearGradient(x, 0, x + down * long, 0)
      q.addColorStop(0, `rgba(74,36,12,${a})`); q.addColorStop(1, 'rgba(74,36,12,0)')
      g.fillStyle = q
      g.beginPath(); g.moveTo(x, y - wide); g.lineTo(x + down * long, y - wide * 0.2); g.lineTo(x + down * long, y + wide * 0.2); g.lineTo(x, y + wide); g.fill()
    }
    for (const z of PORTS) for (const s of [0, 1]) for (let i = 0; i < 6; i++) run(s ? 0.79 : 0.21, row(z) + rnd(-44, 44), rnd(60, 230), rnd(2, 8), rnd(0.15, 0.4))
    for (let i = 0; i < 90; i++) run(rnd(0.02, 0.98), row(SEAMS[Math.floor(rnd(0, 6))]) + rnd(-14, 14), rnd(40, 200), rnd(1.5, 6), rnd(0.06, 0.28))
    // scrapes along the widest part, down to primer
    for (let i = 0; i < 46; i++) {
      const u = (rnd(0, 1) > 0.5 ? 0.3 : 0.7) + rnd(-0.07, 0.07), y = rnd(row(1.4), row(-1.5))
      g.strokeStyle = rnd(0, 1) > 0.6 ? `rgba(70,62,52,${rnd(0.2, 0.6)})` : `rgba(190,120,50,${rnd(0.2, 0.5)})`
      g.lineWidth = rnd(0.8, 3); g.beginPath(); g.moveTo(u * W, y); g.lineTo(u * W + rnd(-16, 16), y + rnd(20, 130)); g.stroke()
    }
  }
  const skin = canvasTexture(W * Q, H * Q, (g) => paint(g, name))
  skin.wrapS = THREE.RepeatWrapping
  const rename = (n: string) => { paint((skin.image as HTMLCanvasElement).getContext('2d')!, n); skin.needsUpdate = true }
  const plates = canvasTexture(W * Q, H * Q, (g) => {
    g.setTransform(Q, 0, 0, Q, 0, 0)
    g.fillStyle = '#808080'
    g.fillRect(0, 0, W, H)
    // plates are never quite flat
    for (let i = 0; i < 240; i++) { const x = rnd(0, W), y = rnd(0, H), r = rnd(50, 150), q = g.createRadialGradient(x, y, 0, x, y, r), c = rnd(0, 1) > 0.5 ? 255 : 0; q.addColorStop(0, `rgba(${c},${c},${c},.09)`); q.addColorStop(1, `rgba(${c},${c},${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2) }
    const dot = (x: number, y: number, r = 6.5) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, '#fff'); q.addColorStop(0.6, '#e4e4e4'); q.addColorStop(1, 'rgba(128,128,128,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }
    const line = (x: number, y: number, w: number, h: number) => { g.fillStyle = '#1c1c1c'; g.fillRect(x, y, w, h) }
    for (const z of BANDS) { g.fillStyle = '#c4c4c4'; g.fillRect(0, row(z) - 0.115 * PX, W, 0.23 * PX) }
    for (const z of SEAMS) {
      const y = row(z), band = BANDS.includes(z)
      if (!band) line(0, y - 2, W, 4)
      for (let i = 0; i < 72; i++) for (const o of band ? [-22, 22] : [-15, 15]) dot((i + 0.5) * (W / 72), y + o)
    }
    for (const u of LONG) { line(u * W - 2, 0, 4, H); for (let y = 12; y < H; y += 27) for (const o of [-15, 15]) dot(u * W + o, y, 5.5) }
    // hatches for the batteries, and a draught scale
    for (const u of [0.31, 0.69]) { g.strokeStyle = '#2a2a2a'; g.lineWidth = 4; g.strokeRect(u * W - 60, row(1.75), 120, 78); for (const [a, b] of [[-46, 14], [46, 14], [-46, 64], [46, 64]]) dot(u * W + a, row(1.75) + b, 6) }
  })
  plates.colorSpace = THREE.NoColorSpace
  plates.wrapS = THREE.RepeatWrapping

  const around = lite ? 48 : 96, along = lite ? 40 : 80, rows: THREE.Vector3[][] = []
  for (let j = 0; j <= along; j++) { const z = FROM + (TO - FROM) * (j / along), r = thick(z); rows.push([...Array(around + 1)].map((_, i) => { const a = (i / around) * TAU; return new THREE.Vector3(Math.sin(a) * r, Math.cos(a) * r, z) })) }
  const wet = materials().paint as THREE.MeshPhysicalMaterial
  const hull = new THREE.Mesh(loft(rows, false), underwaterMaterial(new THREE.MeshPhysicalMaterial({ map: skin, bumpMap: plates, bumpScale: 2.4, roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.22, envMap: wet.envMap, envMapIntensity: 0.6 })))
  hull.castShadow = hull.receiveShadow = true
  sub.add(hull)

  /* ---- fittings ---- */
  const STEEL = '#59625e', DARK = '#1b2224'
  const bolts = (n: number, r: number, put: (a: number, b: number) => [number, number, number], size = 0.02) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, p = put(Math.cos(a) * r, Math.sin(a) * r); k.ball(size, BRONZE, p[0], p[1], p[2], 'metal') } }
  const lathe = (pts: number[][], seg = 48) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg)

  // nose: a thick bubble in a bolted brass ring
  k.torus(0.6, 0.085, BRONZE, 0, 0, -1.98, 'metal', 0, 0, 0, 64)
  k.torus(0.72, 0.045, BRONZE, 0, 0, -1.87, 'metal', 0, 0, 0, 64)
  bolts(18, 0.61, (a, b) => [a, b, -2.065], 0.022)
  // conning tower, flared into the hull
  k.geo(lathe([[0.86, -0.42], [0.74, -0.24], [0.665, -0.1], [0.63, 0.06], [0.61, 0.42], [0.6, 0.5], [0.6, 0.52]]), YELLOW, 'paint', 0, 1.3, 0.1, 0, 0, 0, 1, 1, 1.15)
  k.geo(lathe([[0.6, 0], [0.69, 0.02], [0.71, 0.06], [0.69, 0.1], [0.56, 0.12], [0.5, 0.12]]), RED, 'paint', 0, 1.8, 0.1, 0, 0, 0, 1, 1, 1.15)
  // hatch: domed lid, hand wheel, hinge
  k.geo(lathe([[0.5, 0], [0.5, 0.06], [0.42, 0.14], [0.28, 0.2], [0.1, 0.23], [0, 0.23]]), BRONZE, 'metal', 0, 1.9, 0.1, 0, 0, 0, 1, 1, 1.1)
  k.torus(0.17, 0.02, STEEL, 0, 2.2, 0.1, 'metal', Math.PI / 2, 0, 0, 28)
  k.cyl(0.025, 0.025, 0.12, STEEL, 0, 2.15, 0.1, 'metal')
  for (const a of [0, Math.PI / 2]) k.cyl(0.014, 0.014, 0.33, STEEL, 0, 2.2, 0.1, 'metal', 0, a, Math.PI / 2, 8)
  k.box(0.2, 0.08, 0.16, STEEL, 0, 1.96, 0.65, 'metal', 0.02)
  // small windows in the tower
  for (const a of [-0.95, 0.95, 2.6, -2.6]) { const x = Math.sin(a) * 0.63, z = 0.1 - Math.cos(a) * 0.72; k.torus(0.1, 0.028, BRONZE, x, 1.5, z, 'metal', 0, -a, 0, 24); k.cyl(0.095, 0.095, 0.03, '#ffd38a', x, 1.5, z, 'lit', Math.PI / 2, 0, a, 20) }
  // rail round the hatch
  const rail = [...Array(13)].map((_, i) => { const a = -0.62 * Math.PI + (i / 12) * 1.24 * Math.PI; return [Math.sin(a) * 0.66, 2.24, 0.1 + Math.cos(a) * 0.76] })
  k.tube(rail, 0.018, STEEL, 'metal', 48)
  for (const i of [0, 3, 6, 9, 12]) k.cyl(0.015, 0.015, 0.36, STEEL, rail[i][0], 2.06, rail[i][2], 'metal', 0, 0, 0, 8)
  // periscope and aerial
  k.cyl(0.075, 0.09, 0.4, STEEL, 0.3, 2.0, -0.28, 'metal')
  k.tube([[0.3, 2.1, -0.28], [0.3, 2.72, -0.28], [0.3, 2.86, -0.31], [0.3, 2.9, -0.42], [0.3, 2.9, -0.5]], 0.05, BRONZE, 'metal', 28)
  k.cyl(0.085, 0.062, 0.13, BRONZE, 0.3, 2.9, -0.54, 'metal', -Math.PI / 2)
  k.cyl(0.066, 0.066, 0.02, '#a9d8e0', 0.3, 2.9, -0.605, 'glass', Math.PI / 2)
  k.cyl(0.008, 0.018, 1.15, DARK, -0.34, 2.45, 0.34, 'metal', -0.12, 0, 0, 8)
  k.ball(0.03, '#ff6a4a', -0.34, 3.03, 0.27, 'lit')

  for (const s of [-1, 1]) {
    // ports: thick brass, eight bolts, a cross bar behind the glass
    for (const z of PORTS) {
      const r = thick(z), y = 0.3, x = s * Math.sqrt(r * r - y * y), lean = Math.asin(y / r) * s
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, (s * Math.PI) / 2, lean, 'ZYX')).setPosition(x, y, z)
      k.pose(m, (q) => {
        q.torus(0.21, 0.052, BRONZE, 0, 0, 0.012, 'metal', 0, 0, 0, 40)
        q.torus(0.275, 0.022, BRONZE, 0, 0, 0, 'metal', 0, 0, 0, 40)
        q.cyl(0.2, 0.2, 0.05, '#ffcf82', 0, 0, 0, 'lit', Math.PI / 2, 0, 0, 32)
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; q.ball(0.02, BRONZE, Math.cos(a) * 0.262, Math.sin(a) * 0.262, 0.03, 'metal') }
      })
    }
    // ballast tanks strapped along her sides
    const tx = s * 1.12, ty = -0.62
    k.geo(lathe([[0, -1.42], [0.09, -1.4], [0.18, -1.31], [0.235, -1.15], [0.25, -0.9], [0.25, 0.9], [0.235, 1.15], [0.18, 1.31], [0.09, 1.4], [0, 1.42]], 32), YELLOW, 'paint', tx, ty, 0.12, Math.PI / 2)
    for (const z of [-0.75, 0.1, 0.95]) { k.torus(0.258, 0.026, STEEL, tx, ty, z, 'metal', 0, 0, 0, 32); k.box(0.3, 0.07, 0.09, STEEL, s * 0.93, -0.55, z, 'metal', 0.02, 0, 0, s * 0.3) }
    k.tube([[tx, ty + 0.2, -0.95], [s * 1.14, -0.25, -1.02], [s * 1.06, -0.02, -1.1], [s * 0.95, 0.12, -1.2]], 0.028, BRONZE, 'metal')
    // skids
    k.tube([[s * 0.72, -0.86, -1.05], [s * 0.8, -1.25, -1.25], [s * 0.8, -1.36, -1.05], [s * 0.8, -1.37, 0], [s * 0.8, -1.36, 1.05], [s * 0.8, -1.25, 1.25], [s * 0.7, -0.8, 1.15]], 0.055, STEEL, 'metal', 60)
    for (const z of [-0.45, 0.45]) k.cyl(0.035, 0.045, 0.52, STEEL, s * 0.76, -1.12, z, 'metal', 0, 0, s * 0.14, 12)
    // headlights: housing, rim, guard, bracket
    k.geo(lathe([[0, 0.2], [0.09, 0.19], [0.17, 0.1], [0.2, -0.06], [0.215, -0.18], [0.195, -0.18]], 32), STEEL, 'metal', s * 0.62, -0.62, -1.98, Math.PI / 2)
    k.torus(0.2, 0.03, BRONZE, s * 0.62, -0.62, -2.16, 'metal', 0, 0, 0, 32)
    k.cyl(0.18, 0.18, 0.03, '#fff0c8', s * 0.62, -0.62, -2.13, 'lit', Math.PI / 2, 0, 0, 28)
    k.tube([[s * 0.62, -0.62, -1.9], [s * 0.6, -0.55, -1.72], [s * 0.55, -0.45, -1.6]], 0.05, STEEL, 'metal')
    // stern planes
    k.geo(fin(1.0, 0.74, 0.44, 0.24), RED, 'paint', s * 0.52, -0.02, 1.9, 0, 0, (-s * Math.PI) / 2)
  }
  // rudder, and a keel fin to match
  k.geo(fin(1.02, 0.8, 0.46, 0.3), RED, 'paint', 0, 0.44, 1.92)
  k.geo(fin(0.62, 0.74, 0.5, 0.2), RED, 'paint', 0, -0.44, 1.92, 0, 0, Math.PI)
  k.box(0.03, 0.7, 0.03, BRONZE, 0, 0.95, 2.16, 'metal', 0.008, 0.29)
  // stern light
  k.cyl(0.05, 0.06, 0.06, STEEL, 0, 1.45, 2.24, 'metal')
  k.ball(0.045, '#ffe9c0', 0, 1.5, 2.24, 'lit')
  // guard ring round the propeller, on four struts
  const RING = 2.72
  k.geo(lathe([[0.7, -0.2], [0.745, -0.215], [0.79, -0.17], [0.785, 0.02], [0.75, 0.2], [0.725, 0.21], [0.71, 0.1], [0.685, -0.02], [0.7, -0.2]], 72), BRONZE, 'metal', 0, 0, RING, Math.PI / 2)
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * (TAU / 4), c = Math.cos(a), d = Math.sin(a); k.tube([[c * 0.4, d * 0.4, 2.2], [c * 0.62, d * 0.62, 2.42], [c * 0.75, d * 0.75, RING - 0.1]], 0.036, STEEL, 'metal', 10) }
  sub.add(k.build())

  // the bubble itself: dark, wet, with the cabin glowing behind it
  const eye = underwaterMaterial(new THREE.MeshPhysicalMaterial({ color: '#0b1c22', roughness: 0.06, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, envMap: wet.envMap, envMapIntensity: 1.6, emissive: '#ff9d45', emissiveIntensity: 0.02 }))
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.6, 48, 24, 0, TAU, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 0.85), eye)
  bubble.position.z = -1.99
  bubble.name = 'glass'
  sub.add(bubble)

  const p = new Kit(), one = blade()
  for (let i = 0; i < 5; i++) p.geo(one, '#c08a3c', 'metal', 0, 0, 0, 0, 0, (i / 5) * TAU)
  p.geo(lathe([[0.15, -0.2], [0.17, -0.1], [0.165, 0.06], [0.13, 0.16], [0.07, 0.24], [0, 0.26]], 32), BRONZE, 'metal', 0, 0, 0, Math.PI / 2)
  const prop = p.build()
  prop.position.z = RING
  sub.add(prop)

  /* ---- headlights: two beams, one real light each ---- */
  const lamps: THREE.SpotLight[] = []
  const beam = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA: { value: 0.09 } },
    vertexShader: 'varying float z;varying vec3 n,v;void main(){z=-position.z;vec4 q=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-q.xyz;gl_Position=projectionMatrix*q;}',
    // thick through the middle, nothing at the edge: light has no outline
    fragmentShader: 'varying float z;varying vec3 n,v;uniform float uA;void main(){float e=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(1.,.87,.6,uA*1.25*smoothstep(.0,.75,e)*pow(max(0.,1.-z/9.),1.6)*smoothstep(0.,.25,z));}',
  })
  for (const s of [-1, 1]) {
    const l = new THREE.SpotLight('#ffe6b4', 160, 46, 0.4, 0.8, 1.25)
    l.position.set(s * 0.62, -0.62, -2.3)
    l.target.position.set(s * 1.1, -1, -10)
    sub.add(l, l.target)
    lamps.push(l)
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 2.3, 9, 40, 1, true).translate(0, -4.5, 0).rotateX(Math.PI / 2), beam)
    c.position.set(s * 0.62, -0.62, -2.16)
    c.rotation.x = -0.06
    sub.add(c)
  }
  return { sub, prop, lamps, beam, rename }
}
