import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { uTime, underwaterMaterial, type Spot } from './kit'
import { NOISE, blotch, flat, loadSurfaces } from './surface'
import { picture, type Warm } from './warm'
import { Thicket, gardener, sow } from './reef'
import { gatekeeper, relics, type Get } from './relics'
import { FURNITURE } from './room'
import { DISCOVERIES, floorAt } from './layout'
import type { Solid } from './world'

/** Scanned and sculpted models by real artists and museums (see public/models/CREDITS.md),
 *  loaded in the background once the city itself is up. */

/* ------------------------------------------------------------ materials --- */
interface Wear {
  /** sand that has settled on top, 0..1 */
  silt?: number
  /** green growth, 0..1 */
  algae?: number
  /** colours are stored per point, packed as square roots */
  scan?: boolean
  /** faint living lights towards the tips, in the tint given to each one */
  glow?: boolean
  /** a fish body: swims by bending; the number is how fast */
  swim?: number
  /** a turtle: rows with its flippers */
  row?: boolean
  /** house plants: seen from both sides */
  leaf?: boolean
  /** a stand of kelp */
  kelp?: boolean
  /** sails tear by the whole cloth, not along the break */
  cloth?: boolean
  /** which half of the broken ship: -1 aft, 1 fore */
  half?: number
}
/** put a model under water: caustics, silt, growth, and whatever makes it move */
export function sink(src: THREE.Material, w: Wear, env: THREE.Texture) {
  const from = src as THREE.MeshStandardMaterial
  const m = new THREE.MeshStandardMaterial({
    map: from.map, normalMap: from.normalMap, roughnessMap: from.roughnessMap, metalnessMap: from.metalnessMap, color: from.color,
    roughness: from.roughness, metalness: from.metalness, vertexColors: !!w.scan, envMap: env, envMapIntensity: 0.7,
    side: w.half || w.swim || w.kelp || w.leaf ? THREE.DoubleSide : THREE.FrontSide, alphaTest: from.alphaTest || (w.swim ? 0.4 : 0),
  })
  if (from.map) from.map.anisotropy = 8
  underwaterMaterial(m)
  const wet = m.onBeforeCompile
  // amounts travel as numbers, so that a hundred different things can share a handful of programs
  const uWear = { value: new THREE.Vector4(w.silt ?? 0, w.algae ?? 0, w.swim ?? 0, w.half ?? 0) }, bare = w.swim || w.kelp || w.row
  m.onBeforeCompile = (s, r) => {
    wet.call(m, s, r)
    s.uniforms.uN = blotch()
    s.uniforms.uWear = uWear
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 oP; uniform vec4 uWear;').replace('#include <begin_vertex>', `#include <begin_vertex>
      oP=position;
      ${w.swim ? `{ float ph=float(gl_InstanceID)*1.713, back=smoothstep(-.42,.5,position.z);
        transformed.x+=sin(uT*uWear.z*(1.+.25*sin(ph*3.1))-position.z*5.+ph)*back*back*.13; }` : ''}
      ${w.kelp ? `{ float H=length(vec3(instanceMatrix[1])), k=position.y*position.y; vec3 o=instanceMatrix[3].xyz;
        transformed.x+=(sin(uT*.8+o.x*.3+o.z*.2-position.y*2.6)*.24+.16)*k*H*.55; transformed.z+=cos(uT*.6+o.z*.4-position.y*2.2+position.x*3.)*.16*k*H*.55; }` : ''}
      ${w.row ? `{ float out_=max(0.,abs(position.x)-.17), b=sin(uT*1.5-out_*3.2), fore=smoothstep(-.12,.2,-position.z);
        transformed.y+=b*out_*mix(.35,1.25,fore); transformed.z+=cos(uT*1.5)*out_*.55*fore; }` : ''}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 oP; uniform sampler2D uN; uniform vec4 uWear;${NOISE}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${w.half ? `{ float row=floor(oP.y/.27), sd=step(0.,oP.z), j=h3(vec3(row,sd*7.,3.));
          float at=${BREAK.toFixed(1)}+(j-.5)*2.6+(texture2D(uN,oP.xy*.09).g-.5)*.35;
          ${w.cloth ? 'if((oP.x-6.8)*uWear.w<0.) discard;' : 'if((oP.x-at)*uWear.w<0.) discard;'}
          if(uWear.w>0.){ if(oP.x<6.8&&oP.y>5.6||oP.y>13.+j) discard; }
          else { // a hole punched low in her side, planks broken at different lengths
          if(length(vec2((oP.x+4.6)/3.1+(j-.5)*.55,(oP.y-1.1)/1.5))<1.&&oP.z>1.&&oP.y<3.2) discard;
          if(oP.y>17.5+j*1.2+(texture2D(uN,oP.xz*.05).g-.5)&&oP.x>-6.) discard; } }` : ''}`)
      .replace('#include <color_fragment>', w.kelp ? `#include <color_fragment>
        diffuseColor.rgb*=mix(.35,1.25,oP.y)*(.82+.3*texture2D(uN,oP.xy*.6).g);` : w.glow ? 'vec3 vGlow=vColor; diffuseColor.rgb*=mix(vec3(.5),vColor,.35)*.6;' : w.scan ? '#ifdef USE_COLOR\ndiffuseColor.rgb*=vColor*vColor;\n#endif' : '#include <color_fragment>')
      .replace('#include <opaque_fragment>', w.glow ? `{ vec2 q=oP.xz*7.+oP.y*vec2(5.,6.); float dots=smoothstep(.66,.8,texture2D(uN,q*.13).b*.6+texture2D(uN,q*.31).b*.4), up=smoothstep(.25,.95,oP.y);
          outgoingLight+=vGlow*(dots*.85+.05)*up*(.7+.3*sin(uT*.9+wP.x*.7+wP.z*.5)); }
          #include <opaque_fragment>` : '#include <opaque_fragment>')
      .replace('#include <opaque_fragment>', w.swim ? 'outgoingLight=min(outgoingLight,diffuseColor.rgb*1.5+.04);\n#include <opaque_fragment>' : '#include <opaque_fragment>')
      .replace('#include <normal_fragment_maps>', bare ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
        { vec3 up=inverseTransformDirection(normal,viewMatrix), q=texture2D(uN,wP.xz*.056+wP.y*vec2(.041,.05)).rgb; float a=q.r, b=q.g, c=q.b;
          float g=smoothstep(.38,.78,a*.6+b*.4)*uWear.y;
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.5,.78,.5)+vec3(.012,.03,.016)*c,g);
          float d=smoothstep(.42,.95,up.y+(b-.5)*.7+(c-.5)*.35)*uWear.x;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.33,.27)*(.75+c*.4),d); }`)
  }
  m.customProgramCacheKey = () => 'real' + [w.half ? 'half' : '', w.cloth, w.scan, w.glow, w.swim ? 'swim' : '', w.row, w.kelp].join()
  return m
}

/** the pictures of the seabed, as they arrive */
export const ground: Promise<THREE.Texture | null>[] = []
/** Real sand, rubble and cliff over the whole seabed, laid by world position so nothing stretches. */
export function seabedMaterial(lite: boolean) {
  const dir = lite ? '/models/lite/' : '/models/'
  const tex = (n: string) => {
    const u = { value: flat() as THREE.Texture }
    ground.push(picture(`${dir}${n}.webp`).then((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (n.endsWith('d')) t.colorSpace = THREE.SRGBColorSpace; return (u.value = t) }).catch(() => null))
    return u
  }
  const maps = { sD: tex('sand-d'), sN: tex('sand-n'), rD: tex('rubble-d'), rN: tex('rubble-n'), cD: tex('cliff-d'), cN: tex('cliff-n') }
  const m = underwaterMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })), wet = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    wet.call(m, s, r)
    Object.assign(s.uniforms, maps, { uN: blotch() })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 gN;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngN=normal;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 gN; uniform sampler2D sD,sN,rD,rN,cD,cN,uN; float gSt,gRb;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 n=normalize(gN); float a=texture2D(uN,wP.xz*.0044).r, b=texture2D(uN,wP.xz*.0375).r;
          gSt=smoothstep(.86,.62,n.y+(b-.5)*.22); gRb=smoothstep(.56,.8,a*.7+b*.3)*.85;
          vec3 sa=texture2D(sD,wP.xz*.085).rgb/vec3(.28,.235,.2)*mix(vec3(1.),texture2D(sD,wP.zx*.019).rgb/vec3(.28,.235,.2),.5);
          vec3 ru=texture2D(rD,wP.xz*.13).rgb/vec3(.4,.27,.156); ru=pow(ru,vec3(.8))*.72;
          vec3 w=abs(n); vec3 cl=mix(texture2D(cD,wP.zy*.075).rgb,texture2D(cD,wP.xy*.075).rgb,smoothstep(.35,.65,w.z/(w.x+w.z+.001)))/vec3(.33,.21,.105);
          vec3 t=mix(mix(sa,ru*.92,gRb),cl*.85,gSt);
          diffuseColor.rgb*=mix(vec3(dot(t,vec3(.3,.6,.1))),t,.75)*mix(vec3(.8,.82,.74),vec3(.78,.84,.8),gSt); }`)
      .replace('#include <normal_fragment_maps>', `{ vec3 n=normalize(gN); vec2 a=mix(texture2D(sN,wP.xz*.085).xy,texture2D(rN,wP.xz*.13).xy,gRb)*2.-1.;
          vec3 k=n+vec3(a.x,0.,a.y)*1.15*(1.-gSt);
          vec2 zy=texture2D(cN,wP.zy*.075).xy*2.-1., xy=texture2D(cN,wP.xy*.075).xy*2.-1.; float f=smoothstep(.35,.65,abs(n.z)/(abs(n.x)+abs(n.z)+.001));
          k+=mix(vec3(0.,zy.y,zy.x),vec3(xy.x,xy.y,0.),f)*1.2*gSt;
          normal=normalize((viewMatrix*vec4(normalize(k),0.)).xyz); }`)
  }
  m.customProgramCacheKey = () => 'seabed'
  return m
}

/* ------------------------------------------------------------- the ship --- */
/** where her back broke, along the hull */
const BREAK = 3.4
const SHIP = { x: 11, y: -15.2, z: -128, yaw: 0.5, size: 1.3 }
const pose = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1))
const root = pose(SHIP.x, SHIP.y, SHIP.z, 0, SHIP.yaw, 0).scale(new THREE.Vector3(SHIP.size, SHIP.size, SHIP.size))
/** the after half sits nearly upright; the bow has rolled over and slid away */
const HALF = { aft: root.clone().multiply(pose(0, 0, 0, 0.2, 0, -0.04)), fore: root.clone().multiply(pose(5.2, -0.9, -2.2, -0.36, -0.34, 0.1)) }

export function shipSolids(solids: Solid[]) {
  const put = (m: THREE.Matrix4, x: number, r: number, top: number) => { const p = new THREE.Vector3(x, 0, 0).applyMatrix4(m); solids.push({ x: p.x, z: p.z, hx: r, hz: r, top: SHIP.y + top * SHIP.size }) }
  for (let x = -8.8; x <= 1; x += 3.2) put(HALF.aft, x, 4.6, x < -8 ? 9.5 : x < -4 ? 7.6 : 5.4)
  for (let x = 6; x <= 15; x += 3.2) put(HALF.fore, x, x > 12 ? 2.4 : 4.4, 6.6)
  for (const [m, x, h] of [[HALF.aft, -10, 16], [HALF.aft, -2.2, 17], [HALF.fore, 8.6, 13]] as const) for (let y = 7; y < h; y += 3) { const p = new THREE.Vector3(x, y, 0).applyMatrix4(m); solids.push({ x: p.x, z: p.z, hx: 0.6, hz: 0.6, top: p.y + 2.2, low: p.y - 2.2 }) }
}

/** a clump of kelp, one unit tall: long ribbons with ruffled edges, from roots a little apart */
function blades(many = 13, SEG = 12) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []
  for (let b = 0; b < many; b++) {
    const a = b * 2.4, tall = 0.42 + 0.58 * Math.abs(Math.sin(b * 1.9 + 1)), lean = 0.1 + 0.3 * Math.abs(Math.sin(b * 3.1)), wide = 0.034 + 0.016 * Math.sin(b * 5), first = pos.length / 3
    const cx = Math.cos(a), cz = Math.sin(a), root = 0.03 + 0.2 * Math.sqrt(b / many)
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG, w = wide * Math.sin(Math.min(1, t * 3.2 + 0.12) * 1.57) * Math.pow(1 - t, 0.45) + 0.003, out = root + lean * t * t, twist = a + Math.sin(t * 5 + b) * 0.9
      for (const s of [-1, 0, 1]) {
        const ruffle = s ? Math.sin(t * 34 + b * 2 + s) * 0.016 * (1 - t) * Math.min(1, t * 4) : 0, tx = -Math.sin(twist), tz = Math.cos(twist)
        pos.push(cx * (out + ruffle) + tx * w * s, t * tall, cz * (out + ruffle) + tz * w * s)
        const n = new THREE.Vector3(Math.cos(twist) + tx * s * 0.5 + ruffle * 14, 0.35, Math.sin(twist) + tz * s * 0.5).normalize()
        nor.push(n.x, n.y, n.z); uv.push(s * 0.5 + 0.5, t)
      }
      if (i < SEG) for (const q of [0, 1]) { const o = first + i * 3 + q; idx.push(o, o + 1, o + 4, o, o + 4, o + 3) }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

/** The submarine has been down here for years: chipped enamel, rust under the seams, and water to reflect. */
export async function weather(sub: THREE.Object3D, env: THREE.Texture, warm: Warm) {
  const fitting = new THREE.Group(), change: [THREE.Mesh, THREE.Material][] = []
  sub.traverse((o) => {
    const mesh = o as THREE.Mesh, old = mesh.material as THREE.MeshPhysicalMaterial
    if (!mesh.isMesh || !old.isMeshStandardMaterial || old.emissiveIntensity > 1 || mesh.name === 'glass') return
    const m = old.clone() as THREE.MeshPhysicalMaterial
    m.envMap = env
    m.envMapIntensity = old.isMeshPhysicalMaterial ? 0.28 : 0.5
    if (old.isMeshPhysicalMaterial) { m.clearcoat = 0.45; m.clearcoatRoughness = 0.34 }
    underwaterMaterial(m)
    const wet = m.onBeforeCompile, paint = old.isMeshPhysicalMaterial
    m.onBeforeCompile = (s, r) => {
      wet.call(m, s, r)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 oP;').replace('#include <begin_vertex>', '#include <begin_vertex>\noP=position;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 oP;${NOISE}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          { float a=vn(oP*2.3), b=vn(oP*9.), c=vn(oP*38.), run=vn(vec3(oP.x*11.,oP.y*1.1,oP.z*11.));
            ${paint ? `float seam=min(min(abs(oP.z+.95),abs(oP.z-.55)),abs(oP.z-1.32));
            float rust=smoothstep(.62,.9,run*.62+a*.3+.2*smoothstep(.3,.0,seam))*smoothstep(1.3,-.3,oP.y);
            float chip=smoothstep(.745,.765,a*.3+b*.42+c*.28+.1*smoothstep(.14,.0,seam));
            diffuseColor.rgb*=mix(1.,.72,smoothstep(.35,.8,a)*.6+.4*smoothstep(-.1,-1.1,oP.y));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.075,.025),rust*.62);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.075,.075),chip*.85);
            roughnessFactor=mix(roughnessFactor+a*.16,.85,max(rust*.8,chip));` : 'diffuseColor.rgb*=.7+.45*b; roughnessFactor=clamp(roughnessFactor+(a-.5)*.4,.15,1.);'} }`)
    }
    m.customProgramCacheKey = () => `worn${paint}`
    change.push([mesh, m])
    const trial = mesh.clone(false)
    trial.material = m
    fitting.add(trial)
  })
  await warm(fitting)
  for (const [mesh, m] of change) mesh.material = m
}

/* ------------------------------------------------------------- the rest --- */
export interface Part { geo: THREE.BufferGeometry; mat: THREE.Material; name: string }
type Set3 = [number, number, number]
const CORALS: [string, number, number][] = [ // model, how big next to the others, how upright it must stay
  ['cauli', 1.3, 1], ['plate', 2.1, 1], ['table', 1.7, 1], ['finger', 1.2, 1], ['fan', 1.7, 1], ['horn', 1.9, 1], ['elk', 2, 1], ['brain', 1.5, 0.6], ['lace', 1.7, 1], ['bush', 1.5, 1],
]
/** living colours for museum corals, which have bleached to bone */
const LIVING = ['#d8955a', '#a883c4', '#dd8791', '#b0b568', '#e2a062', '#cdbf9a', '#8fa9cf', '#c77f6a']

export interface Real { parts: Get; group: THREE.Group; fish: Fish; env: THREE.Texture; lib: Record<string, Part[]>; update(t: number, dt: number, cam: THREE.Vector3, sub: THREE.Vector3): void }
export type Fish = Record<'tang' | 'angel' | 'snapper' | 'clown' | 'sardine' | 'tuna', { geo: THREE.BufferGeometry; mat: THREE.Material }>

/** Start on the downloads while the city is still being built. The loaders find them in the browser's cache. */
export function fetchAhead(lite: boolean) {
  const dir = lite ? '/models/lite/' : '/models/'
  const glb = ['tang', 'angel', 'snapper', 'clown', 'sardine', 'tuna', 'stone', 'far', 'slate', ...CORALS.map((c) => c[0]), 'cliffA', 'capital', 'poseidon', 'ship', 'chest', 'cannon', 'barrel', 'crate', 'lantern', 'conch', 'clam', 'star', 'log', 'reef', 'reefB', 'sprig', 'sponge', 'turtle', 'sharkA', 'colossus', 'lion', 'frieze', 'amphora', 'seafan', 'brittle', 'mega', 'tooth', 'toothlow', 'eel', 'bones', 'crab', 'isopod', 'ray', ...FURNITURE]
  const queue = [...['marble', 'patina', 'crust', 'enamel', 'floor-d', 'floor-n', 'rug-n'].map((n) => n + '.webp'), ...glb.map((n) => n + '.glb'), 'hide.webp', 'rust.webp']
  const next = async (): Promise<void> => {
    const n = queue.shift()
    if (!n) return
    await fetch(dir + n).then((r) => r.blob()).catch(() => {})
    return next()
  }
  for (let i = 0; i < 5; i++) void next()
}

export async function loadReal(renderer: THREE.WebGLRenderer, warm: Warm, scene: THREE.Scene, cam: THREE.Camera, spots: Spot[], wild: Spot[], solids: Solid[], lite: boolean, alive: () => boolean, env: THREE.Texture, onFish: (f: Fish) => void, onReef: (tend: (cam: THREE.Camera) => void) => void): Promise<Real | null> {
  const loader = new GLTFLoader().setPath(lite ? '/models/lite/' : '/models/').setMeshoptDecoder(MeshoptDecoder)
  let seed = 4711
  const rnd = (a: number, b: number) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a) }
  const pick = <T,>(l: T[]) => l[Math.floor(rnd(0, l.length))]
  const breathe = () => new Promise((r) => setTimeout(r, 12))

  /** models arrive packed into small integers; unpack them where they stand */
  const parts = async (name: string): Promise<Part[]> => {
    const g = await loader.loadAsync(name + '.glb'), out: Part[] = []
    g.scene.updateMatrixWorld(true)
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const geo = new THREE.BufferGeometry()
      for (const k of ['position', 'normal', 'uv', 'color']) {
        const a = m.geometry.getAttribute(k)
        if (!a) continue
        const v = new Float32Array(a.count * (k === 'uv' ? 2 : 3))
        for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize && c < 3; c++) v[i * (k === 'uv' ? 2 : 3) + c] = a.getComponent(i, c)
        geo.setAttribute(k, new THREE.BufferAttribute(v, k === 'uv' ? 2 : 3))
      }
      geo.setIndex(m.geometry.index)
      geo.applyMatrix4(m.matrixWorld)
      out.push({ geo, mat: m.material as THREE.Material, name: m.name || o.parent?.name || '' })
    })
    return out
  }

  const group = new THREE.Group()
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color()
  const at = (p: Set3, ry: number, s: number | Set3, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s))
  const place = (list: Part[], wear: Wear, where: THREE.Matrix4[], tint?: THREE.Color[]) => {
    if (!where.length) return
    for (const p of list) {
      const m = new THREE.InstancedMesh(p.geo, sink(p.mat, wear, env), where.length)
      where.forEach((w, i) => { m.setMatrixAt(i, w); if (tint) m.setColorAt(i, tint[i]) })
      m.castShadow = !wear.kelp && !wear.scan
      m.receiveShadow = true
      m.computeBoundingSphere()
      group.add(m)
    }
  }
  const bed = (x: number, z: number, up = 0): Set3 => [x, floorAt(x, z) + up, z]

  /* fish first: they are all over the city, and small */
  const names = ['tang', 'angel', 'snapper', 'clown', 'sardine', 'tuna'] as const
  const speed = { tang: 6, angel: 5, snapper: 5, clown: 8, sardine: 9, tuna: 6 }
  const fish = Object.fromEntries(await Promise.all(names.map(async (n) => {
    const [a] = await parts(n) // nose to -z, the way the schools face
    return [n, { geo: a.geo.rotateY(Math.PI), mat: sink(a.mat, { swim: speed[n] }, env) }]
  }))) as Fish
  if (!alive()) return null
  onFish(fish)

  /* then what grows and lies about all over the city, starting at the gate */
  const lib: Record<string, Part[]> = {}
  const fetchAll = (names: string[]) => { const queue = [...names]; return Promise.all([0, 1, 2, 3].map(async () => { for (let n = queue.shift(); n; n = queue.shift()) { lib[n] = await parts(n); await breathe() } })) }
  await Promise.all([loadSurfaces(renderer, lite), fetchAll(['stone', 'far', 'slate', ...CORALS.map((c) => c[0]), 'cliffA', 'capital'])])
  if (!alive()) return null
  const reef = new THREE.Group(), thickets: Thicket[] = []
  const thicket = (name: string, wear: Wear, shadow = false, reach = 100, detail?: number) => {
    const look = lib[name].map((p) => ({ geo: p.geo, mat: sink(p.mat, wear, env) }))
    const t = new Thicket(look, lib.far.filter((p) => new RegExp(`^${name}(_\\d+)?$`).test(p.name)).map((p, i) => ({ geo: p.geo, mat: look[Math.min(i, look.length - 1)].mat })), shadow, reach, lite ? 13 : detail)
    thickets.push(t); reef.add(t.group)
    return t
  }
  const stony = Object.fromEntries((['stone', 'slate', 'cliffA'] as const).map((n) => [n, thicket(n, { silt: 0.65, algae: 0.85 }, true, 130, 30)])) as Record<'stone' | 'slate' | 'cliffA', Thicket>
  const corals = CORALS.map(([n]) => thicket(n, { silt: 0.12, algae: 0.12 }))
  const LIT = ['elk', 'horn', 'lace', 'bush', 'finger'], lit = LIT.map((n) => thicket(n, { glow: true, algae: 0.3 }, false, 70))
  const capitals = thicket('capital', { silt: 0.5, algae: 0.8 }, true, 90)
  const kelpMat = sink(new THREE.MeshStandardMaterial({ roughness: 0.55 }), { kelp: true }, env)
  const kelps = new Thicket([{ geo: blades(), mat: kelpMat }], [{ geo: blades(9, 6), mat: kelpMat }], false, 85)
  thickets.push(kelps); reef.add(kelps.group)
  const GREY = ['#9aa39f', '#8b9691', '#a7a898'], KELP = ['#a3ad4c', '#b3a552', '#7f9c4e', '#bd9d50']

  const sprout = (p: Set3, s: number, n: THREE.Vector3, rnd: (a: number, b: number) => number) => {
    const pick = <T,>(l: T[]) => l[Math.floor(rnd(0, l.length))]
    const i = Math.floor(rnd(0, CORALS.length)), [name, k, up] = CORALS[i]
    // corals reach for the light even when they grow out of a wall
    const dir = n.clone().lerp(new THREE.Vector3(0, 1, 0), 0.45 * up).normalize()
    Q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir).multiply(new THREE.Quaternion().setFromEuler(E.set(rnd(-0.12, 0.12), rnd(0, 6.3), rnd(-0.12, 0.12))))
    corals[i].add(new THREE.Matrix4().compose(new THREE.Vector3(...p).addScaledVector(dir, -0.07 * s * k), Q, new THREE.Vector3().setScalar(s * k)),
      name === 'cauli' || name === 'lace' ? C.set('#ffffff').multiplyScalar(rnd(0.8, 1.05)).clone() : C.set(pick(LIVING)).multiplyScalar(rnd(1, 1.35)).clone())
  }
  {
    let own = 60217
    const chance = (a: number, b: number) => { own = (own * 16807) % 2147483647; return a + (own / 2147483647) * (b - a) }, one = <T,>(l: T[]) => l[Math.floor(chance(0, l.length))]
    const UP = new THREE.Vector3(0, 1, 0)
    sow(wild, {
      stone: (n, m) => stony[n].add(m, C.set(one(GREY)).clone()),
      weed: (m, deep) => kelps.add(m, C.set(one(KELP)).multiplyScalar(deep ? 0.6 : 1).clone()),
      capital: (m) => capitals.add(m, new THREE.Color(1.75, 1.72, 1.6)),
      coral: (p, s, glow) => {
        if (!glow) return sprout(p, s, UP, chance)
        const i = Math.floor(chance(0, LIT.length)), k = CORALS.find((c) => c[0] === LIT[i])![1]
        lit[i].add(at([p[0], p[1] - 0.06 * s, p[2]], chance(0, 6.3), s * k * 0.8, chance(-0.15, 0.15), chance(-0.15, 0.15)), C.set(glow).multiplyScalar(0.8).clone())
      },
    }, chance)
  }
  for (const t of thickets) t.seal()
  const tend = gardener(thickets)
  tend(cam, true)
  const god = await gatekeeper(parts, env)
  reef.add(god)
  await warm(reef)
  if (!alive()) return null
  scene.add(reef)
  onReef(tend)

  const [shark] = await Promise.all([
    loader.loadAsync('sharkA.glb'),
    fetchAll(['ship', 'chest', 'cannon', 'barrel', 'crate', 'lantern', 'conch', 'clam', 'star', 'log', 'reef', 'reefB', 'sprig', 'sponge', 'turtle']),
  ])
  if (!alive()) return null

  /* ---- the ship, broken in two ---- */
  const hull = lib.ship.find((p) => /hull/.test(p.name + p.mat.name)) ?? lib.ship[0]
  for (const [half, m] of [[-1, HALF.aft], [1, HALF.fore]] as const) for (const p of lib.ship) {
    const cloth = /sail/.test(p.name + p.mat.name)
    const mesh = new THREE.Mesh(p.geo, sink(p.mat, { half, cloth, silt: cloth ? 0.25 : 0.75, algae: cloth ? 0.8 : 0.9 }, env))
    mesh.applyMatrix4(m)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  await breathe()

  const grow = (p: Set3, s: number, n = new THREE.Vector3(0, 1, 0)) => sprout(p, s, n, rnd)

  /* what has taken hold of her: found by looking at the hull from outside and above */
  const ray = new THREE.Raycaster(), stars: THREE.Matrix4[] = []
  const probe = new THREE.Mesh(hull.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
  for (let i = 0; i < (lite ? 34 : 88); i++) {
    const aft = rnd(0, 1) < 0.62, x = aft ? rnd(-13.2, 1) : rnd(6, 14), side = rnd(0, 1) < 0.7 ? 1 : -1, top = i % 4 === 0
    ray.set(top ? P.set(x, 14, rnd(-3, 3)) : P.set(x, rnd(-0.2, 4.6), side * 9), top ? S.set(0, -1, 0) : S.set(0, 0, -side))
    const hit = ray.intersectObject(probe, false)[0]
    if (!hit?.face) continue
    const h = hit.point, n = hit.face.normal.clone()
    if (n.dot(ray.ray.direction) > 0) n.negate()
    if (aft && !top && side > 0 && Math.hypot((h.x + 4.6) / 3.9, (h.y - 1.1) / 2.2) < 1) continue
    const m = aft ? HALF.aft : HALF.fore
    h.applyMatrix4(m); n.transformDirection(m)
    if (h.y < floorAt(h.x, h.z) + 0.1) continue
    if (i % 7 === 3) stars.push(new THREE.Matrix4().compose(h, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), new THREE.Vector3().setScalar(rnd(0.5, 0.9))))
    else grow([h.x, h.y, h.z], rnd(0.45, 1.05), n)
    if (i % 3 === 2) await breathe()
  }

  /* ---- chests ---- */
  const chests = DISCOVERIES.filter((d) => d.kind === 'project' && !d.hidden), lidPart = lib.chest.filter((p) => /lid/.test(p.name)), bodyPart = lib.chest.filter((p) => !/lid/.test(p.name))
  const W = 6, OPEN = [0.62, 0, 0.5, 0], LEAN = [0.05, -0.04, 0.03, -0.05]
  const box = new THREE.Box3(), bodyBox = new THREE.Box3()
  for (const p of lidPart) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox!) }
  for (const p of bodyPart) { p.geo.computeBoundingBox(); bodyBox.union(p.geo.boundingBox!) }
  const stand = chests.map((d, i) => at([d.at[0], d.at[1] - 1.5, d.at[2]], d.face, 1).multiply(at([0, 0, 0], 0, 1, 0, LEAN[i % 4])).multiply(at([0, -0.12, -bodyBox.max.z * W + 0.02], 0, W)))
  place(bodyPart, { silt: 0.35, algae: 0.4 }, stand)
  place(lidPart, { silt: 0.6, algae: 0.5 }, stand.map((m, i) => m.clone().multiply(at([0, box.min.y, box.min.z], 0, 1, -OPEN[i % 4])).multiply(at([0, -box.min.y, -box.min.z], 0, 1))))
  // gold in the open ones
  const gold = new THREE.MeshStandardMaterial({ color: '#f1b541', metalness: 0.9, roughness: 0.28, envMap: env, envMapIntensity: 2.2, emissive: '#5a3408', emissiveIntensity: 0.5 })
  const open = stand.filter((_, i) => OPEN[i % 4] > 0), heap = lite ? 160 : 420, coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.021, 0.021, 0.0055, 16), gold, open.length * heap)
  open.forEach((m, c) => {
    for (let i = 0; i < heap; i++) {
      const x = rnd(-0.43, 0.43), z = rnd(-0.2, 0.2), y = box.min.y - 0.045 + 0.075 * (1 - (x / 0.46) ** 2) * (1 - (z / 0.24) ** 2) + rnd(-0.012, 0.006)
      coins.setMatrixAt(c * heap + i, M.multiplyMatrices(m, at([x, y, z], rnd(0, 6), 1, rnd(-0.6, 0.6), rnd(-0.6, 0.6))))
    }
  })
  coins.castShadow = true
  group.add(coins)

  /* ---- what spilled out of her ---- */
  place(lib.cannon, { silt: 0.6, algae: 0.6 }, [at(bed(17.4, -109.5, -0.25), 0.9, 4.2, 0, 0.12), at(bed(-13.6, -111.5, -0.3), 2.3, 4.2, 0.1, -0.3), at(bed(-3.6, -116, -0.2), -0.7, 4.2, 0, 1.35)])
  place(lib.barrel, { silt: 0.55, algae: 0.65 }, ([[-6, -101.6, 1.5, 0.4], [18.6, -101.2, 0.1, 1], [19.9, -100.9, 1.5, 2.2], [18.6, -105.4, 0.2, 0], [-13.8, -103.4, 1.45, 1.2], [-15.4, -107.2, 0.12, 0], [3.4, -113.2, 1.5, 2.7], [6.2, -115, 0.3, 1]] as const).map(([x, z, tip, ry]) => at(bed(x, z, tip > 1 ? 0.7 : -0.25), ry, 1.9, tip, 0.05)))
  place(lib.crate, { silt: 0.6, algae: 0.5 }, [at(bed(-14.6, -100.6, -0.2), 0.7, 3, 0.06, 0.12), at(bed(20.2, -103.4, -0.15), -0.6, 3, -0.08, 0.05), at(bed(9.4, -109.4, -0.2), 0.3, 3, 0.05, -0.2)])
  place(lib.lantern, { silt: 0.4, algae: 0.4 }, [at(bed(1.9, -103.2, 0), 0.4, 1.7, 0.04, 0.08), at(bed(-12, -102.3, 0.25), 1.4, 1.6, 0.2, 1.35)])
  place(lib.log, { silt: 0.6, algae: 0.6 }, [at(bed(-19, -113, 0.2), 0.8, 7), at(bed(26, -112, 0.2), 2.2, 6)])
  place(lib.conch, { silt: 0.2 }, Array.from({ length: 9 }, () => { const x = rnd(-15, 20); return at(bed(x, rnd(-104.5, -97), -0.04), rnd(0, 6), rnd(0.5, 0.9), rnd(-0.2, 0.2)) }))
  place(lib.clam, { silt: 0.25, algae: 0.3 }, [at(bed(-5.9, -104.8, -0.15), 0.5, 1.7), at(bed(16.8, -99.8, -0.15), -0.4, 2), at(bed(-20, -104, -0.1), 0.9, 1.6)])
  for (let i = 0; i < 12; i++) { const x = rnd(-15, 21); stars.push(at(bed(x, rnd(-105, -97), 0.02), rnd(0, 6), rnd(0.5, 0.85))) }
  place(lib.star, {}, stars, stars.map(() => C.set(pick(['#ffffff', '#ffb0a0', '#c9b3ff', '#ffd9a0'])).clone()))
  await breathe()

  /* ---- reef, rock and coral ---- */
  place(lib.reef, { scan: true, silt: 0.15 }, [at([-20.5, floorAt(-20, -109) - 0.7, -112], 0.35, 27), at([27, floorAt(27, -110) - 1.2, -108], 2.8, 25), ...(lite ? [] : [at([-4, floorAt(-4, -122) - 1.4, -122], 1.5, 24)])])
  place(lib.reefB, { scan: true, silt: 0.1 }, [at([-27, floorAt(-27, -128) - 1.6, -130], 0.8, 24), at([29, floorAt(29, -128) - 1.8, -122], 2.2, 22)])
  place(lib.sprig, { scan: true }, [at([-11.4, floorAt(-11, -113) + 0.9, -114.5], 0.4, 7), at([21.6, floorAt(21, -112) + 0.9, -113.4], 3.6, 7.5), at([-24, floorAt(-24, -119) + 2.4, -119], 1.9, 9)])
  place(lib.sponge, { silt: 0.1 }, [at([-15.8, floorAt(-15.8, -100) - 0.1, -99.4], 0.4, 7), at([23.5, floorAt(23.5, -103) + 0.2, -103], 2, 7.5), at([14, floorAt(14, -113) + 0.1, -113.5], 1.2, 6)])
  const stones: Record<string, THREE.Matrix4[]> = { slate: [], stone: [], cliffA: [] }
  const kelp: THREE.Matrix4[] = []
  for (const s of spots) {
    if (s.kind === 'weed') { if (!chests.some((d) => Math.abs(d.at[0] - s.x) < 6 && s.z > d.at[2] - 1 && s.z < d.at[2] + 13)) kelp.push(at([s.x, s.y - 0.1, s.z], rnd(0, 6.3), [0.9 + s.s * 0.2, s.s * rnd(0.85, 1.25), 0.9 + s.s * 0.2])); continue }
    if (s.kind === 'coral') { grow([s.x, s.y, s.z], s.s * rnd(0.9, 1.5)); continue }
    if (s.s < 3) stones[rnd(0, 1) < 0.55 ? 'stone' : 'slate'].push(at([s.x, s.y - s.s * 0.25, s.z], rnd(0, 6.3), s.s * 2, rnd(-0.2, 0.2), rnd(-0.2, 0.2)))
    // the big ones lean on the canyon walls, face inwards
    else stones.cliffA.push(at([s.x, s.y - s.s * 0.4, s.z], (s.x > 0 ? -1.57 : 1.57) + rnd(-0.5, 0.5), [s.s * 2.6, s.s * 2.6, s.s * 2.2]))
  }
  // perches under the chests that lie off the seabed, and a few stones along the front
  for (const d of chests) if (d.at[1] > -13) for (const [dx, dz, s] of [[0, -1, 6], [-2, 0.3, 4], [2.1, -0.5, 4.6]]) stones.stone.push(at([d.at[0] + dx, d.at[1] - 1.5 - s * 0.72, d.at[2] - 1.3 + dz], rnd(0, 6), s))
  for (let i = 0; i < 16; i++) { const x = rnd(-22, 27), z = rnd(-103, -95.5); if (Math.abs(x + 1) > 4.5 && !chests.some((d) => Math.abs(d.at[0] - x) < 4)) stones[i % 2 ? 'slate' : 'stone'].push(at(bed(x, z, -0.25), rnd(0, 6), rnd(0.7, 1.9), rnd(-0.2, 0.2))) }
  const grey = (n: number) => Array.from({ length: n }, () => C.set(pick(['#9aa39f', '#8b9691', '#a7a898'])).clone())
  for (const [n, where] of Object.entries(stones)) { const tint = grey(where.length); where.forEach((m, i) => stony[n as 'stone'].add(m, tint[i])) }
  for (let i = 0; i < (lite ? 30 : 74); i++) { const x = rnd(-24, 27), z = rnd(-120, -96.5); if (Math.abs(x + 1) > 5 || z < -112) if (!chests.some((d) => Math.hypot(d.at[0] - x, d.at[2] - z - 1) < 4.4)) grow(bed(x, z), rnd(0.5, 1.35)) }
  for (let i = 0; i < (lite ? 40 : 120); i++) { // short grass between the stones
    const c = rnd(0, 6.3), x = Math.sin(i * 2.4) * rnd(6, 25), z = -108 + Math.cos(i * 1.7) * 12
    if (!chests.some((d) => Math.hypot(d.at[0] - x, d.at[2] - z) < 4.6)) kelp.push(at(bed(x, z, -0.05), c, [1.5, rnd(0.6, 1.3), 1.5]))
  }
  for (const m of kelp) kelps.add(m, C.set(pick(KELP)).clone())
  for (const t of thickets) t.seal()
  tend(cam, true)
  await breathe()

  /* ---- things that swim ---- */
  const turtle = new THREE.Group()
  for (const p of lib.turtle) { const m = new THREE.Mesh(p.geo.rotateY(Math.PI), sink(p.mat, { row: true }, env)); m.castShadow = true; m.frustumCulled = false; turtle.add(m) }
  turtle.scale.setScalar(2.7)
  group.add(turtle)

  // the sharks keep away from the crowded wreck: they circle the habitat
  const patrol = new THREE.Group()
  const clip = shark.animations[0]
  const sharks = Array.from({ length: lite ? 1 : 2 }, (_, i) => {
    const body = cloneSkinned(shark.scene), mix = new THREE.AnimationMixer(body), g = new THREE.Group()
    mix.clipAction(clip).play()
    mix.setTime(i * 0.7)
    body.updateMatrixWorld(true)
    const b = new THREE.Box3().setFromObject(body, true), c = b.getCenter(new THREE.Vector3()), k = 1 / (b.max.z - b.min.z)
    body.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { m.material = sink(m.material as THREE.Material, { silt: 0 }, env); m.frustumCulled = false; m.castShadow = true } })
    const inner = new THREE.Group()
    inner.scale.setScalar(k)
    body.position.sub(c)
    inner.add(body)
    g.add(inner)
    g.scale.setScalar(i ? 6.6 : 8.4)
    patrol.add(g)
    return { g, mix, off: new THREE.Vector3(), i }
  })

  /* a ball of sardines turning over the wreck */
  const BALL = lite ? 170 : 560, ball = new THREE.InstancedMesh(fish.sardine.geo, fish.sardine.mat, BALL)
  ball.frustumCulled = false
  const drift = Array.from({ length: BALL }, () => ({ a: rnd(0, 6.283), h: rnd(-1, 1), r: Math.sqrt(rnd(0.12, 1)), w: rnd(0.85, 1.15), s: rnd(0.7, 1) }))
  group.add(ball)
  /* and tuna that cruise straight through */
  const TUNA = lite ? 4 : 9, tuna = new THREE.InstancedMesh(fish.tuna.geo, fish.tuna.mat, TUNA)
  tuna.frustumCulled = false
  group.add(tuna)

  group.visible = false
  group.updateMatrixWorld(true)
  const pictures = new Set<THREE.Texture>()
  for (const g of [group, patrol]) g.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m) for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) pictures.add(t) })
  for (const t of pictures) { renderer.initTexture(t); await breathe() }
  group.visible = true
  await warm(group)
  await warm(patrol)
  if (!alive()) return null
  scene.add(group, patrol)
  // last, the carved things, and the gardens further down
  void relics(parts, env, lite, solids).then(async ({ still, thick }) => {
    for (const t of thick) { t.seal(); thickets.push(t); still.add(t.group) }
    await warm(still)
    if (!alive()) return
    scene.add(still)
    tend(cam, true)
  }).catch((e) => console.warn('the relics did not load', e))

  const next = new THREE.Vector3()
  const orbit = (a: number, i: number, out: THREE.Vector3) => out.set((i ? 1 : -7) + Math.cos(a) * (i ? 13 : 17), (i ? -45 : -38.5) + Math.sin(a * 2 + i) * 1.6, -266 + Math.sin(a) * (i ? 10 : 11))
  return {
    group, fish, env, lib, parts,
    update(t, dt, eye, sub) {
      patrol.visible = eye.z < -175 && eye.z > -350
      if (patrol.visible) for (const s of sharks) {
        const w = s.i ? -0.105 : 0.085, a = t * w + s.i * 2.6
        orbit(a, s.i, P); orbit(a + Math.sign(w) * 0.05, s.i, next)
        // it knows you are there, and gives you room
        S.copy(P).sub(sub)
        const d = S.length(), room = Math.max(0, 9 - d)
        s.off.lerp(S.multiplyScalar(room / Math.max(d, 0.5)), 1 - Math.exp(-dt * 1.6))
        s.g.position.copy(P).add(s.off)
        s.g.rotation.set(-(next.y - P.y) * 0.25, Math.atan2(next.x - P.x, next.z - P.z), -Math.sign(w) * 0.16, 'YXZ')
        s.mix.update(dt * 0.62)
      }
      group.visible = eye.z < -22 && eye.z > -220
      if (!group.visible) return
      ball.visible = tuna.visible = eye.z > -190
      {
        const a = -t * 0.075 + 1.2
        const tour = (q: number, out: THREE.Vector3) => out.set(-2 + Math.cos(q) * 13, -9.2 + Math.sin(q * 3) * 1.1, -101 + Math.sin(q) * 5)
        tour(a, turtle.position); tour(a - 0.04, next)
        turtle.rotation.set((next.y - turtle.position.y) * 0.5, Math.atan2(turtle.position.x - next.x, turtle.position.z - next.z), 0.12, 'YXZ')
      }
      const X = 3 + Math.sin(t * 0.05) * 8, Y = 0.5 + Math.sin(t * 0.13) * 1.2, Z = -119 + Math.cos(t * 0.043) * 5
      drift.forEach((f, i) => {
        const a = f.a - t * 0.42 * f.w / (0.5 + f.r * 0.5), r = f.r * 6 * Math.sqrt(1.02 - f.h * f.h * 0.8) * (1 + 0.16 * Math.sin(t * 0.5 + f.h * 3))
        P.set(X + Math.cos(a) * r, Y + f.h * 3.8 + Math.sin(a * 2 + t * 0.4) * 0.35, Z + Math.sin(a) * r)
        const d = P.distanceTo(sub)
        if (d < 5) P.addScaledVector(S.copy(P).sub(sub), (5 - d) / Math.max(d, 0.6))
        ball.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(0, Math.atan2(-Math.sin(a), Math.cos(a)), 0.25)), S.setScalar(f.s)))
      })
      ball.instanceMatrix.needsUpdate = true
      for (let i = 0; i < TUNA; i++) {
        const a = t * 0.12 + 3 + (i % 3) * 0.05 + Math.floor(i / 3) * 0.12, r = 25 + (i % 3) * 2.2
        P.set(4 + Math.cos(a) * r, 3 + (i % 2) * 1.3 + Math.sin(t * 0.4 + i) * 0.4, -112 + Math.sin(a) * r * 0.6)
        tuna.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(0, Math.atan2(Math.sin(a), -Math.cos(a) * 0.6), 0)), S.setScalar(2.1)))
      }
      tuna.instanceMatrix.needsUpdate = true
    },
  }
}

/** what wet wood and metal have to reflect down here: a bright patch above, blue all round, dark below */
export function reflections(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene()
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 d;void main(){vec3 v=normalize(d);vec3 c=mix(vec3(.03,.09,.13),vec3(.1,.36,.56),smoothstep(-.5,.5,v.y));c+=vec3(.7,1.3,1.6)*pow(max(dot(v,normalize(vec3(-.3,.9,.3))),0.),10.);gl_FragColor=vec4(c,1.);}',
  })))
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s).texture
  p.dispose()
  return t
}
