-- Mise en route, phase 2 (docs/mise-en-route.md): the work itself.
--
-- - setup_access_grants: the customer allows Cantia to configure its
--   company for 14 days at most, revocable at any time, closed at delivery.
--   Never a password, never a membership (a platform admin joining an
--   organization switches it to the unlimited plan).
-- - setup_actions: every change Cantia makes in the company, readable by
--   the customer's owners and admins. It becomes the delivery summary.
-- - setup_imports: a file analysed by setup-work (AI mapping or AI
--   extraction), its rows with their problems, then imported (and undoable).
-- - setup_orders.reminded_at: one reminder when the form is not sent.
-- All writes into the customer's data go through the setup-work edge
-- function (service role), which checks the platform admin AND an active
-- grant first.

create table if not exists public.setup_access_grants (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_id uuid not null references public.setup_orders(id) on delete cascade,
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_reason text
);
create index if not exists setup_access_grants_org_idx on public.setup_access_grants (organization_id);
create index if not exists setup_access_grants_order_idx on public.setup_access_grants (order_id);

alter table public.setup_access_grants enable row level security;
drop policy if exists "org admins read their setup grants" on public.setup_access_grants;
create policy "org admins read their setup grants" on public.setup_access_grants
  for select using (public.is_org_admin(organization_id));
drop policy if exists "platform admins read setup grants" on public.setup_access_grants;
create policy "platform admins read setup grants" on public.setup_access_grants
  for select using (public.is_platform_admin());

create table if not exists public.setup_actions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_id uuid not null references public.setup_orders(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  actor text not null default 'cantia' check (actor in ('cantia', 'client')),
  action text not null,
  summary text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists setup_actions_order_idx on public.setup_actions (order_id, created_at);

alter table public.setup_actions enable row level security;
drop policy if exists "org admins read their setup actions" on public.setup_actions;
create policy "org admins read their setup actions" on public.setup_actions
  for select using (public.is_org_admin(organization_id));
drop policy if exists "platform admins read setup actions" on public.setup_actions;
create policy "platform admins read setup actions" on public.setup_actions
  for select using (public.is_platform_admin());

create table if not exists public.setup_imports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  order_id uuid not null references public.setup_orders(id) on delete cascade,
  file_id uuid references public.setup_order_files(id) on delete set null,
  source_name text not null,
  kind text not null check (kind in ('clients', 'fournisseurs', 'catalogue', 'equipe')),
  method text not null default 'table' check (method in ('table', 'ai_extract')),
  status text not null default 'draft' check (status in ('draft', 'imported', 'undone')),
  instruction text,
  mapping jsonb,
  ai_notes text,
  rows jsonb not null default '[]'::jsonb,
  result jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  imported_at timestamptz,
  undone_at timestamptz
);
create index if not exists setup_imports_order_idx on public.setup_imports (order_id, created_at);

alter table public.setup_imports enable row level security;
drop policy if exists "platform admins read setup imports" on public.setup_imports;
create policy "platform admins read setup imports" on public.setup_imports
  for select using (public.is_platform_admin());

alter table public.setup_orders add column if not exists reminded_at timestamptz;

-- The grant in force for an organization (null if none).
create or replace function public.active_setup_grant(p_org uuid)
returns public.setup_access_grants
language sql stable security definer set search_path = public as $$
  select * from public.setup_access_grants
  where organization_id = p_org and revoked_at is null and expires_at > now()
  order by granted_at desc limit 1;
$$;
revoke all on function public.active_setup_grant(uuid) from public, anon, authenticated;

-- The customer allows (or renews) access for its active order.
create or replace function public.grant_setup_access(p_order_id uuid)
returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  o public.setup_orders;
  v_until timestamptz := now() + interval '14 days';
begin
  select * into o from public.setup_orders where id = p_order_id;
  if o.id is null or not public.is_org_admin(o.organization_id) then
    raise exception 'commande introuvable';
  end if;
  if o.status not in ('paid', 'info_received', 'in_progress', 'review') then
    raise exception 'cette commande est terminée';
  end if;
  update public.setup_access_grants set revoked_at = now(), revoked_reason = 'renewed'
  where organization_id = o.organization_id and revoked_at is null;
  insert into public.setup_access_grants (organization_id, order_id, granted_by, expires_at)
  values (o.organization_id, o.id, auth.uid(), v_until);
  insert into public.setup_actions (organization_id, order_id, actor_id, actor, action, summary, detail)
  values (o.organization_id, o.id, auth.uid(), 'client', 'access_granted',
          'Accès accordé à Cantia jusqu’au ' || to_char(v_until at time zone 'Europe/Zurich', 'DD.MM.YYYY'),
          jsonb_build_object('expires_at', v_until));
  return v_until;
end;
$$;
revoke all on function public.grant_setup_access(uuid) from public, anon;
grant execute on function public.grant_setup_access(uuid) to authenticated;

create or replace function public.revoke_setup_access(p_order_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  o public.setup_orders;
begin
  select * into o from public.setup_orders where id = p_order_id;
  if o.id is null or not public.is_org_admin(o.organization_id) then
    raise exception 'commande introuvable';
  end if;
  update public.setup_access_grants set revoked_at = now(), revoked_reason = 'client'
  where organization_id = o.organization_id and revoked_at is null;
  insert into public.setup_actions (organization_id, order_id, actor_id, actor, action, summary)
  values (o.organization_id, o.id, auth.uid(), 'client', 'access_revoked', 'Accès retiré par le client');
end;
$$;
revoke all on function public.revoke_setup_access(uuid) from public, anon;
grant execute on function public.revoke_setup_access(uuid) to authenticated;

-- The customer sent the team invitations Cantia prepared (setup-work, equipe).
create or replace function public.mark_setup_invites_sent(p_action_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.setup_actions;
begin
  select * into a from public.setup_actions where id = p_action_id;
  if a.id is null or not public.is_org_admin(a.organization_id) or a.action <> 'team_prepared' then
    raise exception 'action introuvable';
  end if;
  update public.setup_actions set detail = detail || jsonb_build_object('sent_at', now()) where id = p_action_id;
  insert into public.setup_actions (organization_id, order_id, actor_id, actor, action, summary)
  values (a.organization_id, a.order_id, auth.uid(), 'client', 'invites_sent', 'Invitations de l’équipe envoyées');
end;
$$;
revoke all on function public.mark_setup_invites_sent(uuid) from public, anon;
grant execute on function public.mark_setup_invites_sent(uuid) to authenticated;

-- Daily: reminders for forms not sent after 3 days (setup-work, reminders).
select cron.unschedule('setup-order-reminders') where exists (select 1 from cron.job where jobname = 'setup-order-reminders');
select cron.schedule(
  'setup-order-reminders',
  '23 8 * * *',
  $$
  select net.http_post(
    url := 'https://krijilwxhdlzflvnvrtl.supabase.co/functions/v1/setup-work',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Dispatch-Secret', coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'dispatch_secret'), '')
    ),
    body := '{"action":"reminders"}'::jsonb
  );
  $$
);

-- Open quotes and invoices too (Clé en main: « reprise des devis et factures en cours »).
alter table public.setup_imports drop constraint if exists setup_imports_kind_check;
alter table public.setup_imports add constraint setup_imports_kind_check check (kind in ('clients', 'fournisseurs', 'catalogue', 'equipe', 'devis', 'factures'));
