import { StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Eyebrow, Headline, Wrap } from './Primitives';
import { Breadcrumbs, SitePage, paperShadow, useSiteLayout } from './Sections';
import { FaqItem } from './FamilyPage';
import { QUOTE_MODELS, VAT_RATE, chf, lineTotal, qty, quoteTotals, type QuoteModel } from '../../lib/site/quoteModels';
import { authHref } from '../../lib/appHost';
import { sans, site } from '../../lib/siteTheme';

// cantia.ch/modeles-devis/<métier>: one complete Swiss quote for a typical
// job of the trade, then how it is built. Data: lib/site/quoteModels.ts.

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export function frDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d}${d === 1 ? 'er' : ''} ${MONTHS[m - 1]} ${y}`;
}
const shortDate = (iso: string) => iso.split('-').reverse().join('.');

export function QuoteModelPage({ model: m }: { model: QuoteModel }) {
  const { phone, tablet } = useSiteLayout();
  const t = quoteTotals(m);
  const h1 = phone ? 36 : tablet ? 44 : 52;
  const others = QUOTE_MODELS.filter((x) => x.slug !== m.slug && x.group === m.group).slice(0, 8);

  return (
    <SitePage title={m.seoTitle} description={m.seoDescription}>
      <View style={{ paddingTop: phone ? 32 : 58, paddingBottom: phone ? 40 : 64 }}>
        <Wrap>
          <Breadcrumbs items={[{ label: 'Accueil', href: '/' }, { label: 'Modèles de devis', href: '/modeles-devis' }, { label: m.trade }]} />
          <Eyebrow style={{ marginTop: phone ? 20 : 28 }}>{`Modèle de devis · ${m.trade}`}</Eyebrow>
          <Headline level={1} plain={m.h1} accent={m.h1Accent} size={h1} style={{ marginTop: 16, marginBottom: 22, letterSpacing: phone ? -1.4 : -2.2 }} />

          {/* The short answer first: what search engines and AI assistants quote. */}
          <View style={styles.summary}>
            <Text style={[sans, styles.summaryLabel]}>EN BREF</Text>
            <Text style={[sans, styles.summaryText, phone && { fontSize: 15, lineHeight: 24 }]}>{m.summary}</Text>
            <Text style={[sans, styles.updated]}>{`Mis à jour le ${frDate(m.updated)} · Prix indicatifs hors TVA, Suisse romande · Entreprise et client fictifs`}</Text>
          </View>

          <View style={{ flexDirection: phone ? 'column' : 'row', gap: 12, marginTop: 24 }}>
            <Btn label="Utiliser ce modèle dans Cantia" href={authHref('signup', { template: m.slug })} />
            {m.tradePage ? <Btn label={m.tradeCta ?? `Cantia pour ${m.trade.toLowerCase()}s`} href={`/${m.tradePage}`} tone="light" /> : null}
          </View>
        </Wrap>
      </View>

      {/* The quote itself, as it would be sent. */}
      <View style={{ backgroundColor: '#e7e4d8', paddingVertical: phone ? 28 : 56 }}>
        <Wrap>
          <View style={[styles.paper, paperShadow, { padding: phone ? 18 : 44 }]}>
            <View style={[styles.docHead, phone && { flexDirection: 'column', gap: 18 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[sans, styles.company]}>{m.company.name}</Text>
                <Text style={[sans, styles.small]}>{m.company.address}</Text>
                <Text style={[sans, styles.small]}>{`IDE ${m.company.ide}`}</Text>
              </View>
              <View style={[{ flex: 1 }, !phone && { alignItems: 'flex-end' }]}>
                <Text style={[sans, styles.small, { color: site.muted }]}>Client</Text>
                <Text style={[sans, styles.clientName]}>{m.client.name}</Text>
                <Text style={[sans, styles.small]}>{m.client.address}</Text>
              </View>
            </View>

            <Text style={[sans, styles.docTitle, phone && { fontSize: 20 }]}>{`Devis n° ${m.quote.number}`}</Text>
            <View style={[styles.metaRow, phone && { flexDirection: 'column', gap: 4 }]}>
              <Meta label="Date" value={shortDate(m.quote.date)} />
              <Meta label="Validité" value="3 mois" />
              <Meta label="Chantier" value={m.quote.site} />
            </View>
            <Text style={[sans, styles.object]}>
              <Text style={{ fontWeight: '700' }}>Objet : </Text>
              {m.quote.object}
            </Text>

            {!phone ? (
              <View style={[styles.row, styles.headRow]}>
                <Text style={[sans, styles.th, { flex: 1 }]}>Désignation</Text>
                <Text style={[sans, styles.th, styles.colQty]}>Quantité</Text>
                <Text style={[sans, styles.th, styles.colPrice]}>Prix unit.</Text>
                <Text style={[sans, styles.th, styles.colTotal]}>Montant CHF</Text>
              </View>
            ) : null}

            {m.chapters.map((c, ci) => (
              <View key={c.title} style={{ marginTop: 18 }}>
                <View style={styles.chapterRow}>
                  <Text style={[sans, styles.chapter]}>{c.code ? `CFC ${c.code} · ${c.title}` : c.title}</Text>
                  {!phone ? <Text style={[sans, styles.chapter, styles.colTotal]}>{chf(t.chapters[ci])}</Text> : null}
                </View>
                {c.lines.map((l, li) =>
                  phone ? (
                    <View key={li} style={styles.phoneLine}>
                      <Text style={[sans, styles.label]}>{l.label}</Text>
                      {l.detail ? <Text style={[sans, styles.detail]}>{l.detail}</Text> : null}
                      <View style={styles.phoneNums}>
                        <Text style={[sans, styles.num]}>{`${qty(l.qty)} ${l.unit} × ${chf(l.price)}`}</Text>
                        <Text style={[sans, styles.num, { fontWeight: '600' }]}>{chf(lineTotal(l))}</Text>
                      </View>
                    </View>
                  ) : (
                    <View key={li} style={styles.row}>
                      <View style={{ flex: 1, paddingRight: 16 }}>
                        <Text style={[sans, styles.label]}>{l.label}</Text>
                        {l.detail ? <Text style={[sans, styles.detail]}>{l.detail}</Text> : null}
                      </View>
                      <Text style={[sans, styles.num, styles.colQty]}>{`${qty(l.qty)} ${l.unit}`}</Text>
                      <Text style={[sans, styles.num, styles.colPrice]}>{chf(l.price)}</Text>
                      <Text style={[sans, styles.num, styles.colTotal]}>{chf(lineTotal(l))}</Text>
                    </View>
                  ),
                )}
                {phone ? <Text style={[sans, styles.phoneChapterTotal]}>{`Total ${c.title.toLowerCase()} : CHF ${chf(t.chapters[ci])}`}</Text> : null}
              </View>
            ))}

            <View style={[styles.totals, !phone && { alignSelf: 'flex-end', width: 380 }]}>
              <TotalRow label="Sous-total" value={chf(t.subtotal)} />
              {t.discount ? <TotalRow label={`Rabais ${m.discountPct} %`} value={chf(-t.discount)} /> : null}
              {t.discount ? <TotalRow label="Total net hors TVA" value={chf(t.net)} /> : null}
              <TotalRow label={`TVA ${String(VAT_RATE).replace(".", ",")} % sur CHF ${chf(t.net)}`} value={chf(t.vat)} />
              {t.rounding ? <TotalRow label="Arrondi" value={chf(t.rounding)} /> : null}
              <TotalRow label="Total TTC" value={`CHF ${chf(t.total)}`} strong />
            </View>

            <View style={{ marginTop: 28 }}>
              <Text style={[sans, styles.condTitle]}>Conditions</Text>
              {m.conditions.map((c) => (
                <Text key={c} style={[sans, styles.cond]}>{`– ${c}`}</Text>
              ))}
            </View>
            <View style={[styles.signRow, phone && { flexDirection: 'column', gap: 18 }]}>
              <Text style={[sans, styles.sign]}>{`Pour ${m.company.name}`}</Text>
              <Text style={[sans, styles.sign]}>Bon pour accord, date et signature du client</Text>
            </View>
          </View>
          <Text style={[sans, styles.paperNote]}>Exemple fictif : entreprise, client et numéro IDE inventés. Les prix sont des ordres de grandeur pour la Suisse romande en 2026, à adapter à vos coûts.</Text>
          <View style={{ alignItems: 'center', marginTop: phone ? 22 : 30, gap: 10 }}>
            <Btn label="Utiliser ce modèle dans Cantia" href={authHref('signup', { template: m.slug })} />
            <Text style={[sans, styles.paperNote, { marginTop: 0 }]}>Le modèle s’ouvre dans votre compte comme un nouveau devis, prêt à adapter à votre client et à vos prix. 14 jours d’essai.</Text>
          </View>
        </Wrap>
      </View>

      <View style={{ paddingVertical: phone ? 48 : 80 }}>
        <Wrap style={{ maxWidth: 860 }}>
          {m.sections.map((s) => (
            <View key={s.title} style={{ marginBottom: phone ? 34 : 44 }}>
              <Headline plain={s.title} size={phone ? 24 : 30} />
              <Text style={[sans, styles.body, phone && { fontSize: 15, lineHeight: 25 }]}>{s.text}</Text>
            </View>
          ))}

          {m.regie?.length ? (
            <View style={{ marginBottom: phone ? 34 : 44 }}>
              <Headline plain="Tarifs en régie de référence" size={phone ? 24 : 30} />
              <Text style={[sans, styles.body, phone && { fontSize: 15, lineHeight: 25 }]}>
                Ce qui n’est pas prévu au devis se facture en régie, sur bon signé. Fourchettes courantes en Suisse romande, hors TVA :
              </Text>
              <View style={styles.regie}>
                {m.regie.map((r, i) => (
                  <View key={r.label} style={[styles.regieRow, i === m.regie!.length - 1 && { borderBottomWidth: 0 }]}>
                    <Text style={[sans, styles.label, { flex: 1 }]}>{r.label}</Text>
                    <Text style={[sans, styles.num, { fontWeight: '600' }]}>{`CHF ${chf(r.rate, 0)}.– ${r.unit}`}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <View style={{ marginBottom: phone ? 34 : 44 }}>
            <Headline plain="Les postes souvent oubliés" size={phone ? 24 : 30} />
            {m.forgotten.map((f) => (
              <View key={f} style={styles.bullet}>
                <Feather name="check" size={15} color={site.copper} style={{ marginTop: 5 }} />
                <Text style={[sans, styles.body, { marginTop: 0, flex: 1 }, phone && { fontSize: 15, lineHeight: 25 }]}>{f}</Text>
              </View>
            ))}
          </View>

          <Eyebrow>Questions fréquentes</Eyebrow>
          <Headline plain={`Devis ${m.trade.toLowerCase()} : vos questions`} size={phone ? 26 : 34} style={{ marginTop: 14, marginBottom: 24 }} />
          {m.faq.map((f, i) => (
            <FaqItem key={f.q} q={f.q} a={f.a} last={i === m.faq.length - 1} />
          ))}

          {others.length ? (
            <View style={{ marginTop: phone ? 44 : 64 }}>
              <Text style={[sans, styles.condTitle]}>Autres modèles de devis</Text>
              <View style={styles.chips}>
                {others.map((o) => (
                  <Link key={o.slug} href={`/modeles-devis/${o.slug}` as any} style={styles.chip as any}>
                    <Text style={[sans, styles.chipText]}>{o.trade}</Text>
                  </Link>
                ))}
                <Link href={'/modeles-devis' as any} style={styles.chip as any}>
                  <Text style={[sans, styles.chipText, { color: site.copper }]}>Tous les modèles</Text>
                </Link>
              </View>
            </View>
          ) : null}
        </Wrap>
      </View>
    </SitePage>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <Text style={[sans, styles.small]}>
      <Text style={{ color: site.muted }}>{`${label} : `}</Text>
      {value}
    </Text>
  );
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={[styles.totalRow, strong && styles.totalStrong]}>
      <Text style={[sans, styles.totalLabel, strong && { fontWeight: '700', color: site.ink }]}>{label}</Text>
      <Text style={[sans, styles.totalValue, strong && { fontWeight: '700', fontSize: 16 }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { backgroundColor: site.white, borderWidth: 1, borderColor: site.line, borderLeftWidth: 3, borderLeftColor: site.copper, borderRadius: 8, padding: 20, maxWidth: 860 },
  summaryLabel: { fontSize: 10, letterSpacing: 1.2, color: site.copper, fontWeight: '700', marginBottom: 8 },
  summaryText: { fontSize: 16, lineHeight: 26, color: site.ink },
  updated: { fontSize: 12, color: site.muted, marginTop: 12 },
  paper: { backgroundColor: '#ffffff', borderRadius: 4, maxWidth: 940, width: '100%', alignSelf: 'center' },
  paperNote: { fontSize: 12, color: '#6b6f65', textAlign: 'center', marginTop: 18, maxWidth: 700, alignSelf: 'center', lineHeight: 19 },
  docHead: { flexDirection: 'row', gap: 30, paddingBottom: 22, borderBottomWidth: 1, borderBottomColor: '#e8e4da' },
  company: { fontSize: 16, fontWeight: '700', color: site.ink, marginBottom: 4 },
  clientName: { fontSize: 14, fontWeight: '600', color: site.ink, marginTop: 2 },
  small: { fontSize: 12.5, color: site.ink, lineHeight: 19 },
  docTitle: { fontSize: 24, fontWeight: '700', color: site.ink, marginTop: 24 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 24, marginTop: 8 },
  object: { fontSize: 13.5, color: site.ink, lineHeight: 21, marginTop: 14, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f0ece4' },
  headRow: { marginTop: 18, borderBottomColor: site.ink, borderBottomWidth: 1.5 },
  th: { fontSize: 11, fontWeight: '700', color: site.muted, letterSpacing: 0.3 },
  colQty: { width: 96, textAlign: 'right' },
  colPrice: { width: 96, textAlign: 'right' },
  colTotal: { width: 112, textAlign: 'right' },
  chapterRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#f6f3ec', paddingVertical: 7, paddingHorizontal: 8, borderRadius: 3 },
  chapter: { fontSize: 12.5, fontWeight: '700', color: site.ink, flexShrink: 1 },
  label: { fontSize: 13, color: site.ink, lineHeight: 19 },
  detail: { fontSize: 11.5, color: site.muted, lineHeight: 17, marginTop: 2 },
  num: { fontSize: 13, color: site.ink, fontVariant: ['tabular-nums'] },
  phoneLine: { paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#f0ece4' },
  phoneNums: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 5 },
  phoneChapterTotal: { fontSize: 12, fontWeight: '600', color: site.ink, textAlign: 'right', marginTop: 6 },
  totals: { marginTop: 24, borderTopWidth: 1.5, borderTopColor: site.ink, paddingTop: 8 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 },
  totalStrong: { borderTopWidth: 1, borderTopColor: '#e8e4da', marginTop: 4, paddingTop: 10 },
  totalLabel: { fontSize: 13, color: site.muted, flexShrink: 1 },
  totalValue: { fontSize: 13, color: site.ink, fontVariant: ['tabular-nums'] },
  condTitle: { fontSize: 13, fontWeight: '700', color: site.ink, marginBottom: 8 },
  cond: { fontSize: 12.5, color: site.ink, lineHeight: 20 },
  signRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 36, paddingTop: 30, borderTopWidth: 1, borderTopColor: '#e8e4da', borderStyle: 'dashed' },
  sign: { fontSize: 12, color: site.muted },
  body: { fontSize: 16, lineHeight: 27, color: site.ink, marginTop: 14 },
  regie: { marginTop: 16, backgroundColor: site.white, borderWidth: 1, borderColor: site.line, borderRadius: 8 },
  regieRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: site.line },
  bullet: { flexDirection: 'row', gap: 12, marginTop: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: site.line, backgroundColor: site.white },
  chipText: { fontSize: 13, color: site.ink },
});
