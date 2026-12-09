import { createElement, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Headline, Hover } from './Primitives';
import { useSiteLayout } from './Sections';
import { useSiteLocale } from './SiteNav';
import { usePlanFigures } from './PricingPage';
import type { SiteLocale } from '../../lib/site/copy';
import type { PlanId } from '../../lib/site/pricing';
import { sans, site } from '../../lib/siteTheme';

// "Un prix pour toute l'équipe" : Cantia is billed per company (up to 3, 10
// or 25 people), most construction software is billed per user. The slider
// compares the two for a team size. The per-user reference is a generic
// market example (CHF 35.– per person and month, the middle of what Swiss
// construction software charged in December 2026: 24 to 49), never a named
// competitor.

export const PER_USER_REFERENCE = 35;
const MAX_PEOPLE = 25;
const PLAN_ORDER: PlanId[] = ['solo', 'equipe', 'pro'];

type Copy = {
  titlePlain: string;
  titleAccent: string;
  text: string;
  question: string;
  people: (n: number) => string;
  cantia: string;
  plan: (name: string, max: number) => string;
  other: string;
  otherDetail: (n: number) => string;
  perMonth: string;
  save: (amount: string) => string;
  saveSmall: string;
  footnote: string;
  heroLine: (from: string) => string;
  perPerson: (amount: string, max: number) => string;
  planNames: Record<PlanId, string>;
};

const COPY: Record<SiteLocale, Copy> = {
  fr: {
    titlePlain: 'Un prix pour toute l’équipe.',
    titleAccent: 'Pas par personne.',
    text: 'Chaque ouvrier saisit ses heures et ses rapports sur Cantia sans coûter un abonnement de plus. Vous payez pour l’entreprise, pas pour chaque compte.',
    question: 'Combien êtes-vous dans l’équipe ?',
    people: (n) => (n === 1 ? '1 personne' : `${n} personnes`),
    cantia: 'Cantia',
    plan: (name, max) => `Formule ${name}, jusqu’à ${max} personnes`,
    other: 'Un logiciel facturé par personne',
    otherDetail: (n) => `${n} × CHF ${PER_USER_REFERENCE}.–`,
    perMonth: '/ mois',
    save: (a) => `Vous économisez CHF ${a}.– par an.`,
    saveSmall: 'Seul, la différence est faible. Dès la deuxième personne, chaque compte en plus est gratuit.',
    footnote: `Exemple de comparaison : un logiciel facturé CHF ${PER_USER_REFERENCE}.– par personne et par mois, un prix courant pour les logiciels de chantier en Suisse. Prix Cantia en facturation mensuelle, hors TVA.`,
    heroLine: (from) => `Prix par entreprise, pas par personne · dès CHF ${from}.– / mois`,
    perPerson: (a, max) => `soit CHF ${a} par personne, à ${max}`,
    planNames: { solo: 'Essentiel', equipe: 'Équipe', pro: 'Entreprise' },
  },
  de: {
    titlePlain: 'Ein Preis für das ganze Team.',
    titleAccent: 'Nicht pro Person.',
    text: 'Jeder Mitarbeiter erfasst seine Stunden und Rapporte in Cantia, ohne ein weiteres Abo zu kosten. Sie zahlen für das Unternehmen, nicht für jedes Konto.',
    question: 'Wie viele sind Sie im Team?',
    people: (n) => (n === 1 ? '1 Person' : `${n} Personen`),
    cantia: 'Cantia',
    plan: (name, max) => `Abo ${name}, bis zu ${max} Personen`,
    other: 'Eine Software mit Preis pro Person',
    otherDetail: (n) => `${n} × CHF ${PER_USER_REFERENCE}.–`,
    perMonth: '/ Monat',
    save: (a) => `Sie sparen CHF ${a}.– pro Jahr.`,
    saveSmall: 'Allein ist der Unterschied klein. Ab der zweiten Person ist jedes weitere Konto gratis.',
    footnote: `Vergleichsbeispiel: eine Software zu CHF ${PER_USER_REFERENCE}.– pro Person und Monat, ein üblicher Preis für Bausoftware in der Schweiz. Preise von Cantia bei monatlicher Abrechnung, exkl. MWST.`,
    heroLine: (from) => `Preis pro Unternehmen, nicht pro Person · ab CHF ${from}.– / Monat`,
    perPerson: (a, max) => `also CHF ${a} pro Person, bei ${max}`,
    planNames: { solo: 'Essentiel', equipe: 'Team', pro: 'Entreprise' },
  },
  it: {
    titlePlain: 'Un prezzo per tutta la squadra.',
    titleAccent: 'Non per persona.',
    text: 'Ogni operaio registra ore e rapporti su Cantia senza costare un abbonamento in più. Pagate per l’azienda, non per ogni account.',
    question: 'In quanti siete nella squadra?',
    people: (n) => (n === 1 ? '1 persona' : `${n} persone`),
    cantia: 'Cantia',
    plan: (name, max) => `Piano ${name}, fino a ${max} persone`,
    other: 'Un software con prezzo per persona',
    otherDetail: (n) => `${n} × CHF ${PER_USER_REFERENCE}.–`,
    perMonth: '/ mese',
    save: (a) => `Risparmiate CHF ${a}.– all’anno.`,
    saveSmall: 'Da soli la differenza è piccola. Dalla seconda persona, ogni account in più è gratuito.',
    footnote: `Esempio di confronto: un software a CHF ${PER_USER_REFERENCE}.– per persona e al mese, un prezzo comune per i software di cantiere in Svizzera. Prezzi Cantia con fatturazione mensile, IVA esclusa.`,
    heroLine: (from) => `Prezzo per azienda, non per persona · da CHF ${from}.– / mese`,
    perPerson: (a, max) => `cioè CHF ${a} a persona, in ${max}`,
    planNames: { solo: 'Essentiel', equipe: 'Team', pro: 'Entreprise' },
  },
};

function group(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '’');
}

function money(n: number): string {
  return Number.isInteger(n) ? `${group(n)}.–` : n.toFixed(2);
}

export function teamPriceCopy(locale: SiteLocale) {
  return COPY[locale];
}

// "soit CHF 7.90 par personne à 10", under each plan's price on /tarifs.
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
      <Feather name="users" size={small ? 12 : 13} color={site.copper} />
      <Text style={[sans, { fontSize: small ? 11 : 12, color: site.muted }]}>{COPY[locale].heroLine(group(figures.solo.monthly))}</Text>
    </View>
  );
}

export function TeamPrice({ initial = 6, showTitle = true }: { initial?: number; showTitle?: boolean }) {
  const locale = useSiteLocale();
  const c = COPY[locale];
  const { phone, h2Size } = useSiteLayout();
  const figures = usePlanFigures();
  const [n, setN] = useState(initial);

  const planId = PLAN_ORDER.find((id) => figures[id].members >= n) ?? 'pro';
  const plan = figures[planId];
  const other = n * PER_USER_REFERENCE;
  const yearlySaving = (other - plan.monthly) * 12;
  const set = (v: number) => setN(Math.max(1, Math.min(MAX_PEOPLE, v)));

  return (
    <View>
      {showTitle ? (
        <View style={[styles.head, phone && { flexDirection: 'column', alignItems: 'flex-start', gap: 17, marginBottom: 27 }]}>
          <Headline plain={c.titlePlain} accent={c.titleAccent} size={h2Size} style={{ flexShrink: 1 }} />
          <Text style={[sans, styles.headText, phone && { fontSize: 14, maxWidth: '100%' }]}>{c.text}</Text>
        </View>
      ) : null}

      <View style={[styles.card, phone && { padding: 20 }]}>
        <View style={[styles.questionRow, phone && { flexDirection: 'column', alignItems: 'flex-start', gap: 10 }]}>
          <Text style={[sans, styles.question]}>{c.question}</Text>
          <View style={styles.stepper}>
            <StepButton icon="minus" label="−" onPress={() => set(n - 1)} disabled={n <= 1} />
            <Text style={[sans, styles.count, { fontVariant: ['tabular-nums'] }]} aria-live="polite">
              {c.people(n)}
            </Text>
            <StepButton icon="plus" label="+" onPress={() => set(n + 1)} disabled={n >= MAX_PEOPLE} />
          </View>
        </View>

        {Platform.OS === 'web' ? (
          <View style={{ marginTop: 18 }}>
            {createElement('input', {
              type: 'range',
              min: 1,
              max: MAX_PEOPLE,
              step: 1,
              value: n,
              'aria-label': c.question,
              onChange: (e: any) => set(Number(e.target.value)),
              style: { width: '100%', accentColor: site.copper, cursor: 'pointer', margin: 0, height: 24 },
            })}
            <View style={styles.scale}>
              {[1, 5, 10, 15, 20, 25].map((v) => (
                <Text key={v} style={[sans, styles.scaleText]}>{v}</Text>
              ))}
            </View>
          </View>
        ) : null}

        <View style={[styles.compare, phone && { flexDirection: 'column' }]}>
          <View style={[styles.box, styles.boxCantia]}>
            <Text style={[sans, styles.boxLabel, { color: site.copper }]}>{c.cantia}</Text>
            <View style={styles.priceRow}>
              <Text style={[sans, styles.priceSmall]}>CHF</Text>
              <Text style={[sans, styles.price, { fontVariant: ['tabular-nums'] }]}>{money(plan.monthly)}</Text>
              <Text style={[sans, styles.priceSmall, { color: site.muted }]}>{c.perMonth}</Text>
            </View>
            <Text style={[sans, styles.boxDetail]}>{c.plan(c.planNames[planId], plan.members)}</Text>
          </View>
          <View style={styles.box}>
            <Text style={[sans, styles.boxLabel]}>{c.other}</Text>
            <View style={styles.priceRow}>
              <Text style={[sans, styles.priceSmall, { color: site.muted }]}>CHF</Text>
              <Text style={[sans, styles.price, { color: site.muted, fontVariant: ['tabular-nums'] }]}>{money(other)}</Text>
              <Text style={[sans, styles.priceSmall, { color: site.muted }]}>{c.perMonth}</Text>
            </View>
            <Text style={[sans, styles.boxDetail]}>{c.otherDetail(n)}</Text>
          </View>
        </View>

        <View style={[styles.saving, yearlySaving <= 0 && { backgroundColor: '#f2f0ea' }]}>
          {yearlySaving > 0 ? (
            <Text style={[sans, styles.savingText]}>{c.save(group(yearlySaving))}</Text>
          ) : (
            <Text style={[sans, styles.savingSmall]}>{c.saveSmall}</Text>
          )}
        </View>
      </View>
      <Text style={[sans, styles.footnote]}>{c.footnote}</Text>
    </View>
  );
}

function StepButton({ icon, label, onPress, disabled }: { icon: 'minus' | 'plus'; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Hover onPress={disabled ? undefined : onPress} accessibilityRole="button" aria-label={label} base={[styles.step, disabled && { opacity: 0.35 }]} hover={disabled ? undefined : { borderColor: site.copper }}>
      <Feather name={icon} size={14} color={site.ink} />
    </Hover>
  );
}

const styles = StyleSheet.create({
  heroLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 40, marginBottom: 38 },
  headText: { fontSize: 15, color: site.muted, lineHeight: 26, maxWidth: 420 },
  card: { backgroundColor: site.white, borderWidth: 1, borderColor: site.line, borderRadius: 10, padding: 32 },
  questionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 20 },
  question: { fontSize: 17, fontWeight: '500', color: site.ink, letterSpacing: -0.3 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  step: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: site.line, alignItems: 'center', justifyContent: 'center', backgroundColor: site.white },
  count: { fontSize: 15, fontWeight: '600', color: site.ink, minWidth: 96, textAlign: 'center' },
  scale: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  scaleText: { fontSize: 10, color: '#8a8e82' },
  compare: { flexDirection: 'row', gap: 16, marginTop: 26 },
  box: { flex: 1, borderWidth: 1, borderColor: site.line, borderRadius: 8, padding: 22, backgroundColor: site.bg },
  boxCantia: { borderColor: site.copper, backgroundColor: site.white },
  boxLabel: { fontSize: 12, fontWeight: '600', color: site.muted, letterSpacing: 0.1 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 12 },
  price: { fontSize: 40, lineHeight: 48, letterSpacing: -1.5, color: site.ink },
  priceSmall: { fontSize: 11, color: site.ink },
  boxDetail: { fontSize: 12, color: site.muted, marginTop: 6 },
  saving: { marginTop: 16, borderRadius: 8, backgroundColor: '#f8f1e8', paddingVertical: 16, paddingHorizontal: 22 },
  savingText: { fontSize: 18, fontWeight: '600', color: site.copper, letterSpacing: -0.3 },
  savingSmall: { fontSize: 13, color: site.muted, lineHeight: 20 },
  footnote: { fontSize: 11, color: '#6f7566', marginTop: 14, lineHeight: 18, maxWidth: 760 },
});
