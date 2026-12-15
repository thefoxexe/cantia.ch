import { useCallback, useMemo, useState } from 'react';
import { devisSubtotals } from '../lib/api/subtotals';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../lib/auth-context';
import { supabase } from '../lib/supabase';
import { listProjectExpenses, deleteProjectExpense } from '../lib/api/expenses';
import { ExpenseComposer } from './ExpenseComposer';
import { Button, Card, EmptyState } from './ui';
import { getAppLocale, useTranslation } from '../lib/translations';
import { colors, fontSize, radius, spacing } from '../lib/theme';
import type { Plan, ProjectExpense } from '../lib/types';
import { addDaysIso, daysBetween, occurrencesInRange, type RecurrenceRule } from '../lib/planning/recurrence';

const HOURS_PER_DAY = 8;

function chf(n: number): string {
  return `CHF ${n.toLocaleString(`${getAppLocale()}-CH`, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

// Business days (Mon–Fri) in [start, end], inclusive — the fallback labor
// estimate for a chantier that has no real logged hours yet (a brand new
// project, or a team that hasn't started using the RH → heures module).
// Once real payroll_time_entries exist for the project, those are used
// instead — see laborBasis below.
function businessDays(startIso: string, endIso: string): number {
  const start = new Date(startIso);
  const end = new Date(endIso);
  let count = 0;
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) count++;
  }
  return count;
}

export function ProjectProfitability({ projectId, organizationId }: { projectId: string; organizationId: string }) {
  const { t } = useTranslation();
  const { organization, role, refreshOrganization } = useAuth();
  const router = useRouter();
  const isAdmin = role === 'owner' || role === 'admin';
  const [expenses, setExpenses] = useState<ProjectExpense[]>([]);
  const [devisedTotal, setDevisedTotal] = useState(0);
  const [extraWorksTotal, setExtraWorksTotal] = useState(0);
  const [laborDays, setLaborDays] = useState(0);
  const [realHours, setRealHours] = useState(0);
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [editingRate, setEditingRate] = useState(false);
  const [rateDraft, setRateDraft] = useState('');
  const [savingRate, setSavingRate] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [expensesList, { data: devisList }, { data: extraWorksList }, { data: assignments }, { data: totalRealHours }, { data: planRow }] =
      await Promise.all([
        listProjectExpenses(projectId),
        supabase.from('devis').select('id').eq('project_id', projectId).eq('status', 'accepted'),
        supabase.from('extra_works').select('id').eq('project_id', projectId).eq('status', 'accepted'),
        supabase.from('planning_assignments').select('*').eq('project_id', projectId),
        // Aggregate-only RPC, not a direct table select — payroll_time_entries'
        // RLS restricts SELECT to a member's own rows unless they can manage
        // payroll, which would silently undercount the total for anyone else.
        supabase.rpc('project_total_real_hours', { p_project_id: projectId }),
        organization ? supabase.from('plans').select('*').eq('id', organization.plan_id).single() : Promise.resolve({ data: null }),
      ]);
    setExpenses(expensesList);
    setPlan(planRow ?? null);
    setRealHours(Number(totalRealHours ?? 0));

    const devisIds = (devisList ?? []).map((d) => d.id);
    if (devisIds.length) {
      const subs = await devisSubtotals(devisIds);
      setDevisedTotal(Object.values(subs).reduce((sum, v) => sum + v, 0));
    } else {
      setDevisedTotal(0);
    }

    const extraWorkIds = (extraWorksList ?? []).map((w) => w.id);
    if (extraWorkIds.length) {
      const { data: items } = await supabase.from('extra_work_items').select('extra_work_id, quantity, unit_price').in('extra_work_id', extraWorkIds);
      setExtraWorksTotal((items ?? []).reduce((sum, it) => sum + Number(it.quantity) * Number(it.unit_price), 0));
    } else {
      setExtraWorksTotal(0);
    }

    // Person-days planned: every person on a task counts, and a repeating
    // task counts each occurrence (up to its end, or up to today when it
    // has none).
    const todayIso = new Date().toISOString().slice(0, 10);
    setLaborDays(
      (assignments ?? []).reduce((sum, a: any) => {
        const people = Math.max(1, a.member_user_ids?.length ?? 1);
        const rule = a.recurrence as RecurrenceRule | null;
        if (!rule) return sum + businessDays(a.starts_on, a.ends_on) * people;
        const horizon = rule.until ?? (rule.count ? addDaysIso(a.starts_on, 3660) : todayIso);
        const length = daysBetween(a.starts_on, a.ends_on);
        const dates = occurrencesInRange(rule, a.starts_on, a.ends_on, a.starts_on, horizon, a.recurrence_exdates ?? []);
        return sum + dates.reduce((n, d) => n + businessDays(d, addDaysIso(d, length)), 0) * people;
      }, 0),
    );
    setLoading(false);
  }, [projectId, organization]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const hourlyCost = organization?.hourly_cost ?? 0;
  const materialCost = useMemo(() => expenses.reduce((sum, e) => sum + Number(e.amount), 0), [expenses]);
  // Real hours logged against this chantier (RH → heures) win the moment
  // any exist — that's what actually happened. Falls back to the planning
  // estimate only while nobody has logged real time yet, so a brand new
  // project still shows a sane number instead of a hard 0.
  const laborBasis: 'real' | 'estimate' = realHours > 0 ? 'real' : 'estimate';
  const laborHours = laborBasis === 'real' ? realHours : laborDays * HOURS_PER_DAY;
  const laborCost = laborHours * hourlyCost;
  const totalCost = materialCost + laborCost;
  const totalRevenue = devisedTotal + extraWorksTotal;
  const margin = totalRevenue - totalCost;
  const marginPct = totalRevenue > 0 ? (margin / totalRevenue) * 100 : null;

  const tone =
    marginPct === null
      ? { fg: colors.textMuted, bg: colors.surfaceAlt, label: t('projectProfitability.toneWaiting') }
      : marginPct < 0
        ? { fg: colors.danger, bg: colors.dangerSoft, label: t('projectProfitability.toneLoss') }
        : marginPct < 15
          ? { fg: colors.warning, bg: colors.warningSoft, label: t('projectProfitability.toneTight') }
          : { fg: colors.success, bg: colors.successSoft, label: t('projectProfitability.toneProfitable') };

  async function handleDelete(id: string) {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    await deleteProjectExpense(id);
  }

  function startEditRate() {
    setRateDraft(hourlyCost > 0 ? String(hourlyCost) : '');
    setEditingRate(true);
  }

  async function saveRate() {
    if (!organization) return;
    setSavingRate(true);
    await supabase.from('organizations').update({ hourly_cost: Number(rateDraft) || 0 }).eq('id', organization.id);
    await refreshOrganization();
    setSavingRate(false);
    setEditingRate(false);
  }

  if (loading) return null;

  if (plan && !plan.has_profitability) {
    return (
      <Card style={styles.upsell}>
        <Feather name="trending-up" size={22} color={colors.accent} />
        <Text style={styles.upsellTitle}>{t('projectProfitability.upsellTitle')}</Text>
        <Text style={styles.upsellText}>{t('projectProfitability.upsellText')}</Text>
        <Text style={styles.upsellText}>{t('projectProfitability.upsellPlanHint')}</Text>
        <Button
          title={t('projectProfitability.seePlans')}
          variant="secondary"
          icon="arrow-right"
          onPress={() => router.push('/(app)/compte')}
          style={{ marginTop: spacing.md }}
        />
      </Card>
    );
  }

  return (
    <View style={{ gap: spacing.lg }}>
      {isAdmin && (editingRate || hourlyCost === 0) ? (
        <Card style={styles.noticeCard}>
          <Feather name="info" size={16} color={colors.accent} />
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Text style={styles.noticeText}>{t('projectProfitability.hourlyCostNotice')}</Text>
            <View style={styles.rateEditRow}>
              <TextInput
                style={styles.rateInput}
                value={rateDraft}
                onChangeText={setRateDraft}
                keyboardType="decimal-pad"
                placeholder={t('projectProfitability.hourlyCostPlaceholder')}
                placeholderTextColor={colors.textMuted}
                autoFocus={editingRate}
              />
              <Text style={styles.rateSuffix}>CHF/h</Text>
              <Pressable onPress={saveRate} disabled={savingRate} style={styles.rateSaveButton}>
                {savingRate ? <ActivityIndicator size="small" color="#fff" /> : <Feather name="check" size={14} color="#fff" />}
              </Pressable>
              {editingRate && hourlyCost > 0 ? (
                <Pressable onPress={() => setEditingRate(false)} style={styles.rateCancelButton}>
                  <Feather name="x" size={14} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>
          </View>
        </Card>
      ) : !isAdmin && hourlyCost === 0 ? (
        <Card style={styles.noticeCard}>
          <Feather name="info" size={16} color={colors.accent} />
          <Text style={styles.noticeText}>{t('projectProfitability.hourlyCostNoticeNonAdmin')}</Text>
        </Card>
      ) : isAdmin && hourlyCost > 0 ? (
        <Pressable onPress={startEditRate} style={styles.rateSummaryLink}>
          <Feather name="edit-2" size={11} color={colors.primary} />
          <Text style={styles.rateSummaryLinkText}>{t('projectProfitability.hourlyCostEdit', { rate: chf(hourlyCost) })}</Text>
        </Pressable>
      ) : null}

      <Card style={[styles.summaryCard, { borderColor: tone.fg }]}>
        <View style={[styles.toneBadge, { backgroundColor: tone.bg }]}>
          <Text style={[styles.toneBadgeText, { color: tone.fg }]}>{tone.label}</Text>
        </View>

        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>{t('projectProfitability.devised')}</Text>
          <Text style={styles.summaryValue}>{chf(devisedTotal)}</Text>
        </View>
        {extraWorksTotal > 0 ? (
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t('projectProfitability.extraWorks')}</Text>
            <Text style={styles.summaryValue}>{chf(extraWorksTotal)}</Text>
          </View>
        ) : null}
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>{t('projectProfitability.materialCost')}</Text>
          <Text style={styles.summaryValueMuted}>− {chf(materialCost)}</Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>
            {laborBasis === 'real'
              ? t('projectProfitability.laborCostReal', { hours: laborHours, rate: chf(hourlyCost) })
              : t('projectProfitability.laborCostEstimate', { days: laborDays, hours: HOURS_PER_DAY, rate: chf(hourlyCost) })}
          </Text>
          <Text style={styles.summaryValueMuted}>− {chf(laborCost)}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.summaryRow}>
          <Text style={styles.marginLabel}>{t('projectProfitability.margin')}</Text>
          <Text style={[styles.marginValue, { color: tone.fg }]}>
            {chf(margin)}
            {marginPct !== null ? ` (${marginPct.toFixed(0)}%)` : ''}
          </Text>
        </View>
      </Card>

      <View>
        <View style={styles.expensesHeader}>
          <Text style={styles.sectionTitle}>{t('projectProfitability.expensesTitle')}</Text>
          <Pressable onPress={() => setAddOpen((v) => !v)} style={styles.addButton} hitSlop={8}>
            <Feather name={addOpen ? 'x' : 'plus'} size={16} color={colors.primary} />
            <Text style={styles.addButtonText}>{addOpen ? t('projectProfitability.cancel') : t('projectProfitability.addExpense')}</Text>
          </Pressable>
        </View>

        {addOpen ? (
          <ExpenseComposer
            organizationId={organizationId}
            projectId={projectId}
            onSaved={() => {
              setAddOpen(false);
              load();
            }}
          />
        ) : null}

        {expenses.length === 0 ? (
          <EmptyState title={t('projectProfitability.emptyTitle')} subtitle={t('projectProfitability.emptySubtitle')} />
        ) : (
          <View style={{ gap: spacing.sm }}>
            {expenses.map((e) => (
              <Card key={e.id} style={styles.expenseRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.expenseLabel} numberOfLines={1}>{e.label}</Text>
                  <Text style={styles.expenseDate}>{new Date(e.created_at).toLocaleDateString(`${getAppLocale()}-CH`)}</Text>
                </View>
                <Text style={styles.expenseAmount}>{chf(Number(e.amount))}</Text>
                <Pressable onPress={() => handleDelete(e.id)} hitSlop={8} style={styles.deleteButton}>
                  <Feather name="trash-2" size={15} color={colors.danger} />
                </Pressable>
              </Card>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  upsell: {
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  upsellTitle: {
    fontSize: fontSize.lg,
    fontWeight: '800',
    color: colors.text,
    marginTop: spacing.sm,
  },
  upsellText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    lineHeight: 20,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  noticeText: {
    flex: 1,
    fontSize: fontSize.xs,
    color: colors.text,
    lineHeight: 17,
  },
  rateEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  rateInput: {
    width: 80,
    height: 36,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    fontSize: fontSize.sm,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  rateSuffix: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.textMuted,
  },
  rateSaveButton: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rateCancelButton: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rateSummaryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
  },
  rateSummaryLinkText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.primary,
  },
  summaryCard: {
    borderWidth: 1.5,
    gap: spacing.sm,
  },
  toneBadge: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    marginBottom: spacing.xs,
  },
  toneBadgeText: {
    fontSize: fontSize.xs,
    fontWeight: '800',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  summaryLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    flexShrink: 1,
  },
  summaryValue: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  summaryValueMuted: {
    fontSize: fontSize.sm,
    color: colors.text,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.xs,
  },
  marginLabel: {
    fontSize: fontSize.md,
    fontWeight: '800',
    color: colors.text,
  },
  marginValue: {
    fontSize: fontSize.lg,
    fontWeight: '800',
  },
  sectionTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  expensesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addButtonText: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.primary,
  },
  expenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  expenseLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  expenseDate: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
  },
  expenseAmount: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  deleteButton: {
    padding: 4,
  },
});
