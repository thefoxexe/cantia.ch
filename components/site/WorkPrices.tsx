import { StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Eyebrow, Headline, TextLink, Wrap } from './Primitives';
import { Breadcrumbs, SitePage, useSiteLayout } from './Sections';
import { FaqItem } from './FamilyPage';
import { chf, quoteModel, quoteModelHref, quoteModelsFor, type QuoteGroup, type QuoteLocale, type QuoteModel } from '../../lib/site/quoteModels';
import HUB from '../../lib/site/quoteModelsHub.json';
import COPY from '../../lib/site/workPrices.json';
import { sans, site } from '../../lib/siteTheme';

// cantia.ch/prix-travaux (/de/handwerkerpreise, /it/prezzi-lavori): prices of
// the works per trade, read from the quote templates (lib/site/quoteModels.*):
// the budget of the typical job (sentence of the summary with the amount), the
// main unit prices and the day-work rates. Texts in lib/site/workPrices.json,
// also read by scripts/seo-routes.mjs.

const GROUP_KEYS: QuoteGroup[] = ['batiment', 'etudes', 'services', 'creatifs'];
// Lump sums say nothing about a unit price.
const LUMP = new Set(['fft', 'pauschal', 'forf.']);
const PCT = /cent|Prozent/;

// The sentence of the summary that gives the budget ("Pour …, comptez CHF …").
export function budgetSentence(summary: string): string {
  const out: string[] = [];
  for (const part of summary.split(/(?<=\.)\s+/)) {
    if (out.length && /\b(inkl|exkl|ca|bzw|Nr|n|z\.B)\.$/.test(out[out.length - 1])) out[out.length - 1] += ` ${part}`;
    else out.push(part);
  }
  return out.filter((p) => p.includes('CHF')).pop() ?? '';
}

// The lines that weigh most in the quote, priced per unit (at most 5).
export function mainUnitPrices(m: QuoteModel, max = 5) {
  return m.chapters
    .flatMap((c) => c.lines)
    .filter((l) => !LUMP.has(l.unit) && l.price > 0)
    .sort((a, b) => b.qty * b.price - a.qty * a.price)
    .slice(0, max);
}

export function tradeAnchor(slug: string): string {
  return `prix-${slug}`;
}

export function WorkPrices({ locale = 'fr' }: { locale?: QuoteLocale }) {
  const { phone, tablet } = useSiteLayout();
  const c = COPY[locale];
  const groups = HUB[locale].groups;
  const h1 = phone ? 38 : tablet ? 46 : 56;
  const models = quoteModelsFor(locale);
  return (
    <SitePage title={c.title} description={c.description}>
      <View style={{ paddingTop: phone ? 32 : 58, paddingBottom: phone ? 60 : 96 }}>
        <Wrap>
          <Breadcrumbs items={[{ label: c.home, href: locale === 'fr' ? '/' : `/${locale}` }, { label: c.section }]} />
          <Eyebrow style={{ marginTop: phone ? 20 : 28 }}>{c.section}</Eyebrow>
          <Headline level={1} plain={c.h1} accent={c.accent} size={h1} style={{ marginTop: 16, marginBottom: 20, letterSpacing: phone ? -1.4 : -2.4 }} />
          <Text style={[sans, styles.lede, phone && { fontSize: 15, lineHeight: 25 }]}>{c.lede}</Text>
          <Text style={[sans, styles.note]}>{c.note}</Text>

          <View style={{ marginTop: phone ? 28 : 40 }}>
            <Text style={[sans, styles.jump]}>{c.jump}</Text>
            <View style={styles.chips}>
              {models.map((m) => (
                <Link key={m.slug} href={`#${tradeAnchor(m.slug)}` as any} style={styles.chip as any}>
                  <Text style={[sans, styles.chipText]}>{m.trade}</Text>
                </Link>
              ))}
            </View>
          </View>

          {GROUP_KEYS.map((g) => {
            const items = models.filter((m) => m.group === g);
            if (!items.length) return null;
            return (
              <View key={g} style={{ marginTop: phone ? 44 : 64 }}>
                <Headline plain={groups[g]} size={phone ? 26 : 34} style={{ marginBottom: 8 }} />
                {items.map((m) => {
                  const lines = mainUnitPrices(m);
                  const regie = (m.regie ?? []).filter((r) => !PCT.test(r.unit));
                  return (
                    <View key={m.slug} nativeID={tradeAnchor(m.slug)} style={[styles.card, phone && { padding: 18 }]}>
                      <Text role="heading" aria-level={2} style={[sans, styles.trade]}>{m.trade}</Text>
                      <Text style={[sans, styles.label]}>{c.budget}</Text>
                      <Text style={[sans, styles.budget]}>{budgetSentence(m.summary)}</Text>
                      <View style={[styles.cols, phone && { flexDirection: 'column', gap: 18 }]}>
                        {lines.length ? (
                          <View style={{ flex: 3 }}>
                            <Text style={[sans, styles.label]}>{c.unitPrices}</Text>
                            {lines.map((l) => (
                              <View key={l.label} style={styles.row}>
                                <Text style={[sans, styles.rowLabel]}>{l.label}</Text>
                                <Text style={[sans, styles.rowPrice]}>{`CHF ${chf(l.price, Number.isInteger(l.price) ? 0 : 2)} / ${l.unit}`}</Text>
                              </View>
                            ))}
                          </View>
                        ) : null}
                        {regie.length ? (
                          <View style={{ flex: 2 }}>
                            <Text style={[sans, styles.label]}>{c.regie}</Text>
                            {regie.map((r) => (
                              <View key={r.label} style={styles.row}>
                                <Text style={[sans, styles.rowLabel]}>{r.label}</Text>
                                <Text style={[sans, styles.rowPrice]}>{`CHF ${chf(r.rate, 0)} ${r.unit}`}</Text>
                              </View>
                            ))}
                          </View>
                        ) : null}
                      </View>
                      <Link href={quoteModelHref(m.slug, locale) as any} style={styles.more as any}>
                        <Text style={[sans, styles.moreText]}>{c.seeQuote}</Text>
                        <Feather name="arrow-right" size={14} color={site.copper} />
                      </Link>
                    </View>
                  );
                })}
              </View>
            );
          })}

          <View style={{ marginTop: phone ? 56 : 80, maxWidth: 860 }}>
            <Headline plain={c.faqTitle} size={phone ? 26 : 34} style={{ marginBottom: 24 }} />
            {c.faq.map((f, i) => (
              <FaqItem key={f.q} q={f.q} a={f.a} last={i === c.faq.length - 1} />
            ))}
          </View>
        </Wrap>
      </View>
    </SitePage>
  );
}

const styles = StyleSheet.create({
  lede: { fontSize: 17, lineHeight: 28, color: site.muted, maxWidth: 820 },
  note: { fontSize: 13, lineHeight: 20, color: site.muted, maxWidth: 820, marginTop: 14 },
  jump: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4, color: site.ink, marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: site.line, backgroundColor: site.white, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  chipText: { fontSize: 13, color: site.ink },
  card: { backgroundColor: site.white, borderWidth: 1, borderColor: site.line, borderRadius: 10, padding: 26, marginTop: 16 },
  trade: { fontSize: 22, fontWeight: '600', color: site.ink, marginBottom: 12 },
  label: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6, color: site.copper, textTransform: 'uppercase', marginBottom: 6 },
  budget: { fontSize: 15, lineHeight: 24, color: site.ink, marginBottom: 18 },
  cols: { flexDirection: 'row', gap: 32 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#f0ece4' },
  rowLabel: { fontSize: 13.5, lineHeight: 20, color: site.ink, flex: 1 },
  rowPrice: { fontSize: 13.5, lineHeight: 20, color: site.ink, fontWeight: '600', fontVariant: ['tabular-nums'], textAlign: 'right' },
  more: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16, alignSelf: 'flex-start' },
  moreText: { fontSize: 13.5, fontWeight: '600', color: site.copper },
});

// On a trade page: the short summary of the trade's quote (budget, vocabulary),
// its main unit prices and links to the full quote and to every price.
export function TradePrices({ slug, locale = 'fr' }: { slug: string; locale?: QuoteLocale }) {
  const { phone, h2Size } = useSiteLayout();
  const m = quoteModel(slug, locale);
  if (!m) return null;
  const c = COPY[locale];
  const lines = mainUnitPrices(m, 4);
  return (
    <View>
      <Eyebrow label style={{ marginBottom: 14 }}>{c.tradeEyebrow}</Eyebrow>
      <Headline plain={c.tradeTitle} size={h2Size} style={{ marginBottom: 18 }} />
      <Text style={[sans, styles.budget, { maxWidth: 860 }, phone && { fontSize: 15, lineHeight: 24 }]}>{m.summary}</Text>
      {lines.length ? (
        <View style={{ maxWidth: 860 }}>
          <Text style={[sans, styles.label]}>{c.unitPrices}</Text>
          {lines.map((l) => (
            <View key={l.label} style={styles.row}>
              <Text style={[sans, styles.rowLabel]}>{l.label}</Text>
              <Text style={[sans, styles.rowPrice]}>{`CHF ${chf(l.price, Number.isInteger(l.price) ? 0 : 2)} / ${l.unit}`}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: phone ? 'column' : 'row', gap: phone ? 12 : 28, marginTop: 22 }}>
        <TextLink label={c.seeQuote} href={quoteModelHref(m.slug, locale)} color={site.copper} size={14} />
        <TextLink label={c.allPrices} href={`${c.path}#${tradeAnchor(m.slug)}`} size={14} />
      </View>
    </View>
  );
}
