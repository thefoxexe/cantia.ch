-- Roles by module, with three levels (none / view / manage), enforced by
-- the database; modules an administrator locks behind the identity check;
-- invitations that carry the future role.
--
-- 1. organization_roles.levels  {"sales": "view", "payroll": "none", ...}
--    The existing can_* flags keep deciding who SEES a module (every read
--    policy already relies on them, the app sets them from the levels).
--    The level adds what a "view" person may not do: write. Restrictive
--    policies on each module's tables refuse insert/update/delete unless
--    the level is "manage". A role saved before this migration has no
--    levels: its flags read as "manage", so nobody loses a right today.
--    Owners and administrators always manage. Work done by the server or
--    by security definer functions (postgres bypasses RLS) is unaffected,
--    and so are people outside the company (fiduciaries have their own
--    policies).
--
-- 2. organizations.locked_modules  {"finances", "payroll", ...}  (sales,
--    finances, payroll, accounting, subcontractors: modules with screens
--    of their own)
--    For a locked module, reading and writing its tables need an identity
--    check of the last 30 minutes (code of the authenticator app, or code
--    by e-mail without one), whatever the role. Only people whose role
--    gives access to the module can ask for the code: the others do not
--    see it at all. Changing the locks is itself a checked action.
--
-- 3. organization_invites.role_id  the custom role chosen before inviting,
--    applied by accept_invite. invite_details() tells the invitation page
--    and the sign-up form who invites, with which role and which modules.

alter table public.organization_roles add column if not exists levels jsonb not null default '{}'::jsonb;
alter table public.organizations add column if not exists locked_modules text[] not null default '{}';
alter table public.organization_invites add column if not exists role_id uuid references public.organization_roles(id) on delete set null;

-- The organizations columns are granted one by one once the IBAN is
-- private (20261209160000_org_iban_private.sql); the new one follows.
grant select (locked_modules) on public.organizations to authenticated;
grant update (locked_modules) on public.organizations to authenticated;

-- ─── Levels ────────────────────────────────────────────────────────────────
-- Modules: projects, metre, survey, planning, documents, subcontractors,
-- sales (quotes and invoices), finances (treasury and expenses), payroll,
-- accounting.
create or replace function public.org_module_level(p_org uuid, p_module text)
returns text
language plpgsql stable security definer set search_path = public
as $$
declare
  m record;
begin
  if auth.uid() is null then return 'manage'; end if;
  select mm.role, mm.role_id, r.levels, r.can_view_finances, r.can_manage_devis, r.can_view_metre, r.can_view_survey,
         r.can_view_planning, r.can_view_documents, r.can_view_subcontractors, r.can_create_projects, r.can_manage_payroll,
         r.can_view_accounting, r.can_manage_accounting_drafts, r.can_post_accounting_entries
    into m
    from public.organization_members mm
    left join public.organization_roles r on r.id = mm.role_id
   where mm.organization_id = p_org and mm.user_id = auth.uid();
  if not found then return 'none'; end if;
  if m.role in ('owner', 'admin') then return 'manage'; end if;
  if m.role_id is null then
    -- Plain member: works on the sites, no money.
    return case when p_module = 'projects' then 'view'
                when p_module in ('metre', 'survey', 'planning', 'documents', 'subcontractors') then 'manage'
                else 'none' end;
  end if;
  if m.levels ? p_module and m.levels ->> p_module in ('none', 'view', 'manage') then
    return m.levels ->> p_module;
  end if;
  return case p_module
    when 'projects' then case when m.can_create_projects then 'manage' else 'view' end
    when 'metre' then case when m.can_view_metre then 'manage' else 'none' end
    when 'survey' then case when m.can_view_survey then 'manage' else 'none' end
    when 'planning' then case when m.can_view_planning then 'manage' else 'none' end
    when 'documents' then case when m.can_view_documents then 'manage' else 'none' end
    when 'subcontractors' then case when m.can_view_subcontractors then 'manage' else 'none' end
    when 'sales' then case when m.can_manage_devis or m.can_view_finances then 'manage' else 'none' end
    when 'finances' then case when m.can_view_finances then 'manage' else 'none' end
    when 'payroll' then case when m.can_manage_payroll then 'manage' else 'none' end
    when 'accounting' then case when m.can_manage_accounting_drafts or m.can_post_accounting_entries then 'manage'
                                when m.can_view_accounting then 'view' else 'none' end
    else 'none'
  end;
end;
$$;
grant execute on function public.org_module_level(uuid, text) to authenticated;

-- true unless the person is a member whose level is below "manage".
create or replace function public.org_module_write_ok(p_org uuid, p_module text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is null
      or not public.is_org_member(p_org)
      or public.org_module_level(p_org, p_module) = 'manage';
$$;

-- ─── Locks ─────────────────────────────────────────────────────────────────
-- Identity checked in this session within the given minutes (code of the
-- app, or code by e-mail for an account without app). Independent of the
-- enforce_step_up switch: a lock is chosen by the company itself.
create or replace function public.security_checked_within(p_minutes integer)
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
    where c.session_id = v_sid and c.authentication_method = 'totp' and c.updated_at > now() - make_interval(mins => p_minutes)
  ) then return true; end if;
  return not public.security_has_totp(v_uid) and exists (
    select 1 from public.security_step_ups s
    where s.user_id = v_uid and s.session_id = v_sid and s.method = 'email' and s.verified_at > now() - make_interval(mins => p_minutes)
  );
end;
$$;

create or replace function public.org_module_unlocked(p_org uuid, p_module text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() is null
      or not exists (select 1 from public.organizations o where o.id = p_org and p_module = any(o.locked_modules))
      or not public.is_org_member(p_org)
      -- Someone the module is closed to never gets the code: what they
      -- still reach of its tables (their own payslips) stays as it is.
      or public.org_module_level(p_org, p_module) = 'none'
      or public.security_checked_within(30);
$$;

-- For the app: which modules are locked, and until when they are open.
create or replace function public.module_lock_status(p_org uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, auth
as $$
declare
  v_locked text[];
  v_sid uuid;
  v_at timestamptz;
begin
  if not public.is_org_member(p_org) then return jsonb_build_object('locked', '[]'::jsonb, 'open_until', null); end if;
  select locked_modules into v_locked from public.organizations where id = p_org;
  begin
    v_sid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  exception when others then v_sid := null;
  end;
  if public.security_has_totp(auth.uid()) then
    select max(c.updated_at) into v_at from auth.mfa_amr_claims c where c.session_id = v_sid and c.authentication_method = 'totp';
  else
    select max(s.verified_at) into v_at from public.security_step_ups s where s.user_id = auth.uid() and s.session_id = v_sid and s.method = 'email';
  end if;
  return jsonb_build_object(
    'locked', to_jsonb(coalesce(v_locked, '{}')),
    'open_until', case when v_at is not null and v_at > now() - interval '30 minutes' then v_at + interval '30 minutes' end
  );
end;
$$;
grant execute on function public.module_lock_status(uuid) to authenticated;

-- Changing the locks is a checked action.
create or replace function public.organizations_locks_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.locked_modules is distinct from old.locked_modules then
    if exists (select 1 from unnest(new.locked_modules) x where x not in ('sales', 'finances', 'payroll', 'accounting', 'subcontractors')) then
      raise exception 'Module inconnu';
    end if;
    perform public.security_guard(new.id, 'module_locks_changed', jsonb_build_object('before', to_jsonb(old.locked_modules), 'after', to_jsonb(new.locked_modules)));
  end if;
  return new;
end;
$$;
drop trigger if exists organizations_locks_guard on public.organizations;
create trigger organizations_locks_guard before update of locked_modules on public.organizations
  for each row execute function public.organizations_locks_guard();

-- ─── Policies ──────────────────────────────────────────────────────────────
do $$
declare
  r record;
  v_lockable text[] := array['sales', 'finances', 'payroll', 'accounting', 'subcontractors'];
begin
  for r in
    select * from (values
      ('metre_items', 'metre'), ('measured_objects', 'metre'), ('quantity_allocations', 'metre'), ('position_breakdowns', 'metre'),
      ('survey_points', 'survey'), ('relief_worlds', 'survey'), ('relief_item_progress', 'survey'),
      ('schedule_items', 'planning'), ('site_schedules', 'planning'), ('schedule_trades', 'planning'), ('schedule_templates', 'planning'),
      ('files', 'documents'), ('folders', 'documents'), ('site_plans', 'documents'), ('site_plan_pages', 'documents'), ('site_plan_revisions', 'documents'),
      ('subcontractors', 'subcontractors'), ('project_subcontractors', 'subcontractors'), ('subcontractor_invoices', 'subcontractors'),
      ('devis', 'sales'), ('factures', 'sales'), ('extra_works', 'sales'), ('chantier_situations', 'sales'), ('catalog_items', 'sales'),
      ('devis_trames', 'sales'), ('clients', 'sales'), ('client_notes', 'sales'),
      ('expenses', 'finances'), ('recurring_expenses', 'finances'), ('bank_accounts', 'finances'), ('bank_transactions', 'finances'),
      ('bank_rules', 'finances'), ('bank_statement_imports', 'finances'), ('cash_snapshots', 'finances'),
      ('payroll_runs', 'payroll'), ('payroll_slips', 'payroll'), ('payroll_profiles', 'payroll'), ('payroll_profile_deductions', 'payroll'),
      ('payroll_profile_wage_rates', 'payroll'), ('payroll_ghost_employees', 'payroll'), ('payroll_wage_types', 'payroll'),
      ('payroll_deduction_types', 'payroll'), ('payroll_expense_types', 'payroll'), ('payroll_corrections', 'payroll'),
      ('payroll_slip_wage_lines', 'payroll'), ('payroll_work_types', 'payroll'),
      ('accounting_entries', 'accounting'), ('accounting_accounts', 'accounting'), ('accounting_journals', 'accounting'),
      ('accounting_fiscal_years', 'accounting'), ('accounting_account_mappings', 'accounting'), ('vat_declarations', 'accounting'),
      ('vat_codes', 'accounting'), ('fiscal_closings', 'accounting'), ('payment_batches', 'accounting'), ('payment_batch_items', 'accounting')
    ) as t(tbl, module)
  loop
    execute format('drop policy if exists "level: manage to insert" on public.%I', r.tbl);
    execute format('drop policy if exists "level: manage to update" on public.%I', r.tbl);
    execute format('drop policy if exists "level: manage to delete" on public.%I', r.tbl);
    execute format('create policy "level: manage to insert" on public.%I as restrictive for insert to authenticated with check (public.org_module_write_ok(organization_id, %L))', r.tbl, r.module);
    execute format('create policy "level: manage to update" on public.%I as restrictive for update to authenticated using (public.org_module_write_ok(organization_id, %L))', r.tbl, r.module);
    execute format('create policy "level: manage to delete" on public.%I as restrictive for delete to authenticated using (public.org_module_write_ok(organization_id, %L))', r.tbl, r.module);
    if r.module = any(v_lockable) then
      execute format('drop policy if exists "lock: code when locked" on public.%I', r.tbl);
      execute format('create policy "lock: code when locked" on public.%I as restrictive for all to authenticated using (public.org_module_unlocked(organization_id, %L)) with check (public.org_module_unlocked(organization_id, %L))', r.tbl, r.module, r.module);
    end if;
  end loop;
end $$;

-- Projects: "view" may work on the sites it is on, "manage" creates and
-- deletes them.
drop policy if exists "level: manage to insert" on public.projects;
drop policy if exists "level: manage to delete" on public.projects;
create policy "level: manage to insert" on public.projects as restrictive for insert to authenticated
  with check (public.org_module_write_ok(organization_id, 'projects'));
create policy "level: manage to delete" on public.projects as restrictive for delete to authenticated
  using (public.org_module_write_ok(organization_id, 'projects'));

-- Planning: "view" still keeps its own private entries (absences, notes).
drop policy if exists "level: manage to insert" on public.planning_assignments;
drop policy if exists "level: manage to update" on public.planning_assignments;
drop policy if exists "level: manage to delete" on public.planning_assignments;
create policy "level: manage to insert" on public.planning_assignments as restrictive for insert to authenticated
  with check (public.org_module_write_ok(organization_id, 'planning') or (is_private and created_by = auth.uid()));
create policy "level: manage to update" on public.planning_assignments as restrictive for update to authenticated
  using (public.org_module_write_ok(organization_id, 'planning') or (is_private and created_by = auth.uid()));
create policy "level: manage to delete" on public.planning_assignments as restrictive for delete to authenticated
  using (public.org_module_write_ok(organization_id, 'planning') or (is_private and created_by = auth.uid()));

-- ─── Invitations with a role ───────────────────────────────────────────────
create or replace function public.invite_role_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.role_id is not null then
    if new.role::text <> 'member' then
      new.role_id := null;
    elsif not exists (select 1 from public.organization_roles r where r.id = new.role_id and r.organization_id = new.organization_id) then
      raise exception 'Rôle inconnu';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists invite_role_guard on public.organization_invites;
create trigger invite_role_guard before insert or update of role, role_id on public.organization_invites
  for each row execute function public.invite_role_guard();

create or replace function public.accept_invite(invite_token text, confirm_leave_current boolean default false)
returns organizations
language plpgsql security definer set search_path = public
as $$
declare
  inv public.organization_invites%rowtype;
  member_count integer;
  plan_max_members integer;
  new_org public.organizations%rowtype;
  current_org_id uuid;
  current_org_member_count integer;
  invitee_full_name text;
  invitee_locale text;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  select * into inv from public.organization_invites where token = invite_token for update;
  if inv.id is null then
    raise exception 'Invitation introuvable';
  end if;
  if inv.used_at is not null then
    raise exception 'Cette invitation a déjà été utilisée';
  end if;
  if inv.revoked then
    raise exception 'Cette invitation a été révoquée';
  end if;
  if inv.expires_at < now() then
    raise exception 'Cette invitation a expiré';
  end if;

  select organization_id into current_org_id from public.organization_members where user_id = auth.uid();

  if current_org_id is not null then
    if current_org_id = inv.organization_id then
      raise exception 'Vous êtes déjà membre de cette entreprise';
    end if;
    if not confirm_leave_current then
      raise exception 'Confirmation requise pour quitter votre entreprise actuelle';
    end if;
    select count(*) into current_org_member_count from public.organization_members where organization_id = current_org_id;
    if current_org_member_count > 1 then
      raise exception 'Votre entreprise actuelle a d''autres membres : elle ne peut pas être quittée automatiquement. Un administrateur doit vous retirer avant que vous puissiez en rejoindre une autre.';
    end if;
    delete from public.organizations where id = current_org_id;
  end if;

  select count(*) into member_count from public.organization_members where organization_id = inv.organization_id;
  select p.max_members into plan_max_members
    from public.organizations o join public.plans p on p.id = o.plan_id
    where o.id = inv.organization_id;

  if plan_max_members is null then
    raise exception 'Cette entreprise n''a pas d''abonnement actif';
  end if;
  if member_count >= plan_max_members then
    raise exception 'Cette entreprise a atteint le nombre maximum de membres de son plan';
  end if;

  select coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), u.email, ''),
         coalesce(nullif(u.raw_user_meta_data ->> 'locale', ''), 'fr')
    into invitee_full_name, invitee_locale
    from auth.users u
    where u.id = auth.uid();

  insert into public.organization_members (organization_id, user_id, role, role_id, full_name, locale)
  values (inv.organization_id, auth.uid(), inv.role, case when inv.role::text = 'member' then inv.role_id end, invitee_full_name, invitee_locale);

  update public.organization_invites set used_by = auth.uid(), used_at = now() where id = inv.id;

  -- The invitation has done its job: it no longer follows the account.
  update auth.users set raw_user_meta_data = raw_user_meta_data - 'org_invite' where id = auth.uid();

  select * into new_org from public.organizations where id = inv.organization_id;
  return new_org;
end;
$$;

-- What the invitation page and the sign-up form show: the company, the
-- e-mail it was sent to, the role and what that role opens.
create or replace function public.invite_details(invite_token text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  inv public.organization_invites%rowtype;
  v_org public.organizations%rowtype;
  v_role public.organization_roles%rowtype;
  v_inviter text;
begin
  select * into inv from public.organization_invites where token = invite_token;
  if inv.id is null or inv.used_at is not null or inv.revoked or inv.expires_at < now() then
    return jsonb_build_object('valid', false);
  end if;
  select * into v_org from public.organizations where id = inv.organization_id;
  if inv.role_id is not null then
    select * into v_role from public.organization_roles where id = inv.role_id;
  end if;
  select m.full_name into v_inviter from public.organization_members m
   where m.organization_id = inv.organization_id and m.user_id = inv.created_by;
  return jsonb_build_object(
    'valid', true,
    'organization_name', v_org.name,
    'logo_url', v_org.logo_url,
    'enabled_modules', to_jsonb(v_org.enabled_modules),
    'invited_email', inv.invited_email,
    'invited_by', v_inviter,
    'role', inv.role,
    'role_name', v_role.name,
    'role_color', v_role.color,
    'levels', case when v_role.id is null then null else v_role.levels end,
    'flags', case when v_role.id is null then null else jsonb_build_object(
      'finances', v_role.can_view_finances, 'sales', v_role.can_manage_devis, 'metre', v_role.can_view_metre,
      'survey', v_role.can_view_survey, 'planning', v_role.can_view_planning, 'documents', v_role.can_view_documents,
      'subcontractors', v_role.can_view_subcontractors, 'projects', v_role.can_create_projects,
      'payroll', v_role.can_manage_payroll, 'accounting', v_role.can_view_accounting) end
  );
end;
$$;
grant execute on function public.invite_details(text) to anon, authenticated;
