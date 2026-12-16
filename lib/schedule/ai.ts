// Planning de chantier — AI proposal (supabase/functions/generate-schedule)
// turned into a TemplateData, the same shape as a company template, so it is
// previewed and inserted exactly like one (planTemplate places it on working
// days, holidays and closures included). Pure functions so Node can run the
// tests.
import { DEFAULT_WORKDAYS, type ItemKind } from './calc.ts';
import { planTemplate, type TemplateData, type TemplateItem } from './templates.ts';
import type { ImportPlan } from './imports.ts';

export interface AiPlanItem {
  id: string;
  kind: 'task' | 'milestone';
  name: string;
  trade: string;
  // sub-group inside the phase, e.g. "CFC 21 Gros œuvre 1" ("" when none)
  group?: string;
  workdays: number;
  after: string[];
}

export interface AiPlanPhase {
  // SIA 112 phase number ("31", "52"…); the name always comes from SIA_PHASES
  sia?: string;
  name?: string;
  items: AiPlanItem[];
}

// SIA 112 phases (« Étude et conduite de projet »), short names in each
// language (the full official ones were cut off in the table). The AI only picks the numbers; the names are ours, so they
// are always the real ones.
export const SIA_PHASES: Record<string, { fr: string; de: string; it: string }> = {
  '21': { fr: 'Définition du projet', de: 'Projektdefinition', it: 'Definizione del progetto' },
  '22': { fr: 'Choix des mandataires', de: 'Auswahlverfahren', it: 'Scelta dei mandatari' },
  '31': { fr: 'Avant-projet', de: 'Vorprojekt', it: 'Progetto di massima' },
  '32': { fr: 'Projet de l’ouvrage', de: 'Bauprojekt', it: 'Progetto definitivo' },
  '33': { fr: 'Autorisation de construire', de: 'Bewilligungsverfahren', it: 'Autorizzazione' },
  '41': { fr: 'Appel d’offres', de: 'Ausschreibung', it: 'Appalto' },
  '51': { fr: 'Projet d’exécution', de: 'Ausführungsprojekt', it: 'Progetto esecutivo' },
  '52': { fr: 'Exécution', de: 'Ausführung', it: 'Esecuzione' },
  '53': { fr: 'Mise en service', de: 'Inbetriebnahme', it: 'Messa in servizio' },
};
export const SIA_CODES = Object.keys(SIA_PHASES);

export function siaPhaseName(code: string, locale: string): string | null {
  const p = SIA_PHASES[code];
  if (!p) return null;
  return `${code} ${locale === 'de' ? p.de : locale === 'it' ? p.it : p.fr}`;
}

export interface AiPlan {
  title: string;
  summary: string;
  assumptions: string[];
  phases: AiPlanPhase[];
}

const MAX_LINES = 400;
const MAX_WORKDAYS = 500;

const clean = (s: unknown, max = 160): string => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '');

// Lines in the AI's order, phases first; every "after" pointing at a line
// that does not exist is dropped, and so is any link that would close a loop.
// A line with nothing before it starts on day 0 of the chantier.
// A phase given with a SIA number is named from SIA_PHASES (the same number
// twice is merged into one phase); inside a phase, lines with a "group" go
// into a sub-phase of that name.
export function aiPlanToTemplate(plan: AiPlan, locale = 'fr'): TemplateData {
  const items: TemplateItem[] = [];
  const keyOf = new Map<string, string>();
  const phaseKeys = new Map<string, string>();
  const groupKeys = new Map<string, string>();
  let n = 0;
  let g = 0;
  for (const [pi, phase] of (plan.phases ?? []).entries()) {
    const code = clean(phase?.sia, 4);
    const phaseName = siaPhaseName(code, locale) ?? clean(phase?.name);
    const lines = (phase?.items ?? []).filter((it) => clean(it?.name));
    if (!phaseName || !lines.length) continue;
    let phaseKey = phaseKeys.get(phaseName);
    if (!phaseKey) {
      phaseKey = `p${pi + 1}`;
      phaseKeys.set(phaseName, phaseKey);
      items.push({ key: phaseKey, parent: null, kind: 'phase', name: phaseName, trade: null, duration: null, offset: null });
    }
    for (const it of lines) {
      if (items.length >= MAX_LINES) break;
      const id = clean(it.id, 40) || `x${n}`;
      if (keyOf.has(id)) continue;
      const groupName = clean(it.group, 80);
      let parentKey = phaseKey;
      if (groupName) {
        const gk = `${phaseKey}|${groupName}`;
        if (!groupKeys.has(gk)) {
          const key = `g${++g}`;
          groupKeys.set(gk, key);
          items.push({ key, parent: phaseKey, kind: 'phase', name: groupName, trade: null, duration: null, offset: null });
        }
        parentKey = groupKeys.get(gk)!;
      }
      const key = `a${++n}`;
      keyOf.set(id, key);
      const days = Math.round(Number(it.workdays));
      const milestone = it.kind === 'milestone' || !(days > 0);
      items.push({
        key,
        parent: parentKey,
        kind: (milestone ? 'milestone' : 'task') as ItemKind,
        name: clean(it.name),
        trade: clean(it.trade, 60) || null,
        duration: milestone ? 0 : Math.min(days, MAX_WORKDAYS),
        offset: null,
      });
    }
  }

  const preds = new Map<string, string[]>();
  for (const phase of plan.phases ?? []) {
    for (const it of phase?.items ?? []) {
      const to = keyOf.get(clean(it?.id, 40));
      if (!to) continue;
      for (const a of it.after ?? []) {
        const from = keyOf.get(clean(a, 40));
        if (from && from !== to && !(preds.get(to) ?? []).includes(from)) preds.set(to, [...(preds.get(to) ?? []), from]);
      }
    }
  }

  // A link is kept only if it does not close a loop with the ones kept
  // before. Links that follow the order of the plan (from an earlier line to
  // a later one) are considered first, so in a loop it is the one pointing
  // backwards that goes.
  const order = new Map(items.map((it, i) => [it.key, i]));
  const candidates: [string, string][] = [];
  for (const it of items) for (const from of preds.get(it.key) ?? []) candidates.push([from, it.key]);
  const forward = (l: [string, string]) => (order.get(l[0])! < order.get(l[1])! ? 0 : 1);
  candidates.sort((a, b) => forward(a) - forward(b));
  const kept = new Map<string, string[]>();
  for (const [from, to] of candidates) {
    if (reachesKept(kept, from, to)) continue;
    kept.set(to, [...(kept.get(to) ?? []), from]);
  }
  const links: [string, string][] = candidates.filter(([from, to]) => (kept.get(to) ?? []).includes(from));
  links.sort((a, b) => order.get(a[1])! - order.get(b[1])! || order.get(a[0])! - order.get(b[0])!);

  for (const it of items) {
    if (it.kind !== 'phase' && !(kept.get(it.key) ?? []).length) it.offset = 0;
  }
  return { items, links };
}

// Is "target" upstream of "start" through the links kept so far?
function reachesKept(kept: Map<string, string[]>, start: string, target: string): boolean {
  const stack = [start];
  const seen = new Set<string>();
  while (stack.length) {
    const k = stack.pop()!;
    if (k === target) return true;
    if (seen.has(k)) continue;
    seen.add(k);
    stack.push(...(kept.get(k) ?? []));
  }
  return false;
}

// For a chantier that already has a planning: the proposal placed from a
// start date, in the import format, so it is appended after the existing
// lines like an Excel import.
export function templateToImportPlan(data: TemplateData, start: string, workdays = DEFAULT_WORKDAYS): ImportPlan {
  const lines = planTemplate(data, start, workdays).map((l) => ({
    key: l.key,
    parent: l.parent,
    kind: l.kind,
    name: l.name,
    trade: l.trade,
    company: null,
    duration: l.duration,
    start_date: l.start_date,
    end_date: l.end_date,
    progress: 0,
    notes: null,
  }));
  return { lines, links: data.links, skipped: 0 };
}

// ── Generation in two steps (long descriptions) ─────────────────────────
// The outline cuts the chantier into lots and milestones with their order;
// each lot is then detailed on its own. mergeChunks joins them into one
// AiPlan: the lines of a lot keep their own links, the lines that start the
// lot follow the lots/milestones listed in its "after", and a milestone or a
// lot that follows a lot waits for the lines that end it.
export interface AiOutlineStep {
  key: string;
  kind: 'lot' | 'milestone';
  sia: string;
  group: string;
  name: string;
  scope: string;
  // previous lot of the same series in cadence (tronçon 1 → 2), or ""
  follows?: string;
  after: string[];
}

export interface AiOutline {
  title: string;
  summary: string;
  assumptions: string[];
  steps: AiOutlineStep[];
}

export interface AiDetailItem {
  id: string;
  kind: 'task' | 'milestone';
  name: string;
  trade: string;
  workdays: number;
  after: string[];
  // ids of lines of the previous lot of the series (same crew before)
  after_prev?: string[];
}

export function outlineLots(outline: AiOutline): AiOutlineStep[] {
  const seen = new Set<string>();
  return (outline.steps ?? []).filter((s) => {
    const key = clean(s?.key, 40);
    if (s?.kind !== 'lot' || !key || seen.has(key) || !clean(s?.name)) return false;
    seen.add(key);
    return true;
  });
}

// The lot a series lot follows (tronçon 1 for tronçon 2), when it is a lot.
export function followsOf(step: AiOutlineStep, lotKeys: Set<string>): string | null {
  const f = clean(step?.follows, 40);
  return f && f !== clean(step.key, 40) && lotKeys.has(f) ? f : null;
}

export function mergeChunks(outline: AiOutline, details: Record<string, AiDetailItem[]>): AiPlan {
  const steps = (outline.steps ?? []).filter((s) => clean(s?.key, 40) && clean(s?.name));
  const stepByKey = new Map<string, AiOutlineStep>();
  for (const s of steps) if (!stepByKey.has(clean(s.key, 40))) stepByKey.set(clean(s.key, 40), s);
  const lotKeys = new Set([...stepByKey.entries()].filter(([, s]) => s.kind === 'lot').map(([k]) => k));

  // Lines of each lot, ids made unique across lots; links inside the lot
  // kept, links to the previous lot of the series (after_prev) kept too.
  const ownIds = new Map<string, Set<string>>();
  const cleaned = new Map<string, AiDetailItem[]>();
  for (const key of lotKeys) {
    const ids = new Set<string>();
    const own: AiDetailItem[] = [];
    for (const it of details[key] ?? []) {
      const id = clean(it?.id, 40);
      if (!id || !clean(it?.name) || ids.has(id)) continue;
      ids.add(id);
      own.push(it);
    }
    ownIds.set(key, ids);
    cleaned.set(key, own);
  }
  const lines = new Map<string, (AiPlanItem & { prev: string[] })[]>();
  const starts = new Map<string, string[]>();
  const ends = new Map<string, string[]>();
  for (const key of lotKeys) {
    const step = stepByKey.get(key)!;
    const ids = ownIds.get(key)!;
    const prevKey = followsOf(step, lotKeys);
    const prevIds = prevKey ? ownIds.get(prevKey)! : new Set<string>();
    const uid = (lot: string, id: string) => `${lot}.${clean(id, 40)}`;
    const group = step.sia === '52' ? clean(step.group, 80) || clean(step.name, 80) : '';
    const items = cleaned.get(key)!.map((it) => ({
      id: uid(key, it.id),
      kind: (it.kind === 'milestone' ? 'milestone' : 'task') as 'task' | 'milestone',
      name: clean(it.name),
      trade: clean(it.trade, 60),
      group,
      workdays: it.kind === 'milestone' ? 0 : Math.max(0, Math.round(Number(it.workdays) || 0)),
      after: (it.after ?? []).map((a) => clean(a, 40)).filter((a) => ids.has(a) && a !== clean(it.id, 40)).map((a) => uid(key, a)),
      prev: prevKey ? (it.after_prev ?? []).map((a) => clean(a, 40)).filter((a) => prevIds.has(a)).map((a) => uid(prevKey, a)) : [],
    }));
    const referenced = new Set(items.flatMap((i) => i.after));
    lines.set(key, items);
    starts.set(key, items.filter((i) => !i.after.length).map((i) => i.id));
    ends.set(key, items.filter((i) => !referenced.has(i.id)).map((i) => i.id));
  }

  // What "after step X" means in lines: a milestone is one line; a lot is
  // its ending lines; an empty lot passes on what it was itself waiting for.
  const resolving = new Set<string>();
  const finishOf = (key: string): string[] => {
    const step = stepByKey.get(key);
    if (!step || resolving.has(key)) return [];
    if (step.kind === 'milestone') return [key];
    const e = ends.get(key) ?? [];
    if (e.length) return e;
    resolving.add(key);
    const prevKey = followsOf(step, lotKeys);
    const out = [...new Set([...waitFor(step), ...(prevKey ? finishOf(prevKey) : [])])];
    resolving.delete(key);
    return out;
  };
  const waitFor = (step: AiOutlineStep): string[] => {
    const self = clean(step.key, 40);
    const prevKey = followsOf(step, lotKeys);
    return [...new Set((step.after ?? []).map((a) => clean(a, 40)).filter((a) => a !== self && a !== prevKey).flatMap(finishOf))];
  };

  const phases = new Map<string, AiPlanItem[]>();
  const push = (sia: string, it: AiPlanItem) => {
    const code = SIA_PHASES[sia] ? sia : '52';
    if (!phases.has(code)) phases.set(code, []);
    phases.get(code)!.push(it);
  };
  for (const [key, step] of stepByKey) {
    const before = waitFor(step);
    if (step.kind === 'milestone') {
      push(step.sia, { id: key, kind: 'milestone', name: clean(step.name), trade: '', group: '', workdays: 0, after: before });
      continue;
    }
    const prevKey = followsOf(step, lotKeys);
    // In a series, a line that starts the lot without a crew to wait for
    // still waits for the previous lot to have started (its first lines).
    const prevStart = prevKey ? (starts.get(prevKey)?.length ? starts.get(prevKey)! : finishOf(prevKey)) : [];
    for (const { prev, ...it } of lines.get(key) ?? []) {
      const entry = !it.after.length;
      const extra = entry ? [...before, ...(prev.length ? [] : prevStart)] : [];
      push(step.sia, { ...it, after: [...new Set([...it.after, ...prev, ...extra])] });
    }
  }
  const order = (c: string) => SIA_CODES.indexOf(c);
  return {
    title: clean(outline.title),
    summary: clean(outline.summary, 600),
    assumptions: (outline.assumptions ?? []).map((a) => clean(a, 400)).filter(Boolean),
    phases: [...phases.entries()].sort((a, b) => order(a[0]) - order(b[0])).map(([sia, items]) => ({ sia, items })),
  };
}

// Details every lot through `run`, `atOnce` at a time. A lot of a series in
// cadence waits for the previous one, whose lines it is given ("id | name |
// trade") so each crew can follow on from its own work. Stops at the first
// lot that fails.
export async function detailLots(
  lots: AiOutlineStep[],
  run: (lot: AiOutlineStep, prev: string[]) => Promise<{ items?: AiDetailItem[]; error?: string }>,
  atOnce: number,
  onProgress?: (done: number, total: number) => void,
): Promise<{ details: Record<string, AiDetailItem[]>; error: string | null }> {
  const lotKeys = new Set(lots.map((l) => clean(l.key, 40)));
  const details: Record<string, AiDetailItem[]> = {};
  const waiting = [...lots];
  const running = new Set<string>();
  let failed: string | null = null;
  let done = 0;
  let sleepers: (() => void)[] = [];
  const wake = () => {
    const all = sleepers;
    sleepers = [];
    all.forEach((r) => r());
  };
  const nextReady = (): AiOutlineStep | null => {
    const i = waiting.findIndex((l) => {
      const prev = followsOf(l, lotKeys);
      return !prev || details[prev] !== undefined;
    });
    // a loop in the series (should not happen): take the first one anyway
    const j = i >= 0 ? i : running.size === 0 && waiting.length ? 0 : -1;
    return j >= 0 ? waiting.splice(j, 1)[0] : null;
  };
  onProgress?.(0, lots.length);
  const worker = async () => {
    while (!failed && (waiting.length || running.size)) {
      const lot = nextReady();
      if (!lot) {
        if (!running.size) break;
        await new Promise<void>((r) => sleepers.push(r));
        continue;
      }
      const key = clean(lot.key, 40);
      running.add(key);
      const prevKey = followsOf(lot, lotKeys);
      const prev = prevKey ? (details[prevKey] ?? []).map((it) => `${clean(it.id, 40)} | ${clean(it.name)} | ${clean(it.trade, 60)}`) : [];
      let r: { items?: AiDetailItem[]; error?: string };
      try {
        r = await run(lot, prev);
      } catch (e) {
        r = { error: e instanceof Error ? e.message : String(e) };
      }
      running.delete(key);
      if (r.error || !r.items) failed = r.error ?? 'Aucune proposition';
      else {
        details[key] = r.items;
        done += 1;
        onProgress?.(done, lots.length);
      }
      wake();
    }
    wake();
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(atOnce, lots.length)) }, worker));
  return { details, error: failed };
}
