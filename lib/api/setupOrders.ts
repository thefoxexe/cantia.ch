import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import { supabase } from '../supabase';
import { invokeFunction } from './functions';

// Mise en route (docs/mise-en-route.md). Prices and capacity come from the
// setup-order edge function; orders are read through RLS (owners and admins
// of the organization).

export type SetupOffer = 'demarrage' | 'cle_en_main';
export type SetupStatus = 'pending_payment' | 'paid' | 'info_received' | 'in_progress' | 'review' | 'delivered' | 'refunded' | 'canceled';
export type SetupFileKind = 'clients' | 'fournisseurs' | 'catalogue' | 'equipe' | 'documents' | 'modeles' | 'autre';

export interface SetupQuote {
  annual: boolean;
  launch_until: string | null;
  offers: { offer: SetupOffer; amount: number; standard: number; reason: 'standard' | 'annual' | 'launch'; full: boolean }[];
}

export interface SetupOrder {
  id: string;
  organization_id: string;
  offer: SetupOffer;
  amount_chf: number;
  status: SetupStatus;
  intake: Record<string, string>;
  paid_at: string | null;
  info_received_at: string | null;
  delivered_at: string | null;
  created_at: string;
  plan?: SetupPlan | null;
}

export interface SetupFile {
  id: string;
  order_id: string;
  kind: SetupFileKind;
  path: string;
  name: string;
  size_bytes: number | null;
  created_at: string;
  parent_id?: string | null;
  unpacked_at?: string | null;
  triage?: SetupTriage | null;
}

// What « Tout analyser » found in a file (setup-work, triage).
export type SetupChapter = 'reglages' | 'logo' | 'clients' | 'fournisseurs' | 'catalogue' | 'equipe' | 'devis' | 'factures' | 'ignorer' | 'archive';
export interface SetupTriage {
  chapter: SetupChapter;
  summary: string;
  rows?: number | null;
  question?: string | null;
  error?: string | null;
  manual?: boolean;
}

export interface SetupPlan {
  generated_at: string;
  overview: string;
  chapters: { chapter: SetupChapter; summary: string; questions: string[] }[];
  answers?: Record<string, string>;
}

const BUCKET = 'setup-files';

function returnUrl(flag: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/compte/mise-en-route?${flag}`;
  return Linking.createURL(`compte/mise-en-route?${flag}`);
}

export function getSetupQuote() {
  return invokeFunction<SetupQuote>('setup-order', { action: 'quote' });
}

export async function startSetupCheckout(offer: SetupOffer): Promise<{ url: string | null; error: string | null; full?: boolean }> {
  const { data, error } = await invokeFunction<{ url: string }>('setup-order', {
    action: 'checkout',
    offer,
    success_url: returnUrl('setup-paid'),
    cancel_url: returnUrl('setup-cancelled'),
  });
  if (error === 'full') return { url: null, error: null, full: true };
  return { url: data?.url ?? null, error };
}

export async function joinSetupWaitlist(offer: SetupOffer, email: string) {
  return invokeFunction('setup-order', { action: 'waitlist', offer, email });
}

export async function listSetupOrders(organizationId: string): Promise<SetupOrder[]> {
  const { data } = await supabase
    .from('setup_orders')
    .select('id, organization_id, offer, amount_chf, status, intake, paid_at, info_received_at, delivered_at, created_at')
    .eq('organization_id', organizationId)
    .neq('status', 'pending_payment')
    .order('created_at', { ascending: false });
  return (data ?? []) as SetupOrder[];
}

// Paged: an order can hold a few thousand files (unpacked archives) and the
// API returns at most 1000 rows per request.
export async function listSetupFiles(orderId: string): Promise<SetupFile[]> {
  const all: SetupFile[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data } = await supabase.from('setup_order_files').select('*').eq('order_id', orderId).order('created_at').order('id').range(from, from + 999);
    all.push(...((data ?? []) as SetupFile[]));
    if (!data || data.length < 1000) break;
  }
  return all;
}

export async function saveSetupIntake(orderId: string, intake: Record<string, string>, send: boolean): Promise<string | null> {
  const { error } = await supabase.rpc('submit_setup_intake', { p_order_id: orderId, p_intake: intake, p_send: send });
  if (error) return error.message;
  if (send) await invokeFunction('setup-order', { action: 'intake_sent', order_id: orderId });
  return null;
}

export async function uploadSetupFile(order: SetupOrder, kind: SetupFileKind, asset: { uri: string; name: string; mimeType?: string | null; size?: number | null }, userId: string): Promise<string | null> {
  try {
    const blob = await (await fetch(asset.uri)).blob();
    const safe = asset.name.replace(/[^\w.\-]+/g, '_').slice(-120) || 'fichier';
    const path = `${order.organization_id}/${order.id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: asset.mimeType || 'application/octet-stream' });
    if (error) return error.message;
    const { error: rowError } = await supabase.from('setup_order_files').insert({
      order_id: order.id,
      organization_id: order.organization_id,
      kind,
      path,
      name: asset.name.slice(-200),
      size_bytes: asset.size ?? blob.size ?? null,
      uploaded_by: userId,
    });
    if (rowError) {
      await supabase.storage.from(BUCKET).remove([path]);
      return rowError.message;
    }
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

export async function removeSetupFile(file: SetupFile): Promise<string | null> {
  const { error } = await supabase.from('setup_order_files').delete().eq('id', file.id);
  if (error) return error.message;
  await supabase.storage.from(BUCKET).remove([file.path]);
  return null;
}

export async function setupFileUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  return data?.signedUrl ?? null;
}

// Back-office (platform admins, through RLS).
export interface AdminSetupOrder extends SetupOrder {
  admin_note: string | null;
  price_reason: string;
  organizations: { name: string } | null;
}

export async function adminListSetupOrders(): Promise<AdminSetupOrder[]> {
  const { data } = await supabase
    .from('setup_orders')
    .select('*, organizations(name)')
    .neq('status', 'pending_payment')
    .order('created_at', { ascending: false })
    .limit(200);
  return (data ?? []) as AdminSetupOrder[];
}

export async function adminUpdateSetupOrder(id: string, patch: Partial<Pick<AdminSetupOrder, 'status' | 'admin_note'>>) {
  const { error } = await supabase.from('setup_orders').update(patch).eq('id', id);
  return error?.message ?? null;
}

export function adminDeliverSetupOrder(id: string) {
  return invokeFunction('setup-order', { action: 'deliver', order_id: id });
}

export interface SetupSettings {
  open: boolean;
  max_demarrage: number;
  max_cle_en_main: number;
  launch_price_until: string;
}

export async function adminGetSetupSettings(): Promise<SetupSettings | null> {
  const { data } = await supabase.from('setup_settings').select('open, max_demarrage, max_cle_en_main, launch_price_until').maybeSingle();
  return (data as SetupSettings) ?? null;
}

export async function adminSaveSetupSettings(patch: Partial<SetupSettings>) {
  const { error } = await supabase.from('setup_settings').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', true);
  return error?.message ?? null;
}

export async function adminListSetupWaitlist() {
  const { data } = await supabase.from('setup_waitlist').select('*, organizations(name)').is('contacted_at', null).order('created_at');
  return (data ?? []) as { id: string; email: string; offer: SetupOffer; created_at: string; organizations: { name: string } | null }[];
}

// ---------------------------------------------------------------------------
// Phase 2: access granted by the customer, journal, team invitations
// (setup_access_grants, setup_actions; the work itself is setup-work).

export interface SetupGrant {
  id: string;
  order_id: string;
  granted_at: string;
  expires_at: string;
  revoked_at: string | null;
}

export interface SetupAction {
  id: string;
  order_id: string;
  actor: 'cantia' | 'client';
  action: string;
  summary: string;
  detail: Record<string, any>;
  created_at: string;
}

export async function getActiveSetupGrant(organizationId: string): Promise<SetupGrant | null> {
  const { data } = await supabase
    .from('setup_access_grants')
    .select('id, order_id, granted_at, expires_at, revoked_at')
    .eq('organization_id', organizationId)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('granted_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as SetupGrant) ?? null;
}

export async function grantSetupAccess(orderId: string): Promise<string | null> {
  const { error } = await supabase.rpc('grant_setup_access', { p_order_id: orderId });
  return error?.message ?? null;
}

export async function revokeSetupAccess(orderId: string): Promise<string | null> {
  const { error } = await supabase.rpc('revoke_setup_access', { p_order_id: orderId });
  return error?.message ?? null;
}

export async function listSetupActions(orderId: string): Promise<SetupAction[]> {
  const { data } = await supabase.from('setup_actions').select('*').eq('order_id', orderId).order('created_at', { ascending: true });
  return (data ?? []) as SetupAction[];
}

// Sends the invitations Cantia prepared (one e-mail each), then notes it.
export async function sendPreparedInvites(action: SetupAction): Promise<{ sent: number; error: string | null }> {
  const ids: string[] = action.detail?.invite_ids ?? [];
  let sent = 0;
  let lastError: string | null = null;
  for (const id of ids) {
    const { error } = await invokeFunction('send-invite-email', { invite_id: id });
    if (error) lastError = error;
    else sent++;
  }
  if (sent) {
    const { error } = await supabase.rpc('mark_setup_invites_sent', { p_action_id: action.id });
    if (error) lastError = error.message;
  }
  return { sent, error: lastError };
}

// ---------------------------------------------------------------------------
// Back-office workspace (platform admins). Reads through RLS, every change
// through the setup-work edge function.

export type SetupImportKind = 'clients' | 'fournisseurs' | 'catalogue' | 'equipe' | 'devis' | 'factures';

export interface SetupImportIssue {
  f: string;
  level: 'error' | 'warning';
  msg: string;
}

export interface SetupImportRow {
  n: number;
  v: Record<string, string>;
  skip: boolean;
  skip_reason?: string | null;
  issues: SetupImportIssue[];
  src?: string;
}

export interface SetupImportSummary {
  total: number;
  kept: number;
  skipped: number;
  errors: number;
  warnings: number;
}

export interface SetupImport {
  id: string;
  order_id: string;
  file_id: string | null;
  source_name: string;
  kind: SetupImportKind;
  method: 'table' | 'ai_extract';
  status: 'draft' | 'imported' | 'undone';
  instruction: string | null;
  mapping: { header_row?: number; fields?: Record<string, string[]>; chapter?: boolean; files?: { id: string; name: string; rows: number; notes: string }[] } | null;
  ai_notes: string | null;
  result: { summary?: SetupImportSummary; failed?: { n: number; msg: string }[]; ids?: string[]; updates?: unknown[] };
  created_at: string;
  imported_at: string | null;
  rows?: SetupImportRow[];
}

export async function adminGetSetupOrder(id: string): Promise<AdminSetupOrder | null> {
  const { data } = await supabase.from('setup_orders').select('*, organizations(name)').eq('id', id).maybeSingle();
  return (data as AdminSetupOrder) ?? null;
}

export async function adminListSetupImports(orderId: string): Promise<SetupImport[]> {
  const { data } = await supabase
    .from('setup_imports')
    .select('id, order_id, file_id, source_name, kind, method, status, instruction, mapping, ai_notes, result, created_at, imported_at')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false });
  return (data ?? []) as SetupImport[];
}

export async function adminGetSetupImport(id: string): Promise<SetupImport | null> {
  const { data } = await supabase.from('setup_imports').select('*').eq('id', id).maybeSingle();
  return (data as SetupImport) ?? null;
}

export async function adminGetSetupGrant(organizationId: string): Promise<SetupGrant | null> {
  return getActiveSetupGrant(organizationId);
}

export function setupWork<T = { ok: boolean }>(action: string, body: Record<string, unknown>) {
  return invokeFunction<T>('setup-work', { action, ...body });
}
