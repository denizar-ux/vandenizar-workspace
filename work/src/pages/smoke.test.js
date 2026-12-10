// Renders the screens this change touched against real records, so a crash shows up here
// and not on the live site. Plain h() calls: the test runner has no JSX transform.
import { h, render } from 'preact';
// jsdom has no matchMedia; the desktop/phone switch asks for it.
if (!window.matchMedia) window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
import { resetForTests, put, get } from '../lib/db.js';
import { TodayPage } from './today.jsx';
import { FinancePage } from './finance.jsx';
import { ClientsPage, ClientDetail } from './clients.jsx';
import { ProjectDetail } from './projects.jsx';
import { InvoiceEditor } from './invoices.jsx';
import * as M from '../lib/model.js';

const mountHost = (Comp, props) => { const host = document.createElement('div'); document.body.appendChild(host); render(h(Comp, props), host); return host; };
const mount = (Comp, props) => mountHost(Comp, props).textContent;
const clickText = (host, label) => { const b = [...host.querySelectorAll('button')].find((x) => x.textContent.trim() === label); b.click(); return new Promise((r) => setTimeout(r, 0)); };

beforeEach(() => {
  resetForTests();
  put('clients', { id: 'c1', name: 'NAQA ID', pic: 'Rani' });
  put('clients', { id: 'c2', name: 'Lead only' });
  put('pmProjects', { id: 'p1', name: 'Event 28 November', clientId: 'c1', stage: 'editing', categoryId: 'freelance' });
  put('invoices', { id: 'i1', number: 'INV-2026-0085', clientId: 'c1', projectId: 'p1', currency: 'IDR', date: '2026-11-30', dueDate: '2026-12-07', sentAt: Date.now(), items: [{ id: 'it1', title: 'Video', qty: 1, rate: 2000000 }] });
  put('payments', { id: 'y1', invoiceId: 'i1', amount: 2000000, date: '2026-12-03', method: 'Bank transfer', kind: 'Full payment' });
  put('ledger', { id: 'l1', kind: 'expense', date: '2026-12-02', amount: 600000, currency: 'IDR', category: 'Gear rental', projectId: 'p1', note: '2 light kits' });
});

it('renders Today with the money cards', () => {
  const text = mount(TodayPage);
  expect(text).toContain('Start here.');
  expect(text).toContain('Profit');
});
it('renders Finance: income comes from the paid invoice, the expense from the ledger', () => {
  const text = mount(FinancePage);
  expect(text).toContain('Finance.');
  expect(text).toContain('INV-2026-0085');
  expect(text).toContain('2 light kits');
});
it('renders the client pipeline in three columns', () => {
  const text = mount(ClientsPage);
  for (const label of ['Prospect', 'Deal', 'Done']) expect(text).toContain(label);
  expect(text).toContain('Event 28 November');
  expect(text).toContain('Lead only');
});
it('puts two jobs of one client in two different columns', () => {
  put('pmProjects', { id: 'p2', name: 'Ramadhan campaign', clientId: 'c1', stage: 'lead', step: 'proposal', categoryId: 'freelance', value: 12000000 });
  const text = mount(ClientsPage);
  expect(text).toContain('Event 28 November');
  expect(text).toContain('Ramadhan campaign');
  expect(text).toContain('Proposal');
  expect(text).toContain('Rp 12.000.000');
});
it('keeps a client in the pipeline when its only project is in-house', () => {
  put('pmProjects', { id: 'p9', name: 'In-house edit', clientId: 'c2', stage: 'editing', categoryId: 'personal', billing: false });
  const text = mount(ClientsPage);
  expect(text).toContain('Lead only');
  expect(text).not.toContain('In-house edit');
});
it('shows what a delivered job is worth even when the invoice is unpaid', () => {
  put('invoices', { id: 'i2', number: 'INV-2026-0084', clientId: 'c1', projectId: 'p4', currency: 'IDR', date: '2026-11-17', dueDate: '2026-12-01', sentAt: Date.now(), items: [{ id: 'it2', title: 'Shoot', qty: 1, rate: 2200000 }] });
  put('pmProjects', { id: 'p4', name: 'Shot only', clientId: 'c1', stage: 'delivered', categoryId: 'freelance' });
  const d = M.pipelineDeals().find((x) => x.project && x.project.id === 'p4');
  expect(d.column).toBe('done');
  expect(M.dealValue(d)).toBe(2200000);
  expect(M.dealOverdue(d)).toBe(true);
});
it('values a job from its invoice once one exists, and from the estimate before that', () => {
  put('pmProjects', { id: 'p3', name: 'Lookbook', clientId: 'c2', stage: 'lead', categoryId: 'freelance', value: 5000000 });
  const deals = M.pipelineDeals();
  const byName = (n) => deals.find((d) => d.project && d.project.name === n);
  expect(M.dealValue(byName('Lookbook'))).toBe(5000000);
  expect(M.dealValue(byName('Event 28 November'))).toBe(2000000);
  expect(M.dealColumn(byName('Lookbook').project)).toBe('prospect');
});
it('renders a client detail', () => { expect(mount(ClientDetail, { id: 'c1' })).toContain('NAQA ID'); });
it('renders a project detail', () => { expect(mount(ProjectDetail, { id: 'p1' })).toContain('Project flow'); });
it('shows project spend read-only on the billing tab', async () => {
  const host = mountHost(ProjectDetail, { id: 'p1' });
  await clickText(host, 'Billing');
  expect(host.textContent).toContain('Spend on this project');
  expect(host.textContent).toContain('2 light kits');
  expect(host.textContent).toContain('Shown here, not edited here.');
});

it('recaps a client: jobs, how they are going, and the money', () => {
  put('pmProjects', { id: 'p5', name: 'Second job', clientId: 'c1', stage: 'lead', categoryId: 'freelance', value: 3000000 });
  const r = M.clientRecap('c1');
  expect(r.jobs).toBe(2);
  expect(r.prospect).toBe(1);
  expect(r.paid).toBe(2000000);
});
it('switches the client page to the recap table', async () => {
  const host = mountHost(ClientsPage);
  await clickText(host, 'Recap');
  expect(host.textContent).toContain('Still owed');
  expect(host.textContent).toContain('NAQA ID');
  expect(host.textContent).toContain('Total');
});
it('writes a CSV of the month and a summary worth pasting', () => {
  const csv = M.financeCsv('2026-12');
  expect(csv.split('\n')[0]).toContain('Amount');
  expect(csv).toContain('INV-2026-0085');
  expect(csv).toContain('2 light kits');
  expect(M.monthSummaryText('2026-12')).toContain('Belum dibayar');
});
it('builds a WhatsApp link and records that the invoice was chased', () => {
  put('clients', { id: 'c1', name: 'NAQA ID', pic: 'Rani', phone: '0812 3456 7890' });
  const inv = get('invoices', 'i1');
  expect(M.waLink(M.invoicePhone(inv), 'hi')).toContain('wa.me/628123456789');
  expect(M.chaseText(inv)).toContain('INV-2026-0085');
  M.markChased('i1');
  expect(get('invoices', 'i1').chaseCount).toBe(1);
});
it('refuses to build a link from a phone number that is not there', () => {
  expect(M.waLink('', 'hi')).toBe('');
  expect(M.waLink('08', 'hi')).toBe('');
});

it('prints the saved signature on an invoice only when it is turned on, and freezes it on send', () => {
  M.setSettings({ signature: { defaultOn: true, name: 'Denizar', title: 'Owner', image: 'data:image/png;base64,AAA' } });
  const inv = M.newInvoice({ clientId: 'c1' });
  expect(inv.sign).toMatchObject({ on: true, name: 'Denizar', title: 'Owner', image: '' });
  expect(M.invoiceSignature(inv)).toEqual({ name: 'Denizar', title: 'Owner', image: 'data:image/png;base64,AAA' });
  expect(M.invoiceSignature(get('invoices', 'i1'))).toBe(null);
  const host = mountHost(InvoiceEditor, { id: inv.id });
  expect(host.textContent).toContain('Using the signature saved in Settings.');
  M.markSent(inv);
  expect(get('invoices', inv.id).sign.image).toBe('data:image/png;base64,AAA');
  M.setSettings({ signature: { defaultOn: false, name: '', title: '', image: 'data:image/png;base64,BBB' } });
  expect(M.invoiceSignature(get('invoices', inv.id)).image).toBe('data:image/png;base64,AAA');
  expect(M.newInvoice({}).sign.on).toBe(false);
});
