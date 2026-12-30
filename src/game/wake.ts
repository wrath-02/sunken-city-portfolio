import * as THREE from 'three'
import { uTime } from './kit'

/** The water she pushed aside as she left: silt and small bubbles, coming at you out of the dark. */
const LIFE = 5
export function buildWake(lite: boolean) {
  const n = lite ? 160 : 320, at = new Float32Array(n * 3), seed = new Float32Array(n * 2), uAge = { value: LIFE }
  for (let i = 0; i < n; i++) {
    // a loose ring, the way water rolls off something that size
    const a = Math.random() * Math.PI * 2, r = 5 + Math.random() ** 0.7 * 24
    at.set([Math.cos(a) * r * 1.3, Math.sin(a) * r * 0.75 + 3, -62 - Math.random() * 48], i * 3)
    seed.set([Math.random(), Math.random()], i * 2)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(at, 3))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2))
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uAge, uT: uTime },
    vertexShader: `attribute vec2 aSeed; uniform float uAge,uT; varying float vA; varying float vS;
      void main(){ float t=max(0.,uAge-aSeed.x*.7), run=1.-exp(-t*.75); vec3 p=position;
        p.z+=run*(58.+34.*aSeed.y); p.xy*=1.+run*.35;
        p.x+=sin(uT*1.1+aSeed.y*40.+p.z*.09)*1.6*run; p.y+=cos(uT*.9+aSeed.x*30.)*1.1*run+run*aSeed.x*2.;
        vec4 e=modelViewMatrix*vec4(p,1.); float d=-e.z;
        vS=aSeed.y; vA=smoothstep(0.,.5,t)*smoothstep(${LIFE.toFixed(1)},2.,uAge)*exp(-d*.012)*smoothstep(2.,8.,d);
        gl_PointSize=min(130.,(aSeed.y>.82?150.:(500.+2200.*aSeed.x*aSeed.x*aSeed.x))/max(d,1.)); gl_Position=projectionMatrix*e; }`,
    fragmentShader: `varying float vA; varying float vS;
      void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard;
        float soft=smoothstep(1.,.1,r)*.38, ring=smoothstep(.55,.9,r)*smoothstep(1.,.92,r)*.75+.1;
        gl_FragColor=vec4(vS>.82?vec3(.3,.52,.62):vec3(.045,.085,.11),(vS>.82?ring:soft)*vA); }`,
  }))
  points.visible = false
  points.frustumCulled = false
  return {
    points,
    /** from straight ahead of whoever is at `p`, looking along `heading` */
    stir(p: THREE.Vector3, heading: number) { points.position.copy(p); points.rotation.set(0, heading, 0); uAge.value = 0 },
    update(dt: number) { uAge.value = Math.min(LIFE, uAge.value + dt); points.visible = uAge.value < LIFE },
  }
}
