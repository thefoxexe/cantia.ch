import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { TeamLinkCard } from '../../../components/team/TeamLinkCard';
import { teamCopy } from '../../../lib/team/copy';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../../../lib/auth-context';
import { supabase } from '../../../lib/supabase';
import {
  createPlanningEvent,
  deletePlanningEvent,
  listPlanningAssignments,
  targetOf,
  updatePlanningEvent,
  type PlanningAssignmentWithNames,
  type PlanningTarget,
  type SeriesScope,
} from '../../../lib/api/planning';
import { presetOf } from '../../../lib/planning/recurrence';
import { parseFlexibleTime } from '../../../lib/api/payroll';
import { Button, Card, EmptyState, LoadingScreen, PageHeader, AppScreen, HeaderAction } from '../../../components/ui';
import { DateField } from '../../../components/DateField';
import { DayView } from '../../../components/planning/DayView';
import { AgendaList } from '../../../components/planning/AgendaList';
import { CalendarSheet } from '../../../components/planning/CalendarSheet';
import { RangePicker, daysBetween } from '../../../components/planning/RangePicker';
import { MonthView, monthGridRange } from '../../../components/planning/MonthView';
import { RecurrenceFields, recurrenceStateFrom, ruleFromState, type RecurrenceState } from '../../../components/planning/RecurrenceFields';
import { syncCalendars } from '../../../lib/api/calendars';
import { ProjectPicker } from '../../../components/ProjectPicker';
import { getAppLocale, useTranslation } from '../../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import type { Plan, Project } from '../../../lib/types';

interface PickItem {
  id: string;
  label: string;
}

const DAY_LABEL_KEYS = ['dayMon', 'dayTue', 'dayWed', 'dayThu', 'dayFri', 'daySat', 'daySun'] as const;

// Deterministic color per project (not per assignment) — same chantier
// always reads as the same color across the whole grid, so a glance at the
// calendar shows who's on what without reading every label.
const PROJECT_PALETTE = [colors.primary, colors.success, colors.slate, colors.plum, colors.warning, colors.accent];
const NO_PROJECT_COLOR = colors.textMuted;
function colorForProject(projectId: string | null): string {
  if (!projectId) return NO_PROJECT_COLOR;
  let hash = 0;
  for (let i = 0; i < projectId.length; i++) hash = (hash * 31 + projectId.charCodeAt(i)) >>> 0;
  return PROJECT_PALETTE[hash % PROJECT_PALETTE.length];
}

const hm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '');

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Minimum width of a day: on a computer the 7 days share the card's whole
// width (see gridWidth below), on a phone the grid scrolls sideways.
const DAY_COL_WIDTH = 108;
const MEMBER_COL_WIDTH = 150;
const ROW_HEIGHT = 64;

// A chantier's colour as a soft tint (event background) — hex + alpha.
const tint = (hex: string, alpha = '1F') => (/^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${alpha}` : hex);

function startOfWeek(d: Date): Date {
  const date = new Date(d);
  const day = (date.getDay() + 6) % 7; // Monday = 0
  date.setDate(date.getDate() - day);
  date.setHours(0, 0, 0, 0);
  return date;
}

// ISO 8601 week number (the week with the year's first Thursday is week 1).
function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function addDays(d: Date, n: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + n);
  return next;
}

function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatShort(d: Date): string {
  return d.toLocaleDateString(`${getAppLocale()}-CH`, { day: '2-digit', month: '2-digit' });
}

// « 14 – 20 déc. 2026 », « 28 déc. 2026 – 3 janv. 2027 »
function formatWeekRange(a: Date, b: Date): string {
  const loc = `${getAppLocale()}-CH`;
  const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  const sameYear = a.getFullYear() === b.getFullYear();
  const left = sameMonth
    ? String(a.getDate())
    : a.toLocaleDateString(loc, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
  return `${left} – ${b.toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

function fromIso(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatMonth(d: Date): string {
  const label = d.toLocaleDateString(`${getAppLocale()}-CH`, { month: 'long', year: 'numeric' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

// « Inviter quelqu'un »: unfolds the team link (WhatsApp) in place, for an
// administrator who wants to plan someone not yet in Cantia.
function InviteInline({ organizationId, organizationName, userId, onLeave }: { organizationId: string; organizationName: string; userId: string | undefined; onLeave: () => void }) {
  const tc = teamCopy();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Pressable onPress={() => setOpen((v) => !v)} hitSlop={6} style={styles.smallLink}>
        <Feather name={open ? 'chevron-up' : 'user-plus'} size={12} color={colors.primary} />
        <Text style={styles.smallLinkText}>{tc.inviteSomeone}</Text>
      </Pressable>
      {open ? (
        <View style={{ marginTop: spacing.sm }}>
          <TeamLinkCard bare organizationId={organizationId} organizationName={organizationName} userId={userId} />
          <Pressable
            onPress={() => {
              onLeave();
              router.push('/(app)/compte/equipe?tab=invites' as never);
            }} hitSlop={6} style={[styles.smallLink, { marginTop: spacing.sm }]}>
            <Feather name="mail" size={12} color={colors.primary} />
            <Text style={styles.smallLinkText}>{tc.workEmail}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export default function PlanningScreen() {
  const { t } = useTranslation();
  const { organization, user, role, permissions } = useAuth();
  // Google / Outlook (components/planning/CalendarSheet): back from the
  // provider with ?calendar=connected|error.
  const params = useLocalSearchParams<{ calendar?: string; message?: string }>();
  const [calendarsOpen, setCalendarsOpen] = useState(false);
  const [calendarNotice, setCalendarNotice] = useState<{ ok: boolean; text: string } | null>(null);
  // after mount: the static page has no query string (hydration)
  useEffect(() => {
    if (params.calendar === 'connected') setCalendarNotice({ ok: true, text: '' });
    else if (params.calendar === 'error') setCalendarNotice({ ok: false, text: String(params.message ?? '') });
  }, [params.calendar, params.message]);
  // Owner/admin plan for anyone; a member only for themself.
  const isAdmin = role === 'owner' || role === 'admin';
  const router = useRouter();
  const [view, setView] = useState<'day' | 'week' | 'month' | 'range'>('week');
  // Free period ("du … au …"), picked on a calendar: the people × days grid
  // over any span up to three months.
  const [period, setPeriod] = useState(() => {
    const s = startOfWeek(new Date());
    return { start: toIso(s), end: toIso(addDays(s, 13)) };
  });
  const [periodOpen, setPeriodOpen] = useState(false);
  // The week fills the card: each day takes an equal share of what the
  // member column leaves, never less than DAY_COL_WIDTH (then it scrolls).
  const [gridWidth, setGridWidth] = useState(0);
  // A phone gets a list of days instead of the people × days grid.
  const { width: windowWidth } = useWindowDimensions();
  const phone = windowWidth < 600;
  const memberColWidth = gridWidth && gridWidth < 640 ? 110 : MEMBER_COL_WIDTH;
  // (computed below, once the number of days shown is known)
  const [cursor, setCursor] = useState(() => new Date());
  const weekStart = useMemo(() => startOfWeek(cursor), [toIso(cursor)]);
  // People hidden from my view (draftsmen who never plan anything, etc.).
  // A per-device display preference, not shared with anyone.
  const [hidden, setHidden] = useState<string[]>([]);
  const [showPeople, setShowPeople] = useState(false);
  const hiddenKey = organization && user ? `planning.hidden.${organization.id}.${user.id}` : null;
  useEffect(() => {
    if (!hiddenKey) return;
    AsyncStorage.getItem(hiddenKey)
      .then((v) => setHidden(v ? JSON.parse(v) : []))
      .catch(() => {});
  }, [hiddenKey]);
  function toggleHidden(id: string) {
    setHidden((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (hiddenKey) AsyncStorage.setItem(hiddenKey, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }
  const [assignments, setAssignments] = useState<PlanningAssignmentWithNames[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  // Each chantier of the week gets its own colour (by position in the list,
  // so two chantiers never share one while the palette lasts); an unknown id
  // falls back to the stable hash.
  const projectColor = (projectId: string | null): string => {
    if (!projectId) return NO_PROJECT_COLOR;
    const i = projects.findIndex((p) => p.id === projectId);
    return i >= 0 ? PROJECT_PALETTE[i % PROJECT_PALETTE.length] : colorForProject(projectId);
  };
  const [members, setMembers] = useState<PickItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState<Plan | null>(null);

  const [showForm, setShowForm] = useState(false);
  // What is being edited: a plain task, or an occurrence of a series.
  const [editing, setEditing] = useState<PlanningTarget | null>(null);
  // A series: asks which occurrences a change or a deletion applies to.
  const [scopeAsk, setScopeAsk] = useState<'save' | 'delete' | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formProject, setFormProject] = useState<Project | null>(null);
  const [showProject, setShowProject] = useState(false);
  const [formAllDay, setFormAllDay] = useState(true);
  const [formStartTime, setFormStartTime] = useState('');
  const [formEndTime, setFormEndTime] = useState('');
  const [formPrivate, setFormPrivate] = useState(false);
  const [formReadOnly, setFormReadOnly] = useState(false);
  const [formMemberIds, setFormMemberIds] = useState<string[]>([]);
  const [formRecurrence, setFormRecurrence] = useState<RecurrenceState>(() => recurrenceStateFrom(null, 'none', toIso(new Date())));
  const [formStart, setFormStart] = useState('');
  const [formEnd, setFormEnd] = useState('');
  const [formNote, setFormNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);
  const days = useMemo(() => {
    if (view === 'range') {
      const first = fromIso(period.start);
      return Array.from({ length: daysBetween(period.start, period.end) + 1 }, (_, i) => addDays(first, i));
    }
    return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  }, [view, period.start, period.end, weekStart]);
  // What is loaded: the week (also for the day view), or the month grid.
  const monthKey = `${cursor.getFullYear()}-${cursor.getMonth()}`;
  // The free period is shown as one table per week (Monday to Sunday), one
  // under the other, so every column keeps the width of a normal week.
  const dayWidth = Math.max(DAY_COL_WIDTH, Math.floor((gridWidth - memberColWidth - 2) / (view === 'range' ? 7 : days.length)));
  const periodWeeks = useMemo(() => {
    if (view !== 'range') return [];
    const weeks: { start: Date; cells: { day: Date; out: boolean }[] }[] = [];
    let monday = startOfWeek(fromIso(period.start));
    const last = fromIso(period.end);
    while (monday <= last) {
      const cells = Array.from({ length: 7 }, (_, i) => {
        const day = addDays(monday, i);
        const iso = toIso(day);
        return { day, out: iso < period.start || iso > period.end };
      });
      weeks.push({ start: monday, cells });
      monday = addDays(monday, 7);
    }
    return weeks;
  }, [view, period.start, period.end]);
  const range = useMemo(() => {
    if (view === 'month') {
      const { start, end } = monthGridRange(cursor);
      return { start: toIso(start), end: toIso(end) };
    }
    if (view === 'range') return period;
    return { start: toIso(weekStart), end: toIso(weekEnd) };
  }, [view, monthKey, weekStart, weekEnd, period]);

  const load = useCallback(async () => {
    if (!organization) return;
    setLoading(true);
    const [list, { data: projectRows }, { data: memberRows }, { data: planRow }] = await Promise.all([
      listPlanningAssignments(organization.id, range.start, range.end),
      supabase.from('projects').select('*').eq('organization_id', organization.id).order('name'),
      supabase.from('organization_members').select('user_id, full_name').eq('organization_id', organization.id),
      supabase.from('plans').select('*').eq('id', organization.plan_id).single(),
    ]);
    setAssignments(list);
    setProjects(projectRows ?? []);
    setMembers((memberRows ?? []).map((m) => ({ id: m.user_id, label: m.full_name || t('planning.memberFallback') })));
    setPlan(planRow ?? null);
    setLoading(false);
  }, [organization, range.start, range.end]);

  const visibleMembers = useMemo(() => members.filter((m) => !hidden.includes(m.id)), [members, hidden]);
  // The month view lists tasks, not people: a task shows when at least one
  // of its people is shown.
  const visibleAssignments = useMemo(
    () => (hidden.length ? assignments.filter((a) => a.member_user_ids.some((id) => !hidden.includes(id))) : assignments),
    [assignments, hidden],
  );

  function eventLabel(a: PlanningAssignmentWithNames): string {
    return a.title || (a.project_id ? a.project_name : a.note) || t('planning.noProject');
  }

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Pull the connected calendars once the planning is open, then show
  // what came in. Silent when nothing is connected.
  useFocusEffect(
    useCallback(() => {
      if (!organization) return;
      let live = true;
      syncCalendars(organization.id).then((n) => {
        if (live && n) load();
      });
      return () => {
        live = false;
      };
    }, [organization?.id]),
  );

  function assignmentsForCell(day: Date, memberId: string): PlanningAssignmentWithNames[] {
    const iso = toIso(day);
    return assignments.filter((a) => a.member_user_ids.includes(memberId) && a.starts_on <= iso && a.ends_on >= iso);
  }

  // Own events, ones you created, or (admin) anyone's shared ones. Other
  // people's private events only come back as masked busy slots.
  function canEdit(a: PlanningAssignmentWithNames): boolean {
    if (a.masked) return false;
    if ((user?.id && a.member_user_ids.includes(user.id)) || a.created_by === user?.id) return true;
    return isAdmin && !a.is_private;
  }

  function openCreateForm(day?: Date, memberId?: string, time?: string | null) {
    if (memberId && !isAdmin && memberId !== user?.id) return;
    setEditing(null);
    setFormReadOnly(false);
    setFormTitle('');
    setFormProject(null);
    setShowProject(false);
    const who = isAdmin ? memberId ?? user?.id ?? members[0]?.id : user?.id;
    setFormMemberIds(who ? [who] : []);
    const iso = toIso(day ?? new Date());
    setFormRecurrence(recurrenceStateFrom(null, 'none', iso));
    setFormStart(iso);
    setFormEnd(iso);
    setFormAllDay(!time);
    setFormStartTime(time ?? '');
    setFormEndTime(time ? `${String(Math.min(23, Number(time.slice(0, 2)) + 1)).padStart(2, '0')}:00` : '');
    setFormPrivate(false);
    setFormNote('');
    setFormError(null);
    setShowForm(true);
  }

  function openEditForm(a: PlanningAssignmentWithNames) {
    if (a.masked) return;
    const project = projects.find((p) => p.id === a.project_id) ?? null;
    const target = targetOf(a);
    setEditing(target);
    setFormReadOnly(!canEdit(a));
    // Events from before titles existed: the chantier name stands in.
    setFormTitle(a.title ?? (a.project_id ? '' : a.note ?? ''));
    setFormProject(project);
    setShowProject(!!project);
    setFormMemberIds(a.member_user_ids);
    setFormRecurrence(recurrenceStateFrom(a.recurrence ?? null, presetOf(a.recurrence ?? null, a.starts_on), a.starts_on));
    setFormStart(a.starts_on);
    setFormEnd(a.ends_on);
    setFormAllDay(!a.start_time);
    setFormStartTime(hm(a.start_time));
    setFormEndTime(hm(a.end_time));
    setFormPrivate(!!a.is_private);
    setFormNote(a.title || a.project_id ? a.note ?? '' : '');
    setFormError(null);
    setShowForm(true);
  }

  // The form's content, checked; null (and the error shown) when invalid.
  function readForm() {
    const title = formTitle.trim() || (formProject?.name ?? '');
    if (!title) {
      setFormError(t('planning.titleRequired'));
      return null;
    }
    if (formMemberIds.length === 0) {
      setFormError(t('planning.membersRequired'));
      return null;
    }
    if (!organization || !formStart || !formEnd) {
      setFormError(t('planning.memberRequired'));
      return null;
    }
    if (formEnd < formStart) {
      setFormError(t('planning.endAfterStart'));
      return null;
    }
    let startTime: string | null = null;
    let endTime: string | null = null;
    if (!formAllDay) {
      startTime = parseFlexibleTime(formStartTime);
      endTime = formEndTime.trim() ? parseFlexibleTime(formEndTime) : null;
      if (!startTime || (formEndTime.trim() && !endTime)) {
        setFormError(t('planning.timeInvalid'));
        return null;
      }
      if (endTime && formStart === formEnd && endTime <= startTime) {
        setFormError(t('planning.endTimeAfterStart'));
        return null;
      }
    }
    // A single occurrence changed on its own doesn't repeat by itself.
    const { rule, error: ruleError } = editing?.detached ? { rule: null, error: null } : ruleFromState(formRecurrence, formStart);
    if (ruleError) {
      setFormError(t(`planning.${ruleError}` as any));
      return null;
    }
    return {
      title,
      projectId: formProject?.id ?? null,
      memberUserIds: formMemberIds,
      startsOn: formStart,
      endsOn: formEnd,
      startTime,
      endTime,
      isPrivate: formPrivate,
      note: formNote,
      recurrence: rule,
    };
  }

  async function handleSubmit(scope?: SeriesScope) {
    const input = readForm();
    if (!input || !organization) return;
    // An occurrence of a series: first ask which ones the change is for.
    if (editing?.seriesId && !scope) {
      setScopeAsk('save');
      return;
    }
    setScopeAsk(null);
    setSaving(true);
    setFormError(null);
    const { error } = editing
      ? await updatePlanningEvent(organization.id, user?.id, editing, input, scope ?? 'all')
      : await createPlanningEvent(organization.id, user?.id, input);
    setSaving(false);
    if (error) {
      setFormError(error);
      return;
    }
    setShowForm(false);
    load();
    // the members' own calendars, and the author's
    syncCalendars(organization.id, formMemberIds);
  }

  async function handleDelete(scope?: SeriesScope) {
    if (!editing) return;
    if (editing.seriesId && !scope) {
      setScopeAsk('delete');
      return;
    }
    setScopeAsk(null);
    setDeleting(true);
    const { error } = await deletePlanningEvent(editing, scope ?? 'all');
    setDeleting(false);
    if (error) {
      setFormError(error);
      return;
    }
    setShowForm(false);
    load();
    if (organization) syncCalendars(organization.id, formMemberIds);
  }

  function step(direction: 1 | -1) {
    if (view === 'range') {
      const len = daysBetween(period.start, period.end) + 1;
      setPeriod((p) => ({ start: toIso(addDays(fromIso(p.start), len * direction)), end: toIso(addDays(fromIso(p.end), len * direction)) }));
      return;
    }
    setCursor((c) => {
      if (view === 'day') return addDays(c, direction);
      if (view === 'week') return addDays(c, 7 * direction);
      return new Date(c.getFullYear(), c.getMonth() + direction, 1);
    });
  }

  // Today: the period keeps its length and starts on today's Monday.
  function goToday() {
    if (view === 'range') {
      const len = daysBetween(period.start, period.end);
      const s = startOfWeek(new Date());
      setPeriod({ start: toIso(s), end: toIso(addDays(s, len)) });
      return;
    }
    setCursor(new Date());
  }

  if (loading && assignments.length === 0 && projects.length === 0) {
    return (
      <AppScreen>
        <LoadingScreen />
      </AppScreen>
    );
  }

  if (!permissions.planning) {
    return (
      <AppScreen style={{ padding: spacing.xl }}>
        <PageHeader title={t('planning.title')} backTo="/(app)" />
        <Card style={styles.upsell}>
          <Feather name="lock" size={22} color={colors.textMuted} />
          <Text style={styles.upsellTitle}>{t('planning.accessDeniedTitle')}</Text>
          <Text style={styles.upsellText}>{t('planning.accessDeniedText')}</Text>
        </Card>
      </AppScreen>
    );
  }

  if (plan && !plan.has_planning) {
    return (
      <AppScreen style={{ padding: spacing.xl }}>
        <PageHeader title={t('planning.title')} backTo="/(app)" />
        <Card style={styles.upsell}>
          <Feather name="calendar" size={22} color={colors.accent} />
          <Text style={styles.upsellTitle}>{t('planning.upsellTitle')}</Text>
          <Text style={styles.upsellText}>{t('planning.upsellText')}</Text>
          <Text style={styles.upsellText}>{t('planning.upsellPlanHint')}</Text>
          <Button title={t('planning.seePlans')} variant="secondary" icon="arrow-right" onPress={() => router.push('/(app)/compte')} style={{ marginTop: spacing.md }} />
        </Card>
      </AppScreen>
    );
  }

  // One people × days table: the week, or one week of a free period
  // (days outside the period stay empty and greyed).
  const renderGrid = (cells: { day: Date; out: boolean }[]) => (
            <View style={[styles.gridRow, styles.gridCard]} onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
              {/* Member axis — stays put while the day grid scrolls horizontally. */}
              <View style={{ width: memberColWidth }}>
                <View style={styles.cornerCell}>
                  <Text style={styles.cornerText}>{t('planning.people')}</Text>
                </View>
                {visibleMembers.map((m) => (
                  <View key={m.id} style={styles.memberCell}>
                    <View style={[styles.memberAvatar, { backgroundColor: tint(colorForProject(m.id), '24') }]}>
                      <Text style={[styles.memberAvatarText, { color: colorForProject(m.id) }]}>{initials(m.label)}</Text>
                    </View>
                    <Text style={styles.memberName} numberOfLines={2}>
                      {m.label}
                    </Text>
                  </View>
                ))}
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View>
                  <View style={styles.dayHeaderRow}>
                    {cells.map(({ day, out }) => {
                      const isToday = toIso(day) === toIso(new Date());
                      return (
                        <Pressable
                          disabled={out}
                          key={toIso(day)}
                          onPress={() => {
                            setCursor(day);
                            setView('day');
                          }}
                          style={[styles.dayHeaderCell, { width: dayWidth }, isWeekend(day) && styles.weekendCell, out && styles.outCell]}
                        >
                          <Text style={[styles.dayHeaderLabel, isToday && styles.dayHeaderLabelToday]}>
                            {t(`planning.${DAY_LABEL_KEYS[(day.getDay() + 6) % 7]}`)}
                          </Text>
                          <View style={[styles.dayNumber, isToday && styles.dayNumberToday]}>
                            <Text style={[styles.dayHeaderDate, isToday && { color: '#fff' }]}>{day.getDate()}</Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>

                  {visibleMembers.map((m) => (
                    <View key={m.id} style={styles.gridDataRow}>
                      {cells.map(({ day, out }) => {
                        if (out) return <View key={toIso(day)} style={[styles.dayCell, { width: dayWidth }, styles.outCell]} />;
                        const cellAssignments = assignmentsForCell(day, m.id);
                        const isToday = toIso(day) === toIso(new Date());
                        const iso = toIso(day);
                        return (
                          <Pressable
                            key={iso}
                            onPress={() => openCreateForm(day, m.id)}
                            style={({ hovered }: any) => [styles.dayCell, { width: dayWidth }, isWeekend(day) && styles.weekendCell, isToday && styles.dayCellToday, hovered && styles.dayCellHover]}
                          >
                            {cellAssignments.slice(0, cellAssignments.length > 2 ? 1 : 2).map((a) => {
                              const isStart = a.starts_on === iso;
                              const isEnd = a.ends_on === iso;
                              // Every day of a multi-day job says what it is, not only the first.
                              const showLabel = true;
                              const label = a.masked ? t('planning.privateBusy') : eventLabel(a);
                              const time = isStart && a.start_time ? `${hm(a.start_time)}${a.end_time && a.ends_on === a.starts_on ? `–${hm(a.end_time)}` : ''} ` : '';
                              return (
                                <Pressable
                                  key={a.id}
                                  onPress={() => openEditForm(a)}
                                  disabled={a.masked}
                                  style={[
                                    styles.assignmentBar,
                                    { backgroundColor: a.masked ? colors.surfaceAlt : tint(projectColor(a.project_id)) },
                                    isStart ? [styles.assignmentBarStart, { borderLeftColor: a.masked ? colors.border : projectColor(a.project_id) }] : styles.assignmentBarNoStart,
                                    isEnd ? styles.assignmentBarEnd : styles.assignmentBarNoEnd,
                                  ]}
                                >
                                  {showLabel ? (
                                    <View style={styles.assignmentBarInner}>
                                      {a.is_private ? <Feather name="lock" size={9} color={a.masked ? colors.textMuted : projectColor(a.project_id)} /> : null}
                                      {a.occurrence_of || a.series_id ? <Feather name="repeat" size={9} color={projectColor(a.project_id)} /> : null}
                                      <Text style={[styles.assignmentBarText, { color: a.masked ? colors.textMuted : colors.text }]} numberOfLines={1}>
                                        {time ? <Text style={[styles.assignmentBarTime, { color: a.masked ? colors.textMuted : projectColor(a.project_id) }]}>{time}</Text> : null}
                                        {label}
                                      </Text>
                                    </View>
                                  ) : null}
                                </Pressable>
                              );
                            })}
                            {cellAssignments.length > 2 ? (
                              <Pressable onPress={() => openEditForm(cellAssignments.find((x) => !x.masked) ?? cellAssignments[1])} hitSlop={4}>
                                <Text style={styles.moreText}>+{cellAssignments.length - 1}</Text>
                              </Pressable>
                            ) : null}
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
  );

  return (
    <AppScreen style={{ padding: phone ? spacing.md : spacing.xl }}>
      <View style={styles.container}>
        <PageHeader
          title={t('planning.title')}
          subtitle={phone ? undefined : t('planning.subtitle')}
          backTo="/(app)"
          right={
            <>
              <HeaderAction title={t('planning.calendars')} icon="link" variant="secondary" onPress={() => setCalendarsOpen(true)} />
              <HeaderAction title={t('planning.assign')} onPress={() => openCreateForm()} />
            </>
          }
        />
        {calendarNotice ? (
          <Pressable onPress={() => setCalendarNotice(null)} style={[styles.calendarNotice, !calendarNotice.ok && { borderColor: colors.danger }]}>
            <Feather name={calendarNotice.ok ? 'check-circle' : 'alert-triangle'} size={16} color={calendarNotice.ok ? colors.success : colors.danger} />
            <Text style={{ flex: 1, color: colors.text, fontSize: fontSize.sm }}>{calendarNotice.ok ? t('planning.calendarConnected') : `${t('planning.calendarFailed')} ${calendarNotice.text}`}</Text>
          </Pressable>
        ) : null}
        {calendarsOpen && organization && user ? <CalendarSheet organizationId={organization.id} userId={user.id} onClose={() => setCalendarsOpen(false)} onSynced={load} /> : null}
        <RangePicker
          visible={periodOpen}
          start={period.start}
          end={period.end}
          locale={`${getAppLocale()}-CH`}
          labels={{
            title: t('planning.periodTitle'),
            hint: t('planning.periodHint'),
            pickEnd: t('planning.periodPickEnd'),
            apply: t('planning.periodApply'),
            cancel: t('common.cancel'),
            maxHint: t('planning.periodMax'),
            dayLabels: DAY_LABEL_KEYS.map((k) => t(`planning.${k}`)),
            presets: [
              { label: t('planning.period2w'), days: 14 },
              { label: t('planning.period4w'), days: 28 },
              { label: t('planning.period3m'), days: 91 },
            ],
          }}
          onClose={() => setPeriodOpen(false)}
          onApply={(start, end) => setPeriod({ start, end })}
        />

        {phone ? (
          <View style={styles.phoneToolbar}>
            <View style={styles.phoneRow}>
              <View style={[styles.segment, { flex: 1 }]}>
                {(['day', 'week', 'month', 'range'] as const).map((v) => (
                  <Pressable key={v} onPress={() => {
                  setView(v);
                  if (v === 'range') setPeriodOpen(true);
                }} style={[styles.segmentItem, { flex: 1, alignItems: 'center' }, view === v && styles.segmentItemActive]}>
                    <Text style={[styles.segmentText, view === v && styles.segmentTextActive]}>
                      {v === 'day' ? t('planning.viewDay') : v === 'week' ? t('planning.viewWeek') : v === 'month' ? t('planning.viewMonth') : t('planning.viewRange')}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable onPress={() => setShowPeople(true)} style={styles.phoneIconBtn} accessibilityLabel={t('planning.people')}>
                <Feather name="users" size={16} color={colors.text} />
                {hidden.length > 0 ? <View style={styles.phoneDot} /> : null}
              </Pressable>
            </View>
            <View style={styles.phoneRow}>
              <Pressable onPress={() => step(-1)} hitSlop={8} style={styles.weekNavButton} accessibilityLabel="‹">
                <Feather name="chevron-left" size={18} color={colors.text} />
              </Pressable>
              {view === 'range' ? (
                <Pressable onPress={() => setPeriodOpen(true)} style={[styles.periodBtn, { flex: 1 }]} accessibilityRole="button">
                  <Feather name="calendar" size={14} color={colors.primary} />
                  <Text style={styles.periodBtnText} numberOfLines={1}>
                    {formatShort(fromIso(period.start))} – {formatShort(fromIso(period.end))}
                  </Text>
                </Pressable>
              ) : (
                <Text style={styles.phoneLabel} numberOfLines={1}>
                  {view === 'day'
                    ? cursor.toLocaleDateString(`${getAppLocale()}-CH`, { weekday: 'short', day: 'numeric', month: 'short' })
                    : view === 'week'
                      ? formatWeekRange(weekStart, weekEnd)
                      : formatMonth(cursor)}
                </Text>
              )}
              <Pressable onPress={() => step(1)} hitSlop={8} style={styles.weekNavButton} accessibilityLabel="›">
                <Feather name="chevron-right" size={18} color={colors.text} />
              </Pressable>
              <Pressable onPress={goToday} style={styles.todayBtn} accessibilityRole="button">
                <Text style={styles.todayBtnText}>{t('planning.today')}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
        <View style={styles.toolbar}>
          <View style={styles.segment}>
            {(['day', 'week', 'month', 'range'] as const).map((v) => (
              <Pressable key={v} onPress={() => {
                  setView(v);
                  if (v === 'range') setPeriodOpen(true);
                }} style={[styles.segmentItem, view === v && styles.segmentItemActive]}>
                <Text style={[styles.segmentText, view === v && styles.segmentTextActive]}>
                  {v === 'day' ? t('planning.viewDay') : v === 'week' ? t('planning.viewWeek') : v === 'month' ? t('planning.viewMonth') : t('planning.viewRange')}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.weekNav}>
            <Pressable onPress={goToday} style={styles.todayBtn} accessibilityRole="button">
              <Text style={styles.todayBtnText}>{t('planning.today')}</Text>
            </Pressable>
            <Pressable onPress={() => step(-1)} hitSlop={8} style={styles.weekNavButton} accessibilityLabel="‹">
              <Feather name="chevron-left" size={18} color={colors.text} />
            </Pressable>
            <Pressable onPress={() => step(1)} hitSlop={8} style={styles.weekNavButton} accessibilityLabel="›">
              <Feather name="chevron-right" size={18} color={colors.text} />
            </Pressable>
            {view === 'range' ? (
              <Pressable onPress={() => setPeriodOpen(true)} style={styles.periodBtn} accessibilityRole="button">
                <Feather name="calendar" size={14} color={colors.primary} />
                <Text style={styles.periodBtnText}>
                  {t('planning.periodFromTo', {
                    from: fromIso(period.start).toLocaleDateString(`${getAppLocale()}-CH`, { day: 'numeric', month: 'short' }),
                    to: fromIso(period.end).toLocaleDateString(`${getAppLocale()}-CH`, { day: 'numeric', month: 'short', year: 'numeric' }),
                  })}
                </Text>
                <Text style={styles.periodBtnDays}>{t('planning.periodDays', { count: days.length })}</Text>
              </Pressable>
            ) : (
              <Text style={styles.weekLabel}>
                {view === 'day'
                  ? cursor.toLocaleDateString(`${getAppLocale()}-CH`, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
                  : view === 'week'
                    ? formatWeekRange(weekStart, weekEnd)
                    : formatMonth(cursor)}
              </Text>
            )}
          </View>
          <Pressable onPress={() => setShowPeople(true)} style={styles.peopleBtn}>
            <Feather name="users" size={14} color={colors.text} />
            <Text style={styles.peopleBtnText}>
              {t('planning.people')}
              {hidden.length > 0 ? ` · ${visibleMembers.length}/${members.length}` : ''}
            </Text>
          </Pressable>
        </View>
        )}

        {members.length === 0 ? (
          <EmptyState title={t('planning.emptyMembersTitle')} subtitle={t('planning.emptyMembersSubtitle')} />
        ) : view === 'month' ? (
          <ScrollView
            contentContainerStyle={{ paddingBottom: spacing.xxl * 3 }}
            refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
          >
            <MonthView
              month={cursor}
              events={visibleAssignments}
              dayLabels={DAY_LABEL_KEYS.map((k) => t(`planning.${k}`))}
              colorFor={(a) => projectColor(a.project_id)}
              labelFor={eventLabel}
              privateLabel={t('planning.privateBusy')}
              moreLabel={(n) => `+${n} ${t('planning.more')}`}
              onPressEvent={openEditForm}
              onPressDay={(day) => {
                setCursor(day);
                setView('day');
              }}
              onCreateOnDay={(day) => openCreateForm(day)}
            />
          </ScrollView>
        ) : phone ? (
          <ScrollView
            contentContainerStyle={{ paddingBottom: 120 }}
            refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
          >
            <AgendaList
              days={view === 'day' ? [cursor] : days}
              events={assignments}
              visibleMemberIds={visibleMembers.map((m) => m.id)}
              colorFor={(a) => projectColor(a.project_id)}
              labelFor={eventLabel}
              dayTitle={(d) => d.toLocaleDateString(`${getAppLocale()}-CH`, { weekday: 'long', day: 'numeric', month: 'long' })}
              privateLabel={t('planning.privateBusy')}
              allDayLabel={t('planning.allDayShort')}
              emptyLabel={t('planning.nothingPlanned')}
              onPressEvent={openEditForm}
              onCreateOnDay={(d) => openCreateForm(d)}
            />
          </ScrollView>
        ) : view === 'day' ? (
          <ScrollView
            contentContainerStyle={{ paddingBottom: spacing.xxl * 3 }}
            refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
          >
            <DayView
              dayIso={toIso(cursor)}
              members={visibleMembers}
              events={assignments}
              colorFor={(a) => projectColor(a.project_id)}
              labelFor={eventLabel}
              privateLabel={t('planning.privateBusy')}
              allDayLabel={t('planning.allDayShort')}
              onPressEvent={openEditForm}
              onCreateAt={(memberId, time) => openCreateForm(cursor, memberId, time)}
            />
          </ScrollView>
        ) : (
          <ScrollView
            contentContainerStyle={{ paddingBottom: spacing.xxl * 3 }}
            refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
          >
            {view === 'range'
              ? periodWeeks.map((w) => {
                  const inside = w.cells.filter((c) => !c.out);
                  const from = inside[0].day;
                  const to = inside[inside.length - 1].day;
                  const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString(`${getAppLocale()}-CH`, opts);
                  return (
                    <View key={toIso(w.start)} style={{ marginBottom: spacing.lg }}>
                      <View style={styles.weekTitleRow}>
                        <Text style={styles.weekTitle}>{t('planning.weekNumber', { n: isoWeek(w.start) })}</Text>
                        <Text style={styles.weekRange}>
                          {fmt(from, { day: 'numeric', month: from.getMonth() === to.getMonth() ? undefined : 'short' })} – {fmt(to, { day: 'numeric', month: 'short', year: 'numeric' })}
                        </Text>
                      </View>
                      {renderGrid(w.cells)}
                    </View>
                  );
                })
              : renderGrid(days.map((day) => ({ day, out: false })))}

            <View style={styles.legendRow}>
              {projects.map((p) => (
                <View key={p.id} style={[styles.legendItem, { backgroundColor: tint(projectColor(p.id), '14') }]}>
                  <View style={[styles.legendDot, { backgroundColor: projectColor(p.id) }]} />
                  <Text style={styles.legendText}>{p.name}</Text>
                </View>
              ))}
              {assignments.some((a) => !a.project_id) ? (
                <View style={[styles.legendItem, { backgroundColor: colors.surfaceAlt }]}>
                  <View style={[styles.legendDot, { backgroundColor: NO_PROJECT_COLOR }]} />
                  <Text style={styles.legendText}>{t('planning.noProject')}</Text>
                </View>
              ) : null}
            </View>
          </ScrollView>
        )}
      </View>

      <Modal visible={showPeople} animationType="fade" transparent onRequestClose={() => setShowPeople(false)}>
        <Pressable style={styles.backdrop} onPress={() => setShowPeople(false)}>
          <Pressable style={[styles.sheet, { maxWidth: 380 }]} onPress={() => {}}>
            <Text style={styles.sheetTitle}>{t('planning.peopleTitle')}</Text>
            <Text style={[styles.toggleHint, { marginTop: -spacing.md, marginBottom: spacing.md }]}>{t('planning.peopleHint')}</Text>
            <ScrollView style={{ maxHeight: 420 }}>
              {members.map((m) => {
                const on = !hidden.includes(m.id);
                return (
                  <Pressable key={m.id} onPress={() => toggleHidden(m.id)} style={styles.personRow}>
                    <View style={[styles.checkbox, on && styles.checkboxOn]}>{on ? <Feather name="check" size={12} color="#fff" /> : null}</View>
                    <View style={styles.memberAvatar}>
                      <Text style={styles.memberAvatarText}>{initials(m.label)}</Text>
                    </View>
                    <Text style={[styles.toggleText, { flex: 1 }]}>{m.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {isAdmin && organization ? (
              <View style={{ marginTop: spacing.md }}>
                <InviteInline organizationId={organization.id} organizationName={organization.name} userId={user?.id} onLeave={() => setShowPeople(false)} />
              </View>
            ) : null}
            <Button title={t('planning.done')} onPress={() => setShowPeople(false)} style={{ marginTop: spacing.md }} />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={showForm} animationType="fade" transparent onRequestClose={() => setShowForm(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <ScrollView style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{editing ? t('planning.editAssignmentTitle') : t('planning.newAssignmentTitle')}</Text>

              <Text style={styles.fieldLabel}>{t('planning.titleLabel')}</Text>
              <TextInput
                style={styles.input}
                value={formTitle}
                onChangeText={setFormTitle}
                placeholder={t('planning.titlePlaceholder')}
                placeholderTextColor={colors.textMuted}
                editable={!formReadOnly}
                autoFocus={!editing}
              />

              {showProject ? (
                <View style={{ marginBottom: spacing.md }}>
                  <ProjectPicker organizationId={organization?.id ?? ''} selectedProject={formProject} onSelect={setFormProject} />
                  {!formReadOnly ? (
                    <Pressable
                      onPress={() => {
                        setFormProject(null);
                        setShowProject(false);
                      }}
                      hitSlop={6}
                      style={styles.smallLink}
                    >
                      <Feather name="x" size={12} color={colors.textMuted} />
                      <Text style={styles.smallLinkTextMuted}>{t('planning.unlinkProject')}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : !formReadOnly ? (
                <Pressable onPress={() => setShowProject(true)} hitSlop={6} style={[styles.smallLink, { marginBottom: spacing.md }]}>
                  <Feather name="link-2" size={12} color={colors.primary} />
                  <Text style={styles.smallLinkText}>{t('planning.linkProject')}</Text>
                </Pressable>
              ) : null}

              {isAdmin ? (
                <>
                  <Text style={styles.fieldLabel}>{t('planning.forLabelMulti')}</Text>
                  <View style={styles.chips}>
                    {members.map((m) => {
                      const on = formMemberIds.includes(m.id);
                      return (
                        <Pressable
                          key={m.id}
                          disabled={formReadOnly}
                          onPress={() => setFormMemberIds((prev) => (on ? prev.filter((x) => x !== m.id) : [...prev, m.id]))}
                          style={[styles.chip, styles.chipRow, on && styles.chipActive]}
                          accessibilityRole="checkbox"
                          aria-checked={on}
                        >
                          {on ? <Feather name="check" size={12} color={colors.primary} /> : null}
                          <Text style={[styles.chipText, on && styles.chipTextActive]}>{m.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {!formReadOnly && organization ? (
                    <InviteInline organizationId={organization.id} organizationName={organization.name} userId={user?.id} onLeave={() => setShowForm(false)} />
                  ) : null}
                </>
              ) : formMemberIds.length > 1 ? (
                <>
                  <Text style={styles.fieldLabel}>{t('planning.forLabel')}</Text>
                  <Text style={[styles.toggleText, { marginBottom: spacing.md }]}>
                    {formMemberIds.map((id) => members.find((m) => m.id === id)?.label ?? t('planning.memberFallback')).join(', ')}
                  </Text>
                </>
              ) : null}

              <Pressable disabled={formReadOnly} onPress={() => setFormAllDay((v) => !v)} style={styles.toggleRow}>
                <View style={[styles.checkbox, formAllDay && styles.checkboxOn]}>{formAllDay ? <Feather name="check" size={12} color="#fff" /> : null}</View>
                <Text style={styles.toggleText}>{t('planning.allDay')}</Text>
              </Pressable>

              <View style={styles.row2}>
                <View style={styles.row2Item}>
                  <DateField label={t('planning.startLabel')} value={formStart} onChange={(v) => {
                    setFormStart(v ?? '');
                    if (v && (!formEnd || formEnd < v)) setFormEnd(v);
                  }} />
                  {!formAllDay ? (
                    <TextInput
                      style={styles.input}
                      value={formStartTime}
                      onChangeText={setFormStartTime}
                      onBlur={() => setFormStartTime((v) => parseFlexibleTime(v) ?? v)}
                      placeholder={t('planning.timePlaceholder')}
                      placeholderTextColor={colors.textMuted}
                      accessibilityLabel={t('planning.startTime')}
                      editable={!formReadOnly}
                    />
                  ) : null}
                </View>
                <View style={styles.row2Item}>
                  <DateField label={t('planning.endLabel')} value={formEnd} onChange={(v) => setFormEnd(v ?? '')} />
                  {!formAllDay ? (
                    <TextInput
                      style={styles.input}
                      value={formEndTime}
                      onChangeText={setFormEndTime}
                      onBlur={() => setFormEndTime((v) => parseFlexibleTime(v) ?? v)}
                      placeholder="16:15"
                      placeholderTextColor={colors.textMuted}
                      accessibilityLabel={t('planning.endTime')}
                      editable={!formReadOnly}
                    />
                  ) : null}
                </View>
              </View>

              {!editing?.detached ? (
                <RecurrenceFields value={formRecurrence} onChange={setFormRecurrence} startsOn={formStart || toIso(new Date())} disabled={formReadOnly} />
              ) : null}

              <Pressable disabled={formReadOnly} onPress={() => setFormPrivate((v) => !v)} style={styles.toggleRow}>
                <View style={[styles.checkbox, formPrivate && styles.checkboxOn]}>{formPrivate ? <Feather name="lock" size={11} color="#fff" /> : null}</View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.toggleText}>{t('planning.privateLabel')}</Text>
                  <Text style={styles.toggleHint}>{t('planning.privateHint')}</Text>
                </View>
              </Pressable>

              <Text style={styles.fieldLabel}>{t('planning.noteOptional')}</Text>
              <TextInput
                style={styles.noteInput}
                value={formNote}
                onChangeText={setFormNote}
                placeholder={t('planning.notePlaceholder')}
                placeholderTextColor={colors.textMuted}
                multiline
                editable={!formReadOnly}
              />

              {formReadOnly ? <Text style={styles.toggleHint}>{t('planning.readOnly')}</Text> : null}
              {formError ? <Text style={styles.error}>{formError}</Text> : null}

              {!formReadOnly ? (
                <Button
                  title={editing ? t('planning.save') : t('planning.create')}
                  icon="check"
                  onPress={() => handleSubmit()}
                  loading={saving}
                  style={{ marginTop: spacing.md }}
                />
              ) : null}
              {editing && !formReadOnly ? (
                <Button
                  title={t('planning.delete')}
                  icon="trash-2"
                  variant="danger"
                  onPress={() => handleDelete()}
                  loading={deleting}
                  style={{ marginTop: spacing.sm }}
                />
              ) : null}
              <Button
                title={t('planning.cancel')}
                variant="secondary"
                onPress={() => setShowForm(false)}
                style={{ marginTop: spacing.sm }}
              />
            </ScrollView>
          </View>
          {scopeAsk ? (
            <View style={[StyleSheet.absoluteFill, styles.backdrop]}>
              <View style={[styles.sheet, { maxWidth: 380 }]}>
                <Text style={styles.sheetTitle}>{scopeAsk === 'save' ? t('planning.scopeEditTitle') : t('planning.scopeDeleteTitle')}</Text>
                {(['one', 'following', 'all'] as const).map((scope) => (
                  <Pressable
                    key={scope}
                    onPress={() => (scopeAsk === 'save' ? handleSubmit(scope) : handleDelete(scope))}
                    style={({ hovered }: any) => [styles.scopeRow, hovered && { backgroundColor: colors.surfaceAlt }]}
                  >
                    <Feather name={scope === 'one' ? 'square' : scope === 'following' ? 'chevrons-right' : 'layers'} size={16} color={scopeAsk === 'delete' ? colors.danger : colors.primary} />
                    <Text style={styles.toggleText}>{t(scope === 'one' ? 'planning.scopeOne' : scope === 'following' ? 'planning.scopeFollowing' : 'planning.scopeAll')}</Text>
                  </Pressable>
                ))}
                <Button title={t('planning.cancel')} variant="secondary" onPress={() => setScopeAsk(null)} style={{ marginTop: spacing.md }} />
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  outCell: { backgroundColor: colors.surfaceAlt, opacity: 0.45 },
  weekTitleRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginBottom: spacing.xs, paddingHorizontal: 2 },
  weekTitle: { fontSize: 13, fontWeight: '700', color: colors.text },
  weekRange: { fontSize: 12, color: colors.textMuted },
  calendarNotice: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderColor: colors.success, borderRadius: radius.md, backgroundColor: colors.surface, marginBottom: spacing.md },
  container: {
    flex: 1,
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
  },
  upsell: {
    alignItems: 'flex-start',
    gap: spacing.xs,
    marginTop: spacing.lg,
  },
  upsellTitle: {
    fontSize: fontSize.lg,
    fontWeight: '800',
    color: colors.text,
    marginTop: spacing.sm,
  },
  upsellText: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    lineHeight: 20,
  },
  pageSubtitle: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginBottom: spacing.lg,
  },
  phoneToolbar: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  phoneLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: fontSize.sm,
    fontWeight: '700',
    color: colors.text,
  },
  phoneIconBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  phoneDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  segment: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceAlt,
  },
  segmentItem: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  segmentItemActive: {
    backgroundColor: colors.surface,
    ...(Platform.OS === 'web' ? ({ boxShadow: '0 1px 2px rgba(0,0,0,0.08)' } as any) : {}),
  },
  segmentText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.textMuted,
  },
  segmentTextActive: {
    color: colors.text,
  },
  weekNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  peopleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  peopleBtnText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 8,
  },
  todayBtn: {
    paddingHorizontal: spacing.md,
    height: 32,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  todayBtnText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  scopeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 12,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  weekNavButton: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
  },
  periodBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  periodBtnText: { fontSize: fontSize.md, fontWeight: '700', color: colors.text, flexShrink: 1 },
  periodBtnDays: { fontSize: fontSize.sm, color: colors.textMuted },
  dayHeaderMonth: { fontSize: 10, color: colors.primary, fontWeight: '600', textTransform: 'uppercase' },
  weekLabel: {
    minWidth: 120,
    textAlign: 'left',
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  gridCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  cornerCell: {
    height: 64,
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingBottom: 10,
  },
  cornerText: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.textMuted,
  },
  memberCell: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  memberAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  memberAvatarText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
  memberName: {
    flex: 1,
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
    lineHeight: 17,
    // Member names fall back to the raw email when no display name is set,
    // and an email has no spaces to wrap at — without this, RN-web's default
    // CSS lets it run straight past the fixed-width member column.
    ...(Platform.OS === 'web' ? ({ overflowWrap: 'anywhere', wordBreak: 'break-word' } as any) : {}),
  },
  dayHeaderRow: {
    flexDirection: 'row',
    height: 64,
  },
  dayHeaderCell: {
    width: DAY_COL_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
  },
  dayHeaderLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.2,
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  dayNumber: {
    minWidth: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  dayNumberToday: {
    backgroundColor: colors.primary,
  },
  dayHeaderDate: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.4,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  dayHeaderLabelToday: {
    color: colors.primary,
  },
  gridDataRow: {
    flexDirection: 'row',
  },
  dayCell: {
    width: DAY_COL_WIDTH,
    height: ROW_HEIGHT,
    paddingVertical: 6,
    paddingHorizontal: 4,
    gap: 3,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderColor: colors.border,
  },
  weekendCell: {
    backgroundColor: '#FAF9F5',
  },
  dayCellToday: {
    backgroundColor: tint(colors.primary, '0D'),
  },
  dayCellHover: {
    backgroundColor: colors.surfaceAlt,
  },
  assignmentBar: {
    height: 22,
    justifyContent: 'center',
    paddingHorizontal: 6,
    marginHorizontal: -4,
  },
  assignmentBarStart: {
    borderTopLeftRadius: 5,
    borderBottomLeftRadius: 5,
    borderLeftWidth: 3,
    marginLeft: 2,
  },
  assignmentBarNoStart: {
    marginLeft: -1,
  },
  assignmentBarEnd: {
    borderTopRightRadius: 5,
    borderBottomRightRadius: 5,
    marginRight: 2,
  },
  assignmentBarNoEnd: {
    marginRight: -1,
  },
  assignmentBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  assignmentBarText: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '500',
    color: colors.text,
  },
  assignmentBarTime: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  moreText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textMuted,
    paddingLeft: 4,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: fontSize.xs,
    fontWeight: '500',
    color: colors.text,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 20, 18, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '88%',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xl,
  },
  sheetTitle: {
    fontSize: fontSize.xl,
    fontWeight: '800',
    color: colors.text,
    marginBottom: spacing.lg,
  },
  fieldLabel: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
    marginBottom: spacing.sm,
    fontWeight: '500',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: fontSize.sm,
    color: colors.text,
  },
  chipTextActive: {
    color: colors.primary,
    fontWeight: '600',
  },
  row2: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  row2Item: {
    flex: 1,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: fontSize.md,
    color: colors.text,
    backgroundColor: colors.surface,
    marginBottom: spacing.md,
  },
  smallLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: -spacing.xs,
  },
  smallLinkText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.primary,
  },
  smallLinkTextMuted: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  toggleText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
  },
  toggleHint: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    marginTop: 2,
    lineHeight: 16,
  },
  noteInput: {
    minHeight: 60,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: fontSize.sm,
    color: colors.text,
    backgroundColor: colors.surface,
    textAlignVertical: 'top',
    marginBottom: spacing.md,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    marginTop: spacing.sm,
  },
});
