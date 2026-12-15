import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { AdminErrorBanner } from '../../../components/AdminErrorBanner';
import { AdminButton, AdminCard, AdminEmpty, AdminPage, AdminSection, Badge, Kpi, KpiRow } from '../../../components/admin/kit';
import { colors, fontSize, spacing } from '../../../lib/theme';
import { deleteAndroidTester, listAndroidTesters, setAndroidTesterAdded, type AndroidTester } from '../../../lib/api/admin';

// Google asks for this many testers in a closed test before a new personal
// developer account can publish to production.
const TARGET = 14;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-CH', { day: 'numeric', month: 'short', year: 'numeric' });
}

// People who left their Google account e-mail on the "Ordinateur &
// téléphone" page to test the Android app. They are added by hand to the
// testers list in the Play Console; this page gives the list to paste and
// keeps track of who has already been added.
export default function AdminTestersScreen() {
  const [rows, setRows] = useState<AndroidTester[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await listAndroidTesters();
    setRows(res.rows);
    setError(res.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pending = useMemo(() => rows.filter((r) => !r.added_at), [rows]);
  const added = rows.length - pending.length;

  const copyPending = async () => {
    if (pending.length === 0) return;
    await Clipboard.setStringAsync(pending.map((r) => r.email).join(', '));
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const markAllAdded = async () => {
    for (const r of pending) {
      const err = await setAndroidTesterAdded(r.id, true);
      if (err) {
        setError(err);
        break;
      }
    }
    load();
  };

  const toggle = async (r: AndroidTester) => {
    const err = await setAndroidTesterAdded(r.id, !r.added_at);
    if (err) setError(err);
    load();
  };

  const remove = async (r: AndroidTester) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && !window.confirm(`Retirer ${r.email} de la liste ?`)) return;
    const err = await deleteAndroidTester(r.id);
    if (err) setError(err);
    load();
  };

  return (
    <AdminPage
      eyebrow="Croissance"
      title="Testeurs Android"
      subtitle="Les personnes inscrites depuis la page « Ordinateur & téléphone ». Copiez les adresses, collez-les dans la liste de testeurs de la Play Console, puis marquez-les comme ajoutées."
      actions={<AdminButton label="Actualiser" icon="refresh-cw" onPress={load} />}
    >
      {error ? <AdminErrorBanner message={error} /> : null}

      <KpiRow>
        <Kpi label="Inscrits" value={String(rows.length)} sub={`objectif ${TARGET}`} icon="users" tone={rows.length >= TARGET ? 'success' : 'primary'} />
        <Kpi label="À ajouter" value={String(pending.length)} icon="user-plus" tone={pending.length > 0 ? 'warning' : 'neutral'} />
        <Kpi label="Ajoutés" value={String(added)} icon="check" tone="success" />
      </KpiRow>

      <AdminSection
        title="Liste"
        right={
          <View style={styles.actions}>
            <AdminButton
              label={copied ? 'Copié' : `Copier les adresses à ajouter (${pending.length})`}
              icon={copied ? 'check' : 'copy'}
              tone="primary"
              onPress={copyPending}
              disabled={pending.length === 0}
            />
            <AdminButton label="Tout marquer comme ajouté" icon="check-square" onPress={markAllAdded} disabled={pending.length === 0} />
          </View>
        }
      >
        {!loading && rows.length === 0 ? (
          <AdminEmpty icon="smartphone" title="Personne pour l'instant" text="Les inscriptions du formulaire de la page « Ordinateur & téléphone » apparaîtront ici." />
        ) : (
          <AdminCard padded={false}>
            {rows.map((r, i) => (
              <View key={r.id} style={[styles.row, i > 0 && styles.rowBorder]}>
                <View style={styles.main}>
                  <Text style={styles.email} selectable>
                    {r.email}
                  </Text>
                  <Text style={styles.meta}>
                    {[r.name, (r.locale ?? 'fr').toUpperCase(), `inscrit le ${formatDate(r.created_at)}`].filter(Boolean).join(' · ')}
                  </Text>
                </View>
                <Pressable onPress={() => toggle(r)} accessibilityRole="button" accessibilityLabel={r.added_at ? 'Marquer comme à ajouter' : 'Marquer comme ajouté'}>
                  {r.added_at ? <Badge label={`Ajouté le ${formatDate(r.added_at)}`} tone="success" icon="check" /> : <Badge label="À ajouter" tone="warning" icon="clock" />}
                </Pressable>
                <AdminButton label="Retirer" icon="trash-2" tone="danger" onPress={() => remove(r)} />
              </View>
            ))}
          </AdminCard>
        )}
      </AdminSection>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  main: { flex: 1, minWidth: 200 },
  email: { fontSize: fontSize.md, color: colors.text, fontWeight: '600' },
  meta: { fontSize: fontSize.sm, color: colors.textMuted, marginTop: 2 },
});
