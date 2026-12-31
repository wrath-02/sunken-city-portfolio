import * as THREE from 'three'
import { LOST } from '../content'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { STENCIL, Kit, canvasTexture, uTime } from './kit'
import { BRONZE, subBody } from './parts'
import { WRECK, floorAt } from './layout'
import { MEGA, type buildMega } from './mega'
import { sink, type Part } from './real'
import { picture, type Warm } from './warm'
import { LAID, NOISE, TILT, blotch, surfaces } from './surface'
import type { Solid } from './world'

/** The three things past the last line, made from real ones: a shark sculpted into a
 *  megalodon and given real megalodon teeth, a scanned eel goby, and the first
 *  submarine under a tooth the size of a house. Sources in public/models/CREDITS.md. */

type P3 = [number, number, number]
const v3 = (p: P3) => new THREE.Vector3(...p)

/* ----------------------------------------------------------- megalodon --- */
/** old wounds: middle, direction along them, how long, how many side by side, how far apart */
const SCARS: [P3, P3, number, number, number][] = [
  [[3.6, 3.4, 8.6], [-0.35, 0.55, 0.75], 3.6, 3, 0.55], [[-2.2, 4.4, 9.6], [0.75, -0.15, 0.6], 3.2, 2, 0.6], [[-5.4, 1.2, 5.5], [0.1, 0.5, -0.86], 4.2, 4, 0.6],
  [[6, 1.5, -2], [0.05, 0.35, -0.93], 6.5, 3, 1.05], [[-6.2, 3.5, -7], [0.1, -0.3, -0.95], 7.5, 2, 1.3], [[4.6, -2.6, 6.6], [0.2, 0.35, 0.9], 2.6, 3, 0.45], [[5, 4.6, -12], [-0.1, 0.5, -0.86], 6, 2, 1.2], [[-3.4, -1.7, 11.2], [0.72, -0.3, 0.55], 2.1, 3, 0.36],
  [[-2.6, 2.5, 12.3], [0.35, 0.8, -0.45], 2.8, 2, 0.5],
]
const f1 = (n: number) => n.toFixed(3), V3 = (p: P3) => `vec3(${p.map(f1).join()})`

/** Her face. A shark's mouth is a flat line and its eyes sit out on the sides; hers curls up
 *  at the corners, and the eyes look straight ahead from deep under a brow. */
const SMILE = 3.5, EYE = { x: 3.1, y: 2.75, z: 10.9, r: 0.46 }
const ease = THREE.MathUtils.smoothstep
/** how far the mouth line is lifted at this distance from the middle */
const grin = (x: number) => SMILE * Math.pow(ease(x, 0.4, 6.4), 1.3) - 0.7
function face(p: THREE.Vector3) {
  const side = Math.sign(p.x) || 1, x = Math.abs(p.x), front = ease(p.z, 2, 6.5)
  if (!front) return p
  const bell = (d: number, w: number) => Math.exp(-(d * d) / (w * w))
  // the mouth: corners up, middle a little down, cheeks pushed out above them
  p.z += front * 0.8 * bell(x - 4.7, 1.4) * bell(p.y - 0.3, 1)
  p.y += front * grin(x) * (1 - ease(p.y, -1, 4.6)) * ease(p.y, -9, -2.5)
  // a high round forehead
  p.y += front * 1.9 * ease(p.y, 2.8, 6) * (1 - ease(x, 3, 6.5))
  // and full temples, so the cheeks do not end in points
  p.x += front * side * (1.5 * ease(x, 2.6, 5) * bell(p.y - 5.2, 1.6) - 1.7 * ease(x, 4.6, 7.8) * bell(p.y - 2.6, 2.2))
  // the sockets, and a heavy ridge above each that runs down towards the nose
  const dx = x - EYE.x, dy = p.y - EYE.y, brow = dy - 0.85 - dx * 0.42, within = 1 - ease(x, 4, 5.2)
  p.z -= front * 2 * Math.exp(-Math.pow((dx * dx) / 1.35 + (dy * dy) / 1, 1.5))
  p.z += front * 0.95 * bell(brow, 0.5) * ease(x, 0.7, 1.9) * within
  p.y -= front * 0.4 * bell(brow, 0.7) * bell(dx + 0.4, 1.3)
  p.x -= front * side * 0.3 * bell(dx, 1.5) * bell(dy, 1.5)
  return p
}
/** move every point of a shape through face(), and turn its normals to match */
function reface(g: THREE.BufferGeometry) {
  const P = g.attributes.position, N = g.attributes.normal, E = 0.02
  const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), J = new THREE.Matrix3()
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i)
    if (p.z < 2) continue
    const o = face(p.clone())
    a.set(p.x + E, p.y, p.z); b.set(p.x, p.y + E, p.z); c.set(p.x, p.y, p.z + E)
    face(a).sub(o); face(b).sub(o); face(c).sub(o)
    J.set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z).invert().transpose()
    n.fromBufferAttribute(N, i).applyMatrix3(J).normalize()
    P.setXYZ(i, o.x, o.y, o.z); N.setXYZ(i, n.x, n.y, n.z)
  }
  return g
}

function megalodon(skin: THREE.Mesh, tooth: THREE.Mesh, far: THREE.Mesh, uHide: { value: THREE.Texture }, uCrust: { value: THREE.Texture }, env: THREE.Texture, mega: ReturnType<typeof buildMega>, lite: boolean) {
  const { uGape, uHaze } = mega
  const HEAD = `
    attribute vec2 aBite; uniform float uGape,uT; varying vec3 vO;
    mat2 turn(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
    float lift(){ return aBite.y*uGape*.36-aBite.x*uGape*.72; }`
  const bend = (m: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial, key: string, frag: (s: string) => string) => {
    m.onBeforeCompile = (s) => {
      const inner = key === 'hide', eye = key === 'eye'
      Object.assign(s.uniforms, { uGape, uHaze, uT: uTime, uHide, uCrust, uN: blotch(), uEyes, uStare, uGrin, uShow })
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}${inner ? 'attribute vec2 aIn; varying float vIn;' : eye ? 'varying float vLook;' : ''}`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.yz=turn(lift())*objectNormal.yz;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vO=position; ${inner ? 'vIn=aIn.x;' : ''}
          { vec2 k=vec2(-1.2,3.); transformed.yz=k+turn(lift())*(transformed.yz-k); }
          { // a body this long is slow: the bend starts behind the gills and runs down to the tail
            float tl=clamp((2.-position.z)/42.,0.,1.), w=sin(position.z*.105+uT*1.75);
            transformed.x+=w*tl*tl*5.2; }`)
      if (eye) s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        { vec3 ax=vec3(0.,-.1,.99); ax.yz=turn(lift())*ax.yz; vLook=dot(normalize(mat3(modelViewMatrix)*ax),normalize(-mvPosition.xyz)); }`)
      s.fragmentShader = frag(s.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vO; uniform float uHaze,uGape,uT,uEyes,uStare,uGrin; uniform vec2 uShow; uniform sampler2D uHide,uCrust,uN;${NOISE}${LAID}${TILT}`)
        .replace('#include <fog_fragment>', key === 'eye' ? '' : 'float murk=fogDensity*uHaze*vFogDepth; gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-murk*murk));' + (key === 'tooth' ? '\n// the smile, just barely, where the haze hides everything else\ngl_FragColor.rgb+=diffuseColor.rgb*vec3(.55,.95,1.)*uGrin*smoothstep(5.,10.,vO.z)*(.35+.65*max(0.,normal.z));' : '')))
    }
    m.customProgramCacheKey = () => 'meg' + key
    return m
  }
  const uEyes = { value: 1 }, uStare = { value: 0 }, uGrin = { value: 0 }, uShow = { value: new THREE.Vector2(1, 1) }
  const group = new THREE.Group()
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; group.add(o); return o }

  /* ---- hide ---- */
  const from = skin.material as THREE.MeshStandardMaterial
  from.map!.anisotropy = 8
  const hide = new THREE.MeshStandardMaterial({ map: from.map, normalMap: from.normalMap, normalScale: new THREE.Vector2(1.7, 1.7), roughness: 0.52, envMap: env, envMapIntensity: 0.32, side: THREE.DoubleSide })
  const scars = SCARS.map(([c, d, l, n, gap]) => {
    const D = v3(d).normalize(), out = new THREE.Vector3(c[0], c[1] * 0.8, 0).normalize(), U = new THREE.Vector3().crossVectors(D, out).normalize()
    return `gash(${V3(c)},${V3(D.toArray() as P3)},${V3(U.toArray() as P3)},${f1(l)},${f1(n)},${f1(gap)},hurt,cut);`
  }).join('\n')
  bend(hide, 'hide', (s) => s
    .replace('varying vec3 vO;', 'varying vec3 vO; varying float vIn;')
    .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>
      // a few cuts side by side, ragged, closed over with pale tissue
      void gash(vec3 c, vec3 d, vec3 u, float len, float n, float gap, inout float hurt, inout float cut){
        vec3 q=vO-c; if(dot(q,q)>len*len*1.3) return;
        float a=dot(q,d)/len, b=dot(q,u)+(texture2D(uN,vec2(a*.21,c.x*.13)).r-.5)*.3+a*a*.18, i=floor(b/gap+n*.5);
        if(i<0.||i>=n) return;
        float e=(fract(b/gap+n*.5)-.5)*gap, reach=.45+.53*fract(i*.618+c.z*.31), w=min(.11,gap*.2)*(1.-smoothstep(.2,1.,abs(a)/reach))*(.6+.8*texture2D(uN,vec2(a*.5+i*.2,c.y*.1)).r);
        float near=1.-smoothstep(w*.4,w*2.6+.001,abs(e)); if(abs(a)>reach) near=0.;
        hurt=max(hurt,near); cut=max(cut,1.-smoothstep(0.,w+.001,abs(e))*1.); }`)
    .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 on=normalize(cross(dFdx(vO),dFdy(vO))), sw=sides(on), slope;
      float close=smoothstep(${f1(MEGA * 75)},${f1(MEGA * 9)},length(vViewPosition));
      vec3 big=texture2D(uN,vO.zy*.021+vO.x*.013).rgb, mid=texture2D(uN,vO.xz*.06+vO.y*.05).rgb;
      vec4 fold=laid(uHide,vO*.085,sw), fine=laid(uHide,vO*.41+.3,sw), crust=laid(uCrust,vO*.16,sw);
      vec3 raw=diffuseColor.rgb; float wet=max(vIn,smoothstep(.14,.3,raw.r-raw.g)*smoothstep(4.,6.,vO.z)*smoothstep(.4,-.6,vO.y-${f1(SMILE)}*pow(smoothstep(.4,6.4,abs(vO.x)),1.3)));
      // old and dirty: nothing on her is white any more
      float lum=dot(raw,vec3(.33)); vec3 hid=mix(vec3(.022,.028,.031),vec3(.2,.22,.2),smoothstep(.02,.75,lum));
      hid*=.55+.9*fold.w*(.45+.75*fine.w); hid*=mix(.62,1.18,mid.r);
      hid=mix(hid,hid*vec3(.72,.9,.62)+vec3(.004,.011,.005),smoothstep(.45,.75,big.r*.6+fold.w*.4)*smoothstep(-2.,4.,vO.y));
      // flesh of the mouth, blackening down the throat
      vec3 meat=mix(vec3(.085,.022,.022),vec3(.24,.085,.08),fine.w)*(.35+.9*fold.w)*smoothstep(3.5,9.,vO.z);
      float hurt=0., cut=0.; ${scars}
      hid=mix(hid,vec3(.24,.17,.155)*(.4+fold.w*.7),hurt*(.3+.5*mid.r)); hid*=1.-.75*cut*hurt;
      // barnacles and lime where the water runs slowest: brow, back of the skull, along the jaw
      float shell=smoothstep(.6,.7,big.r*.3+mid.r*.36+crust.w*.34-.035+.1*smoothstep(1.5,5.,vO.y)*smoothstep(-14.,6.,vO.z)+.08*smoothstep(-2.6,-4.6,vO.y)*smoothstep(2.,6.,vO.z))*(1.-hurt);
      hid=mix(hid,mix(vec3(.07,.075,.06),vec3(.27,.28,.235),crust.w)*(.6+.5*mid.r),shell*.8);
      diffuseColor.rgb=mix(hid,meat,wet);
      // nothing comes back out of the sockets
      vec2 so=vec2(abs(vO.x)-${f1(EYE.x - 0.1)},vO.y-${f1(EYE.y)}); float hollow=smoothstep(1.9,.6,length(so*vec2(.95,1.35)))*smoothstep(7.,9.,vO.z);
      diffuseColor.rgb*=1.-.96*hollow;
      if(!gl_FrontFacing&&vO.z<4.) diffuseColor.rgb=vec3(0.);
      slope=(fold.xyz*1.25+fine.xyz*.8)*(1.-shell)+crust.xyz*2.4*shell;`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(roughness+.25*(fold.w-.5),.95,shell),.28,wet);')
    .replace('#include <normal_fragment_maps>', `${THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale*smoothstep(.0,.5,abs(vO.x)); // the two halves of her skin meet here')}
      normal=tilt(normal,slope*close,vO*${f1(MEGA)},-vViewPosition,faceDirection);`)
    .replace('#include <opaque_fragment>', `
      { float r=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.); outgoingLight+=diffuseColor.rgb*vec3(.5,.9,1.2)*r*.5; }
      { // the little light there is comes from below, and finds her mouth first
        vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); float low=.35+.65*smoothstep(.5,-.8,wn.y);
        outgoingLight+=diffuseColor.rgb*vec3(.32,.95,1.)*uStare*low*smoothstep(7.,-1.,vO.y)*smoothstep(3.,10.,vO.z)*3.4; }
      #include <opaque_fragment>`))
  const g = reface(skin.geometry)
  add(g, hide)

  /* ---- teeth: real ones, where the shark had its own, and two more rows waiting behind ---- */
  const spec = (skin.userData.teeth ?? skin.parent?.userData.teeth) as number[][]
  const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), root = new THREE.Vector3(), S = new THREE.Vector3()
  const list: THREE.BufferGeometry[] = []
  spec.forEach(([up, x, y, z, dx, dy, dz], n) => {
    const out = new THREE.Vector3(x, 0, (z - 6.2) * 0.9).normalize(), front = THREE.MathUtils.smoothstep(z, 7.5, 12.4)
    for (let row = 0; row < 3; row++) {
      const h = Math.sin(n * 12.9898 + row * 4.1) * 0.5 + Math.sin(n * 4.137 + row) * 0.5
      if (row === 0 && n % 13 === 5) continue // lost, not yet replaced
      const size = (up < 0 ? 1.62 : 1.42) * (0.72 + 0.5 * front) * (1 - row * 0.16) * (1 + h * 0.13)
      // the way the crown points: mostly the shark's own, folded back further with every row
      Y.set(dx, dy, dz).normalize().multiplyScalar(-1).lerp(new THREE.Vector3(0, up < 0 ? 1 : -1, 0), 0.6).addScaledVector(out, row * 0.42 - 0.12 + h * 0.08).normalize()
      Z.copy(out).addScaledVector(Y, -out.dot(Y)).normalize()
      X.crossVectors(Y, Z)
      const flip = (n + row) % 2 ? -1 : 1
      root.set(x, y, z).addScaledVector(out, 0.1 - row * 0.62).addScaledVector(Y, size * (up < 0 ? 0.5 : 0.38))
      M.makeBasis(X.applyAxisAngle(Y, h * 0.25), Y, Z.crossVectors(X, Y)).setPosition(root).scale(S.set(size * 1.05, size, size * 0.95))
      const src = (row ? far : tooth).geometry.clone()
      if (flip < 0) { src.scale(-1, 1, 1); const ix = src.index!; for (let i = 0; i < ix.count; i += 3) { const q = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, q) } }
      src.applyMatrix4(M)
      const c = src.attributes.position.count, bite = new Float32Array(c * 2)
      for (let i = 0; i < c; i++) bite[i * 2 + (up < 0 ? 1 : 0)] = 1
      src.setAttribute('aBite', new THREE.BufferAttribute(bite, 2))
      list.push(src)
    }
  })
  const enamel = new THREE.MeshStandardMaterial({ map: (tooth.material as THREE.MeshStandardMaterial).map, roughness: 0.3, envMap: env, envMapIntensity: 0.55, side: THREE.DoubleSide })
  bend(enamel, 'tooth', (s) => s
    .replace('#include <map_fragment>', `
      vec3 fossil=texture2D(map,vMapUv).rgb; float l=dot(fossil,vec3(.33)); vec2 at=fract(vMapUv*vec2(2.,1.));
      // the scan is a fossil; on a living animal the crown is ivory, dirty towards the gum
      vec3 ivory=mix(vec3(.3,.25,.16),vec3(.74,.71,.6),smoothstep(.02,.3,l+(at.y-.45)*.3)); ivory*=.62+.55*texture2D(uN,vO.xy*.7+vO.z*.3).b;
      diffuseColor.rgb=mix(mix(vec3(.24,.09,.07),ivory,smoothstep(.36,.62,at.y)),vec3(.13,.03,.02),smoothstep(.62,.8,texture2D(uN,vO.xz*.21+at.y*.1).g)*.6*smoothstep(1.,.5,at.y));`)
    .replace('#include <opaque_fragment>', `outgoingLight*=mix(.35,1.,smoothstep(6.,11.,vO.z));
      { // the little light there is comes from below, and finds her mouth first
        vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz); float low=.35+.65*smoothstep(.5,-.8,wn.y);
        outgoingLight+=diffuseColor.rgb*vec3(.32,.95,1.)*uStare*low*smoothstep(7.,-1.,vO.y)*smoothstep(3.,10.,vO.z)*2.2; }
      #include <opaque_fragment>`))
  add(reface(mergeGeometries(list)!), enamel)
  list.forEach((q) => q.dispose())

  /* ---- a throat to look into ---- */
  const gullet = new THREE.CylinderGeometry(1, 0.3, 13, lite ? 24 : 40, lite ? 14 : 28, true).rotateX(Math.PI / 2)
  {
    const p = gullet.attributes.position, bite = new Float32Array(p.count * 2)
    for (let i = 0; i < p.count; i++) {
      const u = (6.5 - p.getZ(i)) / 13, a = Math.atan2(p.getY(i), p.getX(i)), r = 1 + 0.05 * Math.sin(u * 60) + 0.04 * Math.sin(a * 9 + u * 14), k = Math.hypot(p.getX(i), p.getY(i)) * r * (u > 0.99 ? 0 : 1)
      p.setXYZ(i, Math.cos(a) * k * 3.7, -1.5 + Math.sin(a) * k * 2.3, 6.4 - u * 13)
      const soft = Math.max(0, 1 - u * 2.6)
      bite[i * 2 + (Math.sin(a) > 0 ? 1 : 0)] = soft * Math.abs(Math.sin(a))
    }
    gullet.setAttribute('aBite', new THREE.BufferAttribute(bite, 2))
    gullet.computeVertexNormals()
  }
  add(gullet, bend(new THREE.MeshStandardMaterial({ color: '#5a1a18', roughness: 0.32, envMap: env, envMapIntensity: 0.3, side: THREE.DoubleSide }), 'throat', (s) => s
    .replace('#include <map_fragment>', `vec3 sw=sides(normalize(cross(dFdx(vO),dFdy(vO)))); vec4 fold=laid(uHide,vO*.2,sw);
      diffuseColor.rgb*=(.3+1.1*fold.w)*smoothstep(-2.5,5.5,vO.z)*(.55+.45*sin(vO.z*2.6+sin(atan(vO.y+1.5,vO.x)*3.)));`)
    .replace('#include <normal_fragment_maps>', `normal=tilt(normal,fold.xyz*1.6,vO*${f1(MEGA)},-vViewPosition,faceDirection);`)))

  /* ---- eyes: small, pale and round, at the bottom of the sockets, and always on you ---- */
  const eyes = [-1, 1].map((side) => {
    const q = new THREE.SphereGeometry(EYE.r, 30, 22).translate(side * (EYE.x - 0.2), EYE.y - 0.2, EYE.z)
    q.setAttribute('aBite', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 2).map((_, i) => i % 2), 2))
    return q
  })
  add(mergeGeometries(eyes)!, bend(new THREE.MeshBasicMaterial({ fog: false, transparent: true }), 'eye', (s) => s
    .replace('varying vec3 vO;', 'varying vec3 vO; varying float vLook;')
    .replace('#include <map_fragment>', `
      { vec3 c=vec3(sign(vO.x)*${f1(EYE.x - 0.2)},${f1(EYE.y - 0.2)},${f1(EYE.z)}), n=normalize(vO-c), ax=normalize(vec3(-sign(vO.x)*.06,-.12,1.));
        float a=acos(clamp(dot(n,ax),-1.,1.)), turnOf=atan(n.y,n.x), t=texture2D(uN,vec2(turnOf*.9,a*.25)).g;
        float iris=smoothstep(.74,.6,a), pupil=smoothstep(.15,.21,a), veins=smoothstep(.55,.75,texture2D(uN,vec2(turnOf*1.6,a*.12)).r);
        vec3 white=mix(vec3(.045,.05,.04),vec3(.05,.006,.004),veins*.8)*smoothstep(1.3,.6,a);
        vec3 pale=mix(vec3(.62,.72,.5),vec3(.07,.13,.1),smoothstep(.18,.7,a))*(.65+.6*t);
        diffuseColor.rgb=mix(white,pale*pupil,iris)*uEyes*mix(.25,1.1,smoothstep(.3,.9,vLook))*smoothstep(.5,.15,n.y-(n.x*sign(vO.x))*.42);
        // each eye can sink into the dark on its own
        diffuseColor.a=vO.x<0.?uShow.x:uShow.y; if(uEyes*diffuseColor.a<.06) discard; } // shut: nothing there at all`)))

  /* ---- from whoever tried before ---- */
  const pos = g.attributes.position, iron: THREE.BufferGeometry[] = []
  const hold = (z: number, a: number) => { // the point of her back nearest to this height and side
    let best = -1e9, at = 0
    for (let i = 0; i < pos.count; i++) { const s = Math.cos(a) * pos.getX(i) + Math.sin(a) * pos.getY(i) - Math.abs(pos.getZ(i) - z) * 9; if (s > best) { best = s; at = i } }
    return new THREE.Vector3().fromBufferAttribute(pos, at)
  }
  for (const [z, a, l, tx, tz] of [[4.6, 1.1, 2.6, -0.8, -0.5], [-3, 2.2, 3, -0.9, 0.55], [-8, 0.8, 2.8, -0.6, -0.8], [1.5, 1.9, 2.2, -1, 0.2]]) {
    const p = hold(z, a), Q = new THREE.Euler(tx, 0, tz)
    iron.push(new THREE.CylinderGeometry(0.035, 0.035, l, 7).translate(0, l * 0.36, 0).rotateX(Q.x).rotateZ(Q.z).translate(p.x, p.y, p.z))
    const end = new THREE.Vector3(0, l * 0.84, 0).applyEuler(new THREE.Euler(Q.x, 0, 0)).applyAxisAngle(new THREE.Vector3(0, 0, 1), Q.z).add(p)
    iron.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([end, end.clone().add(v3([0.3, 0.1, -1.6])), end.clone().add(v3([-0.2, -0.5, -3.6])), end.clone().add(v3([0.4, -0.2, -6]))]), 22, 0.022, 5))
  }
  for (const q of iron) q.setAttribute('aBite', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2))
  add(mergeGeometries(iron.map((q) => { q.deleteAttribute('uv'); return q }))!, bend(new THREE.MeshStandardMaterial({ color: '#2f2119', roughness: 0.85 }), 'iron', (s) => s))
  // a piece of the submarine before yours, still between her teeth
  const scrap = new THREE.PlaneGeometry(1.7, 0.62, 14, 4), sp = scrap.attributes.position
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i); sp.setXYZ(i, x + 0.05 * Math.sin(y * 9), y + 0.06 * Math.sin(x * 5), 0.16 * Math.cos(x * 1.7) + 0.07 * Math.sin(x * 7 + y * 6)) }
  scrap.computeVertexNormals()
  scrap.rotateX(-0.3).rotateZ(0.3).rotateY(0.42).translate(1.9, -0.75, 12.1)
  scrap.setAttribute('aBite', new THREE.BufferAttribute(new Float32Array(sp.count * 2).map((_, i) => 1 - (i % 2)), 2))
  add(scrap, bend(new THREE.MeshStandardMaterial({ map: mega.plate, roughness: 0.7, side: THREE.DoubleSide }), 'scrap', (s) => s
    .replace('#include <map_fragment>', '#include <map_fragment>\nif(texture2D(uN,vMapUv*vec2(.5,.2)).g*.5+min(min(vMapUv.x,1.-vMapUv.x)*2.4,min(vMapUv.y,1.-vMapUv.y))*2.2<.34) discard; diffuseColor.rgb*=.75;')))
  return { group, look: (eyes: number, stare: number, grin: number, one: number, other: number) => { uShow.value.set(one, other); uGrin.value = grin; uEyes.value = eyes * 1.5; uStare.value = stare } }
}

/* ---------------------------------------------------- unknown creature --- */
export interface Eel { mesh: THREE.Group; spine: THREE.Vector3[]; update(dt: number, flee: number): void }
const LINKS = 90, STEP = 0.37
function creature(parts: Part[], env: THREE.Texture): Eel {
  const spine = Array.from({ length: LINKS }, () => new THREE.Vector3()), uP = { value: spine }, uW = { value: 0 }, uFlee = { value: 0 }
  const mesh = new THREE.Group(), BIG = 47, NECK = 0.14, REST = ((LINKS - 3) * STEP - NECK * BIG) / (1 - NECK)
  for (const p of parts) {
    const head = !!p.geo.attributes.uv, from = p.mat as THREE.MeshStandardMaterial
    // relief comes as directions in its own space; it is read by hand below
    const uR = { value: from.normalMap }
    const m = new THREE.MeshPhysicalMaterial({ map: from.map, vertexColors: !head, roughness: 0.36, envMap: env, envMapIntensity: 0.9, side: THREE.DoubleSide, clearcoat: 0.35, clearcoatRoughness: 0.3 })
    if (m.map) m.map.anisotropy = 8
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uP, uW, uFlee, uR, uT: uTime, uN: blotch() })
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
          uniform vec3 uP[${LINKS}]; uniform float uW,uFlee; varying vec3 vO,vX,vY,vF; vec3 bX,bY,bF,bP;
          void bone(){ float s=-position.z, d=s<${f1(NECK)}?s*${f1(BIG)}:${f1(NECK * BIG)}+(s-${f1(NECK)})*${f1(REST)}, k=clamp(d/${f1(STEP)}+1.,1.,${f1(LINKS - 2.01)}), f=fract(k); int i=int(k);
            bP=mix(uP[i],uP[i+1],f); vec3 a=uP[i-1]-uP[i+1], b=uP[i]-uP[min(i+2,${LINKS - 1})];
            bF=normalize(mix(a,b,f)+vec3(0.,0.,1e-5)); bX=normalize(cross(vec3(0.,1.,0.),bF));
            // it swims the way eels do, in waves that grow towards the tail
            float u=smoothstep(.04,1.,s), w=d*.62-uW, h=u*(.75+.35*uFlee); bP+=bX*sin(w)*h; bF=normalize(bF-bX*cos(w)*.62*h); bX=normalize(cross(vec3(0.,1.,0.),bF)); bY=cross(bF,bX); }`)
        .replace('#include <beginnormal_vertex>', 'bone(); vO=position; vX=bX; vY=bY; vF=bF; vec3 objectNormal=bX*normal.x+bY*normal.y+bF*normal.z;')
        .replace('#include <begin_vertex>', `float thick=${f1(BIG)}*(1.+.16*smoothstep(.2,.06,-position.z)); vec3 transformed=bP+(bX*position.x+bY*position.y)*thick;`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vX,vY,vF; uniform sampler2D uR,uN; uniform float uT,uFlee;')
        .replace('#include <color_fragment>', head ? '' : 'diffuseColor.rgb*=vColor*vColor;')
        .replace('#include <normal_fragment_maps>', `float s=-vO.z, spot=texture2D(uN,vec2(vO.z*1.4,vO.y*4.)).g;
          ${head ? `{ vec3 r=texture2D(uR,vMapUv).rgb*2.-1.; r=normalize(r); normal=normalize(mat3(viewMatrix)*(vX*r.x+vY*r.y+vF*r.z)); }` : ''}
          { float g=dot(diffuseColor.rgb,vec3(.33)); diffuseColor.rgb=mix(vec3(g),diffuseColor.rgb,1.25)*vec3(.62,.72,.74)*(.5+.6*spot)*mix(1.,.42,smoothstep(.1,.4,s)); }`)
        .replace('#include <opaque_fragment>', `
          { outgoingLight=outgoingLight/(1.+max(0.,dot(outgoingLight,vec3(.33))-.05)*4.5); // lamps this close would bleach it
            float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.6); outgoingLight+=mix(vec3(.02,.07,.09),vec3(.1,.03,.025),.35)*rim*(1.+uFlee);
            // a thin row of living lights down each side; they race when it runs
            float cell=s*46., i=floor(cell), y=(vO.y+.004-.004*sin(i*1.7))*${f1(BIG)}, x=(fract(cell)-.5)*${f1(REST / 46)};
            float beat=.35+.65*pow(.5+.5*sin(i*.55-uT*mix(1.6,9.,uFlee)),3.);
            float on=step(6.,i)*step(i,43.)*step(.0045,abs(vO.x))*step(.25,fract(i*.382+.1)), q=dot(vec2(x,y),vec2(x,y));
            outgoingLight+=vec3(1.,.13,.06)*on*beat*(smoothstep(.0085,.002,q)*2.6+.16*exp(-q*22.)); }
          #include <opaque_fragment>`)
    }
    m.customProgramCacheKey = () => `eel${head}`
    const o = new THREE.Mesh(p.geo, m)
    o.frustumCulled = false
    mesh.add(o)
  }
  const soft = spine.map(() => new THREE.Vector3())
  return { mesh, spine, update(dt, flee) {
    // it turns tighter than its own body can bend: ease the corners
    for (let n = 0; n < 3; n++) {
      for (let i = 0; i < LINKS; i++) {
        const w = Math.min(i, LINKS - 1 - i, 7)
        soft[i].set(0, 0, 0)
        for (let q = i - w; q <= i + w; q++) soft[i].add(spine[q])
        soft[i].divideScalar(w * 2 + 1)
      }
      for (let i = 0; i < LINKS; i++) spine[i].copy(soft[i])
    }
    uFlee.value += (flee - uFlee.value) * (1 - Math.exp(-dt * 4)); uW.value += dt * (2.6 + uFlee.value * 9)
  } }
}

/* ----------------------------------------------------------- K-129 --- */
/** where the hull gave way, as a height along it for every angle round it */
const TEAR = `float tear(vec3 p){ float a=atan(p.y,p.x); return .2*sin(a*2.+.7)+.13*sin(a*5.+2.1)+.05*sin(a*13.)+.035*sin(a*31.+1.); }`
const tear = (x: number, y: number) => { const a = Math.atan2(y, x); return 0.2 * Math.sin(a * 2 + 0.7) + 0.13 * Math.sin(a * 5 + 2.1) }

function firstBoat(lib: Record<string, Part[]>, tooth: THREE.Mesh, uRust: { value: THREE.Texture }, uCrust: { value: THREE.Texture }, env: THREE.Texture, solids: Solid[], lite: boolean) {
  const group = new THREE.Group(), [X, Y, Z] = WRECK, S = 1.75
  let seed = 90210
  const rnd = (a: number, b: number) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a) }
  /** years of rust over whatever it was. half: 1 stern, -1 bow, 0 in one piece */
  const ruin = (from: THREE.MeshStandardMaterial, half: number, kind: 'paint' | 'metal' | 'plate' | 'glass') => {
    const m = new THREE.MeshStandardMaterial({ map: from.map, vertexColors: from.vertexColors, roughness: kind === 'glass' ? 0.25 : 0.72, metalness: kind === 'metal' ? 0.35 : 0.1, envMap: env, envMapIntensity: 0.5, side: THREE.DoubleSide })
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uRust, uCrust, uN: blotch(), uHalf: { value: half } })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvW=normalize(mat3(modelMatrix)*objectNormal);')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO,vW; uniform sampler2D uRust,uCrust,uN; uniform float uHalf;${LAID}${TILT}${TEAR}`)
        .replace('#include <clipping_planes_fragment>', `float edge=uHalf==0.?1.:(vO.z-((uHalf>0.?-.5:-.8)+tear(vO)))*uHalf; if(edge<0.) discard;
          ${kind === 'paint' ? 'if(uHalf!=0.&&texture2D(uN,vO.zy*.31+vO.x*.17).r*.6+texture2D(uN,vO.zx*.8).g*.4>.77+.1*smoothstep(.2,1.2,edge)) discard;' : ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 w=sides(normalize(cross(dFdx(vO),dFdy(vO)))), p=vO*.36+.21;
          vec3 rust=texture2D(uRust,p.zy).rgb*w.x+texture2D(uRust,p.xz).rgb*w.y+texture2D(uRust,p.xy).rgb*w.z;
          vec4 grit=laid(uCrust,vO*.55,w); vec3 q=vec3(texture2D(uN,vO.zy*.23).r,texture2D(uN,vO.xz*.5+vO.y*.3).g,grit.w);
          float eaten=smoothstep(.42,.72,q.x*.5+q.y*.35+q.z*.15+.35*smoothstep(.45,.0,edge)), old=dot(rust,vec3(.35));
          ${kind === 'paint' ? `diffuseColor.rgb=mix(rust*(diffuseColor.r-diffuseColor.b>.25&&diffuseColor.g>.12?vec3(1.05,.95,.75):vec3(1.05,.3,.22)),vec3(.13,.05,.024)*(.4+1.3*q.z),eaten*.9);`
            : kind === 'plate' ? 'diffuseColor.rgb=mix(diffuseColor.rgb*.8,vec3(.12,.045,.02)*(.5+q.z),smoothstep(.55,.8,q.x*.5+q.y*.5)*.8);'
              : kind === 'glass' ? 'diffuseColor.rgb*=.3; if(q.y*.6+q.x*.4>.42) discard;'
                : 'diffuseColor.rgb=mix(diffuseColor.rgb*.45,vec3(.15,.06,.028)*(.35+1.5*q.z),.35+.6*eaten);'}
          if(uHalf!=0.) diffuseColor.rgb*=mix(.35,1.,smoothstep(.0,.16,edge)); if(uHalf!=0.&&!gl_FrontFacing) diffuseColor.rgb=diffuseColor.rgb*.2+vec3(.004,.006,.006);
          float settled=smoothstep(.25,.85,vW.y+(q.y-.5)*.8)*(gl_FrontFacing?1.:0.);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.17,.14)*(.6+.6*q.z),settled*${kind === 'plate' ? '.2' : '.8'});`)
        .replace('#include <normal_fragment_maps>', `normal=tilt(normal,grit.xyz*${kind === 'plate' ? '.35' : '(.35+1.1*max(eaten,settled))'},vO*2.2,-vViewPosition,faceDirection);`)
    }
    m.customProgramCacheKey = () => `ruin${kind}`
    return m
  }
  const plate = canvasTexture(800, 190, (g, w, h) => {
    g.fillStyle = '#d49a28'; g.fillRect(0, 0, w, h)
    g.font = `800 130px ${STENCIL}`; g.textAlign = 'center'; g.fillStyle = '#7d1f12'
    g.fillText(LOST, w / 2, 142, 760)
  })
  /** crush it: buckled where it was bitten, dented further along */
  const dents: [P3, number, number][] = [[[1, 0.3, 1.5], 0.8, 0.3], [[-0.9, 0.7, 1.1], 0.7, 0.26], [[0.2, -1.1, 1], 0.8, 0.25], [[0.7, 0.8, -1.4], 0.6, 0.22], [[-1, -0.1, -1.3], 0.7, 0.34]]
  const crush = (g: THREE.BufferGeometry, half: number) => {
    const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const r = Math.hypot(v.x, v.y), a = Math.atan2(v.y, v.x), e = Math.max(0, 1 - Math.max(0, (v.z - ((half > 0 ? -0.5 : -0.8) + tear(v.x, v.y))) * half) / 0.62)
      if (r > 0.3) { const k = 1 + e * e * (0.1 * Math.sin(a * 5 + 1) + 0.2 * Math.sin(a * 2 + half) - 0.04) + 0.012 * Math.sin(v.z * 7 + a * 4); v.x *= k; v.y *= k * (1 - 0.1 * e) }
      for (const [at, size, deep] of dents) { c.set(...at); const d = v.distanceTo(c) / size; if (d < 1) v.addScaledVector(c.set(v.x, v.y, 0).normalize(), -deep * (1 - d * d) ** 2) }
      v.y -= 0.1 * Math.max(0, v.z - 0.6) ** 2 * 0.3
      p.setXYZ(i, v.x, v.y, v.z)
    }
    g.computeVertexNormals()
  }
  const boat = (half: 1 | -1, extra: (k: Kit) => void, at: THREE.Matrix4) => {
    const k = new Kit(), body = new THREE.Group()
    subBody(k, plate, half > 0 ? 0.62 : -9, lite ? 72 : 132)
    extra(k)
    for (const o of [...k.build().children] as THREE.Mesh[]) {
      const old = o.material as THREE.MeshPhysicalMaterial, flat = !!old.emissiveMap
      if (flat) { o.updateMatrix(); o.geometry = new THREE.PlaneGeometry(1.7, 0.4, 24, 6).applyMatrix4(o.matrix); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); if (half < 0) continue }
      const smooth = !flat && old.isMeshPhysicalMaterial
      crush(o.geometry, half)
      if (flat) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * 1.015) }
      if (smooth) soften(o.geometry)
      const lit = !flat && old.emissiveIntensity > 1
      const m = new THREE.Mesh(o.geometry, ruin(old, half, flat ? 'plate' : smooth ? 'paint' : lit || old.roughness < 0.2 ? 'glass' : 'metal'))
      m.castShadow = m.receiveShadow = true
      body.add(m)
    }
    body.applyMatrix4(at)
    group.add(body)
  }
  const pose = (p: P3, rx: number, ry: number, rz: number, s = S) => new THREE.Matrix4().compose(v3([X + p[0], Y + p[1], Z + p[2]]), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s))
  const IRON = '#2c2119'
  // stern: tower and name still on it, the torn end towards you
  boat(1, (k) => {
    for (const z of [0.25, 0.8, 1.35]) k.torus(1.04 - Math.max(0, z - 0.4) * 0.17, 0.045, IRON, 0, 0, z, 'metal', 0, 0, 0, 40)
    for (const [a, b] of [[0.6, 0.5], [-0.5, 0.7], [0.1, -0.8], [-0.75, -0.2]]) k.tube([[a, b, 1.6], [a * 1.1, b, 0.5], [a * 1.25, b * 0.9 - 0.12, -0.1], [a * 1.4, b * 0.5 - 0.5, -0.45]], 0.032, IRON, 'metal')
    k.box(0.7, 0.1, 0.6, '#3a4a48', 0, -0.55, 0.8, 'metal', 0.03)
    k.box(0.7, 0.7, 0.1, '#3a4a48', 0, -0.2, 1.12, 'metal', 0.03)
    k.torus(0.2, 0.03, BRONZE, 0.1, -0.1, 0.32, 'metal', -0.5, 0, 0, 24)
  }, pose([5.5, 2.3, 0.7], -0.24, Math.PI - 1.75, 0.3))
  // bow: rolled over on the other side
  boat(-1, (k) => k.torus(1.02, 0.05, IRON, 0, 0, -1.2, 'metal', 0, 0, 0, 40), pose([-5.4, 0.8, 1.5], 0.16, 0.62, 1.9))

  /* ---- the tooth. It went through her and stayed ---- */
  const TALL = 19, big = new THREE.MeshStandardMaterial({ map: (tooth.material as THREE.MeshStandardMaterial).map, roughness: 0.6, envMap: env, envMapIntensity: 0.4 })
  big.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uCrust, uN: blotch() })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;').replace('#include <project_vertex>', '#include <project_vertex>\nvW=normalize(mat3(modelMatrix)*objectNormal);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO,vW; uniform sampler2D uCrust,uN;${LAID}${TILT}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 w=sides(normalize(vW)); vec4 a=laid(uCrust,vO*3.1,w), b=laid(uCrust,vO*8.3+.4,w); float n=texture2D(uN,vO.xy*.8).g, m=texture2D(uN,vO.yx*2.3+vO.z).r;
        float l=dot(diffuseColor.rgb,vec3(.33)), root=smoothstep(-.18,-.02,vO.y);
        vec3 crown=mix(vec3(.13,.11,.075),vec3(.4,.38,.3),smoothstep(.015,.3,l))*(.75+.35*m); // enamel, stained
        crown*=1.-.3*smoothstep(.5,.8,texture2D(uN,vec2(vO.x*2.6,vO.y*.35)).r)*(.4+.6*b.w); crown*=mix(.5,1.,smoothstep(.0,.2,vO.y+.34+.12*n)); // hairline cracks, grime near the ground
        diffuseColor.rgb=mix(crown,diffuseColor.rgb*vec3(.85,.82,.68)*(.55+.8*b.w),root);
        float grown=smoothstep(.5,.72,n*.5+m*.3+a.w*.2+.16*root-.1+.3*smoothstep(-.3,.0,vO.y)), sand=smoothstep(.45,.95,vW.y+(m-.5)*.6);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.05,.06,.045),vec3(.27,.29,.23),a.w),grown*.75);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.21,.17)*(.6+.6*b.w),sand*.8);`)
      // it shows through more water than the rest, so there is something to steer for
      .replace('#include <fog_fragment>', 'float murk=fogDensity*.62*vFogDepth; gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-murk*murk));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.36,.95,max(max(root,grown),sand));')
      .replace('#include <normal_fragment_maps>', `normal=tilt(normal,a.xyz*(.1+1.2*max(grown,root))+b.xyz*(.05+.6*max(grown,root)),vO*${f1(TALL * 0.33)},-vViewPosition,faceDirection);`)
  }
  big.customProgramCacheKey = () => 'monolith'
  // root in the sand, point up, leaning: from far off a black spire
  const t = new THREE.Mesh(tooth.geometry.clone().translate(0, 0.28, 0), big)
  t.matrixAutoUpdate = false
  t.matrix.copy(new THREE.Matrix4().compose(v3([X - 0.4, floorAt(X, Z) - 0.2, Z - 4.6]), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.16, -0.22, -0.1, 'YXZ')), new THREE.Vector3(TALL, TALL, TALL)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI)))
  t.castShadow = t.receiveShadow = true
  group.add(t)
  solids.push({ x: X + 5.6, z: Z + 0.6, hx: 3.2, hz: 2.8, top: Y + 5 }, { x: X - 5.4, z: Z + 1.4, hx: 1.9, hz: 2, top: Y + 2.4 }, { x: X, z: Z - 5, hx: 5.6, hz: 2.4, top: Y + 3.4 }, { x: X + 3.4, z: Z - 5.4, hx: 2.4, hz: 1.7, top: Y + 7.5 })

  /* ---- plates and pipes thrown about ---- */
  const bits = new Kit()
  for (let i = 0; i < (lite ? 12 : 26); i++) {
    const a = rnd(0, 6.28), d = rnd(3.4, 9), x = X + Math.cos(a) * d, z = Z + 1 + Math.sin(a) * d * 0.7, y = floorAt(x, z)
    if (i % 5 === 0) bits.cyl(0.07, 0.07, rnd(0.8, 2.2), '#4a3a2a', x, y + 0.12, z, 'metal', 1.45, rnd(0, 6), 0, 10)
    else {
      const q = new THREE.CylinderGeometry(1.9, 1.9, rnd(0.5, 1.5), 9, 3, true, 0, rnd(0.25, 0.75)).translate(0, 0, -1.9).rotateX(Math.PI / 2 + rnd(-0.35, 0.2)).rotateY(rnd(0, 6.3))
      bits.geo(q, i % 3 ? '#c98f22' : '#a33a22', 'paint', x, y + 0.16, z)
    }
  }
  for (const o of [...bits.build().children] as THREE.Mesh[]) { const m = new THREE.Mesh(o.geometry, ruin(o.material as THREE.MeshStandardMaterial, 0, (o.material as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial ? 'paint' : 'metal')); m.receiveShadow = true; group.add(m) }

  /* ---- broken ground round the point, and stones ---- */
  const place = (name: string, at: [number, number, number, number, number][]) => {
    for (const p of lib[name] ?? []) {
      const m = new THREE.InstancedMesh(p.geo, sink(p.mat, { silt: 0.85, algae: 0.15 }, env), at.length)
      at.forEach(([x, z, s, up, ry], i) => { m.setMatrixAt(i, new THREE.Matrix4().compose(v3([X + x, floorAt(X + x, Z + z) + up, Z + z]), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(-0.15, 0.15), ry, rnd(-0.15, 0.15))), new THREE.Vector3(s, s, s))); m.setColorAt(i, new THREE.Color('#7f8a8a')) })
      m.castShadow = m.receiveShadow = true
      m.computeBoundingSphere()
      group.add(m)
    }
  }
  const foot = Array.from({ length: 15 }, (_, i): [number, number, number, number, number] => { const a = (i / 15) * 6.283; return [-0.4 + Math.cos(a) * rnd(5.6, 7.4), -4.6 + Math.sin(a) * rnd(2, 3), rnd(1.6, 3.2), -0.6, rnd(0, 6)] })
  place('stone', [...foot.filter((_, i) => i % 2), [5.4, 0.2, 4.2, -0.85, 1], [-9.6, -2.6, 6, -1.6, 2.2], [9.2, 2.2, 2.6, -0.5, 4], [-7.8, 4.2, 1.8, -0.4, 0.4]])
  place('slate', [...foot.filter((_, i) => !(i % 2)), [9.6, -5.4, 7, -1.6, 0.2], [7, -1, 3.4, -0.6, 2.9], [0.4, 4.6, 1.5, -0.35, 5], [6.4, 3.6, 1.2, -0.3, 3.3]])
  group.updateMatrixWorld(true)
  return group
}
/** shared normals again, after a kit has cut its faces apart */
function soften(g: THREE.BufferGeometry) {
  const p = g.attributes.position, n = g.attributes.normal, sum = new Map<string, THREE.Vector3>(), key = (i: number) => `${Math.round(p.getX(i) * 400)},${Math.round(p.getY(i) * 400)},${Math.round(p.getZ(i) * 400)}`
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) { const k = key(i); v.fromBufferAttribute(n, i); const o = sum.get(k); if (o) o.add(v); else sum.set(k, v.clone()) }
  for (let i = 0; i < p.count; i++) { v.copy(sum.get(key(i))!).normalize(); if (v.dot(new THREE.Vector3().fromBufferAttribute(n, i)) > 0.5) n.setXYZ(i, v.x, v.y, v.z) }
}

/* ------------------------------------------------------------- the lot --- */
export interface Deep { update(cam: THREE.Vector3): void }
export async function loadDeep(renderer: THREE.WebGLRenderer, warm: Warm, lite: boolean, alive: () => boolean, real: { env: THREE.Texture; lib: Record<string, Part[]> }, mega: ReturnType<typeof buildMega>, world: THREE.Group, first: THREE.Object3D, solids: Solid[], hatch: (e: Eel) => void): Promise<Deep | null> {
  const path = lite ? '/models/lite/' : '/models/', loader = new GLTFLoader().setPath(path).setMeshoptDecoder(MeshoptDecoder)
  /** models arrive packed into small integers; unpack them where they stand */
  const meshes = async (name: string) => {
    const g = await loader.loadAsync(name + '.glb'), out: THREE.Mesh[] = []
    g.scene.updateMatrixWorld(true)
    g.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const geo = new THREE.BufferGeometry()
      for (const [k, to, size] of [['position', 'position', 3], ['normal', 'normal', 3], ['uv', 'uv', 2], ['uv1', 'aBite', 2], ['uv2', 'aIn', 2], ['color', 'color', 3]] as const) {
        const a = m.geometry.getAttribute(k)
        if (!a) continue
        const v = new Float32Array(a.count * size)
        for (let i = 0; i < a.count; i++) for (let c = 0; c < size; c++) v[i * size + c] = a.getComponent(i, c)
        geo.setAttribute(to, new THREE.BufferAttribute(v, size))
      }
      geo.setIndex(m.geometry.index)
      geo.applyMatrix4(m.matrixWorld)
      const n = new THREE.Mesh(geo, m.material)
      n.userData = { ...o.parent?.userData, ...m.userData }
      out.push(n)
    })
    return out
  }
  const pic = async (name: string, colour = false) => {
    const t = await picture(`${path}${name}.webp`)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    if (colour) t.colorSpace = THREE.SRGBColorSpace
    return { value: t }
  }
  const [[skin], [tooth], [far], eelParts, uHide, uCrust, uRust] = await Promise.all([meshes('mega'), meshes('tooth'), meshes('toothlow'), meshes('eel'), pic('hide'), pic('crust'), pic('rust', true)])
  if (!alive()) return null
  const breathe = () => new Promise((r) => setTimeout(r, 12))
  const beast = megalodon(skin, tooth, far, uHide, uCrust, real.env, mega, lite)
  await breathe()
  const eel = creature(eelParts.map((m) => ({ geo: m.geometry, mat: m.material as THREE.Material, name: m.name })), real.env)
  await breathe()
  const boat = firstBoat(real.lib, tooth, uRust, uCrust, real.env, solids, lite)
  await breathe()
  // everything reaches the graphics card before it is needed, a little at a time
  const pictures = new Set<THREE.Texture>([uHide.value, uCrust.value, uRust.value])
  for (const g of [beast.group, eel.mesh, boat]) g.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m) for (const t of [m.map, m.normalMap]) if (t) pictures.add(t) })
  for (const m of eelParts) { const n = (m.material as THREE.MeshStandardMaterial).normalMap; if (n) { n.colorSpace = THREE.NoColorSpace; pictures.add(n) } }
  for (const t of pictures) { renderer.initTexture(t); await breathe() }
  for (const g of [beast.group, eel.mesh, boat]) { await warm(g); if (!alive()) return null }
  mega.become(beast.group, beast.look)
  hatch(eel)
  first.visible = false
  world.add(boat)
  return { update(eye) { boat.visible = eye.z < WRECK[2] + 150 } }
}
