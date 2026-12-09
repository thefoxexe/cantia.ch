import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { colors, radius, spacing } from '../../lib/theme';
import { getAppLocale } from '../../lib/translations';
import { moduleInfo, tr, type PermModule } from '../../lib/permissions/modules';
import { requestStepUp } from './StepUp';

// Modules the company locked behind the identity check (Sécurité page,
// organizations.locked_modules). The database refuses their data without a
// check of the last 30 minutes; this screen asks for the code before the
// module opens, then lets the person work for 30 minutes.

export interface LockState {
  locked: string[];
  openUntil: number | null;
}

export function useModuleLocks(organizationId: string | undefined) {
  const [state, setState] = useState<LockState>({ locked: [], openUntil: null });
  const refresh = useCallback(async () => {
    if (!organizationId) return setState({ locked: [], openUntil: null });
    const { data, error } = await supabase.rpc('module_lock_status', { p_org: organizationId });
    if (error || !data) return setState({ locked: [], openUntil: null });
    const d = data as { locked?: string[]; open_until?: string | null };
    setState({ locked: Array.isArray(d.locked) ? d.locked : [], openUntil: d.open_until ? Date.parse(d.open_until) : null });
  }, [organizationId]);
  useEffect(() => {
    refresh();
  }, [refresh]);
  // Lock again when the 30 minutes are over.
  useEffect(() => {
    if (!state.openUntil) return;
    const ms = state.openUntil - Date.now();
    if (ms <= 0) return;
    const id = setTimeout(() => setState((s) => ({ ...s })), ms + 500);
    return () => clearTimeout(id);
  }, [state.openUntil]);
  return { ...state, refresh };
}

export function isLockedNow(state: LockState, module: PermModule | null): boolean {
  if (!module || !state.locked.includes(module)) return false;
  return !state.openUntil || state.openUntil <= Date.now();
}

const COPY = {
  fr: {
    title: '{module} est protégé',
    text: 'Votre entreprise demande une confirmation d’identité pour ouvrir ce module. Une fois le code saisi, il reste ouvert 30 minutes.',
    button: 'Déverrouiller',
    failed: 'Le module reste verrouillé : le code n’a pas été confirmé.',
  },
  de: {
    title: '{module} ist geschützt',
    text: 'Ihr Unternehmen verlangt eine Identitätsbestätigung, um dieses Modul zu öffnen. Nach Eingabe des Codes bleibt es 30 Minuten offen.',
    button: 'Entsperren',
    failed: 'Das Modul bleibt gesperrt: Der Code wurde nicht bestätigt.',
  },
  it: {
    title: '{module} è protetto',
    text: 'La vostra azienda chiede una conferma d’identità per aprire questo modulo. Inserito il codice, resta aperto 30 minuti.',
    button: 'Sbloccare',
    failed: 'Il modulo resta bloccato: il codice non è stato confermato.',
  },
};

export function ModuleLockScreen({ module, onUnlocked }: { module: PermModule; onUnlocked: () => void }) {
  const l = getAppLocale();
  const c = l === 'de' ? COPY.de : l === 'it' ? COPY.it : COPY.fr;
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <View style={styles.icon}>
          <Feather name="lock" size={22} color={colors.success} />
        </View>
        <Text style={styles.title}>{c.title.replace('{module}', tr(moduleInfo(module).name))}</Text>
        <Text style={styles.text}>{c.text}</Text>
        <Pressable
          disabled={busy}
          onPress={async () => {
            setBusy(true);
            setFailed(false);
            const ok = await requestStepUp();
            setBusy(false);
            if (ok) onUnlocked();
            else setFailed(true);
          }}
          style={({ hovered }: any) => [styles.button, hovered && { opacity: 0.92 }]}
        >
          <Feather name="unlock" size={15} color="#fff" />
          <Text style={styles.buttonText}>{c.button}</Text>
        </Pressable>
        {failed ? <Text style={styles.failed}>{c.failed}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, zIndex: 20 },
  card: { width: '100%', maxWidth: 440, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.xl, alignItems: 'center', gap: spacing.md },
  icon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.successSoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '700', color: '#1F2420', textAlign: 'center' },
  text: { fontSize: 14, lineHeight: 21, color: colors.textMuted, textAlign: 'center' },
  button: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#1F2420', paddingHorizontal: 18, paddingVertical: 11, borderRadius: radius.sm, marginTop: spacing.xs },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  failed: { fontSize: 13, color: colors.danger, textAlign: 'center' },
});
