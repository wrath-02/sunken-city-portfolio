import { useGame } from './store'

/** All sound is synthesised: water rumble, motor, sonar and scanner. */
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
export const sonar = () => { note(1180, 1120, 1.5, 0.16); note(1180, 1120, 1.3, 0.05, 0.55) }
export const scanSound = () => note(240, 920, 0.85, 0.05, 0, 'triangle')
export const foundSound = () => { note(523, 523, 0.35, 0.12); note(784, 784, 0.6, 0.12, 0.12) }
export const growl = () => { note(70, 34, 2.6, 0.5, 0, 'sawtooth'); note(105, 48, 2.2, 0.25, 0.2, 'triangle') }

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
export const distress = () => { for (let i = 0; i < 3; i++) note(760, 752, 0.16, 0.05, i * 0.24, 'triangle') }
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
export const dash = () => rush(1800, 120, 1.6, 0.7)
export const passBy = () => { note(26, 48, 3, 0.55, 0, 'sawtooth'); note(48, 22, 3.4, 0.5, 2.6, 'sawtooth'); rush(70, 380, 4.4, 0.4) }
/** the power goes: motor and lamps wind down, and then two slow heartbeats */
export const blackout = () => {
  note(210, 28, 1.1, 0.3, 0, 'sawtooth')
  rush(1400, 60, 0.9, 0.25)
  for (const t of [1.1, 1.32, 1.72, 1.92]) note(58, 34, 0.24, 0.8, t)
}
/** she hits, everything cuts out, and there is only a creak and a ringing left */
export const crash = () => { rush(2600, 60, 0.9, 1); note(74, 26, 0.9, 0.9, 0, 'square'); note(1900, 1860, 2.4, 0.025, 0.4); note(190, 120, 0.9, 0.06, 1.3, 'sawtooth') }
/** something very large, coming up from underneath */
export const rising = () => { note(24, 88, 2.3, 0.7, 0, 'sawtooth'); note(36, 131, 2.2, 0.35, 0.1, 'triangle'); rush(60, 1100, 2.2, 0.35) }
/** the whole sea goes quiet for a moment. Then: */
export const hold = (seconds: number) => {
  if (!ac) return
  const t = ac.currentTime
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
  rush(9000, 700, 0.5, 1.6)
  for (const [f, p, to] of [[420, 1480, 610], [445, 1567, 640], [590, 2093, 830], [625, 2217, 890]]) shriek(f, p, to, 1.25, 0.16, 31)
  shriek(60, 104, 38, 1.5, 0.5, 23)
  note(68, 24, 1.2, 1.2)
  rush(5200, 300, 1.1, 0.75)
  for (const [f, to] of [[311, 196], [330, 205], [466, 240], [622, 300]]) note(f, to, 1.15, 0.13, 0, 'sawtooth')
  note(92, 38, 1.3, 0.6, 0, 'sawtooth')
}
export const bite = () => { rush(3800, 90, 0.7, 1.4); note(120, 28, 1.1, 0.9, 0, 'square'); note(640, 180, 0.5, 0.16, 0.1, 'sawtooth'); note(420, 90, 1.3, 0.12, 0.35, 'sawtooth') }
