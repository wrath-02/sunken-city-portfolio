import { useEffect, useRef, useState } from 'react'
import type { Engine } from './game/engine'
import { useGame } from './game/store'
import Hud from './hud/Hud'
import './hud/hud.css'

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const ping = useRef<HTMLDivElement>(null)
  const gauge = useRef<HTMLDivElement>(null)
  const [engine, setEngine] = useState<Engine | null>(null)

  useEffect(() => {
    let alive = true, running: Engine | null = null
    document.documentElement.classList.add('in-game')
    // the title screen paints first; the 3D bundle loads behind it
    import('./game/engine')
      .then((m) => (alive ? m.createEngine(canvas.current!, { ping: () => ping.current, gauge: () => gauge.current }, () => alive) : null))
      .then((e) => {
        if (!e) return
        if (!alive) return e.dispose()
        running = e
        setEngine(e)
        useGame.getState().set({ phase: 'title' })
      })
      .catch((err) => {
        console.error(err)
        if (alive) useGame.getState().set({ phase: 'failed' })
      })
    return () => {
      alive = false
      running?.dispose()
      document.documentElement.classList.remove('in-game')
    }
  }, [])

  return (
    <>
      <canvas ref={canvas} className={`sea ${engine ? 'ready' : ''}`} aria-label="A sunken marble city, explored by submarine" />
      <Hud engine={engine} ping={ping} gauge={gauge} />
    </>
  )
}
