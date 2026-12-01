import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from './ui';
import { useTranslation } from '../lib/translations';
import { colors, fontSize, radius, spacing } from '../lib/theme';

// Shown on « Choisir votre plan » when someone picks a plan that starts
// with a free trial, right before Stripe asks for a card: why a card,
// nothing charged today, cancel in two clicks, refund if forgotten.
// Signed by the team. Tapping outside or « Retour » closes it.
export function TrialCardNote({
  visible,
  trialDays,
  firstCharge,
  busy,
  onContinue,
  onClose,
}: {
  visible: boolean;
  trialDays: number;
  firstCharge: string;
  busy?: boolean;
  onContinue: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const points: { title: string; text: string }[] = [
    { title: t('trialCard.todayTitle'), text: t('trialCard.todayText', { date: firstCharge }) },
    { title: t('trialCard.trialTitle', { count: trialDays }), text: t('trialCard.trialText') },
    { title: t('trialCard.refundTitle'), text: t('trialCard.refundText') },
  ];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('trialCard.back')}>
        <Pressable style={styles.card} onPress={() => {}}>
          <Text style={styles.eyebrow}>{t('trialCard.badge').toUpperCase()}</Text>
          <Text style={styles.title}>{t('trialCard.title')}</Text>
          <Text style={styles.lead}>{t('trialCard.lead')}</Text>
          <View style={styles.points}>
            {points.map((p) => (
              <View key={p.title} style={styles.point}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.pointTitle}>{p.title}</Text>
                  <Text style={styles.pointText}>{p.text}</Text>
                </View>
              </View>
            ))}
          </View>
          <Text style={styles.contact}>
            {t('trialCard.contact')}{' '}
            <Text style={styles.link} onPress={() => Linking.openURL('mailto:info@cantia.ch')}>
              info@cantia.ch
            </Text>
          </Text>
          <Text style={styles.sign}>{t('trialCard.sign')}</Text>
          <View style={styles.actions}>
            <Button title={t('trialCard.continue')} onPress={onContinue} loading={busy} disabled={busy} />
            <Pressable onPress={onClose} hitSlop={8} style={styles.back}>
              <Text style={styles.backText}>{t('trialCard.back')}</Text>
            </Pressable>
          </View>
          <View style={styles.secure}>
            <Text style={styles.secureText}>{t('trialCard.secure')}</Text>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(20,18,14,0.55)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  card: { width: '100%', maxWidth: 480, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.md },
  eyebrow: { fontSize: fontSize.xs, fontWeight: '700', letterSpacing: 1.2, color: colors.primary },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, letterSpacing: -0.3 },
  lead: { fontSize: fontSize.md, lineHeight: 23, color: colors.text },
  points: { gap: spacing.md, marginTop: 4 },
  point: { flexDirection: 'row', borderLeftWidth: 2, borderLeftColor: colors.primary, paddingLeft: spacing.md },
  pointTitle: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text },
  pointText: { fontSize: fontSize.sm, lineHeight: 19, color: colors.textMuted },
  contact: { fontSize: fontSize.sm, color: colors.textMuted, marginTop: 4 },
  link: { color: colors.primary, fontWeight: '700' },
  sign: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
  back: { alignSelf: 'center', paddingVertical: 4 },
  backText: { fontSize: fontSize.sm, color: colors.textMuted, fontWeight: '600' },
  secure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  secureText: { fontSize: fontSize.xs, color: colors.textMuted },
});
