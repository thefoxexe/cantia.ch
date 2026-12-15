// Repeating planning tasks (migration 20261215100000): a series is one row
// with a rule; the app expands it into occurrences for the range on screen.
// Pure date arithmetic on 'YYYY-MM-DD' strings (no time zone involved).

export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface RecurrenceRule {
  freq: RecurrenceFreq;
  interval?: number; // every N days / weeks / months / years (default 1)
  weekdays?: number[]; // weekly: 0 = Monday … 6 = Sunday (default: the start's weekday)
  until?: string | null; // last possible date, inclusive
  count?: number | null; // or a number of occurrences
}

// What the form offers. « custom » opens interval, weekdays and end.
export type RecurrencePreset = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly' | 'custom';

const MAX_OCCURRENCES = 1000;

export function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toIsoUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDaysIso(iso: string, n: number): string {
  const d = parseIso(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIsoUtc(d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000);
}

// Monday = 0 … Sunday = 6
export function weekdayOf(iso: string): number {
  return (parseIso(iso).getUTCDay() + 6) % 7;
}

function daysInMonth(y: number, m0: number): number {
  return new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
}

// The Nth month/year after the start, same day of the month; a 31st falls
// on the last day of shorter months (like most calendars do for « tous les
// mois » on a 31st: they skip, which surprises people more).
function shiftMonths(start: string, months: number): string {
  const d = parseIso(start);
  const day = d.getUTCDate();
  const total = d.getUTCMonth() + months;
  const y = d.getUTCFullYear() + Math.floor(total / 12);
  const m0 = ((total % 12) + 12) % 12;
  return toIsoUtc(new Date(Date.UTC(y, m0, Math.min(day, daysInMonth(y, m0)))));
}

export function normalizeRule(rule: RecurrenceRule, startsOn: string): Required<Omit<RecurrenceRule, 'until' | 'count'>> & Pick<RecurrenceRule, 'until' | 'count'> {
  const interval = Math.max(1, Math.min(99, Math.floor(rule.interval ?? 1)));
  const weekdays =
    rule.freq === 'weekly'
      ? Array.from(new Set((rule.weekdays && rule.weekdays.length ? rule.weekdays : [weekdayOf(startsOn)]).filter((w) => w >= 0 && w <= 6))).sort()
      : [];
  return { freq: rule.freq, interval, weekdays, until: rule.until || null, count: rule.count && rule.count > 0 ? Math.floor(rule.count) : null };
}

// Every occurrence start date of the series, in order, from its first one,
// as long as `keepGoing(date)` is true and the rule's end isn't reached.
// The exdates still count towards `count` (a deleted occurrence is one of
// the N), like in calendar apps.
function walk(rule: RecurrenceRule, startsOn: string, keepGoing: (iso: string) => boolean, visit: (iso: string) => void): void {
  const r = normalizeRule(rule, startsOn);
  let n = 0;
  const emit = (iso: string): boolean => {
    if (iso < startsOn) return true;
    if (r.until && iso > r.until) return false;
    if (r.count && n >= r.count) return false;
    if (!keepGoing(iso)) return false;
    n += 1;
    visit(iso);
    return n < MAX_OCCURRENCES;
  };
  if (r.freq === 'daily') {
    for (let i = 0; ; i++) if (!emit(addDaysIso(startsOn, i * r.interval))) return;
  }
  if (r.freq === 'weekly') {
    const weekStart = addDaysIso(startsOn, -weekdayOf(startsOn));
    for (let w = 0; ; w++) {
      const monday = addDaysIso(weekStart, w * 7 * r.interval);
      for (const wd of r.weekdays) if (!emit(addDaysIso(monday, wd))) return;
    }
  }
  const step = r.freq === 'monthly' ? 1 : 12;
  for (let i = 0; ; i++) if (!emit(shiftMonths(startsOn, i * r.interval * step))) return;
}

// Start dates of the occurrences that overlap [rangeStart, rangeEnd], for a
// series whose first occurrence runs startsOn → endsOn (several days
// possible: each occurrence keeps that length).
export function occurrencesInRange(
  rule: RecurrenceRule,
  startsOn: string,
  endsOn: string,
  rangeStart: string,
  rangeEnd: string,
  exdates: string[] = [],
): string[] {
  const length = Math.max(0, daysBetween(startsOn, endsOn));
  const skip = new Set(exdates);
  const out: string[] = [];
  walk(rule, startsOn, (iso) => iso <= rangeEnd, (iso) => {
    if (addDaysIso(iso, length) >= rangeStart && !skip.has(iso)) out.push(iso);
  });
  return out;
}

// How many occurrences come strictly before `date` (to split a « count »
// series in two: this one keeps those, the new one gets the rest).
export function countBefore(rule: RecurrenceRule, startsOn: string, date: string): number {
  let n = 0;
  walk(rule, startsOn, (iso) => iso < date, () => {
    n += 1;
  });
  return n;
}

export function presetOf(rule: RecurrenceRule | null | undefined, startsOn: string): RecurrencePreset {
  if (!rule) return 'none';
  const r = normalizeRule(rule, startsOn);
  const plainWeekday = r.weekdays.length === 1 && r.weekdays[0] === weekdayOf(startsOn);
  if (r.freq === 'daily' && r.interval === 1) return 'daily';
  if (r.freq === 'weekly' && r.interval === 1 && plainWeekday) return 'weekly';
  if (r.freq === 'weekly' && r.interval === 2 && plainWeekday) return 'biweekly';
  if (r.freq === 'monthly' && r.interval === 1) return 'monthly';
  if (r.freq === 'yearly' && r.interval === 1) return 'yearly';
  return 'custom';
}

export function ruleFromPreset(preset: Exclude<RecurrencePreset, 'none' | 'custom'>, startsOn: string): RecurrenceRule {
  switch (preset) {
    case 'daily':
      return { freq: 'daily', interval: 1 };
    case 'weekly':
      return { freq: 'weekly', interval: 1, weekdays: [weekdayOf(startsOn)] };
    case 'biweekly':
      return { freq: 'weekly', interval: 2, weekdays: [weekdayOf(startsOn)] };
    case 'monthly':
      return { freq: 'monthly', interval: 1 };
    case 'yearly':
      return { freq: 'yearly', interval: 1 };
  }
}
