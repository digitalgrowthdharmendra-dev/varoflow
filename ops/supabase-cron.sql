-- ============================================================
-- Varoflow: schedule the automation cron from Supabase itself.
--
-- Run ONCE in the Supabase SQL editor of the production project,
-- after replacing the two placeholders. Not a migration on purpose:
-- it carries a secret and a production URL.
--
-- What it does: every minute, pg_cron calls
--   GET https://app.varoflow.com/api/automations/cron
-- with the x-cron-secret header, which drains automation Wait steps
-- and expires lapsed wait-for-reply runs.
-- ============================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 1. Store the secret in Supabase Vault (same value as the
--    AUTOMATION_CRON_SECRET env var on the app server).
select vault.create_secret('REPLACE_WITH_AUTOMATION_CRON_SECRET', 'automation_cron_secret');

-- 2. Schedule the ping.
select cron.schedule(
  'varoflow-automation-cron',
  '* * * * *',
  $$
  select net.http_get(
    url := 'https://app.varoflow.com/api/automations/cron',
    headers := jsonb_build_object(
      'x-cron-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'automation_cron_secret')
    ),
    timeout_milliseconds := 25000
  );
  $$
);

-- Check it is running (status should be 'succeeded', response 200):
--   select * from cron.job_run_details order by start_time desc limit 5;
--   select status_code, content from net._http_response order by created desc limit 5;
-- Remove it:
--   select cron.unschedule('varoflow-automation-cron');
