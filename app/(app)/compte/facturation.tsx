import { ServiceLogo } from '../../../components/brand/ServiceLogo';
import { useCallback, useMemo, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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

export default function FacturationScreen() {
  const { t } = useTranslation();
  const { organization, role, refreshOrganization, user } = useAuth();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showChoice, setShowChoice] = useState(false);
  const [showManage, setShowManage] = useState(false);
  // Asked once, just before Stripe's cancellation flow: why they leave.
  const [showCancelReason, setShowCancelReason] = useState(false);
  const [cancelReason, setCancelReason] = useState<CancellationReason | null>(null);
  const [cancelComment, setCancelComment] = useState('');
  const isAdmin = role === 'owner' || role === 'admin';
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
    setShowManage(false);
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

          <View style={styles.planRow}>
            <Text style={styles.planName}>{plan?.name ?? '—'}</Text>
            <Text style={styles.planPrice}>
              {plan ? (plan.is_contact_only ? t('facturationSettings.onQuote') : t('facturationSettings.pricePerMonth', { price: plan.price_chf_monthly })) : ''}
            </Text>
          </View>
          {plan ? (
            <Text style={styles.meta}>
              {t('facturationSettings.storageAndMembers', {
                storage: (plan.storage_quota_mb / 1024).toFixed(plan.storage_quota_mb < 1024 ? 1 : 0),
                count: plan.max_members,
              })}
            </Text>
          ) : null}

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
          ) : hasActiveSubscription ? (
            <View style={styles.banner}>
              <Feather name="check-circle" size={16} color={colors.success} />
              <Text style={styles.bannerText}>
                {t('facturationSettings.subscriptionPrefix', {
                  status: organization?.subscription_status === 'active' ? t('facturationSettings.subscriptionActive') : organization?.subscription_status,
                })}
                {isMaxPlan
                  ? contactPlan
                    ? t('facturationSettings.maxPlanWithContact')
                    : t('facturationSettings.maxPlanNoContact')
                  : t('facturationSettings.manageHint')}
              </Text>
            </View>
          ) : (
            <Text style={styles.hint}>{t('facturationSettings.upgradeHint')}</Text>
          )}

          {resumed && !cancelScheduled ? (
            <View style={styles.banner}>
              <Feather name="check-circle" size={16} color={colors.success} />
              <Text style={styles.bannerText}>{t('facturationSettings.resumeDone')}</Text>
            </View>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          {isAdmin ? (
            <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
              {!hasActiveSubscription ? (
                <Button
                  title={t('facturationSettings.goToPaidPlan')}
                  icon="arrow-up-circle"
                  onPress={() => setShowChoice(true)}
                  loading={busy}
                />
              ) : null}
              {cancelScheduled ? (
                <Button title={t('facturationSettings.resumeSubscription')} icon="rotate-ccw" onPress={undoCancellation} loading={busy} />
              ) : null}
              {nextPlan && !cancelScheduled ? (
                <Button
                  title={t('facturationSettings.upgradeToPlan', { name: nextPlan.name, price: nextPlan.price_chf_monthly })}
                  icon="arrow-up-circle"
                  onPress={() => goToCheckout(nextPlan.id)}
                  loading={busy}
                />
              ) : null}
              {isMaxPlan && contactPlan ? (
                <Button title={t('facturationSettings.contactCustomPlan')} icon="mail" variant="secondary" onPress={contactForCustomPlan} />
              ) : null}
              {hasActiveSubscription ? (
                <Button
                  title={t('facturationSettings.manageSubscription')}
                  icon="settings"
                  variant="secondary"
                  onPress={() => setShowManage(true)}
                  loading={busy}
                />
              ) : null}
            </View>
          ) : null}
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

      {/* "Gérer mon abonnement": either the full Stripe portal, or a direct
          shortcut into Stripe's own cancellation flow. */}
      <Modal visible={showManage} animationType="slide" transparent onRequestClose={() => setShowManage(false)}>
        <View style={styles.sheetOverlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{t('facturationSettings.manageSubscriptionModalTitle')}</Text>
              <Pressable onPress={() => setShowManage(false)} hitSlop={10}>
                <Feather name="x" size={22} color={colors.text} />
              </Pressable>
            </View>
            <Pressable style={styles.planOption} onPress={() => pickManageAction()}>
              <Feather name="credit-card" size={18} color={colors.text} />
              <View style={{ flex: 1 }}>
                <Text style={styles.planOptionName}>{t('facturationSettings.manageSubscription')}</Text>
                <Text style={styles.planOptionMeta}>{t('facturationSettings.manageSubscriptionOptionHint')}</Text>
              </View>
              <Feather name="chevron-right" size={18} color={colors.textMuted} />
            </Pressable>
            {cancelScheduled ? (
              <Pressable
                style={styles.planOption}
                onPress={() => {
                  setShowManage(false);
                  undoCancellation();
                }}
              >
                <Feather name="rotate-ccw" size={18} color={colors.text} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.planOptionName}>{t('facturationSettings.resumeSubscription')}</Text>
                  <Text style={styles.planOptionMeta}>
                    {t('facturationSettings.cancelScheduledTitle', { date: formatDate(cancelAt as string, { day: 'numeric', month: 'long', year: 'numeric' }) })}
                  </Text>
                </View>
                <Feather name="chevron-right" size={18} color={colors.textMuted} />
              </Pressable>
            ) : (
            <Pressable style={styles.planOption} onPress={() => pickManageAction('cancel')}>
              <Feather name="x-circle" size={18} color={colors.danger} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.planOptionName, { color: colors.danger }]}>{t('facturationSettings.cancelSubscription')}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <ServiceLogo name="stripe" size={12} />
                  <Text style={styles.planOptionMeta}>{t('facturationSettings.cancelSubscriptionHint')}</Text>
                </View>
              </View>
              <Feather name="chevron-right" size={18} color={colors.textMuted} />
            </Pressable>
            )}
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
  planRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  planName: {
    fontSize: fontSize.lg,
    fontWeight: '800',
    color: colors.text,
  },
  planPrice: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.primary,
  },
  meta: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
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
