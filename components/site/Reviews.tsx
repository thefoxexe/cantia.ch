import { StyleSheet, Text, View } from 'react-native';
import { Headline, Hover } from './Primitives';
import { SiteImage } from './SiteImage';
import { sans, site } from '../../lib/siteTheme';
import { useSiteReviews, type SiteReview } from '../../lib/api/siteReviews';

type Locale = 'fr' | 'de' | 'it';

// Real reviews, copied word for word from cantia.ch's Trustpilot page
// (typos included). Kept in the super admin (page « Avis »), read live by
// the site (lib/api/siteReviews.ts); lib/site/reviews.json is what the
// build pre-renders and the fallback. Never edit a review's text.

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

const BAND_CSS = `
.rv-band{overflow:hidden;margin:0 -24px;padding:4px 0;-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}
.rv-track{display:flex;align-items:flex-start;width:max-content;animation:rv-scroll linear infinite}
.rv-band:hover .rv-track{animation-play-state:paused}
.rv-cell{padding-right:16px;display:flex}
.rv-cell>div{flex:1}
@keyframes rv-scroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@media (prefers-reduced-motion:reduce){.rv-band{overflow-x:auto;-webkit-mask-image:none;mask-image:none}.rv-track{animation:none}}
`;

function formatDate(iso: string, locale: Locale) {
  const [y, m, d] = iso.split('-').map(Number);
  return locale === 'de' ? `${d}. ${COPY.de.months[m - 1]} ${y}` : `${d} ${COPY[locale].months[m - 1]} ${y}`;
}

function Stars({ rating, size }: { rating: number; size?: number }) {
  const box = size ?? 22;
  return (
    <View style={[styles.stars, size ? { gap: 2 } : null]} accessibilityLabel={`${rating}/5`}>
      {[0, 1, 2, 3, 4].map((i) => {
        // Trustpilot's way: a 4.2 shows four green stars and a fifth one green at 20 %.
        const fill = Math.max(0, Math.min(1, rating - i));
        return (
          <View key={i} style={[styles.star, { width: box, height: box, backgroundColor: site.line, overflow: 'hidden' }]}>
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${fill * 100}%`, backgroundColor: '#00B67A' }} />
            <Text style={[styles.starGlyph, size ? { fontSize: size * 0.64, lineHeight: size * 0.74 } : null]}>★</Text>
          </View>
        );
      })}
    </View>
  );
}

// One line under the hero buttons: the Trustpilot score set in the super
// admin (« 4,2/5 sur Trustpilot »), linking to the Trustpilot page. Without a
// score set, the reviews themselves (« 4 avis, tous 5 étoiles »).
const HERO: Record<Locale, { score: (a: string) => string; all5: (n: number) => string; avg: (a: string, n: number) => string }> = {
  fr: { score: (a) => `${a}/5 sur Trustpilot`, all5: (n) => `${n} avis, tous 5 étoiles, sur Trustpilot`, avg: (a, n) => `${a}/5 sur ${n} avis Trustpilot` },
  de: { score: (a) => `${a}/5 auf Trustpilot`, all5: (n) => `${n} Bewertungen, alle mit 5 Sternen, auf Trustpilot`, avg: (a, n) => `${a}/5 aus ${n} Bewertungen auf Trustpilot` },
  it: { score: (a) => `${a}/5 su Trustpilot`, all5: (n) => `${n} recensioni, tutte a 5 stelle, su Trustpilot`, avg: (a, n) => `${a}/5 su ${n} recensioni Trustpilot` },
};

function formatScore(value: number, locale: Locale) {
  const text = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return locale === 'de' ? text : text.replace('.', ',');
}

export function HeroRating({ locale, small }: { locale: Locale; small?: boolean }) {
  const { reviews, settings } = useSiteReviews();
  if (!settings.show_in_hero) return null;
  let stars: number;
  let label: string;
  if (settings.rating != null) {
    stars = settings.rating;
    label = HERO[locale].score(formatScore(settings.rating, locale));
  } else {
    const n = reviews.length;
    if (!n) return null;
    const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / n;
    stars = avg;
    label = avg === 5 ? HERO[locale].all5(n) : HERO[locale].avg(formatScore(Math.round(avg * 10) / 10, locale), n);
  }
  return (
    <a href={PAGE[locale]} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', display: 'inline-flex', alignSelf: 'flex-start' } as any}>
      <Hover>
        {(hovered) => (
          <View style={styles.heroRating}>
            <Stars rating={stars} size={small ? 15 : 17} />
            <Text style={[sans, styles.heroRatingText, small && { fontSize: 12 }, hovered && { color: site.ink }]}>{label}</Text>
          </View>
        )}
      </Hover>
    </a>
  );
}

export function ReviewsSection({ locale, phone, titleSize }: { locale: Locale; phone: boolean; titleSize: number }) {
  const c = COPY[locale];
  const REVIEWS: SiteReview[] = useSiteReviews().reviews;
  if (!REVIEWS.length) return null;
  return (
    <View>
      <Headline plain={c.title} size={titleSize} style={{ marginBottom: 12 }} />
      <View style={styles.sourceRow}>
        <SiteImage source={{ uri: '/reviews/trustpilot-star.svg' }} alt="" style={{ width: 18, height: 18 }} resizeMode="contain" />
        <Text style={[sans, styles.source]}>{c.source}</Text>
      </View>
      {/* Scrolling band: the list twice in a row, moved by half its width,
          so it loops without a jump. Stops on hover; still for people who
          ask their system for less motion (then it scrolls by hand). */}
      <style dangerouslySetInnerHTML={{ __html: BAND_CSS }} />
      <div className="rv-band">
        <div className="rv-track" style={{ animationDuration: `${REVIEWS.length * (phone ? 7 : 9)}s` }}>
          {[0, 1].map((copy) =>
            REVIEWS.map((r) => (
              <div key={copy + r.name + r.date} className="rv-cell" aria-hidden={copy === 1 ? true : undefined}>
                <View style={[styles.card, phone && styles.cardPhone, { width: phone ? 236 : 330 }]}>
                  <Stars rating={r.rating} />
                  {r.title ? <Text style={[sans, styles.cardTitle, phone && styles.cardTitlePhone]}>{r.title}</Text> : null}
                  <Text style={[sans, styles.cardText, phone && styles.cardTextPhone]}>« {r.text} »</Text>
                  <Text style={[sans, styles.meta, phone && styles.metaPhone]}>
                    {r.name} · {formatDate(r.date, locale)}
                    {c.original ? ` · ${c.original}` : ''}
                  </Text>
                </View>
              </div>
            )),
          )}
        </div>
      </div>
      <a href={PAGE[locale]} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', alignSelf: 'flex-start', marginTop: 22, display: 'inline-flex' } as any}>
        <Hover>{(hovered) => <Text style={[sans, styles.link, hovered && { color: site.copper }]}>{c.all} →</Text>}</Hover>
      </a>
    </View>
  );
}

const styles = StyleSheet.create({
  heroRating: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  heroRatingText: { fontSize: 13, color: site.muted },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 22 },
  source: { fontSize: 15, color: site.muted },
  card: { backgroundColor: site.bg, borderWidth: 1, borderColor: site.line, borderRadius: 14, padding: 20 },
  cardPhone: { padding: 16, borderRadius: 12 },
  stars: { flexDirection: 'row', gap: 3 },
  star: { width: 19, height: 19, alignItems: 'center', justifyContent: 'center' },
  starGlyph: { color: '#fff', fontSize: 12, lineHeight: 14 },
  cardTitle: { fontSize: 16, fontWeight: '600', color: site.ink, marginTop: 14 },
  cardTitlePhone: { fontSize: 15, marginTop: 12 },
  cardText: { fontSize: 15, lineHeight: 23, color: site.ink, marginTop: 10 },
  cardTextPhone: { fontSize: 14, lineHeight: 21, marginTop: 8 },
  meta: { fontSize: 13, color: site.muted, marginTop: 14 },
  metaPhone: { fontSize: 12, marginTop: 12 },
  link: { fontSize: 15, fontWeight: '600', color: site.ink, textDecorationLine: 'underline' },
});
