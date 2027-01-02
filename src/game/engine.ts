import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { N8AOPass } from 'n8ao'
import type { ZoneId } from './layout'
import { OLD, reflect, ripples, DISPLAY, STENCIL, TEXT, uTime } from './kit'
import { BEACON, DISCOVERIES, EDGE, FAR_END, MARKS, PLAIN, ROUTE, TREASURE, WRECK, ZONES, baseFloor, byId, ceilingAt, depthOf, floorAt, logLines, logged, roam, type Discovery, type Vec3 } from './layout'
import { touchInput } from './input'
import { buildAliens } from './aliens'
import { buildLife } from './life'
import { MEGA, buildMega } from './mega'
import { buildSub } from './sub'
import { bite, blackout, crash, dash, distress, driveSound, foundSound, growl, heartbeat, hold, burstSound, lidSound, rising, scanSound, scream, readySound, sinkAway, sonar, wakeSound, staticSound, swellSound, trembleSound } from './sound'
import { discover, nextVessel, reveal, useGame } from './store'
import { LINES, hush, say, vesselName, zoneLine } from './radio'
import { furnish } from './room'
import { fetchAhead, ground, loadReal, reflections, weather, type Fish, type Real } from './real'
import { goEasy } from './surface'
import { carcass } from './relics'
import { loadDeep, type Deep } from './deep'
import { buildWake } from './wake'
import { buildTreasure, type Treasure } from './treasure'
import { warmer } from './warm'
import { buildWorld } from './world'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const v3 = (p: Vec3) => new THREE.Vector3(...p)
const turnTo = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

/** where the sub parks to look at something: back a little and off to one side,
 *  so the camera has a clean view past it */
function parkFor(d: Discovery) {
  const nx = Math.sin(d.face), nz = Math.cos(d.face), back = d.dist + 2.5, off = d.left ? -4 : 4
  const x = d.at[0] + nx * back + nz * off, z = d.at[2] + nz * back - nx * off
  const y = Math.max(d.at[1], floorAt(x, z) + 2.4)
  return { pos: new THREE.Vector3(x, y, z), heading: Math.atan2(x - d.at[0], z - d.at[2]) }
}

export interface Engine {
  start(): void
  scan(id?: string): void
  close(): void
  travel(zone: ZoneId): void
  visit(id: string): void
  /** leave the film early */
  skip(): void
  cancel(): void
  dispose(): void
}

export async function createEngine(canvas: HTMLCanvasElement, hud: { ping: () => HTMLElement | null; gauge: () => HTMLElement | null }, alive: () => boolean): Promise<Engine | null> {
  const game = useGame.getState
  const phone = matchMedia('(pointer: coarse)').matches
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const lite = phone || (navigator.hardwareConcurrency ?? 8) <= 4

  // no WebGL, no city: find out before 25 MB of it is on its way
  const probe = document.createElement('canvas').getContext('webgl2')
  if (!probe) throw new Error('WebGL 2 is not available')
  probe.getExtension('WEBGL_lose_context')?.loseContext()
  if (!OLD) fetchAhead(lite)

  // some browsers cap at 30 fps to save battery; that is not a slow machine
  const beats: number[] = []
  let beat = 0
  const listen = (t: number) => {
    if (beat) beats.push(t - beat)
    beat = t
    if (beats.length < 24) requestAnimationFrame(listen)
  }
  requestAnimationFrame(listen)

  await Promise.race([
    Promise.all([document.fonts.load(`40px ${DISPLAY}`), document.fonts.load(`800 40px ${TEXT}`), document.fonts.load(`700 40px ${TEXT}`), document.fonts.load(`800 40px ${STENCIL}`)]).catch(() => {}), // a blocked font is not worth the city
    new Promise((r) => setTimeout(r, 3500)),
  ])
  if (!alive()) return null

  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  renderer.debug.checkShaderErrors = import.meta.env.DEV
  // past about three million pixels a frame nobody sees the difference, but the machine does
  const sharpest = () => Math.min(devicePixelRatio, lite ? 1.4 : 2, Math.max(1, Math.sqrt(3e6 / (innerWidth * innerHeight))))
  let softer = 1
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05

  const env = reflections(renderer), ripple = ripples(renderer)
  ripple()
  reflect(env)
  goEasy(lite)
  const built = await buildWorld((progress) => game().set({ progress: progress * 0.7 }), alive, lite)
  if (!built) { renderer.dispose(); return null }
  const world = built
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(54, 1, 0.1, 1100)
  const life = buildLife(lite ? 0.5 : 1)
  const { sub, prop, lamps, beam, rename } = buildSub(vesselName(game().vessel), lite)
  const mega = buildMega(), aliens = buildAliens(), wake = buildWake(lite)
  mega.group.position.y = -900
  scene.add(world.group, life.group, aliens.group, sub, mega.group, wake.points)

  /* ---- light and water ---- */
  // one blue all the way down: it only ever gets darker
  const FOG = [new THREE.Color(0.006, 0.105, 0.222), new THREE.Color(0.004, 0.06, 0.135), new THREE.Color(0.002, 0.018, 0.042)]
  const fog = new THREE.FogExp2(FOG[0].clone(), 0.02)
  scene.fog = fog
  const uK = { value: 0 }, uFog = { value: fog.color }, uUp = { value: 20 }
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: { uK, uFog, uUp, uT: uTime },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d; uniform vec3 uFog; uniform float uK,uT,uUp;
        void main(){ vec3 v=normalize(d); float up=1.-uK;
          vec3 c=mix(uFog,uFog*1.5+vec3(.02,.1,.18)*up*up,smoothstep(-.02,.9,v.y)*.7);
          if(v.y>.04){ vec2 p=v.xz/v.y*uUp*.1;
            float w=sin(p.x*2.1+uT*.8+sin(p.y*1.7+uT*.5)*1.6)*sin(p.y*2.4-uT*.6+sin(p.x*1.3-uT*.4)*1.8);
            c+=vec3(.08,.3,.42)*pow(abs(1.-abs(w)),9.)*.16*up*up*up*smoothstep(.12,.7,v.y); }
          c+=up*up*(vec3(.14,.5,.78)*pow(max(dot(v,normalize(vec3(.3,.62,-.75))),0.),7.)*.34+vec3(.4,.78,1.)*pow(max(dot(v,normalize(vec3(.3,.62,-.75))),0.),42.)*.42);
          gl_FragColor=vec4(c,1.); }`,
    }),
  )
  sky.renderOrder = 30 // only where nothing else is
  scene.add(sky)
  const sun = new THREE.DirectionalLight('#b4dcff', 3.6)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(lite ? 2048 : 4096)
  Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 170 })
  sun.shadow.normalBias = 0.06
  sun.shadow.bias = -0.0004
  sun.shadow.radius = 5
  const hemi = new THREE.HemisphereLight('#6fb2e6', '#3d5c78', 1.75)
  const cabin = new THREE.PointLight('#ffdca0', 0, 16, 1.6)
  cabin.position.set(0, 3.4, 3)
  /* The lights hang from the scene itself, never from something that gets hidden: with one
     lamp more or less, every surface in the game would need a new program, and the picture
     would stand still while they are made. */
  const rig = new THREE.Group()
  rig.add(cabin, ...lamps, ...lamps.map((l) => l.target))
  scene.add(rig)
  const ahead = new THREE.Vector3(0, 0, -1)
  const local = new THREE.PointLight('#ffffff', 0, 1, 1)
  scene.add(local)
  /** the one city lamp near enough to matter; it fades out before it moves on */
  const lampLight = () => {
    let a = world.lamps[0], best = 1e9, next = 1e9
    for (const l of world.lamps) {
      const z = l.position.z - cam.position.z
      // one that lies ahead counts for more than one left behind
      const far = Math.abs(z) * lerp(1, 4, smoothstep(-z * Math.sign(ahead.z || -1), -0.3, 0.3) * smoothstep(Math.abs(ahead.z), 0, 0.6))
      if (far < best) { next = best; best = far; a = l } else if (far < next) next = far
    }
    const gap = next - best
    local.position.copy(a.position)
    local.color.copy(a.color)
    local.distance = a.distance
    local.decay = a.decay
    local.intensity = world.group.visible ? a.intensity * smoothstep(gap, 0, 16) : 0
  }
  // picks the two giants out of their own shadow
  const watch = new THREE.PointLight('#a9dcff', 0, 34, 1.1)
  watch.position.set(0, 15.5, 21)
  scene.add(sun, sun.target, hemi, watch)

  /* ---- scanner: a bar of light that sweeps down the object ---- */
  const uScan = { value: 0 }
  const scanner = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { uScan },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 u; uniform float uScan; void main(){ float y=1.-u.y, e=uScan*1.15;
        float bar=smoothstep(.012,0.,abs(y-e)), trail=step(y,e)*smoothstep(.4,0.,e-y);
        float grid=max(step(.94,fract(u.x*14.)),step(.94,fract(u.y*9.)));
        float edge=smoothstep(0.,.03,u.x)*smoothstep(1.,.97,u.x);
        gl_FragColor=vec4(vec3(1.,.78,.32)*(bar*1.4+trail*(.12+grid*.4))*edge,1.); }`,
    }),
  )
  scanner.visible = false
  scene.add(scanner)

  /* ---- post ---- */
  const composer = new EffectComposer(renderer)
  const ao = new N8AOPass(scene, cam, 1, 1)
  Object.assign(ao.configuration, { aoRadius: 1.5, distanceFalloff: 1, intensity: 2, gammaCorrection: false, halfRes: true,
    // it would draw everything see-through twice more, to keep the shading off a few bubbles
    transparencyAware: false })
  ao.configuration.color = new THREE.Color('#041a2a')
  const plain = new RenderPass(scene, cam)
  ao.enabled = !lite
  plain.enabled = lite
  composer.addPass(ao)
  composer.addPass(plain)
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.32, 0.7, 0.86))
  composer.addPass(new OutputPass())
  if (!lite) composer.addPass(new SMAAPass(1, 1))
  // what the camera feed does once the signal is gone
  const feed = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uS: { value: 0 }, uB: { value: 0 }, uD: { value: 0 }, uT: uTime, uJ: { value: calm ? 0 : 1 } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float uS,uB,uD,uT,uJ;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ float f=floor(mod(uT,60.)*18.)*uJ; vec2 p=u;
        // bands of the picture slip sideways now and then
        float band=floor(u.y*22.), slip=step(1.-.09*uS,h(vec2(band,f)));
        p.x+=slip*(h(vec2(f,band))-.5)*.09*uS*uJ;
        vec3 c=texture2D(tDiffuse,p).rgb; c.r=mix(c.r,texture2D(tDiffuse,p+vec2(.004*uS,0.)).r,uJ);
        // everything but the middle of the picture rushes outwards
        if(uB>.001){ vec3 z=c; for(int i=1;i<10;i++) z+=texture2D(tDiffuse,mix(p,vec2(.5,.52),uB*float(i)/9.)).rgb; c=z/10.; }
        float l=dot(c,vec3(.3,.6,.1));
        c=mix(c,vec3(l)*vec3(.82,1.,.93),uS*.62);
        float g=h(floor(gl_FragCoord.xy/2.)+f*3.7);
        c+=(g-.5)*uS*(.1+.35*slip);
        c*=1.-uS*.5*smoothstep(.35,.95,length(u-.5)*1.25);
        gl_FragColor=vec4(c*(1.-uD),1.); }`,
  })
  composer.addPass(feed)
  let W = 1, H = 1
  const resize = () => {
    W = canvas.clientWidth || innerWidth
    H = canvas.clientHeight || innerHeight
    const ratio = sharpest() * softer
    renderer.setPixelRatio(ratio)
    renderer.setSize(W, H, false)
    composer.setPixelRatio(ratio)
    composer.setSize(W, H)
    cam.aspect = W / H
    cam.fov = W < H ? 68 : 54
    cam.updateProjectionMatrix()
  }
  addEventListener('resize', resize)
  resize()

  /* ---- everything meets the graphics card before the dive starts ---- */
  const warm = warmer(renderer, scene, alive, () => game().phase === 'play')
  for (const t of await Promise.race([Promise.all(ground), new Promise<null[]>((r) => setTimeout(r, 6000, []))])) if (t) { renderer.initTexture(t); await new Promise((r) => setTimeout(r)) }
  scanner.visible = false
  await warm(scene, (done) => game().set({ progress: 0.7 + 0.12 * done }))
  if (!alive()) { composer.dispose(); renderer.dispose(); removeEventListener('resize', resize); return null }
  if (game().sound) readySound()
  // the filters too, with and without the bad reception
  composer.render()
  feed.enabled = false
  composer.render()

  /** things that stand still, and vanish in the murk when far enough away */
  let still: THREE.Mesh[] = []
  const survey = () => { still = []; scene.traverse((o) => { if (o.userData.murk) still.push(o as THREE.Mesh) }) }
  survey()
  function sweep() {
    // by here less than one part in five hundred of a thing's own colour is left
    const reach = 2.5 / fog.density
    for (const m of still) {
      const s = m.geometry.boundingSphere!, d = s.center.distanceTo(cam.position) - s.radius
      m.visible = d < reach
      m.renderOrder = clamp(Math.floor(d / 12), 0, 20) // nearest first: what they hide is never painted
    }
  }

  /* ---- state ---- */
  const portrait = () => W < H
  const pos = new THREE.Vector3(2.4, 2.9, 19), vel = { f: 0, turn: 0, up: 0 }
  /** on the title screen the sub sits side-on, then swings round to face the gate */
  let swing = 0.62
  let heading = 0.11, orbitX = 0, orbitY = 0, dragging: number | null = null, lastX = 0, lastY = 0
  let trip: { curve: THREE.CatmullRomCurve3; length: number; at: number; speed: number; heading: number; then?: () => void } | null = null
  let park: { pos: THREE.Vector3; heading: number } | null = null
  let glare = 1, scanT = 0, shiftX = 0, shiftY = 0, fright = 0
  const camPos = new THREE.Vector3(-1.2, 3.2, 34.5), look = new THREE.Vector3(-1.6, 8.9, 0)
  if (innerWidth < innerHeight) { camPos.set(0, 4, 43); look.set(0.4, -1.5, 0) }
  const keys: Record<string, boolean> = {}
  const seen = new Set<ZoneId>()
  /** zones already introduced */
  let told = new Set<ZoneId>()
  /** seconds past the edge; since reaching K-129; since the hunt began; into the attack */
  let edge = 0, seenWreck = -1, hunt = -1, strike = -1, lost = 0, dread = 0, eyes = 0, reach = 0
  const wreck = v3(WRECK)
  /** seconds since the creature bolted, while the view is held on it (-1: not); and how firmly, 0..1 */
  let chase = -1, pin = 0
  /** which way the eyes are, how far they have sunk back (0 to 1) and how fast, the seconds since they were gone */
  let facing = 0, sunk = 0, sinking = 0, leaving = -1, grin = 0
  /** the edge of the map: seconds spent pushing at it, and left of being turned back */
  let pushing = 0, veer = 0, warned = -99
  /** seconds into the film of the last chest coming up (-1: not running), and how long all has been quiet before it */
  let film = -1, calmFor = 0, left: THREE.Vector3 | null = null
  let treasure: Treasure | null = null
  const busy = () => game().fate !== 'free' || film >= 0
  const behind = () => {
    camPos.set(pos.x + Math.sin(heading) * 12, pos.y + 4.1, pos.z + Math.cos(heading) * 12)
    look.set(pos.x - Math.sin(heading) * 9, pos.y + 2.1, pos.z - Math.cos(heading) * 9)
  }
  /** The creature runs and your own view stays on it: the sub swings round to face
   *  the way it went. You keep the throttle; only the steering is taken. */
  const HOLD = 4.6
  function pursue(dt: number) {
    if (chase >= 0) {
      chase += dt
      if (chase > HOLD || trip || park || game().open || busy()) chase = -1
      else {
        const dx = life.zyrex.x - pos.x, dz = life.zyrex.z - pos.z
        const old = heading
        if (Math.hypot(dx, dz) > 2) heading = turnTo(heading, Math.atan2(-dx, -dz), 1 - Math.exp(-dt * 4.5 * smoothstep(chase, 0, 0.5)))
        vel.turn = lerp(vel.turn, clamp((heading - old) / Math.max(dt, 0.001), -1.2, 1.2), 0.1)
      }
    }
    pin = lerp(pin, chase >= 0 ? 1 : 0, 1 - Math.exp(-dt * (chase >= 0 ? 4 : 1.6)))
  }

  const go = (target: THREE.Vector3, h: number, then?: () => void) => {
    const near = (p: THREE.Vector3) => ROUTE.reduce((b, r, i) => (v3(r).distanceTo(p) < v3(ROUTE[b]).distanceTo(p) ? i : b), 0)
    const a = near(pos), b = near(target)
    const nodes: THREE.Vector3[] = []
    for (let i = a; a <= b ? i <= b : i >= b; i += a <= b ? 1 : -1) nodes.push(v3(ROUTE[i]))
    // drop a first/last node that would mean doubling back
    if (nodes.length > 1 && pos.distanceTo(nodes[1]) < nodes[0].distanceTo(nodes[1]) + 1) nodes.shift()
    if (nodes.length > 1 && target.distanceTo(nodes[nodes.length - 2]) < nodes[nodes.length - 1].distanceTo(nodes[nodes.length - 2]) + 1) nodes.pop()
    // coming back from past the beacon: go around it, not through it
    if (pos.z < BEACON[2] + 8 && target.z > pos.z && b < ROUTE.length) nodes.unshift(...(pos.z < EDGE - 24 ? [new THREE.Vector3(0, -80, PLAIN - 14), new THREE.Vector3(0, -76, EDGE - 155), new THREE.Vector3(0, -73.5, EDGE - 20)].filter((p, i) => p.z > pos.z + 6 && (i || Math.abs(pos.x) > 20)) : []), new THREE.Vector3(-8, -70, BEACON[2] + 2))
    const pts = [pos.clone(), ...nodes.filter((p) => p.distanceTo(pos) > 3 && p.distanceTo(target) > 3), target.clone()]
    if (pts.length === 2 && pos.distanceTo(target) < 0.5) { heading = h; then?.(); return }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
    curve.arcLengthDivisions = 400
    trip = { curve, length: curve.getLength(), at: 0, speed: Math.max(0, vel.f), heading: h, then }
    game().set({ autopilot: true })
  }
  const cancel = () => {
    trip = null
    game().set({ autopilot: false })
  }
  const close = () => {
    park = null
    scanner.visible = false
    game().set({ open: null, scanning: null })
  }
  const scan = (id = game().near ?? undefined) => {
    const d = byId(id ?? null)
    if (!d || busy() || (d.hidden && !game().revealed) || (d.kind === 'secret' && life.fleeing()) || game().scanning || game().open || game().phase !== 'play') return
    cancel()
    if (d.hidden) game().set({ invite: false })
    if (d.kind === 'wreck') seenWreck = Math.max(seenWreck, 0)
    if (d.kind !== 'secret') park = parkFor(d)
    scanT = 0
    scanner.scale.set(d.size[0] * 1.15, d.size[1] * 1.15, 1)
    scanSound()
    game().set({ scanning: d.id, near: null, logbook: false })
  }
  const visit = (id: string) => {
    const d = byId(id)
    if (!d || busy() || (d.hidden && !game().revealed)) return
    close()
    if (d.hidden) game().set({ invite: false })
    game().set({ logbook: false })
    const p = parkFor(d)
    go(p.pos, p.heading, () => scan(id))
  }
  const travel = (zone: ZoneId) => {
    if (busy()) return
    const z = ZONES.find((q) => q.id === zone)!
    close()
    game().set({ logbook: false })
    go(v3(z.stop), z.heading)
  }

  /* ---- input ---- */
  const DRIVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyQ']
  const typing = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement
    return t.closest?.('input, textarea, select') || ((e.code === 'Space' || e.code === 'Enter') && t.closest?.('button, a'))
  }
  const down = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'Escape') {
      const field = e.target as HTMLElement
      if (field.matches?.('input, textarea')) field.blur() // half a message is not thrown away by one key
      else if (film >= 0) skip()
      else if (game().open || game().scanning) close()
      else if (game().logbook) game().set({ logbook: false })
      else if (game().autopilot) cancel()
      return
    }
    // a menu button keeps the focus after a click; out on the dive Space means up, not that button again
    const held = document.activeElement
    if (e.code === 'Space' && game().phase === 'play' && !game().open && !game().logbook && held instanceof HTMLElement && held.matches('button, a')) held.blur()
    else if (typing(e)) return
    if (game().phase !== 'play' || busy()) return
    if (DRIVE.includes(e.code)) {
      if (game().open || game().logbook) return
      e.preventDefault()
      keys[e.code] = true
      if (trip) cancel()
    }
    if (e.repeat) return
    if (e.code === 'KeyE') { if (game().invite) visit(TREASURE.id); else scan() }
    if (e.code === 'KeyL' && !game().open && !game().scanning) game().set({ logbook: !game().logbook })
  }
  const release = () => { for (const k in keys) keys[k] = false; dragging = null }
  // a Mac never reports keys let go of while Command is down
  const up = (e: KeyboardEvent) => { keys[e.code] = false; if (e.key === 'Meta') release() }
  const pDown = (e: PointerEvent) => { if (e.button) return; dragging = e.pointerId; lastX = e.clientX; lastY = e.clientY }
  const pMove = (e: PointerEvent) => {
    if (dragging !== e.pointerId) return
    orbitX = clamp(orbitX - (e.clientX - lastX) * 0.005, -2.6, 2.6)
    orbitY = clamp(orbitY + (e.clientY - lastY) * 0.004, -0.5, 0.9)
    lastX = e.clientX
    lastY = e.clientY
  }
  const pUp = (e: PointerEvent) => { if (dragging === e.pointerId) dragging = null }
  addEventListener('keydown', down)
  addEventListener('keyup', up)
  addEventListener('blur', release)
  canvas.addEventListener('pointerdown', pDown)
  addEventListener('pointermove', pMove)
  addEventListener('pointerup', pUp)
  addEventListener('pointercancel', pUp)

  const blocked = (x: number, y: number, z: number, firm = false) =>
    world.solids.some((s) => (!firm || s.firm) && y < s.top + 1 && y > (s.low ?? -999) - 1.4 && Math.abs(x - s.x) < s.hx + 1.15 && Math.abs(z - s.z) < s.hz + 1.15)
  /** how much higher she will climb by herself to get over something */
  const HOP = 3
  const axis = (a: string, b: string, c: string, d: string) => (keys[a] || keys[b] ? 1 : 0) - (keys[c] || keys[d] ? 1 : 0)

  /** Past the last line things go wrong by distance, not by the clock: the signal
   *  weakens, dies, and a long way on K-129 calls. Nothing happens at the wreck
   *  itself. Once you have left it well behind, she crosses far ahead of you, and
   *  further on she comes. Getting back over the line calls it all off. */
  /** two eyes in the dark, a long way ahead. They need NOTICE seconds to open; from then on every
   *  metre towards them pushes them deeper, and DARE metres is all it takes. Stop, and they stop. Then
   *  the sea falls silent, the lamps begin to fail, and she is there. */
  const FAR = 365, NOTICE = 1.1, DARE = 26, WAIT = 13, STRIKE = 16
  let silent = false, failing = 0, pulse = 0
  /** a lamp on its last charge: sinking, with a slow uneven cough. Never quick enough to be a strobe */
  const cough = (t: number) => (Math.sin(t * 2.3) + Math.sin(t * 3.7 + 1.3) > 1.15 ? 0.3 : 1) * (0.88 + 0.12 * Math.sin(t * 5.1))
  function creep(dt: number) {
    const st = game(), on = strike < 0 && hunt >= 0 && leaving > 0.1, idle = st.open || st.scanning || st.logbook
    const hushed = !idle && (on || (strike >= 0 && strike < SHUT - 0.15))
    if (hushed !== silent) { if (hushed || strike < 0) sinkAway(hushed); silent = hushed }
    failing = lerp(failing, on || (strike >= 0 && strike < SNAP) ? 1 : 0, 1 - Math.exp(-dt * (strike >= SNAP ? 40 : 0.9)))
  }
  /** once she is out of sight your heart is all there is to hear, and it only gets faster. It stops dead
   *  before she lunges, and again before she bites */
  function pound(dt: number) {
    const st = game(), idle = st.open || st.scanning || st.logbook, alone = strike < 0 && hunt >= 0 && leaving > 1
    if (idle || !(alone || (strike >= 0 && strike < SHUT - 0.35) || (strike >= ABOVE + 0.75 && strike < RISE + 1.3))) { pulse = 0; return }
    if ((pulse -= dt) > 0) return
    const u = alone ? clamp((leaving - 1) / (STRIKE - 1), 0, 1) : 1, gap = lerp(0.7, 0.35, u)
    pulse = gap
    heartbeat(u, gap)
  }
  const LOST = 80, CALL = 150, LEFT = 62
  /** the attack, in seconds: lights out, eyes open far off, eyes shut, and then
   *  the lights come back with her right in front of you. She lunges, it goes black,
   *  and for a moment she seems to have missed. Seen from above, a very small
   *  submarine; then the mouth comes up around it and closes. */
  const EYES = 1.1, SHUT = 2.35, SNAP = 2.85, CUT = 3.88, ABOVE = 4.5, RISE = 5.6, BITE = 7.7, GONE = 8.05, BACK = 12
  /** her staging was worked out at a quarter of this size */
  const S = MEGA / 2.4
  const fromAbove = () => game().fate === 'taken' && strike >= CUT
  /** the second shot: straight up out of the deep, around the sub */
  function below(was: number) {
    const up = smoothstep(strike, RISE, BITE), snap = smoothstep(strike, BITE, GONE - 0.08)
    // if (was < ABOVE + 0.2 && strike >= ABOVE + 0.2) say(LINES.missed, true)
    if (was < RISE && strike >= RISE) rising()
    if (was < BITE && strike >= BITE) { hush(); bite(); fright = calm ? 0 : 2.2 }
    heading += 0.0035
    dread = 0
    eyes = 1
    reach = 1
    mega.group.visible = strike > RISE - 0.3
    // on her back end, nose up: skull at the top of the picture, split jaw at the bottom
    mega.group.rotation.set(-Math.PI / 2, 0, 0.3 - 0.12 * up, 'ZXY')
    mega.group.position.set(pos.x, pos.y - 8.5 * MEGA - 80 * S * (1 - up) ** 1.4 + 5 * S * snap, pos.z - 1.1 * MEGA)
    mega.uGape.value = lerp(0.85, 1.35, smoothstep(up, 0.2, 0.9)) * (1 - 0.96 * snap)
    if (strike >= GONE) game().set({ fate: 'gone' })
  }
  /** with no signal the picture breaks up in bursts: when each one starts and how
   *  long it lasts, in seconds, over and over. In between it is clear. */
  const BURSTS = [[0, 1.5], [7, 0.8], [12.5, 1.3], [20.5, 0.7]], ROUND = 27
  let fuzz = 0
  const burst = () => Math.max(...BURSTS.map(([at, long]) => { const t = (fuzz % ROUND) - at; return smoothstep(t, 0, 0.12) * (1 - smoothstep(t, long, long + 0.35)) }))
  function peril(dt: number) {
    const st = game()
    const out = st.phase === 'play' && pos.z < EDGE
    const depth = out ? 0.82 * smoothstep(EDGE - pos.z, 15, 190) - 0.42 * (1 - smoothstep(pos.distanceTo(wreck), 14, 34)) : 0
    fuzz = out ? fuzz + dt : 0
    lost = lerp(lost, strike >= 0 ? 0.12 : chase >= 0 || hunt >= 0 ? 0 : Math.max(0, depth) * burst(), 1 - Math.exp(-dt * 9))
    const rushIn = st.fate === 'taken' && strike > SNAP && !calm ? (strike < CUT ? 0.03 + 0.17 * smoothstep(strike, SNAP + 0.55, CUT) : 0.12 * smoothstep(strike, BITE - 0.25, BITE)) : 0
    feed.uniforms.uB.value = rushIn
    // black between the two shots
    const shut = st.fate === 'taken' && strike >= CUT ? 1 - smoothstep(strike, ABOVE, ABOVE + 0.7) : 0
    feed.uniforms.uD.value = shut
    feed.enabled = lost > 0.01 || rushIn > 0 || shut > 0
    feed.uniforms.uS.value = lost * (0.85 + 0.15 * Math.sin(uTime.value * 7))
    staticSound(st.fate === 'free' && !silent ? lost : 0)
    creep(dt)
    pound(dt)
    // nothing between you and those eyes
    const awe = hunt > 0.4 || strike >= 0
    if (awe !== st.awe) { st.set({ awe }); if (awe) hush() }
    if (strike < 0) {
      if (pos.z > EDGE + 5 || st.phase !== 'play') {
        edge = 0
        seenWreck = -1
        // home: this hunt is over
        hunt = -1
        if (st.signal !== 'ok') st.set({ signal: 'ok' })
      } else if (out && chase < 0 && !trip && !st.open && !st.scanning && !st.logbook) {
        const was = edge, far = EDGE - pos.z, away = pos.distanceTo(wreck)
        edge += dt
        if (was === 0) { sonar(); if (st.signal === 'ok') st.set({ signal: 'weak' }); say(LINES.edge, true) }
        if (st.signal === 'weak' && far > LOST) { st.set({ signal: 'lost' }); say(LINES.lost, true) }
        if (st.signal === 'lost' && far > CALL && seenWreck < 0) { st.set({ signal: 'call' }); say(LINES.call, true) }
        if (st.signal === 'call' && Math.floor(was / 3.2) !== Math.floor(edge / 3.2)) distress()
        if (seenWreck < 0 && away < 24) {
          seenWreck = 0
          st.set({ signal: 'call' })
          say(LINES.wreck, true)
        } else if (seenWreck >= 0) seenWreck += dt
        // the wreck left well behind, or gone past without stopping, or far too long out here
        if (hunt < 0 && away > LEFT && (seenWreck >= 0 || pos.z < WRECK[2] || (edge > 240 && pos.z < PLAIN))) {
          hunt = 0
          leaving = -1
          sunk = sinking = 0
          facing = heading + (portrait() ? 0 : 0.17)
          growl()
        }
      }
      mega.group.visible = hunt >= 0 && leaving < 0
      // the water keeps the rest of her to itself
      mega.uHaze.value = 0.62
      dread = lerp(dread, 0, 1 - Math.exp(-dt * 3))
      reach = 0.15
      if (hunt < 0 || st.open || st.scanning || st.logbook) return
      const was = hunt
      hunt += dt
      // right after the blink, whatever you are doing: at full speed the eyes are gone two seconds later
      if (was < 1.9 && hunt >= 1.9) say(LINES.pass, true)
      if (leaving >= 0) leaving += dt
      else {
        // something that heavy is slow to start and slow to stop
        const push = hunt < NOTICE ? 0 : hunt > WAIT ? 0.5 : Math.max(0, vel.f) / DARE, old = sunk
        sinking = lerp(sinking, push, 1 - Math.exp(-dt * 2.6))
        sunk = Math.min(1, sunk + sinking * dt)
        // if (old < 0.3 && sunk >= 0.3) say(LINES.flee, true)
        if (old < 0.4 && sunk >= 0.4) { wakeSound(); if (!calm) wake.stir(pos, facing) }
        if (sunk >= 1) leaving = 0
      }
      // wherever you turn they are still ahead of you, only a little late
      facing = turnTo(facing, heading + (portrait() ? 0 : 0.17), 1 - Math.exp(-dt * 1.1))
      // she sinks and turns her head away as she goes, so it is an animal leaving and not a picture shrinking
      const gap = FAR + 210 * sunk ** 1.5, sway = Math.sin(hunt * 0.8)
      mega.group.position.set(pos.x - Math.sin(facing) * gap + Math.cos(facing) * (5 * sway + 26 * sunk * sunk), pos.y + (portrait() ? 5 : 20) + 2 * Math.sin(hunt * 0.7) - 24 * sunk * sunk, pos.z - Math.cos(facing) * gap - Math.sin(facing) * (5 * sway + 26 * sunk * sunk))
      mega.group.rotation.set(0.2 * sunk, facing + 0.05 * sway + 0.6 * sunk ** 1.4, 0.04 * Math.sin(hunt * 0.5) - 0.1 * sunk, 'YXZ')
      mega.uGape.value = 0.12
      // they open, and blink once. The dark takes the smile first, then one eye, then the other
      eyes = smoothstep(hunt, 0.1, 0.8) * (1 - smoothstep(hunt, 1.4, 1.52) * (1 - smoothstep(hunt, 1.65, 1.85))) * (1 - 0.72 * smoothstep(sunk, 0.12, 0.8))
      grin = 0.042 * smoothstep(hunt, 0.5, 1.3) * (1 - smoothstep(sunk, 0.05, 0.48))
      if (leaving > STRIKE && out && !trip && pos.distanceTo(wreck) > LEFT - 12) {
        strike = 0
        hunt = -1
        hush()
        cancel()
        close()
        release()
        st.set({ fate: 'taken', near: null, scanning: null, logbook: false, lostAt: depthOf(pos.y) })
        scanner.visible = false
        blackout()
      }
      return
    }

    const was = strike
    strike += dt
    for (const o of world.landmarks) o.visible = strike < 0.8 || strike >= CUT || st.fate !== 'taken'
    mega.uHaze.value = 0.3
    if (st.fate === 'taken') {
      if (was < CUT && strike >= CUT) {
        // she goes under it instead, and leaves it turning over open water
        crash()
        fright = 0
        pos.set(0, -70, WRECK[2] - 52)
        vel.f = vel.up = 0
        heading = 0.7
      }
      if (strike >= CUT) return below(was)
      // the sub swings round to face it and is dragged clear of the seabed
      const k = 1 - Math.exp(-dt * 3)
      heading = turnTo(heading, 0, k)
      vel.f *= 0.94; vel.turn *= 0.9; vel.up *= 0.9
      if (strike < SNAP) {
        if (pos.z > PLAIN - 40) pos.x = lerp(pos.x, clamp(pos.x, -6, 6), k)
        pos.y = lerp(pos.y, Math.max(pos.y, floorAt(pos.x, pos.z) + 18), k)
      }
      const near = strike >= SNAP, a = clamp((strike - SNAP) / (CUT + 0.08 - SNAP), 0, 1)
      if (was < SHUT - 0.15 && strike >= SHUT - 0.15) hold(SNAP - strike)
      if (was < SNAP && near) { scream(); fright = calm ? 0 : 1.3 }
      // dark until she is there; the lamps cough twice on the way out
      dread = near ? 0 : smoothstep(strike, 0, 0.75) * (!calm && strike < 0.7 && Math.sin(strike * 17) > 0.35 ? 0.35 : 1)
      eyes = near ? 1 : 0.8 * smoothstep(strike, EYES, EYES + 0.35) * (1 - smoothstep(strike, SHUT - 0.1, SHUT))
      reach = near ? smoothstep(a, 0, 0.5) : 0.1
      // far off and creeping closer; then a beat in your face, and the lunge
      const gap = (near ? (deep ? 33 : 21) * (1 - a * a * a) : lerp(64, 48, strike / SNAP)) * S
      // head down while the jaws open, so the eyes stay on you; then up and over
      const nod = near ? 0.16 + 0.2 * smoothstep(a, 0.05, 0.5) - 0.36 * smoothstep(a, 0.68, 1) : 0
      mega.group.visible = strike > EYES - 0.1
      mega.group.position.set(pos.x, pos.y + (near ? 0.6 + 7.4 * smoothstep(a, 0.2, 1) + 19 * nod : 6) * S, pos.z - 8 * MEGA - gap)
      // jaws spring open as the light hits her
      mega.uGape.value = near ? 0.3 + 0.7 * smoothstep(a, 0.05, 0.5) : 0.12
      mega.group.rotation.set(nod, 0, near ? Math.sin(strike * 9) * 0.05 : Math.sin(strike) * 0.05, 'YXZ')
      return
    }
    // in the dark
    if (strike < BACK || (st.line && strike < BACK + 4)) return
    const n = nextVessel()
    rename(vesselName(n))
    strike = hunt = seenWreck = -1
    for (const o of world.landmarks) o.visible = true
    edge = lost = dread = 0
    fright = 0
    life.calm()
    told = new Set(['hero'])
    mega.group.visible = false
    pos.set(2.4, 2.9, 19)
    heading = 0.11
    vel.f = vel.turn = vel.up = orbitX = orbitY = 0
    camPos.set(pos.x + 5.5, pos.y + 3.4, pos.z + 12)
    look.set(0, 5, 0)
    st.set({ fate: 'free', zone: 'hero', signal: 'ok' })
    since = uTime.value
    say(LINES.reborn(n), true)
  }

  function drive(dt: number) {
    if (busy()) return
    const st = game(), free = st.phase === 'play' && !st.open && !st.scanning && !st.logbook
    if (trip) {
      const left = trip.length - trip.at
      trip.speed = Math.min(trip.speed + 9 * dt, 23, Math.sqrt(2 * 8 * Math.max(left, 0)) + 0.4)
      trip.at = Math.min(trip.length, trip.at + trip.speed * dt)
      const u = trip.at / trip.length
      pos.copy(trip.curve.getPointAt(u))
      const t = trip.curve.getTangentAt(u), want = left < 7 ? trip.heading : Math.atan2(-t.x, -t.z), old = heading
      if (left < 7 || Math.hypot(t.x, t.z) > 0.2) heading = turnTo(heading, want, 1 - Math.exp(-dt * 3.2))
      vel.f = trip.speed
      vel.turn = lerp(vel.turn, clamp((heading - old) / Math.max(dt, 0.001), -1.2, 1.2), 0.1)
      vel.up = lerp(vel.up, t.y * trip.speed * 0.4, 0.08)
      if (left < 0.06) {
        const then = trip.then
        trip = null
        vel.f = 0
        game().set({ autopilot: false })
        then?.()
      }
      return
    }
    if (park) {
      const k = 1 - Math.exp(-dt * 2.4)
      pos.lerp(park.pos, k)
      heading = turnTo(heading, park.heading, k)
      vel.f *= 0.92; vel.turn *= 0.9; vel.up *= 0.9
      return
    }
    const f = free ? clamp(axis('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown') + touchInput.y, -1, 1) : 0
    const r = free && chase < 0 && veer <= 0 ? clamp(axis('KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight') - touchInput.x, -1, 1) : 0
    const u = free ? clamp(axis('Space', 'Space', 'KeyQ', 'KeyQ') + touchInput.lift, -1, 1) : 0
    const e = 1 - Math.exp(-dt * 1.4)
    // out on the plain the current gets stronger towards the rim, so nobody meets an invisible wall
    const rim = pos.z < PLAIN - 20 ? Math.max(smoothstep(FAR_END + 45 - pos.z, 0, 45) * Math.cos(heading), smoothstep(Math.abs(pos.x) - roam(pos.z), -40, 0) * -Math.sin(heading) * Math.sign(pos.x)) * Math.sign(f) : 0
    const power = 1 - 0.7 * clamp(rim, 0, 1)
    vel.f += ((f < 0 ? f * 5 : f * 12) * power - vel.f) * e
    vel.turn += (r * 1.05 - vel.turn) * Math.min(1, e * 2)
    vel.up += (u * 6 - vel.up) * Math.min(1, e * 1.6)
    heading += vel.turn * dt
    const x = pos.x - Math.sin(heading) * vel.f * dt, z = pos.z - Math.cos(heading) * vel.f * dt
    const stuck = blocked(pos.x, pos.y, pos.z)
    // something low ahead, with open water above it: she lifts over it by herself instead of stopping dead
    if (f && u >= 0 && !stuck) {
      const far = Math.sign(f) * (0.6 + Math.abs(vel.f) * 0.4), ax = pos.x - Math.sin(heading) * far, az = pos.z - Math.cos(heading) * far
      if (blocked(ax, pos.y, az) && !blocked(ax, pos.y, az, true)) for (let h = 0.5; h <= HOP; h += 0.5) {
        if (pos.y + h > ceilingAt(pos.z) || blocked(pos.x, pos.y + h, pos.z)) break
        if (!blocked(ax, pos.y + h, az)) { vel.up += (5.5 - vel.up) * Math.min(1, dt * 7); break }
      }
    }
    const y = pos.y + vel.up * dt
    // the edge of the map: canyon walls too high to climb, and open water on every side
    const over = (px: number, pz: number) => Math.max(0, Math.abs(px) - roam(pz)) + Math.max(0, pz - 34) + Math.max(0, FAR_END - pz) + Math.max(0, floorAt(px, pz) - baseFloor(pz) - 11)
    // one axis after the other, so a corner cannot be cut; whoever is outside can only come back in
    const okX = over(x, pos.z) <= over(pos.x, pos.z), side = okX ? x : pos.x, okZ = over(side, z) <= over(side, pos.z)
    pushing = okX && okZ ? Math.max(0, pushing - dt) : pushing + dt
    if (pushing > 0.5 && veer <= 0 && hunt < 0) {
      veer = 2.6
      pushing = 0
      if (uTime.value - warned > 12) { warned = uTime.value; say(LINES.bounds, true) }
    }
    if (veer > 0) {
      // back towards the middle, and on the way you were already going
      veer -= dt
      const on = pos.z > 20 ? 1 : pos.z < FAR_END + 60 ? -1 : Math.cos(heading) >= 0 ? 1 : -1
      heading = turnTo(heading, Math.atan2(pos.x / 14, on), 1 - Math.exp(-dt * 2.2))
    }
    if ((stuck || !blocked(x, pos.y, pos.z)) && okX) pos.x = x
    else vel.f *= 0.9
    if ((stuck || !blocked(pos.x, pos.y, z)) && okZ) pos.z = z
    else vel.f *= 0.9
    if (stuck || !blocked(pos.x, y, pos.z)) pos.y = y
    else vel.up = 0
    // ride up over the seabed, and stop short of the surface
    const low = floorAt(pos.x, pos.z) + 1.9
    if (pos.y < low) {
      // a wall costs her speed; an ordinary slope does not
      vel.f *= Math.exp(-dt * 6 * Math.max(0, low - pos.y - 0.5))
      pos.y = Math.max(low - 0.9, lerp(pos.y, low, 1 - Math.exp(-dt * 13)))
      vel.up = Math.max(0, vel.up)
    }
    const high = ceilingAt(pos.z)
    if (pos.y > high) { pos.y = lerp(pos.y, high, 1 - Math.exp(-dt * 5)); vel.up = Math.min(0, vel.up) }
  }

  const P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3()
  function frame(dt: number) {
    if (film >= DARK && film < HOME) return shoot()
    const st = game(), focus = byId(st.scanning ?? st.open)
    if (fromAbove()) {
      // pulling up and up, and still not far enough to see all of her
      const h = (portrait() ? 50 : 34) + (portrait() ? 95 : 72) * smoothstep(strike, ABOVE + 0.3, BITE - 0.5)
      P.set(pos.x + 1.5, pos.y + h, pos.z + 6)
      T.copy(pos)
      if (camPos.distanceTo(P) > 20) { camPos.copy(P); look.copy(T) }
    } else if (st.fate === 'taken') {
      // right behind the sub: she comes straight at you, over its shoulder
      P.set(pos.x + 0.4, pos.y + 2.2, pos.z + (portrait() ? 13.5 : 11.5))
      T.set(pos.x, pos.y + 2.6, pos.z - 24)
    } else if (st.phase !== 'play') { if (portrait()) { P.set(0, 4, 43); T.set(0.4, -1.5, 0) } else { P.set(-1.2, 3.2, 34.5); T.set(-1.6, 8.9, 0) } }
    else if (focus && focus.kind !== 'secret') {
      N.set(Math.sin(focus.face), 0.1, Math.cos(focus.face))
      T.set(...focus.at)
      P.copy(T).addScaledVector(N, focus.dist * (portrait() ? 1.25 : 1))
      P.y = Math.max(P.y, floorAt(P.x, P.z) + 0.8)
    } else if (focus) {
      T.set(...focus.at)
      N.copy(pos).sub(T).setY(0).normalize()
      P.copy(pos).addScaledVector(N, 7).add(new THREE.Vector3(0, 2.4, 0))
    } else {
      if (dragging === null) { orbitX *= Math.exp(-dt * 1.6); orbitY *= Math.exp(-dt * 1.6) }
      const a = heading + orbitX, r = (portrait() ? 13.5 : 12) * Math.cos(orbitY)
      P.set(pos.x + Math.sin(a) * r, pos.y + 4.1 + Math.sin(orbitY) * 9, pos.z + Math.cos(a) * r)
      P.y = Math.max(P.y, floorAt(P.x, P.z) + 0.7)
      const ahead = 9 * Math.cos(orbitX)
      T.set(pos.x - Math.sin(heading) * ahead, pos.y + 2.1 + vel.up * 0.22, pos.z - Math.cos(heading) * ahead)
      if (pin > 0.01) {
        // eyes on it, over the sub's shoulder so the hull is not in the way
        P.x += Math.cos(heading) * 3.4 * pin
        P.z -= Math.sin(heading) * 3.4 * pin
        P.y += 0.6 * pin
        N.copy(life.zyrex).sub(pos)
        const d = Math.max(N.length(), 1)
        T.lerp(N.multiplyScalar(Math.max(9, Math.min(d, 14)) / d).add(pos).setY(Math.max(N.y, pos.y - 3) + 1.6), pin * 0.85)
      }
    }
    const k = 1 - Math.exp(-dt * (focus ? 2.6 : st.fate === 'taken' ? 5 : 3.2))
    camPos.lerp(P, k)
    look.lerp(T, k)
    cam.position.copy(camPos)
    if (fright > 0) cam.position.add(new THREE.Vector3(Math.sin(fright * 71), Math.sin(fright * 93), 0).multiplyScalar(calm ? 0 : 0.12 * fright))
    cam.lookAt(look)
    // the picture stretches as she comes
    cam.fov = (portrait() ? 68 : 54) - (calm ? 0 : 14 * pin) + (st.fate === 'taken' && !calm && !fromAbove() ? 20 * smoothstep(strike, SNAP, CUT) : 0)
    // keep the subject clear of the open panel
    const panel = st.open !== null || (phone && st.logbook)
    shiftX = lerp(shiftX, panel && !portrait() && W > (phone ? 560 : 700) ? Math.min(250, W * 0.2) : 0, k)
    shiftY = lerp(shiftY, panel && portrait() ? H * 0.27 : 0, k)
    cam.setViewOffset(W, H, shiftX, shiftY, W, H)
  }

  function mood(dt: number) {
    // dip the headlights up close, so they never bleach what you are reading
    const filming = film >= DARK && film < HOME
    glare = filming ? 0 : lerp(glare, park ? 0.12 : 1, 1 - Math.exp(-dt * 4))
    const over = fromAbove() // the camera is high up for that shot, but the water stays deep
    // nothing underneath but water; and nothing around that she could be stuck in
    world.group.visible = !over && !(game().fate === 'taken' && strike > 0.9)
    // the start is already well down, and every stop after it is deeper and darker
    const k = over ? 0.86 : smoothstep(-cam.position.y, -42, 74), dark = smoothstep(-cam.position.y, 2, 70)
    uK.value = k
    uUp.value = 90 - cam.position.y
    if (k < 0.5) fog.color.lerpColors(FOG[0], FOG[1], k * 2)
    else fog.color.lerpColors(FOG[1], FOG[2], k * 2 - 1)
    const cz = cam.position.z, grave = (1 - smoothstep(cz, -80, -54)) * smoothstep(cz, -160, -136)
    // two places get a light of their own: the giants at the gate, and the galleon
    const lit = over ? 0 : Math.max(smoothstep(cz, -26, 4), 0.85 * grave)
    if (cz > -45) watch.position.set(0, 15.5, 21)
    else if (real) watch.position.set(-3, -4, -107)
    else watch.position.set(-9, -1, -96)
    fog.density = (0.0195 + k * 0.006) * (1 - 0.6 * pin)
    fog.color.multiplyScalar(1 - 0.93 * dread)
    // out past the last line it gets darker and thicker, but only little by little
    const remote = over ? 0 : smoothstep(EDGE - cz, 10, 260) * (1 - smoothstep(strike, 0.7, 1.1))
    fog.color.multiplyScalar(1 - 0.4 * remote)
    fog.density *= 1 + 0.12 * remote
    const alight = 1 - dread, close = game().fate === 'taken' && strike >= SNAP
    if (close) fog.density *= over ? lerp(1, 0.5, smoothstep(strike, RISE, BITE - 0.6)) : 0.55
    sun.intensity = (3.2 * Math.pow(1 - k, 1.5) + 0.3) * alight
    hemi.intensity = (lerp(1.45, 0.8, k) + (over ? 2.6 : close ? 3.4 : 0)) * alight * alight
    watch.intensity = (real && cz < -45 ? 90 : 46) * lit * alight
    if (real) watch.color.set(cz < -45 && pin < 0.01 ? '#dcecf2' : '#a9dcff')
    // the first submarine lies in a little cold light, so the spire over it shows from far off
    const tomb = deep && !over && strike < 0 ? 1 - smoothstep(cam.position.distanceTo(wreck), 34, 78) : 0
    if (tomb > 0) { watch.position.set(WRECK[0] - 7, WRECK[1] + 15, WRECK[2] + 5); watch.intensity = 85 * tomb * alight; watch.color.set('#9fd0e6') }
    if (pin > 0.01) {
      // enough light travelling behind it to see its shape
      V.copy(cam.position).sub(life.zyrex)
      watch.position.copy(life.zyrex).addScaledVector(V, Math.min(0.5, 11 / Math.max(V.length(), 1))).y += 6
      watch.intensity = 190 * pin * (0.12 + 0.88 * smoothstep(watch.position.distanceTo(pos), 9, 26)) * smoothstep(chase < 0 ? HOLD : chase, 0.2, 1.2)
    }
    const weak = failing < 0.01 ? 1 : lerp(1, 0.42 * (calm ? 1 : cough(uTime.value)), failing)
    lamps.forEach((l) => (l.intensity = weak * lerp(60, 420, dark) * glare * alight * (close ? 0.5 : 1) * (!close && fright > 0 && Math.sin(fright * 60) > 0.2 ? 0.05 : 1)))
    beam.uniforms.uA.value = weak * lerp(0.07, 0.13, dark) * glare * alight * (close ? 0.25 : 1)
    cabin.intensity = weak * lerp(0, 34, filming ? 0 : dark) * alight * (close ? 0.3 : 1)
    return dark
  }

  function sense() {
    const st = game()
    let zone: ZoneId = 'hero'
    for (const z of ZONES) if (pos.z < z.from) zone = z.id
    if (zone !== st.zone || !seen.has(zone)) {
      seen.add(zone)
      if (zone !== 'hero') sonar()
      st.set({ zone })
    }
    const aim = MARKS.find((m) => pos.z > m.past)?.zone ?? null
    if (aim !== st.aim) st.set({ aim })
    if (!told.has(zone)) {
      told.add(zone)
      say(zoneLine(zone))
    }
    let near: string | null = null
    if (!trip && !st.open && !st.scanning && hunt < 0) {
      let best = 99
      for (const d of DISCOVERIES) {
        const dx = d.at[0] - pos.x, dy = d.at[1] - pos.y, dz = d.at[2] - pos.z, r = Math.hypot(dx, dy, dz)
        if (r > d.reach || (d.hidden && !st.revealed) || (d.kind === 'secret' && life.fleeing())) continue
        const facing = (-Math.sin(heading) * dx - Math.cos(heading) * dz) / Math.max(r, 0.1)
        const score = r - 5 * facing - (d.kind === 'secret' ? 3 : 0)
        if (facing > -0.35 && score < best) { best = score; near = d.id }
      }
    }
    if (near !== st.near) st.set({ near })
    // driven on: the offer is withdrawn, the logbook still knows the way
    if (st.invite && left && pos.distanceTo(left) > 14 && !trip) st.set({ invite: false })
    // everything found: once nobody is reading or on the way somewhere, the last chest comes up.
    // Not to someone out past the beacon, who has other things to worry about: it waits for them to come back
    const ready = treasure && !st.revealed && !trip && !st.open && !st.scanning && !st.logbook && hunt < 0 && chase < 0 && pos.z > BEACON[2] && logLines(false).every((l) => logged(l, st.found))
    calmFor = ready ? calmFor + Math.min(0.5, uTime.value - sensed) : 0
    sensed = uTime.value
    if (calmFor > (uTime.value - since < 14 ? 5 : 0.9)) roll()
  }
  /** when the dive, or a new submarine, set off; and when the surroundings were last looked at */
  let since = 0, sensed = 0

  /* ---- the last chest: a short film, in the game itself ---- */
  const DARK = 0.8, SAND = 6.4, BREAK = 8.2, FRONT = 13, LID = 13.9, NAME = 15.6, OUT = 20.4, HOME = 21.2, DONE = 22
  function roll() {
    film = 0
    calmFor = 0
    release()
    cancel()
    close()
    game().set({ film: 1, near: null, line: null })
    hush()
    swellSound()
  }
  function skip() { if (film >= 0 && film < OUT) { film = OUT; game().set({ film: 1 }) } }
  function direct(dt: number) {
    const st = game()
    if (film < 0) { if (st.revealed) treasure?.pose(1, 1, 0.42, -1, 0); return }
    const was = film, at = (s: number) => was < s && film >= s
    film += dt
    if (at(DARK)) st.set({ film: 2 })
    if (at(DARK + 0.9)) say(LINES.whole, true)
    if (at(SAND)) { say(LINES.stirs, true); trembleSound(BREAK - SAND) }
    if (at(BREAK)) burstSound()
    if (at(LID - 0.15)) { hush(); lidSound() }
    if (at(NAME)) st.set({ film: 3 })
    if (at(OUT)) { st.set({ film: 1 }); hush() }
    if (at(HOME)) { behind(); reveal(); world.solids.push(hoard) }
    if (at(DONE)) {
      film = -1
      left = pos.clone()
      st.set({ film: 0, invite: true })
      say(LINES.hoard, true)
      return
    }
    const over = film >= OUT, up = over ? 1 : smoothstep(film, BREAK, BREAK + 3.4), lid = over ? 1 : smoothstep(film, LID, LID + 2)
    // a few heaves on the way up rather than one smooth lift
    const heave = up < 1 && up > 0 ? up + 0.035 * Math.sin(up * 19) * (1 - up) : up
    treasure?.pose(heave, lid, over ? 0.42 : smoothstep(film, LID + 0.3, LID + 2.6), film > BREAK - 0.5 ? film - BREAK + 0.5 : -1, calm || over ? 0 : smoothstep(film, SAND, BREAK) * (1 - smoothstep(film, BREAK + 2.6, BREAK + 3.8)))
  }
  const hoard = { x: TREASURE.at[0], z: TREASURE.at[2], hx: 2.6, hz: 2.6, top: TREASURE.at[1] + 1.6 }
  if (game().revealed) world.solids.push(hoard)
  /** the camera of the film: across the wreck, down to the trembling sand, then up to the open chest */
  function shoot() {
    const [x, y, z] = TREASURE.at, f = TREASURE.face, tall = portrait() ? 1.55 : 1
    /** a spot by the chest: to its right, up, and out in front of it */
    const by = (o: THREE.Vector3, r: number, u: number, n: number) => o.set(x + Math.cos(f) * r + Math.sin(f) * n, y + u, z - Math.sin(f) * r + Math.cos(f) * n)
    const go = (a: number, b: number) => (calm ? 0.6 : clamp((film - a) / (b - a), 0, 1))
    if (film < SAND) {
      const u = go(DARK, SAND)
      camPos.set(lerp(-7, 1, u), lerp(-9.5, -11.4, u), lerp(-74, -79.5, u))
      look.set(lerp(6, 14, u), lerp(-7, -10.5, u), -108)
    } else if (film < FRONT) {
      const u = go(SAND, FRONT)
      by(camPos, lerp(-5, -2.4, u) * tall, lerp(-0.2, 1.3, u), lerp(8.6, 9.6, u) * tall)
      by(look, 0, lerp(-1, 0.6, smoothstep(u, 0.1, 0.6)), 0)
    } else {
      const u = calm ? 1 : go(FRONT, NAME + 2.4), e = u * u * (3 - 2 * u)
      // close on the lock, then drawing back as the light comes up, which leaves the water above it for the title
      by(camPos, lerp(1.8, 0.2, e), lerp(0.7, 1.9, e), lerp(7.2, 11.5, e) * tall)
      by(look, 0, lerp(0.4, 2.35, e), 0)
    }
    camPos.y = Math.max(camPos.y, floorAt(camPos.x, camPos.z) + 0.6)
    cam.position.copy(camPos)
    if (!calm && film > SAND && film < BREAK + 3.6) {
      const s = 0.07 * smoothstep(film, SAND, BREAK) * (1 - smoothstep(film, BREAK + 1.6, BREAK + 3.6)), t = film
      cam.position.x += s * (Math.sin(t * 47) + Math.sin(t * 31)) * 0.5
      cam.position.y += s * (Math.sin(t * 53) + Math.sin(t * 29)) * 0.5
    }
    cam.lookAt(look)
    cam.fov = portrait() ? 68 : 46
    shiftX = shiftY = 0
    cam.setViewOffset(W, H, 0, 0, W, H)
  }

  const V = new THREE.Vector3()
  /** the gauge is only touched when its reading has changed */
  let dial: HTMLElement | null = null, hand: Element | null = null, figure: Element | null = null, reading = '', turned = NaN
  function instruments() {
    const g = hud.gauge()
    if (g) {
      if (g !== dial) { dial = g; hand = g.querySelector('[data-needle]'); figure = g.querySelector('[data-depth]'); reading = ''; turned = NaN }
      // with no signal the gauge has nothing to go by
      const out = game().signal === 'lost' || game().signal === 'call', wild = uTime.value * (calm ? 0.4 : 1)
      const d = out ? 200 + 200 * Math.sin(wild * 1.7) * Math.sin(wild * 4.3 + 1) : depthOf(pos.y), at = Math.round(-1300 + clamp(d / 400, 0, 1) * 2600) / 10
      if (at !== turned) hand?.setAttribute('transform', `rotate(${(turned = at)} 60 60)`)
      const text = out ? '– – –' : `${d} m`
      if (figure && text !== reading) figure.textContent = reading = text
    }
    const p = hud.ping()
    if (!p) return
    const lost = p.dataset.zone === 'wreck', stop = lost ? WRECK : MARKS.find((m) => m.zone === p.dataset.zone)?.at
    let show = false
    if (stop && !game().open && !game().scanning && !game().near && !busy() && hunt < 0) {
      V.set(stop[0], stop[1] + (lost ? 4.5 : 0), stop[2])
      const dist = V.distanceTo(pos)
      V.project(cam)
      if (dist > 14 && V.z < 1 && Math.abs(V.x) < 0.95 && Math.abs(V.y) < 0.9) {
        show = true
        p.style.transform = `translate(${((V.x + 1) / 2) * W}px, ${clamp(((1 - V.y) / 2) * H, 120, H - 210)}px) translate(-50%, -100%)`
        const m = p.querySelector('[data-dist]')
        const far = `${Math.round(dist)} m`
        if (m && m.textContent !== far) m.textContent = far
      }
    }
    p.style.opacity = show ? '1' : '0'
  }

  let real: Real | null = null, deep: Deep | null = null
  let garden: ((cam: THREE.Camera) => void) | null = null
  let last = performance.now(), raf = 0, n = 0, settled = 0, shaded = 0
  /** how often this screen refreshes; the running frame time, and the share of frames that came late */
  let tick = 16.7, avg = 16, late = 0
  /** every second refresh only; how far the picture has been simplified */
  let half = false, slow = 0, beaten = 0
  const gaps: number[] = []
  /** 105 pictures a second and up: here half of them is still 52 or more */
  const FAST = 9.5
  /** background loading still going on */
  let loading = !OLD
  const calmDown = () => { settled = performance.now(); late = 0; avg = half ? tick * 2 : tick }
  function loop(now: number) {
    raf = requestAnimationFrame(loop)
    // the first guess at the refresh rate was made while the page was loading, and a window can move to another screen
    if (beaten && slow < 9 && gaps.push(now - beaten) === 60) {
      const real = clamp(gaps.sort((a, b) => a - b)[15], 6.8, 16.7)
      gaps.length = 0
      if (real < tick * 0.75 || (tick < 16 && real > tick * 1.3)) { tick = real; half = tick < FAST; calmDown() }
    }
    beaten = now
    if (half && now - last < tick * 1.5) return
    // nobody sees the city yet: leave the graphics card to the loading, and to the loader's video
    if (!game().live) return
    const raw = now - last, dt = Math.min(0.05, raw / 1000)
    last = now
    uTime.value += dt
    const t = uTime.value
    drive(dt)
    pursue(dt)
    peril(dt)
    direct(dt)
    const st = game()
    if (st.scanning) {
      const d = byId(st.scanning)!
      scanT += dt / (calm ? 0.5 : 1.25)
      uScan.value = scanT
      scanner.visible = true
      if (d.kind === 'secret') scanner.lookAt(cam.position)
      else scanner.rotation.set(0, d.face, 0)
      scanner.position.set(...d.at).add(V.set(Math.sin(scanner.rotation.y), 0, Math.cos(scanner.rotation.y)).multiplyScalar(0.4))
      if (scanT >= 1) {
        scanner.visible = false
        if (d.kind === 'secret') {
          // no answer, no entry: it bolts for the deep, too fast to follow, and you watch it go
          growl()
          dash()
          fright = 1
          life.flee(pos)
          chase = 0
        } else foundSound()
        discover(d.id)
        st.set({ scanning: null, open: d.kind === 'secret' ? null : d.id })
      }
    }
    fright = Math.max(0, fright - dt * 0.5)

    sub.position.set(pos.x, pos.y + (calm ? 0 : Math.sin(t * 1.1) * 0.08), pos.z)
    swing = st.phase === 'play' ? swing * Math.exp(-dt * 2.4) : 0.62
    sub.rotation.set(clamp(vel.up * 0.045, -0.35, 0.35), heading + swing, vel.turn * 0.2 + (calm ? 0 : Math.sin(t * 0.8) * 0.015), 'YXZ')
    rig.position.copy(sub.position)
    rig.rotation.copy(sub.rotation)
    prop.rotation.z += dt * (3 + vel.f * 1.4)
    frame(dt)
    sub.visible = film >= DARK && film < HOME ? false : st.phase !== 'play' || cam.position.distanceTo(sub.position) > 2.7
    const dark = mood(dt)
    mega.pose(t, eyes, reach, strike < 0 || strike >= CUT ? 0 : strike < SNAP ? eyes : 0.12, hunt >= 0 ? grin : 0, hunt >= 0 ? 1 - smoothstep(sunk, 0.42, 0.74) : 1, hunt >= 0 ? 1 - smoothstep(sunk, 0.66, 0.97) : 1)
    wake.update(dt)
    cam.getWorldDirection(ahead)
    sweep()
    life.update(t, dt, cam.position, ahead, pos, heading, vel.f)
    garden?.(cam)
    real?.update(t, dt, cam.position, pos)
    deep?.update(cam.position)
    aliens.update(t, dt, cam.position, pos, hunt >= 0 || strike >= 0)
    const z = byId('secret:zyrex')!
    z.at = life.zyrex.toArray() as Vec3
    world.rings.forEach((r, i) => r.rotation.set(i * 0.5 + (i ? t * 0.12 * (i % 2 ? 1 : -1) : 0), i ? t * 0.09 * (i + 1) : 0, 0))
    // the ring facing the avenue must stay open for the sub to pass
    world.rings[0].rotation.set(0, 0, t * 0.05)
    const pulse = Math.pow(Math.max(0, Math.sin(t * 1.5)), 6)
    world.wreckLamp.intensity = cam.position.distanceTo(world.wreckLamp.position) < 110 ? 9 * (Math.sin(t * 11) * Math.sin(t * 2.3) > -0.25 ? 1 : 0.12) * (1 - dread) : 0
    lampLight()
    world.beaconLamp.color.setRGB(0.6 + pulse * 3, 0.12 + pulse * 0.5, 0.06 + pulse * 0.2)
    sun.target.position.set(Math.round(cam.position.x / 8) * 8, Math.round(cam.position.y / 8) * 8 - 6, Math.round((cam.position.z - 14) / 8) * 8)
    sun.position.copy(sun.target.position).add(V.set(-28, 62, 26))
    sky.position.copy(cam.position)
    sky.scale.setScalar(mega.group.visible ? 3.4 : 1) // she is longer than the backdrop is far
    const sixth = ++n % 6 === 0 && st.phase === 'play'
    if (sixth && !busy()) sense()
    instruments()
    if (sixth) driveSound(film >= 0 ? 0 : vel.f, dark, film >= 0 ? 0 : smoothstep(-pos.z, 256, 300))
    if (cam.position.y > -90) ripple() // no sunlight reaches further
    // shadows down here are soft and slow: thirty times a second is plenty
    if (now - shaded > 30) { shaded = now; renderer.shadowMap.needsUpdate = true }
    composer.render()
    if (raw < 200) pace(now, raw)
  }

  /** Even steps look smoother than fast ones that stumble. So a quick screen is given every
   *  second refresh from the first frame on; only if that is still too much is the picture
   *  made simpler, and put back if that did not help. */
  function pace(now: number, raw: number) {
    const aim = half ? tick * 2 : tick
    avg += (raw - avg) * 0.03
    late += ((raw > aim + Math.min(tick * 0.5, 7) ? 1 : 0) - late) * 0.015
    if (now - settled < (loading ? 5000 : 2500) || late < 0.14 || slow > 3 || (loading && avg < 24)) return
    if (!half && tick < 12) { half = true; return calmDown() }
    if (!slow) before = avg
    slow++
    if (slow === 4 && avg > before * 0.88) softer = 1 // it bought nothing: the limit is elsewhere
    else if (slow === 4) return
    else softer = [0.84, 0.84, 0.64][slow - 1]
    ao.enabled = !lite && (slow === 1 || slow === 4)
    plain.enabled = !ao.enabled
    resize()
    calmDown()
  }
  beats.sort((a, b) => a - b)
  tick = clamp(beats[beats.length >> 2] ?? 16.7, 6.8, 34)
  half = tick < FAST
  let before = 0
  calmDown()
  raf = requestAnimationFrame(loop)

  // the real models follow in the background; without them the old wreck stands in
  let gone = false, planted = false
  const stock = async (f: Fish) => {
    const trial = new THREE.Group()
    for (const { geo, mat } of Object.values(f)) { const m = new THREE.InstancedMesh(geo, mat, 1); m.castShadow = true; trial.add(m) }
    await warm(trial)
    life.stock(f)
  }
  const here = () => !gone && alive()
  let nearby = () => {}, settledIn = () => {}
  const near = new Promise<void>((r) => { nearby = r }), whole = new Promise<void>((r) => { settledIn = r })
  const rest = async () => {
    const r = await loadReal(renderer, warm, scene, cam, world.spots, world.wild, world.solids, lite, here, env, stock, (tend) => { planted = true; garden = tend; survey() })
    real = r
    if (!r) return
    game().set({ progress: 0.93 })
    survey()
    // one after the other: together they would crowd out the game
    await weather(sub, r.env, warm).catch((e) => console.warn('the hull stays clean', e))
    await furnish(r.parts, env, lite).then(async (g) => { await warm(g); if (gone) return; scene.add(g); world.simple.visible = false }).catch((e) => console.warn('the habitat keeps its plain furniture', e))
    nearby()
    // what waits past the last line; its own stand-ins stay if this part fails
    await loadDeep(renderer, warm, lite, here, r, mega, world.group, world.first, world.solids, life.hatch).then((d) => { deep = d }).catch((e) => console.warn('the deep did not load', e))
    // and what lives there, and died there
    await carcass(r.parts, env, world.solids).then(async (m) => { await warm(m); if (gone) return; scene.add(m); world.landmarks.push(m); world.ribs.visible = false; survey() }).catch((e) => console.warn('the whale did not load', e))
    await Promise.all((['crab', 'isopod', 'ray', 'eel'] as const).map(r.parts)).then(async ([crab, isopod, ray, eel]) => { if (gone) return; aliens.hatch({ crab, isopod, ray, eel }, env); await warm(aliens.group) }).catch((e) => console.warn('nothing hatched', e))
  }
  /** the last chest, ready under the sand */
  const hide = async () => {
    if (gone) return
    const t = buildTreasure(real, lite)
    t.pose(1, 1, 1, 1, 0)
    await warm(t.group)
    if (gone) return
    t.pose(0, 0, 0, -1, 0)
    scene.add(t.group)
    world.lamps.push(t.lamp)
    treasure = t
  }
  if (OLD) { nearby(); settledIn(); void hide() }
  else rest()
    .catch((e) => { console.warn('models did not load', e); if (gone) return; if (!planted) world.spare(false); world.spare(true); survey() })
    .then(hide).catch((e) => console.warn('no last chest', e))
    .finally(() => { nearby(); settledIn(); loading = false; calmDown() })

  // a quick connection has the city furnished in a few seconds: better one short wait than things popping up
  // on the way, and with it everything further down, so that nothing is left to build while you steer. On a slow
  // one the dive starts anyway and the rest follows during play
  const patience = setInterval(() => game().phase === 'loading' && game().set({ progress: Math.min(0.97, game().progress + 0.004) }), 120)
  const within = (p: Promise<void>, ms: number) => Promise.race([p.then(() => true), new Promise<boolean>((r) => setTimeout(r, ms, false))])
  if (await within(near, 6000)) await within(whole, 5000)
  clearInterval(patience)

  const engine: Engine = {
    start() {
      game().set({ phase: 'play', live: true })
      since = uTime.value
      seen.add('hero')
      if (!told.has('hero')) { told.add('hero'); say(zoneLine('hero')) }
    },
    scan, close, travel, visit, cancel, skip,
    dispose() {
      gone = true
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize)
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', release)
      hush()
      removeEventListener('pointermove', pMove)
      removeEventListener('pointerup', pUp)
      removeEventListener('pointercancel', pUp)
      canvas.removeEventListener('pointerdown', pDown)
      composer.dispose()
      renderer.dispose()
    },
  }
  if (import.meta.env.DEV) {
    Object.assign(window, {
      __game: {
        film: (at?: number) => { if (at !== undefined) film = at; return film }, roll,
        attack: () => { strike = 0; hunt = -1; hush(); cancel(); release(); game().set({ fate: 'taken', lostAt: depthOf(pos.y) }); blackout() },
        free: () => { half = false; slow = 9 }, // tests: as fast as it will go
        solids: world.solids, ready: () => OLD || !!real, deep: () => OLD || !loading, scene,
        engine, store: useGame, renderer, composer, sun, blocked, floorAt, ROUTE, DISCOVERIES, parkFor, ZONES,
        jump(x: number, y: number, z: number, h: number) { cancel(); park = null; chase = -1; pin = 0; pos.set(x, y, z); heading = h; behind() },
        peril: () => ({ silent, leaving, sunk, eyes, lamp: lamps[0].intensity, edge, seenWreck, hunt, strike, lost, fleeing: life.fleeing(), chase, cam: cam.position.toArray(), zyrex: life.zyrex.toArray(), mega: mega.group.position.toArray(), gape: mega.uGape.value }),
        stats: () => ({ ms: +avg.toFixed(1), late: +late.toFixed(2), tick: +tick.toFixed(1), half, slow, pos: pos.toArray().map((q) => +q.toFixed(1)), heading: +heading.toFixed(2), speed: +vel.f.toFixed(1), blocked: blocked(pos.x, pos.y, pos.z) }),
      },
    })
  }
  return engine
}
