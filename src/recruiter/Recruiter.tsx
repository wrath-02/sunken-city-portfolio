import { useEffect } from 'react'
import { profile } from '../data/profile'
import { experience } from '../data/experience'
import { skills } from '../data/skills'
import { projects } from '../data/projects'

/**
 * /recruiter — a deliberately plain, ATS-friendly, print-ready resume.
 *
 * This is the "shared with a recruiter" view: no 3D city, no animations,
 * no heavy bundle. It reuses the SAME data the interactive portfolio reads
 * (profile / experience / skills / projects) so there's one source of truth.
 */

// Longer wording than the habitat panel in the game uses.
const education = {
  degree: 'B.Tech, Computer Science',
  school: 'G.L Bajaj Institute of Technology & Management',
  location: 'Greater Noida, India',
  duration: '2022 — 2026',
}

const achievements = [
  'Amazon ML Summer School 2025 — selected nationwide',
  'LeetCode 1877 · 650+ problems solved · top 5.44% globally',
]

const SKILL_GROUPS: { key: string; label: string }[] = [
  { key: 'core', label: 'Languages & Core' },
  { key: 'mobile', label: 'Mobile' },
  { key: 'backend', label: 'Backend & Data' },
  { key: 'tooling', label: 'Tooling' },
]

// schema.org Person / structured data — makes the shared link parse cleanly
// in search results and lets tools pull a structured profile out of the page.
function structuredData() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profile.name,
    jobTitle: profile.role,
    description: profile.tagline,
    email: `mailto:${profile.socials.email}`,
    url: 'https://anshulnexus.vercel.app/recruiter',
    sameAs: [profile.socials.github, profile.socials.linkedin],
    knowsAbout: skills.map((s) => s.name),
    alumniOf: {
      '@type': 'CollegeOrUniversity',
      name: education.school,
    },
    worksFor: {
      '@type': 'Organization',
      name: experience[0]?.company,
    },
  }
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="resume-section">
      <h2 className="resume-h2">{title}</h2>
      {children}
    </section>
  )
}

export default function Recruiter() {
  // Force a clean white document regardless of the app's dark global theme,
  // and restore it on unmount in case of client-side nav back to the city.
  useEffect(() => {
    const prevBg = document.body.style.background
    const prevColor = document.body.style.color
    document.body.style.background = '#ffffff'
    document.body.style.color = '#1a1a1a'
    document.title = `${profile.name} — Resume`
    return () => {
      document.body.style.background = prevBg
      document.body.style.color = prevColor
    }
  }, [])

  return (
    <div className="resume-root">
      <style>{RESUME_CSS}</style>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData()) }} />

      <main className="resume-page">
        {/* ---- Header ---- */}
        <header className="resume-header">
          <div>
            <h1 className="resume-name">{profile.name}</h1>
            <p className="resume-role">{profile.role}</p>
            <p className="resume-tagline">{profile.tagline}</p>
          </div>
          <ul className="resume-contact">
            <li>
              <a href={`mailto:${profile.socials.email}`}>{profile.socials.email}</a>
            </li>
            <li>
              <a href={profile.socials.linkedin} target="_blank" rel="noreferrer">
                {profile.socials.linkedin.replace(/^https?:\/\/(www\.)?/, '')}
              </a>
            </li>
            <li>
              <a href={profile.socials.github} target="_blank" rel="noreferrer">
                {profile.socials.github.replace(/^https?:\/\/(www\.)?/, '')}
              </a>
            </li>
          </ul>
        </header>

        <div className="resume-actions">
          <a className="resume-btn primary" href={profile.resume} target="_blank" rel="noreferrer">
            Download PDF
          </a>
          <button className="resume-btn" onClick={() => window.print()}>
            Print
          </button>
        </div>

        {/* ---- Summary ---- */}
        <Section title="Summary">
          <p className="resume-summary">
            Software Development Engineer building end-to-end — from React and React Native interfaces down to
            Node and Flask services, REST APIs, and the databases behind them. Strong CS fundamentals,
            equally at home on the front and the back.
          </p>
        </Section>

        {/* ---- Experience ---- */}
        <Section title="Experience">
          {experience.map((job) => (
            <article key={job.id} className="resume-entry">
              <div className="resume-entry-head">
                <div>
                  <h3 className="resume-entry-title">
                    {job.role} · <span className="resume-company">{job.company}</span>
                  </h3>
                  <p className="resume-meta">{job.location}</p>
                </div>
                <span className="resume-date">{job.duration}</span>
              </div>
              <ul className="resume-bullets">
                {job.responsibilities.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
              <p className="resume-tech">{job.tech.join(' · ')}</p>
            </article>
          ))}
        </Section>

        {/* ---- Skills ---- */}
        <Section title="Skills">
          <div className="resume-skills">
            {SKILL_GROUPS.map((g) => {
              const items = skills.filter((s) => s.category === g.key)
              if (!items.length) return null
              return (
                <div key={g.key} className="resume-skill-row">
                  <span className="resume-skill-label">{g.label}</span>
                  <span className="resume-skill-list">{items.map((s) => s.name).join(' · ')}</span>
                </div>
              )
            })}
          </div>
        </Section>

        {/* ---- Projects ---- */}
        <Section title="Projects">
          {projects.map((p) => (
            <article key={p.id} className="resume-entry">
              <div className="resume-entry-head">
                <h3 className="resume-entry-title">
                  {p.title}
                  {p.github && (
                    <>
                      {' — '}
                      <a className="resume-link" href={p.github} target="_blank" rel="noreferrer">
                        source
                      </a>
                    </>
                  )}
                </h3>
                <span className="resume-date">{p.status}</span>
              </div>
              <p className="resume-summary">{p.summary}</p>
              <p className="resume-tech">{p.stack.join(' · ')}</p>
            </article>
          ))}
        </Section>

        {/* ---- Education + Achievements ---- */}
        <div className="resume-twocol">
          <Section title="Education">
            <h3 className="resume-entry-title">{education.degree}</h3>
            <p className="resume-meta">{education.school}</p>
            <p className="resume-meta">
              {education.location} · {education.duration}
            </p>
          </Section>

          <Section title="Achievements">
            <ul className="resume-bullets">
              {achievements.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </Section>
        </div>
      </main>
    </div>
  )
}

const RESUME_CSS = `
.resume-root {
  --ink: #1a1a1a;
  --muted: #555;
  --line: #e2e2e2;
  --accent: #0a66c2;
  background: #fff;
  color: var(--ink);
  min-height: 100vh;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  -webkit-font-smoothing: antialiased;
}
.resume-page {
  max-width: 820px;
  margin: 0 auto;
  padding: 56px 40px 80px;
}
.resume-header {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px 32px;
  border-bottom: 2px solid var(--ink);
  padding-bottom: 20px;
}
.resume-name {
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.01em;
  margin: 0;
}
.resume-role {
  font-size: 15px;
  font-weight: 600;
  color: var(--accent);
  margin: 4px 0 0;
}
.resume-tagline {
  font-size: 13.5px;
  color: var(--muted);
  margin: 6px 0 0;
  max-width: 46ch;
}
.resume-contact {
  list-style: none;
  margin: 0;
  padding: 0;
  font-size: 12.5px;
  text-align: right;
  line-height: 1.8;
}
.resume-contact a { color: var(--ink); text-decoration: none; }
.resume-contact a:hover { color: var(--accent); text-decoration: underline; }

.resume-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 22px 0 8px;
}
.resume-btn {
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  padding: 8px 16px;
  border-radius: 6px;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink);
  cursor: pointer;
  text-decoration: none;
  transition: background .15s, border-color .15s;
}
.resume-btn:hover { border-color: var(--accent); color: var(--accent); }
.resume-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
.resume-btn.primary:hover { background: #084d92; color: #fff; }

.resume-section { margin-top: 30px; }
.resume-h2 {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: var(--accent);
  border-bottom: 1px solid var(--line);
  padding-bottom: 6px;
  margin: 0 0 14px;
}
.resume-entry { margin-bottom: 18px; }
.resume-entry:last-child { margin-bottom: 0; }
.resume-entry-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  flex-wrap: wrap;
}
.resume-entry-title { font-size: 15px; font-weight: 700; margin: 0; }
.resume-company { font-weight: 600; color: var(--accent); }
.resume-meta { font-size: 12.5px; color: var(--muted); margin: 2px 0 0; }
.resume-date {
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.resume-bullets {
  margin: 8px 0 0;
  padding-left: 18px;
  font-size: 13.5px;
  line-height: 1.55;
}
.resume-bullets li { margin-bottom: 4px; }
.resume-tech {
  font-size: 12px;
  color: var(--muted);
  margin: 8px 0 0;
  font-weight: 500;
}
.resume-summary { font-size: 13.5px; line-height: 1.6; margin: 6px 0 0; }
.resume-skills { display: flex; flex-direction: column; gap: 8px; }
.resume-skill-row { display: flex; gap: 12px; font-size: 13.5px; line-height: 1.5; }
.resume-skill-label { flex: 0 0 130px; font-weight: 600; }
.resume-skill-list { color: var(--muted); }
.resume-link { color: var(--accent); font-weight: 600; font-size: 13px; }
.resume-twocol {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 36px;
}

@media (max-width: 640px) {
  .resume-page { padding: 36px 22px 60px; }
  .resume-contact { text-align: left; }
  .resume-twocol { grid-template-columns: 1fr; gap: 0; }
  .resume-skill-label { flex-basis: 96px; }
}

@media print {
  .resume-actions { display: none; }
  .resume-page { padding: 0; max-width: 100%; }
  .resume-root { background: #fff; }
  a { color: var(--ink) !important; text-decoration: none !important; }
  .resume-section { break-inside: avoid; }
  .resume-entry { break-inside: avoid; }
}
`
