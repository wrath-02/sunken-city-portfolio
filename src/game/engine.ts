import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { N8AOPass } from 'n8ao'
import type { ZoneId } from './layout'
import { DISPLAY, TEXT, uTime } from './kit'
import { DISCOVERIES, EDGE, ROUTE, WRECK, ZONES, byId, depthOf, floorAt, type Discovery, type Vec3 } from './layout'
import { touchInput } from './input'
import { buildAliens } from './aliens'
import { buildLife } from './life'
import { MEGA, buildMega } from './mega'
import { buildSub } from './parts'
import { bite, dash, distress, driveSound, foundSound, growl, lunge, passBy, scanSound, sonar, staticSound } from './sound'
import { discover, nextVessel, useGame } from './store'
import { LINES, hush, say, vesselName, zoneLine } from './radio'
import { buildWorld } from './world'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const v3 = (p: Vec3) => new THREE.Vector3(...p)
const turnTo = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k

/** where the sub parks to look at something: back a little and off to one side,
 *  so the camera has a clean view past it */
function parkFor(d: Discovery) {
  const nx = Math.sin(d.face), nz = Math.cos(d.face), back = d.dist + 2.5
  const x = d.at[0] + nx * back + nz * 4, z = d.at[2] + nz * back - nx * 4
  const y = Math.max(d.at[1], floorAt(x, z) + 2.4)
  return { pos: new THREE.Vector3(x, y, z), heading: Math.atan2(x - d.at[0], z - d.at[2]) }
}

export interface Engine {
  start(): void
  scan(id?: string): void
  close(): void
  travel(zone: ZoneId): void
  visit(id: string): void
  tour(): void
  cancel(): void
  dispose(): void
}

export async function createEngine(canvas: HTMLCanvasElement, hud: { ping: () => HTMLElement | null; gauge: () => HTMLElement | null }, alive: () => boolean): Promise<Engine | null> {
  const game = useGame.getState
  const phone = matchMedia('(pointer: coarse)').matches
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const lite = phone || (navigator.hardwareConcurrency ?? 8) <= 4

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
    Promise.all([document.fonts.load(`40px ${DISPLAY}`), document.fonts.load(`800 40px ${TEXT}`), document.fonts.load(`700 40px ${TEXT}`)]),
    new Promise((r) => setTimeout(r, 3500)),
  ])
  if (!alive()) return null

  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  let ratio = Math.min(devicePixelRatio, lite ? 1.4 : 2)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05

  const built = await buildWorld((progress) => game().set({ progress }), alive)
  if (!built) { renderer.dispose(); return null }
  const world = built
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(54, 1, 0.1, 420)
  const life = buildLife(lite ? 0.5 : 1)
  const { sub, prop, lamps, beam, rename } = buildSub(vesselName(game().vessel))
  // starts visible but far below, so its shaders compile behind the title screen
  const mega = buildMega(), aliens = buildAliens()
  mega.group.position.y = -900
  scene.add(world.group, life.group, aliens.group, sub, mega.group)

  /* ---- light and water ---- */
  const FOG = [new THREE.Color(0.05, 0.27, 0.29), new THREE.Color(0.012, 0.095, 0.14), new THREE.Color(0.004, 0.026, 0.045)]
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
          vec3 c=mix(uFog,uFog*1.5+vec3(.07,.19,.15)*up*up,smoothstep(-.02,.5,v.y));
          if(v.y>.04){ vec2 p=v.xz/v.y*uUp*.16;
            float w=sin(p.x*2.1+uT*.8+sin(p.y*1.7+uT*.5)*1.6)*sin(p.y*2.4-uT*.6+sin(p.x*1.3-uT*.4)*1.8);
            c+=vec3(.5,.75,.62)*pow(abs(1.-abs(w)),9.)*.32*up*up*up*smoothstep(.06,.5,v.y); }
          c+=vec3(.7,.78,.6)*pow(max(dot(v,normalize(vec3(-.35,.85,-.4))),0.),7.)*.85*up*up;
          gl_FragColor=vec4(c,1.); }`,
    }),
  )
  scene.add(sky)
  const sun = new THREE.DirectionalLight('#e9ffe2', 3.6)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(lite ? 2048 : 4096)
  Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 170 })
  sun.shadow.normalBias = 0.06
  sun.shadow.bias = -0.0004
  sun.shadow.radius = 5
  const hemi = new THREE.HemisphereLight('#a8e0d6', '#7d7f68', 1.75)
  const cabin = new THREE.PointLight('#ffdca0', 0, 16, 1.6)
  cabin.position.set(0, 3.4, 3)
  sub.add(cabin)
  scene.add(sun, sun.target, hemi)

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
  Object.assign(ao.configuration, { aoRadius: 1.5, distanceFalloff: 1, intensity: 2, gammaCorrection: false, halfRes: true })
  ao.configuration.color = new THREE.Color('#06201f')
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
    uniforms: { tDiffuse: { value: null }, uS: { value: 0 }, uT: uTime, uJ: { value: calm ? 0 : 1 } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float uS,uT,uJ;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ float f=floor(mod(uT,60.)*18.)*uJ; vec2 p=u;
        // bands of the picture slip sideways now and then
        float band=floor(u.y*22.), slip=step(1.-.09*uS,h(vec2(band,f)));
        p.x+=slip*(h(vec2(f,band))-.5)*.09*uS*uJ;
        vec3 c=texture2D(tDiffuse,p).rgb; c.r=mix(c.r,texture2D(tDiffuse,p+vec2(.004*uS,0.)).r,uJ);
        float l=dot(c,vec3(.3,.6,.1));
        c=mix(c,vec3(l)*vec3(.82,1.,.93),uS*.62);
        float g=h(floor(gl_FragCoord.xy/2.)+f*3.7);
        c+=(g-.5)*uS*(.1+.35*slip);
        c*=1.-uS*.5*smoothstep(.35,.95,length(u-.5)*1.25);
        gl_FragColor=vec4(c,1.); }`,
  })
  feed.enabled = false
  composer.addPass(feed)
  let W = 1, H = 1
  const resize = () => {
    W = canvas.clientWidth || innerWidth
    H = canvas.clientHeight || innerHeight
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

  /* ---- state ---- */
  const portrait = () => W < H
  const pos = new THREE.Vector3(3.2, 3.1, 11), vel = { f: 0, turn: 0, up: 0 }
  let heading = 0.3, orbitX = 0, orbitY = 0, dragging: number | null = null, lastX = 0, lastY = 0
  let trip: { curve: THREE.CatmullRomCurve3; length: number; at: number; speed: number; heading: number; then?: () => void } | null = null
  let park: { pos: THREE.Vector3; heading: number } | null = null
  let glare = 1, scanT = 0, shiftX = 0, shiftY = 0, tourStop = -1, tourWait = 0, fright = 0
  const camPos = new THREE.Vector3(-3.6, 2.6, 20), look = new THREE.Vector3(-0.2, 5.6, 0)
  const keys: Record<string, boolean> = {}
  const seen = new Set<ZoneId>()
  /** zones each speaker has already introduced */
  let told = new Set<ZoneId>()
  /** seconds past the edge; since reaching MATSYA-01; since the hunt began; into the attack */
  let edge = 0, seenWreck = -1, hunt = -1, strike = -1, lost = 0, looking = 0, across = true
  const passAt = new THREE.Vector3(), wreck = v3(WRECK)
  const busy = () => game().fate !== 'free'

  const go = (target: THREE.Vector3, h: number, then?: () => void) => {
    const near = (p: THREE.Vector3) => ROUTE.reduce((b, r, i) => (v3(r).distanceTo(p) < v3(ROUTE[b]).distanceTo(p) ? i : b), 0)
    const a = near(pos), b = near(target)
    const nodes: THREE.Vector3[] = []
    for (let i = a; a <= b ? i <= b : i >= b; i += a <= b ? 1 : -1) nodes.push(v3(ROUTE[i]))
    // drop a first/last node that would mean doubling back
    if (nodes.length > 1 && pos.distanceTo(nodes[1]) < nodes[0].distanceTo(nodes[1]) + 1) nodes.shift()
    if (nodes.length > 1 && target.distanceTo(nodes[nodes.length - 2]) < nodes[nodes.length - 1].distanceTo(nodes[nodes.length - 2]) + 1) nodes.pop()
    // coming back from past the beacon: go around it, not through it
    if (pos.z < -334 && target.z > pos.z && b < ROUTE.length) nodes.unshift(new THREE.Vector3(-7, -70, -340))
    const pts = [pos.clone(), ...nodes.filter((p) => p.distanceTo(pos) > 3 && p.distanceTo(target) > 3), target.clone()]
    if (pts.length === 2 && pos.distanceTo(target) < 0.5) { heading = h; then?.(); return }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
    curve.arcLengthDivisions = 400
    trip = { curve, length: curve.getLength(), at: 0, speed: Math.max(0, vel.f), heading: h, then }
    game().set({ autopilot: true })
  }
  const cancel = () => {
    trip = null
    tourStop = -1
    game().set({ autopilot: false, touring: false })
  }
  const close = () => {
    park = null
    game().set({ open: null })
  }
  const scan = (id = game().near ?? undefined) => {
    const d = byId(id ?? null)
    if (!d || busy() || (d.kind === 'secret' && life.fleeing()) || game().scanning || game().open || game().phase !== 'play') return
    cancel()
    if (d.kind === 'wreck') seenWreck = Math.max(seenWreck, 0)
    if (d.kind !== 'secret') park = parkFor(d)
    scanT = 0
    scanner.scale.set(d.size[0] * 1.15, d.size[1] * 1.15, 1)
    scanSound()
    game().set({ scanning: d.id, near: null })
  }
  const visit = (id: string) => {
    const d = byId(id)
    if (!d || busy()) return
    close()
    game().set({ logbook: false })
    const p = parkFor(d)
    go(p.pos, p.heading, () => scan(id))
  }
  const travel = (zone: ZoneId) => {
    if (busy()) return
    const z = ZONES.find((q) => q.id === zone)!
    close()
    game().set({ logbook: false })
    tourStop = -1
    game().set({ touring: false })
    go(v3(z.stop), z.heading)
  }
  const nextTourStop = () => {
    tourStop++
    if (tourStop >= ZONES.length) return cancel()
    const z = ZONES[tourStop]
    go(v3(z.stop), z.heading, () => (tourWait = 6))
    game().set({ touring: true })
  }
  const tour = () => { if (busy()) return; close(); game().set({ logbook: false }); tourStop = 0; nextTourStop() }

  /* ---- input ---- */
  const DRIVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyC']
  const typing = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement
    return t.closest?.('input, textarea, select') || ((e.code === 'Space' || e.code === 'Enter') && t.closest?.('button, a'))
  }
  const down = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'Escape') {
      if (game().open) close()
      else if (game().logbook) game().set({ logbook: false })
      else if (game().autopilot || game().touring) cancel()
      return
    }
    if (typing(e) || game().phase !== 'play' || busy()) return
    if (DRIVE.includes(e.code)) {
      if (game().open || game().logbook) return
      e.preventDefault()
      keys[e.code] = true
      if (trip || tourStop >= 0) cancel()
    }
    if (e.repeat) return
    if (e.code === 'KeyE') scan()
    if (e.code === 'KeyL' && !game().open) game().set({ logbook: !game().logbook })
  }
  const up = (e: KeyboardEvent) => { keys[e.code] = false }
  const release = () => { for (const k in keys) keys[k] = false; dragging = null }
  const pDown = (e: PointerEvent) => { dragging = e.pointerId; lastX = e.clientX; lastY = e.clientY }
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

  const blocked = (x: number, y: number, z: number) =>
    world.solids.some((s) => y < s.top + 1 && y > (s.low ?? -999) - 1.4 && Math.abs(x - s.x) < s.hx + 1.15 && Math.abs(z - s.z) < s.hz + 1.15)
  const axis = (a: string, b: string, c: string, d: string) => (keys[a] || keys[b] ? 1 : 0) - (keys[c] || keys[d] ? 1 : 0)

  /** Past the edge the signal dies, MATSYA-01 calls, and staying there brings
   *  her overhead once. Then she turns round. Leaving in time calls it all off. */
  const PASS = 8, STRIKE = 12, BITE = 2.6, GONE = 3.05, BACK = 6.9
  function peril(dt: number) {
    const st = game()
    let who: 'VEX' | 'ZYREX' = st.possessed ? 'ZYREX' : 'VEX'
    const out = st.phase === 'play' && pos.z < EDGE
    const depth = out ? 0.42 + 0.4 * smoothstep(EDGE - pos.z, 0, 60) - 0.42 * (1 - smoothstep(pos.distanceTo(wreck), 14, 34)) : 0
    lost = lerp(lost, strike >= 0 ? 0.55 : depth, 1 - Math.exp(-dt * 2.5))
    feed.enabled = lost > 0.01
    feed.uniforms.uS.value = lost * (0.85 + 0.15 * Math.sin(uTime.value * 7))
    staticSound(st.fate === 'gone' ? 0 : lost)
    if (strike < 0) {
      if (pos.z > EDGE + 5 || st.phase !== 'play') {
        edge = 0
        seenWreck = -1
        if (hunt < 0 || hunt > PASS) hunt = -1
        if (st.signal !== 'ok') st.set({ signal: 'ok' })
      } else if (out && !trip && !st.open && !st.scanning && !st.logbook) {
        const was = edge
        edge += dt
        if (was === 0 && life.fleeing() && !st.possessed) {
          who = 'ZYREX'
          st.set({ possessed: true })
          told = new Set(['contact'])
        }
        if (was === 0) { sonar(); st.set({ signal: 'lost' }); say(who, LINES.edge[who], true) }
        if (was < 6 && edge >= 6 && seenWreck < 0) { st.set({ signal: 'call' }); say(who, LINES.call[who], true) }
        if (st.signal === 'call' && Math.floor(was / 3.2) !== Math.floor(edge / 3.2)) distress()
        if (seenWreck < 0 && pos.distanceTo(wreck) < 24) {
          seenWreck = 0
          st.set({ signal: 'call' })
          say(who, LINES.wreck[who], true)
        } else if (seenWreck >= 0) seenWreck += dt
        // a few seconds with the wreck, or too long out here, or right past it
        if (hunt < 0 && (seenWreck > 6 || edge > 34 || pos.z < WRECK[2] - 34)) { hunt = 0; across = pos.z < -418; passBy() }
      }
      mega.group.visible = hunt >= 0 && hunt < PASS
      if (hunt < 0) return
      if (st.open || st.scanning || st.logbook) { if (hunt > PASS) return }
      const was = hunt
      hunt += dt
      if (was < 2.6 && hunt >= 2.6 && edge > 0) say(who, LINES.pass[who], true)
      if (was < PASS + 1.4 && hunt >= PASS + 1.4) growl()
      if (hunt < PASS) {
        const u = hunt / PASS
        if (across) {
          // broadside through the open water behind the wreck, left to right
          const z = Math.min(WRECK[2] - 27, pos.z - 36), y = floorAt(0, z) + 15
          mega.group.position.set(clamp(pos.x, -12, 12) + lerp(-86, 142, u), y - Math.sin(u * 3.1) * 1.5, z - 6)
          mega.group.rotation.set(0, Math.PI / 2 - 0.1, 0.1, 'YXZ')
          mega.uGape.value = 0.2 + 0.14 * Math.sin(hunt * 1.3)
        } else {
          // the canyon is too narrow for that: she goes over the top instead
          const x = clamp(pos.x, -7, 7), up = Math.max(pos.y, floorAt(x, pos.z) + 4)
          mega.group.position.set(x + 1.5, up + 22, pos.z + lerp(110, -190, u))
          mega.group.rotation.set(0, Math.PI, 0.06, 'YXZ')
          mega.uGape.value = 0.22
        }
      }
      if (hunt > STRIKE && out && !trip) {
        strike = 0
        hunt = -1
        hush()
        cancel()
        close()
        release()
        st.set({ fate: 'taken', near: null, scanning: null, logbook: false, lostAt: depthOf(pos.y) })
        scanner.visible = false
        lunge()
      }
      return
    }

    const was = strike
    strike += dt
    if (st.fate === 'taken') {
      // the sub swings round to face it and is dragged clear of the seabed
      const k = 1 - Math.exp(-dt * 3)
      heading = turnTo(heading, 0, k)
      vel.f *= 0.94; vel.turn *= 0.9; vel.up *= 0.9
      const a = Math.min(1, strike / BITE), gap = 130 * (1 - a * a * (0.35 + 0.65 * a))
      if (strike < BITE) {
        pos.x = lerp(pos.x, clamp(pos.x, -6, 6), k)
        pos.y = lerp(pos.y, Math.max(pos.y, floorAt(pos.x, pos.z) + 18), k)
      }
      const past = Math.max(0, strike - BITE) * 46
      const tilt = 0.2 * (1 - a * 0.6)
      if (was < BITE && strike >= BITE) { passAt.copy(pos); bite(); fright = calm ? 0 : 2.2 }
      if (strike < BITE) passAt.copy(pos)
      mega.group.visible = true
      mega.group.rotation.set(-tilt, 0, Math.sin(strike * 2.2) * 0.12, 'YXZ')
      mega.group.position.set(passAt.x, passAt.y + 1.2 - Math.sin(tilt) * gap, passAt.z - 5.6 * MEGA - gap + past)
      // jaws open on the way in and slam shut around the sub
      mega.uGape.value = strike < BITE ? 0.12 + 0.88 * smoothstep(strike, 0.8, 2.1) : Math.max(0, 1 - (strike - BITE) / 0.2)
      if (strike >= BITE) pos.z = passAt.z + past
      if (strike >= GONE) st.set({ fate: 'gone' })
      return
    }
    // in the dark
    if (was < GONE + 0.9 && strike >= GONE + 0.9) say('ZYREX', LINES.eaten, true)
    if (strike < BACK || (st.line && strike < BACK + 4)) return
    const n = nextVessel()
    rename(vesselName(n))
    strike = hunt = seenWreck = -1
    edge = lost = 0
    fright = 0
    life.calm()
    told = new Set(['hero'])
    mega.group.visible = false
    pos.set(3.2, 3.1, 11)
    heading = 0.3
    vel.f = vel.turn = vel.up = orbitX = orbitY = 0
    camPos.set(pos.x + 5.5, pos.y + 3.4, pos.z + 12)
    look.set(0, 5, 0)
    st.set({ fate: 'free', zone: 'hero', signal: 'ok' })
    say('VEX', LINES.reborn(n), true)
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
    const r = free ? clamp(axis('KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight') - touchInput.x, -1, 1) : 0
    const u = free ? clamp(axis('Space', 'Space', 'KeyC', 'KeyC') + touchInput.lift, -1, 1) : 0
    const e = 1 - Math.exp(-dt * 1.4)
    // the motor dies away well past the wreck, so nobody meets an invisible wall
    const power = Math.cos(heading) > 0 ? 1 - 0.85 * smoothstep(-pos.z, 462, 505) : 1
    vel.f += ((f < 0 ? f * 5 : f * 12) * power - vel.f) * e
    vel.turn += (r * 1.05 - vel.turn) * Math.min(1, e * 2)
    vel.up += (u * 6 - vel.up) * Math.min(1, e * 1.6)
    heading += vel.turn * dt
    const x = pos.x - Math.sin(heading) * vel.f * dt, z = pos.z - Math.cos(heading) * vel.f * dt, y = pos.y + vel.up * dt
    const stuck = blocked(pos.x, pos.y, pos.z)
    if ((stuck || !blocked(x, pos.y, pos.z)) && Math.abs(x) < 40) pos.x = x
    else vel.f *= 0.9
    if ((stuck || !blocked(pos.x, pos.y, z)) && z < 34 && z > -520) pos.z = z
    else vel.f *= 0.9
    if (stuck || !blocked(pos.x, y, pos.z)) pos.y = y
    else vel.up = 0
    // ride up over the seabed, and stop short of the surface
    const low = floorAt(pos.x, pos.z) + 1.9
    if (pos.y < low) { pos.y = lerp(pos.y, low, 1 - Math.exp(-dt * 9)); vel.up = Math.max(0, vel.up) }
    pos.y = Math.min(pos.y, 15)
  }

  const P = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3()
  function frame(dt: number) {
    const st = game(), focus = byId(st.scanning ?? st.open)
    if (st.fate === 'taken') {
      // low and to one side, so the jaws and the sub are both in the picture
      const m = strike < BITE ? pos : passAt
      P.set(m.x + (portrait() ? 4 : 11.5), m.y + 0.6, m.z + (portrait() ? 42 : 29))
      T.set(m.x - (portrait() ? 0 : 1), m.y + 5, m.z - 12)
    } else if (st.phase !== 'play') { P.set(-3.6, 2.6, 20); T.set(portrait() ? 1.4 : -0.2, 5.6, 0) }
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
      // when she passes overhead you cannot help looking up
      looking = lerp(looking, !calm && hunt > 0.5 && hunt < PASS - 0.4 ? 1 : 0, 1 - Math.exp(-dt * 1.8))
      if (!across) P.y -= looking * 2.2
      const ahead = 9 * Math.cos(orbitX)
      T.set(pos.x - Math.sin(heading) * ahead, pos.y + 2.1 + vel.up * 0.22 + looking * (across ? 3 : 7.5), pos.z - Math.cos(heading) * ahead)
    }
    const k = 1 - Math.exp(-dt * (focus ? 2.6 : 3.2))
    camPos.lerp(P, k)
    look.lerp(T, k)
    cam.position.copy(camPos)
    if (fright > 0) cam.position.add(new THREE.Vector3(Math.sin(fright * 71), Math.sin(fright * 93), 0).multiplyScalar(calm ? 0 : 0.12 * fright))
    cam.lookAt(look)
    // keep the subject clear of the open panel
    const panel = st.open !== null
    shiftX = lerp(shiftX, panel && !portrait() && W > 700 ? Math.min(250, W * 0.2) : 0, k)
    shiftY = lerp(shiftY, panel && portrait() ? H * 0.27 : 0, k)
    cam.setViewOffset(W, H, shiftX, shiftY, W, H)
  }

  function mood(dt: number) {
    // dip the headlights up close, so they never bleach what you are reading
    glare = lerp(glare, park ? 0.12 : 1, 1 - Math.exp(-dt * 4))
    const k = smoothstep(-cam.position.y, -2, 74), dark = smoothstep(-cam.position.y, 14, 70)
    uK.value = k
    uUp.value = Math.max(4, 24 - cam.position.y)
    if (k < 0.5) fog.color.lerpColors(FOG[0], FOG[1], k * 2)
    else fog.color.lerpColors(FOG[1], FOG[2], k * 2 - 1)
    // the water clears a little while she crosses, so you see all of her
    fog.density = (0.0195 + k * 0.006) * (1 - 0.42 * looking)
    sun.intensity = 3.6 * Math.pow(1 - k, 1.5) + 0.3
    hemi.intensity = lerp(1.75, 0.75, k) + (strike >= 0 && game().fate === 'taken' ? 2.4 * smoothstep(strike, 1.6, 2.5) : hunt >= 0 && hunt < PASS ? 2.6 * looking : 0)
    hemi.color.set('#a8e0d6').lerp(new THREE.Color('#5d9fd0'), k)
    lamps.forEach((l) => (l.intensity = lerp(60, 420, dark) * glare * (fright > 0 && Math.sin(fright * 60) > 0.2 ? 0.05 : 1)))
    beam.uniforms.uA.value = lerp(0.07, 0.13, dark) * glare
    cabin.intensity = lerp(0, 34, dark)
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
    if (!told.has(zone)) {
      told.add(zone)
      const who = st.possessed ? 'ZYREX' : 'VEX'
      say(who, zoneLine(zone, who))
    }
    let near: string | null = null
    if (!trip && !st.open && !st.scanning && hunt < 0) {
      let best = 99
      for (const d of DISCOVERIES) {
        const dx = d.at[0] - pos.x, dy = d.at[1] - pos.y, dz = d.at[2] - pos.z, r = Math.hypot(dx, dy, dz)
        if (r > d.reach || (d.kind === 'secret' && life.fleeing())) continue
        const facing = (-Math.sin(heading) * dx - Math.cos(heading) * dz) / Math.max(r, 0.1)
        const score = r - 5 * facing - (d.kind === 'secret' ? 3 : 0)
        if (facing > -0.35 && score < best) { best = score; near = d.id }
      }
    }
    if (near !== st.near) st.set({ near })
  }

  const V = new THREE.Vector3()
  function instruments() {
    const g = hud.gauge()
    if (g) {
      // with no signal the gauge has nothing to go by
      const out = game().signal !== 'ok', wild = uTime.value * (calm ? 0.4 : 1)
      const d = out ? 150 + 150 * Math.sin(wild * 1.7) * Math.sin(wild * 4.3 + 1) : depthOf(pos.y), n = g.querySelector<SVGElement>('[data-needle]'), t = g.querySelector('[data-depth]')
      n?.setAttribute('transform', `rotate(${-130 + clamp(d / 300, 0, 1) * 260} 60 60)`)
      const text = out ? '– – –' : `${d} m`
      if (t && t.textContent !== text) t.textContent = text
    }
    const p = hud.ping()
    if (!p) return
    const stop = p.dataset.zone === 'wreck' ? WRECK : ZONES.find((q) => q.id === p.dataset.zone)?.stop
    let show = false
    if (stop && !game().open && !game().scanning && !game().near && !busy() && hunt < 0) {
      V.set(stop[0], stop[1] + (p.dataset.zone === 'skills' ? 2.5 : p.dataset.zone === 'wreck' ? 4.5 : 8), stop[2]) // low enough to clear the name on the gate
      const dist = V.distanceTo(pos)
      V.project(cam)
      if (dist > 14 && V.z < 1 && Math.abs(V.x) < 0.95 && Math.abs(V.y) < 0.9) {
        show = true
        p.style.transform = `translate(${((V.x + 1) / 2) * W}px, ${clamp(((1 - V.y) / 2) * H, 120, H - 210)}px) translate(-50%, -100%)`
        const m = p.querySelector('[data-dist]')
        if (m) m.textContent = `${Math.round(dist)} m`
      }
    }
    p.style.opacity = show ? '1' : '0'
  }

  let last = performance.now(), raf = 0, slow = 0, n = 0, avg = 16, settled = 0
  function loop(now: number) {
    raf = requestAnimationFrame(loop)
    const raw = now - last, dt = Math.min(0.05, raw / 1000)
    last = now
    uTime.value += dt
    const t = uTime.value
    drive(dt)
    peril(dt)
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
          // no answer, no entry: he bolts for the deep and leaves you to follow
          growl()
          dash()
          fright = 1
          life.flee()
        } else foundSound()
        discover(d.id)
        st.set({ scanning: null, open: d.kind === 'secret' ? null : d.id })
      }
    }
    // the tour waits for the caption to be read
    if (tourWait > 0 && tourStop >= 0 && (!st.line || tourWait > 2) && (tourWait -= dt) <= 0) nextTourStop()
    fright = Math.max(0, fright - dt * 0.5)

    sub.position.set(pos.x, pos.y + (calm ? 0 : Math.sin(t * 1.1) * 0.08), pos.z)
    sub.rotation.set(clamp(vel.up * 0.045, -0.35, 0.35), heading, vel.turn * 0.2 + (calm ? 0 : Math.sin(t * 0.8) * 0.015), 'YXZ')
    prop.rotation.z += dt * (3 + vel.f * 1.4)
    frame(dt)
    sub.visible = st.phase !== 'play' || cam.position.distanceTo(sub.position) > 2.7
    const dark = mood(dt)
    life.update(t, dt, cam.position, pos, heading, vel.f, hunt >= 0 || strike >= 0)
    aliens.update(t, dt, cam.position, pos, hunt >= 0 || strike >= 0)
    const z = byId('secret:zyrex')!
    z.at = life.zyrex.toArray() as Vec3
    world.rings.forEach((r, i) => r.rotation.set(i * 0.5 + (i ? t * 0.12 * (i % 2 ? 1 : -1) : 0), i ? t * 0.09 * (i + 1) : 0, 0))
    // the ring facing the avenue must stay open for the sub to pass
    world.rings[0].rotation.set(0, 0, t * 0.05)
    const pulse = Math.pow(Math.max(0, Math.sin(t * 1.5)), 6)
    world.wreckLamp.intensity = pos.z < -330 ? 9 * (Math.sin(t * 11) * Math.sin(t * 2.3) > -0.25 ? 1 : 0.12) : 0
    world.beaconLamp.color.setRGB(0.6 + pulse * 3, 0.12 + pulse * 0.5, 0.06 + pulse * 0.2)
    sun.target.position.set(Math.round(cam.position.x / 8) * 8, Math.round(cam.position.y / 8) * 8 - 6, Math.round((cam.position.z - 14) / 8) * 8)
    sun.position.copy(sun.target.position).add(V.set(-28, 62, 26))
    sky.position.copy(cam.position)
    if (++n % 6 === 0 && st.phase === 'play' && !busy()) sense()
    instruments()
    driveSound(vel.f, dark)
    composer.render()

    // step quality down if this machine cannot keep up
    if (raw < 200) avg += (raw - avg) * 0.04
    if (now - settled > 2500 && n > 60) {
      if (slow === 3 && avg > before * 0.9) {
        // lowering the quality bought nothing, so the limit is elsewhere: put it back
        slow = 4
        ratio = fullRatio
        ao.enabled = !lite
        plain.enabled = lite
        resize()
      } else if (avg > tooSlow && slow < 3) {
        if (!slow) before = avg
        slow++
        settled = now
        avg = 18
        if (slow === 1) { ao.enabled = false; plain.enabled = true }
        else { ratio = Math.max(0.8, ratio * 0.72); resize() }
      }
    }
  }
  beats.sort((a, b) => a - b)
  const tooSlow = Math.max(26, (beats[beats.length >> 2] ?? 16) * 1.45), fullRatio = ratio
  let before = 0
  settled = performance.now()
  raf = requestAnimationFrame(loop)

  const engine: Engine = {
    start() {
      game().set({ phase: 'play' })
      seen.add('hero')
      if (!told.has('hero')) { told.add('hero'); say('VEX', zoneLine('hero', 'VEX')) }
    },
    scan, close, travel, visit, tour, cancel,
    dispose() {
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
        engine, store: useGame, renderer, blocked, floorAt, ROUTE, DISCOVERIES, parkFor, ZONES,
        jump(x: number, y: number, z: number, h: number) { cancel(); park = null; pos.set(x, y, z); heading = h; camPos.set(x + Math.sin(h) * 12, y + 4.1, z + Math.cos(h) * 12); look.set(x - Math.sin(h) * 9, y + 2.1, z - Math.cos(h) * 9) },
        peril: () => ({ edge, seenWreck, hunt, strike, lost, fleeing: life.fleeing(), zyrex: life.zyrex.toArray(), mega: mega.group.position.toArray(), gape: mega.uGape.value }),
        stats: () => ({ ms: +avg.toFixed(1), slow, pos: pos.toArray().map((q) => +q.toFixed(1)), heading: +heading.toFixed(2), speed: +vel.f.toFixed(1), blocked: blocked(pos.x, pos.y, pos.z) }),
      },
    })
  }
  return engine
}
