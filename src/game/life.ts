import * as THREE from 'three'
import { uTime, rnd } from './kit'
import { fishGeometry } from './parts'
import { EDGE, floorAt } from './layout'
import type { Fish } from './real'
import type { Eel } from './deep'

/** Everything that moves by itself: fish, jellyfish, bubbles, drifting specks,
 *  light shafts, and the thing in the trench. */
const SCHOOLS: [number, number, number, string, number][] = [
  [-13, 10, 4, '#f08a3c', 4], [5, 9.5, 5, '#e9c25a', 3], [-6, 19, 2, '#9fc3cf', 6], [9, 6, -30, '#e9c25a', 3.4], [-9, 8, -30, '#cfd9d2', 3.6], [3, 14, -16, '#cfd9d2', 6], [-4, 9, -54, '#f08a3c', 5],
  [-9, -4, -104, '#f08a3c', 4], [15, -2, -106, '#e9c25a', 4], [-24, -8, -132, '#cfd9d2', 5], [17, -26, -180, '#8fb7c9', 5], [-15, -22, -196, '#8fb7c9', 5], [-8, -42, -256, '#7fa6b4', 4],
]

/** which fish each school is, once the real ones have arrived, and how long */
const KIND: [keyof Fish, number][] = [['clown', 0.42], ['tang', 0.55], ['sardine', 0.6], ['tang', 0.55], ['snapper', 0.8], ['sardine', 0.6], ['clown', 0.42], ['angel', 0.62], ['tang', 0.6], ['snapper', 0.95], ['snapper', 0.9], ['sardine', 0.65], ['angel', 0.75]]

export function buildLife(density: number) {
  const group = new THREE.Group()
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3()

  /* fish */
  const per = Math.round(62 * density)
  const geo = fishGeometry()
  const schools = SCHOOLS.map(([x, y, z, col, r]) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }), per)
    m.castShadow = density === 1
    m.frustumCulled = false
    group.add(m)
    const fish = [...Array(per)].map(() => ({ x: rnd(-3.4, 3.4), y: rnd(-1.3, 1.3), z: rnd(-2.4, 2.4), p: rnd(6.3), s: rnd(0.6, 1.2) }))
    return { m, x, y, z, r, fish, k: 1 }
  })

  /* jellyfish */
  const bell: THREE.Vector2[] = []
  for (let i = 0; i <= 12; i++) bell.push(new THREE.Vector2(Math.sin((i / 12) * 1.75) * 0.8, Math.cos((i / 12) * 1.75) * 0.7))
  const jellyMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: uTime },
    vertexShader: `uniform float uT; varying vec3 n; varying vec3 v; varying float h; varying float far;
      void main(){ vec3 p=position; float ph=instanceMatrix[3].x*3.; float b=sin(uT*1.6+ph);
        p.xz*=1.+b*.14*smoothstep(.7,-.2,p.y); p.y+=b*.08;
        if(p.y<-.15) p.x+=sin(uT*1.3+p.y*2.4+ph)*.1*(-p.y);
        h=p.y; vec4 q=modelViewMatrix*instanceMatrix*vec4(p,1.); far=-q.z; v=normalize(-q.xyz); n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal); gl_Position=projectionMatrix*q; }`,
    fragmentShader: `varying vec3 n; varying vec3 v; varying float h; varying float far;
      void main(){ float f=pow(1.-abs(dot(normalize(n),v)),1.8); vec3 c=mix(vec3(.16,.75,.72),vec3(1.,.62,.42),smoothstep(-.3,.7,h));
        gl_FragColor=vec4(c*(.5+f*1.2),(.16+f*.6)*(h<-.15?.45:1.)*exp(-far*.022)); }`,
  })
  const strands = [...Array(9)].map((_, i) => {
    const a = (i / 9) * 6.283
    return new THREE.PlaneGeometry(0.06, 2.6, 1, 12).translate(0, -1.45, 0).rotateY(a).translate(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45)
  })
  const jn = Math.round(44 * density)
  const jellies = [...Array(jn)].map((_, i) => { const z = i % 3 ? rnd(-425, -290) : rnd(-280, -235), q = rnd(-1, 1) * (i % 3 ? 46 : 26), x = z < -385 && Math.abs(q) < 13 ? q + 22 * Math.sign(q) : q; return { x, z, y: floorAt(x, z) + rnd(6, 20), s: rnd(0.6, 2), p: rnd(6.3) } })
  const jellyMeshes = [new THREE.LatheGeometry(bell, 24), ...strands].map((g) => {
    const m = new THREE.InstancedMesh(g, jellyMat, jn)
    m.frustumCulled = false
    group.add(m)
    return m
  })

  /* bubbles behind the propeller */
  const BN = 60
  const film = new THREE.MeshPhysicalMaterial({ color: '#e8fbf4', transparent: true, opacity: 0.45, roughness: 0.4 })
  // the cabin lamp is right beside them: keep them from flaring
  film.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(.5, .62, .62));\n#include <opaque_fragment>') }
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 10, 8), film, BN)
  bubbles.frustumCulled = false
  group.add(bubbles)
  const born = [...Array(BN)].map(() => ({ x: 0, y: -999, z: 0, age: 9, life: 2, s: 1 }))
  let next = 0, emit = 0

  /* drifting specks wrap around the camera so they never run out */
  const SN = Math.round(700 * density), sp = new Float32Array(SN * 3)
  for (let i = 0; i < SN * 3; i++) sp[i] = rnd(40)
  const specks = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: uTime, uC: { value: new THREE.Vector3() }, uA: { value: 0.4 } },
      vertexShader: `uniform float uT; uniform vec3 uC; varying float a;
        void main(){ vec3 p=position+vec3(sin(uT*.2+position.y)*.6,-uT*.25,cos(uT*.17+position.x)*.6);
          p=uC+mod(p-uC,40.)-20.; vec4 q=viewMatrix*vec4(p,1.); a=smoothstep(20.,6.,-q.z)*smoothstep(.6,2.5,-q.z);
          gl_PointSize=min(7.,46./-q.z); gl_Position=projectionMatrix*q; }`,
      fragmentShader: 'uniform float uA; varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(.8,.95,.88,a*uA*smoothstep(.5,.1,d)); }',
    }),
  )
  specks.frustumCulled = false
  group.add(specks)

  /* sun shafts near the surface */
  const rayMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: uTime },
    vertexShader: 'varying vec2 u; varying float o; void main(){ u=uv; vec4 w=modelMatrix*vec4(position,1.); o=modelMatrix[3].x*2.+modelMatrix[3].z; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'varying vec2 u; varying float o; uniform float uT; void main(){ float e=sin(u.x*3.1416); gl_FragColor=vec4(.4,.78,1.,.1*e*e*smoothstep(0.,.75,u.y)*(.65+.35*sin(uT*.6+o))); }',
  })
  const rays = [...Array(Math.round(34 * density))].map((_, i, all) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(rnd(1.2, 4), 36), rayMat)
    m.position.set(rnd(-28, 24), i / all.length < 0.7 ? 13 : 0, 6 - (i / all.length) * 135)
    m.rotation.z = -0.3
    group.add(m)
    return m
  })

  // and broad ones that come down over the city gate
  const broad = rayMat.clone()
  broad.uniforms.uT = uTime
  broad.fragmentShader = rayMat.fragmentShader.replace('vec4(.4,.78,1.,.1*e', 'vec4(.4,.8,1.,.13*e')
  for (const [x, z, w] of [[-13, 4, 6], [-6, -12, 8], [1, -14, 5], [5, 2, 3.5], [11, -12, 9], [17, 3, 5], [-20, -8, 7], [24, -6, 8], [-14, -118, 6], [-5, -126, 8], [4, -134, 7], [13, -139, 9], [24, -131, 6], [30, -120, 8]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 52), broad)
    m.position.set(x, z < -60 ? 8 : 21, z)
    m.rotation.z = -0.36
    group.add(m)
    rays.push(m)
  }

  /* a very long eel nobody has a name for, only ever half seen */
  const ZN = 90
  let eel: Eel | null = null
  const body = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ color: '#16282c', roughness: 0.5 }), ZN)
  const fins = new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 1.7, 4).scale(0.25, 1, 1).translate(0, 1.4, 0), new THREE.MeshStandardMaterial({ color: '#2b1a1c', roughness: 0.6 }), ZN)
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff4a32' }), ZN * 2)
  const eyes = [0, 1].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), new THREE.MeshBasicMaterial({ color: '#ff3a22' })))
  for (const m of [body, fins, dots]) { m.frustumCulled = false; group.add(m) }
  group.add(...eyes)
  const head = new THREE.Vector3()
  /** Once scanned it bolts for the deep, far faster than any submarine. `trail` is
   *  where its head has been, so the body follows through the same water. */
  const STEP = 0.37
  let run: { curve: THREE.CatmullRomCurve3; length: number; at: number; t: number; gone: boolean } | null = null
  let trail: THREE.Vector3[] = [], loopAt = 0
  // it circles the empty stretch halfway from the last line to the broken boards
  const GAP = 0.028
  const path = (a: number, out: THREE.Vector3) => out.set(Math.cos(a) * 14, -73 + Math.sin(a * 2.3) * 2.2, EDGE - 52 + Math.sin(a) * 13)
  const flee = (sub: THREE.Vector3) => {
    if (run) return
    const on = path(loopAt + 0.02, new THREE.Vector3()).sub(head).normalize()
    const pts = [head.clone(), head.clone().add(new THREE.Vector3(on.x * 7, 1, on.z * 4 - 3)), head.clone().add(new THREE.Vector3(on.x * 7, 2, -11))]
    // if you are between it and the deep, it goes past you, not through you
    if (sub.z < head.z - 3) pts.push(new THREE.Vector3(sub.x + (head.x < sub.x ? -7 : 7), sub.y + 2, sub.z))
    const from = Math.min(head.z, sub.z) - 20
    pts.push(...[[0, -74, EDGE - 88], [4, -76, EDGE - 112], [-4, -79, EDGE - 140], [2, -81, EDGE - 170], [0, -84, EDGE - 215], [0, -88, EDGE - 270]].filter((p) => p[2] < from).map((p) => new THREE.Vector3(...(p as [number, number, number]))))
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
    curve.arcLengthDivisions = 600
    run = { curve, length: curve.getLength(), at: 0, t: 0, gone: false }
    trail = [...Array(ZN + 4)].map((_, i) => path(loopAt - i * GAP, new THREE.Vector3()))
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), L = new THREE.Matrix4(), side = new THREE.Vector3()

  return {
    group,
    /** swap the stand-ins for real fish */
    stock(f: Fish) { schools.forEach((s, i) => { const [n, k] = KIND[i % KIND.length]; s.m.geometry = f[n].geo; s.m.material = f[n].mat as THREE.MeshStandardMaterial; s.k = k * 1.5 }) },
    /** the real creature takes over from the stand-in */
    hatch(e: Eel) { eel = e; group.add(e.mesh); for (const m of [body, fins, dots, ...eyes]) m.visible = false },
    zyrex: head,
    flee,
    fleeing: () => run !== null,
    calm: () => { run = null },
    update(t: number, dt: number, cam: THREE.Vector3, sub: THREE.Vector3, heading: number, speed: number) {
      for (const s of schools) {
        s.m.visible = Math.abs(s.z - cam.z) < 75
        if (!s.m.visible) continue
        const a = t * 0.16 + s.x, cx = s.x + Math.cos(a) * s.r, cz = s.z + Math.sin(a) * s.r
        s.fish.forEach((f, i) => {
          const wide = s.k === 1 ? 1 : 1.55
          P.set(cx + f.x * wide + Math.sin(t * 0.37 + f.p * 2) * 0.5, s.y + f.y * wide + Math.sin(t + f.p) * 0.12, cz + f.z * wide + Math.cos(t * 0.31 + f.p * 3) * 0.5)
          // scatter away from the sub
          const dx = P.x - sub.x, dy = P.y - sub.y, dz = P.z - sub.z, d = Math.hypot(dx, dy, dz)
          if (d < 4.5) { const push = (4.5 - d) * 0.9 / Math.max(d, 0.1); P.x += dx * push; P.y += dy * push; P.z += dz * push }
          s.m.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(0, -a + Math.PI + (s.k === 1 ? Math.sin(t * 7 + f.p) * 0.16 : Math.sin(t * 0.7 + f.p) * 0.22), 0)), S.setScalar(f.s * s.k)))
        })
        s.m.instanceMatrix.needsUpdate = true
      }
      const deep = cam.z < -190
      jellyMeshes.forEach((m) => (m.visible = deep))
      if (deep) {
        jellies.forEach((j, i) => {
          M.compose(P.set(j.x + Math.sin(t * 0.1 + j.p) * 2, j.y + Math.sin(t * 0.35 + j.p) * 1.4, j.z), Q.setFromEuler(E.set(Math.sin(t * 0.3 + j.p) * 0.2, j.p, 0.1)), S.setScalar(j.s))
          jellyMeshes.forEach((m) => m.setMatrixAt(i, M))
        })
        jellyMeshes.forEach((m) => (m.instanceMatrix.needsUpdate = true))
      }
      emit += dt * (5 + Math.abs(speed) * 3.5)
      while (emit > 1) {
        emit--
        const b = born[(next = (next + 1) % BN)]
        b.x = sub.x + Math.sin(heading) * 2.7 + rnd(-0.3, 0.3)
        b.z = sub.z + Math.cos(heading) * 2.7 + rnd(-0.3, 0.3)
        b.y = sub.y + rnd(-0.3, 0.3); b.age = 0; b.life = rnd(1.4, 3); b.s = rnd(0.4, 1.7)
      }
      born.forEach((b, i) => {
        b.age += dt; b.y += dt * (1 + b.s * 0.6); b.x += Math.sin(t * 3 + i) * dt * 0.3
        bubbles.setMatrixAt(i, M.compose(P.set(b.x, b.y, b.z), Q.identity(), S.setScalar(b.age < b.life && P.distanceToSquared(cam) > 9 ? b.s * Math.min(1, b.age * 6, (b.life - b.age) * 4) : 0)))
      })
      bubbles.instanceMatrix.needsUpdate = true
      ;(specks.material.uniforms.uC.value as THREE.Vector3).copy(cam)
      for (const r of rays) { r.visible = Math.abs(r.position.z - cam.z) < 70; r.rotation.y = Math.atan2(cam.x - r.position.x, cam.z - r.position.z) }

      if (run) {
        // a flinch, then flat out: three times what the sub can do, slow enough to watch it go
        run.t += dt
        run.at = Math.min(run.length, run.at + Math.min(32, 7 + run.t * run.t * 13) * dt)
        run.curve.getPointAt(run.at / run.length, head)
        // a point every STEP metres, however far it moved this frame
        for (let n = 0; n < 24 && trail[0].distanceTo(head) >= STEP; n++) {
          trail.unshift(trail[0].clone().addScaledVector(A.copy(head).sub(trail[0]).normalize(), STEP))
          trail.pop()
        }
        if (run.at >= run.length) run.gone = true
      }
      const lurking = cam.z < EDGE + 50 && !run?.gone
      if (eel) eel.mesh.visible = lurking
      else for (const m of [body, fins, dots, ...eyes]) m.visible = lurking
      const a0 = (loopAt = t * 0.26)
      if (!run) path(a0, head)
      if (!lurking) return
      for (let i = 0; i < ZN; i++) {
        const a = a0 - i * GAP, u = i / ZN
        if (run) {
          A.copy(i ? trail[i] : head)
          B.copy(i ? trail[i - 1] : A.clone().add(run.curve.getTangentAt(Math.min(1, run.at / run.length))))
        } else { path(a, A); path(a + 0.02, B) }
        A.y += Math.sin(i * 0.22 - t * 2) * 0.5 * u
        if (eel) { eel.spine[i].copy(A); continue }
        const w = 1.25 * (i < 7 ? 0.62 + 0.38 * Math.sin((i / 7) * 1.57) : 1 - Math.pow(u, 1.8) * 0.93)
        L.lookAt(A, B, up); Q.setFromRotationMatrix(L)
        body.setMatrixAt(i, M.compose(A, Q, S.set(w * 0.85, w, Math.max(w * 1.15, 0.42))))
        fins.setMatrixAt(i, M.compose(A, Q, S.setScalar(i % 3 || i < 6 ? 0 : w * 0.8)))
        side.set(1, 0, 0).applyQuaternion(Q)
        for (const s of [0, 1]) dots.setMatrixAt(i * 2 + s, M.compose(P.copy(A).addScaledVector(side, (s ? 1 : -1) * w * 0.84), Q, S.setScalar(i % 4 || i < 8 ? 0 : 1)))
        if (i === 1) eyes.forEach((e, s) => e.position.copy(A).addScaledVector(side, (s ? 1 : -1) * w * 0.62).add(P.set(0, w * 0.5, 0)))
      }
      if (eel) eel.update(dt, run ? 1 : 0)
      else for (const m of [body, fins, dots]) m.instanceMatrix.needsUpdate = true
    },
  }
}
