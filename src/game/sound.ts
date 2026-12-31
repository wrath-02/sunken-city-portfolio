import { useGame } from './store'

/** What you hear is the sea: underwater recordings by NOAA (see public/sounds/CREDITS.md), cut, slowed down and
 *  laid over one another. Until a recording has arrived, or if it never does, a made-up sound
 *  stands in for it. */
let ac: AudioContext | null = null
/** `front` skips the limiter: only the bite uses it, and that was mixed to sit just under full scale */
let master: GainNode, front: GainNode, ambient: GainNode, blast: AudioNode, motor: OscillatorNode, motorGain: GainNode, water: BiquadFilterNode

/** Start has been pressed, and the city has not broken down since */
let wanted = false
/** Runs only while there is somebody to hear it: not in a hidden tab, not with the sound off. A phone call
 *  leaves an iPhone's sound 'interrupted', not 'suspended', so anything but 'running' is woken */
function settle() {
  if (!ac) return
  if (wanted && useGame.getState().sound && !document.hidden) { if (ac.state !== 'running') ac.resume().catch(() => {}) }
  else if (ac.state === 'running') ac.suspend().catch(() => {})
}
/** Built while the city loads, since that takes a moment, and held silent: Start then only has to let it run. */
export function readySound() {
  build()
  void ac?.suspend()
}
export function startSound() {
  wanted = true
  build()
  settle()
}
export function endSound() {
  wanted = false
  settle()
}
function build() {
  if (ac) return
  try {
    ac = new AudioContext()
  } catch {
    return
  }
  document.addEventListener('visibilitychange', settle)
  addEventListener('pointerdown', settle)
  master = ac.createGain()
  master.gain.value = useGame.getState().sound ? 0.5 : 0
  // nothing may clip, however hard she hits
  const limit = ac.createDynamicsCompressor()
  limit.threshold.value = -5; limit.knee.value = 2; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.12
  master.connect(limit).connect(ac.destination)
  front = ac.createGain()
  front.gain.value = useGame.getState().sound ? 1 : 0
  front.connect(ac.destination)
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
const LOOPS = { deep: 18 }
const CLIPS = ['ping', 'song1', 'song2', 'song3', 'song4', 'groan', 'fall', 'clicks', 'bloop', 'thump', 'moan', 'rasp', 'roar', 'wail', 'ice', 'quake', 'lunge', 'miss', 'rise', 'jaws'] as const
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

/** How far past the habitat you are, 0 to 1. Down to there you hear the submarine and the water, nothing else.
 *  After it you are not alone: whales, slowed down until they are much too big, always from somewhere you cannot see. */
let past = 0, next = 0, quiet = 0, met = false
const any = (a: number, b: number) => a + Math.random() * (b - a)
const one = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)]
const SONGS = ['song1', 'song2', 'song3', 'song4'] as const
function company(dark: number) {
  if (!ac) return
  if (past < 0.3) { met = false; return }
  const now = ac.currentTime
  if (!met) { met = true; next = now + 0.8 }
  if (now < next || now < quiet || SONGS.some((n) => !heard[n])) return
  next = now + any(13, 23)
  const pan = any(0.35, 0.9) * (Math.random() < 0.5 ? -1 : 1), rate = any(0.52, 0.66) - dark * 0.1, first = one(SONGS)
  // it sinks as it goes, and most of what arrives is echo
  play(first, { rate, to: rate * 0.8, gain: 0.5 + past * 0.12, dry: 0.4, echo: 1.6, low: 1500 - dark * 500, pan })
  // small speakers cannot sing that low: a thin wail an octave up, a little out of tune, carries it
  play(first, { delay: 0.12, rate: rate * 2.07, to: rate * 1.62, gain: 0.55, dry: 0.12, echo: 1.9, high: 280, low: 2600, pan: pan * 0.5 })
  // sometimes a second one answers from the other side, or something lower stirs beneath them
  const luck = Math.random()
  if (luck < 0.45) play(one(SONGS.filter((n) => n !== first)), { delay: any(4, 6.5), rate: rate * 1.25, to: rate * 0.9, gain: 0.5, dry: 0.15, echo: 1.8, high: 160, low: 1400, pan: -pan })
  else if (luck < 0.85) { const what = one(['fall', 'groan', 'bloop'] as const); play(what, { delay: any(3, 6), rate: { fall: 0.6, groan: 0.48, bloop: 0.45 }[what], gain: { fall: 0.5, groan: 0.5, bloop: 0.85 }[what], dry: 0.35, echo: 1.5, low: 700, pan: -pan }) }
}
export function setSound(on: boolean) {
  useGame.getState().set({ sound: on })
  if (on) startSound()
  if (!ac) return
  master.gain.setTargetAtTime(on ? 0.5 : 0, ac.currentTime, 0.15)
  front.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.05)
  if (!on) setTimeout(settle, 900) // once it has faded
}
/** `beyond`: 0 up to the habitat, 1 well past it */
export function driveSound(speed: number, dark: number, beyond: number) {
  if (!ac) return
  const s = Math.min(1, Math.abs(speed) / 12), now = ac.currentTime
  past = beyond
  motor.frequency.setTargetAtTime(44 + s * 40, now, 0.2)
  motorGain.gain.setTargetAtTime(0.02 + s * 0.07, now, 0.2)
  water.frequency.setTargetAtTime(430 - dark * 290, now, 0.5)
  // the open deep comes up under the water as the city falls behind
  beds.deep?.gain.gain.setTargetAtTime(past * (0.1 + dark * 0.2), now, 0.8)
  if (beds.deep) humming.gain.setTargetAtTime(0.22 - 0.1 * past, now, 1)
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
export const sonar = () => { if (past < 0.3 || !play('ping', { gain: 0.24, echo: 0.9 })) sonarTone() }
const sonarTone = () => { note(1180, 1120, 1.5, 0.16); note(1180, 1120, 1.3, 0.05, 0.55) }
/** past the habitat, a sperm whale's clicks: that is how you look at something in the dark */
export const scanSound = () => { if (past >= 0.3 && play('clicks', { gain: 0.5, rate: 0.8, echo: 0.25 })) play('clicks', { gain: 0.35, rate: 1.15, delay: 0.55, dur: 0.6, echo: 0.2 }); else note(240, 920, 0.85, 0.05, 0, 'triangle') }
export const foundSound = () => { if (past >= 0.3 && play('ping', { gain: 0.16, rate: 0.75, dur: 0.4, echo: 0.3 })) play('ping', { gain: 0.16, rate: 1.125, delay: 0.14, dur: 0.8, echo: 0.5 }); else { note(523, 523, 0.35, 0.12); note(784, 784, 0.6, 0.12, 0.12) } }
export const growl = () => {
  note(70, 34, 2.6, heard.moan ? 0.16 : 0.5, 0, 'sawtooth')
  if (play('moan', { rate: 0.42, to: 0.3, gain: 0.85, dur: 5.5, echo: 0.7 })) play('rasp', { rate: 0.4, gain: 0.35, dur: 4, low: 700, echo: 0.4 })
  else note(105, 48, 2.2, 0.25, 0.2, 'triangle')
}

/** radio static, faded in as the signal goes */
let hiss: GainNode | null = null, heardAt = -1
export function staticSound(level: number) {
  if (!ac || level === heardAt) return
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
  heardAt = level
  hiss.gain.setTargetAtTime(level * 0.05, ac.currentTime, 0.2)
}
/** K-129's distress call: three weak pips */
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
/** a great deal of water, rolling over you from something that has just left */
export const wakeSound = () => { rush(60, 460, 1.3, 0.12); rush(460, 70, 3.4, 0.4, 0.9); play('quake', { rate: 0.55, gain: 0.4, dur: 4, low: 240 }); note(30, 22, 3, 0.25, 0.4) }
/** your own heart, `u` 0 to 1 from uneasy to racing. Low enough to feel, with a knock on top that a laptop can play */
export const heartbeat = (u: number, gap: number) => {
  const level = 0.5 + 0.5 * u
  for (const [t, k] of [[0, 1], [Math.min(0.24, gap * 0.36), 0.68]]) {
    play('thump', { gain: 0.95 * level * k, rate: 1.6, dur: 0.3, delay: t })
    note(62, 36, 0.2, 0.7 * level * k, t); note(150, 70, 0.075, 0.24 * level * k, t, 'triangle')
  }
}
/** the power goes: motor and lamps wind down */
export const blackout = () => {
  note(210, 28, 1.1, 0.3, 0, 'sawtooth')
  rush(1400, 60, 0.9, 0.25)
  if (ac) quiet = ac.currentTime + 25
  play('groan', { rate: 0.8, to: 0.5, gain: 0.25, dur: 2.4, echo: 0.5 })
}
/** she hits, everything cuts out, and there is only a creak and a ringing left */
export const crash = () => {
  if (heard.lunge && heard.miss) { play('miss', { gain: 0.92, out: front }); return }
  play('thump', { gain: 1.3 }); play('ice', { from: 1.6, rate: 0.9, gain: 0.8, dur: 3.2, echo: 0.6 }); play('groan', { from: 6, rate: 0.75, to: 0.6, gain: 0.3, dur: 3, delay: 1.1, echo: 0.7 })
  rush(2600, 60, 0.9, 1); note(74, 26, 0.9, 0.9, 0, 'square'); note(1900, 1860, 2.4, 0.025, 0.4); if (!heard.groan) note(190, 120, 0.9, 0.06, 1.3, 'sawtooth')
}
/** something very large, coming up from underneath */
export const rising = () => {
  if (heard.rise && heard.jaws) {
    // seals and rushing water, kept low. The recording stops 0.6 s before the bite, and the sea with it
    play('rise', { out: front })
    const t = ac!.currentTime
    quiet = t + 24
    ambient.gain.cancelScheduledValues(t)
    ambient.gain.setTargetAtTime(0.4, t, 0.2)
    ambient.gain.setTargetAtTime(0, t + 1.45, 0.02)
    ambient.gain.setTargetAtTime(1, t + 6, 0.8)
    return
  }
  play('quake', { rate: 0.7, to: 1.5, gain: 0.9, dur: 2.3 }); play('moan', { rate: 0.22, to: 0.75, gain: 1.3, dur: 2.2, echo: 0.3 })
  note(24, 88, 2.3, heard.quake ? 0.4 : 0.7, 0, 'sawtooth'); note(36, 131, 2.2, 0.35, 0.1, 'triangle'); rush(60, 1100, 2.2, 0.35)
}
/* ───────── the last chest ───────── */
/** a held chord that fades in and out like breath */
function swell(tones: number[], dur: number, gain: number, delay = 0) {
  if (!ac || !useGame.getState().sound) return
  const t = ac.currentTime + delay, low = ac.createBiquadFilter(), g = ac.createGain(), e = ac.createGain()
  low.type = 'lowpass'
  low.frequency.setValueAtTime(260, t)
  low.frequency.exponentialRampToValueAtTime(1500, t + dur * 0.45)
  low.frequency.exponentialRampToValueAtTime(320, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(gain, t + dur * 0.4)
  g.gain.linearRampToValueAtTime(0.0001, t + dur)
  e.gain.value = 0.7
  low.connect(g)
  g.connect(master)
  g.connect(e).connect(far)
  // two strings to a tone, a hair apart
  for (const f of tones) for (const off of [-3, 4]) {
    const o = ac.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = f
    o.detune.value = off
    o.connect(low)
    o.start(t)
    o.stop(t + dur + 0.05)
  }
}
export const swellSound = () => { if (ac) quiet = ac.currentTime + 24; swell([73.4, 110, 146.8, 220], 9, 0.05) }
/** the seabed starts to shake, `s` seconds before it gives */
export const trembleSound = (s: number) => {
  play('quake', { rate: 0.8, to: 1.2, gain: 0.75, dur: s + 4.5, low: 420 })
  note(27, 44, s + 2.5, 0.35, 0, 'triangle')
  rush(80, 420, s + 1.5, 0.3)
}
export const burstSound = () => {
  play('thump', { gain: 0.9, rate: 0.8 }); play('ice', { from: 1.6, rate: 0.6, gain: 0.5, dur: 3, echo: 0.6, low: 900 }); play('bloop', { rate: 0.9, gain: 0.45, echo: 0.6, delay: 0.3 })
  rush(2200, 140, 3.4, 0.5); note(62, 28, 1.4, 0.6)
}
/** old hinges, and then gold */
export const lidSound = () => {
  play('groan', { rate: 1.5, to: 1.1, gain: 0.35, dur: 1.8, echo: 0.5 }) || note(150, 96, 1.4, 0.05, 0, 'sawtooth')
  swell([98, 146.8, 196, 246.9, 293.7, 392], 8.5, 0.075, 0.3)
  ;[587.3, 784, 987.8, 1174.7, 1568].forEach((f, i) => note(f, f, 2.2, 0.035, 1.1 + i * 0.16))
}

/** the sea and the motor sink away to nothing, so slowly you notice only once they are gone; or come back */
export const sinkAway = (on: boolean) => {
  if (!ac) return
  const t = ac.currentTime
  if (on) quiet = t + 40
  else quiet = Math.min(quiet, t + 4)
  ambient.gain.cancelScheduledValues(t)
  ambient.gain.setTargetAtTime(on ? 0 : 1, t, on ? 0.8 : 0.6)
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
  // killer whales over sea lions and a humpback, for exactly as long as she takes to reach you
  if (heard.lunge && heard.miss) { play('lunge', { gain: 0.92, out: front }); return }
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
/** the jaws, all in one recording: sea lions, killer whales and a humpback, then bones, chewing, and a heartbeat */
export const bite = () => {
  if (heard.rise && heard.jaws) { play('jaws', { gain: 0.92, out: front }); return }
  play('thump', { gain: 1.5 }); play('roar', { rate: 0.42, gain: 0.8, out: blast }); play('ice', { from: 1.7, rate: 0.75, gain: 1.1, dur: 3, echo: 0.6 }); play('groan', { from: 7, rate: 0.6, to: 0.35, gain: 0.4, dur: 3.5, delay: 0.5, echo: 0.6 })
  rush(3800, 90, 0.7, 1.2); note(120, 28, 1.1, 0.9, 0, 'square'); if (!heard.ice) { note(640, 180, 0.5, 0.16, 0.1, 'sawtooth'); note(420, 90, 1.3, 0.12, 0.35, 'sawtooth') }
}
