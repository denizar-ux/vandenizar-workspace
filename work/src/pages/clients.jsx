import { useEffect, useState } from 'preact/hooks';
import { Icon } from '../ui/Icon.jsx';
import { Field, TextInput, TextArea, Segmented, Empty, copyText } from '../ui/kit.jsx';
import { openOverlay, openMenu, toast, confirmDialog, SheetHead, SheetBody, SheetFoot } from '../ui/overlay.jsx';
import { PageHeader, BackBar, AddBtn, StagePill, InvoicePill, workspaceLabel } from '../ui/parts.jsx';
import { navigate, back } from '../lib/router.js';
import { get, put, patch, remove, uid, useStore } from '../lib/db.js';
import { fmtShort, fmtFull, isoOf } from '../lib/date.js';
import { fmtMoney } from '../lib/money.js';
import * as M from '../lib/model.js';
import { openProjectSheet } from './projects.jsx';
import { createInvoiceAndOpen } from './invoices.jsx';

export function openClientSheet(id, onSaved) { openOverlay((close) => <ClientSheet id={id} onSaved={onSaved} close={close} />, { kind: 'sheet' }); }
function ClientSheet({ id, onSaved, close }) {
  const ex = id ? get('clients', id) : null;
  const [c, setC] = useState(() => (ex ? { ...ex } : { name: '', pic: '', email: '', phone: '', address: '', notes: '' }));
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
  const [arch, setArch] = useState(false);
  const cur = M.settings().defaultCurrency;
  let list = M.liveClients().filter((c) => !!c.archived === arch);
  if (q.trim()) { const t = q.toLowerCase(); list = list.filter((c) => [c.name, c.pic, c.email, c.phone].some((x) => (x || '').toLowerCase().includes(t))); }
  list.sort((a, b) => a.name.localeCompare(b.name));
  const cols = M.CLIENT_STAGES.map((st) => ({ ...st, items: list.filter((c) => M.clientStage(c) === st.id) }));
  // Prospect holds what might come in, Deal what is running, Done what is paid and finished.
  const colValue = (items, stage) => items.reduce((sum, c) => {
    const money = M.clientMoney(c.id);
    return sum + (stage === 'done' ? money.paid : stage === 'deal' ? money.outstanding : money.invoiced - money.paid);
  }, 0);

  return (
    <div class="page">
      <PageHeader title="Client." sub="Prospect, deal, done. The step inside a deal lives on the card."
        actions={<AddBtn label="New client" onClick={() => openClientSheet()} />} />
      <div class="row gap-8">
        <div class="search-box grow"><Icon name="search" size={17} /><input id="cl-q" value={q} placeholder="Search name, PIC, email, phone" onInput={(e) => setQ(e.currentTarget.value)} /></div>
        <Segmented options={[{ id: false, label: 'Active' }, { id: true, label: 'Archived' }]} value={arch} onChange={setArch} />
      </div>
      {!list.length ? (
        <section class="sheet-surface"><Empty icon="users" title={arch ? 'No archived clients' : q ? 'No clients match' : 'No clients yet'} action={!arch && !q && <button class="btn sm primary" onClick={() => openClientSheet()}>Add a client</button>} /></section>
      ) : (
        <div class="pipe">
          {cols.map((col) => (
            <section class="pipe-col" key={col.id} aria-label={col.label}>
              <div class="pipe-head">
                <span class="pipe-title">{col.label}</span>
                <span class="pipe-count">{col.items.length}</span>
              </div>
              {col.items.length > 0 && <div class="pipe-sum tnum">{fmtMoney(colValue(col.items, col.id), cur)}</div>}
              <div class="pipe-body">
                {col.items.map((c) => <PipeCard key={c.id} c={c} stage={col.id} cur={cur} />)}
                {!col.items.length && <div class="pipe-empty">Nothing here.</div>}
                {col.id === 'prospect' && !arch && <button class="pipe-add" onClick={() => openClientSheet()}><Icon name="plus" size={15} />New prospect</button>}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function PipeCard({ c, stage, cur }) {
  const money = M.clientMoney(c.id);
  const projects = money.projects.filter((p) => !p.archived);
  const active = projects.find((p) => !['delivered', 'completed'].includes(p.stage)) || projects[0];
  const overdue = money.invoices.some((i) => !i.archived && M.calcInvoice(i).status === 'overdue');
  const amount = stage === 'done' ? money.paid : stage === 'deal' ? money.outstanding || money.invoiced : money.invoiced - money.paid;
  const step = M.clientStep(c);
  const stepLabel = (M.PROSPECT_STEPS.find((x) => x.id === step) || M.PROSPECT_STEPS[0]).label;
  return (
    <div class="pipe-card">
      <div class="pipe-tags">
        {stage === 'prospect' ? <span class="tag t-lavender">{stepLabel}</span>
          : active ? <span class="tag t-butter">{M.projectStageLabel(active)}</span> : null}
        {overdue && <span class="tag t-rose">Overdue</span>}
        {stage === 'done' && !overdue && <span class="tag t-sage">Paid</span>}
      </div>
      <a class="pipe-name" href={'#/clients/' + c.id}>{c.name}</a>
      <div class="pipe-meta">{[active ? active.name : c.pic, projects.length > 1 ? projects.length + ' projects' : null].filter(Boolean).join(' · ') || 'No project yet'}</div>
      {amount > 0 && <div class="pipe-amt tnum">{fmtMoney(amount, cur)}</div>}
      <button type="button" class="pipe-move" onClick={(e) => stageMenu(e, c)}>Move<Icon name="chevronDown" size={14} /></button>
    </div>
  );
}

function stageMenu(e, c) {
  const now = M.clientStage(c);
  const step = M.clientStep(c);
  openMenu(e, [
    ...M.PROSPECT_STEPS.map((s) => ({ label: 'Prospect · ' + s.label, icon: now === 'prospect' && step === s.id ? 'check' : 'chevronRight', onSelect: () => { M.setClientStep(c.id, s.id); toast('Moved to Prospect · ' + s.label); } })),
    { label: 'Deal', icon: now === 'deal' ? 'check' : 'handshake', onSelect: () => { M.setClientStage(c.id, 'deal'); toast('Moved to Deal'); } },
    { label: 'Done', icon: now === 'done' ? 'check' : 'archive', onSelect: () => { M.setClientStage(c.id, 'done'); toast('Moved to Done'); } },
  ], { title: c.name });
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
      <div class="row gap-8 wrap" style={{ marginBottom: 14 }}>
        <Segmented options={M.CLIENT_STAGES.map((s) => ({ id: s.id, label: s.label }))} value={M.clientStage(c)} onChange={(v) => { M.setClientStage(id, v); toast('Moved to ' + (M.CLIENT_STAGES.find((s) => s.id === v) || {}).label); }} />
        {M.clientStage(c) === 'prospect' && <Segmented options={M.PROSPECT_STEPS.map((s) => ({ id: s.id, label: s.label }))} value={M.clientStep(c)} onChange={(v) => M.setClientStep(id, v)} />}
      </div>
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
