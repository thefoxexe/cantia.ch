import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Eyebrow, Headline, Hover, TextLink, Wrap, KeywordH1, keywordOf } from './Primitives';
import { Breadcrumbs, DocVisual, PhoneShot, ScreenShot, Section, SectionHead, SitePage, paperShadow, useSiteLayout, usePrefix } from './Sections';
import { useSiteLocale } from './SiteNav';
import { EXPORTS } from './exports';
import { LaptopShot } from './Laptop';
import { APP_SCREENS, type ScreenKind } from './appScreens';
import { SITE_COPY } from '../../lib/site/copy';
import { SITE_PAGES, type FamilyKey, type PageLabels } from '../../lib/site/pages';
import { sans, serif, site } from '../../lib/siteTheme';
import { authHref } from '../../lib/appHost';
import { SiteImage } from './SiteImage';

type IconName = React.ComponentProps<typeof Feather>['name'];

// One icon per tool card, in the order of lib/site/pages.ts.
export const TOOL_ICONS: Record<FamilyKey, IconName[]> = {
  signer: ['users', 'book-open', 'file-text', 'edit-3', 'clipboard', 'trending-up'],
  organiser: ['folder', 'calendar', 'file', 'briefcase', 'lock', 'smartphone'],
  collaborer: ['message-circle', 'camera', 'clock', 'credit-card', 'user', 'shield'],
  facturer: ['repeat', 'grid', 'layers', 'check-circle', 'plus-circle', 'pen-tool'],
  piloter: ['shopping-bag', 'bar-chart-2', 'activity', 'refresh-cw', 'calendar', 'link'],
};

export function FamilyPage({ family }: { family: FamilyKey }) {
  const locale = useSiteLocale();
  const { labels: L, families } = SITE_PAGES[locale];
  const f = families[family];
  const copy = SITE_COPY[locale];
  const p = usePrefix();
  const { phone, tablet, width } = useSiteLayout();
  const X = EXPORTS[locale];
  const PDFS: Partial<Record<FamilyKey, string>> = { signer: X.devis.pdf, organiser: X.planning.pdf, collaborer: X.rapport.pdf, facturer: X.facture.pdf };
  const scrollRef = useRef<ScrollView>(null);
  const anchors = useRef<Record<string, number>>({});
  const setAnchor = (k: string) => (y: number) => {
    anchors.current[k] = y;
  };
  const goTo = (k: string) => scrollRef.current?.scrollTo({ y: Math.max(0, (anchors.current[k] ?? 0) - 8), animated: true });

  const h1Size = phone ? 43 : tablet ? 46 : 56;

  return (
    <SitePage title={f.seoTitle} description={f.seoDescription} scrollRef={scrollRef}>
      {/* Hero */}
      <View style={{ paddingTop: phone ? 32 : 58, paddingBottom: phone ? 35 : 52 }}>
        <Wrap>
          <Breadcrumbs items={[{ label: L.home, href: p || '/' }, { label: L.software, href: `${p}/fonctionnalites` }, { label: f.name }]} />
          <View style={[styles.leadGrid, phone ? { flexDirection: 'column', alignItems: 'stretch', gap: 30 } : { gap: tablet ? 40 : 70 }]}>
            <View style={phone ? undefined : { flex: 1.25, minWidth: 0 }}>
              <KeywordH1>{keywordOf(f.seoTitle)}</KeywordH1>
              <Headline level={1} semanticLevel={2} size={h1Size} plain={f.h1Plain} accent={f.h1Accent} inline={f.h1Plain.includes('\n')} style={[styles.h1, { letterSpacing: phone ? -1.9 : -3, lineHeight: h1Size * 1.07 }]} />
              <Text style={[sans, styles.lead, phone && { fontSize: 16, lineHeight: 26 }]}>{f.lead}</Text>
              <View style={[styles.actions, { gap: phone ? 23 : 25 }]}>
                <View>
                  <Btn label={L.tryCta} href={authHref('signup')} small={phone} />
                </View>
                <View>
                  <TextLink label={L.compare} href={`${p}/tarifs`} size={phone ? 13 : 14} />
                </View>
              </View>
            </View>
            <View style={phone ? undefined : { flex: 0.8, minWidth: 0 }}>
              <HeroVisual family={family} labels={L} />
            </View>
          </View>
          {family === 'signer' || family === 'collaborer' ? (
            <View style={{ marginTop: phone ? 30 : 44 }}>
              {family === 'signer' ? (
                <DocVisual source={X.devisFull.source} ratio={X.devisFull.ratio} alt={L.docAlt.signer} maxHeight={phone ? 460 : 640} />
              ) : (
                <DocVisual source={X.rapport.source} ratio={X.rapport.ratio} alt={L.docAlt.collaborer} maxHeight={phone ? 460 : 640} />
              )}
              <View style={{ marginTop: 16, alignItems: 'center' }}>
                <OpenPdfLink label={L.openPdf} href={PDFS[family]!} />
              </View>
            </View>
          ) : null}
          {family === 'organiser' ? (
            <View style={{ marginTop: phone ? 30 : 44 }}>
              <DocVisual source={X.planning.source} ratio={X.planning.ratio} alt={L.docAlt.organiser} maxHeight={2000} />
              <View style={{ marginTop: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <Text style={[sans, styles.proofNote, { marginTop: 0, maxWidth: 640, fontSize: 14, lineHeight: 22 }]}>{L.planningShowcase.text}</Text>
                <OpenPdfLink label={L.openPdf} href={PDFS.organiser!} />
              </View>
            </View>
          ) : null}
        </Wrap>
      </View>

      {/* In-page navigation */}
      <Wrap>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.subnav, { gap: phone ? 22 : 28 }]} style={styles.subnavFrame}>
          {(['tools', 'steps', 'faq'] as const).map((k, i) => (
            <Hover key={k} onPress={() => goTo(k)} accessibilityRole="link" hover={{ opacity: 0.7 }}>
              {(hovered) => <Text style={[sans, styles.subnavText, phone && { fontSize: 13 }, hovered && { color: site.copper }]}>{L.subnav[i]}</Text>}
            </Hover>
          ))}
          <Link href={`${p}/tarifs` as any} asChild>
            <Hover accessibilityRole="link">{(hovered) => <Text style={[sans, styles.subnavText, phone && { fontSize: 13 }, hovered && { color: site.copper }]}>{L.subnav[3]}</Text>}</Hover>
          </Link>
        </ScrollView>
      </Wrap>

      {/* Tools: one real screen, readable, next to the list (no card grid). */}
      <Section white onLayout={setAnchor('tools')}>
        <SectionHead eyebrow={L.toolsEyebrow} plain={f.toolsTitle.replace('\n', ' ')} text={f.toolsNote} />
        <View style={[styles.toolsRow, phone ? { flexDirection: 'column', gap: 28 } : { gap: tablet ? 36 : 56 }]}>
          <View style={phone ? undefined : { flex: 1.35, minWidth: 0 }}>
            <ScreenShot source={APP_SCREENS[locale][TOOLS_SCREEN[family]]} ratio={0.625} alt={L.appScreen} />
          </View>
          <View style={phone ? undefined : { flex: 1, minWidth: 0 }}>
            {f.tools.map((tool, i) => (
              <View key={tool.title} style={[styles.toolRow, i === 0 && { borderTopWidth: 0, paddingTop: 0 }]}>
                <Text style={[sans, styles.toolTitle]}>
                  {tool.title}
                  {tool.badge ? <Text style={[sans, styles.badgeInline]}>{'  '}{tool.badge}</Text> : null}
                </Text>
                <Text style={[sans, styles.toolText]}>{tool.text}</Text>
                {tool.more ? (
                  <View style={{ marginTop: 8 }}>
                    <TextLink label={L.more} href={`${p}/${tool.more}`} size={13} color={site.copper} />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </View>
      </Section>

      {/* Steps */}
      <Section onLayout={setAnchor('steps')}>
        <SectionHead eyebrow={L.stepsEyebrow} plain={L.stepsTitle} />
        <View style={[styles.steps, phone && { flexDirection: 'column', gap: 10 }]}>
          {f.steps.map((s, i) => (
            <View key={s.title} style={[styles.step, phone ? styles.stepPhone : { flex: 1 }]}>
              <View style={phone ? { flex: 1 } : undefined}>
                <Text style={[sans, styles.stepTitle, phone && { marginTop: 4 }]}>{s.title}</Text>
                <Text style={[sans, styles.stepText]}>{s.text}</Text>
              </View>
            </View>
          ))}
        </View>
      </Section>

      {family === 'facturer' ? (
        <Section white>
          <View style={[styles.showcase, phone ? { flexDirection: 'column', alignItems: 'stretch', gap: 30 } : { gap: tablet ? 40 : 70 }]}>
            <View style={phone ? undefined : { flex: 1 }}>
              <DocVisual source={X.facture.source} ratio={X.facture.ratio} alt={L.docAlt.facturer} maxHeight={phone ? 380 : 460} />
              <View style={{ marginTop: 18, alignItems: 'center' }}>
                <OpenPdfLink label={L.openPdf} href={PDFS.facturer!} />
              </View>
            </View>
            <View style={phone ? undefined : { flex: 0.8 }}>
              <Eyebrow>{L.showcaseEyebrow}</Eyebrow>
              <Headline plain={L.showcasePlain} accent={L.showcaseAccent} size={phone ? 32 : 42} style={{ marginTop: 15, marginBottom: 22 }} />
              <Text style={[sans, styles.copy]}>{L.showcaseText}</Text>
            </View>
          </View>
        </Section>
      ) : null}

      {/* FAQ */}
      <Section onLayout={setAnchor('faq')}>
        <View style={styles.faq}>
          <Eyebrow>{L.faqEyebrow}</Eyebrow>
          <Headline plain={L.faqTitle} size={phone ? 32 : 42} style={{ marginTop: 15, marginBottom: 30 }} />
          {f.faq.map((q, i) => (
            <FaqItem key={q.q} q={q.q} a={q.a} last={i === f.faq.length - 1} />
          ))}
        </View>
      </Section>

      {/* Related */}
      <Section white>
        <SectionHead eyebrow={L.relatedEyebrow} plain={L.relatedTitle} />
        <View style={[styles.related, phone && { flexDirection: 'column', gap: 12 }]}>
          {f.related.map((k) => {
            const fam = copy.families.find((x) => x.key === k)!;
            return (
              <Link key={k} href={`${p}/${k}` as any} asChild>
                <Hover accessibilityRole="link" base={[styles.relatedCard, phone ? { padding: 23 } : { flex: 1 }]} hover={{ borderColor: site.copper }}>
                  <View style={{ flex: 1 }}>
                    <Text style={[sans, styles.relatedName]}>{fam.name}</Text>
                    <Text style={[sans, styles.relatedText]}>{fam.text}</Text>
                  </View>
                  <Feather name="arrow-right" size={18} color={site.ink} />
                </Hover>
              </Link>
            );
          })}
        </View>
      </Section>
    </SitePage>
  );
}

function OpenPdfLink({ label, href }: { label: string; href: string }) {
  const open = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(href, '_blank', 'noopener');
  };
  return (
    <Hover onPress={open} accessibilityRole="link" base={styles.inlineLink} hover={{ opacity: 0.75 }}>
      <Text style={[sans, { fontSize: 14, fontWeight: '600', color: site.ink }]}>{label}</Text>
      <Feather name="external-link" size={14} color={site.ink} />
    </Hover>
  );
}

export function FaqItem({ q, a, last }: { q: string; a: string; last?: boolean }) {
  const [open, setOpen] = useState(false);
  const { phone } = useSiteLayout();
  return (
    <View style={[styles.faqItem, last && { borderBottomWidth: 1 }]}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" aria-expanded={open} style={styles.faqQ}>
        <Text style={[sans, styles.faqQText, phone && { fontSize: 15, lineHeight: 22 }]}>{q}</Text>
        <Text style={[sans, styles.faqSign]}>{open ? '−' : '+'}</Text>
      </Pressable>
      {/* Kept in the page when closed so the answer stays readable by search engines. */}
      <Text style={[sans, styles.faqA, phone && { fontSize: 14, lineHeight: 23 }, !open && styles.hidden]}>{a}</Text>
    </View>
  );
}

// The real screen of the family's main feature, in the laptop.
const FAMILY_SCREEN: Record<FamilyKey, ScreenKind> = { signer: 'devis', organiser: 'planning', collaborer: 'rapports-chantier', facturer: 'facturation', piloter: 'tresorerie' };
// A second screen, large, next to the list of tools.
const TOOLS_SCREEN: Record<FamilyKey, ScreenKind> = { signer: 'soumissions', organiser: 'chantier', collaborer: 'rh-salaires', facturer: 'travaux-supplementaires', piloter: 'rentabilite' };

function HeroVisual({ family, labels: L }: { family: FamilyKey; labels: PageLabels }) {
  const locale = useSiteLocale();
  return <LaptopShot source={APP_SCREENS[locale][FAMILY_SCREEN[family]]} alt={L.appScreen} priority />;
}

// The sand ground with a real phone screen of the app, cropped at the bottom.
export function PhoneStage({ shot, alt, caption }: { shot: { source: any; ratio: number }; alt: string; caption: string }) {
  const { phone } = useSiteLayout();
  const h = phone ? 380 : 420;
  // Sized in CSS (60 % of the stage, 250 px at most), so the pre-rendered
  // page already shows the phone; the stage crops it at the bottom.
  return (
    <View>
      <View style={[styles.visual, { height: h, overflow: 'hidden' }]}>
        <View style={{ position: 'absolute', top: 34, left: 0, right: 0, alignItems: 'center' }}>
          <View style={[phoneFrame.outer, paperShadow]}>
            <View style={phoneFrame.screen}>
              <SiteImage source={shot.source} style={{ width: '100%', aspectRatio: 1 / shot.ratio }} resizeMode="cover" alt={alt} />
            </View>
          </View>
        </View>
      </View>
      <Text style={[sans, styles.stageCaption]}>{caption.toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  leadGrid: { flexDirection: 'row', alignItems: 'center' },
  h1: { marginTop: 17, marginBottom: 21, fontWeight: '400', maxWidth: 850 },
  lead: { fontSize: 18, color: site.muted, lineHeight: 30, maxWidth: 610 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: 26 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 24 },
  tag: { fontSize: 9, color: '#6b6f65', borderWidth: 1, borderColor: site.line, borderRadius: 3, paddingVertical: 5, paddingHorizontal: 9 },
  subnavFrame: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: site.line },
  subnav: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16 },
  subnavText: { fontSize: 14, color: site.ink },
  grid3: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 30, rowGap: 30, justifyContent: 'space-between' },
  detailCard: { borderTopWidth: 1, borderTopColor: site.line, paddingTop: 25 },
  detailTitle: { fontSize: 18, lineHeight: 25, letterSpacing: -0.3, color: site.ink, marginTop: 20, marginBottom: 11 },
  detailText: { fontSize: 12, color: site.muted, lineHeight: 23, maxWidth: 500 },
  badge: { alignSelf: 'flex-start', marginTop: 12, fontSize: 8, color: site.copper, borderWidth: 1, borderColor: '#d4b79d', paddingVertical: 3, paddingHorizontal: 6, borderRadius: 3 },
  toolsRow: { flexDirection: 'row', alignItems: 'flex-start' },
  toolRow: { borderTopWidth: 1, borderTopColor: site.line, paddingVertical: 15 },
  toolTitle: { fontSize: 17, fontWeight: '600', letterSpacing: -0.2, color: site.ink },
  toolText: { fontSize: 15, lineHeight: 23, color: site.muted, marginTop: 4 },
  badgeInline: { fontSize: 12, fontWeight: '500', color: site.copper },
  steps: { flexDirection: 'row', gap: 35 },
  step: { borderTopWidth: 1, borderTopColor: site.line, paddingVertical: 22 },
  stepPhone: { flexDirection: 'row', gap: 12, paddingVertical: 18 },
  stepNum: { fontSize: 32, color: site.copper, lineHeight: 38 },
  stepTitle: { fontSize: 19, fontWeight: '500', letterSpacing: -0.4, color: site.ink, marginTop: 12, marginBottom: 8 },
  stepText: { fontSize: 15, color: site.muted, lineHeight: 24 },
  showcase: { flexDirection: 'row', alignItems: 'center' },
  showcaseHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 60, marginBottom: 35 },
  copy: { fontSize: 16, color: site.muted, lineHeight: 27, maxWidth: 420 },
  proofNote: { fontSize: 9, color: '#6b6f65', marginTop: 15 },
  inlineLink: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'center' },
  faq: { maxWidth: 820, width: '100%', marginHorizontal: 'auto' },
  faqItem: { borderTopWidth: 1, borderColor: site.line, paddingVertical: 20 },
  faqQ: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 20 },
  faqQText: { fontSize: 17, color: site.ink, flex: 1 },
  faqSign: { fontSize: 20, color: site.copper, width: 16, textAlign: 'center' },
  faqA: { fontSize: 15, lineHeight: 25, maxWidth: 680, color: site.muted, marginTop: 12 },
  hidden: { display: 'none' },
  related: { flexDirection: 'row', gap: 20 },
  relatedCard: { padding: 28, borderWidth: 1, borderColor: site.line, borderRadius: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: site.white, gap: 20 },
  relatedName: { fontSize: 19, color: site.ink },
  relatedText: { fontSize: 14, color: site.muted, marginTop: 7 },
  visual: { backgroundColor: '#e7e4d8', borderRadius: 10, minHeight: 330, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  stageCaption: { fontSize: 8, color: '#8f927f', letterSpacing: 0.4, marginTop: 12, textAlign: 'center' },
  paperCard: { backgroundColor: '#ffffff', width: '100%', padding: 24, borderWidth: 1, borderColor: '#deded3', borderRadius: 5 },
  paperTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  paperTopText: { fontSize: 8, color: site.copper, fontWeight: '600', letterSpacing: 1 },
  paperTitle: { fontSize: 23, letterSpacing: -0.7, color: site.ink, marginTop: 26, marginBottom: 4 },
  paperSub: { fontSize: 9, lineHeight: 14, color: '#9da18e', marginBottom: 12 },
  hoursRow: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#eceee5' },
  hoursName: { flex: 1, fontSize: 9, color: site.ink },
  hoursHead: { width: 26, textAlign: 'center', fontSize: 8, color: '#9da18e' },
  cell: { width: 26, height: 24, borderRadius: 3, backgroundColor: '#e7eddc', alignItems: 'center', justifyContent: 'center' },
  cellBlank: { backgroundColor: '#f1f2ec' },
  cellText: { fontSize: 7, color: '#7c896a', fontWeight: '600' },
  paperLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 14, borderTopWidth: 1, borderTopColor: '#eceee5', paddingVertical: 11 },
  paperLineText: { fontSize: 10, color: site.ink },
  paperTotal: { color: site.copper, fontWeight: '600' },
  paperCaption: { fontSize: 7, color: '#a0a28f', borderTopWidth: 1, borderTopColor: '#e8ebde', paddingTop: 15, marginTop: 4, letterSpacing: 0.3 },
});

const phoneFrame = StyleSheet.create({
  outer: { width: '60%', maxWidth: 250, padding: 8, borderRadius: 35, backgroundColor: '#1f231d' },
  screen: { width: '100%', overflow: 'hidden', borderRadius: 26, backgroundColor: '#f7f1e6' },
});
