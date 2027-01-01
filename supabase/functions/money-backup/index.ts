// Money app: daily backup to the owner's own Google account.
// Goes through the owner's Apps Script web app (drive_config), the same one that files the monthly review PDFs.
//  - updated script (action "backup"): an email with both files attached
//  - older script: falls back to "upload", which puts the files in Drive under Daily Review / Money backup / <month>
// Called by pg_cron just after midnight WIB (x-cron-secret), or by a signed-in user ("Back up now").
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const COLLS = ['mAccounts', 'mTx', 'mCats', 'mBudgets', 'mRecur', 'mDebts', 'meta'];
type Rec = Record<string, any>;
type Cfg = { script_url: string; token: string; email: string | null };

const wibDate = (ms: number) => new Date(ms + 7 * 3600e3).toISOString().slice(0, 10); // Asia/Jakarta, no DST
const b64 = (s: string) => { const u = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < u.length; i += 0x8000) o += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(o); };
const rp = (n: number) => (n < 0 ? '-' : '') + 'Rp' + Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');

async function script(cfg: Cfg, body: Rec) {
  const res = await fetch(cfg.script_url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...body, token: cfg.token }) });
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { ok: false, error: `Google did not answer (${res.status})` }; }
}

/** Everything the person has, page by page (the API returns at most 1000 rows at a time). */
async function readAll(userId: string) {
  const data: Record<string, Rec[]> = Object.fromEntries(COLLS.map((c) => [c, []]));
  let n = 0;
  for (let from = 0; ; from += 1000) {
    const { data: rows, error } = await sb.from('money_records').select('coll, id, data').eq('user_id', userId).eq('deleted', false).order('coll').order('id').range(from, from + 999);
    if (error) throw error;
    for (const r of rows || []) if (data[r.coll]) { data[r.coll].push({ ...r.data, id: r.id }); n++; }
    if (!rows || rows.length < 1000) return { data, n };
  }
}

const cell = (v: unknown) => { let s = String(v ?? ''); if (/^[=+@]/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function toCsv(data: Record<string, Rec[]>) {
  const acc = Object.fromEntries(data.mAccounts.map((a) => [a.id, a.name])), cats = Object.fromEntries(data.mCats.map((c) => [c.id, c.name]));
  const TYPE: Rec = { expense: 'Expense', income: 'Income', transfer: 'Transfer', adjust: 'Adjustment', debt: 'Debt' };
  const rows = [['Date', 'Time', 'Type', 'Amount', 'Admin fee', 'Category', 'Account', 'To account', 'Note', 'Tags']];
  for (const x of [...data.mTx].sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')))) {
    rows.push([x.date, x.time || '', TYPE[x.type] || x.type, String(x.amount), String(x.fee || 0), x.catId ? cats[x.catId] || x.catId : '', acc[x.accountId] || '', acc[x.toAccountId] || '', x.note || '', (x.tags || []).join('; ')]);
  }
  return rows.map((r) => r.map(cell).join(',')).join('\n');
}

async function backup(userId: string, date: string) {
  const { data: cfg } = await sb.from('drive_config').select('script_url, token, email').eq('user_id', userId).maybeSingle();
  const log = async (r: Rec) => {
    const { data: row, error } = await sb.from('money_backups').insert({ user_id: userId, for_date: date, ...r }).select('ran_at, ok, via, sent_to, error').single();
    if (error) throw error;
    return row;
  };
  try {
    if (!cfg) return await log({ ok: false, error: 'Google is not connected yet.' });
    const { data, n } = await readAll(userId);
    const base = `Vandenizar Money ${date}`;
    const files = [
      { name: base + '.csv', type: 'text/csv', data: b64('\ufeff' + toCsv(data)) },
      { name: base + '.json', type: 'application/json', data: b64(JSON.stringify({ app: 'vandenizar-money', version: 1, at: new Date().toISOString(), data })) },
    ];
    const day = data.mTx.filter((x) => x.date === date);
    const spent = day.reduce((s, x) => s + (x.type === 'expense' ? x.amount : x.type === 'transfer' ? x.fee || 0 : 0), 0);
    const id = data.meta.find((m) => m.id === 'money')?.lang === 'id';
    const text = id
      ? `Backup Vandenizar Money untuk ${date}.\n\nHari itu: ${day.length} catatan, keluar ${rp(spent)}.\nIsi backup: ${data.mAccounts.length} akun, ${data.mTx.length} transaksi.\n\nFile CSV untuk dibaca. File JSON untuk memulihkan: buka Pengaturan, Impor dan ekspor, Impor atau pulihkan.`
      : `Vandenizar Money backup for ${date}.\n\nThat day: ${day.length} entries, ${rp(spent)} spent.\nIn this backup: ${data.mAccounts.length} accounts, ${data.mTx.length} transactions.\n\nThe CSV is for reading. The JSON is for restoring: open Settings, Import and export, Import or restore.`;
    let r = await script(cfg, { action: 'backup', subject: base, text, files });
    if (r.ok) return await log({ ok: true, via: 'email', sent_to: r.email || cfg.email, records: n });
    if (r.error !== 'Unknown action') return await log({ ok: false, error: String(r.error || 'Google refused it').slice(0, 300) });
    let to = cfg.email;
    for (const f of files) {
      r = await script(cfg, { action: 'upload', year: 'Money backup', month: date.slice(0, 7), name: f.name, data: f.data });
      if (!r.ok) return await log({ ok: false, error: String(r.error || 'Google Drive refused it').slice(0, 300) });
    }
    if (!to) to = (await script(cfg, { action: 'ping' })).email || null;
    return await log({ ok: true, via: 'drive', sent_to: to, records: n });
  } catch (e) {
    console.error((e as Error).message);
    return await log({ ok: false, error: 'The backup stopped halfway. It will try again.' });
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const secret = req.headers.get('x-cron-secret');
    if (secret) {
      const { data: cfg, error } = await sb.from('push_config').select('cron_secret').eq('id', 1).single();
      if (error) throw error;
      if (secret !== cfg.cron_secret) return json({ error: 'forbidden' }, 403);
      const date = wibDate(Date.now() - 12 * 3600e3); // just after midnight this is the day that ended
      const { data: owners, error: e2 } = await sb.from('drive_config').select('user_id');
      if (e2) throw e2;
      const midnight = new Date(Date.parse(wibDate(Date.now()) + 'T00:00:00+07:00')).toISOString();
      let done = 0, failed = 0;
      for (const { user_id } of owners || []) {
        const { data: meta } = await sb.from('money_records').select('data').eq('user_id', user_id).eq('coll', 'meta').eq('id', 'money').eq('deleted', false).maybeSingle();
        if (meta?.data?.backup === false) continue;
        const { count: any } = await sb.from('money_records').select('id', { count: 'exact', head: true }).eq('user_id', user_id).eq('deleted', false);
        if (!any) continue; // nothing to keep
        const { count: sent } = await sb.from('money_backups').select('id', { count: 'exact', head: true }).eq('user_id', user_id).eq('ok', true).gte('ran_at', midnight).eq('for_date', date);
        if (sent) continue; // an earlier run tonight already did it
        (await backup(user_id, date)).ok ? done++ : failed++;
      }
      return json({ ok: true, done, failed });
    }
    const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u } = await sb.auth.getUser(jwt);
    if (!u?.user) return json({ error: 'Sign in first.' }, 401);
    const row = await backup(u.user.id, wibDate(Date.now()));
    return json(row, row.ok ? 200 : 502);
  } catch (e) {
    console.error((e as Error).message);
    return json({ error: 'Something went wrong. Try again.' }, 500);
  }
});
