import { useRef, type ReactNode } from 'react'
import { fill, ui } from '../content'
import { about, experience } from '../data/experience'
import { profile } from '../data/profile'
import { projects, treasure } from '../data/projects'
import { skills } from '../data/skills'
import type { Engine } from '../game/engine'
import { DISCOVERIES, byId, type Discovery } from '../game/layout'
import { useGame } from '../game/store'
import { useFocus } from './focus'
import MessageForm from './MessageForm'

const T = ui.panel, C = ui.contact

export default function Entry({ engine }: { engine: Engine }) {
  const open = useGame((s) => s.open), revealed = useGame((s) => s.revealed)
  const d = byId(open)
  const box = useRef<HTMLElement>(null)
  useFocus(box, open)
  if (!d) return null
  const same = DISCOVERIES.filter((q) => q.kind === d.kind && (!q.hidden || revealed)), i = same.indexOf(d)
  // the row has two ends: no way back from the first, none onward from the last (the gap keeps the count centred)
  const turn = (by: number, label: string) => (
    <button className="key" style={{ visibility: same[i + by] ? undefined : 'hidden' }} onClick={() => engine.visit(same[i + by].id)}>{label}</button>
  )
  return (
    <aside className={`entry ${d.kind === 'wreck' ? 'red' : ''}`} role="dialog" aria-label={d.title} tabIndex={-1} ref={box} key={d.id}>
      <button className="shut" onClick={() => engine.close()} aria-label={T.closeLabel}>{T.close}</button>
      <div className="scroll"><Body d={d} engine={engine} /></div>
      {same.length > 1 && (
        <footer>
          {turn(-1, T.previous)}
          <span>{fill(T.count, { i: i + 1, total: same.length })}</span>
          {turn(1, T.next)}
        </footer>
      )}
    </aside>
  )
}

const Tags = ({ list }: { list: string[] }) => <ul className="tags">{list.map((t) => <li key={t}>{t}</li>)}</ul>
const Link = ({ href, children, main }: { href: string; children: ReactNode; main?: boolean }) => (
  <a className={`key ${main ? 'yellow' : ''}`} href={href} target={href.startsWith('mailto') ? undefined : '_blank'} rel="noreferrer">{children}</a>
)

function Body({ d, engine }: { d: Discovery; engine: Engine }) {
  if (d.kind === 'skill') {
    const s = skills.find((q) => q.id === d.ref)!
    const used = [
      ...experience.filter((e) => e.tech.includes(s.name)).map((e) => ({ id: `job:${e.id}`, label: e.company })),
      ...projects.filter((p) => p.stack.includes(s.name)).map((p) => ({ id: `project:${p.id}`, label: p.title })),
    ]
    return (
      <>
        <h2>{s.name}</h2>
        <p className="sub">{T.categories[s.category]}</p>
        <div className="level" role="img" aria-label={fill(T.level, { level: s.level })}>
          {[...Array(10)].map((_, i) => <i key={i} className={i < Math.round(s.level / 10) ? 'on' : ''} />)}
          <span>{s.level}</span>
        </div>
        <p>{s.about}</p>
        {used.length > 0 && (
          <>
            <h3>{T.usedIn}</h3>
            <div className="links">{used.map((u) => <button key={u.id} className="key" onClick={() => engine.visit(u.id)}>{u.label}</button>)}</div>
          </>
        )}
      </>
    )
  }
  if (d.kind === 'project') {
    const p = [...projects, treasure].find((q) => q.id === d.ref)!
    return (
      <>
        <h2>{p.title}</h2>
        <p className="sub">{p.status}</p>
        <p>{p.description}</p>
        <ul className="points">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
        <Tags list={p.stack} />
        <div className="links">
          {p.github && <Link href={p.github} main>{p.github === profile.socials.github ? T.myGithub : T.source}</Link>}
          {p.demo && <Link href={p.demo}>{T.website}</Link>}
        </div>
      </>
    )
  }
  if (d.kind === 'job') {
    const e = experience.find((q) => q.id === d.ref)!
    return (
      <>
        <h2>{e.company}</h2>
        <p className="sub">{e.role}<br />{e.duration}, {e.location}</p>
        <ul className="points">{e.responsibilities.map((r) => <li key={r}>{r}</li>)}</ul>
        <Tags list={e.tech} />
      </>
    )
  }
  if (d.kind === 'about')
    return (
      <>
        <img className="photo" src="/anshul-kumar.jpg" alt={profile.name} width={96} height={96} />
        <h2>{profile.name}</h2>
        <p className="sub">{profile.role}</p>
        <p>{about.summary}</p>
        <h3>{T.education}</h3>
        <p>{about.education.map((l) => <span key={l} className="line">{l}</span>)}</p>
        <h3>{T.achievements}</h3>
        <ul className="points">{about.achievements.map((l) => <li key={l}>{l}</li>)}</ul>
        <h3>{T.interests}</h3>
        <Tags list={about.interests} />
        <div className="links"><Link href={profile.resume} main>{T.resumePdf}</Link></div>
      </>
    )
  if (d.kind === 'contact')
    return (
      <>
        <h2>{d.title}</h2>
        <p>{C.intro}</p>
        <MessageForm />
        <h3>{C.elsewhere}</h3>
        <div className="links">
          <Link href={profile.socials.github}>{C.github}</Link>
          <Link href={profile.socials.linkedin}>{C.linkedin}</Link>
          <Link href={`mailto:${profile.socials.email}`}>{C.mail}</Link>
          <Link href={profile.resume}>{T.resumePdf}</Link>
        </div>
      </>
    )
  if (d.kind === 'wreck')
    return (
      <>
        <h2>{d.title}</h2>
        <p className="sub">{ui.wreckLog.sub}</p>
        {ui.wreckLog.entries.map((l) => <p key={l}>{l}</p>)}
      </>
    )
  return null
}
