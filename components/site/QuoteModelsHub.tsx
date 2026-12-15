import { StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Eyebrow, Headline, Wrap } from './Primitives';
import { Breadcrumbs, SitePage, useSiteLayout } from './Sections';
import { QUOTE_MODELS, chf, quoteTotals, type QuoteGroup } from '../../lib/site/quoteModels';
import { sans, site } from '../../lib/siteTheme';

// cantia.ch/modeles-devis: the quote templates, one card per trade.

export const HUB_TITLE = 'Modèles de devis suisses par métier, chiffrés en CHF | Cantia';
export const HUB_DESCRIPTION =
  '41 exemples complets de devis suisses par métier, du bâtiment aux services : positions CFC, quantités, prix unitaires en CHF, TVA 8,1 %, arrondi aux 5 centimes, conditions et tarifs en régie.';

const GROUPS: { key: QuoteGroup; title: string }[] = [
  { key: 'batiment', title: 'Bâtiment et second œuvre' },
  { key: 'etudes', title: 'Architecture, ingénierie et conseil' },
  { key: 'services', title: 'Nettoyage, entretien et services' },
  { key: 'creatifs', title: 'Communication, événementiel et location' },
];

export function QuoteModelsHub() {
  const { phone, tablet } = useSiteLayout();
  const h1 = phone ? 38 : tablet ? 46 : 56;
  const cols = phone ? 1 : tablet ? 2 : 3;
  return (
    <SitePage title={HUB_TITLE} description={HUB_DESCRIPTION}>
      <View style={{ paddingTop: phone ? 32 : 58, paddingBottom: phone ? 60 : 96 }}>
        <Wrap>
          <Breadcrumbs items={[{ label: 'Accueil', href: '/' }, { label: 'Modèles de devis' }]} />
          <Eyebrow style={{ marginTop: phone ? 20 : 28 }}>Modèles de devis</Eyebrow>
          <Headline level={1} plain="Des devis suisses complets," accent="métier par métier." size={h1} style={{ marginTop: 16, marginBottom: 20, letterSpacing: phone ? -1.4 : -2.4 }} />
          <Text style={[sans, styles.lede, phone && { fontSize: 15, lineHeight: 25 }]}>
            Chaque modèle reprend un chantier typique avec ses positions classées par code CFC, les quantités, les prix unitaires en CHF, la TVA à 8,1 % et le total arrondi aux 5 centimes. Vous y trouvez aussi les conditions à écrire, les tarifs en régie et les postes que l’on oublie le plus souvent.
          </Text>

          {GROUPS.map((g) => {
            const items = QUOTE_MODELS.filter((m) => m.group === g.key);
            if (!items.length) return null;
            return (
              <View key={g.key} style={{ marginTop: phone ? 40 : 60 }}>
                <Headline plain={g.title} size={phone ? 24 : 30} style={{ marginBottom: 20 }} />
                <View style={styles.grid}>
                  {items.map((m) => (
                    <Link key={m.slug} href={`/modeles-devis/${m.slug}` as any} style={[styles.card, { width: cols === 1 ? '100%' : cols === 2 ? '48.5%' : '32%' }] as any}>
                      <View>
                        <Text style={[sans, styles.trade]}>{m.trade}</Text>
                        <Text style={[sans, styles.object]} numberOfLines={3}>{m.quote.object}</Text>
                        <View style={styles.cardFoot}>
                          <Text style={[sans, styles.total]}>{`CHF ${chf(quoteTotals(m).total)} TTC`}</Text>
                          <Feather name="arrow-right" size={16} color={site.copper} />
                        </View>
                      </View>
                    </Link>
                  ))}
                </View>
              </View>
            );
          })}
        </Wrap>
      </View>
    </SitePage>
  );
}

const styles = StyleSheet.create({
  lede: { fontSize: 17, lineHeight: 28, color: site.muted, maxWidth: 820 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  card: { backgroundColor: site.white, borderWidth: 1, borderColor: site.line, borderRadius: 10, padding: 20 },
  trade: { fontSize: 18, fontWeight: '600', color: site.ink },
  object: { fontSize: 13.5, lineHeight: 21, color: site.muted, marginTop: 8, minHeight: 63 },
  cardFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: site.line },
  total: { fontSize: 13, fontWeight: '600', color: site.ink },
});
