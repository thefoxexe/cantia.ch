import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import { AdminButton, AdminCard, AdminEmpty, AdminPage, AdminSection, AdminTabs, Badge, Fact, formatChf, type Tone } from '../../../components/admin/kit';
import { AdminErrorBanner } from '../../../components/AdminErrorBanner';
import {
  adminDeliverSetupOrder,
  adminGetSetupSettings,
  adminListSetupOrders,
  adminListSetupWaitlist,
  adminSaveSetupSettings,
  adminUpdateSetupOrder,
  listSetupFiles,
  setupFileUrl,
  setupWork,
  type AdminSetupOrder,
  type SetupFile,
  type SetupSettings,
  type SetupStatus,
} from '../../../lib/api/setupOrders';

// Mises en route (docs/mise-en-route.md): the paid setup orders, the
// customer's form and files, and the capacity settings. « Livrer » marks
// the order ready and e-mails the customer (setup-order, action deliver).

const OFFER: Record<string, string> = { demarrage: 'Démarrage', cle_en_main: 'Clé en main' };
const STATUS: Record<SetupStatus, { label: string; tone: Tone }> = {
  pending_payment: { label: 'Paiement en attente', tone: 'neutral' },
  paid: { label: 'Payée, infos attendues', tone: 'warning' },
  info_received: { label: 'Infos reçues', tone: 'primary' },
  in_progress: { label: 'En cours', tone: 'info' },
  review: { label: 'Contrôle', tone: 'info' },
  delivered: { label: 'Livrée', tone: 'success' },
  refunded: { label: 'Remboursée', tone: 'neutral' },
  canceled: { label: 'Annulée', tone: 'neutral' },
};
const FIELD_LABEL: Record<string, string> = {
  contact: 'Contact',
  software: 'Utilise aujourd’hui',
  team: 'Équipe',
  openDocs: 'Devis et factures en cours',
  notes: 'Ce qui compte',
};
const FILE_LABEL: Record<string, string> = {
  clients: 'Clients',
  fournisseurs: 'Fournisseurs',
  catalogue: 'Catalogue',
  documents: 'Devis et factures actuels',
  autre: 'Autre',
};
const OPEN: SetupStatus[] = ['paid', 'info_received', 'in_progress', 'review'];

function workingDaysAfter(iso: string, days: number): Date {
  const d = new Date(iso);
  let left = days;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) left--;
  }
  return d;
}

export default function AdminSetupOrdersScreen() {
  const [orders, setOrders] = useState<AdminSetupOrder[] | null>(null);
  const [settings, setSettings] = useState<SetupSettings | null>(null);
  const [waitlist, setWaitlist] = useState<Awaited<ReturnType<typeof adminListSetupWaitlist>>>([]);
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [o, s, w] = await Promise.all([adminListSetupOrders(), adminGetSetupSettings(), adminListSetupWaitlist()]);
    setOrders(o);
    setSettings(s);
    setWaitlist(w);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function saveSettings(patch: Partial<SetupSettings>) {
    if (!settings) return;
    setSettings({ ...settings, ...patch });
    const e = await adminSaveSetupSettings(patch);
    if (e) setError(e);
  }

  const shown = (orders ?? []).filter((o) => (tab === 'open' ? OPEN.includes(o.status) : !OPEN.includes(o.status)));
  const inProgress = (offer: string) => (orders ?? []).filter((o) => o.offer === offer && OPEN.includes(o.status)).length;

  return (
    <AdminPage eyebrow="Clients" title="Mises en route" subtitle="Les configurations payées par les clients : leur formulaire, leurs fichiers, et la capacité ouverte.">
      {error ? <AdminErrorBanner message={error} /> : null}
      {settings ? (
        <AdminSection title="Capacité" subtitle="Au-delà, l’offre s’affiche « Complet pour le moment » et propose une liste d’attente.">
          <AdminCard>
            <View style={styles.settingsRow}>
              <Pressable onPress={() => saveSettings({ open: !settings.open })} style={styles.toggle} accessibilityRole="switch" accessibilityState={{ checked: settings.open }}>
                <Feather name={settings.open ? 'toggle-right' : 'toggle-left'} size={26} color={settings.open ? colors.primary : colors.textMuted} />
                <Text style={styles.label}>{settings.open ? 'Commandes ouvertes' : 'Commandes fermées'}</Text>
              </Pressable>
              <NumberSetting label={`Démarrage en cours (${inProgress('demarrage')})`} value={settings.max_demarrage} onSave={(n) => saveSettings({ max_demarrage: n })} />
              <NumberSetting label={`Clé en main en cours (${inProgress('cle_en_main')})`} value={settings.max_cle_en_main} onSave={(n) => saveSettings({ max_cle_en_main: n })} />
              <Fact label="Prix de lancement Clé en main" value={`CHF 499 jusqu’au ${new Date(settings.launch_price_until).toLocaleDateString('fr-CH')}`} />
            </View>
          </AdminCard>
        </AdminSection>
      ) : null}

      {waitlist.length ? (
        <AdminSection title="Liste d’attente" subtitle="À recontacter quand une place se libère.">
          <AdminCard>
            {waitlist.map((w) => (
              <Pressable key={w.id} onPress={() => Linking.openURL(`mailto:${w.email}`)}>
                <Text style={styles.text}>
                  {w.organizations?.name ?? '—'} · {w.email} · {OFFER[w.offer]} · {new Date(w.created_at).toLocaleDateString('fr-CH')}
                </Text>
              </Pressable>
            ))}
          </AdminCard>
        </AdminSection>
      ) : null}

      <AdminSection title="Commandes" right={<AdminTabs value={tab} onChange={setTab} tabs={[{ key: 'open', label: 'En cours' }, { key: 'done', label: 'Terminées' }]} />}>
        {orders === null ? (
          <ActivityIndicator color={colors.primary} />
        ) : shown.length === 0 ? (
          <AdminEmpty icon="package" title={tab === 'open' ? 'Aucune mise en route en cours' : 'Aucune mise en route terminée'} />
        ) : (
          <View style={{ gap: spacing.md }}>
            {shown.map((o) => (
              <OrderCard key={o.id} order={o} onChanged={load} onError={setError} />
            ))}
          </View>
        )}
      </AdminSection>
    </AdminPage>
  );
}

function NumberSetting({ label, value, onSave }: { label: string; value: number; onSave: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <View>
      <Text style={styles.small}>{label}</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={() => {
          const n = Math.max(0, Math.min(99, parseInt(text, 10) || 0));
          if (n !== value) onSave(n);
          setText(String(n));
        }}
        keyboardType="number-pad"
        style={styles.input}
        accessibilityLabel={label}
      />
    </View>
  );
}

function OrderCard({ order, onChanged, onError }: { order: AdminSetupOrder; onChanged: () => void; onError: (e: string) => void }) {
  const [open, setOpen] = useState(order.status === 'info_received');
  const [files, setFiles] = useState<SetupFile[] | null>(null);
  const [note, setNote] = useState(order.admin_note ?? '');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const s = STATUS[order.status];
  const due = order.info_received_at ? workingDaysAfter(order.info_received_at, order.offer === 'demarrage' ? 3 : 10) : null;

  useEffect(() => {
    if (open && files === null) listSetupFiles(order.id).then(setFiles);
  }, [open, files, order.id]);

  async function setStatus(status: 'in_progress' | 'review' | 'canceled') {
    setBusy(true);
    const { error: e } = await setupWork('status', { order_id: order.id, status });
    setBusy(false);
    if (e) onError(e);
    else onChanged();
  }

  async function deliver() {
    setBusy(true);
    const { error } = await adminDeliverSetupOrder(order.id);
    setBusy(false);
    if (error) onError(error);
    else onChanged();
  }

  return (
    <AdminCard>
      <Pressable onPress={() => setOpen(!open)} style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{order.organizations?.name ?? 'Entreprise'}</Text>
          <Text style={styles.small}>
            {OFFER[order.offer]} · {formatChf(Number(order.amount_chf))}
            {order.price_reason === 'annual' ? ' (annuel)' : order.price_reason === 'launch' ? ' (lancement)' : ''} · payée le{' '}
            {order.paid_at ? new Date(order.paid_at).toLocaleDateString('fr-CH') : '—'}
            {due && OPEN.includes(order.status) ? ` · à livrer le ${due.toLocaleDateString('fr-CH')}` : ''}
          </Text>
        </View>
        <Badge label={s.label} tone={s.tone} />
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
      </Pressable>

      {open ? (
        <View style={{ marginTop: spacing.md, gap: spacing.md }}>
          {Object.keys(order.intake ?? {}).length ? (
            Object.entries(order.intake).map(([k, v]) =>
              v ? (
                <View key={k}>
                  <Text style={styles.small}>{FIELD_LABEL[k] ?? k}</Text>
                  <Text style={styles.text} selectable>
                    {v}
                  </Text>
                </View>
              ) : null,
            )
          ) : (
            <Text style={styles.small}>Formulaire pas encore rempli.</Text>
          )}

          <View>
            <Text style={styles.small}>Fichiers</Text>
            {files === null ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : files.length === 0 ? (
              <Text style={styles.text}>Aucun fichier.</Text>
            ) : (
              files.map((f) => (
                <Pressable key={f.id} onPress={async () => { const url = await setupFileUrl(f.path); if (url) Linking.openURL(url); }} style={styles.file}>
                  <Feather name="download" size={13} color={colors.primary} />
                  <Text style={styles.link}>
                    {FILE_LABEL[f.kind] ?? f.kind} · {f.name}
                  </Text>
                </Pressable>
              ))
            )}
          </View>

          <View>
            <Text style={styles.small}>Note interne</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              onBlur={() => note !== (order.admin_note ?? '') && adminUpdateSetupOrder(order.id, { admin_note: note })}
              multiline
              style={[styles.input, { minHeight: 60, width: '100%', textAlignVertical: 'top' }]}
              placeholder="Ce qui a été fait, ce qui reste…"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <View style={{ alignSelf: 'flex-start' }}>
            <AdminButton label="Ouvrir l’espace de travail" icon="arrow-right" tone="primary" onPress={() => router.push(`/(admin)/mises-en-route/${order.id}` as any)} />
          </View>

          {OPEN.includes(order.status) ? (
            <View style={styles.actions}>
              {order.status !== 'in_progress' ? <AdminButton label="En cours" icon="play" disabled={busy} onPress={() => setStatus('in_progress')} /> : null}
              {order.status !== 'review' ? <AdminButton label="Contrôle" icon="eye" disabled={busy} onPress={() => setStatus('review')} /> : null}
              <AdminButton label="Livrer et prévenir le client" icon="check" disabled={busy} onPress={deliver} />
              <AdminButton label="Annuler" icon="x" tone="danger" disabled={busy} onPress={() => setStatus('canceled')} />
            </View>
          ) : null}
          <Text style={styles.small}>Remboursement : depuis Stripe (Paiements). La commande passe d’elle-même en « Remboursée ».</Text>
        </View>
      ) : null}
    </AdminCard>
  );
}

const styles = StyleSheet.create({
  settingsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, alignItems: 'flex-end' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 8, fontSize: fontSize.sm, color: colors.text, minWidth: 80, marginTop: 4, backgroundColor: colors.surface },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  small: { fontSize: fontSize.xs, color: colors.textMuted, lineHeight: 17 },
  text: { fontSize: fontSize.sm, color: colors.text, lineHeight: 20 },
  file: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  link: { fontSize: fontSize.sm, color: colors.primary, textDecorationLine: 'underline' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
