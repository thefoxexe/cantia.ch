-- Automatic prospecting removed (December 2026): it brought no customer.
-- Gone: the daily fetch of new companies from the commercial register, the
-- search and check of their e-mails, the welcome drafts of 07:30 and the
-- request form of cantia.ch/nouvelle-entreprise.
--
-- Kept for 60 days, for the 121 companies already written to: their
-- 3-month codes (trial_offer_codes, read by stripe-checkout and
-- trial_offer_preview) and the unsubscribe link (registry_unsubscribe,
-- now a no-op since nothing is sent any more). A job deletes them on
-- 31 January 2027 and then removes itself.

-- 1. The scheduled jobs.
do $$
declare j record;
begin
  for j in select jobname from cron.job where jobname in ('registry-process', 'registry-daily', 'registry-find-emails', 'registry-outreach-prepare') loop
    perform cron.unschedule(j.jobname);
  end loop;
end $$;

-- 2. Functions that read the register tables.
create or replace function public.admin_attention()
returns jsonb
language plpgsql
stable security definer
set search_path = public
as $$
declare
  partners jsonb;
  fiduciaries jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'access denied: not a platform admin';
  end if;

  begin
    partners := public.partners_admin_overview();
  exception when others then
    partners := '{}'::jsonb;
  end;
  begin
    fiduciaries := public.acc_admin_overview();
  exception when others then
    fiduciaries := '{}'::jsonb;
  end;

  return jsonb_build_object(
    'past_due', (select count(*) from public.organizations where subscription_status in ('past_due', 'unpaid')),
    'trials_ending_3d', (select count(*) from public.organizations
                          where subscription_status = 'trialing'
                            and trial_ends_at is not null
                            and trial_ends_at between now() and now() + interval '3 days'),
    'signups_24h', (select count(*) from public.organizations where created_at > now() - interval '24 hours'),
    'incomplete_signups_7d', (select count(*) from public.organizations
                               where created_at > now() - interval '7 days'
                                 and subscription_status is null),
    'cancellation_reasons_7d', (select count(*) from public.subscription_cancellation_reasons
                                 where created_at > now() - interval '7 days'),
    'partner_payouts', coalesce((partners ->> 'to_pay_count')::int, 0),
    'fiduciaries_suspicious', coalesce((fiduciaries ->> 'suspicious')::int, 0)
  );
end;
$$;

create or replace function public.admin_email_list_sent(p_emails text[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n int;
begin
  if not public.is_platform_admin() then
    raise exception 'access denied: not a platform admin';
  end if;
  delete from public.admin_email_list where lower(email) = any(select lower(x) from unnest(p_emails) x);
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- Nothing is sent any more: the unsubscribe link of the e-mails already
-- sent just confirms.
create or replace function public.registry_unsubscribe(p_token uuid)
returns boolean
language sql
security definer
set search_path = public
as $$ select true $$;

-- 3. The rest of the register machinery.
drop function if exists public.admin_registry_outreach_update cascade;
drop function if exists public.admin_registry_update cascade;
drop function if exists public.admin_registry_refresh cascade;
drop function if exists public.admin_registry_pending cascade;
drop function if exists public.registry_process cascade;
drop function if exists public.registry_queue cascade;
drop function if exists public.registry_find_emails cascade;
drop function if exists public.registry_page_signals cascade;
drop function if exists public.registry_legal_links cascade;
drop function if exists public.registry_page_text cascade;
drop function if exists public.registry_page_emails cascade;
drop function if exists public.registry_best_email cascade;
drop function if exists public.registry_domains cascade;
drop function if exists public.registry_name_core cascade;
drop function if exists public.registry_addr_norm cascade;
drop function if exists public.registry_persons cascade;
drop function if exists public.registry_trades cascade;
drop function if exists public.registry_xtext cascade;

drop table if exists public.trial_requests cascade;
drop table if exists public.registry_site_evidence cascade;
drop table if exists public.registry_site_requests cascade;
drop table if exists public.registry_requests cascade;
drop table if exists public.registry_companies cascade;
alter table public.trial_offer_codes drop column if exists registry_id;

-- 4. In 60 days: the codes and the unsubscribe function go too.
select cron.schedule(
  'trial-offer-codes-cleanup',
  '0 3 31 1 *',
  $$
    delete from public.trial_offer_codes;
    drop function if exists public.registry_unsubscribe(uuid);
    select cron.unschedule('trial-offer-codes-cleanup');
  $$
);
