import { Text, View, StyleSheet } from 'react-native';
import { colors, fontSize, radius, spacing } from '../lib/theme';

interface DateFieldProps {
  label: string;
  value: string | null; // ISO "AAAA-MM-JJ", or '' / null for empty
  onChange: (iso: string | null) => void;
  placeholder?: string;
  // 'kit': same label and box as the other fields of the ledger kit forms
  // (kit.fieldLabel / kit.input), so a date sits level with them.
  variant?: 'kit';
}

// Browser-native date input — zero-dependency and gives a proper date
// picker UI on web; DateField.tsx (resolved on iOS/Android instead) opens
// @react-native-community/datetimepicker for the same job there.
export function DateField({ label, value, onChange, variant }: DateFieldProps) {
  const k = variant === 'kit';
  return (
    <View style={k ? styles.kitWrap : styles.wrap}>
      <Text style={k ? styles.kitLabel : styles.label}>{label}</Text>
      <input
        type="date"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        style={k ? kitInput : {
          border: `1px solid ${colors.border}`,
          borderRadius: radius.md,
          padding: `${spacing.sm}px ${spacing.md}px`,
          fontSize: fontSize.md,
          color: colors.text,
          backgroundColor: colors.surface,
          fontFamily: 'inherit',
          width: '100%',
          boxSizing: 'border-box',
        }}
      />
    </View>
  );
}

const kitInput = {
  border: `1px solid ${colors.border}`,
  borderRadius: radius.lg,
  padding: `0 ${spacing.md}px`,
  height: 46,
  fontSize: fontSize.md,
  color: colors.text,
  backgroundColor: colors.bg,
  fontFamily: 'inherit',
  width: '100%',
  boxSizing: 'border-box' as const,
  textAlign: 'left' as const,
  display: 'block',
  WebkitAppearance: 'none' as const,
  appearance: 'none' as const,
};

const styles = StyleSheet.create({
  kitWrap: { gap: 6 },
  kitLabel: { fontSize: fontSize.xs, fontWeight: '700', color: colors.textMuted, letterSpacing: 0.2 },
  wrap: { marginBottom: spacing.md },
  label: { fontSize: fontSize.sm, color: colors.textMuted, marginBottom: spacing.xs, fontWeight: '500' },
});
