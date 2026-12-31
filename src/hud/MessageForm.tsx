import { useState, type FormEvent } from 'react'
import { ui } from '../content'
import { profile } from '../data/profile'

// Web3Forms access key: safe in the client, it can only SUBMIT to the form.
const ACCESS_KEY = import.meta.env.VITE_WEB3FORMS_KEY as string | undefined
const LIMITS = { name: 80, email: 120, message: 2000 }
/** kept while the panel is shut, so a look at the logbook does not cost anybody their message */
let draft = { name: '', email: '', message: '' }

const T = ui.contact, [before, after] = T.failed.split('{email}')
type Status = 'idle' | 'sending' | 'sent' | 'error'

export default function MessageForm() {
  const [status, setStatus] = useState<Status>('idle')
  const [form, setForm] = useState(draft)
  const [trap, setTrap] = useState('') // honeypot: only bots fill this in
  const edit = (patch: Partial<typeof form>) => { setForm((draft = { ...form, ...patch })); if (status !== 'sending') setStatus('idle') }

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (status === 'sending' || !form.name.trim() || !form.message.trim()) return
    if (trap) return setStatus('sent')
    if (!ACCESS_KEY) {
      console.error('VITE_WEB3FORMS_KEY is not set, so the contact form cannot send.')
      return setStatus('error')
    }
    setStatus('sending')
    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: ACCESS_KEY, subject: T.mailSubject, from_name: T.mailFrom,
          name: form.name.trim(), email: form.email.trim(), message: form.message.trim(), botcheck: '',
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error('rejected')
      setStatus('sent')
      setForm((draft = { name: '', email: '', message: '' }))
    } catch {
      setStatus('error')
    }
  }
  return (
    <form onSubmit={send}>
      <label>{T.name}<input required maxLength={LIMITS.name} autoComplete="name" value={form.name} onChange={(e) => edit({ name: e.target.value })} /></label>
      <label>{T.email}<input required type="email" maxLength={LIMITS.email} autoComplete="email" value={form.email} onChange={(e) => edit({ email: e.target.value })} /></label>
      <label>{T.message}<textarea required rows={4} maxLength={LIMITS.message} value={form.message} onChange={(e) => edit({ message: e.target.value })} /></label>
      <input className="trap" name="company" tabIndex={-1} autoComplete="off" aria-hidden value={trap} onChange={(e) => setTrap(e.target.value)} />
      <button className="key yellow big" disabled={status === 'sending'}>{status === 'sending' ? T.sending : T.send}</button>
      <p role="status" className={status}>
        {status === 'sent' && T.sent}
        {status === 'error' && <>{before}<a href={`mailto:${profile.socials.email}`}>{profile.socials.email}</a>{after}</>}
      </p>
    </form>
  )
}
