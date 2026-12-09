// Calculations of the free tools on cantia.ch/outils. Pure (no I/O) so
// scripts/tools.test.mjs can check them with node.

const r2 = (n: number) => Math.round(n * 100) / 100;
export const r05 = (n: number) => Math.round(n * 20) / 20;

// --- TVA ---------------------------------------------------------------------
// Swiss rates since 1.1.2024: 8.1 % normal, 2.6 % reduced, 3.8 % lodging.
export function vat(amount: number, ratePercent: number, from: 'ht' | 'ttc', round5 = false) {
  const ht = from === 'ht' ? amount : amount / (1 + ratePercent / 100);
  let tax = (ht * ratePercent) / 100;
  if (round5) tax = r05(tax);
  const htOut = from === 'ht' ? r2(amount) : r2(amount - tax);
  const taxOut = r2(from === 'ht' ? tax : amount - htOut);
  return { ht: htOut, vat: taxOut, ttc: r2(htOut + taxOut) };
}

// --- Taux horaire --------------------------------------------------------------
export interface HourlyInput {
  monthlySalary: number; // average gross per productive employee
  salariesPerYear: number; // 12 or 13
  employees: number; // productive (on site) employees
  chargesPercent: number; // employer charges on salaries (AVS, AC, LPP, LAA, CAF…)
  billableHours: number; // billable hours per employee per year
  overhead: number; // yearly overheads: rent, vehicles, insurance, office staff, tools…
  marginPercent: number; // profit margin on the selling price
}

export function hourlyRate(i: HourlyInput) {
  const payroll = i.monthlySalary * i.salariesPerYear * i.employees;
  const charges = (payroll * i.chargesPercent) / 100;
  const cost = payroll + charges + i.overhead;
  const hours = Math.max(1, i.employees * i.billableHours);
  const costPerHour = cost / hours;
  const m = Math.min(90, Math.max(0, i.marginPercent)) / 100;
  const rate = costPerHour / (1 - m);
  return {
    payroll: r2(payroll),
    charges: r2(charges),
    cost: r2(cost),
    hours,
    costPerHour: r2(costPerHour),
    salaryPerHour: r2((payroll + charges) / hours),
    overheadPerHour: r2(i.overhead / hours),
    rate: r05(rate),
    rateTtc: r05(rate * 1.081),
    yearlyProfit: r2((rate - costPerHour) * hours),
  };
}

// --- Marge ---------------------------------------------------------------------
// Margin = share of the SELLING price; markup = share of the COST.
export function marginFromCost(cost: number, marginPercent: number) {
  const m = Math.min(95, Math.max(0, marginPercent)) / 100;
  const price = cost / (1 - m);
  return breakdown(cost, price);
}

export function marginFromPrice(cost: number, price: number) {
  return breakdown(cost, price);
}

function breakdown(cost: number, price: number) {
  const profit = price - cost;
  return {
    cost: r2(cost),
    price: r2(price),
    profit: r2(profit),
    marginPercent: price > 0 ? r2((profit / price) * 100) : 0,
    markupPercent: cost > 0 ? r2((profit / cost) * 100) : 0,
    coefficient: cost > 0 ? Math.round((price / cost) * 1000) / 1000 : 0,
  };
}

// --- Intérêts de retard -------------------------------------------------------
// Art. 104 CO: 5 % a year from the day the debtor is in default (after the
// due date of an invoice with a set term, otherwise from the reminder).
export function lateInterest(amount: number, dueIso: string, paidIso: string, ratePercent = 5) {
  const days = Math.max(0, Math.round((Date.parse(`${paidIso}T00:00:00Z`) - Date.parse(`${dueIso}T00:00:00Z`)) / 86400000));
  const interest = r05((amount * ratePercent * days) / 100 / 365);
  return { days, interest, total: r2(amount + interest), perDay: r2((amount * ratePercent) / 100 / 365) };
}

// --- Indemnité de vacances -----------------------------------------------------
// Hourly paid staff: holiday pay as a supplement. weeks / (52 − weeks).
export function vacationPercent(weeks: number): number {
  return Math.round((weeks / (52 - weeks)) * 10000) / 100;
}

export function vacationPay(hourly: number, weeks: number, hoursPerMonth: number) {
  const p = vacationPercent(weeks);
  const supplement = r2((hourly * p) / 100);
  return { percent: p, supplement, hourlyWithHoliday: r2(hourly + supplement), monthly: r05(supplement * hoursPerMonth) };
}

// --- Cotisations AVS/AI/APG d'un indépendant -------------------------------------
// Barème 2026 du mémento 2.02 (Centre d'information AVS/AI, état au 1.1.2026):
// 10 % (AVS 8,1, AI 1,4, APG 0,5) dès CHF 60'500, barème dégressif de
// CHF 10'100 à 60'500, cotisation minimale CHF 530 en dessous. Rentiers AVS:
// franchise de CHF 16'800, taux minimal 5,371 % si le reste est sous 10'100.
// Revoir chaque année avec le nouveau mémento.
export const AVS_INDEP = {
  year: 2026,
  fullRate: 10,
  split: { avs: 8.1, ai: 1.4, apg: 0.5 },
  minimum: 530,
  floor: 10100,
  ceiling: 60500,
  retiredAllowance: 16800,
  sideActivityLimit: 2500,
  maxAdminPercent: 5,
  // [revenu d'au moins, taux en %], jusqu'à la ligne suivante.
  scale: [
    [10100, 5.371], [17600, 5.494], [23000, 5.617], [25500, 5.741], [28000, 5.864], [30500, 5.987],
    [33000, 6.235], [35500, 6.481], [38000, 6.728], [40500, 6.976], [43000, 7.222], [45500, 7.469],
    [48000, 7.84], [50500, 8.209], [53000, 8.58], [55500, 8.951], [58000, 9.321], [60500, 10],
  ] as [number, number][],
};

export function avsIndependentRate(income: number): number {
  let rate = AVS_INDEP.scale[0][1];
  for (const [from, r] of AVS_INDEP.scale) if (income >= from) rate = r;
  return rate;
}

export function avsIndependent(income: number, adminPercent = 0, retired = false) {
  const A = AVS_INDEP;
  const gross = Math.max(0, income);
  const base = retired ? Math.max(0, gross - A.retiredAllowance) : gross;
  let rate: number;
  let contribution: number;
  let minimum = false;
  if (base < A.floor) {
    rate = A.scale[0][1];
    if (retired) contribution = (base * rate) / 100;
    else {
      contribution = A.minimum;
      minimum = true;
    }
  } else {
    rate = avsIndependentRate(base);
    contribution = (base * rate) / 100;
  }
  contribution = r2(contribution);
  const part = (p: number) => r2((contribution * p) / A.fullRate);
  const admin = r2((contribution * Math.min(Math.max(adminPercent, 0), A.maxAdminPercent)) / 100);
  const total = r2(contribution + admin);
  return {
    base,
    rate,
    minimum,
    contribution,
    avs: part(A.split.avs),
    ai: part(A.split.ai),
    apg: r2(contribution - part(A.split.avs) - part(A.split.ai)),
    admin,
    total,
    quarterly: r2(total / 4),
    monthly: r2(total / 12),
    effectivePercent: gross > 0 ? r2((total / gross) * 100) : 0,
  };
}
