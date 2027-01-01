import React, { useState } from 'react'
import { Plus, Repeat, ExternalLink, Trash2, Target, ChevronRight } from 'lucide-react'
import * as M from '../lib/money'
import { today, fmtDay, fmtShort, relDay, relIn, addDays, diffDays } from '../lib/date'
import { go, useRoute, setQ } from '../lib/router'
import { get, remove } from '../lib/store'
import { safeUrl } from '../lib/prefs'
import { PageHead, Bar } from '../ui/Shell'
import { Segmented, Chips, Sheet, Button, Field, Empty, toast, ask, cx } from '../ui/kit'
import { DateField } from '../ui/DateInput'
import { AmountInput, AccountPick, CatPick, FeeField } from '../ui/TxSheet'
import { CatIc } from '../ui/icons'
import { Hap } from '../lib/haptics'
import { tr } from '../lib/i18n'

export default function Budget() {
  const r = useRoute()
  const tab = (r.q.tab as 'budgets' | 'recurring') || 'budgets'
  return (
    <main className="main wide">
      <PageHead eyebrow="Plan ahead" title={tab === 'budgets' ? tr('Budget') : tr('Recurring')} />
      <div className="stack" style={{ gap: 16 }}>
        <Segmented label={tr('Section')} className="seg-fit" value={tab} onChange={(v) => setQ({ tab: v })} options={[{ value: 'budgets', label: tr('Budgets'), count: M.budgets().length || undefined }, { value: 'recurring', label: tr('Recurring') }]} />
        {tab === 'budgets' ? <Budgets /> : <Recurring />}
      </div>
    </main>
  )
}

// =========================== budgets ===========================
const rangeText = (b: M.Budget, s: ReturnType<typeof M.budgetState>) => b.period === 'week' ? tr('This week · {0}–{1}', fmtShort(s.r.start), fmtShort(s.r.end)) : b.period === 'month' ? tr('This month') : `${fmtShort(s.r.start)}–${fmtShort(s.r.end)}`

function Budgets() {
  const r = useRoute()
  const [edit, setEdit] = useState<Partial<M.Budget> | null>(r.q.new ? { period: 'month', catId: '' } : null)
  const [f, setF] = useState<'all' | M.Period>('all')
  const list = M.budgets().filter((b) => f === 'all' || b.period === f).sort((a, b) => (a.catId ? 1 : 0) - (b.catId ? 1 : 0) || M.budgetState(b).pct - M.budgetState(a).pct || M.budgetName(a).localeCompare(M.budgetName(b)))
  const month = M.stats(M.periodRange('month'))
  const covered = new Set(M.budgets().filter((b) => b.period === 'month' && b.catId).map((b) => M.topCatId(b.catId)))
  const loose = Object.entries(month.byCat).filter(([id, v]) => v > 0 && !covered.has(id) && id !== 'fee').sort((a, b) => b[1] - a[1])
  return (
    <>
      <div className="row gap8 wrap between">
        {new Set(M.budgets().map((b) => b.period)).size > 1 ? <Chips label={tr('Period')} value={f} onChange={setF} options={[{ value: 'all', label: tr('All') }, { value: 'week', label: tr('Weekly') }, { value: 'month', label: tr('Monthly') }, { value: 'custom', label: tr('Custom') }]} /> : <span />}
        <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEdit({ period: 'month', catId: '' })}>{tr('New budget')}</Button>
      </div>
      {list.length ? (
        <div className="buds">
          {list.map((b) => {
            const s = M.budgetState(b)
            return (
              <article key={b.id} className={cx('bud', !b.catId && 'bud-all')}>
                <button type="button" className="bud-open" onClick={() => setEdit(b)} aria-label={tr('Edit {0} budget', M.budgetName(b))}>
                  {b.catId ? <CatIc id={b.catId} /> : <span className="ic ic-blue"><Target size={21} /></span>}
                  <span className="bud-main">
                    <span className="bud-row"><span className="li-title">{M.budgetName(b)}</span><b className={cx('tnum', s.left < 0 && !M.hidden() && 'neg')}>{s.left > 0 ? tr('{0} left', M.rp(s.left)) : s.left === 0 ? tr('All used') : tr('{0} over', M.rp(-s.left))}</b></span>
                    <Bar pct={s.pct} status={s.status} />
                    <span className="bud-row small muted tnum"><span>{tr('{0} of {1}', M.rp(s.spent), M.rpc(b.amount))}</span><span>{!s.active ? (s.r.start > today() ? tr('Starts {0}', relIn(s.r.start)) : tr('Ended')) : s.perDay ? tr('{0} a day', M.rpc(s.perDay)) : tr('{0} day{1} left', s.daysLeft, s.daysLeft === 1 ? '' : 's')}</span></span>
                    {(b.period !== 'month' || !b.catId) && <span className="small muted">{M.periodLabel(b.period)}, {b.period === 'month' ? tr('resets on the 1st') : rangeText(b, s)}</span>}
                  </span>
                </button>
                {b.catId && <button type="button" className="iconbtn" aria-label={tr('See {0} transactions', M.budgetName(b))} title={tr('See transactions')} onClick={() => go('history', { cat: b.catId })}><ChevronRight size={20} /></button>}
              </article>
            )
          })}
        </div>
      ) : (
        <Empty title={tr('No budgets yet')} body={tr('Set a limit for all spending or one category, per week, per month, or for a custom stretch like a trip.')} action={<Button variant="primary" icon={<Plus size={16} />} onClick={() => setEdit({ period: 'month', catId: '' })}>{tr('New budget')}</Button>} />
      )}
      {loose.length > 0 && f !== 'week' && f !== 'custom' && (
        <section className="stack">
          <div className="section-head"><h2 className="h2 grow">{tr('No monthly budget yet')}</h2></div>
          <div className="list">
            {loose.map(([id, v]) => (
              <button key={id} className="li" onClick={() => setEdit({ period: 'month', catId: id, amount: Math.ceil(v / 50000) * 50000 })}>
                <CatIc id={id} /><span className="li-main"><span className="li-title">{M.catShort(id)}</span><span className="li-sub">{tr('{0} spent', M.rp(v))}</span></span><span className="linkbtn">{tr('Set budget')}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {edit && <BudgetSheet b={edit} onClose={() => { setEdit(null); if (r.q.new) setQ({ new: '' }) }} />}
    </>
  )
}

function BudgetSheet({ b, onClose }: { b: Partial<M.Budget>; onClose: () => void }) {
  const [amt, setAmt] = useState(b.amount ? String(b.amount) : '')
  const [period, setPeriod] = useState<M.Period>(b.period || 'month')
  const [scope, setScope] = useState<'all' | 'cat'>(b.catId ? 'cat' : 'all')
  const [catId, setCat] = useState(b.catId || '')
  const [start, setStart] = useState(b.start || today())
  const [end, setEnd] = useState(b.end || addDays(today(), 6))
  const [name, setName] = useState(b.name || '')
  const save = () => {
    const n = M.parseAmount(amt)
    if (!n) return toast(tr('Enter an amount'), undefined, 'error')
    if (scope === 'cat' && !catId) return toast(tr('Pick a category'), undefined, 'error')
    if (period === 'custom' && end < start) return toast(tr('The end date is before the start'), undefined, 'error')
    const c = scope === 'cat' ? catId : ''
    const dup = M.budgets().find((x) => x.id !== b.id && x.period === period && x.catId === c && period !== 'custom')
    if (dup) return toast(tr('There\'s already a {0} budget for {1}', M.periodLabel(period).toLowerCase(), M.budgetName(dup)), undefined, 'error')
    M.saveBudget({ ...b, amount: n, period, catId: c, start: period === 'custom' ? start : undefined, end: period === 'custom' ? end : undefined, name: period === 'custom' ? name.trim() : '' })
    toast(tr('Budget saved')); onClose()
  }
  const del = async () => {
    if (await ask({ title: tr('Delete this budget?'), body: tr('Your transactions stay. Only the limit goes.'), confirm: tr('Delete'), danger: true }) !== 'confirm') return
    const old = get<M.Budget>('mBudgets', b.id)!
    remove('mBudgets', b.id!)
    toast(tr('Budget deleted'), { label: tr('Undo'), run: () => M.saveBudget(old) }); onClose()
  }
  return (
    <Sheet open onClose={onClose} title={b.id ? tr('Edit budget') : tr('New budget')} footer={<div className="row gap8">{b.id && <Button variant="ghost" icon={<Trash2 size={18} />} aria-label={tr('Delete budget')} onClick={del} />}<Button variant="primary" size="lg" block onClick={save}>{tr('Save')}</Button></div>}>
      <Segmented label={tr('Period')} value={period} onChange={setPeriod} options={[{ value: 'week', label: tr('Weekly') }, { value: 'month', label: tr('Monthly') }, { value: 'custom', label: tr('Custom') }]} />
      <AmountInput value={amt} onChange={setAmt} autoFocus={!b.id} />
      {period === 'custom' && <>
        <Field label={tr('Name')} htmlFor="b-name" hint={tr('Optional, like Bali trip')}><input id="b-name" className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="grid2"><DateField label={tr('From')} value={start} onChange={(v) => setStart(v || today())} /><DateField label={tr('Until')} value={end} onChange={(v) => setEnd(v || start)} min={start} /></div>
      </>}
      <Field label={tr('Covers')}>
        <Chips label={tr('Covers')} value={scope} onChange={setScope} options={[{ value: 'all', label: tr('All spending') }, { value: 'cat', label: tr('One category') }]} />
      </Field>
      {scope === 'cat' && <CatPick kind="expense" value={catId} onChange={setCat} />}
      <p className="small muted">{tr('{0} Admin fees from transfers count as spending.', period === 'week' ? tr('Weeks run Monday to Sunday and reset each Monday.') : period === 'month' ? tr('Resets on the 1st of every month.') : tr('Counts spending between the two dates.'))}</p>
    </Sheet>
  )
}

// =========================== recurring ===========================
function Recurring() {
  const [edit, setEdit] = useState<Partial<M.Recur> | null>(null)
  const [f, setF] = useState<'all' | 'sub' | 'bill' | 'income'>('all')
  const all = M.recurs()
  const subs = all.filter((r) => r.sub && !r.paused)
  const subMonth = subs.reduce((s, r) => s + M.monthlyCost(r), 0)
  const outMonth = all.filter((r) => !r.paused && r.type === 'expense').reduce((s, r) => s + M.monthlyCost(r), 0)
  const inMonth = all.filter((r) => !r.paused && r.type === 'income').reduce((s, r) => s + M.monthlyCost(r), 0)
  const list = all.filter((r) => f === 'all' || (f === 'sub' ? r.sub : f === 'income' ? r.type === 'income' : !r.sub && r.type !== 'income'))
    .map((r) => ({ r, next: M.nextDue(r) })).sort((a, b) => (a.r.paused ? 1 : 0) - (b.r.paused ? 1 : 0) || (a.next || '9').localeCompare(b.next || '9'))
  const t0 = today()
  return (
    <>
      <div className="tiles">
        <div className="tile tint-lavender"><span className="eyebrow">{tr('Subscriptions')}</span><span className="tile-title tnum">{M.rp(subMonth)}<span className="small ink2"> {tr('/mo')}</span></span><span className="tile-foot small ink2 tnum">{tr('{0} a year · {1} active', M.rp(subMonth * 12), subs.length)}</span></div>
        <div className="tile tint-sage"><span className="eyebrow">{tr('Fixed each month')}</span><span className="tile-title tnum">{M.rp(outMonth)}</span><span className="tile-foot small ink2 tnum">{inMonth ? tr('Income {0}', M.rp(inMonth)) : tr('All recurring spending')}</span></div>
      </div>
      <div className="row gap8 wrap between">
        <Chips label={tr('Filter')} value={f} onChange={setF} scroll options={[{ value: 'all', label: tr('All') }, { value: 'sub', label: tr('Subscriptions') }, { value: 'bill', label: tr('Bills & other') }, { value: 'income', label: tr('Income') }]} />
        <Button variant="primary" icon={<Plus size={17} />} onClick={() => setEdit({ sub: f === 'sub', type: f === 'income' ? 'income' : 'expense', auto: f !== 'bill', freq: 'month', every: 1, start: today(), catId: f === 'sub' ? 'subscriptions' : '' })}>{tr('Add')}</Button>
      </div>
      {list.length ? (
        <div className="list">
          {list.map(({ r, next }) => (
            <button key={r.id} className={cx('li', r.paused && 'is-paused')} onClick={() => setEdit(r)}>
              <CatIc id={r.type === 'transfer' ? 'fee' : r.catId} />
              <span className="li-main">
                <span className="li-title">{r.name || M.catShort(r.catId)}</span>
                <span className={cx('li-sub multi', next && next < t0 && !r.auto && 'late-t')}>{r.paused ? tr('Paused') : `${M.freqText(r)} · ${next ? (next < t0 ? tr('{0}d late', diffDays(t0, next)) : relDay(next)) : tr('Ended')}`} · {r.auto ? tr('Auto') : tr('Remind me')}{r.sub ? tr(' · Subscription') : ''}</span>
              </span>
              <span className="tx-amt"><span className={cx('tnum', r.type === 'income' && 'pos')}>{r.type === 'income' ? '+' : ''}{M.rp(r.amount)}</span>{r.freq !== 'month' && <span className="xs muted tnum">{tr('{0}/mo', M.rpc(M.monthlyCost(r)))}</span>}</span>
            </button>
          ))}
        </div>
      ) : <Empty icon={<Repeat size={22} />} title={f === 'sub' ? tr('No subscriptions yet') : tr('Nothing recurring yet')} body={tr('Add salary, rent, installments, Netflix or iCloud once. Auto items log themselves on the date; reminders show up on Home with a Pay button.')} />}
      {edit && <RecurSheet r={edit} onClose={() => setEdit(null)} />}
    </>
  )
}

function RecurSheet({ r, onClose }: { r: Partial<M.Recur>; onClose: () => void }) {
  const isNew = !r.id
  const next0 = r.id ? M.nextDue(r as M.Recur) || r.start || today() : r.start || today()
  const [name, setName] = useState(r.name || '')
  const [type, setType] = useState<M.Recur['type']>(r.type || 'expense')
  const [amt, setAmt] = useState(r.amount ? String(r.amount) : '')
  const [catId, setCat] = useState(r.catId || '')
  const [acc, setAcc] = useState(r.accountId || M.allowance()?.acc.id || M.accounts()[0]?.id || '')
  const [to, setTo] = useState(r.toAccountId || '')
  const [freq, setFreq] = useState<M.Freq>(r.freq || 'month')
  const [every, setEvery] = useState(r.every || 1)
  const [next, setNext] = useState(next0)
  const [end, setEnd] = useState(r.end || '')
  const [fee, setFee] = useState(r.fee ? String(r.fee) : '')
  const [auto, setAuto] = useState(r.auto ?? true)
  const [sub, setSub] = useState(!!r.sub)
  const [paused, setPaused] = useState(!!r.paused)
  const [url, setUrl] = useState(r.url || '')
  const logged = r.id ? M.txs().filter((x) => x.recurId === r.id) : []
  const save = () => {
    const n = M.parseAmount(amt)
    if (!n) return toast(tr('Enter an amount'), undefined, 'error')
    if (!acc) return toast(tr('Pick an account'), undefined, 'error')
    if (type === 'transfer' && !to) return toast(tr('Pick where the money goes'), undefined, 'error')
    if (type !== 'transfer' && !catId) return toast(tr('Pick a category'), undefined, 'error')
    const moved = next !== next0
    M.saveRecur({ ...r, name: name.trim() || (type === 'transfer' ? tr('Transfer') : M.catShort(catId)), type, amount: n, catId: type === 'transfer' ? undefined : catId, accountId: acc, toAccountId: type === 'transfer' ? to : undefined, fee: type === 'transfer' ? M.parseAmount(fee) : undefined, freq, every: Math.max(1, every), start: isNew || moved ? next : r.start, done: isNew || moved ? '' : r.done, end, auto, sub, paused, url: url.trim() })
    const ran = M.runAutoRecurs()
    toast(ran ? tr('Saved · logged {0} past date{1}', ran, ran > 1 ? 's' : '') : tr('Saved')); onClose()
  }
  const del = async () => {
    if (await ask({ title: tr('Delete {0}?', r.name || tr('this item')), body: logged.length ? tr('The {0} transaction{1} it already logged stay in History.', logged.length, logged.length > 1 ? 's' : '') : tr('Nothing has been logged from it yet.'), confirm: tr('Delete'), danger: true }) !== 'confirm') return
    remove('mRecur', r.id!)
    toast(tr('Deleted')); onClose()
  }
  const link = safeUrl(url)
  return (
    <Sheet open onClose={onClose} title={isNew ? (sub ? tr('New subscription') : tr('New recurring')) : r.name || tr('Recurring')} footer={<div className="row gap8">{!isNew && <Button variant="ghost" icon={<Trash2 size={18} />} aria-label={tr('Delete')} onClick={del} />}<Button variant="primary" size="lg" block onClick={save}>{tr('Save')}</Button></div>}>
      <Field label={tr('Name')} htmlFor="r-name"><input id="r-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={sub ? tr('Netflix, iCloud, CapCut Pro') : tr('Salary, rent, car installment')} data-autofocus={isNew || undefined} /></Field>
      <Segmented label={tr('Type')} value={type} onChange={setType} options={[{ value: 'expense', label: tr('Expense') }, { value: 'income', label: tr('Income') }, { value: 'transfer', label: tr('Transfer') }]} />
      <AmountInput value={amt} onChange={setAmt} id="r-amount" />
      {type !== 'transfer' && <CatPick kind={type} value={catId} onChange={setCat} />}
      <AccountPick value={acc} onChange={setAcc} label={type === 'income' ? tr('Into') : type === 'transfer' ? tr('From') : tr('Paid from')} exclude={type === 'transfer' ? to : undefined} />
      {type === 'transfer' && <><AccountPick value={to} onChange={setTo} label={tr('To')} exclude={acc} /><FeeField value={fee} onChange={setFee} /></>}
      <Field label={tr('Repeats')}>
        <div className="chips chips-scroll">
          {(['day', 'week', 'month', 'year'] as M.Freq[]).map((f) => <button key={f} type="button" className={cx('chip', freq === f && 'on')} onClick={() => setFreq(f)}>{M.freqName(f)}<Hap /></button>)}
        </div>
        <div className="row gap8 mt4 small"><span>{tr('Every')}</span><input className="input time tnum" style={{ width: 70 }} type="number" min={1} max={99} value={every} onChange={(e) => setEvery(Math.max(1, +e.target.value || 1))} aria-label={tr('Interval')} /><span>{tr(M.FREQ_LABEL[freq][every > 1 ? 1 : 0])}</span></div>
      </Field>
      <div className="grid2">
        <DateField label={isNew ? tr('First date') : tr('Next date')} value={next} onChange={(v) => setNext(v || today())} />
        <DateField label={tr('Ends')} value={end} onChange={setEnd} min={next} placeholder={tr('Never')} />
      </div>
      <SwitchRow label={tr('Log automatically')} sub={auto ? tr('Saved on each date by itself. Good for salary and fixed debits.') : tr('Shows on Home when due, with a Pay button. Good for bills that change.')} on={auto} set={setAuto} />
      <SwitchRow label={tr('Subscription')} sub={tr('Counted in the subscriptions total')} on={sub} set={setSub} />
      {sub && <Field label={tr('Manage link')} htmlFor="r-url" hint={tr('Where you cancel or change the plan')}><div className="row gap8"><input id="r-url" className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" inputMode="url" />{link && <a className="iconbtn boxed" href={link} target="_blank" rel="noopener noreferrer" aria-label={tr('Open link')}><ExternalLink size={18} /></a>}</div></Field>}
      {!isNew && <SwitchRow label={tr('Paused')} sub={tr('Stops logging and reminders until you turn it back on')} on={paused} set={setPaused} />}
      {logged.length > 0 && <p className="small muted tnum">{tr('Logged {0} time{1}, {2} in total. Last on {3}.', logged.length, logged.length > 1 ? 's' : '', M.rp(logged.reduce((s, x) => s + x.amount, 0)), fmtDay(logged.map((x) => x.date).sort().pop()!))}</p>}
    </Sheet>
  )
}

export function SwitchRow({ label, sub, on, set }: { label: string; sub?: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <div className="nrow">
      <div className="grow"><div className="nrow-title">{label}</div>{sub && <div className="small muted">{sub}</div>}</div>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className={cx('switch', on && 'on')} onClick={() => set(!on)}><span /><Hap /></button>
    </div>
  )
}
