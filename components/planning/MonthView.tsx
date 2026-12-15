import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { PlanningAssignmentWithNames } from '../../lib/api/planning';
import { colors, fontSize, radius, spacing } from '../../lib/theme';

// Month grid in the manner of Apple Calendar: the seven days Monday →
// Sunday as columns, every week of the month as a row, the tasks written in
// each day. Days of the previous / next month fill the first and last rows,
// greyed. On a phone a day shows coloured dots instead of labels; tapping
// it opens that day.

const tint = (hex: string, alpha = '1F') => (/^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${alpha}` : hex);
const hm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '');

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Monday of the week holding the 1st → Sunday of the week holding the last
// day: 4 to 6 rows depending on the month.
export function monthGridRange(month: Date): { start: Date; end: Date } {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const start = new Date(first);
  start.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  const end = new Date(last);
  end.setDate(last.getDate() + (6 - ((last.getDay() + 6) % 7)));
  return { start, end };
}

interface Props {
  month: Date; // any day of the month shown
  events: PlanningAssignmentWithNames[];
  dayLabels: string[]; // Mon … Sun, short
  colorFor: (a: PlanningAssignmentWithNames) => string;
  labelFor: (a: PlanningAssignmentWithNames) => string;
  privateLabel: string;
  moreLabel: (n: number) => string;
  onPressEvent: (a: PlanningAssignmentWithNames) => void;
  onPressDay: (day: Date) => void; // open the day
  onCreateOnDay: (day: Date) => void;
}

export function MonthView({ month, events, dayLabels, colorFor, labelFor, privateLabel, moreLabel, onPressEvent, onPressDay, onCreateOnDay }: Props) {
  const [width, setWidth] = useState(0);
  const compact = width > 0 && width < 620;
  const { start, end } = monthGridRange(month);
  const weeks: Date[][] = [];
  for (let d = new Date(start); d <= end; ) {
    const week: Date[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(new Date(d));
      d.setDate(d.getDate() + 1);
    }
    weeks.push(week);
  }
  const todayIso = iso(new Date());
  const cellHeight = compact ? 64 : weeks.length > 5 ? 112 : 128;
  const maxRows = compact ? 0 : Math.floor((cellHeight - 34) / 21);

  const eventsOn = (dayIso: string) =>
    events
      .filter((a) => a.starts_on <= dayIso && a.ends_on >= dayIso)
      .sort((a, b) => {
        // all-day and multi-day first, then by hour
        const ka = (a.start_time ? '1' : '0') + (a.start_time ?? '');
        const kb = (b.start_time ? '1' : '0') + (b.start_time ?? '');
        return ka < kb ? -1 : ka > kb ? 1 : 0;
      });

  return (
    <View style={styles.card} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.headerRow}>
        {dayLabels.map((label, i) => (
          <View key={label} style={styles.headerCell}>
            <Text style={[styles.headerText, i >= 5 && styles.weekendText]}>{label}</Text>
          </View>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={iso(week[0])} style={styles.weekRow}>
          {week.map((day, i) => {
            const dayIso = iso(day);
            const inMonth = day.getMonth() === month.getMonth();
            const isToday = dayIso === todayIso;
            const list = eventsOn(dayIso);
            const shown = list.slice(0, list.length > maxRows ? Math.max(0, maxRows - 1) : maxRows);
            const hiddenCount = list.length - shown.length;
            return (
              <Pressable
                key={dayIso}
                onPress={() => (compact ? onPressDay(day) : onCreateOnDay(day))}
                style={({ hovered }: any) => [
                  styles.dayCell,
                  { height: cellHeight },
                  i === 0 && { borderLeftWidth: 0 },
                  i >= 5 && styles.weekendCell,
                  !inMonth && styles.outsideCell,
                  hovered && styles.dayCellHover,
                ]}
                accessibilityLabel={day.toLocaleDateString()}
              >
                <View style={[styles.dayNumberRow, compact && { justifyContent: 'center' }]}>
                  <Pressable onPress={() => onPressDay(day)} hitSlop={6} style={[styles.dayNumber, isToday && styles.dayNumberToday]}>
                    <Text style={[styles.dayNumberText, !inMonth && styles.outsideText, isToday && styles.dayNumberTextToday]}>{day.getDate()}</Text>
                  </Pressable>
                </View>
                {compact ? (
                  <View style={styles.dots}>
                    {list.slice(0, 4).map((a) => (
                      <View key={a.id} style={[styles.dot, { backgroundColor: a.masked ? colors.border : colorFor(a) }]} />
                    ))}
                    {list.length > 4 ? <Text style={styles.dotsMore}>+{list.length - 4}</Text> : null}
                  </View>
                ) : (
                  <View style={styles.events}>
                    {shown.map((a) => {
                      const color = a.masked ? colors.textMuted : colorFor(a);
                      const allDay = !a.start_time || a.starts_on !== a.ends_on;
                      const label = a.masked ? privateLabel : labelFor(a);
                      return (
                        <Pressable
                          key={a.id}
                          disabled={a.masked}
                          onPress={() => onPressEvent(a)}
                          style={({ hovered }: any) => [
                            styles.event,
                            allDay ? { backgroundColor: a.masked ? colors.surfaceAlt : tint(color, '24') } : null,
                            hovered && !a.masked && { backgroundColor: tint(color, '33') },
                          ]}
                        >
                          {!allDay ? <View style={[styles.eventDot, { backgroundColor: color }]} /> : null}
                          <Text style={[styles.eventText, { color: a.masked ? colors.textMuted : colors.text }, !inMonth && styles.outsideText]} numberOfLines={1}>
                            {!allDay ? <Text style={styles.eventTime}>{hm(a.start_time)} </Text> : null}
                            {label}
                          </Text>
                          {a.occurrence_of || a.series_id ? <Feather name="repeat" size={9} color={colors.textMuted} /> : null}
                          {a.member_user_ids.length > 1 ? (
                            <View style={styles.peopleBadge}>
                              <Feather name="users" size={9} color={colors.textMuted} />
                              <Text style={styles.eventPeople}>{a.member_user_ids.length}</Text>
                            </View>
                          ) : null}
                        </Pressable>
                      );
                    })}
                    {hiddenCount > 0 ? (
                      <Pressable onPress={() => onPressDay(day)} hitSlop={4}>
                        <Text style={styles.more}>{moreLabel(hiddenCount)}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerCell: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  headerText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.textMuted,
  },
  weekendText: {
    color: colors.textMuted,
    opacity: 0.75,
  },
  weekRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  dayCell: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 3,
    paddingTop: 4,
    paddingBottom: 3,
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
    ...(Platform.OS === 'web' ? ({ cursor: 'pointer' } as any) : {}),
  },
  weekendCell: {
    backgroundColor: '#FAF9F5',
  },
  outsideCell: {
    backgroundColor: '#F7F6F2',
  },
  dayCellHover: {
    backgroundColor: colors.surfaceAlt,
  },
  dayNumberRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 2,
  },
  dayNumber: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNumberToday: {
    backgroundColor: colors.primary,
  },
  dayNumberText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  dayNumberTextToday: {
    color: '#fff',
  },
  outsideText: {
    color: colors.textMuted,
    opacity: 0.7,
  },
  events: {
    gap: 2,
  },
  event: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 19,
    paddingHorizontal: 5,
    borderRadius: 4,
  },
  eventDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    flexShrink: 0,
  },
  eventText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '500',
  },
  eventTime: {
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  peopleBadge: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  eventPeople: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.textMuted,
  },
  more: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
    paddingHorizontal: 5,
  },
  dots: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 3,
    marginTop: 2,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotsMore: {
    fontSize: 9,
    color: colors.textMuted,
    fontWeight: '700',
  },
});
