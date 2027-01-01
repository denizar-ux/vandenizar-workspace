import React, { useEffect, useRef, useState } from 'react'
import { Trash2, X, Repeat, ChevronDown, Delete, ArrowLeftRight, Tag as TagIc } from 'lucide-react'
import * as M from '../lib/money'
import { today, addDays, nowTime, fmtDay } from '../lib/date'
import { pref, setPref } from '../lib/prefs'
import { get } from '../lib/store'
import { Sheet, Button, Segmented, Field, toast, ask, cx } from './kit'
import { DateField, TimeField } from './DateInput'
import { CatIc, CatArt, AccIc } from './icons'
import { Glyph } from './glyphs'
import { go } from '../lib/router'
import { Hap } from '../lib/haptics'
import { tr } from '../lib/i18n'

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
      <input id={id} className="amt-input tnum" inputMode={pad ? 'none' : 'numeric'} readOnly={pad} enterKeyHint="done" autoComplete="off" placeholder="0" value={fmtAmt(value)} onFocus={onFocus} onClick={onFocus} onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter() } }} onChange={(e) => onAmt(e.target.value, onChange)} data-autofocus={autoFocus || undefined} aria-label={tr('Amount in rupiah')} />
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
    <div className="keypad" role="group" aria-label={tr('Number keys')}>
      {KEYS.map((k) => <button key={k} type="button" aria-label={k === 'del' ? tr('Delete last digit') : k} onClick={() => press(k)}>{k === 'del' ? <Delete size={26} /> : k}<Hap /></button>)}
    </div>
  )
}

export function AccountPick({ value, onChange, exclude, label = tr('Account'), allowCredit = true }: { value: string; onChange: (v: string) => void; exclude?: string; label?: string; allowCredit?: boolean }) {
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
            <AccIc a={a} size={15} /><span className="col"><b>{a.name}</b><span className="tnum">{M.rpc(bal[a.id] || 0)}</span></span><Hap />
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
  const [open, setOpen] = useState(!value)
  useEffect(() => { if (!value) setOpen(true) }, [value])
  return (
    <div className="stack" style={{ gap: 10 }}>
      {value && <button type="button" className="catline" aria-expanded={open} onClick={() => setOpen(!open)}><CatIc id={value} /><span className="grow">{M.catLabel(value)}</span><span className="linkbtn">{open ? tr('Close') : tr('Change')}</span><Hap /></button>}
      {open && <div className="catgrid reveal" role="group" aria-label={tr('Category')}>
        {tops.map((c) => (
          <button key={c.id} type="button" className={cx('cat-tile', top === c.id && 'on')} aria-pressed={top === c.id} onClick={() => { onChange(c.id); setOpen(false) }}>
            <CatIc id={c.id} /><span>{M.catName(c)}</span><Hap />
          </button>
        ))}
      </div>}
      {subs.length > 0 && (
        <div className="chips chips-scroll" role="group" aria-label={tr('Sub-category')}>
          <button type="button" className={cx('chip', value === top && 'on')} onClick={() => onChange(top)}>{tr('Any')}<Hap /></button>
          {subs.map((s) => <button key={s.id} type="button" className={cx('chip', value === s.id && 'on')} onClick={() => onChange(s.id)}>{M.catName(s)}<Hap /></button>)}
        </div>
      )}
    </div>
  )
}

/** Tags in plain sight: tap a recent one, or add a new one. */
export function TagRow({ tags, onChange, onType }: { tags: string[]; onChange: (t: string[]) => void; onType?: () => void }) {
  const [v, setV] = useState('')
  const [adding, setAdding] = useState(false)
  const q = M.normTag(v).toLowerCase()
  const has = (n: string) => tags.some((x) => x.toLowerCase() === n.toLowerCase())
  const known = M.allTags().filter((x) => !has(x.name) && (!q || x.key.includes(q))).slice(0, 8)
  const add = (raw: string) => { const n = M.normTag(raw); if (n && !has(n)) onChange([...tags, n]); setV('') }
  return (
    <div className="chips chips-scroll tagrow" role="group" aria-label={tr('Tags')}>
      {adding
        ? <input id="tag-in" className="input tag-in" autoFocus placeholder={tr('Bali trip, Lebaran')} aria-label={tr('New tag')} value={v} onFocus={onType} onChange={(e) => setV(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(v); setAdding(false) } }} onBlur={() => { add(v); setAdding(false) }} enterKeyHint="done" autoComplete="off" />
        : <button type="button" className="chip chip-add" onClick={() => setAdding(true)}><TagIc size={16} />{tr('Add tag')}<Hap /></button>}
      {tags.map((x) => <button key={x} type="button" className="chip on chip-x" onClick={() => onChange(tags.filter((y) => y !== x))} aria-label={tr('Remove tag {0}', x)}>#{x} <X size={14} /><Hap /></button>)}
      {known.map((x) => <button key={x.key} type="button" className="chip" onPointerDown={(e) => adding && e.preventDefault()} onClick={() => { add(x.name); setAdding(false) }}>#{x.name}<Hap /></button>)}
    </div>
  )
}

/** From and To as two cards with a swap button between them; tap a card to change it. */
function TransferPair({ from, to, onFrom, onTo, onSwap, onPicking }: { onPicking: (v: boolean) => void; from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void; onSwap: () => void }) {
  const [side, setSide] = useState<'from' | 'to' | null>(to ? null : 'to')
  useEffect(() => { onPicking(!!side) }, [side])
  const bal = M.balances()
  const card = (k: 'from' | 'to', label: string, id: string) => {
    const a = M.account(id)
    return (
      <button type="button" className={cx('pair-c', side === k && 'on', !a && 'unset')} aria-expanded={side === k} aria-label={a ? `${label} ${a.name}` : label} onClick={() => setSide(side === k ? null : k)}>
        <span className="pair-l">{label}</span>
        <span className="pair-a">{a && <AccIc a={a} size={15} />}<span className="col"><b>{a ? a.name : tr('Choose')}</b>{a && <span className="tnum">{M.rpc(bal[a.id] || 0)}</span>}</span></span><Hap />
      </button>
    )
  }
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="pair">
        {card('from', tr('From'), from)}
        <button type="button" className="pair-swap" aria-label={tr('Swap accounts')} disabled={!to} onClick={onSwap}><ArrowLeftRight size={20} /><Hap /></button>
        {card('to', tr('To'), to)}
      </div>
      {side && <div className="reveal" key={side}><AccountPick value={side === 'from' ? from : to} exclude={side === 'to' ? from : undefined} label={side === 'from' ? tr('Move money from') : tr('Move money to')} onChange={(v) => { side === 'from' ? onFrom(v) : onTo(v); setSide(side === 'from' && !to ? 'to' : null) }} /></div>}
    </div>
  )
}

/** Admin fee with the usual bank fees one tap away. */
export function FeeField({ value, onChange, pad, active, onFocus }: { value: string; onChange: (v: string) => void; pad?: boolean; active?: boolean; onFocus?: () => void }) {
  const n = M.parseAmount(value)
  return (
    <div className={cx('feebox', active && 'on')}>
      <div className="row between">
        <label className="field-label" htmlFor="fee">{tr('Admin fee')}</label>
        <span className="feeamt tnum"><span aria-hidden>Rp</span><input id="fee" className="tnum" inputMode={pad ? 'none' : 'numeric'} readOnly={pad} placeholder="0" autoComplete="off" value={n || value ? fmtAmt(value) : ''} style={{ width: Math.max(1, fmtAmt(value).length) * 0.6 + 'em' }} onFocus={onFocus} onClick={onFocus} onChange={(e) => onAmt(e.target.value, onChange)} /></span>
      </div>
      <div className="chips" role="group" aria-label={tr('Usual fees')}>
        {M.FEE_PRESETS.map((f) => <button key={f.v} type="button" className={cx('chip chip-sm', n === f.v && 'on')} aria-pressed={n === f.v} onClick={() => onChange(f.v ? String(f.v) : '')}>{tr(f.label)}<Hap /></button>)}
      </div>
    </div>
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
  const last = pref<string>('lastAcc', '')
  const firstAcc = (type === 'expense' && has(dailyAcc)) || (M.account(last)?.type !== 'savings' && has(last)) || has(dailyAcc) || M.spendAccounts()[0]?.id || live[0]?.id || ''
  const byCat = pref<Record<string, string>>('accByCat', {})
  const catAcc = o.catId ? has(byCat[M.topCatId(o.catId)]) : ''
  const [accTouched, setAccTouched] = useState(!!(e || r || o.accountId))
  const [amt, setAmt] = useState(e ? String(Math.abs(e.amount)) : r ? String(r.amount) : o.amount ? String(o.amount) : '')
  const [catId, setCat] = useState(e?.catId || r?.catId || o.catId || '')
  const [acc, setAcc] = useState(e?.accountId || r?.accountId || o.accountId || catAcc || firstAcc)
  const [to, setTo] = useState(e?.toAccountId || r?.toAccountId || o.toAccountId || '')
  const [fee, setFee] = useState(() => { const f = e ? e.fee || 0 : r?.fee ?? pref<number>('lastFee', 0); return f ? String(f) : '' })
  const [choosing, setChoosing] = useState(false)
  const [target, setTarget] = useState<'amt' | 'fee'>('amt') // which number the keypad types into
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
  const feeV = M.parseAmount(fee)
  const noAcc = !live.length
  const err = !n ? tr('Enter an amount') : !acc ? tr('Pick an account') : type === 'transfer' && !editKind && !to ? tr('Pick where the money goes') : type === 'transfer' && !editKind && to === acc ? tr('Pick two different accounts') : !editKind && type !== 'transfer' && !catId ? tr('Pick a category') : ''

  const save = () => {
    if (err) { toast(err, undefined, 'error'); return }
    if (editKind) {
      M.saveTx({ ...e!, amount: editKind === 'adjust' ? sign * n : n, accountId: acc, date, time, note })
      toast(tr('Saved')); close(); return
    }
    const base: Partial<M.Tx> = { ...(e || {}), type, amount: n, accountId: acc, date, time, note: note.trim(), tags }
    if (type === 'transfer') { base.toAccountId = to; base.fee = feeV; delete base.catId } else { base.catId = catId; delete base.toAccountId; delete base.fee }
    if (r && o.due) {
      M.logRecur(r, o.due.date, n)
      const x = get<M.Tx>('mTx', M.recurTxId(r, o.due.date))!
      M.saveTx({ ...x, ...base, id: x.id, recurId: r.id })
      toast(tr('{0} logged', r.name || tr('Payment'))); close(); return
    }
    const x = M.saveTx(base)
    setPref('lastAcc', acc); if (type === 'transfer') setPref('lastFee', feeV)
    if (type !== 'transfer' && catId) setPref('accByCat', { ...byCat, [M.topCatId(catId)]: acc })
    if (repeat && !e) {
      M.saveRecur({ name: note.trim() || (type === 'transfer' ? tr('Transfer') : M.catShort(catId)), type, amount: n, fee: type === 'transfer' ? feeV : undefined, catId: type === 'transfer' ? undefined : catId, accountId: acc, toAccountId: type === 'transfer' ? to : undefined, freq: repeat, every: 1, start: date, done: date, auto: true, sub: M.topCatId(catId) === 'subscriptions' })
    }
    toast(e ? tr('Saved') : type === 'expense' ? tr('Spent {0}', M.rp(n, { show: true })) : type === 'income' ? tr('Added {0}', M.rp(n, { show: true })) : tr('Transfer saved'), e ? undefined : { label: tr('Undo'), run: () => M.deleteTx(x.id) })
    close()
  }
  const del = async () => {
    if (!e) return
    if (await ask({ title: tr('Delete this transaction?'), body: tr('{0} on {1}. Balances update right away.', M.rp(e.amount, { show: true }), fmtDay(e.date)), confirm: tr('Delete'), danger: true }) !== 'confirm') return
    M.deleteTx(e.id)
    toast(tr('Deleted'), { label: tr('Undo'), run: () => M.saveTx(e) })
    close()
  }
  const title = editKind === 'adjust' ? tr('Balance adjustment') : editKind === 'debt' ? tr('Debt entry') : r ? tr('Pay {0}', r.name) : e ? tr('Edit transaction') : tr('New transaction')

  const isCat = !editKind && type !== 'transfer'
  const top = M.topCatId(catId)
  const subs = isCat && top ? M.catsOf(type as 'expense' | 'income', top) : []
  const label = editKind ? title : type === 'transfer' ? tr('Amount') : catId ? M.catLabel(catId) : tr('Pick a category')
  const otherDay = date !== today() && date !== addDays(today(), -1)
  const cta = noAcc ? tr('Add an account') : !n ? tr('Type an amount') : err ? err : e ? tr('Save changes') : `${type === 'transfer' ? tr('Transfer') : tr('Save')} ${M.rp(n, { show: true })}`
  const typing = () => setKeys(false)
  const keysTo = (x: 'amt' | 'fee') => { setTarget(x); if (pad) setKeys(true) }
  const moving = type === 'transfer' && !editKind
  // On a short screen the number keys wait until both accounts are chosen, so the amount stays in view.
  const showKeys = keys && !noAcc && !(moving && choosing && window.innerHeight < 780)

  return (
    <Sheet open onClose={close} title={title} footer={
      <div className="stack txfoot">
        {showKeys && <Keypad value={moving && target === 'fee' ? fee : amt} onChange={moving && target === 'fee' ? setFee : setAmt} />}
        <div className="row gap8">
          {e && <Button variant="ghost" icon={<Trash2 size={20} />} onClick={del} aria-label={tr('Delete transaction')} />}
          <Button variant="primary" size="lg" block className={cx(!noAcc && err && 'btn-wait')} onClick={() => { if (noAcc) { close(); go('accounts', { new: '1' }) } else save() }}>{cta}</Button>
        </div>
      </div>
    }>
      {noAcc ? <p className="muted">{tr('Money needs somewhere to come from. Add your first account, like Daily Life or Cash, then log this.')}</p> : <>
        {!editKind && !r && <Segmented label={tr('Type')} value={type} onChange={setType} options={[{ value: 'expense', label: tr('Expense') }, { value: 'income', label: tr('Income') }, { value: 'transfer', label: tr('Transfer') }]} />}
        {editKind === 'adjust' && <Segmented label={tr('Direction')} value={sign} onChange={setSign} options={[{ value: 1, label: tr('Added') }, { value: -1, label: tr('Removed') }]} />}
        {moving && (live.length > 1
          ? <TransferPair from={acc} to={to} onFrom={(v) => { if (v === to) setTo(acc); pickAcc(v) }} onTo={setTo} onSwap={() => { setAcc(to); setTo(acc); setAccTouched(true) }} onPicking={setChoosing} />
          : <p className="small muted">{tr('A transfer needs a second account. Add one in Accounts.')}</p>)}
        <div className={cx('txmain', moving && target === 'amt' && keys && 'aim')}>
          <span className="ctile-ic" aria-hidden>{isCat && catId ? <CatArt id={catId} size={36} /> : <Glyph icon={isCat ? 'edit' : 'transfer'} size={34} />}</span>
          <div className="grow">
            {isCat ? <button type="button" className="txcat" aria-expanded={picking} onClick={() => setPicking(!picking)}>{label} <ChevronDown size={17} className={cx('acc-chev', picking && 'up')} /></button> : <span className="txcat">{label}</span>}
            <AmountInput value={amt} onChange={setAmt} autoFocus={!e} pad={pad} onFocus={() => keysTo('amt')} onEnter={save} />
          </div>
        </div>
        {isCat && picking && (
          <div className="catgrid reveal" role="group" aria-label={tr('Category')}>
            {M.catsOf(type as 'expense' | 'income').map((c) => (
              <button key={c.id} type="button" className={cx('cat-tile', top === c.id && 'on')} aria-pressed={top === c.id} onClick={() => { pickCat(c.id); setPicking(false) }}><CatIc id={c.id} /><span>{M.catName(c)}</span><Hap /></button>
            ))}
          </div>
        )}
        {isCat && !picking && subs.length > 0 && (
          <div className="chips chips-scroll" role="group" aria-label={tr('Sub-category')}>
            {subs.map((x) => <button key={x.id} type="button" aria-pressed={catId === x.id} className={cx('chip', catId === x.id && 'on')} onClick={() => pickCat(catId === x.id ? top : x.id)}>{M.catName(x)}<Hap /></button>)}
          </div>
        )}
        {moving ? <div className="stack" style={{ gap: 6 }}>
          <FeeField value={fee} onChange={setFee} pad={pad} active={keys && target === 'fee'} onFocus={() => keysTo('fee')} />
          {feeV > 0 && n > 0 && <p className="small muted tnum reveal">{tr('{0} leaves {1}, fee included', M.rp(n + feeV, { show: true }), M.accName(acc))}</p>}
        </div> : <AccountPick value={acc} onChange={pickAcc} label={type === 'income' ? tr('Goes into') : tr('Paid from')} />}
        {!editKind && <TagRow tags={tags} onChange={setTags} onType={typing} />}
        <div className="chips">
          {[today(), addDays(today(), -1)].map((d, i) => <button key={d} type="button" className={cx('chip', date === d && 'on')} aria-pressed={date === d} onClick={() => setDate(d)}>{i ? tr('Yesterday') : tr('Today')}<Hap /></button>)}
          {otherDay && <button type="button" className="chip on" aria-pressed onClick={() => { setMore(true); typing() }}>{fmtDay(date)}</button>}
          <button type="button" className={cx('chip chip-more', more && 'open')} aria-expanded={more} onClick={() => { setMore(!more); setKeys(pad && more) }}>{more ? tr('Less') : note ? tr('Details added') : tr('Date, note, more')} <ChevronDown size={16} className={cx('acc-chev', more && 'up')} /></button>
        </div>
        {more && <div className="stack txmore reveal" onFocus={(ev) => { if ((ev.target as HTMLElement).tagName === 'INPUT') typing() }}>
          <div className="grid2">
            <DateField label={tr('Date')} value={date} onChange={(v) => setDate(v || today())} />
            <TimeField label={tr('Time')} value={time} onChange={setTime} />
          </div>
          <Field label={tr('Note')} htmlFor="tx-note"><input id="tx-note" className="input" value={note} onChange={(ev) => setNote(ev.target.value)} placeholder={tr('Padang near office')} /></Field>
          {!e && !r && (
            <Field label={tr('Repeat')} hint={repeat ? tr('Logged automatically on each date. Change it later in Budget, Recurring.') : undefined}>
              <div className="chips">
                {([['', 'Once'], ['week', 'Weekly'], ['month', 'Monthly'], ['year', 'Yearly']] as const).map(([v, l]) => <button key={v} type="button" className={cx('chip', repeat === v && 'on')} aria-pressed={repeat === v} onClick={() => setRepeat(v as any)}>{v && <Repeat size={13} style={{ marginRight: 5, verticalAlign: -2 }} />}{tr(l)}<Hap /></button>)}
              </div>
            </Field>
          )}
        </div>}
      </>}
    </Sheet>
  )
}
