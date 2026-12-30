/* Forja Meseta — Progreso por bloques de 7 días: funciones puras, sin DOM ni red.
   Lo usan app.js en el navegador (window.FORJA_PROGRESO) y los tests en Node. */
(() => {
  'use strict';

  const WEEKS = 8;
  const COMPARE_WEEKS = 4;
  const SAME_PCT = 5; // hasta ±5 % es mantenerse

  function shiftISO(iso, days) {
    return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10);
  }

  /* Bloques de 7 días seguidos, del más antiguo al que acaba en `endISO`.
     `kilos` es el tonelaje (kg × repeticiones) y `sinDatos`, las series hechas que no pueden sumar en él. */
  function weekBlocks(sessions, endISO, { getSeries, lowReps, countDone }, weeks = WEEKS) {
    const blocks = Array.from({ length: weeks }, (_, i) => {
      const end = shiftISO(endISO, -7 * (weeks - 1 - i));
      return { startISO: shiftISO(end, -6), endISO: end, total: { series: 0, kilos: 0, sinDatos: 0 }, byMuscle: {} };
    });
    for (const session of sessions) {
      if (session.date < blocks[0].startISO || session.date > endISO) continue;
      const block = blocks.find((b) => session.date <= b.endISO);
      for (const ex of session.exercises) {
        const muscle = (block.byMuscle[ex.muscle] ??= { series: 0, kilos: 0, sinDatos: 0 });
        const count = countDone(ex);
        let kilos = 0;
        let withData = 0;
        for (const set of getSeries(ex)) {
          const load = set.done ? set.kg * lowReps(set.reps) : 0;
          if (load > 0) withData++;
          kilos += load;
        }
        for (const sum of [block.total, muscle]) {
          sum.series += count;
          sum.kilos += kilos;
          sum.sinDatos += count - withData;
        }
      }
    }
    return blocks;
  }

  /* El último valor frente a la media de hasta 4 semanas anteriores con entrenos; null si no hay con qué comparar.
     `step`: diferencia mínima que cuenta, para que media serie de más no parezca una subida. */
  function trend(values, step = 0) {
    const last = values.at(-1);
    const before = values.slice(0, -1).filter((v) => v > 0).slice(-COMPARE_WEEKS);
    if (!before.length) return null;
    const mean = before.reduce((a, b) => a + b, 0) / before.length;
    const pct = Math.round(((last - mean) / mean) * 100);
    const same = Math.abs(pct) <= SAME_PCT || Math.abs(last - mean) < step;
    return { dir: same ? 'eq' : pct > 0 ? 'up' : 'down', pct, mean, weeks: before.length };
  }

  const api = { WEEKS, shiftISO, weekBlocks, trend };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.FORJA_PROGRESO = api;
})();
