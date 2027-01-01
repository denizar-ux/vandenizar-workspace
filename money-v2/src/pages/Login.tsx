import React, { useState } from 'react'
import { sb } from '../lib/supabase'
import { Button, Field } from '../ui/kit'
import { notifyAll } from '../lib/store'
import { lang, setLang, tr } from '../lib/i18n'

export default function Login() {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !pw) { setErr(tr('Enter your email and password.')); return }
    setBusy(true); setErr('')
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pw })
    setBusy(false)
    if (error) setErr(error.message === 'Invalid login credentials' ? tr('Wrong email or password.') : navigator.onLine === false ? tr('You\'re offline. Connect to sign in the first time.') : error.message)
  }
  return (
    <main className="main login">
      <header className="bk-head">
        <div className="topbar"><span className="brand">luberra</span></div>
        <div className="bk-title"><h1>{tr('Sign in')}</h1></div>
      </header>
      <div className="stack">
        <p className="tagline">Abundance, without limits.</p>
        <p className="muted">{tr('Sign in with your account. Your data syncs between your iPhone and Mac.')}</p>
        <form className="stack" onSubmit={submit} noValidate>
          <Field label={tr('Email')} htmlFor="l-email"><input id="l-email" className="input" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label={tr('Password')} htmlFor="l-pw" error={err || undefined}><input id="l-pw" className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <Button type="submit" variant="primary" size="lg" block disabled={busy}>{busy ? tr('Signing in…') : tr('Sign in')}</Button>
        </form>
        <button type="button" className="linkbtn" onClick={() => { setLang(lang() === 'id' ? 'en' : 'id'); notifyAll() }}>{lang() === 'id' ? 'English' : 'Bahasa Indonesia'}</button>
      </div>
    </main>
  )
}
