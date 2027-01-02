import type { RefObject } from 'react'
import { fill, ui, vesselName, vex } from '../content'
import { profile } from '../data/profile'
import type { Engine } from '../game/engine'
import { TREASURE, ZONES, byId, logLines, logged } from '../game/layout'
import { setSound, startSound } from '../game/sound'
import { useGame } from '../game/store'
import { breakUp } from '../game/radio'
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
          <div className="nosignal" role="status">{signal === 'weak' ? ui.play.signalWeak : signal !== 'ok' && ui.play.signalLost}</div>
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
  const { phase, sound, zone, found, revealed, logbook, set } = useGame()
  const lines = logLines(revealed), count = lines.filter((l) => logged(l, found)).length
  return (
    <header>
      <div className="plate">
        <h1><b>{profile.name}</b> <span>{profile.role}</span></h1>
      </div>
      {phase === 'play' && engine && (
        <nav className="zones" aria-label={ui.header.zones}>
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
            {ui.header.logbook} <em>{count}/{lines.length}</em>
          </button>
        )}
        <button className="key" aria-pressed={sound} onClick={() => setSound(!sound)}>
          {sound ? ui.header.soundOn : ui.header.soundOff}
        </button>
        <a className="key yellow" href="/resume">
          <span className="wide">{ui.header.hurry} </span>{ui.header.resume}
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
        <h2>{profile.name}</h2>
        <p>{engine ? ui.title.stopped : ui.title.unsupported} {ui.title.plainPage}</p>
        <div className="row"><a className="key yellow big" href="/resume">{ui.header.resume}</a></div>
      </section>
    )
  return (
    <section className="title">
      <h2>{profile.name}</h2>
      <p>{ui.title.intro}</p>
      <div className="row">
        {!touch && <Steer />}
        <button className="key yellow big" disabled={!engine} onClick={begin}>
          {!engine && <i className="fill" style={{ transform: `scaleX(${progress})` }} />}
          {engine ? ui.title.start : fill(ui.title.loading, { percent: Math.round(progress * 100) })}
        </button>
        {!touch && <Others />}
      </div>
      {touch && <p className="help">{ui.title.touchHelp}</p>}
    </section>
  )
}

function Ping({ refEl }: { refEl: RefObject<HTMLDivElement> }) {
  const aim = useGame((s) => s.aim), signal = useGame((s) => s.signal)
  const next = ZONES.find((z) => z.id === aim)
  if (signal !== 'ok')
    return (
      <div className="ping" ref={refEl} data-zone={signal === 'call' ? 'wreck' : ''} aria-hidden>
        {signal === 'call' && <><b>{ui.play.unknownSignal}</b><span><i data-dist /></span></>}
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
    <div className="gauge" ref={refEl} role="img" aria-label={ui.play.gauge}>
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
    <div className={`reel ${film === 1 ? 'black' : ''}`} role="dialog" aria-label={ui.film.label}>
      <div className="veil" />
      <div className="name">{film === 3 && <><b>{ui.film.title}</b><span>{ui.film.sub}</span></>}</div>
      <p aria-live="polite">{film === 2 && line && <span key={line}><b>{vex.name}</b> {line}</span>}</p>
      <button onClick={() => engine.skip()}>{ui.film.skip}</button>
    </div>
  )
}

/** Captions for VEX, the onboard computer. */
function Radio() {
  const line = useGame((s) => s.line), signal = useGame((s) => s.signal)
  const busy = useGame((s) => s.open !== null || s.logbook)
  return (
    <div className="vex" aria-live="polite">
      {line && !busy && <p key={line}><b>{vex.name}</b>{signal === 'lost' || signal === 'call' ? <><span aria-hidden>{breakUp(line)}</span><span className="unseen">{line}</span></> : line}</p>}
    </div>
  )
}

/** The dark between one submarine and the next. */
function Swallowed() {
  const { fate, vessel, lostAt } = useGame()
  return (
    <div className={`dark ${fate === 'gone' ? 'on' : ''}`} role="status">
      {fate === 'gone' && <><b>{vesselName(vessel)}</b><span>{fill(ui.play.eaten, { depth: lostAt })}</span></>}
    </div>
  )
}

function Prompt({ engine }: { engine: Engine }) {
  const { near, scanning, open, logbook, autopilot, touch, fate, invite } = useGame()
  if (open || logbook || fate !== 'free') return null
  if (scanning) return <div className="prompt" role="status">{fill(ui.play.scanning, { name: scanning === 'secret:zyrex' ? '…' : byId(scanning)?.title ?? '' })}</div>
  if (autopilot)
    return (
      <button className="prompt" onClick={() => engine.cancel()}>
        {!touch && <kbd>Esc</kbd>}{ui.play.autopilot}
      </button>
    )
  if (invite)
    return (
      <button className="prompt hot" onClick={() => engine.visit(TREASURE.id)}>
        {!touch && <kbd>E</kbd>}{ui.play.newChest}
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
