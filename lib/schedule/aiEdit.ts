// Planning de chantier — "Modifier avec l'IA": the existing planning is sent
// to supabase/functions/generate-schedule (mode "edit") with short refs
// (L1, L2…) instead of ids; the AI answers with changes only (updates,
// additions, deletions, links). This file turns that answer into a preview
// with the final dates — the successors pushed by the dependencies included
// (cascade) — and nothing is written until the user applies it. Pure
// functions so Node can run the tests.
import {
  DEFAULT_WORKDAYS,
  addDays,
  cascade,
  endFromDuration,
  nextWorkday,
  reconcile,
  workdaysBetween,
  type ItemKind,
  type ScheduleItem,
  type ScheduleLink,
} from './calc.ts';

export interface AiEditUpdate {
  ref: string;
  name: string; // "" = unchanged
  trade: string; // "" = unchanged
  start_date: string; // "" = unchanged
  workdays: number; // -1 = unchanged
}

export interface AiEditAdd {
  key: string;
  parent: string; // ref of an existing phase, key of an added phase, or ""
  kind: ItemKind;
  name: string;
  trade: string;
  start_date: string; // "" = after its predecessors, else today
  workdays: number;
  after: string[]; // refs or keys
}

export interface AiEdit {
  summary: string;
  updates: AiEditUpdate[];
  adds: AiEditAdd[];
  deletes: string[];
  links_add: { from: string; to: string }[];
  links_remove: { from: string; to: string }[];
}

export interface CurrentLine {
  ref: string;
  kind: ItemKind;
  name: string;
  trade: string | null;
  parent: string | null;
  start: string | null;
  end: string | null;
  workdays: number | null;
  status: string;
  fixed: boolean;
  after: string[];
}

// The planning as the AI sees it: refs instead of ids, display order.
export function currentForAi(items: ScheduleItem[], links: ScheduleLink[]): { lines: CurrentLine[]; refToId: Map<string, string> } {
  const ordered: ScheduleItem[] = [];
  const walk = (parent: string | null, depth: number) => {
    if (depth > 20) return;
    for (const it of items.filter((i) => i.parent_id === parent).sort((a, b) => a.sort_order - b.sort_order)) {
      ordered.push(it);
      walk(it.id, depth + 1);
    }
  };
  walk(null, 0);
  // lines whose parent is missing (should not happen) still go in
  for (const it of items) if (!ordered.includes(it)) ordered.push(it);
  const idToRef = new Map(ordered.map((it, i) => [it.id, `L${i + 1}`]));
  const refToId = new Map([...idToRef].map(([id, ref]) => [ref, id]));
  const lines = ordered.slice(0, 400).map((it) => ({
    ref: idToRef.get(it.id)!,
    kind: it.kind,
    name: it.name,
    trade: it.trade,
    parent: it.parent_id ? idToRef.get(it.parent_id) ?? null : null,
    start: it.start_date,
    end: it.end_date,
    workdays: it.kind === 'milestone' ? 0 : it.duration,
    status: it.status,
    fixed: it.fixed,
    after: links.filter((l) => l.to_item === it.id).map((l) => idToRef.get(l.from_item)).filter(Boolean) as string[],
  }));
  return { lines, refToId };
}

export interface EditChange {
  id: string;
  name: string;
  before: { name: string; start: string | null; end: string | null; workdays: number | null; trade: string | null };
  after: { name: string; start: string | null; end: string | null; workdays: number | null; trade: string | null };
  // pushed only because a predecessor moved
  auto: boolean;
}

export interface EditAdd {
  key: string;
  parentId: string | null; // existing item
  parentKey: string | null; // added phase
  kind: ItemKind;
  name: string;
  trade: string | null;
  start: string | null;
  end: string | null;
  workdays: number | null;
}

export interface EditPlan {
  summary: string;
  changes: EditChange[];
  adds: EditAdd[];
  deletes: { id: string; name: string }[];
  linksAdd: { from: string; to: string }[]; // ids, or "new:<key>"
  linksRemove: string[]; // link ids
  conflicts: { name: string; needsStart: string }[];
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const clean = (s: unknown, max = 160): string => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const NEW = (key: string) => `new:${key}`;

export function planEdit(
  items: ScheduleItem[],
  links: ScheduleLink[],
  edit: AiEdit,
  refToId: Map<string, string>,
  today: string,
  workdays: number[] = DEFAULT_WORKDAYS,
): EditPlan {
  const byId = new Map(items.map((i) => [i.id, i]));
  const addKeys = new Set((edit.adds ?? []).map((a) => clean(a.key, 40)).filter(Boolean));
  // a ref (existing line) or a key (added line) → id used in the simulation
  const resolve = (r: string): string | null => {
    const s = clean(r, 40);
    if (refToId.has(s)) return refToId.get(s)!;
    if (addKeys.has(s)) return NEW(s);
    return null;
  };

  // Deletions: a phase takes its children with it (same as the database).
  const deleted = new Set<string>();
  const drop = (id: string, depth = 0) => {
    if (deleted.has(id) || depth > 20) return;
    deleted.add(id);
    for (const ch of items.filter((i) => i.parent_id === id)) drop(ch.id, depth + 1);
  };
  for (const r of edit.deletes ?? []) {
    const id = refToId.get(clean(r, 40));
    if (id && byId.get(id)?.status !== 'done') drop(id);
  }

  // Simulated planning: existing lines (copies) minus deleted ones.
  const sim = new Map<string, ScheduleItem>();
  for (const it of items) if (!deleted.has(it.id)) sim.set(it.id, { ...it });

  const directIds: string[] = [];
  const edited = new Set<string>();
  for (const u of edit.updates ?? []) {
    const id = refToId.get(clean(u.ref, 40));
    const it = id ? sim.get(id) : undefined;
    if (!it) continue;
    let touched = false;
    const name = clean(u.name);
    if (name && name !== it.name) {
      it.name = name;
      touched = true;
    }
    const trade = clean(u.trade, 80);
    if (trade && trade !== it.trade && it.kind !== 'phase') {
      it.trade = trade;
      touched = true;
    }
    if (it.kind !== 'phase') {
      const start = ISO.test(u.start_date ?? '') ? nextWorkday(u.start_date, workdays) : null;
      const dur = Number.isInteger(u.workdays) && u.workdays >= 0 && u.workdays <= 500 ? u.workdays : null;
      if (start || (dur != null && it.kind === 'task' && dur > 0)) {
        const base = {
          kind: it.kind,
          start_date: start ?? it.start_date,
          end_date: it.end_date,
          duration: dur != null && it.kind === 'task' && dur > 0 ? dur : it.duration ?? (it.start_date && it.end_date ? workdaysBetween(it.start_date, it.end_date, workdays) : null),
        };
        const r = reconcile(base, start ? 'start' : 'duration', workdays);
        if (r.start_date !== it.start_date || r.end_date !== it.end_date || r.duration !== it.duration) {
          Object.assign(it, r);
          touched = true;
          directIds.push(it.id);
        }
      }
    }
    if (touched) edited.add(it.id);
  }

  // Links: removals first, then additions (both may name added lines).
  let simLinks: ScheduleLink[] = links.filter((l) => !deleted.has(l.from_item) && !deleted.has(l.to_item));
  const linksRemove: string[] = [];
  for (const lr of edit.links_remove ?? []) {
    const from = resolve(lr.from);
    const to = resolve(lr.to);
    const hit = simLinks.find((l) => l.from_item === from && l.to_item === to);
    if (hit) {
      linksRemove.push(hit.id);
      simLinks = simLinks.filter((l) => l !== hit);
    }
  }
  const linksAdd: { from: string; to: string }[] = [];
  const pushLink = (from: string | null, to: string | null) => {
    if (!from || !to || from === to) return;
    if (simLinks.some((l) => l.from_item === from && l.to_item === to)) return;
    if (createsCycle(simLinks, from, to)) return;
    simLinks.push({ id: `sim:${from}>${to}`, from_item: from, to_item: to });
    linksAdd.push({ from, to });
  };
  for (const la of edit.links_add ?? []) pushLink(resolve(la.from), resolve(la.to));

  // Additions: phases first so tasks can go in them; dates from the
  // predecessors when no start is given.
  const adds: EditAdd[] = [];
  const rawAdds = [...(edit.adds ?? [])].sort((a, b) => (a.kind === 'phase' ? 0 : 1) - (b.kind === 'phase' ? 0 : 1));
  for (const a of rawAdds.slice(0, 80)) {
    const key = clean(a.key, 40);
    const name = clean(a.name);
    if (!key || !name) continue;
    const kind: ItemKind = a.kind === 'phase' || a.kind === 'milestone' ? a.kind : 'task';
    const p = clean(a.parent, 40);
    const parentId = refToId.has(p) && sim.get(refToId.get(p)!)?.kind === 'phase' ? refToId.get(p)! : null;
    const parentKey = !parentId && addKeys.has(p) && rawAdds.some((x) => clean(x.key, 40) === p && x.kind === 'phase') ? p : null;
    const preds = (a.after ?? []).map(resolve).filter(Boolean) as string[];
    let start: string | null = null;
    let end: string | null = null;
    let dur: number | null = null;
    if (kind !== 'phase') {
      dur = kind === 'milestone' ? 0 : Math.min(500, Math.max(1, Number.isInteger(a.workdays) ? a.workdays : 1));
      const predEnds = preds
        .map((pid) => sim.get(pid))
        .filter((x) => x?.end_date)
        .map((x) => nextWorkday(addDays(x!.end_date!, x!.kind === 'milestone' ? 0 : 1), workdays))
        .sort();
      start = ISO.test(a.start_date ?? '') ? nextWorkday(a.start_date, workdays) : predEnds.at(-1) ?? nextWorkday(today, workdays);
      end = kind === 'milestone' ? start : endFromDuration(start, dur, workdays);
    }
    const id = NEW(key);
    sim.set(id, {
      id,
      parent_id: parentId ?? (parentKey ? NEW(parentKey) : null),
      kind,
      name,
      trade: kind === 'phase' ? null : clean(a.trade, 80) || null,
      company: null,
      responsible_user_id: null,
      team_size: null,
      status: start ? 'planned' : 'todo',
      progress: 0,
      progress_manual: false,
      start_date: start,
      end_date: end,
      duration: dur,
      fixed: false,
      baseline_start: null,
      baseline_end: null,
      actual_start: null,
      actual_end: null,
      notes: null,
      sort_order: 0,
    });
    adds.push({ key, parentId, parentKey, kind, name, trade: kind === 'phase' ? null : clean(a.trade, 80) || null, start, end, workdays: dur });
    for (const pid of preds) pushLink(pid, id);
    if (kind !== 'phase') directIds.push(id);
  }

  // Successors pushed by the moves (finish → start), like a manual move.
  const r = cascade([...sim.values()], simLinks, directIds, workdays);
  for (const s of r.shifts) {
    const it = sim.get(s.id);
    if (!it) continue;
    it.start_date = s.to.start;
    it.end_date = s.to.end;
  }
  for (const a of adds) {
    const it = sim.get(NEW(a.key));
    if (it) {
      a.start = it.start_date;
      a.end = it.end_date;
    }
  }

  const changes: EditChange[] = [];
  for (const orig of items) {
    const it = sim.get(orig.id);
    if (!it) continue;
    const same = it.name === orig.name && it.trade === orig.trade && it.start_date === orig.start_date && it.end_date === orig.end_date && it.duration === orig.duration;
    if (same) continue;
    changes.push({
      id: orig.id,
      name: it.name,
      before: { name: orig.name, start: orig.start_date, end: orig.end_date, workdays: orig.duration, trade: orig.trade },
      after: { name: it.name, start: it.start_date, end: it.end_date, workdays: it.duration, trade: it.trade },
      auto: !edited.has(orig.id),
    });
  }

  return {
    summary: clean(edit.summary, 600),
    changes,
    adds,
    deletes: [...deleted].map((id) => ({ id, name: byId.get(id)?.name ?? '' })),
    linksAdd,
    linksRemove,
    conflicts: r.conflicts.map((x) => ({ name: x.name, needsStart: x.needsStart })),
  };
}

export const editIsEmpty = (p: EditPlan) => !p.changes.length && !p.adds.length && !p.deletes.length && !p.linksAdd.length && !p.linksRemove.length;

function createsCycle(links: Pick<ScheduleLink, 'from_item' | 'to_item'>[], from: string, to: string): boolean {
  // adding from → to closes a loop if `from` is already reachable from `to`
  const succ = new Map<string, string[]>();
  for (const l of links) succ.set(l.from_item, [...(succ.get(l.from_item) ?? []), l.to_item]);
  const stack = [to];
  const seen = new Set<string>();
  while (stack.length) {
    const n = stack.pop()!;
    if (n === from) return true;
    if (seen.has(n)) continue;
    seen.add(n);
    stack.push(...(succ.get(n) ?? []));
  }
  return false;
}
