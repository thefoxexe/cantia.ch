-- Pointage : « J'arrive » / « Je pars » sur un chantier depuis le téléphone.
--
-- Un pointage ouvert par personne au plus. « Je pars » ferme le pointage et
-- crée la ligne d'heures (payroll_time_entries) avec l'heure d'arrivée, de
-- départ et la durée, comme si la personne l'avait saisie elle-même : mêmes
-- règles d'accès (RLS) que la saisie manuelle, rien de plus.
--
-- La position n'est enregistrée qu'au moment d'arriver et de partir, et
-- seulement si le téléphone l'autorise ; sans elle, le pointage fonctionne.

create table if not exists public.clock_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  start_lat double precision check (start_lat is null or start_lat between -90 and 90),
  start_lng double precision check (start_lng is null or start_lng between -180 and 180),
  end_lat double precision check (end_lat is null or end_lat between -90 and 90),
  end_lng double precision check (end_lng is null or end_lng between -180 and 180),
  time_entry_id uuid references public.payroll_time_entries(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at)
);

create unique index if not exists clock_sessions_one_open on public.clock_sessions (user_id) where ended_at is null;
create index if not exists clock_sessions_org_idx on public.clock_sessions (organization_id, started_at desc);

alter table public.clock_sessions enable row level security;

drop policy if exists "see own or managed clock sessions" on public.clock_sessions;
create policy "see own or managed clock sessions" on public.clock_sessions
  for select to authenticated
  using (public.is_org_member(organization_id) and (user_id = auth.uid() or public.can_manage_org_payroll(organization_id)));

-- Writes go through clock_in() / clock_out() below only.
drop policy if exists "aal2 when app on" on public.clock_sessions;
create policy "aal2 when app on" on public.clock_sessions as restrictive
  for all to authenticated
  using ((select public.security_session_ok()))
  with check ((select public.security_session_ok()));

grant select on public.clock_sessions to authenticated;

-- J'arrive. Closes nothing: if a pointage is already open, it is returned
-- as is (a double tap never opens two).
create or replace function public.clock_in(p_project_id uuid, p_lat double precision default null, p_lng double precision default null)
returns public.clock_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_row public.clock_sessions;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if not public.security_session_ok() then raise exception 'Code de sécurité requis'; end if;

  select p.organization_id into v_org from public.projects p where p.id = p_project_id;
  if v_org is null or not public.is_org_member(v_org) or not public.has_project_access(p_project_id) then
    raise exception 'Chantier introuvable';
  end if;
  if not exists (select 1 from public.organizations o where o.id = v_org and 'payroll' = any(o.enabled_modules)) then
    raise exception 'Module RH & Salaires désactivé';
  end if;

  select * into v_row from public.clock_sessions where user_id = v_uid and ended_at is null;
  if found then return v_row; end if;

  insert into public.clock_sessions (organization_id, user_id, project_id, start_lat, start_lng)
  values (v_org, v_uid, p_project_id, p_lat, p_lng)
  returning * into v_row;
  return v_row;
end;
$$;

-- Je pars. Closes the open pointage and writes the hours line, in Swiss
-- local time, under the person's own name (created_by = them), exactly as
-- a manual entry would be.
create or replace function public.clock_out(p_lat double precision default null, p_lng double precision default null, p_note text default null)
returns public.clock_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.clock_sessions;
  v_end timestamptz := now();
  v_start_local timestamp;
  v_end_local timestamp;
  v_hours numeric;
  v_entry uuid;
begin
  if v_uid is null then raise exception 'Non connecté'; end if;
  if not public.security_session_ok() then raise exception 'Code de sécurité requis'; end if;

  select * into v_row from public.clock_sessions where user_id = v_uid and ended_at is null for update;
  if not found then raise exception 'Aucun pointage en cours'; end if;
  if not public.is_org_member(v_row.organization_id) then raise exception 'Accès refusé'; end if;

  v_start_local := v_row.started_at at time zone 'Europe/Zurich';
  v_end_local := v_end at time zone 'Europe/Zurich';
  v_hours := round(extract(epoch from (v_end - v_row.started_at)) / 3600.0, 2);

  if v_hours > 0 then
    insert into public.payroll_time_entries (organization_id, project_id, user_id, entry_date, hours, start_time, end_time, note, created_by)
    values (
      v_row.organization_id, v_row.project_id, v_uid, v_start_local::date, v_hours,
      date_trunc('minute', v_start_local)::time, date_trunc('minute', v_end_local)::time,
      nullif(btrim(coalesce(p_note, '')), ''), v_uid
    )
    returning id into v_entry;
  end if;

  update public.clock_sessions
     set ended_at = v_end, end_lat = p_lat, end_lng = p_lng, time_entry_id = v_entry
   where id = v_row.id
  returning * into v_row;
  return v_row;
end;
$$;

-- Forget an open pointage without writing hours (started by mistake).
create or replace function public.clock_cancel()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Non connecté'; end if;
  if not public.security_session_ok() then raise exception 'Code de sécurité requis'; end if;
  delete from public.clock_sessions where user_id = auth.uid() and ended_at is null;
end;
$$;

revoke execute on function public.clock_in(uuid, double precision, double precision) from public, anon;
revoke execute on function public.clock_out(double precision, double precision, text) from public, anon;
revoke execute on function public.clock_cancel() from public, anon;
grant execute on function public.clock_in(uuid, double precision, double precision) to authenticated;
grant execute on function public.clock_out(double precision, double precision, text) to authenticated;
grant execute on function public.clock_cancel() to authenticated;
