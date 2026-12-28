import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DISPLAY, canvasTexture, uTime } from './kit'

/** How much bigger than the sub-swallowing minimum she is: about 125 metres. */
export const MEGA = 2.4

/** The thing past the beacon, starved, scarred and very old. Modelled at 52 m.
 *  It faces
 *  +z, with the jaw hinge at z = 3. Jaws and swimming are bent in the vertex shader. */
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
const upper = (t: number) => ({ w: 5.3 * pow(1 - pow(t, 2.2), 0.7), h: 6.6 * pow(1 - pow(t, 1.45), 0.72) })
const lower = (t: number) => ({ w: 5.3 * pow(1 - pow(t, 2.6), 0.5), h: 4.3 * pow(1 - pow(t, 1.8), 0.6) })

const EYE = (() => {
  const y = 1.35, t = 0.52, f = upper(t)
  return { x: f.w * Math.sqrt(1 - ((y - MID) / f.h) ** 2), y, z: HINGE + t * 10 }
})()

type P3 = [number, number, number]
type Tint = string | ((x: number, y: number, z: number) => THREE.Color)
const BACK = new THREE.Color('#2a3236'), BELLY = new THREE.Color('#99a098')
/** dark back, pale belly, with a ragged line between them */
const skin = (x: number, y: number, z: number) =>
  BACK.clone().lerp(BELLY, smoothstep(-y + Math.sin(z * 1.3 + x * 0.2) * 0.35 + Math.sin(z * 3.1) * 0.2, 0.7, 2.1))
const flesh = (_x: number, _y: number, z: number) => new THREE.Color('#8c2f33').lerp(new THREE.Color('#1a0507'), smoothstep(-z, -5, 5))

function finish(g: THREE.BufferGeometry, tint: Tint, jaw: number) {
  const q = g.index ? g.toNonIndexed() : g
  q.deleteAttribute('uv')
  const p = q.attributes.position, n = p.count, col = new Float32Array(n * 3), j = new Float32Array(n).fill(jaw)
  const flat = typeof tint === 'string' ? new THREE.Color(tint) : null
  for (let i = 0; i < n; i++) {
    const c = flat ?? (tint as Exclude<Tint, string>)(p.getX(i), p.getY(i), p.getZ(i))
    col.set([c.r, c.g, c.b], i * 3)
  }
  q.setAttribute('color', new THREE.BufferAttribute(col, 3))
  q.setAttribute('aJaw', new THREE.BufferAttribute(j, 1))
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

export function buildMega() {
  const uGape = { value: 0 }
  const bend = <T extends THREE.Material>(m: T): T => {
    m.onBeforeCompile = (s) => {
      s.uniforms.uGape = uGape
      s.uniforms.uT = uTime
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float aJaw; uniform float uGape,uT; varying vec3 vO;
          mat2 hinge(){ float a=uGape*(aJaw>0.?aJaw*.42:aJaw*.78); float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.yz=hinge()*objectNormal.yz;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vO=position;
          vec2 hj=vec2(${MID.toFixed(2)},${HINGE.toFixed(2)});
          if(abs(aJaw)>.01) transformed.yz=hj+hinge()*(transformed.yz-hj);
          float tl=clamp((2.-position.z)/42.,0.,1.);
          transformed.x+=sin(position.z*.12+uT*2.6)*tl*tl*4.4;`)
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vO;
          float h3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
          float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
            return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
              mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float grain=ns(vO*vec3(1.1,1.1,.5))*.5+ns(vO*vec3(4.,4.,1.6))*.3+ns(vO*11.)*.2;
          diffuseColor.rgb*=.4+grain*1.15;
          // sores, and a lifetime of scratches
          diffuseColor.rgb*=1.-.55*smoothstep(.62,.8,ns(vO*.62+7.));
          float cut=smoothstep(.02,.0,abs(ns(vO*vec3(.9,2.6,.32)+3.)-.5))*step(.55,ns(vO*.4));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.44,.42),cut*.5);`)
    }
    m.customProgramCacheKey = () => 'mega'
    return m
  }

  const parts: THREE.BufferGeometry[] = []
  const add = (g: THREE.BufferGeometry, tint: Tint, jaw = 0) => parts.push(finish(g, tint, jaw))
  const TAU = Math.PI * 2

  // body
  const at = (z: number, a: number, out = 0): P3 => {
    const s = section(z), y = Math.sin(a)
    // starved: ribs show through the flanks
    if (!out) out = 0.2 * Math.sin(z * 2.1) * smoothstep(-z, 5, 8) * (1 - smoothstep(-z, 18, 24)) * smoothstep(Math.abs(Math.cos(a)), 0.4, 0.85)
    return [Math.cos(a) * (s.w + out), s.mid + y * ((y > 0 ? s.up : s.down) + out), z]
  }
  add(grid(80, 48, (u, v) => at(HINGE - u * 42.5, v * TAU)), skin)
  // throat
  add(grid(14, 32, (u, v) => {
    const r = 1 - u * 0.72, y = Math.sin(v * TAU)
    return [Math.cos(v * TAU) * 5 * r, MID + y * (y > 0 ? 6 : 3.9) * r, HINGE - u * 14]
  }), flesh)

  // jaws: outer skin, lip, inside of the mouth, gum, teeth
  const jaw = (sign: 1 | -1, len: number, form: typeof upper, arcW: number, arcL: number, arcH: number) => {
    add(grid(36, 30, (u, v) => {
      const t = 1 - Math.pow(1 - u, 1.7), s = form(t), a = v * Math.PI
      // lips drawn back in folds
      const fold = 1 + 0.035 * Math.sin(t * 34 + Math.cos(a) * 2) * smoothstep(Math.abs(Math.cos(a)), 0.55, 0.95) * (1 - t)
      return [Math.cos(a) * s.w * fold, MID + sign * Math.sin(a) * s.h, HINGE + t * len]
    }), skin, sign)
    const arc = (a: number, k = 1): P3 => [Math.cos(a) * arcW * k, MID, HINGE + Math.sin(a) * arcL * k]
    add(grid(1, 48, (u, v) => {
      const a = v * Math.PI, i = arc(a), t = Math.sin(a), w = form(t).w * Math.sign(Math.cos(a) || 1)
      return u ? [w, MID, HINGE + t * len] : i
    }), '#4b3c3b', sign)
    add(grid(18, 24, (u, v) => {
      const a = v * Math.PI, b = (u * Math.PI) / 2
      return [Math.cos(a) * arcW * Math.cos(b), MID + sign * Math.sin(b) * arcH, HINGE + Math.sin(a) * arcL * Math.cos(b)]
    }), flesh, sign)
    const curve = new THREE.CatmullRomCurve3([...Array(17)].map((_, i) => new THREE.Vector3(...arc((i / 16) * Math.PI))))
    add(new THREE.TubeGeometry(curve, 60, 0.36, 10), '#7a2b2f', sign)
    for (const [row, n, size] of [[0, 23, 1.25], [1, 21, 0.95], [2, 18, 0.7], [3, 15, 0.5]]) {
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.7 + (row % 2) * 0.3) / (n + 0.6)) * Math.PI, front = Math.pow(Math.sin(a), 0.6)
        const wob = Math.sin(i * 7.3 + row * 2 + sign), snapped = (i * 5 + row * 3) % 11 === 0 ? 0.45 : 1
        const h = (0.7 + front * 1.5 + wob * 0.42) * size * snapped
        const p = arc(a, 1 - row * 0.085)
        const g = new THREE.CylinderGeometry(0.015, 0.5, 1, 5, 3).translate(0, 0.42, 0).scale(0.72 * (0.65 + front * 0.4) * size + 0.1, h, 0.34 * size)
        if (sign > 0) g.rotateX(Math.PI)
        g.rotateX(sign * (0.05 + wob * 0.16 + row * 0.3) * -1).rotateZ(wob * 0.24).rotateY(Math.PI / 2 - a).translate(...p)
        add(g, (_x, y) => new THREE.Color('#5d2f22').lerp(new THREE.Color('#d9cda6'), smoothstep(Math.abs(y - MID), 0.25, 1.1)), sign)
      }
    }
  }
  jaw(1, 10, upper, 4.6, 7.2, 4.9)
  jaw(-1, 6.6, lower, 4.6, 5.9, 3)
  // tongue
  add(new THREE.SphereGeometry(1, 20, 14).scale(2.3, 0.6, 3.6).translate(0, MID - 1.9, HINGE + 1.4), '#6d2529', -1)

  // sockets, and heavy brows that slope down towards the snout
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(1, 20, 14).scale(0.34, 0.72, 1.05).translate(s * (EYE.x - 0.16), EYE.y, EYE.z), '#0a0809', 1)
    add(new THREE.SphereGeometry(1, 22, 14).scale(0.52, 0.42, 1.8).rotateX(0.42).rotateY(s * -0.2).translate(s * (EYE.x - 0.02), EYE.y + 0.52, EYE.z + 0.1), '#262d30', 1)
    // torn flesh stretched across the corners of the mouth
    for (let i = 0; i < 4; i++) {
      const z = HINGE + 0.5 + i * 0.55
      add(grid(1, 8, (u, v) => [s * (4.75 - i * 0.05 - Math.sin(v * Math.PI) * 0.25), MID + (v - 0.5) * (1.1 + i * 0.5), z + (u - 0.5) * 0.24 * (0.4 + Math.abs(v - 0.5) * 2)]), '#4c1c1e', 0)
    }
  }
  // a ridge of spines down the back
  for (let i = 0; i < 26; i++) {
    const z = i < 7 ? 1.5 - i * 1.35 : -16.5 - (i - 7) * 1.12, q = section(z), h = (1 + Math.sin(i * 2.3) * 0.35) * (i < 7 ? 1 : 1.3 - i * 0.03)
    add(new THREE.ConeGeometry(0.3, h * 1.5, 5).scale(0.6, 1, 1.5).rotateX(-0.65).translate(Math.sin(i * 5) * 0.12, q.mid + q.up + h * 0.4, z), '#1b2124')
  }
  // harpoons from whoever tried before
  for (const [z, a, l, tz, tx] of [[-5, 1.05, 5, -0.7, -0.5], [-10.5, 2.2, 4.2, -0.9, 0.6], [-13, 0.75, 4.6, -0.5, -0.8]]) {
    const [x, y] = at(z, a, -0.4)
    add(new THREE.CylinderGeometry(0.09, 0.09, l, 8).translate(0, l / 2, 0).rotateX(tz).rotateZ(tx).translate(x, y, z), '#5a4632')
  }

  // gills, old scars
  const line = (z0: number, z1: number, a0: number, a1: number, r: number, col: string) =>
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(8)].map((_, i) => new THREE.Vector3(...at(z0 + ((z1 - z0) * i) / 7 + Math.sin((i / 7) * Math.PI) * 0.35, a0 + ((a1 - a0) * i) / 7, 0.02)))), 20, r, 6), col)
  for (const s of [0, 1]) for (let i = 0; i < 5; i++) {
    const m = (a: number) => (s ? Math.PI - a : a)
    line(1.4 - i * 1.15, 0.7 - i * 1.15, m(0.62), m(-0.5), 0.13, '#0c1113')
  }
  line(-7, -11, 0.9, 0.35, 0.07, '#8b9691')
  line(-8, -12, 0.95, 0.4, 0.06, '#8b9691')
  line(-9, -13.2, 1, 0.42, 0.07, '#8b9691')
  line(-14, -10, 2.5, 2, 0.08, '#8b9691')

  // fins
  const finTint = '#35434a'
  add(fin(7, 7.4, 7.6, 0.4).translate(0, 5.6, -8), finTint)
  add(fin(2.2, 1.9, 2.6, 0.2).translate(0, 2.4, -28), finTint)
  add(fin(5, 11, 8.5, 0.35).translate(0, 0.2, -39), finTint)
  add(fin(4, 7, 6, 0.32).rotateZ(Math.PI).translate(0, 0.8, -39), finTint)
  for (const s of [-1, 1]) {
    add(fin(5.4, 11.5, 7.5, 0.36).rotateZ(-s * 1.95).translate(s * 5, -3.6, -4.5), finTint)
    add(fin(2.6, 3.4, 3, 0.2).rotateZ(-s * 2.3).translate(s * 2.4, -2.4, -24), finTint)
  }

  const group = new THREE.Group()
  group.scale.setScalar(MEGA)
  const hide = bend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }))
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => {
    const o = new THREE.Mesh(g, m)
    o.frustumCulled = false
    group.add(o)
  }
  mesh(mergeGeometries(parts)!, hide)
  // small sick-yellow eyes with a slit, sunk under the brow
  const eyes = [-1, 1].flatMap((s) => {
    const x = s * (EYE.x + 0.1)
    return [
      finish(new THREE.SphereGeometry(0.46, 20, 14).scale(0.55, 0.8, 1.1).translate(x, EYE.y, EYE.z), '#c9a43a', 1),
      finish(new THREE.SphereGeometry(0.24, 16, 12).scale(0.7, 1.4, 0.32).translate(x + s * 0.13, EYE.y, EYE.z + 0.06), '#040201', 1),
    ]
  })
  mesh(mergeGeometries(eyes)!, bend(new THREE.MeshBasicMaterial({ vertexColors: true })))
  // what is left of the submarine before yours, still stuck in the lower teeth
  const scrap = new THREE.PlaneGeometry(2.5, 0.75, 8, 1).rotateX(-0.35).rotateZ(0.22).translate(1.5, MID + 0.75, HINGE + 6.1)
  scrap.setAttribute('aJaw', new THREE.BufferAttribute(new Float32Array(scrap.attributes.position.count).fill(-1), 1))
  const plate = canvasTexture(640, 190, (g, w, h) => {
    g.fillStyle = '#c98f22'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#6b2418'; g.textAlign = 'center'; g.font = `112px ${DISPLAY}`
    g.fillText('MATSYA-01', w / 2, 132, 590)
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(60,34,16,${0.1 + (i % 5) * 0.08})`; g.beginPath(); g.arc((i * 97) % w, (i * 61) % h, 3 + (i % 9), 0, 7); g.fill() }
  })
  mesh(scrap, bend(new THREE.MeshStandardMaterial({ map: plate, roughness: 0.7, side: THREE.DoubleSide })))
  return { group, uGape }
}
