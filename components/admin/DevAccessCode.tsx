import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, fontSize, radius, spacing } from '../../lib/theme';
import { supabase } from '../../lib/supabase';

// The developer access promotion code (100 % for life on Stripe). It is not
// in the code base: it lives in public.admin_secrets, readable by platform
// admins only, and is fetched only when « Afficher » is pressed.
export function DevAccessCode() {
  const [value, setValue] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function reveal() {
    if (value) {
      setValue(null);
      return;
    }
    const { data, error: e } = await supabase.from('admin_secrets').select('value, note').eq('key', 'dev_promo_code').maybeSingle();
    if (e || !data) setError(e?.message ?? 'Introuvable');
    else {
      setValue(data.value);
      setNote(data.note);
    }
  }

  async function copy() {
    if (!value || Platform.OS !== 'web') return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  return (
    <View style={styles.box}>
      <Feather name="key" size={14} color={colors.textMuted} />
      <Text style={styles.label}>Accès développeur</Text>
      {value ? (
        <Pressable onPress={copy} accessibilityLabel="Copier le code">
          <Text style={styles.code} selectable>
            {value}
            {copied ? '  copié' : ''}
          </Text>
        </Pressable>
      ) : (
        <Text style={styles.hidden}>••••••••</Text>
      )}
      <Pressable onPress={reveal} style={styles.btn}>
        <Text style={styles.btnText}>{value ? 'Masquer' : 'Afficher'}</Text>
      </Pressable>
      {value && note ? <Text style={styles.note}>{note}</Text> : null}
      {error ? <Text style={[styles.note, { color: colors.danger }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.surface },
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  hidden: { fontSize: fontSize.sm, color: colors.textMuted, letterSpacing: 2 },
  code: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text, fontFamily: Platform.OS === 'web' ? 'ui-monospace, Menlo, monospace' : undefined },
  btn: { marginLeft: 'auto', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  btnText: { fontSize: fontSize.xs, color: colors.text, fontWeight: '600' },
  note: { width: '100%', fontSize: fontSize.xs, color: colors.textMuted, lineHeight: 17 },
});
