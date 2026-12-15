import { useEffect, useState, type ComponentProps } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '../../lib/auth-context';
import { supabase } from '../../lib/supabase';
import { startCheckout } from '../../lib/api/billing';
import { openCheckoutUrl } from '../../lib/openUrl';
import { OnboardingShell } from '../../components/site/OnboardingShell';
import { sans, site } from '../../lib/siteTheme';
import { Button, Card, Screen, Switch } from '../../components/ui';
import { getAppLocale, useTranslation } from '../../lib/translations';
import { planHref } from '../../lib/appHost';
import { clearPlanIntent, readPlanIntent } from '../../lib/planIntent';
import { colors, fontSize, radius, spacing } from '../../lib/theme';
import type { Plan } from '../../lib/types';
import { displayType } from '../../lib/marketingTheme';
import { TrialCardNote } from '../../components/TrialCardNote';

export default function ChoosePlanScreen() {
  const { t } = useTranslation();
  const { organization, refreshOrganization, isPlatformAdmin, user } = useAuth();
  const router = useRouter();
  // No visible field for this anywhere on the page — it only exists for
  // whoever was personally handed a link like /choose-plan?promo=ESSAI30.
  // Read once and applied silently; nothing on screen reveals it's there.
  const { promo, code: codeParam } = useLocalSearchParams<{ promo?: string; code?: string }>();
  const [plans, setPlans] = useState<Plan[]>([]);
  // A personal code typed on the sign-up link (lib/planIntent) opens the bespoke plan below.
  const [intent] = useState(readPlanIntent);
  const [billingInterval, setBillingInterval] = useState<'month' | 'year'>(intent.billing ?? 'year');
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [trialOpen, setTrialOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('plans')
      .select('*')
      .neq('id', 'free')
      .neq('id', 'decouverte')
      .eq('is_contact_only', false)
      .order('price_chf_monthly', { ascending: true })
      .then(({ data }) => setPlans(data ?? []));
  }, []);

  // A bespoke plan built for one specific client (is_contact_only, so it
  // never appears in the grid above) is unlocked by typing the access code
  // they were personally given, via redeem_plan_code — a security-definer
  // RPC that's the only thing allowed to read plan_access_codes, so the
  // code itself is never exposed to the client the way a plans.* select
  // would expose it. A wrong/unknown code just returns null; nothing here
  // reveals whether a code "almost" matched.
  const [customPlanOpen, setCustomPlanOpen] = useState(false);
  const [customPlanCode, setCustomPlanCode] = useState('');
  const [customPlan, setCustomPlan] = useState<Plan | null>(null);
  const [customPlanChecking, setCustomPlanChecking] = useState(false);
  const [customPlanError, setCustomPlanError] = useState<string | null>(null);

  // Welcome code of a newly founded company (?promo=… or kept from the
  // sign-up link): checked once, shown as a banner, applied at checkout.
  // Last resort: the offer code saved with the account at sign-up (another
  // device, or cleared storage since).
  const metaOffer = typeof user?.user_metadata?.offer_code === 'string' ? (user.user_metadata.offer_code as string) : '';
  const offerCode = (typeof promo === 'string' && promo.trim() ? promo.trim() : intent.offer ?? metaOffer).toUpperCase();
  const [offerDays, setOfferDays] = useState<number | null>(null);
  useEffect(() => {
    if (!offerCode || offerCode === 'ESSAI30') return;
    supabase.rpc('trial_offer_preview', { p_code: offerCode }).then(({ data }) => {
      if (typeof data === 'number' && data > 0) setOfferDays(data);
    });
  }, [offerCode]);

  // A price offer (Black Friday, price_offers): lifetime prices per plan,
  // only while it runs. stripe-checkout checks the dates again.
  const [offerPrices, setOfferPrices] = useState<Record<string, OfferPrice>>({});
  useEffect(() => {
    if (!offerCode || offerCode === 'ESSAI30') return;
    supabase.rpc('price_offer_preview', { p_code: offerCode }).then(({ data }) => {
      const next: Record<string, OfferPrice> = {};
      for (const row of (data ?? []) as { plan_id: string; price_chf_monthly: number | string; price_chf_yearly: number | string; ends_at: string }[]) {
        next[row.plan_id] = { monthly: Number(row.price_chf_monthly), yearly: Number(row.price_chf_yearly), endsAt: row.ends_at };
      }
      setOfferPrices(next);
    });
  }, [offerCode]);
  const priceOfferEndsAt = Object.values(offerPrices)[0]?.endsAt ?? null;
  // A first subscription starts with a free trial (14 days, or the welcome
  // offer's length): on arriving at the plans, a short note explains why
  // Stripe will ask for a card (components/TrialCardNote.tsx), once per visit. Not for an offer price (paid at
  // once) nor for a company that already had a subscription (no new trial).
  const trialApplies = !priceOfferEndsAt && !organization?.stripe_subscription_id && !organization?.subscription_status;
  const trialDays = offerDays ?? 14;
  const firstCharge = (() => {
    const d = new Date(Date.now() + trialDays * 86400000);
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  })();
  const [noteOpen, setNoteOpen] = useState(false);
  useEffect(() => {
    if (!organization || !trialApplies) return;
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('cantia:trial-note')) return;
      if (typeof sessionStorage !== 'undefined') sessionStorage.setItem('cantia:trial-note', '1');
    } catch {
      // Storage blocked: shown on each visit.
    }
    setNoteOpen(true);
  }, [organization?.id, trialApplies]);

  // A link like /choose-plan?code=MORINA2026 (sent to one client) opens
  // straight on their personal plan, as if they had typed the code.
  useEffect(() => {
    const fromLink = typeof codeParam === 'string' && codeParam.trim() ? codeParam.trim() : intent.code ?? '';
    if (!fromLink) return;
    setCustomPlanOpen(true);
    setCustomPlanCode(fromLink);
    redeemCustomPlanCode(fromLink);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codeParam]);

  async function redeemCustomPlanCode(fromLink?: string) {
    const code = (fromLink ?? customPlanCode).trim();
    if (!code || customPlanChecking) return;
    setCustomPlanChecking(true);
    setCustomPlanError(null);
    const { data, error: err } = await supabase.rpc('redeem_plan_code', { p_code: code }).maybeSingle();
    setCustomPlanChecking(false);
    if (err || !data) {
      setCustomPlanError(t('authChoosePlan.personalPlanCodeError'));
      return;
    }
    setCustomPlan(data as Plan);
  }

  async function choosePlan(planId: string, intervalOverride?: 'month' | 'year') {
    if (!organization || busyPlan) return;
    setError(null);
    setBusyPlan(planId);

    // Nothing is written to the organization here — plan_id/plan_selected
    // only become real once stripe-webhook sees a completed Checkout
    // Session (see app/_layout.tsx's gate). Setting plan_selected
    // optimistically at this point used to let someone reach the app
    // without ever finishing (or even opening) the Stripe checkout tab.
    // The 14-day trial is automatic server-side (stripe-checkout grants it
    // once per org). `promo` (ESSAI30) is only ever present via a link
    // someone was personally given — there's no on-screen way to enter one.
    //
    // intervalOverride exists for the private code-unlocked plan: it's
    // always month-only (no stripe_price_id_yearly), but the page-level
    // billingInterval state defaults to 'year' for the public grid and
    // stays there even while that grid is hidden — without the override
    // this silently sent 'year' for the custom plan too, and stripe-checkout
    // rejected it as "not configured for online payment" since it looked up
    // a yearly price id that was never set.
    const { url, error: err, changed } = await startCheckout(planId, intervalOverride ?? billingInterval, offerCode || undefined);
    if (changed) {
      // Already subscribed: the plan was changed in place, nothing to pay here.
      clearPlanIntent();
      await refreshOrganization();
      setBusyPlan(null);
      return;
    }
    if (url) clearPlanIntent();
    if (err || !url) {
      setBusyPlan(null);
      setError(err ?? t('authChoosePlan.checkoutStartError'));
      return;
    }

    if (Platform.OS === 'web') {
      // Leaving the SPA for Stripe entirely — no need to refresh local state
      // first, the app reloads fresh on return.
      openCheckoutUrl(url);
      return;
    }

    await refreshOrganization();
    // On native this opens an in-app browser sheet and waits for it to close
    // (either Stripe redirecting back to our app, or the user dismissing it
    // manually) instead of handing off to an external browser with no way
    // back — see lib/openUrl.ts.
    await openCheckoutUrl(url);
    await refreshOrganization();
    setBusyPlan(null);
  }

  return (
    <OnboardingShell step={3} contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <Text style={styles.title}>{customPlan ? t('authChoosePlan.customPlanTitle', { name: customPlan.name }) : t('authChoosePlan.title')}</Text>
          <Text style={styles.subtitle}>
            {customPlan ? t('authChoosePlan.customPlanSubtitle') : t('authChoosePlan.subtitle', { name: organization?.name ?? '' })}
          </Text>
          {trialApplies ? (
            <View style={styles.trialLine}>
              <Feather name="shield" size={15} color={colors.primary} style={{ marginTop: 2 }} />
              <Text style={styles.trialLineText}>
                {t('authChoosePlan.trialLine', { date: firstCharge })}{' '}
                <Text style={styles.trialWhy} onPress={() => setNoteOpen(true)}>
                  {t('authChoosePlan.trialWhy')}
                </Text>
              </Text>
            </View>
          ) : null}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {offerDays ? (
          <View style={styles.promoBanner}>
            <Feather name="gift" size={16} color={colors.primaryDark} />
            <Text style={styles.promoBannerText}>{t('authChoosePlan.offerBanner', { months: Math.round(offerDays / 30), code: offerCode })}</Text>
          </View>
        ) : null}

        {priceOfferEndsAt ? (
          <View style={[styles.promoBanner, styles.bfBanner]}>
            <Feather name="zap" size={16} color="#fff" />
            <Text style={[styles.promoBannerText, { color: '#fff' }]}>{t('authChoosePlan.priceOfferBanner', { code: offerCode })}</Text>
          </View>
        ) : null}

        {isPlatformAdmin ? (
          <Pressable style={styles.adminShortcut} onPress={() => router.replace('/(admin)')}>
            <Feather name="shield" size={16} color={colors.primary} />
            <Text style={styles.adminShortcutText}>{t('authChoosePlan.adminAccess')}</Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => setBillingInterval((v) => (v === 'year' ? 'month' : 'year'))}
          style={styles.billingToggle}
        >
          <Text style={styles.billingToggleLabel}>
            {billingInterval === 'year' ? t('authChoosePlan.billingYearly') : t('authChoosePlan.billingMonthly')}
          </Text>
          <View style={styles.billingToggleSaveBadge}>
            <Text style={styles.billingToggleSaveText}>-20%</Text>
          </View>
          <Switch value={billingInterval === 'year'} onChange={(v) => setBillingInterval(v ? 'year' : 'month')} />
        </Pressable>

        {customPlan ? (
          <View style={styles.grid}>
            <PlanCard
              plan={customPlan}
              billingInterval={billingInterval}
              highlight
              premium
              showLearnMore={false}
              badgeLabel={t('authChoosePlan.customPlanBadge')}
              badgeIcon="award"
              priceNote={t('authChoosePlan.customPlanPriceNote')}
              includedLabel={t('authChoosePlan.customPlanIncludedLabel')}
              loading={busyPlan === customPlan.id}
              disabled={!!busyPlan}
              onChoose={() => choosePlan(customPlan.id)}
            />
          </View>
        ) : (
          <>
            <View style={styles.grid}>
              {plans.map((p) => (
                <PlanCard
                  key={p.id}
                  plan={p}
                  billingInterval={billingInterval}
                  highlight={offerPrices.pro ? p.id === 'pro' : p.id === 'equipe'}
                  offerPrice={offerPrices[p.id]}
                  badgeLabel={offerPrices[p.id] ? t('authChoosePlan.priceOfferBadge') : undefined}
                  loading={busyPlan === p.id}
                  disabled={!!busyPlan}
                  onChoose={() => choosePlan(p.id)}
                />
              ))}
            </View>

            <Pressable
              style={styles.contactCard}
              onPress={() => router.push((getAppLocale() === 'de' ? '/de/sur-mesure' : getAppLocale() === 'it' ? '/it/sur-mesure' : '/sur-mesure') as any)}
              hitSlop={8}
            >
              <Feather name="tool" size={16} color={colors.textMuted} />
              <Text style={styles.contactCardText}>
                {t('authChoosePlan.contactText')}{' '}
                <Text style={styles.contactCardLink}>{t('authChoosePlan.contactLink')}</Text>
              </Text>
            </Pressable>

            {/* A code personally handed to one client unlocks a bespoke,
                otherwise-invisible plan (see redeemCustomPlanCode above) —
                deliberately tucked below the contact card, not competing
                with the public grid for attention. */}
            {customPlanOpen ? (
              <View style={styles.personalPlanBox}>
                <Text style={styles.personalPlanLabel}>{t('authChoosePlan.personalPlanCodeLabel')}</Text>
                <View style={styles.personalPlanRow}>
                  <TextInput
                    value={customPlanCode}
                    onChangeText={(v) => {
                      setCustomPlanCode(v);
                      if (customPlanError) setCustomPlanError(null);
                    }}
                    placeholder={t('authChoosePlan.personalPlanCodePlaceholder')}
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    style={styles.personalPlanInput}
                    onSubmitEditing={() => redeemCustomPlanCode()}
                  />
                  <Button
                    title={t('authChoosePlan.personalPlanCodeSubmit')}
                    onPress={() => redeemCustomPlanCode()}
                    loading={customPlanChecking}
                    disabled={!customPlanCode.trim() || customPlanChecking}
                    variant="secondary"
                  />
                </View>
                {customPlanError ? <Text style={styles.error}>{customPlanError}</Text> : null}
              </View>
            ) : (
              <Pressable style={styles.personalPlanToggle} onPress={() => setCustomPlanOpen(true)} hitSlop={8}>
                <Text style={styles.personalPlanToggleText}>{t('authChoosePlan.havePersonalPlan')}</Text>
              </Pressable>
            )}
          </>
        )}

        {/* How the trial and the subscription go: folded by default, one
            tap opens it, so the plans stay the first thing on screen. */}
        {/* Black Friday: paid at once, no trial: the trial steps would be wrong. */}
        {priceOfferEndsAt ? null : (
        <View style={styles.trialBox}>
          <Pressable onPress={() => setTrialOpen((v) => !v)} style={styles.trialHead} accessibilityRole="button" aria-expanded={trialOpen} hitSlop={6}>
            <Feather name="info" size={16} color={colors.primary} />
            <Text style={styles.trialTitle}>{t('authChoosePlan.trialStepsTitle')}</Text>
            <Feather name={trialOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
          </Pressable>
          {trialOpen ? (
            <View style={styles.trialSteps}>
              {(t('authChoosePlan.trialSteps', { returnObjects: true }) as { title: string; text: string }[]).map((step, i) => (
                <View key={step.title} style={styles.trialStep}>
                  <View style={styles.trialNum}>
                    <Text style={styles.trialNumText}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.trialStepTitle}>{step.title}</Text>
                    <Text style={styles.trialStepText}>{step.text}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </View>
        )}
        <TrialCardNote visible={noteOpen} trialDays={trialDays} firstCharge={firstCharge} onClose={() => setNoteOpen(false)} />
      </OnboardingShell>
  );
}

function PlanCard({
  plan,
  billingInterval,
  highlight,
  loading,
  disabled,
  onChoose,
  showLearnMore = true,
  premium = false,
  badgeLabel,
  badgeIcon = 'star',
  priceNote,
  includedLabel,
  offerPrice,
}: {
  plan: Plan;
  offerPrice?: OfferPrice;
  billingInterval: 'month' | 'year';
  highlight: boolean;
  loading: boolean;
  disabled: boolean;
  onChoose: () => void;
  showLearnMore?: boolean;
  // A bespoke per-client plan (see customPlan above) reuses this same card
  // rather than a one-off layout — premium swaps in a richer border/shadow
  // and the three props below let the caller relabel the generic
  // "Recommandé" badge and add a price justification + a features header,
  // without touching the public-grid card's look at all.
  premium?: boolean;
  badgeLabel?: string;
  badgeIcon?: ComponentProps<typeof Feather>['name'];
  priceNote?: string;
  includedLabel?: string;
}) {
  const { t } = useTranslation();
  const PLAN_TAGLINE = t('authChoosePlan.planTaglines', { returnObjects: true }) as Record<string, string>;
  const PLAN_HIGHLIGHTS = t('authChoosePlan.planHighlights', { returnObjects: true }) as Record<string, string[]>;
  const isYearly = billingInterval === 'year';
  // Both public plans (filtered to self-serve ones by the query that feeds
  // the grid) and a private bespoke plan (fed in on its own via ?plan=, see
  // showCustomOnly above) always carry a real price by the time they reach
  // this card. Postgres numeric columns are serialized as JSON strings by
  // PostgREST (e.g. "39.00"), so Number(...) them before any arithmetic or
  // .toFixed() call, or the monthly branch/yearlyNote below crashes.
  const monthlyPrice = Number(plan.price_chf_monthly ?? 0);
  const yearlyPrice = plan.price_chf_yearly != null ? Number(plan.price_chf_yearly) : null;
  const normalMonthly = isYearly && yearlyPrice != null ? yearlyPrice / 12 : monthlyPrice;
  const displayMonthly = offerPrice ? (isYearly ? offerPrice.yearly / 12 : offerPrice.monthly) : normalMonthly;
  const shownYearly = offerPrice ? offerPrice.yearly : yearlyPrice;
  const offerPercent = offerPrice ? Math.round((1 - offerPrice.monthly / monthlyPrice) * 100) : 0;
  return (
    <Card style={[styles.card, highlight && styles.cardHighlight, premium && styles.cardPremium]}>
      {highlight || offerPrice ? (
        <View style={[styles.badge, premium && styles.badgePremium, offerPrice && styles.badgeOffer]}>
          {premium ? <Feather name={badgeIcon} size={11} color="#fff" style={styles.badgeIcon} /> : null}
          <Text style={styles.badgeText}>{badgeLabel ?? t('authChoosePlan.recommended')}</Text>
        </View>
      ) : null}
      <Text style={styles.planName}>{plan.name}</Text>
      {PLAN_TAGLINE[plan.id] ? <Text style={styles.tagline}>{PLAN_TAGLINE[plan.id]}</Text> : null}
      {showLearnMore ? (
        <Pressable
          onPress={() => Linking.openURL(planHref(plan.id)).catch(() => {})}
          hitSlop={6}
          style={styles.learnMoreLink}
        >
          <Text style={styles.learnMoreLinkText}>{t('authChoosePlan.learnMore')}</Text>
        </Pressable>
      ) : null}
      {offerPrice ? (
        <View style={styles.offerWas}>
          <Text style={styles.offerWasText}>CHF {Number.isInteger(normalMonthly) ? normalMonthly : normalMonthly.toFixed(2)}</Text>
          <View style={styles.offerPct}>
            <Text style={styles.offerPctText}>-{offerPercent}%</Text>
          </View>
        </View>
      ) : null}
      <View style={styles.priceRow}>
        <Text style={styles.price}>CHF {Number.isInteger(displayMonthly) ? displayMonthly : displayMonthly.toFixed(2)}</Text>
        <Text style={styles.period}>{t('authChoosePlan.perMonth')}</Text>
      </View>
      {priceNote ? <Text style={styles.priceNote}>{priceNote}</Text> : null}
      {isYearly && shownYearly != null ? (
        <Text style={styles.yearlyNote}>{t('authChoosePlan.billedYearly', { amount: shownYearly.toFixed(2) })}</Text>
      ) : null}
      {offerPrice ? <Text style={styles.offerLife}>{t('authChoosePlan.priceOfferLifetime')}</Text> : null}
      {includedLabel ? <Text style={styles.includedLabel}>{includedLabel}</Text> : null}
      <View style={styles.features}>
        {(PLAN_HIGHLIGHTS[plan.id] ?? []).map((text) => (
          <Feature key={text} text={text} premium={premium} />
        ))}
        <Feature text={t('authChoosePlan.storageFeature', { gb: (plan.storage_quota_mb / 1024).toFixed(plan.storage_quota_mb < 1024 ? 1 : 0) })} premium={premium} />
        <Feature text={t('authChoosePlan.membersFeature', { count: plan.max_members })} premium={premium} />
        {plan.max_ai_uses_per_month && !PLAN_HIGHLIGHTS[plan.id] ? <Feature text={t('authChoosePlan.aiAssistantQuota', { count: plan.max_ai_uses_per_month })} premium={premium} /> : null}
      </View>
      <Button
        title={t('authChoosePlan.choosePlanBtn', { name: plan.name })}
        onPress={onChoose}
        loading={loading}
        disabled={disabled && !loading}
        variant={highlight ? 'primary' : 'secondary'}
        style={{ marginTop: spacing.lg }}
      />
    </Card>
  );
}

function Feature({ text, muted, premium }: { text: string; muted?: boolean; premium?: boolean }) {
  if (premium) {
    return (
      <View style={styles.featureRow}>
        <View style={styles.featureCheckPremium}>
          <Feather name="check" size={11} color="#fff" />
        </View>
        <Text style={[styles.featureText, styles.featureTextPremium]}>{text}</Text>
      </View>
    );
  }
  return (
    <View style={styles.featureRow}>
      <Feather name={muted ? 'x' : 'check'} size={14} color={muted ? colors.textMuted : colors.success} />
      <Text style={[styles.featureText, muted && styles.featureTextMuted]}>{text}</Text>
    </View>
  );
}

type OfferPrice = { monthly: number; yearly: number; endsAt: string };

const styles = StyleSheet.create({
  bfBanner: { backgroundColor: '#111111', maxWidth: 560 },
  badgeOffer: { backgroundColor: '#111111' },
  offerWas: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  offerWasText: { fontSize: fontSize.sm, color: colors.textMuted, textDecorationLine: 'line-through' },
  offerPct: { backgroundColor: colors.danger, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 1 },
  offerPctText: { fontSize: 10, fontWeight: '800', color: '#fff' },
  offerLife: { fontSize: fontSize.xs, fontWeight: '700', color: colors.primaryDark, marginTop: 2 },
  scroll: {
    flexGrow: 1,
    padding: spacing.xl,
    paddingVertical: spacing.xxl,
    maxWidth: 1040,
    width: '100%',
    alignSelf: 'center',
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  title: {
    ...sans,
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '400',
    letterSpacing: -1.2,
    color: site.ink,
    textAlign: 'center',
  },
  subtitle: {
    ...sans,
    fontSize: 14,
    color: site.muted,
    textAlign: 'center',
    marginTop: spacing.sm,
    maxWidth: 460,
    lineHeight: 23,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  adminShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  adminShortcutText: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.primary,
  },
  trialBox: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.md, width: '100%', maxWidth: 720, alignSelf: 'center', marginTop: spacing.xl },
  trialHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  trialTitle: { flex: 1, fontSize: fontSize.sm, fontWeight: '700', color: colors.text },
  trialSteps: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  trialStep: { flexDirection: 'row', gap: spacing.sm, flexGrow: 1, flexBasis: 240, alignItems: 'flex-start' },
  trialNum: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  trialNumText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  trialStepTitle: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text },
  trialStepText: { fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 19 },
  promoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'center',
    maxWidth: 460,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  promoBannerText: {
    flex: 1,
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.primaryDark,
    lineHeight: 18,
  },
  billingToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.lg,
  },
  billingToggleLabel: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  billingToggleSaveBadge: {
    backgroundColor: colors.successSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  billingToggleSaveText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.success,
  },
  yearlyNote: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: -spacing.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  personalPlanToggle: {
    alignSelf: 'center',
    marginTop: spacing.lg,
    padding: spacing.sm,
  },
  personalPlanToggleText: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    textDecorationLine: 'underline',
  },
  personalPlanBox: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 360,
    marginTop: spacing.lg,
    gap: spacing.xs,
  },
  personalPlanLabel: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.textMuted,
    textAlign: 'center',
  },
  personalPlanRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  personalPlanInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    fontSize: fontSize.sm,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  trialLine: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
    alignSelf: 'center',
    maxWidth: 620,
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  trialLineText: { flex: 1, fontSize: fontSize.sm, lineHeight: 20, color: colors.text },
  trialWhy: { color: colors.primary, fontWeight: '600', textDecorationLine: 'underline' },
  card: {
    width: 280,
    gap: spacing.xs,
  },
  cardHighlight: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  cardPremium: {
    width: 320,
    borderColor: colors.primaryDark,
    borderWidth: 2,
    borderRadius: radius.xl,
    padding: spacing.xl,
    backgroundColor: colors.surface,
    shadowColor: colors.primaryDark,
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    marginBottom: spacing.xs,
  },
  badgePremium: {
    backgroundColor: colors.primaryDark,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    marginBottom: spacing.sm,
  },
  badgeIcon: {
    marginRight: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#fff',
  },
  priceNote: {
    fontSize: fontSize.xs,
    color: colors.primaryDark,
    fontWeight: '700',
    marginTop: -spacing.xs,
    marginBottom: spacing.xs,
  },
  includedLabel: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: spacing.xs,
  },
  planName: {
    fontSize: fontSize.lg,
    fontWeight: '800',
    color: colors.text,
  },
  tagline: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    lineHeight: 16,
    marginTop: 2,
    marginBottom: spacing.xs,
  },
  learnMoreLink: {
    alignSelf: 'flex-start',
    marginBottom: spacing.sm,
  },
  learnMoreLinkText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.primary,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    marginBottom: spacing.sm,
  },
  price: {
    ...displayType,
    fontSize: fontSize.xxl,
    fontWeight: '800',
    color: colors.text,
  },
  period: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginBottom: 4,
  },
  features: {
    gap: spacing.xs,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  featureText: {
    fontSize: fontSize.sm,
    color: colors.text,
  },
  featureTextMuted: {
    color: colors.textMuted,
  },
  featureTextPremium: {
    fontWeight: '600',
  },
  featureCheckPremium: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'center',
    maxWidth: 460,
    marginTop: spacing.xxl,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  contactCardText: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.textMuted,
    lineHeight: 19,
  },
  contactCardLink: {
    color: colors.primary,
    fontWeight: '700',
  },
});
