import { useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { AppScreen, Button, Card, Container, Field, PageHeader } from '../../../components/ui';
import { confirm } from '../../../lib/confirm';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import { finishTotpEnrollment, listTotpFactors, removeTotp, startTotpEnrollment, type TotpFactor } from '../../../lib/security/api';
import { securityCopy } from '../../../lib/security/copy';
import { useAuth } from '../../../lib/auth-context';

// Compte > Sécurité: the authenticator app (two-step sign-in) and the list of
// actions for which Cantia checks the identity first.
export default function SecuriteScreen() {
  const c = securityCopy();
  const { role } = useAuth();
  const [factors, setFactors] = useState<TotpFactor[] | null>(null);
  const [enroll, setEnroll] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const load = useCallback(async () => {
    setFactors(await listTotpFactors());
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function begin() {
    setBusy(true);
    setMessage(null);
    const res = await startTotpEnrollment('Cantia');
    setBusy(false);
    if ('error' in res) return setMessage({ text: res.error, error: true });
    setCode('');
    setEnroll(res);
  }

  async function activate() {
    if (!enroll) return;
    const digits = code.replace(/\D/g, '');
    if (digits.length !== 6) return setMessage({ text: c.wrongCode, error: true });
    setBusy(true);
    setMessage(null);
    const { error } = await finishTotpEnrollment(enroll.factorId, digits);
    setBusy(false);
    if (error) {
      setCode('');
      return setMessage({ text: c.wrongCode, error: true });
    }
    setEnroll(null);
    setMessage({ text: c.enabledToast, error: false });
    await load();
  }

  async function remove(factorId: string) {
    if (!(await confirm(c.disable, c.disableConfirm))) return;
    setBusy(true);
    setMessage(null);
    const { error } = await removeTotp(factorId);
    setBusy(false);
    if (error) return setMessage({ text: error, error: true });
    await load();
  }

  const on = !!factors && factors.length > 0;
  const manager = role === 'owner' || role === 'admin';

  return (
    <AppScreen>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl * 3 }}>
        <Container>
          <PageHeader title={c.pageTitle} subtitle={c.pageSubtitle} backTo="/(app)/compte" />

          <Card style={styles.card}>
            <View style={styles.headRow}>
              <View style={[styles.icon, on && styles.iconOn]}>
                <Feather name={on ? 'check' : 'smartphone'} size={18} color={on ? colors.success : colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{c.appTitle}</Text>
                {!on && manager ? <Text style={styles.badge}>{c.recommended}</Text> : null}
              </View>
            </View>
            <Text style={styles.text}>{on ? c.appOn : c.appOff}</Text>
            {!on ? <Text style={styles.muted}>{c.appApps}</Text> : null}

            {factors === null ? null : on ? (
              <Button title={c.disable} variant="secondary" onPress={() => remove(factors[0].id)} loading={busy} style={styles.button} />
            ) : enroll ? (
              <View style={styles.enroll}>
                <Text style={styles.step}>1. {c.step1}</Text>
                <View style={styles.qrBox}>
                  <Image source={{ uri: enroll.qr }} style={styles.qr} resizeMode="contain" accessibilityLabel="QR code" />
                </View>
                <Text style={styles.muted}>{c.step1Manual}</Text>
                <Text selectable style={styles.secret}>
                  {enroll.secret.replace(/(.{4})/g, '$1 ').trim()}
                </Text>
                <Text style={[styles.step, { marginTop: spacing.lg }]}>2. {c.step2}</Text>
                <Field
                  label={c.codeLabel}
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/[^\d ]/g, '').slice(0, 7))}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  placeholder="123 456"
                  onSubmitEditing={activate}
                />
                <View style={styles.actions}>
                  <Button title={c.activate} onPress={activate} loading={busy} />
                  <Button title={c.cancel} variant="secondary" onPress={() => setEnroll(null)} disabled={busy} />
                </View>
              </View>
            ) : (
              <Button title={c.enable} icon="lock" onPress={begin} loading={busy} style={styles.button} />
            )}
            {message ? <Text style={[styles.message, message.error && { color: colors.danger }]}>{message.text}</Text> : null}
          </Card>

          <Card style={styles.card}>
            <Text style={styles.title}>{c.checkedTitle}</Text>
            <Text style={styles.text}>{c.checkedText}</Text>
            {c.checkedItems.map((item) => (
              <View key={item} style={styles.item}>
                <Feather name="shield" size={15} color={colors.primary} style={{ marginTop: 2 }} />
                <Text style={styles.itemText}>{item}</Text>
              </View>
            ))}
          </Card>
        </Container>
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.lg, gap: spacing.sm },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xs },
  icon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  iconOn: { backgroundColor: colors.successSoft },
  title: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  badge: { fontSize: 12, color: colors.primary, fontWeight: '600', marginTop: 2 },
  text: { fontSize: fontSize.sm, color: colors.text, lineHeight: 21 },
  muted: { fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 20 },
  button: { alignSelf: 'flex-start', marginTop: spacing.sm },
  enroll: { marginTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.lg, gap: spacing.sm },
  step: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text },
  qrBox: { alignSelf: 'flex-start', padding: spacing.sm, backgroundColor: '#fff', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  qr: { width: 184, height: 184 },
  secret: { fontFamily: 'monospace', fontSize: fontSize.sm, color: colors.text, letterSpacing: 1 },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', marginTop: spacing.sm },
  message: { fontSize: fontSize.sm, color: colors.success, marginTop: spacing.sm },
  item: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  itemText: { flex: 1, fontSize: fontSize.sm, color: colors.text, lineHeight: 20 },
});
