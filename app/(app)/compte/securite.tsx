import { useCallback, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { AppScreen, Button, Container, PageHeader } from '../../../components/ui';
import { CodeBoxes } from '../../../components/security/CodeBoxes';
import { TotpQr } from '../../../components/security/TotpQr';
import { AppLogo } from '../../../components/security/AppLogo';
import { ServiceLogo } from '../../../components/brand/ServiceLogo';
import { confirm } from '../../../lib/confirm';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import { formatDate } from '../../../lib/translations';
import { finishTotpEnrollment, listTotpFactors, removeTotp, startTotpEnrollment, type TotpFactor } from '../../../lib/security/api';
import { AUTH_APPS, appIdFromFactorName, authApp, authAppHowTo, authAppName, type AuthAppId } from '../../../lib/security/apps';
import { securityCopy } from '../../../lib/security/copy';
import { useAuth } from '../../../lib/auth-context';
import { ModuleLocksCard } from '../../../components/security/ModuleLocksCard';

// Compte > Sécurité. On top, how the account is protected (the layers, green
// once the authenticator app is on). Then the set-up in three steps: choose
// the app (with its logo), scan the QR code, type the code it shows. Last,
// the actions for which Cantia checks the identity first.

const GREEN = '#2F6B3F';
const GREEN_SOFT = '#E5EFE3';
const AMBER = '#9A5B12';
const AMBER_SOFT = '#F6EAD5';

type Enroll = { factorId: string; uri: string; secret: string };

export default function SecuriteScreen() {
  const c = securityCopy();
  const { role, organization } = useAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [factors, setFactors] = useState<TotpFactor[] | null>(null);
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [app, setApp] = useState<AuthAppId | null>(null);
  const [enroll, setEnroll] = useState<Enroll | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justOn, setJustOn] = useState(false);
  const codeRef = useRef<TextInput>(null);

  const load = useCallback(async () => {
    setFactors(await listTotpFactors());
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function chooseApp(id: AuthAppId) {
    setApp(id);
    setError(null);
    setBusy(true);
    const res = await startTotpEnrollment(id);
    setBusy(false);
    if ('error' in res) return setError(res.error);
    setEnroll({ factorId: res.factorId, uri: res.uri, secret: res.secret });
    setStep(2);
  }

  async function activate(value = code) {
    if (!enroll || busy) return;
    if (value.length !== 6) return setError(c.wrongCode);
    setBusy(true);
    setError(null);
    const { error: err } = await finishTotpEnrollment(enroll.factorId, value);
    setBusy(false);
    if (err) {
      setCode('');
      setError(c.wrongCode);
      codeRef.current?.focus();
      return;
    }
    setStep(0);
    setEnroll(null);
    setJustOn(true);
    await load();
  }

  async function remove(factorId: string) {
    if (!(await confirm(c.disable, c.disableConfirm))) return;
    setBusy(true);
    setError(null);
    const { error: err } = await removeTotp(factorId);
    setBusy(false);
    if (err) return setError(err);
    setJustOn(false);
    await load();
  }

  async function copySecret() {
    if (!enroll) return;
    try {
      if (Platform.OS === 'web') await navigator.clipboard.writeText(enroll.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  const on = !!factors && factors.length > 0;
  const manager = role === 'owner' || role === 'admin';
  const current = on ? authApp(appIdFromFactorName(factors![0].friendlyName)) : null;
  const chosen = app ? authApp(app) : null;
  const chosenName = chosen ? authAppName(chosen, c.otherApp) : '';

  return (
    <AppScreen>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl * 3 }}>
        <Container>
          <PageHeader title={c.pageTitle} subtitle={c.pageSubtitle} backTo="/(app)/compte" />

          {/* Security level: 1 password, 2 + e-mail checks (everyone), 3 + authenticator app */}
          <SecurityLevel level={on ? 3 : 2} wide={wide} />

          {/* Authenticator app */}
          <View style={styles.card}>
            {factors === null ? null : on && current ? (
              <View style={{ gap: spacing.md }}>
                <View style={styles.connected}>
                  <AppLogo app={current.id} size={52} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{c.connectedTo.replace('{app}', authAppName(current, c.appTitle))}</Text>
                    <Text style={styles.muted}>{c.since.replace('{date}', formatDate(factors![0].createdAt, { day: 'numeric', month: 'long', year: 'numeric' }))}</Text>
                  </View>
                  <View style={styles.onPill}>
                    <View style={styles.onDot} />
                    <Text style={styles.onPillText}>{c.activeBadge}</Text>
                  </View>
                </View>
                <Text style={styles.body}>{c.appOn}</Text>
                <Button title={c.disable} variant="secondary" onPress={() => remove(factors![0].id)} loading={busy} style={{ alignSelf: 'flex-start' }} />
              </View>
            ) : step === 0 ? (
              <View style={{ gap: spacing.md }}>
                <View style={styles.connected}>
                  <View style={styles.phoneIcon}>
                    <Feather name="smartphone" size={22} color={colors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{c.appTitle}</Text>
                    {manager ? <Text style={styles.recommended}>{c.recommended}</Text> : null}
                  </View>
                </View>
                <Text style={styles.body}>{c.appOff}</Text>
                <View style={styles.logoStrip}>
                  {AUTH_APPS.filter((a) => a.logo).map((a) => (
                    <AppLogo key={a.id} app={a.id} size={34} />
                  ))}
                </View>
                <Button title={c.enable} icon="lock" onPress={() => setStep(1)} style={{ alignSelf: 'flex-start' }} />
              </View>
            ) : (
              <View style={{ gap: spacing.lg }}>
                <Progress step={step} label={c.stepOf.replace('{n}', String(step))} />

                {step === 1 ? (
                  <>
                    <View style={{ gap: 4 }}>
                      <Text style={styles.stepTitle}>{c.chooseTitle}</Text>
                      <Text style={styles.muted}>{c.chooseText}</Text>
                    </View>
                    <View style={styles.grid}>
                      {AUTH_APPS.map((a) => (
                        <Pressable
                          key={a.id}
                          onPress={() => chooseApp(a.id)}
                          disabled={busy}
                          style={({ hovered, pressed }: any) => [styles.tile, wide && styles.tileWide, (hovered || pressed) && styles.tileHover, busy && app === a.id && styles.tileHover]}
                        >
                          <AppLogo app={a.id} size={44} />
                          <Text style={styles.tileName} numberOfLines={2}>
                            {authAppName(a, c.otherApp)}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    <Pressable onPress={() => setStep(0)} style={styles.backLink}>
                      <Text style={styles.backLinkText}>{c.cancel}</Text>
                    </Pressable>
                  </>
                ) : null}

                {step === 2 && enroll && chosen ? (
                  <>
                    <View style={[styles.scan, wide && styles.scanWide]}>
                      <View style={styles.qrFrame}>
                        <TotpQr value={enroll.uri} size={wide ? 224 : 208} />
                      </View>
                      <View style={{ flex: 1, gap: spacing.md, alignSelf: 'stretch' }}>
                        <View style={styles.connected}>
                          <AppLogo app={chosen.id} size={40} />
                          <Text style={[styles.stepTitle, { flex: 1 }]}>{c.scanTitle}</Text>
                        </View>
                        <Text style={styles.body}>{authAppHowTo(chosen)}</Text>
                        {chosen.builtIn ? <Text style={styles.muted}>{c.builtIn}</Text> : null}
                        {chosen.ios || chosen.android ? (
                          <View style={styles.stores}>
                            <Text style={styles.muted}>{c.download}</Text>
                            {chosen.ios ? <StoreLink label="App Store" logo="appStore" href={chosen.ios} /> : null}
                            {chosen.android ? <StoreLink label="Google Play" logo="googlePlay" href={chosen.android} /> : null}
                          </View>
                        ) : null}
                        <View style={styles.keyBox}>
                          <Text style={styles.keyLabel}>{c.manualKey}</Text>
                          <View style={styles.keyRow}>
                            <Text selectable style={styles.key}>
                              {enroll.secret.replace(/(.{4})/g, '$1 ').trim()}
                            </Text>
                            {Platform.OS === 'web' ? (
                              <Pressable onPress={copySecret} style={styles.copyBtn} hitSlop={6}>
                                <Feather name={copied ? 'check' : 'copy'} size={14} color={colors.primary} />
                                <Text style={styles.copyText}>{copied ? c.copied : c.copy}</Text>
                              </Pressable>
                            ) : null}
                          </View>
                        </View>
                      </View>
                    </View>
                    <View style={styles.actions}>
                      <Button
                        title={c.next}
                        onPress={() => {
                          setCode('');
                          setError(null);
                          setStep(3);
                        }}
                      />
                      <Button title={c.back} variant="secondary" onPress={() => setStep(1)} />
                    </View>
                  </>
                ) : null}

                {step === 3 && chosen ? (
                  <>
                    <View style={[styles.connected, { alignItems: 'flex-start' }]}>
                      <AppLogo app={chosen.id} size={40} />
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={styles.stepTitle}>{c.codeTitle}</Text>
                        <Text style={styles.muted}>{c.codeText.replace('{app}', chosenName)}</Text>
                      </View>
                    </View>
                    <View style={{ maxWidth: 380 }}>
                      <CodeBoxes ref={codeRef} value={code} onChange={setCode} onComplete={activate} error={!!error} autoFocus label={c.codeLabel} />
                    </View>
                    <View style={styles.actions}>
                      <Button title={c.activate} icon="shield" onPress={() => activate()} loading={busy} />
                      <Button title={c.back} variant="secondary" onPress={() => setStep(2)} disabled={busy} />
                    </View>
                  </>
                ) : null}
              </View>
            )}
            {error ? (
              <View style={styles.errorBox}>
                <Feather name="alert-circle" size={15} color={colors.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}
            <View style={styles.trust}>
              <Feather name="lock" size={13} color={colors.textMuted} />
              <Text style={styles.trustText}>{c.standard}</Text>
            </View>
          </View>

          {(role === 'owner' || role === 'admin') && organization ? <ModuleLocksCard organizationId={organization.id} /> : null}

          {/* Checked actions */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{c.checkedTitle}</Text>
            <Text style={styles.body}>{c.checkedText}</Text>
            <View style={styles.groups}>
              {c.checkedGroups.map((group) => (
                <View key={group.title} style={[styles.group, { width: wide ? '48%' : '100%' }]}>
                  <Text style={styles.groupTitle}>{group.title}</Text>
                  {group.items.map((item) => (
                    <View key={item} style={styles.item}>
                      <View style={styles.itemIcon}>
                        <Feather name="shield" size={14} color={GREEN} />
                      </View>
                      <Text style={styles.itemText}>{item}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
            <View style={styles.trust}>
              <Feather name="info" size={13} color={colors.textMuted} />
              <Text style={styles.trustText}>{c.neverAsk}</Text>
            </View>
          </View>
        </Container>
      </ScrollView>
    </AppScreen>
  );
}

function SecurityLevel({ level, wide }: { level: 1 | 2 | 3; wide: boolean }) {
  const c = securityCopy();
  const max = level === 3;
  const tint = max ? GREEN : AMBER;
  return (
    <View style={[styles.level, { borderColor: max ? '#CFE0CB' : '#EED9B6', backgroundColor: max ? GREEN_SOFT : AMBER_SOFT }]}>
      <View style={[styles.levelHead, !wide && { alignItems: 'flex-start' }]}>
        <View style={[styles.shield, { backgroundColor: tint }]}>
          <Feather name="shield" size={26} color="#fff" />
          <Text style={styles.shieldNum}>{level}</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[styles.statusTitle, { color: tint }]}>{c.levelOf.replace('{n}', String(level))}</Text>
          <Text style={styles.statusText}>{max ? c.levelMax : c.levelNext}</Text>
        </View>
      </View>
      <View style={styles.meter}>
        {[1, 2, 3].map((i) => (
          <View key={i} style={[styles.meterBar, { backgroundColor: i <= level ? tint : 'rgba(0,0,0,0.08)' }]} />
        ))}
      </View>
      <View style={[styles.levelSteps, wide && { flexDirection: 'row' }]}>
        {c.levels.map((l, i) => {
          const done = i + 1 <= level;
          return (
            <View key={l.name} style={[styles.levelStep, wide && { flex: 1 }]}>
              <View style={[styles.layerDot, { backgroundColor: done ? tint : 'transparent', borderColor: done ? tint : '#C9A56F' }]}>
                {done ? <Feather name="check" size={10} color="#fff" /> : <Text style={styles.layerNum}>{i + 1}</Text>}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.layerText, !done && { color: AMBER }]}>
                  {i + 1}. {l.name}
                </Text>
                <Text style={styles.layerSub}>{l.text}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Progress({ step, label }: { step: number; label: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.stepOf}>{label}</Text>
      <View style={styles.progress}>
        {[1, 2, 3].map((i) => (
          <View key={i} style={[styles.progressBar, i <= step && { backgroundColor: colors.primary }]} />
        ))}
      </View>
    </View>
  );
}

function StoreLink({ label, logo, href }: { label: string; logo: 'appStore' | 'googlePlay'; href: string }) {
  return (
    <Pressable onPress={() => Linking.openURL(href)} style={styles.store}>
      <ServiceLogo name={logo} size={15} />
      <Text style={styles.storeText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  level: { padding: spacing.lg, borderRadius: radius.xl, borderWidth: 1, marginBottom: spacing.lg, gap: spacing.md },
  levelHead: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  shield: { width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  shieldNum: { position: 'absolute', color: '#fff', fontWeight: '800', fontSize: 12, top: 23 },
  meter: { flexDirection: 'row', gap: 6 },
  meterBar: { flex: 1, height: 8, borderRadius: 4 },
  levelSteps: { gap: spacing.md },
  levelStep: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  layerNum: { fontSize: 9, fontWeight: '700', color: AMBER },
  layerSub: { fontSize: 12, color: colors.textMuted, lineHeight: 17, marginTop: 2 },
  statusTitle: { fontSize: fontSize.lg, fontWeight: '800' },
  statusText: { fontSize: fontSize.sm, color: colors.text, lineHeight: 21 },
  layerDot: { marginTop: 1, width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  layerText: { fontSize: 13, color: colors.text, fontWeight: '600' },

  card: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, marginBottom: spacing.lg, gap: spacing.sm },
  cardTitle: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  body: { fontSize: fontSize.sm, color: colors.text, lineHeight: 21 },
  muted: { fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 20 },
  recommended: { fontSize: 12, color: colors.primary, fontWeight: '700', marginTop: 2 },
  connected: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  phoneIcon: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  onPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: GREEN_SOFT, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  onDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: GREEN },
  onPillText: { fontSize: 12, fontWeight: '700', color: GREEN },
  logoStrip: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },

  stepOf: { fontSize: 12, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.6 },
  progress: { flexDirection: 'row', gap: 6 },
  progressBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  stepTitle: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { width: '48%', flexGrow: 1, minHeight: 104, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: colors.surface },
  tileWide: { width: '31%' },
  tileHover: { borderColor: colors.primary, backgroundColor: '#FBF6F1' },
  tileName: { fontSize: 13, fontWeight: '600', color: colors.text, textAlign: 'center' },
  backLink: { alignSelf: 'flex-start', paddingVertical: 4 },
  backLinkText: { color: colors.textMuted, fontWeight: '600', fontSize: fontSize.sm },

  scan: { gap: spacing.lg, alignItems: 'center' },
  scanWide: { flexDirection: 'row', alignItems: 'flex-start' },
  qrFrame: { padding: 14, backgroundColor: '#fff', borderRadius: 22, borderWidth: 1, borderColor: colors.border, shadowColor: '#231A12', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } },
  stores: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  store: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6 },
  storeText: { fontSize: 12, fontWeight: '600', color: colors.text },
  keyBox: { backgroundColor: '#F6F4EF', borderRadius: radius.md, padding: spacing.md, gap: 6 },
  keyLabel: { fontSize: 12, color: colors.textMuted },
  keyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  key: { flex: 1, minWidth: 200, fontFamily: Platform.select({ web: 'ui-monospace, SFMono-Regular, Menlo, monospace', default: 'monospace' }), fontSize: 14, color: colors.text, letterSpacing: 1 },
  copyBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  copyText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  actions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  groups: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.md, marginTop: spacing.xs },
  group: { gap: 10 },
  groupTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', color: colors.textMuted },

  errorBox: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: '#FBEDEB', borderRadius: radius.md, padding: spacing.sm, marginTop: spacing.sm },
  errorText: { flex: 1, color: colors.danger, fontSize: fontSize.sm },
  trust: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md, marginTop: spacing.md },
  trustText: { flex: 1, fontSize: 12, color: colors.textMuted, lineHeight: 18 },
  item: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  itemIcon: { width: 28, height: 28, borderRadius: 8, backgroundColor: GREEN_SOFT, alignItems: 'center', justifyContent: 'center' },
  itemText: { flex: 1, fontSize: fontSize.sm, color: colors.text, lineHeight: 20 },
});
