import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import { useTranslation } from '../../lib/translations';
import { colors, fontSize, radius, spacing } from '../../lib/theme';
import type { Project } from '../../lib/types';

// Who to reach for a chantier or mandate, with one-tap shortcuts: the
// client (phone and e-mail from the contact card) and the contact on site
// (from the chantier's card), plus the route to the address.
type Person = { title: string; name: string | null; phone: string | null; email: string | null };

const tel = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

export function ProjectContacts({ project, compact = false }: { project: Project; compact?: boolean }) {
  const { t } = useTranslation();
  const [client, setClient] = useState<{ phone: string | null; email: string | null } | null>(null);

  useEffect(() => {
    if (!project.client_id) return setClient(null);
    supabase
      .from('clients')
      .select('phone, email')
      .eq('id', project.client_id)
      .maybeSingle()
      .then(({ data }) => setClient(data ?? null));
  }, [project.client_id]);

  const people: Person[] = [];
  if (project.client_name || client?.phone || client?.email) {
    people.push({ title: t('chantierHub.client'), name: project.client_name, phone: client?.phone ?? null, email: client?.email ?? null });
  }
  if (project.contact_name || project.contact_phone || project.contact_email) {
    people.push({ title: t('projectInfo.sectionContact'), name: project.contact_name, phone: project.contact_phone, email: project.contact_email });
  }
  if (!people.length && !project.address) return null;

  return (
    <View style={[styles.wrap, compact && { gap: spacing.sm }]}>
      {people.map((p) => (
        <View key={p.title} style={styles.person}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.label}>{p.title}</Text>
            <Text style={styles.name} numberOfLines={1}>
              {p.name || p.phone || p.email}
            </Text>
            {p.phone && p.name ? <Text style={styles.sub}>{p.phone}</Text> : null}
          </View>
          <View style={styles.actions}>
            {p.phone ? <Shortcut icon="phone" label={t('chantierHub.call')} url={tel(p.phone)} /> : null}
            {p.email ? <Shortcut icon="mail" label={t('chantierHub.email')} url={`mailto:${p.email}`} /> : null}
          </View>
        </View>
      ))}
      {project.address ? (
        <View style={styles.person}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.label}>{t('chantierHub.address')}</Text>
            <Text style={styles.name} numberOfLines={2}>
              {project.address}
            </Text>
          </View>
          <View style={styles.actions}>
            <Shortcut icon="navigation" label={t('chantierHub.route')} url={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(project.address)}`} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Shortcut({ icon, label, url }: { icon: keyof typeof Feather.glyphMap; label: string; url: string }) {
  return (
    <Pressable
      onPress={() => Linking.openURL(url).catch(() => {})}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={({ hovered, pressed }: any) => [styles.btn, (hovered || pressed) && styles.btnOn]}
    >
      <Feather name={icon} size={15} color={colors.primary} />
      <Text style={styles.btnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  label: { fontSize: 11, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4 },
  name: { fontSize: fontSize.sm, fontWeight: '600', color: colors.text, marginTop: 2 },
  sub: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 1 },
  actions: { flexDirection: 'row', gap: 6 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.md, backgroundColor: colors.primarySoft },
  btnOn: { opacity: 0.8 },
  btnText: { fontSize: fontSize.xs, fontWeight: '700', color: colors.primary },
});
