import type { RefObject } from 'react'
import { profile } from '../data/profile'
import type { Engine } from '../game/engine'
import { COUNTED, TREASURE, ZONES, byId } from '../game/layout'
import { setSound, startSound } from '../game/sound'
import { useGame } from '../game/store'
import { breakUp, vesselName } from '../game/radio'
import Entry from './Entry'
import { Coach, Others, Steer } from './Keys'
import Logbook from './Logbook'
import Touch from './Touch'

interface Props { engine: Engine | null; ping: RefObject<HTMLDivElement>; gauge: RefObject<HTMLDivElement> }

export default function Hud({ engine, ping, gauge }: Props) {
  const phase = useGame((s) => s.phase), signal = useGame((s) => s.signal), film = useGame((s) => s.film), awe = useGame((s) => s.awe)
  const playing = phase === 'play' && engine
  return (
    <div className={`hud ${playing ? 'playing' : ''} ${signal === 'ok' || signal === 'weak' ? '' : 'lost'} ${film ? 'film' : ''} ${awe ? 'awe' : ''}`}>
      <Header engine={engine} />
      {!playing && <Title engine={engine} />}
      {playing && (
        <>
          <Ping refEl={ping} />
          <Gauge refEl={gauge} />
          <div className="nosignal" role="status">{signal === 'weak' ? 'Signal weak' : signal !== 'ok' && 'No signal'}</div>
          <Swallowed />
          <Film engine={engine} />
          <Radio />
          <Coach />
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
  const begin = () => {
    if (!engine) return
    if (useGame.getState().sound) startSound()
    engine.start()
  }
  if (phase === 'failed')
    return (
      <section className="title">
        <h1>{profile.name}</h1>
        <p>{engine ? 'The 3D city stopped: this device’s graphics gave out. Reload the page to dive again; what you found is saved. ' : 'This browser could not start the 3D city. '}Everything in it is also on one plain page.</p>
        <div className="row"><a className="key yellow big" href="/recruiter">Read the résumé</a></div>
      </section>
    )
  return (
    <section className="title">
      <h1>{profile.name}</h1>
      <p>I’m a software development engineer. My skills, projects and work history are lying around a lost city. Take the submarine down and find them.</p>
      <div className="row">
        {!touch && <Steer />}
        <button className="key yellow big" disabled={!engine} onClick={begin}>
          {engine ? 'Start the dive' : `Filling the tanks ${Math.round(progress * 100)}%`}
        </button>
        {!touch && <Others />}
      </div>
      {touch && <p className="help">Left thumb steers. Drag anywhere else to look around.</p>}
    </section>
  )
}

function Ping({ refEl }: { refEl: RefObject<HTMLDivElement> }) {
  const aim = useGame((s) => s.aim), signal = useGame((s) => s.signal)
  const next = ZONES.find((z) => z.id === aim)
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
        <text x="60" y="90" data-depth>136 m</text>
      </svg>
    </div>
  )
}

/** The last chest comes up: black bars, a caption and a title over the running game. */
function Film({ engine }: { engine: Engine }) {
  const { film, line } = useGame()
  if (!film) return null
  return (
    <div className={`reel ${film === 1 ? 'black' : ''}`} role="dialog" aria-label="A new chest comes up beside the shipwreck">
      <div className="veil" />
      <div className="name">{film === 3 && <><b>Sunken City</b><span>The last project is the one you are in</span></>}</div>
      <p aria-live="polite">{film === 2 && line && <span key={line}><b>VEX</b> {line}</span>}</p>
      <button onClick={() => engine.skip()}>Skip</button>
    </div>
  )
}

/** Captions for VEX, the onboard computer. */
function Radio() {
  const line = useGame((s) => s.line), signal = useGame((s) => s.signal)
  const busy = useGame((s) => s.open !== null || s.logbook)
  return (
    <div className="vex" aria-live="polite">
      {line && !busy && <p key={line}><b>VEX</b>{signal === 'lost' || signal === 'call' ? <><span aria-hidden>{breakUp(line)}</span><span className="unseen">{line}</span></> : line}</p>}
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
  const { near, scanning, open, logbook, autopilot, touch, fate, invite } = useGame()
  if (open || logbook || fate !== 'free') return null
  if (scanning) return <div className="prompt" role="status">Scanning {scanning === 'secret:zyrex' ? '…' : byId(scanning)?.title}</div>
  if (autopilot)
    return (
      <button className="prompt" onClick={() => engine.cancel()}>
        {!touch && <kbd>Esc</kbd>}Autopilot on. Take the wheel
      </button>
    )
  if (invite)
    return (
      <button className="prompt hot" onClick={() => engine.visit(TREASURE.id)}>
        {!touch && <kbd>E</kbd>}Go to the new chest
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
