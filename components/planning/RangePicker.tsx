import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { monthGridRange } from './MonthView';
import { Button } from '../ui';
import { colors, fontSize, radius, spacing } from '../../lib/theme';

// "Du … au …" picker for the planning's free period: a month calendar where
// the first tap sets the start and the second the end (tapping a day before
// the start starts over from there). Shortcuts cover the usual spans.

export const MAX_RANGE_DAYS = 93;

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function fromIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function addDays(d: Date, n: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + n);
  return next;
}
export function daysBetween(a: string, b: string): number {
  return Math.round((fromIso(b).getTime() - fromIso(a).getTime()) / 86400000);
}

interface Labels {
  title: string;
  hint: string;
  pickEnd: string;
  apply: string;
  cancel: string;
  maxHint: string;
  dayLabels: string[]; // Mon … Sun
  presets: { label: string; days: number }[];
}

export function RangePicker({
  visible,
  start,
  end,
  locale,
  labels,
  onClose,
  onApply,
}: {
  visible: boolean;
  start: string;
  end: string;
  locale: string;
  labels: Labels;
  onClose: () => void;
  onApply: (start: string, end: string) => void;
}) {
  const [draftStart, setDraftStart] = useState(start);
  const [draftEnd, setDraftEnd] = useState<string | null>(end);
  const [month, setMonth] = useState(() => fromIso(start));
  const [lastVisible, setLastVisible] = useState(false);
  // Reset the draft each time the picker opens.
  if (visible !== lastVisible) {
    setLastVisible(visible);
    if (visible) {
      setDraftStart(start);
      setDraftEnd(end);
      setMonth(fromIso(start));
    }
  }

  const { start: gridStart, end: gridEnd } = monthGridRange(month);
  const cells: Date[] = [];
  for (let d = new Date(gridStart); d <= gridEnd; d = addDays(d, 1)) cells.push(d);
  const todayIso = iso(new Date());
  const monthLabel = (() => {
    const l = month.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    return l.charAt(0).toUpperCase() + l.slice(1);
  })();

  function tap(day: string) {
    if (draftEnd !== null || day < draftStart) {
      setDraftStart(day);
      setDraftEnd(null);
      return;
    }
    const capped = daysBetween(draftStart, day) >= MAX_RANGE_DAYS ? iso(addDays(fromIso(draftStart), MAX_RANGE_DAYS - 1)) : day;
    setDraftEnd(capped);
  }

  function preset(days: number) {
    const s = draftStart;
    setDraftEnd(iso(addDays(fromIso(s), days - 1)));
  }

  const fmt = (s: string) => fromIso(s).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <Text style={styles.title}>{labels.title}</Text>
          <Text style={styles.summary}>
            {fmt(draftStart)} – {draftEnd ? fmt(draftEnd) : labels.pickEnd}
          </Text>

          <View style={styles.monthNav}>
            <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} hitSlop={8} style={styles.navBtn} accessibilityLabel="‹">
              <Feather name="chevron-left" size={18} color={colors.text} />
            </Pressable>
            <Text style={styles.monthLabel}>{monthLabel}</Text>
            <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} hitSlop={8} style={styles.navBtn} accessibilityLabel="›">
              <Feather name="chevron-right" size={18} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.grid}>
            {labels.dayLabels.map((l) => (
              <Text key={l} style={styles.dow}>
                {l}
              </Text>
            ))}
            {cells.map((d) => {
              const key = iso(d);
              const inMonth = d.getMonth() === month.getMonth();
              const isStart = key === draftStart;
              const isEnd = key === draftEnd;
              const inside = draftEnd !== null && key > draftStart && key < draftEnd;
              return (
                <Pressable key={key} onPress={() => tap(key)} style={styles.cellWrap}>
                  <View
                    style={[
                      styles.band,
                      inside && styles.bandOn,
                      isStart && draftEnd && draftEnd !== draftStart && styles.bandStart,
                      isEnd && draftEnd !== draftStart && styles.bandEnd,
                    ]}
                  />
                  <View style={[styles.cell, (isStart || isEnd) && styles.cellEdge]}>
                    <Text
                      style={[
                        styles.cellText,
                        !inMonth && styles.cellTextOut,
                        key === todayIso && styles.cellTextToday,
                        (isStart || isEnd) && styles.cellTextEdge,
                      ]}
                    >
                      {d.getDate()}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.presets}>
            {labels.presets.map((p) => (
              <Pressable key={p.label} onPress={() => preset(p.days)} style={styles.presetChip}>
                <Text style={styles.presetText}>{p.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.hint}>{draftEnd ? labels.maxHint : labels.hint}</Text>

          <View style={styles.actions}>
            <Button title={labels.cancel} variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button
              title={labels.apply}
              onPress={() => {
                onApply(draftStart, draftEnd ?? draftStart);
                onClose();
              }}
              style={{ flex: 1 }}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const CELL = 40;

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(20,16,12,0.35)', alignItems: 'center', justifyContent: 'center', padding: spacing.md },
  sheet: { width: '100%', maxWidth: 380, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg },
  title: { fontSize: fontSize.lg, fontWeight: '700', color: colors.text },
  summary: { fontSize: fontSize.md, color: colors.text, marginTop: spacing.xs, marginBottom: spacing.md, fontVariant: ['tabular-nums'] },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  navBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  monthLabel: { fontSize: fontSize.md, fontWeight: '600', color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dow: { width: `${100 / 7}%`, textAlign: 'center', fontSize: fontSize.xs, color: colors.textMuted, paddingVertical: 4 },
  cellWrap: { width: `${100 / 7}%`, height: CELL, alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute', top: 4, bottom: 4, left: 0, right: 0 },
  bandOn: { backgroundColor: colors.primarySoft },
  bandStart: { left: '50%', backgroundColor: colors.primarySoft },
  bandEnd: { right: '50%', backgroundColor: colors.primarySoft },
  cell: { width: CELL - 8, height: CELL - 8, borderRadius: (CELL - 8) / 2, alignItems: 'center', justifyContent: 'center' },
  cellEdge: { backgroundColor: colors.primary },
  cellText: { fontSize: fontSize.sm, color: colors.text, fontVariant: ['tabular-nums'] },
  cellTextOut: { color: colors.textMuted, opacity: 0.6 },
  cellTextToday: { fontWeight: '700', color: colors.primary },
  cellTextEdge: { color: '#fff', fontWeight: '700' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.md },
  presetChip: { paddingHorizontal: spacing.sm, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  presetText: { fontSize: fontSize.sm, color: colors.text },
  hint: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
});
