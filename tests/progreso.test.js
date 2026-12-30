const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../progreso.js');
const S = require('../series.js');

const set = (kg, reps, done = true) => ({ kg, reps, done });
const session = (date, muscle, ...series) => ({ date, exercises: [{ name: 'x', muscle, series }] });

test('reparte los entrenos en bloques de 7 días sin huecos, también al cambiar de año', () => {
  const blocks = P.weekBlocks([
    session('2027-01-03', 'pecho', set(100, 5)), session('2026-12-28', 'pecho', set(100, 5)),
    session('2026-12-27', 'pecho', set(50, 10)), session('2026-11-08', 'pecho', set(9, 9)), session('2027-01-04', 'pecho', set(9, 9)),
  ], '2027-01-03', S);
  assert.equal(blocks.length, 8);
  assert.deepEqual([blocks[0].startISO, blocks[6].endISO, blocks[7].startISO], ['2026-11-09', '2026-12-27', '2026-12-28']);
  assert.deepEqual(blocks.map((b) => b.total.series), [0, 0, 0, 0, 0, 0, 1, 2]);
  assert.deepEqual(blocks.at(-1).byMuscle.pecho, { series: 2, kilos: 1000, sinDatos: 0 });
});

test('una serie sin kilos o sin repeticiones cuenta como serie, no como tonelaje', () => {
  const quick = { date: '2026-12-30', exercises: [{ name: 'Series rápidas', muscle: 'espalda', sets: 5, weight: '', reps: '', quickLog: true }] };
  const [b] = P.weekBlocks([session('2026-12-30', 'espalda', set(60, 10), set(60, null), set(null, 10), set(60, 10, false)), quick], '2026-12-30', S, 1);
  assert.deepEqual(b.total, { series: 8, kilos: 600, sinDatos: 7 });
});

test('los entrenos antiguos sin detalle también suman', () => {
  const old = { date: '2026-12-30', exercises: [{ name: 'x', muscle: 'espalda', sets: 3, weight: '60', reps: '10,10,8' }] };
  assert.deepEqual(P.weekBlocks([old], '2026-12-30', S, 1)[0].total, { series: 3, kilos: 1680, sinDatos: 0 });
});

test('dice si subes, te mantienes o bajas', () => {
  assert.equal(P.trend([0, 0, 20]), null);
  assert.deepEqual(P.trend([10, 0, 10, 12]), { dir: 'up', pct: 20, mean: 10, weeks: 2 });
  assert.equal(P.trend([100, 104]).dir, 'eq');
  assert.equal(P.trend([20, 0]).dir, 'down');
  assert.equal(P.trend([3, 2, 3], 1).dir, 'eq');
  assert.equal(P.trend([99, 10, 10, 10, 10, 10]).mean, 10);
});
