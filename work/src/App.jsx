import { useEffect, useState } from 'preact/hooks';
import { Icon } from './ui/Icon.jsx';
import { Overlays, Toasts, openOverlay, openMenu, SheetHead, SheetBody, useMedia, DESKTOP_Q, toast, closeAll } from './ui/overlay.jsx';
import { Field, DateInput, TimeInput, NumberInput, TextArea, Segmented } from './ui/kit.jsx';
import { pickProject, InvoicePill, StagePill, whenLabel } from './ui/parts.jsx';
import { useRoute, navigate } from './lib/router.js';
import { useStore, persist, flush, get } from './lib/db.js';
import * as M from './lib/model.js';
import * as C from './content/model.js';
import { today, addDays, relDay } from './lib/date.js';
import { fmtMoney } from './lib/money.js';
import { useUpdateAvailable, applyUpdate } from './lib/update.js';
import { openEventSheet } from './pages/events.jsx';
import { openKontenSheet } from './pages/konten.jsx';
import { TodayPage } from './pages/today.jsx';
import { TaskDetail } from './pages/tasks.jsx';
import { WorkPage } from './pages/work.jsx';
import { CalendarPage } from './pages/calendar.jsx';
import { ProjectDetail, openProjectSheet } from './pages/projects.jsx';
import { ClientsPage, ClientDetail, openClientSheet } from './pages/clients.jsx';
import { InvoicesPage, InvoiceEditor, createInvoiceAndOpen } from './pages/invoices.jsx';
import { ContentPage } from './pages/content-ig.jsx';
import { PostDetail } from './pages/content-post.jsx';
import { ResourcesPage } from './pages/resources.jsx';
import { FinancePage, openExpenseSheet, openIncomeSheet } from './pages/finance.jsx';
import { LOCAL } from './lib/sync.js';
import { SettingsPage, TrashPage, MorePage, LoginPage, useSync, syncLabel } from './pages/settings.jsx';

export function App() {
  useStore();
  const auth = useSync();
  if (LOCAL) return <Shell />;
  if (!auth.ready) return <div class="app app-login" />;
  if (!auth.user) return <div class="app app-login"><LoginPage /><Toasts /></div>;
  return <Shell />;
}

function Shell() {
  const r = useRoute();
  const desktop = useMedia(DESKTOP_Q);
  const [p0, p1] = r.parts;

  useEffect(() => {
    const onKey = (e) => {
      const typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
      else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === '/') { e.preventDefault(); openSearch(); }
        else if (e.key === 'n') { e.preventDefault(); openAddMenu(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { closeAll(); }, [r.path]);
  // Deep links for iPhone Shortcuts: #/?add=task, #/?add=search
  useEffect(() => {
    const add = r.query.add;
    if (!add) return;
    const q = { ...r.query }; delete q.add;
    const rest = new URLSearchParams(q).toString();
    navigate(r.path + (rest ? '?' + rest : ''), { replace: true });
    setTimeout(() => { if (add === 'task') openQuickAdd(); else if (add === 'search') openSearch(); else if (add === 'post') newPost(); else if (add === 'thread') newThread(); }, 120);
  }, [r.full]);

  let page, nav = 'today';
  if (!p0) page = <TodayPage />;
  else if (p0 === 'tasks' && p1) { nav = 'work'; page = <TaskDetail id={p1} key={p1} />; }
  else if (p0 === 'projects' && p1) { nav = 'work'; page = <ProjectDetail id={p1} key={p1} />; }
  else if (p0 === 'work') { nav = 'work'; page = <WorkPage tab={p1} query={r.query} />; }
  else if (p0 === 'content') { nav = 'content'; page = <ContentPage tab={p1} query={r.query} />; }
  else if (p0 === 'post' && p1) { nav = 'content'; page = <PostDetail id={p1} key={p1} />; }
  else if (p0 === 'calendar') { nav = 'calendar'; page = <CalendarPage query={r.query} />; }
  else if (p0 === 'clients') { nav = 'clients'; page = p1 ? <ClientDetail id={p1} key={p1} /> : <ClientsPage />; }
  else if (p0 === 'finance') { nav = 'finance'; page = <FinancePage />; }
  else if (p0 === 'invoices') { nav = 'invoices'; page = p1 ? <InvoiceEditor id={p1} key={p1} /> : <InvoicesPage query={r.query} />; }
  else if (p0 === 'settings') { nav = 'settings'; page = <SettingsPage section={p1} />; }
  else if (p0 === 'trash') { nav = 'trash'; page = <TrashPage />; }
  else if (p0 === 'more' && p1 === 'resources') { nav = 'more'; page = <ResourcesPage />; }
  else if (p0 === 'more') { nav = 'more'; page = <MorePage />; }
  else if (p0 === 'search') { nav = 'search'; page = <SearchPage />; }
  if (!page) page = <div class="page narrow"><div class="empty"><div class="empty-title">This page moved or no longer exists.</div><a class="btn primary" href="#/">Go to Today</a></div></div>;
  const detail = (p0 === 'tasks' || p0 === 'post' || p0 === 'projects' || p0 === 'invoices' || p0 === 'clients') && p1;

  return (
    <div class={'app' + (detail ? ' is-detail' : '')}>
      {desktop && <Sidebar nav={nav} />}
      <main class="main" id="main">
        <SaveBanner />
        {page}
      </main>
      {!desktop && <Dock nav={nav} />}
      <Overlays />
      <UpdatePill />
      <Toasts />
    </div>
  );
}

function SaveBanner() {
  if (persist.status !== 'error') return null;
  return (
    <div class="page" style={{ marginBottom: 12 }}>
      <div class="status-banner t-rose"><Icon name="alert" size={18} /><div class="grow"><b>Changes are not saved yet.</b> {persist.error} {persist.mode !== 'memory' && 'Your edits are kept in this tab. Try again, or export a backup from Settings.'}</div>
        {persist.mode !== 'memory' && <button class="btn sm primary" onClick={async () => { const ok = await flush(); toast(ok ? 'Saved' : 'Still failing. Export a backup from Settings.', { tone: ok ? '' : 'warn' }); }}>Retry</button>}</div>
    </div>
  );
}

const SIDE = [
  { id: 'today', label: 'Today', icon: 'home', path: '/' },
  { id: 'work', label: 'Project', icon: 'folder', path: '/work/projects' },
  { id: 'clients', label: 'Client', icon: 'users', path: '/clients' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar', path: '/calendar' },
  { id: 'invoices', label: 'Invoice', icon: 'file', path: '/invoices' },
  { id: 'finance', label: 'Finance', icon: 'wallet', path: '/finance' },
  { id: 'more', label: 'More', icon: 'menu', path: '/more' },
];
// The phone dock holds five; Calendar and Finance stay one tap away inside More.
const DOCK = ['today', 'work', 'clients', 'invoices', 'more'].map((id) => SIDE.find((s) => s.id === id));
function Sidebar({ nav }) {
  const s = useSync();
  const overdue = M.liveTasks().filter(M.isOverdue).length;
  const invOver = M.liveInvoices().filter((i) => !i.archived && M.calcInvoice(i).status === 'overdue').length;
  return (
    <aside class="sidebar" aria-label="Main navigation">
      <div class="brand"><span class="brand-word">vandenizar</span><span class="brand-sub">focus on the work</span></div>
      <button class="btn primary block" onClick={(e) => openAddMenu(e)}><Icon name="plus" size={18} />Add<span class="kbd on-dark">n</span></button>
      <nav class="side-nav">
        {SIDE.map((it) => (
          <a href={'#' + it.path} class={'side-link' + (nav === it.id ? ' on' : '')} aria-current={nav === it.id ? 'page' : undefined}>
            <Icon name={it.icon} size={19} />{it.label}
            {it.id === 'work' && overdue > 0 && <span class="side-count">{overdue}</span>}
            {it.id === 'invoices' && invOver > 0 && <span class="side-count">{invOver}</span>}
          </a>
        ))}
      </nav>
      <div class="side-foot">
        <button class="side-link" onClick={() => openSearch()}><Icon name="search" size={19} />Search<span class="kbd">⌘K</span></button>
        <a href="#/settings" class={'side-link' + (nav === 'settings' ? ' on' : '')}><Icon name="settings" size={19} />Settings</a>
        <a href="#/trash" class={'side-link' + (nav === 'trash' ? ' on' : '')}><Icon name="trash" size={19} />Trash</a>
        <a class="save-state" href="#/settings/account"><span class={'save-dot ' + (persist.status === 'error' || s.status === 'error' ? 'error' : persist.status === 'saving' || s.status === 'syncing' ? 'saving' : '')} />{persist.status === 'error' ? 'Not saved' : persist.status === 'saving' ? 'Saving…' : syncLabel(s)}</a>
      </div>
    </aside>
  );
}

function Dock({ nav }) {
  const tabs = DOCK;
  const moreOn = ['more', 'settings', 'trash', 'search', 'calendar', 'finance'].includes(nav);
  return (
    <nav class="dock" aria-label="Main navigation">
      {tabs.map((t) => {
        const on = t.id === 'more' ? moreOn : nav === t.id;
        return (
          <a href={'#' + t.path} class={'dock-tab' + (on ? ' on' : '')} aria-current={on ? 'page' : undefined}>
            <span class="dock-ic"><Icon name={t.icon} size={20} stroke={on ? 2 : 1.7} /></span><span class="dock-label">{t.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

function UpdatePill() {
  const v = useUpdateAvailable();
  const [busy, setBusy] = useState(false);
  if (!v) return null;
  return <div class="update-pill" role="status"><span>New version ready</span><button class="btn xs primary" disabled={busy} onClick={() => { setBusy(true); applyUpdate(); }}>{busy ? 'Updating…' : 'Update'}</button></div>;
}

export function newPost() {
  const p = C.createPost({ title: '' });
  C.markFreshBlank(p.id);
  navigate('/post/' + p.id);
}
export function newThread() { navigate('/content/threads?new=1'); }

// =====================================================================
// ADD MENU
// =====================================================================
const ADD_ITEMS = [
  { id: 'task', label: 'Task', icon: 'square', run: () => openQuickAdd() },
  { id: 'event', label: 'Event', icon: 'calendar', run: () => openEventSheet(null, {}) },
  { id: 'project', label: 'Project', icon: 'folder', run: () => openProjectSheet() },
  { id: 'konten', label: 'Konten', icon: 'image', run: () => openKontenSheet() },
  { id: 'invoice', label: 'Invoice', icon: 'file', run: () => createInvoiceAndOpen({}) },
  { id: 'expense', label: 'Expense', icon: 'arrowUp', run: () => openExpenseSheet() },
  { id: 'income', label: 'Income', icon: 'arrowDown', run: () => openIncomeSheet() },
];
const LAST_ADD = 'vzw:lastAdd';
const lastAdd = () => { try { return localStorage.getItem(LAST_ADD) || ''; } catch { return ''; } };
export function openAddMenu(e) {
  const last = lastAdd();
  const items = [...ADD_ITEMS].sort((a, b) => (b.id === last) - (a.id === last));
  openMenu(e && e.currentTarget ? e : null, items.map((it) => ({
    label: it.label, icon: it.icon,
    onSelect: () => { try { localStorage.setItem(LAST_ADD, it.id); } catch {} it.run(); },
  })), { title: 'Add' });
}

// =====================================================================
// QUICK ADD
// =====================================================================
export function openQuickAdd(opts = {}) {
  openOverlay((close) => <QuickAdd close={close} {...opts} />, { kind: 'sheet', quick: true });
}
const ESTIMATES = [15, 30, 45, 60, 90, 120, 180, 240];
const estLabel = (m) => (m < 60 ? m + ' min' : m % 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m / 60 + ' h');
function QuickAdd({ close, when = 'today', date, time, projectId = null }) {
  const t0 = today(), t1 = addDays(t0, 1);
  // Starting mode follows what opened the sheet: a calendar slot passes its date and time.
  const startMode = date ? (date === t0 ? 'today' : date === t1 ? 'tomorrow' : 'pick') : when === 'none' ? 'none' : when === 'tomorrow' ? 'tomorrow' : 'today';
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState(startMode);
  const [workDate, setWorkDate] = useState(date || (startMode === 'tomorrow' ? t1 : t0));
  const [workTime, setWorkTime] = useState(time || '');
  const [pid, setPid] = useState(projectId);
  const [cat, setCat] = useState(M.settings().defaultCategory);
  const [dl, setDl] = useState({ date: '', time: '' });
  const [est, setEst] = useState(M.settings().defaultEstimate || '');
  const [steps, setSteps] = useState([]);
  const [stepDraft, setStepDraft] = useState('');
  const [notes, setNotes] = useState('');
  const [more, setMore] = useState(!!projectId);
  const project = pid && get('pmProjects', pid);
  const pick = (m) => { setMode(m); if (m === 'today') setWorkDate(t0); else if (m === 'tomorrow') setWorkDate(t1); else if (m === 'pick' && (workDate === t0 || workDate === t1)) setWorkDate(addDays(t0, 2)); };
  const scheduled = mode !== 'none';
  const addStep = () => { const v = stepDraft.trim(); if (!v) return; setSteps([...steps, { id: Math.random().toString(36).slice(2, 10), title: v, done: false, order: steps.length }]); setStepDraft(''); };
  const add = () => {
    const tt = title.trim();
    if (!tt) { toast('Write the task first.', { tone: 'warn' }); const el = document.getElementById('qa-title'); if (el) el.focus(); return; }
    const pending = stepDraft.trim() ? [...steps, { id: Math.random().toString(36).slice(2, 10), title: stepDraft.trim(), done: false, order: steps.length }] : steps;
    const wd = scheduled ? workDate || null : null;
    const t = M.newTask({ title: tt, workDate: wd, workTime: wd ? workTime || null : null, projectId: pid || null, categoryId: pid ? null : cat, deadlineDate: dl.date || null, deadlineTime: dl.date ? dl.time || null : null, estimateMinutes: est ? +est : null, subtasks: pending, notes });
    close();
    toast(wd ? 'Added for ' + relDay(wd).toLowerCase() + (workTime ? ' ' + workTime : '') : 'Added to Inbox', { action: { label: 'Open', run: () => navigate('/tasks/' + t.id) } });
  };
  const tiles = [{ id: 'today', label: 'Today' }, { id: 'tomorrow', label: 'Besok' }, { id: 'pick', label: 'Pick date' }, { id: 'none', label: 'No schedule', icon: 'clock' }];
  return (
    <>
      <SheetHead title="Add task" onClose={close} />
      <div class="row gap-8" style={{padding:"0 24px 12px"}}><button class="chip on">Task</button><button class="chip" onClick={() => { close(); openEventSheet(null, {date:workDate,time:workTime,projectId:pid}); }}>Event</button></div>
      <SheetBody>
        <div class="form">
          <input class="qa-title" id="qa-title" value={title} placeholder="What needs doing?" aria-label="Task title" onInput={(e) => setTitle(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } }} autoFocus enterKeyHint="done" />
          <div class="qa-tiles" role="radiogroup" aria-label="Work schedule">
            {tiles.map((o) => <button type="button" role="radio" aria-checked={mode === o.id} class={'qa-tile' + (mode === o.id ? ' on' : '')} onClick={() => pick(o.id)}><Icon name={o.icon || 'calendar'} size={18} />{o.label}</button>)}
          </div>
          {scheduled && (
            <Field label="Work schedule">
              <div class="dt-pair"><DateInput id="qa-wd" value={workDate} clearable={false} onChange={(v) => { setWorkDate(v); setMode(v === t0 ? 'today' : v === t1 ? 'tomorrow' : 'pick'); }} /><TimeInput id="qa-wt" value={workTime} onChange={setWorkTime} /></div>
            </Field>
          )}
          <details class="more-details" open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
            <summary>More<Icon name="chevronDown" size={16} /></summary>
            <div class="form" style={{ marginTop: 10 }}>
          <Field label="Project (optional)">
            <button type="button" class="qa-project" onClick={() => pickProject({ onPick: (p) => setPid(p ? p.id : null) })}>
              {project ? <span class={'cat-dot t-' + M.projectCategory(project).color} aria-hidden="true" /> : <Icon name="folder" size={17} />}
              <span class="grow ellipsis">{project ? project.name : 'No project'}</span><Icon name="chevronDown" size={15} />
            </button>
          </Field>
          {!project && (
            <Field label="Category">
              <div class="row gap-6 wrap" role="radiogroup" aria-label="Category">
                {M.categories().map((c) => <button type="button" role="radio" aria-checked={cat === c.id} class={'chip' + (cat === c.id ? ' on' : '')} onClick={() => setCat(c.id)}><span class={'cat-dot t-' + c.color} aria-hidden="true" />{c.name}</button>)}
              </div>
            </Field>
          )}
          <Field label="Estimate" htmlFor="qa-est">
            <div class="select-wrap"><select id="qa-est" class="input select" value={est || ''} onChange={(e) => setEst(e.currentTarget.value)}><option value="">No estimate</option>{ESTIMATES.map((m) => <option value={m}>{estLabel(m)}</option>)}</select><Icon name="chevronDown" size={16} class="select-caret" /></div>
          </Field>
          <Field label="Deadline (optional)"><div class="dt-pair"><DateInput id="qa-dl" value={dl.date} onChange={(v) => setDl({ ...dl, date: v })} /><TimeInput id="qa-dlt" value={dl.time} onChange={(v) => setDl({ ...dl, time: v })} /></div></Field>
          <Field label="Subtasks (optional)">
            <div class="qa-steps">
              {steps.map((st) => <div class="qa-step"><span class="qa-box" aria-hidden="true" /><input value={st.title} aria-label="Subtask" onInput={(e) => setSteps(steps.map((x) => (x.id === st.id ? { ...x, title: e.currentTarget.value } : x)))} /><button type="button" class="icon-btn ghost xs" aria-label="Remove subtask" onClick={() => setSteps(steps.filter((x) => x.id !== st.id))}><Icon name="x" size={13} /></button></div>)}
              <div class="qa-step add"><Icon name="plus" size={15} /><input id="qa-step" value={stepDraft} placeholder="Add subtask" aria-label="Add subtask" onInput={(e) => setStepDraft(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addStep(); } }} /></div>
            </div>
          </Field>
          <Field label="Notes (optional)"><TextArea id="qa-notes" value={notes} onInput={setNotes} minRows={2} placeholder="Context, links, what done looks like" /></Field>
              <div class="qa-more">
                <button class="btn outline" onClick={() => { close(); openProjectSheet(); }}><Icon name="plus" size={15} />Project</button>
                <button class="btn outline" onClick={() => { close(); openClientSheet(); }}><Icon name="plus" size={15} />Client</button>
                <button class="btn outline" onClick={() => { close(); createInvoiceAndOpen({}); }}><Icon name="plus" size={15} />Invoice</button>
              </div>
            </div>
          </details>
          <div class="qa-hint">Tulis dulu, detailnya nanti.</div>
          <div class="qa-actions"><button class="btn soft grow" onClick={close}>Cancel</button><button class="btn primary grow" onClick={add}>Add task</button></div>
        </div>
      </SheetBody>
    </>
  );
}

// =====================================================================
// SEARCH
// =====================================================================
export function openSearch() { openOverlay((close) => <Search close={close} />, { kind: 'sheet', wide: true }); }
function SearchPage() { return <div class="page narrow"><Search /></div>; }
function Search({ close }) {
  useStore();
  const [q, setQ] = useState('');
  const term = q.trim().toLowerCase();
  const has = (...xs) => xs.some((x) => (x || '').toString().toLowerCase().includes(term));
  const go = (path) => { close && close(); navigate(path); };
  const groups = [];
  if (term) {
    const tasks = M.liveTasks().filter((t) => has(t.title, t.notes, (t.subtasks || []).map((s) => s.title).join(' '))).slice(0, 8);
    const projects = M.liveProjects().filter((p) => has(p.name, p.brief, p.notes, M.clientName(p.clientId))).slice(0, 8);
    const clients = M.liveClients().filter((c) => has(c.name, c.pic, c.email, c.phone)).slice(0, 6);
    const invoices = M.liveInvoices().filter((i) => has(i.number, M.clientName(i.clientId), (i.items || []).map((x) => x.desc).join(' '))).slice(0, 6);
    if (tasks.length) groups.push({ label: 'Tasks', rows: tasks.map((t) => ({ key: t.id, icon: 'square', title: t.title, meta: [M.projectName(t.projectId), t.workDate ? whenLabel(t.workDate, t.workTime) : M.isOpen(t) ? 'Inbox' : 'Done'].filter(Boolean).join(' · '), path: '/tasks/' + t.id })) });
    if (projects.length) groups.push({ label: 'Projects', rows: projects.map((p) => ({ key: p.id, icon: 'folder', title: p.name, meta: (p.clientId ? M.clientName(p.clientId) + ' · ' : '') + M.stageOf(p.stage).label, path: '/projects/' + p.id })) });
    if (clients.length) groups.push({ label: 'Clients', rows: clients.map((c) => ({ key: c.id, icon: 'users', title: c.name, meta: c.pic || '', path: '/clients/' + c.id })) });
    if (invoices.length) groups.push({ label: 'Invoices', rows: invoices.map((i) => { const c = M.calcInvoice(i); return { key: i.id, icon: 'file', title: i.number, meta: M.clientName(i.clientId) + ' · ' + fmtMoney(c.total, i.currency), badge: <InvoicePill status={c.status} />, path: '/invoices/' + i.id }; }) });
  }
  const recent = (M.meta('recent', { items: [] }).items || []).map((x) => {
    const coll = { project: 'pmProjects', client: 'clients', invoice: 'invoices', task: 'pmTasks' }[x.type];
    const r = coll && get(coll, x.id);
    if (!r || r.deletedAt) return null;
    return { key: x.type + x.id, icon: { project: 'folder', client: 'users', invoice: 'file', task: 'square' }[x.type], title: r.name || r.number || r.title, meta: x.type[0].toUpperCase() + x.type.slice(1), path: '/' + x.type + 's/' + x.id };
  }).filter(Boolean).slice(0, 6);
  const Rows = ({ rows }) => rows.map((r) => <button class="list-row clickable" onClick={() => go(r.path)}><span class="row-ic"><Icon name={r.icon} size={16} /></span><div class="row-main"><div class="row-title">{r.title}</div>{r.meta && <div class="row-meta">{r.meta}</div>}</div>{r.badge}</button>);
  const body = (
    <>
      <div class="search-box big"><Icon name="search" size={18} /><input id="global-search" value={q} placeholder="Tasks, projects, clients, invoices" onInput={(e) => setQ(e.currentTarget.value)} ref={(el) => el && setTimeout(() => el.focus(), 50)} onKeyDown={(e) => { if (e.key === 'Enter' && groups[0]) go(groups[0].rows[0].path); }} />{q && <button class="icon-btn ghost xs" aria-label="Clear" onClick={() => setQ('')}><Icon name="x" size={14} /></button>}</div>
      {term && !groups.length && <div class="empty"><div class="empty-title">Nothing matches "{q}"</div><div class="empty-text">Try a client name, an invoice number or a word from a task.</div></div>}
      {groups.map((g) => <div class="result-group"><div class="group-label">{g.label}</div><Rows rows={g.rows} /></div>)}
      {!term && <div class="result-group"><div class="group-label">Recently opened</div>{recent.length ? <Rows rows={recent} /> : <div class="quiet-note">Things you open show up here.</div>}</div>}
    </>
  );
  if (!close) return body;
  return <><SheetHead title="Search" onClose={close} /><SheetBody>{body}</SheetBody></>;
}
export { StagePill };
