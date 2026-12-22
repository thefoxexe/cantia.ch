import { supabase } from '../supabase';
import { deleteFromOrgBucket, uploadToOrgBucket } from './storage';
import { assetFileInfo, normalizeImageOrientation } from '../imageAsset';

// Défauts de chantier (table project_defects, 20261222100000): relevés sur
// place avec photo et emplacement, attribués à une personne de l'équipe ou à
// un sous-traitant, suivis jusqu'à leur levée.
export type DefectStatus = 'open' | 'fixed' | 'closed';

export interface Defect {
  id: string;
  organization_id: string;
  project_id: string;
  number: number;
  title: string;
  description: string | null;
  location: string | null;
  photo_paths: string[];
  assignee_user_id: string | null;
  subcontractor_id: string | null;
  due_date: string | null;
  status: DefectStatus;
  fixed_at: string | null;
  closed_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DefectInput {
  title: string;
  description: string | null;
  location: string | null;
  assignee_user_id: string | null;
  subcontractor_id: string | null;
  due_date: string | null;
  photo_paths: string[];
}

export const DEFECT_STATUSES: DefectStatus[] = ['open', 'fixed', 'closed'];

export async function listDefects(projectId: string): Promise<Defect[]> {
  const { data } = await supabase
    .from('project_defects')
    .select('*')
    .eq('project_id', projectId)
    .order('number', { ascending: false });
  return (data as Defect[] | null) ?? [];
}

export async function createDefect(projectId: string, input: DefectInput): Promise<{ defect: Defect | null; error: string | null }> {
  const { data, error } = await supabase
    .from('project_defects')
    .insert({ project_id: projectId, ...cleanInput(input) })
    .select('*')
    .single();
  return { defect: (data as Defect | null) ?? null, error: error?.message ?? null };
}

export async function updateDefect(id: string, changes: Partial<DefectInput> & { status?: DefectStatus }): Promise<{ defect: Defect | null; error: string | null }> {
  const { data, error } = await supabase
    .from('project_defects')
    .update(changes.title !== undefined ? { ...changes, ...cleanInput(changes as DefectInput) } : changes)
    .eq('id', id)
    .select('*')
    .single();
  return { defect: (data as Defect | null) ?? null, error: error?.message ?? null };
}

// Photos go first, then the row: a refused delete keeps the row and its
// photos together.
export async function deleteDefect(defect: Defect): Promise<{ error: string | null }> {
  const { data, error } = await supabase.from('project_defects').delete().eq('id', defect.id).select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'not allowed' };
  for (const p of defect.photo_paths) await deleteFromOrgBucket(p);
  return { error: null };
}

export async function uploadDefectPhoto(
  organizationId: string,
  projectId: string,
  asset: { uri: string; mimeType?: string | null; fileName?: string | null },
): Promise<{ path: string | null; error: string | null }> {
  const raw = assetFileInfo(asset);
  const { uri, ext, contentType } = await normalizeImageOrientation(asset.uri, raw.contentType);
  const subPath = `defects/${projectId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  return uploadToOrgBucket(organizationId, subPath, uri, contentType);
}

function cleanInput(input: DefectInput): DefectInput {
  const text = (s: string | null | undefined) => {
    const v = (s ?? '').trim();
    return v ? v : null;
  };
  return {
    title: (input.title ?? '').trim(),
    description: text(input.description),
    location: text(input.location),
    assignee_user_id: input.assignee_user_id ?? null,
    subcontractor_id: input.subcontractor_id ?? null,
    due_date: input.due_date || null,
    photo_paths: input.photo_paths ?? [],
  };
}

// Overdue: still to fix and the due date is behind us.
export function isOverdue(d: Pick<Defect, 'status' | 'due_date'>, today = new Date().toISOString().slice(0, 10)): boolean {
  return d.status === 'open' && !!d.due_date && d.due_date < today;
}
