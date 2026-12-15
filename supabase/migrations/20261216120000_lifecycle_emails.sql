-- Follow-up e-mails (send-lifecycle-email), validated texts.
--   Signed up without a card (never chose a plan, never had a trial):
--     2 days  send-signup-reminder-email (existing)
--     5 days  nocard_2
--     9 days  nocard_3, the last one
--   Trial cancelled before paying: the cancellation e-mail (send-billing-email)
--     asks why, the existing trial-ended e-mail follows, then winback 3 weeks
--     after the end.
-- Nobody in a normal trial gets anything. Each step has a window (5 to 12
-- days, 9 to 16, 21 to 35) so older accounts are not all written to at once
-- when this goes live. Internal organizations are left out.

-- The 2-day reminder: only people who signed up without a card (a cancelled
-- organization also has no plan, and must not get « presque prêt »).
create or replace function public.send_incomplete_signup_reminders()
returns void
language plpgsql security definer set search_path = public, vault as $$
declare
  v_org record;
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'dispatch_secret';

  for v_org in
    select id from public.organizations
    where plan_id is null
      and plan_selected = false
      and subscription_status is null
      and not coalesce(trial_used, false)
      and not coalesce(is_internal, false)
      and created_at < now() - interval '2 days'
      and signup_reminder_email_sent_at is null
  loop
    perform net.http_post(
      url := 'https://krijilwxhdlzflvnvrtl.supabase.co/functions/v1/send-signup-reminder-email',
      headers := jsonb_build_object('Content-Type', 'application/json', 'X-Dispatch-Secret', coalesce(v_secret, '')),
      body := jsonb_build_object('organization_id', v_org.id)
    );
  end loop;
end;
$$;

revoke all on function public.send_incomplete_signup_reminders() from public;
revoke execute on function public.send_incomplete_signup_reminders() from anon, authenticated;

create or replace function public.send_lifecycle_emails()
returns void
language plpgsql security definer set search_path = public, vault as $$
declare
  v record;
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'dispatch_secret';

  for v in
    -- no card, 5 days (after the 2-day reminder)
    select o.id, 'nocard_2' as kind
    from public.organizations o
    where o.plan_id is null and o.subscription_status is null
      and not coalesce(o.trial_used, false) and not coalesce(o.is_internal, false)
      and o.signup_reminder_email_sent_at is not null
      and o.created_at between now() - interval '12 days' and now() - interval '5 days'
      and not exists (select 1 from public.billing_email_log l where l.organization_id = o.id and l.kind = 'nocard_2')
    union all
    -- no card, 9 days (after the 5-day one)
    select o.id, 'nocard_3'
    from public.organizations o
    where o.plan_id is null and o.subscription_status is null
      and not coalesce(o.trial_used, false) and not coalesce(o.is_internal, false)
      and o.created_at between now() - interval '16 days' and now() - interval '9 days'
      and exists (select 1 from public.billing_email_log l where l.organization_id = o.id and l.kind = 'nocard_2')
      and not exists (select 1 from public.billing_email_log l where l.organization_id = o.id and l.kind = 'nocard_3')
    union all
    -- trial cancelled before paying, 3 weeks after it ended
    select o.id, 'winback'
    from public.organizations o
    join lateral (
      select e.event_type, e.detail, e.created_at
      from public.organization_subscription_events e
      where e.organization_id = o.id
      order by e.created_at desc
      limit 1
    ) last on true
    where o.plan_id is null and o.subscription_status = 'canceled'
      and not coalesce(o.is_internal, false)
      and last.event_type = 'canceled' and (last.detail ->> 'was_trialing') = 'true'
      and last.created_at between now() - interval '35 days' and now() - interval '21 days'
      and not exists (select 1 from public.billing_email_log l where l.organization_id = o.id and l.kind = 'winback')
  loop
    perform net.http_post(
      url := 'https://krijilwxhdlzflvnvrtl.supabase.co/functions/v1/send-lifecycle-email',
      headers := jsonb_build_object('Content-Type', 'application/json', 'X-Dispatch-Secret', coalesce(v_secret, '')),
      body := jsonb_build_object('organization_id', v.id, 'kind', v.kind)
    );
  end loop;
end;
$$;

revoke all on function public.send_lifecycle_emails() from public;
revoke execute on function public.send_lifecycle_emails() from anon, authenticated;

select cron.schedule('send-lifecycle-emails', '17 * * * *', $$select public.send_lifecycle_emails()$$);
