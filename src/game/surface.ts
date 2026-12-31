import * as THREE from 'three'
import { picture } from './warm'

/** What stone and metal look like after a few hundred years on the sea floor.
 *  Shared by everything the city is built from, and by the creatures past the sign. */

export const NOISE = `
  float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
      mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`

/** Three sizes of blotch in one picture, so stains cost one look-up per pixel. */
const uBlotch = { value: null as THREE.Texture | null }
export function blotch() {
  if (uBlotch.value) return uBlotch
  const N = 256, d = new Uint8Array(N * N * 4), s = (x: number, y: number, n: number, o: number) => {
    const h = (i: number, j: number) => { const v = Math.sin((i % n) * 127.1 + (j % n) * 311.7 + o * 74.7) * 43758.5453; return v - Math.floor(v) }
    const X = (x / N) * n, Y = (y / N) * n, i = Math.floor(X), j = Math.floor(Y), e = (f: number) => f * f * (3 - 2 * f), u = e(X - i), v = e(Y - j)
    return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) [16, 64, 128].forEach((n, c) => { d[(y * N + x) * 4 + c] = s(x, y, n, c) * 255 })
  const t = new THREE.DataTexture(d, N, N)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  uBlotch.value = t
  return uBlotch
}

/** Two photographed surfaces, packed: slope in red and green, lightness in blue.
 *  Laid on from three sides, so nothing stretches however big the thing is. */
export const LAID = `
  vec4 laid(sampler2D m, vec3 p, vec3 w){
    // most walls face one way: only look from the sides that show
    vec3 a=vec3(.5), b=a, c=a;
    if(w.x>.02) a=texture2D(m,p.zy).rgb; if(w.y>.02) b=texture2D(m,p.xz).rgb; if(w.z>.02) c=texture2D(m,p.xy).rgb;
    vec2 A=a.rg*2.-1., B=b.rg*2.-1., C=c.rg*2.-1.;
    return vec4(-(w.x*vec3(0.,A.y,A.x)+w.y*vec3(B.x,0.,B.y)+w.z*vec3(C.x,C.y,0.)), w.x*a.b+w.y*b.b+w.z*c.b); }
  vec3 sides(vec3 n){ vec3 w=max(pow(abs(n),vec3(4.))-.03,0.); float t=w.x+w.y+w.z; return t>0. ? w/t : vec3(0.,1.,0.); }`
/** tilt the normal by a slope given in the model's own space */
export const TILT = `
  vec3 tilt(vec3 n, vec3 slope, vec3 at, vec3 view, float face){
    vec3 px=dFdx(view), py=dFdy(view), r1=cross(py,n), r2=cross(n,px); float det=dot(px,r1)*face;
    vec3 r=abs(det)*n-sign(det)*(dot(slope,dFdx(at))*r1+dot(slope,dFdy(at))*r2);
    // seen exactly edge-on there is nothing to tilt; one bad pixel here would be smeared over the screen by the glow
    float l=length(r); return l>0.&&l<1e9 ? r/l : (dot(n,n)>.5 ? n : vec3(0.,0.,1.)); }`


/* ---- photographed surfaces: flat grey until the pictures arrive ---- */
export const flat = () => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; return t }
export const surfaces = { uMarble: { value: flat() as THREE.Texture }, uPatina: { value: flat() as THREE.Texture }, uCrust: { value: flat() as THREE.Texture }, uEnamel: { value: flat() as THREE.Texture } }
export async function loadSurfaces(renderer: THREE.WebGLRenderer, lite: boolean) {
  const dir = lite ? '/models/lite/' : '/models/'
  const names = [['uMarble', 'marble'], ['uPatina', 'patina'], ['uCrust', 'crust'], ['uEnamel', 'enamel']] as const, got = await Promise.all(names.map(([, n]) => picture(`${dir}${n}.webp`)))
  for (const [i, t] of got.entries()) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = lite ? 2 : 4
    renderer.initTexture(t)
    surfaces[names[i][0]].value = t
    await new Promise((r) => setTimeout(r, 20))
  }
}

const STONE = `
  { vec3 w=sides(oN), up=inverseTransformDirection(normal,viewMatrix);
    vec3 q=vec3(texture2D(uN,oP.xz*.017+oP.y*vec2(.013,.019)).r, texture2D(uN,vec2(oP.x+oP.z,oP.y*.12)*.09).g, texture2D(uN,oP.xz*.21+oP.y*vec2(.17,.13)).b);
    float side=1.-smoothstep(.25,.8,abs(up.y)), near=smoothstep(70.,8.,length(vViewPosition)), may=q.x*.42+q.z*.2-.02*side;
    // fine grain only where it can be made out, shells only where they can grow
    vec4 a=laid(uMarble,oP*.19,w), b=vec4(0.,0.,0.,.5), c=b;
    if(near>.0) b=mix(b,laid(uMarble,oP*.83+.31,w),smoothstep(0.,.15,near));
    if(may>.2) c=laid(uCrust,oP*.34,w);
    // cracks and pits hold dirt, worn faces stay pale
    diffuseColor.rgb*=mix(.5,1.2,smoothstep(.12,.8,a.w))*mix(.78,1.13,b.w);
    // growth: runs down walls in streaks, and lies in the shade
    float run=smoothstep(.45,.85,q.y*.75+q.z*.25)*side, moss=smoothstep(.46,.8,q.x*.6+(1.-a.w)*.35+q.z*.15);
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.46,.66,.5),clamp(run*.7+moss*.75,0.,.9));
    // lime and shell, in patches
    float shell=smoothstep(.56,.68,may+c.w*.4)*step(.2,may);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.41,.35)*(.45+.9*c.w),shell*.7);
    float silt=smoothstep(.5,.98,up.y+(q.z-.5)*.5)*.62;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.33,.27)*(.78+.4*q.z),silt);
    vec3 slope=(a.xyz*.95+b.xyz*.42)*(1.-silt*.7)+c.xyz*1.5*shell;
    normal=tilt(normal,slope*near,oP*uSize,-vViewPosition,faceDirection); }`

const METAL = `
  { vec3 w=sides(oN), up=inverseTransformDirection(normal,viewMatrix);
    vec3 q=vec3(texture2D(uN,oP.xz*.031+oP.y*vec2(.027,.035)).r, texture2D(uN,vec2(oP.x+oP.z,oP.y*.1)*.16).g, texture2D(uN,oP.xz*.4+oP.y*vec2(.3,.23)).b);
    float near=smoothstep(70.,8.,length(vViewPosition)), may=q.x*.42+q.z*.16;
    vec4 a=laid(uPatina,oP*.27,w), b=vec4(0.,0.,0.,.5), c=b;
    if(near>.0) b=mix(b,laid(uPatina,oP*1.07+.4,w),smoothstep(0.,.15,near));
    if(may>.2) c=laid(uCrust,oP*.5,w);
    // verdigris eats in from the hollows and follows the water down
    green=smoothstep(.36,.62,a.w*.45+b.w*.2+q.x*.3+q.y*.16-.1+.1*smoothstep(.2,.9,up.y));
    float g=dot(diffuseColor.rgb,vec3(.3,.55,.15)); vec3 raw=diffuseColor.rgb*mix(.55,1.1,b.w);
    vec3 salt=mix(vec3(.05,.17,.145),vec3(.25,.45,.38),smoothstep(.25,.85,b.w*.6+a.w*.4))*(.55+g*1.3);
    diffuseColor.rgb=mix(raw,salt,green*.78);
    float shell=smoothstep(.6,.7,may+c.w*.42)*step(.2,may); shelled=shell;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.36,.3)*(.4+.9*c.w),shell*.75);
    float silt=smoothstep(.7,1.,up.y+(q.z-.5)*.4)*.5;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.31,.26)*(.78+.4*q.z),silt);
    green=max(max(green*.9,shell),silt);
    vec3 slope=(a.xyz*.35+b.xyz*.3)*(.35+.65*green)+c.xyz*1.6*shell;
    normal=tilt(normal,slope*near,oP*uSize,-vViewPosition,faceDirection);
    metalnessFactor=mix(.86,.04,green); roughnessFactor=mix(.3+.22*b.w,.88,green); }`

const PAINT = `
  { vec3 w=sides(oN);
    vec3 q=vec3(texture2D(uN,oP.xz*.05+oP.y*vec2(.04,.053)).r, texture2D(uN,vec2(oP.x+oP.z,oP.y*.09)*.28).g, texture2D(uN,oP.xz*.6+oP.y*vec2(.4,.33)).b);
    // a photographed coat of old enamel: how sound it is in w, and where it has lifted
    vec4 a=laid(uEnamel,oP*.31,w); float up=inverseTransformDirection(normal,viewMatrix).y;
    float t=mix(.05,.52,smoothstep(.42,.85,q.x*.75+q.z*.25)), chip=1.-smoothstep(t-.045,t+.05,a.w), run=smoothstep(.6,.95,q.y*.8+q.x*.25)*(1.-smoothstep(.3,.9,abs(up)));
    diffuseColor.rgb*=mix(.66,1.04,smoothstep(.2,.7,q.x*.6+q.z*.4));
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.38,.2),max(smoothstep(t+.26,t,a.w)*.8,run*.6));
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.03,.015,.01),vec3(.17,.062,.02),q.z),chip);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.31,.26),smoothstep(.8,1.,up+(q.z-.5)*.3)*.3);
    normal=tilt(normal,a.xyz*(.12+.5*chip)*smoothstep(60.,8.,length(vViewPosition)),oP*uSize,-vViewPosition,faceDirection);
    roughnessFactor=mix(roughnessFactor+.12*q.x,.92,max(chip,run*.6)); }`

/** phones get one look-up of each picture instead of two */
let cheap = false
export const goEasy = (on: boolean) => { cheap = on }

/** Wear a material the way its kind wears. The pattern sticks to the object, so things may move. */
export function aged<T extends THREE.MeshStandardMaterial>(m: T, kind: 'stone' | 'metal' | 'paint'): T {
  const wet = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    wet.call(m, s, r)
    Object.assign(s.uniforms, surfaces, { uN: blotch() })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 oP,oN; varying float uSize;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\noP=position; oN=normal; uSize=length(modelMatrix[0].xyz);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 oP,oN; varying float uSize; uniform sampler2D uN,uMarble,uPatina,uCrust,uEnamel; float green,shelled;${LAID}${TILT}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${{ stone: STONE, metal: METAL, paint: PAINT }[kind].replace(/if\(near>\.0\)[^;]*;/, (x) => (cheap ? 'b=a;' : x))}`)
  }
  m.customProgramCacheKey = () => 'aged' + kind
  return m
}
