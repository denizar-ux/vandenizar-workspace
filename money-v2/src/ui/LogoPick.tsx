import React, { useRef, useState } from 'react'
import { Upload, Type as Letter } from 'lucide-react'
import { LOGOS, guessLogo, pictureToLogo } from '../lib/logos'
import { tr } from '../lib/i18n'
import { Hap } from '../lib/haptics'
import type { Account } from '../lib/money'
import { Field, toast, cx } from './kit'
import { AccIc } from './icons'

/** Logo of an account: found by its name, picked from the list, or your own picture. */
export function LogoPick({ a, value, onChange }: { a: Partial<Account>; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const own = value.startsWith('data:')
  const now = own ? 'own' : value || guessLogo(a.name) || 'none'
  const set = (v: string) => { onChange(v); setOpen(false) }
  const upload = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try { const d = await pictureToLogo(f); if (!d) throw 0; set(d) } catch { toast(tr('This picture could not be read. Try a PNG or JPG.'), undefined, 'error') } finally { setBusy(false) }
  }
  const label = own ? tr('Your picture') : now === 'none' ? tr('No logo') : LOGOS.find((l) => l.key === now)?.label || ''
  return (
    <Field label={tr('Logo')}>
      <button type="button" className="catline" aria-expanded={open} aria-label={tr('Change logo')} onClick={() => setOpen(!open)}><AccIc a={{ ...a, logo: value }} /><span className="grow">{label}</span><span className="linkbtn">{open ? tr('Close') : tr('Change')}</span><Hap /></button>
      <input ref={file} id="logo-in" type="file" accept="image/*" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
      {open && (
        <div className="reveal">
          <div className="logogrid" role="group" aria-label={tr('Logo')}>
            <button type="button" className={cx('logo-b', own && 'on')} disabled={busy} onClick={() => file.current?.click()}><span className="ic ic-acc ic-blue"><Upload size={19} /></span><span>{busy ? tr('Reading…') : tr('Upload')}</span></button>
            <button type="button" className={cx('logo-b', now === 'none' && 'on')} aria-pressed={now === 'none'} onClick={() => set('none')}><span className="ic ic-acc ic-blue"><Letter size={19} /></span><span>{tr('No logo')}</span><Hap /></button>
            {LOGOS.map((l) => <button key={l.key} type="button" className={cx('logo-b', now === l.key && 'on')} aria-pressed={now === l.key} onClick={() => set(l.key)}><AccIc a={{ logo: l.key }} /><span>{l.label}</span><Hap /></button>)}
          </div>
          <p className="xs muted">{tr('Logos belong to their owners. Files:')} <a href="/logos/NOTICE.txt" target="_blank" rel="noopener noreferrer">idn-finlogos, CC BY-NC 4.0</a></p>
        </div>
      )}
    </Field>
  )
}
