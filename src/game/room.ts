import * as THREE from 'three'
import { signs } from '../content'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { canvasTexture, underwaterMaterial } from './kit'
import { BEACON, HAB } from './layout'
import { sink, type Part } from './real'
import type { Get } from './relics'
import { picture } from './warm'

/** What stands inside the habitat, and the set at the foot of the beacon: scanned furniture instead
 *  of boxes. Measured in the habitat's own frame, floor at F. */
export const FURNITURE = ['desk', 'chair', 'shelf', 'books', 'plant', 'plantB', 'desklamp', 'globe', 'scope']
const F = 2.25, R = 6.4, BIG = 1.55
type V3 = [number, number, number]

const KEY = /^(import|from|const|let|return|await|async|export|if|for|of|new|function|type)$/
/** an editor window, somewhere in the middle of an afternoon's work */
const screen = (lines: string[], file: string) => canvasTexture(1024, 626, (g, w, h) => {
  g.fillStyle = '#0d171c'; g.fillRect(0, 0, w, h)
  g.fillStyle = '#152229'; g.fillRect(0, 0, w, 34); g.fillRect(0, 34, 150, h)
  g.fillStyle = '#0d171c'; g.fillRect(150, 0, 190, 34)
  g.fillStyle = '#c58a22'; g.fillRect(0, h - 24, w, 24)
  g.font = '15px Menlo, Consolas, monospace'; g.textBaseline = 'middle'
  g.fillStyle = '#c9d6d2'; g.fillText(file, 170, 18)
  g.fillStyle = '#14100a'; g.fillText(signs.screens.status, 14, h - 12)
  g.fillStyle = '#6f858a'
  ;signs.screens.files.forEach((s, i) => g.fillText(s, 14, 62 + i * 26))
  lines.forEach((l, i) => {
    const y = 58 + i * 25
    if (i === 9) { g.fillStyle = '#17262d'; g.fillRect(150, y - 12, w, 25) }
    g.fillStyle = '#45575d'; g.fillText(String(i + 14).padStart(3), 164, y)
    let x = 216, quote = false
    for (const t of l.split(/(\W)/)) {
      if (t === "'") quote = !quote
      g.fillStyle = quote || t === "'" ? '#9cc48b' : KEY.test(t) ? '#d98a6a' : /^\d+$/.test(t) ? '#d8b45c' : /^[A-Z]/.test(t) ? '#7fb8c9' : /^\W$/.test(t) ? '#7d9196' : '#d5dedb'
      g.fillText(t, x, y); x += g.measureText(t).width
    }
  })
  // a pane of glass, not a poster: the lamp catches in one corner
  const q = g.createLinearGradient(0, 0, w * 0.7, h); q.addColorStop(0, 'rgba(255,236,200,.10)'); q.addColorStop(0.45, 'rgba(255,236,200,.015)'); q.addColorStop(1, 'rgba(0,0,0,.18)')
  g.fillStyle = q; g.fillRect(0, 0, w, h)
})

export async function furnish(get: Get, env: THREE.Texture, lite: boolean) {
  const dir = lite ? '/models/lite/' : '/models/'
  const [got, floorD, floorN, rugN] = await Promise.all([
    Promise.all(FURNITURE.map(get)).then((l) => Object.fromEntries(l.map((p, i) => [FURNITURE[i], p])) as Record<string, Part[]>),
    ...['floor-d', 'floor-n', 'rug-n'].map((n) => picture(`${dir}${n}.webp`).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (n.endsWith('d')) t.colorSpace = THREE.SRGBColorSpace; return t })),
  ]) as [Record<string, Part[]>, THREE.Texture, THREE.Texture, THREE.Texture]
  const all = new THREE.Group(), g = new THREE.Group()
  g.position.set(...HAB); g.rotation.y = 0.35
  all.add(g)
  const at = (p: V3, ry: number, s: number, rx = 0) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(s, s, s))
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, to: THREE.Object3D = g) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; to.add(m); return m }
  const std = (o: THREE.MeshStandardMaterialParameters) => underwaterMaterial(new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 0.5, ...o }))
  const put = (name: string, m: THREE.Matrix4, to?: THREE.Object3D, look?: (mat: THREE.MeshStandardMaterial, p: Part) => void) => {
    for (const p of got[name]) {
      const mat = sink(p.mat, { leaf: /leaves/.test(p.name + p.mat.name) }, env)
      look?.(mat, p)
      mesh(p.geo.clone().applyMatrix4(m), mat, to)
    }
  }

  /* ---- floor and rug ---- */
  const flat = (r: number, r0: number, x: number, y: number, z: number, tile: number) => {
    const q = (r0 ? new THREE.RingGeometry(r0, r, 72) : new THREE.CircleGeometry(r, 72)).rotateX(-Math.PI / 2), p = q.attributes.position, uv = q.attributes.uv
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * tile, p.getZ(i) * tile)
    return q.translate(x, y, z)
  }
  mesh(flat(R, 0, 0, F, 0, 0.17), std({ map: floorD, normalMap: floorN, normalScale: new THREE.Vector2(1.2, 1.2), color: '#b8a595', roughness: 0.5 }))
  const wool = (c: string) => std({ color: c, normalMap: rugN, normalScale: new THREE.Vector2(1.6, 1.6), bumpMap: rugN, bumpScale: 1, roughness: 1, envMapIntensity: 0.1 })
  const deep = wool('#5b1f1c'), pale = wool('#a08a66')
  mesh(flat(3, 2.72, 0.3, F + 0.035, 0.6, 0.62), deep); mesh(flat(2.72, 2.56, 0.3, F + 0.035, 0.6, 0.62), pale); mesh(flat(2.56, 0, 0.3, F + 0.035, 0.6, 0.62), deep)
  mesh(new THREE.TorusGeometry(3, 0.028, 6, 90).rotateX(Math.PI / 2).translate(0.3, F + 0.012, 0.6), deep)

  /* ---- where he works ---- */
  const TOP = F + 0.394 * 4.5
  put('desk', at([0, F, -1.25], 0, 4.5))
  put('chair', at([0.55, F, 1.15], Math.PI + 0.5, 2.55))
  const black = std({ color: '#15181a', roughness: 0.42 }), pads: THREE.BufferGeometry[] = [], hard: THREE.BufferGeometry[] = []
  const add = (to: THREE.BufferGeometry[], b: THREE.BufferGeometry, m?: THREE.Matrix4) => { const n = b.index ? b.toNonIndexed() : b; if (m) n.applyMatrix4(m); to.push(n) }
  const pictures = [screen(signs.screens.left.lines, signs.screens.left.file), screen(signs.screens.right.lines, signs.screens.right.file)]
  pictures.forEach((t, i) => {
    const s = i ? 1 : -1, m = at([s * 0.96, TOP + 0.92, -1.72], -s * 0.2, 1, -0.04)
    add(hard, new RoundedBoxGeometry(1.8, 1.13, 0.05, 2, 0.02), m)
    add(hard, new RoundedBoxGeometry(1.1, 0.6, 0.1, 2, 0.04).translate(0, 0, -0.06), m)
    add(hard, new THREE.BoxGeometry(0.16, 0.8, 0.05).translate(0, -0.55, -0.09), m)
    add(hard, new RoundedBoxGeometry(0.62, 0.03, 0.42, 1, 0.012).translate(0, -0.9, 0), m)
    const glass = new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveMap: t, emissiveIntensity: 1.7, roughness: 0.32, envMap: env, envMapIntensity: 0.8 })
    mesh(new THREE.PlaneGeometry(1.74, 1.064).translate(0, 0.012, 0.0265).applyMatrix4(m), glass).castShadow = false
  })
  // keyboard, mouse, mug and a stack of paper
  const kb = at([-0.05, TOP, -0.72], 0.04, 1)
  add(hard, new RoundedBoxGeometry(1.02, 0.035, 0.36, 1, 0.012).translate(0, 0.02, 0), kb)
  for (let r = 0; r < 5; r++) for (let c = 0; c < 15; c++) if (r < 4 || c < 4 || c > 9) add(pads, new THREE.BoxGeometry(0.054, 0.022, 0.054).translate(-0.455 + c * 0.065, 0.047, -0.13 + r * 0.065), kb)
  add(pads, new THREE.BoxGeometry(0.38, 0.022, 0.054).translate(-0.03, 0.047, 0.13), kb)
  add(hard, new THREE.SphereGeometry(0.075, 16, 10).scale(0.8, 0.45, 1.25).translate(0.72, TOP + 0.02, -0.68))
  mesh(mergeGeometries(hard), black)
  mesh(mergeGeometries(pads), std({ color: '#3b4144', roughness: 0.7 }))
  const mug = new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.1, 0.02], [0.1, 0.24], [0.088, 0.24], [0.086, 0.04], [0, 0.035]].map(([x, y]) => new THREE.Vector2(x, y)), 28)
  mesh(mergeGeometries([mug, new THREE.TorusGeometry(0.068, 0.016, 8, 20).translate(0.115, 0.125, 0)].map((q) => q.translate(-0.95, TOP, -0.62))), std({ color: '#7e3423', roughness: 0.3, side: THREE.DoubleSide }))
  put('desklamp', at([1.82, TOP, -1.42], -0.75, 0.98), g, (m, p) => { if (/glass/.test(p.name + p.mat.name)) { m.map = null; m.color.set('#ffdca0'); m.emissive.set('#ffbd66'); m.emissiveIntensity = 2.4 } })
  put('plantB', at([-1.86, TOP, -1.5], 0.6, 0.86))

  /* ---- and what he keeps ---- */
  const S = 3.4, shelf = at([2.95, F, -3.15], -0.6, S)
  put('shelf', shelf)
  const cover = got.books[0], tints = ['#ffffff', '#6d8f86', '#a8574a', '#7285a8', '#d0b98a', '#8d8a80'], rows = [0.05, 0.19, 0.33, 0.47, 0.62], n = rows.length * 2
  const books = new THREE.InstancedMesh(cover.geo, sink(cover.mat, {}, env), n)
  rows.forEach((y, r) => { for (const s of [0, 1]) { // a few stand further back than others
    books.setMatrixAt(r * 2 + s, shelf.clone().multiply(at([(s ? 0.142 : -0.142) + 0.004 * Math.sin(r * 4), y + 0.003, 0.02 * Math.sin(r * 3 + s * 2)], 0, 0.275 - 0.012 * ((r + s) % 3)))); books.setColorAt(r * 2 + s, new THREE.Color(tints[(r * 2 + s * 3) % 6])) } })
  books.castShadow = books.receiveShadow = true
  books.computeBoundingSphere()
  g.add(books)
  put('plant', at([4.75, F, -1.5], 0.4, 2.7))
  mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 28).translate(4.75 + 0.12, F + 0.98, -1.5 + 0.06), std({ color: '#2a1d13', roughness: 1 }))
  put('globe', at([-1.5, 7.05, 1.1], 0, 2.6), g, (m, p) => {
    p.geo.computeBoundingBox()
    if (p.geo.boundingBox!.max.y < -0.1) { m.map = m.normalMap = m.metalnessMap = m.roughnessMap = null; m.metalness = 0; m.color.set('#fff1d8'); m.emissive.set('#ffd9a0'); m.emissiveIntensity = 0.6 }
  })

  /* ---- the set at the foot of the beacon ---- */
  const b = new THREE.Group()
  b.position.set(...BEACON); b.scale.setScalar(BIG)
  all.add(b)
  for (const p of got.scope) {
    const pane = /glass/.test(p.name + p.mat.name), where = at([0, 2.06, 3], 0, 3)
    if (!pane) { mesh(p.geo.clone().applyMatrix4(where), sink(p.mat, { silt: 0.35, algae: 0.3 }, env), b); continue }
    const m = mesh(p.geo.clone().applyMatrix4(where), new THREE.MeshStandardMaterial({ color: '#9fc7b4', transparent: true, opacity: 0.16, roughness: 0.08, envMap: env, envMapIntensity: 1.4, depthWrite: false }), b)
    m.castShadow = false
  }
  const trace = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#02100b'; c.fillRect(0, 0, 256, 256)
    c.translate(128, 128); c.strokeStyle = 'rgba(90,220,150,.34)'; c.lineWidth = 1.5
    for (const r of [36, 72, 108]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke() }
    for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(i % 3 ? 100 : 0, 0); c.lineTo(118, 0); c.stroke() }
    for (let i = 0; i < 46; i++) { c.fillStyle = `rgba(110,255,170,${0.011 * (46 - i) * 0.7})`; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 118, -0.9 - i * 0.026, -0.9 - (i - 1) * 0.026); c.fill() }
    for (const [x, y, r] of [[42, -58, 5], [-30, 44, 3.5], [66, 20, 3]]) { const q = c.createRadialGradient(x, y, 0, x, y, r * 2.4); q.addColorStop(0, 'rgba(210,255,225,1)'); q.addColorStop(1, 'rgba(90,240,150,0)'); c.fillStyle = q; c.fillRect(x - 14, y - 14, 28, 28) }
  })
  const tube = mesh(new THREE.CircleGeometry(0.166, 40).translate(-0.157, 0.325, 0.177).applyMatrix4(at([0, 2.06, 3], 0, 3)), new THREE.MeshStandardMaterial({ color: '#04140e', emissive: '#fff', emissiveMap: trace, emissiveIntensity: 1.1, roughness: 0.25, envMap: env, envMapIntensity: 0.7 }), b)
  tube.castShadow = false
  return all
}
