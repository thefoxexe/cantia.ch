-- Défauts de chantier : un défaut relevé sur place (photo, emplacement,
-- responsable, délai) suivi jusqu'à sa levée.
--
-- Statuts : open (à corriger) -> fixed (corrigé, à vérifier) -> closed
-- (vérifié). Toute personne qui a accès au chantier peut relever un défaut
-- et le marquer corrigé : ce sont souvent les ouvriers qui les voient.
-- Supprimer est réservé à « Gérer » sur Chantiers, ou à l'auteur.

create table if not exists public.project_defects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  number integer not null,
  title text not null check (length(btrim(title)) > 0 and length(title) <= 200),
  description text check (description is null or length(description) <= 4000),
  location text check (location is null or length(location) <= 200),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 12),
  assignee_user_id uuid references auth.users(id) on delete set null,
  subcontractor_id uuid references public.subcontractors(id) on delete set null,
  due_date date,
  status text not null default 'open' check (status in ('open', 'fixed', 'closed')),
  fixed_at timestamptz,
  closed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, number)
);

create index if not exists project_defects_project_idx on public.project_defects (project_id, status);
create index if not exists project_defects_org_idx on public.project_defects (organization_id);

-- Numéro par chantier, entreprise reprise du chantier (jamais celle envoyée
-- par l'app), responsable et sous-traitant de la même entreprise, dates de
-- statut tenues à jour.
create or replace function public.project_defects_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    select p.organization_id into new.organization_id from public.projects p where p.id = new.project_id;
    if new.organization_id is null then
      raise exception 'Chantier introuvable';
    end if;
    perform pg_advisory_xact_lock(hashtext('project_defects:' || new.project_id::text));
    select coalesce(max(d.number), 0) + 1 into new.number from public.project_defects d where d.project_id = new.project_id;
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_at := now();
  else
    new.organization_id := old.organization_id;
    new.project_id := old.project_id;
    new.number := old.number;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;

  if new.assignee_user_id is not null and not exists (
    select 1 from public.organization_members m
    where m.organization_id = new.organization_id and m.user_id = new.assignee_user_id
  ) then
    raise exception 'Responsable inconnu dans cette entreprise';
  end if;
  if new.subcontractor_id is not null and not exists (
    select 1 from public.subcontractors s
    where s.id = new.subcontractor_id and s.organization_id = new.organization_id
  ) then
    raise exception 'Sous-traitant inconnu dans cette entreprise';
  end if;

  new.updated_at := now();
  if new.status = 'open' then
    new.fixed_at := null;
    new.closed_at := null;
  elsif new.status = 'fixed' then
    new.fixed_at := case when tg_op = 'UPDATE' and old.status = 'fixed' then old.fixed_at else now() end;
    new.closed_at := null;
  else
    new.fixed_at := coalesce(case when tg_op = 'UPDATE' then old.fixed_at end, now());
    new.closed_at := case when tg_op = 'UPDATE' and old.status = 'closed' then old.closed_at else now() end;
  end if;
  return new;
end;
$$;

revoke execute on function public.project_defects_before_write() from public, anon, authenticated;

drop trigger if exists project_defects_before_write on public.project_defects;
create trigger project_defects_before_write
  before insert or update on public.project_defects
  for each row execute function public.project_defects_before_write();

alter table public.project_defects enable row level security;

drop policy if exists "members see defects of accessible projects" on public.project_defects;
create policy "members see defects of accessible projects" on public.project_defects
  for select to authenticated
  using (public.is_org_member(organization_id) and public.has_project_access(project_id));

drop policy if exists "members add defects to accessible projects" on public.project_defects;
create policy "members add defects to accessible projects" on public.project_defects
  for insert to authenticated
  with check (public.has_project_access(project_id)
    and exists (select 1 from public.projects p where p.id = project_id and public.is_org_member(p.organization_id)));

drop policy if exists "members update defects of accessible projects" on public.project_defects;
create policy "members update defects of accessible projects" on public.project_defects
  for update to authenticated
  using (public.is_org_member(organization_id) and public.has_project_access(project_id))
  with check (public.is_org_member(organization_id) and public.has_project_access(project_id));

drop policy if exists "managers or authors delete defects" on public.project_defects;
create policy "managers or authors delete defects" on public.project_defects
  for delete to authenticated
  using (
    public.is_org_member(organization_id)
    and public.has_project_access(project_id)
    and (public.org_module_level(organization_id, 'projects') = 'manage' or created_by = auth.uid())
  );

drop policy if exists "aal2 when app on" on public.project_defects;
create policy "aal2 when app on" on public.project_defects as restrictive
  for all to authenticated
  using ((select public.security_session_ok()))
  with check ((select public.security_session_ok()));

grant select, insert, update, delete on public.project_defects to authenticated;
