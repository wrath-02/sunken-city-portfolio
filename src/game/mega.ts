import * as THREE from 'three'
import { LOST } from '../content'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { STENCIL, canvasTexture, uTime } from './kit'

/** How much bigger than the sub-swallowing minimum she is: about 500 metres. */
export const MEGA = 9.6

/** The thing past the beacon: plated skull, a lower jaw that splits down the middle,
 *  hooked arms under the chin. Modelled at 52 m. It faces +z, with the jaw hinge at
 *  z = 3. Jaws and swimming are bent in the vertex shader. */
const HINGE = 3, MID = -1.2
const { clamp, smoothstep } = THREE.MathUtils

/* cross-section down the body: z, half width, height above and below the mouth line, mouth line */
const SPINE = [
  [3, 5.3, 6.6, 4.3, MID], [-4, 6.3, 7.4, 5.4, -1.1], [-12, 6, 7, 5.6, -0.9], [-20, 4.4, 5.2, 4.1, -0.5],
  [-28, 2.5, 3, 2.5, -0.1], [-35, 1.2, 1.5, 1.2, 0.3], [-39.5, 0.8, 1, 0.8, 0.5],
]
const spine = new THREE.CatmullRomCurve3(SPINE.map((s) => new THREE.Vector3(s[1], s[2], s[3])))
function section(z: number) {
  let i = 1
  while (i < SPINE.length - 1 && z < SPINE[i][0]) i++
  const f = clamp((z - SPINE[i - 1][0]) / (SPINE[i][0] - SPINE[i - 1][0]), 0, 1)
  const p = spine.getPoint((i - 1 + f) / (SPINE.length - 1))
  return { w: p.x, up: p.y, down: p.z, mid: THREE.MathUtils.lerp(SPINE[i - 1][4], SPINE[i][4], f) }
}
const pow = (v: number, e: number) => Math.pow(Math.max(0, v), e)
const LEN = 10
/** the skull: a blunt helmet, so the eyes look forward and not sideways */
const skull = (t: number) => ({ w: 5.4 * pow(1 - pow(t, 2.5), 0.62), h: 6 * pow(1 - pow(t, 2.3), 0.62) })
const EYES = [{ t: 0.8, a: 0.85, r: 0.54 }, { t: 0.62, a: 0.5, r: 0.38 }]
const bare = (t: number, a: number, out = 0): P3 => {
  const f = skull(t)
  return [Math.cos(a) * (f.w + out), MID + Math.sin(a) * (f.h + out), HINGE + t * LEN + out * t]
}
const SOCKETS = EYES.flatMap((e) => { const [x, y, z] = bare(e.t, e.a); return [1, -1].map((s) => ({ x: s * x, y, z, r: e.r })) })
/** how deep a point lies in an eye socket, 0..1 */
const sunk = (x: number, y: number, z: number) => Math.max(...SOCKETS.map((o) => 1 - smoothstep(Math.hypot(x - o.x, (y - o.y) * 1.15, z - o.z) / o.r, 0.9, 2.7)))
const onSkull = (t: number, a: number, out = 0): P3 => {
  const q = bare(t, a), up = Math.sin(a), c = Math.abs(Math.cos(a))
  const crest = 0.55 * Math.exp(-((a - Math.PI / 2) ** 2) * 26) * (1 - t * 0.5)
  const cheek = 0.7 * Math.exp(-((c - 0.93) ** 2) * 90) * Math.exp(-((t - 0.45) ** 2) * 16)
  return bare(t, a, out + crest - cheek * up - 0.85 * sunk(...q))
}

type P3 = [number, number, number]
type Tint = string | ((x: number, y: number, z: number) => THREE.Color)
/** what the vertex shader does with a part: moves with the skull, with one half of
 *  the lower jaw, with the floor of the mouth, or stays with the body */
const BODY = 0, SKULL = 1, RIGHT = -1, LEFT = -2, FLOOR = -3
/** surface, for the fragment shader */
const PLATE = 0, SOFT = 1, WET = 2
const SHELL = new THREE.Color('#3a332c'), DARK = new THREE.Color('#171819'), BELLY = new THREE.Color('#8fa09c')
/** rusty plates above, pale hide below, with a ragged line between them */
const skin = (x: number, y: number, z: number) =>
  SHELL.clone().lerp(DARK, smoothstep(-z, 4, 26)).lerp(BELLY, smoothstep(-y + Math.sin(z * 1.3 + x * 0.2) * 0.35 + Math.sin(z * 3.1) * 0.2, 1.2, 2.8))
const flesh = (_x: number, _y: number, z: number) => new THREE.Color('#7c2b34').lerp(new THREE.Color('#120306'), smoothstep(-z, -6, 5))
const GUM = '#6f4358'
const crystal = (from: number, dir: number) => (_x: number, y: number) =>
  new THREE.Color('#5a2f3f').lerp(new THREE.Color('#cdc3cf'), smoothstep((y - from) * dir, 0.05, 1.3))

function finish(g: THREE.BufferGeometry, tint: Tint, jaw: number, kind = PLATE) {
  const q = g.index ? g.toNonIndexed() : g
  q.deleteAttribute('uv')
  const p = q.attributes.position, n = p.count, col = new Float32Array(n * 3)
  const flat = typeof tint === 'string' ? new THREE.Color(tint) : null
  for (let i = 0; i < n; i++) {
    const c = flat ?? (tint as Exclude<Tint, string>)(p.getX(i), p.getY(i), p.getZ(i))
    col.set([c.r, c.g, c.b], i * 3)
  }
  q.setAttribute('color', new THREE.BufferAttribute(col, 3))
  q.setAttribute('aJaw', new THREE.BufferAttribute(new Float32Array(n).fill(jaw), 1))
  q.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1))
  return q
}
function grid(nu: number, nv: number, f: (u: number, v: number) => P3) {
  const pos: number[] = [], idx: number[] = []
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pos.push(...f(i / nu, j / nv))
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + nv + 1
    idx.push(a, b, a + 1, b, b + 1, a + 1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** tapering limb, horn or claw through a few points */
function horn(pts: P3[], r: (t: number) => number, seg = 18) {
  const c = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), f = c.computeFrenetFrames(seg)
  return grid(seg, 9, (u, v) => {
    const i = Math.round(u * seg), a = v * Math.PI * 2, k = Math.max(0.01, r(u)), q = c.getPointAt(u)
    q.addScaledVector(f.normals[i], Math.cos(a) * k).addScaledVector(f.binormals[i], Math.sin(a) * k)
    return [q.x, q.y, q.z]
  })
}

/** fin outline: root along x from 0 to -root, tip swept back */
function fin(root: number, height: number, sweep: number, thick: number) {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(-root * 0.25, height * 0.5, -sweep * 0.7, height * 0.92, -sweep, height)
  // trailing edge in tatters
  const edge = new THREE.CubicBezierCurve(new THREE.Vector2(-sweep, height), new THREE.Vector2(-sweep * 0.95, height * 0.6), new THREE.Vector2(-root * 0.85, height * 0.25), new THREE.Vector2(-root * 1.12, 0))
  for (let i = 1; i <= 16; i++) {
    const q = edge.getPoint(i / 16), nick = i === 16 ? 0 : (i % 2 ? 1 : -0.3) * (0.4 + 0.6 * Math.abs(Math.sin(i * 2.7))) * root * 0.13
    s.lineTo(q.x + nick, q.y)
  }
  s.lineTo(0, 0)
  // shape x runs along the body, so turn it onto z
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.8, bevelSize: 0.16, bevelSegments: 3, curveSegments: 14 })
    .translate(0, 0, -thick / 2).rotateY(-Math.PI / 2)
  // thick at the root, thin at the tip
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1.9 - 1.75 * clamp(p.getY(i) / height, 0, 1)))
  g.computeVertexNormals()
  return g
}

const VERT = `
  attribute float aJaw,aKind; uniform float uGape,uT; varying vec3 vO; varying float vK;
  mat2 turn(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
  float side(){ return aJaw>-.5||aJaw<-2.5?0.:(aJaw<-1.5?-1.:1.); }
  float lift(){ return aJaw>.5?uGape*.34:aJaw<-.5?-uGape*.62:0.; }`
const FRAG = `
  varying vec3 vO; varying float vK;
  float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  // value noise and its slope
  vec4 nd(vec3 x){ vec3 i=floor(x),f=fract(x),u=f*f*(3.-2.*f),d=6.*f*(1.-f);
    float a=h3(i),b=h3(i+vec3(1,0,0)),c=h3(i+vec3(0,1,0)),e=h3(i+vec3(1,1,0)),g=h3(i+vec3(0,0,1)),h=h3(i+vec3(1,0,1)),k=h3(i+vec3(0,1,1)),l=h3(i+vec3(1));
    float k1=b-a,k2=c-a,k3=g-a,k4=a-b-c+e,k5=a-c-g+k,k6=a-b-g+h,k7=-a+b+c-e+g-h-k+l;
    return vec4(a+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z,
      d*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y)); }
  // distance to the nearest crack between plates, and its slope
  vec4 crack(vec3 x){ vec3 i=floor(x),f=fract(x),p,q; float a=9.,b=9.;
    for(int u=-1;u<=1;u++)for(int v=-1;v<=1;v++)for(int w=-1;w<=1;w++){ vec3 g=vec3(u,v,w),c=i+g;
      vec3 r=g+.12+.76*vec3(h3(c),h3(c+31.),h3(c+57.))-f; float d=dot(r,r); if(d<a){b=a;q=p;a=d;p=r;}else if(d<b){b=d;q=r;} }
    a=sqrt(a); b=sqrt(b); return vec4(b-a,p/max(a,.001)-q/max(b,.001)); }`

export function buildMega() {
  // something this size shows through far more water than anything else down here
  const uGape = { value: 0 }, uHaze = { value: 0.3 }
  const bend = <T extends THREE.Material>(m: T, lit = true): T => {
    m.onBeforeCompile = (s) => {
      s.uniforms.uGape = uGape
      s.uniforms.uT = uTime
      s.uniforms.uHaze = uHaze
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${VERT}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          objectNormal.xz=turn(-side()*uGape*.72)*objectNormal.xz;
          objectNormal.yz=turn(lift())*objectNormal.yz;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vO=position; vK=aKind;
          if(abs(aJaw)>.5){
            // each half of the lower jaw swings out on its own corner, then drops
            vec2 k=vec2(side()*4.4,${HINGE.toFixed(2)});
            transformed.xz=k+turn(-side()*uGape*.72)*(transformed.xz-k);
            vec2 hj=vec2(${MID.toFixed(2)},${HINGE.toFixed(2)});
            transformed.yz=hj+turn(lift())*(transformed.yz-hj);
          }
          float tl=clamp((2.-position.z)/42.,0.,1.);
          transformed.x+=sin(position.z*.12+uT*2.6)*tl*tl*4.4;`)
      if (!lit) return
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uHaze;\n${FRAG}`)
        .replace('#include <fog_fragment>', 'float murk=fogDensity*uHaze*vFogDepth; gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-murk*murk));')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec4 n1=nd(vO*.62+5.), n2=nd(vO*2.7), n3=nd(vO*8.); float g1=n1.x, g2=n2.x, g3=n3.x; vec3 slope;
          if(vK<.5){
            // big plates, each broken into smaller scales
            vec4 c=crack(vO*vec3(.4,.4,.3)+(g1-.5)*1.1), e=crack(vO*vec3(1.5,1.5,1.1)+(g1-.5)*1.4);
            float seam=smoothstep(.0,.1,c.x), fine=smoothstep(.0,.14,e.x);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.036,.018),smoothstep(.52,.8,g1)*.8);
            diffuseColor.rgb*=(.3+g2*.85+g3*.5)*mix(.1,1.,seam)*mix(.5,1.,fine);
            // pale growth collects along the big cracks
            diffuseColor.rgb+=vec3(.09,.11,.1)*smoothstep(.24,.1,c.x)*seam*smoothstep(.45,.7,g2);
            slope=c.yzw*vec3(.4,.4,.3)*step(c.x,.14)*1.6+e.yzw*step(e.x,.18)*.55+n2.yzw*.5+n3.yzw*.45;
          } else if(vK<1.5){
            diffuseColor.rgb*=.28+g1*.5+g2*.45+g3*.35;
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.1,.06,.045),smoothstep(.5,.78,g1)*.75);
            slope=n1.yzw*.5+n2.yzw*(.4+smoothstep(.5,.75,g2)*.9)+n3.yzw*.5;
          } else { diffuseColor.rgb*=.6+g2*.4+g3*.3; slope=n2.yzw*.3+n3.yzw*.3; }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px);
            float det=dot(px,r1)*faceDirection, far=smoothstep(${(MEGA * 60).toFixed(1)},${(MEGA * 10).toFixed(1)},length(vViewPosition));
            normal=normalize(abs(det)*normal-sign(det)*(dot(slope,dFdx(vO))*r1+dot(slope,dFdy(vO))*r2)*${(MEGA * 0.32).toFixed(2)}*far); }`)
    }
    m.customProgramCacheKey = () => `mega${lit}`
    return m
  }

  const parts: THREE.BufferGeometry[] = []
  const add = (g: THREE.BufferGeometry, tint: Tint, jaw = BODY, kind = PLATE) => parts.push(finish(g, tint, jaw, kind))
  const TAU = Math.PI * 2

  /* ---- body: overlapping bands of armour above, slack hide below ---- */
  const BAND = 3.1
  const at = (z: number, a: number, out = 0): P3 => {
    const s = section(z), y = Math.sin(a), top = smoothstep(y, -0.25, 0.15)
    const lap = ((((HINGE - z) / BAND) % 1) + 1) % 1
    const o = out + top * (lap * 0.62 - 0.1) * smoothstep(-z, -3, 2) * (s.w / 6.3) + (1 - top) * 0.22 * Math.sin(z * 2.4) * smoothstep(-z, 2, 6)
    return [Math.cos(a) * (s.w + o), s.mid + y * ((y > 0 ? s.up : s.down) + o), z]
  }
  add(grid(170, 52, (u, v) => at(HINGE - u * 42.5, v * TAU)), skin)
  // each band ends in a fringe of spikes, longest along the spine
  for (let i = 1; i < 13; i++) {
    const z = HINGE - i * BAND + 0.1, k = section(z).w / 6.3
    for (let j = 0; j < 9; j++) {
      const a = 0.12 + (j / 8) * (Math.PI - 0.24), mid = 1 - Math.abs(j - 4) / 4, [x, y] = at(z + 0.3, a, 0.1)
      const h = (0.9 + mid * 2.1 + Math.sin(i * 3.1 + j * 2.3) * 0.4) * (0.35 + k * 0.75)
      add(new THREE.CylinderGeometry(0.02, 0.36 * (0.4 + k * 0.6), h, 5, 2).translate(0, h * 0.42, 0).scale(1, 1, 1.5).rotateX(-1.05).rotateZ(a - Math.PI / 2).translate(x, y, z), '#241d1a')
    }
  }

  /* ---- throat, with rings of teeth that point inwards ---- */
  const gullet = (u: number, a: number): P3 => {
    const r = 1 - u * 0.66 + 0.035 * Math.sin(u * 46), y = Math.sin(a)
    return [Math.cos(a) * 5 * r, MID + y * (y > 0 ? 5.4 : 3.9) * r, HINGE - u * 15]
  }
  add(grid(60, 36, (u, v) => gullet(u, v * TAU)), flesh, BODY, WET)
  add(new THREE.CircleGeometry(2.2, 24).translate(0, MID + 0.3, HINGE - 14.6), '#020001', BODY, WET)
  for (const [u, n, size] of [[0.1, 22, 1.5], [0.3, 18, 1.3], [0.52, 14, 1.1]]) for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + u * 9, h = size * (0.8 + 0.3 * Math.sin(i * 5.1))
    add(new THREE.CylinderGeometry(0.02, 0.24, h, 5).translate(0, h * 0.4, 0).rotateX(0.5).rotateZ(a + Math.PI / 2).translate(...gullet(u, a)), '#9c8b98', BODY, WET)
  }

  /* ---- teeth: splinters of crystal growing out of the gum, no two alike ---- */
  let n = 0
  const tooth = (q: P3, size: number, up: 1 | -1, lean: number, yaw: number, jaw: number) => {
    n++
    const w = Math.sin(n * 12.9898) * 0.5 + Math.sin(n * 4.137) * 0.5, h = size * (n % 6 === 0 ? 2.5 : 1.35 + w * 0.75)
    const g = new THREE.CylinderGeometry(0.015, 0.3 * size, h, 5, 2).translate(0, h * 0.42, 0).rotateY(w * 3)
    if (up < 0) g.rotateX(Math.PI)
    g.rotateX(lean * up + w * 0.2).rotateZ(Math.cos(n * 7.7) * 0.26).rotateY(yaw).translate(...q)
    add(g, crystal(q[1], up), jaw, WET)
  }

  /* ---- skull ---- */
  add(grid(110, 96, (u, v) => {
    const t = 1 - Math.pow(1 - u, 1.7), a = v * Math.PI, side = Math.abs(Math.cos(a))
    // three plates, each lapping over the next, and lips drawn back in folds
    const lap = ((t * 2.6) % 1) * 0.42 * (1 - t) * smoothstep(1 - side, 0.05, 0.3)
    return onSkull(t, a, lap + 0.16 * Math.sin(t * 34 + side * 2) * smoothstep(side, 0.8, 0.98) * (1 - t))
  }), (x, y, z) => SHELL.clone().lerp(new THREE.Color('#5c4a3d'), smoothstep(z, 8, 13) * 0.6).lerp(DARK, smoothstep(y + Math.abs(x) * 0.2, 2.6, 5.4) * 0.5).lerp(new THREE.Color('#020203'), Math.min(1, sunk(x, y, z) * 1.5)), SKULL)
  const arc = (a: number, k = 1): P3 => [Math.cos(a) * 4.75 * k, MID, HINGE + Math.sin(a) * 9 * k]
  add(grid(3, 48, (u, v) => {
    const a = v * Math.PI, i = arc(a), o = bare(Math.sin(a), a < Math.PI / 2 ? 0 : Math.PI)
    return [i[0] + (o[0] - i[0]) * u, MID - Math.sin(u * Math.PI) * 0.25, i[2] + (o[2] - i[2]) * u]
  }), '#4a3336', SKULL, WET)
  add(grid(24, 26, (u, v) => {
    const a = v * Math.PI, b = (u * Math.PI) / 2, ridge = 1 - 0.05 * Math.abs(Math.sin(u * 26))
    return [Math.cos(a) * 4.7 * Math.cos(b) ** 1.25, MID + Math.sin(b) * 2.7 * ridge, HINGE + Math.sin(a) * 8.8 * Math.cos(b) ** 1.25]
  }), flesh, SKULL, WET)
  // a thick band of gum, and four rows of teeth climbing up inside it
  const gum = (from: number, to: number, r: number, y: number, k: number, jaw: number) =>
    add(horn([...Array(15)].map((_, i) => { const q = arc(from + ((to - from) * i) / 14, k); return [q[0], MID + y, q[2]] as P3 }), (t) => r * (1 + 0.16 * Math.sin(t * 61) + 0.1 * Math.sin(t * 23)), 90), GUM, jaw, WET)
  gum(0.02, Math.PI - 0.02, 0.5, 0.1, 0.99, SKULL)
  gum(0.05, Math.PI - 0.05, 0.55, 0.62, 0.89, SKULL)
  for (const [row, count, size] of [[0, 40, 1.05], [1, 35, 0.9], [2, 30, 0.72], [3, 25, 0.55]]) for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * (Math.PI - 0.14) + 0.07, q = arc(a, 1 - row * 0.055)
    tooth([q[0], MID + row * 0.3 - 0.1, q[2]], size * (0.8 + Math.sin(a) * 0.55), -1, -0.12 + row * 0.24, Math.PI / 2 - a, SKULL)
  }

  /* ---- lower jaw: two mandibles that meet at the chin ---- */
  for (const s of [1, -1]) {
    const tag = s > 0 ? RIGHT : LEFT, END = 1.5
    const along = (f: number, k = 1): P3 => { const q = arc(f * END, k); return [q[0] * s, q[1], q[2]] }
    const deep = (f: number) => 3.9 - 1.9 * f - 0.5 * Math.sin(f * 3)
    add(grid(54, 26, (u, v) => {
      const b = v * TAU, cap = u > 0.93 ? Math.sqrt(Math.max(0, 1 - ((u - 0.93) / 0.07) ** 2)) : 1
      const q = along(u), a = u * END, H = deep(u) * (0.35 + 0.65 * cap), th = (1.25 - 0.35 * u) * cap
      const nx = Math.cos(a) * 9, nz = Math.sin(a) * 4.75, l = Math.hypot(nx, nz), c = Math.cos(b), y = Math.sin(b)
      // square shouldered, with knuckles along the outside
      const o = (Math.sign(c) * Math.pow(Math.abs(c), 0.7) + 0.35) * th + (0.3 * Math.pow(Math.abs(Math.sin(u * 15)), 3) + 0.13 * Math.sin(u * 71 + y * 5)) * Math.max(0, c) * cap - 0.25 * Math.max(0, c) * Math.exp(-((y + 0.1) ** 2) * 9) * cap
      return [q[0] + s * (nx / l) * o, MID - H / 2 + (Math.sign(y) * Math.pow(Math.abs(y), 0.7) * H) / 2, q[2] + (nz / l) * o]
    }), (x, y, z) => new THREE.Color('#7f9290').lerp(new THREE.Color('#3b2a26'), clamp(smoothstep(y + 0.35 * Math.sin(x * 5 + z * 3), MID - 1.7, MID - 0.2) + 0.5 * Math.pow(Math.abs(Math.sin(x * 2.1 + z * 1.7)), 6), 0, 1)), tag, SOFT)
    // thorns along the outside of the jaw, longer towards the chin
    for (let i = 0; i < 22; i++) {
      const f = 0.12 + ((i * 0.618) % 1) * 0.84, a = f * END, q = along(f), l = Math.hypot(Math.cos(a) * 9, Math.sin(a) * 4.75), drop = 0.35 + ((i * 0.37) % 1) * 0.55
      const nx = (s * Math.cos(a) * 9) / l, nz = (Math.sin(a) * 4.75) / l, h = 0.7 + f * 0.9 + 0.4 * Math.sin(i * 5)
      const g = new THREE.CylinderGeometry(0.015, 0.26, h, 5, 2).translate(0, h * 0.35, 0).rotateX(1.95 + Math.sin(i * 3) * 0.3).rotateY(Math.atan2(nx, nz))
      add(g.translate(q[0] + nx * (1.2 - f * 0.35), MID - deep(f) * drop, q[2] + nz * (1.2 - f * 0.35)), '#4d4038', tag, SOFT)
    }
    add(horn([...Array(12)].map((_, i) => { const q = along(i / 11, 0.99); return [q[0], MID + 0.05, q[2]] as P3 }), (t) => 0.55 * (1 + 0.16 * Math.sin(t * 47)), 60), GUM, tag, WET)
    for (const [row, count, size] of [[0, 21, 1], [1, 18, 0.95], [2, 15, 0.7]]) for (let i = 0; i < count; i++) {
      const f = (i + 0.6) / count, q = along(f, 1.02 - row * 0.065)
      tooth([q[0], MID + 0.15 - row * 0.3, q[2]], size * (0.8 + f * 0.55), 1, -0.1 + row * 0.3, s * (Math.PI / 2 - f * END), tag)
    }
    // the split itself is lined with them too, so it bites sideways as well
    const chin = along(0.985)
    add(horn([[chin[0] - s * 0.1, MID, chin[2]], [chin[0] - s * 0.12, MID - 0.9, chin[2] + 0.05], [chin[0], MID - 1.8, chin[2] - 0.2]], () => 0.42), GUM, tag, WET)
    for (let i = 0; i < 11; i++) {
      const h = 1.1 + 0.5 * Math.sin(i * 4.3)
      add(new THREE.CylinderGeometry(0.015, 0.24, h, 5).translate(0, h * 0.4, 0).rotateX((i % 3) * 0.45 - 0.2).rotateZ(s * (1.35 + Math.sin(i * 2.9) * 0.3)).translate(chin[0] - s * 0.2, MID - 0.1 - i * 0.16, chin[2] + ((i % 3) - 1) * 0.3), '#cfc6d8', tag, WET)
    }
    // a hooked spur at the corner of the mouth
    add(horn([[s * 5, MID + 0.9, HINGE - 0.6], [s * 6.1, MID + 0.7, HINGE + 2], [s * 6.1, MID + 0.1, HINGE + 4.8], [s * 5, MID - 0.2, HINGE + 7]], (t) => 0.95 * (1 - t) ** 0.8), (_x, _y, z) => new THREE.Color('#4a2c22').lerp(new THREE.Color('#a08a72'), smoothstep(z, 5, 9.5)), SKULL, SOFT)
    // cheek shield, ragged at the back
    add(grid(16, 20, (u, v) => {
      const rag = 0.7 * Math.abs(Math.sin(v * 17)) * u, a = -0.95 + v * 1.9
      return at(HINGE + 1.4 - u * (7 - rag) * (0.75 + 0.25 * Math.cos(a)), s > 0 ? a : Math.PI - a, 0.75 - 0.5 * Math.abs(v - 0.5) + u * 0.35)
    }), '#33231d')
    // strings of flesh across the corner of the mouth
    for (let i = 0; i < 5; i++) {
      const z = HINGE + 0.4 + i * 0.6
      add(grid(1, 8, (u, v) => [s * (4.7 - i * 0.06 - Math.sin(v * Math.PI) * 0.3), MID + (v - 0.5) * (1.4 + i * 0.6), z + (u - 0.5) * 0.3 * (0.35 + Math.abs(v - 0.5) * 2)]), '#5a2028', BODY, WET)
    }
  }
  // the slack floor of the mouth, hanging between the two halves
  add(grid(26, 30, (u, v) => {
    const a = v * Math.PI, b = (u * Math.PI) / 2, r = Math.cos(b)
    return [Math.cos(a) * 4 * r, MID - 1.3 - Math.sin(b) * 2.4 * (1 + 0.05 * Math.sin(v * 40)), HINGE - 0.5 + Math.sin(a) * 5.6 * r]
  }), flesh, FLOOR, WET)

  /* ---- eyes: four of them, burning at the bottom of black sockets ---- */
  const glow: THREE.BufferGeometry[] = []
  const core = new THREE.Color('#63f0a4'), rim = new THREE.Color('#033d20')
  for (const s of [1, -1]) for (const [i, e] of EYES.entries()) {
    const q = onSkull(e.t, e.a), X = s * q[0], y = q[1], z = q[2] + e.r * 0.62, r = e.r
    const ball = new THREE.SphereGeometry(r, 26, 20).scale(1.15, 0.78, 0.6)
    glow.push(finish(ball, (a, b) => rim.clone().lerp(core, smoothstep(1 - Math.hypot(a / 1.15, b / 0.78) / r, 0.05, 0.85)), SKULL).translate(X, y, z))
    // the brow slopes down towards the middle: she always looks angry
    add(horn([[X - s * r * 2.3, y + r * 0.1, z + r * 0.9], [X - s * r * 0.5, y + r * 1.15, z + r * 0.75], [X + s * r * 1.2, y + r * 2, z - r * 0.1], [X + s * r * 2.1, y + r * 2.9, z - r * 2.4]], (t) => r * (0.36 + 0.4 * Math.sin(t * 3) - t * 0.2)), i ? '#211c19' : '#2b2521', SKULL)
  }

  /* ---- harpoons from whoever tried before ---- */
  for (const [z, a, l, tz, tx] of [[-5, 1.05, 5, -0.7, -0.5], [-10.5, 2.2, 4.2, -0.9, 0.6], [-13, 0.75, 4.6, -0.5, -0.8]]) {
    const [x, y] = at(z, a, -0.4)
    add(new THREE.CylinderGeometry(0.09, 0.09, l, 8).translate(0, l / 2, 0).rotateX(tz).rotateZ(tx).translate(x, y, z), '#5a4632', BODY, SOFT)
  }

  /* ---- fins, in tatters ---- */
  const finTint = '#2f2c2b'
  add(fin(5, 11, 8.5, 0.35).translate(0, 0.2, -39), finTint, BODY, SOFT)
  add(fin(4, 7, 6, 0.32).rotateZ(Math.PI).translate(0, 0.8, -39), finTint, BODY, SOFT)
  for (const s of [-1, 1]) {
    add(fin(5.4, 11.5, 7.5, 0.36).rotateZ(-s * 1.75).translate(s * 5, -3, -8.5), finTint, BODY, SOFT)
    add(fin(2.6, 3.4, 3, 0.2).rotateZ(-s * 2.3).translate(s * 2.4, -2.4, -24), finTint, BODY, SOFT)
  }

  const group = new THREE.Group()
  group.scale.setScalar(MEGA)
  const hide = bend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, side: THREE.DoubleSide }))
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = group) => {
    const o = new THREE.Mesh(g, m)
    o.frustumCulled = false
    to.add(o)
    return o
  }
  mesh(mergeGeometries(parts)!, hide)
  // the eyes burn through the murk: no fog, and brightness set by whoever is directing her
  const gaze = bend(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), false)
  mesh(mergeGeometries(glow)!, gaze)

  /* ---- arms: three pairs, jointed, each ending in a hook ---- */
  const pale = '#8d9c99', claw = (_x: number, _y: number, z: number) => new THREE.Color('#75695f').lerp(new THREE.Color('#4c1d16'), smoothstep(z, 2, 5.4))
  const ring = (t: number, n: number) => 1 + 0.16 * Math.abs(Math.sin(t * n))
  const bicep = mergeGeometries([
    finish(horn([[0, 0, 0], [1.6, -1.5, 0.2], [2.9, -3.6, 0.6]], (t) => (0.95 - 0.62 * t) * ring(t, 11), 30), pale, BODY, SOFT),
    finish(horn([[2.5, -2.9, 0.4], [3, -3.7, 0.4], [3.5, -4.9, -0.3]], (t) => 0.42 * (1 - t) ** 0.7 + 0.01), '#4a3a33', BODY, SOFT),
  ])!
  const hook = mergeGeometries([
    finish(horn([[0, 0, 0], [0.2, 0.5, 2.8], [-0.2, 0.3, 5.6]], (t) => (0.42 - 0.14 * t) * ring(t, 14), 30), claw, BODY, SOFT),
    finish(horn([[-0.2, 0.2, 5.3], [-0.4, 1.7, 7], [-1, 3.8, 7.5], [-1.9, 5.8, 6.3]], (t) => 0.42 * (1 - t) ** 0.75 + 0.01, 24), '#4c1d16', BODY, SOFT),
  ])!
  const arms = [[4.2, -4.2, 0.6, 0.95], [4.4, -4.6, -2.6, 1.15], [4, -5, -6, 0.85]].flatMap(([x, y, z, k], i) => [1, -1].map((s) => {
    const shoulder = new THREE.Group(), elbow = new THREE.Group()
    shoulder.position.set(s * x, y, z)
    shoulder.scale.set(s * k, k, k)
    elbow.position.set(2.9, -3.6, 0.6)
    mesh(bicep, hide, shoulder)
    mesh(hook, hide, elbow)
    shoulder.add(elbow)
    group.add(shoulder)
    return { shoulder, elbow, phase: i * 1.7 + (s > 0 ? 0 : 2.4) }
  }))

  // what is left of the submarine before yours, still stuck in the teeth
  const scrap = new THREE.PlaneGeometry(2.5, 0.75, 8, 1).rotateX(-0.35).rotateZ(0.22).rotateY(0.5).translate(2.4, MID + 0.7, HINGE + 8.3)
  for (const [k, v] of [['aJaw', RIGHT], ['aKind', WET]] as const) scrap.setAttribute(k, new THREE.BufferAttribute(new Float32Array(scrap.attributes.position.count).fill(v), 1))
  const plate = canvasTexture(640, 190, (g, w, h) => {
    g.fillStyle = '#c98f22'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#6b2418'; g.textAlign = 'center'; g.font = `800 112px ${STENCIL}`
    g.fillText(LOST, w / 2, 132, 590)
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(60,34,16,${0.1 + (i % 5) * 0.08})`; g.beginPath(); g.arc((i * 97) % w, (i * 61) % h, 3 + (i % 9), 0, 7); g.fill() }
  })
  mesh(scrap, bend(new THREE.MeshStandardMaterial({ map: plate, roughness: 0.7, side: THREE.DoubleSide })))

  /** the real one (deep.ts) takes over the same group, jaws and fog */
  let real: ((eyes: number, stare: number, grin: number, one: number, other: number) => void) | null = null
  const become = (body: THREE.Object3D, look: (eyes: number, stare: number, grin: number, one: number, other: number) => void) => {
    for (const o of group.children) o.visible = false
    group.add(body)
    real = look
  }
  /** eyes: 0 shut, 1 lit. reach: 0 arms folded under the chin, 1 thrown wide open */
  const pose = (t: number, eyes: number, reach: number, stare = 0, grin = 0, one = 1, other = 1) => {
    if (real) return real(eyes, stare, grin, one, other)
    gaze.color.setScalar(eyes * 1.7)
    for (const { shoulder, elbow, phase } of arms) {
      const idle = Math.sin(t * 1.9 + phase)
      shoulder.rotation.set(-0.25 - reach * 0.1 + idle * 0.13, 0, shoulder.scale.x > 0 ? 0.1 + reach * 0.75 : -0.1 - reach * 0.75)
      elbow.rotation.set(-0.35 + reach * 0.1 + Math.sin(t * 2.7 + phase * 2) * 0.2, 0.25 - reach * 0.6, reach * 0.9)
    }
  }
  pose(0, 1, 0)
  return { group, uGape, uHaze, plate, become, pose }
}
