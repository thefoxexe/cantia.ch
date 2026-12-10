import { StyleSheet, Text, View } from 'react-native';
import { Headline } from './Primitives';
import { useSiteLayout } from './Sections';
import { useSiteLocale } from './SiteNav';
import { SiteImage } from './SiteImage';
import IMAGES from '../../lib/site/productImages.json';
import type { SiteLocale } from '../../lib/site/copy';
import { sans, site } from '../../lib/siteTheme';

// "Cantia en images": real screens of the app next to the document each one
// produces. Real <img> tags with descriptive alt texts, so that search engines
// and AI assistants find pictures of Cantia itself. The files are built by
// scripts/generate-product-images.cjs and listed in the sitemap.

const TITLE: Record<SiteLocale, { plain: string; lead: string }> = {
  fr: { plain: 'Cantia en images', lead: 'Les écrans de l’app et les documents qu’ils produisent, tels que vos clients les reçoivent.' },
  de: { plain: 'Cantia in Bildern', lead: 'Die Bildschirme der App und die Dokumente, die daraus entstehen, so wie Ihre Kunden sie erhalten.' },
  it: { plain: 'Cantia in immagini', lead: 'Le schermate dell’app e i documenti che producono, così come li ricevono i suoi clienti.' },
};

type Item = { file: string; caption: string; alt: string };

export function ProductGallery() {
  const locale = useSiteLocale();
  const { phone } = useSiteLayout();
  const items = (IMAGES as Record<SiteLocale, Item[]>)[locale];
  const t = TITLE[locale];
  return (
    <View style={[styles.section, phone && { paddingTop: 30 }]}>
      <Headline level={2} plain={t.plain} size={phone ? 26 : 29} style={{ letterSpacing: -1, marginBottom: 10 }} />
      <Text style={[sans, styles.lead]}>{t.lead}</Text>
      <View style={[styles.grid, { gap: phone ? 22 : 28 }]}>
        {items.map((it) => (
          <View key={it.file} style={[styles.item, { width: phone ? '100%' : 'calc(50% - 14px)' as unknown as number }]}>
            <View style={styles.frame}>
              <SiteImage source={{ uri: `/images/produit/${it.file}` }} alt={it.alt} style={styles.img} />
            </View>
            <Text style={[sans, styles.caption]}>{it.caption}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderTopWidth: 1, borderTopColor: site.line, paddingTop: 40, marginTop: 10 },
  lead: { fontSize: 14, color: site.muted, lineHeight: 22, maxWidth: 560, marginBottom: 26 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  item: {},
  frame: { borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: site.line, backgroundColor: site.white },
  img: { width: '100%', aspectRatio: 1.6, height: undefined },
  caption: { fontSize: 13, color: site.ink, marginTop: 10, fontWeight: '500' },
});
