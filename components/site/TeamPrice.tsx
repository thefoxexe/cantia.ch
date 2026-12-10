import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Hover } from './Primitives';
import { SectionHead, useSiteLayout } from './Sections';
import { useSiteLocale } from './SiteNav';
import { usePlanFigures } from './PricingPage';
import type { SiteLocale } from '../../lib/site/copy';
import type { PlanId } from '../../lib/site/pricing';
import { sans, site } from '../../lib/siteTheme';

// "Un prix pour toute l'équipe" : Cantia is billed per company (up to 3, 10
// or 25 people), most construction software is billed per user. The block
// shows a team screen where every member is "included", next to what the
// same team would cost per user. The per-user reference is a generic market
// example (CHF 35.– per person and month, the middle of what Swiss
// construction software charged in December 2026: 24 to 49), never a named
// competitor.

export const PER_USER_REFERENCE = 35;
const MAX_PEOPLE = 25;
const PLAN_ORDER: PlanId[] = ['solo', 'equipe', 'pro'];
const NAMES = ['Lucie Martin', 'Lucas Meyer', 'Julie Duc', 'Sarah Rey', 'Marco Rossi'];

type Copy = {
  titlePlain: string;
  titleAccent: string;
  text: string;
  members: string;
  places: (plan: string, n: number, max: number) => string;
  roles: string[];
  included: string;
  more: (k: number) => string;
  add: string;
  remove: string;
  forTeam: (n: number) => string;
  other: string;
  cantia: (plan: string) => string;
  perMonth: string;
  saving: string;
  perYear: (a: string) => string;
  savingSmall: string;
  footnote: string;
  heroLine: (from: string) => string;
  perPerson: (amount: string, max: number) => string;
  planNames: Record<PlanId, string>;
};

const COPY: Record<SiteLocale, Copy> = {
  fr: {
    titlePlain: 'Un prix pour toute l’équipe.',
    titleAccent: 'Pas par personne.',
    text: 'Ajoutez vos ouvriers, vos apprentis et votre secrétariat. Chez Cantia, chaque membre est inclus dans la formule.',
    members: 'Membres de l’équipe',
    places: (p, n, m) => `Formule ${p} · ${n} sur ${m} places`,
    roles: ['Patronne', 'Chef d’équipe', 'Administration', 'Ouvrière', 'Ouvrier'],
    included: 'Inclus',
    more: (k) => (k > 1 ? `et ${k} autres membres inclus` : 'et 1 autre membre inclus'),
    add: 'Ajouter un membre',
    remove: 'Retirer un membre',
    forTeam: (n) => (n > 1 ? `Pour une équipe de ${n} personnes` : 'Pour une personne seule'),
    other: 'Logiciel facturé par personne',
    cantia: (p) => `Cantia, formule ${p}`,
    perMonth: 'par mois, pour toute l’équipe',
    saving: 'Votre économie',
    perYear: (a) => `CHF ${a}.– par an`,
    savingSmall: 'Dès la deuxième personne, chaque membre en plus est gratuit.',
    footnote: `Comparaison avec un logiciel facturé CHF ${PER_USER_REFERENCE}.– par personne et par mois, un prix courant pour les logiciels de chantier en Suisse. Prix Cantia en facturation mensuelle.`,
    heroLine: (from) => `Prix par entreprise, pas par personne · dès CHF\u00a0${from}.–\u2060\u00a0/\u00a0mois`,
    perPerson: (a, max) => `soit CHF ${a} par personne, à ${max}`,
    planNames: { solo: 'Essentiel', equipe: 'Équipe', pro: 'Entreprise' },
  },
  de: {
    titlePlain: 'Ein Preis für das ganze Team.',
    titleAccent: 'Nicht pro Person.',
    text: 'Fügen Sie Ihre Mitarbeiter, Lernenden und Ihr Sekretariat hinzu. Bei Cantia ist jedes Mitglied im Abo inbegriffen.',
    members: 'Teammitglieder',
    places: (p, n, m) => `Abo ${p} · ${n} von ${m} Plätzen`,
    roles: ['Inhaberin', 'Vorarbeiter', 'Administration', 'Mitarbeiterin', 'Mitarbeiter'],
    included: 'Inbegriffen',
    more: (k) => (k > 1 ? `und ${k} weitere Mitglieder inbegriffen` : 'und 1 weiteres Mitglied inbegriffen'),
    add: 'Mitglied hinzufügen',
    remove: 'Mitglied entfernen',
    forTeam: (n) => (n > 1 ? `Für ein Team von ${n} Personen` : 'Für eine Person allein'),
    other: 'Software mit Preis pro Person',
    cantia: (p) => `Cantia, Abo ${p}`,
    perMonth: 'pro Monat, für das ganze Team',
    saving: 'Ihre Ersparnis',
    perYear: (a) => `CHF ${a}.– pro Jahr`,
    savingSmall: 'Ab der zweiten Person ist jedes weitere Mitglied gratis.',
    footnote: `Vergleich mit einer Software zu CHF ${PER_USER_REFERENCE}.– pro Person und Monat, ein üblicher Preis für Bausoftware in der Schweiz. Preise von Cantia bei monatlicher Abrechnung.`,
    heroLine: (from) => `Preis pro Unternehmen, nicht pro Person · ab CHF\u00a0${from}.–\u2060\u00a0/\u00a0Monat`,
    perPerson: (a, max) => `also CHF ${a} pro Person, bei ${max}`,
    planNames: { solo: 'Essentiel', equipe: 'Team', pro: 'Entreprise' },
  },
  it: {
    titlePlain: 'Un prezzo per tutta la squadra.',
    titleAccent: 'Non per persona.',
    text: 'Aggiungete operai, apprendisti e segreteria. Con Cantia ogni membro è incluso nel piano.',
    members: 'Membri della squadra',
    places: (p, n, m) => `Piano ${p} · ${n} posti su ${m}`,
    roles: ['Titolare', 'Caposquadra', 'Amministrazione', 'Operaia', 'Operaio'],
    included: 'Incluso',
    more: (k) => (k > 1 ? `e altri ${k} membri inclusi` : 'e 1 altro membro incluso'),
    add: 'Aggiungi un membro',
    remove: 'Togli un membro',
    forTeam: (n) => (n > 1 ? `Per una squadra di ${n} persone` : 'Per una persona sola'),
    other: 'Software con prezzo per persona',
    cantia: (p) => `Cantia, piano ${p}`,
    perMonth: 'al mese, per tutta la squadra',
    saving: 'Il vostro risparmio',
    perYear: (a) => `CHF ${a}.– all’anno`,
    savingSmall: 'Dalla seconda persona, ogni membro in più è gratuito.',
    footnote: `Confronto con un software a CHF ${PER_USER_REFERENCE}.– per persona e al mese, un prezzo comune per i software di cantiere in Svizzera. Prezzi Cantia con fatturazione mensile.`,
    heroLine: (from) => `Prezzo per azienda, non per persona · da CHF\u00a0${from}.–\u2060\u00a0/\u00a0mese`,
    perPerson: (a, max) => `cioè CHF ${a} a persona, in ${max}`,
    planNames: { solo: 'Essentiel', equipe: 'Team', pro: 'Entreprise' },
  },
};

const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '’');
const initials = (name: string) => name.split(' ').map((w) => w[0]).join('');

// "soit CHF 7.90 par personne, à 10", under each plan's price on /tarifs.
export function perPersonLine(locale: SiteLocale, monthly: number, members: number): string {
  const v = Math.round((monthly / members) * 100) / 100;
  return COPY[locale].perPerson(Number.isInteger(v) ? `${v}.–` : v.toFixed(2), members);
}

// The short line under the hero's main button.
export function TeamPriceHeroLine({ small }: { small?: boolean }) {
  const locale = useSiteLocale();
  const figures = usePlanFigures();
  return (
    <View style={styles.heroLine}>
      <Feather name="users" size={small ? 13 : 14} color={site.copper} />
      <Text style={[sans, { fontSize: small ? 13 : 14, color: site.ink, fontWeight: '500', flexShrink: 1 }]}>
        {(() => {
          // The price after the last « · » never splits across two lines.
          const line = COPY[locale].heroLine(group(figures.solo.monthly));
          const cut = line.lastIndexOf(' · ');
          if (cut < 0) return line;
          return (
            <>
              {line.slice(0, cut + 3)}
              <Text style={{ whiteSpace: 'nowrap' } as any}>{line.slice(cut + 3)}</Text>
            </>
          );
        })()}
      </Text>
    </View>
  );
}

export function TeamPrice({ showTitle = true }: { showTitle?: boolean }) {
  const locale = useSiteLocale();
  const c = COPY[locale];
  const { phone } = useSiteLayout();
  const figures = usePlanFigures();
  const [n, setN] = useState(6);
  const set = (v: number) => setN(Math.max(1, Math.min(MAX_PEOPLE, v)));

  const planId = PLAN_ORDER.find((id) => figures[id].members >= n) ?? 'pro';
  const plan = figures[planId];
  const planName = c.planNames[planId];
  const other = n * PER_USER_REFERENCE;
  const saving = (other - plan.monthly) * 12;
  const shown = NAMES.slice(0, Math.min(n, NAMES.length));

  return (
    <View>
      {showTitle ? <SectionHead eyebrow="" plain={c.titlePlain} accent={c.titleAccent} text={c.text} /> : null}
      <View style={phone ? { gap: 30 } : { flexDirection: 'row', gap: 64, alignItems: 'center' }}>
        <View style={[styles.card, phone ? undefined : { width: 440 }]}>
          <View style={styles.cardHead}>
            <View style={{ flex: 1 }}>
              <Text style={[sans, styles.cardTitle]}>{c.members}</Text>
              <Text style={[sans, styles.cardSub]}>{c.places(planName, n, plan.members)}</Text>
            </View>
            <View style={styles.stepper}>
              <Step icon="minus" label={c.remove} onPress={() => set(n - 1)} off={n <= 1} />
              <Text style={[sans, styles.stepN]} aria-live="polite">
                {n}
              </Text>
              <Step icon="plus" label={c.add} onPress={() => set(n + 1)} off={n >= MAX_PEOPLE} />
            </View>
          </View>
          <View style={styles.meter}>
            <View style={[styles.meterFill, { width: `${(n / plan.members) * 100}%` }]} />
          </View>
          <View style={{ paddingVertical: 6 }}>
            {shown.map((name, i) => (
              <View key={name} style={styles.member}>
                <View style={styles.avatar}>
                  <Text style={[sans, styles.avatarText]}>{initials(name)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[sans, styles.memberName]}>{name}</Text>
                  <Text style={[sans, styles.memberRole]}>{c.roles[i]}</Text>
                </View>
                <View style={styles.included}>
                  <Feather name="check" size={12} color={site.muted} />
                  <Text style={[sans, styles.includedText]}>{c.included}</Text>
                </View>
              </View>
            ))}
            {n > NAMES.length ? <Text style={[sans, styles.more]}>{c.more(n - NAMES.length)}</Text> : null}
          </View>
          <Hover onPress={n < MAX_PEOPLE ? () => set(n + 1) : undefined} accessibilityRole="button" base={[styles.add, n >= MAX_PEOPLE && { opacity: 0.5 }]} hover={n < MAX_PEOPLE ? { backgroundColor: '#f3eee6' } : undefined}>
            <Feather name="user-plus" size={15} color={site.copper} />
            <Text style={[sans, styles.addText]}>{c.add}</Text>
            <Text style={[sans, styles.addPrice]}>CHF 0.–</Text>
          </Hover>
        </View>

        <View style={phone ? undefined : { flex: 1, minWidth: 0, maxWidth: 480 }}>
          <Text style={[sans, styles.sumLabel]}>{c.forTeam(n)}</Text>
          <View style={styles.sumRow}>
            <Text style={[sans, styles.sumName, { color: site.muted }]}>{c.other}</Text>
            <Text style={[sans, styles.sumValue, { color: site.muted, textDecorationLine: saving > 0 ? 'line-through' : 'none' }]}>CHF {group(other)}.–</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={[sans, styles.sumName]}>{c.cantia(planName)}</Text>
            <Text style={[sans, styles.sumValue]}>CHF {group(plan.monthly)}.–</Text>
          </View>
          <Text style={[sans, styles.sumPer]}>{c.perMonth}</Text>
          <View style={styles.saveBox}>
            {saving > 0 ? (
              <>
                <Text style={[sans, styles.saveLabel]}>{c.saving}</Text>
                <Text style={[sans, styles.saveValue, phone && { fontSize: 24 }]}>{c.perYear(group(saving))}</Text>
              </>
            ) : (
              <Text style={[sans, styles.saveLabel, { color: site.ink }]}>{c.savingSmall}</Text>
            )}
          </View>
        </View>
      </View>
      <Text style={[sans, styles.note]}>{c.footnote}</Text>
    </View>
  );
}

function Step({ icon, label, onPress, off }: { icon: 'minus' | 'plus'; label: string; onPress: () => void; off: boolean }) {
  return (
    <Hover onPress={off ? undefined : onPress} accessibilityRole="button" aria-label={label} base={[styles.step, off && { opacity: 0.35 }]} hover={off ? undefined : { backgroundColor: '#f3eee6' }}>
      <Feather name={icon} size={14} color={site.ink} />
    </Hover>
  );
}

const styles = StyleSheet.create({
  heroLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  card: { backgroundColor: site.white, borderRadius: 12, borderWidth: 1, borderColor: site.line, overflow: 'hidden', boxShadow: '0 24px 50px rgba(86,58,34,0.10), 0 2px 6px rgba(86,58,34,0.05)' } as object,
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 22, paddingTop: 20, paddingBottom: 14 },
  cardTitle: { fontSize: 15, fontWeight: '600', color: site.ink, letterSpacing: -0.2 },
  cardSub: { fontSize: 12, color: site.muted, marginTop: 3 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: site.line, borderRadius: 999, padding: 3 },
  stepN: { fontSize: 13, fontWeight: '600', color: site.ink, minWidth: 22, textAlign: 'center', fontVariant: ['tabular-nums'] },
  step: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  meter: { height: 4, marginHorizontal: 22, borderRadius: 2, backgroundColor: '#eeebe3', overflow: 'hidden', marginBottom: 8 },
  meterFill: { height: 4, borderRadius: 2, backgroundColor: site.copper },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingVertical: 9 },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#f3ebe1', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: site.copper, fontSize: 11, fontWeight: '600', letterSpacing: 0.3 },
  memberName: { fontSize: 13, fontWeight: '500', color: site.ink },
  memberRole: { fontSize: 11, color: site.muted, marginTop: 1 },
  included: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  includedText: { fontSize: 12, color: site.muted },
  more: { fontSize: 12, color: site.muted, paddingHorizontal: 22, paddingTop: 4, paddingBottom: 6 },
  add: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 14, marginBottom: 14, marginTop: 4, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: '#d8cdbd' },
  addText: { flex: 1, fontSize: 13, fontWeight: '600', color: site.ink },
  addPrice: { fontSize: 13, fontWeight: '600', color: site.copper },
  sumLabel: { fontSize: 13, color: site.muted, marginBottom: 14 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 16, paddingVertical: 14, borderTopWidth: 1, borderTopColor: site.line },
  sumName: { fontSize: 15, color: site.ink, flex: 1 },
  sumValue: { fontSize: 22, fontWeight: '500', color: site.ink, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  sumPer: { fontSize: 12, color: site.muted, textAlign: 'right', marginTop: -6 },
  saveBox: { marginTop: 22, backgroundColor: '#f8f1e8', borderRadius: 10, paddingVertical: 18, paddingHorizontal: 20 },
  saveLabel: { fontSize: 13, color: site.muted, lineHeight: 20 },
  saveValue: { fontSize: 28, fontWeight: '600', color: site.copper, letterSpacing: -0.8, marginTop: 4 },
  note: { fontSize: 11, color: site.muted, lineHeight: 17, marginTop: 26, maxWidth: 760 },
});
