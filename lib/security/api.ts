import { supabase } from '../supabase';
import { IS_DEMO } from '../demo';

// Two-factor sign-in (Supabase MFA, authenticator app) and the check of
// identity before a sensitive action (migration 20261209120000_security_step_up.sql).

export interface TotpFactor {
  id: string;
  friendlyName: string | null;
  createdAt: string;
}

export async function listTotpFactors(): Promise<TotpFactor[]> {
  const { data } = await supabase.auth.mfa.listFactors();
  return (data?.totp ?? [])
    .filter((f) => f.status === 'verified')
    .map((f) => ({ id: f.id, friendlyName: f.friendly_name ?? null, createdAt: f.created_at }));
}

// Starts adding an authenticator app: returns the QR code (SVG data URI) and
// the secret to type by hand. Unfinished attempts are cleaned first, since
// Supabase refuses a second unverified factor with the same name.
export async function startTotpEnrollment(name: string): Promise<{ factorId: string; qr: string; uri: string; secret: string } | { error: string }> {
  // Demo: no real account, so show the step with a made-up secret (it opens nothing).
  if (IS_DEMO) {
    const secret = 'JBSWY3DPEHPK3PXPMFRGGZDFMZTWQ2LK';
    return { factorId: 'demo', qr: '', uri: `otpauth://totp/Cantia:lucie.martin%40atelier-martin.ch?secret=${secret}&issuer=Cantia`, secret };
  }
  const { data: list } = await supabase.auth.mfa.listFactors();
  for (const f of list?.all ?? []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `${name} ${new Date().toISOString().slice(0, 16)}` });
  if (error || !data) return { error: error?.message ?? 'enroll_failed' };
  return { factorId: data.id, qr: qrDataUri(data.totp.qr_code), uri: cantiaUri(data.totp.uri), secret: data.totp.secret };
}

// The otpauth:// link behind the QR code, with "Cantia" as the name the
// authenticator app shows (the secret and settings stay as Supabase made them).
export function cantiaUri(uri: string): string {
  try {
    const u = new URL(uri);
    const label = decodeURIComponent(u.pathname.replace(/^\/+/, ''));
    const account = label.includes(':') ? label.split(':').slice(1).join(':') : label;
    // SHA1, 6 digits and 30 seconds are what every app assumes: leaving
    // them out keeps the QR code smaller and easier to scan.
    const params = new URLSearchParams();
    params.set('secret', u.searchParams.get('secret') ?? '');
    params.set('issuer', 'Cantia');
    for (const [k, d] of [['algorithm', 'SHA1'], ['digits', '6'], ['period', '30']]) {
      const v = u.searchParams.get(k);
      if (v && v.toUpperCase() !== d) params.set(k, v);
    }
    return `otpauth://totp/${encodeURIComponent('Cantia:' + account.trim())}?${params.toString()}`;
  } catch {
    return uri;
  }
}

// Supabase gives the QR code as a raw SVG in a data URI ("utf-8,<svg …>"),
// which an image does not always display; turn it into base64.
export function qrDataUri(raw: string): string {
  const comma = raw.indexOf(',');
  if (!raw.startsWith('data:image/svg+xml') || raw.slice(0, comma).includes('base64')) return raw;
  let svg = raw.slice(comma + 1);
  try {
    svg = decodeURIComponent(svg);
  } catch {}
  const bytes = new TextEncoder().encode(svg);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return `data:image/svg+xml;base64,${btoa(bin)}`;
}

export async function verifyTotp(factorId: string, code: string): Promise<{ error: string | null }> {
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\D/g, '') });
  return { error: error?.message ?? null };
}

export async function finishTotpEnrollment(factorId: string, code: string): Promise<{ error: string | null }> {
  const res = await verifyTotp(factorId, code);
  if (!res.error) await supabase.rpc('security_log_mfa', { p_kind: 'mfa_enabled' });
  return res;
}

// Supabase asks for level aal2 (a code given in this session) to remove a
// verified factor.
export async function removeTotp(factorId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (!error) await supabase.rpc('security_log_mfa', { p_kind: 'mfa_disabled' });
  return { error: error?.message ?? null };
}

export async function stepUpStatus(): Promise<{ ok: boolean; totp: boolean }> {
  const { data } = await supabase.rpc('security_step_up_status');
  const d = (data ?? {}) as { ok?: boolean; totp?: boolean };
  return { ok: !!d.ok, totp: !!d.totp };
}

export async function sendEmailCode(locale: string): Promise<{ email?: string; error: string | null }> {
  const { data, error } = await supabase.functions.invoke('security-code', { body: { locale } });
  if (error) {
    let reason = 'send_failed';
    try {
      reason = (await (error as any).context?.json?.())?.error ?? reason;
    } catch {}
    return { error: reason };
  }
  return { email: (data as { email?: string })?.email, error: null };
}

export async function verifyEmailCode(code: string): Promise<{ ok: boolean; reason?: string }> {
  const { data, error } = await supabase.rpc('security_verify_code', { p_code: code });
  if (error) return { ok: false, reason: 'error' };
  const d = (data ?? {}) as { ok?: boolean; reason?: string };
  return { ok: !!d.ok, reason: d.reason };
}

// A write refused by the database because the identity was not checked
// recently (raise 'step_up_required').
export function isStepUpError(message: string | null | undefined): boolean {
  return !!message && message.includes('step_up_required');
}
