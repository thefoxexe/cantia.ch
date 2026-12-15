// Regular mandates (« mandats réguliers ») billed every month: a chantier
// with billing settings, whose visits are the planning events linked to it.
// This module only computes; it has no imports so the monthly edge function
// (supabase/functions/mandate-invoices) can load the very same file.
//
// What the cleaning companies asked for (Fiduciaire Linea, Dec. 2026):
// - billed by the hour, by the visit or as a monthly flat fee;
// - the hours billed are the ones planned in the mandate, not the ones
//   actually worked;
// - the invoice is prepared automatically as a draft and checked before
//   it is sent;
// - one line per date with the duration of that day.

export type BillingMode = 'hour' | 'visit' | 'monthly';
export type BillingLocale = 'fr' | 'de' | 'it';

export interface MandateSettings {
  mode: BillingMode;
  rate: number; // CHF excl. VAT, per hour / visit / month
  label: string | null; // « Prestations de nettoyage »
  note: string | null; // « Matériel, produits d'entretien et frais de déplacement inclus »
  hoursPerVisit: number | null; // contract hours per visit; null = the planning times
}

// A planning row as stored (recurring series or single event).
export interface PlanningRow {
  starts_on: string;
  ends_on: string;
  start_time: string | null;
  end_time: string | null;
  recurrence: unknown | null;
  recurrence_exdates: string[] | null;
}

export type ExpandFn = (
  rule: any,
  startsOn: string,
  endsOn: string,
  rangeStart: string,
  rangeEnd: string,
  exdates: string[],
) => string[];

export interface VisitDay {
  date: string; // YYYY-MM-DD
  visits: number;
  hours: number;
}

export interface InvoiceLine {
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
}

// 'YYYY-MM' → first and last day.
export function periodRange(period: string): { start: string; end: string } {
  const [y, m] = period.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${period}-01`, end: `${period}-${String(last).padStart(2, '0')}` };
}

// The month before the given date ('YYYY-MM').
export function previousPeriod(today: Date = new Date()): string {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function currentPeriod(today: Date = new Date()): string {
  return `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, '0')}`;
}

function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + n));
  return date.toISOString().slice(0, 10);
}

function daysBetween(a: string, b: string): number {
  const p = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((p(b) - p(a)) / 86400000);
}

// Planned duration of one visit, in hours: the contract hours when set,
// else end − start from the planning, else 0 (an all-day event).
export function plannedHours(row: Pick<PlanningRow, 'start_time' | 'end_time'>, hoursPerVisit: number | null): number {
  if (hoursPerVisit != null && hoursPerVisit > 0) return hoursPerVisit;
  if (!row.start_time || !row.end_time) return 0;
  const mins = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + (m || 0);
  };
  const diff = mins(row.end_time) - mins(row.start_time);
  return diff > 0 ? Math.round((diff / 60) * 100) / 100 : 0;
}

// Every visit day of the period, one entry per date (several visits on the
// same day are added up), in date order.
export function visitDays(rows: PlanningRow[], period: string, expand: ExpandFn, hoursPerVisit: number | null): VisitDay[] {
  const { start, end } = periodRange(period);
  const byDate = new Map<string, VisitDay>();
  const add = (date: string, hours: number) => {
    if (date < start || date > end) return;
    const day = byDate.get(date) ?? { date, visits: 0, hours: 0 };
    day.visits += 1;
    day.hours = Math.round((day.hours + hours) * 100) / 100;
    byDate.set(date, day);
  };
  for (const row of rows) {
    const hours = plannedHours(row, hoursPerVisit);
    const length = Math.max(0, daysBetween(row.starts_on, row.ends_on));
    const firsts = row.recurrence
      ? expand(row.recurrence, row.starts_on, row.ends_on, start, end, row.recurrence_exdates ?? [])
      : [row.starts_on];
    for (const first of firsts) {
      for (let i = 0; i <= length; i++) add(addDays(first, i), hours);
    }
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

const TEXT = {
  fr: {
    label: 'Prestations',
    hourUnit: 'h',
    visitUnit: 'passage',
    monthUnit: 'mois',
    flat: (month: string) => `forfait ${month}`,
    datesTitle: 'Interventions effectuées aux dates suivantes :',
    totalHours: (h: string) => `Total des heures effectuées : ${h} h`,
    totalVisits: (n: number) => `Nombre de passages : ${n}`,
  },
  de: {
    label: 'Dienstleistungen',
    hourUnit: 'Std.',
    visitUnit: 'Einsatz',
    monthUnit: 'Monat',
    flat: (month: string) => `Pauschale ${month}`,
    datesTitle: 'Einsätze an folgenden Daten:',
    totalHours: (h: string) => `Total geleistete Stunden: ${h} Std.`,
    totalVisits: (n: number) => `Anzahl Einsätze: ${n}`,
  },
  it: {
    label: 'Prestazioni',
    hourUnit: 'h',
    visitUnit: 'intervento',
    monthUnit: 'mese',
    flat: (month: string) => `forfait ${month}`,
    datesTitle: 'Interventi effettuati nelle seguenti date:',
    totalHours: (h: string) => `Totale ore effettuate: ${h} h`,
    totalVisits: (n: number) => `Numero di interventi: ${n}`,
  },
};

const MONTHS: Record<BillingLocale, string[]> = {
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
};

export function periodLabel(period: string, locale: BillingLocale = 'fr'): string {
  const [y, m] = period.split('-').map(Number);
  return `${MONTHS[locale][m - 1]} ${y}`;
}

// 11.11.2026
export function swissDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

export function formatHours(h: number, locale: BillingLocale = 'fr'): string {
  const s = Number.isInteger(h) ? String(h) : String(Math.round(h * 100) / 100);
  return locale === 'fr' ? s.replace('.', ',') : s;
}

// The draft invoice, laid out like the example sent by Fiduciaire Linea:
// one block « Prestations de nettoyage », the dates of the month one per
// line with the hours of that day, the total of hours and the mention, and
// the quantity of that block is the total (8 h × prix de l'heure). The PDF
// keeps the line breaks of a description.
export function buildMandateInvoice(
  settings: MandateSettings,
  days: VisitDay[],
  period: string,
  locale: BillingLocale = 'fr',
): { lines: InvoiceLine[]; notes: string | null } {
  const tx = TEXT[locale];
  const label = settings.label?.trim() || tx.label;
  const rate = Math.round(settings.rate * 100) / 100;
  const totalHours = Math.round(days.reduce((s, d) => s + d.hours, 0) * 100) / 100;
  const totalVisits = days.reduce((s, d) => s + d.visits, 0);

  const block: string[] = [settings.mode === 'monthly' ? `${label} – ${tx.flat(periodLabel(period, locale))}` : label];
  if (days.length) {
    block.push(tx.datesTitle);
    for (const d of days) {
      const times = d.visits > 1 ? ` (${d.visits}×)` : '';
      block.push(d.hours ? `${swissDate(d.date)} ${formatHours(d.hours, locale)} ${tx.hourUnit}${times}` : `${swissDate(d.date)}${times}`);
    }
    block.push(totalHours > 0 ? tx.totalHours(formatHours(totalHours, locale)) : tx.totalVisits(totalVisits));
  }
  if (settings.note?.trim()) block.push(settings.note.trim());

  const line: InvoiceLine =
    settings.mode === 'hour'
      ? { description: block.join('\n'), quantity: totalHours, unit: tx.hourUnit, unit_price: rate }
      : settings.mode === 'visit'
        ? { description: block.join('\n'), quantity: totalVisits, unit: tx.visitUnit, unit_price: rate }
        : { description: block.join('\n'), quantity: 1, unit: tx.monthUnit, unit_price: rate };
  return { lines: [line], notes: null };
}
