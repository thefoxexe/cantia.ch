import FR from './quoteModels.fr.json';
import DE from './quoteModels.de.json';
import IT from './quoteModels.it.json';
import SLUGS from './quoteModelSlugs.json';

// Quote templates per trade (cantia.ch/modeles-devis): a full Swiss quote
// for a realistic job (fictitious company and client), with the CFC chapters,
// quantities and unit prices, the VAT at 8.1 % and the total rounded to
// 5 centimes, followed by how it is built, the day-work rates, the terms and
// a FAQ. Texts in lib/site/quoteModels.<fr|de|it>.json (same models, same
// figures; `slug` is always the French one, the address in German and Italian
// comes from quoteModelSlugs.json), also read by scripts/seo-routes.mjs
// (meta tags, FAQPage, sitemap).

export type QuoteGroup = 'batiment' | 'etudes' | 'services' | 'creatifs';

export interface QuoteLine {
  label: string;
  detail?: string;
  qty: number;
  unit: string;
  price: number;
}

export interface QuoteChapter {
  code?: string;
  title: string;
  lines: QuoteLine[];
}

export interface QuoteModel {
  slug: string;
  trade: string;
  group: QuoteGroup;
  // Libellé du bouton vers la page métier (« Cantia pour les maçons »).
  tradeCta?: string;
  tradePage?: string;
  seoTitle: string;
  seoDescription: string;
  h1: string;
  h1Accent: string;
  summary: string;
  updated: string;
  company: { name: string; address: string; ide: string };
  client: { name: string; address: string };
  quote: { number: string; date: string; object: string; site: string };
  chapters: QuoteChapter[];
  discountPct?: number;
  conditions: string[];
  sections: { title: string; text: string }[];
  regie?: { label: string; rate: number; unit: string }[];
  forgotten: string[];
  faq: { q: string; a: string }[];
}

export const VAT_RATE = 8.1;

export type QuoteLocale = 'fr' | 'de' | 'it';

export const QUOTE_MODELS: QuoteModel[] = FR as QuoteModel[];
const BY_LOCALE: Record<QuoteLocale, QuoteModel[]> = { fr: QUOTE_MODELS, de: DE as QuoteModel[], it: IT as QuoteModel[] };

export function quoteModelsFor(locale: QuoteLocale): QuoteModel[] {
  return BY_LOCALE[locale] ?? [];
}

// By French slug, in a language (undefined when not translated yet).
export function quoteModel(slug: string, locale: QuoteLocale = 'fr'): QuoteModel | undefined {
  return quoteModelsFor(locale).find((m) => m.slug === slug);
}

// Section address per language: /modeles-devis, /de/offertvorlagen, /it/modelli-preventivo.
export const QUOTE_BASE: Record<QuoteLocale, string> = { fr: '/modeles-devis', de: '/de/offertvorlagen', it: '/it/modelli-preventivo' };
const LOCAL_SLUGS = SLUGS as Record<'de' | 'it', Record<string, string>>;

export function quoteLocalSlug(slug: string, locale: QuoteLocale): string {
  return locale === 'fr' ? slug : LOCAL_SLUGS[locale]?.[slug] ?? slug;
}

export function quoteModelHref(slug: string, locale: QuoteLocale): string {
  return `${QUOTE_BASE[locale]}/${quoteLocalSlug(slug, locale)}`;
}

export function quoteModelByLocalSlug(localSlug: string, locale: QuoteLocale): QuoteModel | undefined {
  return quoteModelsFor(locale).find((m) => quoteLocalSlug(m.slug, locale) === localSlug);
}

// Chapter heading: a bare cost-code number gets its system's name (CFC in
// French, BKP in German, CCC in Italian); other codes (SIA phases, CAN/NPK
// positions) are shown as written.
const CODE_PREFIX: Record<QuoteLocale, string> = { fr: 'CFC', de: 'BKP', it: 'CCC' };
export function chapterHeading(code: string | undefined, title: string, locale: QuoteLocale): string {
  if (!code) return title;
  return /^\d/.test(code) ? `${CODE_PREFIX[locale]} ${code} · ${title}` : `${code} · ${title}`;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const round5 = (n: number) => Math.round(n * 20) / 20;

export function lineTotal(l: QuoteLine): number {
  return round2(l.qty * l.price);
}

export function quoteTotals(m: QuoteModel) {
  const chapters = m.chapters.map((c) => round2(c.lines.reduce((s, l) => s + lineTotal(l), 0)));
  const subtotal = round2(chapters.reduce((s, x) => s + x, 0));
  const discount = m.discountPct ? round2((subtotal * m.discountPct) / 100) : 0;
  const net = round2(subtotal - discount);
  const vat = round2((net * VAT_RATE) / 100);
  const exact = round2(net + vat);
  const total = round5(exact);
  return { chapters, subtotal, discount, net, vat, rounding: round2(total - exact), total };
}

// CHF 12’345.60 (Swiss apostrophe, always two decimals).
export function chf(n: number, decimals = 2): string {
  const neg = n < 0;
  const [int, dec] = Math.abs(n).toFixed(decimals).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '’');
  return `${neg ? '−' : ''}${grouped}${dec ? `.${dec}` : ''}`;
}

export function qty(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '');
}
