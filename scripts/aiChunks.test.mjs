import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiPlanToTemplate, mergeChunks, outlineLots } from '../lib/schedule/ai.ts';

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
