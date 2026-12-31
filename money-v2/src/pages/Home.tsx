import React, { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronRight, Eye, EyeOff, ReceiptText, Tag as TagIc, SkipForward, Wallet, AlertCircle, Repeat, CreditCard, TrendingUp, Plus, Bell } from 'lucide-react'
import * as M from '../lib/money'
import { today, addDays, fmtDay, relDay, relIn, monthLabel, monthShort, diffDays, shiftYm, monthEnd, daysInMonth } from '../lib/date'
import { go } from '../lib/router'
import { pref, setPref } from '../lib/prefs'
import { store } from '../lib/store'
import { pushSupported, pushOn, enablePush } from '../lib/push'
import { TopBar, toggleHidden } from '../ui/Shell'
import { Button, toast, cx, Menu } from '../ui/kit'
import { openTx } from '../ui/TxSheet'
import { TxRow } from '../ui/parts'
import { CatIc, CatArt } from '../ui/icons'
import { Glyph } from '../ui/glyphs'
import { openBalances, needsBalances } from '../ui/Balances'

/** Six months of spending as bars; tap a month to read it. */
function SpendingBars({ ym }: { ym: string }) {
  const [sel, setSel] = useState(5)
  const months = Array.from({ length: 6 }, (_, i) => {
    const m = shiftYm(ym, i - 5)
    const s = M.stats({ start: m + '-01', end: monthEnd(m) })
    return { m, out: s.expense, inc: s.income }
  })
  const max = Math.max(1, ...months.map((x) => x.out))
  const cur = months[sel], prev = months[sel - 1]
  const hide = M.hidden()
  // A finished month compares with the whole month before it; the running month with the same stretch of last month, from day 7.
  let delta: number | null = null, against = ''
  if (sel < 5) { if (prev && prev.out) { delta = (cur.out - prev.out) / prev.out; against = monthShort(prev.m) } } else {
    const dayN = +today().slice(8), pm = shiftYm(ym, -1)
    const same = M.spentIn({ start: pm + '-01', end: `${pm}-${String(Math.min(dayN, daysInMonth(pm + '-01'))).padStart(2, '0')}` })
    if (dayN >= 7 && same > 0) { delta = (cur.out - same) / same; against = 'this point last month' }
  }
  return (
    <section className="card barcard">
      <div className="barhead">
        <div>
          <div className="small muted">{monthLabel(cur.m)}{sel === 5 ? ', spent so far' : ', spent'}</div>
          <div className="bigfig tnum">{M.rp(cur.out)}</div>
          <div className="small muted tnum">Income {M.rp(cur.inc)}{delta != null && isFinite(delta) && !hide ? ` · ${Math.abs(Math.round(delta * 100))}% ${delta > 0 ? 'more' : 'less'} than ${against}` : ''}</div>
        </div>
        <button type="button" className="linkbtn see" onClick={() => go('stats')}>Stats</button>
      </div>
      <div className="mbars" role="group" aria-label="Spending per month">
        {months.map((x, i) => (
          <button key={x.m} type="button" className={cx('mbar', i === sel && 'on')} onClick={() => setSel(i)} aria-pressed={i === sel} aria-label={`${monthLabel(x.m)}: spent ${M.rp(x.out)}`}>
            <span className="mbar-col"><span style={{ height: hide ? '40%' : Math.max(3, (x.out / max) * 100) + '%' }} /></span>
            <span>{monthShort(x.m)}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

function Categories({ range }: { range: M.Range }) {
  const ref = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const [more, setMore] = useState(true)
  const st = M.stats(range)
  const over = new Set(M.budgets().filter((b) => b.catId && M.budgetState(b).active && M.budgetState(b).status === 'over').map((b) => M.topCatId(b.catId)))
  const cats = M.catsOf('expense')
  const measure = () => {
    const el = ref.current; if (!el) return
    const m = el.scrollWidth - el.clientWidth
    setMore(m > 4); setAt(m > 4 ? el.scrollLeft / m : 0)
  }
  useEffect(() => { measure(); window.addEventListener('resize', measure); return () => window.removeEventListener('resize', measure) }, [cats.length])
  return (
    <section className="cats">
      <div className="section-head"><h2 className="h2 grow">Categories</h2><button type="button" className="linkbtn see" onClick={() => go('settings', { open: 'cats' })}>Edit</button></div>
      <div className="cattiles" ref={ref} onScroll={measure}>
        {cats.map((c) => (
          <button key={c.id} type="button" className="ctile" onClick={() => openTx({ type: 'expense', catId: c.id })} aria-label={`Log ${c.name}${over.has(c.id) ? ', over budget' : ''}`}>
            <span className="ctile-ic"><CatArt id={c.id} size={36} />{over.has(c.id) && <span className="ctile-over">Over</span>}</span>
            <span className="ctile-name">{c.name}</span>
            <span className="ctile-amt tnum">{st.byCat[c.id] ? M.rp(st.byCat[c.id]) : 'Nothing yet'}</span>
          </button>
        ))}
        <button type="button" className="ctile" onClick={() => openTx({ type: 'income' })} aria-label="Log income">
          <span className="ctile-ic"><Glyph icon="briefcase" size={36} /></span><span className="ctile-name">Income</span><span className="ctile-amt tnum">{st.income ? M.rp(st.income) : 'Nothing yet'}</span>
        </button>
        <button type="button" className="ctile" onClick={() => openTx({ type: 'transfer' })} aria-label="Log a transfer">
          <span className="ctile-ic"><Glyph icon="transfer" size={36} /></span><span className="ctile-name">Transfer</span><span className="ctile-amt">Between accounts</span>
        </button>
      </div>
      {more && <span className="catdots only-phone" aria-hidden><span style={{ transform: `translateX(${at * 22}px)` }} /></span>}
    </section>
  )
}

export default function Home() {
  const [, tick] = useState(0)
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(i) }, [])
  const [nudge, setNudge] = useState(() => pushSupported() && !pushOn() && !pref('nudgeOff', false))
  // One tap turns it on here; Settings explains the cases where that can't work (an iPhone browser tab, for one).
  const turnOn = async () => {
    if (!pushSupported()) { go('settings', { open: 'remind' }); return }
    try { await enablePush(); setNudge(false); toast(`Reminder is on, every evening at ${M.settings().remindTime.replace(':', '.')}`) } catch (e: any) { toast(e?.message || 'That didn\'t work', undefined, 'error') }
  }
  const t0 = today(), ym = t0.slice(0, 7)
  const st = M.settings()
  const range = M.periodRange('month')
  const month = M.stats(range)
  const total = M.budgets().find((b) => !b.catId && b.period === 'month')
  const tb = total ? M.budgetState(total) : null
  const alerts = M.budgets().filter((b) => b.catId).map((b) => ({ b, s: M.budgetState(b) })).filter((x) => x.s.active && x.s.status !== 'ok')
  const al = M.allowance()
  const tot = M.totals()
  const card = M.accounts().find((a) => a.type === 'credit')
  const ci = card ? M.cardInfo(card) : null
  const due = M.dueList(addDays(t0, 7))
  const autos = M.recurs().filter((r) => r.auto && !r.paused).map((r) => ({ r, date: M.nextDue(r) })).filter((x) => x.date && x.date <= addDays(t0, 7)).sort((a, b) => a.date!.localeCompare(b.date!)) as { r: M.Recur; date: string }[]
  const recent = M.txSorted().slice(0, 5)
  const tag = st.activeTag ? M.tagIndex()[st.activeTag.toLowerCase()] : null
  const subs = M.recurs().filter((r) => r.sub && !r.paused)
  const hide = M.hidden()
  const noAcc = !M.accounts().length
  const needBal = needsBalances()

  // The account on the card: the daily-spending one, else the first that isn't a card.
  const main = al?.acc || M.accounts().find((a) => a.type !== 'credit' && a.type !== 'invest') || M.accounts()[0]
  const mainBal = main ? M.balances()[main.id] || 0 : 0
  const todayLine = noAcc ? 'Add an account to get started'
    : needBal ? 'Set your balance to see a daily amount'
    : al ? (al.leftToday >= 0 ? `${M.rp(al.leftToday)} left to spend today` : `${M.rp(-al.leftToday)} over today's ${M.rp(al.perDay)}`)
    : `${M.accounts().length} account${M.accounts().length > 1 ? 's' : ''}, ${M.rp(tot.net)} in total`

  const budgetBig = tb ? (tb.left >= 0 ? `${M.rp(tb.left)} left` : `${M.rp(-tb.left)} over`) : `${M.rp(month.expense)} spent`
  const budgetNote = tb ? (hide ? 'Budget' : `${Math.round(tb.pct * 100)}% of budget used`) : 'Set a budget'
  const toBudget = () => (tb ? go('budget') : go('budget', { new: '1' }))
  const barW = hide || !tb ? 0 : Math.min(100, tb.pct * 100)

  return (
    <main className="main bk-home">
      <header className="bk-head">
        <TopBar />
        <p className="hello">Hello, <b>{st.name || 'there'}</b></p>
        <div className="heads">
          <section className="bcard" aria-label={main ? `${main.name} balance` : 'Balance'}>
            <div className="bcard-top">
              <button type="button" className="bcard-acc" onClick={() => go('accounts')}>{main?.name || 'Accounts'} <ChevronRight size={16} strokeWidth={2.6} /></button>
              <span className="tnum">{todayLine}</span>
            </div>
            <div className="bcard-body">
              <span className="muted">Balance</span>
              <div className="bcard-bal">
                <span className="tnum">{M.rp(mainBal)}</span>
                <button type="button" className="iconbtn" aria-label={hide ? 'Show amounts' : 'Hide amounts'} aria-pressed={hide} onClick={toggleHidden}>{hide ? <EyeOff size={25} /> : <Eye size={25} />}</button>
              </div>
              {noAcc ? <button type="button" className="bcard-link" onClick={() => go('accounts', { new: '1' })}><Plus size={21} />Add an account</button>
                : needBal ? <button type="button" className="bcard-link" onClick={openBalances}><Wallet size={21} />Set your balances</button>
                : <button type="button" className="bcard-link" onClick={() => go('history')}><ReceiptText size={21} />See transactions</button>}
            </div>
          </section>
          <section className="bpanel only-web" aria-label={`${monthLabel(ym)} budget`}>
            <div className="bpanel-top">
              <div><span>{tb ? `${monthLabel(ym)} budget` : `Spent in ${monthLabel(ym)}`}</span><strong className="tnum">{tb ? budgetBig : M.rp(month.expense)}</strong></div>
              <button type="button" onClick={toBudget}>{tb ? 'See budgets' : 'Set a budget'}</button>
            </div>
            <div className="bpanel-bar"><span className={cx(tb && tb.left < 0 && !hide && 'over')} style={{ width: barW + '%' }} /></div>
            <span className="bpanel-note tnum">{tb ? `${M.rp(tb.spent)} of ${M.rp(total!.amount)} used${tb.left > 0 ? `, ${M.rp(tb.perDay)} a day for ${tb.daysLeft} day${tb.daysLeft > 1 ? 's' : ''}` : ''}` : 'A monthly limit shows what is safe to spend each day.'}</span>
            <div className="bpanel-acts">
              <button type="button" onClick={() => openTx({ type: 'income' })}>Income</button>
              <button type="button" onClick={() => openTx({ type: 'transfer' })}>Transfer</button>
              <button type="button" onClick={() => go('budget', { tab: 'recurring' })}>Recurring</button>
            </div>
          </section>
        </div>
      </header>

      <div className="bk-sheet">
        <button type="button" className="bstrip only-phone" onClick={toBudget}>
          <span className="bstrip-row tnum"><b>{budgetBig}</b><span>{budgetNote}</span></span>
          {tb && <span className="bstrip-bar"><span className={cx(tb.left < 0 && !hide && 'over')} style={{ width: barW + '%' }} /></span>}
        </button>

        <Categories range={range} />

        {(alerts.length > 0 || tag || nudge) && (
          <div className="stack notes">
            {alerts.length === 1 && alerts.map(({ b, s }) => (
              <button key={b.id} type="button" className="banner tap tint-peach" onClick={() => go('budget')}>
                <AlertCircle size={19} /><span className="grow tnum"><b>{M.budgetName(b)}</b> {s.status === 'over' ? `is ${M.rp(-s.left)} over its ${M.PERIOD_LABEL[b.period].toLowerCase()} budget` : `has ${M.rp(s.left)} left for ${s.daysLeft} day${s.daysLeft > 1 ? 's' : ''}`}</span><ArrowRight size={17} />
              </button>
            ))}
            {alerts.length > 1 && (
              <button type="button" className="banner tap tint-peach" onClick={() => go('budget')}>
                <AlertCircle size={19} /><span className="grow"><b>{alerts.length} budgets running low:</b> {alerts.map((x) => M.budgetName(x.b)).join(', ')}</span><ArrowRight size={17} />
              </button>
            )}
            {tag && (
              <button type="button" className="banner tap tint-lavender" onClick={() => go('stats', { tag: tag.name })}>
                <TagIc size={19} /><span className="grow tnum">New entries get <b>#{tag.name}</b>, {M.rp(tag.out)} so far</span><ArrowRight size={17} />
              </button>
            )}
            {nudge && store.mode === 'web' && (
              <div className="banner tint-cyan nudge">
                <Bell size={19} /><span className="grow">Want a reminder each evening to log your day?</span>
                <button type="button" className="linkbtn" onClick={turnOn}>Turn on</button>
                <button type="button" className="linkbtn quiet" style={{ minWidth: 44 }} onClick={() => { setPref('nudgeOff', true); setNudge(false) }}>No</button>
              </div>
            )}
          </div>
        )}

        <div className="homegrid">
          <div className="stack">
            {(due.length > 0 || autos.length > 0) && (
              <section className="stack tight">
                <div className="section-head"><h2 className="h2 grow">Coming up</h2><button type="button" className="linkbtn see" onClick={() => go('budget', { tab: 'recurring' })}>All recurring</button></div>
                <div className="list">
                  {due.map(({ r, date }) => {
                    const late = date < t0
                    return (
                      <div key={r.id} className="li duerow">
                        <button type="button" className="due-main" aria-label={`Log ${r.name}`} onClick={() => openTx({ due: { r, date } })}>
                          <CatIc id={r.type === 'transfer' ? 'fee' : r.catId} />
                          <span className="li-main"><span className="li-title">{r.name}</span><span className={cx('li-sub', late && 'late-t')}>{late ? `${diffDays(t0, date)} day${diffDays(t0, date) > 1 ? 's' : ''} late` : relDay(date)}, tap to log</span></span>
                          <span className={cx('tx-amt tnum', r.type === 'income' && 'pos')}>{M.rp(r.amount)}</span>
                        </button>
                        <Menu label={`More for ${r.name}`} items={[{ label: 'Skip this time', icon: <SkipForward size={17} />, onSelect: () => { M.skipRecur(r, date); toast(`Skipped ${r.name} for ${fmtDay(date)}`) } }]} />
                      </div>
                    )
                  })}
                  {autos.map(({ r, date }) => (
                    <button key={r.id + date} type="button" className="li" onClick={() => go('budget', { tab: 'recurring' })}>
                      <CatIc id={r.type === 'transfer' ? 'fee' : r.catId} />
                      <span className="li-main"><span className="li-title">{r.name}</span><span className="li-sub">{relDay(date)}, logs itself</span></span>
                      <span className={cx('tx-amt tnum', r.type === 'income' && 'pos')}>{r.type === 'income' ? '+' : ''}{M.rp(r.amount)}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            <section className="stack tight">
              <div className="section-head"><h2 className="h2 grow">Latest</h2>{recent.length > 0 && <button type="button" className="linkbtn see" onClick={() => go('history')}>See all</button>}</div>
              {recent.length ? <div className="list">{recent.map((x) => <TxRow key={x.id} x={x} showDate />)}</div> : (
                <div className="today-empty"><p>Nothing logged yet. Tap a category above to add your first one.</p>{!noAcc && <Button variant="primary" onClick={() => openTx({ type: 'expense' })}>Log an expense</Button>}</div>
              )}
            </section>
          </div>
          <div className="stack">
            <section className="stack tight">
              <div className="section-head"><h2 className="h2 grow">Your money</h2></div>
              <div className="list">
                <button type="button" className="li" onClick={() => go('accounts')}>
                  <span className="ic ic-blue"><Wallet size={20} /></span>
                  <span className="li-main"><span className="li-title">Net worth</span><span className="li-sub tnum">Cash {M.rpc(tot.cash)}{tot.invest !== 0 ? `, invested ${M.rpc(tot.invest)}` : ''}{tot.cardDebt > 0 ? `, card −${M.rpc(tot.cardDebt)}` : ''}</span></span>
                  <span className={cx('tx-amt tnum', tot.net < 0 && 'neg')}>{M.rp(tot.net)}</span>
                </button>
                {ci && card && (
                  <button type="button" className="li" onClick={() => go('accounts', { acc: card.id })}>
                    <span className="ic ic-blue"><CreditCard size={20} /></span>
                    <span className="li-main"><span className="li-title">{card.name}</span><span className={cx('li-sub', ci.billLeft > 0 && ci.daysToDue <= 3 && 'late-t')}>{ci.billLeft > 0 ? `Bill due ${relIn(ci.due)}` : ci.owed ? 'This cycle so far' : 'Nothing owed'}</span></span>
                    <span className="tx-amt tnum">{M.rp(ci.billLeft || ci.owed)}</span>
                  </button>
                )}
                <button type="button" className="li" onClick={() => go('budget', { tab: 'recurring' })}>
                  <span className="ic ic-blue"><Repeat size={20} /></span>
                  <span className="li-main"><span className="li-title">Subscriptions</span><span className="li-sub">{subs.length} active</span></span>
                  <span className="tx-amt tnum">{M.rp(subs.reduce((s, r) => s + M.monthlyCost(r), 0))}<span className="xs muted">a month</span></span>
                </button>
                <button type="button" className="li" onClick={() => go('stats')}>
                  <span className="ic ic-blue"><TrendingUp size={20} /></span>
                  <span className="li-main"><span className="li-title">Income this month</span><span className="li-sub tnum">{month.net >= 0 ? 'Saved' : 'Short'} {M.rp(Math.abs(month.net))}</span></span>
                  <span className="tx-amt tnum pos">{M.rp(month.income)}</span>
                </button>
              </div>
            </section>
            <SpendingBars ym={ym} />
          </div>
        </div>
      </div>
    </main>
  )
}
