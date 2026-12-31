import * as THREE from 'three'
import { DISPLAY, burn, sea, underwaterMaterial, type Kit } from './kit'
import { TILT, aged, blotch, surfaces } from './surface'

/** Everything in the city that carries words. Nothing is printed: letters are cut into the marble,
 *  engraved in brass, or stencilled on steel, and then the sea has had its turn with them. */

type G = CanvasRenderingContext2D
export interface Line { text: string; x: number; y: number; size: number; max: number; font?: string; weight?: string; track?: number; /** letters that have fallen off */ gone?: number[]; /** how much heavier than the typeface, in shares of its size */ bold?: number }

/** chance of its own, so that rewording a sign never moves a rock */
let seed = 99
const rnd = (a: number, b: number) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a) }

/** Set out one letter at a time, by a hand that is good but not a machine. */
function letters(g: G, l: Line, wobble: number, each: (put: (how: 'fillText' | 'strokeText') => void, i: number, size: number) => void) {
  const track = l.track ?? 0
  let size = l.size
  const wide = () => { g.font = `${l.weight ?? ''} ${size}px ${l.font ?? DISPLAY}`; return g.measureText(l.text).width + track * size * (l.text.length - 1) }
  while (wide() > l.max && size > 8) size -= 2
  const left = l.x - wide() / 2
  g.textAlign = 'left'; g.textBaseline = 'middle'
  for (let i = 0; i < l.text.length; i++) {
    const c = l.text[i], x = left + g.measureText(l.text.slice(0, i)).width + track * size * i, w = g.measureText(c).width
    const dx = rnd(-1, 1) * wobble * size * 0.5, dy = rnd(-1, 1) * wobble * size, turn = rnd(-1, 1) * wobble * 0.7
    if (c === ' ') continue
    each((how) => { g.save(); g.translate(x + w / 2 + dx, l.y + dy); g.rotate(turn); g[how](c, -w / 2, 0); g.restore() }, i, size)
  }
}

const texture = (w: number, h: number, draw: (g: G, w: number, h: number) => void) => {
  const c = document.createElement('canvas')
  c.width = Math.round(w); c.height = Math.round(h)
  draw(c.getContext('2d')!, c.width, c.height)
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = 8
  return t
}

/** How deep the chisel went, in red: nothing at the edge of a stroke, most along its middle. */
export const cut = (w: number, h: number, px: number, lines: (w: number, h: number) => Line[], rule = 0.07, deep = 0.045) => texture(w * px, h * px, (g, W, H) => {
  const D = deep * px, STEPS = 14, all = lines(W, H), start = seed
  const border = () => { const m = rule * H; g.strokeRect(m, m, W - 2 * m, H - 2 * m) }
  g.lineJoin = 'round'
  g.fillStyle = g.strokeStyle = '#ff0000'
  for (const l of all) letters(g, l, 0.012, (put) => put('fillText'))
  if (rule) { g.lineWidth = D * 0.9; border() }
  // from the middle of each stroke out to its edge, shallower every time
  g.globalCompositeOperation = 'source-atop'
  const red = (v: number) => `rgb(${Math.round(255 * Math.max(0, v))},0,0)`, B = (l: Line, size: number) => (l.bold ?? 0.02) * size
  for (let i = STEPS; i > 0; i--) {
    seed = start
    g.lineWidth = (2 * D * i) / STEPS
    for (const l of all) letters(g, l, 0.012, (put, _, size) => { const b = B(l, size); g.strokeStyle = red((b + (D * (i - 0.5)) / STEPS) / (b + D)); put('strokeText') })
  }
  if (rule) for (let i = 5; i > 0; i--) { g.strokeStyle = red(0.13 * (6 - i)); g.lineWidth = D * 0.18 * i; border() }
  // and on past the outline, for strokes heavier than the typeface has them
  g.globalCompositeOperation = 'destination-over'
  for (let i = 1; i <= 6; i++) {
    seed = start
    for (const l of all) letters(g, l, 0.012, (put, _, size) => { const b = B(l, size); g.strokeStyle = red((b * (1 - (i - 0.5) / 6)) / (b + D)); g.lineWidth = (2 * b * i) / 6; put('strokeText') })
  }
  g.fillStyle = '#000'
  g.fillRect(0, 0, W, H)
})

/** Red: where the second coat of paint went. Green: where rust has had an easy start.
 *  `bolts` in shares of the width and height; `seams` likewise, across. */
export const stencil = (w: number, h: number, px: number, lines: (w: number, h: number) => Line[], o: { bolts?: [number, number][]; seams?: number[]; hazard?: number; frame?: number } = {}) => texture(w * px, h * px, (g, W, H) => {
  g.fillStyle = '#000'
  g.fillRect(0, 0, W, H)
  g.fillStyle = g.strokeStyle = '#ff0000'
  if (o.hazard) {
    const b = o.hazard * H, step = b * 1.75
    g.save(); g.beginPath(); g.rect(0, 0, W, b); g.rect(0, H - b, W, b); g.clip()
    for (const y of [0, H - b]) for (let x = -b; x < W + b; x += step) { const j = rnd(-0.03, 0.03) * b; g.beginPath(); g.moveTo(x + j, y + b); g.lineTo(x + step / 2 + j, y + b); g.lineTo(x + step / 2 + b + j, y); g.lineTo(x + b + j, y); g.fill() }
    g.restore()
  }
  if (o.frame) { g.lineWidth = o.frame * H; const m = o.frame * H * 1.6; g.strokeRect(m, m, W - 2 * m, H - 2 * m) }
  for (const l of lines(W, H)) letters(g, l, 0.016, (put, i) => { g.fillStyle = l.gone?.includes(i) ? '#480000' : '#ff0000'; put('fillText') })
  // overspray: a faint mist where the stencil did not lie flat
  g.globalCompositeOperation = 'lighter'
  const spot = (x: number, y: number, r: number, a: number) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(0,255,0,${a})`); q.addColorStop(1, 'rgba(0,255,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r) }
  const run = (x: number, y: number, wide: number, long: number, a: number) => { const q = g.createLinearGradient(0, y, 0, y + long); q.addColorStop(0, `rgba(0,255,0,${a})`); q.addColorStop(1, 'rgba(0,255,0,0)'); g.fillStyle = q; g.fillRect(x - wide / 2, y, wide, long) }
  const edge = H * 0.09
  for (const [x0, y0, x1, y1] of [[0, 0, 0, edge], [0, H, 0, H - edge * 1.7], [0, 0, edge, 0], [W, 0, W - edge, 0]]) { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(0,255,0,.55)'); q.addColorStop(1, 'rgba(0,255,0,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H) }
  for (const s of o.seams ?? []) { const x = s * W, q = g.createLinearGradient(x - edge * 0.6, 0, x + edge * 0.6, 0); q.addColorStop(0, 'rgba(0,255,0,0)'); q.addColorStop(0.5, 'rgba(0,255,0,.6)'); q.addColorStop(1, 'rgba(0,255,0,0)'); g.fillStyle = q; g.fillRect(x - edge, 0, edge * 2, H) }
  for (const [bx, by] of o.bolts ?? []) { spot(bx * W, by * H, H * 0.07, 0.8); for (let i = 0; i < 3; i++) run(bx * W + rnd(-0.02, 0.02) * H, by * H, rnd(0.01, 0.03) * H, rnd(0.12, 0.45) * H, rnd(0.2, 0.5)) }
  for (let i = 0; i < 9; i++) spot(rnd(0, W), rnd(0, H), rnd(0.1, 0.35) * H, rnd(0.08, 0.3))
})

const HEAD = `varying vec2 vI; uniform sampler2D uInk; uniform vec2 uDim; uniform vec3 uSX,uSY,uCol,uSec; uniform float uGlow,uLamps;
  float ink(vec2 p){ return texture2D(uInk,p).r; }`
/** slope of the cut, in the space the thing was modelled in */
const GROOVE = (deep: string, rag: string) => `
    vec2 M=vI*uDim, e=1.3/vec2(textureSize(uInk,0)), v=vI+(texture2D(uN,M*.9).gb-.5)*${rag}/uDim;
    float d=ink(v); vec2 gr=vec2(ink(v+vec2(e.x,0.))-ink(v-vec2(e.x,0.)), ink(v+vec2(0.,e.y))-ink(v-vec2(0.,e.y)))/(2.*e*uDim);
    vec3 fall=-(uSX*gr.x+uSY*gr.y)*${deep};`

const STONE = `{ ${GROOVE('.042', '.012')}
    normal=tilt(normal,fall,oP*uSize,-vViewPosition,faceDirection);
    // silt and algae lie in the cuts, the arrises have crumbled a little
    float dirt=smoothstep(.02,.26,d), g=texture2D(uN,M*.35).b;
    diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.03,.055,.05),vec3(.09,.11,.085),g),dirt);
    roughnessFactor=mix(roughnessFactor,1.,dirt); }`

const BRASS = `{ ${GROOVE('.02', '.008')}
    vec3 q=texture2D(uN,M*.21+uOff).rgb, a=texture2D(uPatina,M*.33+uOff).rgb, b=texture2D(uPatina,M*1.3+uOff.yx).rgb;
    vec2 rim=min(vI,1.-vI)*uDim; float hem=smoothstep(.3,.0,min(rim.x,rim.y));
    float gone=smoothstep(.5,.72,q.r*.3+q.g*.12+(1.-b.b)*.22+a.b*.2+hem*.26+smoothstep(0.,.3,d)*.05), dull=smoothstep(.3,.75,q.g*.5+a.b*.5);
    diffuseColor.rgb=uCol*mix(.62,1.12,b.b)*mix(vec3(1.),vec3(.5,.36,.24),dull*.75);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.05,.15,.125),vec3(.22,.4,.33),b.b)*(.6+.6*q.b),gone*.85);
    // what is left of the black wax in the letters
    float wax=smoothstep(.03,.22,d)*(1.-.25*smoothstep(.72,.8,q.b*.6+b.b*.4));
    diffuseColor.rgb=mix(diffuseColor.rgb,uSec,wax);
    normal=tilt(normal,fall-(uSX*(a.r-.5)+uSY*(a.g-.5))*.12-(uSX*(b.r-.5)+uSY*(b.g-.5))*.16*(1.+gone),oP*uSize,-vViewPosition,faceDirection);
    metalnessFactor=mix(.72,.03,max(gone,wax)); roughnessFactor=mix(.34+.24*b.b+.12*dull,.9,max(gone,wax*.8)); }`

const ENAMEL = `{ vec2 M=vI*uDim+uOff; vec4 k=texture2D(uInk,vI); vec3 q=texture2D(uN,M*.052).rgb, r=texture2D(uN,M*vec2(.5,.035)).rgb;
    vec3 a=texture2D(uEnamel,M*.13).rgb, b=texture2D(uEnamel,M.yx*.41+.3).rgb;
    float sound=a.b*.62+b.b*.38, t=mix(.13,.66,clamp(k.g+(q.r-.55)*.35,0.,1.)), rust=1.-smoothstep(t-.035,t+.045,sound);
    // the letters are a second, thinner coat: it lets go sooner, and the first shows through
    float c=texture2D(uEnamel,M*.29+.6).b*.55+b.b*.45, coat=smoothstep(.36,.62,k.r+(b.b-.5)*.12)*smoothstep(.15,.24,c-k.g*.12), ghost=smoothstep(.12,.26,k.r)*.3+smoothstep(.01,.3,k.r)*.12;
    vec3 paint=uCol*mix(.66,1.06,q.g*.55+q.b*.45)*mix(1.,.72,ghost);
    paint=mix(paint,uSec*(.8+.5*q.b),coat);
    paint*=mix(vec3(1.),vec3(.52,.44,.34),smoothstep(.5,.85,r.g*.7+q.r*.4)*.75);
    // rust bleeds into the paint around it
    paint=mix(paint,paint*vec3(.62,.36,.18)+vec3(.018,.006,.0),smoothstep(t+.24,t,sound)*.85);
    vec3 iron=mix(vec3(.03,.014,.01),vec3(.2,.07,.02),smoothstep(.1,.75,b.b*.6+q.b*.5));
    diffuseColor.rgb=mix(paint,iron,rust);
    // life settles on it too
    float moss=smoothstep(.62,.86,q.r*.6+r.b*.3+k.g*.18); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.06,.042)*(.5+q.b),moss*.7);
    normal=tilt(normal,-(uSX*(a.r-.5)+uSY*(a.g-.5))*(.25+.55*rust)-(uSX*(b.r-.5)+uSY*(b.g-.5))*(.12+.6*rust),oP*uSize,-vViewPosition,faceDirection);
    roughnessFactor=mix(.4+.2*q.g+.1*coat,.95,max(rust,moss)); }`

export interface Look { kind: 'stone' | 'brass' | 'enamel'; w: number; h: number; col: string; second?: string; glow?: number; /** lamps in a row above it */ lamps?: number; /** which way the words run and stand, where the shape was modelled */ along?: THREE.Vector3; up?: THREE.Vector3 }
export function lettered(ink: THREE.Texture, o: Look) {
  const { kind } = o
  let m = new THREE.MeshStandardMaterial({ color: kind === 'stone' ? o.col : '#fff', roughness: kind === 'stone' ? 0.9 : 0.5, envMap: sea(), envMapIntensity: kind === 'stone' ? 0.35 : kind === 'brass' ? 1.5 : 0.6 })
  underwaterMaterial(m)
  if (kind === 'stone') m = aged(m, 'stone')
  const before = m.onBeforeCompile
  const own = {
    uInk: { value: ink }, uDim: { value: new THREE.Vector2(o.w, o.h) }, uSX: { value: o.along ?? new THREE.Vector3(1, 0, 0) }, uSY: { value: o.up ?? new THREE.Vector3(0, 1, 0) },
    uCol: { value: new THREE.Color(o.col) }, uSec: { value: new THREE.Color(o.second ?? '#1a120a') }, uGlow: { value: o.glow ?? 0.1 }, uLamps: { value: o.lamps ?? 0 }, uOff: { value: new THREE.Vector2(rnd(0, 9), rnd(0, 9)) },
  }
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r)
    Object.assign(s.uniforms, own, surfaces, { uN: blotch() })
    const bare = kind !== 'stone'
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vI;${bare ? 'varying vec3 oP; varying float uSize;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvI=uv;${bare ? 'oP=position; uSize=length(modelMatrix[0].xyz);' : ''}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}${bare ? `varying vec3 oP; varying float uSize; uniform sampler2D uN,uPatina,uEnamel;${TILT}` : ''} uniform vec2 uOff;`)
      .replace('#include <clearcoat_normal_fragment_begin>', `${{ stone: STONE, brass: BRASS, enamel: ENAMEL }[kind]}\n#include <clearcoat_normal_fragment_begin>`)
      // a little of the water's own light, from above, so the words can be read and still have a shape
      .replace('#include <opaque_fragment>', `vec3 beam=vec3(1.);
        if(uLamps>0.){ float x=(fract(vI.x*uLamps)-.5)*uDim.x/uLamps, y=(1.-vI.y)*uDim.y; beam=vec3(1.,.8,.52)*(.12+2.3*exp(-x*x/(1.2+y*1.5))*exp(-y*.34)); }
        outgoingLight+=diffuseColor.rgb*beam*uGlow*clamp(.7+.9*inverseTransformDirection(normal,viewMatrix).y,.15,1.6);
#include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'sign' + kind
  return m
}

/** a flat face for the words, set where the kit is standing, so that marble runs on from the marble around it */
export function face(k: Kit, ink: THREE.Texture, o: Look, x: number, y: number, z: number, rx = 0, ry = 0) {
  const at = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0)).setPosition(x, y, z).premultiply(k.m)
  const g = new THREE.PlaneGeometry(o.w, o.h).applyMatrix4(at), s = new THREE.Vector3().setFromMatrixColumn(at, 0).length()
  const m = new THREE.Mesh(g, lettered(ink, { ...o, along: new THREE.Vector3().setFromMatrixColumn(at, 0).divideScalar(s * s), up: new THREE.Vector3().setFromMatrixColumn(at, 1).divideScalar(s * s) }))
  m.receiveShadow = true
  k.group.add(m)
  return m
}

/** words in marble */
export function carved(k: Kit, w: number, h: number, title: string, sub: string, x: number, y: number, z: number, col: string, glow = 0.12, px = 230) {
  burn(42088)
  const t = cut(w, h, px, (W, H) => [
    { text: title, x: W / 2, y: H * (sub ? 0.43 : 0.52), size: H * (sub ? 0.5 : 0.62), max: W * 0.82, track: 0.02, bold: 0.028 },
    ...(sub ? [{ text: sub, x: W / 2, y: H * 0.77, size: H * 0.18, max: W * 0.78, track: 0.08, bold: 0.045 }] : []),
  ], 0.075, Math.min(0.045, h * 0.024))
  return face(k, t, { kind: 'stone', w, h, col, glow }, x, y, z)
}
/** words in brass, with the four screws that hold the plate */
export function engraved(k: Kit, w: number, h: number, lines: (w: number, h: number) => Line[], x: number, y: number, z: number, o: { col?: string; glow?: number; rx?: number; px?: number; screws?: boolean } = {}) {
  const m = face(k, cut(w, h, o.px ?? 220, lines, 0.09, 0.024), { kind: 'brass', w, h, col: o.col ?? '#a9834a', second: '#0d0a07', glow: o.glow ?? 0.14 }, x, y, z, o.rx)
  if (o.screws !== false) for (const a of [-1, 1]) for (const b of [-1, 1]) k.ball(Math.min(0.055, h * 0.045), '#6f5226', x + a * (w / 2 - h * 0.05), y + b * (h / 2 - h * 0.05), z, 'metal', 1, 1, 0.5)
  return m
}
/** the brass on the front of a treasure chest */
export function nameplate(k: Kit, title: string, stack: string[]) {
  burn(42088)
  k.box(4.9, 1.42, 0.08, '#a67a38', 0, 0.94, 0.09, 'metal', 0.03)
  engraved(k, 4.7, 1.24, (W, H) => [
    { text: title, x: W / 2, y: H * 0.43, size: H * 0.5, max: W * 0.84, track: 0.02, bold: 0.024 },
    { text: stack.slice(0, 3).join(' · ').toUpperCase(), x: W / 2, y: H * 0.76, size: H * 0.2, max: W * 0.84, track: 0.05, bold: 0.05 },
  ], 0, 0.94, 0.135)
}
