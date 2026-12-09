import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { colors, fontSize, radius, spacing } from '../../lib/theme';
import { getAppLocale } from '../../lib/translations';
import { MODULES, tr, type PermModule } from '../../lib/permissions/modules';
import { stepUpText, withStepUp } from './StepUp';
import { showSavedCheckmark } from '../SaveConfirmation';

// Sécurité page, administrators: the modules that ask for the code before
// they open (organizations.locked_modules, enforced by the database; see
// 20261209190000_roles_levels_and_locks.sql). Changing them is itself a
// checked action.

const GREEN = '#2F6B3F';
const INK = '#1F2420';

const COPY = {
  fr: {
    title: 'Modules protégés par un code',
    text: 'Choisissez les modules qui demandent une confirmation d’identité avant de s’ouvrir, même à une personne connectée. Le code va sur le téléphone ou la boîte e-mail de la personne elle-même ; une fois saisi, le module reste ouvert 30 minutes.',
    who: 'Seules les personnes dont le rôle ouvre le module peuvent demander le code. Pour les autres, il n’existe pas.',
    on: 'Protégé',
    off: 'Libre',
    save: 'Enregistrer',
  },
  de: {
    title: 'Mit Code geschützte Module',
    text: 'Wählen Sie die Module, die vor dem Öffnen eine Identitätsbestätigung verlangen, auch bei angemeldeten Personen. Der Code geht auf das Telefon oder an die E-Mail-Adresse der Person selbst; danach bleibt das Modul 30 Minuten offen.',
    who: 'Nur Personen, deren Rolle das Modul öffnet, können den Code anfordern. Für alle anderen existiert es nicht.',
    on: 'Geschützt',
    off: 'Frei',
    save: 'Speichern',
  },
  it: {
    title: 'Moduli protetti da un codice',
    text: 'Scegliete i moduli che chiedono una conferma d’identità prima di aprirsi, anche a una persona connessa. Il codice va sul telefono o all’e-mail della persona stessa; inserito, il modulo resta aperto 30 minuti.',
    who: 'Solo le persone il cui ruolo apre il modulo possono chiedere il codice. Per le altre non esiste.',
    on: 'Protetto',
    off: 'Libero',
    save: 'Salvare',
  },
};

export function ModuleLocksCard({ organizationId }: { organizationId: string }) {
  const l = getAppLocale();
  const c = l === 'de' ? COPY.de : l === 'it' ? COPY.it : COPY.fr;
  const [saved, setSaved] = useState<string[] | null>(null);
  const [draft, setDraft] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('module_lock_status', { p_org: organizationId });
    if (e) return setSaved(null);
    const locked = Array.isArray((data as any)?.locked) ? ((data as any).locked as string[]) : [];
    setSaved(locked);
    setDraft(locked);
  }, [organizationId]);

  useEffect(() => {
    load();
  }, [load]);

  // Not deployed yet: nothing to show.
  if (saved === null) return null;

  const changed = [...draft].sort().join() !== [...saved].sort().join();
  const lockable = MODULES.filter((m) => m.lockable);

  async function save() {
    setBusy(true);
    setError(null);
    const { error: e } = await withStepUp(() =>
      supabase.from('organizations').update({ locked_modules: draft } as any).eq('id', organizationId),
    );
    setBusy(false);
    if (e) return setError(stepUpText(e.message));
    showSavedCheckmark();
    load();
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{c.title}</Text>
      <Text style={styles.body}>{c.text}</Text>
      <View style={styles.list}>
        {lockable.map((m, i) => {
          const on = draft.includes(m.key);
          return (
            <Pressable
              key={m.key}
              onPress={() => setDraft((d) => (on ? d.filter((x) => x !== m.key) : [...d, m.key as PermModule]))}
              style={({ hovered }: any) => [styles.row, i === lockable.length - 1 && { borderBottomWidth: 0 }, hovered && { backgroundColor: '#FAF8F3' }]}
            >
              <Feather name={on ? 'lock' : 'unlock'} size={15} color={on ? GREEN : colors.textMuted} />
              <Text style={styles.name}>{tr(m.name)}</Text>
              <View style={[styles.toggle, on && styles.toggleOn]}>
                <Text style={[styles.toggleText, on && { color: '#fff' }]}>{on ? c.on : c.off}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.foot}>
        <Feather name="info" size={13} color={colors.textMuted} />
        <Text style={styles.footText}>{c.who}</Text>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {changed ? (
        <Pressable onPress={save} disabled={busy} style={[styles.save, busy && { opacity: 0.6 }]}>
          <Text style={styles.saveText}>{c.save}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md, marginBottom: spacing.lg },
  title: { fontSize: fontSize.md, fontWeight: '700', color: INK },
  body: { fontSize: 14, lineHeight: 21, color: colors.textMuted },
  list: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: '#fff' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  name: { flex: 1, fontSize: 14, fontWeight: '600', color: INK },
  toggle: { minWidth: 86, alignItems: 'center', paddingVertical: 5, paddingHorizontal: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
  toggleOn: { backgroundColor: GREEN, borderColor: GREEN },
  toggleText: { fontSize: 12.5, fontWeight: '700', color: colors.textMuted },
  foot: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  footText: { flex: 1, fontSize: 12.5, lineHeight: 18, color: colors.textMuted },
  error: { fontSize: 13, color: colors.danger },
  save: { alignSelf: 'flex-start', backgroundColor: INK, paddingHorizontal: 18, paddingVertical: 10, borderRadius: radius.sm },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
