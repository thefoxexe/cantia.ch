import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../../../lib/auth-context';
import { supabase } from '../../../lib/supabase';
import { OnboardingShell } from '../../../components/site/OnboardingShell';
import { sans, site } from '../../../lib/siteTheme';
import { Button, Switch } from '../../../components/ui';
import { useTranslation } from '../../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import { ORG_MODULES, defaultProjectModules, isModuleEnabled, type ModuleKey } from '../../../lib/modules';
import { ProjectToolsPicker } from '../../../components/ProjectToolsPicker';
import type { Organization, Plan } from '../../../lib/types';
import { displayType } from '../../../lib/marketingTheme';

// Last onboarding screen, after the plan is paid: what appears in the menu.
// The company profile is asked before, one question per screen
// (onboarding/create.tsx). Modules the plan does not include are not shown
// at all; they appear in Paramètres › Outils & modules after an upgrade.

const DEFAULT_ACTIVE_MODULES: ModuleKey[] = ['devis', 'planning'];
// Modules whose availability also depends on the org's plan — same mapping
// as compte/modules.tsx.
const PLAN_GATED: Partial<Record<ModuleKey, keyof Plan>> = {
  planning: 'has_planning',
  payroll: 'has_payroll',
  treasury: 'has_treasury',
  metres: 'has_tenders',
};
const MODULE_ICONS: Record<ModuleKey, keyof typeof Feather.glyphMap> = {
  devis: 'file-text',
  planning: 'calendar',
  payroll: 'users',
  treasury: 'trending-up',
  accounting: 'book-open',
  documents: 'folder',
  photos: 'camera',
  metre: 'list',
  metres: 'sliders',
  gantt: 'bar-chart-2',
  subcontractors: 'briefcase',
  defects: 'alert-triangle',
  profitability: 'bar-chart-2',
};

export default function OnboardingSetupScreen() {
  const { t } = useTranslation();
  const { organization, refreshOrganization } = useAuth();
  const router = useRouter();
  const scrollRef = useRef<ScrollView>(null);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [plan, setPlan] = useState<Plan | null | undefined>(undefined);
  const [enabledModules, setEnabledModules] = useState<ModuleKey[]>(DEFAULT_ACTIVE_MODULES);
  // What every new chantier starts with (site tools ticked for building).
  const [projectTools, setProjectTools] = useState<string[]>(() => defaultProjectModules(organization));

  useEffect(() => {
    if (!organization?.plan_id) return;
    supabase
      .from('plans')
      .select('*')
      .eq('id', organization.plan_id)
      .single()
      .then(({ data }) => setPlan((data as Plan) ?? null));
  }, [organization?.plan_id]);

  function isPlanGated(key: ModuleKey): boolean {
    const field = PLAN_GATED[key];
    if (!field || !plan) return false;
    return !plan[field];
  }

  function toggleModule(key: ModuleKey) {
    if (plan === undefined || isPlanGated(key)) return;
    setEnabledModules((prev) => (isModuleEnabled(prev, key) ? prev.filter((m) => m !== key) : [...prev, key]));
  }

  async function finish(modules: ModuleKey[], tools: string[] | null) {
    if (!organization || finishing) return;
    setError(null);
    setFinishing(true);
    // A module the plan lacks is never switched on.
    const allowed = modules.filter((m) => !isPlanGated(m));
    const updates: Record<string, unknown> = { enabled_modules: allowed, onboarding_completed: true };
    if (tools) updates.default_project_modules = tools;
    const { error: dbError } = await supabase.from('organizations').update(updates).eq('id', organization.id);
    if (dbError) {
      setFinishing(false);
      setError(dbError.message);
      return;
    }
    await refreshOrganization();
    setFinishing(false);
    // The root layout also reacts to onboarding_completed; navigating here
    // means the screen never waits on that effect.
    router.replace('/(app)');
  }

  return (
    <OnboardingShell ref={scrollRef} step={4} contentContainerStyle={styles.container}>
      <StepModules
        plan={plan}
        enabledModules={enabledModules}
        isPlanGated={isPlanGated}
        onToggle={toggleModule}
        organization={organization}
        projectTools={projectTools}
        onProjectTools={setProjectTools}
      />

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <View style={styles.actions}>
        <Pressable onPress={() => finish(DEFAULT_ACTIVE_MODULES, null)} hitSlop={8} disabled={finishing}>
          <Text style={styles.skipText}>{t('authOnboardingSetup.skip')}</Text>
        </Pressable>
        <Button title={t('authOnboardingSetup.finish')} onPress={() => finish(enabledModules, projectTools)} loading={finishing} disabled={plan === undefined} />
      </View>
    </OnboardingShell>
  );
}

function StepModules({
  plan,
  enabledModules,
  isPlanGated,
  onToggle,
  organization,
  projectTools,
  onProjectTools,
}: {
  plan: Plan | null | undefined;
  enabledModules: ModuleKey[];
  isPlanGated: (key: ModuleKey) => boolean;
  onToggle: (key: ModuleKey) => void;
  organization: Organization | null;
  projectTools: string[];
  onProjectTools: (next: string[]) => void;
}) {
  const { t } = useTranslation();
  const shown = ORG_MODULES.filter((m) => m.key !== 'metres' && !(plan !== undefined && isPlanGated(m.key)));
  const onCount = shown.filter((m) => isModuleEnabled(enabledModules, m.key)).length;
  return (
    <View>
      <Text style={styles.title}>{t('authOnboardingSetup.modulesTitle')}</Text>
      <Text style={styles.subtitle}>{t('authOnboardingSetup.modulesSubtitle')}</Text>

      {/* Métrés is switched on later, from Paramètres › Modules. */}
      {/* Modules outside the plan are not shown at all. */}
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{t('authOnboardingSetup.companyMenuTitle')}</Text>
        <Text style={styles.sectionCount}>{`${onCount} / ${shown.length}`}</Text>
      </View>
      <View style={styles.panel}>
        {shown.map((m, i) => {
          const active = isModuleEnabled(enabledModules, m.key);
          return (
            <Pressable key={m.key} onPress={() => onToggle(m.key)} style={[styles.row, i > 0 && styles.rowSep]}>
              <Feather name={MODULE_ICONS[m.key]} size={17} color={active ? colors.primary : colors.textMuted} style={{ marginTop: 2 }} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.moduleLabel}>{t(`modules.${m.key}.label` as any)}</Text>
                <Text style={styles.moduleDesc}>{t(`modules.${m.key}.description` as any)}</Text>
              </View>
              <Switch value={active} onChange={() => onToggle(m.key)} />
            </Pressable>
          );
        })}
      </View>

      {/* the tools of each chantier, kept as the default for new ones */}
      <View style={[styles.sectionHead, { marginTop: spacing.xl }]}>
        <Text style={styles.sectionTitle}>{t('authOnboardingSetup.projectToolsTitle')}</Text>
      </View>
      <Text style={styles.sectionText}>{t('authOnboardingSetup.projectToolsSubtitle')}</Text>
      <ProjectToolsPicker organization={organization} plan={plan ?? null} value={projectTools} onChange={onProjectTools} />
      <Text style={[styles.hint, { marginTop: spacing.sm }]}>{t('authOnboardingSetup.modulesChangeLaterHint')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: spacing.sm },
  sectionTitle: { ...sans, fontSize: 15, fontWeight: '600', color: site.ink },
  sectionCount: { fontSize: fontSize.xs, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  sectionText: { ...sans, fontSize: 13, color: site.muted, lineHeight: 20, marginBottom: spacing.md },
  panel: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: 14, paddingHorizontal: spacing.md },
  rowSep: { borderTopWidth: 1, borderTopColor: colors.border },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, marginTop: spacing.xl, paddingTop: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border },
  container: {
    flexGrow: 1,
    padding: spacing.xl,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
    justifyContent: 'center',
  },
  stepIconWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    marginBottom: spacing.xl,
  },
  progressSegment: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressDot: {
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressDotActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  progressDotDone: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  progressDotText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
  },
  progressDotTextActive: {
    color: colors.primary,
  },
  progressLine: {
    width: 32,
    height: 2,
    backgroundColor: colors.border,
    marginHorizontal: 2,
  },
  progressLineDone: {
    backgroundColor: colors.primary,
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
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
    lineHeight: 23,
    textAlign: 'center',
  },
  fieldLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginBottom: spacing.sm,
    fontWeight: '500',
  },
  hint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
  errorHint: {
    fontSize: fontSize.xs,
    color: colors.danger,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  sectionDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  sectionDividerText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  row2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  row2Item: {
    flexGrow: 1,
    flexBasis: 160,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  logoPreview: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
  },
  logoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  logoButton: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  logoButtonText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.text,
  },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  colorSwatch: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorSwatchActive: {
    borderColor: colors.text,
  },
  analyzeLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: -spacing.sm,
    marginBottom: spacing.lg,
  },
  analyzeLinkText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.primary,
  },
  moduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  moduleCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  moduleCardGated: {
    opacity: 0.55,
  },
  moduleIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleIconActive: {
    backgroundColor: colors.primary,
  },
  moduleLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  moduleDesc: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
    lineHeight: 17,
  },
  moduleGatedHint: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.primary,
    marginTop: spacing.xs,
  },
  moduleCheck: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleCheckActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  recapCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  recapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  recapLabel: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  recapEdit: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.primary,
  },
  recapValue: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  recapValueMuted: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginTop: 2,
  },
  errorText: {
    color: colors.danger,
    fontSize: fontSize.sm,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: spacing.md,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  backBtnText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontWeight: '600',
  },
  skipText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
});
