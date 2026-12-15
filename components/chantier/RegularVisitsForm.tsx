import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card } from '../ui';
import { DateField } from '../DateField';
import { parseFlexibleTime } from '../../lib/api/payroll';
import { useTranslation } from '../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../lib/theme';
import type { RecurrenceRule } from '../../lib/planning/recurrence';

// The visits of a regular mandate, asked when it is created: which days,
// how often, at what time and who goes. They become one repeating planning
// task on the mandate, which the monthly facture is prepared from.

export type VisitFrequency = 'weekly' | 'biweekly' | 'monthly';

export interface RegularVisits {
  weekdays: number[]; // 0 = Monday … 6 = Sunday
  frequency: VisitFrequency;
  startsOn: string; // first possible visit
  startTime: string;
  endTime: string;
  memberUserIds: string[];
}

export function emptyRegularVisits(today: string, userId: string | undefined): RegularVisits {
  return { weekdays: [], frequency: 'weekly', startsOn: today, startTime: '08:00', endTime: '12:00', memberUserIds: userId ? [userId] : [] };
}

export function visitsRule(v: RegularVisits): RecurrenceRule {
  if (v.frequency === 'monthly') return { freq: 'monthly', interval: 1 };
  return { freq: 'weekly', interval: v.frequency === 'biweekly' ? 2 : 1, weekdays: [...v.weekdays].sort() };
}

// First visit on or after startsOn that falls on one of the chosen days, so
// the series starts on a real visit (a monthly one starts on that date).
export function firstVisitDate(v: RegularVisits): string {
  if (v.frequency === 'monthly' || v.weekdays.length === 0) return v.startsOn;
  const [y, m, d] = v.startsOn.split('-').map(Number);
  for (let i = 0; i < 7; i++) {
    const date = new Date(Date.UTC(y, m - 1, d + i));
    if (v.weekdays.includes((date.getUTCDay() + 6) % 7)) return date.toISOString().slice(0, 10);
  }
  return v.startsOn;
}

export function visitHours(v: RegularVisits): number {
  const s = parseFlexibleTime(v.startTime);
  const e = parseFlexibleTime(v.endTime);
  if (!s || !e) return 0;
  const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return Math.max(0, Math.round(((mins(e) - mins(s)) / 60) * 100) / 100);
}

export type VisitsError = 'daysRequired' | 'timeInvalid' | 'teamRequired' | null;

export function checkVisits(v: RegularVisits): VisitsError {
  if (v.frequency !== 'monthly' && v.weekdays.length === 0) return 'daysRequired';
  if (visitHours(v) <= 0) return 'timeInvalid';
  if (v.memberUserIds.length === 0) return 'teamRequired';
  return null;
}

const DAY_KEYS = ['dayMon', 'dayTue', 'dayWed', 'dayThu', 'dayFri', 'daySat', 'daySun'];
const FREQS: { key: VisitFrequency; label: 'freqWeekly' | 'freqBiweekly' | 'freqMonthly' }[] = [
  { key: 'weekly', label: 'freqWeekly' },
  { key: 'biweekly', label: 'freqBiweekly' },
  { key: 'monthly', label: 'freqMonthly' },
];

export function RegularVisitsForm({
  value,
  onChange,
  members,
}: {
  value: RegularVisits;
  onChange: (patch: Partial<RegularVisits>) => void;
  members: { user_id: string; full_name: string | null }[];
}) {
  const { t } = useTranslation();
  const hours = visitHours(value);
  return (
    <Card>
      <Text style={styles.label}>{t('newChantier.frequencyLabel')}</Text>
      <View style={styles.chips}>
        {FREQS.map((f) => {
          const on = value.frequency === f.key;
          return (
            <Pressable key={f.key} onPress={() => onChange({ frequency: f.key })} style={[styles.chip, on && styles.chipActive]}>
              <Text style={[styles.chipText, on && styles.chipTextActive]}>{t(`newChantier.${f.label}`)}</Text>
            </Pressable>
          );
        })}
      </View>

      {value.frequency !== 'monthly' ? (
        <>
          <Text style={[styles.label, styles.gap]}>{t('newChantier.daysLabel')}</Text>
          <View style={styles.chips}>
            {DAY_KEYS.map((k, i) => {
              const on = value.weekdays.includes(i);
              return (
                <Pressable
                  key={k}
                  onPress={() => onChange({ weekdays: on ? value.weekdays.filter((d) => d !== i) : [...value.weekdays, i] })}
                  style={[styles.dayChip, on && styles.chipActive]}
                >
                  <Text style={[styles.chipText, on && styles.chipTextActive]}>{t(`planning.${k}` as any)}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      <View style={[styles.row, styles.gap]}>
        <View style={{ flex: 1, minWidth: 180 }}>
          <DateField
            label={value.frequency === 'monthly' ? t('newChantier.monthlyDateLabel') : t('newChantier.fromLabel')}
            value={value.startsOn}
            onChange={(v) => v && onChange({ startsOn: v })}
          />
        </View>
        <View style={{ flex: 1, minWidth: 180 }}>
          <Text style={styles.label}>{t('newChantier.timeLabel')}</Text>
          <View style={styles.timeRow}>
            <TextInput
              style={styles.input}
              value={value.startTime}
              onChangeText={(startTime) => onChange({ startTime })}
              onBlur={() => onChange({ startTime: parseFlexibleTime(value.startTime) ?? value.startTime })}
              placeholder="08:00"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel={t('planning.startTime')}
            />
            <Text style={styles.dash}>–</Text>
            <TextInput
              style={styles.input}
              value={value.endTime}
              onChangeText={(endTime) => onChange({ endTime })}
              onBlur={() => onChange({ endTime: parseFlexibleTime(value.endTime) ?? value.endTime })}
              placeholder="12:00"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel={t('planning.endTime')}
            />
            {hours > 0 ? <Text style={styles.hours}>{t('newChantier.hoursPerVisit', { hours: String(hours).replace('.', ',') })}</Text> : null}
          </View>
        </View>
      </View>

      {members.length > 1 ? (
        <>
          <Text style={[styles.label, styles.gap]}>{t('newChantier.teamLabel')}</Text>
          <View style={styles.chips}>
            {members.map((m) => {
              const on = value.memberUserIds.includes(m.user_id);
              return (
                <Pressable
                  key={m.user_id}
                  onPress={() =>
                    onChange({ memberUserIds: on ? value.memberUserIds.filter((id) => id !== m.user_id) : [...value.memberUserIds, m.user_id] })
                  }
                  style={[styles.chip, on && styles.chipActive]}
                >
                  <Text style={[styles.chipText, on && styles.chipTextActive]}>{m.full_name || t('common.member')}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: fontSize.sm, color: colors.textMuted, marginBottom: spacing.sm, fontWeight: '500' },
  gap: { marginTop: spacing.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  dayChip: { minWidth: 48, alignItems: 'center', paddingHorizontal: spacing.sm, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: fontSize.sm, color: colors.text, fontWeight: '500' },
  chipTextActive: { color: '#fff' },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.md },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    width: 84,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: fontSize.md,
    color: colors.text,
    backgroundColor: colors.surface,
    textAlign: 'center',
  },
  dash: { color: colors.textMuted, fontSize: fontSize.md },
  hours: { fontSize: fontSize.sm, color: colors.textMuted, marginLeft: spacing.xs },
});
