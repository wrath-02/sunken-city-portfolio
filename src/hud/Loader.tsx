import { useEffect, useState, type RefObject } from 'react'
import { fill, ui } from '../content'
import { useGame } from '../game/store'
// imported, not in public/: the build puts a hash in their names, so a browser never shows an old film from its cache
import tallFilm from '../assets/loader-tall.mp4'
import tallStill from '../assets/loader-tall.jpg'
import wideFilm from '../assets/loader-wide.mp4'
import wideStill from '../assets/loader-wide.jpg'

/** seconds: when the submarine has arrived, and how long the end of the film takes to melt into what follows. Set in art/loader/film.cjs */
const DIVE = 14, BLEND = 1
/** metres on the gauge down there */
const BOTTOM = 136
const [src, poster] = innerWidth < innerHeight ? [tallFilm, tallStill] : [wideFilm, wideStill]
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const smooth = (t: number) => { const u = Math.max(0, Math.min(1, (t + 1.5) / (DIVE + 1.5))); return u * u * (3 - 2 * u) }

/** What happened before the game: the submarine sinks from the surface to the gate. Filmed in the game itself by art/loader/film.cjs, so it
 *  ends on the very picture the title screen shows, and the live city takes over there. If the city is not ready yet, she waits at the gate.
 *  A video, because building the city stops everything the page draws by itself for up to a second at a time. */
export default function Loader({ film }: { film: RefObject<HTMLVideoElement> }) {
  const phase = useGame((s) => s.phase), live = useGame((s) => s.live), set = useGame((s) => s.set)
  const [depth, setDepth] = useState(0)
  useEffect(() => { if (!calm) film.current!.play().catch(() => {}) }, [film])
  useEffect(() => {
    let last = -1, still = 0
    const t = setInterval(() => {
      const v = film.current
      if (!v) return
      setDepth(Math.round(((smooth(v.currentTime) - smooth(0)) / (1 - smooth(0))) * BOTTOM))
      // not allowed to play, or stuck for two seconds: do not wait for it
      still = v.currentTime === last ? still + 1 : 0
      last = v.currentTime
      if (phase === 'title' && !live && (v.currentTime >= DIVE || calm || v.error || still > 20)) set({ live: true })
    }, 100)
    return () => clearInterval(t)
  }, [phase, live, film, set])
  const wait = () => { const v = film.current!; v.currentTime = DIVE + BLEND; v.play().catch(() => {}) }
  return (
    <div className="loader" aria-hidden>
      <video ref={film} src={src} poster={poster} onEnded={wait} muted playsInline preload="auto" tabIndex={-1} disablePictureInPicture />
      {!live && phase !== 'failed' && !calm && <div className="sounding">{fill(ui.title.depth, { depth })}</div>}
    </div>
  )
}

/** Resolves once the video is running, or after a moment without it: the city's first big step would hold up its start. */
export const rolling = (v: HTMLVideoElement | null) => new Promise<void>((go) => {
  if (!v || calm) return go()
  v.addEventListener('playing', () => go(), { once: true })
  setTimeout(go, 1000)
})
