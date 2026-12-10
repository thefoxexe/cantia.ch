import { StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSiteLocale } from './SiteNav';
import { usePlanFigures } from './PricingPage';
import { SwissFlag } from './SwissVisuals';
import type { SiteLocale } from '../../lib/site/copy';
import { sans, site } from '../../lib/siteTheme';

// Hero helpers: what Cantia does as a row of chips, then three facts a
// visitor takes in at a glance (trial, price, where the data lives).

type FeatherName = React.ComponentProps<typeof Feather>['name'];

const MODULES: Record<SiteLocale, { icon: FeatherName; label: string }[]> = {
  fr: [
    { icon: 'file-text', label: 'Devis' },
    { icon: 'credit-card', label: 'Factures QR' },
    { icon: 'calendar', label: 'Planning' },
    { icon: 'clock', label: 'Heures' },
    { icon: 'users', label: 'Salaires' },
  ],
  de: [
    { icon: 'file-text', label: 'Offerten' },
    { icon: 'credit-card', label: 'QR-Rechnungen' },
    { icon: 'calendar', label: 'Planung' },
    { icon: 'clock', label: 'Stunden' },
    { icon: 'users', label: 'Löhne' },
  ],
  it: [
    { icon: 'file-text', label: 'Preventivi' },
    { icon: 'credit-card', label: 'Fatture QR' },
    { icon: 'calendar', label: 'Pianificazione' },
    { icon: 'clock', label: 'Ore' },
    { icon: 'users', label: 'Salari' },
  ],
};

const FACTS: Record<SiteLocale, { trial: [string, string]; price: (from: string) => [string, string]; swiss: [string, string] }> = {
  fr: {
    trial: ['14 jours', 'd’essai, rien n’est débité'],
    price: (from) => [`CHF ${from}.–`, 'par mois, par entreprise et non par personne'],
    swiss: ['Zurich', 'vos données restent en Suisse'],
  },
  de: {
    trial: ['14 Tage', 'Testphase, nichts wird belastet'],
    price: (from) => [`CHF ${from}.–`, 'pro Monat, pro Unternehmen statt pro Person'],
    swiss: ['Zürich', 'Ihre Daten bleiben in der Schweiz'],
  },
  it: {
    trial: ['14 giorni', 'di prova, nessun addebito'],
    price: (from) => [`CHF ${from}.–`, 'al mese, per azienda e non per persona'],
    swiss: ['Zurigo', 'i suoi dati restano in Svizzera'],
  },
};

const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '’');

export function ModuleChips({ small }: { small?: boolean }) {
  const locale = useSiteLocale();
  return (
    <View style={styles.chips}>
      {MODULES[locale].map((m) => (
        <View key={m.label} style={[styles.chip, small && styles.chipSmall]}>
          <Feather name={m.icon} size={small ? 13 : 14} color={site.copper} />
          <Text style={[sans, styles.chipText, small && { fontSize: 13 }]}>{m.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function HeroFacts({ small }: { small?: boolean }) {
  const locale = useSiteLocale();
  const figures = usePlanFigures();
  const f = FACTS[locale];
  const items: { icon: React.ReactNode; value: string; label: string }[] = [
    { icon: <Feather name="check-circle" size={small ? 16 : 18} color={site.copper} />, value: f.trial[0], label: f.trial[1] },
    { icon: <Feather name="users" size={small ? 16 : 18} color={site.copper} />, ...pair(f.price(group(figures.solo.monthly))) },
    { icon: <SwissFlag size={small ? 16 : 18} />, value: f.swiss[0], label: f.swiss[1] },
  ];
  return (
    <View style={[styles.facts, small && { gap: 14 }]}>
      {items.map((it) => (
        <View key={it.value} style={[styles.fact, small && styles.factSmall]}>
          <View style={styles.factIcon}>{it.icon}</View>
          <View style={{ flexShrink: 1 }}>
            <Text style={[sans, styles.factValue, small && { fontSize: 17 }]}>{it.value}</Text>
            <Text style={[sans, styles.factLabel, small && { fontSize: 12 }]}>{it.label}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function pair([value, label]: [string, string]) {
  return { value, label };
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: site.white,
    borderWidth: 1,
    borderColor: site.line,
  },
  chipSmall: { paddingVertical: 6, paddingHorizontal: 11 },
  chipText: { fontSize: 14, color: site.ink, fontWeight: '500' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 22 },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, maxWidth: 190 },
  factSmall: { maxWidth: '100%', width: '100%' },
  factIcon: { paddingTop: 3 },
  factValue: { fontSize: 19, color: site.ink, fontWeight: '600', letterSpacing: -0.2 },
  factLabel: { fontSize: 12.5, color: site.muted, lineHeight: 17, marginTop: 1 },
});
