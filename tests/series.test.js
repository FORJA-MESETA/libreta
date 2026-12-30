'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../series.js');
const { mergeStates, lostSeries } = require('../sync-core.js');

const ex = (sets, weight, reps, over = {}) => ({ id: 'ex_1', name: 'Remo', muscle: 'espalda', sets, weight, reps, rir: '1', ...over });
const text = (list) => list.map((s) => `${s.kg ?? '_'}x${s.reps ?? '_'}`).join(' ');

test('los entrenos antiguos se leen serie a serie sin tocar sus campos', () => {
  const cases = [
    [3, '60', '10', '60x10 60x10 60x10'],
    [3, '60', '10,10,8', '60x10 60x10 60x8'],
    [3, '60', '10, 10, 8', '60x10 60x10 60x8'],
    [3, '60', '10-10-8', '60x10 60x10 60x8'],
    [3, '60', '10 10 8', '60x10 60x10 60x8'],
    [2, '72,5', '8-10', '72.5x8-10 72.5x8-10'],
    [2, '72.5 kg', '8 – 10', '72.5x8–10 72.5x8–10'],
    [4, '60', '10,10', '60x10 60x10 60x_ 60x_'],
    [3, '60', '10,10,8,6', '60x10 60x10 60x8'],
    [3, '60/65/70', '10,8,6', '60x10 65x8 70x6'],
    [2, 'corporal', '12 reps', '_x12 _x12'],
    [2, '60', 'al fallo', '60x_ 60x_'],
    [2, '', '', '_x_ _x_'],
    [0, '60', '10', ''],
  ];
  for (const [sets, weight, reps, expected] of cases) {
    const old = Object.freeze(ex(sets, weight, reps));
    const series = S.getSeries(old);
    assert.equal(text(series), expected, `${sets} × ${weight} × ${reps}`);
    assert.ok(series.every((s) => s.done));
    assert.equal(S.countDone(old), sets);
  }
  const quick = ex(5, '', '', { quickLog: true });
  assert.deepEqual(S.getSeries(quick), []);
  assert.equal(S.countDone(quick), 5);
});

test('el resumen para versiones antiguas devuelve las mismas series', () => {
  for (const series of [
    [[60, 10], [60, 10], [60, 8]],
    [[60, 10], [65, 8], [70, 6]],
    [[72.5, '8-12'], [72.5, '8-12'], [72.5, 10]],
    [[60, 10], [null, 8]],
  ]) {
    const full = ex(9, '', '', { series: series.map(([kg, reps]) => ({ kg, reps, done: true })) });
    const { series: _lost, ...old } = S.updateSummary(full, true);
    assert.deepEqual(S.fromSummary(old), full.series);
  }
});

test('un entreno guardado solo resume las series hechas; un borrador, todas', () => {
  const make = () => ex(3, '', '8-12', { series: [{ kg: 60, reps: 10, done: true }, { kg: 65, reps: 8, done: false }] });
  assert.deepEqual((({ sets, weight, reps }) => [sets, weight, reps])(S.updateSummary(make(), true)), [1, '60', '10']);
  assert.deepEqual((({ sets, weight, reps }) => [sets, weight, reps])(S.updateSummary(make(), false)), [2, '60/65', '10,8']);
  assert.equal(S.updateSummary(ex(1, 'corporal', '12', { series: [{ kg: null, reps: 12, done: true }] }), true).weight, 'corporal');
  assert.equal(S.updateSummary(ex(1, '60', '12', { series: [{ kg: null, reps: 12, done: true }] }), true).weight, '');
});

test('una serie hecha sin repeticiones se guarda sin inventarlas', () => {
  const series = [{ kg: 60, reps: null, done: true }, { kg: 60, reps: null, done: true }];
  const saved = S.updateSummary(ex(2, '60', '10', { series }), true);
  assert.deepEqual([saved.sets, saved.weight, saved.reps, S.countDone(saved), S.bestSet(saved)], [2, '60', '', 2, null]);
  assert.equal(S.updateSummary(ex(2, '60', '10', { series }), false).reps, '10');
});

test('en lo pendiente, el rango de la plantilla no se da por hecho', () => {
  assert.equal(text(S.fromSummary(ex(2, '', '8-12'), 0)), '_x_ _x_');
  assert.deepEqual(S.fromSummary(ex(2, '60', '10'), 1), [{ kg: 60, reps: 10, done: true }, { kg: 60, reps: 10, done: false }]);
});

test('el récord sale de la mejor serie hecha', () => {
  const series = [{ kg: 60, reps: 10, done: true }, { kg: 70, reps: 8, done: true }, { kg: 100, reps: 10, done: false }];
  assert.equal(S.bestSet(ex(3, '', '', { series })).kg, 70);
  assert.equal(S.bestSet(ex(3, '60', '8-12')).e1rm, 76);
  assert.equal(S.bestSet(ex(3, 'corporal', '12')), null);
});

test('sugiere lo de la última vez y arrastra el cambio de peso de hoy', () => {
  const prev = ex(3, '60/65/70', '10,8,6');
  const today = ex(4, '', '8-12', { series: S.fromSummary(ex(4, '', '8-12'), 0) });
  assert.deepEqual([0, 1, 2, 3].map((i) => S.suggestSet(today, i, prev)), [
    { kg: 60, reps: 10 }, { kg: 65, reps: 8 }, { kg: 70, reps: 6 }, { kg: 70, reps: 6 },
  ]);
  today.series[0].kg = 62.5;
  assert.equal(S.suggestSet(today, 2, prev).kg, 72.5);
  assert.deepEqual(S.suggestSet(ex(2, '', '8-12'), 0, null), { kg: null, reps: 8 });
});

test('acepta coma decimal y rechaza lo que no es un número', () => {
  assert.equal(S.toNumber('72,5'), 72.5);
  assert.equal(S.toNumber('abc'), null);
  assert.deepEqual(S.normalizeSeries([{ kg: '72,5', reps: '10', done: 1 }, null]), [
    { kg: 72.5, reps: 10, done: true }, { kg: null, reps: null, done: false },
  ]);
});

test('un dispositivo antiguo que borra el detalle no lo pierde al sincronizar', () => {
  const at = (min) => new Date(Date.parse('2026-12-01T10:00:00Z') + min * 60000).toISOString();
  const kgs = [72.5, 75, 77.5, 80, 82.5];
  const full = S.updateSummary(ex(5, '', '', { series: [...kgs.map((kg) => ({ kg, reps: 8, done: true })), { kg: 85, reps: null, done: false }] }), true);
  // Igual que hasta la v22: sin `series` y con los textos a 16 caracteres.
  const { series: _s, ...rest } = full;
  const stripped = { ...rest, weight: rest.weight.slice(0, 16) };
  const st = (exercises, min) => ({ sessions: [{ id: 's', date: '2026-12-01', split: 'A', updatedAt: at(min), exercises }], drafts: { k: { updatedAt: at(min), exercises } } });
  for (const preferLocal of [true, false]) {
    for (const min of [0, 0.5, 30]) {
      const { merged, conflicts } = mergeStates(st([full], 0), st([stripped], min), { preferLocal, nowMs: Date.parse(at(60)) });
      assert.equal(conflicts.length, 0);
      assert.deepEqual(merged.sessions[0].exercises[0], full);
      assert.deepEqual(merged.drafts.k.exercises[0], full);
    }
  }
  assert.ok(lostSeries(st([stripped], 0), st([full], 0)));
  assert.ok(!lostSeries(st([full], 0), st([full], 0)));
  // Un cambio real hecho en el dispositivo antiguo se respeta.
  const edited = mergeStates(st([full], 0), st([{ ...stripped, weight: '90' }], 30), { nowMs: Date.parse(at(60)) });
  assert.equal(edited.merged.sessions[0].exercises[0].series, undefined);
  assert.equal(edited.merged.sessions[0].exercises[0].weight, '90');
});
