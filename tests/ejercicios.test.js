const test = require('node:test');
const assert = require('node:assert/strict');
const { LIBRARY, searchExercises } = require('../ejercicios.js');
const names = (...args) => searchExercises(...args).map((ex) => ex.name);

test('biblioteca: los 14 músculos, más de 200 ejercicios y ninguno repetido', () => {
  const all = Object.values(LIBRARY).flat();
  assert.equal(Object.keys(LIBRARY).length, 14);
  assert.ok(all.length > 200);
  assert.equal(new Set(all.map((n) => n.toLowerCase())).size, all.length);
});

test('busca sin tildes, por trozos y en cualquier orden', () => {
  assert.equal(names('jalon')[0], 'Jalón al pecho');
  assert.ok(names('mancuerna incl press').includes('Press inclinado mancuernas'));
  assert.ok(names('smith').includes('Sentadilla multipower'));
  assert.deepEqual(names('zzz'), []);
});

test('filtra por músculo y sin texto enseña todo', () => {
  assert.deepEqual(names('', { muscle: 'gemelo' }), LIBRARY.gemelo);
  assert.equal(names('').length, Object.values(LIBRARY).flat().length);
});

test('los propios salen primero, sin repetirse y con su músculo', () => {
  const own = [{ name: 'Remo de mi gimnasio', muscle: 'espalda' }, { name: 'press DE banca', muscle: 'triceps' }, { name: '', muscle: 'pecho' }];
  const found = searchExercises('', { own });
  assert.deepEqual(found.slice(0, 2).map((ex) => [ex.name, ex.own]), [['Remo de mi gimnasio', true], ['press DE banca', true]]);
  assert.equal(found.filter((ex) => ex.name.toLowerCase() === 'press de banca').length, 1);
  assert.equal(searchExercises('press de banca', { own })[0].muscle, 'triceps');
});
