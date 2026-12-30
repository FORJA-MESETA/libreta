/* Forja Meseta — Núcleo de sincronización: funciones puras, sin DOM ni red.
   Lo usan app.js y cloud.js en el navegador (window.FORJA_SYNC) y los tests en Node. */
(() => {
  'use strict';

  const CONFLICT_DIFF_MS = 60 * 1000;
  const LOG_TTL_MS = 365 * 24 * 60 * 60 * 1000;
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  const SECTIONS = ['splits', 'targets', 'profile'];

  function ms(iso) {
    const n = typeof iso === 'string' ? Date.parse(iso) : NaN;
    return Number.isFinite(n) ? n : 0;
  }

  // Siempre posterior a lo que sustituye, aunque el reloj del dispositivo vaya atrasado.
  function stampAfter(nowMs, ...previous) {
    return new Date(Math.max(nowMs, ...previous.map((iso) => ms(iso) + 1))).toISOString();
  }

  function asObject(val) {
    return val && typeof val === 'object' && !Array.isArray(val) ? val : {};
  }

  // Comparación independiente del orden de claves (Postgres jsonb las reordena).
  function canonical(val) {
    if (Array.isArray(val)) return `[${val.map(canonical).join(',')}]`;
    if (val && typeof val === 'object') {
      return `{${Object.keys(val)
        .filter((k) => val[k] !== undefined)
        .sort()
        .map((k) => `${JSON.stringify(k)}:${canonical(val[k])}`)
        .join(',')}}`;
    }
    return JSON.stringify(val ?? null);
  }

  function sameContent(a, b) {
    if (JSON.stringify(a) === JSON.stringify(b)) return true; // lo normal, y mucho más rápido
    return canonical(a) === canonical(b);
  }

  // Los ids de los ejercicios de una rutina se regeneran al cargar: no cuentan como cambio.
  function sectionSignature(val) {
    return JSON.stringify(val, (key, v) => (key === 'id' && typeof v === 'string' && v.startsWith('ex_') ? undefined : v));
  }

  // changeLog guarda cuándo se borró una sesión o un borrador y cuándo se marcó o desmarcó
  // un descanso. Sin él, la fusión no distingue «borrado aquí» de «nuevo allí».
  function normalizeLog(raw) {
    const src = asObject(raw);
    const log = {};
    for (const kind of ['sessions', 'drafts', 'restDays']) {
      log[kind] = {};
      for (const [key, iso] of Object.entries(asObject(src[kind]))) {
        if (ms(iso) > 0) log[kind][key] = iso;
      }
    }
    return log;
  }

  function mergeLogs(a, b, nowMs) {
    const out = normalizeLog(a);
    const other = normalizeLog(b);
    for (const kind of Object.keys(out)) {
      for (const [key, iso] of Object.entries(other[kind])) {
        if (ms(iso) > ms(out[kind][key])) out[kind][key] = iso;
      }
      for (const [key, iso] of Object.entries(out[kind])) {
        if (nowMs - ms(iso) > LOG_TTL_MS) delete out[kind][key];
      }
    }
    return out;
  }

  function withoutStamp(item) {
    return { ...item, updatedAt: undefined };
  }

  /* Compara el último estado guardado con el nuevo y anota en `next` qué se borró o cambió. */
  function stampChanges(prev, next, nowMs = Date.now()) {
    const before = asObject(prev);
    const log = mergeLogs(before.changeLog, next.changeLog, nowMs);
    next.changeLog = log;

    const prevSessions = new Map((before.sessions || []).map((s) => [s.id, s]));
    const nextIds = new Set();
    for (const s of next.sessions || []) {
      nextIds.add(s.id);
      const old = prevSessions.get(s.id);
      const changed = !old || !sameContent(withoutStamp(old), withoutStamp(s));
      if (!changed) continue;
      if (old && ms(s.updatedAt) <= ms(old.updatedAt)) s.updatedAt = stampAfter(nowMs, old.updatedAt);
      // Sesión recuperada (deshacer, restaurar copia): debe ganar a su borrado anterior.
      if (log.sessions[s.id] && ms(s.updatedAt) <= ms(log.sessions[s.id])) {
        s.updatedAt = stampAfter(nowMs, log.sessions[s.id]);
      }
    }
    for (const [id, old] of prevSessions) {
      if (!nextIds.has(id)) log.sessions[id] = stampAfter(nowMs, old.updatedAt);
    }

    const prevDrafts = asObject(before.drafts);
    const nextDrafts = asObject(next.drafts);
    for (const [key, old] of Object.entries(prevDrafts)) {
      if (!nextDrafts[key]) log.drafts[key] = stampAfter(nowMs, old?.updatedAt);
    }
    for (const [key, draft] of Object.entries(nextDrafts)) {
      const old = prevDrafts[key];
      const changed = !old || !sameContent(withoutStamp(old), withoutStamp(draft));
      const floor = ms(old?.updatedAt) >= ms(log.drafts[key]) ? old?.updatedAt : log.drafts[key];
      if (changed && ms(floor) > 0 && ms(draft.updatedAt) <= ms(floor)) draft.updatedAt = stampAfter(nowMs, floor);
    }

    const prevRest = asObject(before.restDays);
    const nextRest = asObject(next.restDays);
    for (const iso of new Set([...Object.keys(prevRest), ...Object.keys(nextRest)])) {
      if (Boolean(prevRest[iso]) !== Boolean(nextRest[iso])) {
        log.restDays[iso] = stampAfter(nowMs, log.restDays[iso]);
      }
    }

    for (const section of SECTIONS) {
      const key = `${section}UpdatedAt`;
      if (before[section] !== undefined && sectionSignature(before[section]) !== sectionSignature(next[section])) {
        next[key] = stampAfter(nowMs, before[key] || before.configUpdatedAt);
      } else if (ms(before[key]) > ms(next[key])) {
        next[key] = before[key];
      }
    }
    return next;
  }

  function exercisesSignature(exercises) {
    if (!Array.isArray(exercises)) return '[]';
    return JSON.stringify(
      exercises.map((ex) => ({
        name: String(ex?.name || '').trim(),
        muscle: String(ex?.muscle || '').trim(),
        sets: Number(ex?.sets) || 0,
        // Las versiones hasta la v22 recortan estos dos textos a 16 caracteres.
        weight: String(ex?.weight ?? '').trim().slice(0, 16),
        reps: String(ex?.reps ?? '').trim().slice(0, 16),
        rir: String(ex?.rir ?? '').trim(),
        superset: Boolean(ex?.superset),
        notes: String(ex?.notes || '').trim(),
        quickLog: Boolean(ex?.quickLog),
      }))
    );
  }

  /* Un dispositivo con la app antigua (hasta la v22) borra `series` al guardar. Si la otra
     versión del mismo ejercicio lo conserva y el resto coincide, se recupera. */
  function keepSeries(winner, loser) {
    if (!Array.isArray(winner?.exercises) || !Array.isArray(loser?.exercises)) return winner;
    let recovered = false;
    const exercises = winner.exercises.map((ex) => {
      if (!ex || Array.isArray(ex.series)) return ex;
      const other = loser.exercises.find((o) => o?.id === ex.id && Array.isArray(o?.series));
      if (!other || exercisesSignature([ex]) !== exercisesSignature([other])) return ex;
      recovered = true;
      return { ...ex, weight: other.weight, reps: other.reps, series: other.series };
    });
    return recovered ? { ...winner, exercises } : winner;
  }

  function sessionKey(session, idx) {
    if (typeof session.id === 'string' && session.id.trim()) return session.id.trim();
    return `legacy_${session.date || 'nodate'}_${session.split || 'A'}_${idx}`;
  }

  function sessionMap(state) {
    const map = new Map();
    (Array.isArray(state.sessions) ? state.sessions : []).forEach((s, i) => {
      if (s && typeof s === 'object') map.set(sessionKey(s, i), s);
    });
    return map;
  }

  /* ¿Ha borrado una app antigua el detalle por serie que `local` aún conserva? */
  function lostSeries(cloud, local) {
    const localMap = sessionMap(local);
    const localDrafts = asObject(local.drafts);
    return [...sessionMap(cloud)].some(([id, s]) => keepSeries(s, localMap.get(id)) !== s)
      || Object.entries(asObject(cloud.drafts)).some(([key, d]) => keepSeries(d, localDrafts[key]) !== d);
  }

  /* Fusiona dos libretas sin perder nada.
     - preferLocal: quién gana los empates (true si hay cambios locales sin subir).
     - localIsNewer: de quién se toman las preferencias sueltas (paleta, sonido…).
     - choice: 'local' | 'cloud' para resolver los conflictos ya consultados al usuario.
     Devuelve también `discarded`: qué lado perdió alguna versión distinta de una sesión. */
  function mergeStates(local, cloud, { preferLocal = false, localIsNewer = preferLocal, choice = null, nowMs = Date.now() } = {}) {
    const log = mergeLogs(cloud.changeLog, local.changeLog, nowMs);
    const localMap = sessionMap(local);
    const cloudMap = sessionMap(cloud);
    const sessions = [];
    const conflicts = [];
    const discarded = { local: false, cloud: false };

    for (const id of new Set([...cloudMap.keys(), ...localMap.keys()])) {
      const loc = localMap.get(id);
      const cld = cloudMap.get(id);
      const deletedMs = ms(log.sessions[id]);
      const locMs = ms(loc?.updatedAt);
      const cldMs = ms(cld?.updatedAt);
      if (deletedMs > 0 && deletedMs >= Math.max(locMs, cldMs)) continue;
      if (!loc || !cld) {
        sessions.push(loc || cld);
        continue;
      }

      const localWins = locMs === cldMs ? preferLocal : locMs > cldMs;
      if (exercisesSignature(loc.exercises) === exercisesSignature(cld.exercises)) {
        sessions.push(localWins ? keepSeries(loc, cld) : keepSeries(cld, loc));
        continue;
      }
      if (locMs > 0 && cldMs > 0 && Math.abs(locMs - cldMs) > CONFLICT_DIFF_MS) {
        discarded[localWins ? 'cloud' : 'local'] = true;
        sessions.push(localWins ? keepSeries(loc, cld) : keepSeries(cld, loc));
        continue;
      }
      conflicts.push({ id, local: loc, cloud: cld });
      const pickLocal = choice ? choice === 'local' : preferLocal;
      const winner = pickLocal ? keepSeries(loc, cld) : keepSeries(cld, loc);
      sessions.push(choice ? { ...winner, updatedAt: stampAfter(nowMs, loc.updatedAt, cld.updatedAt) } : winner);
    }

    const restDays = {};
    const localRest = asObject(local.restDays);
    const cloudRest = asObject(cloud.restDays);
    const localLog = normalizeLog(local.changeLog).restDays;
    const cloudLog = normalizeLog(cloud.changeLog).restDays;
    for (const iso of new Set([...Object.keys(cloudRest), ...Object.keys(localRest)])) {
      if (!ISO_DATE.test(iso)) continue;
      const l = ms(localLog[iso]);
      const c = ms(cloudLog[iso]);
      if (l === c ? localRest[iso] || cloudRest[iso] : (l > c ? localRest : cloudRest)[iso]) restDays[iso] = true;
    }

    const drafts = {};
    const localDrafts = asObject(local.drafts);
    const cloudDrafts = asObject(cloud.drafts);
    for (const key of new Set([...Object.keys(cloudDrafts), ...Object.keys(localDrafts)])) {
      const ld = localDrafts[key];
      const cd = cloudDrafts[key];
      const lMs = ms(ld?.updatedAt);
      const cMs = ms(cd?.updatedAt);
      const localWins = lMs === cMs ? preferLocal : lMs > cMs;
      const winner = ld && cd ? (localWins ? keepSeries(ld, cd) : keepSeries(cd, ld)) : ld || cd;
      const deletedMs = ms(log.drafts[key]);
      if (winner && !(deletedMs > 0 && deletedMs >= ms(winner.updatedAt))) drafts[key] = winner;
    }

    const merged = {
      ...(localIsNewer ? { ...cloud, ...local } : { ...local, ...cloud }),
      version: Math.max(Number(local.version) || 1, Number(cloud.version) || 1),
      sessions,
      restDays,
      drafts,
      changeLog: log,
    };

    // Rutinas, objetivos y perfil: gana la edición más reciente de cada uno. Apuntar una
    // serie no los toca, así que un empate significa que no hay nada nuevo en local.
    for (const section of SECTIONS) {
      const key = `${section}UpdatedAt`;
      const l = local[key] || local.configUpdatedAt;
      const c = cloud[key] || cloud.configUpdatedAt;
      const useLocal = cloud[section] === undefined || (local[section] !== undefined && ms(l) > ms(c));
      merged[section] = useLocal ? local[section] : cloud[section];
      merged[key] = (useLocal ? l : c) || '';
    }
    merged.configUpdatedAt = ms(local.configUpdatedAt) > ms(cloud.configUpdatedAt) ? local.configUpdatedAt : cloud.configUpdatedAt || '';

    return { merged, conflicts, discarded };
  }

  const api = { ms, sameContent, normalizeLog, stampChanges, mergeStates, lostSeries };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.FORJA_SYNC = api;
})();
