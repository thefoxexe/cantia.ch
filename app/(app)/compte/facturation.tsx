import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { ServiceLogo } from '../../../components/brand/ServiceLogo';
import { useAuth } from '../../../lib/auth-context';
import { supabase } from '../../../lib/supabase';
import { openBillingPortal, resumeSubscription, startCheckout } from '../../../lib/api/billing';
import { CANCELLATION_REASONS, saveCancellationReason, type CancellationReason } from '../../../lib/api/cancellation';
import { openCheckoutUrl } from '../../../lib/openUrl';
import { confirm } from '../../../lib/confirm';
import { Button, Container, PageHeader, AppScreen } from '../../../components/ui';
import { formatDate, useTranslation } from '../../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import type { Plan } from '../../../lib/types';

// Compte > Abonnement, laid out like the billing page of any serious SaaS:
// 1. the current plan with what is used of it (members, storage),
// 2. every plan side by side, the current one marked, to change in one click,
// 3. payment method and invoices (Stripe portal),
// 4. cancellation, apart at the bottom.

function gb(mb: number) {
  return (mb / 1024).toFixed(mb < 1024 ? 1 : 0);
}

function fmtBytes(bytes: number, gbUnit: string, mbUnit: string) {
  const g = bytes / 1024 ** 3;
  if (g >= 1) return `${g.toFixed(g >= 10 ? 0 : 1)} ${gbUnit}`;
  return `${Math.max(0, Math.round(bytes / 1024 ** 2))} ${mbUnit}`;
}

export default function FacturationScreen() {
  const { t } = useTranslation();
  const { organization, role, refreshOrganization, user } = useAuth();
  const wide = useWindowDimensions().width >= 900;
  const [plans, setPlans] = useState<Plan[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [members, setMembers] = useState<number | null>(null);
  const [storageBytes, setStorageBytes] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resumed, setResumed] = useState(false);
  // Folded for a subscriber; open without a subscription, where choosing a
  // plan is the point of the page. Decided once the organization is loaded.
  const [showPlans, setShowPlans] = useState(false);
  const plansDecided = useRef(false);
  useEffect(() => {
    if (!organization || plansDecided.current) return;
    plansDecided.current = true;
    setShowPlans(!organization.stripe_subscription_id);
  }, [organization]);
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

  const load = useCallback(async () => {
    if (!organization) return;
    const [{ data: all }, { data: current }, { count }, { data: bytes }] = await Promise.all([
      supabase.from('plans').select('*').order('price_chf_monthly', { ascending: true }),
      supabase.from('plans').select('*').eq('id', organization.plan_id).maybeSingle(),
      supabase.from('organization_members').select('id', { count: 'exact', head: true }).eq('organization_id', organization.id),
      supabase.rpc('get_storage_usage_bytes', { org_id: organization.id }),
    ]);
    setPlans(all ?? []);
    setPlan(current ?? null);
    setMembers(typeof count === 'number' ? count : null);
    setStorageBytes(typeof bytes === 'number' ? bytes : null);
  }, [organization]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Self-serve plans only: "decouverte" is the trial, "free" is not sold,
  // and contact-only plans (sur mesure, custom deals) go through an e-mail.
  const paidPlans = useMemo(() => plans.filter((p) => p.id !== 'free' && p.id !== 'decouverte' && !p.is_contact_only), [plans]);
  const isTrialing = organization?.plan_id === 'decouverte';
  const trialDaysLeft = organization?.trial_ends_at
    ? Math.max(0, Math.ceil((new Date(organization.trial_ends_at).getTime() - Date.now()) / 86400000))
    : null;
  const currentPrice = plan?.price_chf_monthly ?? 0;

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

  async function choosePlan(p: Plan) {
    if (!organization || busy) return;
    // An existing subscription is changed in place: say what happens first.
    if (hasActiveSubscription) {
      const ok = await confirm(
        t('facturationSettings.switchPlan', { name: p.name }),
        `${t('facturationSettings.upgradeMeta', { price: p.price_chf_monthly, storage: gb(p.storage_quota_mb), count: p.max_members })}\n\n${t('facturationSettings.allPlansHint')}`,
      );
      if (!ok) return;
    }
    setError(null);
    setBusy(p.id);
    const { url, error: err, changed } = await startCheckout(p.id);
    if (changed) {
      await refreshOrganization();
      await load();
      setBusy(null);
      return;
    }
    if (err || !url) {
      setBusy(null);
      setError(err ?? t('facturationSettings.checkoutFailed'));
      return;
    }
    await openCheckoutUrl(url);
    await refreshOrganization();
    await load();
    setBusy(null);
  }

  async function goToPortal(flow?: 'cancel') {
    if (!organization || busy) return;
    setError(null);
    setBusy(flow ?? 'portal');
    const { url, error: err } = await openBillingPortal(flow);
    if (err || !url) {
      setBusy(null);
      setError(err ?? t('facturationSettings.portalFailed'));
      return;
    }
    await openCheckoutUrl(url);
    await refreshOrganization();
    await load();
    setBusy(null);
  }

  async function undoCancellation() {
    if (!organization || busy) return;
    setError(null);
    setBusy('resume');
    const { error: err } = await resumeSubscription();
    if (err) setError(err || t('facturationSettings.resumeFailed'));
    else setResumed(true);
    await refreshOrganization();
    setBusy(null);
  }

  function startCancel() {
    setCancelReason(null);
    setCancelComment('');
    setShowCancelReason(true);
  }

  async function continueToCancel() {
    if (!cancelReason) return;
    setShowCancelReason(false);
    if (organization && user) await saveCancellationReason(organization.id, user.id, cancelReason, cancelComment);
    goToPortal('cancel');
  }

  function features(p: Plan): string[] {
    const list = [
      p.max_members >= 9999 ? t('facturationSettings.unlimited') : t('facturationSettings.featMembers', { count: p.max_members }),
      t('facturationSettings.featStorage', { storage: gb(p.storage_quota_mb) }),
      t('facturationSettings.featBase'),
    ];
    if (p.has_planning) list.push(t('facturationSettings.featPlanning'));
    if (p.has_payroll) list.push(t('facturationSettings.featPayroll'));
    if (p.has_treasury) list.push(t('facturationSettings.featTreasury'));
    if (p.has_sales_tracking) list.push(t('facturationSettings.featSales'));
    if (p.max_ai_uses_per_month) list.push(t('facturationSettings.featAi', { count: p.max_ai_uses_per_month }));
    return list;
  }

  const storageMax = plan ? plan.storage_quota_mb * 1024 * 1024 : 0;

  return (
    <AppScreen>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl * 3 }}>
        <Container>
          <PageHeader title={t('facturationSettings.title')} subtitle={t('facturationSettings.pageSubtitle')} backTo="/(app)/compte/entreprise" />

          {/* Notices first: trial, scheduled cancellation, result, error. */}
          {isTrialing ? (
            <Notice icon="clock" tone="accent" text={t('facturationSettings.trialBanner', { count: trialDaysLeft ?? 0 })} />
          ) : null}
          {cancelScheduled ? (
            <Notice
              icon="alert-circle"
              tone="warning"
              title={t('facturationSettings.cancelScheduledTitle', { date: formatDate(cancelAt as string, { day: 'numeric', month: 'long', year: 'numeric' }) })}
              text={t('facturationSettings.cancelScheduledText')}
              action={isAdmin ? <Button title={t('facturationSettings.resumeSubscription')} icon="rotate-ccw" onPress={undoCancellation} loading={busy === 'resume'} style={{ alignSelf: 'flex-start' }} /> : null}
            />
          ) : null}
          {resumed && !cancelScheduled ? <Notice icon="check-circle" tone="success" text={t('facturationSettings.resumeDone')} /> : null}
          {error ? <Notice icon="x-circle" tone="danger" text={error} /> : null}

          {/* 1. Current plan and usage */}
          <View style={styles.section}>
            <View style={[styles.current, wide && styles.currentWide]}>
              <View style={[styles.currentMain, wide && { flex: 1 }]}>
                <View style={styles.currentTop}>
                  <Text style={styles.overline}>{t('facturationSettings.currentPlan').toUpperCase()}</Text>
                  <View style={[styles.pill, { backgroundColor: status.bg }]}>
                    <View style={[styles.pillDot, { backgroundColor: status.fg }]} />
                    <Text style={[styles.pillText, { color: status.fg }]}>{status.label}</Text>
                  </View>
                </View>
                <Text style={styles.currentName}>{plan?.name ?? '—'}</Text>
                {plan && !plan.is_contact_only && (plan.price_chf_monthly ?? 0) > 0 ? (
                  <View style={styles.priceLine}>
                    <Text style={styles.currentPrice}>CHF {plan.price_chf_monthly}</Text>
                    <Text style={styles.priceSub}>{t('facturationSettings.billedMonthly')}</Text>
                  </View>
                ) : plan?.is_contact_only ? (
                  <Text style={styles.priceSub}>{t('facturationSettings.onQuote')}</Text>
                ) : null}
              </View>
              {plan ? (
                <View style={[styles.usage, wide ? styles.usageWide : styles.usageNarrow]}>
                  <Text style={styles.usageTitle}>{t('facturationSettings.usage')}</Text>
                  <Meter
                    icon="users"
                    label={t('facturationSettings.usageMembers')}
                    value={members}
                    max={plan.max_members >= 9999 ? null : plan.max_members}
                    text={(used, max) => (max === null ? `${used}` : t('facturationSettings.usageOf', { used, max }))}
                  />
                  <Meter
                    icon="hard-drive"
                    label={t('facturationSettings.usageStorage')}
                    value={storageBytes}
                    max={storageMax}
                    text={(used, max) => t('facturationSettings.usageOf', { used: fmtBytes(used, t('facturationSettings.unitGb'), t('facturationSettings.unitMb')), max: fmtBytes(max ?? 0, t('facturationSettings.unitGb'), t('facturationSettings.unitMb')) })}
                  />
                </View>
              ) : null}
            </View>
          </View>

          {/* 2. Every plan, side by side */}
          {paidPlans.length > 0 ? (
            <View style={styles.section}>
              {/* Folded by default: one line, opened on demand. */}
              <Pressable
                onPress={() => setShowPlans((v) => !v)}
                style={({ pressed }) => [styles.toggle, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityState={{ expanded: showPlans }}
              >
                <Feather name="layers" size={18} color={colors.text} />
                <Text style={[styles.rowTitle, { flex: 1 }]}>{t('facturationSettings.allPlans')}</Text>
                <Feather name={showPlans ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
              </Pressable>
              {showPlans ? (
              <>
              {hasActiveSubscription ? <Text style={[styles.sectionHint, { marginTop: spacing.md }]}>{t('facturationSettings.allPlansHint')}</Text> : <View style={{ height: spacing.md }} />}
              <View style={[styles.plans, wide && styles.plansWide]}>
                {paidPlans.map((p) => {
                  const isCurrent = p.id === organization?.plan_id;
                  const higher = (p.price_chf_monthly ?? 0) > currentPrice;
                  const label = !hasActiveSubscription
                    ? t('facturationSettings.choosePlan', { name: p.name })
                    : higher
                      ? t('facturationSettings.switchPlan', { name: p.name })
                      : t('facturationSettings.downgradePlan', { name: p.name });
                  return (
                    <View key={p.id} style={[styles.planCard, wide && { flex: 1 }, isCurrent && styles.planCardCurrent]}>
                      <View style={styles.planHead}>
                        <Text style={styles.planName}>{p.name}</Text>
                        {isCurrent ? (
                          <View style={styles.currentBadge}>
                            <Text style={styles.currentBadgeText}>{t('facturationSettings.currentBadge')}</Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.priceLine}>
                        <Text style={styles.planPrice}>CHF {p.price_chf_monthly}</Text>
                        <Text style={styles.priceSub}>{t('facturationSettings.perMonth')}</Text>
                      </View>
                      <View style={styles.featList}>
                        {features(p).map((f) => (
                          <View key={f} style={styles.feat}>
                            <Feather name="check" size={14} color={colors.success} />
                            <Text style={styles.featText}>{f}</Text>
                          </View>
                        ))}
                      </View>
                      {isAdmin && !isCurrent && !cancelScheduled ? (
                        <Button
                          title={label}
                          variant={higher || !hasActiveSubscription ? 'primary' : 'secondary'}
                          onPress={() => choosePlan(p)}
                          loading={busy === p.id}
                          disabled={!!busy && busy !== p.id}
                        />
                      ) : null}
                    </View>
                  );
                })}
              </View>
              <Pressable style={styles.custom} onPress={contactForCustomPlan}>
                <Feather name="briefcase" size={18} color={colors.text} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle}>{t('facturationSettings.customTitle')}</Text>
                  <Text style={styles.rowHint}>{t('facturationSettings.customText')}</Text>
                </View>
                <Text style={styles.link}>{t('facturationSettings.contactUs')}</Text>
              </Pressable>
              </>
              ) : null}
            </View>
          ) : null}

          {/* 3. Payment method and invoices */}
          {isAdmin && hasActiveSubscription ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t('facturationSettings.billingSection')}</Text>
              <View style={[styles.box, wide && styles.boxRow]}>
                <View style={styles.boxIcon}>
                  <Feather name="credit-card" size={18} color={colors.text} />
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text style={styles.rowHint}>{t('facturationSettings.billingText')}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <ServiceLogo name="stripe" size={12} />
                    <Text style={styles.small}>Stripe</Text>
                  </View>
                </View>
                <Button title={t('facturationSettings.openPortal')} icon="external-link" variant="secondary" onPress={() => goToPortal()} loading={busy === 'portal'} style={{ alignSelf: wide ? 'center' : 'flex-start' }} />
              </View>
            </View>
          ) : null}

          {/* 4. Cancellation, apart */}
          {isAdmin && hasActiveSubscription && !cancelScheduled ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t('facturationSettings.cancelSection')}</Text>
              <View style={[styles.box, wide && styles.boxRow]}>
                <Text style={[styles.rowHint, { flex: 1 }]}>{t('facturationSettings.cancelText')}</Text>
                <Pressable onPress={startCancel} disabled={!!busy} style={({ pressed }) => [styles.dangerBtn, pressed && { opacity: 0.8 }, { alignSelf: wide ? 'center' : 'flex-start' }]}>
                  <Text style={styles.dangerBtnText}>{t('facturationSettings.cancelSubscription')}</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </Container>
      </ScrollView>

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

function Notice({ icon, tone, title, text, action }: { icon: React.ComponentProps<typeof Feather>['name']; tone: 'accent' | 'warning' | 'success' | 'danger'; title?: string; text: string; action?: React.ReactNode }) {
  const map = {
    accent: [colors.accent, colors.accentSoft],
    warning: [colors.warning, colors.warningSoft],
    success: [colors.success, colors.successSoft],
    danger: [colors.danger, colors.dangerSoft],
  } as const;
  const [fg, bg] = map[tone];
  return (
    <View style={[styles.notice, { backgroundColor: bg }]}>
      <Feather name={icon} size={16} color={fg} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: spacing.sm }}>
        <View style={{ gap: 2 }}>
          {title ? <Text style={styles.noticeTitle}>{title}</Text> : null}
          <Text style={styles.noticeText}>{text}</Text>
        </View>
        {action}
      </View>
    </View>
  );
}

function Meter({ icon, label, value, max, text }: { icon: React.ComponentProps<typeof Feather>['name']; label: string; value: number | null; max: number | null; text: (used: number, max: number | null) => string }) {
  const ratio = value !== null && max ? Math.min(1, value / max) : 0;
  const full = ratio >= 0.9;
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.meterHead}>
        <Feather name={icon} size={14} color={colors.textMuted} />
        <Text style={styles.meterLabel}>{label}</Text>
        <Text style={styles.meterValue}>{value === null ? '—' : text(value, max)}</Text>
      </View>
      {max ? (
        <View style={styles.meterTrack}>
          <View style={[styles.meterFill, { width: `${Math.max(ratio * 100, value ? 2 : 0)}%`, backgroundColor: full ? colors.warning : colors.primary }]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: spacing.xl },
  sectionTitle: { fontSize: fontSize.md, fontWeight: '700', color: colors.text, marginBottom: 4 },
  sectionHint: { fontSize: 13, color: colors.textMuted, marginBottom: spacing.md, lineHeight: 19 },

  notice: { flexDirection: 'row', gap: spacing.sm, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.lg },
  noticeTitle: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text },
  noticeText: { fontSize: 13, color: colors.text, lineHeight: 19 },

  current: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, overflow: 'hidden' },
  currentWide: { flexDirection: 'row' },
  currentMain: { padding: spacing.lg, gap: 6 },
  currentTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
  overline: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, color: colors.textMuted },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillDot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontSize: 12, fontWeight: '700' },
  currentName: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: colors.text, marginTop: 4 },
  priceLine: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' },
  currentPrice: { fontSize: 20, fontWeight: '700', color: colors.text },
  priceSub: { fontSize: 13, color: colors.textMuted },
  usage: { padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surfaceAlt },
  usageWide: { flex: 1, borderLeftWidth: 1, borderLeftColor: colors.border, justifyContent: 'center' },
  usageNarrow: { borderTopWidth: 1, borderTopColor: colors.border },
  usageTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 0.8, color: colors.textMuted, textTransform: 'uppercase' },
  meterHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meterLabel: { flex: 1, fontSize: fontSize.sm, color: colors.text, fontWeight: '600' },
  meterValue: { fontSize: 13, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  meterTrack: { height: 6, borderRadius: 3, backgroundColor: colors.border, overflow: 'hidden' },
  meterFill: { height: 6, borderRadius: 3 },

  plans: { gap: spacing.md },
  plansWide: { flexDirection: 'row', alignItems: 'stretch' },
  planCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.sm },
  planCardCurrent: { borderColor: colors.primary, borderWidth: 1.5 },
  planHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
  planName: { fontSize: fontSize.lg, fontWeight: '800', color: colors.text },
  currentBadge: { backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  currentBadgeText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  planPrice: { fontSize: 24, fontWeight: '800', color: colors.text },
  featList: { gap: 8, marginVertical: spacing.sm, flexGrow: 1 },
  feat: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  featText: { flex: 1, fontSize: fontSize.sm, color: colors.text, lineHeight: 19 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  custom: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md, borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed', borderRadius: radius.xl, padding: spacing.lg },
  link: { fontSize: fontSize.sm, fontWeight: '700', color: colors.primary },

  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, marginTop: spacing.sm },
  boxRow: { flexDirection: 'row', alignItems: 'center' },
  boxIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  rowHint: { fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  small: { fontSize: 12, color: colors.textMuted },
  dangerBtn: { borderWidth: 1, borderColor: colors.danger, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: 10 },
  dangerBtnText: { color: colors.danger, fontWeight: '600', fontSize: fontSize.sm },

  sheetOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.sm, maxWidth: 560, width: '100%', alignSelf: 'center' },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  sheetTitle: { fontSize: fontSize.lg, fontWeight: '800', color: colors.text },
  planOptionMeta: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },
  reasonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  reasonRowOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  reasonText: { flex: 1, fontSize: fontSize.sm, color: colors.text },
  reasonInput: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, minHeight: 72, fontSize: fontSize.sm, color: colors.text, textAlignVertical: 'top' },
});
