import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../../lib/auth-context';
import { supabase } from '../../../lib/supabase';
import { Button, PageHeader, AppScreen } from '../../../components/ui';
import { PROJECT_MODULE_PLAN_GATED, defaultProjectModules, projectModulesFor, isModuleEnabled, type ModuleKey } from '../../../lib/modules';
import { useTranslation } from '../../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import { listFolders, suggestReference } from '../../../lib/projectFolders';
import { listClients } from '../../../lib/api/clients';
import { EMPTY_PROJECT_INFO, ProjectInfoForm, projectInfoRow, type ProjectInfo } from '../../../components/chantier/ProjectInfoForm';
import { MandateBillingForm, mandateBillingRow, type MandateBilling } from '../../../components/chantier/MandateBillingForm';
import { RegularVisitsForm, checkVisits, emptyRegularVisits, firstVisitDate, visitsRule, type RegularVisits } from '../../../components/chantier/RegularVisitsForm';
import { createPlanningEvent } from '../../../lib/api/planning';
import type { Client, Plan, ProjectFolder } from '../../../lib/types';
import { TeamLinkCard } from '../../../components/team/TeamLinkCard';
import { teamCopy } from '../../../lib/team/copy';

type Kind = 'once' | 'regular';

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}


export default function NewChantierScreen() {
  const { t } = useTranslation();
  const { organization, user, role } = useAuth();
  const isAdmin = role === 'owner' || role === 'admin';
  const tc = teamCopy();
  // « Qui travaille sur ce chantier ? »: after the company's first chantier,
  // while the administrator is still alone in the team.
  const [askTeam, setAskTeam] = useState(false);
  const [firstChantier, setFirstChantier] = useState(false);
  const params = useLocalSearchParams<{ folder?: string; kind?: string }>();
  // Asked first: a one-off job, or a regular mandate (cleaning, upkeep…)
  // whose visits are planned and whose facture is prepared every month.
  const [kind, setKind] = useState<Kind | null>(params.kind === 'regular' ? 'regular' : params.kind === 'once' ? 'once' : null);
  const [visits, setVisits] = useState<RegularVisits>(() => emptyRegularVisits(todayIso(), user?.id));
  const [billing, setBilling] = useState<MandateBilling>({ mode: 'hour', rate: '', hoursPerVisit: '', label: '', note: '' });
  const [members, setMembers] = useState<{ user_id: string; full_name: string | null }[]>([]);
  const [info, setInfo] = useState<ProjectInfo>(EMPTY_PROJECT_INFO);
  const [folders, setFolders] = useState<ProjectFolder[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [suggestion, setSuggestion] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [plan, setPlan] = useState<Plan | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  // The company's default tools (sign-up / Paramètres › Modules).
  const defaultModules = defaultProjectModules(organization);
  const [enabledModules, setEnabledModules] = useState<string[]>(defaultModules);
  const [savingModules, setSavingModules] = useState(false);

  // the folder the user was in (Chantiers › 2026 › …), set after mount
  useEffect(() => {
    if (params.folder) setInfo((v) => ({ ...v, folder_id: String(params.folder) }));
  }, [params.folder]);

  useEffect(() => {
    if (!organization) return;
    listFolders(organization.id).then(setFolders);
    listClients(organization.id).then(setClients).catch(() => setClients([]));
    supabase
      .from('organization_members')
      .select('user_id, full_name')
      .eq('organization_id', organization.id)
      .order('created_at')
      .then(({ data }) => setMembers((data ?? []) as any));
    supabase
      .from('projects')
      .select('reference')
      .eq('organization_id', organization.id)
      .not('reference', 'is', null)
      .then(({ data }) => setSuggestion(suggestReference((data ?? []).map((r) => r.reference))));
  }, [organization?.id]);

  // The signed-in person goes to the visits by default (the session can
  // arrive after the first render).
  useEffect(() => {
    if (user?.id) setVisits((v) => (v.memberUserIds.length ? v : { ...v, memberUserIds: [user.id] }));
  }, [user?.id]);

  useEffect(() => {
    if (!organization) return;
    supabase.from('plans').select('*').eq('id', organization.plan_id).single().then(({ data }) => setPlan(data ?? null));
  }, [organization?.plan_id]);

  function isPlanGated(key: ModuleKey): boolean {
    const field = PROJECT_MODULE_PLAN_GATED[key];
    if (!field || !plan) return false;
    return !plan[field];
  }

  function toggleModule(key: ModuleKey) {
    if (isPlanGated(key)) return;
    setEnabledModules((prev) => (isModuleEnabled(prev, key) ? prev.filter((m) => m !== key) : [...prev, key]));
  }

  async function confirmModules() {
    if (createdId) {
      setSavingModules(true);
      await supabase.from('projects').update({ enabled_modules: enabledModules }).eq('id', createdId);
      setSavingModules(false);
      if (firstChantier) {
        setAskTeam(true);
        return;
      }
      router.replace(`/(app)/chantiers/${createdId}`);
    }
  }

  async function handleCreate() {
    if (!organization) return;
    if (!info.name.trim()) {
      setError(t('newChantier.nameRequired'));
      return;
    }
    const regular = kind === 'regular';
    if (regular) {
      const visitsError = checkVisits(visits);
      if (visitsError) {
        setError(t(`newChantier.${visitsError}`));
        return;
      }
      if (!mandateBillingRow(billing).billing_rate) {
        setError(t('newChantier.rateRequired'));
        return;
      }
    }
    setError(null);
    setLoading(true);
    const firstVisit = regular ? firstVisitDate(visits) : null;
    const { data, error } = await supabase
      .from('projects')
      .insert({
        organization_id: organization.id,
        ...projectInfoRow(info),
        ...(regular ? { ...mandateBillingRow(billing), start_date: info.start_date ?? firstVisit } : {}),
        created_by: user?.id,
      })
      .select()
      .single();
    if (error) {
      setLoading(false);
      setError(error.message);
      return;
    }
    if (regular && firstVisit) {
      const { error: planningError } = await createPlanningEvent(organization.id, user?.id, {
        title: info.name.trim(),
        projectId: data.id,
        memberUserIds: visits.memberUserIds,
        startsOn: firstVisit,
        endsOn: firstVisit,
        startTime: visits.startTime,
        endTime: visits.endTime,
        isPrivate: false,
        note: '',
        recurrence: visitsRule(visits),
      });
      if (planningError) {
        setLoading(false);
        setError(planningError);
        return;
      }
    }
    if (isAdmin && members.length <= 1) {
      const { count } = await supabase
        .from('projects')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organization.id);
      setFirstChantier((count ?? 0) <= 1);
    }
    setLoading(false);
    // The row already has the DB default enabled_modules — this step just
    // lets the user customize it for this specific chantier before entering it.
    setEnabledModules(defaultModules);
    setCreatedId(data.id);
  }

  return (
    <AppScreen style={{ padding: spacing.xl }}>
      <ScrollView style={{ flex: 1 }}>
        <PageHeader title={t('newChantier.title')} backTo={params.folder ? (`/(app)/chantiers?folder=${params.folder}` as never) : '/(app)/chantiers'} />

        <View style={{ width: '100%', maxWidth: 860, alignSelf: 'center', gap: spacing.lg, paddingBottom: spacing.xxl }}>
          <View>
            <Text style={styles.kindTitle}>{t('newChantier.kindTitle')}</Text>
            <View style={styles.kindRow}>
              {(['once', 'regular'] as const).map((k) => {
                const on = kind === k;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setKind(k)}
                    style={[styles.kindCard, on && styles.kindCardActive]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                  >
                    <View style={[styles.kindIcon, on && styles.kindIconActive]}>
                      <Feather name={k === 'once' ? 'flag' : 'repeat'} size={18} color={on ? '#fff' : colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.kindLabel}>{t(k === 'once' ? 'newChantier.kindOnce' : 'newChantier.kindRegular')}</Text>
                      <Text style={styles.kindHint}>{t(k === 'once' ? 'newChantier.kindOnceHint' : 'newChantier.kindRegularHint')}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {kind ? (
            <>
              <ProjectInfoForm value={info} onChange={(patch) => setInfo((v) => ({ ...v, ...patch }))} folders={folders} clients={clients} suggestion={suggestion} hideDates={kind === 'regular'} />
              {kind === 'regular' ? (
                <>
                  <View>
                    <Text style={styles.sectionTitle}>{t('newChantier.visitsTitle')}</Text>
                    <Text style={styles.sectionHint}>{t('newChantier.visitsHint')}</Text>
                    <RegularVisitsForm value={visits} onChange={(patch) => setVisits((v) => ({ ...v, ...patch }))} members={members} />
                  </View>
                  <View>
                    <Text style={styles.sectionTitle}>{t('newChantier.billingTitle')}</Text>
                    <Text style={styles.sectionHint}>{t('newChantier.billingHint')}</Text>
                    <MandateBillingForm value={billing} onChange={(patch) => setBilling((v) => ({ ...v, ...patch }))} editable creating />
                  </View>
                </>
              ) : null}
              {error ? <Text style={{ color: colors.danger, fontSize: fontSize.sm }}>{error}</Text> : null}
              <Button title={kind === 'regular' ? t('newChantier.createRegular') : t('newChantier.create')} icon="check" onPress={handleCreate} loading={loading} />
            </>
          ) : null}
        </View>
      </ScrollView>

      <Modal visible={!!createdId && !askTeam} animationType="fade" transparent onRequestClose={confirmModules}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{t('newChantier.modulesTitle')}</Text>
            <Text style={styles.sheetSubtitle}>{t('newChantier.modulesSubtitle')}</Text>
            <ScrollView contentContainerStyle={styles.sheetList}>
              {projectModulesFor(organization).map((m) => {
                const gated = isPlanGated(m.key);
                return (
                  <View key={m.key} style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowLabel}>{t(`modules.${m.key}.label` as any)}</Text>
                      <Text style={styles.rowDesc}>{t(`modules.${m.key}.description` as any)}</Text>
                      {gated ? <Text style={styles.upgradeHint}>{t('newChantier.modulePlanGatedHint')}</Text> : null}
                    </View>
                    <Switch
                      value={!gated && isModuleEnabled(enabledModules, m.key)}
                      onValueChange={() => toggleModule(m.key)}
                      disabled={gated}
                      trackColor={{ false: colors.border, true: colors.primary }}
                      thumbColor="#fff"
                    />
                  </View>
                );
              })}
            </ScrollView>
            <Button title={t('newChantier.continue')} icon="check" onPress={confirmModules} loading={savingModules} style={{ marginTop: spacing.lg }} />
          </View>
        </View>
      </Modal>

      <Modal visible={askTeam} animationType="fade" transparent onRequestClose={() => router.replace(`/(app)/chantiers/${createdId}`)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <ScrollView>
              <Text style={styles.sheetTitle}>{tc.workTitle}</Text>
              <Text style={[styles.sheetSubtitle, { marginBottom: spacing.lg }]}>{tc.workText}</Text>
              {organization ? (
                <TeamLinkCard
                  bare
                  organizationId={organization.id}
                  organizationName={organization.name}
                  userId={user?.id}
                  atCapacity={plan?.max_members != null && members.length >= plan.max_members}
                />
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg }}>
                <Button title={tc.workEmail} icon="mail" variant="secondary" onPress={() => router.replace('/(app)/compte/equipe?tab=invites' as never)} />
                <Pressable onPress={() => router.replace(`/(app)/chantiers/${createdId}`)} style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm, justifyContent: 'center' }}>
                  <Text style={{ color: colors.textMuted, fontWeight: '600', fontSize: fontSize.sm }}>{tc.workLater}</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  kindTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  kindRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  kindCard: {
    flex: 1,
    minWidth: 260,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  kindCardActive: { borderColor: colors.primary, borderWidth: 2, padding: spacing.lg - 1 },
  kindIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt },
  kindIconActive: { backgroundColor: colors.primary },
  kindLabel: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  kindHint: { fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 19, marginTop: 2 },
  sectionTitle: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text, marginBottom: spacing.xs },
  sectionHint: { fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 19, marginBottom: spacing.md },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 20, 18, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '85%',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
  },
  sheetTitle: {
    fontSize: fontSize.xl,
    fontWeight: '800',
    color: colors.text,
  },
  sheetSubtitle: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
    lineHeight: 19,
  },
  sheetList: {
    gap: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowLabel: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  rowDesc: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
  },
  upgradeHint: {
    fontSize: fontSize.xs,
    color: colors.primary,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
});
