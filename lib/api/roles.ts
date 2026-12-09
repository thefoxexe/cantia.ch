import { supabase } from '../supabase';
import type { OrganizationRole } from '../types';
import { apiText } from '../apiText';
import { flagsFromLevels, normalizeLevels, type Levels } from '../permissions/modules';
import { stepUpText, withStepUp } from '../../components/security/StepUp';

// A role is saved as levels per module; the flags the read policies rely
// on are derived from them (lib/permissions/modules.ts).
function toRow(levels: Levels) {
  return flagsFromLevels(normalizeLevels(levels));
}

export async function listOrgRoles(organizationId: string): Promise<OrganizationRole[]> {
  const { data } = await supabase
    .from('organization_roles')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: true });
  return data ?? [];
}

export async function createOrgRole(
  organizationId: string,
  name: string,
  color: string,
  levels: Levels,
): Promise<{ role: OrganizationRole | null; error: string | null }> {
  // Belt-and-suspenders: equipe.tsx already hides "Nouveau rôle" once the
  // plan's cap is reached, but this closes the same gate at the API layer
  // so it can't be bypassed by calling createOrgRole directly.
  const [{ count }, { data: org }] = await Promise.all([
    supabase.from('organization_roles').select('*', { count: 'exact', head: true }).eq('organization_id', organizationId),
    supabase.from('organizations').select('plans(max_org_roles)').eq('id', organizationId).single(),
  ]);
  const maxRoles = (org?.plans as unknown as { max_org_roles: number | null } | null)?.max_org_roles;
  if (maxRoles != null && (count ?? 0) >= maxRoles) {
    return {
      role: null,
      error: apiText('Limite de {{max}} rôles atteinte pour votre offre. Passez à Équipe pour créer des rôles personnalisés en nombre illimité.', { max: maxRoles }),
    };
  }

  const { data, error } = await supabase
    .from('organization_roles')
    .insert({ organization_id: organizationId, name: name.trim(), color, ...toRow(levels) })
    .select('*')
    .single();
  return { role: data ?? null, error: error?.message ?? null };
}

export async function updateOrgRole(
  roleId: string,
  name: string,
  color: string,
  levels: Levels,
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('organization_roles')
    .update({ name: name.trim(), color, ...toRow(levels) })
    .eq('id', roleId);
  return { error: error?.message ?? null };
}

// Members holding this role fall back to role_id = null (plain "Membre")
// automatically — the FK is ON DELETE SET NULL, no manual cleanup needed.
export async function deleteOrgRole(roleId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('organization_roles').delete().eq('id', roleId);
  return { error: error?.message ?? null };
}

export async function assignMemberRole(memberId: string, roleId: string | null): Promise<{ error: string | null }> {
  const { error } = await supabase.from('organization_members').update({ role_id: roleId }).eq('id', memberId);
  return { error: error?.message ?? null };
}

// Owner/administrator vs member. Naming an administrator is a checked
// action (step-up); taking the role back is not.
export async function setMemberAdmin(memberId: string, admin: boolean): Promise<{ error: string | null }> {
  const { error } = await withStepUp(() =>
    supabase.from('organization_members').update({ role: admin ? 'admin' : 'member' }).eq('id', memberId),
  );
  return { error: stepUpText(error?.message) };
}

export async function removeMember(memberId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('organization_members').delete().eq('id', memberId);
  return { error: error?.message ?? null };
}
