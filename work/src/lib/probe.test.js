// Probing the new money and pipeline rules for holes.
import { resetForTests, put, get, all } from './db.js';
import * as M from './model.js';

const inv = (o) => put('invoices', { currency: 'IDR', date: '2026-12-01', dueDate: '2026-12-10', sentAt: Date.now(), items: [{ id: 'x', title: 'Job', qty: 1, rate: 1000000 }], ...o });
beforeEach(() => resetForTests());

it('a voided payment is not income', () => {
  const i = inv({ id: 'i1', number: 'A' });
  put('payments', { id: 'y1', invoiceId: 'i1', amount: 1000000, date: '2026-12-02', voided: true });
  expect(M.financeSummary('2026-12').income).toBe(0);
});
it('a draft invoice is not counted as owed', () => {
  inv({ id: 'i2', number: 'B', sentAt: null });
  expect(M.outstanding().total).toBe(0);
});
it('an invoice in another currency stays out of the totals', () => {
  inv({ id: 'i3', number: 'C', currency: 'USD', items: [{ id: 'x', title: 'Job', qty: 1, rate: 50000 }] });
  put('payments', { id: 'y3', invoiceId: 'i3', amount: 50000, date: '2026-12-02' });
  expect(M.financeSummary('2026-12').income).toBe(0);
  expect(M.outstanding().total).toBe(0);
});
it('an expense on a deleted project still counts, and does not crash', () => {
  put('pmProjects', { id: 'p1', name: 'Gone', deletedAt: Date.now() });
  M.saveLedger({ kind: 'expense', date: '2026-12-02', amount: 500000, category: 'Transport', projectId: 'p1' });
  expect(M.financeSummary('2026-12').expense).toBe(500000);
});
it('profit can go negative', () => {
  M.saveLedger({ kind: 'expense', date: '2026-12-02', amount: 900000, category: 'Crew' });
  expect(M.financeSummary('2026-12').profit).toBe(-900000);
});
it('a month with nothing in it is empty, not an error', () => {
  const s = M.financeSummary('2026-01');
  expect(s.income + s.expense).toBe(0);
  expect(M.moneyMonths()).toEqual([]);
});
it('moving a job back from Done lands it in Deal, not in limbo', () => {
  const p = M.newProject({ name: 'J', stage: 'completed', billing: true });
  M.moveDeal(get('pmProjects', p.id), 'deal');
  expect(M.dealColumn(get('pmProjects', p.id))).toBe('deal');
  expect(get('pmProjects', p.id).completedAt).toBe(null);
});
it('a job pushed back to Prospect keeps a stage its own workflow knows', () => {
  const p = M.newProject({ name: 'G', workflow: 'general', stage: 'in_progress', billing: true });
  M.setProjectStep(p.id, 'proposal');
  const after = get('pmProjects', p.id);
  const flow = M.stagesFor(after).map((s) => s.id);
  expect(M.dealColumn(after)).toBe('prospect');
  expect(flow).toContain(after.stage);
});
it('two jobs for one client sit in two columns and both carry a value', () => {
  const c = put('clients', { id: 'c1', name: 'Repeat' });
  const a = M.newProject({ name: 'Job A', clientId: 'c1', stage: 'editing', billing: true });
  const b = M.newProject({ name: 'Job B', clientId: 'c1', stage: 'lead', billing: true, value: 7000000 });
  inv({ id: 'i4', number: 'D', clientId: 'c1', projectId: a.id, items: [{ id: 'x', title: 'Job', qty: 1, rate: 3000000 }] });
  const deals = M.pipelineDeals();
  const byName = (n) => deals.find((d) => d.project?.name === n);
  expect(byName('Job A').column).toBe('deal');
  expect(byName('Job B').column).toBe('prospect');
  expect(M.dealValue(byName('Job A'))).toBe(3000000);
  expect(M.dealValue(byName('Job B'))).toBe(7000000);
  expect(deals.filter((d) => !d.project && d.client?.id === 'c1')).toEqual([]);
});
it('a new freelance project starts somewhere the pipeline can see', () => {
  const p = M.newProject({ name: 'Fresh', billing: true, stage: 'planned' });
  expect(['prospect', 'deal', 'done']).toContain(M.dealColumn(get('pmProjects', p.id)));
});
it('a job can be born in Prospect, not only moved there later', () => {
  const p = M.newProject({ name: 'Chasing', billing: true, stage: 'lead' });
  expect(M.dealColumn(get('pmProjects', p.id))).toBe('prospect');
});
it('the ledger survives a reload of the collections list', () => {
  M.saveLedger({ kind: 'expense', date: '2026-12-02', amount: 100, category: 'Other' });
  expect(all('ledger').length).toBe(1);
});
it('a Done card says Unpaid until the invoice is paid, not Paid', () => {
  put('pmProjects', { id: 'pd', name: 'Shot only', billing: true, stage: 'completed' });
  const d = { project: get('pmProjects', 'pd'), column: 'done' };
  expect(M.dealPayState(d)).toBe('delivered');
  inv({ id: 'id1', number: 'D', projectId: 'pd', dueDate: '2999-12-31' });
  expect(M.dealPayState(d)).toBe('unpaid');
  put('payments', { id: 'yd', invoiceId: 'id1', amount: 1000000, date: '2026-12-02' });
  expect(M.dealPayState(d)).toBe('paid');
});
