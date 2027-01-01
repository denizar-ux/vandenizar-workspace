import React, { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronRight, Eye, EyeOff, ReceiptText, Tag as TagIc, SkipForward, Wallet, AlertCircle, Repeat, CreditCard, TrendingUp, Plus, Bell } from 'lucide-react'
import * as M from '../lib/money'
import { today, addDays, fmtDay, relDay, relIn, monthLabel, monthShort, diffDays, shiftYm, monthEnd, daysInMonth } from '../lib/date'
import { go } from '../lib/router'
import { pref, setPref } from '../lib/prefs'
import { store } from '../lib/store'
import { pushSupported, pushOn, enablePush } from '../lib/push'
import { TopBar, toggleHidden } from '../ui/Shell'
import { Button, toast, cx, Menu, useCount } from '../ui/kit'
import { openTx } from '../ui/TxSheet'
import { TxRow } from '../ui/parts'
import { CatIc, CatArt, AccIc } from '../ui/icons'
import { logoSrc } from '../lib/logos'
import { Glyph } from '../ui/glyphs'
import { Hap } from '../lib/haptics'
import { useLastBackup } from '../lib/backup'
import { openBalances, needsBalances } from '../ui/Balances'
import { tr } from '../lib/i18n'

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
    if (dayN >= 7 && same > 0) { delta = (cur.out - same) / same; against = tr('this point last month') }
  }
  return (
    <section className="card barcard">
      <div className="barhead">
        <div>
          <div className="small muted">{monthLabel(cur.m)}{sel === 5 ? tr(', spent so far') : tr(', spent')}</div>
          <div className="bigfig tnum">{M.rp(cur.out)}</div>
          <div className="small muted tnum">{tr('Income {0}{1}', M.rp(cur.inc), delta != null && isFinite(delta) && !hide ? tr(' · {0}% {1} than {2}', Math.abs(Math.round(delta * 100)), delta > 0 ? tr('more') : tr('less'), against) : '')}</div>
        </div>
        <button type="button" className="linkbtn see" onClick={() => go('stats')}>{tr('Stats')}</button>
      </div>
      <div className="mbars" role="group" aria-label={tr('Spending per month')}>
        {months.map((x, i) => (
          <button key={x.m} type="button" className={cx('mbar', i === sel && 'on')} onClick={() => setSel(i)} aria-pressed={i === sel} aria-label={tr('{0}: spent {1}', monthLabel(x.m), M.rp(x.out))}>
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
      <div className="section-head"><h2 className="h2 grow">{tr('Categories')}</h2><button type="button" className="linkbtn see" onClick={() => go('settings', { open: 'cats' })}>{tr('Edit')}</button></div>
      <div className="cattiles" ref={ref} onScroll={measure}>
        {cats.map((c) => (
          <button key={c.id} type="button" className="ctile" onClick={() => openTx({ type: 'expense', catId: c.id })} aria-label={tr('Log {0}{1}', M.catName(c), over.has(c.id) ? tr(', over budget') : '')}>
            <span className="ctile-ic"><CatArt id={c.id} size={36} />{over.has(c.id) && <span className="ctile-over">{tr('Over')}</span>}</span>
            <span className="ctile-name">{M.catName(c)}</span>
            <span className="ctile-amt tnum">{st.byCat[c.id] ? M.rp(st.byCat[c.id]) : tr('Nothing yet')}</span><Hap />
          </button>
        ))}
        <button type="button" className="ctile" onClick={() => openTx({ type: 'income' })} aria-label={tr('Log income')}>
          <span className="ctile-ic"><Glyph icon="briefcase" size={36} /></span><span className="ctile-name">{tr('Income')}</span><span className="ctile-amt tnum">{st.income ? M.rp(st.income) : tr('Nothing yet')}</span><Hap />
        </button>
        <button type="button" className="ctile" onClick={() => openTx({ type: 'transfer' })} aria-label={tr('Log a transfer')}>
          <span className="ctile-ic"><Glyph icon="transfer" size={36} /></span><span className="ctile-name">{tr('Transfer')}</span><span className="ctile-amt">{tr('Between accounts')}</span><Hap />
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
    try { await enablePush(); setNudge(false); toast(tr('Reminder is on, every evening at {0}', M.settings().remindTime.replace(':', '.'))) } catch (e: any) { toast(e?.message || tr('That didn\'t work'), undefined, 'error') }
  }
  const t0 = today(), ym = t0.slice(0, 7)
  const st = M.settings()
  const range = M.periodRange('month')
  const month = M.stats(range)
  const total = M.budgets().find((b) => !b.catId && b.period === 'month')
  const tb = total ? M.budgetState(total) : null
  const alerts = M.budgets().filter((b) => b.catId).map((b) => ({ b, s: M.budgetState(b) })).filter((x) => x.s.active && x.s.status !== 'ok')
  const tot = M.totals()
  const card = M.accounts().find((a) => a.type === 'credit')
  const ci = card ? M.cardInfo(card) : null
  const due = M.dueList(addDays(t0, 7))
  const autos = M.recurs().filter((r) => r.auto && !r.paused).map((r) => ({ r, date: M.nextDue(r) })).filter((x) => x.date && x.date <= addDays(t0, 7)).sort((a, b) => a.date!.localeCompare(b.date!)) as { r: M.Recur; date: string }[]
  const tags = M.allTags()
  const [bak] = useLastBackup()
  const bakFailed = !!bak && !bak.ok && st.backup !== false
  const recent = M.txSorted().slice(0, 5)
  const tag = st.activeTag ? M.tagIndex()[st.activeTag.toLowerCase()] : null
  const subs = M.recurs().filter((r) => r.sub && !r.paused)
  const hide = M.hidden()
  const noAcc = !M.accounts().length
  const needBal = needsBalances()
  const counted = M.accounts().filter((a) => !a.noAsset).length

  // The card shows everything together, the same number as Net worth on the Accounts page.
  const shownBal = useCount(tot.net), shownLeft = useCount(tb ? Math.abs(tb.left) : month.expense)
  const balText = M.rp(shownBal), cut = balText.indexOf('Rp') + 2, balCur = balText.slice(0, cut), balNum = balText.slice(cut)
  const budgetBig = tb ? (tb.left >= 0 ? tr('{0} left', M.rp(shownLeft)) : tr('{0} over', M.rp(shownLeft))) : tr('{0} spent', M.rp(shownLeft))
  const budgetNote = tb ? (hide ? tr('Budget') : tr('{0}% of budget used', Math.round(tb.pct * 100))) : tr('Set a budget')
  const toBudget = () => (tb ? go('budget') : go('budget', { new: '1' }))
  const barW = hide || !tb ? 0 : Math.min(100, tb.pct * 100)

  return (
    <main className="main bk-home">
      <header className="bk-head">
        <TopBar />
        <div className="heads">
          <section className="bal" aria-label={tr('Total balance')}>
            <p className="hello">{tr('Hello,')} <b>{st.name || 'Denizar'}</b></p>
            <div className="bal-l">{tr('Total balance')}<button type="button" className="iconbtn" aria-label={hide ? tr('Show amounts') : tr('Hide amounts')} aria-pressed={hide} onClick={toggleHidden}>{hide ? <EyeOff size={20} /> : <Eye size={20} />}</button></div>
            <div className={cx('bal-n tnum', balText.length > 13 && 'long')}><span>{balCur}</span>{balNum}</div>
            <div className="glass">
              <div className="glass-f">
                <button type="button" className="glass-a" onClick={() => go('accounts')}>
                  <span className="grow"><b>{tr('Accounts')}</b><span>{noAcc ? tr('Add an account to get started') : tr('{0} account{1} combined', counted, counted === 1 ? '' : 's')}</span></span>
                  <span className="glass-l" aria-hidden>{M.accounts().filter((a, i, l) => l.findIndex((b) => (logoSrc(b) || b.id) === (logoSrc(a) || a.id)) === i).sort((a, b) => +!logoSrc(a) - +!logoSrc(b)).slice(0, 4).map((a) => <AccIc key={a.id} a={a} size={15} />)}</span><ChevronRight size={18} />
                </button>
                {noAcc ? <button type="button" className="glass-b" onClick={() => go('accounts', { new: '1' })}><Plus size={19} />{tr('Add an account')}</button>
                  : needBal ? <button type="button" className="glass-b" onClick={openBalances}><Wallet size={19} />{tr('Set your balances')}</button>
                  : <button type="button" className="glass-b" onClick={() => go('history')}><ReceiptText size={19} />{tr('See transactions')}</button>}
              </div>
            </div>
          </section>
          <section className="bpanel only-web" aria-label={tr('{0} budget', monthLabel(ym))}>
            <div className="bpanel-top">
              <div><span>{tb ? tr('{0} budget', monthLabel(ym)) : tr('Spent in {0}', monthLabel(ym))}</span><strong className="tnum">{tb ? budgetBig : M.rp(month.expense)}</strong></div>
              <button type="button" onClick={toBudget}>{tb ? tr('See budgets') : tr('Set a budget')}</button>
            </div>
            <div className="bpanel-bar"><span className={cx(tb && tb.left < 0 && !hide && 'over')} style={{ width: barW + '%' }} /></div>
            <span className="bpanel-note tnum">{tb ? tr('{0} of {1} used{2}', M.rp(tb.spent), M.rp(total!.amount), tb.left > 0 ? tr(', {0} a day for {1} day{2}', M.rp(tb.perDay), tb.daysLeft, tb.daysLeft > 1 ? 's' : '') : '') : tr('A monthly limit shows what is safe to spend each day.')}</span>
            <div className="bpanel-acts">
              <button type="button" onClick={() => openTx({ type: 'income' })}>{tr('Income')}</button>
              <button type="button" onClick={() => openTx({ type: 'transfer' })}>{tr('Transfer')}</button>
              <button type="button" onClick={() => go('budget', { tab: 'recurring' })}>{tr('Recurring')}</button>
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

        {(alerts.length > 0 || tag || nudge || bakFailed) && (
          <div className="stack notes">
            {alerts.length === 1 && alerts.map(({ b, s }) => (
              <button key={b.id} type="button" className="banner tap tint-peach" onClick={() => go('budget')}>
                <AlertCircle size={19} /><span className="grow tnum"><b>{M.budgetName(b)}</b> {s.status === 'over' ? tr('is {0} over its {1} budget', M.rp(-s.left), M.periodLabel(b.period).toLowerCase()) : tr('has {0} left for {1} day{2}', M.rp(s.left), s.daysLeft, s.daysLeft > 1 ? 's' : '')}</span><ArrowRight size={17} />
              </button>
            ))}
            {alerts.length > 1 && (
              <button type="button" className="banner tap tint-peach" onClick={() => go('budget')}>
                <AlertCircle size={19} /><span className="grow"><b>{tr('{0} budgets running low:', alerts.length)}</b> {alerts.map((x) => M.budgetName(x.b)).join(', ')}</span><ArrowRight size={17} />
              </button>
            )}
            {tag && (
              <button type="button" className="banner tap tint-lavender" onClick={() => go('stats', { tag: tag.name })}>
                <TagIc size={19} /><span className="grow tnum">{tr('New entries get')} <b>#{tag.name}</b>{tr(', {0} so far', M.rp(tag.out))}</span><ArrowRight size={17} />
              </button>
            )}
            {bakFailed && (
              <button type="button" className="banner tap tint-peach" onClick={() => go('settings', { open: 'backup' })}>
                <AlertCircle size={19} /><span className="grow">{tr('The last daily backup did not go through')}</span><ArrowRight size={17} />
              </button>
            )}
            {nudge && store.mode === 'web' && (
              <div className="banner tint-cyan nudge">
                <Bell size={19} /><span className="grow">{tr('Want a reminder each evening to log your day?')}</span>
                <button type="button" className="linkbtn" onClick={turnOn}>{tr('Turn on')}</button>
                <button type="button" className="linkbtn quiet" style={{ minWidth: 44 }} onClick={() => { setPref('nudgeOff', true); setNudge(false) }}>{tr('No')}</button>
              </div>
            )}
          </div>
        )}

        <div className="homegrid">
          <div className="stack">
            {(due.length > 0 || autos.length > 0) && (
              <section className="stack tight">
                <div className="section-head"><h2 className="h2 grow">{tr('Coming up')}</h2><button type="button" className="linkbtn see" onClick={() => go('budget', { tab: 'recurring' })}>{tr('All recurring')}</button></div>
                <div className="list">
                  {due.map(({ r, date }) => {
                    const late = date < t0
                    return (
                      <div key={r.id} className="li duerow">
                        <button type="button" className="due-main" aria-label={tr('Log {0}', r.name)} onClick={() => openTx({ due: { r, date } })}>
                          <CatIc id={r.type === 'transfer' ? 'fee' : r.catId} />
                          <span className="li-main"><span className="li-title">{r.name}</span><span className={cx('li-sub', late && 'late-t')}>{tr('{0}, tap to log', late ? tr('{0} day{1} late', diffDays(t0, date), diffDays(t0, date) > 1 ? 's' : '') : relDay(date))}</span></span>
                          <span className={cx('tx-amt tnum', r.type === 'income' && 'pos')}>{M.rp(r.amount)}</span>
                        </button>
                        <Menu label={tr('More for {0}', r.name)} items={[{ label: tr('Skip this time'), icon: <SkipForward size={17} />, onSelect: () => { M.skipRecur(r, date); toast(tr('Skipped {0} for {1}', r.name, fmtDay(date))) } }]} />
                      </div>
                    )
                  })}
                  {autos.map(({ r, date }) => (
                    <button key={r.id + date} type="button" className="li" onClick={() => go('budget', { tab: 'recurring' })}>
                      <CatIc id={r.type === 'transfer' ? 'fee' : r.catId} />
                      <span className="li-main"><span className="li-title">{r.name}</span><span className="li-sub">{tr('{0}, logs itself', relDay(date))}</span></span>
                      <span className={cx('tx-amt tnum', r.type === 'income' && 'pos')}>{r.type === 'income' ? '+' : ''}{M.rp(r.amount)}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            <section className="stack tight">
              <div className="section-head"><h2 className="h2 grow">{tr('Latest')}</h2>{recent.length > 0 && <button type="button" className="linkbtn see" onClick={() => go('history')}>{tr('See all')}</button>}</div>
              {recent.length ? <div className="list">{recent.map((x) => <TxRow key={x.id} x={x} showDate />)}</div> : (
                <div className="today-empty"><p>{tr('Nothing logged yet. Tap a category above to add your first one.')}</p>{!noAcc && <Button variant="primary" onClick={() => openTx({ type: 'expense' })}>{tr('Log an expense')}</Button>}</div>
              )}
            </section>
          </div>
          <div className="stack">
            <section className="stack tight">
              <div className="section-head"><h2 className="h2 grow">{tr('Your money')}</h2></div>
              <div className="list">
                <button type="button" className="li" onClick={() => go('accounts')}>
                  <span className="ic ic-blue"><Wallet size={20} /></span>
                  <span className="li-main"><span className="li-title">{tr('Net worth')}</span><span className="li-sub tnum">{tr('Cash {0}{1}{2}', M.rpc(tot.cash), (tot.savings !== 0 ? tr(', savings {0}', M.rpc(tot.savings)) : '') + (tot.invest !== 0 ? tr(', invested {0}', M.rpc(tot.invest)) : ''), tot.cardDebt > 0 ? tr(', card −{0}', M.rpc(tot.cardDebt)) : '')}</span></span>
                  <span className={cx('tx-amt tnum', tot.net < 0 && 'neg')}>{M.rp(tot.net)}</span>
                </button>
                {ci && card && (
                  <button type="button" className="li" onClick={() => go('accounts', { acc: card.id })}>
                    <span className="ic ic-blue"><CreditCard size={20} /></span>
                    <span className="li-main"><span className="li-title">{card.name}</span><span className={cx('li-sub', ci.billLeft > 0 && ci.daysToDue <= 3 && 'late-t')}>{ci.billLeft > 0 ? tr('Bill due {0}', relIn(ci.due)) : ci.owed ? tr('This cycle so far') : tr('Nothing owed')}</span></span>
                    <span className="tx-amt tnum">{M.rp(ci.billLeft || ci.owed)}</span>
                  </button>
                )}
                <button type="button" className="li" onClick={() => go('budget', { tab: 'recurring' })}>
                  <span className="ic ic-blue"><Repeat size={20} /></span>
                  <span className="li-main"><span className="li-title">{tr('Subscriptions')}</span><span className="li-sub">{tr('{0} active', subs.length)}</span></span>
                  <span className="tx-amt tnum">{M.rp(subs.reduce((s, r) => s + M.monthlyCost(r), 0))}<span className="xs muted">{tr('a month')}</span></span>
                </button>
                {tags.length > 0 && (
                  <button type="button" className="li" onClick={() => go('stats', { tab: 'tags' })}>
                    <span className="ic ic-blue"><TagIc size={20} /></span>
                    <span className="li-main"><span className="li-title">{tr('Tags')}</span><span className="li-sub">{tags.slice(0, 3).map((x) => '#' + x.name).join(', ')}</span></span>
                    <span className="tx-amt tnum">{M.rp(tags[0].out)}<span className="xs muted">#{tags[0].name}</span></span>
                  </button>
                )}
                <button type="button" className="li" onClick={() => go('stats')}>
                  <span className="ic ic-blue"><TrendingUp size={20} /></span>
                  <span className="li-main"><span className="li-title">{tr('Income this month')}</span><span className="li-sub tnum">{month.net >= 0 ? tr('Left over') : tr('Short')} {M.rp(Math.abs(month.net))}</span></span>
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
