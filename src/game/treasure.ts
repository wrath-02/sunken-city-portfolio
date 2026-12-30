import * as THREE from 'three'
import { treasure } from '../data/projects'
import { chest } from './galleon'
import { Kit, uTime } from './kit'
import { TREASURE } from './layout'
import { carve } from './parts'
import { sink, type Part, type Real } from './real'

/** The last chest. It lies under the sand until the logbook is full; then it breaks
 *  out, the lid goes back, and what is inside lights up the water. */
export interface Treasure {
  group: THREE.Group
  /** hangs with the lamps of the city, so that no light is ever added to the scene */
  lamp: THREE.PointLight
  /** `up` out of the sand and `lid`, 0 to 1; `glow` of the gold; `burst`: seconds since the sand broke, or -1 */
  pose(up: number, lid: number, glow: number, burst: number, shake: number): void
}

const DEEP = 5.2, WIDE = 6
const smooth = THREE.MathUtils.smoothstep

/** clouds of sand thrown up around the chest, and the air that was trapped under it */
function plume(n: number, bubbles: number) {
  const N = n + bubbles, seed = new Float32Array(N * 4), kind = new Float32Array(N)
  for (let i = 0; i < N * 4; i++) seed[i] = Math.random()
  for (let i = n; i < N; i++) kind[i] = 1
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
  g.setAttribute('aS', new THREE.BufferAttribute(seed, 4))
  g.setAttribute('aK', new THREE.BufferAttribute(kind, 1))
  const uB = { value: -1 }, uH = { value: 720 }
  const p = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uB, uH },
    vertexShader: `attribute vec4 aS; attribute float aK; uniform float uB,uH; varying float vA,vK,vS;
      void main(){ float a=aS.x*6.283, born=aK>.5? .2+aS.w*3.4 : aS.w*aS.w*3.6, life=aK>.5? 2.6+aS.y*1.6 : 2.8+aS.y*2.8, t=(uB-born)/life;
        vK=aK; vS=aS.z;
        // from the foot of the chest, all the way round it
        vec3 p=vec3(cos(a)*3.3,0.,sin(a)*1.9-1.3);
        if(aK>.5){ p.xz*=.5+aS.z*.5; p.y+=t*life*(1.5+aS.y*1.6); p.x+=sin(t*9.+aS.x*20.)*.16; }
        else { float o=1.-exp(-t*2.6); p.xz+=normalize(vec2(cos(a),sin(a)))*o*(1.2+aS.z*3.4); p.y+=o*(.5+aS.z*aS.y*3.4)-t*t*.7; }
        vA=t<0.||t>1.?0.:(aK>.5? smoothstep(0.,.08,t)*smoothstep(1.,.7,t) : smoothstep(0.,.1,t)*pow(1.-t,1.4));
        vec4 q=modelViewMatrix*vec4(p,1.);
        float size=aK>.5? .1+aS.z*.16 : (1.1+aS.z*1.5)*(1.+max(t,0.)*2.2);
        gl_PointSize=vA>0.? min(uH*.98*size/-q.z,480.) : 0.; gl_Position=projectionMatrix*q; }`,
    fragmentShader: `varying float vA,vK,vS; 
      void main(){ vec2 u=gl_PointCoord-.5; float d=length(u)*2.; if(d>1.||vA<=0.) discard;
        if(vK>.5){ float r=smoothstep(.62,.9,d)*smoothstep(1.,.92,d), s=smoothstep(.32,.0,length(u-vec2(-.17,-.17))); gl_FragColor=vec4(vec3(.72,.92,1.)*(r*.6+s*.8),(r*.55+s*.8+.05)*vA); return; }
        // lit from above, ragged at the rim
        float w=sin(u.x*9.+vS*40.)*sin(u.y*11.+vS*23.)*.22, a=smoothstep(1.,.05,d+w);
        gl_FragColor=vec4(mix(vec3(.13,.22,.26),vec3(.36,.48,.51),smoothstep(.35,-.45,u.y)),a*vA*.42); }`,
  }))
  p.frustumCulled = false
  p.renderOrder = 40
  return { p, uB, uH }
}

/** light standing in the water over the open chest */
function shaft() {
  const uG = { value: 0 }
  const m = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1, 7.5, 64, 1, true).translate(0, 3.75, 0).scale(2.1, 1, 0.95), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uG, uT: uTime },
    vertexShader: 'varying vec2 u; varying float f; void main(){ u=uv; vec4 q=modelViewMatrix*vec4(position,1.); f=abs(dot(normalize(normalMatrix*normal),normalize(q.xyz))); gl_Position=projectionMatrix*q; }',
    fragmentShader: `varying vec2 u; varying float f; uniform float uG,uT;
      void main(){ float a=u.x*6.283, ray=.55+.25*sin(a*7.+uT*.35)+.2*sin(a*13.-uT*.5+1.);
        gl_FragColor=vec4(vec3(1.,.72,.34)*uG*.95*ray*pow(f,2.8)*pow(1.-u.y,1.7)*smoothstep(0.,.06,u.y),1.); }`,
  }))
  m.renderOrder = 41
  return { m, uG }
}

export function buildTreasure(real: Real | null, lite: boolean): Treasure {
  const [x, y, z] = TREASURE.at, group = new THREE.Group(), box = new THREE.Group(), lid = new THREE.Group(), base = y - 1.5
  group.position.set(x, base, z)
  group.rotation.y = TREASURE.face
  group.add(box)
  const rnd = (a: number, b: number) => a + Math.random() * (b - a)
  const gold = new THREE.MeshStandardMaterial({ color: '#f1b541', metalness: 0.9, roughness: 0.28, envMap: real?.env ?? null, envMapIntensity: 2.2, emissive: '#6b3d08', emissiveIntensity: 0.5 })

  const k = new Kit()
  if (real) {
    const isLid = (p: Part) => /lid/.test(p.name), top = new THREE.Box3(), body = new THREE.Box3()
    for (const p of real.lib.chest) { p.geo.computeBoundingBox(); (isLid(p) ? top : body).union(p.geo.boundingBox!) }
    // scaled and set down the way the other chests are: front face at z = 0
    const model = new THREE.Group()
    model.scale.setScalar(WIDE)
    model.position.set(0, -0.12, -body.max.z * WIDE + 0.02)
    lid.position.set(0, top.min.y, top.min.z)
    for (const p of real.lib.chest) {
      const m = new THREE.InstancedMesh(p.geo, sink(p.mat, { silt: isLid(p) ? 0.35 : 0.3, algae: 0.25 }, real.env), 1)
      m.setMatrixAt(0, isLid(p) ? new THREE.Matrix4().makeTranslation(0, -top.min.y, -top.min.z) : new THREE.Matrix4())
      m.castShadow = m.receiveShadow = true
      m.computeBoundingSphere()
      ;(isLid(p) ? lid : model).add(m)
    }
    model.add(lid)
    const n = lite ? 260 : 620, coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.021, 0.021, 0.0055, 16), gold, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1)
    for (let i = 0; i < n; i++) {
      const cx = rnd(-0.43, 0.43), cz = rnd(-0.2, 0.2)
      coins.setMatrixAt(i, M.compose(new THREE.Vector3(cx, top.min.y - 0.04 + 0.095 * (1 - (cx / 0.46) ** 2) * (1 - (cz / 0.24) ** 2) + rnd(-0.012, 0.006), cz), Q.setFromEuler(E.set(rnd(-0.6, 0.6), rnd(0, 6), rnd(-0.6, 0.6))), one))
    }
    coins.castShadow = true
    coins.computeBoundingSphere()
    model.add(coins)
    box.add(model)
  } else chest(k, WIDE, 0.95)
  k.box(4.9, 1.42, 0.08, '#a67a38', 0, 0.94, 0.09, 'metal', 0.03)
  k.panel(4.7, 1.24, carve(4.7, 1.24, treasure.title, treasure.stack.slice(0, 3).join('  ·  ').toUpperCase(), '#d9ae62', '#1d1207', 210), 0, 0.94, 0.14, { glow: 0.3 })
  box.add(k.build())

  const sand = plume(lite ? 90 : 190, lite ? 30 : 70), light = shaft()
  light.m.position.set(0, 1.9, -1.35)
  box.add(light.m)
  group.add(sand.p)
  const lamp = new THREE.PointLight('#ffb95a', 0, 17, 1.3)
  lamp.position.set(x + Math.sin(TREASURE.face) * -0.4, base + 3.6, z + Math.cos(TREASURE.face) * -0.4)

  return {
    group, lamp,
    pose(up, open, glow, burst, shake) {
      const t = uTime.value, w = shake * (1 - up)
      box.position.set(Math.sin(t * 41) * 0.05 * shake, -DEEP * (1 - up), Math.sin(t * 37) * 0.04 * shake)
      // it works itself free: first one side, then the other
      box.rotation.set(0.1 * (1 - up), 0, 0.03 + Math.sin(up * 9) * 0.16 * (1 - up) + Math.sin(t * 29) * 0.012 * w)
      box.visible = up > 0
      lid.rotation.x = -1.02 * open
      gold.emissiveIntensity = 0.5 + 1.5 * glow
      light.uG.value = glow * (0.92 + 0.08 * Math.sin(t * 1.7))
      light.m.visible = glow > 0.01
      lamp.intensity = 32 * glow * (0.95 + 0.05 * Math.sin(t * 2.3)) * smooth(up, 0.5, 1)
      sand.uB.value = burst
      sand.p.visible = burst >= 0 && burst < 10
      if (sand.p.visible) sand.uH.value = innerHeight * Math.min(devicePixelRatio, 2)
    },
  }
}
