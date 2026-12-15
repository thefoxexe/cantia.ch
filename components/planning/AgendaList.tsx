import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { PlanningAssignmentWithNames } from '../../lib/api/planning';
import { colors, fontSize, radius, spacing } from '../../lib/theme';

// The planning on a phone: one day under the other, each with its events as
// a plain list (time, what, who). A grid of people × days does not fit on a
// narrow screen; a list scrolls naturally and every label stays readable.

const hm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '');
const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AgendaList({
  days,
  events,
  visibleMemberIds,
  colorFor,
  labelFor,
  dayTitle,
  privateLabel,
  allDayLabel,
  emptyLabel,
  onPressEvent,
  onCreateOnDay,
}: {
  days: Date[];
  events: PlanningAssignmentWithNames[];
  visibleMemberIds: string[];
  colorFor: (a: PlanningAssignmentWithNames) => string;
  labelFor: (a: PlanningAssignmentWithNames) => string;
  dayTitle: (d: Date) => string;
  privateLabel: string;
  allDayLabel: string;
  emptyLabel: string;
  onPressEvent: (a: PlanningAssignmentWithNames) => void;
  onCreateOnDay: (d: Date) => void;
}) {
  const todayIso = toIso(new Date());
  return (
    <View style={styles.list}>
      {days.map((day) => {
        const iso = toIso(day);
        const isToday = iso === todayIso;
        const dayEvents = events
          .filter((a) => a.starts_on <= iso && a.ends_on >= iso && a.member_user_ids.some((id) => visibleMemberIds.includes(id)))
          .sort((a, b) => {
            // All-day first, then by start time.
            const ta = a.start_time && a.starts_on === iso ? a.start_time : '';
            const tb = b.start_time && b.starts_on === iso ? b.start_time : '';
            return ta.localeCompare(tb);
          });
        return (
          <View key={iso} style={styles.day}>
            <View style={styles.dayHead}>
              <Text style={[styles.dayTitle, isToday && styles.dayTitleToday]}>{capitalize(dayTitle(day))}</Text>
              <Pressable onPress={() => onCreateOnDay(day)} hitSlop={10} style={styles.addBtn} accessibilityRole="button" accessibilityLabel="+">
                <Feather name="plus" size={16} color={colors.textMuted} />
              </Pressable>
            </View>
            {dayEvents.length === 0 ? (
              <Text style={styles.empty}>{emptyLabel}</Text>
            ) : (
              dayEvents.map((a) => {
                const color = a.masked ? colors.border : colorFor(a);
                // A timed event over several days only has its hours on its
                // first and last day; in between it fills the day.
                const startsHere = a.starts_on === iso;
                const endsHere = a.ends_on === iso;
                const time = !a.start_time
                  ? allDayLabel
                  : startsHere && endsHere
                    ? `${hm(a.start_time)}${a.end_time ? `–${hm(a.end_time)}` : ''}`
                    : startsHere
                      ? `${hm(a.start_time)} →`
                      : endsHere && a.end_time
                        ? `→ ${hm(a.end_time)}`
                        : allDayLabel;
                const people = a.member_user_ids
                  .map((id, i) => ({ id, name: a.member_names[i] ?? '' }))
                  .filter((p) => visibleMemberIds.includes(p.id));
                return (
                  <Pressable
                    key={a.id}
                    onPress={() => onPressEvent(a)}
                    disabled={a.masked}
                    style={({ pressed }) => [styles.event, { borderLeftColor: color }, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={[styles.time, { color: a.masked ? colors.textMuted : color }]}>{time}</Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={styles.titleRow}>
                        {a.is_private ? <Feather name="lock" size={11} color={colors.textMuted} /> : null}
                        {a.occurrence_of || a.series_id ? <Feather name="repeat" size={11} color={colors.textMuted} /> : null}
                        <Text style={[styles.title, a.masked && { color: colors.textMuted }]} numberOfLines={2}>
                          {a.masked ? privateLabel : labelFor(a)}
                        </Text>
                      </View>
                      {people.length ? (
                        <Text style={styles.people} numberOfLines={1}>
                          {people.length > 3 ? `${people.slice(0, 3).map((p) => initials(p.name)).join(', ')} +${people.length - 3}` : people.map((p) => p.name).join(', ')}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  day: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  dayHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayTitle: { fontSize: fontSize.sm, fontWeight: '700', color: colors.text },
  dayTitleToday: { color: colors.primary },
  addBtn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  empty: { fontSize: fontSize.sm, color: colors.textMuted },
  event: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.sm,
    borderLeftWidth: 3,
    borderRadius: 4,
    backgroundColor: colors.surfaceAlt,
  },
  time: { width: 82, fontSize: fontSize.xs, fontWeight: '700', paddingTop: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  title: { flex: 1, fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  people: { marginTop: 2, fontSize: fontSize.xs, color: colors.textMuted },
});
