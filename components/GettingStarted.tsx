import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../lib/auth-context';
import { supabase } from '../lib/supabase';
import { getAppLocale } from '../lib/translations';
import { colors, fontSize, radius, spacing } from '../lib/theme';

// « Pour bien démarrer » on the home page, for owners and admins: four
// steps, ticked from the data itself (no manual checking). Hidden once all
// four are done, or for good once closed: the choice is kept on the user
// (auth metadata, every device), and on the device for an instant answer.

const COPY = {
  fr: {
    title: 'Pour bien démarrer',
    progress: '{n} sur 4',
    close: 'Masquer',
    profile: 'Profil d’entreprise complété',
    profileSub: 'Adresse, contact et TVA sur vos documents.',
    devis: 'Créer votre premier devis',
    devisSub: 'Avec votre logo et vos couleurs, prêt à envoyer.',
    iban: 'Ajouter l’IBAN pour les factures QR',
    ibanSub: 'Le devis n’en a pas besoin ; la facture QR, oui.',
    team: 'Inviter votre équipe',
    teamSub: 'Chacun voit son planning et ses chantiers.',
  },
  de: {
    title: 'Für einen guten Start',
    progress: '{n} von 4',
    close: 'Ausblenden',
    profile: 'Firmenprofil vervollständigt',
    profileSub: 'Adresse, Kontakt und MWST auf Ihren Dokumenten.',
    devis: 'Erste Offerte erstellen',
    devisSub: 'Mit Ihrem Logo und Ihren Farben, bereit zum Versand.',
    iban: 'IBAN für QR-Rechnungen hinzufügen',
    ibanSub: 'Die Offerte braucht sie nicht, die QR-Rechnung schon.',
    team: 'Ihr Team einladen',
    teamSub: 'Alle sehen ihre Planung und ihre Baustellen.',
  },
  it: {
    title: 'Per iniziare bene',
    progress: '{n} di 4',
    close: 'Nascondere',
    profile: 'Profilo aziendale completato',
    profileSub: 'Indirizzo, contatto e IVA sui documenti.',
    devis: 'Creare il primo preventivo',
    devisSub: 'Con il suo logo e i suoi colori, pronto da inviare.',
    iban: 'Aggiungere l’IBAN per le fatture QR',
    ibanSub: 'Il preventivo non ne ha bisogno, la fattura QR sì.',
    team: 'Invitare il team',
    teamSub: 'Ognuno vede la sua pianificazione e i suoi cantieri.',
  },
};

const STORAGE_KEY = 'opus:getting-started-closed:';

export function GettingStarted() {
  const { organization, role, user } = useAuth();
  const router = useRouter();
  const l = getAppLocale();
  const c = COPY[l === 'de' || l === 'it' ? l : 'fr'];
  const [state, setState] = useState<{ devis: boolean; team: boolean } | null>(null);
  const [closed, setClosed] = useState(true);
  const manager = role === 'owner' || role === 'admin';
  const orgId = organization?.id;

  useFocusEffect(
    useCallback(() => {
      if (!orgId || !manager) return;
      let alive = true;
      const closedOnAccount = ((user?.user_metadata?.getting_started_closed as string[] | undefined) ?? []).includes(orgId);
      AsyncStorage.getItem(STORAGE_KEY + orgId)
        .then((v) => alive && setClosed(closedOnAccount || !!v))
        .catch(() => alive && setClosed(closedOnAccount));
      Promise.all([
        supabase.from('devis').select('id', { count: 'exact', head: true }).eq('organization_id', orgId),
        supabase.from('organization_members').select('id', { count: 'exact', head: true }).eq('organization_id', orgId),
        supabase.from('organization_invites').select('id', { count: 'exact', head: true }).eq('organization_id', orgId),
      ]).then(([d, m, i]) => {
        if (!alive) return;
        setState({ devis: (d.count ?? 0) > 0, team: (m.count ?? 0) > 1 || (i.count ?? 0) > 0 });
      });
      return () => {
        alive = false;
      };
    }, [orgId, manager, user]),
  );

  if (!organization || !manager || closed || !state) return null;

  const profileDone = !!(organization.street && organization.postal_code && organization.locality && organization.email && organization.phone);
  const steps = [
    { key: 'profile', done: profileDone, title: c.profile, sub: c.profileSub, icon: 'briefcase' as const, go: '/(app)/compte/entreprise' },
    { key: 'devis', done: state.devis, title: c.devis, sub: c.devisSub, icon: 'file-plus' as const, go: '/(app)/devis/new' },
    { key: 'iban', done: !!organization.iban, title: c.iban, sub: c.ibanSub, icon: 'credit-card' as const, go: '/(app)/compte/entreprise' },
    { key: 'team', done: state.team, title: c.team, sub: c.teamSub, icon: 'user-plus' as const, go: '/(app)/compte/equipe' },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

  function close() {
    setClosed(true);
    if (!orgId) return;
    AsyncStorage.setItem(STORAGE_KEY + orgId, '1').catch(() => {});
    const prev = (user?.user_metadata?.getting_started_closed as string[] | undefined) ?? [];
    if (!prev.includes(orgId)) supabase.auth.updateUser({ data: { getting_started_closed: [...prev, orgId] } }).catch(() => {});
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>{c.title}</Text>
        <Text style={styles.progress}>{c.progress.replace('{n}', String(doneCount))}</Text>
        <View style={{ flex: 1 }} />
        <Pressable onPress={close} hitSlop={8} accessibilityLabel={c.close}>
          <Feather name="x" size={16} color={colors.textMuted} />
        </Pressable>
      </View>
      <View style={styles.bar}>
        <View style={[styles.barFill, { width: `${(doneCount / steps.length) * 100}%` }]} />
      </View>
      {steps.map((s, i) => (
        <Pressable
          key={s.key}
          disabled={s.done}
          onPress={() => router.push(s.go as any)}
          style={({ hovered }: any) => [styles.row, i === steps.length - 1 && { borderBottomWidth: 0 }, hovered && !s.done && styles.rowHover]}
        >
          <View style={[styles.check, s.done && styles.checkDone]}>
            {s.done ? <Feather name="check" size={13} color="#fff" /> : <Feather name={s.icon} size={13} color={colors.primary} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, s.done && styles.rowTitleDone]}>{s.title}</Text>
            {!s.done ? <Text style={styles.rowSub}>{s.sub}</Text> : null}
          </View>
          {!s.done ? <Feather name="chevron-right" size={16} color={colors.textMuted} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs, marginBottom: spacing.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { fontSize: fontSize.md, fontWeight: '700', color: colors.text },
  progress: { fontSize: fontSize.xs, color: colors.textMuted, fontWeight: '600' },
  bar: { height: 4, borderRadius: 2, backgroundColor: colors.surfaceAlt, marginTop: spacing.sm, marginBottom: spacing.xs, overflow: 'hidden' },
  barFill: { height: 4, backgroundColor: colors.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowHover: { backgroundColor: colors.surfaceAlt },
  check: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  checkDone: { backgroundColor: colors.success },
  rowTitle: { fontSize: fontSize.md, color: colors.text, fontWeight: '600' },
  rowTitleDone: { color: colors.textMuted, textDecorationLine: 'line-through', fontWeight: '400' },
  rowSub: { fontSize: fontSize.sm, color: colors.textMuted, marginTop: 2 },
});
