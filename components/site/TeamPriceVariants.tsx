import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { Hover, TextLink } from './Primitives';
import { Callout, SectionHead, useSiteLayout, usePrefix } from './Sections';
import { usePlanFigures } from './PricingPage';
import { PER_USER_REFERENCE } from './TeamPrice';
import type { PlanId } from '../../lib/site/pricing';
import { sans, site } from '../../lib/siteTheme';
import { planHref } from '../../lib/appHost';

// Preview of three ways to show "one price for the whole team" on the
// homepage, built from the site's own blocks (Avant / Avec Cantia lists,
// the five-families row, the callout). French only until one is chosen.

const ORDER: PlanId[] = ['solo', 'equipe', 'pro'];
const NAMES: Record<PlanId, string> = { solo: 'Essentiel', equipe: 'Équipe', pro: 'Entreprise' };
const TEAM = [
  ['Lucie Martin', 'Patronne'],
  ['Lucas Meyer', 'Chef d’équipe'],
  ['Julie Duc', 'Administration'],
  ['Sarah Rey', 'Ouvrière'],
  ['Marco Rossi', 'Ouvrier'],
  ['Tom Favre', 'Apprenti'],
  ['Nina Berset', 'Ouvrière'],
  ['Luca Bianchi', 'Ouvrier'],
  ['Paul Girard', 'Ouvrier'],
  ['Emma Roth', 'Ouvrière'],
  ['Noé Perret', 'Ouvrier'],
  ['Léa Monnier', 'Ouvrière'],
];
const g = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '’');

// 1. Same language as "Les mêmes documents, sans le bricolage": a product
// card on the left (the team screen), Avant / Avec Cantia on the right.
export function TeamPriceTeamCard() {
  const { phone } = useSiteLayout();
  const figures = usePlanFigures();
  const [n, setN] = useState(6);
  const planId = ORDER.find((id) => figures[id].members >= n) ?? 'pro';
  const plan = figures[planId];
  const other = n * PER_USER_REFERENCE;
  const saving = (other - plan.monthly) * 12;
  const shown = TEAM.slice(0, Math.min(n, 5));
  const people = `${n} ${n > 1 ? 'personnes' : 'personne'}`;

  return (
    <View>
      <SectionHead eyebrow="" plain="Un prix pour toute l’équipe." accent="Pas par personne." text="Ajoutez vos ouvriers, vos apprentis et votre secrétariat. Chez Cantia, chaque membre est inclus dans la formule." />
      <View style={phone ? { gap: 30 } : { flexDirection: 'row', gap: 64, alignItems: 'center' }}>
        <View style={[s.card, phone ? undefined : { width: 440 }]}>
          <View style={s.cardHead}>
            <View style={{ flex: 1 }}>
              <Text style={[sans, s.cardTitle]}>Membres de l’équipe</Text>
              <Text style={[sans, s.cardSub]}>Formule {NAMES[planId]} · {n} sur {plan.members} places</Text>
            </View>
            <View style={s.stepper}>
              <Step icon="minus" onPress={() => setN(Math.max(1, n - 1))} off={n <= 1} />
              <Text style={[sans, s.stepN]}>{n}</Text>
              <Step icon="plus" onPress={() => setN(Math.min(25, n + 1))} off={n >= 25} />
            </View>
          </View>
          <View style={s.meter}>
            <View style={[s.meterFill, { width: `${(n / plan.members) * 100}%` }]} />
          </View>
          <View style={{ paddingVertical: 6 }}>
            {shown.map(([name, role]) => (
              <View key={name} style={s.member}>
                <View style={s.avatar}>
                  <Text style={[sans, s.avatarText]}>{name.split(' ').map((w) => w[0]).join('')}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[sans, s.memberName]}>{name}</Text>
                  <Text style={[sans, s.memberRole]}>{role}</Text>
                </View>
                <View style={s.included}>
                  <Feather name="check" size={12} color={site.muted} />
                  <Text style={[sans, s.includedText]}>Inclus</Text>
                </View>
              </View>
            ))}
            {n > 5 ? <Text style={[sans, s.more]}>et {n - 5} {n - 5 > 1 ? 'autres membres inclus' : 'autre membre inclus'}</Text> : null}
          </View>
          <Hover onPress={n < 25 ? () => setN(n + 1) : undefined} accessibilityRole="button" base={s.add} hover={{ backgroundColor: '#f3eee6' }}>
            <Feather name="user-plus" size={15} color={site.copper} />
            <Text style={[sans, s.addText]}>Ajouter un membre</Text>
            <Text style={[sans, s.addPrice]}>CHF 0.–</Text>
          </Hover>
        </View>

        <View style={phone ? undefined : { flex: 1, minWidth: 0, maxWidth: 480 }}>
          <Text style={[sans, s.sumLabel]}>Pour une équipe de {people}</Text>
          <View style={s.sumRow}>
            <Text style={[sans, s.sumName, { color: site.muted }]}>Logiciel facturé par personne</Text>
            <Text style={[sans, s.sumValue, { color: site.muted, textDecorationLine: 'line-through' }]}>CHF {g(other)}.–</Text>
          </View>
          <View style={s.sumRow}>
            <Text style={[sans, s.sumName]}>Cantia, formule {NAMES[planId]}</Text>
            <Text style={[sans, s.sumValue]}>CHF {plan.monthly}.–</Text>
          </View>
          <Text style={[sans, s.sumPer]}>par mois, pour toute l’équipe</Text>
          {saving > 0 ? (
            <View style={s.saveBox}>
              <Text style={[sans, s.saveLabel]}>Votre économie</Text>
              <Text style={[sans, s.saveValue]}>CHF {g(saving)}.– par an</Text>
            </View>
          ) : (
            <View style={s.saveBox}>
              <Text style={[sans, s.saveLabel]}>Dès la deuxième personne, chaque membre en plus est gratuit.</Text>
            </View>
          )}
        </View>
      </View>
      <Text style={[sans, s.note]}>Comparaison avec un logiciel facturé CHF {PER_USER_REFERENCE}.– par personne et par mois, un prix courant pour les logiciels de chantier en Suisse. Prix Cantia en facturation mensuelle.</Text>
    </View>
  );
}

// 2. Same block as the five families: one bordered row, three cells.
export function TeamPriceRow() {
  const { phone, width } = useSiteLayout();
  const figures = usePlanFigures();
  const narrow = width <= 900;
  return (
    <View>
      <SectionHead eyebrow="" plain="Un ouvrier de plus ?" accent="CHF 0.–" text="Cantia se paie par entreprise, pas par personne. Toute l’équipe saisit ses heures et ses rapports, sans abonnement en plus." />
      <View style={[s.row, !phone && { flexDirection: 'row' }]}>
        {ORDER.map((id, i) => {
          const f = figures[id];
          const per = Math.round((f.monthly / f.members) * 100) / 100;
          return (
            <Link key={id} href={planHref(id) as any} asChild>
              <Hover
                accessibilityRole="link"
                hover={{ backgroundColor: '#ede5d8' }}
                base={[s.cell, !phone && { flex: 1, borderRightWidth: i < 2 ? 1 : 0 }, phone && i < 2 && { borderBottomWidth: 1 }, id === 'equipe' && { backgroundColor: site.white }]}
              >
                <View style={s.cellTop}>
                  <Feather name="users" size={18} color={site.copper} />
                  <Text style={[sans, s.cellPlan]}>{NAMES[id]}</Text>
                </View>
                <Text style={[sans, s.cellPeople]}>Jusqu’à {f.members} personnes</Text>
                <View style={s.priceRow}>
                  <Text style={[sans, s.chf]}>CHF</Text>
                  <Text style={[sans, s.price, narrow && { fontSize: 38 }]}>{f.monthly}.–</Text>
                  <Text style={[sans, s.chf, { color: site.muted }]}>/ mois</Text>
                </View>
                <Text style={[sans, s.cellText]}>pour toute l’équipe, soit CHF {Number.isInteger(per) ? `${per}.–` : per.toFixed(2)} par personne</Text>
                <Feather name="arrow-right" size={16} color={site.ink} />
              </Hover>
            </Link>
          );
        })}
      </View>
      <View style={[s.bottom, phone && { flexDirection: 'column', alignItems: 'flex-start', gap: 14 }]}>
        <Text style={[sans, s.small]}>À 10 personnes, un logiciel facturé CHF {PER_USER_REFERENCE}.– par personne coûte CHF {g(10 * PER_USER_REFERENCE)}.– par mois. Chez Cantia : CHF {figures.equipe.monthly}.–.</Text>
        <View>
          <TextLink label="Comparer les formules" href={`${usePrefix()}/tarifs`} />
        </View>
      </View>
    </View>
  );
}

// 3. The lightest: one callout, as used on /tarifs.
export function TeamPriceCallout() {
  const figures = usePlanFigures();
  return (
    <Callout
      strong="Un ouvrier de plus ? CHF 0.–"
      text={`Cantia se paie par entreprise, pas par personne : jusqu’à ${figures.equipe.members} personnes pour CHF ${figures.equipe.monthly}.– par mois, jusqu’à ${figures.pro.members} pour CHF ${figures.pro.monthly}.–. Toute l’équipe saisit ses heures sans abonnement en plus.`}
      link={<TextLink label="Voir les tarifs" href={`${usePrefix()}/tarifs`} />}
    />
  );
}

function Step({ icon, onPress, off }: { icon: 'minus' | 'plus'; onPress: () => void; off: boolean }) {
  return (
    <Hover onPress={off ? undefined : onPress} accessibilityRole="button" aria-label={icon === 'plus' ? 'Ajouter un membre' : 'Retirer un membre'} base={[s.step, off && { opacity: 0.35 }]} hover={off ? undefined : { backgroundColor: '#f3eee6' }}>
      <Feather name={icon} size={14} color={site.ink} />
    </Hover>
  );
}

const s = StyleSheet.create({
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
  saveLabel: { fontSize: 13, color: site.muted },
  saveValue: { fontSize: 28, fontWeight: '600', color: site.copper, letterSpacing: -0.8, marginTop: 4 },
  pointsTitle: { fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  point: { flex: 1, fontSize: 15, lineHeight: 22, color: site.ink },
  save: { fontSize: 18, fontWeight: '600', color: site.copper, letterSpacing: -0.3, marginTop: 4 },
  note: { fontSize: 11, color: site.muted, lineHeight: 17, marginTop: 26, maxWidth: 760 },
  row: { borderWidth: 1, borderColor: site.line, borderRadius: 9, overflow: 'hidden' },
  cell: { padding: 24, borderColor: site.line, alignItems: 'flex-start' },
  cellTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', alignSelf: 'stretch', marginBottom: 22 },
  cellPlan: { fontSize: 12, fontWeight: '600', color: site.muted },
  cellPeople: { fontSize: 17, fontWeight: '600', letterSpacing: -0.5, color: site.ink },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 14 },
  chf: { fontSize: 11, color: site.ink },
  price: { fontSize: 44, lineHeight: 52, letterSpacing: -1.6, color: site.ink },
  cellText: { fontSize: 12, lineHeight: 19, color: site.muted, marginTop: 4, marginBottom: 20 },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 30, marginTop: 23 },
  small: { fontSize: 11, color: site.muted, lineHeight: 17 },
});
