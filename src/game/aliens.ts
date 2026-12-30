import * as THREE from 'three'
import { uTime, underwaterMaterial } from './kit'
import { floorAt } from './layout'
import type { Part } from './real'
import { blotch } from './surface'

/** The few small things that live past the last notice and the skeleton behind it. All of them are
 *  scans of real deep-sea animals, at the wrong size. They watch the submarine, and they all hide
 *  a moment before she arrives. */
const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

/* young of the creature by the sign, standing in their burrows: x, z, how far they reach out */
const BURROWS: [number, number, number][] = [[8.5, -614, 3.4], [10.6, -615.8, 2.5], [-11, -664, 3.6], [-8, -722, 3.1]]
/* walkers: x, z, size, what */
const WALKERS: [number, number, number, 'crab' | 'isopod'][] = [[-6.4, -640, 5.6, 'crab'], [-9, -770, 5.2, 'isopod']]
/* gliders, each on its own: centre, radius, size */
const GLIDERS: [number, number, number, number, number][] = [[2, -80, -624, 9, 4.4], [1, -84, -696, 11, 5.6]]

export type Brood = Record<'crab' | 'isopod' | 'ray' | 'eel', Part[]>

/** wet skin in the dark: scanned colour, a cold rim, and lamps kept from bleaching it */
function skin(p: Part, env: THREE.Texture, key: string, move: string, light = '', shape = '', reach = 0, nth = 0) {
  const from = p.mat as THREE.MeshStandardMaterial, scan = !!p.geo.attributes.color
  const m = underwaterMaterial(new THREE.MeshStandardMaterial({ map: from.map, vertexColors: scan, roughness: 0.42, envMap: env, envMapIntensity: 0.9, side: THREE.DoubleSide })), wet = m.onBeforeCompile
  const u = { uGo: { value: 0 }, uUp: { value: 1 }, uNod: { value: 0 }, uBody: { value: new THREE.Vector2(reach, nth) } }
  m.onBeforeCompile = (s, r) => {
    wet.call(m, s, r)
    Object.assign(s.uniforms, u, { uT: uTime, uN: blotch() })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 oP; uniform float uGo,uUp,uNod; uniform vec2 uBody;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${shape}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\noP=position;\n${move}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 oP; uniform sampler2D uN; uniform float uGo,uUp;')
      .replace('#include <color_fragment>', scan ? 'diffuseColor.rgb*=vColor*vColor;' : '')
      .replace('#include <opaque_fragment>', `
        { outgoingLight=outgoingLight/(1.+max(0.,dot(outgoingLight,vec3(.33))-.06)*3.2);
          float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.6); outgoingLight+=vec3(.03,.075,.085)*rim; ${light} }
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'brood' + key
  const mesh = new THREE.Mesh(p.geo, m)
  mesh.frustumCulled = false
  return { mesh, u }
}

// the same drowned skin as the grown one: pale at the mouth, blotched, dark further down
const EEL = `float s=-oP.z, spot=texture2D(uN,vec2(oP.z*2.2,oP.y*5.)).g;
  outgoingLight*=vec3(.66,.8,.82)*(.45+.75*spot)*mix(1.15,.5,smoothstep(.05,.3,s));`

const SHAPES = {
  // everything past the edge of the shell is leg: it lifts, reaches and sets down, one after another
  crab: `{ float out_=max(0.,length(position.xz)-.17), ph=atan(position.z,position.x)*3.+sign(position.x)*1.2, w=uT*5.2*step(.01,uGo)+ph;
    transformed.y+=max(0.,sin(w))*out_*.34*uGo; transformed.x+=cos(w)*out_*.26*uGo; transformed.y+=sin(uT*1.3+ph)*out_*.035; }`,
  isopod: `{ float out_=max(0.,abs(position.x)-.2)*smoothstep(.06,-.06,position.y), w=uT*7.5-position.z*15.+step(0.,position.x)*3.14;
    transformed.z+=cos(w)*out_*.55*uGo; transformed.y+=max(0.,sin(w))*out_*.5*uGo; float feel=smoothstep(.42,.5,position.z); transformed.x+=sin(uT*2.3+position.x*8.)*.03*feel; transformed.y+=sin(uT*1.7)*.02*feel; }`,
  // waves run back along the edge of the disc; the tail trails after
  ray: `{ float e=max(0.,abs(position.x)-.08), tail=smoothstep(.05,-.75,position.z);
    transformed.y+=sin(uT*(2.1+uGo*5.)+position.z*5.5-abs(position.x)*2.)*e*e*(1.5+uGo); transformed.x+=sin(uT*1.2+position.z*3.)*tail*tail*.16; transformed.y+=tail*tail*.1*cos(uT*.9); }`,
}

export function buildAliens() {
  const group = new THREE.Group()
  const V = new THREE.Vector3()
  let fear = 0
  type Beast = ReturnType<typeof skin>
  const burrows: { g: THREE.Group; b: Beast[]; x: number; y: number; z: number; reach: number; up: number; face: number; p: number }[] = []
  const walkers: { g: THREE.Group; b: Beast[]; x: number; z: number; at: number; dir: number; face: number; size: number; kind: 'crab' | 'isopod'; pace: number }[] = []
  const gliders: { g: THREE.Group; b: Beast[]; x: number; y: number; z: number; r: number; a: number; off: THREE.Vector3; way: number }[] = []

  /** they arrive with the other models, long before anyone gets this far */
  function hatch(brood: Brood, env: THREE.Texture) {
    BURROWS.forEach(([x, z, reach], i) => {
      // head at the top, looking at you: the last stretch of the body bends over forwards
      const L = 11, THICK = 13
      const curve = `
        float d=uBody.x*uUp+.0-(-position.z)*${L.toFixed(1)}, a=1.15, top=uBody.x*uUp-a, u=clamp((d-top)/a,0.,1.), th=u*(1.25+uNod)+.001, big=1.25+uNod;
        vec3 mid=vec3(0.,min(d,top)+(u>0.?sin(th)*a/big:0.),u>0.?(1.-cos(th))*a/big:0.);
        float sway=max(0.,d)*max(0.,d)*.022; mid.x+=sin(uT*.9+uBody.y*1.7+d*.5)*sway; mid.z+=cos(uT*.7+uBody.y*2.3+d*.4)*sway;
        vec3 F=vec3(0.,cos(th),sin(th)), Y=vec3(0.,sin(th),-cos(th)), X=vec3(1.,0.,0.);`
      const b = brood.eel.map((p) => skin(p, env, 'eel' + !!p.geo.attributes.color, `transformed=mid+(X*position.x*mix(1.,2.1,smoothstep(.15,.24,-position.z))+Y*position.y)*mix(1.,min(1.,.031/max(.001,length(position.xy))),smoothstep(.085,.1,-position.z)*(1.-smoothstep(.16,.22,-position.z)))*${THICK.toFixed(1)}*(1.+.25*smoothstep(.14,.0,-position.z)); if(d<-1.2) transformed=vec3(0.,-1.2,0.);`, EEL, `${curve}\nobjectNormal=X*normal.x+Y*normal.y+F*normal.z;`, reach, i))
      const g = new THREE.Group(), y = floorAt(x, z)
      for (const q of b) g.add(q.mesh)
      // the lip of the burrow
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.3, 14, 40).rotateX(Math.PI / 2).scale(1, 0.45, 1), underwaterMaterial(new THREE.MeshStandardMaterial({ color: '#8f9b94', roughness: 1 })))
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.62, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#01060b' }))
      lip.position.set(x, y + 0.02, z); hole.position.set(x, y + 0.1, z)
      g.position.set(x, y, z)
      group.add(g, lip, hole)
      burrows.push({ g, b, x, y, z, reach, up: 1, face: 0, p: i * 1.7 })
    })
    WALKERS.forEach(([x, z, size, kind], i) => {
      const g = new THREE.Group(), b = brood[kind].map((p) => skin(p, env, kind, SHAPES[kind]))
      for (const q of b) g.add(q.mesh)
      g.scale.setScalar(size)
      group.add(g)
      walkers.push({ g, b, x, z, at: 0, dir: i % 2 ? -1 : 1, face: 0, size, kind, pace: 0 })
    })
    GLIDERS.forEach(([x, y, z, r, size], i) => {
      const g = new THREE.Group()
      // a few cold sparks along the edge of the wings
      const b = brood.ray.map((p) => skin(p, env, 'ray', SHAPES.ray, 'float e=abs(oP.x)+abs(oP.z-.28)*.9; outgoingLight+=vec3(.25,.75,.8)*smoothstep(.36,.5,e)*step(-.25,oP.z)*smoothstep(.72,.84,texture2D(uN,oP.xz*1.9).b)*(.35+.35*sin(uT*1.6-e*22.));'))
      for (const q of b) g.add(q.mesh)
      g.scale.setScalar(size)
      group.add(g)
      gliders.push({ g, b, x, y, z, r, a: i * 2.1, off: new THREE.Vector3(), way: i % 2 ? 1 : -1 })
    })
    group.traverse((o) => { o.castShadow = false })
  }

  return {
    group,
    hatch,
    update(t: number, dt: number, cam: THREE.Vector3, sub: THREE.Vector3, scared: boolean) {
      group.visible = cam.z < -530
      if (!group.visible) return
      fear += ((scared ? 1 : 0) - fear) * (1 - Math.exp(-dt * (scared ? 3.5 : 0.5)))

      for (const s of burrows) {
        const d = Math.hypot(sub.x - s.x, sub.y - s.y - 2, sub.z - s.z), want = scared || d < 6.5 ? 0 : d < 11 ? 0.72 : 1
        s.up += (want - s.up) * (1 - Math.exp(-dt * (want < s.up - 0.3 ? 9 : 0.9)))
        s.face = turn(s.face, Math.atan2(sub.x - s.x, sub.z - s.z), 1 - Math.exp(-dt * 1.6))
        s.g.rotation.y = s.face + Math.sin(t * 0.5 + s.p) * 0.14
        s.g.visible = s.up > 0.04
        for (const q of s.b) { q.u.uUp.value = s.up; q.u.uNod.value = Math.sin(t * 0.8 + s.p) * 0.12 }
      }

      for (const w of walkers) {
        const near = Math.hypot(sub.x - w.x - w.at, sub.z - w.z) < 17
        // it stops to look at you, and folds flat into the sand when afraid
        w.pace += ((scared || near ? 0 : 1) - w.pace) * (1 - Math.exp(-dt * 3))
        w.at += w.dir * w.pace * (w.kind === 'crab' ? 0.95 : 0.6) * dt
        if (Math.abs(w.at) > 4) w.dir = -Math.sign(w.at)
        const x = w.x + w.at, ahead = (w.dir * Math.PI) / 2
        // a crab walks sideways, so it never has to look away
        w.face = turn(w.face, near || w.kind === 'crab' ? Math.atan2(sub.x - x, sub.z - w.z) : ahead, 1 - Math.exp(-dt * 1.6))
        for (const q of w.b) q.u.uGo.value = Math.max(w.pace, fear)
        w.g.position.set(x, floorAt(x, w.z) + w.size * (w.kind === 'crab' ? 0.31 : 0.15) - fear * w.size * 0.62, w.z)
        w.g.rotation.set(w.kind === 'crab' ? -0.1 : 0, w.face, 0, 'YXZ')
      }

      for (const g of gliders) {
        g.a += dt * g.way * (0.22 + fear * 0.5)
        const x = g.x + Math.cos(g.a) * g.r, z = g.z + Math.sin(g.a) * g.r * 0.8, y = Math.max(floorAt(x, z) + 3, g.y + Math.sin(t * 0.4 + g.r) * 1.6)
        // curious from a distance, shy up close
        V.set(x, y, z).add(g.off).sub(sub)
        const d = V.length(), push = d < 7 ? (7 - d) * 1.6 : 0
        g.off.addScaledVector(V.normalize(), push * dt * 3).multiplyScalar(Math.exp(-dt * 0.5))
        g.g.position.set(x, y + fear * 34, z).add(g.off)
        g.g.rotation.set(-fear * 0.9, Math.atan2(-Math.sin(g.a) * g.way, Math.cos(g.a) * 0.8 * g.way), g.way * -0.25, 'YXZ')
        for (const q of g.b) q.u.uGo.value = fear
      }
    },
  }
}
