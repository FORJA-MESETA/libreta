const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../musculos.js');
const S = require('../series.js');

const session = (date, ...exercises) => ({ date, exercises: exercises.map(([name, muscle, kg, reps, done = true]) => ({ name, muscle, series: [{ kg, reps, done }] })) });
const strength = (sessions, opts = {}) => M.muscleStrength(sessions, { bodyWeight: 80, sex: 'm', ...opts }, S);

test('los baremos suben siempre y tienen cinco niveles por sexo', () => {
  for (const [id, lift] of Object.entries(M.LIFTS)) {
    for (const sex of ['m', 'f']) {
      assert.equal(lift[sex].length, 5, id);
      assert.ok(lift[sex].every((v, i, l) => i === 0 || v >= l[i - 1]), id);
    }
  }
});

test('el nivel cambia justo en el umbral', () => {
  assert.equal(M.rateLift('banca', 79.9, 80, 'm').level, 0);
  assert.equal(M.rateLift('banca', 80, 80, 'm').level, 1);
  assert.equal(M.rateLift('banca', 100, 80, 'm').level, 2);
  assert.equal(M.rateLift('banca', 120, 80, 'm').level, 3);
  const top = M.rateLift('banca', 160, 80, 'm');
  assert.deepEqual([top.level, top.score, top.nextKg], [4, 4, null]);
  assert.equal(M.rateLift('banca', 80, 80, 'm').nextKg, 100);
});

test('sin peso corporal o sin sexo no se puntúa nada', () => {
  const s = [session('2026-12-01', ['Press plano barra/máquina', 'pecho', 100, 5])];
  assert.deepEqual(strength(s, { bodyWeight: null }), {});
  assert.deepEqual(strength(s, { sex: '' }), {});
});

test('manda el mejor ejercicio de cada músculo; lo no hecho y lo antiguo no cuentan', () => {
  const s = [
    session('2026-01-01', ['Press plano barra/máquina', 'pecho', 200, 5]),
    session('2026-12-01', ['Press plano barra/máquina', 'pecho', 80, 1], ['Press inclinado mancuernas', 'pecho', 40, 8], ['Cruces en polea', 'pecho', 90, 10, false]),
  ];
  const { pecho } = strength(s, { sinceISO: '2026-07-01' });
  assert.equal(pecho.name, 'Press inclinado mancuernas');
  assert.equal(pecho.level, 2); // 40 × (1 + 8/30) = 50,7 kg; Avanzado pide 52
  assert.ok(Math.abs(pecho.e1rm - 50.67) < 0.01);
});

test('en dominadas y fondos cuenta el propio cuerpo, y lo que falta se dice en lastre', () => {
  const sinLastre = strength([session('2026-12-01', ['Dominadas', 'espalda', null, 10])]).espalda;
  assert.equal(sinLastre.level, 1); // 80 × 1,333 / 80 = 1,33
  assert.ok(sinLastre.nextKg > 0 && sinLastre.nextKg < 80);
  assert.equal(strength([session('2026-12-01', ['Dominadas asistidas', 'espalda', 20, 10])]).espalda, undefined);
});

test('muchas repeticiones no inflan la marca', () => {
  const a = strength([session('2026-12-01', ['Extensiones de cuádriceps', 'cuadriceps', 50, 15])]).cuadriceps;
  const b = strength([session('2026-12-01', ['Extensiones de cuádriceps', 'cuadriceps', 50, 30])]).cuadriceps;
  assert.equal(a.e1rm, b.e1rm);
});

test('cada nombre va a su baremo, y los que no tienen comparación se quedan fuera', () => {
  const pairs = {
    'Jalón al pecho': 'jalon', 'JALON AL PECHO': 'jalon', 'Remo con barra': 'remoBarra', 'Remo en polea baja': 'remoPolea', 'Press militar mancuernas': 'militarMancuernas',
    'Press de banca': 'banca', 'Press inclinado mancuernas': 'pressMancuernas', 'Curl femoral sentado': 'femoralSentado', 'Curl martillo': 'curlMartillo',
    'Elevación de gemelos sentado': 'gemeloSentado', 'Peso muerto rumano': 'rumano', 'Peso muerto': 'pesoMuerto', 'Pájaros en máquina (peck deck inverso)': 'pajarosMaquina',
    'Fondos en banco / máquina': null, 'Pull-over en polea': null, 'Jalón a una mano': null, 'Rueda abdominal': null, '': null,
  };
  for (const [name, lift] of Object.entries(pairs)) assert.equal(M.findLift(name), lift, name);
});

test('volumen: nada, por debajo, en objetivo y por encima', () => {
  const t = { min: 8, max: 12 };
  assert.deepEqual([0, 7, 8, 12, 13].map((n) => M.volumeState(n, t)), [0, 1, 2, 2, 3]);
});

test('la figura enseña los 14 músculos', () => {
  assert.equal(new Set([...M.FRONT, ...M.BACK].map(([id]) => id)).size, 14);
});
