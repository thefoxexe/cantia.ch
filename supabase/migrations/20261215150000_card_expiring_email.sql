-- E-mail « votre carte expire avant le renouvellement » (send-card-expiring-email).
-- Remembers for which renewal date the e-mail was sent, so it goes out once
-- per renewal. Service role only: no grant to authenticated or anon.
alter table public.organizations add column if not exists card_expiring_email_for timestamptz;

-- Every morning at 07:41 (UTC): subscriptions renewing within 10 days whose
-- card expires before the renewal date.
select cron.unschedule('card-expiring-emails') where exists (select 1 from cron.job where jobname = 'card-expiring-emails');
select cron.schedule(
  'card-expiring-emails',
  '41 7 * * *',
  $$
  select net.http_post(
    url := 'https://krijilwxhdlzflvnvrtl.supabase.co/functions/v1/send-card-expiring-email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Dispatch-Secret', coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'dispatch_secret'), '')
    ),
    body := '{}'::jsonb
  );
  $$
);
