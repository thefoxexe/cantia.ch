import { StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Btn, Eyebrow, Headline, Wrap } from './Primitives';
import { Breadcrumbs, SitePage, paperShadow, useSiteLayout } from './Sections';
import { FaqItem } from './FamilyPage';
import { QUOTE_BASE, VAT_RATE, chapterHeading, chf, lineTotal, qty, quoteModelHref, quoteModelsFor, quoteTotals, type QuoteLocale, type QuoteModel } from '../../lib/site/quoteModels';
import { localHref } from '../../lib/site/localPaths';
import { authHref } from '../../lib/appHost';
import { sans, site } from '../../lib/siteTheme';

// cantia.ch/modeles-devis/<métier>: one complete Swiss quote for a typical
// job of the trade, then how it is built. Data: lib/site/quoteModels.ts.

const MONTHS: Record<QuoteLocale, string[]> = {
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
};
export function frDate(iso: string, locale: QuoteLocale = 'fr'): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (locale === 'de') return `${d}. ${MONTHS.de[m - 1]} ${y}`;
  if (locale === 'it') return `${d === 1 ? '1º' : d} ${MONTHS.it[m - 1]} ${y}`;
  return `${d}${d === 1 ? 'er' : ''} ${MONTHS.fr[m - 1]} ${y}`;
}

// Interface texts of the page per language (the quote itself comes from the data).
const UI = {
  fr: {
    home: 'Accueil', homeHref: '/', section: 'Modèles de devis', eyebrow: 'Modèle de devis', inShort: 'EN BREF',
    updated: (d: string) => `Mis à jour le ${d} · Prix indicatifs hors TVA, Suisse romande · Entreprise et client fictifs`,
    use: 'Utiliser ce modèle dans Cantia', tradeCta: (t: string) => `Cantia pour ${t.toLowerCase()}s`,
    ide: 'IDE', client: 'Client', docTitle: 'Devis n°', date: 'Date', validity: 'Validité', validityValue: '3 mois', site: 'Chantier', object: 'Objet',
    colLabel: 'Désignation', colQty: 'Quantité', colPrice: 'Prix unit.', colTotal: 'Montant CHF',
    chapterTotal: (t: string) => `Total ${t.toLowerCase()}`,
    subtotal: 'Sous-total', discount: 'Rabais', net: 'Total net hors TVA', vat: 'TVA', vatOn: 'sur', rounding: 'Arrondi', total: 'Total TTC',
    conditions: 'Conditions', signFor: 'Pour', signClient: 'Bon pour accord, date et signature du client',
    fictitious: 'Exemple fictif : entreprise, client et numéro IDE inventés. Les prix sont des ordres de grandeur pour la Suisse romande en 2026, à adapter à vos coûts.',
    useNote: 'Le modèle s’ouvre dans votre compte comme un nouveau devis, prêt à adapter à votre client et à vos prix. 14 jours d’essai.',
    regieTitle: 'Tarifs en régie de référence',
    regieText: 'Ce qui n’est pas prévu au devis se facture en régie, sur bon signé. Fourchettes courantes en Suisse romande, hors TVA :',
    forgotten: 'Les postes souvent oubliés', faq: 'Questions fréquentes', faqTitle: (t: string) => `Devis ${t.toLowerCase()} : vos questions`,
    others: 'Autres modèles de devis', all: 'Tous les modèles',
  },
  de: {
    home: 'Startseite', homeHref: '/de', section: 'Offertvorlagen', eyebrow: 'Offertvorlage', inShort: 'KURZ GESAGT',
    updated: (d: string) => `Aktualisiert am ${d} · Richtpreise exkl. MWST, Deutschschweiz · Firma und Kunde fiktiv`,
    use: 'Diese Vorlage in Cantia verwenden', tradeCta: (t: string) => `Cantia für ${t}`,
    ide: 'UID', client: 'Kunde', docTitle: 'Offerte Nr.', date: 'Datum', validity: 'Gültigkeit', validityValue: '3 Monate', site: 'Baustelle', object: 'Betreff',
    colLabel: 'Bezeichnung', colQty: 'Menge', colPrice: 'Einheitspreis', colTotal: 'Betrag CHF',
    chapterTotal: (t: string) => `Total ${t}`,
    subtotal: 'Zwischentotal', discount: 'Rabatt', net: 'Total netto exkl. MWST', vat: 'MWST', vatOn: 'auf', rounding: 'Rundung', total: 'Total inkl. MWST',
    conditions: 'Bedingungen', signFor: 'Für', signClient: 'Auftrag erteilt: Datum und Unterschrift des Kunden',
    fictitious: 'Fiktives Beispiel: Firma, Kunde und UID-Nummer sind erfunden. Die Preise sind Richtwerte für die Deutschschweiz 2026 und an Ihre Kosten anzupassen.',
    useNote: 'Die Vorlage öffnet sich in Ihrem Konto als neue Offerte, bereit für Ihren Kunden und Ihre Preise. 14 Tage Testphase.',
    regieTitle: 'Regieansätze als Referenz',
    regieText: 'Was nicht in der Offerte steht, wird in Regie auf unterschriebenem Rapport verrechnet. Übliche Bandbreiten in der Deutschschweiz, exkl. MWST:',
    forgotten: 'Oft vergessene Positionen', faq: 'Häufige Fragen', faqTitle: (t: string) => `Offerte ${t}: Ihre Fragen`,
    others: 'Weitere Offertvorlagen', all: 'Alle Vorlagen',
  },
  it: {
    home: 'Home', homeHref: '/it', section: 'Modelli di preventivo', eyebrow: 'Modello di preventivo', inShort: 'IN BREVE',
    updated: (d: string) => `Aggiornato il ${d} · Prezzi indicativi IVA esclusa, Svizzera · Azienda e cliente fittizi`,
    use: 'Usa questo modello in Cantia', tradeCta: (t: string) => `Cantia per ${t.toLowerCase()}`,
    ide: 'IDI', client: 'Cliente', docTitle: 'Preventivo n.', date: 'Data', validity: 'Validità', validityValue: '3 mesi', site: 'Cantiere', object: 'Oggetto',
    colLabel: 'Descrizione', colQty: 'Quantità', colPrice: 'Prezzo unit.', colTotal: 'Importo CHF',
    chapterTotal: (t: string) => `Totale ${t.toLowerCase()}`,
    subtotal: 'Subtotale', discount: 'Sconto', net: 'Totale netto IVA esclusa', vat: 'IVA', vatOn: 'su', rounding: 'Arrotondamento', total: 'Totale IVA inclusa',
    conditions: 'Condizioni', signFor: 'Per', signClient: 'Per accettazione, data e firma del cliente',
    fictitious: 'Esempio fittizio: azienda, cliente e numero IDI inventati. I prezzi sono ordini di grandezza per la Svizzera nel 2026, da adattare ai vostri costi.',
    useNote: 'Il modello si apre nel vostro account come nuovo preventivo, pronto da adattare al vostro cliente e ai vostri prezzi. 14 giorni di prova.',
    regieTitle: 'Tariffe a regia di riferimento',
    regieText: 'Ciò che non è previsto nel preventivo si fattura a regia, su rapporto firmato. Forchette correnti in Svizzera, IVA esclusa:',
    forgotten: 'Le voci dimenticate più spesso', faq: 'Domande frequenti', faqTitle: (t: string) => `Preventivo ${t.toLowerCase()}: le vostre domande`,
    others: 'Altri modelli di preventivo', all: 'Tutti i modelli',
  },
};
// « CHF 95.– l’heure », or « 15 % du prix d’achat en sus » for a percentage.
const PCT = /^(pour cent|Prozent|per cento)\s*/;
function regieRate(rate: number, unit: string): string {
  return PCT.test(unit) ? `${rate} % ${unit.replace(PCT, '')}`.trim() : `CHF ${chf(rate, 0)}.– ${unit}`;
}
const shortDate = (iso: string) => iso.split('-').reverse().join('.');

export function QuoteModelPage({ model: m, locale = 'fr' }: { model: QuoteModel; locale?: QuoteLocale }) {
  const u = UI[locale];
  const sep = locale === 'fr' ? ' : ' : ': ';
  const { phone, tablet } = useSiteLayout();
  const t = quoteTotals(m);
  const h1 = phone ? 36 : tablet ? 44 : 52;
  const others = quoteModelsFor(locale).filter((x) => x.slug !== m.slug && x.group === m.group).slice(0, 8);

  return (
    <SitePage title={m.seoTitle} description={m.seoDescription}>
      <View style={{ paddingTop: phone ? 32 : 58, paddingBottom: phone ? 40 : 64 }}>
        <Wrap>
          <Breadcrumbs items={[{ label: u.home, href: u.homeHref }, { label: u.section, href: QUOTE_BASE[locale] }, { label: m.trade }]} />
          <Eyebrow style={{ marginTop: phone ? 20 : 28 }}>{`${u.eyebrow} · ${m.trade}`}</Eyebrow>
          <Headline level={1} plain={m.h1} accent={m.h1Accent} size={h1} style={{ marginTop: 16, marginBottom: 22, letterSpacing: phone ? -1.4 : -2.2 }} />

          {/* The short answer first: what search engines and AI assistants quote. */}
          <View style={styles.summary}>
            <Text style={[sans, styles.summaryLabel]}>{u.inShort}</Text>
            <Text style={[sans, styles.summaryText, phone && { fontSize: 15, lineHeight: 24 }]}>{m.summary}</Text>
            <Text style={[sans, styles.updated]}>{u.updated(frDate(m.updated, locale))}</Text>
          </View>

          <View style={{ flexDirection: phone ? 'column' : 'row', gap: 12, marginTop: 24 }}>
            <Btn label={u.use} href={authHref('signup', { template: m.slug })} />
            {m.tradePage ? <Btn label={m.tradeCta ?? u.tradeCta(m.trade)} href={localHref(locale === 'fr' ? `/${m.tradePage}` : `/${locale}/${m.tradePage}`)} tone="light" /> : null}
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
                <Text style={[sans, styles.small]}>{`${u.ide} ${m.company.ide}`}</Text>
              </View>
              <View style={[{ flex: 1 }, !phone && { alignItems: 'flex-end' }]}>
                <Text style={[sans, styles.small, { color: site.muted }]}>{u.client}</Text>
                <Text style={[sans, styles.clientName]}>{m.client.name}</Text>
                <Text style={[sans, styles.small]}>{m.client.address}</Text>
              </View>
            </View>

            <Text style={[sans, styles.docTitle, phone && { fontSize: 20 }]}>{`${u.docTitle} ${m.quote.number}`}</Text>
            <View style={[styles.metaRow, phone && { flexDirection: 'column', gap: 4 }]}>
              <Meta sep={sep} label={u.date} value={shortDate(m.quote.date)} />
              <Meta sep={sep} label={u.validity} value={u.validityValue} />
              <Meta sep={sep} label={u.site} value={m.quote.site} />
            </View>
            <Text style={[sans, styles.object]}>
              <Text style={{ fontWeight: '700' }}>{`${u.object}${sep}`}</Text>
              {m.quote.object}
            </Text>

            {!phone ? (
              <View style={[styles.row, styles.headRow]}>
                <Text style={[sans, styles.th, { flex: 1 }]}>{u.colLabel}</Text>
                <Text style={[sans, styles.th, styles.colQty]}>{u.colQty}</Text>
                <Text style={[sans, styles.th, styles.colPrice]}>{u.colPrice}</Text>
                <Text style={[sans, styles.th, styles.colTotal]}>{u.colTotal}</Text>
              </View>
            ) : null}

            {m.chapters.map((c, ci) => (
              <View key={c.title} style={{ marginTop: 18 }}>
                <View style={styles.chapterRow}>
                  <Text style={[sans, styles.chapter]}>{chapterHeading(c.code, c.title, locale)}</Text>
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
                {phone ? <Text style={[sans, styles.phoneChapterTotal]}>{`${u.chapterTotal(c.title)}${sep}CHF ${chf(t.chapters[ci])}`}</Text> : null}
              </View>
            ))}

            <View style={[styles.totals, !phone && { alignSelf: 'flex-end', width: 380 }]}>
              <TotalRow label={u.subtotal} value={chf(t.subtotal)} />
              {t.discount ? <TotalRow label={`${u.discount} ${m.discountPct} %`} value={chf(-t.discount)} /> : null}
              {t.discount ? <TotalRow label={u.net} value={chf(t.net)} /> : null}
              <TotalRow label={`${u.vat} ${locale === 'fr' ? String(VAT_RATE).replace('.', ',') : VAT_RATE} % ${u.vatOn} CHF ${chf(t.net)}`} value={chf(t.vat)} />
              {t.rounding ? <TotalRow label={u.rounding} value={chf(t.rounding)} /> : null}
              <TotalRow label={u.total} value={`CHF ${chf(t.total)}`} strong />
            </View>

            <View style={{ marginTop: 28 }}>
              <Text style={[sans, styles.condTitle]}>{u.conditions}</Text>
              {m.conditions.map((c) => (
                <Text key={c} style={[sans, styles.cond]}>{`– ${c}`}</Text>
              ))}
            </View>
            <View style={[styles.signRow, phone && { flexDirection: 'column', gap: 18 }]}>
              <Text style={[sans, styles.sign]}>{`${u.signFor} ${m.company.name}`}</Text>
              <Text style={[sans, styles.sign]}>{u.signClient}</Text>
            </View>
          </View>
          <Text style={[sans, styles.paperNote]}>{u.fictitious}</Text>
          <View style={{ alignItems: 'center', marginTop: phone ? 22 : 30, gap: 10 }}>
            <Btn label={u.use} href={authHref('signup', { template: m.slug })} />
            <Text style={[sans, styles.paperNote, { marginTop: 0 }]}>{u.useNote}</Text>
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
              <Headline plain={u.regieTitle} size={phone ? 24 : 30} />
              <Text style={[sans, styles.body, phone && { fontSize: 15, lineHeight: 25 }]}>
                {u.regieText}
              </Text>
              <View style={styles.regie}>
                {m.regie.map((r, i) => (
                  <View key={r.label} style={[styles.regieRow, i === m.regie!.length - 1 && { borderBottomWidth: 0 }]}>
                    <Text style={[sans, styles.label, { flex: 1 }]}>{r.label}</Text>
                    <Text style={[sans, styles.num, { fontWeight: '600' }]}>{regieRate(r.rate, r.unit)}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <View style={{ marginBottom: phone ? 34 : 44 }}>
            <Headline plain={u.forgotten} size={phone ? 24 : 30} />
            {m.forgotten.map((f) => (
              <View key={f} style={styles.bullet}>
                <Feather name="check" size={15} color={site.copper} style={{ marginTop: 5 }} />
                <Text style={[sans, styles.body, { marginTop: 0, flex: 1 }, phone && { fontSize: 15, lineHeight: 25 }]}>{f}</Text>
              </View>
            ))}
          </View>

          <Eyebrow>{u.faq}</Eyebrow>
          <Headline plain={u.faqTitle(m.trade)} size={phone ? 26 : 34} style={{ marginTop: 14, marginBottom: 24 }} />
          {m.faq.map((f, i) => (
            <FaqItem key={f.q} q={f.q} a={f.a} last={i === m.faq.length - 1} />
          ))}

          {others.length ? (
            <View style={{ marginTop: phone ? 44 : 64 }}>
              <Text style={[sans, styles.condTitle]}>{u.others}</Text>
              <View style={styles.chips}>
                {others.map((o) => (
                  <Link key={o.slug} href={quoteModelHref(o.slug, locale) as any} style={styles.chip as any}>
                    <Text style={[sans, styles.chipText]}>{o.trade}</Text>
                  </Link>
                ))}
                <Link href={QUOTE_BASE[locale] as any} style={styles.chip as any}>
                  <Text style={[sans, styles.chipText, { color: site.copper }]}>{u.all}</Text>
                </Link>
              </View>
            </View>
          ) : null}
        </Wrap>
      </View>
    </SitePage>
  );
}

function Meta({ label, value, sep }: { label: string; value: string; sep: string }) {
  return (
    <Text style={[sans, styles.small]}>
      <Text style={{ color: site.muted }}>{`${label}${sep}`}</Text>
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
