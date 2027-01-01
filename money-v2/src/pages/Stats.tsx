import React, { useState } from 'react'
import { Tag as TagIc, ArrowRight, Pencil, Trash2 } from 'lucide-react'
import * as M from '../lib/money'
import { today, addDays, startOfWeek, shiftYm, monthLabel, monthEnd, fmtShort, monthShort, daysInMonth, weekdays, diffDays, fmtDay } from '../lib/date'
import { useRoute, go, setQ } from '../lib/router'
import { pref, setPref } from '../lib/prefs'
import { PageHead, Stepper, Bar } from '../ui/Shell'
import { Segmented, Chips, Sheet, Button, Empty, toast, ask, cx } from '../ui/kit'
import { openTx } from '../ui/TxSheet'
import { SwitchRow } from './Budget'
import { Donut, Columns, TxRow, toneVar } from '../ui/parts'
import { CatIc } from '../ui/icons'
import { tr } from '../lib/i18n'

type Span = 'week' | 'month' | 'year'
function rangeOf(span: Span, ref: string): M.Range {
  if (span === 'week') { const s = startOfWeek(ref); return { start: s, end: addDays(s, 6) } }
  if (span === 'month') return { start: ref.slice(0, 7) + '-01', end: monthEnd(ref.slice(0, 7)) }
  return M.yearRange(ref.slice(0, 4))
}
const shift = (span: Span, ref: string, n: number) => span === 'week' ? addDays(ref, 7 * n) : span === 'month' ? shiftYm(ref.slice(0, 7), n) + '-01' : `${+ref.slice(0, 4) + n}-01-01`
const label = (span: Span, r: M.Range) => span === 'week' ? `${fmtShort(r.start)} – ${fmtShort(r.end)}` : span === 'month' ? monthLabel(r.start.slice(0, 7)) : r.start.slice(0, 4)

export default function Stats() {
  const route = useRoute()
  const [span, setSpan] = useState<Span>(pref('statSpan', 'month'))
  const [ref, setRef] = useState(today())
  const [kind, setKind] = useState<'out' | 'in'>('out')
  const [drill, setDrill] = useState<string | null>(null)
  const [tag, setTag] = useState<string | null>(route.q.tag || null)
  const r = rangeOf(span, ref)
  const prevR = rangeOf(span, shift(span, ref, -1))
  const s = M.stats(r), p = M.stats(prevR)
  const isNow = M.inRange(today(), r)
  const map = kind === 'out' ? s.byCat : s.inCat
  const totalK = kind === 'out' ? s.expense : s.income
  const parts = Object.entries(map).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([id, v]) => ({ id, value: v, tone: M.catTone(id) }))
  const delta = p.expense ? (s.expense - p.expense) / p.expense : null

  let cols: { key: string; label: string; out: number; inc?: number; hi?: boolean }[] = []
  if (span === 'week') cols = Array.from({ length: 7 }, (_, i) => { const d = addDays(r.start, i); return { key: d, label: weekdays()[i].slice(0, 1), out: s.byDay[d]?.out || 0, inc: s.byDay[d]?.in || 0, hi: d === today() } })
  else if (span === 'month') { const n = daysInMonth(r.start); cols = Array.from({ length: n }, (_, i) => { const d = addDays(r.start, i); return { key: d, label: (i + 1) % 5 === 0 || i === 0 ? String(i + 1) : '', out: s.byDay[d]?.out || 0, hi: d === today() } }) }
  else cols = Array.from({ length: 12 }, (_, i) => { const ym = `${r.start.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`; const m = M.stats({ start: ym + '-01', end: monthEnd(ym) }); return { key: ym, label: monthShort(ym).slice(0, 1), out: m.expense, inc: m.income, hi: ym === today().slice(0, 7) } })
  const days = span === 'year' ? (isNow ? diffDays(today(), r.start) + 1 : 365) : isNow ? diffDays(today(), r.start) + 1 : diffDays(r.end, r.start) + 1
  const top = M.txSorted().filter((x) => M.inRange(x.date, r) && x.type === 'expense').sort((a, b) => b.amount - a.amount).slice(0, 5)
  const tab = (route.q.tab as 'all' | 'tags') || 'all'
  const sheets = <>
    {drill && <DrillSheet id={drill} r={r} kind={kind} title={label(span, r)} onClose={() => setDrill(null)} />}
    {tag && <TagSheet name={tag} onClose={() => { setTag(null); if (route.q.tag) setQ({ tag: '' }) }} onRename={setTag} />}
  </>
  const tabs = <Segmented label={tr('Section')} className="seg-fit" value={tab} onChange={(v) => setQ({ tab: v })} options={[{ value: 'all', label: tr('Overview') }, { value: 'tags', label: tr('Tags'), count: M.allTags().length || undefined }]} />
  if (tab === 'tags') return (
    <main className="main wide">
      <PageHead eyebrow="Where it went" title={tr('Tags')} />
      <div className="stack" style={{ gap: 16 }}>{tabs}<TagsView onOpen={setTag} /></div>
      {sheets}
    </main>
  )

  return (
    <main className="main wide">
      <PageHead eyebrow="Where it went" title={tr('Stats')} />
      <div className="stack" style={{ gap: 16 }}>
        {tabs}
        <div className="row gap8 wrap between">
          <Segmented label={tr('Span')} className="seg-fit" value={span} onChange={(v) => { setSpan(v); setPref('statSpan', v); setRef(today()) }} options={[{ value: 'week', label: tr('Week') }, { value: 'month', label: tr('Month') }, { value: 'year', label: tr('Year') }]} />
          <Stepper label={label(span, r)} onPrev={() => setRef(shift(span, ref, -1))} onNext={() => setRef(shift(span, ref, 1))} onReset={() => setRef(today())} showReset={!isNow} />
        </div>

        <div className="stats-grid">
          <div className="stack">
            <div className="calsum">
              <div><span className="eyebrow">{tr('Spent')}</span><b className="tnum">{M.rp(s.expense)}</b>{delta != null && <span className={cx('xs tnum', delta > 0 ? 'neg' : 'pos')}>{tr('{0} {1}% vs last {2}', delta > 0 ? '▲' : '▼', Math.abs(Math.round(delta * 100)), tr(span))}</span>}</div>
              <div><span className="eyebrow">{tr('Income')}</span><b className="tnum pos">{M.rp(s.income)}</b></div>
              <div><span className="eyebrow">{s.net >= 0 ? tr('Left over') : tr('Short')}</span><b className={cx('tnum', s.net < 0 && 'neg')}>{M.rp(Math.abs(s.net))}</b>{s.income > 0 && s.net >= 0 && <span className="xs muted tnum">{tr('{0}% of income', Math.round((s.net / s.income) * 100))}</span>}</div>
            </div>

            <section className="card stack">
              <div className="row between wrap gap8"><h2 className="h3">{tr('By category')}</h2><Segmented label={tr('Kind')} value={kind} onChange={setKind} options={[{ value: 'out', label: tr('Spending') }, { value: 'in', label: tr('Income') }]} /></div>
              {parts.length ? <>
                <Donut parts={parts} center={M.rpc(totalK)} sub={kind === 'out' ? tr('spent') : tr('earned')} />
                <div className="legend-list">
                  {parts.map((x) => (
                    <button key={x.id} className="lrow" onClick={() => setDrill(x.id)}>
                      <CatIc id={x.id} size={16} />
                      <span className="grow">
                        <span className="row between"><span className="lrow-name">{M.catShort(x.id)}</span><span className="tnum small">{M.rp(x.value)}</span></span>
                        <span className="lbar"><span style={{ width: (x.value / parts[0].value) * 100 + '%', background: toneVar(x.tone) }} /></span>
                      </span>
                      <span className="xs muted tnum lpct">{Math.round((x.value / totalK) * 100)}%</span>
                    </button>
                  ))}
                </div>
              </> : <p className="muted small">{tr('Nothing {0} in this {1}.', kind === 'out' ? tr('spent') : tr('earned'), tr(span))}</p>}
            </section>
          </div>

          <div className="stack">
            <section className="card stack">
              <div className="row between"><h2 className="h3">{span === 'year' ? tr('Month by month') : tr('Day by day')}</h2><span className="small muted tnum">{tr('{0}/day avg', M.rpc(days ? s.expense / days : 0))}</span></div>
              <Columns cols={cols} onPick={span === 'year' ? (k) => { setSpan('month'); setRef(k + '-01') } : undefined} />
              {span === 'year' && <div className="legend xs muted"><span><span className="dot" style={{ background: 'var(--sage-s)' }} />{tr('Income')}</span><span><span className="dot" style={{ background: 'var(--ink)' }} />{tr('Spent')}</span><span>{tr('Tap a month to open it')}</span></div>}
            </section>

            {top.length > 0 && (
              <section className="stack">
                <div className="section-head"><h2 className="h2 grow">{tr('Biggest expenses')}</h2></div>
                <div className="list">{top.map((x) => <TxRow key={x.id} x={x} showDate />)}</div>
              </section>
            )}
          </div>
        </div>
      </div>
      {sheets}
    </main>
  )
}

function DrillSheet({ id, r, kind, title, onClose }: { id: string; r: M.Range; kind: 'out' | 'in'; title: string; onClose: () => void }) {
  const list = M.txSorted().filter((x) => M.inRange(x.date, r) && (kind === 'out' ? M.spendOf(x) > 0 && M.topCatId(M.spendCat(x)) === id : x.type === 'income' && M.topCatId(x.catId) === id))
  const total = list.reduce((s, x) => s + (kind === 'out' ? M.spendOf(x) : x.amount), 0)
  const subs: Record<string, number> = {}
  for (const x of list) { const k = kind === 'out' ? M.spendCat(x) : x.catId || id; subs[k] = (subs[k] || 0) + (kind === 'out' ? M.spendOf(x) : x.amount) }
  const subList = Object.entries(subs).sort((a, b) => b[1] - a[1])
  return (
    <Sheet open onClose={onClose} title={M.catShort(id)} wide>
      <p className="muted tnum">{title} · {M.rp(total)} · {list.length === 1 ? tr('1 entry') : tr('{0} entries', list.length)}</p>
      {subList.length > 1 && (
        <div className="card stack" style={{ gap: 10 }}>
          {subList.map(([sid, v]) => (
            <div key={sid} className="stack" style={{ gap: 4 }}>
              <div className="row between small"><span>{sid === id ? tr('No sub-category') : M.catShort(sid)}</span><span className="tnum">{M.rp(v)}</span></div>
              <Bar pct={v / subList[0][1]} />
            </div>
          ))}
        </div>
      )}
      <div className="list">{list.map((x) => <TxRow key={x.id} x={x} showDate />)}</div>
      <Button onClick={() => { onClose(); go('history', { cat: id }) }}>{tr('Open in History')} <ArrowRight size={16} /></Button>
    </Sheet>
  )
}

type TagSpan = 'all' | 'year' | 'month'
function TagsView({ onOpen }: { onOpen: (name: string) => void }) {
  const [span, setSpan] = useState<TagSpan>('all')
  const t0 = today()
  const list = M.tagTotals(span === 'all' ? undefined : span === 'year' ? M.yearRange(t0.slice(0, 4)) : M.periodRange('month'))
  const max = Math.max(1, ...list.map((x) => x.out))
  const active = M.settings().activeTag.toLowerCase()
  if (!M.allTags().length) return <Empty icon={<TagIc size={22} />} title={tr('No tags yet')} body={tr('Tap Add tag when you log something, like Bali trip or Lebaran. Every entry with that tag adds up here.')} action={<Button variant="primary" onClick={() => openTx({ type: 'expense' })}>{tr('Log an expense')}</Button>} />
  return (
    <>
      <Chips label={tr('Period')} value={span} onChange={setSpan} options={[{ value: 'all', label: tr('All time') }, { value: 'year', label: tr('This year') }, { value: 'month', label: tr('This month') }]} />
      {list.length ? (
        <div className="list taglist">
          {list.map((x) => (
            <button key={x.key} type="button" className="li" onClick={() => onOpen(x.name)}>
              <span className="ic ic-blue"><TagIc size={19} /></span>
              <span className="li-main">
                <span className="row between gap8"><span className="li-title">#{x.name}</span><span className="tx-amt tnum">{M.rp(x.out)}</span></span>
                <span className="lbar"><span style={{ width: M.hidden() ? 0 : (x.out / max) * 100 + '%' }} /></span>
                <span className="li-sub">{x.count === 1 ? tr('1 entry') : tr('{0} entries', x.count)} · {x.first === x.last ? fmtShort(x.first) : `${fmtShort(x.first)} – ${fmtShort(x.last)}`}{x.key === active ? tr(' · added to new entries') : ''}</span>
              </span>
            </button>
          ))}
        </div>
      ) : <p className="muted small">{tr('No tagged entries in this period.')}</p>}
    </>
  )
}

function TagSheet({ name, onClose, onRename }: { name: string; onClose: () => void; onRename: (n: string) => void }) {
  const info = M.tagIndex()[name.toLowerCase()]
  const list = M.txSorted().filter((x) => M.hasTag(x, name))
  const active = M.settings().activeTag.toLowerCase() === name.toLowerCase()
  const [edit, setEdit] = useState<string | null>(null)
  const byCat: Record<string, number> = {}
  for (const x of list) { const v = M.spendOf(x); if (v) { const c = M.topCatId(M.spendCat(x)); byCat[c] = (byCat[c] || 0) + v } }
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1])
  const undo = (old: M.Tx[]) => ({ label: tr('Undo'), run: () => M.importTxs(old) })
  const rename = () => {
    const n = M.normTag(edit || '')
    if (!n) return toast(tr('Give it a name'), undefined, 'error')
    if (n !== name) { const old = M.renameTag(name, n); onRename(n); toast(tr('Renamed to #{0}', n), undo(old)) }
    setEdit(null)
  }
  const drop = async () => {
    if (await ask({ title: tr('Remove #{0}?', name), body: tr('It comes off every entry. The entries themselves stay.'), confirm: tr('Remove tag'), danger: true }) !== 'confirm') return
    const old = M.renameTag(name, ''); onClose(); toast(tr('Tag removed'), undo(old))
  }
  return (
    <Sheet open onClose={onClose} title={'#' + name} wide guard={false}>
      {!info ? <Empty title={tr('No entries with this tag')} /> : <>
        <div className="tagtotal"><span className="muted">{tr('Total spent')}</span><b className="tnum">{M.rp(info.out)}</b><span className="small muted tnum">{info.count === 1 ? tr('1 entry') : tr('{0} entries', info.count)} · {info.first === info.last ? fmtShort(info.first) : `${fmtShort(info.first)} – ${fmtShort(info.last)}`}{info.in > 0 ? tr(' · income {0}', M.rp(info.in)) : ''}</span></div>
        {cats.length > 0 && (
          <div className="card stack" style={{ gap: 10 }}>
            {cats.map(([c, v]) => (
              <div key={c} className="stack" style={{ gap: 4 }}>
                <div className="row between small"><span>{M.catShort(c)}</span><span className="tnum">{M.rp(v)}</span></div>
                <Bar pct={v / cats[0][1]} />
              </div>
            ))}
          </div>
        )}
        <div className="list">{list.map((x) => <TxRow key={x.id} x={x} showDate />)}</div>
        <SwitchRow label={tr('Add to new entries')} sub={tr('Handy during a trip: everything you log gets this tag until you turn it off.')} on={active} set={(v) => { M.setSettings({ activeTag: v ? name : '' }); toast(v ? tr('New entries get #{0}', name) : tr('Auto-tag off')) }} />
        {edit != null
          ? <div className="row gap8 reveal"><input id="tag-name" className="input grow" autoFocus value={edit} onChange={(e) => setEdit(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') rename() }} aria-label={tr('Tag name')} /><Button variant="primary" onClick={rename}>{tr('Save')}</Button></div>
          : <div className="row gap8 wrap"><Button icon={<Pencil size={16} />} onClick={() => setEdit(name)}>{tr('Rename')}</Button><Button variant="ghost" icon={<Trash2 size={16} />} onClick={drop}>{tr('Remove tag')}</Button></div>}
      </>}
    </Sheet>
  )
}
