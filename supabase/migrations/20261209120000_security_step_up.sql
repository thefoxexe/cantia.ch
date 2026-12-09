-- Security, step 1 (December 2026): two-factor sign-in with an authenticator
-- app (Supabase MFA, TOTP), a fresh check of identity before sensitive
-- actions, and an e-mail alert after them.
--
-- "Step-up": a sensitive action goes through only if, in this session, the
-- user proved who they are in the last 10 minutes, either
--   - with the code of their authenticator app (auth.mfa_amr_claims, updated
--     by Supabase each time a TOTP code is verified), or
--   - when they have no authenticator app, with a 6-digit code received by
--     e-mail (edge function security-code, then security_verify_code below).
-- The check is done by the database (triggers below), not only by the
-- screens: a client that skips the dialog is refused all the same.
--
-- Protected in this step: changing the company IBAN (once one is set), and
-- giving a fiduciary access to the accounting (invitation, acceptance, wider
-- permissions). Each of these also writes a security_events row, which sends
-- an e-mail to the owner and the administrators (edge function security-alert).

-- ─── Codes received by e-mail ──────────────────────────────────────────────
create table if not exists public.security_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists security_codes_user_idx on public.security_codes (user_id, created_at desc);
alter table public.security_codes enable row level security;
-- No policy: only the service role (edge function) and the security definer
-- functions below read or write it.

create table if not exists public.security_step_ups (
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  method text not null check (method in ('email', 'totp')),
  verified_at timestamptz not null default now(),
  primary key (user_id, session_id)
);
alter table public.security_step_ups enable row level security;

-- Whether this user has a verified authenticator app.
create or replace function public.security_has_totp(p_user uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = public, auth
as $$
  select exists (select 1 from auth.mfa_factors f where f.user_id = p_user and f.factor_type = 'totp' and f.status = 'verified');
$$;

-- True when the current session proved the user's identity in the last 10
-- minutes. Calls without a user (service role, cron) are not concerned.
create or replace function public.security_step_up_ok()
returns boolean
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_sid uuid;
begin
  if v_uid is null then return true; end if;
  begin
    v_sid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  exception when others then v_sid := null;
  end;
  if v_sid is null then return false; end if;
  if exists (
    select 1 from auth.mfa_amr_claims c
    where c.session_id = v_sid and c.authentication_method = 'totp' and c.updated_at > now() - interval '10 minutes'
  ) then return true; end if;
  -- The e-mail code only counts for a user without an authenticator app.
  if not public.security_has_totp(v_uid) and exists (
    select 1 from public.security_step_ups s
    where s.user_id = v_uid and s.session_id = v_sid and s.method = 'email' and s.verified_at > now() - interval '10 minutes'
  ) then return true; end if;
  return false;
end;
$$;

-- For the screens: whether to ask before trying, and which way.
create or replace function public.security_step_up_status()
returns jsonb
language sql stable security definer set search_path = public, auth
as $$
  select jsonb_build_object('ok', public.security_step_up_ok(), 'totp', public.security_has_totp(auth.uid()));
$$;

-- Checks a code received by e-mail (sent by the edge function security-code).
-- Five attempts per code, 10 minutes of validity.
create or replace function public.security_verify_code(p_code text)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_sid uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  v_row public.security_codes%rowtype;
  v_hash text;
begin
  if v_uid is null or v_sid is null then raise exception 'Accès refusé'; end if;
  if public.security_has_totp(v_uid) then
    return jsonb_build_object('ok', false, 'reason', 'use_totp');
  end if;
  select * into v_row from public.security_codes
   where user_id = v_uid and session_id = v_sid and used_at is null and expires_at > now()
   order by created_at desc limit 1 for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;
  if v_row.attempts >= 5 then return jsonb_build_object('ok', false, 'reason', 'too_many'); end if;
  v_hash := encode(digest(regexp_replace(coalesce(p_code, ''), '\D', '', 'g') || ':' || v_uid::text, 'sha256'), 'hex');
  if v_hash <> v_row.code_hash then
    update public.security_codes set attempts = attempts + 1 where id = v_row.id;
    return jsonb_build_object('ok', false, 'reason', case when v_row.attempts + 1 >= 5 then 'too_many' else 'wrong' end);
  end if;
  update public.security_codes set used_at = now() where id = v_row.id;
  insert into public.security_step_ups (user_id, session_id, method, verified_at)
  values (v_uid, v_sid, 'email', now())
  on conflict (user_id, session_id) do update set method = 'email', verified_at = now();
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.security_step_up_status() to authenticated;
grant execute on function public.security_verify_code(text) to authenticated;
revoke execute on function public.security_step_up_ok() from anon;
revoke execute on function public.security_has_totp(uuid) from anon, authenticated;

-- ─── Journal and alerts ────────────────────────────────────────────────────
create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  kind text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  alerted_at timestamptz
);
create index if not exists security_events_org_idx on public.security_events (organization_id, created_at desc);
alter table public.security_events enable row level security;
drop policy if exists security_events_read on public.security_events;
create policy security_events_read on public.security_events for select to authenticated
  using (user_id = auth.uid() or (organization_id is not null and public.is_org_admin(organization_id)));

create or replace function public.security_event_dispatch()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform net.http_post(
    url := 'https://krijilwxhdlzflvnvrtl.supabase.co/functions/v1/security-alert',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Dispatch-Secret', coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'dispatch_secret'), '')
    ),
    body := jsonb_build_object('event_id', new.id)
  );
  return new;
end;
$$;
drop trigger if exists security_events_dispatch on public.security_events;
create trigger security_events_dispatch after insert on public.security_events
  for each row execute function public.security_event_dispatch();

-- Logged by the app after enabling or removing an authenticator app (alert
-- to the user themselves).
create or replace function public.security_log_mfa(p_kind text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or p_kind not in ('mfa_enabled', 'mfa_disabled') then raise exception 'Accès refusé'; end if;
  insert into public.security_events (organization_id, user_id, kind)
  values (null, auth.uid(), p_kind);
end;
$$;
grant execute on function public.security_log_mfa(text) to authenticated;

-- ─── Company IBAN ──────────────────────────────────────────────────────────
-- Setting the first IBAN stays free (onboarding); changing or removing an
-- existing one needs the check.
create or replace function public.organizations_iban_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.iban is distinct from old.iban and old.iban is not null and auth.uid() is not null then
    if not public.security_step_up_ok() then
      raise exception 'step_up_required' using errcode = 'P0001', hint = 'Vérification d’identité requise pour changer l’IBAN.';
    end if;
  end if;
  if new.iban is distinct from old.iban and auth.uid() is not null then
    insert into public.security_events (organization_id, user_id, kind, details)
    values (new.id, auth.uid(), 'iban_changed', jsonb_build_object(
      'before', case when old.iban is null then null else right(old.iban, 4) end,
      'after', case when new.iban is null then null else right(new.iban, 4) end
    ));
  end if;
  return new;
end;
$$;
drop trigger if exists organizations_iban_guard on public.organizations;
create trigger organizations_iban_guard before update of iban on public.organizations
  for each row execute function public.organizations_iban_guard();

-- ─── Fiduciary access to the accounting ────────────────────────────────────
-- Only what the company's own administrators do is checked; the fiduciary
-- accepting an invitation the company sent is not (the company already
-- proved its identity when inviting).
create or replace function public.fiduciary_access_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_kind text;
begin
  if auth.uid() is null or not public.is_org_admin(new.organization_id) then return new; end if;
  if tg_op = 'INSERT' and new.status in ('ACTIVE', 'PENDING_FIRM') then
    v_kind := case when new.status = 'ACTIVE' then 'fiduciary_granted' else 'fiduciary_invited' end;
  elsif tg_op = 'UPDATE' and new.status = 'ACTIVE' and old.status <> 'ACTIVE' then
    v_kind := 'fiduciary_granted';
  elsif tg_op = 'UPDATE' and new.status in ('ACTIVE', 'PENDING_FIRM', 'PENDING_CLIENT') and not (coalesce(new.permissions, '{}') <@ coalesce(old.permissions, '{}')) then
    v_kind := 'fiduciary_permissions';
  end if;
  if v_kind is null then return new; end if;
  if not public.security_step_up_ok() then
    raise exception 'step_up_required' using errcode = 'P0001', hint = 'Vérification d’identité requise pour l’accès fiduciaire.';
  end if;
  insert into public.security_events (organization_id, user_id, kind, details)
  values (new.organization_id, auth.uid(), v_kind, jsonb_build_object(
    'firm', (select name from public.fiduciary_firms where id = new.firm_id),
    'permissions', new.permissions
  ));
  return new;
end;
$$;
drop trigger if exists fiduciary_access_guard on public.fiduciary_client_access;
create trigger fiduciary_access_guard before insert or update on public.fiduciary_client_access
  for each row execute function public.fiduciary_access_guard();

create or replace function public.fiduciary_invitation_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.kind = 'CLIENT_TO_FIRM' and auth.uid() is not null and public.is_org_admin(new.organization_id) then
    if not public.security_step_up_ok() then
      raise exception 'step_up_required' using errcode = 'P0001', hint = 'Vérification d’identité requise pour l’accès fiduciaire.';
    end if;
    insert into public.security_events (organization_id, user_id, kind, details)
    values (new.organization_id, auth.uid(), 'fiduciary_invited', jsonb_build_object('email', new.email, 'permissions', new.permissions));
  end if;
  return new;
end;
$$;
drop trigger if exists fiduciary_invitation_guard on public.fiduciary_invitations;
create trigger fiduciary_invitation_guard before insert on public.fiduciary_invitations
  for each row execute function public.fiduciary_invitation_guard();

-- ─── Switches (super admin) ────────────────────────────────────────────────
-- Off by default, so that nothing is blocked and no alert leaves before the
-- screens that ask for the code are online. Turned on once deployed:
--   update public.security_settings set enforce_step_up = true, send_alerts = true;
create table if not exists public.security_settings (
  id boolean primary key default true check (id),
  enforce_step_up boolean not null default false,
  send_alerts boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.security_settings enable row level security;
insert into public.security_settings (id) values (true) on conflict (id) do nothing;

create or replace function public.security_step_up_ok()
returns boolean
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_sid uuid;
begin
  if v_uid is null then return true; end if;
  if not coalesce((select enforce_step_up from public.security_settings where id), false) then return true; end if;
  begin
    v_sid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  exception when others then v_sid := null;
  end;
  if v_sid is null then return false; end if;
  if exists (
    select 1 from auth.mfa_amr_claims c
    where c.session_id = v_sid and c.authentication_method = 'totp' and c.updated_at > now() - interval '10 minutes'
  ) then return true; end if;
  if not public.security_has_totp(v_uid) and exists (
    select 1 from public.security_step_ups s
    where s.user_id = v_uid and s.session_id = v_sid and s.method = 'email' and s.verified_at > now() - interval '10 minutes'
  ) then return true; end if;
  return false;
end;
$$;

create or replace function public.security_event_dispatch()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce((select send_alerts from public.security_settings where id), false) then return new; end if;
  perform net.http_post(
    url := 'https://krijilwxhdlzflvnvrtl.supabase.co/functions/v1/security-alert',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Dispatch-Secret', coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'dispatch_secret'), '')
    ),
    body := jsonb_build_object('event_id', new.id)
  );
  return new;
end;
$$;
