import { ServiceLogo } from '../../../components/brand/ServiceLogo';
import { useCallback, useMemo, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../../../lib/auth-context';
import { supabase } from '../../../lib/supabase';
import { openBillingPortal, resumeSubscription, startCheckout } from '../../../lib/api/billing';
import { CANCELLATION_REASONS, saveCancellationReason, type CancellationReason } from '../../../lib/api/cancellation';
import { openCheckoutUrl } from '../../../lib/openUrl';
import { Button, Container, PageHeader, AppScreen } from '../../../components/ui';
import { formatDate, useTranslation } from '../../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import type { Plan } from '../../../lib/types';

function gb(mb: number) {
  return (mb / 1024).toFixed(mb < 1024 ? 1 : 0);
}

export default function FacturationScreen() {
  const { t } = useTranslation();
  const { organization, role, refreshOrganization, user } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showChoice, setShowChoice] = useState(false);
  // Asked once, just before Stripe's cancellation flow: why they leave.
  const [showCancelReason, setShowCancelReason] = useState(false);
  const [cancelReason, setCancelReason] = useState<CancellationReason | null>(null);
  const [cancelComment, setCancelComment] = useState('');
  const isAdmin = role === 'owner' || role === 'admin';
  // On a computer: the plan on the left, what you can do on the right.
  const wide = useWindowDimensions().width >= 900;
  const hasActiveSubscription = !!organization?.stripe_subscription_id;
  // A cancellation already scheduled in Stripe: say so and offer to undo it
  // rather than letting the customer go through the cancel flow again.
  const cancelAt = organization?.subscription_cancel_at ?? null;
  const cancelScheduled = hasActiveSubscription && !!cancelAt && new Date(cancelAt).getTime() > Date.now();
  const [resumed, setResumed] = useState(false);

  const load = useCallback(async () => {
    if (!organization) return;
    const [{ data: all }, { data: current }] = await Promise.all([
      supabase.from('plans').select('*').order('price_chf_monthly', { ascending: true }),
      supabase.from('plans').select('*').eq('id', organization.plan_id).maybeSingle(),
    ]);
    setPlans(all ?? []);
    setPlan(current ?? null);
  }, [organization]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // "Sur devis" plan is never self-serve: no Stripe checkout for it, contact
  // Cantia by e-mail instead. Kept out of paidPlans so it never enters the
  // checkout/upgrade progression below. "decouverte" is the auto-assigned
  // trial, never a checkout target either.
  const paidPlans = useMemo(() => plans.filter((p) => p.id !== 'free' && p.id !== 'decouverte' && !p.is_contact_only), [plans]);
  const isTrialing = organization?.plan_id === 'decouverte';
  const trialDaysLeft = organization?.trial_ends_at
    ? Math.max(0, Math.ceil((new Date(organization.trial_ends_at).getTime() - Date.now()) / 86400000))
    : null;
  const contactPlan = useMemo(() => plans.find((p) => p.is_contact_only), [plans]);
  const currentIndex = paidPlans.findIndex((p) => p.id === organization?.plan_id);
  const nextPlan = hasActiveSubscription && currentIndex >= 0 ? paidPlans[currentIndex + 1] : undefined;
  const isMaxPlan = hasActiveSubscription && currentIndex >= 0 && currentIndex === paidPlans.length - 1;

  const status = isTrialing
    ? { label: t('facturationSettings.statusTrial'), fg: colors.accent, bg: colors.accentSoft }
    : cancelScheduled
      ? { label: t('facturationSettings.statusCanceling'), fg: colors.warning, bg: colors.warningSoft }
      : hasActiveSubscription
        ? { label: t('facturationSettings.statusActive'), fg: colors.success, bg: colors.successSoft }
        : { label: t('facturationSettings.statusNone'), fg: colors.textMuted, bg: colors.surfaceAlt };

  function contactForCustomPlan() {
    Linking.openURL('mailto:info@cantia.ch?subject=Plan sur mesure Cantia').catch(() => {});
  }

  async function goToCheckout(planId: string) {
    if (!organization || busy) return;
    setError(null);
    setBusy(true);
    const { url, error: err } = await startCheckout(planId);
    if (err || !url) {
      setBusy(false);
      setError(err ?? t('facturationSettings.checkoutFailed'));
      return;
    }
    await openCheckoutUrl(url);
    await refreshOrganization();
    await load();
    setBusy(false);
  }

  async function goToPortal(flow?: 'cancel') {
    if (!organization || busy) return;
    setError(null);
    setBusy(true);
    const { url, error: err } = await openBillingPortal(flow);
    if (err || !url) {
      setBusy(false);
      setError(err ?? t('facturationSettings.portalFailed'));
      return;
    }
    await openCheckoutUrl(url);
    await refreshOrganization();
    await load();
    setBusy(false);
  }

  async function undoCancellation() {
    if (!organization || busy) return;
    setError(null);
    setBusy(true);
    const { error: err } = await resumeSubscription();
    if (err) setError(err || t('facturationSettings.resumeFailed'));
    else setResumed(true);
    await refreshOrganization();
    setBusy(false);
  }

  function chooseFromModal(planId: string) {
    setShowChoice(false);
    goToCheckout(planId);
  }

  function pickManageAction(flow?: 'cancel') {
    if (flow === 'cancel') {
      setCancelReason(null);
      setCancelComment('');
      setShowCancelReason(true);
      return;
    }
    goToPortal(flow);
  }

  async function continueToCancel() {
    if (!cancelReason) return;
    setShowCancelReason(false);
    if (organization && user) await saveCancellationReason(organization.id, user.id, cancelReason, cancelComment);
    goToPortal('cancel');
  }

  return (
    <AppScreen>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl * 3 }}>
        <Container>
          <PageHeader title={t('facturationSettings.title')} backTo="/(app)/compte/entreprise" />

          <View style={wide ? styles.columns : null}>
          <View style={wide ? { flex: 1.2, minWidth: 0 } : null}>
          {/* The plan at a glance: name, price, status, what it includes. */}
          <View style={styles.hero}>
            <View style={styles.heroTop}>
              <Text style={styles.overline}>{t('facturationSettings.yourPlan').toUpperCase()}</Text>
              <View style={[styles.pill, { backgroundColor: status.bg }]}>
                <View style={[styles.pillDot, { backgroundColor: status.fg }]} />
                <Text style={[styles.pillText, { color: status.fg }]}>{status.label}</Text>
              </View>
            </View>
            <Text style={styles.heroName}>{plan?.name ?? '—'}</Text>
            {plan ? (
              plan.is_contact_only ? (
                <Text style={styles.heroPrice}>{t('facturationSettings.onQuote')}</Text>
              ) : (
                <Text style={styles.heroPrice}>
                  CHF {plan.price_chf_monthly}
                  <Text style={styles.heroPer}> {t('facturationSettings.perMonthShort')}</Text>
                </Text>
              )
            ) : null}
            {plan ? (
              <View style={styles.stats}>
                <View style={styles.stat}>
                  <Feather name="hard-drive" size={16} color={colors.primary} />
                  <View style={{ flexShrink: 1 }}>
                    <Text style={styles.statLabel}>{t('facturationSettings.storageLabel')}</Text>
                    <Text style={styles.statValue}>{t('facturationSettings.storageValue', { storage: gb(plan.storage_quota_mb) })}</Text>
                  </View>
                </View>
                <View style={styles.stat}>
                  <Feather name="users" size={16} color={colors.primary} />
                  <View style={{ flexShrink: 1 }}>
                    <Text style={styles.statLabel}>{t('facturationSettings.membersLabel')}</Text>
                    <Text style={styles.statValue}>{t('facturationSettings.membersValue', { count: plan.max_members })}</Text>
                  </View>
                </View>
              </View>
            ) : null}
          </View>

          {isTrialing ? (
            <View style={styles.trialBanner}>
              <Feather name="clock" size={16} color={colors.accent} />
              <Text style={styles.trialBannerText}>{t('facturationSettings.trialBanner', { count: trialDaysLeft ?? 0 })}</Text>
            </View>
          ) : cancelScheduled ? (
            <View style={styles.cancelBanner}>
              <Feather name="alert-circle" size={16} color={colors.warning} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.cancelBannerTitle}>
                  {t('facturationSettings.cancelScheduledTitle', { date: formatDate(cancelAt as string, { day: 'numeric', month: 'long', year: 'numeric' }) })}
                </Text>
                <Text style={styles.bannerText}>{t('facturationSettings.cancelScheduledText')}</Text>
              </View>
            </View>
          ) : !hasActiveSubscription ? (
            <Text style={styles.hint}>{t('facturationSettings.upgradeHint')}</Text>
          ) : null}

          {resumed && !cancelScheduled ? (
            <View style={styles.banner}>
              <Feather name="check-circle" size={16} color={colors.success} />
              <Text style={styles.bannerText}>{t('facturationSettings.resumeDone')}</Text>
            </View>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          </View>
          {isAdmin ? (
            <View style={[{ gap: spacing.md, marginTop: spacing.lg }, wide && { flex: 1, minWidth: 0, marginTop: 0 }]}>
              {!hasActiveSubscription ? (
                <Button title={t('facturationSettings.goToPaidPlan')} icon="arrow-up-circle" onPress={() => setShowChoice(true)} loading={busy} />
              ) : null}
              {cancelScheduled ? (
                <Button title={t('facturationSettings.resumeSubscription')} icon="rotate-ccw" onPress={undoCancellation} loading={busy} />
              ) : null}

              {/* The next plan up, as an offer rather than a bare button. */}
              {nextPlan && !cancelScheduled ? (
                <Pressable
                  onPress={() => goToCheckout(nextPlan.id)}
                  disabled={busy}
                  style={({ pressed }) => [styles.upgrade, pressed && { opacity: 0.9 }]}
                  accessibilityRole="button"
                >
                  <View style={styles.upgradeIcon}>
                    <Feather name="arrow-up" size={18} color="#fff" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.upgradeTitle}>{t('facturationSettings.upgradeTitle', { name: nextPlan.name })}</Text>
                    <Text style={styles.upgradeMeta}>
                      {t('facturationSettings.upgradeMeta', { price: nextPlan.price_chf_monthly, storage: gb(nextPlan.storage_quota_mb), count: nextPlan.max_members })}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={20} color="#fff" />
                </Pressable>
              ) : null}

              {hasActiveSubscription || (isMaxPlan && contactPlan) ? (
                <View>
                  <Text style={styles.sectionLabel}>{t('facturationSettings.manageSection').toUpperCase()}</Text>
                  <View style={styles.list}>
                    {hasActiveSubscription ? (
                      <Pressable style={styles.row} onPress={() => pickManageAction()} disabled={busy}>
                        <Feather name="credit-card" size={18} color={colors.text} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.rowTitle}>{t('facturationSettings.paymentRow')}</Text>
                          <Text style={styles.rowHint}>{t('facturationSettings.manageSubscriptionOptionHint')}</Text>
                        </View>
                        <Feather name="chevron-right" size={18} color={colors.textMuted} />
                      </Pressable>
                    ) : null}
                    {isMaxPlan && contactPlan ? (
                      <Pressable style={[styles.row, styles.rowBorder]} onPress={contactForCustomPlan}>
                        <Feather name="mail" size={18} color={colors.text} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.rowTitle}>{t('facturationSettings.contactCustomPlan')}</Text>
                          <Text style={styles.rowHint}>{t('facturationSettings.contactPlanHint')}</Text>
                        </View>
                        <Feather name="chevron-right" size={18} color={colors.textMuted} />
                      </Pressable>
                    ) : null}
                    {hasActiveSubscription && !cancelScheduled ? (
                      <Pressable style={[styles.row, styles.rowBorder]} onPress={() => pickManageAction('cancel')} disabled={busy}>
                        <Feather name="x-circle" size={18} color={colors.danger} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.rowTitle, { color: colors.danger }]}>{t('facturationSettings.cancelSubscription')}</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                            <ServiceLogo name="stripe" size={12} />
                            <Text style={styles.rowHint}>{t('facturationSettings.cancelSubscriptionHint')}</Text>
                          </View>
                        </View>
                        <Feather name="chevron-right" size={18} color={colors.textMuted} />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}
          </View>
        </Container>
      </ScrollView>

      {/* Free -> paid: pick which paid plan before ever touching Stripe,
          instead of always sending everyone to the cheapest one. */}
      <Modal visible={showChoice} animationType="slide" transparent onRequestClose={() => setShowChoice(false)}>
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{t('facturationSettings.choosePlanTitle')}</Text>
              <Pressable onPress={() => setShowChoice(false)} hitSlop={10}>
                <Feather name="x" size={22} color={colors.text} />
              </Pressable>
            </View>
            {paidPlans.map((p) => (
              <Pressable key={p.id} style={styles.planOption} onPress={() => chooseFromModal(p.id)}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.planOptionName}>{p.name}</Text>
                  <Text style={styles.planOptionMeta}>
                    {t('facturationSettings.planOptionStorageMembers', {
                      storage: (p.storage_quota_mb / 1024).toFixed(p.storage_quota_mb < 1024 ? 1 : 0),
                      count: p.max_members,
                    })}
                  </Text>
                </View>
                <Text style={styles.planOptionPrice}>{t('facturationSettings.pricePerMonth', { price: p.price_chf_monthly })}</Text>
                <Feather name="chevron-right" size={18} color={colors.textMuted} />
              </Pressable>
            ))}
            {contactPlan ? (
              <Pressable
                style={styles.planOption}
                onPress={() => {
                  setShowChoice(false);
                  contactForCustomPlan();
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.planOptionName}>{contactPlan.name}</Text>
                  <Text style={styles.planOptionMeta}>{t('facturationSettings.contactPlanHint')}</Text>
                </View>
                <Text style={styles.planOptionPrice}>{t('facturationSettings.contactUs')}</Text>
                <Feather name="mail" size={18} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Why they cancel: optional, never blocks the way to Stripe. */}
      <Modal visible={showCancelReason} animationType="slide" transparent onRequestClose={() => setShowCancelReason(false)}>
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{t('facturationSettings.cancelReasonTitle')}</Text>
              <Pressable onPress={() => setShowCancelReason(false)} hitSlop={10}>
                <Feather name="x" size={22} color={colors.text} />
              </Pressable>
            </View>
            <Text style={styles.planOptionMeta}>{t('facturationSettings.cancelReasonText')}</Text>
            <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ gap: spacing.xs }}>
              {CANCELLATION_REASONS.map((r) => (
                <Pressable key={r} style={[styles.reasonRow, cancelReason === r && styles.reasonRowOn]} onPress={() => setCancelReason(r)} accessibilityRole="radio" aria-checked={cancelReason === r}>
                  <Feather name={cancelReason === r ? 'check-circle' : 'circle'} size={18} color={cancelReason === r ? colors.primary : colors.textMuted} />
                  <Text style={styles.reasonText}>{t(`facturationSettings.cancelReasons.${r}` as any)}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <TextInput
              value={cancelComment}
              onChangeText={setCancelComment}
              placeholder={t('facturationSettings.cancelReasonCommentPlaceholder')}
              placeholderTextColor={colors.textMuted}
              multiline
              maxLength={2000}
              style={styles.reasonInput}
            />
            <Button title={t('facturationSettings.cancelReasonContinue')} variant="secondary" onPress={continueToCancel} disabled={!cancelReason} />
            <Button title={t('facturationSettings.cancelReasonBack')} onPress={() => setShowCancelReason(false)} />
          </View>
        </View>
      </Modal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xl },
  hero: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
  overline: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, color: colors.textMuted },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillDot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontSize: 12, fontWeight: '700' },
  heroName: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: colors.text, marginTop: spacing.xs },
  heroPrice: { fontSize: 20, fontWeight: '700', color: colors.primary },
  heroPer: { fontSize: fontSize.sm, fontWeight: '500', color: colors.textMuted },
  stats: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surfaceAlt, borderRadius: radius.lg, padding: spacing.md },
  statLabel: { fontSize: 12, color: colors.textMuted },
  statValue: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  upgrade: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.primary, borderRadius: radius.xl, padding: spacing.lg },
  upgradeIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  upgradeTitle: { fontSize: fontSize.md, fontWeight: '700', color: '#fff' },
  upgradeMeta: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  sectionLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, color: colors.textMuted, marginBottom: spacing.sm, marginTop: spacing.sm },
  list: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  rowTitle: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  rowHint: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  cancelBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  cancelBannerTitle: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  bannerText: {
    flex: 1,
    fontSize: fontSize.xs,
    color: colors.text,
    lineHeight: 17,
  },
  trialBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  trialBannerText: {
    flex: 1,
    fontSize: fontSize.xs,
    color: colors.text,
    lineHeight: 17,
  },
  hint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: spacing.lg,
  },
  error: {
    fontSize: fontSize.xs,
    color: colors.danger,
    marginTop: spacing.md,
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  sheetTitle: {
    fontSize: fontSize.lg,
    fontWeight: '800',
    color: colors.text,
  },
  reasonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  reasonRowOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  reasonText: { flex: 1, fontSize: fontSize.sm, color: colors.text },
  reasonInput: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, minHeight: 72, fontSize: fontSize.sm, color: colors.text, textAlignVertical: 'top' },
  planOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  planOptionName: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  planOptionMeta: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
  },
  planOptionPrice: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.primary,
  },
});
