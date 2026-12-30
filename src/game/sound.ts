import { useGame } from './store'

/** What you hear is the sea: underwater recordings by NOAA (see public/sounds/CREDITS.md), cut, slowed down and
 *  laid over one another. Until a recording has arrived, or if it never does, a made-up sound
 *  stands in for it. */
let ac: AudioContext | null = null
let master: GainNode, ambient: GainNode, blast: AudioNode, motor: OscillatorNode, motorGain: GainNode, water: BiquadFilterNode

export function startSound() {
  if (ac) return
  try {
    ac = new AudioContext()
  } catch {
    return
  }
  master = ac.createGain()
  master.gain.value = useGame.getState().sound ? 0.5 : 0
  // nothing may clip, however hard she hits
  const limit = ac.createDynamicsCompressor()
  limit.threshold.value = -5; limit.knee.value = 2; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.12
  master.connect(limit).connect(ac.destination)
  ambient = ac.createGain()
  ambient.connect(master)
  // her voice is driven until it tears
  const drive = ac.createWaveShaper(), curve = new Float32Array(1024)
  for (let i = 0; i < 1024; i++) curve[i] = Math.tanh((i / 511.5 - 1) * 4.5)
  drive.curve = curve
  drive.oversample = '2x'
  const level = ac.createGain()
  level.gain.value = 1.15
  drive.connect(level).connect(master)
  blast = drive

  const noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate), d = noise.getChannelData(0)
  let v = 0
  for (let i = 0; i < d.length; i++) d[i] = (v = (v + (Math.random() * 2 - 1) * 0.02) / 1.02) * 3.2
  const src = ac.createBufferSource()
  src.buffer = noise
  src.loop = true
  water = ac.createBiquadFilter()
  water.type = 'lowpass'
  water.frequency.value = 420
  const wg = ac.createGain()
  wg.gain.value = 0.22
  src.connect(water).connect(wg).connect(ambient)
  src.start()

  motor = ac.createOscillator()
  motor.type = 'triangle'
  motor.frequency.value = 46
  motorGain = ac.createGain()
  motorGain.gain.value = 0
  motor.connect(motorGain).connect(ambient)
  motor.start()

  // a long way off, everything arrives with its echoes
  const hall = ac.createConvolver(), ring = ac.createBuffer(2, ac.sampleRate * 4, ac.sampleRate)
  for (let c = 0; c < 2; c++) {
    const e = ring.getChannelData(c)
    let low = 0
    for (let i = 0; i < e.length; i++) { const u = i / e.length; low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * u); e[i] = low * Math.exp(-u * 6.5) }
  }
  hall.buffer = ring
  far = hall
  hall.connect(master)
  humming = wg
  gather()
}

/* ───────── recordings ───────── */
/** beds that never stop, and how long each is before it comes round again */
const LOOPS = { reef: 20, deep: 18, motor: 3.4046 }
const CLIPS = ['ping', 'song1', 'song2', 'song3', 'song4', 'groan', 'fall', 'toad', 'clicks', 'bloop', 'thump', 'moan', 'rasp', 'roar', 'wail', 'ice', 'quake'] as const
type Clip = (typeof CLIPS)[number]
const heard: Partial<Record<Clip, AudioBuffer>> = {}
const beds: Partial<Record<keyof typeof LOOPS, { src: AudioBufferSourceNode; gain: GainNode }>> = {}
let far: AudioNode, humming: GainNode

async function gather() {
  const fetchClip = async (name: string) => {
    const r = await fetch(`${import.meta.env.BASE_URL}sounds/${name}.m4a`)
    if (!r.ok) throw new Error(`${name}: ${r.status}`)
    return ac!.decodeAudioData(await r.arrayBuffer())
  }
  for (const name of Object.keys(LOOPS) as (keyof typeof LOOPS)[]) fetchClip(name).then((b) => {
    const src = ac!.createBufferSource(), gain = ac!.createGain()
    src.buffer = b
    src.loop = true
    // a quarter of a second is repeated at each end, so the seam cannot be heard
    src.loopStart = 0.25
    src.loopEnd = 0.25 + LOOPS[name]
    gain.gain.value = 0
    src.connect(gain).connect(ambient)
    src.start(0, 0.25)
    beds[name] = { src, gain }
  }).catch((e) => console.warn('no recording', e))
  for (const name of CLIPS) await fetchClip(name).then((b) => { heard[name] = b }).catch((e) => console.warn('no recording', e))
}

type How = { rate?: number; to?: number; gain?: number; delay?: number; from?: number; dur?: number; low?: number; high?: number; echo?: number; dry?: number; pan?: number; out?: AudioNode }
/** play a recording: slower is bigger, `echo` is further away. False if it is not here. */
function play(name: Clip, h: How = {}) {
  const b = heard[name]
  if (!ac || !b) return false
  if (!useGame.getState().sound) return true
  const t = ac.currentTime + (h.delay ?? 0), rate = h.rate ?? 1, src = ac.createBufferSource(), g = ac.createGain(), from = h.from ?? 0
  const long = Math.min(h.dur ?? 99, (b.duration - from) / Math.min(rate, h.to ?? rate))
  src.buffer = b
  src.playbackRate.setValueAtTime(rate, t)
  if (h.to) src.playbackRate.exponentialRampToValueAtTime(h.to, t + long)
  const level = h.gain ?? 1
  g.gain.setValueAtTime(level, t)
  if (h.dur) { g.gain.setValueAtTime(level, t + long * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + long) }
  let last: AudioNode = src
  const through = (n: AudioNode) => { last.connect(n); last = n }
  for (const [type, f] of [['lowpass', h.low], ['highpass', h.high]] as const) if (f) { const q = ac.createBiquadFilter(); q.type = type; q.frequency.value = f; through(q) }
  if (h.pan !== undefined) { const p = ac.createStereoPanner(); p.pan.value = h.pan; through(p) }
  through(g)
  if (h.dry !== 0) { const d = ac.createGain(); d.gain.value = h.dry ?? 1; last.connect(d).connect(h.out ?? master) }
  if (h.echo) { const e = ac.createGain(); e.gain.value = h.echo; last.connect(e).connect(far) }
  src.start(t, from)
  src.stop(t + long + 0.05)
  return true
}

/** somebody else is out there: whales over the city, stranger things below it */
let next = 9, quiet = 0
const any = (a: number, b: number) => a + Math.random() * (b - a)
const one = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]
function company(dark: number) {
  if (!ac || ac.currentTime < next || ac.currentTime < quiet) return
  const pan = any(-0.8, 0.8)
  if (dark < 0.93) {
    next = ac.currentTime + any(13, 26)
    if (dark < 0.35 && Math.random() < 0.25) play('toad', { rate: any(0.85, 1.05), gain: 0.05, echo: 0.6, pan })
    else play(one(['song1', 'song2', 'song3', 'song4'] as const), { rate: any(0.72, 0.95) - dark * 0.18, gain: 0.24, dry: 0.3, echo: 1.3, low: 2400 - dark * 1300, pan })
  } else {
    next = ac.currentTime + any(16, 34)
    const what = one(['fall', 'groan', 'bloop', 'song2', 'ice'] as const)
    play(what, { rate: { fall: 0.7, groan: 0.55, bloop: 0.5, song2: 0.36, ice: 0.6 }[what], gain: { fall: 0.45, groan: 0.42, bloop: 0.8, song2: 0.4, ice: 0.3 }[what], dry: 0.35, echo: 1.5, low: 900, pan })
  }
}
export function setSound(on: boolean) {
  useGame.getState().set({ sound: on })
  if (on) startSound()
  if (ac) master.gain.setTargetAtTime(on ? 0.5 : 0, ac.currentTime, 0.15)
}
export function driveSound(speed: number, dark: number) {
  if (!ac) return
  const s = Math.min(1, Math.abs(speed) / 12)
  motor.frequency.setTargetAtTime(44 + s * 40, ac.currentTime, 0.2)
  motorGain.gain.setTargetAtTime(0.02 + s * 0.07, ac.currentTime, 0.2)
  water.frequency.setTargetAtTime(430 - dark * 290, ac.currentTime, 0.5)
  const now = ac.currentTime, { reef, deep, motor: real } = beds
  // the reef crackles near the light and falls silent below; the deep only rumbles
  reef?.gain.gain.setTargetAtTime(0.5 * (1 - dark) ** 1.3 + 0.012, now, 0.8)
  deep?.gain.gain.setTargetAtTime(0.08 + dark * 0.2, now, 0.8)
  if (deep) humming.gain.setTargetAtTime(0.07, now, 2)
  if (real) {
    real.gain.gain.setTargetAtTime(0.05 + s * 0.26, now, 0.25)
    real.src.playbackRate.setTargetAtTime(0.62 + s * 0.5, now, 0.35)
    motorGain.gain.setTargetAtTime(0.008 + s * 0.02, now, 0.2)
  }
  company(dark)
}
function note(freq: number, to: number, dur: number, gain: number, delay = 0, type: OscillatorType = 'sine') {
  if (!ac || !useGame.getState().sound) return
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + dur + 0.05)
}
export const sonar = () => { if (!play('ping', { gain: 0.24, echo: 0.9 })) sonarTone() }
const sonarTone = () => { note(1180, 1120, 1.5, 0.16); note(1180, 1120, 1.3, 0.05, 0.55) }
/** a sperm whale's clicks: that is how you look at something in the dark */
export const scanSound = () => { if (play('clicks', { gain: 0.5, rate: 0.8, echo: 0.25 })) play('clicks', { gain: 0.35, rate: 1.15, delay: 0.55, dur: 0.6, echo: 0.2 }); else note(240, 920, 0.85, 0.05, 0, 'triangle') }
export const foundSound = () => { if (play('ping', { gain: 0.16, rate: 0.75, dur: 0.4, echo: 0.3 })) play('ping', { gain: 0.16, rate: 1.125, delay: 0.14, dur: 0.8, echo: 0.5 }); else { note(523, 523, 0.35, 0.12); note(784, 784, 0.6, 0.12, 0.12) } }
export const growl = () => {
  note(70, 34, 2.6, heard.moan ? 0.16 : 0.5, 0, 'sawtooth')
  if (play('moan', { rate: 0.42, to: 0.3, gain: 0.85, dur: 5.5, echo: 0.7 })) play('rasp', { rate: 0.4, gain: 0.35, dur: 4, low: 700, echo: 0.4 })
  else note(105, 48, 2.2, 0.25, 0.2, 'triangle')
}

/** radio static, faded in as the signal goes */
let hiss: GainNode | null = null
export function staticSound(level: number) {
  if (!ac) return
  if (!hiss) {
    if (level < 0.01) return
    const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.sin(i / 2600) * Math.sin(i / 9100) > 0.2 ? 1 : 0.45) + (Math.random() < 0.0004 ? 2 : 0)
    const src = ac.createBufferSource(), f = ac.createBiquadFilter()
    src.buffer = b
    src.loop = true
    f.type = 'bandpass'
    f.frequency.value = 1900
    f.Q.value = 0.6
    hiss = ac.createGain()
    hiss.gain.value = 0
    src.connect(f).connect(hiss).connect(master)
    src.start()
  }
  hiss.gain.setTargetAtTime(level * 0.05, ac.currentTime, 0.2)
}
/** MATSYA-01's distress call: three weak pips */
export const distress = () => { for (let i = 0; i < 3; i++) if (!play('ping', { rate: 0.66, gain: 0.09, delay: i * 0.26, dur: 0.2, echo: 0.8 })) return distressTone() }
const distressTone = () => { for (let i = 0; i < 3; i++) note(760, 752, 0.16, 0.05, i * 0.24, 'triangle') }
/** filtered noise burst: water being shoved aside, or a hull giving way */
function rush(from: number, to: number, dur: number, gain: number, delay = 0) {
  if (!ac || !useGame.getState().sound) return
  const t = ac.currentTime + delay, b = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
  src.buffer = b
  f.type = 'lowpass'
  f.frequency.setValueAtTime(from, t)
  f.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(g).connect(master)
  src.start(t)
}
export const dash = () => { rush(1800, 120, 1.6, 0.6); play('bloop', { rate: 0.8, gain: 0.5, echo: 0.8 }); play('wail', { rate: 0.55, to: 0.4, gain: 0.3, dry: 0.5, echo: 0.8, delay: 0.1 }) }
/** seen from a long way off: a call far too low for any whale */
export const passBy = () => {
  if (ac) quiet = ac.currentTime + 16
  const real = play('song2', { rate: 0.3, to: 0.24, gain: 0.7, dry: 0.6, echo: 1.1, low: 1200, delay: 0.6 })
  if (real) { play('groan', { rate: 0.5, gain: 0.3, dur: 12, echo: 0.6, low: 600 }); play('quake', { rate: 0.6, gain: 0.35, dur: 11, low: 260, delay: 1 }) }
  note(26, 48, 3, real ? 0.25 : 0.55, 0, 'sawtooth'); note(48, 22, 3.4, real ? 0.2 : 0.5, 2.6, 'sawtooth')
  rush(70, 380, 4.4, 0.4)
}
/** the power goes: motor and lamps wind down, and then two slow heartbeats */
export const blackout = () => {
  note(210, 28, 1.1, 0.3, 0, 'sawtooth')
  rush(1400, 60, 0.9, 0.25)
  if (ac) quiet = ac.currentTime + 25
  play('groan', { rate: 0.8, to: 0.5, gain: 0.25, dur: 2.4, echo: 0.5 })
  for (const t of [1.1, 1.32, 1.72, 1.92]) { note(58, 34, 0.24, heard.thump ? 0.5 : 0.8, t); play('thump', { gain: 0.8, rate: 1.6, dur: 0.4, delay: t }) }
}
/** she hits, everything cuts out, and there is only a creak and a ringing left */
export const crash = () => {
  play('thump', { gain: 1.3 }); play('ice', { from: 1.6, rate: 0.9, gain: 0.8, dur: 3.2, echo: 0.6 }); play('groan', { from: 6, rate: 0.75, to: 0.6, gain: 0.3, dur: 3, delay: 1.1, echo: 0.7 })
  rush(2600, 60, 0.9, 1); note(74, 26, 0.9, 0.9, 0, 'square'); note(1900, 1860, 2.4, 0.025, 0.4); if (!heard.groan) note(190, 120, 0.9, 0.06, 1.3, 'sawtooth')
}
/** something very large, coming up from underneath */
export const rising = () => {
  play('quake', { rate: 0.7, to: 1.5, gain: 0.9, dur: 2.3 }); play('moan', { rate: 0.22, to: 0.75, gain: 1.3, dur: 2.2, echo: 0.3 })
  note(24, 88, 2.3, heard.quake ? 0.4 : 0.7, 0, 'sawtooth'); note(36, 131, 2.2, 0.35, 0.1, 'triangle'); rush(60, 1100, 2.2, 0.35)
}
/** the whole sea goes quiet for a moment. Then: */
export const hold = (seconds: number) => {
  if (!ac) return
  const t = ac.currentTime
  quiet = t + seconds + 14
  ambient.gain.cancelScheduledValues(t)
  ambient.gain.setTargetAtTime(0, t, 0.05)
  ambient.gain.setTargetAtTime(1, t + seconds + 2, 0.6)
}
/** one torn voice: leaps up in an instant, then sags, shaking */
function shriek(from: number, peak: number, to: number, dur: number, gain: number, shake: number) {
  if (!ac || !useGame.getState().sound) return
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), d = ac.createGain()
  o.type = 'sawtooth'
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(peak, t + 0.07)
  o.frequency.exponentialRampToValueAtTime(to, t + dur)
  l.frequency.value = shake
  d.gain.value = peak * 0.09
  l.connect(d).connect(o.frequency)
  g.gain.setValueAtTime(gain, t)
  g.gain.setValueAtTime(gain, t + dur * 0.6)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(blast)
  for (const q of [o, l]) { q.start(t); q.stop(t + dur + 0.05) }
}
/** and she is right there: everything at once, out of silence */
export const scream = () => {
  if (heard.roar && heard.wail && heard.rasp) {
    // a seal's roar, a pilot whale and a humpback, each slowed until it is the size of a street
    rush(9000, 700, 0.5, 1.5)
    note(68, 24, 1.2, 1.2)
    play('thump', { gain: 1.4, rate: 1.3 })
    for (const r of [0.5, 0.67]) play('roar', { rate: r, to: r * 0.8, gain: 0.55, out: blast })
    play('wail', { rate: 0.95, to: 0.42, gain: 0.5, from: 0.12, dur: 1.5, out: blast })
    play('wail', { rate: 0.68, to: 0.33, gain: 0.4, from: 0.12, dur: 1.6, out: blast })
    play('rasp', { rate: 0.62, to: 0.42, gain: 0.7, dur: 1.9, out: blast })
    play('roar', { rate: 0.4, gain: 0.5, dry: 0, echo: 1 })
    for (const [f, p, to] of [[420, 1480, 610], [625, 2217, 890]]) shriek(f, p, to, 0.9, 0.09, 31)
    return
  }
  rush(9000, 700, 0.5, 1.6)
  for (const [f, p, to] of [[420, 1480, 610], [445, 1567, 640], [590, 2093, 830], [625, 2217, 890]]) shriek(f, p, to, 1.25, 0.16, 31)
  shriek(60, 104, 38, 1.5, 0.5, 23)
  note(68, 24, 1.2, 1.2)
  rush(5200, 300, 1.1, 0.75)
  for (const [f, to] of [[311, 196], [330, 205], [466, 240], [622, 300]]) note(f, to, 1.15, 0.13, 0, 'sawtooth')
  note(92, 38, 1.3, 0.6, 0, 'sawtooth')
}
export const bite = () => {
  play('thump', { gain: 1.5 }); play('roar', { rate: 0.42, gain: 0.8, out: blast }); play('ice', { from: 1.7, rate: 0.75, gain: 1.1, dur: 3, echo: 0.6 }); play('groan', { from: 7, rate: 0.6, to: 0.35, gain: 0.4, dur: 3.5, delay: 0.5, echo: 0.6 })
  rush(3800, 90, 0.7, 1.2); note(120, 28, 1.1, 0.9, 0, 'square'); if (!heard.ice) { note(640, 180, 0.5, 0.16, 0.1, 'sawtooth'); note(420, 90, 1.3, 0.12, 0.35, 'sawtooth') }
}
