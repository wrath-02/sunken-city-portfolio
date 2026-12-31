import * as THREE from 'three'
import { Kit, OLD, mark, pick, reseed, rnd, uTime, type Spot } from './kit'
import { BRONZE, VERDIGRIS, column, coral, fallen, rock, rotunda, weed } from './parts'
import { BED, EDGE, FAR_END, HEAD, PLAIN, WRECK, floorAt, roam, valley } from './layout'
import type { Solid } from './world'

/** The wide water past the last line: a basin either side of the old signs, a plain
 *  you can lose yourself on, and a road that goes on after K-129. Nothing here is on
 *  any list. It is for whoever goes looking. */

/** what lies out there, and roughly where */
export const SHRINE = [-60, EDGE - 70], CARGO = [60, EDGE - 62], HENGE = [96, EDGE - 304], WHALE = [-92, EDGE - 318], LAST_WHALE = [78, EDGE - 846]
const SMOKERS: [number, number][] = [[-108, WRECK[2] - 96], [118, WRECK[2] - 176], [-64, WRECK[2] - 372]]
const ROAD = WRECK[2] - 112

/** the sea floor out there, coarser than the city's, joined to it at its rim */
export function farBed(mat: THREE.Material, half: number, end: number) {
  const bed = new THREE.Group(), n = new THREE.Vector3(), c = new THREE.Color(), low = new THREE.Color('#7f929f'), cliff = new THREE.Color('#5f7480')
  const slab = (x0: number, x1: number, z0: number, z1: number) => {
    const w = x1 - x0, d = z0 - z1
    const g = new THREE.PlaneGeometry(w, d, Math.round(w / 2.6), Math.round(d / 2.6)).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2)
    const p = g.attributes.position, m = g.attributes.normal, col = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), e = 0.8
      p.setY(i, floorAt(x, z))
      n.set(floorAt(x - e, z) - floorAt(x + e, z), 2 * e, floorAt(x, z - e) - floorAt(x, z + e)).normalize()
      m.setXYZ(i, n.x, n.y, n.z)
      c.copy(low).lerp(cliff, THREE.MathUtils.smoothstep(Math.abs(x), valley(z) - 4, valley(z) + 6) * 0.8)
      col.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.computeBoundingBox()
    g.computeBoundingSphere()
    const mesh = new THREE.Mesh(g, mat)
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    mesh.userData.murk = true
    bed.add(mesh)
  }
  const LONG = 60, stop = FAR_END - 130
  for (let z = EDGE + 26; z > stop; z -= LONG) {
    const to = Math.max(stop, z - LONG)
    for (const s of [-1, 1]) for (const [a, b] of [[half - 1, BED / 2], [BED / 2, BED]]) if (s < 0) slab(-b, -a, z, to); else slab(a, b, z, to)
    // past the end of the fine floor there is only this one
    if (to < end) for (const s of [-1, 0]) slab(s * half, (s + 1) * half, Math.min(z, end + 1), to)
  }
  return bed
}

/** Everything that is built by hand. Each place is its own kit, so what is out of sight costs nothing. */
export function outer(solids: Solid[], wild: Spot[], lamp: THREE.Material) {
  const group = new THREE.Group(), before = mark()
  reseed(90417)
  const place = (fn: (k: Kit) => void) => { const k = new Kit(); if (!OLD) k.wild = wild; fn(k); group.add(k.build(40)) }
  const block = (x: number, z: number, r: number, h: number) => void solids.push({ x, z, hx: r, hz: r, top: floorAt(x, z) + h })
  const side = () => (rnd() < 0.5 ? -1 : 1)

  /* a shrine that slid down here with its piece of the hill */
  place((k) => {
    const [X, Z] = SHRINE, y = floorAt(X, Z) - 0.9
    k.pose(new THREE.Matrix4().compose(new THREE.Vector3(X, y, Z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.09, 0.4, -0.13)), new THREE.Vector3(1.25, 1.25, 1.25)), () => rotunda(k, 0, 0, 0, 4.2, 6.6))
    block(X, Z, 5.4, 14)
    for (const [dx, dz, h] of [[14, -9, 6.5], [18, 6, 3.4], [9, 15, 8.4], [-10, 15, 4.6]]) { const x = X + dx, z = Z + dz; column(k, x, floorAt(x, z) - 0.5, z, h, 0.85, true); block(x, z, 0.9, h) }
    fallen(k, X + 11, floorAt(X + 11, Z + 3) - 0.2, Z + 3, 0.5, 0.85)
    fallen(k, X - 6, floorAt(X - 6, Z - 13) - 0.2, Z - 13, 2.7, 0.75)
    for (let i = 0; i < 9; i++) { const a = rnd(6.3), d = rnd(8, 15), x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d; coral(k, x, floorAt(x, z) - 0.1, z, rnd(0.8, 1.6), i % 3 ? pick(['#3f8f94', '#5b7fb0']) : undefined) }
  })

  /* a ring of stones, older than the city, round something bronze that fell into it */
  place((k) => {
    const [X, Z] = HENGE
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.283 + 0.2, x = X + Math.cos(a) * 17, z = Z + Math.sin(a) * 17, h = [11, 9.5, 12, 4, 10.5, 12, 3, 11, 8, 12, 5][i], y = floorAt(x, z) - 0.6
      if (i === 6) { fallen(k, x, y + 0.4, z, a, 1.15); continue }
      column(k, x, y, z, h, 1.15, h < 10); block(x, z, 1.3, h + 1)
    }
    const y = floorAt(X, Z)
    k.pose(new THREE.Matrix4().compose(new THREE.Vector3(X, y + 1.5, Z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0.3, 0.42)), new THREE.Vector3(1, 1, 1)), () => {
      k.ball(3.3, VERDIGRIS, 0, 0, 0, 'metal')
      for (const [rx, ry] of [[0, 0], [Math.PI / 2, 0], [0.9, 1.1]]) k.torus(4.6, 0.24, BRONZE, 0, 0, 0, 'metal', rx, ry, 0, 80)
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; k.box(0.34, 1.5, 0.3, BRONZE, Math.cos(a) * 5.4, Math.sin(a) * 5.4, 0, 'metal', 0.05, 0, 0, a - Math.PI / 2) }
    })
    block(X, Z, 4, 6)
    for (let i = 0; i < 8; i++) { const a = rnd(6.3), d = rnd(6, 13), x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d; coral(k, x, floorAt(x, z) - 0.1, z, rnd(0.8, 1.5), pick(['#3f8f94', '#4d9a86'])) }
  })

  /* the road: pairs of great columns, the last thing standing between here and nowhere */
  place((k) => {
    const TALL = [15, 6, 17, 16, 5, 17, 9, 16, 17, 4]
    for (let i = 0; i < 10; i++) for (const s of [-1, 1]) {
      const z = ROAD - i * 19, x = s * (15.5 + Math.sin(i * 2.2 + s) * 0.7), h = TALL[(i + (s > 0 ? 3 : 0)) % 10], y = floorAt(x, z) - 0.7
      column(k, x, y, z, h, 1.5, h < 14); block(x, z, 1.7, h + 1)
      if (h < 7) fallen(k, x + s * 4, floorAt(x + s * 4, z) - 0.3, z - 3, s > 0 ? 0.6 : 2.4, 1.45)
    }
    for (let i = 0; i < 26; i++) { const z = ROAD + 6 - i * 7.6, x = Math.sin(i * 4.1) * 7.5; k.box(rnd(2.2, 4.6), 0.4, rnd(2, 4), pick(['#8f988f', '#a3a99c', '#7f8a84']), x, floorAt(x, z) + 0.06, z, 'stone', 0.08, rnd(-0.07, 0.07), rnd(-0.3, 0.3), rnd(-0.07, 0.07)) }
    const [X, , Z] = HEAD
    solids.push({ x: X, z: Z, hx: 9, hz: 9, top: floorAt(X, Z) + 18 })
  })

  /* chimneys over hot springs; the smoke is separate */
  for (const [X, Z] of SMOKERS) place((k) => {
    for (const [dx, dz, h, r] of [[0, 0, 11, 1.5], [3.4, -1.6, 7, 1.1], [-2.8, 2, 5, 0.95]]) {
      const x = X + dx, z = Z + dz, y = floorAt(x, z) - 0.6, g = new THREE.CylinderGeometry(r * 0.42, r * 1.25, h, 22, 26, true), p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const v = p.getY(i) / h + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 + 0.2 * Math.sin(v * 17 + a * 2 + dx) + 0.13 * Math.sin(a * 5 + v * 31) + 0.07 * Math.sin(a * 11 - v * 60)
        p.setXYZ(i, p.getX(i) * f + Math.sin(v * 3 + dx) * 0.5, p.getY(i), p.getZ(i) * f + Math.cos(v * 4 + dz) * 0.4)
      }
      g.computeVertexNormals()
      k.geo(g, pick(['#4d4a42', '#5a5346', '#45484a']), 'stone', x, y + h / 2, z)
      k.ball(r * 0.34, '#ff8a3c', x + Math.sin(3 + dx) * 0.5, y + h - 0.25, z + Math.cos(4 + dz) * 0.4, 'glow', 1, 0.4, 1)
      block(x, z, r, h)
    }
    for (let i = 0; i < 12; i++) { const a = rnd(6.3), d = rnd(4, 12), x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d; rock(k, x, floorAt(x, z) - 0.3, z, rnd(0.7, 2.2), rnd(0.5, 1.2)); if (i % 2) coral(k, x + 1.5, floorAt(x + 1.5, z) - 0.1, z, rnd(0.7, 1.4), pick(['#c4693a', '#a8553f'])) }
  })

  /* somebody staked out the way before the signs went up: little lamps on rods, still blinking */
  place((k) => {
    const stake = (x: number, z: number) => {
      const y = floorAt(x, z), t = Math.sin(x * 3 + z) * 0.14
      k.cyl(0.05, 0.07, 3.4, '#5d4f3a', x, y + 1.5, z, 'metal', 0, 0, t, 8)
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8), lamp)
      m.position.set(x - Math.sin(t) * 1.7, y + 3.3, z)
      group.add(m)
    }
    const trail = (from: number[], to: number[], n: number) => { for (let i = 1; i <= n; i++) { const u = i / (n + 1); stake(from[0] + (to[0] - from[0]) * u + Math.sin(i * 2.7) * 1.6, from[1] + (to[1] - from[1]) * u) } }
    trail([-10, EDGE - 40], SHRINE, 3)
    trail([10, EDGE - 38], CARGO, 3)
    trail([14, PLAIN - 24], HENGE, 5)
    trail([-14, PLAIN - 30], WHALE, 5)
    trail([12, WRECK[2] - 22], [13, ROAD], 4)
    trail([-20, WRECK[2] - 40], SMOKERS[0], 4)
  })

  /* stones and weed, wherever nothing else is */
  place((k) => {
    const busy = [SHRINE, CARGO, HENGE, WHALE, LAST_WHALE, [HEAD[0], HEAD[2]], ...SMOKERS]
    const clear = (x: number, z: number, r: number) => busy.every(([a, b]) => Math.hypot(a - x, b - z) > r) && !(Math.abs(x) < 24 && z < ROAD + 10 && z > HEAD[2] - 20)
    for (let i = 0; i < 90; i++) { // the basin
      const x = side() * rnd(30, 84), z = rnd(EDGE - 112, EDGE - 30)
      if (Math.abs(x) > valley(z) + 6 || !clear(x, z, 18)) continue
      if (i % 3) rock(k, x, floorAt(x, z) - 0.6, z, rnd(0.8, 3.6), rnd(0.5, 1.6))
      else if (i % 2) weed(k, x, floorAt(x, z), z, rnd(3, 8))
      else coral(k, x, floorAt(x, z) - 0.1, z, rnd(0.8, 1.7), pick(['#3f8f94', '#5b7fb0', '#8a6fb0']))
    }
    for (let i = 0; i < 300; i++) { // the plain
      const z = rnd(FAR_END - 40, PLAIN - 10), r = roam(z) + 45, x = side() * (z < WRECK[2] - 190 ? rnd(4, r) : rnd(58, r))
      if (!clear(x, z, 22)) continue
      const big = rnd() < 0.1
      rock(k, x, floorAt(x, z) - (big ? 1.4 : 0.6), z, big ? rnd(5, 9) : rnd(0.8, 3), big ? rnd(0.8, 1.5) : rnd(0.4, 1.3))
      if (i % 6 === 0) coral(k, x + 4, floorAt(x + 4, z) - 0.1, z + 2, rnd(0.8, 1.6), pick(['#3f8f94', '#5b7fb0']))
    }
  })
  reseed(before)
  group.add(...SMOKERS.map(([x, z]) => smoke(x, floorAt(x, z) + 10, z)))
  return group
}

/** black water standing up out of a chimney */
function smoke(x: number, y: number, z: number) {
  const N = 90, seed = new Float32Array(N * 3)
  for (let i = 0; i < seed.length; i++) seed[i] = Math.abs(Math.sin(i * 127.1 + 3.7) * 43758.5) % 1
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(seed, 3))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 13, 0), 20)
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT: uTime },
    vertexShader: `uniform float uT; varying float vA;
      void main(){ float u=fract(position.x+uT*(.05+.02*position.y)), a=position.z*6.283+u*2.; vec3 p=vec3(cos(a)*(.15+u*3.4)+u*u*6.*sin(uT*.13+1.),u*25.,sin(a)*(.15+u*3.4)+u*u*3.);
        vec4 e=modelViewMatrix*vec4(p,1.); float d=-e.z; vA=smoothstep(0.,.06,u)*pow(1.-u,1.3)*exp(-d*d*.0006)*smoothstep(1.5,7.,d);
        gl_PointSize=min(260.,(700.+3600.*u)/max(d,1.)); gl_Position=projectionMatrix*e; }`,
    fragmentShader: `varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard; gl_FragColor=vec4(.085,.125,.14,(1.-r)*(1.-r)*.6*vA); }`,
  }))
  // measured in the world, where the murk sweep looks
  m.position.set(x, y, z)
  return m
}
