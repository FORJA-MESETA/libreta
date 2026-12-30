/* Forja Meseta — Fuerza por músculo y figura del cuerpo: funciones puras, sin DOM ni red.
   Lo usan app.js en el navegador (window.FORJA_MUSCULOS) y los tests en Node.

   La fuerza se mide con el 1RM estimado dividido entre el peso corporal, frente a los baremos
   por sexo de strengthlevel.com (consultados el 30-12-2026). Son orientativos: cada máquina
   pesa distinto. Las mancuernas se cuentan por mancuerna. */
(() => {
  'use strict';

  const LEVELS = ['Principiante', 'Novato', 'Intermedio', 'Avanzado', 'Dios griego'];
  const RECENT_DAYS = 180;
  const MAX_REPS = 15; // más allá, el 1RM estimado deja de ser fiable

  /* 1RM / peso corporal para llegar a Principiante, Novato, Intermedio, Avanzado y Élite.
     Con `body`, el propio cuerpo cuenta como peso (la web da el lastre; pasado a total con 80 y 60 kg). */
  const LIFTS = {
    banca: { m: [0.5, 1, 1.25, 1.5, 2], f: [0.3, 0.5, 0.75, 1.1, 1.45] },
    bancaCerrada: { m: [0.5, 0.75, 1.25, 1.5, 2], f: [0.3, 0.5, 0.75, 1.05, 1.35] },
    pressMancuernas: { m: [0.25, 0.35, 0.5, 0.65, 0.85], f: [0.1, 0.2, 0.3, 0.45, 0.55] },
    pressMaquina: { m: [0.5, 0.75, 1, 1.5, 2], f: [0.15, 0.35, 0.55, 0.85, 1.2] },
    cruces: { m: [0.1, 0.25, 0.45, 0.75, 1.1], f: [0.05, 0.15, 0.3, 0.45, 0.7] },
    fondos: { m: [1.06, 1.33, 1.65, 2.01, 2.39], f: [0.75, 1, 1.28, 1.62, 1.97], body: true },
    dominadas: { m: [0.98, 1.18, 1.41, 1.68, 1.94], f: [0.73, 0.93, 1.15, 1.38, 1.63], body: true },
    jalon: { m: [0.5, 0.75, 1, 1.5, 1.75], f: [0.35, 0.5, 0.75, 0.95, 1.25] },
    remoBarra: { m: [0.5, 0.75, 1, 1.5, 1.75], f: [0.3, 0.45, 0.7, 0.95, 1.25] },
    remoPolea: { m: [0.5, 0.75, 1, 1.5, 1.75], f: [0.35, 0.5, 0.75, 1, 1.3] },
    militar: { m: [0.35, 0.55, 0.8, 1.05, 1.35], f: [0.2, 0.35, 0.5, 0.7, 0.95] },
    militarMancuernas: { m: [0.15, 0.25, 0.4, 0.55, 0.7], f: [0.1, 0.15, 0.25, 0.35, 0.45] },
    lateral: { m: [0.05, 0.1, 0.2, 0.3, 0.45], f: [0.05, 0.1, 0.15, 0.2, 0.3] },
    lateralPolea: { m: [0.05, 0.1, 0.2, 0.35, 0.5], f: [0.05, 0.1, 0.15, 0.25, 0.4] },
    lateralMaquina: { m: [0.3, 0.5, 0.75, 1.1, 1.45], f: [0.15, 0.25, 0.4, 0.6, 0.85] },
    facePull: { m: [0.2, 0.35, 0.6, 0.9, 1.25], f: [0.15, 0.3, 0.5, 0.75, 1.05] },
    pajaros: { m: [0.05, 0.1, 0.2, 0.35, 0.55], f: [0.05, 0.1, 0.15, 0.25, 0.35] },
    pajarosMaquina: { m: [0.25, 0.5, 0.75, 1.25, 1.5], f: [0.15, 0.3, 0.45, 0.65, 0.9] },
    curlBarra: { m: [0.25, 0.4, 0.6, 0.8, 1.05], f: [0.1, 0.25, 0.4, 0.55, 0.75] },
    curlZ: { m: [0.3, 0.4, 0.6, 0.8, 1], f: [0.2, 0.3, 0.4, 0.55, 0.75] },
    curlPredicador: { m: [0.25, 0.4, 0.55, 0.8, 1.05], f: [0.15, 0.25, 0.4, 0.55, 0.75] },
    curlMartillo: { m: [0.1, 0.2, 0.3, 0.4, 0.55], f: [0.1, 0.15, 0.2, 0.25, 0.35] },
    curlInclinado: { m: [0.1, 0.15, 0.25, 0.35, 0.45], f: [0.1, 0.1, 0.2, 0.25, 0.3] },
    curlPolea: { m: [0.25, 0.4, 0.65, 0.95, 1.3], f: [0.1, 0.25, 0.4, 0.6, 0.85] },
    tricepsPolea: { m: [0.25, 0.45, 0.7, 1.05, 1.4], f: [0.15, 0.25, 0.45, 0.7, 0.95] },
    pressFrances: { m: [0.2, 0.35, 0.55, 0.75, 1], f: [0.1, 0.2, 0.3, 0.5, 0.65] },
    sentadilla: { m: [0.75, 1.25, 1.75, 2.25, 2.75], f: [0.5, 0.75, 1.25, 1.75, 2.25] },
    hack: { m: [0.75, 1.25, 2, 2.75, 3.75], f: [0.5, 0.75, 1.5, 2.25, 3] },
    prensa: { m: [1.25, 2, 2.75, 4, 5.25], f: [0.75, 1.5, 2.25, 3.25, 4.5] },
    extension: { m: [0.5, 1, 1.25, 1.75, 2.5], f: [0.25, 0.5, 1, 1.25, 1.75] },
    bulgara: { m: [0.25, 0.5, 0.75, 1.25, 2], f: [0.15, 0.35, 0.6, 0.9, 1.3] },
    rumano: { m: [0.75, 1, 1.5, 2, 2.75], f: [0.5, 0.75, 1, 1.5, 2] },
    pesoMuerto: { m: [1, 1.5, 2, 2.5, 3.25], f: [0.75, 1, 1.5, 2, 2.5] },
    femoralTumbado: { m: [0.25, 0.5, 0.75, 1.25, 1.5], f: [0.25, 0.4, 0.6, 0.85, 1.1] },
    femoralSentado: { m: [0.5, 0.75, 1, 1.5, 2], f: [0.3, 0.5, 0.75, 1.05, 1.4] },
    hipThrust: { m: [0.5, 1.25, 1.75, 2.75, 3.75], f: [0.5, 1, 1.75, 2.5, 3.25] },
    gemeloSentado: { m: [0.25, 0.75, 1.25, 1.75, 2.5], f: [0.25, 0.5, 1, 1.75, 2.25] },
    gemeloMaquina: { m: [0.5, 1, 1.75, 2.75, 3.75], f: [0.25, 0.75, 1.25, 2.25, 3] },
    crunchPolea: { m: [0.25, 0.5, 0.75, 1.25, 1.75], f: [0.25, 0.5, 0.75, 1.25, 1.5] },
    curlMuneca: { m: [0.1, 0.25, 0.55, 0.95, 1.45], f: [0, 0.15, 0.35, 0.7, 1.15] },
    curlInverso: { m: [0.15, 0.3, 0.5, 0.75, 1], f: [0.1, 0.2, 0.35, 0.5, 0.65] },
    encogimientosMancuernas: { m: [0.2, 0.35, 0.55, 0.8, 1.1], f: [0.1, 0.2, 0.4, 0.6, 0.85] },
    encogimientosBarra: { m: [0.5, 1, 1.5, 2.25, 3], f: [0.25, 0.5, 1, 1.5, 2.25] },
    aductores: { m: [0.5, 0.75, 1.25, 2, 2.5], f: [0.25, 0.75, 1, 1.5, 2] },
  };

  /* Del nombre escrito al baremo: gana la primera que encaja. Un `null` es a propósito:
     no hay baremo comparable y es mejor no puntuar que puntuar mal. */
  const NAMES = [
    [/asistid|goma|banda|a una (mano|pierna)|unilateral|nordico|de pie.*femoral|femoral de pie|bayesian|cosaca|zancada lateral|meadows/, null],
    [/curl.*muneca|muneca.*curl/, 'curlMuneca'],
    [/inverso.*polea|predicador.*mancuerna|frances.*mancuerna|triceps.*maquina|gemelo.*mancuerna/, null],
    [/curl inverso|curl.*prono/, 'curlInverso'],
    [/(femoral|isquio).*sentad/, 'femoralSentado'],
    [/femoral/, 'femoralTumbado'],
    [/curl.*(predicador|scott)/, 'curlPredicador'],
    [/martillo.*polea|polea.*martillo|curl.*spider|curl arana/, null],
    [/martillo/, 'curlMartillo'],
    [/curl.*inclinad/, 'curlInclinado'],
    [/curl.*(polea|cable)/, 'curlPolea'],
    [/curl.*(ez|barra z|barra w)/, 'curlZ'],
    [/curl.*barra/, 'curlBarra'],
    [/pullover|pull over/, null],
    [/face ?pull/, 'facePull'],
    [/(pajaro|posterior|inverso).*(maquina|peck|contractora)|(peck|contractora).*invers/, 'pajarosMaquina'],
    [/pajaro.*(polea|cable)/, null],
    [/pajaro/, 'pajaros'],
    [/lateral.*(polea|cable)/, 'lateralPolea'],
    [/lateral.*maquina/, 'lateralMaquina'],
    [/elevacion.*lateral/, 'lateral'],
    [/frontal|landmine|arnold|kelso/, null],
    [/remo.*(menton|mancuerna|invertido|serrucho|posterior|abierto)/, null],
    [/remo.*(polea|apoyo|maquina|gironda|sentad)/, 'remoPolea'],
    [/remo/, 'remoBarra'],
    [/jalon/, 'jalon'],
    [/dominada|chin ?up|pull ?up/, 'dominadas'],
    [/fondos.*(banco|maquina)/, null],
    [/fondos/, 'fondos'],
    [/press frances|rompecraneos|extension.*tumbad/, 'pressFrances'],
    [/patada/, null],
    [/triceps.*mancuerna|mancuerna.*(cabeza|triceps)/, null],
    [/triceps|cabeza.*(polea|cable)/, 'tricepsPolea'],
    [/press.*cerrado/, 'bancaCerrada'],
    [/press.*(militar|hombro).*mancuerna/, 'militarMancuernas'],
    [/press.*(militar|hombro)/, 'militar'],
    [/declinad|suelo|pallof/, null],
    [/press.*(plano|banca).*barra/, 'banca'],
    [/press.*mancuerna/, 'pressMancuernas'],
    [/press.*(maquina|convergente|hammer)/, 'pressMaquina'],
    [/press.*(banca|plano|inclinad)/, 'banca'],
    [/cruce|apertura.*(polea|cable)/, 'cruces'],
    [/gemelo.*prensa|donkey|burro/, null],
    [/gemelo.*sentad|soleo/, 'gemeloSentado'],
    [/gemelo/, 'gemeloMaquina'],
    [/prensa/, 'prensa'],
    [/hack/, 'hack'],
    [/bulgara|zancada/, 'bulgara'],
    [/sumo|goblet|sissy|sentadilla.*(mancuerna|cinturon|belt|pendulo|maquina|frontal|multipower)/, null],
    [/sentadilla/, 'sentadilla'],
    [/extension.*(cuadriceps|rodilla|pierna)/, 'extension'],
    [/rumano.*mancuerna/, null],
    [/rumano|piernas rigidas/, 'rumano'],
    [/peso muerto/, 'pesoMuerto'],
    [/hip ?thrust|empuje de cadera/, 'hipThrust'],
    [/crunch.*(polea|cable)/, 'crunchPolea'],
    [/encogimiento.*mancuerna/, 'encogimientosMancuernas'],
    [/encogimiento.*(barra|multipower)/, 'encogimientosBarra'],
    [/(aductor|aduccion).*maquina/, 'aductores'],
  ];

  const plain = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').replace(/elevaciones/g, 'elevacion').replace(/extensiones/g, 'extension').trim();

  const liftCache = new Map();
  function findLift(name) {
    const text = plain(name);
    if (!liftCache.has(text)) {
      if (liftCache.size > 2000) liftCache.clear();
      liftCache.set(text, NAMES.find(([re]) => re.test(text))?.[1] || null);
    }
    return liftCache.get(text);
  }

  /* Nivel 0-4 de un levantamiento, cuánto falta para el siguiente (0-1) y el 1RM que pide. */
  function rateLift(lift, e1rm, bodyWeight, sex) {
    const table = LIFTS[lift]?.[sex];
    if (!table || !(bodyWeight > 0) || !(e1rm > 0)) return null;
    const ratio = e1rm / bodyWeight;
    const steps = table.slice(1); // por debajo de Novato, todo es Principiante
    const level = steps.filter((s) => ratio >= s).length;
    const from = level === 0 ? 0 : steps[level - 1];
    const next = steps[level];
    return {
      level,
      score: next === undefined ? 4 : level + (ratio - from) / (next - from),
      nextKg: next === undefined ? null : next * bodyWeight,
    };
  }

  /* Fuerza de cada músculo: la de su mejor levantamiento con baremo de los últimos meses. */
  function muscleStrength(sessions, { bodyWeight, sex, sinceISO = '' }, { getSeries, lowReps }) {
    const best = {};
    if (!(bodyWeight > 0) || !['m', 'f'].includes(sex)) return best;
    for (const session of sessions || []) {
      if (session.date < sinceISO) continue;
      for (const ex of session.exercises || []) {
        const lift = findLift(ex.name);
        if (!lift) continue;
        const own = LIFTS[lift].body ? bodyWeight : 0;
        for (const set of getSeries(ex)) {
          const reps = Math.min(MAX_REPS, lowReps(set.reps) || 0);
          const load = own + (Number(set.kg) || 0);
          if (!set.done || reps < 1 || load <= 0) continue;
          const e1rm = reps === 1 ? load : load * (1 + reps / 30);
          const rated = rateLift(lift, e1rm, bodyWeight, sex);
          if (rated && (!best[ex.muscle] || rated.score > best[ex.muscle].score)) {
            best[ex.muscle] = {
              ...rated, name: ex.name, date: session.date, kg: set.kg, reps: lowReps(set.reps), body: own > 0,
              e1rm: e1rm - own, nextKg: rated.nextKg === null ? null : rated.nextKg - own,
            };
          }
        }
      }
    }
    return best;
  }

  /* Volumen frente al objetivo: 0 nada, 1 por debajo, 2 en objetivo, 3 por encima. */
  function volumeState(sets, target) {
    if (!sets) return 0;
    if (sets < target.min) return 1;
    return sets > target.max ? 3 : 2;
  }

  // ---------------------------------------------------------------------------
  // Figura: medio cuerpo dibujado a mano (x >= 100); el otro medio es su reflejo.
  // ---------------------------------------------------------------------------
  const BASE = 'M100 6C112 6 118 16 117 29C116 41 111 47 110 50L111 60C120 66 133 67 142 71C153 76 157 89 157 103C162 118 165 132 166 146C172 164 175 182 175 200C179 207 181 218 178 229C176 236 171 239 168 236C166 232 167 224 165 218L162 202C155 184 150 166 148 148C144 138 142 130 140 122C140 138 136 152 133 166C132 178 136 186 139 198C146 222 146 252 140 280C138 294 139 302 138 312C144 330 143 350 137 370C133 386 132 396 133 404C137 410 142 414 142 419L117 419C117 410 119 404 118 396C114 376 112 356 114 338C116 326 115 316 114 306C110 282 106 252 102 218L100 214Z';
  const FRONT = [
    ['trapecio', 'M110.500 54L112 62C119 67 126 68.500 134 70.500C126 72.500 117 73 109 73L107 60Z'],
    ['deltoide_ant', 'M135.500 73C142 74 146 79 146.500 86C146.500 95 143.500 102 140 107C140.500 97 139.500 85 131 77Z'],
    ['deltoide_lat', 'M147 76C153.500 81 156 91 155.500 103C153.500 109 149 110.500 145 108C148.500 98 149.500 87 147 76Z'],
    ['pecho', 'M101.500 79C110 75 122 75 130 79.500C137 85 139.500 95 137 104C132 113 121 118 111 115.500C106 114 102.500 111 101.500 108Z'],
    ['biceps', 'M142.500 109C146.500 113 151 113.500 155.500 110.500C159.500 121 161 131 160 141C156 147 151.500 147 149 142C145 131 142.500 120 142.500 109Z'],
    ['antebrazos', 'M150 149C154 151.500 159 150 163 145C169 161 172 180 171.500 197C169 200 165.500 200.500 163.500 199C157 182 152 166 150 149Z'],
    ['abdomen', 'M101.500 119C106 120 110 120 113.500 119.500L114 130C110 132 105 132 101.500 131.500Z'],
    ['abdomen', 'M101.500 135C105.500 135.500 110 135.500 114.500 134L115 147C110.500 148.500 105.500 148.500 101.500 148Z'],
    ['abdomen', 'M101.500 151.500C105.500 152 110.500 152 115 150.500L115 165C110.500 166.500 105.500 166.500 101.500 166Z'],
    ['abdomen', 'M101.500 169.500C106 170 110.500 170 114.500 168.500C113.500 182 109 196 101.500 205Z'],
    ['abdomen', 'M117.500 119C125 117.500 132 113.500 137 109C138 126 134 146 130 164C130 173 131.500 180 133 187C127 186 121 180 118.500 172C119.500 154 119 136 117.500 119Z'],
    ['aductores', 'M103 213C109 216 114 224 117 234C117 248 116 260 115 270C109 254 105 234 103 213Z'],
    ['cuadriceps', 'M118 190C126 192 133 194 137 199C143 220 143.500 246 139 270C137.500 280 135.500 289 133 295C130 262 127 222 118 190Z'],
    ['cuadriceps', 'M112 206C116 204 119 206 121 211C126 232 129 262 129 290C127 294 123 294 121 291C119 280 119.500 256 119.500 236C118.500 226 115 215 112 206Z'],
    ['cuadriceps', 'M117 270C119 282 120.500 291 122.500 298C121 306 117.500 306 116 301C114.500 291 115 280 117 270Z'],
    ['gemelo', 'M136 316C141.500 332 140.500 350 135 367C131.500 352 131.500 332 136 316Z'],
    ['gemelo', 'M116.500 322C120 336 121 352 119 368C115.500 354 114.500 337 116.500 322Z'],
  ];
  const BACK = [
    ['trapecio', 'M101 46L109 50L111 61C119 67 128 69 137 71C128 78 119 86 115 98C111 114 106 128 101 138Z'],
    ['deltoide_post', 'M139.500 72C145 73 149 77 151 83C149 92 143 98 134 99C130 96 126 92 123 88C128 82 134 77 139.500 72Z'],
    ['deltoide_lat', 'M151 78C156 84 157.500 94 156 104C153 108 148.500 108 145.500 105C149 99 152 90 151 78Z'],
    ['espalda', 'M120.500 92C126 98 132 102 139 103C140.500 118 138 134 133 150C130 158 125 164 118 168C112 160 108.500 150 106.500 140C111.500 126 114.500 108 120.500 92Z'],
    ['espalda', 'M101.500 146C104.500 144 106 148 108 153C111 163 114 170 117.500 175C113 182 107 186 101.500 188Z'],
    ['triceps', 'M142.500 107C147 111.500 152 112 156 108.500C160.500 120 162 132 161 143C157 148 152 147.500 149 142.500C145 131 142.500 119 142.500 107Z'],
    ['antebrazos', 'M150 149C154 151.500 159 150 163 145C169 161 172 180 171.500 197C169 200 165.500 200.500 163.500 199C157 182 152 166 150 149Z'],
    ['isquios', 'M101.500 192C110 188 119 182 126 180C134 186 139 197 140 209C137 220 127 226 116 224C109 223 104 220 101.500 216Z'],
    ['isquios', 'M125 229C132 228 138 224 141.500 217C144 238 142.500 262 138 284C137 291 135 297 132 300C128 280 127 252 125 229Z'],
    ['isquios', 'M108 226C112 228.500 117 229.500 122 229C125 252 126 278 127 300C124 303 120 302 118 298C114 276 110 250 108 226Z'],
    ['gemelo', 'M128.500 312C134 311 138 313 139 318C143 334 141 350 135 363C131 361 129 356 128.500 350Z'],
    ['gemelo', 'M116 313C119 310 123 310 126 312L126 352C125 360 122 366 119.500 368C115 352 113.500 332 116 313Z'],
  ];

  function figureSvg(muscles, label) {
    const half = `<path class="body-base" d="${BASE}"/>${muscles.map(([id, d]) => `<path class="body-muscle" data-muscle="${id}" d="${d}"/>`).join('')}`;
    return `<svg class="body-figure" viewBox="18 0 164 426" role="img" aria-label="${label}"><g>${half}</g><g transform="matrix(-1 0 0 1 200 0)">${half}</g></svg>`;
  }

  const bodyHtml = () => figureSvg(FRONT, 'Cuerpo de frente') + figureSvg(BACK, 'Cuerpo de espaldas');

  const api = { LEVELS, RECENT_DAYS, LIFTS, findLift, rateLift, muscleStrength, volumeState, bodyHtml, FRONT, BACK };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.FORJA_MUSCULOS = api;
})();
