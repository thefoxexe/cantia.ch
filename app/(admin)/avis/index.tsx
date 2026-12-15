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

function ScoreCard({ settings, onChange }: { settings: SiteReviewSettings; onChange: () => void }) {
  const [text, setText] = useState(settings.google_rating != null ? String(settings.google_rating).replace('.', ',') : '');
  const [count, setCount] = useState(settings.google_count != null ? String(settings.google_count) : '');
  const [url, setUrl] = useState(settings.google_url ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const parsed = text.trim() === '' ? null : Number(text.replace(',', '.'));
  const parsedCount = count.trim() === '' ? null : Number(count.trim());
  const valid =
    (parsed === null || (Number.isFinite(parsed) && parsed >= 1 && parsed <= 5)) &&
    (parsedCount === null || (Number.isInteger(parsedCount) && parsedCount >= 0)) &&
    (url.trim() === '' || /^https:\/\//.test(url.trim()));

  async function save(patch: Partial<SiteReviewSettings>) {
    const err = await adminSaveSiteReviewSettings(patch);
    setMsg(err ?? 'Enregistré. Le site l’affiche tout de suite.');
    onChange();
  }

  return (
    <AdminCard style={{ gap: spacing.sm }}>
      <Text style={styles.cardTitle}>Note Google</Text>
      <Text style={styles.muted}>
        Recopiez la note et le nombre d’avis affichés sur la fiche Google de Cantia, par exemple 4,9 et 12. Le site affiche « 4,9/5 sur Google · 12 avis » sous le héros (auf Google, su Google selon la langue) et la note dans le badge Google du pied de page. Note vide : la moyenne des avis Google ci-dessous ; sans avis Google, la ligne n’apparaît pas.
      </Text>
      <View style={styles.row}>
        <View>
          <Text style={styles.label}>Note</Text>
          <TextInput style={[styles.input, { width: 90 }]} value={text} onChangeText={setText} placeholder="4,9" placeholderTextColor={colors.textMuted} keyboardType="decimal-pad" />
        </View>
        <View>
          <Text style={styles.label}>Nombre d’avis</Text>
          <TextInput style={[styles.input, { width: 110 }]} value={count} onChangeText={setCount} placeholder="12" placeholderTextColor={colors.textMuted} keyboardType="number-pad" />
        </View>
        <View style={{ flex: 1, minWidth: 240 }}>
          <Text style={styles.label}>Lien de la fiche Google (vide : la fiche Cantia sur Google Maps)</Text>
          <TextInput style={styles.input} value={url} onChangeText={setUrl} placeholder={googleUrl({ ...settings, google_url: null })} placeholderTextColor={colors.textMuted} autoCapitalize="none" autoCorrect={false} />
        </View>
      </View>
      <View style={styles.row}>
        <AdminButton
          label="Enregistrer"
          icon="check"
          tone="primary"
          disabled={!valid}
          onPress={() => save({ google_rating: parsed === null ? null : Math.round(parsed * 10) / 10, google_count: parsedCount, google_url: url.trim() || null })}
        />
        <AdminButton
          label={settings.show_in_hero ? 'Masquer du héros' : 'Afficher dans le héros'}
          icon={settings.show_in_hero ? 'eye-off' : 'eye'}
          onPress={() => save({ show_in_hero: !settings.show_in_hero })}
        />
      </View>
      {!valid ? <Text style={styles.error}>Une note entre 1 et 5, un nombre d’avis entier, un lien qui commence par https://.</Text> : null}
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
          <AdminButton label="Ouvrir Google" icon="external-link" onPress={() => Linking.openURL(settings ? googleUrl(settings) : googleUrl({ rating: null, show_in_hero: true, google_rating: null, google_count: null, google_url: null }))} />
          <AdminButton label="Ouvrir Trustpilot" icon="external-link" onPress={() => Linking.openURL(TRUSTPILOT)} />
        </View>
      }
    >
      {settings ? <ScoreCard key={`${settings.google_rating}-${settings.google_count}-${settings.google_url}`} settings={settings} onChange={load} /> : null}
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
