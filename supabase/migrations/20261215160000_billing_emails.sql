-- Subscription e-mails (send-billing-email): welcome, scheduled cancellation,
-- plan change, usage limit. One row per e-mail sent; the unique key makes a
-- redelivered Stripe event or a second cron run a no-op.
-- Service role only: RLS on, no policy, no grant.
create table if not exists public.billing_email_log (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind text not null,
  key text not null,
  created_at timestamptz not null default now(),
  unique (organization_id, kind, key)
);
alter table public.billing_email_log enable row level security;
revoke all on public.billing_email_log from anon, authenticated;

-- Organizations that already had a subscription never get the welcome
-- e-mail (it is meant for new subscriptions only).
insert into public.billing_email_log (organization_id, kind, key)
select id, 'welcome', 'once'
from public.organizations
where stripe_subscription_id is not null or plan_id is not null or trial_used is true or stripe_customer_id is not null
on conflict do nothing;

-- Every morning at 08:17 (UTC): members or storage at 90 % of the plan.
select cron.unschedule('billing-limit-emails') where exists (select 1 from cron.job where jobname = 'billing-limit-emails');
select cron.schedule(
  'billing-limit-emails',
  '17 8 * * *',
  $$
  select net.http_post(
    url := 'https://krijilwxhdlzflvnvrtl.supabase.co/functions/v1/send-billing-email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Dispatch-Secret', coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'dispatch_secret'), '')
    ),
    body := '{"kind":"limit_scan"}'::jsonb
  );
  $$
);
