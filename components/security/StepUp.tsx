import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppLogo } from './AppLogo';
import { CodeBoxes } from './CodeBoxes';
import { appIdFromFactorName, authApp, authAppName, type AuthAppId } from '../../lib/security/apps';
import { Feather } from '@expo/vector-icons';
import { colors, fontSize, radius, spacing } from '../../lib/theme';
import { getAppLocale } from '../../lib/translations';
import { isStepUpError, listTotpFactors, sendEmailCode, stepUpStatus, verifyEmailCode, verifyTotp } from '../../lib/security/api';
import { securityCopy } from '../../lib/security/copy';

// Identity check before a sensitive action (company IBAN, fiduciary access).
// The database refuses the write with 'step_up_required' when the identity
// was not confirmed in the last 10 minutes; withStepUp() then opens this
// dialog (rendered once by <StepUpHost /> in the app shell), and retries the
// write once the code is confirmed. With an authenticator app the code comes
// from it; without one, Cantia sends a code by e-mail.

type Pending = { resolve: (ok: boolean) => void };
let pending: Pending | null = null;
let listener: ((open: boolean) => void) | null = null;

export function requestStepUp(): Promise<boolean> {
  if (pending) pending.resolve(false);
  return new Promise<boolean>((resolve) => {
    pending = { resolve };
    if (listener) listener(true);
    else resolve(false);
  });
}

function settle(ok: boolean) {
  const p = pending;
  pending = null;
  listener?.(false);
  p?.resolve(ok);
}

// Runs a write; when the database asks for the identity check, asks for the
// code and runs it once more. Returns the write's last result.
export async function withStepUp<T extends { error: { message?: string } | string | null }>(write: () => PromiseLike<T>): Promise<T> {
  const first = await write();
  const message = typeof first.error === 'string' ? first.error : first.error?.message;
  if (!isStepUpError(message)) return first;
  const ok = await requestStepUp();
  if (!ok) return first;
  return write();
}

// A refusal that remains (code not given) reads as a sentence.
export function stepUpText(message: string | null | undefined): string | null {
  if (!message) return null;
  return isStepUpError(message) ? securityCopy().stepNeeded : message;
}

// Asks for the code before starting, for actions made of several writes.
export async function ensureStepUp(): Promise<boolean> {
  const status = await stepUpStatus();
  if (status.ok) return true;
  return requestStepUp();
}

export function StepUpHost() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    listener = setOpen;
    return () => {
      if (listener === setOpen) listener = null;
    };
  }, []);
  if (!open) return null;
  return <StepUpDialog onDone={settle} />;
}

function StepUpDialog({ onDone }: { onDone: (ok: boolean) => void }) {
  const c = securityCopy();
  const [factor, setFactor] = useState<{ id: string; app: AuthAppId } | null | undefined>(undefined);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<TextInput>(null);

  async function loadFactor() {
    const f = (await listTotpFactors())[0];
    setFactor(f ? { id: f.id, app: appIdFromFactorName(f.friendlyName) } : null);
  }

  useEffect(() => {
    loadFactor();
  }, []);

  const useTotp = !!factor;
  const canType = useTotp || !!sentTo;
  const app = factor ? authApp(factor.app) : null;

  async function send() {
    setBusy(true);
    setError(null);
    const res = await sendEmailCode(getAppLocale());
    setBusy(false);
    if (res.error === 'too_many') return setError(c.tooManySends);
    if (res.error === 'use_totp') return loadFactor();
    if (res.error) return setError(c.sendFailed);
    setSentTo(res.email ?? '');
    setCode('');
    setTimeout(() => input.current?.focus(), 50);
  }

  async function confirm(value = code) {
    if (busy) return;
    if (value.length !== 6) return setError(c.wrongCode);
    setBusy(true);
    setError(null);
    if (factor) {
      const { error: err } = await verifyTotp(factor.id, value);
      setBusy(false);
      if (err) {
        setCode('');
        input.current?.focus();
        return setError(c.wrongCode);
      }
      return onDone(true);
    }
    const res = await verifyEmailCode(value);
    setBusy(false);
    if (res.ok) return onDone(true);
    setCode('');
    input.current?.focus();
    setError(res.reason === 'expired' ? c.expired : res.reason === 'too_many' ? c.tooMany : c.wrongCode);
  }

  const text = app ? c.stepTotpApp.replace('{app}', authAppName(app, c.appTitle)) : sentTo !== null ? c.stepSent.replace('{email}', sentTo) : c.stepEmail;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => onDone(false)}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={busy ? undefined : () => onDone(false)} />
        <View style={styles.sheet}>
          <View style={styles.head}>
            <View style={styles.badge}>
              <Feather name="shield" size={13} color={GREEN} />
              <Text style={styles.badgeText}>{c.secureCheck}</Text>
            </View>
            <Pressable onPress={() => onDone(false)} disabled={busy} hitSlop={10} accessibilityLabel={c.cancel}>
              <Feather name="x" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
          {factor === undefined ? (
            <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.xl }} />
          ) : (
            <>
              <View style={styles.iconRow}>
                {app ? <AppLogo app={app.id} size={56} /> : (
                  <View style={styles.mailIcon}>
                    <Feather name="mail" size={24} color={colors.primary} />
                  </View>
                )}
              </View>
              <Text style={styles.title}>{c.stepTitle}</Text>
              <Text style={styles.body}>{text}</Text>
              {canType ? (
                <View style={{ alignSelf: 'stretch', marginBottom: spacing.md }}>
                  <CodeBoxes ref={input} value={code} onChange={setCode} onComplete={confirm} error={!!error} autoFocus label={c.codeLabel} />
                </View>
              ) : null}
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Pressable onPress={canType ? () => confirm() : send} style={[styles.primary, busy && { opacity: 0.6 }]} disabled={busy}>
                {busy ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Feather name={canType ? 'lock' : 'send'} size={16} color="#fff" />
                    <Text style={styles.primaryText}>{canType ? c.confirm : c.send}</Text>
                  </>
                )}
              </Pressable>
              {!useTotp && sentTo !== null ? (
                <Pressable onPress={send} disabled={busy} style={styles.link}>
                  <Text style={styles.linkText}>{c.resend}</Text>
                </Pressable>
              ) : null}
              <View style={styles.foot}>
                <Feather name="clock" size={12} color={colors.textMuted} />
                <Text style={styles.footText}>{c.validFor}</Text>
              </View>
              <View style={[styles.foot, { borderTopWidth: 0, paddingTop: 4, marginTop: 0 }]}>
                <Feather name="info" size={12} color={colors.textMuted} />
                <Text style={styles.footText}>{c.neverAsk}</Text>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const GREEN = '#2F6B3F';

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 20, 18, 0.6)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  sheet: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: spacing.xl,
    paddingTop: spacing.lg,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  head: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E5EFE3', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  badgeText: { fontSize: 12, fontWeight: '700', color: GREEN },
  iconRow: { marginBottom: spacing.md },
  mailIcon: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: fontSize.lg, fontWeight: '800', color: colors.text, textAlign: 'center', marginBottom: spacing.sm },
  body: { fontSize: fontSize.sm, color: colors.textMuted, textAlign: 'center', lineHeight: 20, marginBottom: spacing.lg },
  error: { fontSize: fontSize.sm, color: colors.danger, textAlign: 'center', marginBottom: spacing.md },
  primary: { alignSelf: 'stretch', flexDirection: 'row', gap: 8, justifyContent: 'center', backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: fontSize.md },
  link: { paddingVertical: spacing.sm, marginTop: spacing.xs },
  linkText: { color: colors.primary, fontWeight: '600', fontSize: fontSize.sm },
  foot: { alignSelf: 'stretch', flexDirection: 'row', gap: 6, alignItems: 'flex-start', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md, marginTop: spacing.lg },
  footText: { flex: 1, fontSize: 12, color: colors.textMuted, lineHeight: 17 },
});
