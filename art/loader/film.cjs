// Films the loader inside the game itself: the submarine sinks from the surface to the gate, and stops where the title screen has it.
// The last frames are the title screen, so the live city can take over without a jump.
//   npx vite --port 5199        (the dev server must be running; PORT=... if it is on another port)
//   npm i --no-save puppeteer-core ffmpeg-static
//   node art/loader/film.cjs wide      node art/loader/film.cjs tall        -> src/assets/loader-*.mp4 and .jpg
//   TEST=1 ... only saves a few stills to look at;  FRAMES=dir ... keeps the frames there;  ENCODE=1 FRAMES=dir ... only encodes those again
const puppeteer = require('puppeteer-core'), ffmpeg = require('ffmpeg-static')
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http')
const kind = process.argv[2] === 'tall' ? 'tall' : 'wide', test = !!process.env.TEST
// wider than most windows: what does not fit is cut off at the sides, and the height matches the live picture
const [W, H] = kind === 'tall' ? [864, 1440] : [2048, 960]
// seconds: the dive, then the wait at the gate, whose last second melts into its first. src/hud/Loader.tsx knows DIVE and BLEND
const DIVE = 14, HOLD = 12, BLEND = 1, FPS = test ? 5 : 60
const mac = process.platform === 'darwin', port = process.env.PORT || 5199
const chrome = process.env.CHROME || (mac ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'C:/Program Files/Google/Chrome/Application/chrome.exe')
const dir = process.env.FRAMES || fs.mkdtempSync(path.join(os.tmpdir(), 'dive-')), out = path.join(__dirname, '../../src/assets/loader-' + kind)
const run = (...args) => new Promise((ok, no) => spawn(ffmpeg, ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' }).on('exit', (c) => (c ? no(Error('ffmpeg ' + c)) : ok())))

/** small changes to the game on its way to this browser: the camera and the submarine of the title screen hang on window.__dive */
const patch = (js) => {
  const at = /const k = 1 - Math\.exp\(-dt \* \(focus \? 2\.6/, body = /sub\.position\.set\(pos\.x, pos\.y \+ (.*?), pos\.z\);/, tilt = /sub\.rotation\.set\(clamp\(/, spot = /(watch\.intensity = .*?\* lit \* alight)/
  for (const r of [at, body, tilt, spot]) if (!r.test(js)) throw Error('the game has changed, film.cjs cannot find ' + r)
  return js.replace(at, (m) => 'const q = window.__dive; if (q && st.phase !== "play") { P.y += q.up + q.cam; T.y += q.up + q.look; P.z += q.back; camPos.copy(P); look.copy(T) }\n' + m)
    .replace(body, (m, sway) => `sub.position.set(pos.x, pos.y + (window.__dive?.up ?? 0) + ${sway}, pos.z);`)
    .replace(spot, '$1 * (window.__dive?.spot ?? 1)')
    .replace(tilt, (m) => 'sub.rotation.set((window.__dive?.tip ?? 0) + clamp(')
}

;(async () => {
  const t0 = Date.now()
  if (!process.env.ENCODE) await shoot(t0)
  if (!test) await encode(t0)
})().catch((e) => { console.error(e); process.exit(1) })

async function shoot(t0) {
  const b = await puppeteer.launch({ executablePath: chrome, headless: 'new', protocolTimeout: 600000, args: ['--enable-gpu', mac ? '--use-angle=metal' : '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
  let saved = 0
  const box = http.createServer((q, r) => {
    for (const k of ['Origin', 'Headers', 'Methods']) r.setHeader('Access-Control-Allow-' + k, '*')
    const parts = []
    q.on('data', (d) => parts.push(d)).on('end', () => { if (q.method === 'POST') { fs.writeFileSync(path.join(dir, path.basename(q.url)), Buffer.concat(parts)); saved++ } r.end() })
  }).listen(0)
  try {
    const page = await b.newPage()
    page.on('pageerror', (e) => console.log('page:', e.message))
    await page.setViewport({ width: W, height: H })
    await page.setRequestInterception(true)
    page.on('request', async (r) => {
      if (!/\/src\/game\/engine\.ts/.test(r.url())) return r.continue()
      const js = await (await fetch(r.url())).text()
      r.respond({ contentType: 'text/javascript', body: patch(js) })
    })
    await page.evaluateOnNewDocument(() => {
      // the game's clock: real until the camera rolls, then one frame at a time
      const real = window.requestAnimationFrame.bind(window)
      let next = []
      window.requestAnimationFrame = (f) => (window.__roll ? next.push(f) : real((t) => (window.__roll ? next.push(f) : f(t))))
      window.__step = (t) => { const now = next; next = []; for (const f of now) f(t) }
    })
    await page.goto(`http://localhost:${port}/`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.__game?.store.getState().phase === 'title', { timeout: 120000, polling: 100 })
    await page.evaluate(() => { __game.free(); __game.store.getState().set({ live: true }) })
    await page.waitForFunction(() => __game.deep(), { timeout: 60000, polling: 200 })
    console.log(kind, 'ready', Date.now() - t0, 'ms; submarine at', await page.evaluate(() => __game.stats().pos.join(' ')))
    const url = `http://localhost:${box.address().port}/`
    await page.evaluate(async ({ url, DIVE, HOLD, BLEND, FPS, test, tall }) => {
      const canvas = document.querySelector('canvas'), ease = (a, b, t) => { const u = Math.max(0, Math.min(1, (t - a) / (b - a))); return u * u * (3 - 2 * u) }
      const at = (t) => {
        const up = 78 * (1 - (ease(-1.5, DIVE, t) - ease(-1.5, DIVE, 0)) / (1 - ease(-1.5, DIVE, 0)))
        high.value = ease(1, 22, up)
        window.__dive = {
          up, // already sinking when the picture starts
          spot: 1 - 0.85 * ease(1, 8, up) * (1 - ease(18, 30, up)), // the lamp on the giants would bleach her as she passes it
          cam: -5.5 * (1 - ease(1, 7, t)) + (tall ? 3 : 5) * ease(3, 8, t) * (1 - ease(8, DIVE, t)), // from under her, to a little above, to the gate
          look: (tall ? 3 : 5) * (1 - ease(1, 6, t)) - (tall ? 9 : 14) * ease(2, 8, t) * (1 - ease(8, DIVE, t)), // up at the light, down at the city, level
          back: 0,
          tip: -0.13 * ease(0, 2.5, t) * (1 - ease(9, DIVE, t)),
        }
      }
      // the shafts of light end in a straight edge that only shows from above: fade them out towards it up there
      const high = { value: 0 }, top = 'smoothstep(0.,.75,u.y)'
      __game.scene.traverse((o) => {
        const m = o.material
        if (!m?.fragmentShader?.includes(top) || m.uniforms.high) return
        m.uniforms.high = high
        m.fragmentShader = m.fragmentShader.replace('uniform float uT;', 'uniform float uT, high;').replace(top, top + '*mix(1.,smoothstep(1.,.35,u.y),high)')
        m.needsUpdate = true
      })
      window.__roll = true
      await new Promise((r) => setTimeout(r, 300))
      let now = performance.now()
      at(0)
      for (let i = 0; i < 90; i++) __step((now += 1000 / 30)) // let fish and bubbles settle up there
      const N = (DIVE + HOLD) * FPS, post = []
      for (let i = 0; i < N; i++) {
        at(i / FPS)
        __step((now += 1000 / FPS))
        if (test && ![0, 2, 4, 6, 8, 10, 12, 14, 20].includes(i / FPS)) continue
        const shot = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.97))
        post.push(fetch(url + String(i).padStart(4, '0') + '.jpg', { method: 'POST', body: shot }))
        if (post.length > 6) await post.shift()
      }
      await Promise.all(post)
    }, { url, DIVE, HOLD, BLEND, FPS, test, tall: kind === 'tall' })
  } finally { await b.close(); box.close() }
  console.log(kind, 'filmed', saved, 'frames', Date.now() - t0, 'ms', dir)
}

async function encode(t0) {
  const end = DIVE + HOLD - BLEND
  // the last second of the wait melts into its first, so jumping from the end back to DIVE + BLEND does not show
  await run('-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg'), '-filter_complex',
    `[0]split=3[a][b][c];[a]trim=0:${end},setpts=PTS-STARTPTS[main];[b]trim=${end}:${end + BLEND},setpts=PTS-STARTPTS[tail];[c]trim=${DIVE}:${DIVE + BLEND},setpts=PTS-STARTPTS[head];[tail][head]blend=all_expr='A*(1-T/${BLEND})+B*(T/${BLEND})'[melt];[main][melt]concat=n=2,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]`,
    '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', process.env.CRF || '29', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out + '.mp4')
  await run('-i', path.join(dir, '0000.jpg'), '-q:v', '5', out + '.jpg')
  console.log(kind, 'done', Date.now() - t0, 'ms', (fs.statSync(out + '.mp4').size / 1e6).toFixed(2), 'MB')
}
