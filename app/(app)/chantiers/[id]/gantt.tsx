import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { AppScreen, LoadingScreen } from '../../../../components/ui';
import { Btn, Chip, Field, Sheet, kit } from '../../../../components/admin/ledger/kit';
import { DateField } from '../../../../components/DateField';
import { GanttView, tradeColor, type Zoom } from '../../../../components/schedule/GanttView';
import { ItemSheet, type ItemDraft } from '../../../../components/schedule/ItemSheet';
import { useAuth } from '../../../../lib/auth-context';
import { useProject } from '../../../../lib/useProject';
import { supabase } from '../../../../lib/supabase';
import { fillsSoumissions } from '../../../../lib/trades';
import { loadPdfLib } from '../../../../lib/loadPdfLib';
import { getSignedUrl } from '../../../../lib/api/storage';
import { getAppLocale } from '../../../../lib/translations';
import { hasSiteSchedule, importPlan, updateCalendar, updateClosures, listTemplates, saveTemplate, type ScheduleTemplate, addItem, addLink, addTrade, createSchedule, deleteItem, deleteSchedule, listAudit, listTrades, loadSchedule, removeLink, updateItem, type AuditRow, type ScheduleBundle } from '../../../../lib/schedule/api';
import { cascade, endFromDuration, flatten, isWorkday, nextWorkday, addDays as addD, reconcile, rollup, workdaysBetween, type Conflict, type ScheduleItem, type Shift } from '../../../../lib/schedule/calc';
import { fill, shortDate } from '../../../../lib/schedule/copy';
import { useScheduleCopy } from '../../../../lib/schedule/useCopy';
import { buildSchedulePdf } from '../../../../lib/schedule/pdf';
import { templateStats, toTemplate, type TemplateData } from '../../../../lib/schedule/templates';
import { builtInTemplates, type BuiltInTemplate } from '../../../../lib/schedule/tradeTemplates';
import { templateToImportPlan } from '../../../../lib/schedule/ai';
import { cantonFromAddress, workCalendar, type CalendarSettings, type Canton } from '../../../../lib/schedule/holidays';
import { ScheduleCalendarSheet } from '../../../../components/schedule/ScheduleCalendarSheet';
import { scheduleMspdi, scheduleSheetRows } from '../../../../lib/schedule/exports';
import { logoAsPng, saveBlob as save } from '../../../../lib/schedule/download';
import { PhoneList } from '../../../../components/schedule/PhoneList';
import { ShareSheet } from '../../../../components/schedule/ShareSheet';
import { ImportSheet } from '../../../../components/schedule/ImportSheet';
import { AiPlanSheet } from '../../../../components/schedule/AiPlanSheet';
import type { EditPlan } from '../../../../lib/schedule/aiEdit';
import { colors, fontSize, radius, spacing } from '../../../../lib/theme';

// Planning de chantier (Gantt) — cahier des charges v1.0, MVP. Building
// companies only; anyone with access to the chantier reads it, editing on
// a computer or tablet (phone: consultation).

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function ChantierGanttScreen() {
  const c = useScheduleCopy();
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { organization, role, refreshOrganization } = useAuth();
  const { project } = useProject(id);
  const { width } = useWindowDimensions();
  const phone = width < 700;
  // Below this width the secondary buttons show their icon only, so the
  // toolbar stays on one line (iPad, small laptop).
  const compact = width < 1440;
  // Équipe plan and up, building companies only; null while checking
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    if (organization) hasSiteSchedule(organization.id).then(setAllowed);
  }, [organization?.id]);
  const building = fillsSoumissions(organization) && allowed === true;
  const editable = building && !phone;
  const today = todayIso();

  const [bundle, setBundle] = useState<ScheduleBundle | null | undefined>(undefined);
  const [trades, setTrades] = useState<string[]>([]);
  const [members, setMembers] = useState<{ id: string; name: string }[]>([]);
  const [zoom, setZoom] = useState<Zoom>('week');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [hideDone, setHideDone] = useState(false);
  const [lateOnly, setLateOnly] = useState(false);
  const [arrows, setArrows] = useState(true);
  const [tradeFilter, setTradeFilter] = useState<string | null>(null);
  const [toToday, setToToday] = useState(0);
  const [editing, setEditing] = useState<{ item: ScheduleItem | null; initial: Partial<ItemDraft> & { preds?: string[] } } | null>(null);
  const [proposal, setProposal] = useState<{ shifts: Shift[]; conflicts: Conflict[] } | null>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [history, setHistory] = useState<AuditRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startDate, setStartDate] = useState<string | null>(today);
  const [creating, setCreating] = useState(false);
  // Cantia's templates for the company's own trades (none for other trades).
  const builtIns = useMemo(() => builtInTemplates(organization?.trade_specialties, getAppLocale()), [organization?.trade_specialties]);
  // after a bar snapped right after another line: offer to link them
  const [snapped, setSnapped] = useState<{ fromId: string; fromName: string; toId: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [templates, setTemplates] = useState<ScheduleTemplate[]>([]);
  const [tplOpen, setTplOpen] = useState(false);

  const reload = useCallback(async () => {
    if (!id) return;
    setBundle(await loadSchedule(id));
  }, [id]);

  useEffect(() => {
    reload();
  }, [reload]);
  useEffect(() => {
    if (!organization) return;
    listTrades(organization.id).then(setTrades);
    listTemplates(organization.id).then(setTemplates);
    supabase
      .from('organization_members')
      .select('user_id, full_name')
      .eq('organization_id', organization.id)
      .then(({ data }) => setMembers((data ?? []).map((m) => ({ id: m.user_id, name: m.full_name || '—' }))));
  }, [organization?.id]);

  const items = bundle?.items ?? [];
  const links = bundle?.links ?? [];
  // Working-day calendar: weekdays + the canton's holidays + company
  // closures + this chantier's days off. Every date calculation takes it.
  const sched = bundle?.schedule;
  const guessedCanton = useMemo(
    () => cantonFromAddress(project?.address) ?? cantonFromAddress(organization?.postal_code ?? null),
    [project?.address, organization?.postal_code],
  );
  const calSettings: CalendarSettings = useMemo(
    () => ({
      workdays: sched?.workdays?.length ? sched.workdays : [1, 2, 3, 4, 5],
      canton: ((sched?.canton as Canton | null) ?? guessedCanton) || null,
      holidays: sched?.holidays ?? true,
      closures: organization?.closure_periods ?? [],
      extra: sched?.days_off ?? [],
    }),
    [sched, guessedCanton, organization?.closure_periods],
  );
  const workdays = useMemo(() => {
    const y = Number(today.slice(0, 4));
    return workCalendar(calSettings, `${y - 3}-01-01`, `${y + 6}-12-31`);
  }, [calSettings, today]);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const rolled = useMemo(() => rollup(items, today), [items, today]);

  // A successor that starts before its predecessor ends.
  const conflicts = useMemo(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    const out = new Set<string>();
    for (const l of links) {
      const a = byId.get(l.from_item);
      const b = byId.get(l.to_item);
      if (a?.end_date && b?.start_date && (a.kind === 'milestone' ? b.start_date < a.end_date : b.start_date <= a.end_date)) out.add(b.id);
    }
    return out;
  }, [items, links]);

  // Filters keep the phases that still hold a matching line.
  const rows = useMemo(() => {
    const keep = (i: ScheduleItem) =>
      i.kind === 'phase' ||
      ((!hideDone || i.status !== 'done') && (!lateOnly || (rolled.get(i.id)?.late ?? 0) > 0) && (!tradeFilter || i.trade === tradeFilter));
    const filtering = hideDone || lateOnly || !!tradeFilter;
    let visible = items.filter(keep);
    if (filtering) {
      const hasKept = (pid: string): boolean => visible.some((v) => v.parent_id === pid && (v.kind !== 'phase' || hasKept(v.id)));
      visible = visible.filter((v) => v.kind !== 'phase' || hasKept(v.id));
    }
    return flatten(visible, collapsed);
  }, [items, hideDone, lateOnly, tradeFilter, collapsed, rolled]);

  const filterCount = (hideDone ? 1 : 0) + (lateOnly ? 1 : 0) + (tradeFilter ? 1 : 0);
  const usedTrades = useMemo(() => [...new Set(items.map((i) => i.trade).filter(Boolean) as string[])].sort(), [items]);

  const proposeCascade = (next: ScheduleItem[], changedIds: string[]) => {
    const r = cascade(next, links, changedIds, workdays);
    if (r.shifts.length || r.conflicts.length) setProposal(r);
  };

  const onSave = async (draft: ItemDraft, preds: string[]): Promise<string | null> => {
    if (!bundle || !organization) return 'Planning introuvable';
    const editingItem = editing?.item ?? null;
    let saved: ScheduleItem | null;
    if (editingItem) {
      const { item, error: e } = await updateItem(editingItem.id, draft);
      if (e) return e;
      saved = item;
    } else {
      const siblings = items.filter((i) => i.parent_id === draft.parent_id);
      const order = Math.max(0, ...siblings.map((s) => s.sort_order)) + 1;
      const { item, error: e } = await addItem(bundle.schedule.id, organization.id, { ...draft, sort_order: order });
      if (e) return e;
      saved = item;
    }
    if (!saved) return 'Enregistrement impossible';
    // dependencies: add the new ones, remove the dropped ones
    const current = links.filter((l) => l.to_item === saved!.id);
    for (const l of current) if (!preds.includes(l.from_item)) await removeLink(l.id);
    for (const p of preds) if (!current.some((l) => l.from_item === p)) {
      const { error: e } = await addLink(bundle.schedule.id, p, saved.id);
      if (e) return e.includes('circulaire') ? c.cycle : e;
    }
    setEditing(null);
    const fresh = await loadSchedule(id!);
    setBundle(fresh);
    if (fresh && editingItem && (editingItem.start_date !== saved.start_date || editingItem.end_date !== saved.end_date)) proposeCascade(fresh.items, [saved.id]);
    return null;
  };

  const onDrag = async (item: ScheduleItem, start: string, end: string, mode: 'move' | 'resize', after?: { id: string; name: string }) => {
    // dates land on working days: a start on a Sunday becomes Monday, an end
    // on a Saturday the Friday before
    const workStart = nextWorkday(start, workdays);
    let workEnd = end;
    for (let i = 0; i < 120 && !isWorkday(workEnd, workdays) && workEnd > workStart; i++) workEnd = addD(workEnd, -1);
    const patch =
      mode === 'move'
        ? reconcile({ kind: item.kind, start_date: workStart, end_date: null, duration: item.duration ?? (item.kind === 'milestone' ? 0 : null) }, 'start', workdays)
        : reconcile({ kind: item.kind, start_date: item.start_date ?? workStart, end_date: workEnd, duration: null }, 'end', workdays);
    if (mode === 'move' && !item.duration && item.kind !== 'milestone') patch.end_date = addD(end, workStart > start ? 1 : 0);
    const { error: e } = await updateItem(item.id, patch);
    if (e) return setError(e);
    const fresh = await loadSchedule(id!);
    setBundle(fresh);
    setNotice(null);
    setSnapped(after && !links.some((l) => l.from_item === after.id && l.to_item === item.id) ? { fromId: after.id, fromName: after.name, toId: item.id } : null);
    if (fresh) proposeCascade(fresh.items, [item.id]);
  };

  // "+" on a phase: a new task in it, right after its last line, linked.
  const addInPhase = (phase: ScheduleItem) => {
    const kids = items.filter((i) => i.parent_id === phase.id && i.kind !== 'phase').sort((a, b) => (a.end_date ?? '').localeCompare(b.end_date ?? ''));
    const last = kids.at(-1);
    const start = last?.end_date ? nextWorkday(addD(last.end_date, last.kind === 'milestone' ? 0 : 1), workdays) : rolled.get(phase.id)?.start ?? today;
    setEditing({ item: null, initial: { kind: 'task', parent_id: phase.id, start_date: start, duration: 5, end_date: endFromDuration(start, 5, workdays), preds: last ? [last.id] : [] } });
  };

  const applyCascade = async () => {
    if (!proposal) return;
    for (const s of proposal.shifts) {
      const it = items.find((i) => i.id === s.id);
      await updateItem(s.id, { start_date: s.to.start, end_date: s.to.end, ...(it?.status === 'todo' ? { status: 'planned' } : {}) });
    }
    setProposal(null);
    reload();
  };

  const reorder = async (item: ScheduleItem, move: 'up' | 'down' | 'indent' | 'outdent') => {
    const siblings = items.filter((i) => i.parent_id === item.parent_id).sort((a, b) => a.sort_order - b.sort_order);
    const idx = siblings.findIndex((s) => s.id === item.id);
    if (move === 'up' || move === 'down') {
      const other = siblings[idx + (move === 'up' ? -1 : 1)];
      if (!other) return;
      await updateItem(item.id, { sort_order: other.sort_order });
      await updateItem(other.id, { sort_order: item.sort_order });
    } else if (move === 'indent') {
      const prev = siblings[idx - 1];
      if (!prev || prev.kind !== 'phase') return setError(c.indent + ' : —');
      const last = Math.max(0, ...items.filter((i) => i.parent_id === prev.id).map((i) => i.sort_order));
      await updateItem(item.id, { parent_id: prev.id, sort_order: last + 1 });
    } else {
      const parent = items.find((i) => i.id === item.parent_id);
      if (!parent) return;
      await updateItem(item.id, { parent_id: parent.parent_id, sort_order: parent.sort_order + 0.5 });
    }
    setEditing(null);
    reload();
  };

  const duplicate = async (item: ScheduleItem) => {
    if (!bundle || !organization) return;
    const { id: _id, baseline_start, baseline_end, actual_start, actual_end, ...rest } = item;
    await addItem(bundle.schedule.id, organization.id, { ...rest, name: `${item.name} (2)`, sort_order: item.sort_order + 0.5 } as never);
    setEditing(null);
    reload();
  };

  // Excel / MS Project: creates the planning first when there is none yet
  const runImport = async (plan: Parameters<typeof importPlan>[2]): Promise<string | null> => {
    if (!organization || !id) return 'Planning introuvable';
    let target = bundle;
    if (!target) {
      const { error: e } = await createSchedule(organization.id, id, 'empty', today);
      if (e) return e;
      target = await loadSchedule(id);
      if (!target) return 'Planning introuvable';
    }
    const after = Math.max(0, ...target.items.filter((i) => !i.parent_id).map((i) => i.sort_order));
    const { count, error: e } = await importPlan(target.schedule.id, organization.id, plan, after);
    await reload();
    if (e) return e;
    setImportOpen(false);
    setNotice(fill(c.importDone, { n: count }));
    return null;
  };
  const importSheet = importOpen ? <ImportSheet c={c} workdays={workdays} onClose={() => setImportOpen(false)} onImport={runImport} /> : null;

  // "Proposer avec l'IA": creates the planning from the proposal, or appends
  // it (from today) to the one that already exists.
  const applyAiPlan = async (data: TemplateData): Promise<string | null> => {
    if (!organization || !id) return 'Planning introuvable';
    if (!bundle) {
      const { error: e } = await createSchedule(organization.id, id, data, startDate ?? today);
      if (e) return e;
    } else {
      const plan = templateToImportPlan(data, today, workdays);
      const after = Math.max(0, ...bundle.items.filter((i) => !i.parent_id).map((i) => i.sort_order));
      const { count, error: e } = await importPlan(bundle.schedule.id, organization.id, plan, after);
      if (e) {
        await reload();
        return e;
      }
      setNotice(fill(c.aiDone, { n: count }));
    }
    setAiOpen(false);
    await reload();
    return null;
  };
  // "Modifier avec l'IA": the changes previewed in the sheet, written here.
  // Deletions first, then moves and renames (the AI's and the pushed
  // successors'), then new lines (phases before their tasks), then links.
  const applyAiEdit = async (plan: EditPlan): Promise<string | null> => {
    if (!bundle || !organization) return 'Planning introuvable';
    const fail = async (e: string) => {
      await reload();
      return e;
    };
    for (const d of plan.deletes) {
      if (!bundle.items.some((i) => i.id === d.id)) continue;
      const e = await deleteItem(d.id);
      if (e && !/0 rows|not found/i.test(e)) return fail(e);
    }
    for (const x of plan.changes) {
      if (plan.deletes.some((d) => d.id === x.id)) continue;
      const orig = bundle.items.find((i) => i.id === x.id);
      const patch: Partial<ScheduleItem> = {};
      if (x.after.name !== x.before.name) patch.name = x.after.name;
      if (x.after.trade !== x.before.trade) patch.trade = x.after.trade;
      if (x.after.start !== x.before.start) patch.start_date = x.after.start;
      if (x.after.end !== x.before.end) patch.end_date = x.after.end;
      if (x.after.workdays !== x.before.workdays) patch.duration = x.after.workdays;
      if (orig?.status === 'todo' && x.after.start) patch.status = 'planned';
      const { error: e } = await updateItem(x.id, patch);
      if (e) return fail(e);
    }
    const newIds = new Map<string, string>();
    for (const a of plan.adds) {
      const parent = a.parentId ?? (a.parentKey ? newIds.get(a.parentKey) ?? null : null);
      const siblings = bundle.items.filter((i) => i.parent_id === parent);
      const order = Math.max(0, ...siblings.map((s) => s.sort_order)) + 1 + newIds.size;
      const { item, error: e } = await addItem(bundle.schedule.id, organization.id, {
        parent_id: parent,
        kind: a.kind,
        name: a.name,
        trade: a.trade,
        duration: a.workdays,
        start_date: a.start,
        end_date: a.end,
        sort_order: order,
      });
      if (e || !item) return fail(e ?? 'Ajout impossible');
      newIds.set(a.key, item.id);
    }
    for (const lid of plan.linksRemove) await removeLink(lid);
    const real = (x: string) => (x.startsWith('new:') ? newIds.get(x.slice(4)) ?? null : x);
    for (const l of plan.linksAdd) {
      const from = real(l.from);
      const to = real(l.to);
      if (from && to) await addLink(bundle.schedule.id, from, to);
    }
    setAiOpen(false);
    setNotice(fill(c.aiEditDone, { n: plan.changes.length + plan.adds.length + plan.deletes.length }));
    await reload();
    return null;
  };

  const aiSheet =
    aiOpen && organization ? (
      <AiPlanSheet
        c={c}
        organizationId={organization.id}
        canton={bundle?.schedule.canton ?? null}
        start={bundle ? today : startDate ?? today}
        appendHint={!!bundle}
        existing={bundle && editable ? { items: bundle.items, links: bundle.links, workdays, today } : undefined}
        onClose={() => setAiOpen(false)}
        onApply={applyAiPlan}
        onApplyEdit={applyAiEdit}
      />
    ) : null;

  if (!project || bundle === undefined) {
    return (
      <AppScreen>
        <LoadingScreen />
      </AppScreen>
    );
  }

  const zoomSeg = (
    <View style={styles.zoomSeg}>
      {(['day', 'week', 'month'] as Zoom[]).map((z) => (
        <Pressable key={z} onPress={() => setZoom(z)} style={[styles.zoomItem, zoom === z && kit.segOn]}>
          <Text style={[kit.segText, zoom === z && kit.segTextOn]}>{z === 'day' ? c.zoomDay : z === 'week' ? c.zoomWeek : c.zoomMonth}</Text>
        </Pressable>
      ))}
    </View>
  );
  const chart = (
  <GanttView
    c={c}
    rows={rows}
    rolled={rolled}
    links={links}
    zoom={zoom}
    today={today}
    workdays={workdays}
    showArrows={arrows}
    editable={editable}
    collapsed={collapsed}
    conflicts={conflicts}
    scrollToToday={toToday}
    onToggle={(itemId) =>
      setCollapsed((s) => {
        const n = new Set(s);
        if (n.has(itemId)) n.delete(itemId);
        else n.add(itemId);
        return n;
      })
    }
    onOpen={(item) => setEditing({ item, initial: {} })}
    onMove={onDrag}
    onAddInPhase={editable ? addInPhase : undefined}
  />
  );

  const header = (
    <View style={styles.header}>
      <Pressable onPress={() => router.replace(`/(app)/chantiers/${id}` as never)} style={styles.back} hitSlop={8}>
        <Feather name="arrow-left" size={15} color={colors.textMuted} />
        <Text style={kit.hint}>{project.name}</Text>
      </Pressable>
      <Text style={styles.title}>{c.title}</Text>
      {!editable && bundle ? <Text style={kit.hint}>{phone ? c.phoneHint : c.readOnly}</Text> : null}
    </View>
  );

  const builtInRow = (tp: BuiltInTemplate) => {
    const st = templateStats(tp.data);
    return (
      <Pressable key={tp.key} disabled={creating || !organization} onPress={() => create(tp.data)} style={styles.tplRow}>
        <Feather name="layers" size={16} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={[kit.body, { fontWeight: '700' }]}>{tp.title}</Text>
          <Text style={kit.hint}>{fill(c.templateStats, { p: st.phases, t: st.tasks + st.milestones, d: st.days })}</Text>
        </View>
        <Feather name="arrow-right" size={16} color={colors.textMuted} />
      </Pressable>
    );
  };

  async function create(tpl: Parameters<typeof createSchedule>[2]) {
    if (!organization || !id) return;
    setCreating(true);
    const { error: e } = await createSchedule(organization.id, id, tpl, startDate ?? today);
    setCreating(false);
    if (e) setError(e);
    reload();
  }

  if (!bundle) {
    return (
      <AppScreen>
        <ScrollView contentContainerStyle={styles.page}>
          {header}
          <View style={[kit.card, { maxWidth: 620 }]}>
            <Text style={kit.cardTitle}>{c.emptyTitle}</Text>
            <Text style={kit.body}>{c.emptyText}</Text>
            {!building && allowed === false ? <Text style={[kit.body, { fontWeight: '700' }]}>{c.planNeeded}</Text> : null}
            {building ? (
              <>
                <View style={{ maxWidth: 260 }}>
                  <DateField label={c.startDate} value={startDate} onChange={setStartDate} />
                </View>
                <Text style={kit.eyebrow}>{c.tradeTemplates}</Text>
                {builtIns.length ? (
                  <View style={{ gap: 6 }}>{builtIns.map((tp) => builtInRow(tp))}</View>
                ) : (
                  <Pressable onPress={() => router.push('/compte/entreprise' as any)}>
                    <Text style={[kit.hint, { color: colors.primary }]}>{c.noTradeTemplates}</Text>
                  </Pressable>
                )}
                <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
                  <Btn label={c.createEmpty} icon="plus" variant="secondary" disabled={creating || !organization} onPress={() => create('empty')} />
                </View>
                <Btn icon="zap" label={c.aiPropose} variant="secondary" disabled={creating || !organization} onPress={() => setAiOpen(true)} />
                <Btn icon="upload" label={c.importFile} variant="ghost" disabled={creating || !organization} onPress={() => setImportOpen(true)} />
                {notice ? <Text style={kit.hint}>{notice}</Text> : null}
                {templates.length ? (
                  <>
                    <Text style={kit.eyebrow}>{c.yourTemplates}</Text>
                    <View style={{ gap: 6 }}>
                      {templates.map((tp) => {
                        const st = templateStats(tp.data);
                        return (
                          <Pressable key={tp.id} disabled={creating} onPress={() => create(tp.data)} style={styles.tplRow}>
                            <Feather name="bookmark" size={16} color={colors.primary} />
                            <View style={{ flex: 1 }}>
                              <Text style={[kit.body, { fontWeight: '700' }]}>{tp.name}</Text>
                              <Text style={kit.hint}>{tp.description ? `${tp.description} · ` : ''}{fill(c.templateStats, { p: st.phases, t: st.tasks + st.milestones, d: st.days })}</Text>
                            </View>
                            <Feather name="arrow-right" size={16} color={colors.textMuted} />
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                ) : null}
              </>
            ) : null}
            {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
          </View>
        </ScrollView>
        {importSheet}
        {aiSheet}
      </AppScreen>
    );
  }

  return (
    <AppScreen>
      <View style={[styles.page, { flex: 1 }]}>
        {header}
        {phone ? (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {Platform.OS === 'web' ? <Btn icon="download" label={c.exportAll} onPress={() => setPdfOpen(true)} grow /> : null}
              <Btn icon="share-2" label={c.share} onPress={() => setShareOpen(true)} grow />
            </View>
            <PhoneList c={c} rows={rows} rolled={rolled} onOpen={(item) => setEditing({ item, initial: {} })} />
          </>
        ) : (
          <>
            <View style={styles.toolbar}>
              {editable ? <Btn icon="plus" label={c.add} variant="primary" onPress={() => setEditing({ item: null, initial: { kind: 'task', start_date: today } })} /> : null}
              {zoomSeg}
              {compact ? <IconBtn icon="crosshair" label={c.today} onPress={() => setToToday((n) => n + 1)} /> : <Btn icon="crosshair" label={c.today} onPress={() => setToToday((n) => n + 1)} />}
              {items.length ? (
                compact ? (
                  <IconBtn icon="filter" label={c.filter} badge={filterCount} onPress={() => setFilterOpen(true)} />
                ) : (
                  <Btn icon="filter" label={filterCount ? `${c.filter} (${filterCount})` : c.filter} variant={filterCount ? 'primary' : 'secondary'} onPress={() => setFilterOpen(true)} />
                )
              ) : null}
              <View style={{ flex: 1 }} />
              {editable ? <Btn icon="zap" label={items.length ? c.aiEditOpen : c.aiPropose} variant="ghost" onPress={() => setAiOpen(true)} /> : null}
              {compact ? <IconBtn icon="maximize-2" label={c.fullscreen} onPress={() => setFull(true)} /> : <Btn icon="maximize-2" label={c.fullscreen} variant="ghost" onPress={() => setFull(true)} />}
              {compact ? <IconBtn icon="more-horizontal" label={c.more} onPress={() => setMoreOpen(true)} /> : <Btn icon="more-horizontal" label={c.more} onPress={() => setMoreOpen(true)} />}
            </View>
            {error ? (
              <Pressable onPress={() => setError(null)}>
                <Text style={{ color: colors.danger, marginBottom: spacing.sm }}>{error}</Text>
              </Pressable>
            ) : null}
            {snapped || notice ? (
              <View style={styles.snapBar}>
                <Feather name={notice ? 'check-circle' : 'corner-down-right'} size={15} color={colors.primary} />
                <Text style={[kit.body, { flex: 1 }]}>{notice ?? fill(c.snapped, { name: snapped!.fromName })}</Text>
                {snapped && !notice ? (
                  <Btn
                    label={c.linkToo}
                    icon="link"
                    variant="primary"
                    onPress={async () => {
                      const { error: e } = await addLink(bundle.schedule.id, snapped.fromId, snapped.toId);
                      if (e) setError(e.includes('circulaire') ? c.cycle : e);
                      else setNotice(fill(c.linked, { name: snapped.fromName }));
                      setSnapped(null);
                      reload();
                    }}
                  />
                ) : null}
                <Pressable onPress={() => (setSnapped(null), setNotice(null))} hitSlop={8}>
                  <Feather name="x" size={16} color={colors.textMuted} />
                </Pressable>
              </View>
            ) : null}
            {full ? null : chart}
          </>
        )}
      </View>

      {/* Full screen: the planning alone, the app around it hidden. */}
      {full && bundle ? (
        <Modal visible animationType="fade" onRequestClose={() => setFull(false)}>
          <View style={styles.fullPage}>
            <View style={styles.toolbar}>
              <Text style={[kit.body, { fontWeight: '800' }]} numberOfLines={1}>
                {project.name}
              </Text>
              {editable ? <Btn icon="plus" label={c.add} variant="primary" onPress={() => setEditing({ item: null, initial: { kind: 'task', start_date: today } })} /> : null}
              {zoomSeg}
              <Btn icon="crosshair" label={c.today} onPress={() => setToToday((n) => n + 1)} />
              <View style={{ flex: 1 }} />
              <Btn icon="minimize-2" label={c.exitFullscreen} onPress={() => setFull(false)} />
            </View>
            {chart}
          </View>
        </Modal>
      ) : null}
      {filterOpen ? (
        <Sheet title={c.filter} onClose={() => setFilterOpen(false)}>
          <Text style={[kit.fieldLabel, { marginBottom: 6 }]}>{c.filterShow}</Text>
          <View style={styles.filters}>
            <Chip label={c.hideDone} active={hideDone} onPress={() => setHideDone((v) => !v)} />
            <Chip label={c.lateOnly} active={lateOnly} tone={lateOnly ? 'bad' : undefined} onPress={() => setLateOnly((v) => !v)} />
          </View>
          {usedTrades.length > 1 ? (
            <>
              <Text style={[kit.fieldLabel, { marginTop: spacing.md, marginBottom: 6 }]}>{c.filterTrades}</Text>
              <View style={{ gap: 2 }}>
                {[null, ...usedTrades].map((t) => {
                  const on = tradeFilter === t;
                  return (
                    <Pressable
                      key={t ?? '*'}
                      onPress={() => setTradeFilter(t)}
                      style={({ hovered }: any) => [styles.menuRow, (on || hovered) && { backgroundColor: colors.surfaceAlt }]}
                    >
                      {t ? <View style={[styles.dot, { backgroundColor: tradeColor(t) }]} /> : <View style={styles.dot} />}
                      <Text style={[kit.body, { flex: 1 }, on && { fontWeight: '700' }]}>{t ?? c.allTrades}</Text>
                      {on ? <Feather name="check" size={16} color={colors.primary} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
          <View style={[kit.row, { marginTop: spacing.lg }]}>
            <Btn label={c.filterReset} disabled={!filterCount} onPress={() => (setHideDone(false), setLateOnly(false), setTradeFilter(null))} grow />
            <Btn label={c.close} variant="primary" onPress={() => setFilterOpen(false)} grow />
          </View>
        </Sheet>
      ) : null}
      {confirmDelete && bundle ? (
        <Sheet title={c.deleteSchedule} onClose={() => setConfirmDelete(false)}>
          <Text style={kit.body}>{c.deleteScheduleText}</Text>
          <View style={[kit.row, { marginTop: spacing.lg }]}>
            <Btn label={c.cancel} onPress={() => setConfirmDelete(false)} grow />
            <Btn
              icon="trash-2"
              label={c.delete}
              variant="bad"
              disabled={deleting}
              grow
              onPress={async () => {
                setDeleting(true);
                const e = await deleteSchedule(bundle.schedule.id);
                setDeleting(false);
                setConfirmDelete(false);
                if (e) setError(e);
                else {
                  setFull(false);
                  reload();
                }
              }}
            />
          </View>
        </Sheet>
      ) : null}
      {moreOpen && bundle ? (
        <Sheet title={c.more} onClose={() => setMoreOpen(false)}>
          <View style={{ gap: 4 }}>
            {(
              [
                ['calendar', c.calendar, () => setCalendarOpen(true), true],
                ['clock', c.history, async () => setHistory(await listAudit(bundle.schedule.id)), true],
                ['share-2', c.share, () => setShareOpen(true), true],
                ['download', c.exportAll, () => setPdfOpen(true), Platform.OS === 'web'],
                ['upload', c.importFile, () => setImportOpen(true), editable],
                ['bookmark', c.saveTemplate, () => setTplOpen(true), editable && items.length > 0],
                ['git-commit', arrows ? c.arrowsHide : c.arrowsShow, () => setArrows((v) => !v), true],
                ['trash-2', c.deleteSchedule, () => setConfirmDelete(true), building && (role === 'owner' || role === 'admin')],
              ] as [keyof typeof Feather.glyphMap, string, () => void, boolean][]
            )
              .filter((a) => a[3])
              .map(([icon, label, run]) => (
                <Pressable
                  key={label}
                  onPress={() => {
                    setMoreOpen(false);
                    run();
                  }}
                  style={({ hovered }: any) => [styles.menuRow, hovered && { backgroundColor: colors.surfaceAlt }]}
                >
                  <Feather name={icon} size={16} color={colors.text} />
                  <Text style={kit.body}>{label}</Text>
                </Pressable>
              ))}
          </View>
        </Sheet>
      ) : null}

      {editing ? (
        <ItemSheet
          c={c}
          item={editing.item}
          initial={editing.initial}
          items={items}
          links={links}
          rolled={rolled}
          trades={trades}
          members={members}
          workdays={workdays}
          editable={editable}
          onClose={() => setEditing(null)}
          onSave={onSave}
          onDelete={async () => {
            if (editing.item) await deleteItem(editing.item.id);
            setEditing(null);
            reload();
          }}
          onDuplicate={() => editing.item && duplicate(editing.item)}
          onReorder={(m) => editing.item && reorder(editing.item, m)}
          onAddTrade={(name) => {
            if (!organization) return;
            addTrade(organization.id, name);
            setTrades((t) => [...new Set([...t, name])]);
          }}
        />
      ) : null}

      {proposal ? (
        <Sheet
          title={c.cascadeTitle}
          onClose={() => setProposal(null)}
          footer={
            <>
              <Btn label={c.cascadeSkip} onPress={() => setProposal(null)} grow />
              {proposal.shifts.length ? <Btn label={c.cascadeApply} icon="fast-forward" variant="primary" grow onPress={applyCascade} /> : null}
            </>
          }
        >
          {proposal.shifts.length ? (
            <>
              <Text style={[kit.body, { fontWeight: '700' }]}>{cascadeSummary(c, proposal.shifts, workdays)}</Text>
              {proposal.shifts.map((s) => (
                <View key={s.id} style={styles.shift}>
                  <Text style={[kit.body, { flex: 1 }]} numberOfLines={1}>
                    {s.name}
                  </Text>
                  <Text style={[styles.mono, { color: colors.textMuted, textDecorationLine: 'line-through' }]}>{shortDate(s.from.start)}</Text>
                  <Feather name="arrow-right" size={13} color={colors.textMuted} />
                  <Text style={[styles.mono, { fontWeight: '800' }]}>{shortDate(s.to.start)}</Text>
                </View>
              ))}
            </>
          ) : null}
          {proposal.conflicts.length ? (
            <>
              <Text style={[kit.body, { color: colors.danger }]}>{c.cascadeConflicts}</Text>
              {proposal.conflicts.map((x) => (
                <Text key={x.id} style={kit.body}>
                  • {x.name} — {fill(c.cascadeNeeds, { date: shortDate(x.needsStart) })}
                </Text>
              ))}
            </>
          ) : null}
        </Sheet>
      ) : null}

      {calendarOpen && bundle ? (
        <ScheduleCalendarSheet
          c={c}
          lang={getAppLocale()}
          initial={{ ...calSettings, cantonSet: !!sched?.canton }}
          guessedCanton={guessedCanton}
          editable={editable}
          canEditClosures={editable && (role === 'owner' || role === 'admin')}
          today={today}
          onClose={() => setCalendarOpen(false)}
          onSave={async (next, cantonSet) => {
            const e1 = await updateCalendar(bundle.schedule.id, { workdays: next.workdays, canton: cantonSet ? next.canton : null, holidays: next.holidays, days_off: next.extra });
            if (e1) return e1;
            if ((role === 'owner' || role === 'admin') && organization && JSON.stringify(next.closures) !== JSON.stringify(calSettings.closures)) {
              const e2 = await updateClosures(organization.id, next.closures);
              if (e2) return e2;
              refreshOrganization();
            }
            setCalendarOpen(false);
            // dates under the new calendar: same starts and durations
            const y = Number(today.slice(0, 4));
            const cal = workCalendar(next, `${y - 3}-01-01`, `${y + 6}-12-31`);
            const fresh = await loadSchedule(id!);
            setBundle(fresh);
            if (!fresh) return null;
            const direct: Shift[] = [];
            const moved = fresh.items.map((it) => {
              if (it.kind === 'phase' || !it.start_date || it.fixed || it.status === 'done') return it;
              const start = nextWorkday(it.start_date, cal);
              const dur = it.kind === 'milestone' ? 0 : it.duration ?? (it.end_date ? workdaysBetween(it.start_date, it.end_date, workdays) : 1);
              const end = it.kind === 'milestone' ? start : endFromDuration(start, dur, cal);
              if (start === it.start_date && end === it.end_date) return it;
              direct.push({ id: it.id, name: it.name, from: { start: it.start_date, end: it.end_date ?? it.start_date }, to: { start, end } });
              return { ...it, start_date: start, end_date: end };
            });
            const more = cascade(moved, fresh.links, direct.map((d) => d.id), cal);
            const shifts = [...direct, ...more.shifts.filter((s2) => !direct.some((d) => d.id === s2.id))];
            if (shifts.length || more.conflicts.length) {
              setNotice(c.calendarRecalc);
              setProposal({ shifts, conflicts: more.conflicts });
            }
            return null;
          }}
        />
      ) : null}
      {tplOpen && organization ? (
        <TemplateSheet
          c={c}
          defaultName={project.name}
          onClose={() => setTplOpen(false)}
          onSave={async (name, description) => {
            const { error: e } = await saveTemplate(organization.id, name, description, toTemplate(items, links, workdays));
            if (e) return e;
            setTplOpen(false);
            setNotice(fill(c.templateSaved, { name }));
            listTemplates(organization.id).then(setTemplates);
            return null;
          }}
        />
      ) : null}
      {importSheet}
      {aiSheet}
      {shareOpen && organization ? <ShareSheet c={c} scheduleId={bundle.schedule.id} organizationId={organization.id} editable={building} onClose={() => setShareOpen(false)} /> : null}
      {pdfOpen ? <PdfSheet c={c} project={project.name} items={items} links={links} workdays={workdays} rolled={rolled} today={today} onClose={() => setPdfOpen(false)} /> : null}

      {history ? (
        <Sheet title={c.history} onClose={() => setHistory(null)}>
          {history.length === 0 ? <Text style={kit.hint}>{c.historyEmpty}</Text> : null}
          {history.map((h) => (
            <View key={h.id} style={styles.histRow}>
              <Text style={[kit.hint, { width: 110 }]}>{new Date(h.created_at).toLocaleString(`${getAppLocale()}-CH`, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</Text>
              <Text style={[kit.body, { flex: 1 }]}>
                <Text style={{ fontWeight: '700' }}>{h.item_name ?? '—'}</Text> · {c.field[h.field as keyof typeof c.field] ?? h.field}
                {h.field !== 'created' && h.field !== 'deleted' ? ` : ${h.old_value ?? '—'} → ${h.new_value ?? '—'}` : ''}
                {members.find((m) => m.id === h.user_id) ? ` · ${members.find((m) => m.id === h.user_id)!.name}` : ''}
              </Text>
            </View>
          ))}
        </Sheet>
      ) : null}
    </AppScreen>
  );
}

// "3 tâches décalées de 2 jours ouvrables" when they all move by the same
// amount, else just the count.
// Icon-only button with its name as tooltip (web) and for screen readers.
function IconBtn({ icon, label, onPress, badge }: { icon: keyof typeof Feather.glyphMap; label: string; onPress: () => void; badge?: number }) {
  const webTitle = { title: label } as object;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      {...webTitle}
      style={({ hovered }: any) => [styles.iconBtn, hovered && { backgroundColor: colors.surfaceAlt }, badge ? { borderColor: colors.primary } : null]}
    >
      <Feather name={icon} size={17} color={badge ? colors.primary : colors.text} />
      {badge ? (
        <View style={styles.iconBadge}>
          <Text style={styles.iconBadgeText}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function cascadeSummary(c: ReturnType<typeof useScheduleCopy>, shifts: Shift[], workdays: number[]): string {
  const deltas = new Set(shifts.map((s) => (s.to.start > s.from.start ? workdaysBetween(s.from.start, s.to.start, workdays) - 1 : 0)));
  const d = deltas.size === 1 ? [...deltas][0] : null;
  return fill(d ? c.cascadeSummaryBy : c.cascadeSummary, { n: shifts.length, d: d ?? 0 });
}

function TemplateSheet({ c, defaultName, onClose, onSave }: { c: ReturnType<typeof useScheduleCopy>; defaultName: string; onClose: () => void; onSave: (name: string, description: string | null) => Promise<string | null> }) {
  const [name, setName] = useState(defaultName);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Sheet
      title={c.saveTemplate}
      onClose={onClose}
      footer={
        <>
          <Btn label={c.cancel} onPress={onClose} grow />
          <Btn
            label={busy ? '…' : c.save}
            icon="bookmark"
            variant="primary"
            grow
            disabled={busy || !name.trim()}
            onPress={async () => {
              setBusy(true);
              setError(await onSave(name.trim(), description.trim() || null));
              setBusy(false);
            }}
          />
        </>
      }
    >
      <Text style={kit.hint}>{c.saveTemplateText}</Text>
      <Field label={c.templateName}>
        <TextInput value={name} onChangeText={setName} style={kit.input} maxLength={120} autoFocus />
      </Field>
      <Field label={c.templateDesc}>
        <TextInput value={description} onChangeText={setDescription} style={kit.input} />
      </Field>
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
    </Sheet>
  );
}

function PdfSheet({ c, project, items, links, workdays, rolled, today, onClose }: { c: ReturnType<typeof useScheduleCopy>; project: string; items: ScheduleItem[]; links: ScheduleBundle['links']; workdays: number[]; rolled: ReturnType<typeof rollup>; today: string; onClose: () => void }) {
  const dates = [...rolled.values()].flatMap((r) => [r.start, r.end]).filter(Boolean).sort() as string[];
  const [from, setFrom] = useState<string | null>(dates[0] ?? today);
  const [to, setTo] = useState<string | null>(dates.at(-1) ?? today);
  const phases = items.filter((i) => i.kind === 'phase' && !i.parent_id);
  const [picked, setPicked] = useState<Set<string>>(new Set(phases.map((p) => p.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { organization } = useAuth();
  const [brand, setBrand] = useState(false);
  const [format, setFormat] = useState<'pdf' | 'xlsx' | 'xml'>('pdf');

  const download = async () => {
    if (!from || !to) return;
    setBusy(true);
    setError(null);
    try {
      // the chosen phases, and the lines outside any phase
      const inPicked = (i: ScheduleItem): boolean => {
        if (!i.parent_id) return i.kind !== 'phase' || picked.has(i.id);
        const p = items.find((x) => x.id === i.parent_id);
        return p ? inPicked(p) : true;
      };
      const kept = items.filter(inPicked);
      const rows = flatten(kept).map((r) => ({ item: r.item, depth: r.depth }));
      const base = `${c.pdfTitle} - ${project}`.replace(/[\\/:*?"<>|]+/g, ' ');
      if (format !== 'pdf') {
        const ids = new Set(kept.map((i) => i.id));
        const keptLinks = links.filter((l) => ids.has(l.from_item) && ids.has(l.to_item));
        if (format === 'xlsx') {
          const XLSX = await import('xlsx');
          const ws = XLSX.utils.aoa_to_sheet(scheduleSheetRows(kept, keptLinks, rolled, workdays), { cellDates: true, dateNF: 'm/d/yy' /* Excel's short date: dd.mm.yyyy on Swiss settings */ });
          ws['!cols'] = [{ wch: 7 }, { wch: 44 }, { wch: 8 }, { wch: 22 }, { wch: 22 }, { wch: 11 }, { wch: 11 }, { wch: 10 }, { wch: 12 }, { wch: 11 }, { wch: 12 }, { wch: 30 }];
          ws['!autofilter'] = { ref: `A1:L${rows.length + 1}` };
          const wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, ws, 'Planning');
          save(new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${base}.xlsx`);
        } else {
          save(new Blob([scheduleMspdi({ project, items: kept, links: keptLinks, rolled, workdays })], { type: 'application/xml' }), `${base}.xml`);
        }
        onClose();
        return;
      }
      const pdfLib = await loadPdfLib();
      const now = new Date();
      const bytes = await buildSchedulePdf(pdfLib, {
        c,
        project,
        rows,
        rolled,
        from: from < to ? from : to,
        to: to > from ? to : from,
        today,
        generatedAt: `${now.toLocaleDateString(`${getAppLocale()}-CH`)} ${now.toLocaleTimeString(`${getAppLocale()}-CH`, { hour: '2-digit', minute: '2-digit' })}`,
        brand: brand && organization ? { name: organization.name, logoPng: organization.logo_url ? await logoAsPng(await getSignedUrl(organization.logo_url)) : null } : null,
      });
      save(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${base}.pdf`);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={c.exportAll}
      onClose={onClose}
      footer={
        <>
          <Btn label={c.cancel} onPress={onClose} grow />
          <Btn label={busy ? '…' : format === 'pdf' ? c.pdfDownload : c.fileDownload} icon="download" variant="primary" grow disabled={busy} onPress={download} />
        </>
      }
    >
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {(['pdf', 'xlsx', 'xml'] as const).map((f) => (
          <Pressable key={f} onPress={() => setFormat(f)} style={[styles.fmt, format === f && styles.fmtOn]}>
            <Feather name={f === 'pdf' ? 'file-text' : f === 'xlsx' ? 'grid' : 'git-branch'} size={15} color={format === f ? colors.primary : colors.textMuted} />
            <Text style={[kit.body, { fontWeight: '700' }]}>{f === 'pdf' ? 'PDF' : f === 'xlsx' ? 'Excel' : 'MS Project'}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={kit.hint}>{format === 'pdf' ? c.fmtHintPdf : format === 'xlsx' ? c.fmtHintExcel : c.fmtHintProject}</Text>
      {format === 'pdf' ? (
        <>
          <Text style={kit.eyebrow}>{c.pdfPeriod}</Text>
          <View style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' }}>
            <View style={{ flex: 1, minWidth: 160 }}>
              <DateField label={c.pdfFrom} value={from} onChange={setFrom} />
            </View>
            <View style={{ flex: 1, minWidth: 160 }}>
              <DateField label={c.pdfTo} value={to} onChange={setTo} />
            </View>
          </View>
        </>
      ) : null}
      {phases.length ? (
        <>
          <Text style={kit.eyebrow}>{c.pdfPhases}</Text>
          <View style={styles.filters}>
            <Chip small label={c.pdfAll} active={picked.size === phases.length} onPress={() => setPicked(new Set(phases.map((p) => p.id)))} />
            {phases.map((p) => (
              <Chip
                key={p.id}
                small
                label={p.name}
                active={picked.has(p.id)}
                onPress={() =>
                  setPicked((s) => {
                    const n = new Set(s);
                    if (n.has(p.id)) n.delete(p.id);
                    else n.add(p.id);
                    return n;
                  })
                }
              />
            ))}
          </View>
        </>
      ) : null}
      {organization && format === 'pdf' ? (
        <Pressable onPress={() => setBrand((b) => !b)} style={styles.brandRow}>
          <View style={[styles.check, brand && styles.checkOn]}>{brand ? <Feather name="check" size={13} color="#fff" /> : null}</View>
          <View style={{ flex: 1 }}>
            <Text style={kit.body}>{c.pdfBrand}</Text>
            <Text style={kit.hint}>{c.pdfBrandHint}</Text>
          </View>
        </Pressable>
      ) : null}
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.lg, gap: spacing.md, width: '100%', maxWidth: 1800, alignSelf: 'center' },
  header: { gap: 4 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  title: { fontSize: 26, fontWeight: '800', color: colors.text },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  fullPage: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12, paddingHorizontal: spacing.md, borderRadius: radius.md },
  iconBtn: { width: 44, height: 44, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  iconBadge: { position: 'absolute', top: -6, right: -6, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  iconBadgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  zoomSeg: { flexDirection: 'row', alignSelf: 'center', flexShrink: 0, padding: 4, gap: 4, borderRadius: radius.xl, backgroundColor: colors.surfaceAlt },
  zoomItem: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  fmt: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: spacing.md, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  fmtOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  tplRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  dot: { width: 8, height: 8, borderRadius: 4 },
  snapBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primarySoft },
  shift: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  mono: { fontSize: fontSize.sm, color: colors.text, fontVariant: ['tabular-nums'] },
  histRow: { flexDirection: 'row', gap: spacing.sm, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
});
