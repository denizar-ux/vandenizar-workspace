-- Daily backup of the money app at 00.10 WIB (17:10 UTC), then up to three more tries the same night if it failed.
-- The secret is read from push_config when the job runs, so it is not stored here.
select cron.schedule(
  'money-backup',
  '10,40 17,18 * * *',
  $$
  select net.http_post(
    url := 'https://ngdsdkqimosiiqzdacci.supabase.co/functions/v1/money-backup',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select cron_secret from public.push_config where id = 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
