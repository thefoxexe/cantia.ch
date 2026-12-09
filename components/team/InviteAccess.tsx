import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, radius, spacing } from '../../lib/theme';
import { COMPANY_MODULE, DEFAULT_MEMBER_LEVELS, FULL_LEVELS, MODULES, levelsOf, tr, type Levels, type PermModule } from '../../lib/permissions/modules';
import type { InviteDetails } from '../../lib/api/invites';
import { teamCopy } from '../../lib/team/copy';

const INK = '#1F2420';

// The levels an invitation gives: administrator (everything), plain member,
// or the custom role chosen by the administrator.
export function inviteLevels(d: InviteDetails | null): Levels {
  if (!d) return { ...DEFAULT_MEMBER_LEVELS };
  if (d.role === 'admin' || d.role === 'owner') return { ...FULL_LEVELS };
  if (!d.levels && !d.flags) return { ...DEFAULT_MEMBER_LEVELS };
  const f = d.flags ?? {};
  return levelsOf({
    levels: d.levels,
    can_view_finances: !!f.finances,
    can_manage_devis: !!f.sales,
    can_view_metre: !!f.metre,
    can_view_survey: !!f.survey,
    can_view_planning: !!f.planning,
    can_view_documents: !!f.documents,
    can_view_subcontractors: !!f.subcontractors,
    can_create_projects: !!f.projects,
    can_manage_payroll: !!f.payroll,
    can_view_accounting: !!f.accounting,
  });
}

export function inviteRoleName(d: InviteDetails | null): string {
  const c = teamCopy();
  if (!d) return c.member;
  if (d.role === 'admin') return c.admin;
  if (d.role === 'owner') return c.owner;
  return d.roleName || c.member;
}

// Modules the company uses (all of them when it is not known yet).
export function companyModules(enabled: string[]): PermModule[] {
  return MODULES.filter((m) => {
    const key = COMPANY_MODULE[m.key];
    return !key || !enabled.length || enabled.includes(key);
  }).map((m) => m.key);
}

// Read-only list (invitation page) or a choice of what shows in the menu
// (welcome step): open modules can be ticked, the others are greyed.
export function InviteAccess({
  levels,
  modules,
  hidden,
  onToggle,
}: {
  levels: Levels;
  modules: PermModule[];
  hidden?: PermModule[];
  onToggle?: (m: PermModule) => void;
}) {
  const c = teamCopy();
  const ordered = [...modules].sort((a, b) => (levels[a] === 'none' ? 1 : 0) - (levels[b] === 'none' ? 1 : 0));
  return (
    <View style={styles.box}>
      {ordered.map((key, i) => {
        const info = MODULES.find((m) => m.key === key)!;
        const level = levels[key];
        const off = level === 'none';
        const shown = !off && !(hidden ?? []).includes(key);
        const row = (
          <View style={[styles.row, i === ordered.length - 1 && { borderBottomWidth: 0 }, off && styles.rowOff]}>
            {onToggle ? (
              <View style={[styles.check, shown && styles.checkOn, off && styles.checkOff]}>
                {off ? <Feather name="lock" size={11} color="#A9A79E" /> : shown ? <Feather name="check" size={13} color="#fff" /> : null}
              </View>
            ) : null}
            <Text style={[styles.name, off && styles.nameOff]}>{tr(info.name)}</Text>
            <Text style={[styles.level, level === 'manage' && styles.levelManage, off && styles.levelOff]}>
              {off ? (onToggle ? c.notInRole : c.accessNone) : level === 'manage' ? c.accessManage : c.accessView}
            </Text>
          </View>
        );
        return onToggle && !off ? (
          <Pressable key={key} onPress={() => onToggle(key)}>
            {row}
          </Pressable>
        ) : (
          <View key={key}>{row}</View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, backgroundColor: '#fff', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowOff: { backgroundColor: '#F7F6F2' },
  check: { width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: '#BDBBB2', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  checkOn: { backgroundColor: INK, borderColor: INK },
  checkOff: { borderColor: '#DAD8D0', backgroundColor: '#EFEDE6' },
  name: { flex: 1, fontSize: 14, fontWeight: '600', color: INK },
  nameOff: { color: '#A9A79E' },
  level: { fontSize: 12.5, color: colors.textMuted },
  levelManage: { color: INK, fontWeight: '600' },
  levelOff: { color: '#B5B3AA' },
});
