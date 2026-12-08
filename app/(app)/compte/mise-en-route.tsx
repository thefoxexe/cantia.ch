import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useAuth } from '../../../lib/auth-context';
import { AppScreen, Button, Card, Container, Field, PageHeader } from '../../../components/ui';
import { showSavedCheckmark } from '../../../components/SaveConfirmation';
import { useTranslation } from '../../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import { openCheckoutUrl } from '../../../lib/openUrl';
import {
  getSetupQuote,
  joinSetupWaitlist,
  listSetupFiles,
  listSetupOrders,
  removeSetupFile,
  saveSetupIntake,
  setupFileUrl,
  startSetupCheckout,
  uploadSetupFile,
  type SetupFile,
  type SetupFileKind,
  type SetupOffer,
  type SetupOrder,
  type SetupQuote,
} from '../../../lib/api/setupOrders';

// Compte › Mise en route (docs/mise-en-route.md): Cantia sets the account up
// and imports the data for the customer. Bought here (one-time Stripe
// payment), then the customer fills a short form and drops its files.
// Owners and admins only, like the payment itself.

const ACTIVE: SetupOrder['status'][] = ['paid', 'info_received', 'in_progress', 'review'];
const STEPS: SetupOrder['status'][] = ['paid', 'info_received', 'in_progress', 'review', 'delivered'];
const FILE_KINDS: Record<SetupOffer, SetupFileKind[]> = {
  demarrage: ['clients', 'documents', 'autre'],
  cle_en_main: ['clients', 'fournisseurs', 'catalogue', 'documents', 'autre'],
};
const INTAKE_FIELDS: Record<SetupOffer, string[]> = {
  demarrage: ['contact', 'software', 'notes'],
  cle_en_main: ['contact', 'software', 'team', 'openDocs', 'notes'],
};

function chf(n: number) {
  return `CHF ${Number.isInteger(n) ? n : n.toFixed(2)}`;
}

export default function MiseEnRouteScreen() {
  const { t } = useTranslation();
  const { organization, role, user } = useAuth();
  const params = useLocalSearchParams<Record<string, string>>();
  const justPaid = 'setup-paid' in params;
  const manager = role === 'owner' || role === 'admin';

  const [quote, setQuote] = useState<SetupQuote | null>(null);
  const [orders, setOrders] = useState<SetupOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<SetupOffer | null>(null);
  const [waitlisted, setWaitlisted] = useState<SetupOffer | null>(null);

  const load = useCallback(async () => {
    if (!organization?.id) return;
    const [q, o] = await Promise.all([getSetupQuote(), listSetupOrders(organization.id)]);
    if (q.error) setError(q.error);
    setQuote(q.data);
    setOrders(o);
    return o;
  }, [organization?.id]);

  useEffect(() => {
    if (!manager) return;
    let stop = false;
    (async () => {
      const o = await load();
      // Back from Stripe: the webhook may need a few seconds.
      for (let i = 0; justPaid && !stop && i < 8 && !(o ?? []).some((x) => ACTIVE.includes(x.status)); i++) {
        await new Promise((r) => setTimeout(r, 2500));
        const next = await load();
        if ((next ?? []).some((x) => ACTIVE.includes(x.status))) break;
      }
    })();
    return () => {
      stop = true;
    };
  }, [load, manager, justPaid]);

  async function buy(offer: SetupOffer) {
    setBusy(offer);
    setError(null);
    const { url, error: e, full } = await startSetupCheckout(offer);
    setBusy(null);
    if (full) {
      await load();
      return;
    }
    if (e || !url) {
      setError(e ?? t('miseEnRoute.genericError'));
      return;
    }
    await openCheckoutUrl(url);
    load();
  }

  async function waitlist(offer: SetupOffer) {
    setBusy(offer);
    const { error: e } = await joinSetupWaitlist(offer, user?.email ?? '');
    setBusy(null);
    if (e) setError(e);
    else setWaitlisted(offer);
  }

  const active = orders?.find((o) => ACTIVE.includes(o.status)) ?? null;
  const past = (orders ?? []).filter((o) => !ACTIVE.includes(o.status));

  return (
    <AppScreen>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl * 2 }}>
        <Container>
          <PageHeader title={t('miseEnRoute.title')} backTo="/(app)/compte" />
          {!manager ? (
            <Text style={styles.intro}>{t('miseEnRoute.managerOnly')}</Text>
          ) : orders === null ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
          ) : (
            <>
              {justPaid && !active ? <Text style={styles.notice}>{t('miseEnRoute.waitingPayment')}</Text> : null}
              {error ? <Text style={[styles.notice, { color: colors.danger }]}>{error}</Text> : null}
              {active && user ? (
                <OrderPanel order={active} userId={user.id} onChanged={load} />
              ) : (
                <>
                  <Text style={styles.intro}>{t('miseEnRoute.intro')}</Text>
                  <View style={styles.offers}>
                    {(['demarrage', 'cle_en_main'] as SetupOffer[]).map((offer) => {
                      const q = quote?.offers.find((x) => x.offer === offer);
                      return (
                        <Card key={offer} style={styles.offer}>
                          <Text style={styles.offerName}>{t(`miseEnRoute.offers.${offer}.name`)}</Text>
                          <View style={styles.priceRow}>
                            <Text style={styles.price}>{q ? chf(q.amount) : '…'}</Text>
                            {q && q.amount < q.standard ? <Text style={styles.oldPrice}>{chf(q.standard)}</Text> : null}
                          </View>
                          <Text style={styles.priceNote}>
                            {q?.reason === 'annual'
                              ? t('miseEnRoute.annualPrice')
                              : q?.reason === 'launch'
                                ? t('miseEnRoute.launchPrice')
                                : offer === 'demarrage'
                                  ? t('miseEnRoute.annualHint')
                                  : t('miseEnRoute.oneTime')}
                          </Text>
                          {(t(`miseEnRoute.offers.${offer}.lines`, { returnObjects: true }) as unknown as string[]).map((line) => (
                            <View key={line} style={styles.line}>
                              <Feather name="check" size={15} color={colors.primary} style={{ marginTop: 2 }} />
                              <Text style={styles.lineText}>{line}</Text>
                            </View>
                          ))}
                          <View style={{ marginTop: spacing.md }}>
                            {q?.full ? (
                              <>
                                <Text style={styles.full}>{t('miseEnRoute.full')}</Text>
                                {waitlisted === offer ? (
                                  <Text style={styles.priceNote}>{t('miseEnRoute.waitlisted')}</Text>
                                ) : (
                                  <Button variant="secondary" title={t('miseEnRoute.notifyMe')} loading={busy === offer} onPress={() => waitlist(offer)} />
                                )}
                              </>
                            ) : (
                              <Button title={t('miseEnRoute.choose')} icon="arrow-right" loading={busy === offer} disabled={!q || !!busy} onPress={() => buy(offer)} />
                            )}
                          </View>
                        </Card>
                      );
                    })}
                  </View>
                  <Text style={styles.small}>{t('miseEnRoute.excluded')}</Text>
                  <Text style={styles.small}>{t('miseEnRoute.refund')}</Text>
                  <Text style={styles.small}>{t('miseEnRoute.selfService')}</Text>
                </>
              )}

              {past.length ? (
                <>
                  <Text style={styles.sectionTitle}>{t('miseEnRoute.history')}</Text>
                  <Card style={{ padding: 0 }}>
                    {past.map((o, i) => (
                      <View key={o.id} style={[styles.historyRow, i > 0 && styles.rowBorder]}>
                        <Text style={styles.lineText}>{t(`miseEnRoute.offers.${o.offer}.name`)}</Text>
                        <Text style={styles.priceNote}>
                          {t(`miseEnRoute.status.${o.status}`)} · {new Date(o.delivered_at ?? o.created_at).toLocaleDateString('fr-CH')}
                        </Text>
                      </View>
                    ))}
                  </Card>
                </>
              ) : null}
            </>
          )}
        </Container>
      </ScrollView>
    </AppScreen>
  );
}

function OrderPanel({ order, userId, onChanged }: { order: SetupOrder; userId: string; onChanged: () => void }) {
  const { t } = useTranslation();
  const editable = order.status === 'paid' || order.status === 'info_received';
  const [intake, setIntake] = useState<Record<string, string>>(order.intake ?? {});
  const [files, setFiles] = useState<SetupFile[]>([]);
  const [saving, setSaving] = useState<'draft' | 'send' | null>(null);
  const [uploading, setUploading] = useState<SetupFileKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFiles = useCallback(() => listSetupFiles(order.id).then(setFiles), [order.id]);
  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  async function save(send: boolean) {
    setSaving(send ? 'send' : 'draft');
    setError(null);
    const e = await saveSetupIntake(order.id, intake, send);
    setSaving(null);
    if (e) setError(e);
    else {
      showSavedCheckmark();
      if (send) onChanged();
    }
  }

  async function pick(kind: SetupFileKind) {
    const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: true });
    if (picked.canceled || !picked.assets?.length) return;
    setUploading(kind);
    setError(null);
    for (const asset of picked.assets) {
      if ((asset.size ?? 0) > 50 * 1024 * 1024) {
        setError(t('miseEnRoute.tooBig', { name: asset.name }));
        continue;
      }
      const e = await uploadSetupFile(order, kind, asset, userId);
      if (e) setError(e);
    }
    setUploading(null);
    loadFiles();
  }

  async function open(file: SetupFile) {
    const url = await setupFileUrl(file.path);
    if (url) Linking.openURL(url).catch(() => {});
  }

  const stepIndex = STEPS.indexOf(order.status);

  return (
    <>
      <Card style={{ marginBottom: spacing.lg }}>
        <Text style={styles.offerName}>{t(`miseEnRoute.offers.${order.offer}.name`)}</Text>
        <View style={styles.steps}>
          {STEPS.map((s, i) => (
            <View key={s} style={styles.step}>
              <View style={[styles.stepDot, i <= stepIndex && styles.stepDotOn]}>
                {i < stepIndex ? <Feather name="check" size={11} color="#fff" /> : null}
              </View>
              <Text style={[styles.stepText, i === stepIndex && { color: colors.text, fontWeight: '700' }]}>{t(`miseEnRoute.status.${s}`)}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.lineText}>{t(`miseEnRoute.statusHelp.${order.status}`, { days: order.offer === 'demarrage' ? 3 : 10 })}</Text>
      </Card>

      {editable ? (
        <>
          <Text style={styles.sectionTitle}>{t('miseEnRoute.formTitle')}</Text>
          <Text style={styles.sectionHint}>{t('miseEnRoute.formHint')}</Text>
          <Card>
            {INTAKE_FIELDS[order.offer].map((key) => (
              <Field
                key={key}
                label={t(`miseEnRoute.fields.${key}.label`)}
                placeholder={t(`miseEnRoute.fields.${key}.placeholder`)}
                value={intake[key] ?? ''}
                onChangeText={(v) => setIntake((prev) => ({ ...prev, [key]: v.slice(0, 4000) }))}
                multiline={key !== 'contact'}
                style={key !== 'contact' ? { minHeight: 90, textAlignVertical: 'top' } : undefined}
              />
            ))}
          </Card>

          <Text style={styles.sectionTitle}>{t('miseEnRoute.filesTitle')}</Text>
          <Text style={styles.sectionHint}>{t('miseEnRoute.filesHint')}</Text>
          <Card style={{ padding: 0 }}>
            {FILE_KINDS[order.offer].map((kind, i) => (
              <View key={kind} style={[styles.fileBlock, i > 0 && styles.rowBorder]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lineText}>{t(`miseEnRoute.files.${kind}.label`)}</Text>
                    <Text style={styles.priceNote}>{t(`miseEnRoute.files.${kind}.hint`)}</Text>
                  </View>
                  <Pressable onPress={() => pick(kind)} disabled={!!uploading} style={styles.addFile} accessibilityRole="button">
                    {uploading === kind ? <ActivityIndicator size="small" color={colors.primary} /> : <Feather name="upload" size={15} color={colors.primary} />}
                    <Text style={styles.addFileText}>{t('miseEnRoute.addFile')}</Text>
                  </Pressable>
                </View>
                {files
                  .filter((f) => f.kind === kind)
                  .map((f) => (
                    <View key={f.id} style={styles.fileRow}>
                      <Feather name="file" size={14} color={colors.textMuted} />
                      <Pressable onPress={() => open(f)} style={{ flex: 1 }}>
                        <Text style={styles.fileName} numberOfLines={1}>
                          {f.name}
                        </Text>
                      </Pressable>
                      <Pressable onPress={() => removeSetupFile(f).then(loadFiles)} accessibilityLabel={t('miseEnRoute.removeFile')} hitSlop={8}>
                        <Feather name="x" size={16} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  ))}
              </View>
            ))}
          </Card>

          {error ? <Text style={[styles.notice, { color: colors.danger }]}>{error}</Text> : null}
          <View style={styles.actions}>
            <Button variant="secondary" title={t('miseEnRoute.saveDraft')} loading={saving === 'draft'} disabled={!!saving} onPress={() => save(false)} />
            <Button
              title={order.status === 'paid' ? t('miseEnRoute.send') : t('miseEnRoute.update')}
              icon="send"
              loading={saving === 'send'}
              disabled={!!saving}
              onPress={() => save(true)}
            />
          </View>
          <Text style={styles.small}>{t('miseEnRoute.noPasswords')}</Text>
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: fontSize.sm, color: colors.textMuted, marginBottom: spacing.lg, lineHeight: 20 },
  notice: { fontSize: fontSize.sm, color: colors.text, marginBottom: spacing.md, lineHeight: 20 },
  offers: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  offer: { flexGrow: 1, flexBasis: 280, minWidth: 260 },
  offerName: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginTop: spacing.sm },
  price: { fontSize: 26, fontWeight: '700', color: colors.text },
  oldPrice: { fontSize: fontSize.md, color: colors.textMuted, textDecorationLine: 'line-through' },
  priceNote: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2, marginBottom: spacing.sm, lineHeight: 17 },
  line: { flexDirection: 'row', gap: spacing.sm, marginTop: 6 },
  lineText: { flex: 1, fontSize: fontSize.sm, color: colors.text, lineHeight: 20 },
  full: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  small: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: spacing.md, lineHeight: 18 },
  sectionTitle: { fontSize: fontSize.md, fontWeight: '700', color: colors.text, marginTop: spacing.lg, marginBottom: 4 },
  sectionHint: { fontSize: fontSize.sm, color: colors.textMuted, marginBottom: spacing.md, lineHeight: 20 },
  historyRow: { paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  steps: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginVertical: spacing.md },
  step: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepDot: { width: 18, height: 18, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  stepDotOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  stepText: { fontSize: fontSize.xs, color: colors.textMuted },
  fileBlock: { paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  addFile: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  addFileText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.primary },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  fileName: { fontSize: fontSize.sm, color: colors.text, textDecorationLine: 'underline' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.lg },
});
