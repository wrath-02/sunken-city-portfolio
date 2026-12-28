import * as THREE from 'three'
import { skills } from '../data/skills'
import { projects } from '../data/projects'
import { experience } from '../data/experience'
import { profile } from '../data/profile'
import { BRONZE, MARBLE, VERDIGRIS, carve, column, coral, fallen, rock, rotunda, weed } from './parts'
import { DISPLAY, Kit, TEXT, canvasTexture, fit, pick, reseed, rnd, underwaterMaterial } from './kit'
import { BEACON, DISCOVERIES, HAB, ROUTE, TABLET_GAP, TEMPLE_DOORS, WRECK, baseFloor, floorAt, type Discovery } from './layout'
import { abyss } from './abyss'

/** axis-aligned blocker: centre x/z, half extents, top and bottom height */
export interface Solid { x: number; z: number; hx: number; hz: number; top: number; low?: number }
export interface World {
  group: THREE.Group
  solids: Solid[]
  rings: THREE.Object3D[]
  beaconLamp: THREE.MeshBasicMaterial
  /** the one light still on inside MATSYA-01 */
  wreckLamp: THREE.PointLight
}

const upper = (s: string) => s.toUpperCase()

function gate(k: Kit, solids: Solid[]) {
  const s = new THREE.Shape()
  s.moveTo(-10, 0); s.lineTo(-10, 12.4); s.lineTo(7.2, 12.4); s.lineTo(7.7, 11.8); s.lineTo(8.6, 11.9); s.lineTo(8.9, 10.9); s.lineTo(10, 10.5); s.lineTo(10, 0)
  s.lineTo(4.7, 0); s.lineTo(4.7, 4.2); s.absarc(0, 4.2, 4.7, 0, Math.PI, false); s.lineTo(-4.7, 0)
  k.geo(new THREE.ExtrudeGeometry(s, { depth: 2.6, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 40 }).scale(1, 1, 1), MARBLE[1], 'stone', 0, 0, -1.3)
  // voussoirs around the arch
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI
    k.box(0.95, i === 7 ? 1.7 : 1.15, 3, pick(MARBLE), Math.cos(a) * 5.25, 4.2 + Math.sin(a) * 5.25, 0, 'stone', 0.05, 0, 0, a - Math.PI / 2)
  }
  for (const x of [-1, 1]) {
    for (const dx of [6.2, 9]) {
      k.box(1.9, 1.1, 1.9, MARBLE[0], x * dx, 0.5, 2.3, 'stone', 0.06)
      column(k, x * dx, 1, 2.3, 7.1, 0.55, x > 0 && dx > 8)
    }
    solids.push({ x: x * 7.6, z: 0.8, hx: 2.6, hz: 2.7, top: 13 })
  }
  solids.push({ x: 0, z: 0, hx: 10, hz: 1.4, top: 13, low: 8.6 })
  k.box(21.6, 0.5, 4.4, MARBLE[0], 0, 9.72, 0.7, 'stone', 0.08)
  k.box(17.4, 0.45, 3.6, MARBLE[0], -1.6, 12.5, 0.1, 'stone', 0.08)
  k.panel(13.6, 1.6, carve(13.6, 1.6, upper(profile.name), upper(profile.role)), -1.2, 11.5, 1.42, { glow: 0.3 })
  // bronze trident above the keystone
  k.cyl(0.13, 0.16, 4.2, BRONZE, 0, 14.4, 0, 'metal')
  for (const x of [-1, 0, 1]) {
    if (x) k.tube([[0, 15, 0], [x * 0.75, 15.1, 0], [x * 0.95, 15.8, 0], [x * 0.85, 17, 0]], 0.1, BRONZE, 'metal', 14)
    k.geo(new THREE.ConeGeometry(0.24, 0.8, 4), BRONZE, 'metal', x * 0.85, 17.2 + (x ? 0 : 0.5), 0)
  }
  k.cyl(0.1, 0.1, 1.6, BRONZE, 0, 16.6, 0, 'metal')
  // attic blocks that came down
  for (const [x, z, a] of [[9.6, 5.6, 0.4], [7.4, 6.8, 1.2], [12.2, 4.2, 2]]) k.box(1.7, 1, 1.4, pick(MARBLE), x, 0.35, z, 'stone', 0.08, 0.2, a, 0.15)
}

function avenue(k: Kit, solids: Solid[]) {
  for (let z = 22; z > -58; z -= 2.1)
    for (let x = -2; x < 3; x++)
      if (rnd() < 0.88) k.box(1.96, 0.26, 2, pick(MARBLE), x * 2.05, rnd(-0.07, 0.04), z, 'stone', 0.06, rnd(-0.02, 0.02), rnd(-0.03, 0.03), rnd(-0.02, 0.02))
  DISCOVERIES.filter((d) => d.kind === 'skill').forEach((d, i) => {
    const [x, , z] = d.at, s = Math.sign(x), skill = skills.find((q) => q.id === d.ref)!
    k.at(x, 0, z, d.face, () => {
      k.box(4.7, 0.5, 2.4, MARBLE[1], 0, 0.25, 0, 'stone', 0.06)
      k.box(4.1, 0.45, 1.6, MARBLE[0], 0, 0.7, -0.2, 'stone', 0.06)
      k.box(3.7, 4, 0.6, pick(MARBLE), 0, 2.9, -0.4, 'stone', 0.06)
      for (const q of [-1, 1]) k.box(0.36, 4, 0.8, MARBLE[0], q * 1.86, 2.9, -0.35, 'stone', 0.05)
      const ped = new THREE.Shape()
      ped.moveTo(-2.35, 0); ped.lineTo(2.35, 0); ped.lineTo(0, 1.15)
      k.geo(new THREE.ExtrudeGeometry(ped, { depth: 0.95, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), MARBLE[0], 'stone', 0, 4.95, -0.85)
      k.torus(0.28, 0.06, BRONZE, 0, 5.36, 0.18, 'metal', 0, 0, 0, 24)
      k.panel(3.2, 1.45, carve(3.2, 1.45, skill.name, upper(skill.category), '#cfcbb9', '#1f3a3a', 260), 0, 3.5, -0.08, { glow: 0.24 })
      // level shown as inlaid bronze studs
      for (let j = 0; j < 10; j++) k.ball(0.1, j < Math.round(skill.level / 10) ? BRONZE : '#8f958a', -1.35 + j * 0.3, 2.35, -0.08, 'metal', 1, 1, 0.5)
      k.cyl(0.4, 0.2, 0.42, BRONZE, 0, 1.12, 0.62, 'metal')
      k.ball(0.28, '#ffd9a0', 0, 1.42, 0.62, 'lit', 1, 0.7, 1)
    })
    solids.push({ x: x + s * 0.3, z, hx: 1.7, hz: 1.9, top: 6 })
    column(k, s * 11.6, 0, z - 3.4, i % 3 === 1 ? rnd(2, 4) : 7.4, 0.62, i % 3 === 1)
    if (i % 4 < 2) {
      const X = s * 18, y = floorAt(X, z) - 0.4
      rotunda(k, X, y, z - 1, 3.2, i % 3 ? 4.6 : 6, i % 8 < 2)
      solids.push({ x: X, z: z - 1, hx: 4.2, hz: 4.2, top: y + 11 })
    }
  })
  // runs of architrave still bridging columns
  for (const s of [-1, 1]) for (const r of [0, 3]) k.box(1.3, 0.8, TABLET_GAP + 0.4, MARBLE[1], s * 11.6, 9.1, -17.4 - (r + 0.5) * TABLET_GAP, 'stone', 0.06)
  fallen(k, 11, 0.1, -9, 0.5)
  fallen(k, -17, 0.4, -46, -0.7)
}

function armillary(solids: Solid[]) {
  const g = new THREE.Group(), rings: THREE.Object3D[] = []
  const post = new Kit(), y = floorAt(0, -62)
  for (const s of [-1, 1]) {
    post.box(2.6, 1.2, 2.6, MARBLE[1], s * 7.4, y + 0.5, -62, 'stone', 0.08)
    post.tube([[s * 7.4, y + 1, -62], [s * 8.6, 3.5, -62], [s * 7.2, 7, -62]], 0.34, VERDIGRIS, 'metal', 20)
    solids.push({ x: s * 7.6, z: -62, hx: 0.9, hz: 1.1, top: 8 })
  }
  g.add(post.build())
  ;[6.9, 6.2, 5.6].forEach((r, i) => {
    const k = new Kit()
    k.torus(r, 0.2 - i * 0.03, i ? BRONZE : VERDIGRIS, 0, 0, 0, 'metal', 0, 0, 0, 96)
    for (let j = 0; j < 24; j++) { const a = (j / 24) * 6.283; k.box(0.16, j % 6 ? 0.34 : 0.7, 0.5 - i * 0.06, i === 1 ? VERDIGRIS : BRONZE, Math.cos(a) * r, Math.sin(a) * r, 0, 'metal', 0.02, 0, 0, a + Math.PI / 2) }
    const m = k.build()
    m.position.set(0, 7, -62)
    g.add(m)
    rings.push(m)
  })
  return { g, rings }
}

function wreck(k: Kit, solids: Solid[]) {
  const F = -16
  k.at(9, F, -119, -0.35, () => {
    const h = new THREE.Shape()
    h.moveTo(-19, 9); h.lineTo(-16, 1); h.quadraticCurveTo(-15, -2, -11, -2); h.lineTo(17, -2); h.lineTo(19, 8); h.lineTo(-19, 9)
    const g = new THREE.ExtrudeGeometry(h, { depth: 7, bevelSize: 0.8, bevelThickness: 0.8, bevelSegments: 5, steps: 6 }), p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const t = THREE.MathUtils.smoothstep(-p.getX(i), 6, 20)
      p.setZ(i, 3.5 + (p.getZ(i) - 3.5) * (1 - 0.85 * t))
    }
    g.computeVertexNormals()
    k.geo(g, '#8f3f2e', 'stone', 0, 1, -8, 0, 0, -0.07)
    k.box(33, 0.5, 0.3, '#e5d9bf', 1, 8.6, -0.05, 'stone', 0.05, 0, 0, -0.095)
    // hull plating seams and railings
    for (let i = 0; i < 9; i++) k.box(0.07, 6.4, 0.06, '#5f2a20', -9 + i * 3.1, 4.4 - (-9 + i * 3.1) * 0.07, -0.16, 'plain', 0.01, 0, 0, -0.07)
    for (let i = 0; i < 16; i++) k.cyl(0.045, 0.045, 1.1, '#cfc8b4', -12 + i * 1.5, 10.6 + (12 - i * 1.5) * 0.075, -0.5, 'metal', 0, 0, 0, 6)
    k.tube([[-12, 12, -0.5], [10.5, 10.4, -0.5]], 0.05, '#cfc8b4', 'metal', 4)
    k.box(7, 7, 6, '#e3dac6', 13, 11, -4.4, 'stone', 0.15, 0, 0, -0.07)
    k.box(8, 0.35, 7, '#cfc6b0', 12.8, 14.6, -4.4, 'stone', 0.1, 0, 0, -0.07)
    for (let f = 0; f < 2; f++) for (let i = 0; i < 4; i++) k.box(1.1, 1, 0.1, i % 2 ? '#e2b36c' : '#27424a', 10.8 + i * 1.5, 10 + f * 2.3, -1.36, i % 2 ? 'lit' : 'glass', 0.02)
    k.cyl(1, 1.2, 4, '#c98d3a', 14, 16.6, -5, 'stone', 0, 0, -0.07)
    k.cyl(0.14, 0.2, 13, '#6f6a5c', -5, 14, -4, 'metal', 0, 0, -0.12)
    k.wire([-5, 20, -4], [11, 14, -4], 0.6)
    k.wire([-5, 20, -4], [-18, 10, -4], 0.6)
    k.panel(8.5, 1.1, carve(8.5, 1.1, 'M.V. DEPLOYMENT', '', '#8f3f2e', '#f1e2c0'), -8, 7, 0.86, { rz: -0.07, ry: -0.1 })
    k.torus(1.3, 0.12, '#3b342b', -14.6, 5.4, 0.2, 'metal', 0, 0, 0, 24)
  })
  solids.push({ x: 9, z: -123, hx: 18, hz: 5.4, top: F + 13 })
  const COL = ['#a8412c', '#24607a', '#d39a35', '#2f6d4c']
  DISCOVERIES.filter((d) => d.kind === 'project').forEach((d, i) => {
    const p = projects.find((q) => q.id === d.ref)!, c = COL[i % 4], rz = [0.05, -0.04, -0.03, 0.05][i % 4]
    k.at(d.at[0], d.at[1] - 1.4, d.at[2], d.face, () => {
      k.box(6.2, 2.7, 2.5, c, 0, 1.35, -1.3, 'stone', 0.05, 0, 0, rz)
      for (let j = 0; j < 30; j++) { const x = -2.95 + j * 0.204; k.box(0.09, 2.5, 0.1, c, x, 1.35 + x * Math.sin(rz), -0.03, 'stone', 0.02, 0, 0, rz) }
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(0.3, 0.3, 2.7, '#3b342b', a * 3 - b * 1.25 * Math.sin(rz), 1.35 + b * 1.25 + a * 3 * Math.sin(rz), -1.3, 'metal', 0.03)
      k.panel(4.9, 1.6, carve(4.9, 1.6, p.title, p.stack.slice(0, 3).join('  ·  ').toUpperCase(), '#ece7d3', i % 4 === 2 ? '#6b2c1c' : c), 0, 1.4, 0.05, { rz, glow: 0.26 })
    })
    solids.push({ x: d.at[0], z: d.at[2] - 1, hx: 3, hz: 1.6, top: d.at[1] + 1.6 })
  })
  // loose cargo
  for (let i = 0; i < 9; i++) { const x = rnd(-22, 20), z = rnd(-104, -97); k.cyl(0.5, 0.5, 1.4, pick(['#a8412c', '#24607a', '#6f6a5c']), x, floorAt(x, z) + 0.35, z, 'stone', rnd(1.2, 1.7), rnd(6), 0) }
  k.wire([-9, F + 5, -113], [-22, F + 0.3, -100], -0.4, 0.09, '#4b4236')
}

/** a bronze double door with the company carved above it; k is at its threshold */
function door(k: Kit, d: Discovery) {
  const e = experience.find((q) => q.id === d.ref)!
  k.box(6.8, 9.2, 0.5, MARBLE[0], 0, 4.6, 0.1, 'stone', 0.06)
  k.box(7.6, 0.6, 1, MARBLE[1], 0, 9.4, 0.3, 'stone', 0.06)
  for (const s of [-1, 1]) {
    k.box(2.55, 6.1, 0.3, VERDIGRIS, s * 1.32, 3.1, 0.4, 'metal', 0.05)
    for (let r = 0; r < 3; r++) {
      k.box(2, 1.55, 0.14, '#4c8272', s * 1.32, 1.15 + r * 1.95, 0.56, 'metal', 0.05)
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.ball(0.09, BRONZE, s * 1.32 + a * 0.8, 1.15 + r * 1.95 + b * 0.58, 0.66, 'metal')
    }
    k.torus(0.3, 0.06, BRONZE, s * 0.42, 3, 0.78, 'metal', 0, 0, 0, 24)
  }
  const company = e.company.match(/\(([^)]+)\)/)?.[1] ?? e.company
  k.panel(5.5, 2.2, carve(5.5, 2.2, upper(company), upper(e.duration), '#d8d6c8'), 0, 7.7, 0.4, { glow: 0.32 })
}

/** a small temple of its own, for a job from before the newest three */
function shrine(k: Kit, d: Discovery, solids: Solid[]) {
  const [x, , z] = d.at, y = floorAt(x, z)
  k.at(x, y, z, d.face, () => {
    k.box(12, 3.6, 10.4, MARBLE[1], 0, -1.3, -3.6, 'stone', 0.08)
    k.box(11, 0.5, 9.4, MARBLE[0], 0, 0.7, -3.6, 'stone', 0.06)
    k.box(8.4, 9.6, 6, '#a9b0a4', 0, 5.6, -4, 'stone', 0.08)
    k.at(0, 0.9, -1, 0, () => door(k, d))
    for (const s of [-1, 1]) column(k, s * 4.5, 0.9, 0.2, 7.9, 0.55)
    k.box(11, 1.1, 8.6, MARBLE[1], 0, 11, -3.4, 'stone', 0.08)
    const ped = new THREE.Shape()
    ped.moveTo(-5.7, 0); ped.lineTo(5.7, 0); ped.lineTo(0, 2.3)
    k.geo(new THREE.ExtrudeGeometry(ped, { depth: 8.6, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }), MARBLE[2], 'stone', 0, 11.6, -7.7)
    k.torus(0.5, 0.08, BRONZE, 0, 12.4, 1.05, 'metal', 0, 0, 0, 28)
    k.ball(0.3, '#ffd38a', 0, 12.4, 1.02, 'lit', 1, 1, 0.4)
  })
  solids.push({ x: x + Math.sign(x) * 3, z: z - 1.6, hx: 5.6, hz: 5.6, top: y + 14 })
}

function temple(k: Kit, solids: Solid[]) {
  // w: how much wider than the two-door temple this one is, each side
  const F = -38, Z = -202, jobs = DISCOVERIES.filter((d) => d.kind === 'job'), front = jobs.slice(0, TEMPLE_DOORS)
  const w = TEMPLE_DOORS === 3 ? 3.4 : 0
  for (let i = 0; i < 4; i++) k.box(31 + w * 2 - i * 1.6, 0.55, 25 - i * 1.6, pick(MARBLE), 0, F + 0.2 + i * 0.5, Z - 7, 'stone', 0.05)
  const y = F + 1.95
  for (const x of [-11.6 - w, ...(w ? [-4.6, 4.6] : [-8.9, ...(TEMPLE_DOORS === 2 ? [0] : [-4.6, 4.6]), 8.9]), 11.6 + w]) column(k, x, y, Z + 2.6, 9.4, 0.85)
  for (const s of [-1, 1]) for (let i = 1; i < 5; i++) column(k, s * (12 + w), y, Z + 2.6 - i * 4.4, 9.4, 0.85, s > 0 && i === 3)
  const top = y + 11.5
  k.box(27.6 + w * 2, 1.5, 21, MARBLE[1], 0, top + 0.5, Z - 7, 'stone', 0.08)
  for (let i = -(w ? 2 : 0); i < (w ? 19 : 17); i++) for (const q of [-0.22, 0, 0.22]) k.box(0.14, 0.95, 0.1, MARBLE[0], -12.8 + i * 1.6 + q, top + 0.5, Z + 3.56, 'stone', 0.02)
  k.box(29 + w * 2, 0.4, 22.4, MARBLE[0], 0, top + 1.4, Z - 7, 'stone', 0.06)
  const ped = new THREE.Shape()
  ped.moveTo(-14.4 - w, 0); ped.lineTo(14.4 + w, 0); ped.lineTo(0, 5)
  k.geo(new THREE.ExtrudeGeometry(ped, { depth: 21, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2 }), MARBLE[2], 'stone', 0, top + 1.6, Z - 17.6)
  for (const s of [-1, 1]) k.box(Math.hypot(14.4 + w, 5) + 0.4, 0.45, 1.2, MARBLE[0], s * (7.2 + w / 2), top + 4.3, Z + 3.7, 'stone', 0.06, 0, 0, -s * Math.atan2(5, 14.4 + w))
  // bronze sun in the pediment
  k.torus(1.05, 0.13, BRONZE, 0, top + 3.4, Z + 3.7, 'metal')
  k.ball(0.62, '#ffd38a', 0, top + 3.4, Z + 3.6, 'lit', 1, 1, 0.4)
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; k.box(0.1, 0.55, 0.08, BRONZE, Math.cos(a) * 1.5, top + 3.4 + Math.sin(a) * 1.5, Z + 3.65, 'metal', 0.02, 0, 0, a + Math.PI / 2) }
  // inner wall with a door for each job
  k.box(21.5 + w * 2, 11.6, 14, '#a9b0a4', 0, y + 5.7, Z - 7, 'stone', 0.08)
  front.forEach((d) => k.at(d.at[0], y, Z, 0, () => door(k, d)))
  jobs.slice(TEMPLE_DOORS).forEach((d) => shrine(k, d, solids))
  // braziers on the steps
  for (const x of [-13.4 - w, 0, 13.4 + w]) {
    k.cyl(0.8, 0.35, 0.7, BRONZE, x, F + 3.1, Z + 5, 'metal', 0, 0, 0, 24)
    k.cyl(0.14, 0.5, 1.4, BRONZE, x, F + 2.1, Z + 5, 'metal')
    k.ball(0.62, '#ffcf8c', x, F + 3.5, Z + 5, 'lit', 1, 0.7, 1)
  }
  solids.push({ x: 0, z: Z - 6.5, hx: 14.6 + w, hz: 10.6, top: top + 7 })
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, z = -164 - i * 5; if (jobs.length <= TEMPLE_DOORS) column(k, s * rnd(17, 24), floorAt(s * 20, z) - 0.4, z, rnd(2, 7), 0.8, true) }
  if (jobs.length <= TEMPLE_DOORS) fallen(k, -21, floorAt(-20, -186), -186, 0.4, 0.85)
  rotunda(k, -27, floorAt(-27, -200) - 0.5, -200, 4, 6)
}

function habitat(k: Kit, group: THREE.Group, solids: Solid[]) {
  const [X, Y, Z] = HAB, R = 6.4
  k.at(X, Y, Z, 0.35, () => {
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.tube([[Math.cos(a) * 5.4, 1.4, Math.sin(a) * 5.4], [Math.cos(a) * 7, 0.6, Math.sin(a) * 7], [Math.cos(a) * 7.3, -0.6, Math.sin(a) * 7.3]], 0.22, '#5b6764', 'metal', 8) }
    k.cyl(R + 0.5, R + 0.1, 0.9, '#e4e2d8', 0, 1.7, 0, 'paint', 0, 0, 0, 64)
    k.torus(R + 0.45, 0.16, '#e08a22', 0, 1.75, 0, 'paint', Math.PI / 2, 0, 0, 80)
    k.cyl(R, R, 0.1, '#8a6a48', 0, 2.2, 0, 'plain', 0, 0, 0, 64)
    k.cyl(3.1, 3.1, 0.06, '#8d3a2c', 0.3, 2.27, 0.6, 'plain', 0, 0, 0, 48)
    k.cyl(2.6, 2.6, 0.07, '#d8b98c', 0.3, 2.275, 0.6, 'plain', 0, 0, 0, 48)
    // dome ribs
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283 + 0.31, rib: number[][] = []
      for (let j = 0; j <= 10; j++) rib.push([Math.cos(a) * R * Math.cos((j / 10) * 1.571), 2.1 + R * Math.sin((j / 10) * 1.571), Math.sin(a) * R * Math.cos((j / 10) * 1.571)])
      k.tube(rib, 0.085, '#e4e2d8', 'paint', 24)
    }
    k.torus(R * 0.71, 0.07, '#e4e2d8', 0, 2.1 + R * 0.707, 0, 'paint', Math.PI / 2, 0, 0, 64)
    k.cyl(0.9, 1, 0.5, '#e08a22', 0, 2.1 + R + 0.1, 0, 'paint', 0, 0, 0, 32)
    // desk with two monitors
    k.box(4.4, 0.14, 1.5, '#7a4d2c', 0, 3.7, -1.2, 'plain', 0.03)
    for (const x of [-2, 2]) k.box(0.14, 1.4, 1.3, '#4a2f1d', x, 3, -1.2, 'plain')
    const code = canvasTexture(640, 400, (g, w, h) => {
      g.fillStyle = '#0f2329'; g.fillRect(0, 0, w, h)
      const c = ['#f0ad22', '#8fd0b4', '#e8e2cf', '#e2694a']
      for (let r = 0; r < 13; r++) { let x = 28 + (r % 4) * 26; for (let j = 0; j < 4; j++) { const l = rnd(30, 120); g.fillStyle = pick(c); g.fillRect(x, 24 + r * 28, l, 11); x += l + 12 } }
    })
    for (const s of [-1, 1]) {
      k.box(1.75, 1.12, 0.08, '#1d2426', s * 0.98, 4.62, -1.6, 'plain', 0.04, 0, -s * 0.2)
      k.panel(1.62, 0.99, code, s * 0.98 - s * 0.012, 4.62, -1.55, { ry: -s * 0.2, glow: 0.9 })
      k.cyl(0.06, 0.06, 0.4, '#1d2426', s * 0.98, 3.95, -1.65)
    }
    k.box(1.5, 0.06, 0.45, '#ded9c8', 0, 3.8, -0.9, 'plain')
    k.cyl(0.13, 0.11, 0.28, '#9c3a22', 1.6, 3.9, -0.85, 'paint')
    // chair
    k.box(1.1, 0.18, 1, '#24505a', 0.5, 3.15, 0.5, 'plain', 0.08, 0, 0.5)
    k.box(1.1, 1.3, 0.18, '#24505a', 0.74, 3.9, 0.92, 'plain', 0.08, -0.12, 0.5)
    k.cyl(0.07, 0.07, 0.8, '#1d2426', 0.5, 2.7, 0.5)
    k.cyl(0.5, 0.55, 0.08, '#1d2426', 0.5, 2.33, 0.5)
    // bookshelf, plant, floor lamp
    k.box(2.6, 3.4, 0.7, '#6a432a', -3.6, 3.95, -2.4, 'plain', 0.03, 0, 0.75)
    k.at(-3.6, 2.2, -2.4, 0.75, () => { for (let r = 0; r < 3; r++) for (let j = 0; j < 9; j++) { const h = rnd(0.55, 0.82); k.box(0.2, h, 0.4, pick(['#9c3a22', '#24607a', '#d39a35', '#2f6d4c', '#e8e2cf']), -1 + j * 0.25, 0.35 + r * 1.08 + h / 2, 0.3, 'plain', 0.02) } })
    k.cyl(0.42, 0.32, 0.6, '#b5563a', 3.9, 2.55, -1.4)
    k.cyl(0.05, 0.05, 3, BRONZE, 3.2, 3.7, -2.6, 'metal')
    k.cyl(0.25, 0.55, 0.6, '#ffd9a0', 3.2, 5.3, -2.6, 'lit')
    // achievement board
    k.panel(3, 1.5, canvasTexture(900, 450, (g, w, h) => {
      g.fillStyle = '#e8e2cf'; g.fillRect(0, 0, w, h)
      g.fillStyle = '#1f3a3a'; g.textAlign = 'center'
      fit(g, 'AMAZON ML SUMMER SCHOOL', w * 0.86, 90, DISPLAY); g.fillText('AMAZON ML SUMMER SCHOOL', w / 2, 125)
      fit(g, '2025, selected nationwide', w * 0.8, 58, TEXT, '700'); g.fillText('2025, selected nationwide', w / 2, 195)
      g.fillRect(w * 0.2, 235, w * 0.6, 4)
      fit(g, 'LEETCODE 1729', w * 0.8, 90, DISPLAY); g.fillText('LEETCODE 1729', w / 2, 325)
      fit(g, '650+ solved, top 11% globally', w * 0.8, 58, TEXT, '700'); g.fillText('650+ solved, top 11% globally', w / 2, 395)
    }), 0.4, 6.35, -2.8, { glow: 0.55 })
    // second module and the tube to it
    k.cyl(1.1, 1.1, 7, '#cfd6d2', -8.6, 3.3, -3, 'paint', 0, 0.3, Math.PI / 2, 32)
    for (let i = 0; i < 4; i++) k.torus(1.13, 0.09, '#e08a22', -6.6 - i * 1.5, 3.3, -3, 'paint', 0, Math.PI / 2, 0, 32)
    k.cyl(3.2, 3.2, 5, '#e4e2d8', -14, 3.4, -3, 'paint', 0, 0, 0, 48)
    k.ball(3.2, '#e4e2d8', -14, 5.9, -3, 'paint', 1, 0.4, 1)
    for (let i = 0; i < 9; i++) { const a = i * 0.7; k.cyl(0.5, 0.5, 0.12, '#ffd38a', -14 + Math.sin(a) * 3.2, 3.9, -3 + Math.cos(a) * 3.2, 'lit', Math.PI / 2, 0, -a, 24); k.torus(0.55, 0.09, '#5b6764', -14 + Math.sin(a) * 3.22, 3.9, -3 + Math.cos(a) * 3.22, 'metal', 0, a, 0, 28) }
  })
  // his own photo, framed by the desk
  const photo = new THREE.TextureLoader().load('/anshul-kumar.jpg')
  photo.colorSpace = THREE.SRGBColorSpace
  k.at(X, Y, Z, 0.35, () => {
    k.box(1.5, 1.5, 0.1, BRONZE, 3.1, 5.5, -1.7, 'metal', 0.03, 0, -0.45)
    k.panel(1.3, 1.3, photo, 3.075, 5.5, -1.63, { ry: -0.45, glow: 0.5 })
    k.cyl(0.04, 0.04, 2.4, BRONZE, 3.1, 3.6, -1.72, 'metal')
  })
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(R - 0.02, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: '#cfeee6', transparent: true, opacity: 0.1, roughness: 0.04, metalness: 0, clearcoat: 1, depthWrite: false }),
  )
  glass.position.set(X, Y + 2.1, Z)
  const lamp = new THREE.PointLight('#ffcf94', 13, 26, 1.2)
  lamp.position.set(X + 0.6, Y + 6.6, Z + 1.5)
  group.add(glass, lamp)
  solids.push({ x: X, z: Z, hx: 6.8, hz: 6.8, top: Y + 9.6 }, { x: X - 13, z: Z + 1.5, hx: 5, hz: 4, top: Y + 8 })
}

function beacon(k: Kit, solids: Solid[]) {
  const [X, Y, Z] = BEACON
  k.at(X, Y, Z, 0, () => {
    k.cyl(5, 5.8, 1, MARBLE[1], 0, 0.3, 0, 'stone', 0, 0, 0, 48)
    k.cyl(4, 4.6, 0.8, MARBLE[2], 0, 1.1, 0, 'stone', 0, 0, 0, 48)
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5; k.tube([[Math.cos(a) * 3, 1.4, Math.sin(a) * 3], [Math.cos(a) * 1.5, 6, Math.sin(a) * 1.5], [Math.cos(a) * 0.35, 12, Math.sin(a) * 0.35]], 0.16, '#d98a24', 'paint', 12) }
    for (let i = 1; i < 6; i++) k.torus(2.75 - i * 0.44, 0.07, '#d98a24', 0, 1.4 + i * 2, 0, 'paint', Math.PI / 2, 0, 0, 32)
    k.cyl(0.07, 0.07, 5, '#dcd8c8', 0, 14, 0, 'metal')
    k.geo(new THREE.SphereGeometry(1.8, 32, 12, 0, Math.PI * 2, 0, 0.9), '#e4e2d8', 'paint', 1.3, 8.6, 1, 2.2, 0, -0.3)
    // console
    k.box(3.4, 1.9, 1.4, '#e08a22', 0, 2.4, 3, 'paint', 0.12, -0.12)
    k.panel(2.8, 1.25, canvasTexture(840, 375, (g, w, h) => {
      g.fillStyle = '#0b2f36'; g.fillRect(0, 0, w, h)
      g.fillStyle = '#ffd36b'; g.textAlign = 'center'
      fit(g, 'CONTACT', w * 0.8, 150, DISPLAY); g.fillText('CONTACT', w / 2, 165)
      fit(g, 'CHANNEL OPEN', w * 0.7, 70, TEXT, '800'); g.fillText('CHANNEL OPEN', w / 2, 240)
      g.strokeStyle = '#8fd0b4'; g.lineWidth = 6; g.beginPath()
      for (let x = 60; x < w - 60; x += 4) g.lineTo(x, 305 + Math.sin(x * 0.06) * 26 * Math.sin((x / w) * 3.14))
      g.stroke()
    }), 0, 2.52, 3.72, { rx: -0.12, glow: 0.85 })
  })
  solids.push({ x: X, z: Z, hx: 3.6, hz: 3.9, top: Y + 13 })
}

/** keep a lane open wherever the sub travels low */
function nearRoute(x: number, z: number) {
  for (let i = 1; i < ROUTE.length; i++) {
    const [ax, , az] = ROUTE[i - 1], [bx, , bz] = ROUTE[i], dx = bx - ax, dz = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 4.5) return true
  }
  return false
}

function wild(k: Kit, z0: number, z1: number, deep: number) {
  const L = z0 - z1, side = () => pick([-1, 1])
  const clear = (x: number, z: number) => {
    if (Math.hypot(x - HAB[0], z - HAB[2]) < 12 || Math.hypot(x + 35, z + 262) < 12) return false
    if (Math.hypot(x - BEACON[0], z - BEACON[2]) < 8) return false
    if (Math.abs(x) < 17 && z < -186 && z > -224) return false
    if (z < -103 && z > -130 && x > -13 && x < 27) return false
    return !nearRoute(x, z)
  }
  const place = (n: number, f: (x: number, y: number, z: number) => void, a: number, b: number) => {
    for (let i = 0; i < n; i++) { const x = side() * rnd(a, b), z = rnd(z1, z0); if (clear(x, z)) f(x, floorAt(x, z), z) }
  }
  const GLOW = ['#59e0c0', '#4fb6e8', '#f2c14e']
  place(L * 0.32, (x, y, z) => rock(k, x, y, z, rnd(0.6, 3)), 13, 34)
  place(L * 0.18, (x, y, z) => rock(k, x, y - 1, z, rnd(3, 7), rnd(0.8, 1.7)), 33, 44)
  place(L * (deep > 0.6 ? 0.35 : 0.95), (x, y, z) => coral(k, x, y, z, rnd(0.7, 1.7)), deep > 0 ? 3 : 5.6, 20)
  if (deep > 0.3) place(L * 0.7, (x, y, z) => coral(k, x, y, z, rnd(0.8, 2.2), pick(GLOW)), 4, 26)
  place(L * (deep > 0.6 ? 0.16 : 0.42), (x, y, z) => weed(k, x, y, z, rnd(2, deep ? 8 : 6), deep > 0.3 ? ['#2f5a4c', '#3f7058', '#294a48'] : undefined), 6.4, 26)
}

function sand() {
  const W = 130, H = 600, g = new THREE.PlaneGeometry(W, H, 118, 500).rotateX(-Math.PI / 2).translate(0, 0, -240)
  const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color()
  const shallow = new THREE.Color('#d8c79c'), low = new THREE.Color('#8f9a92'), cliff = new THREE.Color('#6f776c')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = floorAt(x, z)
    p.setY(i, y)
    const steep = THREE.MathUtils.smoothstep(Math.abs(x), 30, 40) * 0.8 + Math.min(0.5, Math.abs(baseFloor(z + 1) - baseFloor(z - 1)) * 0.35)
    c.copy(shallow).lerp(low, THREE.MathUtils.smoothstep(-y, 0, 60)).lerp(cliff, Math.min(1, steep))
    col.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  const map = canvasTexture(1024, 1024, (q, w, h) => {
    q.fillStyle = '#eee'
    q.fillRect(0, 0, w, h)
    for (let i = 0; i < 50000; i++) { const v = rnd(150, 255); q.fillStyle = `rgba(${v},${v},${v},.35)`; q.fillRect(rnd(w), rnd(h), 2, 2) }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(16, 74)
  const m = new THREE.Mesh(g, underwaterMaterial(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1 })))
  m.receiveShadow = true
  return m
}

/** Builds zone by zone, yielding between them so the title screen stays alive. */
export async function buildWorld(onProgress: (p: number) => void, alive: () => boolean): Promise<World | null> {
  reseed(7)
  const group = new THREE.Group(), solids: Solid[] = []
  let rings: THREE.Object3D[] = []
  const zone = (fn: (k: Kit) => void) => () => { const k = new Kit(); fn(k); group.add(k.build()) }
  const beaconLamp = new THREE.MeshBasicMaterial({ color: '#ff5a36' })
  const wreckLamp = new THREE.PointLight('#ffb866', 0, 24, 1.3)
  wreckLamp.position.set(WRECK[0] - 0.9, WRECK[1] + 2.2, WRECK[2] + 1.6)
  group.add(wreckLamp)
  /** the city gate again, hanging upside down where no gate should be */
  const wrongGate = () => {
    const k = new Kit()
    gate(k, [])
    const g = k.build()
    g.rotation.z = Math.PI
    g.position.set(0, -53, -420)
    group.add(g)
  }
  const steps = [
    () => void group.add(sand()),
    zone((k) => gate(k, solids)),
    zone((k) => avenue(k, solids)),
    zone((k) => wild(k, 24, -30, 0)),
    zone((k) => wild(k, -30, -88, 0)),
    () => { const a = armillary(solids); rings = a.rings; group.add(a.g) },
    zone((k) => wreck(k, solids)),
    zone((k) => wild(k, -90, -155, 0.2)),
    zone((k) => temple(k, solids)),
    zone((k) => wild(k, -155, -235, 0.5)),
    zone((k) => habitat(k, group, solids)),
    zone((k) => beacon(k, solids)),
    zone((k) => wild(k, -235, -300, 0.7)),
    zone((k) => wild(k, -300, -372, 1)),
    zone((k) => abyss(k, solids, beaconLamp)),
    wrongGate,
  ]
  for (let i = 0; i < steps.length; i++) {
    steps[i]()
    onProgress((i + 1) / steps.length)
    await new Promise((r) => setTimeout(r))
    if (!alive()) return null
  }
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), beaconLamp)
  bulb.position.set(BEACON[0], BEACON[1] + 16.7, BEACON[2])
  group.add(bulb)
  return { group, solids, rings, beaconLamp, wreckLamp }
}
