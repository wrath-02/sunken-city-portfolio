import * as THREE from 'three'
import { underwaterMaterial } from './kit'
import { CARGO, LAST_WHALE, WHALE } from './outer'
import { EDGE, HEAD, floorAt } from './layout'
import { sink, type Part } from './real'
import { Thicket } from './reef'
import { aged } from './surface'
import type { Solid } from './world'

/** Carved and grown things that stand in one place: the sea god over the gate, a toppled
 *  colossus, the temple's lions and frieze, and the whale past the last notice. */

export type Get = (name: string) => Promise<Part[]>
type V3 = [number, number, number]
const pose = (p: V3, ry: number, s: number | V3, rx = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s))

/** Set a scan down for good, in the city's own measure, so its surface ages like the walls around it. */
function carved(p: Part, m: THREE.Matrix4, kind: 'stone' | 'metal', env: THREE.Texture, color: string, keep = true, bright = 1) {
  const g = p.geo.clone().applyMatrix4(m), from = p.mat as THREE.MeshStandardMaterial, c = g.attributes.color, uv = g.attributes.uv
  // scanned colours are stored as square roots
  if (c) for (let i = 0; i < c.array.length; i++) (c.array as Float32Array)[i] **= 2
  if (m.determinant() < 0) { // a mirrored twin is inside out
    const q = g.index!
    for (let i = 0; i < q.count; i += 3) { const a = q.getX(i); q.setX(i, q.getX(i + 1)); q.setX(i + 1, a) }
  }
  const mat = aged(underwaterMaterial(new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).multiplyScalar(bright), vertexColors: !!c, map: keep && uv ? from.map : null, normalMap: uv ? from.normalMap : null, roughness: kind === 'metal' ? 0.42 : 0.9, metalness: kind === 'metal' ? 0.6 : 0, envMap: env, envMapIntensity: kind === 'metal' ? 1.5 : 0.35, side: THREE.DoubleSide,
  })), kind)
  const mesh = new THREE.Mesh(g, mat)
  g.computeBoundingSphere()
  mesh.userData.murk = true
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** over the arch of the city gate */
export async function gatekeeper(get: Get, env: THREE.Texture) {
  const [face] = await get('poseidon')
  return carved(face, pose([0, 15.35, 0.95], 0, 4.5, 0.12), 'metal', env, '#d2a050', false)
}

export async function relics(get: Get, env: THREE.Texture, lite: boolean, solids: Solid[]) {
  const [[head], [lion], [frieze], jar, fan, brittle] = await Promise.all(['colossus', 'lion', 'frieze', 'amphora', 'seafan', 'brittle'].map(get))
  const still = new THREE.Group(), thick: Thicket[] = []
  const put = (o: THREE.Object3D) => { still.add(o); return o }

  /* a colossus lost its head here: it lies where the avenue ends, looking back up it */
  {
    const x = -14.6, z = -59, y = floorAt(x, z)
    put(carved(head, pose([x, y + 2.7, z], 0.62, 9.6, -0.34, 0.3), 'stone', env, '#d9d6c8'))
    solids.push({ x, z, hx: 3.9, hz: 3.9, top: y + 7 })
  }

  /* the temple: two lions on guard, and a real frieze under the cornice */
  const F = -38, Z = -202
  for (const s of [-1, 1]) {
    const x = s * 10.6, z = -189.4
    const block = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2, 8.6, 4, 2, 8).translate(x, F + 0.9, z)), base = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.7, 9.3).translate(x, F + 0.2, z))
    for (const m of [block, base]) put(carved({ geo: m.geometry, mat: new THREE.MeshStandardMaterial(), name: '' }, new THREE.Matrix4(), 'stone', env, '#d8d6c8', false))
    put(carved(lion, pose([x, F + 1.86, z + 0.1], -s * 0.05, [s * 8, 8, 8]), 'stone', env, '#dcd9cc'))
    solids.push({ x, z, hx: 2.1, hz: 4.7, top: F + 5.8 })
  }
  frieze.geo.computeBoundingBox()
  for (const s of [-1, 1]) put(carved(frieze, pose([s * 6.95, -24.02, Z + 3.5], 0.104, 13.9), 'stone', env, '#ffffff', true, 2))

  /* jars that rolled out of somebody's hold */
  const spots: [number, number, number, number][] = [ // x, z, how far tipped, how big
    [-15.2, -188, 1.5, 1.9], [-16.4, -189.5, 0.1, 2.1], [-17.3, -187.2, 1.42, 1.7], [16.2, -190.4, 0.16, 2], [17.4, -188.8, 1.5, 1.8], [19.2, -192, 1.35, 2],
    [13.2, -11.4, 1.45, 1.5], [14.4, -13, 0.2, 1.6], [-9.8, -55, 1.5, 1.7], [-18.6, -54.8, 0.25, 1.8], [-10.6, -98.8, 1.45, 1.6], [22.6, -98.6, 0.18, 1.7], [23.8, -99.8, 1.52, 1.5],
  ]
  const jars = new Thicket(jar.map((p) => ({ geo: p.geo, mat: sink(p.mat, { silt: 0.6, algae: 0.8 }, env) })), [], true, 70)
  spots.forEach(([x, z, tip, s], i) => jars.add(pose([x, floorAt(x, z) + (tip > 1 ? s * 0.24 : -s * 0.16), z], i * 2.3, s, tip, 0.1), new THREE.Color('#c9b8a4')))
  thick.push(jars)

  /* deep-sea coral gardens round the habitat and the beacon */
  const garden = new Thicket(fan.map((p) => ({ geo: p.geo, mat: sink(p.mat, { scan: true, silt: 0.15 }, env) })), [], false, 62)
  for (const [x, z, s, r] of [[17.5, -259, 15, 0.4], [-7.5, -284, 12, 2.2], [22, -290, 15, 1.2], [-15, -341, 15, 0.9], [29.5, -335, 14, 2.6], [-17.5, -375, 16, 2], [33, -373, 14, 0.3], [11, -399, 13, 1.6]].slice(0, lite ? 5 : 8)) garden.add(pose([x, floorAt(x, z) + s * 0.17, z], r, s), new THREE.Color(1.5, 1.35, 1.4))
  thick.push(garden)
  const stars = new Thicket(brittle.map((p) => ({ geo: p.geo, mat: sink(p.mat, { scan: true }, env) })), [], false, 40)
  for (let i = 0; i < 22; i++) { const a = i * 2.4, x = 8 + Math.cos(a) * (13 + (i % 5) * 3), z = -364 + Math.sin(a) * (14 + (i % 4) * 4); stars.add(pose([x, floorAt(x, z) + 0.34, z], a, 1.1 + (i % 3) * 0.35), new THREE.Color(1, 0.86, 0.8)) }
  thick.push(stars)
  return { still, thick }
}

/** What died just short of the last notice: a right whale, 60 metres of it. */
export async function carcass(get: Get, env: THREE.Texture, solids: Solid[]) {
  const [bones] = await get('bones'), L = 52, x = 8, z = EDGE - 160, y = floorAt(x, z)
  const all = new THREE.Group(), put = (p: Part, m: THREE.Matrix4, kind: 'stone' | 'metal', tint: string, bright = 1) => void all.add(carved(p, m, kind, env, tint, true, bright))
  put(bones, pose([x, y + L * 0.075, z], 0.2, L, 0.03, -0.2), 'stone', '#fff0cf', 1.7)
  // skull and chest are solid; the way past is on the left
  solids.push({ x: x + 3.4, z: z + 17, hx: 5, hz: 7, top: y + 9 }, { x: x + 0.6, z: z + 2, hx: 3.4, hz: 7, top: y + 9 })
  // two more, a long way out
  for (const [[X, Z], ry, size] of [[WHALE, 1.1, 66], [LAST_WHALE, -0.7, 58]] as const) {
    const f = floorAt(X, Z)
    put(bones, pose([X, f + size * 0.075, Z], ry, size, 0.02, 0.16), 'stone', '#f2ead2', 1.6)
    solids.push({ x: X, z: Z, hx: 5, hz: 5, top: f + 10 })
  }
  // the head at the end of the road, looking back down it
  const [[head], cannon, barrel, crate, jar] = await Promise.all(['colossus', 'cannon', 'barrel', 'crate', 'amphora'].map(get))
  put(head, pose([HEAD[0], floorAt(HEAD[0], HEAD[2]) + 7.6, HEAD[2]], 0.12, 27, -0.2, 0.17), 'stone', '#cfd0c4')
  // what a ship threw overboard to stay afloat
  const [X, Z] = CARGO
  const drop = (list: Part[], tint: string, where: number[][]) => { for (const [dx, dz, up, ry, s, rx, rz] of where) for (const p of list) put(p, pose([X + dx, floorAt(X + dx, Z + dz) + up, Z + dz], ry, s, rx, rz), 'stone', tint) }
  drop(cannon, '#a9a294', [[-3, 2, -0.2, 0.5, 5, 0.1, 0.1], [4, -5, -0.3, 2.4, 5, -0.1, -0.35], [9, 5, -0.2, -0.8, 5, 0, 1.2]])
  drop(crate, '#b9ad98', [[0, -3, -0.2, 0.7, 3.6, 0.08, 0.14], [3, 1, -0.2, -0.5, 3.4, -0.1, 0.05], [-7, -4, -0.4, 1.9, 3.6, 0.2, -0.25]])
  drop(barrel, '#b9ad98', [[-6, 4, 0.7, 0.4, 2.2, 1.5, 0], [6, 1, -0.2, 1, 2.2, 0.1, 0.1], [1, 6, 0.7, 2.2, 2.2, 1.5, 0]])
  drop(jar, '#c9b8a4', [[-2, -7, 0.5, 0.4, 2.4, 1.4, 0.1], [-4, -6, -0.3, 1.1, 2.2, 0.2, 0.1], [7, -3, 0.5, 2.8, 2.4, 1.5, 0.1], [-9, 1, -0.3, 0, 2.6, 0.12, -0.2]])
  return all
}
