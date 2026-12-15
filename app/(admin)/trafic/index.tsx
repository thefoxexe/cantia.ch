import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Container, EmptyState, LoadingScreen } from '../../../components/ui';
import { AdminErrorBanner } from '../../../components/AdminErrorBanner';
import { AdminRefreshButton } from '../../../components/AdminRefreshButton';
import { TrafficChart } from '../../../components/charts/LazyCharts';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import { getSignupsByLanding, getSiteTrafficOverview, type AdminSignupLanding } from '../../../lib/api/admin';
import type { AdminSiteTrafficOverview } from '../../../lib/types';
import { adminDisplay as displayType } from '../../../lib/adminTheme';
import { AdminPage } from '../../../components/admin/kit';

function pct(current: number, previous: number): { label: string; direction: 'up' | 'down' | 'flat' } {
  if (previous === 0) {
    if (current === 0) return { label: '± 0%', direction: 'flat' };
    return { label: 'nouveau', direction: 'up' };
  }
  const change = ((current - previous) / previous) * 100;
  if (Math.abs(change) < 1) return { label: '± 0%', direction: 'flat' };
  return { label: `${change >= 0 ? '+' : ''}${change.toFixed(0)}%`, direction: change >= 0 ? 'up' : 'down' };
}

function StatCard({
  label,
  value,
  compareValue,
  compareLabel,
}: {
  label: string;
  value: number;
  compareValue?: number;
  compareLabel?: string;
}) {
  const delta = compareValue !== undefined ? pct(value, compareValue) : null;
  return (
    <View style={styles.statCard}>
      <Text style={styles.statLabel}>{label}</Text>
      <View style={styles.statValueRow}>
        <Text style={styles.statValue}>{value.toLocaleString('fr-CH')}</Text>
        {delta ? (
          <View
            style={[
              styles.deltaChip,
              delta.direction === 'up' && styles.deltaChipUp,
              delta.direction === 'down' && styles.deltaChipDown,
              delta.direction === 'flat' && styles.deltaChipFlat,
            ]}
          >
            <Text
              style={[
                styles.deltaChipText,
                { color: delta.direction === 'up' ? colors.success : delta.direction === 'down' ? colors.danger : colors.textMuted },
              ]}
            >
              {delta.direction === 'up' ? '↑' : delta.direction === 'down' ? '↓' : '→'} {delta.label}
            </Text>
          </View>
        ) : null}
      </View>
      {compareLabel ? <Text style={styles.statCompareLabel}>{compareLabel}</Text> : null}
    </View>
  );
}

// D'où vient le trafic (et les inscriptions) sur cantia.ch : pages vues
// (site_pageviews), sources UTM/gclid capturées sur ces pageviews, et
// organisations créées rapprochées à la source qui a amené leur créateur —
// voir admin_site_traffic_overview() pour le détail du calcul et
// lib/siteAnalytics.ts pour comment l'attribution traverse cantia.ch ->
// app.cantia.ch.
export default function AdminTrafficScreen() {
  const [overview, setOverview] = useState<AdminSiteTrafficOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [landing, setLanding] = useState<AdminSignupLanding[]>([]);
  const [landingDays, setLandingDays] = useState(90);

  const load = useCallback(async () => {
    setLoading(true);
    const [res, lp] = await Promise.all([getSiteTrafficOverview(), getSignupsByLanding(landingDays)]);
    setOverview(res.overview);
    setLanding(lp.rows);
    setError(res.error ?? lp.error);
    setLoading(false);
  }, [landingDays]);

  useEffect(() => {
    load();
  }, [load]);

  const totalSourceVisits = overview ? overview.sources_30d.reduce((sum, s) => sum + s.visits, 0) : 0;

  return (
    <AdminPage eyebrow="Croissance" title="Trafic" subtitle="D’où viennent les visites et les inscriptions : recherche, campagnes (utm_source, gclid), liens directs. Sans paramètre utm, la source vient du site d’origine : « IA · ChatGPT », « Recherche · Google », « Lien · … » ou « (direct) »." actions={<AdminRefreshButton onPress={load} loading={loading} />}>
        <View style={{ gap: spacing.lg }}>

        {error ? <AdminErrorBanner message={error} /> : null}

        {loading ? (
          <LoadingScreen label="Chargement…" />
        ) : !overview ? (
          <EmptyState title="Pas encore de données" />
        ) : (
          <View style={styles.sections}>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Aujourd'hui vs hier</Text>
              <View style={styles.statsRow}>
                <StatCard
                  label="Visites"
                  value={overview.visits_today}
                  compareValue={overview.visits_yesterday}
                  compareLabel={`Hier : ${overview.visits_yesterday.toLocaleString('fr-CH')}`}
                />
                <StatCard
                  label="Visiteurs uniques"
                  value={overview.unique_visitors_today}
                  compareValue={overview.unique_visitors_yesterday}
                  compareLabel={`Hier : ${overview.unique_visitors_yesterday.toLocaleString('fr-CH')}`}
                />
                <StatCard
                  label="Inscriptions"
                  value={overview.signups_today}
                  compareValue={overview.signups_yesterday}
                  compareLabel={`Hier : ${overview.signups_yesterday.toLocaleString('fr-CH')}`}
                />
                <StatCard label="Clics Google Ads" value={overview.ads_visits_today} />
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Cette semaine vs la semaine dernière (7 jours glissants)</Text>
              <View style={styles.statsRow}>
                <StatCard
                  label="Visites (7 j)"
                  value={overview.visits_7d}
                  compareValue={overview.visits_prev_7d}
                  compareLabel={`7 j précédents : ${overview.visits_prev_7d.toLocaleString('fr-CH')}`}
                />
                <StatCard
                  label="Visiteurs uniques (7 j)"
                  value={overview.unique_visitors_7d}
                  compareValue={overview.unique_visitors_prev_7d}
                  compareLabel={`7 j précédents : ${overview.unique_visitors_prev_7d.toLocaleString('fr-CH')}`}
                />
                <StatCard
                  label="Inscriptions (7 j)"
                  value={overview.signups_7d}
                  compareValue={overview.signups_prev_7d}
                  compareLabel={`7 j précédents : ${overview.signups_prev_7d.toLocaleString('fr-CH')}`}
                />
                <StatCard
                  label="Clics Google Ads (7 j)"
                  value={overview.ads_visits_7d}
                  compareValue={overview.ads_visits_prev_7d}
                  compareLabel={`7 j précédents : ${overview.ads_visits_prev_7d.toLocaleString('fr-CH')}`}
                />
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Évolution</Text>
              <TrafficChart points={overview.timeseries} />
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Sources de trafic (30 derniers jours)</Text>
              {overview.sources_30d.length === 0 ? (
                <Text style={styles.emptyRowText}>Aucune donnée pour la période.</Text>
              ) : (
                <View style={styles.table}>
                  <View style={[styles.row, styles.rowHead]}>
                    <Text style={[styles.cell, styles.cellWide, styles.cellHead]}>Source</Text>
                    <Text style={[styles.cell, styles.cellWide, styles.cellHead]}>Campagne</Text>
                    <Text style={[styles.cell, styles.cellHead]}>Visites</Text>
                    <Text style={[styles.cell, styles.cellHead]}>% du trafic</Text>
                    <Text style={[styles.cell, styles.cellHead]}>Uniques</Text>
                    <Text style={[styles.cell, styles.cellHead]}>Via clic Ads</Text>
                  </View>
                  {overview.sources_30d.map((row, i) => (
                    <View key={`${row.source}-${row.medium}-${row.campaign}-${i}`} style={styles.row}>
                      <Text style={[styles.cell, styles.cellWide]} numberOfLines={1}>
                        {row.source}
                        {row.medium ? ` · ${row.medium}` : ''}
                      </Text>
                      <Text style={[styles.cell, styles.cellWide]} numberOfLines={1}>
                        {row.campaign ?? '—'}
                      </Text>
                      <Text style={styles.cell}>{row.visits.toLocaleString('fr-CH')}</Text>
                      <Text style={styles.cell}>{totalSourceVisits > 0 ? `${((row.visits / totalSourceVisits) * 100).toFixed(0)}%` : '—'}</Text>
                      <Text style={styles.cell}>{row.unique_visitors.toLocaleString('fr-CH')}</Text>
                      <Text style={[styles.cell, row.gclid_visits > 0 && styles.cellHighlight]}>
                        {row.gclid_visits.toLocaleString('fr-CH')}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Inscriptions par source (30 derniers jours)</Text>
              {overview.signups_by_source_30d.length === 0 ? (
                <Text style={styles.emptyRowText}>Aucune inscription sur la période.</Text>
              ) : (
                <View style={styles.table}>
                  <View style={[styles.row, styles.rowHead]}>
                    <Text style={[styles.cell, styles.cellWide, styles.cellHead]}>Source</Text>
                    <Text style={[styles.cell, styles.cellWide, styles.cellHead]}>Campagne</Text>
                    <Text style={[styles.cell, styles.cellHead]}>Inscriptions</Text>
                  </View>
                  {overview.signups_by_source_30d.map((row, i) => (
                    <View key={`${row.source}-${row.campaign}-${i}`} style={styles.row}>
                      <Text style={[styles.cell, styles.cellWide]} numberOfLines={1}>
                        {row.source}
                      </Text>
                      <Text style={[styles.cell, styles.cellWide]} numberOfLines={1}>
                        {row.campaign ?? '—'}
                      </Text>
                      <Text style={styles.cell}>{row.signups.toLocaleString('fr-CH')}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.section}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing.sm }}>
                <Text style={styles.sectionTitle}>Inscriptions par page d’arrivée ({landingDays} derniers jours)</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {[30, 90, 365].map((d) => (
                    <Pressable key={d} onPress={() => setLandingDays(d)} style={[styles.dayChip, landingDays === d && styles.dayChipOn]}>
                      <Text style={[styles.dayChipText, landingDays === d && styles.dayChipTextOn]}>{d} j</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <Text style={styles.emptyRowText}>La première page vue avant l’inscription. « (inconnue) » : inscription sans visite enregistrée du site (lien direct vers l’app, ou avant la mesure). Visiteurs : visiteurs uniques de cette page sur la même période.</Text>
              {landing.length === 0 ? (
                <Text style={styles.emptyRowText}>Aucune inscription sur la période.</Text>
              ) : (
                <View style={styles.table}>
                  <View style={[styles.row, styles.rowHead]}>
                    <Text style={[styles.cell, styles.cellWide, styles.cellHead]}>Page d’arrivée</Text>
                    <Text style={[styles.cell, styles.cellHead]}>Inscriptions</Text>
                    <Text style={[styles.cell, styles.cellHead]}>Payantes</Text>
                    <Text style={[styles.cell, styles.cellHead]}>Visiteurs</Text>
                    <Text style={[styles.cell, styles.cellHead]}>Conversion</Text>
                  </View>
                  {landing.map((row, i) => (
                    <View key={row.landing_path} style={[styles.row, i === landing.length - 1 && styles.rowLast]}>
                      <Text style={[styles.cell, styles.cellWide]} numberOfLines={1}>
                        {row.landing_path}
                      </Text>
                      <Text style={styles.cell}>{row.signups.toLocaleString('fr-CH')}</Text>
                      <Text style={[styles.cell, row.paying > 0 && styles.cellHighlight]}>{row.paying.toLocaleString('fr-CH')}</Text>
                      <Text style={styles.cell}>{row.visitors ? row.visitors.toLocaleString('fr-CH') : '—'}</Text>
                      <Text style={styles.cell}>{row.visitors ? `${((row.signups / row.visitors) * 100).toFixed(1).replace('.', ',')} %` : '—'}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Pages les plus visitées (7 derniers jours)</Text>
              {overview.top_pages.length === 0 ? (
                <Text style={styles.emptyRowText}>Aucune donnée pour la période.</Text>
              ) : (
                <View style={styles.table}>
                  {overview.top_pages.map((row, i) => (
                    <View key={row.path} style={[styles.row, i === overview.top_pages.length - 1 && styles.rowLast]}>
                      <Text style={[styles.cell, styles.cellWide]} numberOfLines={1}>
                        {row.path}
                      </Text>
                      <Text style={styles.cell}>{row.visits.toLocaleString('fr-CH')}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>
        )}
        </View>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  dayChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  dayChipOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  dayChipText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  dayChipTextOn: { color: '#fff' },
  container: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  title: {
    ...displayType,
    fontSize: fontSize.xxl,
    fontWeight: '800',
    color: colors.text,
  },
  hint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginBottom: spacing.xl,
    maxWidth: 640,
    lineHeight: 17,
  },
  sections: {
    gap: spacing.xl,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  statCard: {
    flex: 1,
    minWidth: 160,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  statValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 4,
  },
  statValue: {
    ...displayType,
    fontSize: fontSize.xxl,
    fontWeight: '800',
    color: colors.primary,
    fontVariant: ['tabular-nums'],
  },
  statCompareLabel: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 2,
  },
  deltaChip: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  deltaChipUp: {
    backgroundColor: colors.successSoft,
  },
  deltaChipDown: {
    backgroundColor: colors.dangerSoft,
  },
  deltaChipFlat: {
    backgroundColor: colors.surfaceAlt,
  },
  deltaChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  emptyRowText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  table: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowHead: {
    backgroundColor: colors.surfaceAlt,
  },
  cell: {
    flex: 1,
    fontSize: fontSize.xs,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  cellWide: {
    flex: 2,
  },
  cellHighlight: {
    color: colors.success,
    fontWeight: '800',
  },
  cellHead: {
    fontWeight: '800',
    color: colors.textMuted,
    textTransform: 'uppercase',
    fontSize: 10,
    letterSpacing: 0.4,
  },
});
