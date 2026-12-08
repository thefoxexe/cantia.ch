import { StyleSheet, Text, View } from 'react-native';
import { Headline, Hover } from './Primitives';
import { SiteImage } from './SiteImage';
import { sans, site } from '../../lib/siteTheme';

type Locale = 'fr' | 'de' | 'it';

// Real reviews, copied word for word from cantia.ch's Trustpilot page
// (typos included). Add new ones at the top; never edit the text. With six
// or more, this grid can become a scrolling band.
const REVIEWS = [
  // Trustpilot cut this title from the text itself: no separate title shown.
  { name: 'Nicolas', rating: 5, date: '2026-12-08', title: '', text: "J'utilise Cantia de plus en plus en interne afin d'utiliser plus que ça. Le changement vaut la peine" },
  { name: 'Anthony', rating: 5, date: '2026-12-07', title: 'Logiciel très complet', text: "Logiciel très complet ! Tout au même endroit pour pas me perdre, c'est ce qu'il me fallait" },
  { name: 'Flo', rating: 5, date: '2026-12-03', title: 'Tres bonne application', text: "Application très intuitive et simple d'utilisation. Ca m'a aidé pour différents projets. Je recommande." },
];

const PAGE: Record<Locale, string> = {
  fr: 'https://fr.trustpilot.com/review/cantia.ch',
  de: 'https://de.trustpilot.com/review/cantia.ch',
  it: 'https://it.trustpilot.com/review/cantia.ch',
};

const COPY: Record<Locale, { title: string; source: string; all: string; original: string; months: string[] }> = {
  fr: {
    title: 'Ce qu’en disent les utilisateurs.',
    source: 'Avis publiés sur Trustpilot',
    all: 'Voir tous les avis sur Trustpilot',
    original: '',
    months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  },
  de: {
    title: 'Das sagen die Nutzer.',
    source: 'Bewertungen auf Trustpilot',
    all: 'Alle Bewertungen auf Trustpilot',
    original: 'Original auf Französisch',
    months: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  },
  it: {
    title: 'Cosa dicono gli utenti.',
    source: 'Recensioni pubblicate su Trustpilot',
    all: 'Tutte le recensioni su Trustpilot',
    original: 'Originale in francese',
    months: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
  },
};

function formatDate(iso: string, locale: Locale) {
  const [y, m, d] = iso.split('-').map(Number);
  return locale === 'de' ? `${d}. ${COPY.de.months[m - 1]} ${y}` : `${d} ${COPY[locale].months[m - 1]} ${y}`;
}

function Stars({ rating }: { rating: number }) {
  return (
    <View style={styles.stars} accessibilityLabel={`${rating}/5`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} style={[styles.star, { backgroundColor: i < rating ? '#00B67A' : site.line }]}>
          <Text style={styles.starGlyph}>★</Text>
        </View>
      ))}
    </View>
  );
}

export function ReviewsSection({ locale, phone, titleSize }: { locale: Locale; phone: boolean; titleSize: number }) {
  const c = COPY[locale];
  return (
    <View>
      <Headline plain={c.title} size={titleSize} style={{ marginBottom: 12 }} />
      <View style={styles.sourceRow}>
        <SiteImage source={{ uri: '/reviews/trustpilot-star.svg' }} alt="" style={{ width: 18, height: 18 }} resizeMode="contain" />
        <Text style={[sans, styles.source]}>{c.source}</Text>
      </View>
      <View style={[styles.grid, phone && { flexDirection: 'column' }]}>
        {REVIEWS.map((r) => (
          <View key={r.name + r.date} style={[styles.card, !phone && { flex: 1 }]}>
            <Stars rating={r.rating} />
            {r.title ? <Text style={[sans, styles.cardTitle]}>{r.title}</Text> : null}
            <Text style={[sans, styles.cardText]}>
              « {r.text} »
            </Text>
            <Text style={[sans, styles.meta]}>
              {r.name} · {formatDate(r.date, locale)}
              {c.original ? ` · ${c.original}` : ''}
            </Text>
          </View>
        ))}
      </View>
      <a href={PAGE[locale]} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', alignSelf: 'flex-start', marginTop: 22, display: 'inline-flex' } as any}>
        <Hover>{(hovered) => <Text style={[sans, styles.link, hovered && { color: site.copper }]}>{c.all} →</Text>}</Hover>
      </a>
    </View>
  );
}

const styles = StyleSheet.create({
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 28 },
  source: { fontSize: 15, color: site.muted },
  grid: { flexDirection: 'row', gap: 20 },
  card: { backgroundColor: site.bg, borderWidth: 1, borderColor: site.line, borderRadius: 14, padding: 24 },
  stars: { flexDirection: 'row', gap: 3 },
  star: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  starGlyph: { color: '#fff', fontSize: 14, lineHeight: 16 },
  cardTitle: { fontSize: 17, fontWeight: '600', color: site.ink, marginTop: 16 },
  cardText: { fontSize: 16, lineHeight: 25, color: site.ink, marginTop: 12 },
  meta: { fontSize: 14, color: site.muted, marginTop: 16 },
  link: { fontSize: 15, fontWeight: '600', color: site.ink, textDecorationLine: 'underline' },
});
