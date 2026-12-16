import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Btn, Chip, Field, Sheet, kit } from '../admin/ledger/kit';
import { DateField } from '../DateField';
import { addDays, nextWorkday, reconcile, wouldCycle, type ItemKind, type ItemStatus, type Rolled, type ScheduleItem, type ScheduleLink } from '../../lib/schedule/calc';
import { fill, shortDate, type ScheduleCopy } from '../../lib/schedule/copy';
import { tradeColor } from './GanttView';
import { colors, fontSize, radius, spacing } from '../../lib/theme';

export interface ItemDraft {
  kind: ItemKind;
  parent_id: string | null;
  name: string;
  trade: string | null;
  company: string | null;
  responsible_user_id: string | null;
  team_size: number | null;
  status: ItemStatus;
  progress: number;
  progress_manual: boolean;
  start_date: string | null;
  end_date: string | null;
  duration: number | null;
  fixed: boolean;
  notes: string | null;
}

const STATUSES: ItemStatus[] = ['todo', 'planned', 'in_progress', 'done', 'blocked'];

// One line of the schedule: name, dates, company, status and what it
// follows first; the other fields of the cahier des charges §4.3 under
// « Plus d'options ».
export function ItemSheet({
  c,
  item,
  initial,
  items,
  links,
  rolled,
  trades,
  members,
  workdays,
  editable,
  onClose,
  onSave,
  onDelete,
  onDuplicate,
  onReorder,
  onAddTrade,
}: {
  c: ScheduleCopy;
  item: ScheduleItem | null; // null = new line
  initial: Partial<ItemDraft> & { preds?: string[] };
  items: ScheduleItem[];
  links: ScheduleLink[];
  rolled: Map<string, Rolled>;
  trades: string[];
  members: { id: string; name: string }[];
  workdays: number[];
  editable: boolean;
  onClose: () => void;
  onSave: (draft: ItemDraft, predecessors: string[]) => Promise<string | null>;
  onDelete: () => Promise<void>;
  onDuplicate: () => void;
  onReorder: (move: 'up' | 'down' | 'indent' | 'outdent') => void;
  onAddTrade: (name: string) => void;
}) {
  const [d, setD] = useState<ItemDraft>(() => ({
    kind: item?.kind ?? initial.kind ?? 'task',
    parent_id: item?.parent_id ?? initial.parent_id ?? null,
    name: item?.name ?? '',
    trade: item?.trade ?? null,
    company: item?.company ?? null,
    responsible_user_id: item?.responsible_user_id ?? null,
    team_size: item?.team_size ?? null,
    status: item?.status ?? 'todo',
    progress: item?.progress ?? 0,
    progress_manual: item?.progress_manual ?? false,
    start_date: item?.start_date ?? initial.start_date ?? null,
    end_date: item?.end_date ?? initial.end_date ?? null,
    duration: item?.duration ?? initial.duration ?? (initial.kind === 'milestone' ? 0 : null),
    fixed: item?.fixed ?? false,
    notes: item?.notes ?? null,
  }));
  const [preds, setPreds] = useState<string[]>(() => (item ? links.filter((l) => l.to_item === item.id).map((l) => l.from_item) : initial.preds ?? []));
  const [tradeQuery, setTradeQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The essentials first; phase, trade, responsible, notes… on demand.
  const [more, setMore] = useState(false);
  const [pickPreds, setPickPreds] = useState(false);
  const set = (p: Partial<ItemDraft>) => setD((x) => ({ ...x, ...p }));
  // Picking what comes before: the start moves right after it (never
  // earlier than it was), keeping the duration.
  const firstStartAfter = (ids: string[]) => {
    const ends = ids
      .map((pid) => items.find((i) => i.id === pid))
      .filter((p) => p?.end_date)
      .map((p) => nextWorkday(addDays(p!.end_date!, p!.kind === 'milestone' ? 0 : 1), workdays));
    return ends.sort().at(-1) ?? null;
  };
  const togglePred = (pid: string) => {
    const next = preds.includes(pid) ? preds.filter((x) => x !== pid) : [...preds, pid];
    setPreds(next);
    const start = firstStartAfter(next);
    if (start && (!d.start_date || d.start_date < start) && !preds.includes(pid)) dates({ start_date: start }, 'start');
  };
  const afterStart = firstStartAfter(preds);
  const lastPred = preds.map((pid) => items.find((i) => i.id === pid)).filter(Boolean).sort((a, b) => (a!.end_date ?? '').localeCompare(b!.end_date ?? '')).at(-1);
  const dates = (p: Partial<ItemDraft>, changed: 'start' | 'end' | 'duration') => setD((x) => ({ ...x, ...reconcile({ ...x, ...p }, changed, workdays) }));

  const phases = items.filter((i) => i.kind === 'phase' && i.id !== item?.id);
  const childCount = item ? countDescendants(items, item.id) : 0;
  const candidates = items.filter((i) => i.kind !== 'phase' && i.id !== item?.id);
  const isPhase = d.kind === 'phase';
  const ro = !editable;
  const r = item ? rolled.get(item.id) : undefined;
  // Without a search: the trades this planning already uses (and the chosen
  // one), not the whole list.
  const tradeList = useMemo(() => {
    const q = tradeQuery.trim().toLowerCase();
    if (q) return trades.filter((t) => t.toLowerCase().includes(q)).slice(0, 12);
    const used = new Set(items.map((i) => i.trade).filter(Boolean) as string[]);
    if (d.trade) used.add(d.trade);
    return [...used].sort();
  }, [trades, tradeQuery, items, d.trade]);

  const save = async () => {
    if (!d.name.trim()) return setError(c.nameRequired);
    for (const p of preds) {
      const others = links.filter((l) => !(item && l.to_item === item.id));
      if (item && wouldCycle(others, p, item.id)) return setError(c.cycle);
    }
    setBusy(true);
    const err = await onSave({ ...d, name: d.name.trim() }, isPhase ? [] : preds);
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <Sheet
      title={item ? (ro ? item.name : c.editItem) : c.newItem}
      onClose={onClose}
      footer={
        ro ? (
          <Btn label={c.cancel} onPress={onClose} grow />
        ) : confirmDelete ? (
          <>
            <Btn label={c.cancel} onPress={() => setConfirmDelete(false)} grow />
            <Btn label={c.confirmDelete} icon="trash-2" variant="bad" grow onPress={onDelete} />
          </>
        ) : (
          <>
            {item ? <Btn label={c.delete} icon="trash-2" variant="ghost" onPress={() => setConfirmDelete(true)} /> : null}
            <Btn label={c.cancel} onPress={onClose} grow />
            <Btn label={busy ? c.saving : c.save} icon="check" variant="primary" grow disabled={busy} onPress={save} />
          </>
        )
      }
    >
      {confirmDelete ? (
        <Text style={kit.body}>{childCount ? fill(c.deletePhaseConfirm, { n: childCount }) : fill(c.deleteConfirm, { name: item?.name ?? '' })}</Text>
      ) : (
        <View style={{ gap: spacing.lg }}>
          {!item ? (
            <View style={styles.chips}>
              {(['task', 'milestone', 'phase'] as ItemKind[]).map((k) => (
                <Chip key={k} label={c.kind[k]} active={d.kind === k} onPress={() => set({ kind: k, ...(k === 'milestone' ? { duration: 0, end_date: d.start_date } : {}) })} />
              ))}
            </View>
          ) : null}
          <Field label={c.name}>
            <TextInput style={kit.input} value={d.name} onChangeText={(v) => set({ name: v })} editable={!ro} autoFocus={!item} />
          </Field>

          {isPhase ? (
            r?.start ? (
              <Text style={kit.hint}>
                {shortDate(r.start)} → {shortDate(r.end)}
              </Text>
            ) : null
          ) : (
            <View style={styles.row3}>
              <View style={{ flex: 1, minWidth: 140 }}>
                <DateField variant="kit" label={d.kind === 'milestone' ? c.date : c.start} value={d.start_date} onChange={(v) => !ro && dates({ start_date: v }, 'start')} />
              </View>
              {d.kind === 'task' ? (
                <>
                  <View style={{ flex: 1, minWidth: 140 }}>
                    <DateField variant="kit" label={c.end} value={d.end_date} onChange={(v) => !ro && dates({ end_date: v }, 'end')} />
                  </View>
                  <View style={{ flex: 1, minWidth: 140, gap: 6 }}>
                    <Text style={kit.fieldLabel}>{c.duration}</Text>
                    <TextInput
                      style={[kit.input, { height: 46, paddingVertical: 0 }]}
                      value={d.duration == null ? '' : String(d.duration)}
                      onChangeText={(v) => {
                        const n = v.trim() === '' ? null : Math.max(1, Math.min(3650, Number(v.replace(/\D/g, '')) || 1));
                        dates({ duration: n }, 'duration');
                      }}
                      keyboardType="number-pad"
                      editable={!ro}
                    />
                  </View>
                </>
              ) : null}
            </View>
          )}

          {!isPhase ? (
            <Field label={c.colCompany}>
              <TextInput style={kit.input} value={d.company ?? ''} onChangeText={(v) => set({ company: v || null })} placeholder={c.companyPlaceholder} placeholderTextColor={colors.textMuted} editable={!ro} />
            </Field>
          ) : null}

          {!isPhase ? (
            <View style={styles.chips}>
              {(['todo', 'in_progress', 'done'] as ItemStatus[]).map((s) => (
                <Chip
                  key={s}
                  label={c.status[s]}
                  active={s === 'todo' ? d.status === 'todo' || d.status === 'planned' : d.status === s}
                  tone={s === 'done' ? 'ok' : undefined}
                  onPress={() => !ro && set({ status: s === 'todo' && d.start_date ? 'planned' : s, ...(s === 'done' ? { progress: 100 } : s === 'todo' ? { progress: 0 } : {}) })}
                />
              ))}
            </View>
          ) : null}

          {!isPhase ? (
            <View style={styles.afterRow}>
              <Feather name="corner-down-right" size={14} color={colors.textMuted} />
              <Text style={[kit.body, { flex: 1 }]} numberOfLines={2}>
                {preds.length
                  ? `${c.startsAfter} : ${preds.map((pid) => items.find((i) => i.id === pid)?.name).filter(Boolean).join(', ')}`
                  : c.startsAfterNone}
              </Text>
              {!ro ? (
                <Pressable onPress={() => setPickPreds((v) => !v)} hitSlop={6}>
                  <Text style={styles.link}>{pickPreds ? c.close : c.change}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {!isPhase && pickPreds ? (
            <View style={styles.afterBox}>
              <View style={styles.chips}>
                {candidates.length === 0 ? <Text style={kit.hint}>{c.noPredecessor}</Text> : null}
                {candidates.map((p) => (
                  <Chip key={p.id} small label={p.name} active={preds.includes(p.id)} onPress={() => togglePred(p.id)} />
                ))}
              </View>
              {lastPred && afterStart && d.start_date && d.start_date < afterStart ? (
                <Text style={[kit.hint, { color: colors.danger }]}>{fill(c.cascadeNeeds, { date: shortDate(afterStart) })}</Text>
              ) : null}
            </View>
          ) : null}

          <Pressable onPress={() => setMore((v) => !v)} style={styles.moreToggle} hitSlop={6}>
            <Feather name={more ? 'chevron-up' : 'chevron-down'} size={15} color={colors.primary} />
            <Text style={styles.link}>{more ? c.lessOptions : c.moreOptions}</Text>
          </Pressable>

          {more ? (
            <View style={{ gap: spacing.md }}>
              <Field label={c.parent}>
                <View style={styles.chips}>
                  <Chip small label={c.topLevel} active={!d.parent_id} onPress={() => !ro && set({ parent_id: null })} />
                  {phases.map((p) => (
                    <Chip key={p.id} small label={p.name} active={d.parent_id === p.id} onPress={() => !ro && set({ parent_id: p.id })} />
                  ))}
                </View>
              </Field>
              {!isPhase ? (
                <Field label={c.trade}>
                  <View style={styles.chips}>
                    {tradeList.map((t) => (
                      <Pressable key={t} onPress={() => !ro && set({ trade: d.trade === t ? null : t })} style={[styles.trade, d.trade === t && { borderColor: tradeColor(t), backgroundColor: `${tradeColor(t)}22` }]}>
                        <View style={[styles.dot, { backgroundColor: tradeColor(t) }]} />
                        <Text style={styles.tradeText}>{t}</Text>
                      </Pressable>
                    ))}
                  </View>
                  {!ro ? (
                    <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                      <TextInput style={[kit.input, { flex: 1 }]} value={tradeQuery} onChangeText={setTradeQuery} placeholder={c.tradeSearch} placeholderTextColor={colors.textMuted} />
                      {tradeQuery.trim() && !trades.some((t) => t.toLowerCase() === tradeQuery.trim().toLowerCase()) ? (
                        <Btn
                          label={fill(c.addTrade, { name: tradeQuery.trim() })}
                          icon="plus"
                          onPress={() => {
                            onAddTrade(tradeQuery.trim());
                            set({ trade: tradeQuery.trim() });
                            setTradeQuery('');
                          }}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </Field>
              ) : null}
              {members.length ? (
                <Field label={c.responsible}>
                  <View style={styles.chips}>
                    <Chip small label={c.nobody} active={!d.responsible_user_id} onPress={() => !ro && set({ responsible_user_id: null })} />
                    {members.map((m) => (
                      <Chip key={m.id} small label={m.name} active={d.responsible_user_id === m.id} onPress={() => !ro && set({ responsible_user_id: m.id })} />
                    ))}
                  </View>
                </Field>
              ) : null}
              {d.kind === 'task' ? (
                <Field label={c.progress}>
                  <View style={styles.chips}>
                    {[0, 25, 50, 75, 100].map((p) => (
                      <Chip key={p} small label={`${p} %`} active={d.progress === p} onPress={() => !ro && set({ progress: p, ...(p > 0 && d.status !== 'done' ? { status: p === 100 ? 'done' : 'in_progress' } : {}) })} />
                    ))}
                  </View>
                </Field>
              ) : null}
              {!isPhase ? (
                <Pressable onPress={() => !ro && set({ fixed: !d.fixed })} style={styles.check}>
                  <View style={[styles.box, d.fixed && { backgroundColor: colors.primary, borderColor: colors.primary }]}>{d.fixed ? <Feather name="lock" size={11} color="#fff" /> : null}</View>
                  <Text style={kit.body}>{c.fixed}</Text>
                </Pressable>
              ) : null}
              <Field label={c.notes}>
                <TextInput style={[kit.input, { minHeight: 60, textAlignVertical: 'top' }]} value={d.notes ?? ''} onChangeText={(v) => set({ notes: v || null })} multiline editable={!ro} />
              </Field>
              {item && !ro ? (
                <View style={styles.chips}>
                  <Btn label={c.moveUp} icon="arrow-up" variant="ghost" onPress={() => onReorder('up')} />
                  <Btn label={c.moveDown} icon="arrow-down" variant="ghost" onPress={() => onReorder('down')} />
                  <Btn label={c.duplicate} icon="copy" variant="ghost" onPress={onDuplicate} />
                </View>
              ) : null}
            </View>
          ) : null}

          {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
        </View>
      )}
    </Sheet>
  );
}

function countDescendants(items: ScheduleItem[], id: string): number {
  const kids = items.filter((i) => i.parent_id === id);
  return kids.length + kids.reduce((n, k) => n + countDescendants(items, k.id), 0);
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  row3: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, alignItems: 'flex-end' },
  trade: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  tradeText: { fontSize: fontSize.sm, color: colors.text },
  dot: { width: 8, height: 8, borderRadius: 4 },
  check: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  afterBox: { gap: 6, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  afterRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  link: { color: colors.primary, fontWeight: '700', fontSize: fontSize.sm },
  moreToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  box: { width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
});
