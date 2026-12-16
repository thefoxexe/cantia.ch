import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Btn, Chip, Sheet, kit } from '../admin/ledger/kit';
import { fill, type ScheduleCopy } from '../../lib/schedule/copy';
import { proposeSchedule, proposeScheduleEdit } from '../../lib/schedule/api';
import { currentForAi, editIsEmpty, planEdit, type EditPlan } from '../../lib/schedule/aiEdit';
import type { ScheduleItem, ScheduleLink } from '../../lib/schedule/calc';
import { builtInTemplates, templatesForAi } from '../../lib/schedule/tradeTemplates';
import { useAuth } from '../../lib/auth-context';
import { aiPlanToTemplate, type AiPlan } from '../../lib/schedule/ai';
import { templateStats, type TemplateData } from '../../lib/schedule/templates';
import { getAppLocale } from '../../lib/translations';
import { useDictation } from '../../lib/useDictation';
import { colors, fontSize, radius, spacing } from '../../lib/theme';
import { tradeColor } from './GanttView';

// "Proposer avec l'IA": the user describes the chantier, Claude proposes
// phases, tasks and milestones (supabase/functions/generate-schedule), the
// proposal is shown in full and nothing is written until "Utiliser ce
// planning" — then onApply inserts it like a template.
export function AiPlanSheet({
  c,
  organizationId,
  canton,
  start,
  appendHint,
  existing,
  onClose,
  onApply,
  onApplyEdit,
}: {
  c: ScheduleCopy;
  organizationId: string;
  canton: string | null;
  start: string | null;
  appendHint?: boolean;
  // The planning already exists: by default the AI modifies it (changes
  // only) instead of proposing a new part.
  existing?: { items: ScheduleItem[]; links: ScheduleLink[]; workdays: number[]; today: string };
  onClose: () => void;
  onApply: (data: TemplateData) => Promise<string | null>;
  onApplyEdit?: (plan: EditPlan) => Promise<string | null>;
}) {
  const { organization } = useAuth();
  const canEdit = !!existing?.items.length && !!onApplyEdit;
  const [mode, setMode] = useState<'edit' | 'add'>(canEdit ? 'edit' : 'add');
  const editMode = canEdit && mode === 'edit';
  const [editPlan, setEditPlan] = useState<EditPlan | null>(null);
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ plan: AiPlan; data: TemplateData } | null>(null);

  // Dictation (same as the rapports: recording, then server transcription):
  // the transcript is added after what is already written, and can be
  // corrected before asking for the planning.
  const baseRef = useRef('');
  const dictation = useDictation((transcript) => {
    const base = baseRef.current;
    setRequest(base + (base && transcript ? ' ' : '') + transcript);
  });
  const toggleDictation = async () => {
    if (dictation.listening) {
      await dictation.stop();
      return;
    }
    setError(null);
    baseRef.current = request.trim();
    const lang = getAppLocale();
    const started = await dictation.start(lang === 'de' ? 'de-CH' : lang === 'it' ? 'it-CH' : 'fr-CH');
    if (!started) setError(c.aiMicDenied);
  };
  const recording = dictation.listening || dictation.transcribing;

  const generate = async () => {
    if (!request.trim() || busy) return;
    setBusy(true);
    setError(null);
    if (editMode && existing) {
      setEditPlan(null);
      const { lines, refToId } = currentForAi(existing.items, existing.links);
      const { edit, error: e } = await proposeScheduleEdit(organizationId, request.trim(), lines, { locale: getAppLocale(), canton, today: existing.today });
      setBusy(false);
      if (e || !edit) {
        setError(e && /non-2xx|Failed to send|fetch/i.test(e) ? c.aiUnavailable : e ?? c.aiEditNothing);
        return;
      }
      const p = planEdit(existing.items, existing.links, edit, refToId, existing.today, existing.workdays);
      setEditPlan(p);
      if (editIsEmpty(p)) setError(p.summary || c.aiEditNothing);
      return;
    }
    // The company's own trade templates: the AI stays within its trades and follows them.
    const tradeTemplates = templatesForAi(builtInTemplates(organization?.trade_specialties, getAppLocale()));
    setProgress(null);
    const { plan, error: e } = await proposeSchedule(organizationId, request.trim(), {
      locale: getAppLocale(),
      canton,
      start,
      tradeTemplates,
      onProgress: (done, total) => setProgress({ done, total }),
    });
    setBusy(false);
    setProgress(null);
    if (e || !plan) {
      // supabase-js's own wording when the function isn't reachable (not
      // deployed yet, network): no JSON error from our function to show.
      setError(e && /non-2xx|Failed to send|fetch/i.test(e) ? c.aiUnavailable : e ?? c.aiEmpty);
      return;
    }
    const data = aiPlanToTemplate(plan, getAppLocale());
    setResult({ plan, data });
    if (!data.items.length) setError(plan.summary || c.aiEmpty);
  };

  const st = result?.data.items.length ? templateStats(result.data) : null;
  const depthOf = (key: string): number => {
    let d = 0;
    let cur = result?.data.items.find((i) => i.key === key);
    while (cur?.parent && d < 5) {
      d += 1;
      const parent: string = cur.parent;
      cur = result?.data.items.find((i) => i.key === parent);
    }
    return d;
  };

  return (
    <Sheet
      title={editMode ? c.aiEditTitle : c.aiTitle}
      onClose={onClose}
      footer={
        <>
          <Btn label={c.cancel} onPress={onClose} grow />
          {editMode ? (
            editPlan && !editIsEmpty(editPlan) ? (
              <Btn
                label={applying ? '…' : c.aiEditApply}
                icon="check"
                variant="primary"
                grow
                disabled={applying || busy}
                onPress={async () => {
                  setApplying(true);
                  const e = await onApplyEdit!(editPlan);
                  setApplying(false);
                  if (e) setError(e);
                }}
              />
            ) : (
              <Btn label={busy ? '…' : c.aiEditGenerate} icon="zap" variant="primary" grow disabled={busy || recording || !request.trim()} onPress={generate} />
            )
          ) : result?.data.items.length ? (
            <Btn
              label={applying ? '…' : c.aiApply}
              icon="check"
              variant="primary"
              grow
              disabled={applying || busy}
              onPress={async () => {
                setApplying(true);
                const e = await onApply(result.data);
                setApplying(false);
                if (e) setError(e);
              }}
            />
          ) : (
            <Btn label={busy ? '…' : c.aiGenerate} icon="zap" variant="primary" grow disabled={busy || recording || !request.trim()} onPress={generate} />
          )}
        </>
      }
    >
      {canEdit ? (
        <View style={kit.row}>
          <Chip label={c.aiModeEdit} active={mode === 'edit'} onPress={() => { setMode('edit'); setError(null); }} />
          <Chip label={c.aiModeAdd} active={mode === 'add'} onPress={() => { setMode('add'); setError(null); }} />
        </View>
      ) : null}
      <Text style={kit.hint}>{editMode ? c.aiEditHint : c.aiHint}</Text>
      <TextInput
        value={request}
        onChangeText={(v) => {
          setRequest(v);
          if (editPlan) setEditPlan(null);
        }}
        placeholder={editMode ? c.aiEditPlaceholder : c.aiPlaceholder}
        placeholderTextColor={colors.textMuted}
        multiline
        editable={!busy && !recording}
        style={[kit.input, styles.request]}
      />
      {dictation.supported ? (
        <Pressable
          onPress={toggleDictation}
          disabled={busy || dictation.transcribing}
          style={[styles.dictate, recording && styles.dictateOn]}
          accessibilityRole="button"
        >
          {dictation.transcribing ? <ActivityIndicator size="small" color="#fff" /> : <Feather name="mic" size={15} color={dictation.listening ? '#fff' : colors.primary} />}
          <Text style={[styles.dictateText, recording && { color: '#fff' }]}>
            {dictation.transcribing ? c.aiTranscribing : dictation.listening ? c.aiListening : c.aiDictate}
          </Text>
        </Pressable>
      ) : null}
      <View style={kit.row}>
        {(editMode ? c.aiEditExamples : c.aiExamples).map((ex) => (
          <Chip
            key={ex}
            small
            label={ex}
            active={request === ex}
            onPress={() => {
              setRequest(ex);
              setEditPlan(null);
            }}
          />
        ))}
      </View>

      {busy ? (
        <View style={styles.busy}>
          <ActivityIndicator color={colors.primary} />
          <Text style={kit.hint}>{editMode ? c.aiEditBusy : progress ? fill(c.aiLotsBusy, { done: String(progress.done), total: String(progress.total) }) : c.aiOutlineBusy}</Text>
        </View>
      ) : null}

      {editMode && editPlan && !editIsEmpty(editPlan) ? <EditPreview c={c} plan={editPlan} /> : null}
      {editMode && editPlan && !editIsEmpty(editPlan) ? (
        <Btn label={c.aiAgain} icon="refresh-cw" variant="ghost" disabled={busy || applying} onPress={generate} />
      ) : null}

      {!editMode && result && st ? (
        <>
          <View style={{ gap: 4 }}>
            <Text style={[kit.body, { fontWeight: '800' }]}>{result.plan.title}</Text>
            {result.plan.summary ? <Text style={kit.body}>{result.plan.summary}</Text> : null}
            <Text style={kit.hint}>{fill(c.templateStats, { p: st.phases, t: st.tasks + st.milestones, d: st.days })}</Text>
          </View>
          <ScrollView style={styles.preview} nestedScrollEnabled>
            {result.data.items.map((it) => (
              <View key={it.key} style={[styles.line, it.kind === 'phase' && styles.phaseLine, { paddingLeft: spacing.md + depthOf(it.key) * spacing.lg }]}>
                {it.kind === 'milestone' ? <Text style={styles.diamond}>◆</Text> : it.trade ? <View style={[styles.dot, { backgroundColor: tradeColor(it.trade) }]} /> : null}
                <Text style={[styles.name, it.kind === 'phase' && { fontWeight: '800' }]} numberOfLines={1}>
                  {it.name}
                </Text>
                {it.trade && it.kind !== 'phase' ? <Text style={styles.trade} numberOfLines={1}>{it.trade}</Text> : null}
                {it.kind === 'task' && it.duration ? <Text style={styles.dur}>{`${it.duration} ${c.days}`}</Text> : null}
              </View>
            ))}
          </ScrollView>
          {result.plan.assumptions?.length ? (
            <View style={{ gap: 4 }}>
              <Text style={kit.eyebrow}>{c.aiAssumptions}</Text>
              {result.plan.assumptions.map((a, i) => (
                <View key={i} style={styles.assumption}>
                  <Feather name="alert-circle" size={13} color={colors.textMuted} style={{ marginTop: 2 }} />
                  <Text style={[kit.hint, { flex: 1 }]}>{a}</Text>
                </View>
              ))}
            </View>
          ) : null}
          <Text style={kit.hint}>{c.aiDisclaimer}</Text>
          {appendHint ? <Text style={kit.hint}>{c.aiAppendHint}</Text> : null}
          <Btn label={c.aiAgain} icon="refresh-cw" variant="ghost" disabled={busy || applying} onPress={generate} />
        </>
      ) : null}

      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
    </Sheet>
  );
}

const dm = (d: string | null) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}` : '—');
const span = (a: { start: string | null; end: string | null }) => (a.start && a.end && a.start !== a.end ? `${dm(a.start)} → ${dm(a.end)}` : dm(a.start));

// What the change does, line by line, before anything is written.
function EditPreview({ c, plan }: { c: ScheduleCopy; plan: EditPlan }) {
  const direct = plan.changes.filter((x) => !x.auto);
  const pushed = plan.changes.filter((x) => x.auto);
  const row = (key: string, label: string, detail: string, tone: string) => (
    <View key={key} style={styles.line}>
      <View style={[styles.dot, { backgroundColor: tone }]} />
      <Text style={styles.name} numberOfLines={2}>
        {label}
      </Text>
      <Text style={styles.trade} numberOfLines={2}>
        {detail}
      </Text>
    </View>
  );
  const diff = (x: EditPlan['changes'][number]) => {
    const parts: string[] = [];
    if (x.before.start !== x.after.start || x.before.end !== x.after.end) parts.push(`${span(x.before)} → ${span(x.after)}`);
    if (x.before.workdays !== x.after.workdays && x.after.workdays != null) parts.push(`${x.before.workdays ?? '—'} → ${x.after.workdays} ${c.days}`);
    if (x.before.trade !== x.after.trade && x.after.trade) parts.push(x.after.trade);
    return parts.join(' · ');
  };
  return (
    <View style={{ gap: spacing.sm }}>
      {plan.summary ? <Text style={kit.body}>{plan.summary}</Text> : null}
      <ScrollView style={styles.preview} nestedScrollEnabled>
        {direct.map((x) => row(`c${x.id}`, `${c.aiEditChanged} · ${x.before.name !== x.after.name ? `${x.before.name} → ${x.after.name}` : x.name}`, diff(x), colors.primary))}
        {plan.adds.map((a) => row(`a${a.key}`, `${c.aiEditAdded} · ${a.name}`, a.kind === 'phase' ? '' : `${span(a)}${a.kind === 'task' && a.workdays ? ` · ${a.workdays} ${c.days}` : ''}`, colors.success))}
        {plan.deletes.map((d) => row(`d${d.id}`, `${c.aiEditDeleted} · ${d.name}`, '', colors.danger))}
        {pushed.map((x) => row(`p${x.id}`, `${c.aiEditPushed} · ${x.name}`, diff(x), colors.textMuted))}
      </ScrollView>
      {plan.linksAdd.length || plan.linksRemove.length ? <Text style={kit.hint}>{fill(c.aiEditLinks, { a: plan.linksAdd.length, r: plan.linksRemove.length })}</Text> : null}
      {plan.conflicts.length ? (
        <Text style={[kit.hint, { color: colors.danger }]}>
          {c.aiEditConflicts} {plan.conflicts.map((x) => `${x.name} (${dm(x.needsStart)})`).join(', ')}
        </Text>
      ) : null}
      <Text style={kit.hint}>{c.aiDisclaimer}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  request: { minHeight: 84, textAlignVertical: 'top' },
  dictate: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.surface },
  dictateOn: { backgroundColor: colors.primary },
  dictateText: { fontSize: fontSize.sm, fontWeight: '700', color: colors.primary },
  busy: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  preview: { maxHeight: 300, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: spacing.md, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  phaseLine: { backgroundColor: '#F4F1EC' },
  name: { flex: 1, fontSize: fontSize.sm, color: colors.text },
  trade: { fontSize: fontSize.xs, color: colors.textMuted, maxWidth: 130 },
  dur: { fontSize: fontSize.xs, color: colors.text, fontVariant: ['tabular-nums'], minWidth: 40, textAlign: 'right' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  diamond: { fontSize: 10, color: colors.text },
  assumption: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
});
