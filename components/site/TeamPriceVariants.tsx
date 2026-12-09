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
  const shown = TEAM.slice(0, Math.min(n, 6));

  return (
    <View>
      <SectionHead eyebrow="" plain="Un prix pour toute l’équipe." accent="Pas par personne." text="Chaque ouvrier saisit ses heures et ses rapports sur Cantia sans coûter un abonnement de plus." />
      <View style={phone ? { gap: 26 } : { flexDirection: 'row', gap: 56, alignItems: 'center' }}>
        <View style={[s.teamCard, phone ? undefined : { width: 420 }]}>
          <View style={s.teamHead}>
            <View>
              <Text style={[sans, s.teamTitle]}>Équipe</Text>
              <Text style={[sans, s.teamSub]}>
                {n} / {plan.members} membres · formule {NAMES[planId]}
              </Text>
            </View>
            <View style={s.stepper}>
              <Step icon="minus" onPress={() => setN(Math.max(1, n - 1))} off={n <= 1} />
              <Step icon="plus" onPress={() => setN(Math.min(25, n + 1))} off={n >= 25} />
            </View>
          </View>
          {shown.map(([name, role], i) => (
            <View key={name} style={[s.member, i === shown.length - 1 && n <= 6 && { borderBottomWidth: 0 }]}>
              <View style={[s.avatar, i === 0 && { backgroundColor: site.copper }]}>
                <Text style={[sans, s.avatarText]}>{name.split(' ').map((w) => w[0]).join('')}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[sans, s.memberName]}>{name}</Text>
                <Text style={[sans, s.memberRole]}>{role}</Text>
              </View>
              <Text style={[sans, s.memberPrice]}>inclus</Text>
            </View>
          ))}
          {n > 6 ? <Text style={[sans, s.more]}>+ {n - 6} autres membres, inclus</Text> : null}
          <View style={s.teamFoot}>
            <Text style={[sans, s.footLabel]}>Total pour l’équipe</Text>
            <Text style={[sans, s.footPrice]}>CHF {plan.monthly}.– / mois</Text>
          </View>
        </View>
        <View style={phone ? { gap: 20 } : { flex: 1, gap: 24, minWidth: 0 }}>
          <Points
            title="Facturé par personne"
            good={false}
            items={[`CHF ${PER_USER_REFERENCE}.– par mois pour chaque compte`, 'Chaque nouvel ouvrier ajoute un abonnement', `${n} ${n > 1 ? 'personnes' : 'personne'} : CHF ${g(other)}.– par mois`]}
          />
          <Points
            title="Avec Cantia"
            good
            items={['Un prix fixe pour toute l’entreprise', 'Les ouvriers saisissent leurs heures sans frais en plus', `${n} ${n > 1 ? 'personnes' : 'personne'} : CHF ${plan.monthly}.– par mois, formule ${NAMES[planId]}`]}
          />
          {other > plan.monthly ? (
            <Text style={[sans, s.save]}>Vous économisez CHF {g((other - plan.monthly) * 12)}.– par an.</Text>
          ) : null}
        </View>
      </View>
      <Text style={[sans, s.note]}>Exemple : un logiciel facturé CHF {PER_USER_REFERENCE}.– par personne et par mois, un prix courant pour les logiciels de chantier en Suisse. Ajoutez ou retirez des membres avec les boutons.</Text>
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

function Points({ title, items, good }: { title: string; items: string[]; good: boolean }) {
  const color = good ? '#2f6b3a' : '#a8322a';
  return (
    <View style={{ gap: 9 }}>
      <Text style={[sans, s.pointsTitle, { color }]}>{title}</Text>
      {items.map((t) => (
        <View key={t} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
          <Feather name={good ? 'check' : 'x'} size={16} color={color} style={{ marginTop: 2 }} />
          <Text style={[sans, s.point, !good && { color: site.muted }]}>{t}</Text>
        </View>
      ))}
    </View>
  );
}

function Step({ icon, onPress, off }: { icon: 'minus' | 'plus'; onPress: () => void; off: boolean }) {
  return (
    <Hover onPress={off ? undefined : onPress} accessibilityRole="button" aria-label={icon === 'plus' ? 'Ajouter un membre' : 'Retirer un membre'} base={[s.step, off && { opacity: 0.35 }]} hover={off ? undefined : { borderColor: site.copper }}>
      <Feather name={icon} size={14} color={site.ink} />
    </Hover>
  );
}

const s = StyleSheet.create({
  teamCard: { backgroundColor: site.white, borderRadius: 10, borderWidth: 1, borderColor: site.line, boxShadow: '0 22px 48px rgba(86,58,34,0.12), 0 2px 6px rgba(86,58,34,0.06)' } as object,
  teamHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: site.line },
  teamTitle: { fontSize: 16, fontWeight: '600', color: site.ink },
  teamSub: { fontSize: 12, color: site.muted, marginTop: 2 },
  stepper: { flexDirection: 'row', gap: 8 },
  step: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: site.line, alignItems: 'center', justifyContent: 'center', backgroundColor: site.white },
  member: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#eeede6' },
  avatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#8b8f80', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  memberName: { fontSize: 13, fontWeight: '500', color: site.ink },
  memberRole: { fontSize: 11, color: site.muted },
  memberPrice: { fontSize: 11, fontWeight: '600', color: '#2f6b3a', backgroundColor: '#e9f0e4', paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, overflow: 'hidden' },
  more: { fontSize: 12, color: site.muted, paddingHorizontal: 20, paddingVertical: 10 },
  teamFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: 1, borderTopColor: site.line, backgroundColor: '#f8f1e8', borderBottomLeftRadius: 10, borderBottomRightRadius: 10 },
  footLabel: { fontSize: 12, color: site.muted },
  footPrice: { fontSize: 16, fontWeight: '600', color: site.copper },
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
