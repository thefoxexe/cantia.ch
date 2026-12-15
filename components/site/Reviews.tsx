import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Headline, Hover } from './Primitives';
import { SiteImage } from './SiteImage';
import { sans, site } from '../../lib/siteTheme';
import { combinedScore, googleUrl, useSiteReviews, type ReviewSource, type SiteReview } from '../../lib/api/siteReviews';

type Locale = 'fr' | 'de' | 'it';

// Real reviews, copied word for word from the Cantia place on Google, and
// the first ones from Trustpilot (typos included). Each review keeps the
// platform it comes from, shown on its card. Kept in the super admin (page
// « Avis »), read live by the site (lib/api/siteReviews.ts);
// lib/site/reviews.json is what the build pre-renders and the fallback.
// Never edit a review's text.

const TRUSTPILOT: Record<Locale, string> = {
  fr: 'https://fr.trustpilot.com/review/cantia.ch',
  de: 'https://de.trustpilot.com/review/cantia.ch',
  it: 'https://it.trustpilot.com/review/cantia.ch',
};

const LOGO: Record<ReviewSource, string> = { google: '/reviews/google-g.svg', trustpilot: '/reviews/trustpilot-star.svg' };
const NAME: Record<ReviewSource, string> = { google: 'Google', trustpilot: 'Trustpilot' };
// Stars in the colour of each platform: Google yellow, Trustpilot green.
const STAR: Record<ReviewSource, string> = { google: '#FBBC04', trustpilot: '#00B67A' };

const COPY: Record<Locale, { title: string; source: string; mixed: string; average: (score: string, on: string) => string; all: string; original: string; more: string; close: string; months: string[] }> = {
  fr: {
    title: 'Ce qu’en disent les utilisateurs.',
    source: 'Avis publiés sur Google',
    mixed: 'Avis publiés sur Google et Trustpilot',
    average: (a, on) => `${a}/5, moyenne des avis publiés sur ${on}`,
    all: 'Voir tous les avis sur Google',
    original: '',
    more: 'Voir plus',
    close: 'Fermer',
    months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  },
  de: {
    title: 'Das sagen die Nutzer.',
    source: 'Bewertungen auf Google',
    mixed: 'Bewertungen auf Google und Trustpilot',
    average: (a, on) => `${a}/5, Durchschnitt der Bewertungen auf ${on}`,
    all: 'Alle Bewertungen auf Google',
    original: 'im Original auf Französisch',
    more: 'Mehr lesen',
    close: 'Schließen',
    months: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  },
  it: {
    title: 'Cosa dicono gli utenti.',
    source: 'Recensioni pubblicate su Google',
    mixed: 'Recensioni pubblicate su Google e Trustpilot',
    average: (a, on) => `${a}/5, media delle recensioni pubblicate su ${on}`,
    all: 'Tutte le recensioni su Google',
    original: 'in originale in francese',
    more: 'Leggi tutto',
    close: 'Chiudi',
    months: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
  },
};

const BAND_CSS = `
.rv-band{overflow:hidden;margin:0 -24px;padding:4px 0;-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}
.rv-track{display:flex;align-items:flex-start;width:max-content;animation:rv-scroll linear infinite}
.rv-band:hover .rv-track,.rv-band.rv-paused .rv-track{animation-play-state:paused}
.rv-cell{padding-right:16px;display:flex}
.rv-cell>div{flex:1}
@keyframes rv-scroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@media (prefers-reduced-motion:reduce){.rv-band{overflow-x:auto;-webkit-mask-image:none;mask-image:none}.rv-track{animation:none}}
`;

function formatDate(iso: string, locale: Locale) {
  const [y, m, d] = iso.split('-').map(Number);
  return locale === 'de' ? `${d}. ${COPY.de.months[m - 1]} ${y}` : `${d} ${COPY[locale].months[m - 1]} ${y}`;
}

function Stars({ rating, size, color = STAR.google }: { rating: number; size?: number; color?: string }) {
  const box = size ?? 22;
  return (
    <View style={[styles.stars, size ? { gap: 2 } : null]} accessibilityLabel={`${rating}/5`}>
      {[0, 1, 2, 3, 4].map((i) => {
        // A 4.2 shows four full stars and a fifth one filled at 20 %.
        const fill = Math.max(0, Math.min(1, rating - i));
        return (
          <View key={i} style={[styles.star, { width: box, height: box, backgroundColor: site.line, overflow: 'hidden' }]}>
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${fill * 100}%`, backgroundColor: color }} />
            <Text style={[styles.starGlyph, size ? { fontSize: size * 0.64, lineHeight: size * 0.74 } : null]}>★</Text>
          </View>
        );
      })}
    </View>
  );
}

// Above the hero title: a rounded badge with the Google logo, the stars in
// Google's gold and « 4,9 sur Google », linking to the Cantia place on
// Google. The score set in the super admin; without one, the average of the
// Google reviews shown; with none, nothing.
const HERO: Record<Locale, { on: string; label: (a: string, n: number | null) => string }> = {
  fr: { on: 'sur Google', label: (a, n) => `${a}/5 sur Google${n ? `, ${n} avis` : ''}` },
  de: { on: 'auf Google', label: (a, n) => `${a}/5 auf Google${n ? `, ${n} ${n === 1 ? 'Bewertung' : 'Bewertungen'}` : ''}` },
  it: { on: 'su Google', label: (a, n) => `${a}/5 su Google${n ? `, ${n} ${n === 1 ? 'recensione' : 'recensioni'}` : ''}` },
};

// Plain gold stars as Google draws them (no boxes); a 4.6 fills the fifth
// one to 60 %.
function GlyphStars({ rating, size }: { rating: number; size: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 1 }}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, rating - i));
        return (
          <View key={i} style={{ width: size, height: size }}>
            <Text style={{ position: 'absolute', left: 0, top: 0, fontSize: size, lineHeight: size, color: '#DADCE0' }}>★</Text>
            <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: size * fill, overflow: 'hidden' }}>
              <Text style={{ fontSize: size, lineHeight: size, color: STAR.google }}>★</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function formatScore(value: number, locale: Locale) {
  const text = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return locale === 'de' ? text : text.replace('.', ',');
}

export function HeroRating({ locale, small }: { locale: Locale; small?: boolean }) {
  const { reviews, settings } = useSiteReviews();
  if (!settings.show_in_hero) return null;
  let stars: number;
  let count = settings.google_count;
  if (settings.google_rating != null) {
    stars = settings.google_rating;
  } else {
    const google = reviews.filter((r) => r.source === 'google');
    if (!google.length) return null;
    stars = Math.round((google.reduce((sum, r) => sum + r.rating, 0) / google.length) * 10) / 10;
    count = count ?? google.length;
  }
  const score = formatScore(stars, locale);
  const label = HERO[locale].label(score, count);
  return (
    <a href={googleUrl(settings)} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', display: 'inline-flex', alignSelf: 'flex-start' } as any}>
      <Hover>
        {(hovered) => (
          <View
            style={[styles.heroRating, small && styles.heroRatingSmall, hovered && styles.heroRatingHover]}
            accessibilityLabel={label}
          >
            <SiteImage source={{ uri: LOGO.google }} alt="Google" style={{ width: small ? 16 : 18, height: small ? 16 : 18 }} resizeMode="contain" />
            <GlyphStars rating={stars} size={small ? 14 : 16} />
            <Text style={[sans, styles.heroRatingText, small && { fontSize: 13 }]}>
              <Text style={{ fontWeight: '700', color: site.ink }}>{score}</Text> {HERO[locale].on}
            </Text>
          </View>
        )}
      </Hover>
    </a>
  );
}

// Every card has the same height, set for a typical review: a shorter one
// leaves white at the bottom, a longer one is cut with « Voir plus », which
// opens the whole review in a small window over the page.
const CARD = {
  desk: { width: 330, height: 262, lines: 4 },
  phone: { width: 236, height: 262, lines: 5 },
};

function ReviewCard({ review, locale, phone, onMore, hidden }: { review: SiteReview; locale: Locale; phone: boolean; onMore: () => void; hidden: boolean }) {
  const c = COPY[locale];
  const size = phone ? CARD.phone : CARD.desk;
  // One line more for the text when the review has no title.
  const lines = review.title ? size.lines : size.lines + 1;
  const textRef = useRef<any>(null);
  // A first guess from the length (pre-rendered page), then the real check.
  const [cut, setCut] = useState(review.text.length > lines * (phone ? 28 : 38));
  useEffect(() => {
    const el = textRef.current as HTMLElement | null;
    if (!el || typeof el.scrollHeight !== 'number') return;
    const check = () => setCut(el.scrollHeight > el.clientHeight + 2);
    check();
    (document as any).fonts?.ready?.then(check);
  }, [review.text, lines]);
  return (
    <View style={[styles.card, phone && styles.cardPhone, { width: size.width, height: size.height }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Stars rating={review.rating} color={STAR[review.source]} />
        <View style={{ flex: 1 }} />
        <SiteImage source={{ uri: LOGO[review.source] }} alt={NAME[review.source]} style={{ width: 16, height: 16 }} resizeMode="contain" />
      </View>
      {review.title ? (
        <Text style={[sans, styles.cardTitle, phone && styles.cardTitlePhone]} numberOfLines={1}>
          {review.title}
        </Text>
      ) : null}
      <Text ref={textRef} style={[sans, styles.cardText, phone && styles.cardTextPhone]} numberOfLines={lines}>
        « {review.text} »
      </Text>
      {cut ? (
        <Pressable onPress={onMore} focusable={!hidden} accessibilityRole="button" style={{ alignSelf: 'flex-start', marginTop: 6 }}>
          {({ hovered }: any) => <Text style={[sans, styles.more, hovered && { color: site.copper }]}>{c.more}</Text>}
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }} />
      <Text style={[sans, styles.meta, phone && styles.metaPhone]} numberOfLines={1}>
        {review.name} · {formatDate(review.date, locale)}
      </Text>
    </View>
  );
}

function ReviewWindow({ review, locale, onClose, google }: { review: SiteReview | null; locale: Locale; onClose: () => void; google: string }) {
  const c = COPY[locale];
  const page = review?.source === 'trustpilot' ? TRUSTPILOT[locale] : google;
  const all = review?.source === 'trustpilot' ? c.all.replace('Google', 'Trustpilot') : c.all;
  return (
    <Modal visible={!!review} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={c.close}>
        {review ? (
          <Pressable style={styles.window} onPress={(e) => e.stopPropagation?.()} accessibilityRole={'dialog' as any}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Stars rating={review.rating} color={STAR[review.source]} />
              <View style={{ flex: 1 }} />
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={c.close} hitSlop={10}>
                {({ hovered }: any) => <Text style={[sans, styles.close, hovered && { color: site.ink }]}>×</Text>}
              </Pressable>
            </View>
            {review.title ? <Text style={[sans, styles.cardTitle, { fontSize: 18 }]}>{review.title}</Text> : null}
            <Text style={[sans, styles.cardText, { fontSize: 16, lineHeight: 25 }]}>« {review.text} »</Text>
            <Text style={[sans, styles.meta]}>
              {review.name} · {formatDate(review.date, locale)}
              {c.original ? ` · ${c.original}` : ''}
            </Text>
            <a href={page} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', alignSelf: 'flex-start', marginTop: 18, display: 'inline-flex' } as any}>
              <Hover>{(hovered) => <Text style={[sans, styles.link, { fontSize: 14 }, hovered && { color: site.copper }]}>{all} →</Text>}</Hover>
            </a>
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}

export function ReviewsSection({ locale, phone, titleSize }: { locale: Locale; phone: boolean; titleSize: number }) {
  const c = COPY[locale];
  const { reviews: REVIEWS, settings } = useSiteReviews();
  const [open, setOpen] = useState<SiteReview | null>(null);
  if (!REVIEWS.length) return null;
  const google = googleUrl(settings);
  // The platforms of the reviews shown, Google first: their logos in the
  // heading and one « see all » link each.
  // The heading shows the average of both platforms set in the super admin
  // (score × number of reviews, so the reviews not copied here count too),
  // else which platforms the reviews come from.
  const score = combinedScore(settings);
  const sources = (['google', 'trustpilot'] as ReviewSource[]).filter((src) => REVIEWS.some((r) => r.source === src) || score?.sources.includes(src));
  const on = sources.length > 1 ? c.mixed.replace(/^.* (sur|auf|su) /, '') : NAME[sources[0]];
  const heading = score
    ? c.average(formatScore(score.rating, locale), on)
    : sources.length > 1
      ? c.mixed
      : c.source.replace('Google', NAME[sources[0]]);
  const links = sources.map((src) => ({ src, href: src === 'google' ? google : TRUSTPILOT[locale], label: c.all.replace('Google', NAME[src]) }));
  return (
    <View>
      <Headline plain={c.title} size={titleSize} style={{ marginBottom: 12 }} />
      <View style={styles.sourceRow}>
        {sources.map((src) => (
          <SiteImage key={src} source={{ uri: LOGO[src] }} alt="" style={{ width: 18, height: 18 }} resizeMode="contain" />
        ))}
        {score ? <Stars rating={score.rating} size={16} color={STAR.trustpilot} /> : null}
        <Text style={[sans, styles.source]}>
          {heading}
          {c.original ? `, ${c.original}` : ''}
        </Text>
      </View>
      {/* Scrolling band: the list twice in a row, moved by half its width,
          so it loops without a jump. Stops on hover and while a review is
          open; still for people who ask their system for less motion (then
          it scrolls by hand). */}
      <style dangerouslySetInnerHTML={{ __html: BAND_CSS }} />
      <div className={open ? 'rv-band rv-paused' : 'rv-band'}>
        <div className="rv-track" style={{ animationDuration: `${REVIEWS.length * (phone ? 7 : 9)}s` }}>
          {[0, 1].map((copy) =>
            REVIEWS.map((r) => (
              <div key={copy + r.name + r.date} className="rv-cell" aria-hidden={copy === 1 ? true : undefined}>
                <ReviewCard review={r} locale={locale} phone={phone} hidden={copy === 1} onMore={() => setOpen(r)} />
              </div>
            )),
          )}
        </div>
      </div>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 28, rowGap: 10, marginTop: 22 }}>
        {links.map((l) => (
          <a key={l.src} href={l.href} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none', display: 'inline-flex' } as any}>
            <Hover>{(hovered) => <Text style={[sans, styles.link, hovered && { color: site.copper }]}>{l.label} →</Text>}</Hover>
          </a>
        ))}
      </View>
      <ReviewWindow review={open} locale={locale} onClose={() => setOpen(null)} google={google} />
    </View>
  );
}

const styles = StyleSheet.create({
  heroRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: site.line,
    backgroundColor: site.white,
    boxShadow: '0 1px 2px rgba(20, 16, 12, 0.06)',
  } as any,
  heroRatingSmall: { gap: 8, paddingVertical: 6, paddingLeft: 10, paddingRight: 13 },
  heroRatingHover: { borderColor: site.muted },
  heroRatingText: { fontSize: 14, color: site.ink },
  sourceRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 22 },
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
  more: { fontSize: 14, fontWeight: '600', color: site.ink, textDecorationLine: 'underline' },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,22,18,0.45)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  window: { width: '100%', maxWidth: 520, backgroundColor: site.bg, borderRadius: 16, padding: 26, gap: 0, cursor: 'auto' } as any,
  close: { fontSize: 28, lineHeight: 28, color: site.muted, paddingHorizontal: 4 },
});
