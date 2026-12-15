import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Link } from 'expo-router';
import { Hover, Wrap } from './Primitives';
import { localePrefix, useSiteLocale } from './SiteNav';
import { sans, site } from '../../lib/siteTheme';
import { SITE_COPY } from '../../lib/site/copy';
import { authHref } from '../../lib/appHost';
import { StatusLink } from '../StatusLink';
import { SECTOR_KEYS, SECTOR_SLUGS, SECTORS_COPY } from '../../lib/site/sectors';
import { SiteImage } from './SiteImage';
import { localHref } from '../../lib/site/localPaths';
import { googleUrl, useSiteReviews } from '../../lib/api/siteReviews';

const SECTORS_TITLE = { fr: 'Secteurs', de: 'Branchen', it: 'Settori' } as const;

const LOGO = require('../../assets/brand/logo.png');

type FooterLink = { label: string; href: string };

// Footer of the public cantia.ch pages: brand column, then three columns
// (software, company, contact) and the legal line.
export function SiteFooter({ languageSwitcher }: { languageSwitcher?: React.ReactNode }) {
  const locale = useSiteLocale();
  const c = SITE_COPY[locale];
  const f = c.footer;
  const p = localePrefix(locale);
  const { width } = useWindowDimensions();
  const phone = width <= 760;
  const tablet = width <= 1100;

  const columns: { title: string; links: FooterLink[] }[] = [
    {
      title: f.software,
      links: [
        ...c.families.map((fam) => ({ label: fam.name, href: `${p}/${fam.slug}` })),
        { label: c.nav.assistant.name, href: `${p}/assistant` },
      ],
    },
    {
      title: SECTORS_TITLE[locale],
      links: SECTOR_KEYS.map((k) => ({ label: SECTORS_COPY[locale][k].label, href: `${p}/metiers/${SECTOR_SLUGS[k]}` })),
    },
    {
      title: f.company,
      links: [
        { label: f.tradeLink, href: `${p}/metiers` },
        { label: f.pricingLink, href: `${p}/tarifs` },
        { label: f.quoteLink, href: localHref(`${p}/solutions/devis`) },
        { label: f.customLink, href: `${p}/sur-mesure` },
        { label: f.ecosystemLink, href: `${p}/a-propos` },
        { label: f.devicesLink, href: `${p}/telechargement` },
        { label: f.compareLink, href: `${p}/comparatifs` },
        { label: f.startLink, href: localHref(`${p}/creer-entreprise`) },
        ...(locale === 'fr' ? [{ label: 'Logiciel suisse', href: '/logiciel-suisse' }, { label: 'Modèles de devis', href: '/modeles-devis' }, { label: 'Prix des travaux', href: '/prix-travaux' }] : []),
        ...(locale === 'de' ? [{ label: 'Offertvorlagen', href: '/de/offertvorlagen' }, { label: 'Handwerkerpreise', href: '/de/handwerkerpreise' }] : []),
        ...(locale === 'it' ? [{ label: 'Modelli di preventivo', href: '/it/modelli-preventivo' }, { label: 'Prezzi dei lavori', href: '/it/prezzi-lavori' }] : []),
      ],
    },
    {
      title: f.contact,
      links: [
        { label: f.talk, href: `${p}/contact` },
        { label: 'info@cantia.ch', href: 'mailto:info@cantia.ch' },
        { label: '+41 78 450 14 57', href: 'tel:+41784501457' },
        { label: f.help, href: `${p}/aide` },
        { label: c.nav.discover, href: `${p}/ressources` },
        { label: f.login, href: authHref('login') as string },
      ],
    },
  ];

  return (
    <View style={styles.footer} role="contentinfo">
      <Wrap>
        <View style={[styles.grid, phone ? styles.gridPhone : tablet ? styles.gridTablet : null]}>
          <View style={[styles.brandCol, phone || tablet ? { width: '100%', maxWidth: '100%' } : { flex: 1.4 }]}>
            <Link href={(p || '/') as any} asChild>
              <Pressable accessibilityRole="link" accessibilityLabel="Cantia">
                <SiteImage source={LOGO} alt="Cantia" style={{ width: 138, height: 138 * (192 / 1036) }} resizeMode="contain" />
              </Pressable>
            </Link>
            <Text style={[sans, styles.note]}>{f.tagline}</Text>
            <Text style={[sans, styles.note]}>
              {f.madeIn}
              {'\n'}
              {f.languages}
            </Text>
            <View style={{ marginTop: 22, gap: 9 }}>
              <Text style={[sans, styles.colTitle, { marginBottom: 0 }]}>{f.payments.toUpperCase()}</Text>
              <View style={styles.payments}>
                {PAYMENT_METHODS.map((m) => (
                  <SiteImage key={m.file} source={{ uri: `/payments/${m.file}.svg` }} alt={m.name} style={styles.payment} resizeMode="contain" />
                ))}
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 22 }}>
              <GoogleBadge locale={locale} />
              <TrustpilotBadge locale={locale} />
            </View>
          </View>
          {columns.map((col) => (
            <View key={col.title} style={[phone ? { width: '100%' } : { flex: 1 }]}>
              <Text style={[sans, styles.colTitle]}>{col.title.toUpperCase()}</Text>
              {col.links.map((l) => (
                <FooterAnchor key={l.label} {...l} />
              ))}
            </View>
          ))}
        </View>

        <View style={[styles.bottom, phone && { flexDirection: 'column', alignItems: 'flex-start' }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <Text style={[sans, styles.bottomText]}>© {new Date().getFullYear()} Cantia</Text>
            {languageSwitcher}
          </View>
          <View style={styles.bottomLinks}>
            <BottomLink label={f.legal} href={`${p}/mentions-legales`} />
            <BottomLink label={f.privacy} href={`${p}/confidentialite`} />
            <BottomLink label={f.terms} href={`${p}/conditions-generales`} />
            <StatusLink label={locale === 'de' ? 'Status' : locale === 'it' ? 'Stato' : 'Statut'} textStyle={[sans, styles.bottomText] as any} />
          </View>
        </View>
      </Wrap>
    </View>
  );
}

function FooterAnchor({ label, href }: FooterLink) {
  return (
    <Link href={href as any} asChild>
      <Hover accessibilityRole="link" base={styles.anchor}>
        {(hovered) => <Text style={[sans, styles.link, hovered && { color: site.copper }]}>{label}</Text>}
      </Hover>
    </Link>
  );
}

function BottomLink({ label, href }: FooterLink) {
  return (
    <Link href={href as any} asChild>
      <Hover accessibilityRole="link">
        {(hovered) => <Text style={[sans, styles.bottomText, hovered && { color: site.copper }]}>{label}</Text>}
      </Hover>
    </Link>
  );
}

// Payment methods actually accepted at checkout (Stripe, CHF subscriptions):
// Our Trustpilot page: a small badge that invites visitors to leave a review.
const TRUSTPILOT_URL = { fr: 'https://fr.trustpilot.com/review/cantia.ch', de: 'https://de.trustpilot.com/review/cantia.ch', it: 'https://it.trustpilot.com/review/cantia.ch' } as const;
function TrustpilotBadge({ locale }: { locale: 'fr' | 'de' | 'it' }) {
  const { settings } = useSiteReviews();
  const score = settings.rating != null ? (locale === 'de' ? String(settings.rating) : String(settings.rating).replace('.', ',')) : null;
  return (
    <a href={TRUSTPILOT_URL[locale]} target="_blank" rel="noopener noreferrer" aria-label={`Trustpilot · ${GOOGLE_CTA[locale]}`} style={{ textDecoration: 'none', display: 'inline-flex' } as any}>
      <Hover base={styles.trust} hover={{ borderColor: '#00B67A' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <SiteImage source={{ uri: '/reviews/trustpilot-star.svg' }} alt="" style={{ width: 18, height: 18 }} resizeMode="contain" />
          <Text style={[sans, styles.trustName]}>Trustpilot</Text>
          {score ? (
            <Text style={[sans, styles.trustName, { fontWeight: '600' }]}>
              {score} <Text style={{ color: '#00B67A' }}>★</Text>
            </Text>
          ) : null}
        </View>
        <Text style={[sans, styles.trustCta]}>{GOOGLE_CTA[locale]} →</Text>
      </Hover>
    </a>
  );
}

// The Cantia place on Google: a small badge with the Google score (set in
// the super admin, « Avis ») that invites visitors to read or leave a review.
const GOOGLE_CTA = { fr: 'Donnez votre avis', de: 'Ihre Bewertung', it: 'La vostra recensione' } as const;
function GoogleBadge({ locale }: { locale: 'fr' | 'de' | 'it' }) {
  const { settings } = useSiteReviews();
  const score = settings.google_rating != null ? (locale === 'de' ? String(settings.google_rating) : String(settings.google_rating).replace('.', ',')) : null;
  return (
    <a href={googleUrl(settings)} target="_blank" rel="noopener noreferrer" aria-label={`Google · ${GOOGLE_CTA[locale]}`} style={{ textDecoration: 'none', display: 'inline-flex' } as any}>
      <Hover base={styles.trust} hover={{ borderColor: '#4285F4' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <SiteImage source={{ uri: '/reviews/google-g.svg' }} alt="" style={{ width: 17, height: 17 }} resizeMode="contain" />
          <Text style={[sans, styles.trustName]}>Google</Text>
          {score ? (
            <Text style={[sans, styles.trustName, { fontWeight: '600' }]}>
              {score} <Text style={{ color: '#FBBC04' }}>★</Text>
            </Text>
          ) : null}
        </View>
        <Text style={[sans, styles.trustCta]}>{GOOGLE_CTA[locale]} →</Text>
      </Hover>
    </a>
  );
}

// Visa, Mastercard, Apple Pay, Google Pay and Klarna (checked in Stripe).
// TWINT is pending approval: add it here once it is live at checkout (the
// checkout also needs a Stripe API version that supports recurring TWINT).
// Logos: public/payments (payment-icons, MPL-2.0; simple-icons, CC0).
const PAYMENT_METHODS = [
  { file: 'visa', name: 'Visa' },
  { file: 'mastercard', name: 'Mastercard' },
  { file: 'apple-pay', name: 'Apple Pay' },
  { file: 'google-pay', name: 'Google Pay' },
  { file: 'klarna', name: 'Klarna' },
];

const styles = StyleSheet.create({
  payments: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  trust: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: site.line, backgroundColor: '#ffffff', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 },
  trustName: { fontSize: 13, fontWeight: '700', color: '#191919', letterSpacing: -0.2 },
  trustCta: { fontSize: 11, color: '#6b7360' },
  payment: { width: 38, height: 24 },
  footer: { paddingTop: 47, paddingBottom: 22, backgroundColor: site.bg, borderTopWidth: 1, borderTopColor: site.line },
  grid: { flexDirection: 'row', gap: 40 },
  gridTablet: { flexWrap: 'wrap', rowGap: 34 },
  gridPhone: { flexDirection: 'column', gap: 30 },
  brandCol: { maxWidth: 360 },
  note: { fontSize: 11, color: '#929688', maxWidth: 230, lineHeight: 21, marginTop: 20 },
  colTitle: { fontSize: 10, letterSpacing: 0.8, fontWeight: '600', color: '#818775', marginBottom: 8 },
  anchor: { alignSelf: 'flex-start', paddingVertical: 9 / 2 + 2 },
  link: { fontSize: 11, color: '#6b7360' },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 20,
    borderTopWidth: 1,
    borderTopColor: site.line,
    paddingTop: 20,
    marginTop: 38,
  },
  bottomText: { fontSize: 9, color: '#929687' },
  bottomLinks: { flexDirection: 'row', gap: 20, flexWrap: 'wrap' },
});
