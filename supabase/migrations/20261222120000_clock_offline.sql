-- Pointage hors ligne : « J'arrive » / « Je pars » touchés sans réseau sont
-- gardés sur le téléphone et envoyés au retour du réseau, avec l'heure du
-- moment où la personne a touché le bouton (p_at).
--
-- p_at est contrôlé : une heure dans le futur est ramenée à maintenant
-- (horloge du téléphone en avance), une heure de plus de 72 heures est
-- refusée (l'app demande alors de saisir les heures à la main), et un
-- départ n'est jamais avant l'arrivée. Ce n'est pas un nouveau droit : chacun peut déjà saisir ses
-- propres heures à la main pour n'importe quel moment.

drop function if exists public.clock_in(uuid, double precision, double precision);
drop function if exists public.clock_out(double precision, double precision, text);

create or replace function public.clock_bounded_time(p_at timestamptz)
returns timestamptz
language plpgsql
stable
set search_path = public
as $$
begin
  if p_at is null or p_at > now() then return now(); end if;
  if p_at < now() - interval '72 hours' then
    raise exception 'Pointage trop ancien : saisissez ces heures à la main';
  end if;
  return p_at;
end;
$$;

create or replace function public.clock_in(p_project_id uuid, p_lat double precision default null, p_lng double precision default null, p_at timestamptz default null)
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

  insert into public.clock_sessions (organization_id, user_id, project_id, started_at, start_lat, start_lng)
  values (v_org, v_uid, p_project_id, public.clock_bounded_time(p_at), p_lat, p_lng)
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.clock_out(p_lat double precision default null, p_lng double precision default null, p_note text default null, p_at timestamptz default null)
returns public.clock_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.clock_sessions;
  v_end timestamptz;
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

  v_end := greatest(public.clock_bounded_time(p_at), v_row.started_at);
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

revoke execute on function public.clock_bounded_time(timestamptz) from public, anon;
revoke execute on function public.clock_in(uuid, double precision, double precision, timestamptz) from public, anon;
revoke execute on function public.clock_out(double precision, double precision, text, timestamptz) from public, anon;
grant execute on function public.clock_bounded_time(timestamptz) to authenticated;
grant execute on function public.clock_in(uuid, double precision, double precision, timestamptz) to authenticated;
grant execute on function public.clock_out(double precision, double precision, text, timestamptz) to authenticated;
