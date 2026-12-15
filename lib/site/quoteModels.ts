import FR from './quoteModels.fr.json';

// Quote templates per trade (cantia.ch/modeles-devis): a full Swiss quote
// for a realistic job (fictitious company and client), with the CFC chapters,
// quantities and unit prices, the VAT at 8.1 % and the total rounded to
// 5 centimes, followed by how it is built, the day-work rates, the terms and
// a FAQ. Texts in lib/site/quoteModels.fr.json, also read by
// scripts/seo-routes.mjs (meta tags, FAQPage, sitemap).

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

export const QUOTE_MODELS: QuoteModel[] = FR as QuoteModel[];

export function quoteModel(slug: string): QuoteModel | undefined {
  return QUOTE_MODELS.find((m) => m.slug === slug);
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
