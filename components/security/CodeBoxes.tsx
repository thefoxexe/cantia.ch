import { forwardRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius } from '../../lib/theme';

// Six boxes for a 6-digit code. One real field sits over them (so paste,
// the phone's "code from Messages" suggestion and password managers work);
// the boxes only show what it holds.
export const CodeBoxes = forwardRef<TextInput, { value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; error?: boolean; autoFocus?: boolean; label: string }>(
  function CodeBoxes({ value, onChange, onComplete, error, autoFocus, label }, ref) {
    const [focused, setFocused] = useState(false);
    const digits = value.replace(/\D/g, '').slice(0, 6);
    return (
      <Pressable style={styles.row} accessibilityLabel={label}>
        {Array.from({ length: 6 }, (_, i) => {
          const active = focused && (i === digits.length || (digits.length === 6 && i === 5));
          return (
            <View key={i} style={[styles.box, i === 3 && styles.gap, !!digits[i] && styles.filled, active && styles.active, error && styles.error]}>
              <Text style={styles.digit}>{digits[i] ?? ''}</Text>
            </View>
          );
        })}
        <TextInput
          ref={ref}
          value={digits}
          onChangeText={(v) => {
            const d = v.replace(/\D/g, '').slice(0, 6);
            onChange(d);
            if (d.length === 6) onComplete?.(d);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          autoFocus={autoFocus}
          caretHidden
          accessibilityLabel={label}
          style={[styles.input, Platform.OS === 'web' && ({ outlineStyle: 'none', color: 'transparent', caretColor: 'transparent' } as any)]}
        />
      </Pressable>
    );
  },
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'center', gap: 8, position: 'relative' },
  box: {
    flex: 1,
    maxWidth: 52,
    aspectRatio: 0.84,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gap: { marginLeft: 10 },
  filled: { borderColor: colors.textMuted },
  active: { borderColor: colors.primary, borderWidth: 2 },
  error: { borderColor: colors.danger },
  digit: { fontSize: 24, fontWeight: '700', color: colors.text, fontVariant: ['tabular-nums'] },
  input: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: Platform.OS === 'web' ? 1 : 0.02, color: 'transparent', fontSize: 1 },
});
