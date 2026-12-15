import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import { AdminButton, AdminCard, AdminEmpty, AdminPage, AdminSection, Badge } from '../../../components/admin/kit';
import {
  adminDeleteSiteReview,
  adminGetSiteRebuildStatus,
  adminGetSiteReviewSettings,
  adminListSiteReviews,
  adminSaveSiteReview,
  adminSaveSiteReviewSettings,
  adminRequestSiteRebuild,
  adminSetSiteRebuildHook,
  combinedScore,
  DEFAULT_SETTINGS,
  googleUrl,
  type ReviewSource,
  type SiteRebuildStatus,
  type SiteReview,
  type SiteReviewSettings,
} from '../../../lib/api/siteReviews';

// Avis : the Google score and the reviews shown on cantia.ch (hero line,
// footer badge and the band of reviews on the home page). Copied by hand
// from Google or Trustpilot, word for word, each with its platform: never a
// review that isn't there.

const TRUSTPILOT = 'https://fr.trustpilot.com/review/cantia.ch';
const today = () => new Date().toISOString().slice(0, 10);
const EMPTY: SiteReview = { source: 'google', name: '', rating: 5, title: '', text: '', date: today(), visible: true };
const STAR: Record<ReviewSource, string> = { google: '#FBBC04', trustpilot: '#00B67A' };
const SOURCES: { key: ReviewSource; label: string }[] = [
  { key: 'google', label: 'Google' },
  { key: 'trustpilot', label: 'Trustpilot' },
];

function SourcePicker({ value, onChange }: { value: ReviewSource; onChange: (v: ReviewSource) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {SOURCES.map((s) => {
        const on = value === s.key;
        return (
          <Pressable
            key={s.key}
            onPress={() => onChange(s.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[styles.chip, on && { borderColor: colors.primary, backgroundColor: colors.primary + '14' }]}
          >
            <Text style={[styles.chipText, on && { color: colors.primary, fontWeight: '700' }]}>{s.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function RatingPicker({ value, onChange, color = STAR.google }: { value: number; onChange: (v: number) => void; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} style={[styles.star, { backgroundColor: n <= value ? color : colors.border }]} accessibilityLabel={`${n}/5`}>
          <Text style={styles.starGlyph}>★</Text>
        </Pressable>
      ))}
    </View>
  );
}

function ReviewEditor({ initial, onSaved, onCancel }: { initial: SiteReview; onSaved: () => void; onCancel: () => void }) {
  const [r, setR] = useState<SiteReview>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<SiteReview>) => setR((x) => ({ ...x, ...patch }));
  const valid = r.name.trim() && r.text.trim() && /^\d{4}-\d{2}-\d{2}$/.test(r.date);

  async function save() {
    setBusy(true);
    const err = await adminSaveSiteReview(r);
    setBusy(false);
    if (err) setError(err);
    else onSaved();
  }

  return (
    <AdminCard style={{ gap: spacing.sm }}>
      <View>
        <Text style={styles.label}>Publié sur</Text>
        <SourcePicker value={r.source} onChange={(v) => set({ source: v })} />
      </View>
      <View style={styles.row}>
        <View style={{ flex: 1, minWidth: 160 }}>
          <Text style={styles.label}>Nom affiché sur {r.source === 'google' ? 'Google' : 'Trustpilot'}</Text>
          <TextInput style={styles.input} value={r.name} onChangeText={(v) => set({ name: v })} placeholder="Thomas B" placeholderTextColor={colors.textMuted} />
        </View>
        <View style={{ width: 150 }}>
          <Text style={styles.label}>Date (AAAA-MM-JJ)</Text>
          <TextInput style={styles.input} value={r.date} onChangeText={(v) => set({ date: v })} placeholder="2026-12-08" placeholderTextColor={colors.textMuted} />
        </View>
        <View>
          <Text style={styles.label}>Note</Text>
          <RatingPicker value={r.rating} onChange={(v) => set({ rating: v })} color={STAR[r.source]} />
        </View>
      </View>
      <View>
        <Text style={styles.label}>Titre (vide si l’avis n’en a pas, c’est le cas sur Google)</Text>
        <TextInput style={styles.input} value={r.title} onChangeText={(v) => set({ title: v })} />
      </View>
      <View>
        <Text style={styles.label}>Texte, mot pour mot (fautes comprises)</Text>
        <TextInput style={[styles.input, { minHeight: 90, textAlignVertical: 'top' }]} multiline value={r.text} onChangeText={(v) => set({ text: v })} />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.row}>
        <AdminButton label={busy ? 'Enregistrement…' : 'Enregistrer'} icon="check" tone="primary" onPress={save} disabled={busy || !valid} />
        <AdminButton label="Annuler" onPress={onCancel} />
      </View>
    </AdminCard>
  );
}

const parseScore = (t: string) => (t.trim() === '' ? null : Number(t.replace(',', '.')));
const parseCount = (t: string) => (t.trim() === '' ? null : Number(t.trim()));
const scoreOk = (v: number | null) => v === null || (Number.isFinite(v) && v >= 1 && v <= 5);
const countOk = (v: number | null) => v === null || (Number.isInteger(v) && v >= 0);
const fmt = (v: number | null) => (v != null ? String(v).replace('.', ',') : '');

function ScoreCard({ settings, onChange }: { settings: SiteReviewSettings; onChange: () => void }) {
  const [g, setG] = useState(fmt(settings.google_rating));
  const [gn, setGn] = useState(settings.google_count != null ? String(settings.google_count) : '');
  const [t, setT] = useState(fmt(settings.rating));
  const [tn, setTn] = useState(settings.trustpilot_count != null ? String(settings.trustpilot_count) : '');
  const [url, setUrl] = useState(settings.google_url ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const next: SiteReviewSettings = {
    ...settings,
    google_rating: parseScore(g),
    google_count: parseCount(gn),
    rating: parseScore(t),
    trustpilot_count: parseCount(tn),
    google_url: url.trim() || null,
  };
  const valid =
    scoreOk(next.google_rating) && scoreOk(next.rating) && countOk(next.google_count) && countOk(next.trustpilot_count) && (url.trim() === '' || /^https:\/\//.test(url.trim()));
  const preview = valid ? combinedScore(next) : null;

  async function save(patch: Partial<SiteReviewSettings>) {
    const err = await adminSaveSiteReviewSettings(patch);
    setMsg(err ?? 'Enregistré. Le site l’affiche tout de suite.');
    onChange();
  }

  const round = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

  return (
    <AdminCard style={{ gap: spacing.sm }}>
      <Text style={styles.cardTitle}>Notes Google et Trustpilot</Text>
      <Text style={styles.muted}>
        Recopiez la note et le nombre d’avis actuels de chaque plateforme, tels qu’elles les affichent. Tous les avis comptent, même ceux que vous n’ajoutez pas dans la liste ci-dessous. Sur la page d’accueil, au-dessus des avis, le site affiche la moyenne des deux, pondérée par le nombre d’avis (sans le nombre). Sous le héros, il affiche le logo Google et les étoiles de la note Google, sans texte. Le pied de page montre la note de chaque plateforme sur son badge.
      </Text>
      <View style={styles.row}>
        <Text style={[styles.cardTitle, { width: 90 }]}>Google</Text>
        <View>
          <Text style={styles.label}>Note</Text>
          <TextInput style={[styles.input, { width: 90 }]} value={g} onChangeText={setG} placeholder="4,9" placeholderTextColor={colors.textMuted} keyboardType="decimal-pad" />
        </View>
        <View>
          <Text style={styles.label}>Nombre d’avis</Text>
          <TextInput style={[styles.input, { width: 110 }]} value={gn} onChangeText={setGn} placeholder="2" placeholderTextColor={colors.textMuted} keyboardType="number-pad" />
        </View>
        <View style={{ flex: 1, minWidth: 240 }}>
          <Text style={styles.label}>Lien de la fiche (vide : la fiche Cantia sur Google Maps)</Text>
          <TextInput style={styles.input} value={url} onChangeText={setUrl} placeholder={googleUrl({ ...settings, google_url: null })} placeholderTextColor={colors.textMuted} autoCapitalize="none" autoCorrect={false} />
        </View>
      </View>
      <View style={styles.row}>
        <Text style={[styles.cardTitle, { width: 90 }]}>Trustpilot</Text>
        <View>
          <Text style={styles.label}>Note (TrustScore)</Text>
          <TextInput style={[styles.input, { width: 90 }]} value={t} onChangeText={setT} placeholder="4,0" placeholderTextColor={colors.textMuted} keyboardType="decimal-pad" />
        </View>
        <View>
          <Text style={styles.label}>Nombre d’avis</Text>
          <TextInput style={[styles.input, { width: 110 }]} value={tn} onChangeText={setTn} placeholder="3" placeholderTextColor={colors.textMuted} keyboardType="number-pad" />
        </View>
      </View>
      <Text style={styles.meta}>
        {preview
          ? `Moyenne affichée : ${fmt(preview.rating)}/5 sur ${preview.count} avis (${preview.sources.map((x) => (x === 'google' ? 'Google' : 'Trustpilot')).join(' et ')}).`
          : 'Moyenne affichée : aucune tant qu’aucune plateforme n’a une note et un nombre d’avis.'}
      </Text>
      <View style={styles.row}>
        <AdminButton
          label="Enregistrer"
          icon="check"
          tone="primary"
          disabled={!valid}
          onPress={() =>
            save({
              google_rating: round(next.google_rating),
              google_count: next.google_count,
              rating: round(next.rating),
              trustpilot_count: next.trustpilot_count,
              google_url: next.google_url,
            })
          }
        />
        <AdminButton
          label={settings.show_in_hero ? 'Masquer la note du héros' : 'Afficher la note dans le héros'}
          icon={settings.show_in_hero ? 'eye-off' : 'eye'}
          onPress={() => save({ show_in_hero: !settings.show_in_hero })}
        />
      </View>
      {!valid ? <Text style={styles.error}>Des notes entre 1 et 5, des nombres d’avis entiers, un lien qui commence par https://.</Text> : null}
      {msg ? <Text style={styles.muted}>{msg}</Text> : null}
    </AdminCard>
  );
}

function when(iso: string | null) {
  if (!iso) return 'jamais';
  return new Date(iso).toLocaleString('fr-CH', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

// Google and AI assistants read the reviews from the built pages (JSON-LD,
// llms.txt). A change triggers a new Netlify build two minutes later.
function RebuildCard({ refreshKey }: { refreshKey: number }) {
  const [status, setStatus] = useState<SiteRebuildStatus | null>(null);
  const [hook, setHook] = useState('');
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => setStatus(await adminGetSiteRebuildStatus()), []);
  useEffect(() => {
    load();
  }, [load, refreshKey]);

  async function saveHook() {
    const err = await adminSetSiteRebuildHook(hook.trim() || null);
    if (err) return setMsg(err);
    setHook('');
    setEditing(false);
    setMsg('Lien enregistré.');
    load();
  }

  async function rebuildNow() {
    const err = await adminRequestSiteRebuild();
    setMsg(err ?? 'Demandé : le site sera reconstruit dans la minute, puis en ligne quelques minutes plus tard.');
    load();
  }

  if (!status) return null;
  const pending = status.configured && status.requested_at && (!status.sent_at || status.sent_at < status.requested_at);

  return (
    <AdminCard style={{ gap: spacing.sm }}>
      <View style={styles.row}>
        <Text style={styles.cardTitle}>Mise à jour pour Google et les IA</Text>
        {status.configured ? <Badge label={pending ? 'En attente' : 'À jour'} /> : <Badge label="À configurer" />}
      </View>
      <Text style={styles.muted}>
        Les avis et la note sont écrits dans les pages du site (données structurées, llms.txt) au moment de la construction. Après chaque changement, le site est reconstruit automatiquement deux minutes plus tard.
      </Text>
      {status.configured ? (
        <Text style={styles.meta}>
          Dernier changement : {when(status.requested_at)} · Dernière reconstruction demandée : {when(status.sent_at)}
        </Text>
      ) : (
        <Text style={styles.muted}>
          À faire une fois : dans Netlify, site cantia.ch, Site configuration, Build & deploy, Build hooks, créez un hook « Avis » sur la branche de production et collez son lien ici.
        </Text>
      )}
      {!status.configured || editing ? (
        <View style={styles.row}>
          <TextInput
            style={[styles.input, { flex: 1, minWidth: 260 }]}
            value={hook}
            onChangeText={setHook}
            placeholder="https://api.netlify.com/build_hooks/…"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <AdminButton label="Enregistrer le lien" icon="check" tone="primary" disabled={!hook.trim()} onPress={saveHook} />
          {editing ? <AdminButton label="Annuler" onPress={() => setEditing(false)} /> : null}
        </View>
      ) : (
        <View style={styles.row}>
          <AdminButton label="Mettre à jour maintenant" icon="refresh-cw" tone="primary" onPress={rebuildNow} />
          <AdminButton label="Changer le lien" icon="link" onPress={() => setEditing(true)} />
        </View>
      )}
      {msg ? <Text style={styles.muted}>{msg}</Text> : null}
    </AdminCard>
  );
}

export default function AdminReviews() {
  const [reviews, setReviews] = useState<SiteReview[] | null>(null);
  const [settings, setSettings] = useState<SiteReviewSettings | null>(null);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    const [r, s] = await Promise.all([adminListSiteReviews(), adminGetSiteReviewSettings()]);
    setReviews(r);
    setSettings(s);
    setRefreshKey((k) => k + 1);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function toggle(r: SiteReview) {
    await adminSaveSiteReview({ ...r, visible: !r.visible });
    load();
  }

  async function remove(r: SiteReview) {
    if (typeof window !== 'undefined' && !window.confirm(`Supprimer l’avis de ${r.name} ?`)) return;
    await adminDeleteSiteReview(r.id!);
    load();
  }

  return (
    <AdminPage
      eyebrow="Communication"
      title="Avis"
      subtitle="La note Google et les avis affichés sur cantia.ch. Recopiés à la main depuis Google ou Trustpilot, mot pour mot, avec leur plateforme."
      actions={
        <View style={styles.row}>
          <AdminButton label="Ouvrir Google" icon="external-link" onPress={() => Linking.openURL(settings ? googleUrl(settings) : googleUrl(DEFAULT_SETTINGS))} />
          <AdminButton label="Ouvrir Trustpilot" icon="external-link" onPress={() => Linking.openURL(TRUSTPILOT)} />
        </View>
      }
    >
      {settings ? <ScoreCard key={`${settings.google_rating}-${settings.google_count}-${settings.google_url}-${settings.rating}-${settings.trustpilot_count}`} settings={settings} onChange={load} /> : null}
      <RebuildCard refreshKey={refreshKey} />

      <AdminSection
        title="Avis du site"
        subtitle="Les avis visibles défilent sur la page d’accueil, du plus récent au plus ancien, chacun avec le logo et les étoiles de sa plateforme. Google et les IA les reçoivent à la reconstruction automatique du site, deux minutes après le dernier changement."
        right={editing === 'new' ? null : <AdminButton label="Ajouter un avis" icon="plus" tone="primary" onPress={() => setEditing('new')} />}
      >
        {editing === 'new' ? (
          <ReviewEditor
            initial={{ ...EMPTY, date: today() }}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              load();
            }}
          />
        ) : null}
        {reviews === null ? null : reviews.length === 0 ? (
          <AdminEmpty icon="star" title="Aucun avis" text="Ajoutez les avis publiés sur Google ou Trustpilot." />
        ) : (
          <View style={{ gap: spacing.sm }}>
            {reviews.map((r) =>
              editing === r.id ? (
                <ReviewEditor
                  key={r.id}
                  initial={r}
                  onCancel={() => setEditing(null)}
                  onSaved={() => {
                    setEditing(null);
                    load();
                  }}
                />
              ) : (
                <AdminCard key={r.id} style={[{ gap: 6 }, !r.visible && { opacity: 0.6 }]}>
                  <View style={styles.row}>
                    <View style={{ flexDirection: 'row', gap: 3 }}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <View key={n} style={[styles.starSmall, { backgroundColor: n <= r.rating ? STAR[r.source] : colors.border }]}>
                          <Text style={styles.starGlyphSmall}>★</Text>
                        </View>
                      ))}
                    </View>
                    <Text style={styles.meta}>
                      {r.name} · {r.date}
                    </Text>
                    <Badge label={r.source === 'google' ? 'Google' : 'Trustpilot'} tone={r.source === 'google' ? 'info' : 'success'} />
                    {!r.visible ? <Badge label="Masqué" /> : null}
                    <View style={{ flex: 1 }} />
                    <Pressable onPress={() => setEditing(r.id!)} hitSlop={6} accessibilityLabel="Modifier">
                      <Feather name="edit-2" size={15} color={colors.textMuted} />
                    </Pressable>
                    <Pressable onPress={() => toggle(r)} hitSlop={6} accessibilityLabel={r.visible ? 'Masquer' : 'Afficher'}>
                      <Feather name={r.visible ? 'eye-off' : 'eye'} size={15} color={colors.textMuted} />
                    </Pressable>
                    <Pressable onPress={() => remove(r)} hitSlop={6} accessibilityLabel="Supprimer">
                      <Feather name="trash-2" size={15} color={colors.danger} />
                    </Pressable>
                  </View>
                  {r.title ? <Text style={styles.cardTitle}>{r.title}</Text> : null}
                  <Text style={styles.body}>« {r.text} »</Text>
                </AdminCard>
              ),
            )}
          </View>
        )}
      </AdminSection>
    </AdminPage>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  label: { fontSize: fontSize.xs, color: colors.textMuted, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 8, fontSize: fontSize.sm, color: colors.text, backgroundColor: colors.surface },
  error: { fontSize: fontSize.xs, color: colors.danger },
  muted: { fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 19 },
  cardTitle: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text },
  body: { fontSize: fontSize.sm, color: colors.text, lineHeight: 20 },
  meta: { fontSize: fontSize.xs, color: colors.textMuted },
  star: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 3 },
  starGlyph: { color: '#fff', fontSize: 16 },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: colors.surface },
  chipText: { fontSize: fontSize.sm, color: colors.text },
  starSmall: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  starGlyphSmall: { color: '#fff', fontSize: 10, lineHeight: 12 },
});
