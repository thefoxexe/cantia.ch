import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from '../lib/translations';
import { colors, fontSize, radius, spacing } from '../lib/theme';

// Paramètres › Devis & factures is one entry with two tabs: the look of the
// documents (compte/apparence) and their content (compte/devis).
export function DocSettingsTabs({ active, onBeforeLeave }: { active: 'look' | 'content'; onBeforeLeave?: (go: () => void) => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const tabs = [
    { id: 'look' as const, href: '/(app)/compte/apparence' },
    { id: 'content' as const, href: '/(app)/compte/devis' },
  ];
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const on = tab.id === active;
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (on) return;
              const go = () => router.replace(tab.href as any);
              if (onBeforeLeave) onBeforeLeave(go);
              else go();
            }}
            style={[styles.tab, on && styles.tabOn]}
          >
            <Text style={[styles.text, on && styles.textOn]}>{t(`docSettingsTabs.${tab.id}`)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, alignSelf: 'flex-start', marginBottom: spacing.lg, flexWrap: 'wrap' },
  tab: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.sm },
  tabOn: { backgroundColor: colors.surface, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  text: { fontSize: fontSize.sm, color: colors.textMuted, fontWeight: '500' },
  textOn: { color: colors.text, fontWeight: '600' },
});
