-- Actions that always need the identity check (code of the authenticator app,
-- or a code by e-mail without one), on top of the IBAN and the fiduciary
-- access of 20261209120000_security_step_up.sql. Enforced by triggers on the
-- tables, so the check holds whatever the way in (app, RPC, direct API call).
-- Server work (service role, no auth.uid()) is never blocked.
--
--   Company identity  name, IDE number, legal address (once onboarding is done)
--   Ownership         starting a transfer of ownership
--   Team              naming someone administrator (not giving a plain role)
--   Accounting        closing or reopening a fiscal year, locking or unlocking
--                     a period, filing a VAT return or reopening it,
--                     reversing a posted entry
--   Money             payment file for the bank, IBAN of an employee or of a
--                     subcontractor, validating or reversing a payslip
--
-- Each action is written to security_events. Those that warrant it also
-- e-mail the owner and the administrators (templates in the security-alert
-- edge function; kinds without a template are logged only).

-- Raises 'step_up_required' unless the identity was checked in the last
-- 10 minutes, then logs the action.
create or replace function public.security_guard(p_org uuid, p_kind text, p_details jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  if not public.security_step_up_ok() then
    raise exception 'step_up_required' using errcode = 'P0001', hint = p_kind;
  end if;
  insert into public.security_events (organization_id, user_id, kind, details)
  values (p_org, auth.uid(), p_kind, coalesce(p_details, '{}'::jsonb));
end;
$$;
revoke all on function public.security_guard(uuid, text, jsonb) from public, anon, authenticated;

-- ─── Company identity ──────────────────────────────────────────────────────
create or replace function public.organizations_identity_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_fields text[] := '{}';
begin
  if auth.uid() is null or not coalesce(old.onboarding_completed, false) then return new; end if;
  if new.name is distinct from old.name and old.name is not null then v_fields := array_append(v_fields, 'name'); end if;
  if new.ide_number is distinct from old.ide_number and old.ide_number is not null then v_fields := array_append(v_fields, 'ide_number'); end if;
  if (new.street is distinct from old.street and old.street is not null)
     or (new.postal_code is distinct from old.postal_code and old.postal_code is not null)
     or (new.locality is distinct from old.locality and old.locality is not null)
     or (new.address is distinct from old.address and old.address is not null) then
    v_fields := array_append(v_fields, 'address');
  end if;
  if array_length(v_fields, 1) is null then return new; end if;
  perform public.security_guard(new.id, 'company_identity_changed', jsonb_build_object(
    'fields', to_jsonb(v_fields),
    'name_before', case when 'name' = any(v_fields) then old.name end,
    'name_after', case when 'name' = any(v_fields) then new.name end
  ));
  return new;
end;
$$;
drop trigger if exists organizations_identity_guard on public.organizations;
create trigger organizations_identity_guard
  before update of name, ide_number, street, postal_code, locality, address on public.organizations
  for each row execute function public.organizations_identity_guard();

-- ─── Ownership ─────────────────────────────────────────────────────────────
create or replace function public.ownership_transfer_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.security_guard(new.organization_id, 'ownership_transfer', '{}'::jsonb);
  return new;
end;
$$;
drop trigger if exists ownership_transfer_guard on public.organization_ownership_transfers;
create trigger ownership_transfer_guard before insert on public.organization_ownership_transfers
  for each row execute function public.ownership_transfer_guard();

-- ─── Naming an administrator ───────────────────────────────────────────────
-- Only what an administrator does is checked: someone accepting an
-- invitation joins with the role the administrator chose (checked then).
create or replace function public.member_admin_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_org_admin(new.organization_id) then return new; end if;
  if new.role in ('admin', 'owner') and (tg_op = 'INSERT' or old.role not in ('admin', 'owner')) then
    perform public.security_guard(new.organization_id, 'admin_named', jsonb_build_object('member', coalesce(new.full_name, '')));
  end if;
  return new;
end;
$$;
drop trigger if exists member_admin_guard on public.organization_members;
create trigger member_admin_guard before insert or update of role on public.organization_members
  for each row execute function public.member_admin_guard();

create or replace function public.invite_admin_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.role::text in ('admin', 'owner') and (tg_op = 'INSERT' or old.role::text not in ('admin', 'owner')) then
    perform public.security_guard(new.organization_id, 'admin_named', jsonb_build_object('member', coalesce(new.invited_email, '')));
  end if;
  return new;
end;
$$;
drop trigger if exists invite_admin_guard on public.organization_invites;
create trigger invite_admin_guard before insert or update of role on public.organization_invites
  for each row execute function public.invite_admin_guard();

-- ─── Accounting: fiscal years and periods ──────────────────────────────────
create or replace function public.fiscal_year_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_details jsonb := jsonb_build_object('start', new.start_date, 'end', new.end_date);
begin
  if new.status is distinct from old.status then
    if new.status = 'closed' then
      perform public.security_guard(new.organization_id, 'fiscal_year_closed', v_details);
    elsif old.status = 'closed' then
      perform public.security_guard(new.organization_id, 'fiscal_year_reopened', v_details);
    end if;
  end if;
  if new.locked_until_date is distinct from old.locked_until_date then
    if old.locked_until_date is not null and (new.locked_until_date is null or new.locked_until_date < old.locked_until_date) then
      perform public.security_guard(new.organization_id, 'period_unlocked', v_details || jsonb_build_object('before', old.locked_until_date, 'after', new.locked_until_date));
    else
      perform public.security_guard(new.organization_id, 'period_locked', v_details || jsonb_build_object('until', new.locked_until_date));
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists fiscal_year_guard on public.accounting_fiscal_years;
create trigger fiscal_year_guard before update of status, locked_until_date on public.accounting_fiscal_years
  for each row execute function public.fiscal_year_guard();

-- ─── VAT returns ───────────────────────────────────────────────────────────
create or replace function public.vat_declaration_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_details jsonb := jsonb_build_object('start', new.period_start, 'end', new.period_end);
begin
  if tg_op = 'INSERT' then
    -- An upsert fires this before it turns into an update: only a return
    -- that does not exist yet counts as filed here.
    if new.status in ('filed', 'paid') and not exists (
      select 1 from public.vat_declarations d
      where d.organization_id = new.organization_id and d.period_start = new.period_start and d.period_end = new.period_end
    ) then
      perform public.security_guard(new.organization_id, 'vat_filed', v_details);
    end if;
  elsif new.status is distinct from old.status then
    if new.status = 'filed' and old.status = 'draft' then
      perform public.security_guard(new.organization_id, 'vat_filed', v_details);
    elsif new.status = 'draft' and old.status in ('filed', 'paid') then
      perform public.security_guard(new.organization_id, 'vat_reopened', v_details);
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists vat_declaration_guard on public.vat_declarations;
create trigger vat_declaration_guard before insert or update of status on public.vat_declarations
  for each row execute function public.vat_declaration_guard();

-- ─── Reversing a posted entry ──────────────────────────────────────────────
create or replace function public.entry_reversal_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.status = 'extournee' and old.status is distinct from 'extournee' then
    perform public.security_guard(new.organization_id, 'entry_reversed', jsonb_build_object('number', new.entry_number, 'label', new.label));
  end if;
  return new;
end;
$$;
drop trigger if exists entry_reversal_guard on public.accounting_entries;
create trigger entry_reversal_guard before update of status on public.accounting_entries
  for each row execute function public.entry_reversal_guard();

-- ─── Money: payment files ──────────────────────────────────────────────────
create or replace function public.payment_batch_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.security_guard(new.organization_id, 'payment_file', jsonb_build_object('kind', new.kind, 'amount', new.control_sum, 'date', new.execution_date));
  return new;
end;
$$;
drop trigger if exists payment_batch_guard on public.payment_batches;
create trigger payment_batch_guard before insert on public.payment_batches
  for each row execute function public.payment_batch_guard();

-- ─── Money: IBAN of an employee or a subcontractor ─────────────────────────
create or replace function public.payee_iban_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_old text := case when tg_op = 'UPDATE' then old.iban end;
  v_kind text := case when tg_table_name = 'subcontractors' then 'subcontractor_iban' else 'employee_iban' end;
  v_name text;
begin
  if new.iban is not distinct from v_old or new.iban is null and v_old is null then return new; end if;
  if tg_table_name = 'subcontractors' then
    v_name := new.company_name;
  else
    select m.full_name into v_name from public.organization_members m where m.organization_id = new.organization_id and m.user_id = new.user_id;
  end if;
  perform public.security_guard(new.organization_id, v_kind, jsonb_build_object(
    'name', coalesce(v_name, ''),
    'before', case when v_old is null then null else right(v_old, 4) end,
    'after', case when new.iban is null then null else right(new.iban, 4) end
  ));
  return new;
end;
$$;
drop trigger if exists payee_iban_guard on public.subcontractors;
create trigger payee_iban_guard before insert or update of iban on public.subcontractors
  for each row execute function public.payee_iban_guard();
drop trigger if exists payee_iban_guard on public.payroll_profiles;
create trigger payee_iban_guard before insert or update of iban on public.payroll_profiles
  for each row execute function public.payee_iban_guard();

-- ─── Money: payslips ───────────────────────────────────────────────────────
create or replace function public.payroll_slip_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_details jsonb := jsonb_build_object('year', new.year, 'month', new.month, 'net', new.net_chf);
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.status = 'validee' then
    perform public.security_guard(new.organization_id, 'payroll_validated', v_details);
  elsif new.status = 'extournee' then
    perform public.security_guard(new.organization_id, 'payroll_reversed', v_details);
  end if;
  return new;
end;
$$;
drop trigger if exists payroll_slip_guard on public.payroll_slips;
create trigger payroll_slip_guard before update of status on public.payroll_slips
  for each row execute function public.payroll_slip_guard();

comment on function public.security_guard(uuid, text, jsonb) is
  'Identity check before a sensitive action; kinds: company_identity_changed, ownership_transfer, admin_named, fiscal_year_closed, fiscal_year_reopened, period_locked, period_unlocked, vat_filed, vat_reopened, entry_reversed, payment_file, subcontractor_iban, employee_iban, payroll_validated, payroll_reversed';
