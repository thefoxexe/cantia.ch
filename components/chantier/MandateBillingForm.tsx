import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, Field } from '../ui';
import { useTranslation } from '../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../lib/theme';
import type { BillingMode } from '../../lib/mandates/billing';

// « Facturation régulière » of a chantier (migration 20261215200000): when a
// mode is chosen, the chantier is a regular mandate and its monthly facture
// is prepared as a draft from the visits planned on it.

export interface MandateBilling {
  mode: BillingMode | null;
  rate: string;
  hoursPerVisit: string;
  label: string;
  note: string;
}

export const EMPTY_MANDATE_BILLING: MandateBilling = { mode: null, rate: '', hoursPerVisit: '', label: '', note: '' };

export function mandateBillingFromProject(p: any): MandateBilling {
  return {
    mode: p.billing_mode ?? null,
    rate: p.billing_rate != null ? String(p.billing_rate) : '',
    hoursPerVisit: p.billing_hours_per_visit != null ? String(p.billing_hours_per_visit) : '',
    label: p.billing_label ?? '',
    note: p.billing_note ?? '',
  };
}

function num(raw: string): number | null {
  const n = Number(raw.replace(/[’'\s]/g, '').replace(',', '.'));
  return raw.trim() && Number.isFinite(n) && n >= 0 ? n : null;
}

export function mandateBillingRow(v: MandateBilling) {
  return {
    billing_mode: v.mode,
    billing_rate: v.mode ? num(v.rate) : null,
    billing_hours_per_visit: v.mode ? num(v.hoursPerVisit) : null,
    billing_label: v.mode ? v.label.trim() || null : null,
    billing_note: v.mode ? v.note.trim() || null : null,
  };
}

const MODES: { key: BillingMode | null; labelKey: 'modeNone' | 'modeHour' | 'modeVisit' | 'modeMonthly' }[] = [
  { key: null, labelKey: 'modeNone' },
  { key: 'hour', labelKey: 'modeHour' },
  { key: 'visit', labelKey: 'modeVisit' },
  { key: 'monthly', labelKey: 'modeMonthly' },
];

export function MandateBillingForm({
  value,
  onChange,
  editable,
  creating = false,
}: {
  value: MandateBilling;
  onChange: (patch: Partial<MandateBilling>) => void;
  editable: boolean;
  // New regular mandate: a mode is required and the hours come from the
  // visit times just entered, so « Aucune » and the hours field are hidden.
  creating?: boolean;
}) {
  const { t } = useTranslation();
  const rateLabel =
    value.mode === 'hour' ? t('mandateBilling.rateHour') : value.mode === 'visit' ? t('mandateBilling.rateVisit') : t('mandateBilling.rateMonthly');
  return (
    <Card>
      <Text style={styles.label}>{t('mandateBilling.modeLabel')}</Text>
      <View style={styles.chips}>
        {MODES.filter((m) => !creating || m.key).map((m) => {
          const active = value.mode === m.key;
          return (
            <Pressable
              key={m.labelKey}
              disabled={!editable}
              onPress={() => onChange({ mode: m.key })}
              style={[styles.chip, active && styles.chipActive]}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{t(`mandateBilling.${m.labelKey}`)}</Text>
            </Pressable>
          );
        })}
      </View>
      {value.mode ? (
        <View style={{ marginTop: spacing.md }}>
          <View style={styles.row}>
            <View style={{ flex: 1, minWidth: 160 }}>
              <Field label={rateLabel} value={value.rate} onChangeText={(rate) => onChange({ rate })} keyboardType="decimal-pad" placeholder="0.00" editable={editable} />
            </View>
            {creating ? null : <View style={{ flex: 1, minWidth: 160 }}>
              <Field
                label={t('mandateBilling.hoursLabel')}
                value={value.hoursPerVisit}
                onChangeText={(hoursPerVisit) => onChange({ hoursPerVisit })}
                keyboardType="decimal-pad"
                placeholder="4"
                editable={editable}
              />
            </View>}
          </View>
          {creating ? null : <Text style={styles.hint}>{t('mandateBilling.hoursHint')}</Text>}
          <Field
            label={t('mandateBilling.labelLabel')}
            value={value.label}
            onChangeText={(label) => onChange({ label })}
            placeholder={t('mandateBilling.labelPlaceholder')}
            editable={editable}
          />
          <Field
            label={t('mandateBilling.noteLabel')}
            value={value.note}
            onChangeText={(note) => onChange({ note })}
            placeholder={t('mandateBilling.notePlaceholder')}
            editable={editable}
            multiline
          />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: fontSize.sm, color: colors.textMuted, marginBottom: spacing.sm, fontWeight: '500' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: fontSize.sm, color: colors.text, fontWeight: '500' },
  chipTextActive: { color: '#fff' },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md },
  hint: { fontSize: fontSize.xs, color: colors.textMuted, lineHeight: 16, marginTop: -spacing.xs, marginBottom: spacing.md },
});
