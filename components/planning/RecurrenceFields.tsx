import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { DateField } from '../DateField';
import { useTranslation } from '../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../lib/theme';
import { ruleFromPreset, weekdayOf, type RecurrenceFreq, type RecurrencePreset, type RecurrenceRule } from '../../lib/planning/recurrence';

// The « Répéter » part of the planning form: a preset (never, every day,
// every week…) or a custom rule (every N days / weeks / months / years, on
// which weekdays), then when it stops (never, on a date, after N times).

export type RecurrenceEnd = 'never' | 'until' | 'count';

export interface RecurrenceState {
  preset: RecurrencePreset;
  freq: RecurrenceFreq;
  interval: string;
  weekdays: number[];
  end: RecurrenceEnd;
  until: string;
  count: string;
}

export function recurrenceStateFrom(rule: RecurrenceRule | null | undefined, preset: RecurrencePreset, startsOn: string): RecurrenceState {
  return {
    preset,
    freq: rule?.freq ?? 'weekly',
    interval: String(rule?.interval ?? 1),
    weekdays: rule?.weekdays?.length ? rule.weekdays : [weekdayOf(startsOn)],
    end: rule?.until ? 'until' : rule?.count ? 'count' : 'never',
    until: rule?.until ?? '',
    count: rule?.count ? String(rule.count) : '10',
  };
}

// The rule to save, or an error key (planning.*) when something is missing.
export function ruleFromState(s: RecurrenceState, startsOn: string): { rule: RecurrenceRule | null; error: string | null } {
  if (s.preset === 'none') return { rule: null, error: null };
  let rule: RecurrenceRule;
  if (s.preset === 'custom') {
    const interval = Math.max(1, Math.min(99, parseInt(s.interval, 10) || 1));
    if (s.freq === 'weekly' && s.weekdays.length === 0) return { rule: null, error: 'weekdaysRequired' };
    rule = { freq: s.freq, interval, ...(s.freq === 'weekly' ? { weekdays: [...s.weekdays].sort() } : {}) };
  } else {
    rule = ruleFromPreset(s.preset, startsOn);
  }
  if (s.end === 'until') {
    if (!s.until) return { rule: null, error: 'endsOnRequired' };
    if (s.until < startsOn) return { rule: null, error: 'endsBeforeStart' };
    rule.until = s.until;
  } else if (s.end === 'count') {
    const n = parseInt(s.count, 10);
    if (!n || n < 1 || n > 999) return { rule: null, error: 'countInvalid' };
    rule.count = n;
  }
  return { rule, error: null };
}

const PRESETS: RecurrencePreset[] = ['none', 'daily', 'weekly', 'biweekly', 'monthly', 'yearly', 'custom'];
const PRESET_KEYS: Record<RecurrencePreset, string> = {
  none: 'repeatNone',
  daily: 'repeatDaily',
  weekly: 'repeatWeekly',
  biweekly: 'repeatBiweekly',
  monthly: 'repeatMonthly',
  yearly: 'repeatYearly',
  custom: 'repeatCustom',
};
const FREQS: RecurrenceFreq[] = ['daily', 'weekly', 'monthly', 'yearly'];
const UNIT_KEYS: Record<RecurrenceFreq, string> = { daily: 'unitDay', weekly: 'unitWeek', monthly: 'unitMonth', yearly: 'unitYear' };
const DAY_KEYS = ['dayMon', 'dayTue', 'dayWed', 'dayThu', 'dayFri', 'daySat', 'daySun'];

interface Props {
  value: RecurrenceState;
  onChange: (next: RecurrenceState) => void;
  startsOn: string;
  disabled?: boolean;
}

export function RecurrenceFields({ value, onChange, startsOn, disabled }: Props) {
  const { t } = useTranslation();
  const set = (patch: Partial<RecurrenceState>) => onChange({ ...value, ...patch });
  const tp = (k: string) => t(`planning.${k}` as any);

  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={styles.label}>{tp('repeatLabel')}</Text>
      <View style={styles.chips}>
        {PRESETS.map((p) => (
          <Pressable
            key={p}
            disabled={disabled}
            onPress={() => set({ preset: p, ...(p === 'custom' && value.preset !== 'custom' ? { weekdays: [weekdayOf(startsOn)] } : {}) })}
            style={[styles.chip, value.preset === p && styles.chipActive]}
          >
            <Text style={[styles.chipText, value.preset === p && styles.chipTextActive]}>{tp(PRESET_KEYS[p])}</Text>
          </Pressable>
        ))}
      </View>

      {value.preset === 'custom' ? (
        <View style={styles.box}>
          <View style={styles.inline}>
            <Text style={styles.text}>{tp('every')}</Text>
            <TextInput
              style={[styles.input, styles.small]}
              value={value.interval}
              onChangeText={(v) => set({ interval: v.replace(/[^0-9]/g, '').slice(0, 2) })}
              keyboardType="number-pad"
              editable={!disabled}
              accessibilityLabel={tp('every')}
            />
            <View style={styles.chipsTight}>
              {FREQS.map((f) => (
                <Pressable key={f} disabled={disabled} onPress={() => set({ freq: f })} style={[styles.chip, styles.chipSmall, value.freq === f && styles.chipActive]}>
                  <Text style={[styles.chipText, value.freq === f && styles.chipTextActive]}>{tp(UNIT_KEYS[f])}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          {value.freq === 'weekly' ? (
            <>
              <Text style={[styles.label, { marginTop: spacing.sm }]}>{tp('onDays')}</Text>
              <View style={styles.chipsTight}>
                {DAY_KEYS.map((k, i) => {
                  const on = value.weekdays.includes(i);
                  return (
                    <Pressable
                      key={k}
                      disabled={disabled}
                      onPress={() => set({ weekdays: on ? value.weekdays.filter((d) => d !== i) : [...value.weekdays, i] })}
                      style={[styles.dayChip, on && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, on && styles.chipTextActive]}>{tp(k)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </View>
      ) : null}

      {value.preset !== 'none' ? (
        <View style={styles.box}>
          <Text style={styles.label}>{tp('endsLabel')}</Text>
          <View style={styles.chipsTight}>
            {(['never', 'until', 'count'] as const).map((e) => (
              <Pressable key={e} disabled={disabled} onPress={() => set({ end: e })} style={[styles.chip, styles.chipSmall, value.end === e && styles.chipActive]}>
                <Text style={[styles.chipText, value.end === e && styles.chipTextActive]}>{tp(e === 'never' ? 'endsNever' : e === 'until' ? 'endsOn' : 'endsAfter')}</Text>
              </Pressable>
            ))}
          </View>
          {value.end === 'until' ? (
            <View style={{ marginTop: spacing.sm }}>
              <DateField label={tp('endsOn')} value={value.until} onChange={(v) => set({ until: v ?? '' })} />
            </View>
          ) : value.end === 'count' ? (
            <View style={[styles.inline, { marginTop: spacing.sm }]}>
              <TextInput
                style={[styles.input, styles.small]}
                value={value.count}
                onChangeText={(v) => set({ count: v.replace(/[^0-9]/g, '').slice(0, 3) })}
                keyboardType="number-pad"
                editable={!disabled}
                accessibilityLabel={tp('occurrences')}
              />
              <Text style={styles.text}>{tp('occurrences')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: fontSize.sm, color: colors.textMuted, marginBottom: spacing.sm, fontWeight: '500' },
  text: { fontSize: fontSize.sm, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chipsTight: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSmall: { paddingHorizontal: 10, paddingVertical: 5 },
  dayChip: {
    minWidth: 42,
    alignItems: 'center',
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: fontSize.sm, color: colors.text },
  chipTextActive: { color: colors.primary, fontWeight: '600' },
  box: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
  },
  inline: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    fontSize: fontSize.md,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  small: { width: 54, textAlign: 'center' },
});
