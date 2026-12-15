-- Planning: several people on one task, and repeating tasks.
--
-- 1. member_user_ids: everyone on the task (« nettoyage de l'immeuble XYZ »
--    with A and B). Still one row in the table; it shows in the planning of
--    each person. member_user_id stays and always holds the first person, so
--    older app versions and the calendar sync keep working: a trigger keeps
--    both columns in step whichever one a client writes.
--
-- 2. recurrence: a repeating task is one row (the series), expanded into
--    occurrences by the app. Null = no repetition.
--      { "freq": "daily" | "weekly" | "monthly" | "yearly",
--        "interval": 1,              -- every N days / weeks / months / years
--        "weekdays": [0, 3],         -- weekly only: 0 = Monday … 6 = Sunday
--        "until": "2027-06-30",      -- or
--        "count": 20 }               -- or neither: no end
--    recurrence_exdates: occurrences taken out of the series (deleted, or
--    changed on their own).
--    series_id / occurrence_date: an occurrence changed on its own (« cette
--    occurrence uniquement ») becomes a normal row pointing at its series;
--    deleting the whole series deletes these too.

alter table public.planning_assignments
  add column if not exists member_user_ids uuid[] not null default '{}',
  add column if not exists recurrence jsonb,
  add column if not exists recurrence_exdates date[] not null default '{}',
  add column if not exists series_id uuid references public.planning_assignments(id) on delete cascade,
  add column if not exists occurrence_date date;

update public.planning_assignments
set member_user_ids = array[member_user_id]
where member_user_ids = '{}';

alter table public.planning_assignments drop constraint if exists planning_assignments_recurrence_check;
alter table public.planning_assignments add constraint planning_assignments_recurrence_check check (
  recurrence is null or (
    jsonb_typeof(recurrence) = 'object'
    and recurrence->>'freq' in ('daily', 'weekly', 'monthly', 'yearly')
    and coalesce((recurrence->>'interval')::int, 1) between 1 and 99
  )
);

create index if not exists planning_assignments_member_ids_idx on public.planning_assignments using gin (member_user_ids);
create index if not exists planning_assignments_series_idx on public.planning_assignments (series_id);
create index if not exists planning_assignments_recurring_idx on public.planning_assignments (organization_id) where recurrence is not null;

-- Keeps member_user_id and member_user_ids in step. A client that only
-- knows member_user_id (older app, calendar sync) moves the whole task to
-- that person; a client that sends member_user_ids sets the first one as
-- member_user_id. Duplicates are dropped, order kept.
create or replace function public.planning_assignments_sync_members()
returns trigger language plpgsql set search_path = public as $$
declare
  ids uuid[];
begin
  if tg_op = 'UPDATE'
     and new.member_user_id is distinct from old.member_user_id
     and new.member_user_ids is not distinct from old.member_user_ids then
    ids := array[new.member_user_id];
  elsif coalesce(array_length(new.member_user_ids, 1), 0) = 0 then
    ids := array[new.member_user_id];
  else
    ids := new.member_user_ids;
  end if;
  select coalesce(array_agg(x order by first_pos), '{}') into ids
  from (select x, min(pos) as first_pos from unnest(ids) with ordinality as u(x, pos) where x is not null group by x) d;
  if coalesce(array_length(ids, 1), 0) = 0 then
    raise exception 'Au moins une personne est requise.';
  end if;
  new.member_user_ids := ids;
  new.member_user_id := ids[1];
  return new;
end;
$$;

drop trigger if exists planning_assignments_sync_members on public.planning_assignments;
create trigger planning_assignments_sync_members
  before insert or update on public.planning_assignments
  for each row execute function public.planning_assignments_sync_members();

-- Policies: « the person concerned » is now anyone on the task.
drop policy if exists "planning: view shared events and own private ones" on public.planning_assignments;
drop policy if exists "planning: create for oneself, admins for anyone" on public.planning_assignments;
drop policy if exists "planning: edit own events, admins shared ones" on public.planning_assignments;
drop policy if exists "planning: delete own events, admins shared ones" on public.planning_assignments;

create policy "planning: view shared events and own private ones" on public.planning_assignments
  for select using (
    public.can_view_org_planning(organization_id)
    and (not is_private or auth.uid() = any(member_user_ids) or created_by = auth.uid())
  );
-- An employee creates only tasks they are on themself (in the app: only for
-- themself; splitting a shared series they are on keeps its people);
-- owners / admins for anyone.
create policy "planning: create for oneself, admins for anyone" on public.planning_assignments
  for insert with check (
    public.can_view_org_planning(organization_id)
    and created_by = auth.uid()
    and (auth.uid() = any(member_user_ids) or public.is_org_admin(organization_id))
  );
create policy "planning: edit own events, admins shared ones" on public.planning_assignments
  for update using (
    public.can_view_org_planning(organization_id)
    and (auth.uid() = any(member_user_ids) or created_by = auth.uid() or (public.is_org_admin(organization_id) and not is_private))
  ) with check (
    public.can_view_org_planning(organization_id)
    and (auth.uid() = any(member_user_ids) or public.is_org_admin(organization_id))
  );
create policy "planning: delete own events, admins shared ones" on public.planning_assignments
  for delete using (
    auth.uid() = any(member_user_ids) or created_by = auth.uid() or (public.is_org_admin(organization_id) and not is_private)
  );

-- Other people's private events, reduced to « busy »: who and when (with
-- the repetition, so a weekly private slot shows every week), no title,
-- note or chantier.
drop function if exists public.planning_busy_blocks(uuid, date, date);
create function public.planning_busy_blocks(p_organization_id uuid, p_start date, p_end date)
returns table (
  id uuid, member_user_id uuid, member_user_ids uuid[], starts_on date, ends_on date,
  start_time time, end_time time, recurrence jsonb, recurrence_exdates date[]
)
language sql stable security definer set search_path = public as $$
  select a.id, a.member_user_id, a.member_user_ids, a.starts_on, a.ends_on, a.start_time, a.end_time, a.recurrence, a.recurrence_exdates
  from public.planning_assignments a
  where a.organization_id = p_organization_id
    and public.can_view_org_planning(p_organization_id)
    and a.is_private
    and not (auth.uid() = any(a.member_user_ids))
    and coalesce(a.created_by, '00000000-0000-0000-0000-000000000000'::uuid) <> auth.uid()
    and a.starts_on <= p_end
    and (a.ends_on >= p_start or a.recurrence is not null);
$$;
revoke all on function public.planning_busy_blocks(uuid, date, date) from public, anon;
grant execute on function public.planning_busy_blocks(uuid, date, date) to authenticated;
