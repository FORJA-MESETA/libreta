'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { stampChanges, mergeStates, sameContent } = require('../sync-core.js');

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const MIN = 60 * 1000;
const at = (min) => new Date(T0 + min * MIN).toISOString();
const ses = (id, min, weight = '80') => ({
  id, date: '2026-12-01', split: 'A', notes: '', updatedAt: at(min),
  exercises: [{ id: 'ex_1', name: 'Press banca', sets: 4, weight, reps: '8' }],
});
const state = (over = {}) => ({ version: 1, sessions: [], drafts: {}, restDays: {}, ...over });
const edit = (prev, change, min) => {
  const next = structuredClone(prev);
  change(next);
  return stampChanges(prev, next, T0 + min * MIN);
};
const merge = (local, cloud, opts = {}) => mergeStates(local, cloud, { preferLocal: true, nowMs: T0 + 100 * MIN, ...opts });
const ids = (s) => s.sessions.map((x) => x.id).sort();

test('una sesión borrada no vuelve, y la nueva del otro dispositivo se conserva', () => {
  const base = state({ sessions: [ses('a', 0), ses('b', 0)] });
  const phone = edit(base, (s) => s.sessions.shift(), 10);
  const pc = edit(base, (s) => s.sessions.push(ses('c', 5)), 5);
  assert.deepEqual(ids(merge(phone, pc).merged), ['b', 'c']);
  assert.deepEqual(ids(merge(pc, phone).merged), ['b', 'c']);
});

test('una edición posterior al borrado gana al borrado', () => {
  const base = state({ sessions: [ses('a', 0)] });
  const deleted = edit(base, (s) => { s.sessions = []; }, 10);
  const edited = edit(base, (s) => { s.sessions = [ses('a', 20, '90')]; }, 20);
  assert.equal(merge(deleted, edited).merged.sessions[0].exercises[0].weight, '90');
});

test('restaurar una copia recupera la sesión borrada también tras sincronizar', () => {
  const base = state({ sessions: [ses('a', 0)] });
  const deleted = edit(base, (s) => { s.sessions = []; }, 10);
  const restored = stampChanges(deleted, structuredClone(base), T0 + 20 * MIN);
  assert.deepEqual(ids(merge(restored, deleted).merged), ['a']);
});

test('borrar con el reloj atrasado sigue contando como posterior', () => {
  const base = state({ sessions: [ses('a', 30)] });
  assert.deepEqual(ids(merge(edit(base, (s) => { s.sessions = []; }, 0), base).merged), []);
});

test('descansos: desmarcar y volver a marcar se respeta', () => {
  const base = edit(state(), (s) => { s.restDays['2026-12-02'] = true; }, 0);
  const off = edit(base, (s) => { delete s.restDays['2026-12-02']; }, 10);
  assert.deepEqual(merge(off, base).merged.restDays, {});
  assert.deepEqual(merge(base, off).merged.restDays, {});
  const on = edit(off, (s) => { s.restDays['2026-12-02'] = true; }, 20);
  assert.deepEqual(merge(off, on).merged.restDays, { '2026-12-02': true });
});

test('un borrador descartado no vuelve', () => {
  const base = state({ drafts: { k: { exercises: [], notes: 'x', updatedAt: at(0) } } });
  const gone = edit(base, (s) => { delete s.drafts.k; }, 5);
  assert.deepEqual(merge(gone, base).merged.drafts, {});
});

test('apuntar una serie no hace ganar a una rutina antigua', () => {
  const splits = (label) => [{ id: 'A', label, exercises: [{ id: 'ex_9', name: 'Remo' }] }];
  const base = state({ splits: splits('Vieja') });
  const pc = edit(base, (s) => { s.splits = splits('Nueva'); }, 5);
  const phone = edit(base, (s) => { s.sessions.push(ses('a', 50)); s.splits[0].exercises[0].id = 'ex_otro'; }, 50);
  const { merged } = merge(phone, pc);
  assert.equal(merged.splits[0].label, 'Nueva');
  assert.deepEqual(ids(merged), ['a']);
});

test('avisa de qué lado pierde, y la elección del usuario es definitiva', () => {
  assert.deepEqual(
    merge(state({ sessions: [ses('a', 20, '90')] }), state({ sessions: [ses('a', 0, '80')] })).discarded,
    { local: false, cloud: true }
  );
  const l = state({ sessions: [ses('a', 0, '80')] });
  const c = state({ sessions: [ses('a', 0.5, '85')] });
  assert.equal(merge(l, c).conflicts.length, 1);
  const resolved = merge(l, c, { choice: 'local' }).merged;
  assert.equal(resolved.sessions[0].exercises[0].weight, '80');
  const again = merge(resolved, c);
  assert.equal(again.conflicts.length, 0);
  assert.equal(again.merged.sessions[0].exercises[0].weight, '80');
});

test('datos antiguos sin registro de cambios: no se pierde nada', () => {
  const { merged } = merge(state({ sessions: [ses('a', 0)], restDays: { '2026-12-02': true } }), state({ sessions: [ses('b', 0)] }));
  assert.deepEqual(ids(merged), ['a', 'b']);
  assert.deepEqual(merged.restDays, { '2026-12-02': true });
});

test('sameContent ignora el orden de las claves', () => {
  assert.ok(sameContent({ a: 1, b: { c: 2, d: [1] } }, { b: { d: [1], c: 2 }, a: 1 }));
  assert.ok(!sameContent({ a: [1, 2] }, { a: [2, 1] }));
});
