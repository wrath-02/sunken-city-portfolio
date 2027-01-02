import { useRef } from 'react'
import { ui } from '../content'
import type { Engine } from '../game/engine'
import { ZONES, logLines, logged } from '../game/layout'
import { useGame } from '../game/store'
import { useFocus } from './focus'

const T = ui.logbook

/** Everything in the city as a plain list, the same lines the counter counts. Any line takes you straight there. */
export default function Logbook({ engine }: { engine: Engine }) {
  const { logbook, found, revealed, set } = useGame()
  const box = useRef<HTMLElement>(null)
  useFocus(box, logbook)
  if (!logbook) return null
  return (
    <aside className="entry book" role="dialog" aria-label={T.title} tabIndex={-1} ref={box}>
      <button className="shut" onClick={() => set({ logbook: false })}>{ui.panel.close}</button>
      <div className="scroll">
        <h2>{T.title}</h2>
        <p>{T.intro}</p>
        {ZONES.slice(1).map((z) => (
          <section key={z.id}>
            <h3>{z.holds}</h3>
            <ul>
              {logLines(revealed).filter((l) => l.zone === z.id).map((l) => (
                <li key={l.id}>
                  <button onClick={() => engine.visit(l.id)}>
                    <i className={logged(l, found) ? 'on' : ''} aria-label={logged(l, found) ? T.scanned : T.notScanned} role="img" />
                    {l.title}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p><a href="/models/CREDITS.md" target="_blank" rel="noreferrer">{T.credits}</a></p>
      </div>
    </aside>
  )
}
