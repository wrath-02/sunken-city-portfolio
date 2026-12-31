import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import page from './src/content/page.json'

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

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), pageTexts()],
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
