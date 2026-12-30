import { useEffect, useRef, type ReactNode } from 'react'
import { about, experience } from '../data/experience'
import { profile } from '../data/profile'
import { projects, treasure } from '../data/projects'
import { skills } from '../data/skills'
import type { Engine } from '../game/engine'
import { DISCOVERIES, byId, type Discovery } from '../game/layout'
import { useGame } from '../game/store'
import MessageForm from './MessageForm'

const CATEGORY = { core: 'Core', mobile: 'Mobile', backend: 'Backend and data', tooling: 'Tooling' }

export default function Entry({ engine }: { engine: Engine }) {
  const open = useGame((s) => s.open), revealed = useGame((s) => s.revealed)
  const d = byId(open)
  const box = useRef<HTMLElement>(null)
  useEffect(() => { if (open) box.current?.focus({ preventScroll: true }) }, [open])
  if (!d) return null
  const same = DISCOVERIES.filter((q) => q.kind === d.kind && (!q.hidden || revealed)), i = same.indexOf(d)
  // the row has two ends: no way back from the first, none onward from the last (the gap keeps the count centred)
  const turn = (by: number, label: string) => (
    <button className="key" style={{ visibility: same[i + by] ? undefined : 'hidden' }} onClick={() => engine.visit(same[i + by].id)}>{label}</button>
  )
  return (
    <aside className={`entry ${d.kind === 'wreck' ? 'red' : ''}`} role="dialog" aria-label={d.title} tabIndex={-1} ref={box} key={d.id}>
      <button className="shut" onClick={() => engine.close()} aria-label="Close and go back to the dive">Close</button>
      <div className="scroll"><Body d={d} engine={engine} /></div>
      {same.length > 1 && (
        <footer>
          {turn(-1, 'Previous')}
          <span>{i + 1} of {same.length}</span>
          {turn(1, 'Next')}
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
        <p className="sub">{CATEGORY[s.category]}</p>
        <div className="level" role="img" aria-label={`Level ${s.level} out of 100`}>
          {[...Array(10)].map((_, i) => <i key={i} className={i < Math.round(s.level / 10) ? 'on' : ''} />)}
          <span>{s.level}</span>
        </div>
        <p>{s.about}</p>
        {used.length > 0 && (
          <>
            <h3>Where I used it</h3>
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
          {p.github && <Link href={p.github} main>{p.github === profile.socials.github ? 'My GitHub' : 'Source code'}</Link>}
          {p.demo && <Link href={p.demo}>Website</Link>}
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
        <h3>Education</h3>
        <p>{about.education.map((l) => <span key={l} className="line">{l}</span>)}</p>
        <h3>Achievements</h3>
        <ul className="points">{about.achievements.map((l) => <li key={l}>{l}</li>)}</ul>
        <h3>Interests</h3>
        <Tags list={about.interests} />
        <div className="links"><Link href={profile.resume} main>Résumé (PDF)</Link></div>
      </>
    )
  if (d.kind === 'contact')
    return (
      <>
        <h2>{d.title}</h2>
        <p>It goes straight to my inbox.</p>
        <MessageForm />
        <h3>Or find me here</h3>
        <div className="links">
          <Link href={profile.socials.github}>GitHub</Link>
          <Link href={profile.socials.linkedin}>LinkedIn</Link>
          <Link href={`mailto:${profile.socials.email}`}>Email</Link>
          <Link href={profile.resume}>Résumé (PDF)</Link>
        </div>
      </>
    )
  if (d.kind === 'wreck')
    return (
      <>
        <h2>K-129</h2>
        <p className="sub">Last entries in the log. The rest of the page is gone.</p>
        <p>“271 m. Passed a notice telling us to turn back. Lost the surface a minute later. Carrying on.”</p>
        <p>“298 m. We are not alone. It stays just outside the lamps, and it is longer than they are.”</p>
        <p>“Switched the motor off so it cannot hear us. It has stopped too.”</p>
        <p>“If you are reading this, it already knows where you are.”</p>
      </>
    )
  return null
}
