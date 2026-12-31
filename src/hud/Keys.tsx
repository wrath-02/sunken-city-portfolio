import { useEffect, useState } from 'react'
import { ui } from '../content'
import { useGame } from '../game/store'

const SAME: Record<string, string> = { ArrowUp: 'KeyW', ArrowLeft: 'KeyA', ArrowDown: 'KeyS', ArrowRight: 'KeyD' }
const Cap = ({ k, held, children }: { k: string; held?: string[]; children: string }) => <kbd className={`${k} ${held?.includes(k) ? 'held' : ''}`}>{children}</kbd>

/** the four keys as they lie on the keyboard */
export const Steer = ({ held }: { held?: string[] }) => (
  <div className="keys steer">
    <Cap k="KeyW" held={held}>W</Cap>
    <div><Cap k="KeyA" held={held}>A</Cap><Cap k="KeyS" held={held}>S</Cap><Cap k="KeyD" held={held}>D</Cap></div>
    <span>{ui.keys.steer}</span>
  </div>
)
export const Others = ({ held }: { held?: string[] }) => (
  <dl className="keys others">
    <dt><Cap k="Space" held={held}>{ui.keys.space}</Cap></dt><dd>{ui.keys.up}</dd>
    <dt><Cap k="KeyQ" held={held}>Q</Cap></dt><dd>{ui.keys.down}</dd>
    <dt><Cap k="KeyE" held={held}>E</Cap></dt><dd>{ui.keys.scan}</dd>
  </dl>
)

/** The keys stay up for the first metres of the dive and light as they are pressed.
 *  Once you have driven and turned they leave, or after a while in any case. */
export function Coach() {
  const [held, setHeld] = useState<string[]>([]), [used, setUsed] = useState<string[]>([]), [done, setDone] = useState(false)
  const out = useGame((s) => s.touch || s.near !== null || s.scanning !== null || s.open !== null || s.logbook || s.autopilot || s.fate !== 'free')
  useEffect(() => {
    if (done) return
    const name = (e: KeyboardEvent) => SAME[e.code] ?? e.code
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      setHeld((h) => [...h, name(e)])
      setUsed((u) => (u.includes(name(e)) ? u : [...u, name(e)]))
    }
    const up = (e: KeyboardEvent) => setHeld((h) => (e.key === 'Meta' ? [] : h.filter((k) => k !== name(e))))
    const blur = () => setHeld([])
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', blur)
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur) }
  }, [done])
  const has = (...k: string[]) => k.some((q) => used.includes(q))
  const drove = has('KeyW', 'KeyS'), learnt = drove && has('KeyA', 'KeyD')
  useEffect(() => {
    if (!drove) return
    const t = setTimeout(() => setDone(true), learnt ? 2500 : 12000)
    return () => clearTimeout(t)
  }, [drove, learnt])
  if (done || out) return null
  return <div className="coach"><Steer held={held} /><Others held={held} /></div>
}
