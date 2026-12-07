import { useEffect, useState } from 'preact/hooks';
import { Icon } from '../ui/Icon.jsx';
import { Field, TextInput, TextArea, Segmented, MoneyInput, Empty, copyText } from '../ui/kit.jsx';
import { openOverlay, openMenu, toast, confirmDialog, SheetHead, SheetBody, SheetFoot } from '../ui/overlay.jsx';
import { PageHeader, BackBar, AddBtn, StagePill, InvoicePill, workspaceLabel } from '../ui/parts.jsx';
import { navigate, back } from '../lib/router.js';
import { get, put, patch, remove, uid, useStore } from '../lib/db.js';
import { fmtShort, fmtFull, isoOf, today, diffDays } from '../lib/date.js';
import { fmtMoney } from '../lib/money.js';
import * as M from '../lib/model.js';
import { openProjectSheet } from './projects.jsx';
import { createInvoiceAndOpen } from './invoices.jsx';

export function openClientSheet(id, onSaved) { openOverlay((close) => <ClientSheet id={id} onSaved={onSaved} close={close} />, { kind: 'sheet' }); }
function ClientSheet({ id, onSaved, close }) {
  const ex = id ? get('clients', id) : null;
  const [c, setC] = useState(() => (ex ? { ...ex } : { name: '', pic: '', email: '', phone: '', address: '', notes: '', value: '' }));
  const set = (ch) => setC({ ...c, ...ch });
  const save = () => {
    const name = c.name.trim();
    if (!name) return toast('Add the client or brand name.', { tone: 'warn' });
    const dup = M.liveClients().find((x) => x.name.trim().toLowerCase() === name.toLowerCase() && x.id !== ex?.id);
    if (dup && !ex) { toast(dup.name + ' already exists. Using that one.'); close(); onSaved ? onSaved(dup) : navigate('/clients/' + dup.id); return; }
    const saved = put('clients', { ...c, name, id: ex?.id || uid(), archived: ex?.archived || false });
    toast(ex ? 'Client saved' : 'Client added');
    close();
    if (onSaved) onSaved(saved); else if (!ex) navigate('/clients/' + saved.id);
  };
  return (
    <>
      <SheetHead title={ex ? 'Edit client' : 'New client'} onClose={close} />
      <SheetBody><div class="form">
        <Field label="Client or brand" htmlFor="cl-name"><TextInput id="cl-name" value={c.name} onInput={(v) => set({ name: v })} placeholder="e.g. Wardah" autoFocus={!ex} /></Field>
        <Field label="PIC / contact person" htmlFor="cl-pic"><TextInput id="cl-pic" value={c.pic} onInput={(v) => set({ pic: v })} placeholder="Name of your contact" /></Field>
        <div class="form-row">
          <Field label="Email" htmlFor="cl-email"><TextInput id="cl-email" type="email" inputMode="email" value={c.email} onInput={(v) => set({ email: v })} /></Field>
          <Field label="Phone / WhatsApp" htmlFor="cl-phone"><TextInput id="cl-phone" type="tel" inputMode="tel" value={c.phone} onInput={(v) => set({ phone: v })} placeholder="08…" /></Field>
        </div>
        <Field label="Deal value estimate (optional)" htmlFor="cl-value" hint="For a prospect with no project yet. Once there is an invoice, the real figure wins."><MoneyInput id="cl-value" value={c.value} currency={M.settings().defaultCurrency} onChange={(v) => set({ value: v })} /></Field>
        <Field label="Billing address (optional)" htmlFor="cl-addr"><TextArea id="cl-addr" value={c.address} onInput={(v) => set({ address: v })} minRows={2} /></Field>
        <Field label="Notes" htmlFor="cl-notes"><TextArea id="cl-notes" value={c.notes} onInput={(v) => set({ notes: v })} placeholder="How they like to work, brand guidelines" /></Field>
      </div></SheetBody>
      <SheetFoot><button class="btn ghost" onClick={close}>Cancel</button><button class="btn primary" onClick={save}>{ex ? 'Save' : 'Add client'}</button></SheetFoot>
    </>
  );
}

export function ClientsPage() {
  useStore();
  const [q, setQ] = useState('');
  const [view, setView] = useState('pipeline');
  const [allDone, setAllDone] = useState(false);
  const cur = M.settings().defaultCurrency;

  if (view === 'archived') return <ArchivedClients q={q} setQ={setQ} view={view} setView={setView} />;
  if (view === 'recap') return <ClientRecap q={q} setQ={setQ} view={view} setView={setView} cur={cur} />;

  let deals = M.pipelineDeals();
  if (q.trim()) {
    const t = q.toLowerCase();
    deals = deals.filter((d) => [d.client?.name, d.client?.pic, d.client?.email, d.client?.phone, d.project?.name].some((x) => (x || '').toLowerCase().includes(t)));
  }
  // Done would pile up for ever, so it shows the recent stretch and says how many it is holding back.
  const recent = (d) => {
    if (d.column !== 'done' || allDone) return true;
    const when = d.project && (d.project.completedAt ? isoOf(d.project.completedAt) : d.project.deadlineDate || d.project.shootDate);
    return !when || diffDays(today(), when) <= M.DONE_WINDOW_DAYS;
  };
  const hiddenDone = deals.filter((d) => d.column === 'done' && !recent(d)).length;
  const cols = M.CLIENT_STAGES.map((st) => ({ ...st, items: deals.filter((d) => d.column === st.id && recent(d)).sort((a, b) => (M.dealValue(b) - M.dealValue(a))) }));

  return (
    <div class="page">
      <PageHeader title="Client." sub="One card per job, so a repeat client can sit in two columns at once."
        actions={<AddBtn label="New client" onClick={() => openClientSheet()} />} />
      <div class="row gap-8">
        <div class="search-box grow"><Icon name="search" size={17} /><input id="cl-q" value={q} placeholder="Search client, PIC, project" onInput={(e) => setQ(e.currentTarget.value)} /></div>
        <ViewSwitch view={view} setView={setView} />
      </div>
      {!deals.length ? (
        <section class="sheet-surface"><Empty icon="users" title={q ? 'Nothing matches' : 'No clients yet'} action={!q && <button class="btn sm primary" onClick={() => openClientSheet()}>Add a client</button>} /></section>
      ) : (
        <div class="pipe">
          {cols.map((col) => (
            <section class="pipe-col" key={col.id} aria-label={col.label}>
              <div class="pipe-head"><span class="pipe-title">{col.label}</span><span class="pipe-count">{col.items.length}</span></div>
              {col.items.length > 0 && <div class="pipe-sum tnum">{fmtMoney(col.items.reduce((n, d) => n + M.dealValue(d), 0), cur)}</div>}
              <div class="pipe-body">
                {col.items.map((d) => <DealCard key={d.key} d={d} cur={cur} />)}
                {!col.items.length && <div class="pipe-empty">Nothing here.</div>}
                {col.id === 'prospect' && <button class="pipe-add" onClick={() => openClientSheet()}><Icon name="plus" size={15} />New prospect</button>}
                {col.id === 'done' && hiddenDone > 0 && <button class="pipe-add" onClick={() => setAllDone(true)}>Show {hiddenDone} older</button>}
                {col.id === 'done' && allDone && <button class="pipe-add" onClick={() => setAllDone(false)}>Last {M.DONE_WINDOW_DAYS} days only</button>}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

const VIEWS = [{ id: 'pipeline', label: 'Pipeline' }, { id: 'recap', label: 'Recap' }, { id: 'archived', label: 'Archived' }];
const ViewSwitch = ({ view, setView }) => <Segmented options={VIEWS} value={view} onChange={setView} />;

// One row per client: how many jobs, how they are going, and what the client has been worth.
function ClientRecap({ q, setQ, view, setView, cur }) {
  let rows = M.clientRecaps();
  if (q.trim()) { const t = q.toLowerCase(); rows = rows.filter((r) => [r.client.name, r.client.pic].some((x) => (x || '').toLowerCase().includes(t))); }
  const tot = rows.reduce((a, r) => ({ jobs: a.jobs + r.jobs, paid: a.paid + r.paid, outstanding: a.outstanding + r.outstanding }), { jobs: 0, paid: 0, outstanding: 0 });
  const m = (v) => fmtMoney(v, cur);
  return (
    <div class="page">
      <PageHeader title="Client." sub="What each client has been worth, and what is still hanging." />
      <div class="row gap-8">
        <div class="search-box grow"><Icon name="search" size={17} /><input id="cl-q" value={q} placeholder="Search client or PIC" onInput={(e) => setQ(e.currentTarget.value)} /></div>
        <ViewSwitch view={view} setView={setView} />
      </div>
      {!rows.length ? <section class="sheet-surface"><Empty icon="users" title="No clients yet" /></section> : (
        <section class="sheet-surface flush"><div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Client</th><th class="num">Jobs</th><th>Running</th><th class="num">Received</th><th class="num">Still owed</th><th>Since</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr class="clickable" key={r.client.id} onClick={() => navigate('/clients/' + r.client.id)}>
                <td class="strong">{r.client.name}</td>
                <td class="num">{r.jobs}</td>
                <td class="muted">{[r.prospect ? r.prospect + ' prospect' : null, r.running ? r.running + ' running' : null, r.done ? r.done + ' done' : null].filter(Boolean).join(' · ') || '—'}</td>
                <td class="num">{m(r.paid)}</td>
                <td class={'num' + (r.outstanding > 0 ? ' bad strong' : '')}>{r.outstanding > 0 ? m(r.outstanding) : '—'}</td>
                <td class="muted">{r.first ? fmtShort(r.first) : '—'}</td>
              </tr>))}
            <tr><td class="strong">Total</td><td class="num strong">{tot.jobs}</td><td /><td class="num strong">{m(tot.paid)}</td><td class="num strong">{tot.outstanding > 0 ? m(tot.outstanding) : '—'}</td><td /></tr>
          </tbody>
        </table></div></section>
      )}
    </div>
  );
}

function ArchivedClients({ q, setQ, view, setView }) {
  let list = M.liveClients().filter((c) => c.archived);
  if (q.trim()) { const t = q.toLowerCase(); list = list.filter((c) => [c.name, c.pic, c.email, c.phone].some((x) => (x || '').toLowerCase().includes(t))); }
  list.sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div class="page narrow">
      <PageHeader title="Client." actions={<AddBtn label="New client" onClick={() => openClientSheet()} />} />
      <div class="row gap-8">
        <div class="search-box grow"><Icon name="search" size={17} /><input id="cl-q" value={q} placeholder="Search name, PIC, email, phone" onInput={(e) => setQ(e.currentTarget.value)} /></div>
        <ViewSwitch view={view} setView={setView} />
      </div>
      <section class="sheet-surface">
        {list.length ? <div class="list">{list.map((c) => (
          <a class="list-row clickable" href={'#/clients/' + c.id}>
            <span class="avatar-sm">{(c.name[0] || '?').toUpperCase()}</span>
            <div class="row-main"><div class="row-title">{c.name}</div><div class="row-meta">{c.pic || 'Archived'}</div></div>
            <Icon name="chevronRight" size={16} class="muted" />
          </a>))}</div> : <Empty icon="users" title="No archived clients" />}
      </section>
    </div>
  );
}

const doneTag = (state) => state === 'unpaid' ? <span class="tag t-butter">Unpaid</span>
  : <span class="tag t-sage">{state === 'paid' ? 'Paid' : 'Delivered'}</span>;

function DealCard({ d, cur }) {
  const { project: p, client: c, column } = d;
  const amount = M.dealValue(d);
  const overdue = M.dealOverdue(d);
  const step = p ? M.projectStep(p) : M.clientStep(c);
  const stepLabel = (M.PROSPECT_STEPS.find((x) => x.id === step) || M.PROSPECT_STEPS[0]).label;
  const href = p ? '#/projects/' + p.id : '#/clients/' + c.id;
  const when = p && (p.shootDate || p.deadlineDate);
  return (
    <div class="pipe-card">
      <div class="pipe-tags">
        {column === 'prospect' ? <span class="tag t-lavender">{stepLabel}</span>
          : column === 'deal' && p ? <span class="tag t-butter">{M.projectStageLabel(p)}</span>
          : column === 'done' && !overdue ? doneTag(M.dealPayState(d)) : null}
        {overdue && <span class="tag t-rose">Overdue</span>}
        {!p && <span class="tag t-plain">No project yet</span>}
      </div>
      <a class="pipe-name" href={href}>{p ? p.name : c.name}</a>
      <div class="pipe-meta">{[p && c ? c.name : p ? 'No client' : c.pic, when ? fmtShort(when) : null].filter(Boolean).join(' · ')}</div>
      {amount > 0 && <div class="pipe-amt tnum">{fmtMoney(amount, cur)}</div>}
      <button type="button" class="pipe-move" onClick={(e) => dealMenu(e, d)}>Move<Icon name="chevronDown" size={14} /></button>
    </div>
  );
}

function dealMenu(e, d) {
  const { project: p, client: c } = d;
  const title = p ? p.name : c.name;
  if (!p) {
    // A prospect with no project yet: the steps move it along, winning it creates the job.
    openMenu(e, [
      ...M.PROSPECT_STEPS.map((s) => ({ label: 'Prospect · ' + s.label, icon: M.clientStep(c) === s.id ? 'check' : 'chevronRight', onSelect: () => { M.setClientStep(c.id, s.id); toast('Moved to Prospect · ' + s.label); } })),
      { divider: true },
      { label: 'Won, make it a project', icon: 'folder', onSelect: () => openProjectSheet({ clientId: c.id }) },
    ], { title });
    return;
  }
  const col = M.dealColumn(p);
  openMenu(e, [
    ...M.PROSPECT_STEPS.map((s) => ({ label: 'Prospect · ' + s.label, icon: col === 'prospect' && M.projectStep(p) === s.id ? 'check' : 'chevronRight', onSelect: () => { M.setProjectStep(p.id, s.id); toast('Moved to Prospect · ' + s.label); } })),
    { divider: true },
    { label: 'Deal, work starts', icon: col === 'deal' ? 'check' : 'handshake', onSelect: () => { M.moveDeal(p, 'deal'); toast('Moved to Deal'); } },
    { label: 'Done, delivered', icon: col === 'done' ? 'check' : 'archive', onSelect: () => { M.moveDeal(p, 'done'); toast('Moved to Done'); } },
    { divider: true },
    { label: 'Open project', icon: 'folder', onSelect: () => navigate('/projects/' + p.id) },
  ], { title });
}

function ClientRecapStrip({ id, cur }) {
  const r = M.clientRecap(id);
  if (!r.jobs && !r.paid && !r.outstanding) return null;
  const m = (v) => fmtMoney(v, cur);
  return (
    <div class="sum-grid" style={{ margin: '4px 0 14px' }}>
      <div><span>Jobs</span><b class="tnum">{r.jobs}</b></div>
      <div><span>Running</span><b class="tnum">{r.running}{r.prospect ? ' +' + r.prospect + ' prospect' : ''}</b></div>
      <div><span>Done</span><b class="tnum">{r.done}</b></div>
      <div><span>Received</span><b class="tnum">{m(r.paid)}</b></div>
      <div><span>Still owed</span><b class="tnum">{m(r.outstanding)}</b></div>
      <div><span>Since</span><b class="tnum">{r.first ? fmtShort(r.first) : '—'}</b></div>
    </div>
  );
}

export function ClientDetail({ id }) {
  useStore();
  const c = get('clients', id);
  useEffect(() => { if (c) M.touchRecent('client', id); }, [id]);
  if (!c || c.deletedAt) return <div class="page narrow"><BackBar onBack={() => back('/clients')} /><Empty icon="users" title="Client not found" /></div>;
  const m = M.clientMoney(id);
  const cur = M.settings().defaultCurrency;
  const del = async () => {
    if (m.projects.length || m.invoices.length) { if (await confirmDialog({ title: 'This client has history', body: m.projects.length + ' project(s) and ' + m.invoices.length + ' invoice(s) point to ' + c.name + '. Archive instead?', confirmLabel: 'Archive client' })) { patch('clients', id, { archived: true }); toast('Archived'); } return; }
    if (await confirmDialog({ title: 'Delete ' + c.name + '?', body: 'No projects or invoices use this client. This cannot be undone.', confirmLabel: 'Delete', danger: true })) { remove('clients', id); toast('Client deleted'); back('/clients'); }
  };
  const wa = c.phone && /^[\d+\s-]+$/.test(c.phone) ? 'https://wa.me/' + c.phone.replace(/\D/g, '').replace(/^0/, '62') : '';
  return (
    <div class="page">
      <BackBar onBack={() => back('/clients')} right={<>
        <button class="btn sm outline" onClick={() => openClientSheet(id)}><Icon name="edit" size={15} />Edit</button>
        <button class="icon-btn ghost" aria-label="Client actions" onClick={(e) => openMenu(e, [
          { label: 'New project', icon: 'folder', onSelect: () => openProjectSheet({ clientId: id }) },
          { label: 'New invoice', icon: 'file', onSelect: () => createInvoiceAndOpen({ clientId: id }) },
          c.archived ? { label: 'Restore', icon: 'restore', onSelect: () => patch('clients', id, { archived: false }) } : { label: 'Archive', icon: 'archive', onSelect: () => { patch('clients', id, { archived: true }); toast('Archived'); } },
          { label: 'Delete', icon: 'trash', danger: true, onSelect: del },
        ])}><Icon name="more" size={22} /></button>
      </>} />
      <PageHeader eyebrow={c.archived ? 'Client · archived' : 'Client'} title={c.name} />
      <ClientRecapStrip id={id} cur={cur} />
      {m.projects.length
        ? <div class="quiet-note" style={{ marginBottom: 14 }}>Each job sits in the pipeline on its own. Move a job from its card there, or from the project page.</div>
        : <div class="row gap-8 wrap" style={{ marginBottom: 14 }}>
            <Segmented options={M.PROSPECT_STEPS.map((s) => ({ id: s.id, label: s.label }))} value={M.clientStep(c)} onChange={(v) => M.setClientStep(id, v)} />
            <button class="btn sm outline" onClick={() => openProjectSheet({ clientId: id })}>Won, make it a project</button>
          </div>}
      <div class="two-col">
        <div class="stack">
          <section class="block contact-card">
            <div class="block-head"><h2 class="block-title">Contact</h2></div>
            <dl class="kv">
              <dt>PIC</dt><dd>{c.pic || '—'}</dd>
              <dt>Email</dt><dd>{c.email ? <span class="row gap-6">{c.email}<button class="icon-btn ghost xs" aria-label="Copy email" onClick={() => copyText(c.email, 'Email copied')}><Icon name="copy" size={13} /></button></span> : '—'}</dd>
              <dt>Phone</dt><dd>{c.phone ? <span class="row gap-6 wrap"><span>{c.phone}</span><button class="icon-btn ghost xs" aria-label="Copy phone" onClick={() => copyText(c.phone, 'Number copied')}><Icon name="copy" size={13} /></button>{wa && <a class="btn xs outline" href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a>}</span> : '—'}</dd>
              <dt>Address</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{c.address || '—'}</dd>
            </dl>
            {c.notes && <div class="note-text">{c.notes}</div>}
          </section>
          <section class="block">
            <div class="block-head"><h2 class="block-title">Projects</h2><button class="btn xs outline" onClick={() => openProjectSheet({ clientId: id })}><Icon name="plus" size={14} />Project</button></div>
            {m.projects.length ? <div class="list">{m.projects.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).map((p) => <a class="list-row clickable" href={'#/projects/' + p.id}><span class={'cat-dot t-' + M.projectCategory(p).color} /><div class="row-main"><div class="row-title">{p.name}</div><div class="row-meta">{M.projectCategory(p).name}{p.deadlineDate ? ' · deadline ' + fmtShort(p.deadlineDate) : ''}{p.archived ? ' · archived' : ''}</div></div><StagePill stage={p.stage} sm /></a>)}</div> : <div class="quiet-note">No projects yet.</div>}
          </section>
        </div>
        <div class="stack">
          <section class="block">
            <div class="block-head"><h2 class="block-title">Invoices</h2><button class="btn xs outline" onClick={() => createInvoiceAndOpen({ clientId: id })}><Icon name="plus" size={14} />Invoice</button></div>
            {m.invoices.length ? <div class="list">{m.invoices.sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((i) => { const k = M.calcInvoice(i); return <a class="list-row clickable" href={'#/invoices/' + i.id}><div class="row-main"><div class="row-title tnum">{i.number}</div><div class="row-meta">{fmtShort(i.date)} · {fmtMoney(k.total, i.currency)}</div></div><InvoicePill status={k.status} /></a>; })}</div> : <div class="quiet-note">No invoices yet.</div>}
            {m.invoices.length > 0 && <div class="sum-grid" style={{ marginTop: 12 }}><div><span>Invoiced</span><b class="tnum">{fmtMoney(m.invoiced, cur, { compact: true })}</b></div><div><span>Received</span><b class="tnum">{fmtMoney(m.paid, cur, { compact: true })}</b></div><div><span>Outstanding</span><b class="tnum">{fmtMoney(m.outstanding, cur, { compact: true })}</b></div></div>}
          </section>
          <div class="quiet-note">Added {fmtFull(isoOf(c.createdAt))}</div>
        </div>
      </div>
    </div>
  );
}
