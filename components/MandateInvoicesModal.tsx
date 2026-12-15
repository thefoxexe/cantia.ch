import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { invokeFunction } from '../lib/api/functions';
import { currentPeriod, periodLabel, previousPeriod, type BillingLocale } from '../lib/mandates/billing';
import { useTranslation } from '../lib/translations';
import { colors, fontSize, radius, spacing } from '../lib/theme';

// Manual run of the monthly preparation (edge function mandate-invoices),
// for a month the cron hasn't covered yet: a mandate set up mid-month, or
// the current month before it ends.
export function MandateInvoicesModal({
  visible,
  organizationId,
  onClose,
  onDone,
}: {
  visible: boolean;
  organizationId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const loc: BillingLocale = lang === 'de' || lang === 'it' ? lang : 'fr';
  const periods = [previousPeriod(), currentPeriod()];
  const [period, setPeriod] = useState(periods[0]);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setRunning(true);
    setMessage(null);
    setError(null);
    const { data, error: err } = await invokeFunction<{ created: number }>('mandate-invoices', { organization_id: organizationId, period });
    setRunning(false);
    if (err) {
      setError(err);
      return;
    }
    const n = data?.created ?? 0;
    setMessage(n > 0 ? t('mandateBilling.prepareDone', { count: n }) : t('mandateBilling.prepareNone'));
    if (n > 0) onDone();
  }

  function close() {
    setMessage(null);
    setError(null);
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('mandateBilling.prepareTitle')}</Text>
            <Pressable onPress={close} hitSlop={8}>
              <Feather name="x" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
          <Text style={styles.hint}>{t('mandateBilling.prepareHint')}</Text>
          <Text style={styles.label}>{t('mandateBilling.prepareMonth')}</Text>
          <View style={styles.chips}>
            {periods.map((p) => (
              <Pressable key={p} onPress={() => setPeriod(p)} style={[styles.chip, period === p && styles.chipActive]}>
                <Text style={[styles.chipText, period === p && styles.chipTextActive]}>{periodLabel(p, loc)}</Text>
              </Pressable>
            ))}
          </View>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Pressable onPress={run} disabled={running} style={styles.button}>
            {running ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.buttonText}>{t('mandateBilling.prepareRun')}</Text>}
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  sheet: { width: '100%', maxWidth: 440, backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  title: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text, flex: 1 },
  hint: { fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 19, marginBottom: spacing.md },
  label: { fontSize: fontSize.sm, color: colors.textMuted, fontWeight: '500', marginBottom: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: fontSize.sm, color: colors.text, fontWeight: '500' },
  chipTextActive: { color: '#fff' },
  message: { fontSize: fontSize.sm, color: colors.text, lineHeight: 19, marginBottom: spacing.md },
  error: { fontSize: fontSize.sm, color: colors.danger, lineHeight: 19, marginBottom: spacing.md },
  button: { backgroundColor: colors.primary, borderRadius: radius.lg, paddingVertical: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: fontSize.sm },
});
