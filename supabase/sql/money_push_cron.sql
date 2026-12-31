-- Runs money-push every 5 minutes. The secret is read from push_config when the job runs, so it is not stored here.
select cron.schedule(
  'money-push',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://ngdsdkqimosiiqzdacci.supabase.co/functions/v1/money-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select cron_secret from public.push_config where id = 1)),
    body := '{}'::jsonb
  ) where exists (select 1 from public.money_push_subscriptions);
  $$
);
