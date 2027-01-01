// Money app push: one reminder each evening to log the day's spending.
// Reads money_records (settings and today's entries), sends to money_push_subscriptions.
// Called every 5 minutes by pg_cron (x-cron-secret header), or by a signed-in user to send a test.
// Sent keys go in push_sent with an "m:" prefix, so each person gets at most one reminder a day.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import webpush from 'npm:web-push@3.6.7';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const WINDOW = 30; // minutes a late reminder is still worth sending

// Asia/Jakarta has no DST: UTC+7
function wib() {
  const d = new Date(Date.now() + 7 * 3600e3);
  return { date: d.toISOString().slice(0, 10), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
function toMin(t: unknown) {
  const m = /^(\d{1,2}):(\d{2})/.exec(typeof t === 'string' ? t : '');
  return m ? +m[1] * 60 + +m[2] : 21 * 60;
}

let vapidReady = false;
async function config() {
  const { data, error } = await sb.from('push_config').select('*').eq('id', 1).single();
  if (error) throw error;
  if (!vapidReady) { webpush.setVapidDetails('mailto:hello@vandenizar.com', data.vapid_public, data.vapid_private); vapidReady = true; }
  return data;
}

async function sendTo(userId: string, payload: Record<string, unknown>) {
  const { data: subs, error } = await sb.from('money_push_subscriptions').select('id,endpoint,p256dh,auth').eq('user_id', userId);
  if (error) throw error;
  let ok = 0;
  for (const s of subs || []) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: 'high' });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await sb.from('money_push_subscriptions').delete().eq('id', s.id);
      else console.error('push failed', code, (e as Error).message);
    }
  }
  return ok;
}

async function runForUser(userId: string) {
  const now = wib();
  const { data: meta, error } = await sb.from('money_records').select('data').eq('user_id', userId).eq('coll', 'meta').eq('id', 'money').eq('deleted', false).maybeSingle();
  if (error) throw error;
  const at = toMin(meta?.data?.remindTime);
  if (now.min < at || now.min >= at + WINDOW) return 0;
  const { count, error: countErr } = await sb.from('money_records').select('id', { count: 'exact', head: true })
    .eq('user_id', userId).eq('coll', 'mTx').eq('deleted', false).eq('data->>date', now.date).eq('data->>type', 'expense').is('data->>recurId', null);
  if (countErr) throw countErr;
  const { error: claimed } = await sb.from('push_sent').insert({ user_id: userId, key: `m:eve:${now.date}` });
  if (claimed) return 0; // already sent today
  const n = count || 0;
  const id = meta?.data?.lang === 'id';
  return await sendTo(userId, {
    tag: 'vz-money-eve',
    title: n ? (id ? 'Ada lagi hari ini?' : 'Anything else today?') : id ? 'Hari ini keluar apa aja?' : 'What did you spend today?',
    body: n
      ? (id ? `${n} pengeluaran sudah tercatat. Tap untuk tambah sisanya.` : `${n} ${n === 1 ? 'expense' : 'expenses'} logged so far. Tap to add the rest.`)
      : id ? 'Belum ada yang dicatat. Tap kategori, ketik nominalnya.' : 'Nothing logged yet. Tap a category and type the amount.',
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const cfg = await config();
    const secret = req.headers.get('x-cron-secret');
    if (secret) {
      if (secret !== cfg.cron_secret) return json({ error: 'forbidden' }, 403);
      const { data: subs, error } = await sb.from('money_push_subscriptions').select('user_id');
      if (error) throw error;
      let sent = 0;
      for (const u of new Set((subs || []).map((s) => s.user_id))) {
        try { sent += await runForUser(u as string); } catch (e) { console.error('user failed', (e as Error).message); }
      }
      return json({ ok: true, sent });
    }
    const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u } = await sb.auth.getUser(jwt);
    if (!u?.user) return json({ error: 'Sign in first.' }, 401);
    const { data: meta } = await sb.from('money_records').select('data').eq('user_id', u.user.id).eq('coll', 'meta').eq('id', 'money').eq('deleted', false).maybeSingle();
    const id = meta?.data?.lang === 'id';
    const sent = await sendTo(u.user.id, { title: id ? 'Pengingat aktif' : 'Reminders are on', body: id ? 'Tiap malam notif ini nanya keluar apa aja. Tap untuk buka kategori.' : 'Each evening this asks what you spent. Tap it to open your categories.', tag: 'vz-money-test' });
    return json({ ok: true, sent });
  } catch (e) {
    console.error((e as Error).message);
    return json({ error: 'Something went wrong. Try again.' }, 500);
  }
});
