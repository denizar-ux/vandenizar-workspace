// Business money only: what the freelance work brought in, what it cost, what is still owed.
// Personal spending has no place here.
import { useRef, useState } from 'preact/hooks';
import { Icon } from '../ui/Icon.jsx';
import { PageHeader, AddBtn, pickProject } from '../ui/parts.jsx';
import { Field, DateInput, MoneyInput, TextInput, Chips, Select, Segmented, Empty, copyText, fileToImage, openImagePreview } from '../ui/kit.jsx';
import { openOverlay, toast, confirmDialog, SheetHead, SheetBody, SheetFoot, useMedia, DESKTOP_Q } from '../ui/overlay.jsx';
import { navigate } from '../lib/router.js';
import { get, useStore } from '../lib/db.js';
import { today, fmtShort, fmtMonth, monthKey } from '../lib/date.js';
import { fmtMoney } from '../lib/money.js';
import { saveFile, saveMessage } from '../lib/files.js';
import * as M from '../lib/model.js';

export function FinancePage() {
  useStore();
  const cur = M.baseCurrency();
  const months = M.moneyMonths();
  const thisMonth = monthKey(today());
  const [mk, setMk] = useState(months.includes(thisMonth) ? thisMonth : months[months.length - 1] || thisMonth);
  const [tab, setTab] = useState('all');
  const sum = M.financeSummary(mk);
  const out = M.outstanding();
  const cats = M.expenseByCategory(mk);
  const catMax = cats.reduce((m, c) => Math.max(m, c.amount), 0);
  const rows = sum.rows.filter((r) => tab === 'all' || r.kind === tab);
  const m = (v) => fmtMoney(v, cur);
  // Only months that hold a record are offered, and the bars only draw once there are two.
  const recent = months.slice(-6);
  const barMax = recent.reduce((mx, k) => { const s = M.financeSummary(k); return Math.max(mx, s.income, s.expense); }, 0);

  return (
    <div class="page">
      <PageHeader title="Finance." sub="Freelance money only. Personal spending stays out of here."
        actions={<AddBtn label="Record money" onClick={() => openExpenseSheet()} />} />
      <div class="row gap-8 wrap">
        <button class="btn sm outline" onClick={() => copyText(M.monthSummaryText(mk), 'Month summary copied')}><Icon name="copy" size={15} />Copy the month</button>
        <button class="btn sm outline" onClick={async () => { const r = await saveFile('vandenizar-' + mk + '.csv', M.financeCsv(mk), 'text/csv'); const [msg, tone] = saveMessage(r, 'Saved vandenizar-' + mk + '.csv'); toast(msg, { tone }); }}><Icon name="download" size={15} />Export CSV</button>
      </div>

      {months.length > 1 && (
        <div class="chips scroll" role="group" aria-label="Month">
          {months.slice().reverse().map((k) => <button class={'chip' + (k === mk ? ' on' : '')} onClick={() => setMk(k)}>{fmtMonth(k + '-01')}</button>)}
        </div>
      )}

      <div class="fin-cards">
        <div class="bento t-sage"><span class="bento-label">In</span><span class="bento-money tnum">{m(sum.income)}</span><span class="bento-sub">{sum.rows.filter((r) => r.kind === 'income').length} payment{sum.rows.filter((r) => r.kind === 'income').length === 1 ? '' : 's'}</span></div>
        <div class="bento t-peach"><span class="bento-label">Out</span><span class="bento-money tnum">{m(sum.expense)}</span><span class="bento-sub">{sum.rows.filter((r) => r.kind === 'expense').length} expense{sum.rows.filter((r) => r.kind === 'expense').length === 1 ? '' : 's'}</span></div>
        <div class="bento fin-profit"><span class="bento-label">Profit</span><span class="bento-money tnum">{m(sum.profit)}</span><span class="bento-sub">{sum.expense === 0 ? 'no expense logged yet' : sum.income > 0 ? Math.round((sum.profit / sum.income) * 100) + '% margin' : 'nothing in yet'}</span></div>
        <a class="bento t-rose" href="#/invoices?status=open"><span class="bento-label">Still owed</span><span class="bento-money tnum">{m(out.total)}</span><span class="bento-sub">{out.overdueCount ? out.overdueCount + ' overdue' : out.count ? out.count + ' open invoice' + (out.count === 1 ? '' : 's') : 'all clear'}</span></a>
      </div>

      <div class="two-col fin-layout">
        <section class="block">
          <div class="block-head"><h2 class="block-title">Movements</h2>
            <Segmented options={[{ id: 'all', label: 'All' }, { id: 'income', label: 'In' }, { id: 'expense', label: 'Out' }]} value={tab} onChange={setTab} />
          </div>
          {rows.length ? <div class="list">{rows.map((r) => <MoneyRow key={r.key} r={r} cur={cur} />)}</div>
            : <Empty icon="wallet" title={'Nothing recorded in ' + fmtMonth(mk + '-01')} action={<button class="btn sm primary" onClick={() => openExpenseSheet()}>Record an expense</button>}>Income lands here on its own when you mark an invoice paid.</Empty>}
        </section>

        <aside class="col gap-12">
          {cats.length > 0 && (
            <section class="block">
              <div class="block-head"><h2 class="block-title">Out by category</h2></div>
              <div class="col gap-10">{cats.map((c) => (
                <div class="fin-cat">
                  <div class="row between"><span>{c.name}</span><span class="tnum strong">{m(c.amount)}</span></div>
                  <div class="fin-bar"><i style={{ width: Math.max(4, Math.round((c.amount / catMax) * 100)) + '%' }} /></div>
                </div>))}
              </div>
            </section>
          )}
          {recent.length > 1 && (
            <section class="block">
              <div class="block-head"><h2 class="block-title">In and out</h2><span class="count">{recent.length} month{recent.length === 1 ? '' : 's'}</span></div>
              <div class="fin-chart">{recent.map((k) => { const s = M.financeSummary(k); return (
                <div class="fin-col" title={fmtMonth(k + '-01') + ': in ' + m(s.income) + ', out ' + m(s.expense)}>
                  <div class="fin-stack">
                    <i class="in" style={{ height: Math.max(2, Math.round((s.income / (barMax || 1)) * 100)) + '%' }} />
                    <i class="out" style={{ height: Math.max(2, Math.round((s.expense / (barMax || 1)) * 100)) + '%' }} />
                  </div>
                  <span class="fin-x">{fmtMonth(k + '-01').split(' ')[0].slice(0, 3)}</span>
                </div>); })}
              </div>
              <div class="row gap-14 fin-legend"><span><i class="dot in" />In</span><span><i class="dot out" />Out</span></div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function MoneyRow({ r, cur }) {
  const project = r.projectId ? get('pmProjects', r.projectId) : null;
  const meta = [r.note, project?.name, r.clientId ? M.clientName(r.clientId) : null].filter(Boolean).join(' · ');
  const open = () => { if (r.fromInvoice) navigate('/invoices/' + r.invoiceId); else openExpenseSheet(get('ledger', r.ledgerId)); };
  return (
    <button type="button" class="list-row clickable" onClick={open}>
      <span class={'fin-ic ' + r.kind}><Icon name={r.kind === 'income' ? 'arrowDown' : 'arrowUp'} size={15} /></span>
      <div class="row-main"><div class="row-title">{r.title}</div><div class="row-meta">{fmtShort(r.date)}{meta ? ' · ' + meta : ''}</div></div>
      {r.fromInvoice && <span class="tag-quiet">from invoice</span>}
      <span class={'tnum strong' + (r.kind === 'income' ? ' good' : '')}>{r.kind === 'income' ? '+ ' : '− '}{fmtMoney(r.amount, cur)}</span>
    </button>
  );
}

// The one place an expense is written. Project detail only shows what was recorded here.
export function openExpenseSheet(rec, preset) { openOverlay((close) => <MoneySheet rec={rec} preset={preset} close={close} />, { kind: 'sheet' }); }
export function openIncomeSheet(preset) { openOverlay((close) => <MoneySheet rec={null} preset={{ kind: 'income', ...preset }} close={close} />, { kind: 'sheet' }); }

function MoneySheet({ rec, preset = {}, close }) {
  const cur = M.baseCurrency();
  const fileRef = useRef(null);
  const [x, setX] = useState(() => (rec ? { ...rec } : { kind: 'expense', date: today(), amount: '', category: '', projectId: null, note: '', method: '', receipt: '', ...preset }));
  const set = (ch) => setX({ ...x, ...ch });
  const project = x.projectId ? get('pmProjects', x.projectId) : null;
  const blockedIncome = x.kind === 'income' && x.projectId && M.projectHasInvoice(x.projectId);
  const save = (again) => {
    const amount = Math.round(+x.amount || 0);
    if (amount <= 0) return toast('Enter an amount above zero.', { tone: 'warn' });
    if (!x.date) return toast('Pick the date.', { tone: 'warn' });
    if (x.kind === 'expense' && !x.category) return toast('Pick a category.', { tone: 'warn' });
    if (blockedIncome) return toast('That project has an invoice. Mark the invoice paid instead.', { tone: 'warn' });
    M.saveLedger({ ...x, amount, currency: cur, clientId: project?.clientId || null });
    toast(rec ? 'Saved' : x.kind === 'income' ? 'Income recorded' : 'Expense recorded');
    // After a shoot there is rarely just one. Keep the sheet, the date and the project.
    if (again) { setX({ ...x, id: undefined, amount: '', note: '', receipt: '' }); const el = document.getElementById('fx-amt'); if (el) { el.value = ''; el.focus(); } return; }
    close();
  };
  const del = async () => {
    if (!rec) return;
    if (await confirmDialog({ title: 'Delete this record?', body: 'It stops counting toward profit.', confirmLabel: 'Delete', danger: true })) { M.trashLedger(rec.id); close(); toast('Deleted'); }
  };
  return (
    <>
      <SheetHead title={rec ? 'Edit record' : x.kind === 'income' ? 'Record income' : 'Record expense'} sub="Business money only" onClose={close} />
      <div class="row gap-8" style={{ padding: '0 24px 12px' }}>
        <button class={'chip' + (x.kind === 'expense' ? ' on' : '')} onClick={() => set({ kind: 'expense' })}>Out</button>
        <button class={'chip' + (x.kind === 'income' ? ' on' : '')} onClick={() => set({ kind: 'income' })}>In</button>
      </div>
      <SheetBody><div class="form">
        <Field label="Amount" htmlFor="fx-amt"><MoneyInput id="fx-amt" value={x.amount} currency={cur} onChange={(v) => set({ amount: v })} autoFocus={!rec} /></Field>
        {x.kind === 'expense' ? (
          <Field label="Category" hint="Required, so the totals stay readable."><Chips options={M.EXPENSE_CATEGORIES} value={x.category} onChange={(v) => set({ category: v })} /></Field>
        ) : (
          <div class="quiet-note">Income from an invoice records itself when you mark the invoice paid. Use this only for a job with no invoice.</div>
        )}
        <div class="form-row">
          <Field label="Date" htmlFor="fx-date"><DateInput id="fx-date" value={x.date} onChange={(v) => set({ date: v })} clearable={false} /></Field>
          <Field label="Paid with" htmlFor="fx-method"><Select id="fx-method" value={x.method} onChange={(v) => set({ method: v })} options={M.PAYMENT_METHODS} placeholder="Not set" /></Field>
        </div>
        <Field label={'Project' + (x.kind === 'expense' ? ' (optional)' : '')} hint={x.kind === 'expense' ? 'Linked expenses come off that project’s profit.' : null}>
          <button type="button" class={'pill clickable ' + (project ? 't-butter' : 't-plain')} onClick={() => pickProject({ onPick: (p) => set({ projectId: p ? p.id : null }) })}><Icon name="folder" size={15} />{project ? project.name : 'No project'}</button>
        </Field>
        {blockedIncome && <div class="status-banner t-rose"><Icon name="alert" size={18} /><div class="grow">That project already has an invoice. Mark the invoice paid so the payment is counted once.</div></div>}
        <Field label="Note" htmlFor="fx-note"><TextInput id="fx-note" value={x.note} onInput={(v) => set({ note: v })} placeholder="e.g. 2 light kits, one day" /></Field>
        <Field label="Receipt" hint="A photo beats remembering. Kept inside the app, shrunk before it is saved.">
          {x.receipt
            ? <div class="row gap-8">
                <button type="button" class="receipt-thumb" aria-label="Preview receipt" onClick={() => openImagePreview(x.receipt, { title: 'Receipt', onRemove: () => set({ receipt: '' }) })}><img src={x.receipt} alt="" /></button>
                <button type="button" class="btn sm ghost" onClick={() => set({ receipt: '' })}>Remove</button>
              </div>
            : <button type="button" class="pipe-add" onClick={() => fileRef.current && fileRef.current.click()}><Icon name="image" size={16} />Add a photo of the receipt</button>}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.currentTarget.files[0]; e.currentTarget.value = '';
            if (!f) return;
            try { set({ receipt: await fileToImage(f, 1100, 0.7) }); } catch { toast('Could not read that image. Try a JPG or PNG.', { tone: 'warn' }); }
          }} />
        </Field>
      </div></SheetBody>
      <SheetFoot>
        {rec ? <button class="btn ghost danger" onClick={del}>Delete</button> : <button class="btn ghost" onClick={close}>Cancel</button>}
        {!rec && <button class="btn outline" onClick={() => save(true)}>Save &amp; add another</button>}
        <button class="btn primary" onClick={() => save(false)}>{rec ? 'Save' : 'Record'}</button>
      </SheetFoot>
    </>
  );
}
