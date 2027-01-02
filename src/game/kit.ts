import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { aged } from './surface'

/* ---- deterministic randomness, so the city is the same on every visit ---- */
let seed = 7
export const rnd = (a = 1, b?: number) => {
  seed = (seed * 16807) % 2147483647
  const r = seed / 2147483647
  return b === undefined ? r * a : a + r * (b - a)
}
export const mark = () => seed
export const reseed = (n: number) => { seed = n }
/** pass over as many draws as something used to take, so that everything after it stays where it was */
export const burn = (n: number) => { while (n--) seed = (seed * 16807) % 2147483647 }
export const pick = <T,>(a: T[]): T => a[Math.floor(rnd(a.length))]

/** `?old` shows the city as it was before real models and photographed surfaces, for comparison */
export const OLD = typeof location !== 'undefined' && new URLSearchParams(location.search).has('old')

/* ---- shared shader inputs ---- */
export const uTime = { value: 0 }

export const DISPLAY = '"Marcellus SC"'
export const TEXT = '"Alegreya Sans"'
/** for what a crew paints on its own steel */
export const STENCIL = '"Big Shoulders Stencil Text"'

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas')
  c.width = Math.round(w)
  c.height = Math.round(h)
  draw(c.getContext('2d')!, c.width, c.height)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
/** shrink the font until the text fits */
export function fit(g: CanvasRenderingContext2D, text: string, max: number, size: number, font: string, weight = '') {
  do g.font = `${weight} ${(size -= 2)}px ${font}`
  while (g.measureText(text).width > max && size > 8)
}

// A lamp whose light does not reach this pixel should cost nothing there. Same picture, less work.
const LIT = 'lights_fragment_begin', chunk = THREE.ShaderChunk[LIT]
THREE.ShaderChunk[LIT] = chunk.replace(/(\t+)RE_Direct\( directLight/g, '$1if ( directLight.visible ) RE_Direct( directLight')

/* The ripples of light repeat every few metres, so one small tile of them, drawn once a frame, serves every surface. */
const uCau = { value: null as THREE.Texture | null }
export function ripples(renderer: THREE.WebGLRenderer) {
  const N = 512, tile = new THREE.WebGLRenderTarget(N, N, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false })
  tile.texture.anisotropy = 4
  uCau.value = tile.texture
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { uT: uTime }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u; uniform float uT;
        float cau(vec2 p){ vec2 i=p; float c=1.;
          for(int n=0;n<4;n++){ float t=uT*.55*(1.-3.2/float(n+1));
            i=p+vec2(cos(t-i.x)+sin(t+i.y), sin(t-i.y)+cos(t+i.x));
            c+=1./length(vec2(p.x/(sin(i.x+t)/.005), p.y/(cos(i.y+t)/.005))); }
          c/=4.; c=1.17-pow(c,1.4); return pow(abs(c),8.); }
      void main(){ gl_FragColor=vec4(vec3(min(cau(u*6.2831-250.),1.5)/1.5),1.); }`,
  }))
  return () => { const old = renderer.getRenderTarget(); renderer.setRenderTarget(tile); quad.render(renderer); renderer.setRenderTarget(old) }
}

/** Sunlight caustics that crawl over up-facing surfaces and die out with depth,
 *  plus optional current sway (height above the root is stored in uv.y). */
function underwater<T extends THREE.Material>(m: T, sway = false): T {
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = uTime
    s.uniforms.uCau = uCau
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 wP; uniform float uT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${sway ? 'float sw = uv.y*uv.y*.012; transformed.x += sin(uT*.9+position.x*.4+position.z*.3+uv.y*.35)*sw; transformed.z += cos(uT*.7+position.z*.5+uv.y*.3)*sw*.8;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wq = instanceMatrix*wq;
        #endif
        wP = (modelMatrix*wq).xyz;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 wP; uniform float uT;
uniform sampler2D uCau;`)
      .replace('#include <opaque_fragment>', `
        float sunk = smoothstep(-46.,2.,wP.y);
        if(sunk>.01){ vec3 wn=inverseTransformDirection(normal,viewMatrix);
          float ca=texture2D(uCau,(wP.xz+wP.y*.35)*.75/6.2831).r*1.5;
          outgoingLight+=diffuseColor.rgb*vec3(.55,.85,1.)*ca*smoothstep(-.1,.8,wn.y+.25)*.5*sunk; }
        if(!(dot(outgoingLight,outgoingLight)<1e9)) outgoingLight=vec3(0.);
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `underwater${sway}`
  return m
}

export type Mat = 'stone' | 'plain' | 'metal' | 'paint' | 'glass' | 'lit' | 'glow' | 'weed' | 'wood'
type Mats = Record<Mat, THREE.Material>
let mats: Mats | null = null
/** what wet surfaces reflect down here; set before the first call */
let water: THREE.Texture | null = null
export const sea = () => water
export const reflect = (t: THREE.Texture) => { water = t }
export function materials(): Mats {
  if (mats) return mats
  const weathered = canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#f3f2ee'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 260; i++) {
      const x = rnd(w), y = rnd(h), r = rnd(20, 130), q = g.createRadialGradient(x, y, 0, x, y, r)
      q.addColorStop(0, rnd() > 0.5 ? 'rgba(70,95,85,.11)' : 'rgba(255,255,255,.16)')
      q.addColorStop(1, 'rgba(0,0,0,0)')
      g.fillStyle = q
      g.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    // marble veins
    for (let i = 0; i < 34; i++) {
      let x = rnd(w), y = rnd(h)
      g.strokeStyle = `rgba(70,85,85,${rnd(0.06, 0.22)})`
      g.lineWidth = rnd(0.6, 2.6)
      g.beginPath()
      g.moveTo(x, y)
      for (let j = 0; j < 14; j++) g.lineTo((x += rnd(-20, 52)), (y += rnd(-14, 46)))
      g.stroke()
    }
    // algae runs
    for (let i = 0; i < 70; i++) {
      const x = rnd(w), l = rnd(60, 380), q = g.createLinearGradient(0, 0, 0, l)
      q.addColorStop(0, `rgba(52,74,58,${rnd(0.08, 0.26)})`)
      q.addColorStop(1, 'rgba(52,74,58,0)')
      g.fillStyle = q
      g.fillRect(x, 0, rnd(2, 16), l)
    }
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(40,55,50,${rnd(0.1)})`
      g.fillRect(rnd(w), rnd(h), 2, 2)
    }
  })
  weathered.wrapS = weathered.wrapT = THREE.RepeatWrapping
  // eight rows of old board: grain, splits, worm holes. Leaves the shared randomness as it was.
  const keep = seed
  const grain = canvasTexture(1024, 1024, (g, w, h) => {
    const R = h / 8
    g.fillStyle = '#e2ddd2'
    g.fillRect(0, 0, w, h)
    for (let b = 0; b < 8; b++) {
      g.save(); g.beginPath(); g.rect(0, b * R, w, R); g.clip()
      for (let i = 0; i < 150; i++) {
        const y = b * R + rnd(R), a = rnd(2, 7), f = Math.ceil(rnd(3)) * 6.2832
        g.strokeStyle = rnd() > 0.3 ? `rgba(38,26,16,${rnd(0.06, 0.34)})` : `rgba(255,250,235,${rnd(0.05, 0.25)})`
        g.lineWidth = rnd(0.5, 2.6)
        g.beginPath()
        for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin((x / w) * f + b) * a)
        g.stroke()
      }
      for (let i = 0; i < 5; i++) { const x = rnd(w), y = b * R + rnd(R); g.fillStyle = 'rgba(20,13,8,.75)'; g.beginPath(); g.ellipse(x, y, rnd(30, 120), rnd(0.8, 2.4), 0, 0, 7); g.fill() }
      for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(18,12,8,.7)'; g.beginPath(); g.arc(rnd(w), b * R + rnd(R), rnd(1, 2.6), 0, 7); g.fill() }
      g.restore()
    }
  })
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping
  seed = keep
  const worn: typeof aged = OLD ? (m) => m : (m, kind) => { m.envMap = water; m.envMapIntensity = kind === 'metal' ? 1.5 : 0.35; return aged(m, kind) }
  mats = {
    stone: worn(underwater(new THREE.MeshStandardMaterial({ vertexColors: true, map: weathered, roughness: 0.9 })), 'stone'),
    wood: underwater(new THREE.MeshStandardMaterial({ vertexColors: true, map: grain, bumpMap: grain, bumpScale: 3, roughness: 0.92 })),
    plain: underwater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })),
    metal: worn(underwater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 })), 'metal'),
    paint: worn(underwater(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: OLD ? 0.6 : 0.25, clearcoatRoughness: 0.25 })), 'paint'),
    glass: underwater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.3 })),
    lit: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: '#ffb45e', emissiveIntensity: 1.5 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    weed: underwater(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), true),
  }
  return mats
}
export const underwaterMaterial = underwater

const cache = new Map<string, THREE.BufferGeometry>()
const memo = (k: string, f: () => THREE.BufferGeometry) => {
  let g = cache.get(k)
  if (!g) cache.set(k, (g = f()))
  return g
}

/** a place the scenery wants something natural, or a carved piece that has a real counterpart */
export interface Spot { kind: 'rock' | 'coral' | 'weed' | 'capital'; x: number; y: number; z: number; s: number; tall?: number; glow?: string }

interface PanelOpts { rx?: number; ry?: number; rz?: number; glow?: number }

/** Static-geometry batcher: everything of one material becomes one draw call. */
export class Kit {
  private parts: Partial<Record<Mat, THREE.BufferGeometry[]>> = {}
  /** where things are being put just now */
  m = new THREE.Matrix4()
  readonly group = new THREE.Group()
  /** when set, rocks and plants are not built here but noted down for the real ones */
  wild?: Spot[]

  at(x: number, y: number, z: number, ry: number, fn: (k: this) => void) {
    const old = this.m.clone()
    this.m.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z))
    fn(this)
    this.m.copy(old)
    return this
  }
  /** like `at`, for things that also lean */
  pose(m: THREE.Matrix4, fn: (k: this) => void) {
    const old = this.m.clone()
    this.m.multiply(m)
    fn(this)
    this.m.copy(old)
  }
  geo(g: THREE.BufferGeometry, col: string, mat: Mat = 'plain', x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    // triangles keep sharing their corners: far less work for the graphics card, twice over with shadows
    const q = g.clone()
    if (!q.index) q.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: q.attributes.position.count }, (_, i) => i), 1))
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz),
    )
    q.applyMatrix4(m).applyMatrix4(this.m)
    // no colour given: the geometry brings its own
    if (col) {
      const c = new THREE.Color(col), n = q.attributes.position.count, a = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b }
      q.setAttribute('color', new THREE.BufferAttribute(a, 3))
    }
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) q.deleteAttribute(k)
    ;(this.parts[mat] ??= []).push(q)
    return this
  }
  /** a copy of another kit's parts at the current spot, scaled and the other way round */
  twin(other: Kit, s = 1) {
    const m = this.m.clone().scale(new THREE.Vector3(-s, s, s))
    for (const [name, list] of Object.entries(other.parts) as [Mat, THREE.BufferGeometry[]][]) for (const g of list) {
      const t = g.clone().applyMatrix4(m), q = t.index!
      for (let i = 0; i < q.count; i += 3) { const a = q.getX(i); q.setX(i, q.getX(i + 1)); q.setX(i + 1, a) } // mirrored faces are inside out
      ;(this.parts[name] ??= []).push(t)
    }
  }
  /** fold another kit's parts into this one, scaled, at the current spot */
  take(other: Kit, s = 1) {
    const m = this.m.clone().scale(new THREE.Vector3(s, s, s))
    for (const [name, list] of Object.entries(other.parts) as [Mat, THREE.BufferGeometry[]][]) (this.parts[name] ??= []).push(...list.map((g) => g.applyMatrix4(m)))
    other.parts = {}
  }
  box(w: number, h: number, d: number, col: string, x: number, y: number, z: number, mat: Mat = 'plain', r = 0.03, rx = 0, ry = 0, rz = 0) {
    r = Math.min(r, w / 2.1, h / 2.1, d / 2.1)
    return this.geo(memo(`b${w},${h},${d},${r}`, () => (r < 0.008 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 2, r))), col, mat, x, y, z, rx, ry, rz)
  }
  cyl(top: number, bottom: number, h: number, col: string, x: number, y: number, z: number, mat: Mat = 'plain', rx = 0, ry = 0, rz = 0, seg = 18) {
    return this.geo(memo(`c${top},${bottom},${h},${seg}`, () => new THREE.CylinderGeometry(top, bottom, h, seg)), col, mat, x, y, z, rx, ry, rz)
  }
  ball(r: number, col: string, x: number, y: number, z: number, mat: Mat = 'plain', sx = 1, sy = 1, sz = 1) {
    return this.geo(memo('s' + r, () => new THREE.SphereGeometry(r, 16, 12)), col, mat, x, y, z, 0, 0, 0, sx, sy, sz)
  }
  torus(r: number, t: number, col: string, x: number, y: number, z: number, mat: Mat = 'metal', rx = 0, ry = 0, rz = 0, seg = 56) {
    return this.geo(memo(`t${r},${t},${seg}`, () => new THREE.TorusGeometry(r, t, 10, seg)), col, mat, x, y, z, rx, ry, rz)
  }
  tube(pts: number[][], r: number, col: string, mat: Mat = 'plain', seg = 20) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])))
    return this.geo(new THREE.TubeGeometry(curve, seg, r, 6), col, mat)
  }
  wire(a: number[], b: number[], sag: number, r = 0.03, col = '#1c2422') {
    const p: number[][] = []
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      p.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t])
    }
    return this.tube(p, r, col, 'plain', 16)
  }
  /** textured panel, facing +z */
  panel(w: number, h: number, tex: THREE.Texture, x: number, y: number, z: number, o: PanelOpts = {}) {
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: '#fff', emissiveMap: tex, emissiveIntensity: o.glow ?? 0.18 })
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
    m.applyMatrix4(
      new THREE.Matrix4()
        .compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), new THREE.Vector3(1, 1, 1))
        .premultiply(this.m),
    )
    m.receiveShadow = true
    this.group.add(m)
    return m
  }
  /** `cell`: cut long stretches into pieces this many metres long, so that what is out of sight can be left out */
  build(cell = 0) {
    const lib = materials(), at = new THREE.Vector3()
    for (const [name, list] of Object.entries(this.parts) as [Mat, THREE.BufferGeometry[]][]) {
      const cells = new Map<number, THREE.BufferGeometry[]>()
      for (const g of list) {
        if (cell) { g.computeBoundingBox(); g.boundingBox!.getCenter(at) }
        const i = cell ? Math.round(at.z / cell) : 0, c = cells.get(i)
        if (c) c.push(g); else cells.set(i, [g])
      }
      for (const some of cells.values()) {
        const mesh = new THREE.Mesh(mergeGeometries(some), lib[name])
        mesh.castShadow = mesh.receiveShadow = name !== 'glow' && name !== 'lit'
        if (cell) { mesh.geometry.computeBoundingSphere(); mesh.userData.murk = true; mesh.matrixAutoUpdate = false }
        this.group.add(mesh)
      }
      list.forEach((g) => g.dispose())
    }
    this.parts = {}
    return this.group
  }
}
