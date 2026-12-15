import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../../../lib/auth-context';
import { supabase } from '../../../lib/supabase';
import {
  createInvite,
  inviteUrl,
  listActiveInvites,
  listPendingRequestsForOrg,
  respondToJoinRequest,
  revokeInvite,
  sendInviteEmail,
  type PendingJoinRequest,
} from '../../../lib/api/invites';
import { assignMemberRole, createOrgRole, deleteOrgRole, listOrgRoles, removeMember, setMemberAdmin, updateOrgRole } from '../../../lib/api/roles';
import { AppScreen, Button, Container, PageHeader } from '../../../components/ui';
import { showSavedCheckmark } from '../../../components/SaveConfirmation';
import { formatDate } from '../../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../../lib/theme';
import { confirm } from '../../../lib/confirm';
import { isOnline } from '../../../lib/presence';
import { fmt, teamCopy } from '../../../lib/team/copy';
import { TeamLinkCard } from '../../../components/team/TeamLinkCard';
import {
  DEFAULT_MEMBER_LEVELS,
  DOMAINS,
  FULL_LEVELS,
  LEVEL_NAMES,
  MODULES,
  levelText,
  levelsOf,
  normalizeLevels,
  tr,
  type Level,
  type Levels,
  type PermModule,
} from '../../../lib/permissions/modules';
import type { OrganizationInvite, OrganizationMember, OrganizationRole } from '../../../lib/types';

// Équipe: who is in the company, what each role opens module by module
// (none / view / manage, enforced by the database, see
// 20261209190000_roles_levels_and_locks.sql) and who is invited with which
// role. Sober on purpose: a table, a list of roles, a matrix of rights.

const ROLE_COLORS = ['#A95C30', '#2E6B4F', '#3F5D7D', '#9C6510', '#7C3B21', '#6B4E8E', '#5C7A5C', '#AB3327'];
const INK = '#1F2420';
const LINE = colors.border;

type Tab = 'members' | 'roles' | 'invites';
// A role choice: administrator, plain member, or a custom role (its id).
type RoleChoice = 'admin' | 'member' | string;

interface RoleDraft {
  id: string | null;
  name: string;
  color: string;
  levels: Levels;
}

export default function EquipeScreen() {
  const c = teamCopy();
  const { width } = useWindowDimensions();
  const wide = width >= 980;
  const { organization, role, user } = useAuth();
  const isAdmin = role === 'owner' || role === 'admin';
  // ?tab=invites opens the invitations (from the first-chantier window, the planning).
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'invites' && isAdmin ? 'invites' : 'members');
  useEffect(() => {
    if (params.tab === 'invites' && isAdmin) setTab('invites');
  }, [params.tab, isAdmin]);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [roles, setRoles] = useState<OrganizationRole[]>([]);
  const [invites, setInvites] = useState<OrganizationInvite[]>([]);
  const [requests, setRequests] = useState<PendingJoinRequest[]>([]);
  const [maxMembers, setMaxMembers] = useState<number | null>(null);
  const [maxRoles, setMaxRoles] = useState<number | null>(null);
  const [locked, setLocked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Role picker: for a member, a join request or the invitation form.
  // Role given by the team link (null: member).
  const [teamRole, setTeamRole] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ title: string; current: RoleChoice; onPick: (r: RoleChoice) => void; noAdmin?: boolean } | null>(null);

  const load = useCallback(async () => {
    if (!organization) return;
    const [{ data: memberRows }, { data: planRow }, roleRows, inviteRows, requestRows, lockRes] = await Promise.all([
      supabase.from('organization_members').select('*').eq('organization_id', organization.id).order('created_at'),
      supabase.from('plans').select('max_members, max_org_roles').eq('id', organization.plan_id).maybeSingle(),
      listOrgRoles(organization.id),
      isAdmin ? listActiveInvites(organization.id) : Promise.resolve([]),
      isAdmin ? listPendingRequestsForOrg(organization.id) : Promise.resolve([]),
      supabase.rpc('module_lock_status', { p_org: organization.id }),
    ]);
    setMembers(memberRows ?? []);
    setRoles(roleRows);
    setMaxMembers(planRow?.max_members ?? null);
    setMaxRoles(planRow?.max_org_roles ?? null);
    setInvites(inviteRows);
    setRequests(requestRows);
    setLocked(Array.isArray((lockRes.data as any)?.locked) ? (lockRes.data as any).locked : []);
  }, [organization, isAdmin]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const rolesById = useMemo(() => new Map(roles.map((r) => [r.id, r])), [roles]);
  const countByRole = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of members) {
      const key = x.role === 'member' ? x.role_id ?? 'member' : x.role;
      m.set(key, (m.get(key) ?? 0) + 1);
    }
    return m;
  }, [members]);
  const atCapacity = maxMembers != null && members.length + invites.length >= maxMembers;

  function choiceOf(m: OrganizationMember): RoleChoice {
    if (m.role === 'admin') return 'admin';
    return m.role_id ?? 'member';
  }

  function choiceLabel(ch: RoleChoice): { label: string; color: string } {
    if (ch === 'admin') return { label: c.admin, color: colors.primary };
    if (ch === 'member') return { label: c.member, color: colors.textMuted };
    const r = rolesById.get(ch);
    return r ? { label: r.name, color: r.color } : { label: c.member, color: colors.textMuted };
  }

  async function applyChoice(m: OrganizationMember, ch: RoleChoice) {
    setError(null);
    if (ch === 'admin') {
      const { error: e } = await setMemberAdmin(m.id, true);
      if (e) return setError(e);
    } else {
      if (m.role === 'admin') {
        const { error: e } = await setMemberAdmin(m.id, false);
        if (e) return setError(e);
      }
      const { error: e } = await assignMemberRole(m.id, ch === 'member' ? null : ch);
      if (e) return setError(e);
    }
    load();
  }

  async function handleRemove(m: OrganizationMember) {
    const ok = await confirm(fmt(c.removeConfirmTitle, { name: m.full_name || c.member }), c.removeConfirmText);
    if (!ok) return;
    const { error: e } = await removeMember(m.id);
    setError(e);
    load();
  }

  async function handleRequest(r: PendingJoinRequest, approve: boolean, ch: RoleChoice = 'member') {
    setError(null);
    const { error: e } = await respondToJoinRequest(r.id, approve);
    if (e) return setError(e);
    if (approve && ch !== 'member') {
      const { data } = await supabase.from('organization_members').select('*').eq('organization_id', organization!.id).eq('user_id', r.user_id).maybeSingle();
      if (data) await applyChoice(data as OrganizationMember, ch);
    }
    load();
  }

  const summary = fmt(maxMembers != null ? c.summary : c.summaryNoMax, { members: members.length, max: maxMembers ?? 0, roles: roles.length + 2 });

  return (
    <AppScreen>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl * 3 }}>
        <Container>
          <PageHeader title={c.title} subtitle={summary} backTo="/(app)/compte" />

          {isAdmin ? (
            <View style={styles.tabs}>
              {(
                [
                  ['members', c.tabMembers, members.length],
                  ['roles', c.tabRoles, null],
                  ['invites', c.tabInvites, invites.length || null],
                ] as const
              ).map(([key, label, count]) => (
                <Pressable key={key} onPress={() => setTab(key)} style={[styles.tab, tab === key && styles.tabActive]}>
                  <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
                  {count ? <Text style={[styles.tabCount, tab === key && styles.tabCountActive]}>{count}</Text> : null}
                </Pressable>
              ))}
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorBox}>
              <Feather name="alert-circle" size={14} color={colors.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {tab === 'members' || !isAdmin ? (
            <View style={{ gap: spacing.lg }}>
              {isAdmin && requests.length > 0 ? (
                <View style={styles.panel}>
                  <Text style={styles.panelTitle}>{c.requestsTitle}</Text>
                  {requests.map((r) => (
                    <RequestRow
                      key={r.id}
                      request={r}
                      label={(ch) => choiceLabel(ch)}
                      onPickRole={(current, done) => setPicker({ title: c.requestRole, current, onPick: done })}
                      onAnswer={(approve, ch) => handleRequest(r, approve, ch)}
                    />
                  ))}
                </View>
              ) : null}

              <View style={styles.table}>
                <View style={[styles.tr, styles.th]}>
                  <Text style={[styles.thText, { flex: 1 }]}>{c.colName}</Text>
                  <Text style={[styles.thText, { width: wide ? 260 : 150 }]}>{c.colRole}</Text>
                  {isAdmin ? <View style={{ width: 36 }} /> : null}
                </View>
                {members.map((m) => {
                  const ch = choiceOf(m);
                  const lab = m.role === 'owner' ? { label: c.owner, color: colors.warning } : choiceLabel(ch);
                  const editable = isAdmin && m.role !== 'owner' && m.user_id !== user?.id;
                  const online = isOnline(m.last_seen_at);
                  return (
                    <View key={m.id} style={styles.tr}>
                      <View style={styles.person}>
                        <View style={styles.avatar}>
                          <Text style={styles.avatarText}>{initials(m.full_name)}</Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.personName} numberOfLines={1}>
                            {m.full_name || c.member}
                            {m.user_id === user?.id ? <Text style={styles.you}>{`  ${c.you}`}</Text> : null}
                          </Text>
                          <View style={styles.presence}>
                            <View style={[styles.dot, { backgroundColor: online ? colors.success : '#C9C7BE' }]} />
                            <Text style={styles.muted}>{online ? c.online : c.offline}</Text>
                          </View>
                        </View>
                      </View>
                      <Pressable
                        disabled={!editable}
                        onPress={() => setPicker({ title: c.changeRole, current: ch, onPick: (next) => applyChoice(m, next) })}
                        style={({ hovered }: any) => [styles.roleCell, { width: wide ? 260 : 150 }, editable && styles.roleCellEditable, editable && hovered && styles.roleCellHover]}
                      >
                        <View style={[styles.swatch, { backgroundColor: lab.color }]} />
                        <Text style={styles.roleCellText} numberOfLines={1}>
                          {lab.label}
                        </Text>
                        {editable ? <Feather name="chevron-down" size={14} color={colors.textMuted} /> : null}
                      </Pressable>
                      {isAdmin ? (
                        <View style={{ width: 36, alignItems: 'flex-end' }}>
                          {editable ? (
                            <Pressable hitSlop={8} onPress={() => handleRemove(m)} accessibilityLabel={c.removeFromCompany}>
                              <Feather name="user-x" size={16} color={colors.textMuted} />
                            </Pressable>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          {isAdmin && tab === 'roles' ? (
            <RolesTab
              wide={wide}
              roles={roles}
              countByRole={countByRole}
              locked={locked}
              maxRoles={maxRoles}
              organizationId={organization?.id ?? ''}
              onChanged={load}
            />
          ) : null}

          {isAdmin && tab === 'invites' && organization ? (
            <View style={{ marginBottom: spacing.xl }}>
              <TeamLinkCard
                organizationId={organization.id}
                organizationName={organization.name}
                userId={user?.id}
                atCapacity={maxMembers != null && members.length >= maxMembers}
                role={{
                  roleId: teamRole,
                  label: choiceLabel(teamRole ?? 'member').label,
                  color: choiceLabel(teamRole ?? 'member').color,
                  onPick: (after) =>
                    setPicker({
                      title: c.teamLinkRole,
                      current: teamRole ?? 'member',
                      noAdmin: true,
                      onPick: (ch) => {
                        const rid = ch === 'member' || ch === 'admin' ? null : ch;
                        setTeamRole(rid);
                        after(rid);
                      },
                    }),
                  onLoaded: setTeamRole,
                }}
              />
            </View>
          ) : null}

          {isAdmin && tab === 'invites' ? (
            <InvitesTab
              wide={wide}
              invites={invites}
              atCapacity={atCapacity}
              maxMembers={maxMembers}
              label={choiceLabel}
              onPickRole={(current, done) => setPicker({ title: c.inviteRole, current, onPick: done })}
              organizationId={organization?.id ?? ''}
              userId={user?.id}
              onChanged={load}
            />
          ) : null}
        </Container>
      </ScrollView>

      <RolePicker
        open={!!picker}
        title={picker?.title ?? ''}
        current={picker?.current ?? 'member'}
        noAdmin={picker?.noAdmin}
        roles={roles}
        onClose={() => setPicker(null)}
        onPick={(ch) => {
          const fn = picker?.onPick;
          setPicker(null);
          fn?.(ch);
        }}
      />
    </AppScreen>
  );
}

function initials(name: string | null): string {
  const parts = (name || '?').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

// "Gère : Chantiers, Planning · Voit : Devis et factures"
function levelsSummary(levels: Levels): string {
  const c = teamCopy();
  const manage = MODULES.filter((m) => levels[m.key] === 'manage').map((m) => tr(m.name));
  const view = MODULES.filter((m) => levels[m.key] === 'view').map((m) => tr(m.name));
  const parts = [];
  if (manage.length) parts.push(`${c.manages} : ${manage.join(', ')}`);
  if (view.length) parts.push(`${c.sees} : ${view.join(', ')}`);
  return parts.join(' · ') || c.nothing;
}

// ─── Join request ───────────────────────────────────────────────────────────
function RequestRow({
  request,
  label,
  onPickRole,
  onAnswer,
}: {
  request: PendingJoinRequest;
  label: (ch: RoleChoice) => { label: string; color: string };
  onPickRole: (current: RoleChoice, done: (ch: RoleChoice) => void) => void;
  onAnswer: (approve: boolean, ch: RoleChoice) => void;
}) {
  const c = teamCopy();
  const [ch, setCh] = useState<RoleChoice>('member');
  const [busy, setBusy] = useState(false);
  const lab = label(ch);
  return (
    <View style={styles.requestRow}>
      <View style={{ flex: 1, minWidth: 180 }}>
        <Text style={styles.personName}>{request.requester_name || request.requester_email}</Text>
        <Text style={styles.muted}>{request.requester_email}</Text>
      </View>
      <Pressable onPress={() => onPickRole(ch, setCh)} style={[styles.roleCell, styles.roleCellEditable, { width: 200 }]}>
        <View style={[styles.swatch, { backgroundColor: lab.color }]} />
        <Text style={styles.roleCellText} numberOfLines={1}>
          {lab.label}
        </Text>
        <Feather name="chevron-down" size={14} color={colors.textMuted} />
      </Pressable>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Pressable
          disabled={busy}
          style={[styles.smallBtn, styles.smallBtnPrimary]}
          onPress={async () => {
            setBusy(true);
            await onAnswer(true, ch);
            setBusy(false);
          }}
        >
          <Text style={[styles.smallBtnText, { color: '#fff' }]}>{c.accept}</Text>
        </Pressable>
        <Pressable
          disabled={busy}
          style={styles.smallBtn}
          onPress={async () => {
            setBusy(true);
            await onAnswer(false, ch);
            setBusy(false);
          }}
        >
          <Text style={styles.smallBtnText}>{c.decline}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ─── Roles and rights ───────────────────────────────────────────────────────
type Selected = 'owner' | 'admin' | 'member' | 'new' | string;

function RolesTab({
  wide,
  roles,
  countByRole,
  locked,
  maxRoles,
  organizationId,
  onChanged,
}: {
  wide: boolean;
  roles: OrganizationRole[];
  countByRole: Map<string, number>;
  locked: string[];
  maxRoles: number | null;
  organizationId: string;
  onChanged: () => void;
}) {
  const c = teamCopy();
  const [selected, setSelected] = useState<Selected | null>(wide ? 'member' : null);
  const [compare, setCompare] = useState(false);
  const [draft, setDraft] = useState<RoleDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const atCapacity = maxRoles != null && roles.length >= maxRoles;

  function people(key: string) {
    const n = countByRole.get(key) ?? 0;
    return n === 0 ? c.peopleNone : n === 1 ? c.peopleOne : fmt(c.peopleCount, { count: n });
  }

  function open(sel: Selected) {
    setCompare(false);
    setSelected(sel);
    setDraftError(null);
    if (sel === 'new') setDraft({ id: null, name: '', color: ROLE_COLORS[roles.length % ROLE_COLORS.length], levels: { ...DEFAULT_MEMBER_LEVELS } });
    else {
      const r = roles.find((x) => x.id === sel);
      setDraft(r ? { id: r.id, name: r.name, color: r.color, levels: levelsOf(r) } : null);
    }
  }

  async function save() {
    if (!draft) return;
    const name = draft.name.trim();
    if (!name) return setDraftError(c.nameRequired);
    setSaving(true);
    setDraftError(null);
    const levels = normalizeLevels(draft.levels);
    const res = draft.id ? await updateOrgRole(draft.id, name, draft.color, levels) : await createOrgRole(organizationId, name, draft.color, levels);
    setSaving(false);
    if (res.error) return setDraftError(res.error.includes('duplicate') ? c.duplicateName : res.error);
    showSavedCheckmark();
    const created = (res as { role?: OrganizationRole | null }).role;
    if (!draft.id && created) setSelected(created.id);
    setDraft({ ...draft, id: draft.id ?? created?.id ?? null, levels });
    onChanged();
  }

  async function remove() {
    if (!draft?.id) return;
    const n = countByRole.get(draft.id) ?? 0;
    const ok = await confirm(fmt(c.deleteConfirmTitle, { name: draft.name }), n > 0 ? fmt(c.deleteConfirmMembers, { count: n }) : c.deleteConfirmNone);
    if (!ok) return;
    setSaving(true);
    await deleteOrgRole(draft.id);
    setSaving(false);
    setDraft(null);
    setSelected(wide ? 'member' : null);
    onChanged();
  }

  const list = (
    <View style={[styles.roleList, wide && { width: 300 }]}>
      <Text style={styles.groupLabel}>{c.fixedRoles}</Text>
      <RoleListItem name={c.owner} color={colors.warning} meta={people('owner')} active={selected === 'owner' && !compare} onPress={() => open('owner')} />
      <RoleListItem name={c.admin} color={colors.primary} meta={people('admin')} active={selected === 'admin' && !compare} onPress={() => open('admin')} />
      <RoleListItem name={c.memberDefault} color={colors.textMuted} meta={people('member')} active={selected === 'member' && !compare} onPress={() => open('member')} />
      <Text style={[styles.groupLabel, { marginTop: spacing.lg }]}>{c.customRoles}</Text>
      {roles.map((r) => (
        <RoleListItem key={r.id} name={r.name} color={r.color} meta={people(r.id)} active={selected === r.id && !compare} onPress={() => open(r.id)} />
      ))}
      {atCapacity ? (
        <Text style={[styles.muted, { marginTop: spacing.sm }]}>{fmt(c.capacityRoles, { count: maxRoles ?? 0 })}</Text>
      ) : (
        <Pressable onPress={() => open('new')} style={({ hovered }: any) => [styles.addRow, hovered && styles.rowHover, selected === 'new' && !compare && styles.roleItemActive]}>
          <Feather name="plus" size={14} color={colors.primary} />
          <Text style={styles.addRowText}>{c.newRole}</Text>
        </Pressable>
      )}
      <Pressable onPress={() => setCompare(true)} style={({ hovered }: any) => [styles.compareBtn, compare && styles.compareBtnActive, hovered && !compare && styles.rowHover]}>
        <Feather name="grid" size={14} color={compare ? '#fff' : INK} />
        <Text style={[styles.compareText, compare && { color: '#fff' }]}>{c.compare}</Text>
      </Pressable>
    </View>
  );

  let detail: React.ReactNode = null;
  if (compare) {
    detail = <CompareMatrix roles={roles} locked={locked} />;
  } else if (selected === 'owner' || selected === 'admin' || selected === 'member') {
    const fixed = {
      owner: { name: c.owner, color: colors.warning, text: c.ownerText, levels: FULL_LEVELS },
      admin: { name: c.admin, color: colors.primary, text: c.adminText, levels: FULL_LEVELS },
      member: { name: c.memberDefault, color: colors.textMuted, text: c.memberText, levels: DEFAULT_MEMBER_LEVELS },
    }[selected];
    detail = (
      <View style={styles.editor}>
        <View style={styles.editorHead}>
          <View style={[styles.swatchLg, { backgroundColor: fixed.color }]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.editorTitle}>{fixed.name}</Text>
            <Text style={styles.muted}>{fixed.text}</Text>
          </View>
        </View>
        <RightsMatrix levels={fixed.levels} locked={locked} />
        <View style={styles.note}>
          <Feather name="lock" size={13} color={colors.textMuted} />
          <Text style={styles.noteText}>{c.fixedNote}</Text>
        </View>
      </View>
    );
  } else if (draft) {
    detail = (
      <View style={styles.editor}>
        <View style={styles.nameRow}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={styles.label}>{c.roleName}</Text>
            <TextInput
              value={draft.name}
              onChangeText={(v) => setDraft({ ...draft, name: v })}
              placeholder={c.roleNamePlaceholder}
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
          </View>
          <View>
            <Text style={styles.label}>{c.color}</Text>
            <View style={styles.colors}>
              {ROLE_COLORS.map((col) => (
                <Pressable key={col} onPress={() => setDraft({ ...draft, color: col })} style={[styles.colorDot, { backgroundColor: col }, draft.color === col && styles.colorDotActive]} />
              ))}
            </View>
          </View>
        </View>
        <View>
          <Text style={styles.label}>{c.rights}</Text>
          <Text style={[styles.muted, { marginBottom: spacing.sm }]}>{c.rightsHint}</Text>
        </View>
        <RightsMatrix
          levels={draft.levels}
          locked={locked}
          onChange={(key, level) => setDraft({ ...draft, levels: normalizeLevels({ ...draft.levels, [key]: level }) })}
        />
        {draftError ? <Text style={styles.errorText}>{draftError}</Text> : null}
        <View style={styles.editorActions}>
          {draft.id ? (
            <Pressable onPress={remove} disabled={saving} style={styles.dangerLink}>
              <Feather name="trash-2" size={14} color={colors.danger} />
              <Text style={styles.dangerLinkText}>{c.delete}</Text>
            </Pressable>
          ) : (
            <View />
          )}
          <Button title={c.save} onPress={save} loading={saving} />
        </View>
      </View>
    );
  }

  if (!wide) {
    if (detail && (selected || compare)) {
      return (
        <View style={{ gap: spacing.md }}>
          <Pressable
            onPress={() => {
              setSelected(null);
              setCompare(false);
            }}
            style={styles.backRow}
          >
            <Feather name="arrow-left" size={15} color={INK} />
            <Text style={styles.backText}>{c.back}</Text>
          </Pressable>
          {detail}
        </View>
      );
    }
    return list;
  }
  return (
    <View style={{ flexDirection: 'row', gap: spacing.xl, alignItems: 'flex-start' }}>
      {list}
      <View style={{ flex: 1, minWidth: 0 }}>{detail}</View>
    </View>
  );
}

function RoleListItem({ name, color, meta, active, onPress }: { name: string; color: string; meta: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ hovered }: any) => [styles.roleItem, hovered && !active && styles.rowHover, active && styles.roleItemActive]}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text style={styles.roleItemName} numberOfLines={1}>
        {name}
      </Text>
      <Text style={styles.roleItemMeta}>{meta}</Text>
      <Feather name="chevron-right" size={14} color={active ? INK : '#B5B3AA'} />
    </Pressable>
  );
}

// Modules grouped by domain, one segmented control per module.
function RightsMatrix({ levels, locked, onChange }: { levels: Levels; locked: string[]; onChange?: (key: PermModule, level: Level) => void }) {
  const c = teamCopy();
  return (
    <View style={styles.matrix}>
      {DOMAINS.map((d) => (
        <View key={d.key}>
          <View style={styles.domainHead}>
            <Text style={styles.domainText}>{tr(d.name)}</Text>
          </View>
          {MODULES.filter((m) => m.domain === d.key).map((m) => {
            const value = levels[m.key];
            const salesFloor = m.key === 'sales' && levels.finances !== 'none';
            return (
              <View key={m.key} style={styles.moduleRow}>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.moduleName}>{tr(m.name)}</Text>
                    {locked.includes(m.key) ? (
                      <View style={styles.lockTag}>
                        <Feather name="lock" size={10} color={colors.success} />
                        <Text style={styles.lockTagText}>{c.locked}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.moduleDoes}>{salesFloor && onChange && value === 'view' ? c.financeIncludesSales : levelText(m.key, value)}</Text>
                </View>
                <Segmented
                  options={m.levels}
                  value={value}
                  disabled={!onChange}
                  disabledOptions={salesFloor ? ['none'] : []}
                  onChange={(l) => onChange?.(m.key, l)}
                />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function Segmented({
  options,
  value,
  disabled,
  disabledOptions,
  onChange,
}: {
  options: Level[];
  value: Level;
  disabled?: boolean;
  disabledOptions: Level[];
  onChange: (l: Level) => void;
}) {
  const all: Level[] = ['none', 'view', 'manage'];
  return (
    <View style={[styles.seg, disabled && { opacity: 0.85 }]}>
      {all.map((l) => {
        const offered = options.includes(l);
        const off = !offered || disabledOptions.includes(l);
        const active = value === l;
        return (
          <Pressable
            key={l}
            disabled={disabled || off}
            onPress={() => onChange(l)}
            style={({ hovered }: any) => [styles.segItem, active && styles.segItemActive, !active && hovered && !disabled && !off && styles.segItemHover]}
          >
            <Text style={[styles.segText, active && styles.segTextActive, off && !active && styles.segTextOff]}>{offered ? tr(LEVEL_NAMES[l]) : '—'}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Every role side by side.
function CompareMatrix({ roles, locked }: { roles: OrganizationRole[]; locked: string[] }) {
  const c = teamCopy();
  const cols: { key: string; name: string; color: string; levels: Levels }[] = [
    { key: 'admin', name: c.admin, color: colors.primary, levels: FULL_LEVELS },
    { key: 'member', name: c.member, color: colors.textMuted, levels: DEFAULT_MEMBER_LEVELS },
    ...roles.map((r) => ({ key: r.id, name: r.name, color: r.color, levels: levelsOf(r) })),
  ];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator>
      <View style={styles.cmp}>
        <View style={[styles.cmpRow, styles.cmpHead]}>
          <Text style={[styles.thText, styles.cmpFirst]}>{c.module}</Text>
          {cols.map((col) => (
            <View key={col.key} style={styles.cmpCell}>
              <View style={[styles.swatch, { backgroundColor: col.color }]} />
              <Text style={styles.cmpRoleName} numberOfLines={1}>
                {col.name}
              </Text>
            </View>
          ))}
        </View>
        {DOMAINS.map((d) => (
          <View key={d.key}>
            <View style={styles.cmpDomain}>
              <Text style={styles.domainText}>{tr(d.name)}</Text>
            </View>
            {MODULES.filter((m) => m.domain === d.key).map((m) => (
              <View key={m.key} style={styles.cmpRow}>
                <View style={[styles.cmpFirst, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                  <Text style={styles.moduleName}>{tr(m.name)}</Text>
                  {locked.includes(m.key) ? <Feather name="lock" size={11} color={colors.success} /> : null}
                </View>
                {cols.map((col) => {
                  const l = col.levels[m.key];
                  return (
                    <View key={col.key} style={styles.cmpCell}>
                      <Text style={[styles.cmpLevel, l === 'manage' && styles.cmpManage, l === 'none' && styles.cmpNone]}>{l === 'none' ? '—' : tr(LEVEL_NAMES[l])}</Text>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

// ─── Invitations ────────────────────────────────────────────────────────────
function InvitesTab({
  wide,
  invites,
  atCapacity,
  maxMembers,
  label,
  onPickRole,
  organizationId,
  userId,
  onChanged,
}: {
  wide: boolean;
  invites: OrganizationInvite[];
  atCapacity: boolean;
  maxMembers: number | null;
  label: (ch: RoleChoice) => { label: string; color: string };
  onPickRole: (current: RoleChoice, done: (ch: RoleChoice) => void) => void;
  organizationId: string;
  userId: string | undefined;
  onChanged: () => void;
}) {
  const c = teamCopy();
  const [ch, setCh] = useState<RoleChoice>('member');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<'send' | 'link' | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const lab = label(ch);
  const as = ch === 'admin' ? { role: 'admin' as const, roleId: null } : { role: 'member' as const, roleId: ch === 'member' ? null : ch };

  async function send() {
    const e = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return setMsg({ ok: false, text: c.inviteInvalidEmail });
    setBusy('send');
    setMsg(null);
    const { invite, error } = await createInvite(organizationId, userId, e, as);
    if (error || !invite) {
      setBusy(null);
      return setMsg({ ok: false, text: error ?? '' });
    }
    const { error: sendError } = await sendInviteEmail(invite.id);
    setBusy(null);
    if (sendError) return setMsg({ ok: false, text: sendError });
    setEmail('');
    setMsg({ ok: true, text: fmt(c.inviteSent, { email: e }) });
    onChanged();
  }

  async function link() {
    setBusy('link');
    setMsg(null);
    const { invite, error } = await createInvite(organizationId, userId, undefined, as);
    setBusy(null);
    if (error || !invite) return setMsg({ ok: false, text: error ?? '' });
    await copy(invite);
    onChanged();
  }

  async function copy(invite: OrganizationInvite) {
    const url = inviteUrl(invite.token);
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard.writeText(url);
        setCopiedId(invite.id);
        setTimeout(() => setCopiedId(null), 2000);
      } catch {
        // No clipboard: the link stays visible to copy by hand.
      }
      return;
    }
    try {
      await Share.share({ message: url });
    } catch {
      // Share sheet dismissed.
    }
  }

  const form = (
    <View style={[styles.panel, wide && { width: 420 }]}>
      <Text style={styles.panelTitle}>{c.inviteTitle}</Text>
      <Text style={styles.muted}>{c.inviteText}</Text>
      {atCapacity ? (
        <View style={styles.note}>
          <Feather name="info" size={13} color={colors.textMuted} />
          <Text style={styles.noteText}>{fmt(c.capacityMembers, { count: maxMembers ?? 0 })}</Text>
        </View>
      ) : (
        <View style={{ gap: spacing.md, marginTop: spacing.sm }}>
          <View>
            <Text style={styles.label}>{c.inviteRole}</Text>
            <Pressable onPress={() => onPickRole(ch, setCh)} style={[styles.roleCell, styles.roleCellEditable, styles.selectLike]}>
              <View style={[styles.swatch, { backgroundColor: lab.color }]} />
              <Text style={styles.roleCellText}>{lab.label}</Text>
              <Feather name="chevron-down" size={14} color={colors.textMuted} />
            </Pressable>
            {ch === 'admin' ? <Text style={[styles.muted, { marginTop: 6 }]}>{c.adminInviteNote}</Text> : null}
          </View>
          <View>
            <Text style={styles.label}>{c.inviteEmail}</Text>
            <TextInput
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                setMsg(null);
              }}
              placeholder={c.inviteEmailPlaceholder}
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
              onSubmitEditing={send}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Button title={c.inviteSend} icon="send" onPress={send} loading={busy === 'send'} disabled={!email.trim() || !!busy} />
            <Button title={c.inviteLink} icon="link" variant="secondary" onPress={link} loading={busy === 'link'} disabled={!!busy} />
          </View>
          <Text style={styles.muted}>{c.inviteLinkHint}</Text>
          {msg ? <Text style={msg.ok ? styles.okText : styles.errorText}>{msg.text}</Text> : null}
        </View>
      )}
    </View>
  );

  const pending = (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={[styles.groupLabel, { marginBottom: spacing.sm }]}>{`${c.pending} · ${invites.length}`}</Text>
      <View style={styles.table}>
        {invites.length === 0 ? (
          <View style={[styles.tr, { borderBottomWidth: 0 }]}>
            <Text style={styles.muted}>{c.noPending}</Text>
          </View>
        ) : null}
        {invites.map((inv) => {
          const l = label(inv.role === 'admin' ? 'admin' : inv.role_id ?? 'member');
          return (
            <View key={inv.id} style={[styles.tr, { alignItems: 'flex-start' }]}>
              <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                <Text style={styles.personName} numberOfLines={1}>
                  {inv.invited_email || c.linkInvite}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <View style={[styles.swatch, { backgroundColor: l.color }]} />
                  <Text style={styles.muted}>{l.label}</Text>
                  <Text style={styles.muted}>·</Text>
                  <Text style={styles.muted}>{fmt(c.expires, { date: formatDate(inv.expires_at) })}</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
                <Pressable onPress={() => copy(inv)} style={styles.linkBtn}>
                  <Feather name={Platform.OS === 'web' ? 'copy' : 'share'} size={13} color={colors.primary} />
                  <Text style={styles.linkBtnText}>{copiedId === inv.id ? c.copied : Platform.OS === 'web' ? c.copy : c.share}</Text>
                </Pressable>
                <Pressable
                  onPress={async () => {
                    await revokeInvite(inv.id);
                    onChanged();
                  }}
                  style={styles.linkBtn}
                >
                  <Text style={[styles.linkBtnText, { color: colors.danger }]}>{c.revoke}</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );

  return wide ? (
    <View style={{ flexDirection: 'row', gap: spacing.xl, alignItems: 'flex-start' }}>
      {form}
      {pending}
    </View>
  ) : (
    <View style={{ gap: spacing.xl }}>
      {form}
      {pending}
    </View>
  );
}

// ─── Role picker ────────────────────────────────────────────────────────────
function RolePicker({
  open,
  title,
  current,
  roles,
  onClose,
  onPick,
  noAdmin,
}: {
  open: boolean;
  title: string;
  current: RoleChoice;
  roles: OrganizationRole[];
  onClose: () => void;
  onPick: (ch: RoleChoice) => void;
  // The team link never makes anyone an administrator.
  noAdmin?: boolean;
}) {
  const c = teamCopy();
  const options: { key: RoleChoice; name: string; color: string; text: string }[] = [
    ...(noAdmin ? [] : [{ key: 'admin' as RoleChoice, name: c.admin, color: colors.primary, text: c.adminText }]),
    { key: 'member', name: c.memberDefault, color: colors.textMuted, text: levelsSummary(DEFAULT_MEMBER_LEVELS) },
    ...roles.map((r) => ({ key: r.id, name: r.name, color: r.color, text: levelsSummary(levelsOf(r)) })),
  ];
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Feather name="x" size={20} color={INK} />
            </Pressable>
          </View>
          <ScrollView style={{ maxHeight: 460 }}>
            {options.map((o) => (
              <Pressable key={o.key} onPress={() => onPick(o.key)} style={({ hovered }: any) => [styles.option, hovered && styles.rowHover]}>
                <View style={[styles.swatch, { backgroundColor: o.color, marginTop: 5 }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.optionName}>{o.name}</Text>
                  <Text style={styles.optionText}>{o.text}</Text>
                </View>
                {current === o.key ? <Feather name="check" size={16} color={colors.primary} /> : null}
              </Pressable>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: spacing.lg, borderBottomWidth: 1, borderBottomColor: LINE, marginTop: spacing.md, marginBottom: spacing.lg, flexWrap: 'wrap' },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  tabActive: { borderBottomColor: INK },
  tabText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.textMuted },
  tabTextActive: { color: INK },
  tabCount: { fontSize: 11, fontWeight: '700', color: colors.textMuted, backgroundColor: colors.surfaceAlt, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, overflow: 'hidden' },
  tabCountActive: { color: '#fff', backgroundColor: INK },
  errorBox: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.dangerSoft, padding: spacing.md, borderRadius: radius.sm, marginBottom: spacing.md },
  errorText: { color: colors.danger, fontSize: fontSize.sm, flex: 1 },
  okText: { color: colors.success, fontSize: fontSize.sm, fontWeight: '600' },
  panel: { backgroundColor: colors.surface, borderWidth: 1, borderColor: LINE, borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  panelTitle: { fontSize: fontSize.md, fontWeight: '700', color: INK },
  table: { backgroundColor: colors.surface, borderWidth: 1, borderColor: LINE, borderRadius: radius.md, overflow: 'hidden' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: LINE },
  th: { backgroundColor: '#FAF8F3', paddingVertical: 9 },
  thText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', color: colors.textMuted },
  person: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, minWidth: 0 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: LINE },
  avatarText: { fontSize: 12, fontWeight: '700', color: INK },
  personName: { fontSize: fontSize.sm, fontWeight: '600', color: INK },
  you: { fontSize: 12, fontWeight: '500', color: colors.textMuted },
  presence: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  muted: { fontSize: 12.5, color: colors.textMuted, lineHeight: 18 },
  roleCell: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.sm, borderWidth: 1, borderColor: 'transparent' },
  roleCellEditable: { borderColor: LINE, backgroundColor: colors.surface },
  roleCellHover: { borderColor: '#BDBBB2' },
  roleCellText: { flex: 1, fontSize: fontSize.sm, color: INK, fontWeight: '500' },
  selectLike: { paddingVertical: 10 },
  swatch: { width: 8, height: 8, borderRadius: 2 },
  swatchLg: { width: 12, height: 12, borderRadius: 3, marginTop: 5 },
  requestRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap', paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: LINE },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.sm, borderWidth: 1, borderColor: LINE, backgroundColor: colors.surface },
  smallBtnPrimary: { backgroundColor: INK, borderColor: INK },
  smallBtnText: { fontSize: 13, fontWeight: '600', color: INK },
  roleList: { gap: 2 },
  groupLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', color: colors.textMuted, marginBottom: 6 },
  roleItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: 'transparent' },
  roleItemActive: { backgroundColor: colors.surface, borderColor: LINE },
  rowHover: { backgroundColor: '#EFECE4' },
  roleItemName: { flex: 1, fontSize: fontSize.sm, fontWeight: '600', color: INK },
  roleItemMeta: { fontSize: 12, color: colors.textMuted },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: 'transparent' },
  addRowText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.primary },
  compareBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.lg, paddingHorizontal: 12, paddingVertical: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: LINE },
  compareBtnActive: { backgroundColor: INK, borderColor: INK },
  compareText: { fontSize: fontSize.sm, fontWeight: '600', color: INK },
  editor: { backgroundColor: colors.surface, borderWidth: 1, borderColor: LINE, borderRadius: radius.md, padding: spacing.lg, gap: spacing.lg },
  editorHead: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  editorTitle: { fontSize: 18, fontWeight: '700', color: INK, marginBottom: 2 },
  nameRow: { flexDirection: 'row', gap: spacing.xl, flexWrap: 'wrap', alignItems: 'flex-end' },
  label: { fontSize: 12, fontWeight: '700', color: INK, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: LINE, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: fontSize.sm, color: INK, backgroundColor: '#fff' },
  colors: { flexDirection: 'row', gap: 8, paddingVertical: 8 },
  colorDot: { width: 22, height: 22, borderRadius: 4, borderWidth: 2, borderColor: 'transparent' },
  colorDotActive: { borderColor: INK },
  matrix: { borderWidth: 1, borderColor: LINE, borderRadius: radius.sm, overflow: 'hidden' },
  domainHead: { backgroundColor: '#FAF8F3', paddingHorizontal: spacing.md, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: LINE },
  domainText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase', color: colors.textMuted },
  moduleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: LINE, flexWrap: 'wrap' },
  moduleName: { fontSize: fontSize.sm, fontWeight: '600', color: INK },
  moduleDoes: { fontSize: 12.5, color: colors.textMuted, marginTop: 2, lineHeight: 17 },
  lockTag: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.successSoft, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 3 },
  lockTagText: { fontSize: 10.5, fontWeight: '700', color: colors.success },
  seg: { flexDirection: 'row', borderWidth: 1, borderColor: LINE, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: '#fff' },
  segItem: { minWidth: 70, paddingHorizontal: 12, paddingVertical: 7, alignItems: 'center', borderLeftWidth: 1, borderLeftColor: LINE, marginLeft: -1 },
  segItemActive: { backgroundColor: INK },
  segItemHover: { backgroundColor: '#F3F1EA' },
  segText: { fontSize: 12.5, fontWeight: '600', color: INK },
  segTextActive: { color: '#fff' },
  segTextOff: { color: '#C2C0B7' },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: '#FAF8F3', padding: spacing.md, borderRadius: radius.sm },
  noteText: { flex: 1, fontSize: 12.5, color: colors.textMuted, lineHeight: 18 },
  editorActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dangerLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dangerLinkText: { fontSize: fontSize.sm, fontWeight: '600', color: colors.danger },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: fontSize.sm, fontWeight: '600', color: INK },
  cmp: { backgroundColor: colors.surface, borderWidth: 1, borderColor: LINE, borderRadius: radius.md, overflow: 'hidden' },
  cmpRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: LINE, minHeight: 42 },
  cmpHead: { backgroundColor: '#FAF8F3' },
  cmpFirst: { width: 210, paddingHorizontal: spacing.md, paddingVertical: 10 },
  cmpCell: { width: 130, paddingHorizontal: 10, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 6, borderLeftWidth: 1, borderLeftColor: LINE },
  cmpRoleName: { fontSize: 12.5, fontWeight: '700', color: INK, flex: 1 },
  cmpDomain: { backgroundColor: '#FAF8F3', paddingHorizontal: spacing.md, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: LINE },
  cmpLevel: { fontSize: 12.5, color: INK },
  cmpManage: { fontWeight: '700' },
  cmpNone: { color: '#B5B3AA' },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  linkBtnText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  overlay: { flex: 1, backgroundColor: 'rgba(20,22,18,0.35)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  sheet: { width: '100%', maxWidth: 480, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: LINE, overflow: 'hidden' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: LINE },
  sheetTitle: { fontSize: fontSize.md, fontWeight: '700', color: INK },
  option: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: LINE, alignItems: 'flex-start' },
  optionName: { fontSize: fontSize.sm, fontWeight: '600', color: INK },
  optionText: { fontSize: 12.5, color: colors.textMuted, marginTop: 2, lineHeight: 17 },
});
