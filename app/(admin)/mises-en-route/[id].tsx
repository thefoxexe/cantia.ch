import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import { AdminButton, AdminCard, AdminEmpty, AdminPage, AdminSection, AdminTabs, Badge, Fact, formatChf, type Tone } from '../../../components/admin/kit';
import { AdminErrorBanner } from '../../../components/AdminErrorBanner';
import {
  adminDeliverSetupOrder,
  adminGetSetupImport,
  adminGetSetupOrder,
  adminListSetupImports,
  adminUpdateSetupOrder,
  listSetupActions,
  listSetupFiles,
  setupFileUrl,
  setupWork,
  type AdminSetupOrder,
  type SetupAction,
  type SetupFile,
  type SetupGrant,
  type SetupImport,
  type SetupImportKind,
  type SetupImportRow,
  type SetupImportSummary,
  type SetupStatus,
} from '../../../lib/api/setupOrders';

// Espace de travail d'une mise en route (docs/mise-en-route.md, phase 2).
// Every change goes through the setup-work edge function, which checks the
// platform admin and the customer's access (granted from their account,
// 14 days, revocable). Files are read by the AI into rows; the admin checks
// the problems, corrects or ignores rows, imports, and can undo.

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
const OPEN: SetupStatus[] = ['paid', 'info_received', 'in_progress', 'review'];
const KIND_LABEL: Record<SetupImportKind, string> = {
  clients: 'Clients',
  fournisseurs: 'Fournisseurs',
  catalogue: 'Catalogue',
  equipe: 'Équipe',
  devis: 'Devis en cours',
  factures: 'Factures ouvertes',
};
const KINDS = Object.keys(KIND_LABEL) as SetupImportKind[];
const FILE_KIND_GUESS: Record<string, SetupImportKind> = { clients: 'clients', fournisseurs: 'fournisseurs', catalogue: 'catalogue', equipe: 'equipe', documents: 'factures' };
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
  equipe: 'Équipe',
  documents: 'Devis et factures',
  modeles: 'Modèles et logo',
  autre: 'Autre',
};
const DOC = (facture: boolean) => [
  { key: 'client_name', label: 'Client', required: true },
  { key: 'client_address', label: 'Adresse du client' },
  { key: 'client_email', label: 'E-mail du client' },
  { key: 'number', label: 'Numéro' },
  { key: 'date', label: 'Date' },
  ...(facture ? [{ key: 'due_date', label: 'Échéance' }] : []),
  { key: 'status', label: 'Statut' },
  { key: 'vat_rate', label: 'TVA %' },
  { key: 'lines', label: 'Lignes (désignation | qté | unité | prix)', multiline: true },
  { key: 'amount', label: 'Total HT' },
];
const FIELDS: Record<SetupImportKind, { key: string; label: string; required?: boolean; multiline?: boolean }[]> = {
  clients: [
    { key: 'name', label: 'Nom', required: true },
    { key: 'company', label: 'Raison sociale' },
    { key: 'email', label: 'E-mail' },
    { key: 'phone', label: 'Téléphone' },
    { key: 'address', label: 'Adresse' },
    { key: 'notes', label: 'Remarques' },
  ],
  fournisseurs: [
    { key: 'company_name', label: 'Entreprise', required: true },
    { key: 'contact_name', label: 'Contact' },
    { key: 'trade', label: 'Métier' },
    { key: 'email', label: 'E-mail' },
    { key: 'phone', label: 'Téléphone' },
    { key: 'iban', label: 'IBAN' },
    { key: 'notes', label: 'Remarques' },
  ],
  catalogue: [
    { key: 'description', label: 'Désignation', required: true },
    { key: 'unit', label: 'Unité' },
    { key: 'unit_price', label: 'Prix unitaire' },
  ],
  equipe: [
    { key: 'full_name', label: 'Nom', required: true },
    { key: 'email', label: 'E-mail', required: true },
    { key: 'role', label: 'Rôle (admin ou membre)' },
  ],
  devis: DOC(false),
  factures: DOC(true),
};
const SETTINGS: { key: string; label: string; multiline?: boolean; half?: boolean }[] = [
  { key: 'name', label: 'Nom de l’entreprise' },
  { key: 'street', label: 'Rue et numéro' },
  { key: 'postal_code', label: 'NPA', half: true },
  { key: 'locality', label: 'Localité', half: true },
  { key: 'phone', label: 'Téléphone', half: true },
  { key: 'email', label: 'E-mail', half: true },
  { key: 'website', label: 'Site web', half: true },
  { key: 'ide_number', label: 'Numéro IDE (CHE-…)', half: true },
  { key: 'iban', label: 'IBAN (QR-facture)' },
  { key: 'brand_color', label: 'Couleur principale (#RRGGBB)', half: true },
  { key: 'brand_accent_color', label: 'Couleur secondaire (#RRGGBB)', half: true },
  { key: 'default_vat_rate', label: 'TVA par défaut (%)', half: true },
  { key: 'devis_validity_days', label: 'Validité des devis (jours)', half: true },
  { key: 'devis_terms', label: 'Conditions des devis', multiline: true },
  { key: 'footer_text', label: 'Pied de page des documents', multiline: true },
  { key: 'devis_email_message', label: 'Message d’envoi des devis', multiline: true },
  { key: 'facture_email_message', label: 'Message d’envoi des factures', multiline: true },
  { key: 'email_signature', label: 'Signature e-mail', multiline: true },
];
const PAGE = 50;

type Filter = 'errors' | 'warnings' | 'ready' | 'skipped' | 'all';

function rowState(r: SetupImportRow): Exclude<Filter, 'all'> {
  if (r.skip) return 'skipped';
  if (r.issues.some((i) => i.level === 'error')) return 'errors';
  if (r.issues.length) return 'warnings';
  return 'ready';
}

export default function SetupWorkspaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [order, setOrder] = useState<AdminSetupOrder | null | undefined>(undefined);
  const [files, setFiles] = useState<SetupFile[]>([]);
  const [imports, setImports] = useState<SetupImport[]>([]);
  const [actions, setActions] = useState<SetupAction[]>([]);
  const [grant, setGrant] = useState<SetupGrant | null>(null);
  const [openImport, setOpenImport] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const o = await adminGetSetupOrder(id);
    setOrder(o);
    if (!o) return;
    const [f, i, a, s] = await Promise.all([
      listSetupFiles(id),
      adminListSetupImports(id),
      listSetupActions(id),
      setupWork<{ grant: SetupGrant | null }>('settings_get', { order_id: id }),
    ]);
    setFiles(f);
    setImports(i);
    setActions(a);
    setGrant(s.data?.grant ?? null);
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  // Runs one setup-work call, shows its error, reloads everything.
  const run = useCallback(
    async <T,>(key: string, fn: () => Promise<{ data: T | null; error: string | null }>, done?: (d: T) => string | null | void) => {
      setBusy(key);
      setError(null);
      setInfo(null);
      const { data, error: e } = await fn();
      setBusy(null);
      if (e) setError(e);
      else if (data && done) {
        const msg = done(data);
        if (msg) setInfo(msg);
      }
      await load();
      return !e;
    },
    [load],
  );

  if (order === undefined) {
    return (
      <AdminPage title="Mise en route" back={{ href: '/(admin)/mises-en-route', label: 'Mises en route' }}>
        <ActivityIndicator color={colors.primary} />
      </AdminPage>
    );
  }
  if (!order) {
    return (
      <AdminPage title="Mise en route" back={{ href: '/(admin)/mises-en-route', label: 'Mises en route' }}>
        <AdminEmpty icon="alert-circle" title="Commande introuvable" />
      </AdminPage>
    );
  }

  const s = STATUS[order.status];
  const isOpen = OPEN.includes(order.status);
  const teamText = (order.intake?.team ?? '').trim();

  return (
    <AdminPage
      back={{ href: '/(admin)/mises-en-route', label: 'Mises en route' }}
      title={order.organizations?.name ?? 'Entreprise'}
      subtitle={`${OFFER[order.offer]} · ${formatChf(Number(order.amount_chf))} · payée le ${order.paid_at ? new Date(order.paid_at).toLocaleDateString('fr-CH') : '—'}`}
      actions={<Badge label={s.label} tone={s.tone} />}
    >
      {error ? <AdminErrorBanner message={error} /> : null}
      {info ? (
        <View style={styles.info}>
          <Feather name="check-circle" size={14} color={colors.success} />
          <Text style={styles.infoText}>{info}</Text>
        </View>
      ) : null}

      <AdminSection title="Accès à l’entreprise">
        <AdminCard>
          <View style={styles.rowWrap}>
            <Feather name={grant ? 'unlock' : 'lock'} size={16} color={grant ? colors.success : colors.warning} />
            <Text style={[styles.text, { flex: 1 }]}>
              {grant
                ? `Le client a ouvert l’accès jusqu’au ${new Date(grant.expires_at).toLocaleDateString('fr-CH')}. Les imports et les réglages sont possibles.`
                : 'Le client n’a pas encore ouvert l’accès (ou l’a retiré). Vous pouvez analyser et préparer les imports, mais pas les appliquer. Il l’ouvre depuis Compte, Mise en route.'}
            </Text>
          </View>
          {isOpen ? (
            <View style={[styles.actions, { marginTop: spacing.md }]}>
              {order.status !== 'in_progress' ? (
                <AdminButton label="Passer en cours" icon="play" disabled={!!busy} onPress={() => run('status', () => setupWork('status', { order_id: order.id, status: 'in_progress' }))} />
              ) : null}
              {order.status !== 'review' ? (
                <AdminButton label="Contrôle final" icon="eye" disabled={!!busy} onPress={() => run('status', () => setupWork('status', { order_id: order.id, status: 'review' }))} />
              ) : null}
              <AdminButton
                label="Livrer et prévenir le client"
                icon="check"
                tone="primary"
                disabled={!!busy}
                onPress={() => {
                  if (typeof window !== 'undefined' && !window.confirm('Livrer la mise en route ? Le client reçoit l’e-mail de livraison et l’accès de Cantia se ferme.')) return;
                  run('deliver', () => adminDeliverSetupOrder(order.id), () => 'Livrée. Le client a reçu l’e-mail.');
                }}
              />
              <AdminButton
                label="Annuler la commande"
                icon="x"
                tone="danger"
                disabled={!!busy}
                onPress={() => {
                  if (typeof window !== 'undefined' && !window.confirm('Annuler la commande ? L’accès est fermé. Le remboursement se fait depuis Stripe.')) return;
                  run('status', () => setupWork('status', { order_id: order.id, status: 'canceled' }));
                }}
              />
            </View>
          ) : null}
        </AdminCard>
      </AdminSection>

      <AdminSection title="Formulaire du client">
        <AdminCard>
          {Object.values(order.intake ?? {}).some(Boolean) ? (
            <View style={{ gap: spacing.md }}>
              {Object.entries(order.intake).map(([k, v]) =>
                v ? (
                  <View key={k}>
                    <Text style={styles.small}>{FIELD_LABEL[k] ?? k}</Text>
                    <Text style={styles.text} selectable>
                      {v}
                    </Text>
                    {k === 'team' && isOpen ? (
                      <View style={{ marginTop: 6, alignSelf: 'flex-start' }}>
                        <AdminButton
                          label={busy === 'team' ? 'Analyse…' : 'Analyser comme équipe'}
                          icon="users"
                          disabled={!!busy}
                          onPress={() =>
                            run('team', () => setupWork<{ import_id: string }>('analyze', { order_id: order.id, kind: 'equipe', text: teamText, source_name: 'Formulaire : équipe' }), (d) => {
                              setOpenImport(d.import_id);
                            })
                          }
                        />
                      </View>
                    ) : null}
                  </View>
                ) : null,
              )}
            </View>
          ) : (
            <Text style={styles.small}>Le client n’a pas encore rempli le formulaire.</Text>
          )}
        </AdminCard>
      </AdminSection>

      <AdminSection title="Fichiers reçus" subtitle="L’IA lit les tableaux (Excel, CSV), les PDF, les images et les documents Word. Choisissez ce que contient le fichier, puis Analyser.">
        <AdminCard>
          {files.length === 0 ? (
            <Text style={styles.small}>Aucun fichier.</Text>
          ) : (
            <View style={{ gap: spacing.md }}>
              {files.map((f) => (
                <FileRow key={f.id} file={f} order={order} busy={busy} isOpen={isOpen} run={run} onAnalyzed={setOpenImport} />
              ))}
            </View>
          )}
        </AdminCard>
        {isOpen ? <PasteBox order={order} busy={busy} run={run} onAnalyzed={setOpenImport} /> : null}
      </AdminSection>

      <AdminSection title="Imports" subtitle="Rien n’arrive chez le client avant « Importer ». Chaque import s’annule en un clic.">
        {imports.length === 0 ? (
          <AdminEmpty icon="database" title="Aucune analyse pour l’instant" text="Analysez un fichier ci-dessus." />
        ) : (
          <View style={{ gap: spacing.md }}>
            {imports.map((imp) => (
              <ImportCard
                key={imp.id}
                imp={imp}
                grant={grant}
                open={openImport === imp.id}
                onToggle={() => setOpenImport(openImport === imp.id ? null : imp.id)}
                busy={busy}
                run={run}
              />
            ))}
          </View>
        )}
      </AdminSection>

      <SettingsSection order={order} grant={grant} busy={busy} run={run} files={files} />

      <AdminSection title="Journal" subtitle="Le client voit ce journal dans son compte. C’est aussi le résumé de livraison.">
        <AdminCard padded={false}>
          {actions.length === 0 ? (
            <Text style={[styles.small, { padding: spacing.lg }]}>Rien pour l’instant.</Text>
          ) : (
            actions.map((a, i) => (
              <View key={a.id} style={[styles.journalRow, i > 0 && styles.border]}>
                <Feather name={a.actor === 'client' ? 'user' : 'check-circle'} size={13} color={a.actor === 'client' ? colors.textMuted : colors.primary} style={{ marginTop: 3 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.text}>{a.summary}</Text>
                  <Text style={styles.small}>
                    {new Date(a.created_at).toLocaleString('fr-CH', { dateStyle: 'short', timeStyle: 'short' })} · {a.actor === 'client' ? 'Client' : 'Cantia'}
                  </Text>
                </View>
              </View>
            ))
          )}
        </AdminCard>
        <NoteBox order={order} busy={busy} run={run} />
      </AdminSection>

      <AdminSection title="Note interne" subtitle="Visible seulement par Cantia.">
        <InternalNote order={order} />
      </AdminSection>
    </AdminPage>
  );
}

type Run = <T>(key: string, fn: () => Promise<{ data: T | null; error: string | null }>, done?: (d: T) => string | null | void) => Promise<boolean>;

function KindPicker({ value, onChange }: { value: SetupImportKind; onChange: (k: SetupImportKind) => void }) {
  return (
    <View style={styles.chips}>
      {KINDS.map((k) => (
        <Pressable key={k} onPress={() => onChange(k)} style={[styles.chip, value === k && styles.chipOn]} accessibilityRole="radio" accessibilityState={{ checked: value === k }}>
          <Text style={[styles.chipText, value === k && styles.chipTextOn]}>{KIND_LABEL[k]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function FileRow({ file, order, busy, isOpen, run, onAnalyzed }: { file: SetupFile; order: AdminSetupOrder; busy: string | null; isOpen: boolean; run: Run; onAnalyzed: (id: string) => void }) {
  const [kind, setKind] = useState<SetupImportKind>(FILE_KIND_GUESS[file.kind] ?? 'clients');
  const [instruction, setInstruction] = useState('');
  const image = /\.(png|jpe?g|webp)$/i.test(file.name);
  const key = 'file:' + file.id;
  return (
    <View style={styles.fileBox}>
      <View style={styles.rowWrap}>
        <Pressable
          style={[styles.rowWrap, { flex: 1 }]}
          onPress={async () => {
            const url = await setupFileUrl(file.path);
            if (url) Linking.openURL(url);
          }}
        >
          <Feather name="download" size={13} color={colors.primary} />
          <Text style={styles.link}>
            {FILE_LABEL[file.kind] ?? file.kind} · {file.name}
          </Text>
        </Pressable>
        {image && isOpen ? (
          <AdminButton label="Utiliser comme logo" icon="image" disabled={!!busy} onPress={() => run('logo', () => setupWork('logo_from_file', { order_id: order.id, file_id: file.id }), () => 'Logo mis en place.')} />
        ) : null}
      </View>
      {isOpen ? (
        <View style={{ marginTop: spacing.sm, gap: spacing.sm }}>
          <KindPicker value={kind} onChange={setKind} />
          <TextInput
            value={instruction}
            onChangeText={setInstruction}
            placeholder="Consigne pour l’IA (facultatif) : « ignorer l’onglet Archives », « la colonne Tél2 est le mobile »…"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
          <View style={{ alignSelf: 'flex-start' }}>
            <AdminButton
              label={busy === key ? 'Analyse en cours… (jusqu’à 1 min)' : 'Analyser'}
              icon="cpu"
              tone="primary"
              disabled={!!busy}
              onPress={() =>
                run(key, () => setupWork<{ import_id: string; summary: SetupImportSummary }>('analyze', { order_id: order.id, kind, file_id: file.id, instruction: instruction || undefined }), (d) => {
                  onAnalyzed(d.import_id);
                  return `${d.summary.total} lignes lues : ${d.summary.kept} à importer, ${d.summary.errors} avec erreur, ${d.summary.warnings} avec avertissement.`;
                })
              }
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function PasteBox({ order, busy, run, onAnalyzed }: { order: AdminSetupOrder; busy: string | null; run: Run; onAnalyzed: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<SetupImportKind>('clients');
  if (!open) {
    return (
      <View style={{ marginTop: spacing.md, alignSelf: 'flex-start' }}>
        <AdminButton label="Coller un texte à analyser" icon="clipboard" onPress={() => setOpen(true)} />
      </View>
    );
  }
  return (
    <AdminCard style={{ marginTop: spacing.md }}>
      <Text style={styles.small}>Texte reçu par e-mail, liste copiée d’un ancien logiciel, suite d’un document trop long…</Text>
      <TextInput value={name} onChangeText={setName} placeholder="Source (ex. : e-mail du 8 décembre)" placeholderTextColor={colors.textMuted} style={[styles.input, { marginTop: spacing.sm }]} />
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        placeholder="Collez le texte ici"
        placeholderTextColor={colors.textMuted}
        style={[styles.input, { minHeight: 140, textAlignVertical: 'top', marginTop: spacing.sm }]}
      />
      <View style={{ marginTop: spacing.sm }}>
        <KindPicker value={kind} onChange={setKind} />
      </View>
      <View style={[styles.actions, { marginTop: spacing.sm }]}>
        <AdminButton
          label={busy === 'paste' ? 'Analyse en cours…' : 'Analyser'}
          icon="cpu"
          tone="primary"
          disabled={!!busy || text.trim().length < 3}
          onPress={() =>
            run('paste', () => setupWork<{ import_id: string }>('analyze', { order_id: order.id, kind, text, source_name: name.trim() || 'Texte collé' }), (d) => {
              onAnalyzed(d.import_id);
              setText('');
              setOpen(false);
            })
          }
        />
        <AdminButton label="Fermer" onPress={() => setOpen(false)} />
      </View>
    </AdminCard>
  );
}

function SummaryLine({ s }: { s?: SetupImportSummary }) {
  if (!s) return null;
  return (
    <View style={styles.rowWrap}>
      <Badge label={`${s.kept} à importer`} tone="primary" />
      {s.errors ? <Badge label={`${s.errors} erreur${s.errors > 1 ? 's' : ''}`} tone="danger" /> : null}
      {s.warnings ? <Badge label={`${s.warnings} avertissement${s.warnings > 1 ? 's' : ''}`} tone="warning" /> : null}
      {s.skipped ? <Badge label={`${s.skipped} ignorée${s.skipped > 1 ? 's' : ''}`} tone="neutral" /> : null}
    </View>
  );
}

function ImportCard({ imp, grant, open, onToggle, busy, run }: { imp: SetupImport; grant: SetupGrant | null; open: boolean; onToggle: () => void; busy: string | null; run: Run }) {
  const st: Record<SetupImport['status'], { label: string; tone: Tone }> = {
    draft: { label: 'À vérifier', tone: 'warning' },
    imported: { label: 'Importé', tone: 'success' },
    undone: { label: 'Annulé', tone: 'neutral' },
  };
  const s = imp.result?.summary;
  return (
    <AdminCard>
      <Pressable onPress={onToggle} style={styles.head}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.title}>
            {KIND_LABEL[imp.kind]} · {imp.source_name}
          </Text>
          <Text style={styles.small}>
            {imp.method === 'table' ? 'Tableau lu par colonnes' : 'Extraction par l’IA'} · {new Date(imp.created_at).toLocaleString('fr-CH', { dateStyle: 'short', timeStyle: 'short' })}
            {imp.imported_at ? ` · importé le ${new Date(imp.imported_at).toLocaleDateString('fr-CH')}` : ''}
          </Text>
          {imp.status === 'draft' ? <SummaryLine s={s} /> : null}
        </View>
        <Badge label={st[imp.status].label} tone={st[imp.status].tone} />
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
      </Pressable>
      {open ? <ImportDetail imp={imp} grant={grant} busy={busy} run={run} /> : null}
    </AdminCard>
  );
}

function ImportDetail({ imp, grant, busy, run }: { imp: SetupImport; grant: SetupGrant | null; busy: string | null; run: Run }) {
  const [rows, setRows] = useState<SetupImportRow[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const [filter, setFilter] = useState<Filter>('errors');
  const [page, setPage] = useState(0);
  const [instruction, setInstruction] = useState(imp.instruction ?? '');
  const draft = imp.status === 'draft';

  const reload = useCallback(async () => {
    const full = await adminGetSetupImport(imp.id);
    const r = full?.rows ?? [];
    setRows(r);
    setDirty(false);
    if (!r.some((x) => rowState(x) === 'errors')) setFilter(r.some((x) => rowState(x) === 'warnings') ? 'warnings' : 'all');
  }, [imp.id]);
  useEffect(() => {
    reload();
  }, [reload, imp.result]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { errors: 0, warnings: 0, ready: 0, skipped: 0, all: 0 };
    for (const r of rows ?? []) {
      c[rowState(r)]++;
      c.all++;
    }
    return c;
  }, [rows]);
  const shown = useMemo(() => (rows ?? []).filter((r) => filter === 'all' || rowState(r) === filter), [rows, filter]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const slice = shown.slice(page * PAGE, page * PAGE + PAGE);
  useEffect(() => setPage(0), [filter]);

  function edit(n: number, patch: Partial<SetupImportRow> | { field: string; value: string }) {
    setRows((prev) =>
      (prev ?? []).map((r) => {
        if (r.n !== n) return r;
        if ('field' in patch) return { ...r, v: { ...r.v, [patch.field]: patch.value } };
        return { ...r, ...patch };
      }),
    );
    setDirty(true);
  }

  function skipAll(state: Exclude<Filter, 'all'>, skip: boolean) {
    setRows((prev) => (prev ?? []).map((r) => (rowState(r) === state ? { ...r, skip, skip_reason: skip ? 'Ignorée' : null } : r)));
    setDirty(true);
  }

  const save = () => run('save:' + imp.id, () => setupWork('save_rows', { import_id: imp.id, rows }), () => 'Lignes enregistrées et revérifiées.');
  const blocker = !grant
    ? 'Le client n’a pas ouvert l’accès : import impossible pour l’instant.'
    : dirty
      ? 'Enregistrez d’abord vos corrections.'
      : counts.errors
        ? `${counts.errors} ligne(s) avec erreur : corrigez-les ou ignorez-les.`
        : rows && rows.length - counts.skipped === 0
          ? 'Aucune ligne à importer.'
          : null;

  return (
    <View style={{ marginTop: spacing.md, gap: spacing.md }}>
      {imp.ai_notes ? (
        <View style={styles.notes}>
          <Feather name="cpu" size={13} color={colors.slate} style={{ marginTop: 2 }} />
          <Text style={[styles.text, { flex: 1 }]}>{imp.ai_notes}</Text>
        </View>
      ) : null}
      {imp.mapping?.fields ? (
        <View>
          <Text style={styles.small}>Colonnes utilisées</Text>
          <Text style={styles.text}>
            {Object.entries(imp.mapping.fields)
              .filter(([, v]) => v.length)
              .map(([k, v]) => `${FIELDS[imp.kind].find((f) => f.key === k)?.label ?? k} ← ${v.join(', ')}`)
              .join(' · ') || '—'}
          </Text>
        </View>
      ) : null}

      {imp.status === 'imported' ? (
        <View style={{ gap: spacing.sm }}>
          <Text style={styles.text}>
            {imp.result?.ids?.length ?? 0} élément(s) créé(s){imp.result?.updates?.length ? `, ${imp.result.updates.length} prix mis à jour` : ''}.
          </Text>
          {imp.result?.failed?.length ? (
            <View style={styles.failBox}>
              <Text style={[styles.text, { fontWeight: '600' }]}>Lignes refusées par la base ({imp.result.failed.length})</Text>
              {imp.result.failed.slice(0, 20).map((f) => (
                <Text key={f.n} style={styles.small}>
                  Ligne {f.n} : {f.msg}
                </Text>
              ))}
            </View>
          ) : null}
          <View style={{ alignSelf: 'flex-start' }}>
            <AdminButton
              label={busy === 'undo:' + imp.id ? 'Annulation…' : 'Annuler cet import'}
              icon="rotate-ccw"
              tone="danger"
              disabled={!!busy}
              onPress={() => {
                if (typeof window !== 'undefined' && !window.confirm('Supprimer ce qui a été créé par cet import et remettre les anciens prix ?')) return;
                run('undo:' + imp.id, () => setupWork<{ kept: number }>('undo', { import_id: imp.id }), () => 'Import annulé.');
              }}
            />
          </View>
        </View>
      ) : null}

      {rows === null ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <>
          <AdminTabs
            value={filter}
            onChange={setFilter}
            tabs={[
              { key: 'errors', label: 'Erreurs', count: counts.errors },
              { key: 'warnings', label: 'Avertissements', count: counts.warnings },
              { key: 'ready', label: 'Prêtes', count: counts.ready },
              { key: 'skipped', label: 'Ignorées', count: counts.skipped },
              { key: 'all', label: 'Toutes', count: counts.all },
            ]}
          />
          {draft && (filter === 'errors' || filter === 'warnings') && counts[filter] ? (
            <View style={{ alignSelf: 'flex-start' }}>
              <AdminButton label={`Ignorer les ${counts[filter]} lignes de cet onglet`} icon="eye-off" onPress={() => skipAll(filter, true)} />
            </View>
          ) : null}
          {draft && filter === 'skipped' && counts.skipped ? (
            <View style={{ alignSelf: 'flex-start' }}>
              <AdminButton label="Reprendre toutes les lignes ignorées" icon="eye" onPress={() => skipAll('skipped', false)} />
            </View>
          ) : null}
          {slice.length === 0 ? (
            <Text style={styles.small}>Aucune ligne ici.</Text>
          ) : (
            <View style={{ gap: spacing.sm }}>
              {slice.map((r) => (
                <RowEditor key={r.n} kind={imp.kind} row={r} editable={draft} onEdit={edit} />
              ))}
            </View>
          )}
          {pages > 1 ? (
            <View style={styles.rowWrap}>
              <AdminButton label="Précédent" icon="chevron-left" disabled={page === 0} onPress={() => setPage(page - 1)} />
              <Text style={styles.small}>
                Page {page + 1} sur {pages}
              </Text>
              <AdminButton label="Suivant" icon="chevron-right" disabled={page >= pages - 1} onPress={() => setPage(page + 1)} />
            </View>
          ) : null}
        </>
      )}

      {draft ? (
        <>
          <View style={styles.actions}>
            <AdminButton label={busy === 'save:' + imp.id ? 'Vérification…' : 'Enregistrer et revérifier'} icon="save" disabled={!!busy || !dirty} onPress={save} />
            <AdminButton
              label={busy === 'commit:' + imp.id ? 'Import en cours…' : `Importer ${rows ? rows.length - counts.skipped : ''} ligne(s)`}
              icon="upload"
              tone="primary"
              disabled={!!busy || !!blocker}
              onPress={() => {
                if (typeof window !== 'undefined' && !window.confirm(`Importer dans l’entreprise du client (${KIND_LABEL[imp.kind]}) ?`)) return;
                run('commit:' + imp.id, () => setupWork<{ imported: number; updated: number; failed: unknown[] }>('commit', { import_id: imp.id }), (d) =>
                  `${d.imported} ligne(s) importée(s)${d.updated ? `, ${d.updated} prix mis à jour` : ''}${d.failed?.length ? `, ${d.failed.length} refusée(s) : voir le détail` : ''}.`,
                );
              }}
            />
            <AdminButton
              label="Supprimer l’analyse"
              icon="trash-2"
              tone="danger"
              disabled={!!busy}
              onPress={() => {
                if (typeof window !== 'undefined' && !window.confirm('Supprimer cette analyse ? Rien n’a été importé.')) return;
                run('del', () => setupWork('delete_import', { import_id: imp.id }));
              }}
            />
          </View>
          {blocker ? <Text style={[styles.small, { color: colors.warning }]}>{blocker}</Text> : null}
          <View style={styles.instructionBox}>
            <Text style={styles.small}>Le résultat ne va pas ? Donnez une consigne à l’IA et relancez (vos corrections manuelles seront remplacées).</Text>
            <TextInput
              value={instruction}
              onChangeText={setInstruction}
              multiline
              placeholder="Ex. : les lignes sans e-mail sont des fournisseurs, ignore-les ; le prix est dans la colonne « PV net »."
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }]}
            />
            <View style={{ alignSelf: 'flex-start' }}>
              <AdminButton
                label={busy === 're:' + imp.id ? 'Nouvelle analyse…' : 'Relancer l’analyse'}
                icon="refresh-cw"
                disabled={!!busy}
                onPress={() => run('re:' + imp.id, () => setupWork<{ summary: SetupImportSummary }>('reanalyze', { import_id: imp.id, instruction }), (d) => `Nouvelle analyse : ${d.summary.total} lignes.`)}
              />
            </View>
          </View>
        </>
      ) : null}
    </View>
  );
}

function RowEditor({ kind, row, editable, onEdit }: { kind: SetupImportKind; row: SetupImportRow; editable: boolean; onEdit: (n: number, patch: any) => void }) {
  const state = rowState(row);
  const border = state === 'errors' ? colors.danger : state === 'warnings' ? colors.warning : state === 'skipped' ? colors.border : colors.success;
  return (
    <View style={[styles.rowBox, { borderLeftColor: border }, row.skip && { opacity: 0.6 }]}>
      <View style={styles.rowWrap}>
        <Text style={[styles.small, { fontWeight: '700' }]}>Ligne {row.n}</Text>
        {row.skip ? <Text style={styles.small}>· {row.skip_reason ?? 'Ignorée'}</Text> : null}
        <View style={{ flex: 1 }} />
        {editable ? (
          <Pressable onPress={() => onEdit(row.n, { skip: !row.skip, skip_reason: row.skip ? null : 'Ignorée à la main' })} style={styles.rowWrap}>
            <Feather name={row.skip ? 'eye' : 'eye-off'} size={13} color={colors.textMuted} />
            <Text style={styles.small}>{row.skip ? 'Reprendre' : 'Ignorer'}</Text>
          </Pressable>
        ) : null}
      </View>
      {row.issues.length ? (
        <View style={{ marginTop: 4, gap: 2 }}>
          {row.issues.map((i, k) => (
            <Text key={k} style={[styles.small, { color: i.level === 'error' ? colors.danger : colors.warning }]}>
              {i.level === 'error' ? 'Erreur' : 'À vérifier'}
              {i.f ? ` (${FIELDS[kind].find((f) => f.key === i.f)?.label ?? i.f})` : ''} : {i.msg}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={styles.fields}>
        {FIELDS[kind].map((f) => {
          const bad = row.issues.some((i) => i.f === f.key && i.level === 'error');
          return (
            <View key={f.key} style={[styles.field, f.multiline && { width: '100%' }]}>
              <Text style={styles.fieldLabel}>
                {f.label}
                {f.required ? ' *' : ''}
              </Text>
              {editable ? (
                <TextInput
                  value={row.v[f.key] ?? ''}
                  onChangeText={(value) => onEdit(row.n, { field: f.key, value })}
                  multiline={f.multiline}
                  style={[styles.input, styles.fieldInput, f.multiline && { minHeight: 70, textAlignVertical: 'top' }, bad && { borderColor: colors.danger }]}
                  accessibilityLabel={`${f.label}, ligne ${row.n}`}
                />
              ) : (
                <Text style={styles.text} selectable>
                  {row.v[f.key] || '—'}
                </Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function SettingsSection({ order, grant, busy, run, files }: { order: AdminSetupOrder; grant: SetupGrant | null; busy: string | null; run: Run; files: SetupFile[] }) {
  const [values, setValues] = useState<Record<string, string> | null>(null);
  const [initial, setInitial] = useState<Record<string, string>>({});
  const [logo, setLogo] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const { data } = await setupWork<{ settings: Record<string, unknown>; logo: string | null }>('settings_get', { order_id: order.id });
    if (!data) return;
    const v = Object.fromEntries(SETTINGS.map((f) => [f.key, data.settings?.[f.key] == null ? '' : String(data.settings[f.key])]));
    setValues(v);
    setInitial(v);
    setLogo(data.logo);
  }, [order.id]);
  useEffect(() => {
    if (open) load();
  }, [open, load, files.length]);

  const changed = values ? SETTINGS.filter((f) => values[f.key] !== initial[f.key]).map((f) => f.key) : [];

  return (
    <AdminSection
      title="Réglages de l’entreprise"
      subtitle="Coordonnées, couleurs, textes des documents. Chaque changement est noté dans le journal."
      right={<AdminButton label={open ? 'Fermer' : 'Ouvrir'} icon={open ? 'chevron-up' : 'chevron-down'} onPress={() => setOpen(!open)} />}
    >
      {open ? (
        <AdminCard>
          {values === null ? (
            <ActivityIndicator color={colors.primary} />
          ) : (
            <View style={{ gap: spacing.md }}>
              <View style={styles.rowWrap}>
                {logo ? <Image source={{ uri: logo }} style={styles.logo} resizeMode="contain" accessibilityLabel="Logo actuel" /> : <Text style={styles.small}>Pas encore de logo. Utilisez « Utiliser comme logo » sur une image reçue.</Text>}
                {values.brand_color ? <View style={[styles.swatch, { backgroundColor: values.brand_color }]} /> : null}
                {values.brand_accent_color ? <View style={[styles.swatch, { backgroundColor: values.brand_accent_color }]} /> : null}
              </View>
              <View style={styles.fields}>
                {SETTINGS.map((f) => (
                  <View key={f.key} style={[styles.field, !f.half && { width: '100%' }]}>
                    <Text style={styles.fieldLabel}>{f.label}</Text>
                    <TextInput
                      value={values[f.key]}
                      onChangeText={(t) => setValues({ ...values, [f.key]: t })}
                      multiline={f.multiline}
                      editable={!!grant}
                      style={[styles.input, styles.fieldInput, f.multiline && { minHeight: 60, textAlignVertical: 'top' }, values[f.key] !== initial[f.key] && { borderColor: colors.primary }]}
                    />
                  </View>
                ))}
              </View>
              <View style={styles.actions}>
                <AdminButton
                  label={busy === 'settings' ? 'Enregistrement…' : `Enregistrer${changed.length ? ` (${changed.length})` : ''}`}
                  icon="save"
                  tone="primary"
                  disabled={!!busy || !grant || !changed.length}
                  onPress={async () => {
                    const ok = await run('settings', () => setupWork<{ changed: number }>('settings_save', { order_id: order.id, patch: Object.fromEntries(changed.map((k) => [k, values[k]])) }), (d) => `${d.changed} réglage(s) mis à jour.`);
                    if (ok) load();
                  }}
                />
                {changed.length ? <AdminButton label="Annuler les modifications" onPress={() => setValues(initial)} /> : null}
              </View>
              {!grant ? <Text style={[styles.small, { color: colors.warning }]}>Le client n’a pas ouvert l’accès : lecture seule.</Text> : null}
            </View>
          )}
        </AdminCard>
      ) : null}
    </AdminSection>
  );
}

function NoteBox({ order, busy, run }: { order: AdminSetupOrder; busy: string | null; run: Run }) {
  const [text, setText] = useState('');
  return (
    <View style={[styles.rowWrap, { marginTop: spacing.md }]}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Ajouter une ligne au journal (visible par le client), ex. : « Modèle de devis ajusté »"
        placeholderTextColor={colors.textMuted}
        style={[styles.input, { flex: 1, minWidth: 220 }]}
      />
      <AdminButton
        label="Ajouter"
        icon="plus"
        disabled={!!busy || !text.trim()}
        onPress={async () => {
          if (await run('note', () => setupWork('note', { order_id: order.id, text }))) setText('');
        }}
      />
    </View>
  );
}

function InternalNote({ order }: { order: AdminSetupOrder }) {
  const [note, setNote] = useState(order.admin_note ?? '');
  const [saved, setSaved] = useState(order.admin_note ?? '');
  return (
    <TextInput
      value={note}
      onChangeText={setNote}
      onBlur={async () => {
        if (note === saved) return;
        const e = await adminUpdateSetupOrder(order.id, { admin_note: note });
        if (!e) setSaved(note);
      }}
      multiline
      style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
      placeholder="Ce qui a été fait, ce qui reste…"
      placeholderTextColor={colors.textMuted}
    />
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  small: { fontSize: fontSize.xs, color: colors.textMuted, lineHeight: 17 },
  text: { fontSize: fontSize.sm, color: colors.text, lineHeight: 20 },
  link: { fontSize: fontSize.sm, color: colors.primary, textDecorationLine: 'underline' },
  rowWrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 8, fontSize: fontSize.sm, color: colors.text, backgroundColor: colors.surface },
  info: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md },
  infoText: { fontSize: fontSize.sm, color: colors.text, flex: 1 },
  fileBox: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: fontSize.xs, color: colors.text },
  chipTextOn: { color: '#fff', fontWeight: '600' },
  notes: { flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.slateSoft, borderRadius: radius.md, padding: spacing.md },
  failBox: { backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: spacing.md, gap: 2 },
  instructionBox: { gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md },
  rowBox: { borderWidth: 1, borderColor: colors.border, borderLeftWidth: 3, borderRadius: radius.md, padding: spacing.md },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm },
  field: { flexGrow: 1, flexBasis: 200, minWidth: 160 },
  fieldLabel: { fontSize: 11, color: colors.textMuted, marginBottom: 2 },
  fieldInput: { paddingVertical: 6 },
  journalRow: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
  logo: { width: 160, height: 60, backgroundColor: colors.surface, borderRadius: radius.md },
  swatch: { width: 28, height: 28, borderRadius: 6, borderWidth: 1, borderColor: colors.border },
});
