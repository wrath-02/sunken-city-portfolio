import { useRef, useState, type FormEvent } from 'react'
import { profile } from '../data/profile'

// Web3Forms access key: safe in the client, it can only SUBMIT to the form.
const ACCESS_KEY = import.meta.env.VITE_WEB3FORMS_KEY as string | undefined
const LIMITS = { name: 80, email: 120, message: 2000 }
const COOLDOWN_MS = 8000

type Status = 'idle' | 'sending' | 'sent' | 'error'

export default function MessageForm() {
  const [status, setStatus] = useState<Status>('idle')
  const [form, setForm] = useState({ name: '', email: '', message: '' })
  const [trap, setTrap] = useState('') // honeypot: only bots fill this in
  const lastSent = useRef(0)
  const edit = (patch: Partial<typeof form>) => { setForm({ ...form, ...patch }); if (status !== 'sending') setStatus('idle') }

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (status === 'sending' || !form.name.trim() || !form.message.trim()) return
    if (trap) return setStatus('sent')
    if (Date.now() - lastSent.current < COOLDOWN_MS) return
    if (!ACCESS_KEY) {
      console.error('VITE_WEB3FORMS_KEY is not set, so the contact form cannot send.')
      return setStatus('error')
    }
    lastSent.current = Date.now()
    setStatus('sending')
    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: ACCESS_KEY, subject: 'Portfolio: new message from the beacon', from_name: 'Portfolio',
          name: form.name.trim(), email: form.email.trim(), message: form.message.trim(), botcheck: '',
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) throw new Error('rejected')
      setStatus('sent')
      setForm({ name: '', email: '', message: '' })
    } catch {
      setStatus('error')
    }
  }
  return (
    <form onSubmit={send}>
      <label>Name<input required maxLength={LIMITS.name} autoComplete="name" value={form.name} onChange={(e) => edit({ name: e.target.value })} /></label>
      <label>Email<input required type="email" maxLength={LIMITS.email} autoComplete="email" value={form.email} onChange={(e) => edit({ email: e.target.value })} /></label>
      <label>Message<textarea required rows={4} maxLength={LIMITS.message} value={form.message} onChange={(e) => edit({ message: e.target.value })} /></label>
      <input className="trap" name="company" tabIndex={-1} autoComplete="off" aria-hidden value={trap} onChange={(e) => setTrap(e.target.value)} />
      <button className="key yellow big" disabled={status === 'sending'}>{status === 'sending' ? 'Sending…' : 'Send message'}</button>
      <p role="status" className={status}>
        {status === 'sent' && 'Message sent. Thanks, I’ll reply by email.'}
        {status === 'error' && <>That did not send. Please email me at <a href={`mailto:${profile.socials.email}`}>{profile.socials.email}</a>.</>}
      </p>
    </form>
  )
}
