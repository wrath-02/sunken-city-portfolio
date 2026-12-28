import * as THREE from 'three'
import { Kit, canvasTexture } from './kit'
import { floorAt } from './layout'

/** The few small things that live past the last notice. They watch the
 *  submarine, and they all hide a moment before she arrives. */
const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

/** a wet, veined eye with a sideways slit, looking along +z */
let eyeMat: THREE.MeshStandardMaterial | null = null
function eye(k: Kit, x: number, y: number, z: number, r: number) {
  if (!eyeMat) {
    const map = canvasTexture(1024, 512, (g, w, h) => {
      const cx = w / 4, cy = h / 2, ring = (R: number, stops: [number, string][]) => {
        const q = g.createRadialGradient(cx, cy, 0, cx, cy, R)
        stops.forEach(([o, c]) => q.addColorStop(o, c))
        g.fillStyle = q
        g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill()
      }
      g.fillStyle = '#6b4a44'; g.fillRect(0, 0, w, h)
      ring(230, [[0, '#c9b995'], [0.55, '#b39a7c'], [1, '#6b4a44']])
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * 6.283
        g.strokeStyle = `rgba(120,30,28,${0.25 + (i % 4) * 0.12})`; g.lineWidth = 1 + (i % 3)
        g.beginPath(); g.moveTo(cx + Math.cos(a) * 225, cy + Math.sin(a) * 225)
        g.quadraticCurveTo(cx + Math.cos(a + 0.12) * 165, cy + Math.sin(a + 0.12) * 165, cx + Math.cos(a - 0.06) * (110 + (i % 5) * 9), cy + Math.sin(a - 0.06) * (110 + (i % 5) * 9)); g.stroke()
      }
      ring(98, [[0, '#e0a03e'], [0.6, '#a85a1c'], [0.92, '#3a1709'], [1, 'rgba(40,16,8,0)']])
      for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.283; g.strokeStyle = 'rgba(50,18,6,.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30); g.lineTo(cx + Math.cos(a) * 86, cy + Math.sin(a) * 86); g.stroke() }
      g.fillStyle = '#050303'; g.beginPath(); g.ellipse(cx, cy, 70, 17, 0, 0, 7); g.fill()
    })
    eyeMat = new THREE.MeshStandardMaterial({ map, roughness: 0.12, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0.3 })
  }
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 24), eyeMat)
  m.position.set(x, y, z)
  k.group.add(m)
}

/* eyes on stalks, rooted in the sand: x, z */
const STALKS: [number, number][] = [[8.5, -367], [10.4, -368.6], [9.6, -365.2], [-10.5, -379], [-12, -377.4], [-11, -432], [-12.8, -430.4], [-10, -429.4], [12, -437.5], [13.6, -435.6]]
/* three-legged walkers: x, z, size */
const WALKERS: [number, number, number][] = [[5.6, -375, 1], [-6.4, -399, 1.25], [10, -430, 1.1]]
/* gliders, two loose groups: centre, radius */
const GLIDERS: [number, number, number, number][] = [[0, -76, -376, 9], [2, -78, -379, 12], [-2, -80, -374, 7], [1, -80, -434, 11], [-3, -83, -431, 14]]

export function buildAliens() {
  const group = new THREE.Group()

  const stalks = STALKS.map(([x, z], i) => {
    const k = new Kit(), h = 2 + (i % 3) * 0.7
    k.tube([[0, -0.4, 0], [0.12, h * 0.35, 0.1], [-0.1, h * 0.7, -0.08], [0, h, 0]], 0.12, '#4a3340', 'plain', 16)
    for (let j = 1; j < 7; j++) k.torus(0.135, 0.028, '#8c5f6c', Math.sin(j * 1.1) * 0.05, (h * j) / 7, 0, 'plain', Math.PI / 2, 0, 0, 16)
    const g = k.build(), head = new THREE.Group(), e = new Kit()
    eye(e, 0, 0, 0, 0.36)
    e.ball(0.41, '#5d3f4c', 0, 0.07, -0.08, 'plain', 1, 0.95, 0.9)
    head.add(e.build())
    head.position.y = h + 0.2
    g.add(head)
    // a collar it pulls back into
    const c = new Kit()
    c.torus(0.42, 0.17, '#4a3340', 0, 0.06, 0, 'plain', Math.PI / 2, 0, 0, 24)
    const nest = c.build(), y = floorAt(x, z)
    nest.position.set(x, y, z)
    g.position.set(x, y, z)
    group.add(g, nest)
    return { g, head, x, y, z, up: 1, p: i * 1.7 }
  })

  const walkers = WALKERS.map(([x, z, s], i) => {
    const g = new THREE.Group(), k = new Kit()
    k.ball(0.62, '#5a665c', 0, 3.1, 0, 'paint', 1, 1.25, 1.05)
    // a hood over the eye, and a mouth that is only a seam
    k.torus(0.36, 0.09, '#454f47', 0, 3.14, 0.5, 'paint', -0.15, 0, 0, 28)
    k.tube([[-0.34, 2.68, 0.42], [-0.12, 2.56, 0.55], [0.12, 2.6, 0.55], [0.34, 2.7, 0.42]], 0.025, '#1a1412', 'plain', 14)
    for (let j = 0; j < 7; j++) k.ball(0.07, '#ffb48f', Math.sin(j * 0.9) * 0.5, 3.45 + Math.cos(j * 0.9) * 0.3, -0.42 + (j % 2) * 0.1, 'glow')
    for (const a of [-0.3, 0, 0.3]) k.tube([[a, 3.7, -0.1], [a * 1.6, 4.3, -0.35], [a * 2.6, 4.5, -0.8]], 0.018, '#7e8c7e', 'plain', 12)
    eye(k, 0, 3.12, 0.4, 0.34)
    const body = k.build()
    const legs = [0, 1, 2].map((j) => {
      const q = new Kit(), a = (j / 3) * Math.PI * 2 + 0.5, dx = Math.sin(a), dz = Math.cos(a)
      q.tube([[0, 0, 0], [dx * 0.9, 0.55, dz * 0.9], [dx * 1.35, -1, dz * 1.35], [dx * 1.5, -2.7, dz * 1.5]], 0.06, '#4b574e', 'paint', 24)
      q.ball(0.12, '#3a433c', dx * 1.35, -1, dz * 1.35, 'plain')
      const leg = q.build()
      leg.position.y = 2.75
      body.add(leg)
      return leg
    })
    g.add(body)
    g.scale.setScalar(s)
    group.add(g)
    return { g, legs, x, z, at: 0, dir: i % 2 ? -1 : 1, face: 0, step: i * 2, sink: 0 }
  })

  /* gliders: a soft drop of a body between two veined wings */
  const veins = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = `rgba(255,150,130,${0.35 + (i % 3) * 0.2})`
      g.lineWidth = 3 - (i % 3)
      g.beginPath()
      g.moveTo(0, h * (0.2 + i * 0.075))
      g.quadraticCurveTo(w * 0.5, h * (0.1 + i * 0.1), w, h * (0.02 + i * 0.12))
      g.stroke()
    }
  })
  const wingMat = new THREE.MeshStandardMaterial({ color: '#8a6a86', roughness: 0.4, side: THREE.DoubleSide, transparent: true, opacity: 0.86, emissive: '#fff', emissiveMap: veins, emissiveIntensity: 1.5, depthWrite: false })
  const wing = new THREE.Shape()
  wing.moveTo(0, 0.55)
  wing.bezierCurveTo(0.7, 0.7, 1.3, 0.25, 1.9, -0.5)
  wing.bezierCurveTo(1.2, -0.25, 0.8, -0.7, 0, -0.6)
  const wg = new THREE.ShapeGeometry(wing, 14).rotateX(Math.PI / 2), wp = wg.attributes.position
  for (let i = 0; i < wp.count; i++) wg.attributes.uv.setXY(i, wp.getX(i) / 1.9, wp.getZ(i) / 1.3 + 0.5)
  const gliders = GLIDERS.map(([x, y, z, r], i) => {
    const g = new THREE.Group(), k = new Kit()
    k.ball(0.3, '#a5808f', 0, 0, 0.1, 'plain', 0.8, 0.7, 2.1)
    k.ball(0.1, '#ff9d86', 0, 0.02, 0.5, 'glow')
    for (const s of [-1, 1]) { k.ball(0.07, '#f3d9a8', s * 0.17, 0.08, 0.6, 'glow'); k.tube([[s * 0.06, 0, -0.4], [s * 0.16, 0.06, -1.3], [s * 0.1, -0.04, -2.3]], 0.018, '#c78a86', 'plain', 14) }
    const wings = [-1, 1].map((s) => {
      const m = new THREE.Mesh(wg, wingMat)
      m.scale.x = s
      g.add(m)
      return m
    })
    g.add(k.build())
    g.scale.setScalar(0.85 + (i % 3) * 0.2)
    group.add(g)
    return { g, wings, x, y, z, r, a: i * 2.1, off: new THREE.Vector3(), way: i % 2 ? 1 : -1 }
  })
  group.traverse((o) => { o.castShadow = false })

  const V = new THREE.Vector3()
  let fear = 0
  return {
    group,
    update(t: number, dt: number, cam: THREE.Vector3, sub: THREE.Vector3, scared: boolean) {
      group.visible = cam.z < -325
      if (!group.visible) return
      fear += ((scared ? 1 : 0) - fear) * (1 - Math.exp(-dt * (scared ? 3.5 : 0.5)))

      for (const s of stalks) {
        const d = Math.hypot(sub.x - s.x, sub.y - s.y - 2, sub.z - s.z), want = scared || d < 6.5 ? 0.02 : 1
        s.up += (want - s.up) * (1 - Math.exp(-dt * (want < s.up ? 9 : 0.9)))
        s.g.scale.set(0.6 + s.up * 0.4, s.up, 0.6 + s.up * 0.4)
        s.g.visible = s.up > 0.05
        s.g.rotation.set(Math.sin(t * 0.7 + s.p) * 0.07, 0, Math.cos(t * 0.6 + s.p) * 0.08)
        s.head.scale.y = 1 / Math.max(0.3, s.up)
        s.head.rotation.set(-Math.atan2(sub.y - s.y - 2, Math.hypot(sub.x - s.x, sub.z - s.z)) * 0.8, Math.atan2(sub.x - s.x, sub.z - s.z), 0, 'YXZ')
      }

      for (const w of walkers) {
        const near = Math.hypot(sub.x - w.x - w.at, sub.z - w.z) < 17
        // it stops to look at you, and folds flat into the sand when afraid
        const pace = scared || near ? 0 : 0.9
        w.at += w.dir * pace * dt
        if (Math.abs(w.at) > 4) w.dir = -Math.sign(w.at)
        w.step += dt * pace * 3.2
        const x = w.x + w.at
        w.face = turn(w.face, near ? Math.atan2(sub.x - x, sub.z - w.z) : (w.dir * Math.PI) / 2, 1 - Math.exp(-dt * 2))
        w.legs.forEach((l, i) => l.rotation.set(Math.sin(w.step + i * 2.1) * 0.24 * (pace ? 1 : 0.15) + fear * 0.5, 0, fear * 0.5))
        w.g.position.set(x, floorAt(x, w.z) + Math.abs(Math.sin(w.step)) * 0.1 - fear * 3.4 * w.g.scale.x, w.z)
        w.g.rotation.y = w.face
      }

      for (const g of gliders) {
        g.a += dt * g.way * (0.22 + fear * 0.5)
        const x = g.x + Math.cos(g.a) * g.r, z = g.z + Math.sin(g.a) * g.r * 0.8, y = Math.max(floorAt(x, z) + 3, g.y + Math.sin(t * 0.4 + g.r) * 1.6)
        // curious from a distance, shy up close
        V.set(x, y, z).add(g.off).sub(sub)
        const d = V.length(), push = d < 7 ? (7 - d) * 1.6 : 0
        g.off.addScaledVector(V.normalize(), push * dt * 3).multiplyScalar(Math.exp(-dt * 0.5))
        g.g.position.set(x, y + fear * 34, z).add(g.off)
        g.g.rotation.set(-fear * 0.9, Math.atan2(-Math.sin(g.a) * g.way, Math.cos(g.a) * 0.8 * g.way), g.way * -0.25, 'YXZ')
        const flap = Math.sin(t * (2.1 + fear * 7) + g.r) * 0.45
        g.wings[0].rotation.z = -flap
        g.wings[1].rotation.z = flap
      }
    },
  }
}
