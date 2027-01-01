import React, { useState } from 'react'
import { Plus, ArrowLeftRight, Minus, Scale, List, Pencil, Trash2, PiggyBank, Archive, HandCoins, ChevronDown } from 'lucide-react'
import * as M from '../lib/money'
import { today, fmtDay, relIn, fmtShort } from '../lib/date'
import { go, useRoute, setQ } from '../lib/router'
import { get, put, remove, uid } from '../lib/store'
import { PageHead, Bar } from '../ui/Shell'
import { Segmented, Chips, Sheet, Button, Field, Empty, toast, ask, cx } from '../ui/kit'
import { DateField } from '../ui/DateInput'
import { AmountInput, AccountPick, openTx } from '../ui/TxSheet'
import { AccRow, TxRow } from '../ui/parts'
import { AccIc } from '../ui/icons'
import { LogoPick } from '../ui/LogoPick'
import { logoSrc } from '../lib/logos'
import { openBalances } from '../ui/Balances'
import { SwitchRow } from './Budget'
import { tr } from '../lib/i18n'

export default function Accounts() {
  const r = useRoute()
  const tab = (r.q.tab as 'accounts' | 'debts') || 'accounts'
  return (
    <main className="main wide">
      <PageHead eyebrow="What you have" title={tab === 'accounts' ? tr('Accounts') : tr('Debts')} />
      <div className="stack" style={{ gap: 16 }}>
        <Segmented label={tr('Section')} className="seg-fit" value={tab} onChange={(v) => setQ({ tab: v })} options={[{ value: 'accounts', label: tr('Accounts'), count: M.accounts().length || undefined }, { value: 'debts', label: tr('Debts'), count: M.debts().filter((d) => !M.debtState(d).closed).length || undefined }]} />
        {tab === 'accounts' ? <AccountList /> : <Debts />}
      </div>
    </main>
  )
}

// =========================== accounts ===========================
function AccountList() {
  const q = useRoute().q
  const [open, setOpen] = useState<string | null>(q.acc || null)
  const [edit, setEdit] = useState<Partial<M.Account> | null>(q.new ? { type: 'bank', tone: 'cyan' } : null)
  const [showArch, setShowArch] = useState(false)
  const t = M.totals()
  const bal = M.balances()
  const groups = M.ACC_TYPES.map((ty) => ({ ty, list: M.accounts().filter((a) => a.type === ty.id) })).filter((g) => g.list.length)
  const arch = M.allAccounts().filter((a) => a.archived)
  return (
    <>
      <div className="upnext tint-sage">
        <span className="eyebrow">{tr('Net worth')}</span>
        <span className="upnext-title tnum">{M.rp(t.net)}</span>
        <div className="networth">
          <span><span className="xs ink2">{tr('Cash & banks')}</span><b className="tnum">{M.rp(t.cash)}</b></span>
          {t.savings !== 0 && <span><span className="xs ink2">{tr('Savings')}</span><b className="tnum">{M.rp(t.savings)}</b></span>}
          {t.invest !== 0 && <span><span className="xs ink2">{tr('Investments')}</span><b className="tnum">{M.rp(t.invest)}</b></span>}
          {t.cardDebt > 0 && <span><span className="xs ink2">{tr('Card debt')}</span><b className="tnum neg">−{M.rp(t.cardDebt)}</b></span>}
          {t.owedToMe > 0 && <span><span className="xs ink2">{tr('Owed to you')}</span><b className="tnum">{M.rp(t.owedToMe)}</b></span>}
          {t.iOwe > 0 && <span><span className="xs ink2">{tr('You owe')}</span><b className="tnum neg">−{M.rp(t.iOwe)}</b></span>}
        </div>
      </div>
      <div className="row end gap8"><Button icon={<Scale size={17} />} onClick={openBalances}>{tr('Set balances')}</Button><Button variant="primary" icon={<Plus size={17} />} onClick={() => setEdit({ type: 'bank', tone: 'cyan' })}>{tr('New account')}</Button></div>
      {groups.length ? (
        <div className="groups">
          {groups.map(({ ty, list }) => (
            <section key={ty.id} className="stack" style={{ gap: 8 }}>
              <div className="dayhead"><span className="group-title">{M.accType(ty.id, true)}</span><span className="small muted tnum">{M.rp(list.reduce((s, a) => s + (a.noAsset ? 0 : bal[a.id] || 0), 0))}</span></div>
              <div className="list">{list.map((a) => <AccRow key={a.id} a={a} onClick={() => setOpen(a.id)} />)}</div>
            </section>
          ))}
        </div>
      ) : <Empty title={tr('No accounts yet')} body={tr('Add your bank pockets, e-wallets, cash and cards. Balances follow every transaction.')} />}
      {arch.length > 0 && (
        <section className="stack" style={{ gap: 8 }}>
          <button className="linkbtn row gap4" onClick={() => setShowArch(!showArch)}>{tr('Archived')} ({arch.length}) <ChevronDown size={16} className={cx('acc-chev', showArch && 'up')} /></button>
          {showArch && <div className="list">{arch.map((a) => <AccRow key={a.id} a={a} onClick={() => setOpen(a.id)} />)}</div>}
        </section>
      )}
      {open && <AccountSheet id={open} onClose={() => { setOpen(null); if (q.acc) setQ({ acc: '' }) }} onEdit={(a) => { setOpen(null); setEdit(a) }} />}
      {edit && <AccountEdit a={edit} onClose={() => { setEdit(null); if (q.new) setQ({ new: '' }) }} />}
    </>
  )
}

function AccountSheet({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (a: M.Account) => void }) {
  const a = M.account(id)
  const [setting, setSetting] = useState(false)
  const [val, setVal] = useState('')
  if (!a) return null
  const b = M.balances()[a.id] || 0
  const ci = a.type === 'credit' ? M.cardInfo(a) : null
  const g = M.goalState(a)
  const sav = a.type === 'savings'
  const spend = M.allowance()?.acc.id || M.spendAccounts()[0]?.id
  const list = M.txSorted().filter((x) => x.accountId === a.id || x.toAccountId === a.id).slice(0, 8)
  const doSet = () => {
    const n = M.parseAmount(val.replace(/^[−-]/, '-'))
    const target = a.type === 'credit' ? -Math.abs(n) : n
    const x = M.setBalance(a.id, target, a.type === 'invest' ? 'Value update' : 'Balance adjustment')
    toast(x ? tr('Balance updated') : tr('No change')); setSetting(false); setVal('')
  }
  return (
    <Sheet open onClose={onClose} title={a.name} wide>
      <div className="row gap12"><AccIc a={a} /><div className="grow"><div className="eyebrow">{M.accType(a.type)}</div><div className="content-title tnum">{a.type === 'credit' ? M.rp(Math.max(0, -b)) : M.rp(b)}</div>{a.type === 'credit' && <div className="small muted">{tr('owed on the card{0}', ci?.available != null ? tr(' · {0} available', M.rp(ci.available)) : '')}</div>}</div></div>
      {ci && (
        <div className={cx('card stack', ci.billLeft > 0 && ci.daysToDue <= 3 ? 'tint-rose' : 'tint-lavender')} style={{ gap: 8 }}>
          <div className="row between small"><span>{tr('This cycle · {0} – {1}', fmtShort(ci.start), fmtShort(ci.end))}</span><b className="tnum">{M.rp(Math.max(0, ci.cur))}</b></div>
          <div className="row between small"><span>{tr('Bill to pay · due {0}', fmtDay(ci.due))}</span><b className="tnum">{M.rp(ci.billLeft)}</b></div>
          {a.creditLimit ? <Bar pct={ci.owed / a.creditLimit} status={ci.owed / a.creditLimit > 0.8 ? 'warn' : 'ok'} /> : null}
          {ci.billLeft > 0 && <Button variant="primary" onClick={() => { onClose(); openTx({ type: 'transfer', toAccountId: a.id, amount: ci.billLeft, accountId: M.accounts().find((x) => x.type === 'bank')?.id, note: tr('{0} bill', a.name) }) }}>{tr('Pay the bill')}</Button>}
        </div>
      )}
      {g ? (
        <div className="card stack" style={{ gap: 8 }}>
          <div className="row between small"><span>{tr('Goal')} <b className="tnum">{M.rp(g.goal)}</b></span><b className="tnum">{M.hidden() ? '•••' : M.goalPct(g) + '%'}</b></div>
          <Bar pct={g.pct} />
          <span className="small muted tnum">{g.done ? tr('Goal reached') : tr('{0} to go', M.rp(g.left))}</span>
        </div>
      ) : sav && <button type="button" className="linkbtn" style={{ alignSelf: 'flex-start' }} onClick={() => onEdit(a)}>{tr('Set a goal')}</button>}
      {a.noAsset && <p className="small muted">{tr('Not counted in your net worth.')}</p>}
      <div className="actgrid">
        {sav && <button className="act" onClick={() => { onClose(); openTx({ type: 'transfer', accountId: spend, toAccountId: a.id }) }}><PiggyBank size={18} />{tr('Save up')}</button>}
        <button className="act" onClick={() => { onClose(); openTx({ type: 'expense', accountId: a.id }) }}><Minus size={18} />{tr('Expense')}</button>
        {!sav && <button className="act" onClick={() => { onClose(); openTx({ type: 'income', accountId: a.id }) }}><Plus size={18} />{tr('Income')}</button>}
        <button className="act" onClick={() => { onClose(); openTx({ type: 'transfer', accountId: a.id, toAccountId: sav ? spend : undefined }) }}><ArrowLeftRight size={18} />{sav ? tr('Take out') : tr('Transfer')}</button>
        <button className="act" onClick={() => setSetting(!setting)}><Scale size={18} />{a.type === 'invest' ? tr('Update value') : tr('Fix balance')}</button>
      </div>
      {setting && (
        <div className="card stack">
          <Field label={a.type === 'invest' ? tr('Current value') : a.type === 'credit' ? tr('Amount owed right now') : tr('Actual balance right now')} hint={tr('The difference is saved as an adjustment, not income or spending.')}>
            <AmountInput value={val} onChange={setVal} id="setbal" autoFocus />
          </Field>
          <Button variant="primary" onClick={doSet}>{tr('Update')}</Button>
        </div>
      )}
      <div className="section-head"><h2 className="h3 grow">{tr('Latest')}</h2><button className="linkbtn" onClick={() => { onClose(); go('history', { acc: a.id }) }}>{tr('All')}</button></div>
      {list.length ? <div className="list">{list.map((x) => <TxRow key={x.id} x={x} showDate />)}</div> : <p className="small muted">{tr('Nothing on this account yet.')}</p>}
      <div className="row gap8 wrap">
        <Button icon={<Pencil size={16} />} onClick={() => onEdit(a)}>{tr('Edit')}</Button>
        <Button variant="ghost" icon={<Archive size={16} />} onClick={() => { M.saveAccount({ ...a, archived: !a.archived }); toast(a.archived ? tr('Restored') : tr('Archived. History stays.')); onClose() }}>{a.archived ? tr('Restore') : tr('Archive')}</Button>
      </div>
    </Sheet>
  )
}

function AccountEdit({ a, onClose }: { a: Partial<M.Account>; onClose: () => void }) {
  const [name, setName] = useState(a.name || '')
  const [type, setType] = useState<M.AccType>(a.type || 'bank')
  const [tn, setTn] = useState(M.tone(a.tone))
  const [logo, setLogo] = useState(a.logo || '')
  const [init, setInit] = useState(a.id ? '' : '')
  const [cycle, setCycle] = useState(a.cycleDay || 15)
  const [due, setDue] = useState(a.dueDay || 2)
  const [limit, setLimit] = useState(a.creditLimit ? String(a.creditLimit) : '')
  const [goal, setGoal] = useState(a.goal ? String(a.goal) : '')
  const [asset, setAsset] = useState(!a.noAsset)
  const save = () => {
    if (!name.trim()) return toast(tr('Give it a name'), undefined, 'error')
    const rec = M.saveAccount({ ...a, name: name.trim(), type, tone: tn, logo: logo || undefined, cycleDay: type === 'credit' ? cycle : null, dueDay: type === 'credit' ? due : null, creditLimit: type === 'credit' ? M.parseAmount(limit) : undefined, goal: (type === 'savings' && M.parseAmount(goal)) || undefined, noAsset: asset ? undefined : true })
    if (!a.id && init) { const n = M.parseAmount(init); if (n) M.saveTx({ type: 'adjust', amount: type === 'credit' ? -n : n, accountId: rec.id, date: today(), note: 'Starting balance' }) }
    toast(a.id ? tr('Saved') : tr('Account added')); onClose()
  }
  const del = async () => {
    const n = M.txs().filter((x) => x.accountId === a.id || x.toAccountId === a.id).length
    if (n) { toast(tr('It has {0} transactions. Archive it instead to keep them.', n), undefined, 'error'); return }
    if (await ask({ title: tr('Delete {0}?', a.name), confirm: tr('Delete'), danger: true }) !== 'confirm') return
    remove('mAccounts', a.id!); toast(tr('Deleted')); onClose()
  }
  return (
    <Sheet open onClose={onClose} title={a.id ? tr('Edit account') : tr('New account')} footer={<div className="row gap8">{a.id && <Button variant="ghost" icon={<Trash2 size={18} />} aria-label={tr('Delete account')} onClick={del} />}<Button variant="primary" size="lg" block onClick={save}>{tr('Save')}</Button></div>}>
      <Field label={tr('Type')}><Chips label={tr('Type')} value={type} onChange={setType} options={M.ACC_TYPES.map((x) => ({ value: x.id, label: M.accType(x.id) }))} /></Field>
      <Field label={tr('Name')} htmlFor="a-name"><input id="a-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={type === 'invest' ? 'Bibit RDPU' : type === 'savings' ? 'Wedding' : 'Daily Life'} data-autofocus={!a.id || undefined} /></Field>
      <LogoPick a={{ name, type, tone: tn }} value={logo} onChange={setLogo} />
      {!logoSrc({ name, logo }) && <Field label={tr('Color')}>
        <div className="row gap8 wrap">{M.TONES.map((t) => <button key={t} type="button" className={cx('swatch', 'bg-' + t, tn === t && 'on')} aria-label={t} aria-pressed={tn === t} onClick={() => setTn(t)} />)}</div>
      </Field>}
      {!a.id && <Field label={type === 'credit' ? tr('Owed right now') : type === 'invest' ? tr('Current value') : tr('Balance right now')}><AmountInput value={init} onChange={setInit} id="a-init" /></Field>}
      {type === 'savings' && <Field label={tr('Savings goal')} hint={tr('Optional. Shows how far you are, in percent.')}><AmountInput value={goal} onChange={setGoal} id="a-goal" /></Field>}
      {type === 'credit' && <>
        <div className="grid2">
          <Field label={tr('Statement day')} htmlFor="a-cyc" hint={tr('Cycle starts on this date')}><input id="a-cyc" className="input tnum" type="number" min={1} max={28} value={cycle} onChange={(e) => setCycle(Math.min(28, Math.max(1, +e.target.value || 1)))} /></Field>
          <Field label={tr('Due day')} htmlFor="a-due"><input id="a-due" className="input tnum" type="number" min={1} max={28} value={due} onChange={(e) => setDue(Math.min(28, Math.max(1, +e.target.value || 1)))} /></Field>
        </div>
        <Field label={tr('Credit limit')} hint={tr('Optional')}><AmountInput value={limit} onChange={setLimit} id="a-limit" /></Field>
      </>}
      <SwitchRow label={tr('Count in asset')} sub={type === 'credit' ? tr('Turn off to leave this card out of your net worth') : tr('Turn off to leave this balance out of your net worth')} on={asset} set={setAsset} />
    </Sheet>
  )
}

// =========================== debts ===========================
function Debts() {
  const [open, setOpen] = useState<string | null>(null)
  const [add, setAdd] = useState(false)
  const [showClosed, setShowClosed] = useState(false)
  const t = M.debtTotals()
  const all = M.debts().map((d) => ({ d, s: M.debtState(d) }))
  const live = all.filter((x) => !x.s.closed).sort((a, b) => b.s.left - a.s.left)
  const closed = all.filter((x) => x.s.closed)
  return (
    <>
      <div className="tiles">
        <div className="tile tint-sage"><span className="eyebrow">{tr('Owed to you')}</span><span className="tile-title tnum">{M.rp(t.owedToMe)}</span><span className="tile-foot small ink2">{tr('{0} people', live.filter((x) => x.d.direction === 'lent').length)}</span></div>
        <div className="tile tint-rose"><span className="eyebrow">{tr('You owe')}</span><span className="tile-title tnum">{M.rp(t.iOwe)}</span><span className="tile-foot small ink2">{tr('{0} people', live.filter((x) => x.d.direction === 'borrowed').length)}</span></div>
      </div>
      <div className="row end"><Button variant="primary" icon={<Plus size={17} />} onClick={() => setAdd(true)}>{tr('New debt')}</Button></div>
      {live.length ? (
        <div className="list">
          {live.map(({ d, s }) => (
            <button key={d.id} className="li" onClick={() => setOpen(d.id)}>
              <span className={cx('ic', d.direction === 'lent' ? 'bg-sage' : 'bg-rose')}><HandCoins size={18} /></span>
              <span className="li-main"><span className="li-title">{d.person}</span><span className="li-sub">{d.direction === 'lent' ? tr('Owes you') : tr('You owe')}{s.settled ? tr(' · {0} paid back', M.rp(s.settled)) : ''}{d.due ? tr(' · due {0}', relIn(d.due)) : ''}</span></span>
              <span className={cx('tx-amt tnum', d.direction === 'lent' ? 'pos' : 'neg')}>{M.rp(s.left)}</span>
            </button>
          ))}
        </div>
      ) : <Empty icon={<HandCoins size={22} />} title={tr('No open debts')} body={tr('Track money you lent or borrowed. Paybacks move the right account too.')} />}
      {closed.length > 0 && <>
        <button className="linkbtn row gap4" onClick={() => setShowClosed(!showClosed)}>{tr('Settled')} ({closed.length}) <ChevronDown size={16} className={cx('acc-chev', showClosed && 'up')} /></button>
        {showClosed && <div className="list">{closed.map(({ d, s }) => <button key={d.id} className="li" onClick={() => setOpen(d.id)}><span className="ic bg-grey"><HandCoins size={18} /></span><span className="li-main"><span className="li-title done-text">{d.person}</span><span className="li-sub">{tr('Settled')}</span></span><span className="tx-amt tnum muted">{M.rp(s.principal)}</span></button>)}</div>}
      </>}
      {add && <NewDebt onClose={() => setAdd(false)} />}
      {open && <DebtSheet id={open} onClose={() => setOpen(null)} />}
    </>
  )
}

function NewDebt({ onClose }: { onClose: () => void }) {
  const [person, setPerson] = useState('')
  const [dir, setDir] = useState<'lent' | 'borrowed'>('lent')
  const [amt, setAmt] = useState('')
  const [acc, setAcc] = useState(M.accounts()[0]?.id || '')
  const [date, setDate] = useState(today())
  const [due, setDue] = useState('')
  const [note, setNote] = useState('')
  const save = () => {
    const n = M.parseAmount(amt)
    if (!person.trim() || !n || !acc) return toast(tr('Fill in the name, amount and account'), undefined, 'error')
    const existing = M.debts().find((d) => d.person.toLowerCase() === person.trim().toLowerCase() && d.direction === dir && !M.debtState(d).closed)
    const d = existing || put('mDebts', { id: uid(), person: person.trim(), direction: dir, note: note.trim(), due })
    M.saveTx({ type: 'debt', action: dir === 'lent' ? 'lend' : 'borrow', debtId: d.id, amount: n, accountId: acc, date, note: note.trim() })
    toast(existing ? tr('Added to {0}\'s debt', d.person) : tr('Debt saved')); onClose()
  }
  return (
    <Sheet open onClose={onClose} title={tr('New debt')} footer={<Button variant="primary" size="lg" block onClick={save}>{tr('Save')}</Button>}>
      <Segmented label={tr('Direction')} value={dir} onChange={setDir} options={[{ value: 'lent', label: tr('I lent') }, { value: 'borrowed', label: tr('I borrowed') }]} />
      <Field label={dir === 'lent' ? tr('Lent to') : tr('Borrowed from')} htmlFor="d-person"><input id="d-person" className="input" value={person} onChange={(e) => setPerson(e.target.value)} data-autofocus list="people" /></Field>
      <datalist id="people">{[...new Set(M.debts().map((d) => d.person))].map((p) => <option key={p} value={p} />)}</datalist>
      <AmountInput value={amt} onChange={setAmt} id="d-amount" />
      <AccountPick value={acc} onChange={setAcc} label={dir === 'lent' ? tr('Paid from') : tr('Received into')} allowCredit={false} />
      <div className="grid2"><DateField label={tr('Date')} value={date} onChange={(v) => setDate(v || today())} /><DateField label={tr('Pay back by')} value={due} onChange={setDue} placeholder={tr('No date')} /></div>
      <Field label={tr('Note')} htmlFor="d-note"><input id="d-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Sheet>
  )
}

function DebtSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const d = get<M.Debt>('mDebts', id)
  const [amt, setAmt] = useState('')
  const [acc, setAcc] = useState(M.accounts().find((a) => a.type !== 'credit')?.id || '')
  if (!d) return null
  const s = M.debtState(d)
  const pay = () => {
    const n = M.parseAmount(amt)
    if (!n) return toast(tr('Enter an amount'), undefined, 'error')
    M.saveTx({ type: 'debt', action: d.direction === 'lent' ? 'collect' : 'repay', debtId: d.id, amount: Math.min(n, s.left || n), accountId: acc, date: today() })
    toast(n >= s.left ? tr('Settled') : tr('Payment saved')); setAmt('')
  }
  const del = async () => {
    if (await ask({ title: tr('Delete {0}\'s debt?', d.person), body: tr('Its {0} entries go too, and balances move back.', s.entries.length), confirm: tr('Delete'), danger: true }) !== 'confirm') return
    for (const x of s.entries) M.deleteTx(x.id)
    remove('mDebts', d.id); toast(tr('Deleted')); onClose()
  }
  return (
    <Sheet open onClose={onClose} title={d.person} wide>
      <div className="calsum">
        <div><span className="eyebrow">{d.direction === 'lent' ? tr('Still owes you') : tr('You still owe')}</span><b className="tnum">{M.rp(s.left)}</b></div>
        <div><span className="eyebrow">{tr('Total')}</span><b className="tnum">{M.rp(s.principal)}</b></div>
        <div><span className="eyebrow">{tr('Paid back')}</span><b className="tnum">{M.rp(s.settled)}</b></div>
      </div>
      <Bar pct={s.principal ? s.settled / s.principal : 0} />
      {!s.closed && (
        <div className="card stack">
          <h3 className="h3">{d.direction === 'lent' ? tr('Got money back') : tr('Paid some back')}</h3>
          <AmountInput value={amt} onChange={setAmt} id="d-pay" />
          <div className="chips"><button className="chip" onClick={() => setAmt(String(s.left))}>{tr('All {0}', M.rpc(s.left))}</button></div>
          <AccountPick value={acc} onChange={setAcc} label={d.direction === 'lent' ? tr('Into') : tr('From')} allowCredit={false} />
          <Button variant="primary" onClick={pay}>{tr('Save payment')}</Button>
        </div>
      )}
      <div className="list">{s.entries.map((x) => <TxRow key={x.id} x={x} showDate />)}</div>
      <div className="row"><Button variant="ghost" icon={<Trash2 size={16} />} onClick={del}>{tr('Delete debt')}</Button></div>
    </Sheet>
  )
}
