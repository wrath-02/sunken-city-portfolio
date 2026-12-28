import type { RefObject } from 'react'
import { profile } from '../data/profile'
import type { Engine } from '../game/engine'
import { COUNTED, ZONES, byId } from '../game/layout'
import { setSound, startSound } from '../game/sound'
import { useGame } from '../game/store'
import { breakUp, vesselName } from '../game/radio'
import Entry from './Entry'
import Logbook from './Logbook'
import Touch from './Touch'

interface Props { engine: Engine | null; ping: RefObject<HTMLDivElement>; gauge: RefObject<HTMLDivElement> }

export default function Hud({ engine, ping, gauge }: Props) {
  const phase = useGame((s) => s.phase), signal = useGame((s) => s.signal)
  const playing = phase === 'play' && engine
  return (
    <div className={`hud ${playing ? 'playing' : ''} ${signal === 'ok' ? '' : 'lost'}`}>
      <Header engine={engine} />
      {!playing && <Title engine={engine} />}
      {playing && (
        <>
          <Ping refEl={ping} />
          <Gauge refEl={gauge} />
          <div className="nosignal" role="status">{signal !== 'ok' && 'No signal'}</div>
          <Swallowed />
          <Radio />
          <Prompt engine={engine} />
          <Touch engine={engine} />
          <Logbook engine={engine} />
          <Entry engine={engine} />
        </>
      )}
    </div>
  )
}

function Header({ engine }: { engine: Engine | null }) {
  const { phase, sound, zone, found, logbook, set } = useGame()
  const count = COUNTED.filter((d) => found.includes(d.id)).length
  return (
    <header>
      <div className="plate">
        <b>{profile.name}</b>
        <span>{profile.role}</span>
      </div>
      {phase === 'play' && engine && (
        <nav className="zones" aria-label="Dive to">
          {ZONES.map((z) => (
            <button key={z.id} aria-current={z.id === zone ? 'location' : undefined} onClick={() => engine.travel(z.id)}>
              {z.holds}
            </button>
          ))}
        </nav>
      )}
      <div className="tools">
        {phase === 'play' && (
          <button className="key" aria-expanded={logbook} onClick={() => { engine?.close(); set({ logbook: !logbook }) }}>
            Logbook <em>{count}/{COUNTED.length}</em>
          </button>
        )}
        <button className="key" aria-pressed={sound} onClick={() => setSound(!sound)}>
          Sound {sound ? 'on' : 'off'}
        </button>
        <a className="key yellow" href="/recruiter">
          <span className="wide">In a hurry? </span>Read the résumé
        </a>
      </div>
    </header>
  )
}

function Title({ engine }: { engine: Engine | null }) {
  const { phase, progress, touch } = useGame()
  const begin = (tour: boolean) => {
    if (!engine) return
    if (useGame.getState().sound) startSound()
    engine.start()
    if (tour) engine.tour()
  }
  if (phase === 'failed')
    return (
      <section className="title">
        <h1>{profile.name}</h1>
        <p>This browser could not start the 3D city. Everything in it is also on one plain page.</p>
        <div className="row"><a className="key yellow big" href="/recruiter">Read the résumé</a></div>
      </section>
    )
  return (
    <section className="title">
      <h1>{profile.name}</h1>
      <p>I’m a full stack developer. My skills, projects and work history are lying around a sunken city. Take the submarine down and find them.</p>
      <div className="row">
        <button className="key yellow big" disabled={!engine} onClick={() => begin(false)}>
          {engine ? 'Start the dive' : `Filling the tanks ${Math.round(progress * 100)}%`}
        </button>
        <button className="key big" disabled={!engine} onClick={() => begin(true)}>Drive me around</button>
      </div>
      <p className="help">
        {touch ? 'Left thumb steers. Drag anywhere else to look around.' : <><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> steer <kbd>Space</kbd> up <kbd>C</kbd> down <kbd>E</kbd> scan</>}
      </p>
    </section>
  )
}

function Ping({ refEl }: { refEl: RefObject<HTMLDivElement> }) {
  const zone = useGame((s) => s.zone), signal = useGame((s) => s.signal)
  const next = ZONES[ZONES.findIndex((z) => z.id === zone) + 1]
  if (signal !== 'ok')
    return (
      <div className="ping" ref={refEl} data-zone={signal === 'call' ? 'wreck' : ''} aria-hidden>
        {signal === 'call' && <><b>Unknown signal</b><span><i data-dist /></span></>}
      </div>
    )
  return (
    <div className="ping" ref={refEl} data-zone={next?.id ?? ''} aria-hidden>
      {next && <><b>{next.name}</b><span>{next.holds}, <i data-dist /></span></>}
    </div>
  )
}

function Gauge({ refEl }: { refEl: RefObject<HTMLDivElement> }) {
  return (
    <div className="gauge" ref={refEl} role="img" aria-label="Depth gauge">
      <svg viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="58" fill="#8a5f28" />
        <circle cx="60" cy="60" r="55" fill="#c08a3e" />
        <circle cx="60" cy="60" r="47" fill="#0b2a30" />
        {[...Array(27)].map((_, i) => (
          <path key={i} d={`M60 17V${i % 13 === 0 ? 27 : i % 13 === 6 ? 24 : 21}`} stroke={i > 20 ? '#ff7a4d' : '#d7ece3'} strokeWidth={i % 13 ? 1.2 : 2.4} transform={`rotate(${-130 + i * 10} 60 60)`} />
        ))}
        <path data-needle d="M57.6 66L59.2 20H60.8L62.4 66Z" fill="#f0ad22" transform="rotate(-130 60 60)" />
        <circle cx="60" cy="60" r="6" fill="#c08a3e" />
        <text x="60" y="90" data-depth>36 m</text>
      </svg>
    </div>
  )
}

/** Captions for whoever has the radio: VEX, or ZYREX once he takes it. */
function Radio() {
  const line = useGame((s) => s.line), signal = useGame((s) => s.signal)
  const busy = useGame((s) => (s.open !== null && s.line?.who !== 'ZYREX') || s.logbook)
  return (
    <div className="vex" aria-live="polite">
      {line && !busy && <p key={line.text} className={line.who === 'ZYREX' ? 'red' : ''}><b>{line.who}</b>{line.who === 'VEX' && signal !== 'ok' ? <><span aria-hidden>{breakUp(line.text)}</span><span className="unseen">{line.text}</span></> : line.text}</p>}
    </div>
  )
}

/** The dark between one submarine and the next. */
function Swallowed() {
  const { fate, vessel, lostAt } = useGame()
  return (
    <div className={`dark ${fate === 'gone' ? 'on' : ''}`} role="status">
      {fate === 'gone' && <><b>{vesselName(vessel)}</b><span>Eaten at {lostAt} metres</span></>}
    </div>
  )
}

function Prompt({ engine }: { engine: Engine }) {
  const { near, scanning, open, logbook, autopilot, touring, touch, fate } = useGame()
  if (open || logbook || fate !== 'free') return null
  if (scanning) return <div className="prompt" role="status">Scanning {scanning === 'secret:zyrex' ? '…' : byId(scanning)?.title}</div>
  if (autopilot || touring)
    return (
      <button className="prompt" onClick={() => engine.cancel()}>
        {!touch && <kbd>Esc</kbd>}{touring ? 'Stop the tour and steer' : 'Autopilot on. Take the wheel'}
      </button>
    )
  const d = byId(near)
  if (!d) return null
  return (
    <button className="prompt hot" onClick={() => engine.scan(d.id)}>
      {!touch && <kbd>E</kbd>}{d.prompt}
    </button>
  )
}
