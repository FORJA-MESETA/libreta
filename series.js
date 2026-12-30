/* Forja Meseta — Series de un ejercicio: funciones puras, sin DOM ni red.
   Lo usan app.js en el navegador (window.FORJA_SERIES) y los tests en Node.

   Cada ejercicio puede llevar `series: [{ kg, reps, done }]`. Los campos de siempre
   (sets, weight, reps) se mantienen como resumen para las versiones anteriores de la app:
   60×10, 65×8 y 70×6 se resumen en sets 3, weight "60/65/70" y reps "10,8,6". */
(() => {
  'use strict';

  const MAX_SERIES = 20;
  const RANGE = /^(\d+)\s*[-–]\s*(\d+)$/;

  function toNumber(raw) {
    const text = String(raw ?? '').trim().replace(',', '.');
    const n = /^\d+(\.\d+)?$/.test(text) ? Number(text) : 0;
    return n > 0 ? n : null;
  }

  // Un rango ("8-12") solo existe en datos antiguos: se conserva tal cual.
  function toReps(raw) {
    const text = String(raw ?? '').trim();
    if (RANGE.test(text)) return text.replace(/\s/g, '');
    const n = toNumber(text);
    return n === null ? null : Math.max(1, Math.round(n));
  }

  function lowReps(reps) {
    if (typeof reps === 'number') return reps;
    const range = String(reps ?? '').trim().match(RANGE);
    return range ? Math.min(Number(range[1]), Number(range[2])) || null : null;
  }

  function normalizeSeries(raw) {
    return raw.slice(0, MAX_SERIES).map((s) => ({ kg: toNumber(s?.kg), reps: toReps(s?.reps), done: Boolean(s?.done) }));
  }

  function parseReps(raw) {
    const text = String(raw ?? '').replace(/\s*reps?\.?\s*$/i, '').trim();
    if (RANGE.test(text)) return [toReps(text)];
    const list = text.split(/^\d+(?:-\d+){2,}$/.test(text) ? '-' : /\s*[,;/]\s*|\s+(?![-–])(?<![-–]\s)/);
    return list.every((t) => /^\d+$/.test(t) || RANGE.test(t)) ? list.map(toReps) : [null];
  }

  function parseWeights(raw) {
    const list = String(raw ?? '').split(/\s*[/;]\s*/);
    return list.every((t) => /^\d+([.,]\d+)?$/.test(t)) ? list.map(toNumber) : [toNumber(String(raw ?? '').replace(/\s*kg\s*$/i, ''))];
  }

  /* Series de un ejercicio que aún no las tiene. `doneCount`: cuántas se dan por hechas
     (todas en un entreno guardado). En las pendientes, un rango es solo el objetivo. */
  function fromSummary(ex, doneCount = Infinity) {
    const kgs = parseWeights(ex.weight);
    const reps = parseReps(ex.reps);
    const at = (list, i) => (list.length === 1 ? list[0] : list[i] ?? null);
    const count = Math.min(MAX_SERIES, Math.max(0, Number(ex.sets) || 0));
    return Array.from({ length: count }, (_, i) => {
      const done = i < doneCount;
      const r = at(reps, i);
      const typed = done || (typeof r === 'number' && String(ex.weight ?? '').trim() !== '');
      return { kg: at(kgs, i), reps: typed ? r : null, done };
    });
  }

  function getSeries(ex) {
    if (!ex || ex.quickLog) return [];
    return Array.isArray(ex.series) ? ex.series : fromSummary(ex);
  }

  function countDone(ex) {
    if (!ex || ex.quickLog || !Array.isArray(ex.series)) return Math.min(MAX_SERIES, Math.max(0, Number(ex?.sets) || 0));
    return ex.series.filter((s) => s.done).length;
  }

  function joinValues(list, separator) {
    const values = list.map((v) => String(v ?? 0));
    return values.every((v) => v === values[0]) ? values[0] : values.join(separator);
  }

  /* Rehace el resumen tras tocar las series. Un entreno guardado solo cuenta las hechas. */
  function updateSummary(ex, saved) {
    const list = saved ? ex.series.filter((s) => s.done) : ex.series;
    ex.sets = list.length;
    if (list.some((s) => s.kg !== null)) ex.weight = joinValues(list.map((s) => s.kg), '/');
    // Un texto como "corporal" no cabe en las series: se queda.
    else if (parseWeights(ex.weight).some((kg) => kg !== null)) ex.weight = '';
    if (list.some((s) => s.reps !== null)) ex.reps = joinValues(list.map((s) => s.reps), ',');
    else if (saved) ex.reps = ''; // sin apuntar: el objetivo de la rutina no es lo hecho
    return ex;
  }

  function estimate1RM(weight, reps) {
    const w = Number(weight);
    const r = Number(reps);
    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(r) || r < 1) return 0;
    const clampedR = Math.min(30, r);
    return clampedR === 1 ? w : w * (1 + clampedR / 30);
  }

  /* La mejor serie hecha según el 1RM estimado, o null si ninguna tiene kilos y repeticiones. */
  function bestSet(ex) {
    let best = null;
    for (const s of getSeries(ex)) {
      const e1rm = s.done ? estimate1RM(s.kg, lowReps(s.reps)) : 0;
      if (e1rm > 0 && (!best || e1rm > best.e1rm)) best = { kg: s.kg, reps: s.reps, e1rm };
    }
    return best;
  }

  /* Valor sugerido (en gris) para la serie `i`: el de la última vez en esa misma serie.
     Si hoy ya has cambiado el peso, la diferencia se mantiene en las siguientes. */
  function suggestSet(ex, i, previous) {
    const prev = getSeries(previous).filter((s) => s.done);
    const prevAt = (j) => prev[Math.min(j, prev.length - 1)];
    const series = getSeries(ex);
    let kg = null;
    let reps = null;
    for (let j = 0; j <= i; j++) {
      const p = prevAt(j);
      const before = j > 0 ? (series[j - 1].kg ?? kg) : null;
      const step = before !== null && prevAt(j - 1)?.kg ? before - prevAt(j - 1).kg : 0;
      kg = p?.kg ? Math.max(0, Math.round((p.kg + step) * 100) / 100) || null : before;
      reps = lowReps(p?.reps) ?? (j > 0 ? lowReps(series[j - 1].reps) ?? reps : null);
    }
    return { kg, reps: reps ?? lowReps(parseReps(ex.reps)[0]) };
  }

  const api = {
    MAX_SERIES, toNumber, toReps, lowReps, normalizeSeries, fromSummary, getSeries, countDone, updateSummary, estimate1RM, bestSet, suggestSet,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.FORJA_SERIES = api;
})();
