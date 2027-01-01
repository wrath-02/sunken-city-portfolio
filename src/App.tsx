import { useEffect, useRef, useState } from 'react'
import { ui } from './content'
import type { Engine } from './game/engine'
import { useGame } from './game/store'
import { endSound } from './game/sound'
import Loader, { rolling } from './hud/Loader'
import Hud from './hud/Hud'
import './hud/hud.css'

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const film = useRef<HTMLVideoElement>(null)
  const ping = useRef<HTMLDivElement>(null)
  const gauge = useRef<HTMLDivElement>(null)
  const [engine, setEngine] = useState<Engine | null>(null)
  const phase = useGame((s) => s.phase), live = useGame((s) => s.live)
  const [shown, setShown] = useState(false), [over, setOver] = useState(false)

  // the first frames of the city stutter: let them pass behind the video, then fade over to it
  useEffect(() => {
    if (!live) return
    const a = setTimeout(() => setShown(true), 400), b = setTimeout(() => setOver(true), 2000)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [live])

  useEffect(() => {
    let alive = true, running: Engine | null = null
    document.documentElement.classList.add('in-game')
    // the title screen paints first; the 3D bundle loads behind it
    Promise.all([import('./game/engine'), rolling(film.current)])
      .then(([m]) => (alive ? m.createEngine(canvas.current!, { ping: () => ping.current, gauge: () => gauge.current }, () => alive) : null))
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
    // the graphics card can drop the whole picture, on phones above all. If it comes back, begin afresh: what was found is saved
    const view = canvas.current!
    const dropped = (e: Event) => { e.preventDefault(); if (!alive) return; endSound(); useGame.getState().set({ phase: 'failed' }) }
    const back = () => { if (alive) location.reload() }
    view.addEventListener('webglcontextlost', dropped)
    view.addEventListener('webglcontextrestored', back)
    return () => {
      alive = false
      view.removeEventListener('webglcontextlost', dropped)
      view.removeEventListener('webglcontextrestored', back)
      running?.dispose()
      document.documentElement.classList.remove('in-game')
    }
  }, [])

  return (
    <>
      {(!over || phase === 'failed') && <Loader film={film} />}
      <canvas ref={canvas} className={`sea ${shown && phase !== 'failed' ? 'ready' : ''}`} aria-label={ui.play.canvas} />
      <Hud engine={engine} ping={ping} gauge={gauge} />
    </>
  )
}
