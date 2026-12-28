import * as THREE from 'three'
import { uTime, rnd } from './kit'
import { fishGeometry } from './parts'
import { EDGE, floorAt } from './layout'

/** Everything that moves by itself: fish, jellyfish, bubbles, drifting specks,
 *  light shafts, and the thing in the trench. */
const SCHOOLS: [number, number, number, string, number][] = [
  [-13, 10, -9, '#f08a3c', 4], [9, 6, -30, '#e9c25a', 3.4], [-9, 8, -30, '#cfd9d2', 3.6], [3, 14, -16, '#cfd9d2', 6], [-4, 9, -54, '#f08a3c', 5],
  [-9, -4, -104, '#f08a3c', 4], [15, -2, -106, '#e9c25a', 4], [-24, -8, -132, '#cfd9d2', 5], [17, -26, -180, '#8fb7c9', 5], [-15, -22, -196, '#8fb7c9', 5], [-8, -42, -256, '#7fa6b4', 4],
]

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
    return { m, x, y, z, r, fish }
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
  const jn = Math.round(34 * density)
  const jellies = [...Array(jn)].map((_, i) => { const x = rnd(-26, 26), z = i % 3 ? rnd(-375, -285) : rnd(-280, -235); return { x, z, y: floorAt(x, z) + rnd(6, 20), s: rnd(0.6, 2), p: rnd(6.3) } })
  const jellyMeshes = [new THREE.LatheGeometry(bell, 24), ...strands].map((g) => {
    const m = new THREE.InstancedMesh(g, jellyMat, jn)
    m.frustumCulled = false
    group.add(m)
    return m
  })

  /* bubbles behind the propeller */
  const BN = 60
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshPhysicalMaterial({ color: '#e8fbf4', transparent: true, opacity: 0.45, roughness: 0.4 }), BN)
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
    fragmentShader: 'varying vec2 u; varying float o; uniform float uT; void main(){ float e=sin(u.x*3.1416); gl_FragColor=vec4(.75,1.,.85,.11*e*e*smoothstep(0.,.75,u.y)*(.65+.35*sin(uT*.6+o))); }',
  })
  const rays = [...Array(Math.round(34 * density))].map((_, i, all) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(rnd(1.2, 4), 36), rayMat)
    m.position.set(rnd(-28, 24), i / all.length < 0.7 ? 13 : 0, 6 - (i / all.length) * 135)
    m.rotation.z = -0.3
    group.add(m)
    return m
  })

  /* ZYREX: a very long eel, only ever half seen */
  const ZN = 90
  const body = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ color: '#16282c', roughness: 0.5 }), ZN)
  const fins = new THREE.InstancedMesh(new THREE.ConeGeometry(0.34, 1.7, 4).scale(0.25, 1, 1).translate(0, 1.4, 0), new THREE.MeshStandardMaterial({ color: '#2b1a1c', roughness: 0.6 }), ZN)
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff4a32' }), ZN * 2)
  const eyes = [0, 1].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), new THREE.MeshBasicMaterial({ color: '#ff3a22' })))
  for (const m of [body, fins, dots]) { m.frustumCulled = false; group.add(m) }
  group.add(...eyes)
  const head = new THREE.Vector3()
  /** Once scanned he runs for the deep: `trail` is where his head has been, so
   *  the body follows through the same water. */
  const STEP = 0.37
  let run: { curve: THREE.CatmullRomCurve3; length: number; at: number; t: number; gone: boolean } | null = null
  let trail: THREE.Vector3[] = [], loopAt = 0
  const path = (a: number, out: THREE.Vector3) => out.set(-6 + Math.cos(a) * 25, -66 + Math.sin(a * 2.3) * 4.5, -330 + Math.sin(a) * 23)
  const flee = () => {
    if (run) return
    const on = path(loopAt + 0.02, new THREE.Vector3()).sub(head).normalize()
    const pts = [head.clone(), head.clone().addScaledVector(on, 7), ...[[-1, -69, EDGE + 2], [3, -77, -374], [1, -84, -396], [0, -85, -420], [7, -84, -446], [-6, -86, -474], [0, -94, -530], [0, -104, -600]].map((p) => new THREE.Vector3(...(p as [number, number, number])))]
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
    curve.arcLengthDivisions = 600
    run = { curve, length: curve.getLength(), at: 0, t: 0, gone: false }
    trail = [...Array(ZN + 4)].map((_, i) => path(loopAt - i * 0.0155, new THREE.Vector3()))
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), L = new THREE.Matrix4(), side = new THREE.Vector3()

  return {
    group,
    zyrex: head,
    flee,
    fleeing: () => run !== null,
    calm: () => { run = null },
    update(t: number, dt: number, cam: THREE.Vector3, sub: THREE.Vector3, heading: number, speed: number, scared: boolean) {
      for (const s of schools) {
        s.m.visible = Math.abs(s.z - cam.z) < 75
        if (!s.m.visible) continue
        const a = t * 0.16 + s.x, cx = s.x + Math.cos(a) * s.r, cz = s.z + Math.sin(a) * s.r
        s.fish.forEach((f, i) => {
          P.set(cx + f.x, s.y + f.y + Math.sin(t + f.p) * 0.12, cz + f.z)
          // scatter away from the sub
          const dx = P.x - sub.x, dy = P.y - sub.y, dz = P.z - sub.z, d = Math.hypot(dx, dy, dz)
          if (d < 4.5) { const push = (4.5 - d) * 0.9 / Math.max(d, 0.1); P.x += dx * push; P.y += dy * push; P.z += dz * push }
          s.m.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(0, -a + Math.PI + Math.sin(t * 7 + f.p) * 0.16, 0)), S.setScalar(f.s)))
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
        bubbles.setMatrixAt(i, M.compose(P.set(b.x, b.y, b.z), Q.identity(), S.setScalar(b.age < b.life ? b.s * Math.min(1, b.age * 6, (b.life - b.age) * 4) : 0)))
      })
      bubbles.instanceMatrix.needsUpdate = true
      ;(specks.material.uniforms.uC.value as THREE.Vector3).copy(cam)
      for (const r of rays) { r.visible = Math.abs(r.position.z - cam.z) < 70; r.rotation.y = Math.atan2(cam.x - r.position.x, cam.z - r.position.z) }

      if (run) {
        // a burst to get clear, then just fast enough to stay out of reach:
        // hang back and he waits, come closer and he is off again
        run.t += dt
        const lead = sub.distanceTo(head), v = scared ? 46 : run.t < 1.5 ? 40 : lead < 26 ? 30 : lead < 38 ? 13 : 2.5
        run.at = Math.min(run.length, run.at + v * dt)
        run.curve.getPointAt(run.at / run.length, head)
        // a point every STEP metres, however far he moved this frame
        for (let n = 0; n < 12 && trail[0].distanceTo(head) >= STEP; n++) {
          trail.unshift(trail[0].clone().addScaledVector(A.copy(head).sub(trail[0]).normalize(), STEP))
          trail.pop()
        }
        if (run.at >= run.length) run.gone = true
        // given up on: back to circling the beacon
        if (sub.z > -300) run = null
      }
      const lurking = cam.z < -262 && !run?.gone
      for (const m of [body, fins, dots, ...eyes]) m.visible = lurking
      const a0 = (loopAt = t * 0.13)
      if (!run) path(a0, head)
      if (!lurking) return
      for (let i = 0; i < ZN; i++) {
        const a = a0 - i * 0.0155, u = i / ZN
        if (run) {
          A.copy(i ? trail[i] : head)
          B.copy(i ? trail[i - 1] : A.clone().add(run.curve.getTangentAt(Math.min(1, run.at / run.length))))
        } else { path(a, A); path(a + 0.02, B) }
        A.y += Math.sin(i * 0.22 - t * 2) * 0.5 * u
        const w = 1.25 * (i < 7 ? 0.62 + 0.38 * Math.sin((i / 7) * 1.57) : 1 - Math.pow(u, 1.8) * 0.93)
        L.lookAt(A, B, up); Q.setFromRotationMatrix(L)
        body.setMatrixAt(i, M.compose(A, Q, S.set(w * 0.85, w, w * 1.15)))
        fins.setMatrixAt(i, M.compose(A, Q, S.setScalar(i % 3 || i < 6 ? 0 : w * 0.8)))
        side.set(1, 0, 0).applyQuaternion(Q)
        for (const s of [0, 1]) dots.setMatrixAt(i * 2 + s, M.compose(P.copy(A).addScaledVector(side, (s ? 1 : -1) * w * 0.84), Q, S.setScalar(i % 4 || i < 8 ? 0 : 1)))
        if (i === 1) eyes.forEach((e, s) => e.position.copy(A).addScaledVector(side, (s ? 1 : -1) * w * 0.62).add(P.set(0, w * 0.5, 0)))
      }
      for (const m of [body, fins, dots]) m.instanceMatrix.needsUpdate = true
    },
  }
}
