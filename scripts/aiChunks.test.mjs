import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiPlanToTemplate, detailLots, mergeChunks, outlineLots } from '../lib/schedule/ai.ts';
import { planTemplate } from '../lib/schedule/templates.ts';

// A road job cut into lots: two tronçons that overlap, a lot left empty by
// the AI, milestones at both ends.
const outline = {
  title: 'Trottoirs',
  summary: 'Réfection',
  assumptions: ['Une équipe'],
  steps: [
    { key: 'J1', kind: 'milestone', sia: '52', group: '', name: 'Début des travaux', scope: '', after: [] },
    { key: 'L1', kind: 'lot', sia: '52', group: 'Installations', name: 'Installation de chantier', scope: 'Signalisation', after: ['J1'] },
    { key: 'L2', kind: 'lot', sia: '52', group: 'Tronçons', name: 'Tronçon 1', scope: 'Démolition, bordures', after: ['L1'] },
    { key: 'L3', kind: 'lot', sia: '52', group: 'Tronçons', name: 'Tronçon 2', scope: 'Démolition, bordures', after: ['L1'] },
    { key: 'L4', kind: 'lot', sia: '52', group: 'Équipements', name: 'Vide', scope: '', after: ['L2'] },
    { key: 'L5', kind: 'lot', sia: '52', group: 'Équipements', name: 'Bornes le long de la cuvette', scope: '24 bornes', after: ['L4', 'L3'] },
    { key: 'J2', kind: 'milestone', sia: '53', group: '', name: 'Réception', scope: '', after: ['L5'] },
  ],
};
const details = {
  L1: [{ id: 't1', kind: 'task', name: 'Signalisation', trade: 'Génie civil', workdays: 1, after: [] }],
  L2: [
    { id: 't1', kind: 'task', name: 'Démolition T1', trade: 'Terrassement', workdays: 2, after: [] },
    { id: 't2', kind: 'task', name: 'Bordures T1', trade: 'Maçonnerie', workdays: 2, after: ['t1', 'zz'] },
  ],
  L3: [
    { id: 't1', kind: 'task', name: 'Démolition T2', trade: 'Terrassement', workdays: 2, after: [] },
    { id: 't2', kind: 'task', name: 'Bordures T2', trade: 'Maçonnerie', workdays: 2, after: ['t1'] },
  ],
  L4: [],
  L5: [{ id: 't1', kind: 'task', name: 'Pose des bornes', trade: 'Génie civil', workdays: 7, after: [] }],
};

test('lots are joined with the outline order', () => {
  assert.deepEqual(outlineLots(outline).map((l) => l.key), ['L1', 'L2', 'L3', 'L4', 'L5']);
  const plan = mergeChunks(outline, details);
  const all = plan.phases.flatMap((p) => p.items);
  const byName = (n) => all.find((i) => i.name === n);
  assert.deepEqual(plan.phases.map((p) => p.sia), ['52', '53']);
  // ids unique across lots, links inside a lot kept, unknown ones dropped
  assert.equal(new Set(all.map((i) => i.id)).size, all.length);
  assert.deepEqual(byName('Bordures T1').after, ['L2.t1']);
  // a lot starts after the end of the lots before it
  assert.deepEqual(byName('Signalisation').after, ['J1']);
  assert.deepEqual(byName('Démolition T1').after, ['L1.t1']);
  assert.deepEqual(byName('Démolition T2').after, ['L1.t1']);
  // the empty lot passes on what it waited for (end of tronçon 1)
  assert.deepEqual(byName('Pose des bornes').after.sort(), ['L2.t2', 'L3.t2']);
  assert.deepEqual(byName('Réception').after, ['L5.t1']);
  assert.equal(byName('Pose des bornes').group, 'Équipements');
  assert.equal(byName('Réception').group, '');
});

test('the joined plan places every line, the bornes included', () => {
  const data = aiPlanToTemplate(mergeChunks(outline, details), 'fr');
  const names = data.items.map((i) => i.name);
  assert.ok(names.includes('Pose des bornes'));
  assert.ok(names.includes('52 Exécution'));
  assert.ok(names.includes('Tronçons'));
  assert.equal(data.items.filter((i) => i.kind !== 'phase').length, 8);
});

test('loops between lots do not hang', () => {
  const loop = {
    ...outline,
    steps: [
      { key: 'A', kind: 'lot', sia: '52', group: '', name: 'A', scope: '', after: ['B'] },
      { key: 'B', kind: 'lot', sia: '52', group: '', name: 'B', scope: '', after: ['A'] },
    ],
  };
  const plan = mergeChunks(loop, { A: [], B: [{ id: 't', kind: 'task', name: 'b', trade: '', workdays: 1, after: [] }] });
  assert.equal(plan.phases[0].items.length, 1);
});

test('a series lot follows the previous one crew by crew', () => {
  const o = {
    title: '', summary: '', assumptions: [],
    steps: [
      { key: 'L1', kind: 'lot', sia: '52', group: 'Inst', name: 'Installation', scope: '', follows: '', after: [] },
      { key: 'T1', kind: 'lot', sia: '52', group: 'Tronçons', name: 'Tronçon 1', scope: '', follows: '', after: ['L1'] },
      { key: 'T2', kind: 'lot', sia: '52', group: 'Tronçons', name: 'Tronçon 2', scope: '', follows: 'T1', after: ['L1', 'T1'] },
    ],
  };
  const d = {
    L1: [{ id: 'i', kind: 'task', name: 'Installation', trade: '', workdays: 2, after: [], after_prev: [] }],
    T1: [
      { id: 'a', kind: 'task', name: 'Démolition T1', trade: 'T', workdays: 2, after: [], after_prev: [] },
      { id: 'b', kind: 'task', name: 'Bordures T1', trade: 'M', workdays: 3, after: ['a'], after_prev: [] },
    ],
    T2: [
      { id: 'a', kind: 'task', name: 'Démolition T2', trade: 'T', workdays: 2, after: [], after_prev: ['a'] },
      { id: 'b', kind: 'task', name: 'Bordures T2', trade: 'M', workdays: 3, after: ['a'], after_prev: ['b', 'zz'] },
    ],
  };
  const all = mergeChunks(o, d).phases.flatMap((p) => p.items);
  const by = (n) => all.find((i) => i.name === n).after.sort();
  // T2 starts when the demolition crew is free, not when T1 is finished
  assert.deepEqual(by('Démolition T2'), ['L1.i', 'T1.a']);
  assert.deepEqual(by('Bordures T2'), ['T1.b', 'T2.a']);
  const start = planTemplate(aiPlanToTemplate(mergeChunks(o, d), 'fr'), '2027-10-04');
  const at = (n) => start.find((l) => l.name === n);
  assert.ok(at('Démolition T2').start_date < at('Bordures T1').end_date, 'the two tronçons overlap');
});

test('lots of a series are detailed in order, the others at once', async () => {
  const lots = [
    { key: 'T1', kind: 'lot', sia: '52', group: '', name: 'T1', scope: '', follows: '', after: [] },
    { key: 'T2', kind: 'lot', sia: '52', group: '', name: 'T2', scope: '', follows: 'T1', after: [] },
    { key: 'T3', kind: 'lot', sia: '52', group: '', name: 'T3', scope: '', follows: 'T2', after: [] },
    { key: 'E', kind: 'lot', sia: '52', group: '', name: 'E', scope: '', follows: '', after: [] },
  ];
  const seen = [];
  const { details, error } = await detailLots(lots, async (lot, prev) => {
    seen.push([lot.key, prev.length]);
    await new Promise((r) => setTimeout(r, 5));
    return { items: [{ id: 'x', kind: 'task', name: lot.key, trade: '', workdays: 1, after: [] }] };
  }, 3);
  assert.equal(error, null);
  assert.deepEqual(Object.keys(details).sort(), ['E', 'T1', 'T2', 'T3']);
  assert.deepEqual(seen.filter(([k]) => k.startsWith('T')), [['T1', 0], ['T2', 1], ['T3', 1]]);
  const failing = await detailLots(lots, async (lot) => (lot.key === 'T2' ? { error: 'boom' } : { items: [] }), 2);
  assert.equal(failing.error, 'boom');
});
