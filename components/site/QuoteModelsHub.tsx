import { StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Eyebrow, Headline, TextLink, Wrap } from './Primitives';
import { Breadcrumbs, SitePage, useSiteLayout } from './Sections';
import { chf, quoteModelHref, quoteModelsFor, quoteTotals, type QuoteGroup, type QuoteLocale } from '../../lib/site/quoteModels';
import HUB from '../../lib/site/quoteModelsHub.json';
import PRICES from '../../lib/site/workPrices.json';
import TOOL_COPY from '../../lib/tools/copy.json';

const TOOL_NAMES = TOOL_COPY.registry as unknown as Record<'fr' | 'de' | 'it', Record<string, [string, string]>>;
import { sans, site } from '../../lib/siteTheme';

// cantia.ch/modeles-devis (/de/offertvorlagen, /it/modelli-preventivo): the
// quote templates, one card per trade. Texts in lib/site/quoteModelsHub.json,
// also read by scripts/seo-routes.mjs.

const GROUP_KEYS: QuoteGroup[] = ['batiment', 'etudes', 'services', 'creatifs'];

export function QuoteModelsHub({ locale = 'fr' }: { locale?: QuoteLocale }) {
  const { phone, tablet } = useSiteLayout();
  const c = HUB[locale];
  const h1 = phone ? 38 : tablet ? 46 : 56;
  const cols = phone ? 1 : tablet ? 2 : 3;
  const models = quoteModelsFor(locale);
  return (
    <SitePage title={c.title} description={c.description}>
      <View style={{ paddingTop: phone ? 32 : 58, paddingBottom: phone ? 60 : 96 }}>
        <Wrap>
          <Breadcrumbs items={[{ label: c.home, href: locale === 'fr' ? '/' : `/${locale}` }, { label: c.section }]} />
          <Eyebrow style={{ marginTop: phone ? 20 : 28 }}>{c.section}</Eyebrow>
          <Headline level={1} plain={c.h1} accent={c.accent} size={h1} style={{ marginTop: 16, marginBottom: 20, letterSpacing: phone ? -1.4 : -2.4 }} />
          <Text style={[sans, styles.lede, phone && { fontSize: 15, lineHeight: 25 }]}>{c.lede}</Text>
          <View style={{ marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', columnGap: 28, rowGap: 8 }}>
            <TextLink label={PRICES[locale].section} href={PRICES[locale].path} color={site.copper} size={14} />
            <TextLink label={TOOL_NAMES[locale]['generateur-devis'][0]} href={`${locale === 'fr' ? '' : `/${locale}`}/outils/generateur-devis`} color={site.copper} size={14} />
          </View>

          {GROUP_KEYS.map((g) => {
            const items = models.filter((m) => m.group === g);
            if (!items.length) return null;
            return (
              <View key={g} style={{ marginTop: phone ? 40 : 60 }}>
                <Headline plain={c.groups[g]} size={phone ? 24 : 30} style={{ marginBottom: 20 }} />
                <View style={styles.grid}>
                  {items.map((m) => (
                    <Link key={m.slug} href={quoteModelHref(m.slug, locale) as any} style={[styles.card, { width: cols === 1 ? '100%' : cols === 2 ? '48.5%' : '32%' }] as any}>
                      <View>
                        <Text style={[sans, styles.trade]}>{m.trade}</Text>
                        <Text style={[sans, styles.object]} numberOfLines={3}>{m.quote.object}</Text>
                        <View style={styles.cardFoot}>
                          <Text style={[sans, styles.total]}>{`CHF ${chf(quoteTotals(m).total)} ${c.total}`}</Text>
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
