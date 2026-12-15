-- Mandats réguliers : facturation mensuelle préparée automatiquement.
-- A chantier with billing_mode set is a regular mandate. Its visits are the
-- planning events linked to it. On the 1st of each month the edge function
-- mandate-invoices prepares one draft facture per mandate for the previous
-- month (one line per visit date, hours planned in the mandate), then
-- notifies the finance members, who check it before sending it.

alter table public.projects
  add column if not exists billing_mode text,
  add column if not exists billing_rate numeric(12, 2),
  add column if not exists billing_label text,
  add column if not exists billing_note text,
  add column if not exists billing_hours_per_visit numeric(6, 2);

alter table public.projects drop constraint if exists projects_billing_mode_check;
alter table public.projects add constraint projects_billing_mode_check
  check (billing_mode is null or billing_mode in ('hour', 'visit', 'monthly'));

-- 'YYYY-MM': the month a mandate facture covers. One facture per mandate
-- and month, so running the preparation twice never duplicates it.
alter table public.factures add column if not exists billing_period text;
create unique index if not exists factures_project_billing_period_key
  on public.factures (project_id, billing_period)
  where billing_period is not null and project_id is not null;

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type = any (array[
  'devis_stale_draft', 'devis_expiring_soon', 'facture_overdue', 'recurring_expense_due',
  'extra_work_accepted', 'feed_message', 'devis_accepted', 'join_request_received',
  'payslip_ready', 'devis_bounced', 'devis_viewed', 'fiduciary_access_request',
  'fiduciary_access_update', 'fiduciary_request', 'email_bounced', 'email_replied',
  'facture_viewed', 'relief_ready', 'relief_failed', 'mandate_invoices_ready'
])) not valid;

-- 1st of each month at 05:17 UTC (06:17 / 07:17 in Switzerland).
select cron.unschedule('mandate-invoices') where exists (select 1 from cron.job where jobname = 'mandate-invoices');
select cron.schedule(
  'mandate-invoices',
  '17 5 1 * *',
  $$
  select net.http_post(
    url := 'https://krijilwxhdlzflvnvrtl.supabase.co/functions/v1/mandate-invoices',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Dispatch-Secret', coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'dispatch_secret'), '')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
