import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import page from './src/content/page.json'
import profile from './src/content/profile.json'
import resume from './src/content/resume.json'

/** Fills the {{places}} in index.html from src/content/page.json: search results, link previews and the page without JavaScript. */
const pageTexts = (): Plugin => ({
  name: 'page-texts',
  transformIndexHtml: {
    order: 'pre',
    handler(html) {
      const line = (t: string) => (t.startsWith('## ') ? `<h2>${t.slice(3)}</h2>` : t.startsWith('# ') ? `<h1>${t.slice(2)}</h1>` : `<p>${t}</p>`)
      const texts: Record<string, string> = {
        ...page,
        structured: JSON.stringify(page.structured),
        plain: page.plain.map((t: string | string[]) => (Array.isArray(t) ? `<ul>${t.map((l) => `<li>${l}</li>`).join('')}</ul>` : line(t))).join('\n'),
      }
      return html.replace(/\{\{(\w+)\}\}/g, (all, k) => {
        if (texts[k] === undefined) throw new Error(`index.html asks for ${all}, which is not in src/content/page.json`)
        return k === 'structured' || k === 'plain' ? texts[k] : texts[k].replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
      })
    },
  },
})

/** Writes resume.html: the same app, but search engines get the résumé's own title, address and words instead of a copy of the home page. */
const resumePage = (): Plugin => {
  const url = 'https://anshulkumar.me/resume'
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
  const list = (l: string[]) => `<ul>${l.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`
  return {
    name: 'resume-page',
    apply: 'build',
    generateBundle: { order: 'post', handler(_, bundle) {
      const home = bundle['index.html']
      if (home?.type !== 'asset') throw new Error('resume.html: there is no index.html to start from')
      let html = String(home.source)
      const put = (what: RegExp, text: string) => {
        if (!what.test(html)) throw new Error(`resume.html: index.html has no ${what}`)
        html = html.replace(what, (_, before, after) => before + text + after)
      }
      const title = esc(resume.pageTitle.replace('{name}', profile.name)), about = esc(resume.pageDescription.replace('{name}', profile.name))
      put(/(<title>)[^<]*(<\/title>)/, title)
      put(/(<link rel="canonical" href=")[^"]*(")/, url)
      put(/(property="og:url" content=")[^"]*(")/, url)
      for (const k of ['property="og:title"', 'name="twitter:title"']) put(new RegExp(`(${k}\\s+content=")[^"]*(")`), title)
      for (const k of ['name="description"', 'property="og:description"', 'name="twitter:description"']) put(new RegExp(`(${k}\\s+content=")[^"]*(")`), about)
      const graph = page.structured['@graph'].map((g) => (g['@type'] === 'ProfilePage' ? { ...g, '@id': `${url}#profilepage`, url, name: resume.pageTitle.replace('{name}', profile.name) } : g))
      put(/(<script type="application\/ld\+json">)[\s\S]*?(<\/script>)/, JSON.stringify({ ...page.structured, '@graph': graph }))
      const H = resume.headings, e = resume.education
      put(/(<noscript>\s*<main>)[\s\S]*?(<\/main>)/, [
        `<h1>${esc(profile.name)} — ${esc(profile.role)}</h1><p>${esc(resume.summary)}</p>`,
        `<h2>${H.experience}</h2>`, ...resume.experience.map((j) => `<h3>${esc(j.role)} — ${esc(j.company)} (${esc(j.duration)})</h3>${list(j.points)}`),
        `<h2>${H.projects}</h2>`, ...resume.projects.map((p) => `<h3>${esc(p.title)}</h3>${list(p.points)}`),
        `<h2>${H.skills}</h2>${list(resume.skills.map((s) => `${s.label}: ${s.list.join(', ')}`))}`,
        `<h2>${H.education}</h2><p>${esc(`${e.degree}, ${e.school} (${e.duration})`)}</p>`,
        `<h2>${H.achievements}</h2>${list(resume.achievements)}`,
        `<p><a href="/">${esc(profile.name)}</a> · <a href="${profile.socials.github}">GitHub</a> · <a href="${profile.socials.linkedin}">LinkedIn</a></p>`,
      ].join('\n'))
      this.emitFile({ type: 'asset', fileName: 'resume.html', source: html })
    } },
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), pageTexts(), resumePage()],
  build: {
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
})
