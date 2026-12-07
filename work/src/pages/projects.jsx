import { GcalButton } from '../ui/GcalButton.jsx';
import { appLink } from '../lib/gcal.js';
import { EventRow, openEventSheet } from './events.jsx';
import { useEffect, useState } from 'preact/hooks';
import { Icon } from '../ui/Icon.jsx';
import { Field, TextInput, TextArea, Select, DateInput, TimeInput, Segmented, MoneyInput, Empty, LinksEditor, Check, Toggle } from '../ui/kit.jsx';
import { openOverlay, openMenu, toast, confirmDialog, SheetHead, SheetBody, SheetFoot, useMedia, DESKTOP_Q } from '../ui/overlay.jsx';
import { PageHeader, BackBar, AddBtn, Pill, StagePill, DeliverablePill, InvoicePill, TaskRow, stageMenu, dateTimeShort, whenLabel, CategoryPill, CategoryField, categoryFilterMenu } from '../ui/parts.jsx';
import { navigate, back } from '../lib/router.js';
import { get, all, put, patch, remove, uid, useStore } from '../lib/db.js';
import { today, fmtShort, isoOf, relDay, fmtFull } from '../lib/date.js';
import { fmtMoney } from '../lib/money.js';
import * as M from '../lib/model.js';
import { ProgressRow } from '../ui/polish.jsx';
import { ProjectBoard } from '../ui/board.jsx';
import { openQuickAdd } from '../App.jsx';
import { openClientSheet } from './clients.jsx';
import { createInvoiceAndOpen } from './invoices.jsx';
import { openSearch } from '../App.jsx';

const loadPref = (k, d) => { try { const v = localStorage.getItem('vz:pm:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const savePref = (k, v) => { try { localStorage.setItem('vz:pm:' + k, JSON.stringify(v)); } catch {} };

export function ProjectsPage({ query = {}, embedded }) {
  useStore();
  const [tab, setTab] = useState(loadPref('projTab', 'active'));
  const [cat, setCat] = useState(loadPref('projCat', 'all'));
  const [mode, setMode] = useState(loadPref('projMode', 'board'));
  useEffect(() => savePref('projMode', mode), [mode]);
  useEffect(() => savePref('projTab', tab), [tab]);
  useEffect(() => savePref('projCat', cat), [cat]);
  let base = M.liveProjects();
  if (cat !== 'all') base = base.filter((p) => M.projectCategoryId(p) === cat);
  const groups = {
    active: base.filter((p) => !p.archived && p.stage !== 'completed'),
    completed: base.filter((p) => !p.archived && p.stage === 'completed'),
    archived: base.filter((p) => p.archived),
  };
  let list = groups[tab] || groups.active;
  if (query.stage) list = list.filter((p) => p.stage === query.stage);
  const dateKey = (p) => M.projectDate(p)?.date || '9999';
  list = [...list].sort((a, b) => dateKey(a).localeCompare(dateKey(b)) || (b.updatedAt || 0) - (a.updatedAt || 0));
  const catName = cat === 'all' ? 'All categories' : M.categoryOf(cat).name;
  return (
    <div class="page">
      {!embedded && <PageHeader title="Projects." actions={<div class="row gap-8"><button class="icon-btn ghost" aria-label="Search" onClick={() => openSearch()}><Icon name="search" size={22} /></button><AddBtn label="New project" onClick={() => openProjectSheet()} /></div>} />}
      <div class="row gap-8 wrap"><button class="dropdown-pill" aria-haspopup="menu" onClick={(e) => categoryFilterMenu(e, cat, setCat)}>{cat !== 'all' && <span class={'cat-dot t-' + M.categoryOf(cat).color} aria-hidden="true" />}{catName}<Icon name="chevronDown" size={15} /></button>{query.stage && <button class="chip on sm" aria-label={'Clear ' + M.stageOf(query.stage).label + ' filter'} onClick={() => navigate('/work/projects')}>{M.stageOf(query.stage).label}<Icon name="x" size={13} /></button>}<span class="grow" /><Segmented options={[{ id: 'board', label: 'Board' }, { id: 'list', label: 'List' }]} value={mode} onChange={setMode} /></div>
      {mode === 'board' ? <ProjectBoard projects={base} onNew={() => openProjectSheet(cat !== 'all' ? { categoryId: cat } : {})} /> : (<>
      <Segmented class="full" options={[{ id: 'active', label: 'Active', count: groups.active.length }, { id: 'completed', label: 'Completed', count: groups.completed.length || undefined }, { id: 'archived', label: 'Archived', count: groups.archived.length || undefined }]} value={tab} onChange={setTab} />
      {tab === 'completed' && list.length > 0 && <div class="muted" style={{ fontSize: 13 }}>Completed projects move to Archived after {M.AUTO_ARCHIVE_DAYS} days.</div>}
      {tab === 'archived' && list.length > 0 && <button class="btn danger-soft sm" style={{ alignSelf: 'flex-start' }} onClick={() => deleteAllArchived(list)}><Icon name="trash" size={15} />Delete all{cat !== 'all' ? ' in ' + catName : ''}</button>}
      {list.length ? <div class="prog-list">{list.map((p) => <ProgressRow project={p} />)}</div>
        : <Empty icon="folder" title={tab === 'active' ? 'No active projects' : tab === 'completed' ? 'Nothing completed yet' : 'No archived projects'} action={tab === 'active' && <button class="btn primary sm" onClick={() => openProjectSheet(cat !== 'all' ? { categoryId: cat } : {})}><Icon name="plus" size={15} />New project</button>}>{tab === 'active' ? 'One project per job, campaign or personal goal.' : null}</Empty>}
      </>)}
    </div>
  );
}

async function deleteAllArchived(list) {
  const withInv = list.filter((p) => M.projectMoney(p.id).invoices.length).length;
  const n = list.length - withInv;
  if (!n) return toast('These projects have invoices, so they stay archived.');
  const ok = await confirmDialog({
    title: 'Delete ' + n + ' archived project' + (n === 1 ? '' : 's') + '?',
    body: 'They move to Trash, where you can restore them or empty it for good.' + (withInv ? ' ' + withInv + ' with invoices stay archived.' : ''),
    confirmLabel: 'Delete all', danger: true,
  });
  if (!ok) return;
  const { done } = M.trashArchivedProjects(list.map((p) => p.id));
  toast(done.length + ' moved to Trash', { action: { label: 'Undo', run: () => M.untrashProjects(done) } });
}

// ---------- new project ----------
export function openProjectSheet(preset = {}) { openOverlay((close) => <ProjectSheet preset={preset} close={close} />, { kind: 'sheet' }); }
function ProjectSheet({ preset, close }) {
  useStore();
  const s = M.settings();
  const startCat = preset.categoryId || s.defaultCategory;
  const [p, setP] = useState({ name: '', categoryId: startCat, deadlineDate: '', clientId: preset.clientId || '', workflow: s.defaultWorkflow || 'general', shootDate: '', value: '', pipeline: 'deal', billing: startCat === 'freelance' || !!preset.clientId });
  const [more, setMore] = useState(false);
  const [billTouched, setBillTouched] = useState(false);
  const set = (ch) => setP({ ...p, ...ch });
  const clients = M.liveClients().filter((c) => !c.archived).sort((a, b) => a.name.localeCompare(b.name));
  const save = () => {
    if (!p.name.trim()) return toast('Name the project first.', { tone: 'warn' });
    const pr = M.newProject({ name: p.name.trim(), categoryId: p.categoryId, workflow: p.workflow, billing: p.billing, clientId: p.clientId || null, stage: p.billing && p.pipeline === 'prospect' ? 'lead' : 'planned', deadlineDate: p.deadlineDate || null, shootDate: p.shootDate || null, value: p.billing ? Math.round(+p.value || 0) : 0, deliverables: [] });
    toast('Project created');
    close();
    // Opened from another form (e.g. an invoice): hand the project back instead of leaving the page.
    if (preset.onCreated) preset.onCreated(pr);
    else navigate('/projects/' + pr.id);
  };
  return (
    <>
      <SheetHead title="New project" onClose={close} />
      <SheetBody><div class="form">
        <Field label="Project name" htmlFor="np-name"><TextInput id="np-name" value={p.name} onInput={(v) => set({ name: v })} placeholder="e.g. Website portfolio" autoFocus onEnter={save} /></Field>
        <CategoryField id="np-cat" value={p.categoryId} onChange={(v) => set({ categoryId: v, ...(billTouched ? {} : { billing: v === 'freelance' || !!p.clientId }) })} />
        <Field label="Deadline (optional)" htmlFor="np-dl"><DateInput id="np-dl" value={p.deadlineDate} onChange={(v) => set({ deadlineDate: v })} /></Field>
        <details class="more-details" open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
          <summary>More details<Icon name="chevronDown" size={16} /></summary>
          <div class="form" style={{ marginTop: 12 }}>
            <Field label="Client or brand (optional)" htmlFor="np-client">
              <div class="row gap-6">
                <div class="grow"><Select id="np-client" value={p.clientId} onChange={(v) => set({ clientId: v })} placeholder={clients.length ? 'None' : 'No clients yet'} options={clients.map((c) => ({ id: c.id, label: c.name }))} /></div>
                <button class="btn outline" onClick={() => openClientSheet(null, (c) => set({ clientId: c.id }))}><Icon name="plus" size={15} />New</button>
              </div>
            </Field>
            <Field label="Workflow"><WorkflowPicker value={p.workflow} onChange={(v) => set({ workflow: v })} /></Field>
            {p.workflow === 'video' && <Field label="Shoot date (optional)" htmlFor="np-sh"><DateInput id="np-sh" value={p.shootDate} onChange={(v) => set({ shootDate: v })} /></Field>}
            {p.billing && <Field label="Deal value estimate (optional)" htmlFor="np-val" hint="Shown on the pipeline card until the first invoice exists."><MoneyInput id="np-val" value={p.value} currency={M.settings().defaultCurrency} onChange={(v) => set({ value: v })} /></Field>}
          </div>
        </details>
        {p.billing && <Field label="Where it starts" hint="Prospect is a job you are still chasing. Deal means the work is on."><Segmented options={[{ id: 'prospect', label: 'Prospect' }, { id: 'deal', label: 'Deal' }]} value={p.pipeline} onChange={(v) => set({ pipeline: v })} /></Field>}
        <div class="toggle-row">
          <div><div class="tr-title">Billing</div><div class="tr-sub">Turn on if this project needs invoices.</div></div>
          <Toggle checked={p.billing} label="Billing" onChange={(v) => { setBillTouched(true); set({ billing: v }); }} />
        </div>
      </div></SheetBody>
      <SheetFoot><button class="btn ghost" onClick={close}>Cancel</button><button class="btn primary" onClick={save}>Create project</button></SheetFoot>
    </>
  );
}
export function WorkflowPicker({ value, onChange }) {
  return (
    <div class="radio-cards" role="radiogroup" aria-label="Workflow">
      {M.WORKFLOWS.map((w) => <button type="button" role="radio" aria-checked={value === w.id} class={'radio-card' + (value === w.id ? ' on' : '')} onClick={() => onChange(w.id)}><span class="rc-dot" />{w.label}</button>)}
    </div>
  );
}
function ProjectFlow({ p }) {
  const st = M.stagesFor(p);
  const cur = Math.max(0, st.findIndex((x) => x.id === p.stage));
  return (
    <section class="block">
      <div class="block-head"><h2 class="block-title">Project flow</h2><span class="muted" style={{ fontSize: 13 }}>Workflow: {M.workflowLabel(M.projectWorkflow(p))}</span></div>
      <div class="flow-wrap"><div class="flow" style={{ minWidth: st.length > 5 ? st.length * 78 + 'px' : 0 }}>
        {st.map((x, i) => (
          <button type="button" class={'flow-step' + (i < cur ? ' done' : i === cur ? ' cur' : '')} aria-current={i === cur ? 'step' : undefined} onClick={() => { M.setStage(p.id, x.id); toast('Stage: ' + x.label); }}>
            <span class="fs-dot">{i < cur && <Icon name="check" size={14} stroke={2.6} />}</span>{x.label}
          </button>
        ))}
      </div></div>
    </section>
  );
}

// ---------- feedback ----------
export function openFeedbackSheet(p, opts = {}) { openOverlay((close) => <FeedbackSheet p={p} {...opts} close={close} />, { kind: 'sheet' }); }
function FeedbackSheet({ p, close, received }) {
  const [text, setText] = useState('');
  const [deliverableId, setDeliverableId] = useState('');
  const [source, setSource] = useState('client');
  const [makeTasks, setMakeTasks] = useState(true);
  const save = () => {
    const notes = text.split('\n').map((x) => x.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean);
    if (!notes.length) return toast('Write at least one note.', { tone: 'warn' });
    M.recordFeedback(p.id, notes, { deliverableId: deliverableId || null, source, makeTasks });
    toast(makeTasks ? notes.length + ' revision task' + (notes.length === 1 ? '' : 's') + ' added' : 'Feedback saved');
    close();
  };
  return (
    <>
      <SheetHead title={received ? 'Feedback received' : 'Record feedback'} sub={p.name} onClose={close} />
      <SheetBody><div class="form">
        <Field label="Notes, one per line" htmlFor="fb-text"><TextArea id="fb-text" value={text} onInput={setText} placeholder={'Product color is too warm.\nShorten the intro by 2 seconds.'} minRows={4} autoFocus /></Field>
        <div class="form-row">
          <Field label="Deliverable" htmlFor="fb-dv"><Select id="fb-dv" value={deliverableId} onChange={setDeliverableId} placeholder="Whole project" options={(p.deliverables || []).map((d) => ({ id: d.id, label: d.title }))} /></Field>
          <Field label="From"><Segmented options={[{ id: 'client', label: 'Client' }, { id: 'internal', label: 'Internal' }]} value={source} onChange={setSource} /></Field>
        </div>
        <label class="check-line"><Check checked={makeTasks} onChange={setMakeTasks} label="Create a revision task for each note" /><span>Create a revision task for each note</span></label>
        {source === 'client' && <div class="field-hint">The project moves to Revision. Follow-up is cleared.</div>}
      </div></SheetBody>
      <SheetFoot><button class="btn ghost" onClick={close}>Cancel</button><button class="btn primary" onClick={save}>Save feedback</button></SheetFoot>
    </>
  );
}

// =====================================================================
// PROJECT DETAIL
// =====================================================================
export function ProjectDetail({ id }) {
  useStore();
  const p = get('pmProjects', id);
  const desktop = useMedia(DESKTOP_Q);
  const [tab, setTab] = useState('work');
  useEffect(() => { if (p) M.touchRecent('project', id); }, [id]);
  if (!p || p.deletedAt) return <div class="page narrow"><BackBar onBack={() => back('/work/projects')} /><Empty icon="folder" title="Project not found" action={<a class="btn sm primary" href="#/work/projects">All projects</a>} /></div>;
  const set = (ch) => patch('pmProjects', id, ch);
  const money = M.projectMoney(id);
  const del = async () => {
    if (money.invoices.length) {
      if (await confirmDialog({ title: 'This project has invoices', body: 'Deleting it would orphan its billing history. Archive it instead?', confirmLabel: 'Archive project' })) { set({ archived: true }); toast('Archived'); }
      return;
    }
    if (await confirmDialog({ title: 'Delete ' + (p.name || 'this project') + '?', body: 'The project moves to Trash. Its tasks stay and lose the link.', confirmLabel: 'Delete', danger: true })) {
      M.projectTasks(id).forEach((t) => patch('pmTasks', t.id, { projectId: null }));
      set({ deletedAt: Date.now() });
      toast('Moved to Trash', { action: { label: 'Undo', run: () => set({ deletedAt: null }) } });
      back('/work/projects');
    }
  };
  const menu = (e) => openMenu(e, [
    { label: 'Add task', icon: 'plus', onSelect: () => openQuickAdd({ projectId: id }) },
    { label: 'Record feedback', icon: 'chat', onSelect: () => openFeedbackSheet(p) },
    M.projectBilling(p) && { label: 'Create invoice', icon: 'file', onSelect: () => createInvoiceAndOpen({ projectId: id, clientId: p.clientId || '' }) },
    { divider: true },
    p.archived ? { label: 'Restore from archive', icon: 'restore', onSelect: () => M.restoreProject(id) } : { label: 'Archive', icon: 'archive', onSelect: () => { set({ archived: true }); toast('Archived', { action: { label: 'Undo', run: () => M.restoreProject(id) } }); } },
    { label: 'Delete', icon: 'trash', danger: true, onSelect: del },
  ], { title: p.name });
  const freelance = M.projectBilling(p);
  const eyebrow = [p.clientId ? M.clientName(p.clientId) : null, M.projectCategory(p).name].filter(Boolean).join(' / ');
  const tabs = [{ id: 'work', label: 'Work' }, { id: 'brief', label: 'Brief & files' }, ...(freelance ? [{ id: 'billing', label: 'Billing' }] : [])];
  const cur = tabs.some((t) => t.id === tab) ? tab : 'work';
  return (
    <div class="page project-page">
      <BackBar onBack={() => back('/work/projects')} right={<button class="icon-btn ghost" aria-label="Project actions" onClick={menu}><Icon name="more" size={22} /></button>} />
      <div class="eyebrow">{eyebrow}{p.archived ? ' · Archived' : ''}</div>
      <textarea class="title-input" rows={1} value={p.name} aria-label="Project name" placeholder="Project name"
        ref={(el) => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } }}
        onInput={(e) => set({ name: e.currentTarget.value.replace(/\n/g, ' ') })} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
      <div class="row between gap-10" style={{ alignItems: 'flex-end' }}>
        <div class="row gap-6 wrap"><CategoryPill id={M.projectCategoryId(p)} /><button class={'pill clickable t-' + M.stageOf(p.stage).tone} onClick={(e) => stageMenu(e, p)}><Icon name="chat" size={15} />{M.projectStageLabel(p)}<Icon name="chevronDown" size={14} /></button></div>
        <div class="deadline-mini"><Icon name="calendar" size={18} /><div><span>Deadline</span><b>{p.deadlineDate ? dateTimeShort(p.deadlineDate, p.deadlineTime) : 'None'}</b></div></div>
      </div>
      {desktop ? (
        <div class="two-col">
          <div class="stack"><WorkTab p={p} /></div>
          <div class="stack"><BriefTab p={p} compact />{freelance && <BillingTab p={p} money={money} />}</div>
        </div>
      ) : (
        <>
          <Segmented class="full" options={tabs} value={cur} onChange={setTab} />
          {cur === 'work' && <WorkTab p={p} />}
          {cur === 'brief' && <BriefTab p={p} />}
          {cur === 'billing' && <BillingTab p={p} money={money} />}
        </>
      )}
    </div>
  );
}

function StatusBanner({ p }) {
  const set = (ch) => patch('pmProjects', p.id, ch);
  const open = M.projectFeedback(p.id).filter((f) => !f.resolvedAt && f.source === 'client');
  if (p.stage === 'client_review') return (
    <div class="status-banner t-lavender">
      <Icon name="chat" size={20} />
      <div class="grow" style={{ minWidth: 0 }}>
        <div class="sb-title">{p.previewSentAt ? 'Preview sent ' + fmtShort(isoOf(p.previewSentAt)) : 'Waiting for feedback'}</div>
        <label class="sb-sub row gap-6" for="fu-date">Follow-up: {p.followUpDate ? (p.followUpDate <= today() ? <b>{p.followUpDate < today() ? relDay(p.followUpDate) + ' (late)' : 'today'}</b> : relDay(p.followUpDate)) : 'not set'}
          <input id="fu-date" type="date" class="mini-date" value={p.followUpDate || ''} onChange={(e) => set({ followUpDate: e.currentTarget.value || null })} aria-label="Follow-up date" /></label>
      </div>
      <button class="btn primary sm" onClick={() => openFeedbackSheet(p, { received: true })}>Mark feedback received</button>
    </div>
  );
  if (p.stage === 'revision') return (
    <div class="status-banner t-rose">
      <Icon name="chat" size={20} />
      <div class="grow"><div class="sb-title">Revision requested</div><div class="sb-sub">{open.length ? open.length + ' open note' + (open.length === 1 ? '' : 's') : 'All notes handled'}</div></div>
      <button class="btn primary sm" onClick={() => { M.setStage(p.id, 'client_review'); toast('Sent back for review'); }}>Send new preview</button>
    </div>
  );
  return null;
}

function WorkTab({ p }) {
  const pr = M.projectProgress(p);
  const tasks = M.sortTasks(M.projectTasks(p.id), 'schedule');
  const openTasks = tasks.filter(M.isOpen);
  const doneTasks = tasks.filter((t) => !M.isOpen(t));
  const next = M.nextActionTask(p);
  const fb = M.projectFeedback(p.id);
  const [draft, setDraft] = useState('');
  const [dvDraft, setDvDraft] = useState('');
  const [showDone, setShowDone] = useState(false);
  const addTask = () => { const v = draft.trim(); if (!v) return; M.newTask({ title: v, projectId: p.id }); setDraft(''); };
  const setDv = (did, ch) => patch('pmProjects', p.id, { deliverables: (p.deliverables || []).map((d) => (d.id === did ? { ...d, ...ch, updatedAt: Date.now() } : d)) });
  const addDv = () => { const v = dvDraft.trim(); if (!v) return; patch('pmProjects', p.id, { deliverables: [...(p.deliverables || []), { id: uid(), title: v, spec: '', status: 'not_started', feedback: '', updatedAt: Date.now() }] }); setDvDraft(''); };
  const dvMenu = (e, d) => openMenu(e, [
    { heading: 'Status' },
    ...M.DELIVERABLE_STATUSES.map((s) => ({ label: s.label, active: d.status === s.id, onSelect: () => setDv(d.id, { status: s.id }) })),
    { divider: true },
    { label: 'Record feedback on this', icon: 'chat', onSelect: () => openFeedbackSheet(p) },
    { label: 'Remove', icon: 'trash', danger: true, onSelect: () => patch('pmProjects', p.id, { deliverables: (p.deliverables || []).filter((x) => x.id !== d.id) }) },
  ], { title: d.title });
  return (
    <>
      <StatusBanner p={p} />
      <div class="progress-line">
        <span><b>{pr.tasksDone}</b> of {pr.tasksTotal} tasks done</span>
        <span><b>{pr.approved}</b> of {pr.deliverables} deliverable{pr.deliverables === 1 ? '' : 's'} approved</span>
      </div>
      {next && (
        <section class="next-card">
          <div class="row between gap-8"><div><div class="eyebrow">Next action</div><a class="next-title" href={'#/tasks/' + next.id}>{next.title}</a></div><a class="circle-btn" href={'#/tasks/' + next.id} aria-label="Open next action"><Icon name="arrowRight" size={18} /></a></div>
          <NextSteps t={next} />
          <div class="hero-facts">
            <div class="fact"><Icon name="calendar" size={18} /><div><span class="fact-label">Work schedule</span><span class="fact-value">{next.workDate ? whenLabel(next.workDate, next.workTime) : 'Not scheduled'}</span></div></div>
            <div class="fact"><Icon name="clock" size={18} /><div><span class="fact-label">Deadline</span><span class={'fact-value' + (M.isOverdue(next) ? ' bad' : '')}>{next.deadlineDate ? dateTimeShort(next.deadlineDate, next.deadlineTime) : 'None'}</span></div></div>
          </div>
        </section>
      )}
      <section class="block">
        <div class="block-head"><h2 class="block-title">Deliverables</h2></div>
        <div class="dlist">
          {(p.deliverables || []).map((d) => (
            <div class="drow">
              <span class="drow-ic"><Icon name="play" size={12} /></span>
              <input class="drow-title" value={d.title} onInput={(e) => setDv(d.id, { title: e.currentTarget.value })} aria-label="Deliverable" />
              <DeliverablePill status={d.status} onClick={(e) => dvMenu(e, d)} />
            </div>
          ))}
          <div class="step-add"><Icon name="plus" size={16} /><input value={dvDraft} placeholder="Add deliverable, e.g. Cutdown 15s" onInput={(e) => setDvDraft(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addDv(); } }} aria-label="Add deliverable" />{dvDraft.trim() && <button class="btn xs primary" onClick={addDv}>Add</button>}</div>
        </div>
      </section>
      <section class="block">
        <div class="block-head"><h2 class="block-title">Tasks <span class="count">{openTasks.length} open</span></h2></div>
        <div class="sheet-surface">
          <div class="inline-add"><Icon name="plus" size={18} /><input value={draft} placeholder="Add a task to this project" onInput={(e) => setDraft(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addTask(); } }} aria-label="Add a task to this project" />{draft.trim() && <button class="btn sm primary" onClick={addTask}>Add</button>}</div>
          {openTasks.length ? <div class="tlist">{openTasks.map((t) => <TaskRow t={t} hideProject />)}</div> : <div class="quiet-note">No open tasks.</div>}
          {doneTasks.length > 0 && <button class="link-quiet" style={{ marginTop: 8 }} onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'} {doneTasks.length} done</button>}
          {showDone && <div class="tlist">{doneTasks.map((t) => <TaskRow t={t} hideProject />)}</div>}
        </div>
      </section>
      <section class="block">
        <div class="block-head"><h2 class="block-title">Events</h2></div><button class="btn outline sm" onClick={()=>openEventSheet(null,{projectId:p.id})}>Add event</button>{M.liveEvents().filter(e=>e.projectId===p.id).map(e=><EventRow key={e.id} event={e}/>)}<div class="block-head"><h2 class="block-title">Feedback</h2><button class="btn xs outline" onClick={() => openFeedbackSheet(p)}><Icon name="plus" size={14} />Record feedback</button></div>
        {fb.length ? <div class="fblist">{fb.map((f) => <FeedbackRow f={f} p={p} />)}</div> : <div class="quiet-note">Client and internal notes land here. Each one can become a revision task.</div>}
      </section>
      <ProjectFlow p={p} />
    </>
  );
}
function NextSteps({ t }) {
  const subs = [...(t.subtasks || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  if (!subs.length) return null;
  const set = (sid, ch) => M.patchTask(t.id, { subtasks: subs.map((s) => (s.id === sid ? { ...s, ...ch } : s)) });
  return (
    <div class="steps compact">
      <div class="muted" style={{ fontSize: 13 }}>{subs.filter((s) => s.done).length} of {subs.length} steps done</div>
      {subs.slice(0, 4).map((s) => <div class={'step' + (s.done ? ' done' : '')}><Check checked={s.done} onChange={(v) => set(s.id, { done: v })} label={s.title} /><span class="step-text">{s.title}</span></div>)}
    </div>
  );
}
function FeedbackRow({ f, p }) {
  const dv = f.deliverableId && (p.deliverables || []).find((d) => d.id === f.deliverableId);
  const task = f.taskId && get('pmTasks', f.taskId);
  return (
    <div class={'fbrow' + (f.resolvedAt ? ' resolved' : '')}>
      <Icon name="chat" size={18} />
      <div class="grow" style={{ minWidth: 0 }}>
        <div class="fb-text">{f.text}</div>
        <div class="fb-meta">{f.source === 'client' ? 'Client' : 'Internal'}{dv ? ' · ' + dv.title : ''} · {fmtShort(isoOf(f.createdAt))}{task ? <> · <a href={'#/tasks/' + task.id}>{task.status === 'done' ? 'task done' : 'task open'}</a></> : ''}</div>
      </div>
      <div class="row gap-4">
        {!task && !f.resolvedAt && <button class="btn xs outline" onClick={() => { const t = M.createRevisionTask(f); toast('Revision task added', { action: { label: 'Open', run: () => navigate('/tasks/' + t.id) } }); }}>Make task</button>}
        <button class="icon-btn ghost sm" aria-label={f.resolvedAt ? 'Mark open' : 'Mark resolved'} title={f.resolvedAt ? 'Mark open' : 'Mark resolved'} onClick={() => patch('feedback', f.id, { resolvedAt: f.resolvedAt ? null : Date.now() })}><Icon name={f.resolvedAt ? 'restore' : 'check'} size={16} /></button>
        <button class="icon-btn ghost sm" aria-label="Delete note" onClick={() => { const copy = { ...f }; remove('feedback', f.id); toast('Note deleted', { action: { label: 'Undo', run: () => put('feedback', copy) } }); }}><Icon name="x" size={15} /></button>
      </div>
    </div>
  );
}

function BriefTab({ p, compact }) {
  const set = (ch) => patch('pmProjects', p.id, ch);
  const clients = M.liveClients().filter((c) => !c.archived || c.id === p.clientId);
  return (
    <>
      <section class="block">
        {compact && <div class="block-head"><h2 class="block-title">Brief & files</h2></div>}
        <div class="form">
          <CategoryField id="pd-cat" value={M.projectCategoryId(p)} onChange={(v) => set({ categoryId: v })} />
          <Field label="Workflow"><WorkflowPicker value={M.projectWorkflow(p)} onChange={(v) => M.setWorkflow(p.id, v)} /></Field>
          <div class="toggle-row">
            <div><div class="tr-title">Billing</div><div class="tr-sub">Shows the Billing tab and lets you invoice this project.</div></div>
            <Toggle checked={M.projectBilling(p)} label="Billing" onChange={(v) => set({ billing: v })} />
          </div>
          <Field label="Client or brand" htmlFor="pd-client">
            <div class="row gap-6">
              <div class="grow"><Select id="pd-client" value={p.clientId || ''} onChange={(v) => set({ clientId: v || null })} placeholder="None" options={clients.map((c) => ({ id: c.id, label: c.name }))} /></div>
              {p.clientId ? <a class="icon-btn soft" href={'#/clients/' + p.clientId} aria-label="Open client"><Icon name="users" size={18} /></a> : <button class="btn outline" onClick={() => openClientSheet(null, (c) => set({ clientId: c.id }))}><Icon name="plus" size={15} />New</button>}
            </div>
          </Field>
          <div class="form-row">
            <Field label="Start" htmlFor="pd-start"><DateInput id="pd-start" value={p.startDate} onChange={(v) => set({ startDate: v || null })} /></Field>
            {M.projectWorkflow(p) === 'video' && <Field label="Shoot" htmlFor="pd-shoot"><DateInput id="pd-shoot" value={p.shootDate} onChange={(v) => set({ shootDate: v || null })} /></Field>}
          </div>
          <Field label="Deadline"><div class="dt-pair"><DateInput id="pd-dl" value={p.deadlineDate} onChange={(v) => set({ deadlineDate: v || null, ...(v ? {} : { deadlineTime: null }) })} /><TimeInput id="pd-dlt" value={p.deadlineTime} onChange={(v) => set({ deadlineTime: v || null })} /></div></Field>
          {(p.deadlineDate || (M.projectWorkflow(p) === 'video' && p.shootDate)) && <div class="row gap-8 wrap">
            {M.projectWorkflow(p) === 'video' && <GcalButton size="xs" label="Shoot to Google Calendar" event={p.shootDate && { title: 'Shoot: ' + (p.name || 'Untitled project'), date: p.shootDate, details: [p.brief, appLink('/projects/' + p.id)].filter(Boolean).join('\n\n') }} />}
            <GcalButton size="xs" label="Deadline to Google Calendar" event={p.deadlineDate && { title: 'Deadline: ' + (p.name || 'Untitled project'), date: p.deadlineDate, time: p.deadlineTime, minutes: 30, details: appLink('/projects/' + p.id) }} />
          </div>}
          <Field label="Brief" htmlFor="pd-brief"><TextArea id="pd-brief" value={p.brief} onInput={(v) => set({ brief: v })} placeholder="What the client wants, mood, must-have shots, specs" minRows={4} /></Field>
          <Field label="Notes" htmlFor="pd-notes"><TextArea id="pd-notes" value={p.notes} onInput={(v) => set({ notes: v })} placeholder="Anything else worth remembering" minRows={2} /></Field>
        </div>
      </section>
      <section class="block">
        <div class="block-head"><h2 class="block-title">References & files</h2></div>
        <LinksEditor links={p.links || []} onChange={(v) => set({ links: v })} types={M.LINK_TYPES} idPrefix="pd-ln" />
      </section>
    </>
  );
}

function BillingTab({ p, money }) {
  const cur = M.settings().defaultCurrency;
  return (
    <section class="block">
      <div class="block-head"><h2 class="block-title">Billing</h2><button class="btn xs outline" onClick={() => createInvoiceAndOpen({ projectId: p.id, clientId: p.clientId || '' })}><Icon name="plus" size={14} />Invoice</button></div>
      <div class="sum-grid">
        <div><span>Invoiced</span><b class="tnum">{fmtMoney(money.invoiced, cur, { compact: true })}</b></div>
        <div><span>Received</span><b class="tnum">{fmtMoney(money.paid, cur, { compact: true })}</b></div>
        <div><span>Outstanding</span><b class="tnum">{fmtMoney(money.balance, cur, { compact: true })}</b></div>
      </div>
      {money.invoices.length ? <div class="list">{money.invoices.map((i) => { const c = M.calcInvoice(i); return <a class="list-row clickable" href={'#/invoices/' + i.id}><div class="row-main"><div class="row-title tnum">{i.number}</div><div class="row-meta">{fmtShort(i.date)} · {fmtMoney(c.total, i.currency)}{c.balance > 0 && c.status !== 'draft' ? ' · ' + fmtMoney(c.balance, i.currency) + ' due' : ''}</div></div><InvoicePill status={c.status} /></a>; })}</div>
        : <div class="quiet-note">No invoices yet. One made here fills in the client and project.</div>}
      <ProjectSpend p={p} cur={cur} received={money.paid} />
    </section>
  );
}

// Read-only on purpose. Expenses are written in one place, the Add button, so nothing is counted twice.
function ProjectSpend({ p, cur, received }) {
  const rows = M.projectExpenses(p.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const spent = rows.reduce((s, x) => s + (+x.amount || 0), 0);
  return (
    <>
      <div class="block-head" style={{ marginTop: 18 }}><h2 class="block-title">Spend on this project</h2>{spent > 0 && <span class="tnum strong">{fmtMoney(spent, cur)}</span>}</div>
      {rows.length ? <>
        <div class="list">{rows.map((x) => <div class="list-row"><div class="row-main"><div class="row-title">{x.note || x.category}</div><div class="row-meta">{fmtShort(x.date)}{x.note && x.category ? ' · ' + x.category : ''}</div></div><span class="tnum">{fmtMoney(x.amount, cur)}</span></div>)}</div>
        <div class="sum-grid" style={{ marginTop: 10 }}><div><span>Received</span><b class="tnum">{fmtMoney(received, cur)}</b></div><div><span>Spent</span><b class="tnum">{fmtMoney(spent, cur)}</b></div><div><span>Left</span><b class="tnum">{fmtMoney(received - spent, cur)}</b></div></div>
      </> : null}
      <div class="quiet-note">Recorded with the Add button, picking this project. Shown here, not edited here.</div>
    </>
  );
}
export { fmtFull, Pill };
