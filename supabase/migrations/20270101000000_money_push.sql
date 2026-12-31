-- Evening reminder for the money app: devices that asked for it. Same shape as work_push_subscriptions.
create table if not exists public.money_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device text,
  created_at timestamptz not null default now()
);
create index if not exists money_push_subscriptions_user on public.money_push_subscriptions (user_id);
alter table public.money_push_subscriptions enable row level security;
revoke all on public.money_push_subscriptions from anon;
grant select, insert, update, delete on public.money_push_subscriptions to authenticated;

drop policy if exists "own subs select" on public.money_push_subscriptions;
create policy "own subs select" on public.money_push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own subs insert" on public.money_push_subscriptions;
create policy "own subs insert" on public.money_push_subscriptions for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "own subs update" on public.money_push_subscriptions;
create policy "own subs update" on public.money_push_subscriptions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own subs delete" on public.money_push_subscriptions;
create policy "own subs delete" on public.money_push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));
