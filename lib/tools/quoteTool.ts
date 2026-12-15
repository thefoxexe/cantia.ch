import { SimplePdf, downloadPdf, wrapText, type Rgb } from '../pdf/simplePdf';
import { r05 } from './calcs';
import { chf, num } from './toolPdf';

// Free quote generator (cantia.ch/outils/generateur-devis): the totals of a
// Swiss quote (VAT 8.1 %, 2.6 % or none, total rounded to 5 centimes) and a
// clean PDF built in the browser. Nothing is sent or stored.

export interface QuoteToolLine {
  label: string;
  qty: string;
  unit: string;
  price: string;
}

export interface QuoteToolInput {
  companyName: string;
  companyAddress: string;
  companyIde: string;
  clientName: string;
  clientAddress: string;
  number: string;
  object: string;
  validityDays: string;
  vatRate: number; // 8.1, 2.6 or 0
  lines: QuoteToolLine[];
  conditions: string;
}

export interface QuoteToolLabels {
  quote: string;
  date: string;
  validity: string;
  validityValue: string; // « {days} jours »
  client: string;
  object: string;
  colLabel: string;
  colQty: string;
  colUnit: string;
  colPrice: string;
  colTotal: string;
  subtotal: string;
  vat: string;
  noVat: string;
  rounding: string;
  total: string;
  totalNoVat: string;
  conditions: string;
  signClient: string;
  page: string;
  madeWith: string;
  dateLocale: string;
}

export function lineAmount(l: QuoteToolLine): number {
  return Math.round(num(l.qty) * num(l.price) * 100) / 100;
}

export function filledLines(lines: QuoteToolLine[]): QuoteToolLine[] {
  return lines.filter((l) => l.label.trim() && num(l.qty) !== 0);
}

export function quoteToolTotals(i: QuoteToolInput) {
  const subtotal = Math.round(filledLines(i.lines).reduce((s, l) => s + lineAmount(l), 0) * 100) / 100;
  const vat = Math.round(subtotal * i.vatRate) / 100;
  const raw = subtotal + vat;
  const total = r05(raw);
  return { subtotal, vat, rounding: Math.round((total - raw) * 100) / 100, total };
}

export function quoteToolErrors(i: QuoteToolInput): string[] {
  const e: string[] = [];
  if (!i.companyName.trim()) e.push('company');
  if (!i.clientName.trim()) e.push('client');
  if (!filledLines(i.lines).length) e.push('lines');
  return e;
}

const INK: Rgb = [35, 26, 18];
const MUTED: Rgb = [110, 97, 83];
const RULE: Rgb = [225, 218, 205];

export function downloadQuotePdf(i: QuoteToolInput, L: QuoteToolLabels, file: string) {
  const doc = new SimplePdf();
  const left = 50;
  const right = doc.width - 50;
  const width = right - left;
  const t = quoteToolTotals(i);
  const today = new Date();
  const fmt = (d: Date) => d.toLocaleDateString(L.dateLocale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const days = Math.max(0, Math.round(num(i.validityDays)));
  const qtyText = (s: string) => {
    const n = num(s);
    return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '');
  };

  // Header: company on the left, client on the right.
  let y = 60;
  doc.text(i.companyName.trim(), left, y, { size: 13, bold: true });
  let ly = y + 16;
  for (const line of [...i.companyAddress.split('\n'), i.companyIde].map((s) => s.trim()).filter(Boolean)) {
    doc.text(line, left, ly, { size: 9, color: MUTED });
    ly += 12;
  }
  const cx = doc.width / 2 + 60;
  doc.text(L.client, cx, y - 2, { size: 8, color: MUTED });
  doc.text(i.clientName.trim(), cx, y + 12, { size: 10.5, bold: true });
  let ry = y + 26;
  for (const line of i.clientAddress.split('\n').map((s) => s.trim()).filter(Boolean)) {
    doc.text(line, cx, ry, { size: 9 });
    ry += 12;
  }
  y = Math.max(ly, ry) + 28;

  doc.text(`${L.quote}${i.number.trim() ? ` ${i.number.trim()}` : ''}`, left, y, { size: 18, bold: true });
  y += 18;
  const meta = [`${L.date} : ${fmt(today)}`];
  if (days) meta.push(`${L.validity} : ${L.validityValue.replace('{days}', String(days))}`);
  doc.text(meta.join('    '), left, y, { size: 9, color: MUTED });
  y += 18;
  if (i.object.trim()) {
    y = doc.paragraph(`${L.object} : ${i.object.trim()}`, left, y, width, { size: 9.5, leading: 13 }) + 6;
  }

  // Table.
  const cQty = right - 210;
  const cUnit = right - 165;
  const cPrice = right - 75;
  const labelW = cQty - 50 - left;
  const header = () => {
    doc.text(L.colLabel, left, y, { size: 8, bold: true, color: MUTED });
    doc.text(L.colQty, cQty, y, { size: 8, bold: true, color: MUTED, align: 'right' });
    doc.text(L.colUnit, cUnit, y, { size: 8, bold: true, color: MUTED });
    doc.text(L.colPrice, cPrice, y, { size: 8, bold: true, color: MUTED, align: 'right' });
    doc.text(L.colTotal, right, y, { size: 8, bold: true, color: MUTED, align: 'right' });
    doc.line(left, y + 5, right, y + 5, INK, 0.8);
    y += 19;
  };
  y += 8;
  header();
  for (const l of filledLines(i.lines)) {
    const rows = wrapText(l.label.trim(), 9.5, labelW);
    if (y + rows.length * 12 > doc.height - 90) {
      doc.addPage();
      y = 60;
      header();
    }
    doc.text(qtyText(l.qty), cQty, y, { size: 9.5, align: 'right' });
    doc.text(l.unit.trim(), cUnit, y, { size: 9.5 });
    doc.text(chf(num(l.price)), cPrice, y, { size: 9.5, align: 'right' });
    doc.text(chf(lineAmount(l)), right, y, { size: 9.5, align: 'right' });
    for (const r of rows) {
      doc.text(r, left, y, { size: 9.5 });
      y += 12;
    }
    doc.line(left, y - 4, right, y - 4, RULE);
    y += 7;
  }

  // Totals.
  if (y > doc.height - 200) {
    doc.addPage();
    y = 60;
  }
  y += 6;
  const tx = right - 220;
  const row = (label: string, value: string, strong = false) => {
    doc.text(label, tx, y, { size: strong ? 11 : 9.5, bold: strong });
    doc.text(value, right, y, { size: strong ? 11 : 9.5, bold: strong, align: 'right' });
    y += strong ? 18 : 15;
  };
  row(L.subtotal, chf(t.subtotal));
  if (i.vatRate > 0) row(`${L.vat} ${String(i.vatRate).replace('.', ',')} %`, chf(t.vat));
  if (t.rounding) row(L.rounding, chf(t.rounding));
  doc.line(tx, y - 9, right, y - 9, INK, 0.8);
  y += 4;
  row(i.vatRate > 0 ? L.total : L.totalNoVat, `CHF ${chf(t.total)}`, true);
  if (i.vatRate === 0) {
    doc.text(L.noVat, tx, y, { size: 8, color: MUTED });
    y += 14;
  }

  // Conditions and signature.
  y += 16;
  const conditions = i.conditions.split('\n').map((s) => s.trim()).filter(Boolean);
  if (conditions.length) {
    doc.text(L.conditions, left, y, { size: 9.5, bold: true });
    y += 14;
    for (const c of conditions) y = doc.paragraph(`– ${c}`, left, y, width, { size: 9, leading: 12.5, color: INK }) + 2;
    y += 10;
  }
  if (y > doc.height - 110) {
    doc.addPage();
    y = 60;
  }
  y += 30;
  doc.line(cx, y, right, y, MUTED);
  doc.text(L.signClient, cx, y + 12, { size: 8, color: MUTED });

  // Footer on every page.
  const pages = doc.pageCount;
  for (let p = 0; p < pages; p++) {
    doc.goToPage(p);
    doc.text(L.madeWith, left, doc.height - 34, { size: 7.5, color: MUTED });
    doc.link(left, doc.height - 42, 140, 12, 'https://cantia.ch');
    if (pages > 1) doc.text(L.page.replace('{n}', String(p + 1)).replace('{total}', String(pages)), right, doc.height - 34, { size: 7.5, color: MUTED, align: 'right' });
  }
  downloadPdf(doc.build(`${L.quote} ${i.number}`.trim()), file);
}
