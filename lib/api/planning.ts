import { supabase } from '../supabase';
import type { PlanningAssignment } from '../types';
import { addDaysIso, countBefore, daysBetween, occurrencesInRange, type RecurrenceRule } from '../planning/recurrence';

export interface PlanningAssignmentWithNames extends PlanningAssignment {
  project_name: string;
  member_name: string;
  // Everyone on the task (migration 20261215100000), always filled in here.
  member_user_ids: string[];
  member_names: string[];
  // Someone else's private event: only the slot is known (« Rendez-vous privé »).
  masked?: boolean;
  // One occurrence of a repeating task: the series row it comes from, and
  // the date this occurrence starts. `id` is then `${series}@${date}`.
  occurrence_of?: string;
  occurrence_start?: string;
}

// Everyone on a task, for rows written before member_user_ids existed.
export function membersOf(a: Pick<PlanningAssignment, 'member_user_id' | 'member_user_ids'>): string[] {
  return a.member_user_ids && a.member_user_ids.length ? a.member_user_ids : [a.member_user_id];
}

// A series expanded into the occurrences that touch the range; a plain row
// comes back as it is.
function expand<T extends PlanningAssignmentWithNames>(row: T, rangeStart: string, rangeEnd: string): T[] {
  if (!row.recurrence) return [row];
  const length = Math.max(0, daysBetween(row.starts_on, row.ends_on));
  return occurrencesInRange(row.recurrence, row.starts_on, row.ends_on, rangeStart, rangeEnd, row.recurrence_exdates ?? []).map((date) => ({
    ...row,
    id: `${row.id}@${date}`,
    starts_on: date,
    ends_on: addDaysIso(date, length),
    occurrence_of: row.id,
    occurrence_start: date,
  }));
}

export async function listPlanningAssignments(
  organizationId: string,
  rangeStart: string,
  rangeEnd: string,
): Promise<PlanningAssignmentWithNames[]> {
  const [{ data }, { data: series }, busy, { data: members }] = await Promise.all([
    supabase
      .from('planning_assignments')
      .select('*, projects(name)')
      .eq('organization_id', organizationId)
      .is('recurrence', null)
      .lte('starts_on', rangeEnd)
      .gte('ends_on', rangeStart)
      .order('starts_on', { ascending: true }),
    // Repeating tasks: every series started by the end of the range; the
    // occurrences are worked out below.
    supabase
      .from('planning_assignments')
      .select('*, projects(name)')
      .eq('organization_id', organizationId)
      .not('recurrence', 'is', null)
      .lte('starts_on', rangeEnd),
    // Other people's private events (migration 20261001110000); absent
    // before it, which simply means none.
    supabase.rpc('planning_busy_blocks', { p_organization_id: organizationId, p_start: rangeStart, p_end: rangeEnd }),
    supabase.from('organization_members').select('user_id, full_name').eq('organization_id', organizationId),
  ]);

  const names: Record<string, string> = {};
  for (const m of members ?? []) names[m.user_id] = m.full_name || 'Membre';
  const withNames = (r: any): PlanningAssignmentWithNames => {
    const ids = membersOf(r);
    return {
      ...r,
      member_user_ids: ids,
      member_names: ids.map((id) => names[id] ?? 'Membre'),
      project_name: r.projects?.name ?? (r.project_id ? 'Chantier' : 'Sans chantier'),
      member_name: names[ids[0]] ?? 'Membre',
    };
  };

  const rows = [...(data ?? []), ...(series ?? [])].map(withNames).flatMap((r) => expand(r, rangeStart, rangeEnd));
  const masked: PlanningAssignmentWithNames[] = ((busy.error ? [] : busy.data) ?? []).flatMap((b: any) => {
    const ids: string[] = b.member_user_ids?.length ? b.member_user_ids : [b.member_user_id];
    const row: PlanningAssignmentWithNames = {
      id: b.id,
      organization_id: organizationId,
      project_id: null,
      member_user_id: ids[0],
      member_user_ids: ids,
      member_names: ids.map((id) => names[id] ?? 'Membre'),
      starts_on: b.starts_on,
      ends_on: b.ends_on,
      start_time: b.start_time,
      end_time: b.end_time,
      recurrence: b.recurrence ?? null,
      recurrence_exdates: b.recurrence_exdates ?? [],
      title: null,
      note: null,
      is_private: true,
      created_by: null,
      created_at: '',
      updated_at: '',
      project_name: '',
      member_name: names[ids[0]] ?? 'Membre',
      masked: true,
    };
    return expand(row, rangeStart, rangeEnd);
  });
  return [...rows, ...masked]
    .filter((r) => r.starts_on <= rangeEnd && r.ends_on >= rangeStart)
    .sort((a, b) => (a.starts_on + (a.start_time ?? '') < b.starts_on + (b.start_time ?? '') ? -1 : 1));
}

export interface PlanningEventInput {
  title: string;
  projectId: string | null;
  memberUserIds: string[];
  startsOn: string;
  endsOn: string;
  startTime: string | null; // HH:MM, null = all day
  endTime: string | null;
  isPrivate: boolean;
  note: string;
  recurrence: RecurrenceRule | null;
}

// Which occurrences a change applies to, for a repeating task.
export type SeriesScope = 'one' | 'following' | 'all';

// What was opened in the planning: a plain task, or one occurrence of a
// series (from the series itself, or a single occurrence changed earlier).
export interface PlanningTarget {
  id: string; // the row to change (series row, or plain / detached row)
  seriesId: string | null; // the series this belongs to, if any
  occurrenceDate: string | null; // the occurrence's start date within the series
  detached: boolean; // a single occurrence already changed on its own (own row)
}

export function targetOf(a: PlanningAssignmentWithNames): PlanningTarget {
  if (a.occurrence_of) return { id: a.occurrence_of, seriesId: a.occurrence_of, occurrenceDate: a.occurrence_start ?? a.starts_on, detached: false };
  if (a.series_id) return { id: a.id, seriesId: a.series_id, occurrenceDate: a.occurrence_date ?? a.starts_on, detached: true };
  return { id: a.id, seriesId: null, occurrenceDate: null, detached: false };
}

function row(p: PlanningEventInput) {
  return {
    title: p.title.trim() || null,
    project_id: p.projectId,
    member_user_id: p.memberUserIds[0],
    member_user_ids: p.memberUserIds,
    starts_on: p.startsOn,
    ends_on: p.endsOn,
    start_time: p.startTime,
    end_time: p.endTime,
    is_private: p.isPrivate,
    note: p.note.trim() || null,
    recurrence: p.recurrence,
  };
}

const err = (e: { message: string } | null | undefined) => e?.message ?? null;

export async function createPlanningEvent(organizationId: string, createdBy: string | undefined, input: PlanningEventInput): Promise<{ error: string | null }> {
  const { error } = await supabase.from('planning_assignments').insert({ organization_id: organizationId, created_by: createdBy, ...row(input) });
  return { error: err(error) };
}

async function readSeries(id: string) {
  const { data, error } = await supabase.from('planning_assignments').select('*').eq('id', id).single();
  return { series: data as PlanningAssignment | null, error: err(error) };
}

// The series ends just before `date` (« cette occurrence et les suivantes »
// then goes to a new series, or nowhere when deleting). Single occurrences
// changed on their own from that date on go with it.
async function endSeriesBefore(series: PlanningAssignment, date: string): Promise<string | null> {
  if (date <= series.starts_on) {
    const { error } = await supabase.from('planning_assignments').delete().eq('id', series.id);
    return err(error);
  }
  const rule = series.recurrence!;
  const next: RecurrenceRule = rule.count
    ? { ...rule, count: countBefore(rule, series.starts_on, date), until: null }
    : { ...rule, until: addDaysIso(date, -1) };
  const { error } = await supabase
    .from('planning_assignments')
    .update({ recurrence: next, recurrence_exdates: (series.recurrence_exdates ?? []).filter((d) => d < date) })
    .eq('id', series.id);
  if (error) return error.message;
  const { error: delError } = await supabase.from('planning_assignments').delete().eq('series_id', series.id).gte('occurrence_date', date);
  return err(delError);
}

async function excludeOccurrence(series: PlanningAssignment, date: string): Promise<string | null> {
  const exdates = Array.from(new Set([...(series.recurrence_exdates ?? []), date])).sort();
  const { error } = await supabase.from('planning_assignments').update({ recurrence_exdates: exdates }).eq('id', series.id);
  return err(error);
}

export async function updatePlanningEvent(
  organizationId: string,
  createdBy: string | undefined,
  target: PlanningTarget,
  input: PlanningEventInput,
  scope: SeriesScope = 'all',
): Promise<{ error: string | null }> {
  // A plain task (it may become a series here).
  if (!target.seriesId) {
    const { error } = await supabase.from('planning_assignments').update(row(input)).eq('id', target.id);
    return { error: err(error) };
  }
  const { series, error: readError } = await readSeries(target.seriesId);
  if (!series || !series.recurrence) return { error: readError ?? 'Série introuvable.' };
  const date = target.occurrenceDate ?? series.starts_on;

  if (scope === 'one') {
    // A single occurrence changed earlier already has its own row.
    if (target.detached) {
      const { error } = await supabase.from('planning_assignments').update({ ...row(input), recurrence: null }).eq('id', target.id);
      return { error: err(error) };
    }
    const exError = await excludeOccurrence(series, date);
    if (exError) return { error: exError };
    const { error } = await supabase.from('planning_assignments').insert({
      organization_id: organizationId,
      created_by: createdBy,
      ...row(input),
      recurrence: null,
      series_id: series.id,
      occurrence_date: date,
    });
    return { error: err(error) };
  }

  if (scope === 'following' && date > series.starts_on) {
    const rule = input.recurrence ?? series.recurrence;
    const remaining = rule.count ? Math.max(1, rule.count - countBefore(series.recurrence, series.starts_on, date)) : null;
    const endError = await endSeriesBefore(series, date);
    if (endError) return { error: endError };
    if (!input.recurrence) {
      // « ne plus répéter » from here on: this occurrence stays, alone.
      const { error } = await supabase.from('planning_assignments').insert({ organization_id: organizationId, created_by: createdBy, ...row(input) });
      return { error: err(error) };
    }
    const { error } = await supabase.from('planning_assignments').insert({
      organization_id: organizationId,
      created_by: createdBy,
      ...row(input),
      recurrence: remaining ? { ...rule, count: remaining } : rule,
    });
    return { error: err(error) };
  }

  // The whole series. Moving the dates moves every occurrence by as much;
  // the occurrences changed on their own then no longer line up and are
  // dropped (like in calendar apps).
  const shift = daysBetween(date, input.startsOn);
  const length = daysBetween(input.startsOn, input.endsOn);
  const startsOn = addDaysIso(series.starts_on, shift);
  const changes = {
    ...row(input),
    starts_on: startsOn,
    ends_on: addDaysIso(startsOn, length),
    ...(shift !== 0 ? { recurrence_exdates: [] } : {}),
  };
  const { error } = await supabase.from('planning_assignments').update(changes).eq('id', series.id);
  if (error) return { error: error.message };
  if (shift !== 0 || !input.recurrence) {
    const { error: delError } = await supabase.from('planning_assignments').delete().eq('series_id', series.id);
    return { error: err(delError) };
  }
  return { error: null };
}

export async function deletePlanningEvent(target: PlanningTarget, scope: SeriesScope = 'all'): Promise<{ error: string | null }> {
  if (!target.seriesId) {
    const { error } = await supabase.from('planning_assignments').delete().eq('id', target.id);
    return { error: err(error) };
  }
  if (scope === 'one' && target.detached) {
    // Its date is already out of the series: removing the row is enough.
    const { error } = await supabase.from('planning_assignments').delete().eq('id', target.id);
    return { error: err(error) };
  }
  const { series, error: readError } = await readSeries(target.seriesId);
  if (!series || !series.recurrence) return { error: readError ?? 'Série introuvable.' };
  const date = target.occurrenceDate ?? series.starts_on;
  if (scope === 'one') return { error: await excludeOccurrence(series, date) };
  if (scope === 'following') return { error: await endSeriesBefore(series, date) };
  const { error } = await supabase.from('planning_assignments').delete().eq('id', series.id);
  return { error: err(error) };
}

// Kept for callers outside the planning screen.
export async function deletePlanningAssignment(id: string): Promise<{ error: string | null }> {
  return deletePlanningEvent({ id, seriesId: null, occurrenceDate: null, detached: false });
}
