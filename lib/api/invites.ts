import { supabase } from '../supabase';
import { invokeFunction } from './functions';
import { stepUpText, withStepUp } from '../../components/security/StepUp';
import type { Organization, OrganizationInvite, OrganizationSearchResult } from '../types';

export async function listActiveInvites(organizationId: string): Promise<OrganizationInvite[]> {
  const { data } = await supabase
    .from('organization_invites')
    .select('*')
    .eq('organization_id', organizationId)
    .is('used_at', null)
    .eq('revoked', false)
    .eq('multi_use', false)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });
  return data ?? [];
}

// Team link: one reusable link to post in the team's WhatsApp group. Whoever
// opens it and creates an account joins directly as a member, with the role
// chosen for the link (never administrator). 30 days, switched off at any
// time. Creating a new one switches off the previous one.
export const TEAM_LINK_DAYS = 30;

export async function getTeamLink(organizationId: string): Promise<OrganizationInvite | null> {
  const { data } = await supabase
    .from('organization_invites')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('multi_use', true)
    .eq('revoked', false)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as OrganizationInvite | null) ?? null;
}

export async function setTeamLinkRole(id: string, roleId: string | null): Promise<string | null> {
  const { error } = await supabase.from('organization_invites').update({ role_id: roleId }).eq('id', id);
  return error?.message ?? null;
}

export async function createTeamLink(
  organizationId: string,
  userId: string | undefined,
  roleId: string | null,
): Promise<{ invite: OrganizationInvite | null; error: string | null }> {
  await supabase
    .from('organization_invites')
    .update({ revoked: true })
    .eq('organization_id', organizationId)
    .eq('multi_use', true)
    .eq('revoked', false);
  const { data, error } = await supabase
    .from('organization_invites')
    .insert({
      organization_id: organizationId,
      created_by: userId,
      role: 'member',
      role_id: roleId,
      multi_use: true,
      expires_at: new Date(Date.now() + TEAM_LINK_DAYS * 86400000).toISOString(),
    })
    .select()
    .single();
  return { invite: (data as OrganizationInvite | null) ?? null, error: error?.message ?? null };
}

export interface InviteRole {
  // 'admin' or 'member'; a member may also get a custom role.
  role: 'admin' | 'member';
  roleId: string | null;
}

export async function createInvite(
  organizationId: string,
  userId: string | undefined,
  invitedEmail?: string,
  as: InviteRole = { role: 'member', roleId: null },
): Promise<{ invite: OrganizationInvite | null; error: string | null }> {
  const row: Record<string, unknown> = {
    organization_id: organizationId,
    created_by: userId,
    invited_email: invitedEmail?.trim() || null,
    role: as.role,
  };
  if (as.role === 'member' && as.roleId) row.role_id = as.roleId;
  // Inviting an administrator is a checked action (step-up).
  const { data, error } = await withStepUp(() => supabase.from('organization_invites').insert(row).select().single());
  return { invite: data ?? null, error: stepUpText(error?.message) };
}

export interface InviteDetails {
  valid: boolean;
  organizationName: string | null;
  logoUrl: string | null;
  enabledModules: string[];
  invitedEmail: string | null;
  invitedBy: string | null;
  role: 'owner' | 'admin' | 'member';
  roleName: string | null;
  roleColor: string | null;
  // Levels of the custom role; null for a plain member or an administrator.
  levels: Record<string, string> | null;
  flags: Record<string, boolean> | null;
}

// Who invites, with which role and what it opens. Falls back to the older
// preview (company name only) while invite_details() is not deployed.
export async function getInviteDetails(token: string): Promise<InviteDetails> {
  const { data, error } = await supabase.rpc('invite_details', { invite_token: token });
  if (!error && data) {
    const d = data as any;
    return {
      valid: !!d.valid,
      organizationName: d.organization_name ?? null,
      logoUrl: d.logo_url ?? null,
      enabledModules: Array.isArray(d.enabled_modules) ? d.enabled_modules : [],
      invitedEmail: d.invited_email ?? null,
      invitedBy: d.invited_by ?? null,
      role: d.role ?? 'member',
      roleName: d.role_name ?? null,
      roleColor: d.role_color ?? null,
      levels: d.levels ?? null,
      flags: d.flags ?? null,
    };
  }
  const preview = await getInvitePreview(token);
  return {
    valid: preview.valid,
    organizationName: preview.organizationName,
    logoUrl: null,
    enabledModules: [],
    invitedEmail: null,
    invitedBy: null,
    role: 'member',
    roleName: null,
    roleColor: null,
    levels: null,
    flags: null,
  };
}

// Separate from createInvite so a plain "copy link" invite never triggers
// mail — only called right after creating one WITH an e-mail address.
// send-invite-email re-reads invited_email off the row itself rather than
// trusting a body param, see the migration's comment.
export async function sendInviteEmail(inviteId: string): Promise<{ error: string | null }> {
  const { error } = await invokeFunction('send-invite-email', { invite_id: inviteId });
  return { error };
}

export async function revokeInvite(id: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('organization_invites').update({ revoked: true }).eq('id', id);
  return { error: error?.message ?? null };
}

export async function getInvitePreview(token: string): Promise<{ organizationName: string | null; valid: boolean }> {
  const { data, error } = await supabase.rpc('invite_preview', { invite_token: token });
  if (error || !data?.length) return { organizationName: null, valid: false };
  return { organizationName: data[0].organization_name, valid: data[0].valid };
}

export async function acceptInvite(
  token: string,
  confirmLeaveCurrent = false,
): Promise<{ organization: Organization | null; error: string | null }> {
  const { data, error } = await supabase.rpc('accept_invite', {
    invite_token: token,
    confirm_leave_current: confirmLeaveCurrent,
  });
  if (error) return { organization: null, error: error.message };
  return { organization: data ?? null, error: null };
}

export function inviteUrl(token: string): string {
  if (typeof window !== 'undefined' && window.location) {
    return `${window.location.origin}/join/${token}`;
  }
  return `https://cantia.ch/join/${token}`;
}

export async function searchOrganizations(query: string): Promise<OrganizationSearchResult[]> {
  const { data, error } = await supabase.rpc('search_organizations', { search_query: query });
  if (error) return [];
  return (data ?? []) as OrganizationSearchResult[];
}

export async function requestToJoin(organizationId: string, userId: string): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('organization_join_requests')
    .insert({ organization_id: organizationId, user_id: userId });
  return { error: error?.message ?? null };
}

export interface MyJoinRequest {
  id: string;
  organization_id: string;
  organization_name: string;
  status: string;
  requested_at: string;
}

export async function getMyPendingRequest(): Promise<MyJoinRequest | null> {
  const { data, error } = await supabase.rpc('get_my_join_request');
  if (error || !data?.length) return null;
  return data[0] as MyJoinRequest;
}

export async function cancelJoinRequest(id: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('organization_join_requests').delete().eq('id', id);
  return { error: error?.message ?? null };
}

export interface PendingJoinRequest {
  id: string;
  user_id: string;
  requester_name: string;
  requester_email: string;
  requested_at: string;
}

export async function listPendingRequestsForOrg(organizationId: string): Promise<PendingJoinRequest[]> {
  const { data, error } = await supabase.rpc('list_join_requests_for_org', { org_id: organizationId });
  if (error) return [];
  return (data ?? []) as PendingJoinRequest[];
}

export async function respondToJoinRequest(requestId: string, approve: boolean): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('respond_to_join_request', { request_id: requestId, approve });
  return { error: error?.message ?? null };
}
