import React, { useEffect, useRef, useState } from 'react'
import { Plus, Download, Upload, Copy, EyeOff, Trash2, Eraser } from 'lucide-react'
import * as M from '../lib/money'
import { go, useRoute } from '../lib/router'
import { pushSupported, pushOn, pushStatus, enablePush, disablePush, testPush, isIOS, isStandalone } from '../lib/push'
import { store, saveFile, signOut, notifyAll } from '../lib/store'
import { getTheme, setTheme, type Theme } from '../lib/theme'
import { today, fmtDay, TZ } from '../lib/date'
import { lang, setLang, tr } from '../lib/i18n'
import { hapticsSupported, hapticsOn, setHaptics } from '../lib/haptics'
import { useLastBackup, backupNow } from '../lib/backup'
import { PageHead, SaveBadge } from '../ui/Shell'
import { Accordion, Segmented, Chips, Sheet, Button, Field, toast, ask, copyOrShow, cx } from '../ui/kit'
import { CatIc, CAT_ICONS, IconArt } from '../ui/icons'
import { TimeField } from '../ui/DateInput'
import { SwitchRow } from './Budget'
import { AccountPick } from '../ui/TxSheet'

const linkBase = () => (store.mode === 'web' ? location.origin + '/' : 'https://claude.ai/artifact/Hx9qR3uSi4rppmbHCroATj')

export default function Settings() {
  const st = M.settings()
  const [name, setName] = useState(st.name)
  const [theme, setT] = useState<Theme>(getTheme())
  const c = M.counts()
  const open = useRoute().q.open
  const [hap, setHap] = useState(hapticsOn())
  return (
    <main className="main">
      <PageHead title={tr('Settings')} />
      <div className="stack narrow">
        <SaveBadge />
        <Accordion title={tr('You and the look')} defaultOpen={!open}>
          <Field label={tr('Your name')} htmlFor="s-name"><input id="s-name" className="input" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() !== st.name && M.setSettings({ name: name.trim() })} /></Field>
          <Field label={tr('Language')}><Segmented label={tr('Language')} value={lang()} onChange={(v) => { setLang(v); M.setSettings({ lang: v }) }} options={[{ value: 'id', label: 'Indonesia' }, { value: 'en', label: 'English' }]} /></Field>
          <Field label={tr('Appearance')}><Segmented label={tr('Appearance')} value={theme} onChange={(v) => { setT(v); setTheme(v) }} options={[{ value: 'system', label: tr('System') }, { value: 'light', label: tr('Light') }, { value: 'dark', label: tr('Dark') }]} /></Field>
          <AccountPick label={tr('Daily allowance from')} value={st.allowanceAcc || M.allowance()?.acc.id || ''} onChange={(v) => M.setSettings({ allowanceAcc: v })} allowCredit={false} />
          <p className="small muted">{tr('Home shows this account\'s balance and splits it over the days left in the month.')}</p>
          {hapticsSupported && <SwitchRow label={tr('Vibrate on tap')} sub={tr('A light tick when you press a button')} on={hap} set={(v) => { setHaptics(v); setHap(v); notifyAll() }} />}
        </Accordion>

        <Accordion title={tr('Categories')} defaultOpen={open === 'cats'}><Categories /></Accordion>

        {store.mode === 'web' && <Accordion title={tr('Evening reminder')} defaultOpen={open === 'remind'}><Reminder /></Accordion>}

        {store.mode === 'web' && <Accordion title={tr('Daily backup')} defaultOpen={open === 'backup'}><Backup /></Accordion>}

        <Accordion title={tr('Quick links')}>
          <p className="small muted">{tr('Save these as iPhone Shortcuts or Home Screen bookmarks. Each opens straight into a form.')}</p>
          {[['expense', tr('New expense')], ['income', tr('New income')], ['transfer', tr('New transfer')], ['history', tr('History')], ['budget', tr('Budget')], ['stats', tr('Stats')]].map(([k, l]) => (
            <div key={k} className="nrow"><div className="grow"><div className="nrow-title">{l}</div><div className="xs muted break">{linkBase()}#{k}</div></div><Button size="sm" icon={<Copy size={15} />} onClick={() => copyOrShow(`${linkBase()}#${k}`, tr('Copy link'), tr('Link copied'))}>{tr('Copy')}</Button></div>
          ))}
        </Accordion>

        <Accordion title={tr('Import and export')}><DataTools /></Accordion>

        {store.mode === 'web' && (
          <Accordion title={tr('Account')}>
            <p className="small muted">{tr('Signed in as {0}.', store.email)}</p>
            <Button onClick={async () => { if (await ask({ title: tr('Sign out?'), body: tr('This clears the copy on this device. Your data stays in your account.'), confirm: tr('Sign out') }) === 'confirm') { if (pushOn()) await disablePush().catch(() => {}); signOut() } }}>{tr('Sign out')}</Button>
          </Accordion>
        )}

        <Accordion title={tr('Reset')}>
          <p className="small muted tnum">{tr('{0} accounts · {1} transactions · {2} budgets · {3} recurring · {4} debts. {5}', c.accounts, c.tx, c.budgets, c.recur, c.debts, store.mode === 'cloud' || store.mode === 'web' ? tr('Synced across your devices.') : tr('Saved in this browser only.'))}</p>
          <div className="resetopt">
            <b>{tr('Delete amounts only')}</b>
            <p className="small muted">{tr('Transactions, debts and balances go back to zero. Accounts, categories, budgets, recurring items and settings stay.')}</p>
            <Button icon={<Eraser size={17} />} disabled={!c.tx && !c.debts} onClick={async () => {
              if (await ask({ title: tr('Delete all amounts?'), body: tr('{0} transactions and {1} debts go, and every balance becomes Rp0. Your accounts, categories, budgets and recurring items stay.', c.tx, c.debts), confirm: tr('Delete amounts'), danger: true }) !== 'confirm') return
              const back = M.resetAmounts(); go('home'); toast(tr('Amounts deleted'), { label: tr('Undo'), run: back })
            }}>{tr('Delete amounts only')}</Button>
          </div>
          <div className="resetopt">
            <b>{tr('Delete everything')}</b>
            <p className="small muted">{tr('Accounts, categories, budgets and recurring items go too. You start from an empty app.')}</p>
            <Button variant="danger" icon={<Trash2 size={16} />} onClick={async () => {
              if (await ask({ title: tr('Delete everything?'), body: tr('Accounts, transactions, categories, budgets, recurring items and debts. This cannot be undone here.'), confirm: tr('Delete everything'), danger: true, typeToConfirm: 'DELETE' }) !== 'confirm') return
              M.resetAll(); toast(tr('Everything deleted')); go('home')
            }}>{tr('Delete everything')}</Button>
          </div>
        </Accordion>
      </div>
    </main>
  )
}

function Reminder() {
  const st = M.settings()
  const [on, setOn] = useState(pushOn())
  const [busy, setBusy] = useState(false)
  useEffect(() => { pushStatus().then(setOn) }, [])
  if (!pushSupported()) return <p className="small muted">{isIOS() && !isStandalone() ? tr('On iPhone, open Money from your Home Screen first: tap Share, then Add to Home Screen. Then come back here.') : tr('This browser can\'t show notifications.')}</p>
  const flip = async (v: boolean) => {
    if (busy) return
    setBusy(true)
    try {
      if (v) { await enablePush(); if (!M.settings().remindTime) M.setSettings({ remindTime: '21:00' }); toast(tr('Reminder is on for this device')) } else { await disablePush(); toast(tr('Reminder is off for this device')) }
      setOn(v)
    } catch (e: any) { toast(e?.message || tr('That didn\'t work'), undefined, 'error') } finally { setBusy(false) }
  }
  const test = async () => {
    setBusy(true)
    try { const n = await testPush(); toast(n ? tr('Sent. It should show up in a moment.') : tr('No device is signed up yet'), undefined, n ? undefined : 'error') } catch (e: any) { toast(e?.message || tr('Could not send it'), undefined, 'error') } finally { setBusy(false) }
  }
  return (
    <>
      <SwitchRow label={tr('Remind me on this device')} sub={tr('Once a day. Tap it to open your categories.')} on={on} set={flip} />
      {on && <>
        <TimeField label={tr('Time')} value={st.remindTime} onChange={(v) => M.setSettings({ remindTime: v || '21:00' })} />
        <Button onClick={test} disabled={busy}>{tr('Send a test')}</Button>
      </>}
    </>
  )
}

function Backup() {
  const st = M.settings()
  const [row, setRow] = useLastBackup()
  const [busy, setBusy] = useState(false)
  const on = st.backup !== false
  const when = row ? new Date(row.ran_at) : null
  const day = when ? new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(when) : ''
  const time = when ? new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(when).replace(':', '.') : ''
  const run = async () => {
    setBusy(true)
    try { const r = await backupNow(); setRow(r); toast(r.via === 'email' ? tr('Backup sent to your email') : tr('Backup saved to your Google Drive')) } catch (e: any) { toast(e?.message || tr('The backup did not go through.'), undefined, 'error') } finally { setBusy(false) }
  }
  return (
    <>
      <SwitchRow label={tr('Back up every day')} sub={tr('Just after midnight, to {0}', row?.sent_to || store.email)} on={on} set={(v) => M.setSettings({ backup: v })} />
      <p className={cx('small', row && !row.ok ? 'field-error' : 'muted')}>{!row ? tr('No backup has run yet.') : row.ok ? tr('Last backup: {0}, {1}. {2}', fmtDay(day), time, row.via === 'email' ? tr('Sent by email.') : tr('Saved in Google Drive, folder Daily Review, Money backup.')) : tr('The backup on {0} did not go through: {1}', fmtDay(day), row.error || '')}</p>
      <Button onClick={run} disabled={busy}>{busy ? tr('Backing up…') : tr('Back up now')}</Button>
      <p className="small muted">{tr('Each backup has a file to read (CSV) and a file to restore (JSON). Restore one under Import and export.')}</p>
    </>
  )
}

function DataTools() {
  const ref = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<ReturnType<typeof M.readImport> | null>(null)
  const [acc, setAcc] = useState(M.accounts()[0]?.id || '')
  const [raw, setRaw] = useState('')
  const exp = async () => {
    const res = await saveFile(`Vandenizar Money ${today()}.csv`, M.toCsv())
    toast(res === 'saved' ? tr('CSV saved') : res === 'declined' ? tr('Download cancelled') : tr('Couldn\'t save the file here. Open the page inside Claude.'), undefined, res === 'failed' ? 'error' : undefined)
  }
  const expAll = async () => {
    const res = await saveFile(`Vandenizar Money ${today()}.json`, M.toBackup(), 'application/json')
    if (res !== 'declined') toast(res === 'saved' ? tr('Backup file saved') : tr('Could not save the file here'), undefined, res === 'failed' ? 'error' : undefined)
  }
  const pick = async (f?: File | null) => {
    if (!f) return
    const text = await f.text()
    if (/^\s*\{/.test(text)) {
      const b = M.readBackup(text)
      if (!b) { toast(tr('This is not a Money backup file'), undefined, 'error'); return }
      if (await ask({ title: tr('Restore this backup?'), body: tr('{0} accounts and {1} transactions. Missing items come back and changed ones return to how they were. Anything newer stays.', b.accounts, b.tx), confirm: tr('Restore') }) !== 'confirm') return
      b.apply(); toast(tr('Restored {0} items', b.count)); return
    }
    setRaw(text); setPreview(M.readImport(text, acc))
  }
  return (
    <>
      <div className="row gap8 wrap">
        <Button icon={<Download size={16} />} onClick={exp} disabled={!M.txs().length}>{tr('Export CSV')}</Button>
        <Button icon={<Download size={16} />} onClick={expAll}>{tr('Full backup file')}</Button>
        <Button icon={<Upload size={16} />} onClick={() => ref.current?.click()}>{tr('Import or restore')}</Button>
        <input ref={ref} id="csv-in" type="file" accept=".csv,.json,text/csv,text/plain,application/json" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      <p className="small muted">{tr('Import reads a backup file, this app\'s CSV, or any sheet with Date and Amount columns. Category, Account, Type and Note are used when present.')}</p>
      {preview && (
        <Sheet open onClose={() => setPreview(null)} title={tr('Import')} footer={<Button variant="primary" size="lg" block disabled={!preview.items.length} onClick={() => { M.importTxs(preview.items); toast(tr('Imported {0} transactions', preview.items.length)); setPreview(null) }}>{tr('Import {0}', preview.items.length)}</Button>}>
          {preview.error ? <p className="field-error">{preview.error}</p> : <p className="tnum">{tr('{0} transactions ready{1}.', preview.items.length, preview.skipped ? tr(', {0} rows skipped (no date, no amount, or a debt row)', preview.skipped) : '')}</p>}
          <AccountPick label={tr('Account for rows without one')} value={acc} onChange={(v) => { setAcc(v); setPreview(M.readImport(raw, v)) }} />
          {preview.items.slice(0, 5).map((x) => <div key={x.id} className="row between small tnum"><span>{x.date} · {x.type} · {x.catId ? M.catShort(x.catId) : M.accName(x.toAccountId)}</span><b>{M.rp(x.amount, { show: true })}</b></div>)}
        </Sheet>
      )}
    </>
  )
}

function Categories() {
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const [edit, setEdit] = useState<Partial<M.Cat> | null>(null)
  const tops = M.catsOf(kind)
  return (
    <>
      <Segmented label={tr('Kind')} value={kind} onChange={setKind} options={[{ value: 'expense', label: tr('Spending') }, { value: 'income', label: tr('Income') }]} />
      <div className="list">
        {tops.map((c) => {
          const subs = M.catsOf(kind, c.id)
          return (
            <button key={c.id} className="li" onClick={() => setEdit(c)}>
              <CatIc id={c.id} /><span className="li-main"><span className="li-title">{M.catName(c)}</span>{subs.length > 0 && <span className="li-sub">{subs.map((s) => M.catName(s)).join(', ')}</span>}</span>
            </button>
          )
        })}
      </div>
      <Button icon={<Plus size={16} />} onClick={() => setEdit({ kind, parentId: '', tone: 'cyan', icon: 'tag', name: '' })}>{tr('New category')}</Button>
      {edit && <CatSheet c={edit} onClose={() => setEdit(null)} />}
    </>
  )
}

function CatSheet({ c, onClose }: { c: Partial<M.Cat>; onClose: () => void }) {
  const name0 = c.id ? M.catName(c as M.Cat) : c.name || ''
  const [name, setName] = useState(name0)
  const [icon, setIcon] = useState(c.icon || 'tag')
  const [tn, setTn] = useState(M.tone(c.tone))
  const [newSub, setNewSub] = useState('')
  const subs = c.id ? M.catsOf(c.kind!, c.id) : []
  const save = () => {
    if (!name.trim()) return toast(tr('Give it a name'), undefined, 'error')
    const rec = M.saveCat({ ...(c as any), name: name.trim() === name0 && c.name ? c.name : name.trim(), icon, tone: tn })
    for (const s of subs) if (s.icon !== icon || s.tone !== tn) M.saveCat({ ...s, icon, tone: tn })
    toast(tr('Saved')); onClose(); return rec
  }
  const addSub = () => {
    const n = newSub.trim(); if (!n || !c.id) return
    M.saveCat({ kind: c.kind!, parentId: c.id, name: n, icon, tone: tn, order: (c.order || 0) + subs.length + 1 })
    setNewSub('')
  }
  return (
    <Sheet open onClose={onClose} title={c.id ? tr('Edit category') : tr('New category')} footer={<Button variant="primary" size="lg" block onClick={save}>{tr('Save')}</Button>}>
      <Field label={tr('Name')} htmlFor="c-name"><input id="c-name" className="input" value={name} onChange={(e) => setName(e.target.value)} data-autofocus={!c.id || undefined} /></Field>
      <Field label={tr('Icon')}>
        <div className="iconpick">{Object.keys(CAT_ICONS).map((k) => <button key={k} type="button" className={cx('ipick', icon === k && 'on')} aria-label={k} aria-pressed={icon === k} onClick={() => setIcon(k)}><IconArt icon={k} size={24} /></button>)}</div>
      </Field>
      <Field label={tr('Color')} hint={tr('Used for this category in Stats')}><div className="row gap8 wrap">{M.TONES.map((t) => <button key={t} type="button" className={cx('swatch', 'bg-' + t, tn === t && 'on')} aria-label={t} onClick={() => setTn(t)} />)}</div></Field>
      {c.id && <>
        <Field label={tr('Sub-categories')}>
          <div className="chips">
            {subs.map((s) => <button key={s.id} type="button" className="chip chip-x" onClick={async () => { if (await ask({ title: tr('Hide {0}?', M.catName(s)), body: tr('Old transactions keep the name. It just stops showing in the picker.'), confirm: tr('Hide') }) === 'confirm') M.hideCat(s.id) }}>{M.catName(s)} <EyeOff size={13} /></button>)}
          </div>
          <div className="row gap8 mt4"><input className="input" placeholder={tr('Add a sub-category')} value={newSub} onChange={(e) => setNewSub(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addSub()} aria-label={tr('New sub-category')} /><Button onClick={addSub}>{tr('Add')}</Button></div>
        </Field>
        <Button variant="ghost" icon={<EyeOff size={16} />} onClick={async () => { if (await ask({ title: tr('Hide {0}?', M.catName(c as M.Cat)), body: tr('Old transactions keep it. It stops showing when you log new ones.'), confirm: tr('Hide') }) === 'confirm') { M.hideCat(c.id!); onClose() } }}>{tr('Hide category')}</Button>
      </>}
    </Sheet>
  )
}
