import { supabase } from '../supabase';

// Pointage « J'arrive » / « Je pars » (table clock_sessions, 20261222110000).
// Writes go through the clock_in / clock_out / clock_cancel functions: one
// open pointage per person, and « Je pars » writes the hours line itself.
export interface ClockSession {
  id: string;
  organization_id: string;
  user_id: string;
  project_id: string | null;
  started_at: string;
  ended_at: string | null;
  time_entry_id: string | null;
  project_name?: string | null;
}

export async function getOpenClock(userId: string): Promise<ClockSession | null> {
  const { data } = await supabase
    .from('clock_sessions')
    .select('id, organization_id, user_id, project_id, started_at, ended_at, time_entry_id, projects(name)')
    .eq('user_id', userId)
    .is('ended_at', null)
    .maybeSingle();
  if (!data) return null;
  const row = data as any;
  return { ...row, project_name: row.projects?.name ?? null };
}

export async function clockIn(projectId: string, coords: { latitude: number | null; longitude: number | null }): Promise<{ session: ClockSession | null; error: string | null }> {
  const { data, error } = await supabase.rpc('clock_in', { p_project_id: projectId, p_lat: coords.latitude, p_lng: coords.longitude });
  return { session: (data as ClockSession | null) ?? null, error: error?.message ?? null };
}

export async function clockOut(coords: { latitude: number | null; longitude: number | null }): Promise<{ session: ClockSession | null; error: string | null }> {
  const { data, error } = await supabase.rpc('clock_out', { p_lat: coords.latitude, p_lng: coords.longitude, p_note: null });
  return { session: (data as ClockSession | null) ?? null, error: error?.message ?? null };
}

export async function clockCancel(): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('clock_cancel');
  return { error: error?.message ?? null };
}

// "2 h 05" from a number of minutes.
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.floor(minutes));
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
