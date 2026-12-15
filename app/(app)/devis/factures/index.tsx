import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../../../../lib/auth-context';
import { factureSubtotals } from '../../../../lib/api/subtotals';
import { supabase } from '../../../../lib/supabase';
import { sendFactureReminder, recomputeFactureDepositDeduction, addLateFeeToFacture } from '../../../../lib/api/factures';
import { getBexioSyncDirectionsByLocalId, type BexioSyncDirection } from '../../../../lib/api/integrations';
import { generatePaymentReference } from '../../../../lib/qrReference';
import { confirm } from '../../../../lib/confirm';
import { Card, EmptyState, LoadingScreen, PageHeader, AppScreen, StatusBadge, HeaderAction, ChipRow } from '../../../../components/ui';
import { MandateInvoicesModal } from '../../../../components/MandateInvoicesModal';
import { RowActionMenu } from '../../../../components/RowActionMenu';
import { PageSettings } from '../../../../components/PageSettings';
import { formatDate, useTranslation } from '../../../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../../../lib/theme';
import type { Facture } from '../../../../lib/types';
import { formatChf as fmtChf } from '../../../../lib/tenders/numbers';

type FilterKey = 'all' | 'overdue' | 'pending' | 'paid' | 'draft';
type SortKey = 'priority' | 'issued' | 'due';

const SORTS: { key: SortKey; labelKey: 'facturesList.sortPriority' | 'facturesList.sortIssued' | 'facturesList.sortDue' }[] = [
  { key: 'priority', labelKey: 'facturesList.sortPriority' },
  { key: 'issued', labelKey: 'facturesList.sortIssued' },
  { key: 'due', labelKey: 'facturesList.sortDue' },
];

const REMINDERS_ENABLED = true;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function isUnsettled(facture: Facture): boolean {
  return facture.status === 'ready' || facture.status === 'sent' || facture.status === 'partial';
}

function isOverdue(facture: Facture): boolean {
  return isUnsettled(facture) && facture.due_date < todayIso();
}

function isPending(facture: Facture): boolean {
  return isUnsettled(facture) && facture.due_date >= todayIso();
}

function isPaidThisMonth(facture: Facture): boolean {
  if (facture.status !== 'paid' || !facture.paid_at) return false;
  const now = new Date();
  const paidAt = new Date(facture.paid_at);
  return paidAt.getFullYear() === now.getFullYear() && paidAt.getMonth() === now.getMonth();
}

// Sorted so the dashboard reads as a worklist rather than a plain log:
// what's overdue floats to the top (soonest-overdue first), then what's
// still pending by due date, then everything else by recency.
function sortPriority(f: Facture): number {
  if (isOverdue(f)) return 0;
  if (isPending(f)) return 1;
  if (f.status === 'draft') return 2;
  if (f.status === 'paid') return 3;
  return 4;
}

function sortFactures(list: Facture[]): Facture[] {
  return [...list].sort((a, b) => {
    const pa = sortPriority(a);
    const pb = sortPriority(b);
    if (pa !== pb) return pa - pb;
    if (pa <= 1) return a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0;
    return a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0;
  });
}

function applySort(list: Facture[], sort: SortKey): Facture[] {
  switch (sort) {
    case 'issued':
      return [...list].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
    case 'due':
      return [...list].sort((a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0));
    default:
      return sortFactures(list);
  }
}

function matchesFilter(f: Facture, filter: FilterKey): boolean {
  switch (filter) {
    case 'overdue':
      return isOverdue(f);
    case 'pending':
      return isPending(f);
    case 'paid':
      return f.status === 'paid';
    case 'draft':
      return f.status === 'draft';
    default:
      return true;
  }
}

function relativeReminder(iso: string, t: ReturnType<typeof useTranslation>['t']): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return t('facturesList.remindToday');
  if (days === 1) return t('facturesList.remindYesterday');
  return t('facturesList.remindDaysAgo', { days });
}

// Last list per organization, kept while the app is open (see load()).
const facturesCache = new Map<string, { factures: Facture[]; totals: Record<string, number>; projects: { id: string; name: string }[] }>();

export default function FacturesListScreen() {
  const { t } = useTranslation();
  const { organization, role } = useAuth();
  const router = useRouter();
  const [factures, setFactures] = useState<Facture[]>([]);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [bexioDirections, setBexioDirections] = useState<Map<string, BexioSyncDirection>>(new Map());
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [sort, setSort] = useState<SortKey>('priority');
  const [search, setSearch] = useState('');
  const [openProjectId, setOpenProjectId] = useState<string | null>(null);
  const [remindingId, setRemindingId] = useState<string | null>(null);
  const [reminderError, setReminderError] = useState<string | null>(null);

  // Overdue reminders only — before the due date, "pas de souci", straight
  // to sendFactureReminder like before. Once overdue, offer to add a late
  // fee (percent of the outstanding balance, or a flat CHF amount) to the
  // facture before it's sent, instead of silently sending as-is every time.
  const [mandateModal, setMandateModal] = useState(false);
  const [feeModalFor, setFeeModalFor] = useState<Facture | null>(null);
  const [feeType, setFeeType] = useState<'percent' | 'fixed'>('percent');
  const [feeValue, setFeeValue] = useState('');
  const [feeSaving, setFeeSaving] = useState(false);
  const [feeError, setFeeError] = useState<string | null>(null);
  const isAdmin = role === 'owner' || role === 'admin';

  const load = useCallback(async () => {
    if (!organization) return;
    // Back on the tab: show the last list at once and refresh it quietly;
    // the full-screen spinner is only for the very first load.
    const cached = facturesCache.get(organization.id);
    if (cached) {
      setFactures(cached.factures);
      setTotals(cached.totals);
      setProjects(cached.projects);
      setLoading(false);
    }
    const [{ data: fData }, { data: projectsData }, directions] = await Promise.all([
      supabase.from('factures').select('*').eq('organization_id', organization.id).order('created_at', { ascending: false }),
      supabase.from('projects').select('id, name').eq('organization_id', organization.id),
      getBexioSyncDirectionsByLocalId(organization.id, 'facture'),
    ]);
    const list = fData ?? [];
    // One call for every subtotal, computed in the database.
    const subtotals = await factureSubtotals(list.map((f) => f.id));
    const withVat: Record<string, number> = {};
    for (const f of list) withVat[f.id] = (subtotals[f.id] ?? 0) * (1 + Number(f.vat_rate) / 100);
    setFactures(list);
    setProjects(projectsData ?? []);
    setBexioDirections(directions);
    setTotals(withVat);
    facturesCache.set(organization.id, { factures: list, totals: withVat, projects: projectsData ?? [] });
    setLoading(false);
  }, [organization]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const projectNames = useMemo(() => Object.fromEntries(projects.map((p) => [p.id, p.name])), [projects]);

  const kpis = useMemo(() => {
    let overdueSum = 0;
    let overdueCount = 0;
    let pendingSum = 0;
    let pendingCount = 0;
    let paidSum = 0;
    let draftCount = 0;
    let mandateDraftCount = 0;
    for (const f of factures) {
      const amount = totals[f.id] ?? 0;
      if (isOverdue(f)) {
        overdueSum += amount;
        overdueCount += 1;
      } else if (isPending(f)) {
        pendingSum += amount;
        pendingCount += 1;
      }
      if (isPaidThisMonth(f)) paidSum += amount;
      if (f.status === 'draft') draftCount += 1;
      if (f.status === 'draft' && (f as any).billing_period) mandateDraftCount += 1;
    }
    return { overdueSum, overdueCount, pendingSum, pendingCount, paidSum, draftCount, mandateDraftCount };
  }, [factures, totals]);

  const searchActive = search.trim().length > 0;

  const searchResults = useMemo(() => {
    if (!searchActive) return [];
    const byStatus = factures.filter((f) => matchesFilter(f, filter));
    const sorted = applySort(byStatus, sort);
    const query = search.trim();
    const queryAlnum = query.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const lowerQuery = query.toLowerCase();
    return sorted.filter((f) => {
      if (f.number?.toLowerCase().includes(lowerQuery)) return true;
      if (f.client_name?.toLowerCase().includes(lowerQuery)) return true;
      const projectName = f.project_id ? projectNames[f.project_id] : null;
      if (projectName?.toLowerCase().includes(lowerQuery)) return true;
      const ref = generatePaymentReference(organization?.iban, f.id);
      if (ref && queryAlnum.length >= 6 && ref.reference.includes(queryAlnum)) return true;
      return false;
    });
  }, [searchActive, factures, filter, sort, search, organization?.iban, projectNames]);

  const referenceMatch = useMemo(() => {
    const queryAlnum = search.trim().replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (queryAlnum.length < 18) return null;
    return factures.find((f) => generatePaymentReference(organization?.iban, f.id)?.reference === queryAlnum) ?? null;
  }, [factures, search, organization?.iban]);

  // Tree view: factures without a chantier float loose at the root, every
  // chantier that has at least one facture becomes a folder you tap into —
  // same idea as the devis list, so both read the same way.
  const filteredByChip = useMemo(() => factures.filter((f) => matchesFilter(f, filter)), [factures, filter]);
  const unassigned = useMemo(
    () => applySort(filteredByChip.filter((f) => !f.project_id), sort),
    [filteredByChip, sort],
  );
  const folders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of filteredByChip) {
      if (!f.project_id) continue;
      counts.set(f.project_id, (counts.get(f.project_id) ?? 0) + 1);
    }
    return projects
      .filter((p) => counts.has(p.id))
      .map((p) => ({ id: p.id, name: p.name, count: counts.get(p.id) ?? 0 }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, [filteredByChip, projects]);

  const openProject = openProjectId ? projects.find((p) => p.id === openProjectId) ?? null : null;
  const openProjectFactures = useMemo(
    () => (openProjectId ? applySort(filteredByChip.filter((f) => f.project_id === openProjectId), sort) : []),
    [filteredByChip, openProjectId, sort],
  );

  async function handleRemind(facture: Facture) {
    if (remindingId) return;
    setReminderError(null);
    setRemindingId(facture.id);
    const { sent, error } = await sendFactureReminder(facture.id);
    setRemindingId(null);
    if (!sent) {
      setReminderError(error ?? t('facturesList.reminderSendError'));
      return;
    }
    load();
  }

  function openRemind(facture: Facture) {
    if (isOverdue(facture)) {
      setFeeError(null);
      setFeeType('percent');
      setFeeValue('');
      setFeeModalFor(facture);
    } else {
      handleRemind(facture);
    }
  }

  function closeFeeModal() {
    if (feeSaving) return;
    setFeeModalFor(null);
  }

  async function handleSendWithoutFee() {
    if (!feeModalFor) return;
    const facture = feeModalFor;
    setFeeModalFor(null);
    await handleRemind(facture);
  }

  async function handleAddFeeAndSend() {
    if (!feeModalFor) return;
    const value = Number(feeValue.replace(',', '.'));
    if (!feeValue.trim() || Number.isNaN(value) || value <= 0) {
      setFeeError(t('facturesList.feeValueRequired'));
      return;
    }
    setFeeSaving(true);
    setFeeError(null);
    const { error } = await addLateFeeToFacture(feeModalFor.id, feeType, value);
    if (error) {
      setFeeSaving(false);
      setFeeError(error);
      return;
    }
    const facture = feeModalFor;
    setFeeSaving(false);
    setFeeModalFor(null);
    await handleRemind(facture);
  }

  function handleDuplicate(id: string) {
    router.push(`/(app)/devis/factures/new?duplicateFromId=${id}`);
  }

  async function handleDelete(item: Facture) {
    const ok = await confirm(
      t('facturesList.deleteConfirmTitle'),
      t('facturesList.deleteConfirmBody', { number: item.number ?? '', client: item.client_name }),
    );
    if (!ok) return;
    setReminderError(null);
    const { error } = await supabase.from('factures').delete().eq('id', item.id);
    if (error) {
      setReminderError(error.message);
      return;
    }
    if (item.is_deposit && item.devis_id) await recomputeFactureDepositDeduction(item.devis_id);
    load();
  }

  const filters: { key: FilterKey; label: string; count: number }[] = [
    { key: 'all', label: t('facturesList.filterAll'), count: factures.length },
    { key: 'overdue', label: t('facturesList.filterOverdue'), count: kpis.overdueCount },
    { key: 'pending', label: t('facturesList.filterPending'), count: kpis.pendingCount },
    { key: 'paid', label: t('facturesList.filterPaid'), count: factures.filter((f) => f.status === 'paid').length },
    { key: 'draft', label: t('facturesList.filterDraft'), count: kpis.draftCount },
  ];

  function FactureRow({ item }: { item: Facture }) {
    const overdue = isOverdue(item);
    const canRemind = isAdmin && isUnsettled(item) && !!item.client_email;
    const showRemindRow = isAdmin && isUnsettled(item);
    const amount = totals[item.id] ?? 0;
    const bexioDirection = bexioDirections.get(item.id);
    return (
      <View style={styles.cardWrap}>
        <Card style={styles.card}>
          <Pressable style={styles.cardTop} onPress={() => router.push(`/(app)/devis/factures/${item.id}`)}>
            <View style={styles.cardBody}>
              <View style={styles.row}>
                <View style={styles.numberGroup}>
                  <Text style={styles.number}>{item.number}</Text>
                  {item.is_deposit ? (
                    <View style={styles.depositBadge}>
                      <Text style={styles.depositBadgeText}>{t('facturesList.deposit')}</Text>
                    </View>
                  ) : null}
                  {bexioDirection ? (
                    <View style={styles.bexioTag}>
                      <Feather name={bexioDirection === 'pull' ? 'download' : 'upload'} size={10} color={colors.success} />
                    </View>
                  ) : null}
                </View>
                <StatusBadge status={item.status} />
              </View>
              <Text style={styles.client}>{item.client_name}</Text>
              {!openProject && item.project_id && projectNames[item.project_id] ? (
                <View style={styles.projectRow}>
                  <Feather name="layers" size={11} color={colors.textMuted} />
                  <Text style={styles.projectText}>{projectNames[item.project_id]}</Text>
                </View>
              ) : null}
              <View style={styles.metaRow}>
                <Text style={[styles.meta, overdue && styles.overdue]}>
                  {overdue ? t('facturesList.overduePrefix') : ''}
                  {t('facturesList.dueDate', { date: formatDate(item.due_date) })}
                </Text>
                <Text style={styles.amount}>CHF {fmtChf(amount)}</Text>
              </View>
            </View>
            <Feather name="chevron-right" size={18} color={colors.textMuted} />
          </Pressable>
          {REMINDERS_ENABLED && canRemind ? (
            <View style={styles.remindRow}>
              {item.last_reminded_at ? (
                <Text style={styles.remindHint}>{relativeReminder(item.last_reminded_at, t)}</Text>
              ) : (
                <View />
              )}
              <Pressable
                onPress={() => openRemind(item)}
                disabled={remindingId === item.id}
                style={[styles.remindButton, overdue && styles.remindButtonUrgent]}
              >
                {remindingId === item.id ? (
                  <ActivityIndicator size="small" color={overdue ? '#fff' : colors.primary} />
                ) : (
                  <>
                    <Feather name="mail" size={12} color={overdue ? '#fff' : colors.primary} />
                    <Text style={[styles.remindButtonText, overdue && styles.remindButtonTextUrgent]}>{t('facturesList.remindButton')}</Text>
                  </>
                )}
              </Pressable>
            </View>
          ) : !REMINDERS_ENABLED && showRemindRow ? (
            <View style={styles.remindRow}>
              <Text style={styles.remindHint}>{t('facturesList.remindHintEmail')}</Text>
              <View style={styles.remindSoonBadge}>
                <Feather name="clock" size={11} color={colors.textMuted} />
                <Text style={styles.remindSoonText}>{t('facturesList.remindSoon')}</Text>
              </View>
            </View>
          ) : null}
        </Card>
        <View style={styles.cardMenu}>
          <RowActionMenu
            actions={[
              { key: 'duplicate', icon: 'copy', label: t('facturesList.duplicate'), onPress: () => handleDuplicate(item.id) },
              ...(isAdmin
                ? [{ key: 'delete', icon: 'trash-2' as const, label: t('facturesList.delete'), danger: true, onPress: () => handleDelete(item) }]
                : []),
            ]}
          />
        </View>
      </View>
    );
  }

  const listToShow = openProject ? openProjectFactures : searchActive ? searchResults : null;

  return (
    <>
    <AppScreen style={{ padding: spacing.xl }}>
      <View style={styles.container}>
        {openProject ? (
          <>
            <Pressable onPress={() => setOpenProjectId(null)} style={styles.backRow} hitSlop={8}>
              <Feather name="arrow-left" size={16} color={colors.textMuted} />
              <Text style={styles.backText}>{t('facturesList.allFactures')}</Text>
            </Pressable>
            <PageHeader title={openProject.name} />
          </>
        ) : (
          <>
            <PageHeader
              title={t('facturesList.title')}
              backTo="/(app)"
              subtitle={t('facturesList.subtitle')}
              right={
                isAdmin ? (
                  <>
                    <RowActionMenu
                      actions={[
                        { key: 'import', icon: 'upload-cloud', label: t('appActions.importStatement'), onPress: () => router.push('/(app)/devis/factures/import-releve') },
                        { key: 'payments', icon: 'send', label: t('appActions.payments'), onPress: () => router.push('/(app)/devis/factures/paiements' as any) },
                        { key: 'vat', icon: 'percent', label: t('appActions.vat'), onPress: () => router.push('/(app)/compta') },
                        { key: 'mandates', icon: 'repeat', label: t('mandateBilling.prepareButton'), onPress: () => setMandateModal(true) },
                      ]}
                    />
                    <PageSettings page="factures" />
                    <HeaderAction title={t('appActions.newFacture')} onPress={() => router.push('/(app)/devis/factures/new')} />
                  </>
                ) : undefined
              }
            />
          </>
        )}

        {loading ? (
          <LoadingScreen />
        ) : (
          <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }} showsVerticalScrollIndicator={false}>
            {!openProject ? (
              <View style={{ gap: spacing.md }}>
                {kpis.mandateDraftCount > 0 ? (
                  <Pressable onPress={() => setFilter('draft')} style={styles.mandateBanner}>
                    <Feather name="repeat" size={15} color={colors.primary} />
                    <Text style={styles.mandateBannerText}>{t('mandateBilling.draftBanner', { count: kpis.mandateDraftCount })}</Text>
                    <Feather name="chevron-right" size={15} color={colors.textMuted} />
                  </Pressable>
                ) : null}
                <View style={[styles.kpiGrid, { flexDirection: 'row', flexWrap: 'wrap' }]}>
                  <KpiTile label={t('facturesList.kpiOverdue')} amount={kpis.overdueSum} count={kpis.overdueCount} tone="danger" icon="alert-triangle" />
                  <KpiTile label={t('facturesList.kpiPending')} amount={kpis.pendingSum} count={kpis.pendingCount} tone="primary" icon="clock" />
                  <KpiTile label={t('facturesList.kpiPaidThisMonth')} amount={kpis.paidSum} tone="success" icon="check-circle" />
                  <KpiTile label={t('facturesList.kpiDraft')} count={kpis.draftCount} tone="muted" icon="file-text" hideAmount />
                </View>

                <View style={styles.searchRow}>
                  <Feather name="search" size={15} color={colors.textMuted} />
                  <TextInput
                    value={search}
                    onChangeText={setSearch}
                    placeholder={t('facturesList.searchPlaceholder')}
                    placeholderTextColor={colors.textMuted}
                    style={styles.searchInput}
                    autoCapitalize="none"
                  />
                  {search ? (
                    <Pressable onPress={() => setSearch('')} hitSlop={8}>
                      <Feather name="x" size={15} color={colors.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
                {referenceMatch ? (
                  <Pressable style={styles.matchBanner} onPress={() => router.push(`/(app)/devis/factures/${referenceMatch.id}`)}>
                    <Feather name="check-circle" size={16} color={colors.success} />
                    <Text style={styles.matchBannerText}>
                      {t('facturesList.matchBanner', { number: referenceMatch.number, client: referenceMatch.client_name })}
                    </Text>
                    <Feather name="chevron-right" size={16} color={colors.success} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            <ChipRow style={styles.filterRow}>
              {filters.map((f) => (
                <Pressable key={f.key} onPress={() => setFilter(f.key)} style={[styles.filterChip, filter === f.key && styles.filterChipActive]}>
                  <Text style={[styles.filterChipText, filter === f.key && styles.filterChipTextActive]}>
                    {f.label} · {f.count}
                  </Text>
                </Pressable>
              ))}
            </ChipRow>

            <ChipRow style={styles.sortRow}>
              <Text style={styles.sortLabel}>{t('facturesList.sortLabel')}</Text>
              {SORTS.map((s) => (
                <Pressable key={s.key} onPress={() => setSort(s.key)} style={[styles.sortChip, sort === s.key && styles.sortChipActive]}>
                  <Text style={[styles.sortChipText, sort === s.key && styles.sortChipTextActive]}>{t(s.labelKey)}</Text>
                </Pressable>
              ))}
            </ChipRow>

            {reminderError ? <Text style={styles.reminderError}>{reminderError}</Text> : null}

            {listToShow ? (
              listToShow.length === 0 ? (
                <EmptyState
                  title={t('facturesList.emptyTitle')}
                  subtitle={openProject ? t('facturesList.emptyProjectFilterSubtitle') : t('facturesList.emptySearchSubtitle')}
                />
              ) : (
                <View style={{ gap: spacing.md }}>
                  {listToShow.map((item) => (
                    <FactureRow key={item.id} item={item} />
                  ))}
                </View>
              )
            ) : factures.length === 0 ? (
              <EmptyState title={t('facturesList.emptyTitle')} subtitle={t('facturesList.emptyGlobalSubtitle')} />
            ) : (
              <>
                {unassigned.length > 0 ? (
                  <View style={{ gap: spacing.md }}>
                    <Text style={styles.sectionTitle}>{t('facturesList.unassigned')}</Text>
                    {unassigned.map((item) => (
                      <FactureRow key={item.id} item={item} />
                    ))}
                  </View>
                ) : null}
                {folders.length > 0 ? (
                  <View style={{ gap: spacing.sm }}>
                    <Text style={styles.sectionTitle}>{t('facturesList.projects')}</Text>
                    {folders.map((f) => (
                      <Pressable key={f.id} onPress={() => setOpenProjectId(f.id)}>
                        <Card style={styles.folderCard}>
                          <View style={styles.folderIcon}>
                            <Feather name="folder" size={18} color={colors.primary} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.folderName}>{f.name}</Text>
                            <Text style={styles.folderCount}>{t('facturesList.countSuffix', { count: f.count })}</Text>
                          </View>
                          <Feather name="chevron-right" size={18} color={colors.textMuted} />
                        </Card>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {unassigned.length === 0 && folders.length === 0 ? (
                  <EmptyState title={t('facturesList.emptyTitle')} subtitle={t('facturesList.emptyFilterSubtitle')} />
                ) : null}
              </>
            )}
          </ScrollView>
        )}
      </View>
    </AppScreen>
    {organization ? (
      <MandateInvoicesModal visible={mandateModal} organizationId={organization.id} onClose={() => setMandateModal(false)} onDone={load} />
    ) : null}

    <Modal visible={feeModalFor !== null} animationType="fade" transparent onRequestClose={closeFeeModal}>
      <View style={styles.feeBackdrop}>
        <View style={styles.feeSheet}>
          <Text style={styles.feeTitle}>{t('facturesList.feeModalTitle')}</Text>
          <Text style={styles.feeSubtitle}>{t('facturesList.feeModalSubtitle', { number: feeModalFor?.number ?? '' })}</Text>

          <View style={[styles.chips, { marginTop: spacing.md }]}>
            <Pressable onPress={() => setFeeType('percent')} style={[styles.feeChip, feeType === 'percent' && styles.feeChipActive]}>
              <Text style={[styles.feeChipText, feeType === 'percent' && styles.feeChipTextActive]}>{t('facturesList.feeTypePercent')}</Text>
            </Pressable>
            <Pressable onPress={() => setFeeType('fixed')} style={[styles.feeChip, feeType === 'fixed' && styles.feeChipActive]}>
              <Text style={[styles.feeChipText, feeType === 'fixed' && styles.feeChipTextActive]}>{t('facturesList.feeTypeFixed')}</Text>
            </Pressable>
          </View>
          <Text style={styles.feeHint}>
            {feeType === 'percent' ? t('facturesList.feePercentHint') : t('facturesList.feeFixedHint')}
          </Text>
          <TextInput
            style={styles.feeInput}
            value={feeValue}
            onChangeText={setFeeValue}
            keyboardType="numbers-and-punctuation"
            placeholder={feeType === 'percent' ? '5' : '30'}
            placeholderTextColor={colors.textMuted}
          />

          {feeError ? <Text style={styles.reminderError}>{feeError}</Text> : null}

          <Pressable onPress={handleAddFeeAndSend} disabled={feeSaving} style={[styles.feeButton, styles.feeButtonPrimary]}>
            {feeSaving ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.feeButtonPrimaryText}>{t('facturesList.feeAddAndSend')}</Text>}
          </Pressable>
          <Pressable onPress={handleSendWithoutFee} disabled={feeSaving} style={styles.feeButton}>
            <Text style={styles.feeButtonText}>{t('facturesList.feeSendWithout')}</Text>
          </Pressable>
          <Pressable onPress={closeFeeModal} disabled={feeSaving} style={styles.feeCancel}>
            <Text style={styles.feeCancelText}>{t('common.cancel')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
    </>
  );
}

const TONE_COLORS: Record<string, { fg: string; bg: string }> = {
  danger: { fg: colors.danger, bg: colors.dangerSoft },
  primary: { fg: colors.primary, bg: colors.primarySoft },
  success: { fg: colors.success, bg: colors.successSoft },
  muted: { fg: colors.textMuted, bg: colors.surfaceAlt },
};

function KpiTile({
  label,
  amount,
  count,
  tone,
  icon,
  hideAmount,
}: {
  label: string;
  amount?: number;
  count?: number;
  tone: keyof typeof TONE_COLORS;
  icon: React.ComponentProps<typeof Feather>['name'];
  hideAmount?: boolean;
}) {
  const { t: translate } = useTranslation();
  const tone_ = TONE_COLORS[tone];
  return (
    <View style={styles.kpiTile}>
      <View style={styles.kpiHead}>
        <View style={[styles.kpiIcon, { backgroundColor: tone_.bg }]}>
          <Feather name={icon} size={12} color={tone_.fg} />
        </View>
        <Text style={styles.kpiLabel} numberOfLines={1}>{label}</Text>
      </View>
      {!hideAmount ? <Text style={styles.kpiAmount}>CHF {fmtChf((amount ?? 0))}</Text> : null}
      {count !== undefined ? (
        <Text style={styles.kpiCount}>
          {translate('facturesList.countSuffix', { count })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
  },
  pageSubtitle: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginBottom: spacing.lg,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  backText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    fontWeight: '600',
  },
  kpiGrid: { flexGrow: 1, gap: spacing.sm },
  kpiTile: {
    minWidth: 150,
    flexGrow: 1,
    flexBasis: 0,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: 2,
  },
  kpiHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kpiIcon: { width: 20, height: 20, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  kpiLabel: {
    flexShrink: 1,
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.textMuted,
  },
  kpiAmount: {
    fontSize: fontSize.md,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  kpiCount: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: fontSize.sm,
    color: colors.text,
  },
  matchBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  matchBannerText: {
    flex: 1,
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.text,
  },
  sectionTitle: {
    fontSize: fontSize.xs,
    fontWeight: '800',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  filterChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  filterChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  filterChipText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.textMuted,
  },
  filterChipTextActive: {
    color: colors.primary,
  },
  sortRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  sortLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginRight: 2,
  },
  sortChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  sortChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  sortChipText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.textMuted,
  },
  sortChipTextActive: {
    color: '#fff',
  },
  projectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  projectText: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  reminderError: {
    fontSize: fontSize.xs,
    color: colors.danger,
    marginBottom: spacing.xs,
  },
  chips: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  feeBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 20, 18, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  feeSheet: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
  },
  feeTitle: {
    fontSize: fontSize.lg,
    fontWeight: '800',
    color: colors.text,
  },
  feeSubtitle: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginTop: 2,
  },
  feeChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  feeChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  feeChipText: {
    fontSize: fontSize.sm,
    color: colors.text,
  },
  feeChipTextActive: {
    color: colors.primary,
    fontWeight: '600',
  },
  feeHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  feeInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: fontSize.md,
    color: colors.text,
    backgroundColor: colors.surface,
    marginBottom: spacing.md,
  },
  mandateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  mandateBannerText: { flex: 1, fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  feeButton: {
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  feeButtonPrimary: {
    backgroundColor: colors.primary,
  },
  feeButtonPrimaryText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: fontSize.sm,
  },
  feeButtonText: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: fontSize.sm,
  },
  feeCancel: {
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  feeCancelText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  folderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  folderIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  folderName: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  folderCount: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
  },
  cardWrap: {
    position: 'relative',
  },
  cardMenu: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
  },
  card: {
    padding: 0,
    overflow: 'hidden',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    paddingRight: spacing.xxl,
  },
  cardBody: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  numberGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  number: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  depositBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.accentSoft,
  },
  depositBadgeText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.accent,
  },
  bexioTag: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.successSoft,
  },
  client: {
    fontSize: fontSize.md,
    color: colors.text,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  meta: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  amount: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  overdue: {
    color: colors.danger,
    fontWeight: '600',
  },
  remindRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surfaceAlt,
  },
  remindHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
  },
  remindButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primary,
    marginLeft: 'auto',
  },
  remindButtonUrgent: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  remindButtonText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    color: colors.primary,
  },
  remindButtonTextUrgent: {
    color: '#fff',
  },
  remindSoonBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  remindSoonText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.textMuted,
  },
});
