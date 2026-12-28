import { useGame } from './store'

/** All sound is synthesised: water rumble, motor, sonar and scanner. */
let ac: AudioContext | null = null
let master: GainNode, motor: OscillatorNode, motorGain: GainNode, water: BiquadFilterNode

export function startSound() {
  if (ac) return
  try {
    ac = new AudioContext()
  } catch {
    return
  }
  master = ac.createGain()
  master.gain.value = useGame.getState().sound ? 0.5 : 0
  master.connect(ac.destination)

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
  src.connect(water).connect(wg).connect(master)
  src.start()

  motor = ac.createOscillator()
  motor.type = 'triangle'
  motor.frequency.value = 46
  motorGain = ac.createGain()
  motorGain.gain.value = 0
  motor.connect(motorGain).connect(master)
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
export const lunge = () => { note(30, 95, 2.4, 0.6, 0, 'sawtooth'); note(44, 130, 2.3, 0.3, 0.1, 'triangle'); rush(80, 900, 2.4, 0.3) }
export const bite = () => { rush(3800, 90, 0.7, 1.4); note(120, 28, 1.1, 0.9, 0, 'square'); note(640, 180, 0.5, 0.16, 0.1, 'sawtooth'); note(420, 90, 1.3, 0.12, 0.35, 'sawtooth') }
