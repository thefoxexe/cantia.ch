import { useCallback, useMemo, useState } from 'react';
import { Alert, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../lib/auth-context';
import { supabase } from '../lib/supabase';
import { getSignedUrls } from '../lib/api/storage';
import { listSubcontractors } from '../lib/api/subcontractors';
import {
  createDefect,
  deleteDefect,
  isOverdue,
  listDefects,
  updateDefect,
  uploadDefectPhoto,
  type Defect,
  type DefectStatus,
} from '../lib/api/defects';
import { confirm } from '../lib/confirm';
import { Button, Card, ChipRow, EmptyState, Field } from './ui';
import { DateField } from './DateField';
import { getAppLocale, useTranslation } from '../lib/translations';
import { colors, fontSize, radius, spacing } from '../lib/theme';
import type { Subcontractor } from '../lib/types';

type Filter = 'todo' | DefectStatus | 'all';

interface Person {
  user_id: string;
  full_name: string | null;
}

// A photo in the form: either already stored (path) or just taken (uri).
interface DraftPhoto {
  key: string;
  path?: string;
  uri?: string;
  mimeType?: string | null;
}

interface Draft {
  id: string | null;
  title: string;
  location: string;
  description: string;
  dueDate: string | null;
  assignee: { kind: 'member' | 'sub'; id: string } | null;
  status: DefectStatus;
  photos: DraftPhoto[];
}

const emptyDraft = (): Draft => ({ id: null, title: '', location: '', description: '', dueDate: null, assignee: null, status: 'open', photos: [] });

const STATUS_STYLE: Record<DefectStatus, { bg: string; fg: string; icon: keyof typeof Feather.glyphMap }> = {
  open: { bg: colors.dangerSoft, fg: colors.danger, icon: 'alert-circle' },
  fixed: { bg: colors.warningSoft, fg: colors.warning, icon: 'tool' },
  closed: { bg: colors.successSoft, fg: colors.success, icon: 'check-circle' },
};

function displayDate(iso: string | null | undefined): string {
  if (!iso) return '';
  return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(`${getAppLocale()}-CH`);
}

// Défauts d'un chantier: relevés sur place avec photo, attribués à
// quelqu'un de l'équipe ou à un sous-traitant, avec un délai, et suivis
// « à corriger » -> « corrigé » -> « vérifié ».
export function ProjectDefects({ projectId, organizationId }: { projectId: string; organizationId: string }) {
  const { t } = useTranslation();
  const { user, role, levels } = useAuth();
  const canManage = role === 'owner' || role === 'admin' || levels.projects === 'manage';

  const [defects, setDefects] = useState<Defect[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [subs, setSubs] = useState<Subcontractor[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('todo');

  const [draft, setDraft] = useState<Draft | null>(null);
  const [assigneeOpen, setAssigneeOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [d, m, s] = await Promise.all([
      listDefects(projectId),
      supabase.from('organization_members').select('user_id, full_name').eq('organization_id', organizationId),
      listSubcontractors(organizationId),
    ]);
    setDefects(d);
    setPeople(((m.data as Person[] | null) ?? []).filter((p) => !!p.user_id));
    setSubs(s);
    setLoading(false);
    const paths = Array.from(new Set(d.flatMap((x) => x.photo_paths)));
    if (paths.length) getSignedUrls(paths).then(setThumbs);
  }, [projectId, organizationId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const counts = useMemo(() => {
    const c = { todo: 0, open: 0, fixed: 0, closed: 0, all: defects.length };
    for (const d of defects) {
      c[d.status] += 1;
      if (d.status !== 'closed') c.todo += 1;
    }
    return c;
  }, [defects]);

  const visible = useMemo(() => {
    const list = defects.filter((d) => (filter === 'all' ? true : filter === 'todo' ? d.status !== 'closed' : d.status === filter));
    // Overdue first, then nearest due date, then newest.
    return list.sort((a, b) => {
      const oa = isOverdue(a) ? 0 : 1;
      const ob = isOverdue(b) ? 0 : 1;
      if (oa !== ob) return oa - ob;
      if (a.due_date && b.due_date && a.due_date !== b.due_date) return a.due_date < b.due_date ? -1 : 1;
      if (!!a.due_date !== !!b.due_date) return a.due_date ? -1 : 1;
      return b.number - a.number;
    });
  }, [defects, filter]);

  function assigneeLabel(d: { assignee_user_id: string | null; subcontractor_id: string | null }): string | null {
    if (d.assignee_user_id) return people.find((p) => p.user_id === d.assignee_user_id)?.full_name || t('defects.memberNoName');
    if (d.subcontractor_id) return subs.find((s) => s.id === d.subcontractor_id)?.company_name ?? null;
    return null;
  }

  function openNew() {
    setError(null);
    setDraft(emptyDraft());
  }

  function openEdit(d: Defect) {
    setError(null);
    setDraft({
      id: d.id,
      title: d.title,
      location: d.location ?? '',
      description: d.description ?? '',
      dueDate: d.due_date,
      assignee: d.assignee_user_id ? { kind: 'member', id: d.assignee_user_id } : d.subcontractor_id ? { kind: 'sub', id: d.subcontractor_id } : null,
      status: d.status,
      photos: d.photo_paths.map((p) => ({ key: p, path: p })),
    });
  }

  async function addPhoto(source: 'camera' | 'library') {
    const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t('defects.photoPermissionTitle'), t('defects.photoPermission'));
      return;
    }
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.7, allowsMultipleSelection: true });
    if (result.canceled || !result.assets?.length) return;
    const added = result.assets.map((a) => ({ key: `${Date.now()}-${Math.random()}`, uri: a.uri, mimeType: a.mimeType ?? null }));
    setDraft((prev) => (prev ? { ...prev, photos: [...prev.photos, ...added].slice(0, 12) } : prev));
  }

  async function save() {
    if (!draft || !user) return;
    if (!draft.title.trim()) {
      setError(t('defects.titleRequired'));
      return;
    }
    setSaving(true);
    setError(null);
    const paths: string[] = [];
    for (const p of draft.photos) {
      if (p.path) {
        paths.push(p.path);
        continue;
      }
      const { path, error: upErr } = await uploadDefectPhoto(organizationId, projectId, { uri: p.uri!, mimeType: p.mimeType });
      if (upErr || !path) {
        setSaving(false);
        setError(t('defects.photoUploadError'));
        return;
      }
      paths.push(path);
    }
    const input = {
      title: draft.title,
      location: draft.location,
      description: draft.description,
      due_date: draft.dueDate,
      assignee_user_id: draft.assignee?.kind === 'member' ? draft.assignee.id : null,
      subcontractor_id: draft.assignee?.kind === 'sub' ? draft.assignee.id : null,
      photo_paths: paths,
    };
    const res = draft.id ? await updateDefect(draft.id, { ...input, status: draft.status }) : await createDefect(projectId, input);
    setSaving(false);
    if (res.error) {
      setError(t('defects.saveError'));
      return;
    }
    setDraft(null);
    load();
  }

  async function setStatus(d: Defect, status: DefectStatus) {
    setDefects((prev) => prev.map((x) => (x.id === d.id ? { ...x, status } : x)));
    const { error: err } = await updateDefect(d.id, { status });
    if (err) load();
  }

  async function remove() {
    if (!draft?.id) return;
    const d = defects.find((x) => x.id === draft.id);
    if (!d) return;
    const ok = await confirm(t('defects.deleteConfirmTitle'), `#${d.number} ${d.title}`);
    if (!ok) return;
    const { error: err } = await deleteDefect(d);
    if (err) {
      setError(t('defects.deleteError'));
      return;
    }
    setDraft(null);
    load();
  }

  const editing = draft?.id ? defects.find((x) => x.id === draft.id) : null;
  const canDelete = !!editing && (canManage || editing.created_by === user?.id);

  const FILTERS: Filter[] = ['todo', 'open', 'fixed', 'closed', 'all'];

  return (
    <View>
      <Button title={t('defects.add')} icon="plus" onPress={openNew} style={{ marginBottom: spacing.lg }} />

      {defects.length === 0 && !loading ? (
        <EmptyState title={t('defects.emptyTitle')} subtitle={t('defects.emptySubtitle')} />
      ) : (
        <>
          <ChipRow style={{ marginBottom: spacing.md }}>
            {FILTERS.map((f) => (
              <Pressable key={f} style={[styles.chip, filter === f && styles.chipActive]} onPress={() => setFilter(f)}>
                <Text style={[styles.chipText, filter === f && styles.chipTextActive]}>
                  {t(`defects.filter.${f}`)} · {counts[f]}
                </Text>
              </Pressable>
            ))}
          </ChipRow>

          {visible.length === 0 ? (
            <Text style={styles.emptyHint}>{t('defects.noneHere')}</Text>
          ) : (
            <View style={{ gap: spacing.md }}>
              {visible.map((d) => {
                const st = STATUS_STYLE[d.status];
                const overdue = isOverdue(d);
                const who = assigneeLabel(d);
                const thumb = d.photo_paths[0] ? thumbs[d.photo_paths[0]] : undefined;
                return (
                  <Pressable key={d.id} onPress={() => openEdit(d)}>
                    <Card style={styles.card}>
                      <View style={styles.row}>
                        {thumb ? (
                          <Image source={{ uri: thumb }} style={styles.thumb} />
                        ) : (
                          <View style={[styles.thumb, styles.thumbEmpty, { backgroundColor: st.bg }]}>
                            <Feather name={st.icon} size={18} color={st.fg} />
                          </View>
                        )}
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={styles.title} numberOfLines={2}>
                            <Text style={styles.number}>#{d.number} </Text>
                            {d.title}
                          </Text>
                          {d.location ? (
                            <View style={styles.metaRow}>
                              <Feather name="map-pin" size={12} color={colors.textMuted} />
                              <Text style={styles.meta} numberOfLines={1}>{d.location}</Text>
                            </View>
                          ) : null}
                          <View style={styles.metaWrap}>
                            {who ? (
                              <View style={styles.metaRow}>
                                <Feather name="user" size={12} color={colors.textMuted} />
                                <Text style={styles.meta}>{who}</Text>
                              </View>
                            ) : (
                              <Text style={styles.metaMuted}>{t('defects.nobody')}</Text>
                            )}
                            {d.due_date ? (
                              <View style={styles.metaRow}>
                                <Feather name="clock" size={12} color={overdue ? colors.danger : colors.textMuted} />
                                <Text style={[styles.meta, overdue && styles.overdue]}>
                                  {overdue ? t('defects.overdueOn', { date: displayDate(d.due_date) }) : t('defects.dueOn', { date: displayDate(d.due_date) })}
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        </View>
                        <View style={[styles.badge, { backgroundColor: st.bg }]}>
                          <Feather name={st.icon} size={12} color={st.fg} />
                          <Text style={[styles.badgeText, { color: st.fg }]}>{t(`defects.status.${d.status}`)}</Text>
                        </View>
                      </View>
                      {d.status !== 'closed' ? (
                        <View style={styles.quickRow}>
                          {d.status === 'open' ? (
                            <Pressable style={styles.quick} onPress={() => setStatus(d, 'fixed')} hitSlop={6}>
                              <Feather name="tool" size={13} color={colors.primary} />
                              <Text style={styles.quickText}>{t('defects.markFixed')}</Text>
                            </Pressable>
                          ) : (
                            <>
                              <Pressable style={styles.quick} onPress={() => setStatus(d, 'closed')} hitSlop={6}>
                                <Feather name="check" size={13} color={colors.success} />
                                <Text style={[styles.quickText, { color: colors.success }]}>{t('defects.markClosed')}</Text>
                              </Pressable>
                              <Pressable style={styles.quick} onPress={() => setStatus(d, 'open')} hitSlop={6}>
                                <Feather name="rotate-ccw" size={13} color={colors.textMuted} />
                                <Text style={[styles.quickText, { color: colors.textMuted }]}>{t('defects.reopen')}</Text>
                              </Pressable>
                            </>
                          )}
                        </View>
                      ) : null}
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      )}

      <Modal visible={!!draft} animationType="slide" transparent onRequestClose={() => setDraft(null)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{editing ? `#${editing.number} ${t('defects.editTitle')}` : t('defects.newTitle')}</Text>
              <Pressable onPress={() => setDraft(null)} hitSlop={10}>
                <Feather name="x" size={22} color={colors.text} />
              </Pressable>
            </View>
            {draft ? (
              <ScrollView style={{ maxHeight: 520 }} keyboardShouldPersistTaps="handled">
                <View style={styles.photoRow}>
                  {draft.photos.map((p) => (
                    <View key={p.key}>
                      <Image source={{ uri: p.uri ?? (p.path ? thumbs[p.path] : undefined) }} style={styles.photo} />
                      <Pressable
                        style={styles.photoRemove}
                        hitSlop={6}
                        onPress={() => setDraft({ ...draft, photos: draft.photos.filter((x) => x.key !== p.key) })}
                      >
                        <Feather name="x" size={12} color="#fff" />
                      </Pressable>
                    </View>
                  ))}
                  {draft.photos.length < 12 ? (
                    <>
                      {Platform.OS !== 'web' ? (
                        <Pressable style={[styles.photo, styles.photoAdd]} onPress={() => addPhoto('camera')}>
                          <Feather name="camera" size={18} color={colors.primary} />
                          <Text style={styles.photoAddText}>{t('defects.takePhoto')}</Text>
                        </Pressable>
                      ) : null}
                      <Pressable style={[styles.photo, styles.photoAdd]} onPress={() => addPhoto('library')}>
                        <Feather name="image" size={18} color={colors.primary} />
                        <Text style={styles.photoAddText}>{t('defects.pickPhoto')}</Text>
                      </Pressable>
                    </>
                  ) : null}
                </View>

                <Field label={t('defects.titleLabel')} value={draft.title} onChangeText={(v) => setDraft({ ...draft, title: v })} placeholder={t('defects.titlePlaceholder')} maxLength={200} />
                <Field label={t('defects.locationLabel')} value={draft.location} onChangeText={(v) => setDraft({ ...draft, location: v })} placeholder={t('defects.locationPlaceholder')} maxLength={200} />
                <Field
                  label={t('defects.descriptionLabel')}
                  value={draft.description}
                  onChangeText={(v) => setDraft({ ...draft, description: v })}
                  multiline
                  style={{ minHeight: 72, textAlignVertical: 'top' }}
                  maxLength={4000}
                />

                <Text style={styles.label}>{t('defects.assigneeLabel')}</Text>
                <Pressable style={styles.select} onPress={() => setAssigneeOpen((o) => !o)}>
                  <Feather name="user" size={14} color={colors.textMuted} />
                  <Text style={[styles.selectText, !draft.assignee && { color: colors.textMuted }]} numberOfLines={1}>
                    {draft.assignee
                      ? assigneeLabel({
                          assignee_user_id: draft.assignee.kind === 'member' ? draft.assignee.id : null,
                          subcontractor_id: draft.assignee.kind === 'sub' ? draft.assignee.id : null,
                        })
                      : t('defects.nobody')}
                  </Text>
                  <Feather name={assigneeOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
                </Pressable>
                {assigneeOpen ? (
                  <View style={styles.options}>
                    <Pressable style={styles.option} onPress={() => { setDraft({ ...draft, assignee: null }); setAssigneeOpen(false); }}>
                      <Text style={styles.optionMuted}>{t('defects.nobody')}</Text>
                    </Pressable>
                    {people.length ? <Text style={styles.optionGroup}>{t('defects.team')}</Text> : null}
                    {people.map((p) => (
                      <Pressable key={p.user_id} style={styles.option} onPress={() => { setDraft({ ...draft, assignee: { kind: 'member', id: p.user_id } }); setAssigneeOpen(false); }}>
                        <Text style={styles.optionText}>{p.full_name || t('defects.memberNoName')}</Text>
                      </Pressable>
                    ))}
                    {subs.length ? <Text style={styles.optionGroup}>{t('defects.subcontractors')}</Text> : null}
                    {subs.map((s) => (
                      <Pressable key={s.id} style={styles.option} onPress={() => { setDraft({ ...draft, assignee: { kind: 'sub', id: s.id } }); setAssigneeOpen(false); }}>
                        <Text style={styles.optionText}>{s.company_name}</Text>
                        {s.trade ? <Text style={styles.optionMuted}>{s.trade}</Text> : null}
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <DateField label={t('defects.dueLabel')} value={draft.dueDate} onChange={(v) => setDraft({ ...draft, dueDate: v })} />

                {draft.id ? (
                  <>
                    <Text style={styles.label}>{t('defects.statusLabel')}</Text>
                    <View style={styles.statusRow}>
                      {(['open', 'fixed', 'closed'] as DefectStatus[]).map((s) => {
                        const st = STATUS_STYLE[s];
                        const on = draft.status === s;
                        return (
                          <Pressable key={s} style={[styles.statusOpt, on && { backgroundColor: st.bg, borderColor: st.fg }]} onPress={() => setDraft({ ...draft, status: s })}>
                            <Feather name={st.icon} size={13} color={on ? st.fg : colors.textMuted} />
                            <Text style={[styles.statusOptText, on && { color: st.fg }]}>{t(`defects.status.${s}`)}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {editing && (editing.fixed_at || editing.closed_at) ? (
                      <Text style={styles.history}>
                        {[
                          editing.fixed_at ? t('defects.fixedOn', { date: displayDate(editing.fixed_at) }) : null,
                          editing.closed_at ? t('defects.closedOn', { date: displayDate(editing.closed_at) }) : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    ) : null}
                  </>
                ) : null}
              </ScrollView>
            ) : null}

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <View style={styles.actions}>
              {canDelete ? <Button title={t('defects.delete')} variant="secondary" icon="trash-2" onPress={remove} style={{ flex: 1 }} /> : null}
              <Button title={draft?.id ? t('defects.save') : t('defects.create')} onPress={save} loading={saving} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  chipText: { fontSize: fontSize.xs, fontWeight: '600', color: colors.textMuted },
  chipTextActive: { color: colors.primary },
  card: { padding: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  thumb: { width: 56, height: 56, borderRadius: radius.md, backgroundColor: colors.border },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  title: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  number: { color: colors.textMuted, fontWeight: '600' },
  metaWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  meta: { fontSize: fontSize.xs, color: colors.textMuted, flexShrink: 1 },
  metaMuted: { fontSize: fontSize.xs, color: colors.textMuted, fontStyle: 'italic' },
  overdue: { color: colors.danger, fontWeight: '700' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill },
  badgeText: { fontSize: fontSize.xs, fontWeight: '700' },
  quickRow: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  quick: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  quickText: { fontSize: fontSize.xs, fontWeight: '700', color: colors.primary },
  emptyHint: { fontSize: fontSize.sm, color: colors.textMuted, paddingVertical: spacing.lg, textAlign: 'center' },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.sm,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  sheetTitle: { fontSize: fontSize.lg, fontWeight: '800', color: colors.text, flexShrink: 1 },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  photo: { width: 76, height: 76, borderRadius: radius.md, backgroundColor: colors.border },
  photoAdd: { alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primary, borderStyle: 'dashed' },
  photoAddText: { fontSize: 11, fontWeight: '700', color: colors.primary, textAlign: 'center' },
  photoRemove: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginBottom: spacing.xs },
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.md,
    backgroundColor: colors.surface,
  },
  selectText: { flex: 1, fontSize: fontSize.md, color: colors.text },
  options: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, marginTop: -spacing.sm, marginBottom: spacing.md, overflow: 'hidden' },
  option: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  optionGroup: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: 4, fontSize: 11, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', backgroundColor: colors.bg },
  optionText: { fontSize: fontSize.sm, color: colors.text },
  optionMuted: { fontSize: fontSize.xs, color: colors.textMuted },
  statusRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  statusOpt: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  statusOptText: { fontSize: fontSize.xs, fontWeight: '700', color: colors.textMuted },
  history: { fontSize: fontSize.xs, color: colors.textMuted, marginBottom: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  error: { color: colors.danger, fontSize: fontSize.sm, marginTop: spacing.sm },
});
