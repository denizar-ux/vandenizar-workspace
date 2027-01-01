-- Log of the money app's daily backups: one row per run, so Settings can show the last one.
create table if not exists public.money_backups (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  for_date date not null,
  ran_at timestamptz not null default now(),
  ok boolean not null,
  via text check (via in ('email', 'drive')),
  sent_to text,
  records integer,
  error text
);
create index if not exists money_backups_user on public.money_backups (user_id, ran_at desc);
alter table public.money_backups enable row level security;
revoke all on public.money_backups from anon, authenticated;
grant select on public.money_backups to authenticated;
drop policy if exists "own backups select" on public.money_backups;
create policy "own backups select" on public.money_backups for select to authenticated using (user_id = (select auth.uid()));
