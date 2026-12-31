import { useRef } from 'react'
import type { Engine } from '../game/engine'
import { DISCOVERIES, ZONES } from '../game/layout'
import { useGame } from '../game/store'
import { useFocus } from './focus'

/** Everything in the city as a plain list. Any line takes you straight there. */
export default function Logbook({ engine }: { engine: Engine }) {
  const { logbook, found, revealed, set } = useGame()
  const box = useRef<HTMLElement>(null)
  useFocus(box, logbook)
  if (!logbook) return null
  return (
    <aside className="entry book" role="dialog" aria-label="Logbook" tabIndex={-1} ref={box}>
      <button className="shut" onClick={() => set({ logbook: false })}>Close</button>
      <div className="scroll">
        <h2>Logbook</h2>
        <p>Pick a line and the submarine takes you there.</p>
        {ZONES.slice(1).map((z) => (
          <section key={z.id}>
            <h3>{z.holds}</h3>
            <ul>
              {DISCOVERIES.filter((d) => d.zone === z.id && (!d.hidden || revealed) && ((d.kind !== 'secret' && d.kind !== 'wreck') || found.includes(d.id))).map((d) => (
                <li key={d.id}>
                  <button disabled={d.kind === 'secret' || d.kind === 'wreck'} onClick={() => engine.visit(d.id)}>
                    <i className={found.includes(d.id) ? 'on' : ''} aria-label={found.includes(d.id) ? 'Scanned' : 'Not scanned yet'} role="img" />
                    {d.title}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p><a href="/models/CREDITS.md" target="_blank" rel="noreferrer">Who made the ship, the reef and the fish</a></p>
      </div>
    </aside>
  )
}
