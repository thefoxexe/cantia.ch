import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentForAi, planEdit } from '../lib/schedule/aiEdit.ts';

const base = { company: null, responsible_user_id: null, team_size: null, status: 'planned', progress: 0, progress_manual: false, fixed: false, baseline_start: null, baseline_end: null, actual_start: null, actual_end: null, notes: null };
const items = [
  { ...base, id: 'p', parent_id: null, kind: 'phase', name: 'Exécution', trade: null, start_date: null, end_date: null, duration: null, sort_order: 1 },
  { ...base, id: 'a', parent_id: 'p', kind: 'task', name: 'Chape', trade: 'Chape', start_date: '2027-01-11', end_date: '2027-01-13', duration: 3, sort_order: 1 },
  { ...base, id: 'b', parent_id: 'p', kind: 'task', name: 'Carrelage', trade: 'Carrelage', start_date: '2027-01-14', end_date: '2027-01-20', duration: 5, sort_order: 2 },
  { ...base, id: 'c', parent_id: 'p', kind: 'task', name: 'Peinture', trade: 'Peinture', start_date: '2027-01-21', end_date: '2027-01-22', duration: 2, sort_order: 3 },
];
const links = [{ id: 'l1', from_item: 'a', to_item: 'b' }, { id: 'l2', from_item: 'b', to_item: 'c' }];
const none = { summary: '', updates: [], adds: [], deletes: [], links_add: [], links_remove: [] };

test('refs follow the display order, with dependencies', () => {
  const { lines } = currentForAi(items, links);
  assert.deepEqual(lines.map((l) => l.ref), ['L1', 'L2', 'L3', 'L4']);
  assert.deepEqual(lines[2].after, ['L2']);
});

test('longer task pushes its successors, added line placed after its predecessor', () => {
  const { refToId } = currentForAi(items, links);
  const p = planEdit(items, links, { ...none, updates: [{ ref: 'L2', name: '', trade: '', start_date: '', workdays: 6 }], adds: [{ key: 'n1', parent: 'L1', kind: 'task', name: 'Séchage', trade: '', start_date: '', workdays: 10, after: ['L2'] }], links_add: [{ from: 'n1', to: 'L3' }], links_remove: [{ from: 'L2', to: 'L3' }] }, refToId, '2026-12-16');
  const by = Object.fromEntries(p.changes.map((x) => [x.id, x]));
  assert.equal(by.a.after.end, '2027-01-18');
  assert.equal(by.a.auto, false);
  assert.equal(p.adds[0].start, '2027-01-19');
  assert.equal(by.b.after.start, '2027-02-02');
  assert.equal(by.b.auto, true);
  assert.equal(by.c.after.start, '2027-02-09');
  assert.deepEqual(p.linksRemove, ['l1']);
});

test('a move by one week shifts the chain; done lines are never deleted', () => {
  const { refToId } = currentForAi(items, links);
  const p = planEdit(items, links, { ...none, updates: [{ ref: 'L3', name: '', trade: '', start_date: '2027-01-21', workdays: -1 }] }, refToId, '2026-12-16');
  assert.equal(p.changes.find((x) => x.id === 'b').after.end, '2027-01-27');
  assert.equal(p.changes.find((x) => x.id === 'c').after.start, '2027-01-28');
  const done = items.map((i) => (i.id === 'c' ? { ...i, status: 'done' } : i));
  const q = planEdit(done, links, { ...none, deletes: ['L4'] }, refToId, '2026-12-16');
  assert.equal(q.deletes.length, 0);
});
