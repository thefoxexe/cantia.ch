import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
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
  const [factorId, setFactorId] = useState<string | null | undefined>(undefined);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<TextInput>(null);

  useEffect(() => {
    listTotpFactors().then((f) => setFactorId(f[0]?.id ?? null));
  }, []);

  const useTotp = !!factorId;
  const canType = useTotp || !!sentTo;

  async function send() {
    setBusy(true);
    setError(null);
    const res = await sendEmailCode(getAppLocale());
    setBusy(false);
    if (res.error === 'too_many') return setError(c.tooManySends);
    if (res.error === 'use_totp') return setFactorId((await listTotpFactors())[0]?.id ?? null);
    if (res.error) return setError(c.sendFailed);
    setSentTo(res.email ?? '');
    setCode('');
    setTimeout(() => input.current?.focus(), 50);
  }

  async function confirm() {
    const digits = code.replace(/\D/g, '');
    if (digits.length !== 6 || busy) return setError(c.wrongCode);
    setBusy(true);
    setError(null);
    if (useTotp && factorId) {
      const { error: err } = await verifyTotp(factorId, digits);
      setBusy(false);
      if (err) {
        setCode('');
        return setError(c.wrongCode);
      }
      return onDone(true);
    }
    const res = await verifyEmailCode(digits);
    setBusy(false);
    if (res.ok) return onDone(true);
    setCode('');
    setError(res.reason === 'expired' ? c.expired : res.reason === 'too_many' ? c.tooMany : c.wrongCode);
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => onDone(false)}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={busy ? undefined : () => onDone(false)} />
        <View style={styles.sheet}>
          <View style={styles.iconWrap}>
            <Feather name="lock" size={22} color={colors.primary} />
          </View>
          <Text style={styles.title}>{c.stepTitle}</Text>
          {factorId === undefined ? (
            <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} />
          ) : (
            <>
              <Text style={styles.body}>{useTotp ? c.stepTotp : sentTo !== null ? c.stepSent.replace('{email}', sentTo) : c.stepEmail}</Text>
              {canType ? (
                <TextInput
                  ref={input}
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/[^\d ]/g, '').slice(0, 7))}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  placeholder="123 456"
                  placeholderTextColor={colors.textMuted}
                  autoFocus
                  onSubmitEditing={confirm}
                  style={styles.code}
                  accessibilityLabel={c.codeLabel}
                />
              ) : null}
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Pressable onPress={canType ? confirm : send} style={[styles.primary, busy && { opacity: 0.6 }]} disabled={busy}>
                {busy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.primaryText}>{canType ? c.confirm : c.send}</Text>}
              </Pressable>
              {!useTotp && sentTo !== null ? (
                <Pressable onPress={send} disabled={busy} style={styles.link}>
                  <Text style={styles.linkText}>{c.resend}</Text>
                </Pressable>
              ) : null}
              <Text style={styles.note}>{c.validFor}</Text>
            </>
          )}
          <Pressable onPress={() => onDone(false)} disabled={busy} style={styles.link}>
            <Text style={styles.cancelText}>{c.cancel}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 20, 18, 0.55)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  sheet: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
  iconWrap: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  title: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text, textAlign: 'center', marginBottom: spacing.sm },
  body: { fontSize: fontSize.sm, color: colors.textMuted, textAlign: 'center', lineHeight: 20, marginBottom: spacing.lg },
  code: {
    alignSelf: 'stretch',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 12,
    fontSize: 24,
    letterSpacing: 6,
    textAlign: 'center',
    color: colors.text,
    backgroundColor: colors.surface,
    marginBottom: spacing.md,
  },
  error: { fontSize: fontSize.sm, color: colors.danger, textAlign: 'center', marginBottom: spacing.md },
  primary: { alignSelf: 'stretch', backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 13, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: fontSize.md },
  link: { paddingVertical: spacing.sm, marginTop: spacing.xs },
  linkText: { color: colors.primary, fontWeight: '600', fontSize: fontSize.sm },
  cancelText: { color: colors.textMuted, fontWeight: '600', fontSize: fontSize.sm },
  note: { fontSize: 12, color: colors.textMuted, textAlign: 'center', marginTop: spacing.md },
});
