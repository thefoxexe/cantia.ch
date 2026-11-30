import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cascade, crossesNonWorking, endFromDuration, flatten, lateDays, reconcile, rollup, startFromDuration, wouldCycle, workdaysBetween } from '../lib/schedule/calc.ts';

const item = (o) => ({ parent_id: null, kind: 'task', name: o.id, trade: null, company: null, responsible_user_id: null, team_size: null, status: 'planned', progress: 0, progress_manual: false, start_date: null, end_date: null, duration: null, fixed: false, baseline_start: null, baseline_end: null, actual_start: null, actual_end: null, notes: null, sort_order: 0, ...o });

test('working days: Mon 12.10.2026 + 5 days = Fri, + 6 = next Mon; weekends skipped both ways', () => {
  assert.equal(endFromDuration('2026-10-12', 5), '2026-10-16');
  assert.equal(endFromDuration('2026-10-12', 6), '2026-10-19');
  assert.equal(endFromDuration('2026-10-10', 1), '2026-10-12'); // starts on a Saturday → Monday
  assert.equal(startFromDuration('2026-10-19', 6), '2026-10-12');
  assert.equal(workdaysBetween('2026-10-12', '2026-10-25'), 10);
  assert.equal(endFromDuration('2026-10-10', 2, [1, 2, 3, 4, 5, 6]), '2026-10-12'); // Saturdays worked
  assert.equal(crossesNonWorking('2026-10-15', '2026-10-19'), true);
  assert.equal(crossesNonWorking('2026-10-12', '2026-10-16'), false);
});

test('two of start / end / duration give the third; milestone has none', () => {
  assert.deepEqual(reconcile({ kind: 'task', start_date: '2026-10-12', end_date: null, duration: 10 }, 'duration'), { start_date: '2026-10-12', end_date: '2026-10-23', duration: 10 });
  assert.deepEqual(reconcile({ kind: 'task', start_date: '2026-10-12', end_date: '2026-10-20', duration: null }, 'end'), { start_date: '2026-10-12', end_date: '2026-10-20', duration: 7 });
  assert.deepEqual(reconcile({ kind: 'task', start_date: '2026-10-19', end_date: '2026-10-23', duration: 5 }, 'start'), { start_date: '2026-10-19', end_date: '2026-10-23', duration: 5 });
  assert.deepEqual(reconcile({ kind: 'task', start_date: null, end_date: '2026-10-23', duration: 5 }, 'end'), { start_date: '2026-10-19', end_date: '2026-10-23', duration: 5 });
  assert.deepEqual(reconcile({ kind: 'milestone', start_date: '2026-10-19', end_date: '2026-10-30', duration: 4 }, 'start'), { start_date: '2026-10-19', end_date: '2026-10-19', duration: 0 });
});

test('late and phase roll-up (weighted by duration, manual allowed)', () => {
  const items = [
    item({ id: 'P', kind: 'phase' }),
    item({ id: 'a', parent_id: 'P', start_date: '2026-10-05', end_date: '2026-10-09', duration: 5, status: 'done', progress: 100 }),
    item({ id: 'b', parent_id: 'P', start_date: '2026-10-12', end_date: '2026-10-30', duration: 15, progress: 20 }),
    item({ id: 'm', parent_id: 'P', kind: 'milestone', start_date: '2026-11-02', end_date: '2026-11-02' }),
  ];
  const r = rollup(items, '2026-11-03');
  assert.deepEqual([r.get('P').start, r.get('P').end, r.get('P').progress], ['2026-10-05', '2026-11-02', 40]);
  assert.equal(lateDays(items[2], '2026-11-03'), 4);
  assert.equal(lateDays(items[1], '2026-11-03'), 0);
  assert.equal(r.get('P').late, 4);
  items[0].progress_manual = true;
  items[0].progress = 70;
  assert.equal(rollup(items, '2026-11-03').get('P').progress, 70);
});

test('cascade: successors pushed after their latest predecessor, fixed ones flagged, cycles refused', () => {
  const items = [
    item({ id: 'mac', start_date: '2026-10-12', end_date: '2026-10-23', duration: 10 }),
    item({ id: 'fen', start_date: '2026-10-19', end_date: '2026-10-23', duration: 5 }),
    item({ id: 'char', start_date: '2026-10-26', end_date: '2026-10-30', duration: 5 }),
    item({ id: 'tech', start_date: '2026-11-02', end_date: '2026-11-13', duration: 10 }),
    item({ id: 'recep', kind: 'milestone', start_date: '2026-11-16', end_date: '2026-11-16', fixed: true }),
  ];
  const links = [
    { id: 'l1', from_item: 'mac', to_item: 'char' },
    { id: 'l2', from_item: 'char', to_item: 'tech' },
    { id: 'l3', from_item: 'fen', to_item: 'tech' },
    { id: 'l4', from_item: 'tech', to_item: 'recep' },
  ];
  items[0].end_date = '2026-10-27'; // masonry 2 days late
  const { shifts, conflicts } = cascade(items, links, ['mac']);
  assert.deepEqual(shifts.map((s) => `${s.id}:${s.to.start}→${s.to.end}`), ['char:2026-10-28→2026-11-03', 'tech:2026-11-04→2026-11-17']);
  assert.deepEqual(conflicts.map((c) => `${c.id}:${c.needsStart}`), ['recep:2026-11-18']);
  assert.equal(wouldCycle(links, 'recep', 'mac'), true);
  assert.equal(wouldCycle(links, 'fen', 'char'), false);
});

test('tree order with collapse', () => {
  const items = [item({ id: 'P', kind: 'phase', sort_order: 1 }), item({ id: 'b', parent_id: 'P', sort_order: 2 }), item({ id: 'a', parent_id: 'P', sort_order: 1 }), item({ id: 'Q', kind: 'phase', sort_order: 2 })];
  assert.deepEqual(flatten(items).map((r) => `${r.item.id}${r.depth}`), ['P0', 'a1', 'b1', 'Q0']);
  assert.deepEqual(flatten(items, new Set(['P'])).map((r) => r.item.id), ['P', 'Q']);
});

test('templates: villa plan and round trip keep dates and links', async () => {
  const { VILLA_TEMPLATE, planTemplate, toTemplate } = await import('../lib/schedule/templates.ts');
  const lines = planTemplate(VILLA_TEMPLATE, '2026-09-05'); // a Saturday
  const by = Object.fromEntries(lines.map((l) => [l.name, l]));
  assert.equal(by['Installation et préparation'].start_date, '2026-09-07');
  assert.equal(by['Installation et préparation'].end_date, '2026-09-08');
  assert.equal(by['Terrassement'].start_date, '2026-09-09');
  assert.equal(by['Réception'].kind, 'milestone');
  assert.equal(by['Réception'].start_date, by['Réception'].end_date);
  // parents first
  const seen = new Set();
  for (const l of lines) { if (l.parent) assert.ok(seen.has(l.parent)); seen.add(l.key); }
  // chantier -> template -> new start two weeks later: same shape, shifted
  const items = lines.map((l) => ({ id: 'i' + l.key, parent_id: l.parent ? 'i' + l.parent : null, kind: l.kind, name: l.name, trade: l.trade, duration: l.duration, start_date: l.start_date, end_date: l.end_date, sort_order: l.sort_order, status: 'planned', progress: 0 }));
  const links = VILLA_TEMPLATE.links.map(([a, b]) => ({ from_item: 'i' + a, to_item: 'i' + b }));
  const tpl = toTemplate(items, links);
  assert.equal(tpl.links.length, VILLA_TEMPLATE.links.length);
  assert.ok(!JSON.stringify(tpl).includes('2026'));
  const again = Object.fromEntries(planTemplate(tpl, '2026-09-21').map((l) => [l.name, l]));
  assert.equal(again['Terrassement'].start_date, '2026-09-23');
  assert.equal(again['Réception'].start_date > by['Réception'].start_date, true);
});

test('exports: Excel rows numbered like a WBS, MS Project XML with links and constraints', async () => {
  const { VILLA_TEMPLATE, planTemplate } = await import('../lib/schedule/templates.ts');
  const { scheduleSheetRows, scheduleMspdi } = await import('../lib/schedule/exports.ts');
  const lines = planTemplate(VILLA_TEMPLATE, '2026-09-07');
  const items = lines.map((l) => item({ id: 'i' + l.key, parent_id: l.parent ? 'i' + l.parent : null, kind: l.kind, name: l.name, trade: l.trade, duration: l.duration, start_date: l.start_date, end_date: l.end_date, sort_order: l.sort_order }));
  const links = VILLA_TEMPLATE.links.map(([a, b], i) => ({ id: 'l' + i, from_item: 'i' + a, to_item: 'i' + b }));
  const rolled = rollup(items, '2026-10-06');
  const rows = scheduleSheetRows(items, links, rolled);
  assert.equal(rows[0][0], 'N°');
  const terr = rows.find((r) => String(r[1]).trim() === 'Terrassement');
  assert.equal(terr[0], '2.1');
  assert.equal(terr[8], '1.1');
  assert.equal(terr[7], 5);
  const phase = rows.find((r) => r[1] === 'Gros œuvre');
  assert.equal(phase[2], 'Phase');
  const xml = scheduleMspdi({ project: 'Villa <Test> & Co', items, links, rolled, now: '2026-10-06T10:00:00' });
  assert.ok(xml.includes('<Title>Villa &lt;Test&gt; &amp; Co</Title>'));
  assert.equal((xml.match(/<Task>/g) ?? []).length, items.length);
  assert.equal((xml.match(/<PredecessorLink>/g) ?? []).length, links.length);
  assert.ok(xml.includes('<Duration>PT40H0M0S</Duration>'));
  assert.ok(xml.includes('<ConstraintType>4</ConstraintType><ConstraintDate>2026-09-07T08:00:00</ConstraintDate>'));
  assert.ok(xml.includes('<DayType>1</DayType><DayWorking>0</DayWorking>')); // Sunday off
  // balanced tags
  for (const t of ['Task', 'Project', 'Tasks', 'Calendar', 'WeekDay']) assert.equal((xml.match(new RegExp(`<${t}[ >]`, "g")) ?? []).length, (xml.match(new RegExp(`</${t}>`, 'g')) ?? []).length, t);
});

test('holidays: Easter, cantonal days, closures and the working calendar', async () => {
  const { easter, cantonHolidays, workCalendar, daysOff, cantonFromAddress } = await import('../lib/schedule/holidays.ts');
  assert.equal(easter(2026), '2026-04-05');
  assert.equal(easter(2027), '2027-03-28');
  const vd = cantonHolidays('VD', 2026).map((h) => h.date);
  assert.ok(vd.includes('2026-04-03')); // Vendredi saint
  assert.ok(vd.includes('2026-05-14')); // Ascension
  assert.ok(vd.includes('2026-09-21')); // Lundi du Jeûne (3rd Sunday = 20.9)
  assert.ok(!vd.includes('2026-08-15'));
  const ge = cantonHolidays('GE', 2026).map((h) => h.date);
  assert.ok(ge.includes('2026-09-10')); // Jeûne genevois: Thursday after 1st Sunday (6.9)
  assert.ok(ge.includes('2026-12-31'));
  const vs = cantonHolidays('VS', 2026).map((h) => h.date);
  assert.ok(vs.includes('2026-06-04')); // Fête-Dieu
  assert.ok(vs.includes('2026-03-19'));
  // a 5-day task starting Thu 13.5.2026 in Vaud skips Ascension (14.5) and Whit Monday (25.5 is later)
  const cal = workCalendar({ workdays: [1, 2, 3, 4, 5], canton: 'VD', holidays: true, closures: [{ from: '2026-07-20', to: '2026-08-07', label: 'Congés du bâtiment' }], extra: ['2026-05-15'] }, '2026-01-01', '2026-12-31');
  assert.equal(endFromDuration('2026-05-13', 3, cal), '2026-05-19'); // 13, 18, 19 (14 Ascension, 15 extra day off)
  assert.equal(endFromDuration('2026-07-17', 2, cal), '2026-08-10'); // Fri 17.7, then after the closure
  assert.equal(workdaysBetween('2026-05-11', '2026-05-15', cal), 3);
  const off = daysOff({ workdays: [1, 2, 3, 4, 5], canton: 'VD', holidays: true, closures: [], extra: [] }, '2026-12-01', '2026-12-31');
  assert.deepEqual(off.map((d) => d.date), ['2026-12-25']);
  assert.equal(cantonFromAddress('Ch. des Vignes 4, 1870 Monthey'), 'VS');
  assert.equal(cantonFromAddress('Rue du Rhône 1, 1204 Genève'), 'GE');
  assert.equal(cantonFromAddress('Avenue de la Gare 20, 1003 Lausanne'), 'VD');
  assert.equal(cantonFromAddress('sans adresse'), null);
});

test('exports: MS Project calendar carries the days off', async () => {
  const { scheduleMspdi } = await import('../lib/schedule/exports.ts');
  const { workCalendar } = await import('../lib/schedule/holidays.ts');
  const cal = workCalendar({ workdays: [1, 2, 3, 4, 5], canton: 'VD', holidays: true, closures: [], extra: [] }, '2026-01-01', '2026-12-31');
  const items = [item({ id: 'a', name: 'Tâche', start_date: '2026-05-11', end_date: '2026-05-18', duration: 5 })];
  const xml = scheduleMspdi({ project: 'P', items, links: [], rolled: rollup(items, '2026-05-01'), workdays: cal, now: '2026-05-01T00:00:00' });
  assert.ok(xml.includes('<FromDate>2026-05-14T00:00:00</FromDate>')); // Ascension
  assert.equal((xml.match(/<Exception>/g) ?? []).length > 3, true);
});

test('imports: our Excel and MS Project exports come back with the same tree, dates and links', async () => {
  const { scheduleSheetRows, scheduleMspdi } = await import('../lib/schedule/exports.ts');
  const { parseScheduleSheet, parseMspdi, importStats } = await import('../lib/schedule/imports.ts');
  const items = [
    item({ id: 'p', kind: 'phase', name: 'Gros œuvre & co', sort_order: 1 }),
    item({ id: 'a', parent_id: 'p', name: 'Fouilles', trade: 'Terrassement', start_date: '2026-10-12', end_date: '2026-10-16', duration: 5, sort_order: 2 }),
    item({ id: 'b', parent_id: 'p', name: 'Radier', start_date: '2026-10-19', end_date: '2026-10-21', duration: 3, sort_order: 3 }),
    item({ id: 'm', kind: 'milestone', name: 'Hors d’eau', start_date: '2026-10-22', end_date: '2026-10-22', duration: 0, sort_order: 4 }),
  ];
  const links = [{ id: 'l1', from_item: 'a', to_item: 'b' }, { id: 'l2', from_item: 'b', to_item: 'm' }];
  const rolled = rollup(items, '2026-10-01');

  // Excel: dates as Date objects, like SheetJS with cellDates
  const sheet = scheduleSheetRows(items, links, rolled);
  const x = parseScheduleSheet(sheet);
  assert.deepEqual(importStats(x), { phases: 1, tasks: 2, milestones: 1, links: 2 });
  assert.deepEqual(x.lines.map((l) => [l.name, l.kind, l.parent, l.start_date, l.end_date, l.duration]), [
    ['Gros œuvre & co', 'phase', null, null, null, null],
    ['Fouilles', 'task', '1', '2026-10-12', '2026-10-16', 5],
    ['Radier', 'task', '1', '2026-10-19', '2026-10-21', 3],
    ['Hors d’eau', 'milestone', null, '2026-10-22', '2026-10-22', 0],
  ]);
  assert.equal(x.lines[1].trade, 'Terrassement');

  // MS Project XML
  const p = parseMspdi(scheduleMspdi({ project: 'P', items, links, rolled, now: '2026-10-01T00:00:00' }));
  assert.deepEqual(importStats(p), { phases: 1, tasks: 2, milestones: 1, links: 2 });
  assert.deepEqual(p.lines.map((l) => [l.name, l.kind, l.start_date, l.end_date, l.duration]), x.lines.map((l) => [l.name, l.kind, l.start_date, l.end_date, l.duration]));
  assert.deepEqual(p.links, x.links);
});

test('imports: a foreign table (indented names, Swiss dates, "5 jours", MS Project IDs as predecessors)', async () => {
  const { parseScheduleSheet, toWorkdays, toIsoDate } = await import('../lib/schedule/imports.ts');
  const rows = [
    ['Planning villa Dupont'],
    [],
    ['ID', 'Nom de la tâche', 'Durée', 'Début', 'Fin', 'Prédécesseurs', '% achevé'],
    [1, 'Gros œuvre', '8 jours', 'Lu 12.10.26', 'Me 21.10.26', '', 0],
    [2, '   Fouilles', '5 jours', 'Lu 12.10.26', 'Ve 16.10.26', '', 0.5], // a cell formatted as %
    [3, '   Radier', '3 jours', '', '', '2FD+1 jour', '40%'],
    [4, 'Réception', '0 jour', 'Je 22.10.26', 'Je 22.10.26', '3', 0],
    [5, '', '', '', '', '', ''],
  ];
  const x = parseScheduleSheet(rows);
  assert.deepEqual(x.lines.map((l) => [l.name, l.kind, l.parent]), [
    ['Gros œuvre', 'phase', null],
    ['Fouilles', 'task', '1'],
    ['Radier', 'task', '1'],
    ['Réception', 'milestone', null],
  ]);
  assert.deepEqual(x.links, [['2', '3'], ['3', '4']]);
  assert.equal(x.lines[1].progress, 50);
  assert.equal(x.lines[2].progress, 40);
  assert.equal(x.lines[2].start_date, null); // no date: the cascade places it after Fouilles
  assert.equal(toWorkdays('2 sem.'), 10);
  assert.equal(toWorkdays('PT24H0M0S'), 3);
  assert.equal(toIsoDate(46307), '2026-10-12');
  assert.equal(toIsoDate('2026-10-12T08:00:00'), '2026-10-12');
});

// ── "Proposer avec l'IA" (lib/schedule/ai.ts) ───────────────────────────
import { aiPlanToTemplate, templateToImportPlan } from '../lib/schedule/ai.ts';
import { planTemplate as planAi } from '../lib/schedule/templates.ts';

const aiPlan = {
  title: 'Villa 180 m²',
  summary: 'Planning type',
  assumptions: ['Construction massive'],
  phases: [
    { name: 'Préparation', items: [
      { id: 't1', kind: 'task', name: 'Installation de chantier', trade: 'Maçonnerie', workdays: 3, after: [] },
      { id: 'j1', kind: 'milestone', name: 'Début des travaux', trade: '', workdays: 0, after: ['t1'] },
    ] },
    { name: 'Gros œuvre', items: [
      { id: 't2', kind: 'task', name: 'Terrassement', trade: 'Terrassement', workdays: 5, after: ['j1', 'inconnu', 't3'] },
      { id: 't3', kind: 'task', name: 'Radier', trade: 'Maçonnerie', workdays: 4, after: ['t2'] }, // loop t2 <-> t3
      { id: 't3', kind: 'task', name: 'Doublon', trade: '', workdays: 2, after: [] },
      { id: 't4', kind: 'task', name: 'Clôtures', trade: '', workdays: 2, after: [] },
    ] },
    { name: 'Vide', items: [] },
  ],
};

test('AI plan → template: phases, milestones, unknown and looping links dropped, starters on day 0', () => {
  const data = aiPlanToTemplate(aiPlan);
  assert.deepEqual(data.items.map((i) => [i.kind, i.name]), [
    ['phase', 'Préparation'], ['task', 'Installation de chantier'], ['milestone', 'Début des travaux'],
    ['phase', 'Gros œuvre'], ['task', 'Terrassement'], ['task', 'Radier'], ['task', 'Clôtures'],
  ]);
  const key = (name) => data.items.find((i) => i.name === name).key;
  assert.deepEqual(data.links, [
    [key('Installation de chantier'), key('Début des travaux')],
    [key('Début des travaux'), key('Terrassement')],
    [key('Terrassement'), key('Radier')],
  ]);
  assert.equal(data.items.find((i) => i.name === 'Début des travaux').duration, 0);
  assert.equal(data.items.find((i) => i.name === 'Clôtures').offset, 0);
  assert.equal(data.items.find((i) => i.name === 'Radier').offset, null);
});

test('AI plan placed on working days: Mon 12.10.2026, chain of 3 + milestone + 5 + 4 days', () => {
  const lines = planAi(aiPlanToTemplate(aiPlan), '2026-10-12');
  const by = (name) => lines.find((l) => l.name === name);
  assert.deepEqual([by('Installation de chantier').start_date, by('Installation de chantier').end_date], ['2026-10-12', '2026-10-14']);
  assert.equal(by('Début des travaux').start_date, '2026-10-15'); // a milestone falls on the working day after its task
  assert.deepEqual([by('Terrassement').start_date, by('Terrassement').end_date], ['2026-10-15', '2026-10-21']);
  assert.deepEqual([by('Radier').start_date, by('Radier').end_date], ['2026-10-22', '2026-10-27']);
  const plan = templateToImportPlan(aiPlanToTemplate(aiPlan), '2026-10-12');
  assert.equal(plan.lines.length, 7);
  assert.equal(plan.links.length, 3);
});

test('AI plan with nothing usable gives an empty template', () => {
  assert.deepEqual(aiPlanToTemplate({ title: '', summary: 'Précisez', assumptions: [], phases: [] }), { items: [], links: [] });
});

test('AI plan with SIA phases: official names in each language, CFC groups as sub-phases, same phase merged', async () => {
  const { aiPlanToTemplate: toTpl } = await import('../lib/schedule/ai.ts');
  const plan = {
    title: 'Villa', summary: '', assumptions: [],
    phases: [
      { sia: '33', items: [{ id: 'j1', kind: 'milestone', name: 'Permis délivré', trade: '', group: '', workdays: 0, after: [] }] },
      { sia: '52', items: [
        { id: 't1', kind: 'task', name: 'Fouilles', trade: 'Terrassement', group: 'CFC 20 Excavation', workdays: 5, after: ['j1'] },
        { id: 't2', kind: 'task', name: 'Radier', trade: 'Maçonnerie', group: 'CFC 21 Gros œuvre 1', workdays: 6, after: ['t1'] },
      ] },
      { sia: '52', items: [{ id: 't3', kind: 'task', name: 'Murs', trade: 'Maçonnerie', group: 'CFC 21 Gros œuvre 1', workdays: 10, after: ['t2'] }] },
      { sia: '99', name: 'Inventée', items: [{ id: 't4', kind: 'task', name: 'X', trade: '', group: '', workdays: 1, after: [] }] },
    ],
  };
  const fr = toTpl(plan, 'fr');
  assert.deepEqual(fr.items.filter((i) => i.kind === 'phase').map((i) => i.name), [
    '33 Procédure de demande d’autorisation', '52 Exécution de l’ouvrage', 'CFC 20 Excavation', 'CFC 21 Gros œuvre 1', 'Inventée',
  ]);
  const group21 = fr.items.find((i) => i.name === 'CFC 21 Gros œuvre 1');
  assert.deepEqual(fr.items.filter((i) => i.parent === group21.key).map((i) => i.name), ['Radier', 'Murs']);
  assert.equal(group21.parent, fr.items.find((i) => i.name.startsWith('52 ')).key);
  assert.equal(toTpl(plan, 'de').items[0].name, '33 Bewilligungsverfahren, Auflageprojekt');
  assert.equal(toTpl(plan, 'it').items.find((i) => i.name.startsWith('52 ')).name, '52 Esecuzione dell’opera');
});

test('built-in trade templates: only the company trades, valid links, every task planned', async () => {
  const { builtInTemplates, templatesForAi } = await import('../lib/schedule/tradeTemplates.ts');
  const { planTemplate } = await import('../lib/schedule/templates.ts');
  const { SECTORS } = await import('../lib/trades.ts');
  const every = SECTORS[0].specialties;
  for (const lang of ['fr', 'de', 'it']) {
    const all = builtInTemplates(every, lang);
    assert.equal(all.length, 23);
    assert.equal(new Set(all.map((t) => t.key)).size, all.length);
    for (const t of all) {
      const keys = new Set(t.data.items.map((i) => i.key));
      assert.equal(keys.size, t.data.items.length, `${t.key}: duplicate key`);
      for (const [a, b] of t.data.links) assert.ok(keys.has(a) && keys.has(b), `${t.key}: link ${a}→${b}`);
      for (const i of t.data.items) assert.ok(i.name && (i.kind === 'phase' || i.trade), `${t.key}/${i.key}: name or trade missing (${lang})`);
      for (const l of planTemplate(t.data, '2026-12-07')) if (l.kind !== 'phase') assert.ok(l.start_date && l.end_date, `${t.key}/${l.key} not planned`);
    }
  }
  assert.deepEqual(builtInTemplates(['entrepriseGenerale', 'electricite', 'sanitaire', 'chauffage', 'ventilation'], 'fr').map((t) => t.key), ['villa', 'electricite', 'photovoltaique', 'sanitaire', 'chauffage', 'ventilation', 'renovation']);
  assert.deepEqual(builtInTemplates(['electricite'], 'fr').map((t) => t.key), ['electricite', 'photovoltaique']);
  assert.deepEqual(builtInTemplates([], 'fr'), []);
  assert.deepEqual(builtInTemplates(null, 'fr'), []);
  assert.equal(builtInTemplates(['carrelage'], 'de')[0].title, 'Platten- und Bodenbeläge');
  assert.match(templatesForAi(builtInTemplates(['sanitaire'], 'fr')), /Essai de pression \(Sanitaire\) \[jalon\]/);
});
