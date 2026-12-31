import React, { useEffect, useRef, useState } from 'react'
import { Trash2, X, Repeat, ChevronDown, Delete } from 'lucide-react'
import * as M from '../lib/money'
import { today, addDays, nowTime, fmtDay } from '../lib/date'
import { pref, setPref } from '../lib/prefs'
import { get } from '../lib/store'
import { Sheet, Button, Segmented, Field, toast, ask, cx } from './kit'
import { DateField, TimeField } from './DateInput'
import { CatIc, CatArt, AccIc } from './icons'
import { Glyph } from './glyphs'
import { go } from '../lib/router'

// ---------- tiny open/close bus ----------
type Opts = { type?: 'expense' | 'income' | 'transfer'; tx?: M.Tx; date?: string; catId?: string; accountId?: string; toAccountId?: string; amount?: number; note?: string; due?: { r: M.Recur; date: string } }
let state: Opts | null = null
const ls = new Set<() => void>()
export function openTx(o: Opts = {}) { state = { ...o }; ls.forEach((l) => l()) }
function useOpen() { const [, f] = useState(0); useEffect(() => { const l = () => f((n) => n + 1); ls.add(l); return () => { ls.delete(l) } }, []); return state }
const close = () => { state = null; ls.forEach((l) => l()) }

export function TxHost() {
  const o = useOpen()
  if (!o) return null
  const key = (o.tx?.id || 'new') + (o.due ? o.due.r.id + o.due.date : '') + (o.type || '')
  return <TxSheet key={key} o={o} />
}

const dots = new Intl.NumberFormat('id-ID')
/** Digits only get thousands dots as you type (25000 → 25.000). Shorthand like 25rb or 1,5jt is left as typed. */
export const fmtAmt = (v: string) => (/^[\d.]+$/.test(v) ? dots.format(+v.replace(/\D/g, '') || 0) : v)
const onAmt = (v: string, set: (v: string) => void) => set(/^[\d.\s]*$/.test(v) ? v.replace(/\D/g, '').replace(/^0+(?=\d)/, '') : v)

/** Phones and tablets type amounts on the built-in keypad, so the system keyboard never covers the form. */
const touch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && window.innerWidth < 960

export const AmountInput = ({ value, onChange, id = 'amount', autoFocus, pad, onFocus, onEnter }: { value: string; onChange: (v: string) => void; id?: string; autoFocus?: boolean; pad?: boolean; onFocus?: () => void; onEnter?: () => void }) => {
  const n = M.parseAmount(value)
  const shorthand = /[a-z]/i.test(value)
  return (
    <div className="amt">
      <span className="amt-rp" aria-hidden>Rp</span>
      <input id={id} className="amt-input tnum" inputMode={pad ? 'none' : 'numeric'} readOnly={pad} enterKeyHint="done" autoComplete="off" placeholder="0" value={fmtAmt(value)} onFocus={onFocus} onClick={onFocus} onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter() } }} onChange={(e) => onAmt(e.target.value, onChange)} data-autofocus={autoFocus || undefined} aria-label="Amount in rupiah" />
      {shorthand && n > 0 && <span className="amt-hint tnum">{M.rp(n, { show: true })}</span>}
    </div>
  )
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del']
function Keypad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const press = (k: string) => {
    const d = value.replace(/\D/g, '')
    onChange((k === 'del' ? d.slice(0, -1) : d + k).replace(/^0+/, '').slice(0, 12))
  }
  return (
    <div className="keypad" role="group" aria-label="Number keys">
      {KEYS.map((k) => <button key={k} type="button" aria-label={k === 'del' ? 'Delete last digit' : k} onClick={() => press(k)}>{k === 'del' ? <Delete size={26} /> : k}</button>)}
    </div>
  )
}

export function AccountPick({ value, onChange, exclude, label = 'Account', allowCredit = true }: { value: string; onChange: (v: string) => void; exclude?: string; label?: string; allowCredit?: boolean }) {
  const bal = M.balances()
  const list = M.accounts().filter((a) => a.id !== exclude && (allowCredit || a.type !== 'credit'))
  // Bring the picked account into view; it can sit past the edge when there are many.
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = row.current, on = el?.querySelector<HTMLElement>('.on')
    if (el && on) el.scrollLeft = Math.max(0, on.offsetLeft - el.offsetLeft - 20)
  }, [value])
  return (
    <Field label={label}>
      <div className="chips chips-scroll" role="group" aria-label={label} ref={row}>
        {list.map((a) => (
          <button key={a.id} type="button" className={cx('acc-chip', value === a.id && 'on')} aria-pressed={value === a.id} onClick={() => onChange(a.id)}>
            <AccIc a={a} size={15} /><span className="col"><b>{a.name}</b><span className="tnum">{M.rpc(bal[a.id] || 0)}</span></span>
          </button>
        ))}
      </div>
    </Field>
  )
}

export function CatPick({ kind, value, onChange }: { kind: 'expense' | 'income'; value: string; onChange: (v: string) => void }) {
  const tops = M.catsOf(kind)
  const top = M.topCatId(value)
  const subs = top ? M.catsOf(kind, top) : []
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="catgrid" role="group" aria-label="Category">
        {tops.map((c) => (
          <button key={c.id} type="button" className={cx('cat-tile', top === c.id && 'on')} aria-pressed={top === c.id} onClick={() => onChange(c.id)}>
            <CatIc id={c.id} /><span>{c.name}</span>
          </button>
        ))}
      </div>
      {subs.length > 0 && (
        <div className="chips chips-scroll" role="group" aria-label="Sub-category">
          <button type="button" className={cx('chip', value === top && 'on')} onClick={() => onChange(top)}>Any</button>
          {subs.map((s) => <button key={s.id} type="button" className={cx('chip', value === s.id && 'on')} onClick={() => onChange(s.id)}>{s.name}</button>)}
        </div>
      )}
    </div>
  )
}

export function TagEdit({ tags, onChange }: { tags: string[]; onChange: (t: string[]) => void }) {
  const [v, setV] = useState('')
  const known = M.allTags().filter((t) => !tags.some((x) => x.toLowerCase() === t.key)).slice(0, 6)
  const add = (s: string) => { const n = M.normTag(s); if (n && !tags.some((t) => t.toLowerCase() === n.toLowerCase())) onChange([...tags, n]); setV('') }
  return (
    <Field label="Tags" hint="For trips or events, like Bali trip or Lebaran" htmlFor="tag-in">
      <div className="chips">
        {tags.map((t) => <button key={t} type="button" className="chip on chip-x" onClick={() => onChange(tags.filter((x) => x !== t))} aria-label={`Remove tag ${t}`}>#{t} <X size={14} /></button>)}
        <input id="tag-in" className="input tag-in" placeholder="Add tag" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(v) } }} onBlur={() => v && add(v)} />
      </div>
      {known.length > 0 && <div className="chips mt4">{known.map((t) => <button key={t.key} type="button" className="chip chip-sm" onClick={() => add(t.name)}>#{t.name}</button>)}</div>}
    </Field>
  )
}

function TxSheet({ o }: { o: Opts }) {
  const e = o.tx
  const editKind = e && (e.type === 'adjust' || e.type === 'debt') ? e.type : null
  const r = o.due?.r
  const [type, setType] = useState<'expense' | 'income' | 'transfer'>((e && e.type !== 'adjust' && e.type !== 'debt' ? e.type : r?.type) || o.type || 'expense')
  // Expenses start on the daily-spending account (Daily Life); other types start on the last one used.
  const live = M.accounts()
  const has = (id?: string) => (id && live.some((a) => a.id === id) ? id : '')
  const dailyAcc = M.allowance()?.acc.id
  const firstAcc = (type === 'expense' && has(dailyAcc)) || has(pref<string>('lastAcc', '')) || has(dailyAcc) || live[0]?.id || ''
  const byCat = pref<Record<string, string>>('accByCat', {})
  const catAcc = o.catId ? has(byCat[M.topCatId(o.catId)]) : ''
  const [accTouched, setAccTouched] = useState(!!(e || r || o.accountId))
  const [amt, setAmt] = useState(e ? String(Math.abs(e.amount)) : r ? String(r.amount) : o.amount ? String(o.amount) : '')
  const [catId, setCat] = useState(e?.catId || r?.catId || o.catId || '')
  const [acc, setAcc] = useState(e?.accountId || r?.accountId || o.accountId || catAcc || firstAcc)
  const [to, setTo] = useState(e?.toAccountId || r?.toAccountId || o.toAccountId || '')
  const [fee, setFee] = useState<number>(e?.fee ?? r?.fee ?? pref<number>('lastFee', 0))
  const [feeOther, setFeeOther] = useState('')
  const [date, setDate] = useState(e?.date || o.due?.date || o.date || today())
  const [time, setTime] = useState(e ? e.time || '' : nowTime())
  const [note, setNote] = useState(e?.note || (r ? r.name : o.note || ''))
  const [tags, setTags] = useState<string[]>(e ? M.txTags(e) : M.settings().activeTag ? [M.settings().activeTag] : [])
  const [repeat, setRepeat] = useState<'' | M.Freq>('')
  const [more, setMore] = useState(!!e)
  const [picking, setPicking] = useState(!(e?.catId || r?.catId || o.catId))
  const pad = touch()
  const [keys, setKeys] = useState(pad && !e)
  const [sign, setSign] = useState(e && e.type === 'adjust' && e.amount < 0 ? -1 : 1)

  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    setCat((c) => { const keep = c && M.cat(c)?.kind === type ? c : ''; setPicking(!keep); return keep })
  }, [type])
  // Picking a category moves "Paid from" to the account last used for it, until you pick one yourself.
  const pickCat = (c: string) => {
    setCat(c)
    const remembered = has(byCat[M.topCatId(c)])
    if (!accTouched && remembered) setAcc(remembered)
  }
  const pickAcc = (v: string) => { setAcc(v); setAccTouched(true) }
  const n = M.parseAmount(amt)
  const feeV = feeOther ? M.parseAmount(feeOther) : fee
  const noAcc = !live.length
  const err = !n ? 'Enter an amount' : !acc ? 'Pick an account' : type === 'transfer' && !editKind && !to ? 'Pick where the money goes' : type === 'transfer' && !editKind && to === acc ? 'Pick two different accounts' : !editKind && type !== 'transfer' && !catId ? 'Pick a category' : ''

  const save = () => {
    if (err) { toast(err, undefined, 'error'); return }
    if (editKind) {
      M.saveTx({ ...e!, amount: editKind === 'adjust' ? sign * n : n, accountId: acc, date, time, note })
      toast('Saved'); close(); return
    }
    const base: Partial<M.Tx> = { ...(e || {}), type, amount: n, accountId: acc, date, time, note: note.trim(), tags }
    if (type === 'transfer') { base.toAccountId = to; base.fee = feeV; delete base.catId } else { base.catId = catId; delete base.toAccountId; delete base.fee }
    if (r && o.due) {
      M.logRecur(r, o.due.date, n)
      const x = get<M.Tx>('mTx', M.recurTxId(r, o.due.date))!
      M.saveTx({ ...x, ...base, id: x.id, recurId: r.id })
      toast(`${r.name || 'Payment'} logged`); close(); return
    }
    const x = M.saveTx(base)
    setPref('lastAcc', acc); if (type === 'transfer') setPref('lastFee', feeV)
    if (type !== 'transfer' && catId) setPref('accByCat', { ...byCat, [M.topCatId(catId)]: acc })
    if (repeat && !e) {
      M.saveRecur({ name: note.trim() || (type === 'transfer' ? 'Transfer' : M.catShort(catId)), type, amount: n, fee: type === 'transfer' ? feeV : undefined, catId: type === 'transfer' ? undefined : catId, accountId: acc, toAccountId: type === 'transfer' ? to : undefined, freq: repeat, every: 1, start: date, done: date, auto: true, sub: M.topCatId(catId) === 'subscriptions' })
    }
    toast(e ? 'Saved' : type === 'expense' ? `Spent ${M.rp(n, { show: true })}` : type === 'income' ? `Added ${M.rp(n, { show: true })}` : 'Transfer saved', e ? undefined : { label: 'Undo', run: () => M.deleteTx(x.id) })
    close()
  }
  const del = async () => {
    if (!e) return
    if (await ask({ title: 'Delete this transaction?', body: `${M.rp(e.amount, { show: true })} on ${fmtDay(e.date)}. Balances update right away.`, confirm: 'Delete', danger: true }) !== 'confirm') return
    M.deleteTx(e.id)
    toast('Deleted', { label: 'Undo', run: () => M.saveTx(e) })
    close()
  }
  const title = editKind === 'adjust' ? 'Balance adjustment' : editKind === 'debt' ? 'Debt entry' : r ? `Pay ${r.name}` : e ? 'Edit transaction' : 'New transaction'

  const isCat = !editKind && type !== 'transfer'
  const top = M.topCatId(catId)
  const subs = isCat && top ? M.catsOf(type as 'expense' | 'income', top) : []
  const label = editKind ? title : type === 'transfer' ? 'Transfer' : catId ? M.catLabel(catId) : 'Pick a category'
  const otherDay = date !== today() && date !== addDays(today(), -1)
  const cta = noAcc ? 'Add an account' : err ? (err === 'Enter an amount' ? 'Type an amount' : err) : e ? 'Save changes' : `${type === 'transfer' ? 'Transfer' : 'Save'} ${M.rp(n, { show: true })}`
  const typing = () => setKeys(false)

  return (
    <Sheet open onClose={close} title={title} footer={
      <div className="stack txfoot">
        {keys && !noAcc && <Keypad value={amt} onChange={setAmt} />}
        <div className="row gap8">
          {e && <Button variant="ghost" icon={<Trash2 size={20} />} onClick={del} aria-label="Delete transaction" />}
          <Button variant="primary" size="lg" block className={cx(!noAcc && err && 'btn-wait')} onClick={() => { if (noAcc) { close(); go('accounts', { new: '1' }) } else save() }}>{cta}</Button>
        </div>
      </div>
    }>
      {noAcc ? <p className="muted">Money needs somewhere to come from. Add your first account, like Daily Life or Cash, then log this.</p> : <>
        {!editKind && !r && <Segmented label="Type" value={type} onChange={setType} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }, { value: 'transfer', label: 'Transfer' }]} />}
        {editKind === 'adjust' && <Segmented label="Direction" value={sign} onChange={setSign} options={[{ value: 1, label: 'Added' }, { value: -1, label: 'Removed' }]} />}
        <div className="txmain">
          <span className="ctile-ic" aria-hidden>{isCat && catId ? <CatArt id={catId} size={36} /> : <Glyph icon={isCat ? 'edit' : 'transfer'} size={34} />}</span>
          <div className="grow">
            {isCat ? <button type="button" className="txcat" aria-expanded={picking} onClick={() => setPicking(!picking)}>{label} <ChevronDown size={17} className={cx('acc-chev', picking && 'up')} /></button> : <span className="txcat">{label}</span>}
            <AmountInput value={amt} onChange={setAmt} autoFocus={!e} pad={pad} onFocus={() => pad && setKeys(true)} onEnter={save} />
          </div>
        </div>
        {isCat && picking && (
          <div className="catgrid" role="group" aria-label="Category">
            {M.catsOf(type as 'expense' | 'income').map((c) => (
              <button key={c.id} type="button" className={cx('cat-tile', top === c.id && 'on')} aria-pressed={top === c.id} onClick={() => { pickCat(c.id); setPicking(false) }}><CatIc id={c.id} /><span>{c.name}</span></button>
            ))}
          </div>
        )}
        {isCat && !picking && subs.length > 0 && (
          <div className="chips chips-scroll" role="group" aria-label="Sub-category">
            {subs.map((x) => <button key={x.id} type="button" aria-pressed={catId === x.id} className={cx('chip', catId === x.id && 'on')} onClick={() => pickCat(catId === x.id ? top : x.id)}>{x.name}</button>)}
          </div>
        )}
        <AccountPick value={acc} onChange={(v) => { if (type === 'transfer' && v === to) setTo(acc); pickAcc(v) }} label={type === 'transfer' && !editKind ? 'From' : type === 'income' ? 'Goes into' : 'Paid from'} />
        {type === 'transfer' && !editKind && <>
          {live.length > 1 ? <AccountPick value={to} onChange={setTo} label="To" exclude={acc} /> : <p className="small muted">A transfer needs a second account. Add one in Accounts.</p>}
          <Field label="Admin fee" hint={feeV ? 'Counts as spending under Admin fees' : undefined}>
            <div className="chips">
              {M.FEE_PRESETS.map((f) => <button key={f.v} type="button" className={cx('chip', !feeOther && fee === f.v && 'on')} aria-pressed={!feeOther && fee === f.v} onClick={() => { setFee(f.v); setFeeOther('') }}>{f.label}</button>)}
              <input className="input tag-in tnum" inputMode="numeric" placeholder="Other" value={fmtAmt(feeOther)} onFocus={typing} onChange={(ev) => onAmt(ev.target.value, setFeeOther)} aria-label="Other fee" />
            </div>
          </Field>
        </>}
        <div className="chips">
          {[today(), addDays(today(), -1)].map((d, i) => <button key={d} type="button" className={cx('chip', date === d && 'on')} aria-pressed={date === d} onClick={() => setDate(d)}>{i ? 'Yesterday' : 'Today'}</button>)}
          {otherDay && <button type="button" className="chip on" aria-pressed onClick={() => { setMore(true); typing() }}>{fmtDay(date)}</button>}
          <button type="button" className={cx('chip chip-more', more && 'open')} aria-expanded={more} onClick={() => { setMore(!more); setKeys(pad && more) }}>{more ? 'Less' : note || tags.length ? 'Details added' : 'Date, note, more'} <ChevronDown size={16} className={cx('acc-chev', more && 'up')} /></button>
        </div>
        {more && <div className="stack txmore" onFocus={(ev) => { if ((ev.target as HTMLElement).tagName === 'INPUT') typing() }}>
          <div className="grid2">
            <DateField label="Date" value={date} onChange={(v) => setDate(v || today())} />
            <TimeField label="Time" value={time} onChange={setTime} />
          </div>
          <Field label="Note" htmlFor="tx-note"><input id="tx-note" className="input" value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="Padang near office" /></Field>
          {!editKind && <TagEdit tags={tags} onChange={setTags} />}
          {!e && !r && (
            <Field label="Repeat" hint={repeat ? 'Logged automatically on each date. Change it later in Budget, Recurring.' : undefined}>
              <div className="chips">
                {([['', 'Once'], ['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']] as const).map(([v, l]) => <button key={v} type="button" className={cx('chip', repeat === v && 'on')} aria-pressed={repeat === v} onClick={() => setRepeat(v as any)}>{v && <Repeat size={13} style={{ marginRight: 5, verticalAlign: -2 }} />}{l}</button>)}
              </div>
            </Field>
          )}
        </div>}
      </>}
    </Sheet>
  )
}
