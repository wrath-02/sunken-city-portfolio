import { useEffect, useRef, type PointerEvent } from 'react'
import { ui } from '../content'
import type { Engine } from '../game/engine'
import { touchInput } from '../game/input'
import { useGame } from '../game/store'

export default function Touch({ engine }: { engine: Engine }) {
  const { touch, open, logbook, scanning, fate } = useGame()
  const knob = useRef<HTMLElement>(null)
  const hidden = !touch || open !== null || logbook || scanning !== null || fate !== 'free'
  const reset = () => {
    touchInput.x = touchInput.y = touchInput.lift = 0
    if (knob.current) knob.current.style.transform = ''
  }
  useEffect(() => { if (hidden) reset() }, [hidden])
  if (hidden) return null

  const steer = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') { e.currentTarget.setPointerCapture(e.pointerId); if (useGame.getState().autopilot) engine.cancel() }
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = e.currentTarget.getBoundingClientRect(), R = r.width / 2
    let x = (e.clientX - r.left) / R - 1, y = (e.clientY - r.top) / R - 1
    const l = Math.hypot(x, y)
    if (l > 1) { x /= l; y /= l }
    touchInput.x = Math.abs(x) < 0.12 ? 0 : x
    touchInput.y = Math.abs(y) < 0.12 ? 0 : -y
    if (knob.current) knob.current.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`
  }
  const lift = (v: number) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); touchInput.lift = v },
    onPointerUp: () => { touchInput.lift = 0 },
    onPointerCancel: () => { touchInput.lift = 0 },
  })
  return (
    <>
      <div className="stick" onPointerDown={steer} onPointerMove={steer} onPointerUp={reset} onPointerCancel={reset} aria-hidden><i ref={knob} /></div>
      <div className="lift">
        <button className="key" {...lift(1)}>{ui.keys.up}</button>
        <button className="key" {...lift(-1)}>{ui.keys.down}</button>
      </div>
    </>
  )
}
