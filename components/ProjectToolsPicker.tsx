import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Switch } from './ui';
import { Feather } from '@expo/vector-icons';
import { PROJECT_MODULE_PLAN_GATED, isModuleEnabled, projectModulesFor, type ModuleKey } from '../lib/modules';
import { useTranslation } from '../lib/translations';
import { colors, fontSize, radius, spacing } from '../lib/theme';
import type { Organization, Plan } from '../lib/types';

const ICONS: Partial<Record<ModuleKey, keyof typeof Feather.glyphMap>> = {
  documents: 'folder',
  photos: 'camera',
  metre: 'list',
  gantt: 'bar-chart-2',
  subcontractors: 'briefcase',
  profitability: 'trending-up',
  defects: 'alert-triangle',
};

// The tools every new chantier starts with (each chantier can still switch
// them on or off in its own settings). Building companies also get the site
// tools here, ticked by default.
export function ProjectToolsPicker({
  organization,
  plan,
  value,
  onChange,
  disabled,
}: {
  organization: Pick<Organization, 'trade'> | null;
  plan: Plan | null;
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.panel}>
      {projectModulesFor(organization).map((m, i) => {
        const field = PROJECT_MODULE_PLAN_GATED[m.key];
        const gated = !!field && !!plan && !plan[field];
        const on = !gated && isModuleEnabled(value, m.key);
        const toggle = () => onChange(on ? value.filter((k) => k !== m.key) : [...value, m.key]);
        return (
          <Pressable
            key={m.key}
            disabled={disabled || gated}
            onPress={toggle}
            style={[styles.row, i > 0 && styles.rowSep, gated && { opacity: 0.5 }]}
          >
            <Feather name={ICONS[m.key] ?? 'box'} size={17} color={on ? colors.primary : colors.textMuted} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.label}>{t(`modules.${m.key}.label` as any)}</Text>
              <Text style={styles.desc}>{t(`modules.${m.key}.description` as any)}</Text>
              {gated ? <Text style={[styles.desc, { color: colors.primaryDark }]}>{t('newChantier.modulePlanGatedHint')}</Text> : null}
            </View>
            <Switch value={on} onChange={toggle} disabled={disabled || gated} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: 14, paddingHorizontal: spacing.md },
  rowSep: { borderTopWidth: 1, borderTopColor: colors.border },
  label: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text },
  desc: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2, lineHeight: 17 },
});
