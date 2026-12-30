(() => {
  'use strict';

  const {
    MAX_SERIES, toNumber, toReps, lowReps, normalizeSeries, fromSummary, getSeries, countDone, updateSummary, estimate1RM, bestSet, suggestSet,
  } = window.FORJA_SERIES;
  const MUSCULOS = window.FORJA_MUSCULOS;
  const PROGRESO = window.FORJA_PROGRESO;
  const { LIBRARY: EXERCISE_LIBRARY, searchExercises } = window.FORJA_EJERCICIOS;

  const STORAGE_KEY = 'libreta_meseta_v1';
  const BACKUPS_KEY = 'forja_backups_v1';
  const MAX_BACKUPS = 5;
  const CORRUPT_KEY = 'forja_corrupt_v1';
  // Ayudas de este dispositivo: no forman parte de la libreta ni se sincronizan.
  const SETS_DONE_KEY = 'forja_series_v1'; // marcas de la v21; solo se leen para convertir borradores
  const SERIES_BACKUP_KEY = 'forja_copia_series';
  const TIMER_KEY = 'forja_timer_v1';
  const SYNC_META_KEY = 'forja_sync_meta';
  const ACTIVE_SESSION_MS = 3 * 60 * 60 * 1000;
  const MAX_SPLITS = 8;
  const SHEETJS_URL = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';

  const DEFAULT_MUSCLES = [
    { id: 'espalda', name: 'Espalda', min: 12, max: 16, priority: true, split: 'A' },
    { id: 'biceps', name: 'Bíceps', min: 10, max: 14, priority: true, split: 'B' },
    { id: 'pecho', name: 'Pecho', min: 8, max: 12, priority: false, split: 'A' },
    { id: 'deltoide_lat', name: 'Deltoide lateral', min: 8, max: 12, priority: false, split: 'A' },
    { id: 'deltoide_post', name: 'Deltoide posterior', min: 3, max: 6, priority: false, split: 'A' },
    { id: 'deltoide_ant', name: 'Deltoide anterior', min: 0, max: 4, priority: false, split: 'A' },
    { id: 'triceps', name: 'Tríceps', min: 6, max: 8, priority: false, split: 'B' },
    { id: 'cuadriceps', name: 'Cuádriceps', min: 8, max: 10, priority: false, split: 'B' },
    { id: 'isquios', name: 'Isquios / Glúteo', min: 6, max: 8, priority: false, split: 'B' },
    { id: 'gemelo', name: 'Gemelo', min: 4, max: 6, priority: false, split: 'B' },
    { id: 'abdomen', name: 'Abdomen', min: 6, max: 10, priority: false, split: 'B' },
    { id: 'antebrazos', name: 'Antebrazos', min: 2, max: 6, priority: false, split: 'B' },
    { id: 'trapecio', name: 'Trapecio', min: 4, max: 8, priority: false, split: 'A' },
    { id: 'aductores', name: 'Aductores', min: 4, max: 6, priority: false, split: 'B' },
  ];

  const OPTIONAL_MUSCLE_IDS = new Set(['abdomen', 'antebrazos', 'trapecio', 'aductores']);
  const BASE_MUSCLES = DEFAULT_MUSCLES.filter((m) => !OPTIONAL_MUSCLE_IDS.has(m.id));
  const OPTIONAL_MUSCLES = DEFAULT_MUSCLES.filter((m) => OPTIONAL_MUSCLE_IDS.has(m.id));
  const VALID_MUSCLE_IDS = new Set(DEFAULT_MUSCLES.map((m) => m.id));

  const MUSCLE_COLORS = {
    espalda: '#C65A3A',
    biceps: '#E3BC80',
    pecho: '#6F93AD',
    deltoide_lat: '#8FB07A',
    deltoide_post: '#9A86B8',
    deltoide_ant: '#8C949C',
    triceps: '#B98A3E',
    cuadriceps: '#4F9C86',
    isquios: '#3E7C8C',
    gemelo: '#B57C92',
    abdomen: '#D98C73',
    antebrazos: '#8A6A48',
    trapecio: '#5C78B0',
    aductores: '#A3A858',
  };

  const SPLIT_META = {
    A: { label: 'Día A', subtitle: 'Pecho · Espalda · Hombro' },
    B: { label: 'Día B', subtitle: 'Bíceps · Tríceps · Pierna' },
    C: { label: 'Extra', subtitle: 'Sesión libre' },
  };

  const TEMPLATES = {
    A: [
      { name: 'Jalón al pecho', muscle: 'espalda', sets: 3, weight: '', reps: '8', rir: '1', superset: false, notes: 'Prioridad · control en excéntrica' },
      { name: 'Remo con apoyo de pecho', muscle: 'espalda', sets: 3, weight: '', reps: '8', rir: '1', superset: false, notes: 'Prioridad · pausa breve arriba' },
      { name: 'Pull-over en polea', muscle: 'espalda', sets: 2, weight: '', reps: '10', rir: '1', superset: false, notes: 'Estiramiento dorsal completo' },
      { name: 'Press inclinado mancuernas', muscle: 'pecho', sets: 3, weight: '', reps: '6', rir: '1', superset: false, notes: '' },
      { name: 'Press plano barra/máquina', muscle: 'pecho', sets: 2, weight: '', reps: '8', rir: '1', superset: false, notes: '' },
      { name: 'Elevaciones laterales polea', muscle: 'deltoide_lat', sets: 4, weight: '', reps: '10', rir: '1', superset: false, notes: '' },
      { name: 'Pájaros / Face pull', muscle: 'deltoide_post', sets: 2, weight: '', reps: '12', rir: '1', superset: false, notes: '' },
    ],
    B: [
      { name: 'Curl en banco inclinado', muscle: 'biceps', sets: 3, weight: '', reps: '8', rir: '1', superset: true, notes: 'Biserie · empezar por bíceps' },
      { name: 'Extensión tríceps polea', muscle: 'triceps', sets: 3, weight: '', reps: '8', rir: '1', superset: true, notes: 'Biserie · 20-30 s descanso' },
      { name: 'Curl barra/predicador supino', muscle: 'biceps', sets: 2, weight: '', reps: '8', rir: '1', superset: false, notes: 'Prioridad' },
      { name: 'Prensa o Sentadilla', muscle: 'cuadriceps', sets: 3, weight: '', reps: '8', rir: '2', superset: false, notes: '2-3 min de descanso' },
      { name: 'Extensiones de cuádriceps', muscle: 'cuadriceps', sets: 2, weight: '', reps: '10', rir: '1', superset: false, notes: '' },
      { name: 'Peso muerto rumano o Curl femoral', muscle: 'isquios', sets: 3, weight: '', reps: '8', rir: '1', superset: false, notes: '' },
      { name: 'Elevación de gemelos', muscle: 'gemelo', sets: 3, weight: '', reps: '10', rir: '1', superset: false, notes: 'Pausa abajo en estiramiento' },
    ],
    C: [],
  };

  const RIR_OPTIONS = ['0', '1', '2', '3', 'F'];
  const RECOVERY_OPTIONS = ['bien', 'justo', 'tocado'];
  const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const MONTH_LONG = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ];
  const WEEKDAY_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const WEEKDAY_LETTER_BY_JS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

  const PALETTES = ['hierro', 'bronce', 'titanio', 'oro', 'tiza'];
  const PALETTE_ACCENTS = {
    hierro: ['#E63B2E', '#E0A838', '#FF8C42', '#F2EFE9'],
    bronce: ['#E06D2B', '#E8B84B', '#FFB347', '#F5E6CC'],
    titanio: ['#22B8CF', '#74E3F7', '#63E6BE', '#E3FAFC'],
    oro: ['#F5C542', '#FF6B2B', '#FFD966', '#FFF8E1'],
    tiza: ['#C03221', '#D97706', '#E0A838', '#141416'],
  };

  const LEGENDS = [
    {
      monogram: 'AS',
      name: 'Arnold Schwarzenegger',
      era: 'Era Dorada',
      style: 'Alto volumen & Split Arnold',
      quote: 'Aplica el volumen con intención y conquista cada serie como si fuera la última.',
    },
    {
      monogram: 'AS',
      name: 'Arnold Schwarzenegger',
      era: 'Era Dorada',
      style: 'Mente & Hierro',
      quote: 'Las últimas tres o cuatro repeticiones son las que hacen crecer el músculo.',
    },
    {
      monogram: 'DY',
      name: 'Dorian Yates',
      era: '90s',
      style: 'Alta intensidad / Blood & Guts',
      quote: 'Una serie de verdad pesa más que diez hechas con miedo.',
    },
    {
      monogram: 'DY',
      name: 'Dorian Yates',
      era: '90s',
      style: 'Intensidad absoluta',
      quote: 'Entra, rompe el hierro con foco brutal y sal a recuperarte.',
    },
    {
      monogram: 'MM',
      name: 'Mike Mentzer',
      era: '70s–80s',
      style: 'Heavy Duty',
      quote: 'Gestiona la fatiga: estimula al máximo y deja que el músculo crezca.',
    },
    {
      monogram: 'TP',
      name: 'Tom Platz',
      era: 'Era Dorada',
      style: 'Pierna & Esfuerzo máximo',
      quote: 'Cuando tu cabeza dice basta, es ahí donde empieza el hierro de verdad.',
    },
    {
      monogram: 'RC',
      name: 'Ronnie Coleman',
      era: '2000s',
      style: 'Potencia & Sobrecarga',
      quote: 'Lightweight, baby! Progresa kilo a kilo y repetición a repetición.',
    },
    {
      monogram: 'RC',
      name: 'Ronnie Coleman',
      era: '2000s',
      style: 'Mentalidad de campeón',
      quote: 'Todos quieren estar grandes, pero pocos quieren levantar peso pesado.',
    },
    {
      monogram: 'FZ',
      name: 'Frank Zane',
      era: 'Era Dorada',
      style: 'Estética & Técnica',
      quote: 'Control, simetría y técnica impecable antes que ego.',
    },
    {
      monogram: 'LH',
      name: 'Lee Haney',
      era: '80s–90s',
      style: 'Estimular, no aniquilar',
      quote: 'Estimula el músculo con inteligencia; la recuperación manda.',
    },
    {
      monogram: 'FC',
      name: 'Franco Columbu',
      era: 'Era Dorada',
      style: 'Fuerza bruta & Estética',
      quote: 'La base de la estética se forja moviendo hierro pesado con técnica limpia.',
    },
    {
      monogram: 'JC',
      name: 'Jay Cutler',
      era: '2000s',
      style: 'Volumen & Constancia',
      quote: 'No falles al plan: la disciplina semanal aplasta cualquier excusa.',
    },
    {
      monogram: 'CB',
      name: 'Chris Bumstead',
      era: 'Era Actual',
      style: 'Classic Physique',
      quote: 'Obsesión por el detalle, control en la excéntrica y sobrecarga constante.',
    },
    {
      monogram: 'TT',
      name: 'The Tren Twins',
      era: 'Era Actual',
      style: 'Raw Iron & Full Intensity',
      quote: 'Step into the temple, load the bar heavy, and earn every single rep.',
    },
    {
      monogram: 'SS',
      name: 'Sam Sulek',
      era: 'Era Actual',
      style: 'Old-School Effort',
      quote: 'Keep it simple: lift hard, control the eccentric, eat, sleep, repeat.',
    },
    {
      monogram: 'SO',
      name: 'Sergio Oliva',
      era: 'Era Dorada',
      style: 'El Mito · Masa Brutal',
      quote: 'Hierro frío, músculo denso y testosterona alta: la barra nunca miente.',
    },
    {
      monogram: 'BW',
      name: 'Branch Warren',
      era: '2000s–2010s',
      style: 'Cadenas & Hierro Salvaje',
      quote: 'Aquí no se viene a negociar con el peso: se viene a doblar el acero.',
    },
    {
      monogram: 'MR',
      name: 'Markus Rühl',
      era: '2000s',
      style: 'Tamaño Monstruoso & Cargas Pesadas',
      quote: 'Mueve kilos reales con rabia controlada y construye músculo de verdad.',
    },
    {
      monogram: 'KL',
      name: 'Kevin Levrone',
      era: '90s',
      style: 'Potencia & Densidad 3D',
      quote: 'Cuando las placas suenan, habla la fuerza: cero excusas, puro músculo.',
    },
    {
      monogram: 'RP',
      name: 'Rich Piana',
      era: 'Era Hardcore',
      style: 'Whatever It Takes',
      quote: 'Whatever it takes: más hierro, más hambre y guerra total en cada serie.',
    },
  ];

  const FORGE_RANKS = [
    { badge: 'I', title: 'Novato de Hierro', min: 0, max: 14, nextMin: 15 },
    { badge: 'II', title: 'Aspirante del Acero', min: 15, max: 34, nextMin: 35 },
    { badge: 'III', title: 'Guerrero del Hierro', min: 35, max: 59, nextMin: 60 },
    { badge: 'IV', title: 'Bestia Olímpica', min: 60, max: 84, nextMin: 85 },
    { badge: 'V', title: 'Leyenda del Hierro', min: 85, max: Infinity, nextMin: null },
  ];

  const PLATE_SPECS = [
    { weight: 25, cls: 'p-25', label: '25' },
    { weight: 20, cls: 'p-20', label: '20' },
    { weight: 15, cls: 'p-15', label: '15' },
    { weight: 10, cls: 'p-10', label: '10' },
    { weight: 5, cls: 'p-5', label: '5' },
    { weight: 2.5, cls: 'p-25d', label: '2,5' },
    { weight: 1.25, cls: 'p-125', label: '1,25' },
  ];

  const REGIONAL_CHECKS = [
    {
      muscle: 'espalda',
      title: 'Espalda',
      points: [
        { key: 'vertical', label: 'Vertical', re: /jal[oó]n|dominad|pull[\s-]?over|pulldown/i },
        { key: 'horizontal', label: 'Horizontal', re: /\bremo\b|\brow\b|seal/i },
      ],
    },
    {
      muscle: 'pecho',
      title: 'Pecho',
      points: [
        { key: 'plano', label: 'Plano', re: /plano|banca|bench|cruce|apertura|pec[\s-]?deck|peck[\s-]?deck|fondo|fly/i },
        { key: 'inclinado', label: 'Inclinado', re: /inclinad|incline|superior/i },
      ],
    },
    {
      muscle: 'biceps',
      title: 'Bíceps',
      points: [
        { key: 'elongacion', label: 'Elongación', re: /inclinad|bayesian|detr[aá]s|tras\s*cuerpo|estiramiento/i },
        { key: 'supino', label: 'Supino', re: /supin|predicador|scott|barra|\bez\b|concentrad|mancuerna/i, excludeRe: /martillo|neutro|inverso/i },
      ],
    },
    {
      muscle: 'isquios',
      title: 'Isquios',
      points: [
        { key: 'bisagra', label: 'Bisagra', re: /rumano|\brdl\b|peso\s*muerto|deadlift|buenos\s*d[ií]as|good\s*morning|hip\s*thrust|hiperext/i },
        { key: 'flexion', label: 'Flexión', re: /curl\s*femoral|femoral\s*(tumbad|sentad)|leg\s*curl|nordic|flexi[oó]n/i },
      ],
    },
  ];

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function clampInt(val, min, max, fallback = min) {
    const n = parseInt(val, 10);
    if (Number.isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function roundHalf(val) {
    return Math.round(val * 2) / 2;
  }

  function fmtKg(val) {
    if (!Number.isFinite(val)) return '0';
    return String(Math.round(val * 100) / 100).replace('.', ',');
  }

  // Pesos guardados como texto («62.5/72.5»): coma decimal al enseñarlos
  // En el resumen, 0 es una serie sin repeticiones apuntadas.
  function repsText(value) {
    return escapeHtml(String(value ?? '').replace(/\b0\b/g, '—') || '—');
  }

  function pesoText(value) {
    return escapeHtml(String(value ?? '').replace(/(\d)\.(\d)/g, '$1,$2'));
  }

  function getTodayLocalISO() {
    return toLocalISO(new Date());
  }

  function toLocalISO(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function parseLocalISO(iso) {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      return new Date();
    }
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function addDays(date, days) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  }

  function getMondayOfWeek(date) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const dow = d.getDay();
    const diff = dow === 0 ? -6 : 1 - dow;
    return addDays(d, diff);
  }

  function formatShortDate(iso) {
    const d = parseLocalISO(iso);
    return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
  }

  function formatLongDate(iso) {
    const d = parseLocalISO(iso);
    const wd = WEEKDAY_LONG[d.getDay()];
    return `${wd.charAt(0).toUpperCase() + wd.slice(1)} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
  }

  function formatDateTimeShort(isoStr) {
    try {
      const d = new Date(isoStr);
      if (Number.isNaN(d.getTime())) return '';
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]} · ${hh}:${mm}`;
    } catch {
      return '';
    }
  }

  function formatDateRange(startDate, endDate) {
    const mDay = startDate.getDate();
    const sDay = endDate.getDate();
    const mMonth = MONTH_SHORT[startDate.getMonth()];
    const sMonth = MONTH_SHORT[endDate.getMonth()];
    if (startDate.getMonth() === endDate.getMonth() && startDate.getFullYear() === endDate.getFullYear()) {
      return `${mDay} – ${sDay} ${sMonth} ${endDate.getFullYear()}`;
    }
    if (startDate.getFullYear() === endDate.getFullYear()) {
      return `${mDay} ${mMonth} – ${sDay} ${sMonth} ${endDate.getFullYear()}`;
    }
    return `${mDay} ${mMonth} ${startDate.getFullYear()} – ${sDay} ${sMonth} ${endDate.getFullYear()}`;
  }

  const normalizedNames = new Map();
  function normalizeExerciseName(name) {
    const text = String(name || '');
    let norm = normalizedNames.get(text);
    if (norm === undefined) {
      if (normalizedNames.size > 2000) normalizedNames.clear();
      norm = plainText(text);
      normalizedNames.set(text, norm);
    }
    return norm;
  }

  function plainText(text) {
    return text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseRepBounds(repsStr) {
    const str = String(repsStr || '').trim();
    if (!str) return null;
    const matches = str.match(/\d+(?:[.,]\d+)?/g);
    if (!matches || matches.length === 0) return null;
    const nums = matches.map((s) => parseFloat(s.replace(',', '.'))).filter((n) => Number.isFinite(n) && n > 0);
    if (nums.length === 0) return null;
    return { min: Math.min(...nums), max: Math.max(...nums) };
  }

  function isCompoundExercise(ex) {
    const name = String(ex?.name || '');
    return /sentadilla|prensa|peso\s*muerto|\brdl\b|press|jal[oó]n|dominad|remo|fondo|hip\s*thrust|zancad|b[uú]lgar|hack|militar/i.test(name);
  }

  function isValidSplitId(id) {
    return typeof id === 'string' && /^[A-Za-z0-9_-]{1,16}$/.test(id);
  }

  function getMuscleById(id) {
    return DEFAULT_MUSCLES.find((m) => m.id === id) || DEFAULT_MUSCLES[0];
  }

  function matchMuscleIdByInput(raw) {
    const str = String(raw || '').trim();
    if (VALID_MUSCLE_IDS.has(str)) return str;
    const norm = normalizeExerciseName(str);
    const found = DEFAULT_MUSCLES.find(
      (m) => normalizeExerciseName(m.id) === norm || normalizeExerciseName(m.name) === norm
    );
    return found ? found.id : null;
  }

  function getMuscleTarget(id) {
    const def = getMuscleById(id);
    return state.targets[id] || { min: def.min, max: def.max };
  }

  function isPriorityMuscle(muscleId) {
    if (state?.profile && Array.isArray(state.profile.priorityIds)) {
      return state.profile.priorityIds.includes(muscleId);
    }
    return getMuscleById(muscleId).priority;
  }

  function normalizeExercise(ex) {
    const validMuscle = VALID_MUSCLE_IDS.has(ex?.muscle) ? ex.muscle : 'espalda';
    const rirStr = String(ex?.rir ?? '1').trim().toUpperCase();
    const validRir = RIR_OPTIONS.includes(rirStr) ? rirStr : '1';
    const normalized = {
      id: typeof ex?.id === 'string' && ex.id ? ex.id : uid('ex'),
      name: typeof ex?.name === 'string' && ex.name.trim() ? ex.name.trim().slice(0, 80) : 'Ejercicio',
      muscle: validMuscle,
      sets: clampInt(ex?.sets, 0, 20, 3),
      weight: ex?.weight === '' || ex?.weight === null || ex?.weight === undefined ? '' : String(ex.weight).trim().slice(0, 160),
      reps: String(ex?.reps ?? '').trim().slice(0, 160),
      rir: validRir,
      superset: Boolean(ex?.superset),
      notes: typeof ex?.notes === 'string' ? ex.notes.trim().slice(0, 200) : '',
    };
    if (ex?.quickLog) normalized.quickLog = true;
    else if (Array.isArray(ex?.series)) normalized.series = normalizeSeries(ex.series);
    return normalized;
  }

  function normalizeRecovery(val) {
    return RECOVERY_OPTIONS.includes(val) ? val : '';
  }

  function isValidSession(s) {
    return Boolean(
      s &&
      typeof s === 'object' &&
      typeof s.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(s.date) &&
      isValidSplitId(s.split) &&
      Array.isArray(s.exercises)
    );
  }

  function normalizeSession(s) {
    return {
      id: typeof s.id === 'string' && s.id ? s.id : uid('ses'),
      date: s.date,
      split: s.split,
      notes: typeof s.notes === 'string' ? s.notes : '',
      recovery: normalizeRecovery(s.recovery),
      jointPain: Boolean(s.jointPain),
      exercises: s.exercises.map(normalizeExercise),
      updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : new Date().toISOString(),
    };
  }

  function normalizeDraft(v, fallbackKey = '') {
    if (!v || typeof v !== 'object' || !Array.isArray(v.exercises)) return null;
    let date = typeof v.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? v.date : '';
    let split = isValidSplitId(v.split) ? v.split : '';
    if ((!date || !split) && fallbackKey.includes('_')) {
      const idx = fallbackKey.indexOf('_');
      const kDate = fallbackKey.slice(0, idx);
      const kSplit = fallbackKey.slice(idx + 1);
      if (!date && /^\d{4}-\d{2}-\d{2}$/.test(kDate)) date = kDate;
      if (!split && isValidSplitId(kSplit)) split = kSplit;
    }
    return {
      date: date || getTodayLocalISO(),
      split: split || 'A',
      notes: typeof v.notes === 'string' ? v.notes : '',
      recovery: normalizeRecovery(v.recovery),
      jointPain: Boolean(v.jointPain),
      exercises: v.exercises.map(normalizeExercise),
      updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : '',
    };
  }

  function defaultSplits() {
    return ['A', 'B', 'C'].map((id) => ({
      id,
      label: SPLIT_META[id].label,
      subtitle: SPLIT_META[id].subtitle,
      exercises: (TEMPLATES[id] || []).map((ex) => normalizeExercise({ ...ex, id: uid('ex') })),
    }));
  }

  function normalizeSplit(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.id || '').trim();
    if (!isValidSplitId(id)) return null;
    const label = typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 32) : id;
    const subtitle = typeof raw.subtitle === 'string' ? raw.subtitle.trim().slice(0, 64) : '';
    const exercises = Array.isArray(raw.exercises)
      ? raw.exercises.slice(0, 25).map((ex) => normalizeExercise({ ...ex, weight: '', series: undefined }))
      : [];
    return { id, label, subtitle, exercises };
  }

  function normalizeSplitsArray(rawSplits) {
    if (!Array.isArray(rawSplits) || rawSplits.length === 0) return defaultSplits();
    const seen = new Set();
    const result = [];
    for (const s of rawSplits) {
      const norm = normalizeSplit(s);
      if (!norm || seen.has(norm.id)) continue;
      seen.add(norm.id);
      result.push(norm);
      if (result.length >= MAX_SPLITS) break;
    }
    return result.length > 0 ? result : defaultSplits();
  }

  function normalizeProfile(raw) {
    const defaultPriorities = ['espalda', 'biceps'];
    if (!raw || typeof raw !== 'object') {
      return { onboardingDone: false, priorityIds: defaultPriorities, cycleDays: 4, sex: '', bodyWeight: null };
    }
    const priorityIds = Array.isArray(raw.priorityIds)
      ? raw.priorityIds.filter((id, idx, arr) => VALID_MUSCLE_IDS.has(id) && arr.indexOf(id) === idx).slice(0, 3)
      : defaultPriorities;
    return {
      onboardingDone: Boolean(raw.onboardingDone),
      priorityIds,
      cycleDays: clampInt(raw.cycleDays, 2, 7, 4),
      sex: raw.sex === 'm' || raw.sex === 'f' ? raw.sex : '',
      bodyWeight: raw.bodyWeight >= 30 && raw.bodyWeight <= 300 ? Number(raw.bodyWeight) : null,
    };
  }

  function countSessionSets(exercises) {
    return (exercises || []).reduce((acc, ex) => acc + countDone(ex), 0);
  }

  function sessionKey(date, split) {
    return `${date}_${split}`;
  }

  function hasNonEmptyDraft(draft) {
    if (!draft || typeof draft !== 'object') return false;
    const hasEx = Array.isArray(draft.exercises) && draft.exercises.length > 0;
    const hasNotes = typeof draft.notes === 'string' && draft.notes.trim() !== '';
    return hasEx || hasNotes;
  }

  // ---------------------------------------------------------------------------
  // State & Persistence + Backups
  // ---------------------------------------------------------------------------
  function defaultState() {
    const targets = {};
    for (const m of DEFAULT_MUSCLES) {
      targets[m.id] = { min: m.min, max: m.max };
    }
    return {
      version: 1,
      theme: 'dark',
      palette: 'hierro',
      lastDarkPalette: 'hierro',
      soundEnabled: true,
      windowMode: 'rolling',
      logMode: 'exercises',
      profile: {
        onboardingDone: false,
        priorityIds: ['espalda', 'biceps'],
        cycleDays: 4,
      },
      targets,
      splits: defaultSplits(),
      sessions: [],
      drafts: {},
      restDays: {},
      configUpdatedAt: '',
      splitsUpdatedAt: '',
      targetsUpdatedAt: '',
      profileUpdatedAt: '',
      changeLog: window.FORJA_SYNC.normalizeLog(null),
    };
  }

  function normalizeLoadedState(parsed, fallbackPalette = null) {
    const base = defaultState();
    if (!parsed || typeof parsed !== 'object') return base;

    if (PALETTES.includes(parsed.palette)) {
      base.palette = parsed.palette;
    } else if (parsed.theme === 'light') {
      base.palette = 'tiza';
    } else {
      base.palette = fallbackPalette && PALETTES.includes(fallbackPalette) ? fallbackPalette : 'hierro';
    }

    if (PALETTES.includes(parsed.lastDarkPalette) && parsed.lastDarkPalette !== 'tiza') {
      base.lastDarkPalette = parsed.lastDarkPalette;
    } else if (base.palette !== 'tiza') {
      base.lastDarkPalette = base.palette;
    }

    base.theme = base.palette === 'tiza' ? 'light' : 'dark';
    base.soundEnabled = parsed.soundEnabled !== false;
    base.windowMode = parsed.windowMode === 'calendar' ? 'calendar' : 'rolling';
    base.logMode = parsed.logMode === 'quick' ? 'quick' : 'exercises';
    base.profile = normalizeProfile(parsed.profile);
    base.splits = normalizeSplitsArray(parsed.splits);
    for (const key of ['configUpdatedAt', 'splitsUpdatedAt', 'targetsUpdatedAt', 'profileUpdatedAt']) {
      base[key] = typeof parsed[key] === 'string' ? parsed[key] : '';
    }
    base.changeLog = window.FORJA_SYNC.normalizeLog(parsed.changeLog);

    if (parsed.restDays && typeof parsed.restDays === 'object') {
      for (const [iso, val] of Object.entries(parsed.restDays)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && val) {
          base.restDays[iso] = true;
        }
      }
    }

    if (parsed.targets && typeof parsed.targets === 'object') {
      for (const m of DEFAULT_MUSCLES) {
        const t = parsed.targets[m.id];
        if (t && typeof t === 'object') {
          const min = clampInt(t.min, 0, 40, m.min);
          const max = clampInt(t.max, min, 50, Math.max(min, m.max));
          base.targets[m.id] = { min, max };
        }
      }
    }

    if (Array.isArray(parsed.sessions)) {
      base.sessions = parsed.sessions.filter(isValidSession).map(normalizeSession);
    }

    if (parsed.drafts && typeof parsed.drafts === 'object') {
      for (const [k, v] of Object.entries(parsed.drafts)) {
        const norm = normalizeDraft(v, k);
        if (norm) {
          base.drafts[k] = norm;
        }
      }
    }

    return base;
  }

  // Último contenido leído o escrito por esta pestaña: sirve para saber qué ha cambiado
  // al guardar y si otra pestaña ha escrito entretanto.
  let persistedRaw = null;
  let persistedState = null;
  let corruptDataFound = false;

  function rememberPersisted(raw, serialized) {
    persistedRaw = raw;
    persistedState = JSON.parse(serialized);
  }

  function setAsideCorruptData(raw) {
    corruptDataFound = true;
    try {
      localStorage.setItem(CORRUPT_KEY, raw);
    } catch {
      // sin espacio para apartarla
    }
    try {
      // Obliga a fusionar con la nube en vez de subirle una libreta vacía.
      const meta = JSON.parse(localStorage.getItem(SYNC_META_KEY) || '{}');
      localStorage.setItem(SYNC_META_KEY, JSON.stringify({ ...meta, lastSyncedAt: null }));
    } catch {
      // ignore
    }
  }

  function loadState() {
    let raw = null;
    let loaded = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
      if (raw) loaded = normalizeLoadedState(JSON.parse(raw));
    } catch {
      if (raw) setAsideCorruptData(raw);
    }
    const next = loaded || defaultState();
    rememberPersisted(raw, JSON.stringify(next));
    return next;
  }

  function isQuotaError(err) {
    return err?.name === 'QuotaExceededError' || err?.name === 'NS_ERROR_DOM_QUOTA_REACHED';
  }

  // La libreta tiene prioridad sobre las copias: si no cabe, se sacrifica la copia más antigua.
  function writeNotebook(raw) {
    for (;;) {
      try {
        localStorage.setItem(STORAGE_KEY, raw);
        return;
      } catch (err) {
        const backups = loadBackups();
        if (!isQuotaError(err) || backups.length === 0) throw err;
        localStorage.setItem(BACKUPS_KEY, JSON.stringify(backups.slice(0, -1)));
      }
    }
  }

  function saveState() {
    try {
      window.FORJA_SYNC.stampChanges(persistedState, state);
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored && stored !== persistedRaw) {
        // Otra pestaña guardó antes de que nos llegara su aviso: fusionar en vez de pisar.
        try {
          const other = normalizeLoadedState(JSON.parse(stored));
          state = normalizeLoadedState(window.FORJA_SYNC.mergeStates(state, other, { preferLocal: true }).merged);
        } catch {
          // lo guardado no es legible: se conserva lo de esta pestaña
        }
      }
      const raw = JSON.stringify(state);
      writeNotebook(raw);
      rememberPersisted(raw, raw);
      window.dispatchEvent(new CustomEvent('forja:state-saved'));
      return true;
    } catch {
      showToast('No se pudo guardar en el dispositivo');
      return false;
    }
  }

  // Guarda lo que aún esté en la espera de 250 ms de los campos de kg/reps.
  // immediate = false: espera 250 ms por si se sigue escribiendo.
  function schedulePersist(immediate) {
    clearTimeout(inlineInputDebounceTimer);
    inlineInputDebounceTimer = null;
    if (immediate) persistCurrentEdits();
    else inlineInputDebounceTimer = setTimeout(flushPendingEdits, 250);
  }

  function flushPendingEdits() {
    if (!inlineInputDebounceTimer) return;
    clearTimeout(inlineInputDebounceTimer);
    inlineInputDebounceTimer = null;
    persistCurrentEdits();
  }

  function touchConfigTimestamp() {
    state.configUpdatedAt = new Date().toISOString();
  }

  function loadBackups() {
    try {
      const raw = localStorage.getItem(BACKUPS_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter((b) => b && typeof b === 'object' && b.state) : [];
    } catch {
      return [];
    }
  }

  function saveBackup(reason = 'Copia manual', source = state) {
    try {
      const list = loadBackups();
      const snapshot = JSON.parse(JSON.stringify(source));
      const entry = {
        id: uid('bak'),
        reason: String(reason || 'Copia automática').slice(0, 60),
        createdAt: new Date().toISOString(),
        date: getTodayLocalISO(),
        sessionCount: Array.isArray(snapshot.sessions) ? snapshot.sessions.length : 0,
        state: snapshot,
      };
      list.unshift(entry);
      const trimmed = list.slice(0, MAX_BACKUPS);
      for (;;) {
        try {
          localStorage.setItem(BACKUPS_KEY, JSON.stringify(trimmed));
          break;
        } catch (err) {
          if (!isQuotaError(err) || trimmed.length <= 1) throw err;
          trimmed.pop();
        }
      }
      renderBackupsList();
      return entry;
    } catch {
      return null;
    }
  }

  function backupOrConfirm(reason) {
    return Boolean(saveBackup(reason)) || confirm('No se ha podido guardar la copia de seguridad en este dispositivo.\n\n¿Continuar sin copia?');
  }

  function maybeRunDailyBackup() {
    const hasData =
      state.sessions.length > 0 ||
      Object.keys(state.drafts || {}).length > 0 ||
      Object.keys(state.restDays || {}).length > 0;
    if (!hasData) return;
    const today = getTodayLocalISO();
    const list = loadBackups();
    const alreadyDone = list.some((b) => b.date === today && String(b.reason || '').startsWith('Auto diaria'));
    if (!alreadyDone) {
      saveBackup('Auto diaria');
    }
  }

  // Una sola vez por dispositivo: la libreta tal como estaba antes de guardar series.
  function backupBeforeSeries() {
    if (state.sessions.length === 0 || localStorage.getItem(SERIES_BACKUP_KEY)) return;
    if (!saveBackup('Antes del registro por serie')) return;
    try {
      localStorage.setItem(SERIES_BACKUP_KEY, new Date().toISOString());
    } catch { /* se repetirá la copia */ }
  }

  // ---------------------------------------------------------------------------
  // Split Helpers (Editable Splits)
  // ---------------------------------------------------------------------------
  function getSplits() {
    if (!Array.isArray(state.splits) || state.splits.length === 0) {
      state.splits = defaultSplits();
    }
    return state.splits;
  }

  function getSplitById(id) {
    const found = getSplits().find((s) => s.id === id);
    if (found) return found;
    if (SPLIT_META[id]) {
      return { id, label: SPLIT_META[id].label, subtitle: SPLIT_META[id].subtitle, exercises: [] };
    }
    return { id: String(id || 'A'), label: String(id || 'Rutina'), subtitle: 'Sesión guardada', exercises: [] };
  }

  function ensureValidCurrentSplit() {
    const splits = getSplits();
    if (splits.some((s) => s.id === currentSplit)) return currentSplit;
    currentSplit = splits[0].id;
    return currentSplit;
  }

  function cloneTemplate(splitId) {
    const found = getSplits().find((s) => s.id === splitId);
    const list = found ? found.exercises : (TEMPLATES[splitId] || []);
    return list.map((ex) => normalizeExercise({ ...ex, id: uid('ex'), weight: '' }));
  }

  function generateUniqueSplitId(baseRaw) {
    const cleanBase = String(baseRaw || 'S')
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 10) || 'S';
    const existing = new Set(getSplits().map((s) => s.id.toUpperCase()));
    if (!existing.has(cleanBase)) return cleanBase;
    let n = 2;
    while (n < 99) {
      const candidate = `${cleanBase.slice(0, 13)}${n}`;
      if (!existing.has(candidate.toUpperCase())) return candidate;
      n++;
    }
    return uid('S').slice(0, 12).toUpperCase();
  }

  // ---------------------------------------------------------------------------
  // Runtime State
  // ---------------------------------------------------------------------------
  let state = loadState();
  let currentTab = 'hoy';
  let logMode = state.logMode === 'quick' ? 'quick' : 'exercises';
  let currentDate = getTodayLocalISO();
  let knownToday = currentDate;
  let currentSplit = (state.splits && state.splits[0]?.id) || 'A';
  let currentExercises = [];
  let currentSessionNotes = '';
  let currentSessionRecovery = '';
  let currentSessionJointPain = false;
  let currentSessionId = null;
  let editingExerciseId = null;
  let editingSplitDraft = null;
  let pendingXlsxImport = null;

  let selectedWeekMonday = getMondayOfWeek(parseLocalISO(currentDate));
  let weekAnchorDate = parseLocalISO(currentDate);
  let calendarMonthDate = new Date(weekAnchorDate.getFullYear(), weekAnchorDate.getMonth(), 1);
  // Iconos dibujados: los emoji y símbolos cambian de aspecto en cada móvil.
  const icon = (paths) =>
    `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const ICON_CHECK = icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
  const ICON_EDIT = icon('<path d="M4 20l1-4L16.5 4.5l3 3L8 19z"/><path d="M14 7l3 3"/>');
  const ICON_TRASH = icon('<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>');
  const ICON_REPEAT = icon('<path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5"/><path d="M4 4v4.5h4.5"/>');
  const ICON_STAR = icon('<path fill="currentColor" d="M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z"/>').replace('"ico"', '"ico ico-star"');

  let historyFilter = 'all';
  const HISTORY_PAGE = 30;
  let historyLimit = HISTORY_PAGE;
  let historySelectedId = null; // en PC, el entreno abierto junto a la lista
  const historySplitView = window.matchMedia('(min-width: 1060px)');
  let currentLegendIdx = Math.floor(Math.random() * LEGENDS.length);
  let onboardingDraftPriorities = [];
  let onboardingDraftCycleDays = 4;
  let lastDeletedExercise = null;
  let inlineInputDebounceTimer = null;

  // Spark canvas state
  let sparkParticles = [];
  let sparkRafId = null;
  let sparkLastTime = 0;

  // Timer state
  let timerDuration = 90;
  let timerRemaining = 90;
  let timerRunning = false;
  let timerIntervalId = null;
  let timerEndAt = null;
  let timerQueueNext = null;
  let timerPhaseLabel = 'Descanso';
  let timerChosenSec = 0; // tiempo elegido a mano; 0 = el sugerido por ejercicio
  let wakeLock = null;
  let openExerciseId; // undefined = el primero sin terminar; null = todos plegados

  let toastTimeoutId = null;
  let toastActionHandler = null;
  let audioCtx = null;
  let sheetJsPromise = null;
  let multiSessionDialogEl = null;

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const els = {
    headerTodayLabel: $('#header-today-label'),
    headerWeekBadge: $('#header-week-badge'),
    paletteBtns: $$('button[data-palette]'), // <html> también lleva data-palette
    sparkCanvas: $('#spark-canvas'),
    tabBtns: $$('[data-tab]'),
    views: $$('.view'),
    // Legend Banner
    legendCard: $('#legend-card'),
    legendMonogram: $('#legend-monogram'),
    legendName: $('#legend-name'),
    legendEra: $('#legend-era'),
    legendStyle: $('#legend-style'),
    legendQuote: $('#legend-quote'),
    btnNextLegend: $('#btn-next-legend'),
    // Hoy
    editingDateBanner: $('#editing-date-banner'),
    editingDateLabel: $('#editing-date-label'),
    btnBackToday: $('#btn-back-today'),
    coachBanner: $('#coach-banner'),
    draftsBar: $('#drafts-bar'),
    splitSwitcher: $('#split-switcher'),
    sessionDate: $('#session-date'),
    btnToggleRestDay: $('#btn-toggle-rest-day'),
    restDayCard: $('#rest-day-card'),
    lastSessionHint: $('#last-session-hint'),
    timerBar: $('.timer-bar'),
    timerLabel: $('.timer-label'),
    timerDisplay: $('#timer-display'),
    timerPresets: $$('[data-timer]'),
    timerToggle: $('#timer-toggle'),
    timerExpand: $('#timer-expand'),
    timerAdd: $('#timer-add'),
    sessionFocus: $('#session-focus'),
    timerReset: $('#timer-reset'),
    supersetBar: $('#superset-bar'),
    sessionStatusBadge: $('#session-status-badge'),
    logModeBtns: $$('[data-log-mode]'),
    btnCopyPrevLoads: $('#btn-copy-prev-loads'),
    btnStartQuickClean: $('#btn-start-quick-clean'),
    exerciseList: $('#exercise-list'),
    quickSetsPanel: $('#quick-sets-panel'),
    quickSetsList: $('#quick-sets-list'),
    btnAddExercise: $('#btn-add-exercise'),
    sessionNotes: $('#session-notes'),
    fatigueBar: $('#fatigue-bar'),
    recoveryBtns: $$('[data-recovery]'),
    recoveryJoints: $('#recovery-joints'),
    sessionTotalSets: $('#session-total-sets'),
    btnNewBlank: $('#btn-new-blank'),
    btnSaveSession: $('#btn-save-session'),
    // Exercise Dialog
    dialog: $('#add-exercise-dialog'),
    exerciseForm: $('#exercise-form'),
    dialogTitle: $('#dialog-title'),
    exFinder: $('#ex-finder'),
    exFilters: $('#ex-filters'),
    exResults: $('#ex-results'),
    exName: $('#ex-name'),
    exMuscle: $('#ex-muscle'),
    exSets: $('#ex-sets'),
    exWeight: $('#ex-weight'),
    exReps: $('#ex-reps'),
    exRir: $('#ex-rir'),
    exSuperset: $('#ex-superset'),
    exNotes: $('#ex-notes'),
    btnCancelExercise: $('#btn-cancel-exercise'),
    btnSaveExercise: $('#btn-save-exercise'),
    // Semana
    windowModeBtns: $$('[data-window-mode]'),
    btnPrevWeek: $('#btn-prev-week'),
    weekRangeLabel: $('#week-range-label'),
    btnNextWeek: $('#btn-next-week'),
    kpiTotalSets: $('#kpi-total-sets'),
    kpiSessions: $('#kpi-sessions'),
    kpiPrioritySets: $('#kpi-priority-sets'),
    rankBadge: $('#rank-badge'),
    rankTitle: $('#rank-title'),
    rankXpLabel: $('#rank-xp-label'),
    rankProgressFill: $('#rank-progress-fill'),
    rankNextHint: $('#rank-next-hint'),
    weekDaysStrip: $('#week-days-strip'),
    btnPrevMonth: $('#btn-prev-month'),
    monthLabel: $('#month-label'),
    btnNextMonth: $('#btn-next-month'),
    monthCalendar: $('#month-calendar'),
    pieTotalLabel: $('#pie-total-label'),
    volumePieChart: $('#volume-pie-chart'),
    volumePieLegend: $('#volume-pie-legend'),
    compliancePct: $('#compliance-pct'),
    volumeStatusChart: $('#volume-status-chart'),
    cycleSummaryBar: $('#cycle-summary-bar'),
    regionalCoverage: $('#regional-coverage'),
    weeklyMuscles: $('#weekly-muscles'),
    weeklyOptionalMuscles: $('#weekly-optional-muscles'),
    pellandRefDetails: $('#pelland-ref-details'),
    pellandRefBody: $('#pelland-ref-body'),
    // Historial
    historyFilterBar: $('#history-filter-bar'),
    historyPrStrip: $('#history-pr-strip'),
    historyList: $('#history-list'),
    // Ajustes
    soundToggle: $('#sound-toggle'),
    btnOpenOnboarding: $('#btn-open-onboarding'),
    splitsEditor: $('#splits-editor'),
    btnAddSplit: $('#btn-add-split'),
    btnShareSplit: $('#btn-share-split'),
    inputImportTplCode: $('#input-import-tpl-code'),
    btnImportTplCode: $('#btn-import-tpl-code'),
    targetsEditor: $('#targets-editor'),
    backupsList: $('#backups-list'),
    // Split Editor Dialog
    splitEditorDialog: $('#split-editor-dialog'),
    splitEditorForm: $('#split-editor-form'),
    splitEditorTitle: $('#split-editor-title'),
    splitEdId: $('#split-ed-id'),
    splitEdLabel: $('#split-ed-label'),
    splitEdSubtitle: $('#split-ed-subtitle'),
    splitEdExercises: $('#split-ed-exercises'),
    btnSplitEdAddEx: $('#btn-split-ed-add-ex'),
    btnSplitEdDelete: $('#btn-split-ed-delete'),
    btnSplitEdCancel: $('#btn-split-ed-cancel'),
    btnSplitEdSave: $('#btn-split-ed-save'),
    // XLSX Preview Dialog
    xlsxPreviewDialog: $('#xlsx-preview-dialog'),
    xlsxPreviewBody: $('#xlsx-preview-body'),
    btnXlsxCancel: $('#btn-xlsx-cancel'),
    btnXlsxConfirm: $('#btn-xlsx-confirm'),
    // Onboarding dialog
    onboardingDialog: $('#onboarding-dialog'),
    onboardingMuscles: $('#onboarding-muscles'),
    onboardingPriorityCount: $('#onboarding-priority-count'),
    onboardingDayBtns: $$('[data-cycle-days]'),
    btnOnboardingSkip: $('#btn-onboarding-skip'),
    btnOnboardingSave: $('#btn-onboarding-save'),
    plateTarget: $('#plate-target'),
    plateBar: $('#plate-bar'),
    plateResult: $('#plate-result'),
    rmWeight: $('#rm-weight'),
    rmReps: $('#rm-reps'),
    rmResult: $('#rm-result'),
    btnExportJson: $('#btn-export-json'),
    btnImportJson: $('#btn-import-json'),
    inputImportJson: $('#input-import-json'),
    btnExportCsv: $('#btn-export-csv'),
    btnExportXlsx: $('#btn-export-xlsx'),
    btnImportXlsx: $('#btn-import-xlsx'),
    inputImportXlsx: $('#input-import-xlsx'),
    btnSeedDemo: $('#btn-seed-demo'),
    btnClearAll: $('#btn-clear-all'),
    // Toast
    toast: $('#toast'),
  };

  // Expose public bridge for cloud.js
  window.FORJA_API = {
    saveBackup,
    flushPendingEdits,
    getStateSnapshot: () => state,
    resumeWorkout,
  };

  // ---------------------------------------------------------------------------
  // Toast & Theme
  // ---------------------------------------------------------------------------
  function showToast(message, options = null) {
    if (!els.toast) return;
    if (toastTimeoutId) clearTimeout(toastTimeoutId);
    toastActionHandler = null;

    if (options && options.actionLabel && typeof options.onAction === 'function') {
      els.toast.textContent = '';
      const msgSpan = document.createElement('span');
      msgSpan.textContent = message;
      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'btn btn-ghost btn-sm toast-action-btn';
      actionBtn.textContent = options.actionLabel;
      toastActionHandler = options.onAction;
      actionBtn.addEventListener('click', () => {
        const fn = toastActionHandler;
        toastActionHandler = null;
        els.toast.classList.remove('is-visible');
        if (toastTimeoutId) clearTimeout(toastTimeoutId);
        if (fn) fn();
      });
      els.toast.appendChild(msgSpan);
      els.toast.appendChild(actionBtn);
    } else {
      els.toast.textContent = message;
    }

    els.toast.classList.add('is-visible');
    const duration = options?.duration || 2600;
    toastTimeoutId = setTimeout(() => {
      toastActionHandler = null;
      els.toast.classList.remove('is-visible');
    }, duration);
  }

  function applyPalette(palette) {
    const safePalette = PALETTES.includes(palette) ? palette : 'hierro';
    state.palette = safePalette;
    if (safePalette !== 'tiza') {
      state.lastDarkPalette = safePalette;
    }
    const theme = safePalette === 'tiza' ? 'light' : 'dark';
    state.theme = theme;

    document.documentElement.setAttribute('data-palette', safePalette);
    document.documentElement.setAttribute('data-theme', theme);

    for (const btn of els.paletteBtns) {
      const active = btn.dataset.palette === safePalette;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

  }

  function renderSoundControls() {
    const enabled = Boolean(state.soundEnabled);
    if (els.soundToggle) {
      els.soundToggle.checked = enabled;
    }
  }

  // ---------------------------------------------------------------------------
  // Onboarding Wizard (#onboarding-dialog)
  // ---------------------------------------------------------------------------
  function renderOnboardingChoices() {
    if (els.onboardingMuscles) {
      els.onboardingMuscles.innerHTML = DEFAULT_MUSCLES.map((m) => {
        const selected = onboardingDraftPriorities.includes(m.id);
        return `
          <button type="button" class="onboarding-chip ${selected ? 'is-selected' : ''}" data-onb-muscle="${m.id}" aria-pressed="${selected}">
            ${escapeHtml(m.name)}
          </button>
        `;
      }).join('');
    }
    if (els.onboardingPriorityCount) {
      els.onboardingPriorityCount.textContent = `${onboardingDraftPriorities.length} / 3`;
    }
    for (const btn of els.onboardingDayBtns) {
      const days = parseInt(btn.dataset.cycleDays, 10);
      const selected = days === onboardingDraftCycleDays;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    }
  }

  function openOnboardingDialog() {
    if (!els.onboardingDialog) return;
    onboardingDraftPriorities = [...(state.profile?.priorityIds || [])];
    onboardingDraftCycleDays = clampInt(state.profile?.cycleDays, 2, 7, 4);
    renderOnboardingChoices();
    openDialog(els.onboardingDialog);
  }

  function closeOnboardingDialog() {
    closeDialog(els.onboardingDialog);
  }

  function openDialog(dialogEl) {
    if (!dialogEl) return;
    if (typeof dialogEl.showModal === 'function') {
      if (!dialogEl.open) dialogEl.showModal();
    } else {
      dialogEl.setAttribute('open', '');
    }
  }

  function closeDialog(dialogEl) {
    if (!dialogEl) return;
    if (typeof dialogEl.close === 'function') {
      if (dialogEl.open) dialogEl.close();
    } else {
      dialogEl.removeAttribute('open');
    }
  }

  function saveOnboarding() {
    const prevPriorities = new Set(state.profile?.priorityIds || []);
    const nextPriorities = onboardingDraftPriorities.slice(0, 3);
    state.profile = {
      ...state.profile,
      onboardingDone: true,
      priorityIds: nextPriorities,
      cycleDays: clampInt(onboardingDraftCycleDays, 2, 7, 4),
    };

    for (const id of nextPriorities) {
      if (!prevPriorities.has(id)) {
        const cur = getMuscleTarget(id);
        if (cur.max < 12) {
          state.targets[id] = {
            min: Math.max(cur.min, 10),
            max: Math.max(cur.max, 14),
          };
        }
      }
    }

    touchConfigTimestamp();
    saveState();
    closeOnboardingDialog();
    populateMuscleSelect();
    renderHeader();
    renderCoachBanner();
    renderExercises();
    renderQuickSetsList();
    renderWeekView();
    renderTargetsEditor();
    playSaveChord();
    showToast(`Ciclo guardado · ${state.profile.cycleDays} días · ${nextPriorities.length} prioridad${nextPriorities.length === 1 ? '' : 'es'}`);
  }

  function skipOnboarding() {
    state.profile = {
      ...(state.profile || { priorityIds: ['espalda', 'biceps'], cycleDays: 4 }),
      onboardingDone: true,
    };
    touchConfigTimestamp();
    saveState();
    closeOnboardingDialog();
  }

  // ---------------------------------------------------------------------------
  // Metallic Sound Effects (Web Audio API)
  // ---------------------------------------------------------------------------
  function getAudioContext() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioCtx) audioCtx = new AudioContextClass();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playMetallicClick(isUp = true) {
    if (!state.soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = isUp ? 520 : 390;
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.4, now + 0.035);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.07);
    } catch {
      // ignore
    }
  }

  function playSaveChord() {
    if (!state.soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freqs = [293.66, 440, 587.33];
      freqs.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        const start = now + i * 0.045;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.075, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.45);
      });
    } catch {
      // ignore
    }
  }

  function playGentleBeep() {
    if (!state.soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const playTone = (freq, start, duration, gainPeak = 0.14) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      };
      playTone(880, now, 0.55, 0.14);
      playTone(1318.5, now, 0.32, 0.07);
      playTone(880, now + 0.28, 0.65, 0.13);
    } catch {
      // ignore
    }
  }

  // ---------------------------------------------------------------------------
  // Metallic Sparks Particle System (#spark-canvas)
  // ---------------------------------------------------------------------------
  function spawnSparks(originX = null, originY = null, count = 40) {
    const canvas = els.sparkCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }

    const cx = originX !== null ? originX : width / 2;
    const cy = originY !== null ? originY : height * 0.65;
    const colors = PALETTE_ACCENTS[state.palette] || PALETTE_ACCENTS.hierro;

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 110 + Math.random() * 290;
      const life = 0.55 + Math.random() * 0.35;
      sparkParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (60 + Math.random() * 140),
        size: 2 + Math.random() * 3,
        color: colors[i % colors.length],
        life,
        maxLife: life,
      });
    }

    if (!sparkRafId) {
      sparkLastTime = performance.now();
      sparkRafId = requestAnimationFrame(stepSparks);
    }
  }

  function stepSparks(now) {
    const canvas = els.sparkCanvas;
    if (!canvas) {
      sparkRafId = null;
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      sparkRafId = null;
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const dt = Math.min(0.05, Math.max(0.008, (now - sparkLastTime) / 1000));
    sparkLastTime = now;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    const alive = [];
    for (const p of sparkParticles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += 460 * dt;
      p.vx *= 0.98;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
      alive.push(p);
    }
    ctx.globalAlpha = 1;
    sparkParticles = alive;

    if (sparkParticles.length > 0) {
      sparkRafId = requestAnimationFrame(stepSparks);
    } else {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      sparkRafId = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Bodybuilding Legends Banner
  // ---------------------------------------------------------------------------
  function renderLegend(animate = false) {
    const legend = LEGENDS[currentLegendIdx % LEGENDS.length];
    if (!legend) return;
    if (els.legendMonogram) els.legendMonogram.textContent = legend.monogram;
    if (els.legendName) els.legendName.textContent = legend.name;
    if (els.legendEra) els.legendEra.textContent = legend.era;
    if (els.legendStyle) els.legendStyle.textContent = legend.style;
    if (els.legendQuote) els.legendQuote.textContent = `“${legend.quote}”`;

    if (animate && els.legendCard) {
      els.legendCard.classList.remove('is-swapping');
      void els.legendCard.offsetWidth;
      els.legendCard.classList.add('is-swapping');
    }
  }

  function nextLegend() {
    currentLegendIdx = (currentLegendIdx + 1) % LEGENDS.length;
    playMetallicClick(true);
    renderLegend(true);
  }

  // ---------------------------------------------------------------------------
  // Unified 7-Day Window Helper (respects state.windowMode)
  // ---------------------------------------------------------------------------
  function getStatsWindowForDate(isoDate) {
    const anchor = parseLocalISO(isoDate || getTodayLocalISO());
    if (state.windowMode === 'calendar') {
      const startDate = getMondayOfWeek(anchor);
      const endDate = addDays(startDate, 6);
      return {
        startDate,
        endDate,
        startISO: toLocalISO(startDate),
        endISO: toLocalISO(endDate),
      };
    }
    const endDate = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
    const startDate = addDays(endDate, -6);
    return {
      startDate,
      endDate,
      startISO: toLocalISO(startDate),
      endISO: toLocalISO(endDate),
    };
  }

  function getActiveWindowRange() {
    return getStatsWindowForDate(toLocalISO(weekAnchorDate));
  }

  function computeRangeStats(startDate, endDate) {
    const startISO = toLocalISO(startDate);
    const endISO = toLocalISO(endDate);

    const weekSessions = state.sessions.filter(
      (s) => s.date >= startISO && s.date <= endISO
    );

    const byMuscle = {};
    for (const m of DEFAULT_MUSCLES) byMuscle[m.id] = 0;

    let totalSets = 0;
    let prioritySets = 0;
    const daysWithSession = {};

    for (const s of weekSessions) {
      daysWithSession[s.date] = (daysWithSession[s.date] || 0) + countSessionSets(s.exercises);
      for (const ex of s.exercises) {
        const sets = countDone(ex);
        if (byMuscle[ex.muscle] !== undefined) {
          byMuscle[ex.muscle] += sets;
        }
        totalSets += sets;
        if (isPriorityMuscle(ex.muscle)) prioritySets += sets;
      }
    }

    return {
      startISO,
      endISO,
      sessions: weekSessions,
      sessionCount: weekSessions.length,
      totalSets,
      prioritySets,
      byMuscle,
      daysWithSession,
    };
  }

  // ---------------------------------------------------------------------------
  // Progression & History Lookup Helpers
  // ---------------------------------------------------------------------------
  // Cada ejercicio con sus veces anteriores, de la más reciente a la más antigua.
  // Se rehace al guardar: buscar en todo el historial con cada toque lo hacía lento.
  let exerciseIndex = null;
  let exerciseIndexOf = null;
  function getExerciseIndex() {
    if (exerciseIndex && exerciseIndexOf === persistedState) return exerciseIndex;
    exerciseIndex = new Map();
    exerciseIndexOf = persistedState;
    const byRecent = (a, b) => b.date.localeCompare(a.date) || (b.updatedAt || '').localeCompare(a.updatedAt || '');
    for (const s of [...state.sessions].sort(byRecent)) {
      for (const ex of s.exercises) {
        if (ex.quickLog || countDone(ex) === 0) continue;
        const key = normalizeExerciseName(ex.name);
        if (!exerciseIndex.has(key)) exerciseIndex.set(key, []);
        exerciseIndex.get(key).push({ ex, date: s.date, split: s.split });
      }
    }
    return exerciseIndex;
  }

  function findPreviousExercise(name, muscle, excludeDate) {
    let fallbackMatch = null;
    for (const match of getExerciseIndex().get(normalizeExerciseName(name)) || []) {
      if (excludeDate && match.date >= excludeDate) continue;
      const sameMuscle = !muscle || match.ex.muscle === muscle;
      if ((sameMuscle || fallbackMatch) && getSeries(match.ex).some((set) => set.done && set.kg)) return match;
      if (!fallbackMatch) fallbackMatch = match;
    }
    return fallbackMatch;
  }

  function computeTrendMeta(ex, prevMatch) {
    if (!prevMatch || ex.quickLog) return null;
    // Compara la mejor serie, no el total: más peso con menos series no es ir a peor.
    const curr = bestSet(ex)?.e1rm;
    const before = bestSet(prevMatch.ex)?.e1rm;
    if (!curr || !before) return null;
    const pct = Math.round(((curr - before) / before) * 100);
    if (pct > 1) return { cls: 'is-up', label: `↑ +${pct}%`, dir: 'up' };
    if (pct < -1) return { cls: 'is-down', label: `↓ ${pct}%`, dir: 'down' };
    return { cls: 'is-eq', label: '=', dir: 'eq' };
  }

  function getRepWarningText(ex) {
    if (!ex || ex.quickLog) return '';
    const bounds = parseRepBounds(ex.reps);
    if (!bounds) return '';
    if (bounds.min < 6 || bounds.max > 12) {
      return 'Fuera de 6–12 reps';
    }
    return '';
  }

  function computeBestPRs() {
    const map = new Map();
    for (const s of state.sessions) {
      for (const ex of s.exercises) {
        if (ex.quickLog) continue;
        const best = bestSet(ex);
        if (!best) continue;
        const e1rm = roundHalf(best.e1rm);
        const key = normalizeExerciseName(ex.name);
        if (!key) continue;
        const existing = map.get(key);
        if (!existing || e1rm > existing.e1rm || (e1rm === existing.e1rm && s.date > existing.date)) {
          map.set(key, {
            key,
            name: ex.name,
            muscle: ex.muscle,
            e1rm,
            weight: best.kg,
            reps: best.reps,
            date: s.date,
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => b.e1rm - a.e1rm);
  }

  function isOverlapDay(isoDate, currentExercisesList = null, splitId = '') {
    const yesterdayISO = toLocalISO(addDays(parseLocalISO(isoDate), -1));
    const ySessions = state.sessions.filter((s) => s.date === yesterdayISO);
    if (ySessions.length === 0) return false;

    let yChestBack = 0;
    let yWasA = false;
    for (const s of ySessions) {
      if (s.split === 'A') yWasA = true;
      for (const ex of s.exercises) {
        if (ex.muscle === 'pecho' || ex.muscle === 'espalda') {
          yChestBack += clampInt(ex.sets, 0, 20, 0);
        }
      }
    }
    const yesterdayHeavyPushPull = yChestBack >= 4 || (yWasA && yChestBack > 0);
    if (!yesterdayHeavyPushPull) return false;

    const list = currentExercisesList || [];
    const armsSets = list
      .filter((ex) => ex.muscle === 'biceps' || ex.muscle === 'triceps')
      .reduce((acc, ex) => acc + clampInt(ex.sets, 0, 20, 0), 0);

    return armsSets >= 2 || (splitId === 'B' && list.length === 0);
  }

  // ---------------------------------------------------------------------------
  // Header & Navigation
  // ---------------------------------------------------------------------------
  function renderHeader() {
    if (els.headerTodayLabel) {
      els.headerTodayLabel.textContent = formatLongDate(getTodayLocalISO());
    }
    if (els.headerWeekBadge) {
      const win = getStatsWindowForDate(getTodayLocalISO());
      const stats = computeRangeStats(win.startDate, win.endDate);
      const suffix = state.windowMode === 'calendar' ? 'esta semana' : 'en 7 días';
      els.headerWeekBadge.textContent = `${stats.totalSets} series ${suffix}`;
    }
  }

  function switchTab(tab) {
    if (!['hoy', 'semana', 'historial', 'ajustes'].includes(tab)) return;
    currentTab = tab;

    for (const btn of els.tabBtns) {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    for (const view of els.views) {
      const active = view.id === `view-${tab}`;
      view.classList.toggle('is-active', active);
    }

    if (tab === 'semana') renderWeekView();
    if (tab === 'historial') renderHistoryView();
    if (tab === 'ajustes') {
      renderSplitsEditor();
      renderTargetsEditor();
      renderBackupsList();
      renderPlateCalculator();
      renderRmEstimator();
    }
  }

  // ---------------------------------------------------------------------------
  // Dynamic Split Switcher & History Filter Bar
  // ---------------------------------------------------------------------------
  function renderSplitSwitcher() {
    if (!els.splitSwitcher) return;
    const splits = getSplits();
    if (els.sessionFocus) {
      els.sessionFocus.textContent = getSplitById(currentSplit).subtitle || 'Ejercicios';
    }
    els.splitSwitcher.innerHTML = splits
      .map((s) => {
        const active = s.id === currentSplit;
        return `
          <button type="button" class="split-btn ${active ? 'is-active' : ''}" data-split="${escapeHtml(s.id)}" aria-pressed="${active}">
            <span class="split-code">${escapeHtml(s.label)}</span>
            <span class="split-sub">${escapeHtml(s.subtitle || 'Libre')}</span>
          </button>
        `;
      })
      .join('');
  }

  function renderHistoryFilterBar() {
    if (!els.historyFilterBar) return;
    const splits = getSplits();
    const knownIds = new Set(splits.map((s) => s.id));
    const orphanIds = [];
    for (const s of state.sessions) {
      if (!knownIds.has(s.split) && !orphanIds.includes(s.split)) {
        orphanIds.push(s.split);
      }
    }
    if (historyFilter !== 'all' && !knownIds.has(historyFilter) && !orphanIds.includes(historyFilter)) {
      historyFilter = 'all';
    }

    const buttons = [
      { id: 'all', label: 'Todas' },
      ...splits.map((s) => ({ id: s.id, label: s.label })),
      ...orphanIds.map((id) => ({ id, label: getSplitById(id).label })),
    ];

    els.historyFilterBar.innerHTML = buttons
      .map((b) => {
        const active = b.id === historyFilter;
        return `<button type="button" class="filter-btn ${active ? 'is-active' : ''}" data-history-filter="${escapeHtml(b.id)}" aria-pressed="${active}">${escapeHtml(b.label)}</button>`;
      })
      .join('');
  }

  // ---------------------------------------------------------------------------
  // Session Loading, Status, Drafts Bar, Coach Banner & Fatigue
  // ---------------------------------------------------------------------------
  function loadSessionForContext(date, split) {
    flushPendingEdits(); // lo recién tocado pertenece al entreno que se deja
    currentDate = date;
    currentSplit = split;

    if (els.sessionDate && els.sessionDate.value !== date) {
      els.sessionDate.value = date;
    }

    renderSplitSwitcher();
    if (openExerciseId === null) openExerciseId = undefined;

    const existing = state.sessions.find((s) => s.date === date && s.split === split);
    const draft = state.drafts[sessionKey(date, split)];
    const setsDone = loadSetsDone();

    if (existing) {
      currentSessionId = existing.id;
      currentSessionNotes = existing.notes || '';
      currentSessionRecovery = normalizeRecovery(existing.recovery);
      currentSessionJointPain = Boolean(existing.jointPain);
      currentExercises = existing.exercises.map((ex) => withSeries(ex, Infinity));
    } else if (draft) {
      currentSessionId = null;
      currentSessionNotes = draft.notes || '';
      currentSessionRecovery = normalizeRecovery(draft.recovery);
      currentSessionJointPain = Boolean(draft.jointPain);
      currentExercises = draft.exercises.map((ex) => withSeries(ex, setsDone[ex.id] || 0));
    } else {
      currentSessionId = null;
      currentSessionNotes = '';
      currentSessionRecovery = '';
      currentSessionJointPain = false;
      currentExercises = cloneTemplate(split).map((ex) => withSeries(ex, 0));
    }

    if (els.sessionNotes) {
      els.sessionNotes.value = currentSessionNotes;
    }

    renderEditingBanner();
    renderRestDayState();
    renderFatigueControls();
    renderCoachBanner();
    renderDraftsBar();
    renderSessionStatusBadge();
    renderLastSessionHint();
    renderSupersetBar();
    renderExercises();
    renderQuickSetsList();
    updateQuickCleanButton();
    updateSessionTotalSets();
  }

  function loadSessionById(sessionId) {
    const s = state.sessions.find((item) => item.id === sessionId);
    if (!s) return;
    loadSessionForContext(s.date, s.split);
    if (s.id !== currentSessionId) {
      currentSessionId = s.id;
      currentSessionNotes = s.notes || '';
      currentSessionRecovery = normalizeRecovery(s.recovery);
      currentSessionJointPain = Boolean(s.jointPain);
      currentExercises = s.exercises.map((ex) => withSeries(ex, Infinity));
      if (els.sessionNotes) els.sessionNotes.value = currentSessionNotes;
      renderFatigueControls();
      renderSessionStatusBadge();
      renderSupersetBar();
      renderExercises();
      renderQuickSetsList();
      updateQuickCleanButton();
      updateSessionTotalSets();
    }
  }

  /* Al entrar con un entreno a medias (alguna serie hecha, sin guardar y tocado hace poco)
     se abre ese entreno, aunque empezara ayer. Devuelve si lo había. */
  function resumeWorkout() {
    const setsDone = loadSetsDone();
    const touched = (d) => window.FORJA_SYNC.ms(d.updatedAt);
    const draft = Object.values(state.drafts || {})
      .filter((d) => Date.now() - touched(d) < ACTIVE_SESSION_MS
        && getSplits().some((s) => s.id === d.split)
        && !state.sessions.some((s) => s.date === d.date && s.split === d.split)
        && (d.exercises || []).some((ex) => countDone(withSeries(ex, setsDone[ex.id] || 0)) > 0))
      .sort((a, b) => touched(b) - touched(a))[0];
    if (!draft) return false;
    loadSessionForContext(draft.date, draft.split);
    switchTab('hoy');
    return true;
  }

  function renderEditingBanner() {
    if (!els.editingDateBanner || !els.editingDateLabel) return;
    const todayISO = getTodayLocalISO();
    const isToday = currentDate === todayISO;
    els.editingDateBanner.hidden = isToday;
    if (!isToday) {
      const prefix = currentDate < todayISO ? 'Editando' : 'Planificando';
      els.editingDateLabel.textContent = `${prefix}: ${formatLongDate(currentDate)}`;
    }
  }

  function renderSessionStatusBadge() {
    if (!els.sessionStatusBadge) return;
    els.sessionStatusBadge.classList.remove('is-saved', 'is-dirty');
    if (els.btnSaveSession) {
      els.btnSaveSession.textContent = currentSessionId
        ? 'Guardada'
        : currentDate === getTodayLocalISO() ? 'Terminar' : 'Guardar';
    }
    renderSetsProgress();
    if (currentSessionId) {
      els.sessionStatusBadge.textContent = 'Guardada';
      els.sessionStatusBadge.classList.add('is-saved');
      return;
    }
    const draft = state.drafts[sessionKey(currentDate, currentSplit)];
    if (hasNonEmptyDraft(draft)) {
      els.sessionStatusBadge.textContent = 'Sin terminar';
      els.sessionStatusBadge.classList.add('is-dirty');
    } else {
      els.sessionStatusBadge.textContent = 'Sin empezar';
    }
  }

  function renderDraftsBar() {
    if (!els.draftsBar) return;
    const entries = Object.entries(state.drafts || {})
      .filter(([, d]) => hasNonEmptyDraft(d))
      .sort((a, b) => (b[1].date || '').localeCompare(a[1].date || ''));

    if (entries.length === 0) {
      els.draftsBar.hidden = true;
      els.draftsBar.innerHTML = '';
      return;
    }

    els.draftsBar.hidden = false;
    els.draftsBar.classList.toggle(
      'has-others',
      entries.some(([, d]) => d.date !== currentDate || d.split !== currentSplit)
    );
    const chipsHtml = entries
      .map(([key, d]) => {
        const sets = countSessionSets(d.exercises);
        const splitMeta = getSplitById(d.split);
        const isCurrent = d.date === currentDate && d.split === currentSplit && !currentSessionId;
        return `
          <div class="draft-chip ${isCurrent ? 'is-current' : ''}" data-draft-key="${escapeHtml(key)}">
            <span class="draft-chip-info">
              <strong>${escapeHtml(formatShortDate(d.date))}</strong> · ${escapeHtml(splitMeta.label)} · <span class="mono">${sets}s</span>
              ${isCurrent ? ' <em>(abierto)</em>' : ''}
            </span>
            <span class="draft-chip-actions">
              ${!isCurrent ? '<button type="button" class="btn btn-ghost btn-sm" data-draft-action="open">Retomar</button>' : ''}
              <button type="button" class="btn btn-danger btn-sm" data-draft-action="discard" aria-label="Descartar borrador">Descartar</button>
            </span>
          </div>
        `;
      })
      .join('');

    els.draftsBar.innerHTML = `
      <span class="drafts-bar-label">Borradores sin guardar (${entries.length}):</span>
      <div class="drafts-bar-list">${chipsHtml}</div>
    `;
  }

  function renderCoachBanner() {
    if (!els.coachBanner) return;
    const dObj = parseLocalISO(currentDate);
    const stats7 = computeRangeStats(addDays(dObj, -6), dObj);
    const cycleGoal = clampInt(state.profile?.cycleDays, 2, 7, 4);

    // Consecutive training days ending yesterday
    let consecutive = 0;
    for (let i = 1; i <= 7; i++) {
      const iso = toLocalISO(addDays(dObj, -i));
      const trained = state.sessions.some((s) => s.date === iso && countSessionSets(s.exercises) > 0);
      if (trained && !state.restDays[iso]) consecutive++;
      else break;
    }

    const sessionsPrior6 = state.sessions.filter(
      (s) => s.date >= toLocalISO(addDays(dObj, -6)) && s.date < currentDate && countSessionSets(s.exercises) > 0
    ).length;
    const hasSavedToday = state.sessions.some((s) => s.date === currentDate && countSessionSets(s.exercises) > 0);

    // Compute split deficits
    const candidateSplits = getSplits().filter((s) => Array.isArray(s.exercises) && s.exercises.length > 0);
    let bestSplit = null;
    let bestScore = -1;
    let bestReason = '';

    for (const s of candidateSplits) {
      const muscles = Array.from(new Set(s.exercises.map((ex) => ex.muscle)));
      let deficitScore = 0;
      const topDeficits = [];
      for (const mid of muscles) {
        const t = getMuscleTarget(mid);
        const actual = stats7.byMuscle[mid] || 0;
        const diff = Math.max(0, t.min - actual);
        if (diff > 0) {
          const prio = isPriorityMuscle(mid);
          deficitScore += diff * (prio ? 1.4 : 1);
          topDeficits.push({ name: getMuscleById(mid).name, diff, prio });
        }
      }
      const lastDate = state.sessions
        .filter((ses) => ses.split === s.id && ses.date < currentDate)
        .map((ses) => ses.date)
        .sort()
        .pop() || '0000-00-00';

      if (
        deficitScore > bestScore ||
        (deficitScore === bestScore && bestSplit && lastDate < bestSplit.lastDate)
      ) {
        bestScore = deficitScore;
        bestSplit = { ...s, lastDate };
        topDeficits.sort((a, b) => (b.prio ? 1 : 0) - (a.prio ? 1 : 0) || b.diff - a.diff);
        bestReason = topDeficits.length > 0
          ? `Déficit en ${topDeficits.slice(0, 2).map((d) => d.name).join(' y ')}`
          : 'Mantenimiento equilibrado';
      }
    }

    const overlapWarn = isOverlapDay(currentDate, currentExercises, currentSplit);
    const recommendRest = !hasSavedToday && (consecutive >= 3 || sessionsPrior6 >= cycleGoal);

    let mainHtml = '';
    if (recommendRest) {
      const why = consecutive >= 3
        ? `${consecutive} días seguidos entrenando`
        : `ya llevas ${sessionsPrior6}/${cycleGoal} sesiones en 7 días`;
      mainHtml = `<strong>¿Qué me toca hoy?</strong> Descanso recomendado (${escapeHtml(why)}).`;
    } else if (hasSavedToday) {
      mainHtml = `<strong>Sesión de hoy registrada.</strong> Próximo objetivo en ciclo móvil: ${bestSplit ? `<strong>${escapeHtml(bestSplit.label)}</strong> (${escapeHtml(bestReason)})` : 'mantener constancia'}.`;
    } else if (bestSplit) {
      const switchBtn = bestSplit.id !== currentSplit
        ? `<button type="button" class="btn btn-ghost btn-sm coach-switch-btn" data-coach-split="${escapeHtml(bestSplit.id)}">Ir a ${escapeHtml(bestSplit.label)}</button>`
        : '';
      mainHtml = `<span><strong>¿Qué me toca hoy?</strong> ${escapeHtml(bestSplit.label)} · <span class="muted">${escapeHtml(bestReason)}</span></span>${switchBtn}`;
    } else {
      mainHtml = `<strong>¿Qué me toca hoy?</strong> Elige o crea una rutina para recibir recomendaciones.`;
    }

    const warnHtml = overlapWarn
      ? `<div class="coach-warn-line">⚠️ Bíceps/tríceps trabajaron indirecto ayer → cuida codos, empieza en RIR 1–2.</div>`
      : '';

    els.coachBanner.classList.toggle('is-warn', overlapWarn);
    els.coachBanner.innerHTML = `<div class="coach-main-line">${mainHtml}</div>${warnHtml}`;
  }

  function renderRestDayState() {
    const isRest = Boolean(state.restDays[currentDate]);
    if (els.btnToggleRestDay) {
      els.btnToggleRestDay.textContent = isRest ? 'Quitar descanso' : 'Marcar descanso';
      els.btnToggleRestDay.classList.toggle('is-rest', isRest);
      els.btnToggleRestDay.setAttribute('aria-pressed', String(isRest));
    }
    if (els.restDayCard) {
      els.restDayCard.hidden = !isRest;
    }
  }

  function toggleRestDay() {
    if (state.restDays[currentDate]) {
      delete state.restDays[currentDate];
      showToast(`Descanso quitado (${formatShortDate(currentDate)})`);
    } else {
      state.restDays[currentDate] = true;
      showToast(`Descanso marcado (${formatShortDate(currentDate)})`);
    }
    playMetallicClick(true);
    saveState();
    renderRestDayState();
    renderCoachBanner();
    renderWeekView();
    renderHistoryView();
  }

  function renderFatigueControls() {
    for (const btn of els.recoveryBtns) {
      const val = btn.dataset.recovery;
      const selected = val === currentSessionRecovery;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    }
    if (els.recoveryJoints) {
      els.recoveryJoints.checked = Boolean(currentSessionJointPain);
    }
  }

  function persistCurrentEdits() {
    if (currentSessionId) {
      const idx = state.sessions.findIndex((s) => s.id === currentSessionId);
      if (idx !== -1) {
        state.sessions[idx] = {
          ...state.sessions[idx],
          date: currentDate,
          split: currentSplit,
          notes: currentSessionNotes,
          recovery: normalizeRecovery(currentSessionRecovery),
          jointPain: Boolean(currentSessionJointPain),
          exercises: currentExercises.map((ex) => normalizeExercise({ ...ex })),
          updatedAt: new Date().toISOString(),
        };
        delete state.drafts[sessionKey(currentDate, currentSplit)];
        saveState();
        renderHeader();
        renderSessionStatusBadge();
        renderDraftsBar();
        return;
      }
    }

    const key = sessionKey(currentDate, currentSplit);
    const hasContent = currentExercises.length > 0 || currentSessionNotes.trim() !== '';
    if (hasContent) {
      state.drafts[key] = {
        date: currentDate,
        split: currentSplit,
        notes: currentSessionNotes,
        recovery: normalizeRecovery(currentSessionRecovery),
        jointPain: Boolean(currentSessionJointPain),
        exercises: currentExercises.map((ex) => normalizeExercise({ ...ex })),
        updatedAt: new Date().toISOString(),
      };
    } else {
      delete state.drafts[key];
    }
    saveState();
    renderSessionStatusBadge();
    renderDraftsBar();
  }

  function saveCurrentSession() {
    if (inlineInputDebounceTimer) {
      clearTimeout(inlineInputDebounceTimer);
      inlineInputDebounceTimer = null;
    }

    if (currentExercises.length === 0) {
      showToast('Añade al menos un ejercicio antes de guardar');
      return;
    }

    const planned = currentExercises.reduce((sum, ex) => sum + getSeries(ex).length, 0);
    if (countSessionSets(currentExercises) === 0 && planned > 0) {
      if (!confirm(`No has marcado ninguna serie como hecha.\n\n¿Dar por hechas las ${planned}?\n(Pulsa Cancelar para volver y marcarlas con ✓.)`)) return;
      for (const ex of currentExercises) {
        getSeries(ex).forEach((set, i) => {
          fillSet(ex, i);
          set.done = true;
        });
      }
    }
    for (const ex of currentExercises) {
      if (!ex.quickLog) updateSummary(ex, true);
    }
    const activeExercises = currentExercises.map((ex) => normalizeExercise({ ...ex }));
    const total = countSessionSets(activeExercises);
    const unmarked = activeExercises.reduce((sum, ex) => sum + getSeries(ex).filter((set) => !set.done).length, 0);

    const existingIdx = currentSessionId
      ? state.sessions.findIndex((s) => s.id === currentSessionId)
      : state.sessions.findIndex((s) => s.date === currentDate && s.split === currentSplit);

    const record = {
      id: existingIdx !== -1 ? state.sessions[existingIdx].id : uid('ses'),
      date: currentDate,
      split: currentSplit,
      notes: (els.sessionNotes ? els.sessionNotes.value : currentSessionNotes).trim(),
      recovery: normalizeRecovery(currentSessionRecovery),
      jointPain: Boolean(currentSessionJointPain),
      exercises: activeExercises,
      updatedAt: new Date().toISOString(),
    };

    if (existingIdx !== -1) {
      state.sessions[existingIdx] = record;
    } else {
      state.sessions.push(record);
    }

    currentSessionId = record.id;
    currentSessionNotes = record.notes;
    delete state.drafts[sessionKey(currentDate, currentSplit)];
    const saved = saveState();

    renderExercises();
    updateSessionTotalSets();
    renderHeader();
    renderSessionStatusBadge();
    renderDraftsBar();
    renderCoachBanner();
    renderLastSessionHint();
    renderWeekView();
    renderHistoryView();
    if (!saved) return;
    playSaveChord();
    const saveRect = els.btnSaveSession?.getBoundingClientRect();
    spawnSparks(
      saveRect ? saveRect.left + saveRect.width / 2 : null,
      saveRect ? saveRect.top + saveRect.height / 2 : null,
      44
    );
    showToast(
      unmarked > 0
        ? `Sesión guardada con ${total} series (${unmarked} sin marcar no cuentan)`
        : `Sesión guardada · ${total} series directas`,
      { duration: 4000 }
    );
  }

  function clearCurrentSession() {
    const hasContent = currentExercises.length > 0 || currentSessionNotes.trim() !== '';
    if (currentSessionId) {
      if (!confirm('Esta sesión ya está GUARDADA. ¿Seguro que quieres vaciar sus ejercicios?\n(Se guardará una copia automática antes de limpiar.)')) {
        return;
      }
      if (!backupOrConfirm('Antes de limpiar sesión')) return;
    } else if (hasContent && !confirm('¿Limpiar los ejercicios de esta sesión en pantalla?')) {
      return;
    }

    currentExercises = [];
    currentSessionNotes = '';
    currentSessionRecovery = '';
    currentSessionJointPain = false;
    if (els.sessionNotes) els.sessionNotes.value = '';

    if (currentSessionId) {
      persistCurrentEdits();
    } else {
      delete state.drafts[sessionKey(currentDate, currentSplit)];
      saveState();
    }

    renderFatigueControls();
    renderSupersetBar();
    renderExercises();
    renderQuickSetsList();
    updateQuickCleanButton();
    updateSessionTotalSets();
    renderSessionStatusBadge();
    renderDraftsBar();
    renderCoachBanner();
    renderHeader();
    showToast('Sesión limpiada');
  }

  function updateSessionTotalSets() {
    if (!els.sessionTotalSets) return;
    els.sessionTotalSets.textContent = String(countSessionSets(currentExercises));
  }

  function renderLastSessionHint() {
    if (!els.lastSessionHint) return;
    const previous = state.sessions
      .filter((s) => s.split === currentSplit && s.date < currentDate)
      .sort((a, b) => b.date.localeCompare(a.date))[0];

    const splitMeta = getSplitById(currentSplit);
    if (!previous) {
      els.lastSessionHint.innerHTML = `Sin sesión previa de <strong>${escapeHtml(splitMeta.label)}</strong>. ${
        (splitMeta.exercises || []).length === 0
          ? 'Añade ejercicios libres para este día.'
          : 'Plantilla base cargada según tu rutina.'
      }`;
      return;
    }

    const total = countSessionSets(previous.exercises);
    const top = previous.exercises
      .filter((ex) => ex.sets > 0)
      .slice(0, 3)
      .map((ex) => {
        const w = ex.weight ? ` ${pesoText(ex.weight)} kg` : '';
        return `${escapeHtml(ex.name)} (${ex.sets}s${w})`;
      })
      .join(' · ');

    els.lastSessionHint.innerHTML = `Última <strong>${escapeHtml(getSplitById(previous.split).label)}</strong> (${escapeHtml(formatShortDate(previous.date))}): <strong>${total} series</strong>${top ? ` — ${top}` : ''}`;
  }

  // ---------------------------------------------------------------------------
  // Log Mode (Por ejercicios / Modo rápido)
  // ---------------------------------------------------------------------------
  function isEmptyTemplate(ex) {
    return !ex.quickLog && !String(ex.weight || '').trim() && countDone(ex) === 0;
  }

  function updateQuickCleanButton() {
    if (!els.btnStartQuickClean) return;
    const hasEmptyTemplate = currentExercises.some(isEmptyTemplate);
    els.btnStartQuickClean.hidden = !(logMode === 'quick' && hasEmptyTemplate);
  }

  function startQuickClean() {
    const emptyTemplate = currentExercises.filter(isEmptyTemplate);
    if (emptyTemplate.length === 0) {
      updateQuickCleanButton();
      return;
    }
    if (!confirm(`¿Quitar ${emptyTemplate.length} ejercicio(s) de plantilla sin peso para empezar el Modo rápido desde 0?`)) {
      return;
    }
    currentExercises = currentExercises.filter((ex) => !isEmptyTemplate(ex));
    persistCurrentEdits();
    renderExercises();
    renderQuickSetsList();
    renderSupersetBar();
    updateQuickCleanButton();
    updateSessionTotalSets();
    renderHeader();
    showToast('Plantilla limpia · modo rápido desde 0');
  }

  function setLogMode(mode, shouldSave = true) {
    logMode = mode === 'quick' ? 'quick' : 'exercises';
    state.logMode = logMode;
    for (const btn of els.logModeBtns) {
      const active = btn.dataset.logMode === logMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    const isQuick = logMode === 'quick';
    if (els.exerciseList) els.exerciseList.hidden = isQuick;
    if (els.btnAddExercise) els.btnAddExercise.hidden = isQuick;
    if (els.btnCopyPrevLoads) els.btnCopyPrevLoads.hidden = isQuick;
    if (els.quickSetsPanel) els.quickSetsPanel.hidden = !isQuick;
    updateQuickCleanButton();
    if (isQuick) {
      renderQuickSetsList();
    } else {
      renderExercises();
    }
    if (shouldSave) saveState();
  }

  function renderQuickSetsList() {
    if (!els.quickSetsList) return;

    const orderedMuscles = [
      ...DEFAULT_MUSCLES.filter((m) => isPriorityMuscle(m.id)),
      ...DEFAULT_MUSCLES.filter((m) => !isPriorityMuscle(m.id)),
    ];

    els.quickSetsList.innerHTML = orderedMuscles
      .map((m) => {
        const isPriority = isPriorityMuscle(m.id);
        const target = getMuscleTarget(m.id);
        let baseSets = 0;
        let quickSets = 0;
        for (const ex of currentExercises) {
          if (ex.muscle !== m.id) continue;
          const s = countDone(ex);
          if (ex.quickLog) quickSets += s;
          else baseSets += s;
        }
        const total = baseSets + quickSets;
        const classes = ['quick-muscle-row'];
        if (isPriority) classes.push('is-priority');
        if (total > 0) classes.push('has-sets');

        const breakdown = baseSets > 0 && quickSets > 0
          ? ` · ${baseSets}+${quickSets}`
          : baseSets > 0
          ? ' · en ejercicios'
          : '';

        return `
          <div class="${classes.join(' ')}" data-quick-muscle="${m.id}">
            <div class="quick-muscle-info">
              <div class="quick-muscle-name">${isPriority ? ICON_STAR : ''}${escapeHtml(m.name)}</div>
              <div class="quick-muscle-meta mono">Obj. ${target.min}–${target.max}${breakdown}</div>
            </div>
            <div class="sets-stepper" aria-label="Series directas ${escapeHtml(m.name)}">
              ${baseSets > 0 ? `<button type="button" class="btn btn-ghost btn-sm quick-view-btn" data-quick-action="view" title="Ver ejercicios">Ver</button>` : ''}
              <button type="button" class="stepper-btn" data-quick-action="dec" aria-label="Restar serie de ${escapeHtml(m.name)}" ${quickSets === 0 ? 'disabled' : ''}>−</button>
              <span class="sets-value mono" data-role="quick-total">${total}</span>
              <button type="button" class="stepper-btn" data-quick-action="inc" aria-label="Sumar serie de ${escapeHtml(m.name)}">+</button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function adjustQuickSets(muscleId, delta) {
    const muscle = getMuscleById(muscleId);
    if (!muscle) return;
    let quickEntry = currentExercises.find((ex) => ex.muscle === muscleId && ex.quickLog);
    const win = getStatsWindowForDate(currentDate);

    if (delta > 0) {
      const prevStats = computeRangeStats(win.startDate, win.endDate);
      const prevMuscleTotal = prevStats.byMuscle[muscleId] || 0;
      const target = getMuscleTarget(muscleId);

      if (quickEntry) {
        quickEntry.sets = Math.min(20, quickEntry.sets + 1);
      } else {
        quickEntry = normalizeExercise({
          id: uid('ex'),
          name: `Series rápidas · ${muscle.name}`,
          muscle: muscleId,
          sets: 1,
          weight: '',
          reps: '',
          rir: '1',
          superset: false,
          notes: 'Registro rápido',
          quickLog: true,
        });
        currentExercises.push(quickEntry);
      }
      playMetallicClick(true);
      updateSessionTotalSets();
      persistCurrentEdits();
      renderQuickSetsList();
      renderHeader();
      updateQuickCleanButton();

      const nextStats = computeRangeStats(win.startDate, win.endDate);
      const nextMuscleTotal = nextStats.byMuscle[muscleId] || 0;
      if (prevMuscleTotal < target.min && nextMuscleTotal >= target.min && nextMuscleTotal <= target.max) {
        showToast(`${muscle.name} en rango óptimo`);
      }
    } else if (delta < 0 && quickEntry) {
      quickEntry.sets = Math.max(0, quickEntry.sets - 1);
      if (quickEntry.sets === 0) {
        currentExercises = currentExercises.filter((ex) => ex.id !== quickEntry.id);
      }
      playMetallicClick(false);
      updateSessionTotalSets();
      persistCurrentEdits();
      renderQuickSetsList();
      renderHeader();
      updateQuickCleanButton();
    }
  }

  // ---------------------------------------------------------------------------
  // Superset Guided Flow (#superset-bar)
  // ---------------------------------------------------------------------------
  function getAdjacentSupersetPairs() {
    const pairs = [];
    for (let i = 0; i < currentExercises.length - 1; i++) {
      if (currentExercises[i].superset && currentExercises[i + 1].superset) {
        pairs.push({ idxA: i, idxB: i + 1, a: currentExercises[i], b: currentExercises[i + 1] });
        i++; // skip paired second element
      }
    }
    return pairs;
  }

  function renderSupersetBar() {
    if (!els.supersetBar) return;
    const pairs = getAdjacentSupersetPairs();
    if (pairs.length === 0) {
      els.supersetBar.hidden = true;
      els.supersetBar.innerHTML = '';
      return;
    }

    els.supersetBar.hidden = false;
    const first = pairs[0];
    const isInverted = first.a.muscle === 'triceps' && first.b.muscle === 'biceps';
    const pairSummary = pairs
      .map((p) => `${escapeHtml(p.a.name)} + ${escapeHtml(p.b.name)}`)
      .join(' · ');

    els.supersetBar.innerHTML = `
      <div class="superset-bar-info">
        <strong>Biserie detectada:</strong> ${pairSummary}
        ${isInverted ? '<span class="superset-tip">· Recomendado empezar por bíceps</span>' : ''}
      </div>
      <div class="superset-bar-actions">
        <button type="button" class="btn btn-primary btn-sm" data-superset-action="round">Ronda: 25 s → 2:00</button>
        <button type="button" class="btn btn-ghost btn-sm" data-superset-action="t120">2:00 aislado</button>
        <button type="button" class="btn btn-ghost btn-sm" data-superset-action="t180">3:00 básico</button>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Exercise List Rendering + Progression Chips
  // ---------------------------------------------------------------------------
  function buildExerciseProgressionHtml(ex, prevMatch) {
    if (ex.quickLog) return '';
    const parts = [];
    if (prevMatch) {
      const day = escapeHtml(formatShortDate(prevMatch.date));
      parts.push(
        `<button type="button" class="prev-copy-btn" data-action="copy-prev" title="Copiar kilos, repeticiones y RIR del ${day}">${ICON_REPEAT} Igual que el ${day}</button>`
      );
    }
    const trend = computeTrendMeta(ex, prevMatch);
    if (trend) {
      parts.push(`<span class="trend-chip ${trend.cls}" data-role="trend-chip">${escapeHtml(trend.label)}</span>`);
    } else {
      parts.push('<span class="trend-chip" data-role="trend-chip" hidden></span>');
    }
    const repWarn = getRepWarningText(ex);
    if (repWarn) {
      parts.push(`<span class="rep-warn" data-role="rep-warn">${escapeHtml(repWarn)}</span>`);
    } else {
      parts.push('<span class="rep-warn" data-role="rep-warn" hidden></span>');
    }
    return `<div class="exercise-prog-row">${parts.join('')}</div>`;
  }

  function updateCardProgressionUI(card, ex) {
    const prevMatch = findPreviousExercise(ex.name, ex.muscle, currentDate);
    const trendEl = card.querySelector('[data-role="trend-chip"]');
    if (trendEl) {
      const trend = computeTrendMeta(ex, prevMatch);
      trendEl.classList.remove('is-up', 'is-eq', 'is-down');
      if (trend) {
        trendEl.hidden = false;
        trendEl.classList.add(trend.cls);
        trendEl.textContent = trend.label;
      } else {
        trendEl.hidden = true;
        trendEl.textContent = '';
      }
    }
    const warnEl = card.querySelector('[data-role="rep-warn"]');
    if (warnEl) {
      const repWarn = getRepWarningText(ex);
      if (repWarn) {
        warnEl.hidden = false;
        warnEl.textContent = repWarn;
      } else {
        warnEl.hidden = true;
        warnEl.textContent = '';
      }
    }
  }

  function loadSetsDone() {
    try {
      const saved = JSON.parse(localStorage.getItem(SETS_DONE_KEY));
      if (saved && Date.now() - saved.at < 24 * 60 * 60 * 1000) return saved.done || {};
    } catch { /* sin marcas previas */ }
    return {};
  }

  function withSeries(ex, doneCount) {
    const next = normalizeExercise({ ...ex });
    if (!next.quickLog && !next.series) next.series = fromSummary(next, doneCount);
    return next;
  }

  function getPrevious(ex) {
    return findPreviousExercise(ex.name, ex.muscle, currentDate)?.ex;
  }

  // Lo que no has escrito vale lo que se ve en gris.
  function fillSet(ex, i, suggestion = suggestSet(ex, i, getPrevious(ex))) {
    const set = ex.series[i];
    set.kg ??= suggestion.kg;
    set.reps ??= suggestion.reps;
  }

  function findNextPending(fromIdx = -1) {
    const pending = (ex) => getSeries(ex).some((set) => !set.done);
    return currentExercises.slice(fromIdx + 1).find(pending) || currentExercises.find(pending) || null;
  }

  function renderSetsProgress() {
    if (!els.exerciseList) return;
    for (const card of els.exerciseList.querySelectorAll('[data-ex-id]')) {
      const ex = currentExercises.find((item) => item.id === card.dataset.exId);
      if (!ex) continue;
      const done = countDone(ex);
      const planned = getSeries(ex).length;
      const complete = planned > 0 && done === planned;
      const open = ex.id === openExerciseId;
      card.classList.toggle('is-open', open);
      card.classList.toggle('is-complete', complete);
      card.querySelector('[data-action="toggle"]').setAttribute('aria-expanded', String(open));
      card.querySelector('.exercise-body').hidden = !open;
      card.querySelector('[data-role="sets-count"]').textContent = ex.quickLog
        ? `${ex.sets} ${ex.sets === 1 ? 'serie' : 'series'}`
        : `${done}/${planned}`;
      renderBarbell(card.querySelector('[data-role="barbell"]'), done, planned);
    }
  }

  /* Cada serie hecha mete un disco por lado; con todas, la barra queda cargada y cerrada. */
  function renderBarbell(el, done, planned) {
    const key = `${done}/${planned}`;
    if (!el || el.dataset.sets === key) return;
    const added = el.dataset.sets && done > Number(el.dataset.sets.split('/')[0]);
    el.dataset.sets = key;
    const step = Math.min(10, 70 / Math.max(1, planned));
    const plates = Array.from({ length: planned }, (_, i) => {
      const cls = i >= done ? 'plate is-empty' : i === done - 1 && added ? 'plate is-new' : 'plate';
      return `<rect class="${cls}" x="${(37 + i * step).toFixed(1)}" y="2" width="${(step - 2).toFixed(1)}" height="24" rx="1.5"/>`;
    }).join('');
    const side = `<rect class="bar" x="32" y="12" width="${(9 + planned * step).toFixed(1)}" height="4"/><rect class="collar" x="32" y="8" width="3" height="12" rx="1"/>${plates}`;
    const half = 44 + planned * step;
    el.innerHTML = `<svg viewBox="${-half} 0 ${half * 2} 28" width="${half * 2}" height="28"><rect class="grip" x="-32" y="12.5" width="64" height="3"/><g>${side}</g><g transform="scale(-1 1)">${side}</g></svg>`;
  }

  function openExercise(id, scroll = false) {
    openExerciseId = id;
    renderSetsProgress();
    if (!scroll || !id) return;
    const card = els.exerciseList.querySelector(`[data-ex-id="${CSS.escape(id)}"]`);
    card?.scrollIntoView({ block: 'nearest' });
    card?.querySelector('.set-check[aria-pressed="false"]')?.focus({ preventScroll: true });
  }

  function kgText(value) {
    return value === null ? '' : String(value).replace('.', ',');
  }

  function buildSetRowsHtml(ex) {
    const prev = getPrevious(ex);
    const name = escapeHtml(ex.name);
    return ex.series
      .map((set, i) => {
        const suggestion = suggestSet(ex, i, prev);
        const n = i + 1;
        return `
          <div class="set-row" role="group" aria-label="Serie ${n}" data-set-idx="${i}">
            <span class="set-num mono" aria-hidden="true">${n}</span>
            <div class="big-stepper">
              <button type="button" data-action="step-kg" data-dir="-1" aria-label="Bajar 2,5 kg en la serie ${n}">−</button>
              <input type="text" inputmode="decimal" autocomplete="off" maxlength="7" data-field="kg" aria-label="Kilos, serie ${n} de ${name}" value="${escapeHtml(kgText(set.kg))}" placeholder="${escapeHtml(kgText(suggestion.kg) || '—')}">
              <button type="button" data-action="step-kg" data-dir="1" aria-label="Subir 2,5 kg en la serie ${n}">+</button>
            </div>
            <div class="big-stepper">
              <button type="button" data-action="step-reps" data-dir="-1" aria-label="Bajar repeticiones en la serie ${n}">−</button>
              <input type="text" inputmode="numeric" autocomplete="off" maxlength="7" data-field="reps" aria-label="Repeticiones, serie ${n} de ${name}" value="${escapeHtml(set.reps ?? '')}" placeholder="${escapeHtml(suggestion.reps ?? '—')}">
              <button type="button" data-action="step-reps" data-dir="1" aria-label="Subir repeticiones en la serie ${n}">+</button>
            </div>
            <button type="button" class="set-check" data-action="check" aria-label="Serie ${n} hecha" aria-pressed="${set.done}">${ICON_CHECK}</button>
          </div>
        `;
      })
      .join('');
  }

  // Actualiza las filas sin rehacerlas, para no perder el foco ni cerrar el teclado.
  function refreshSetRows(card, ex) {
    const prev = getPrevious(ex);
    for (const row of card.querySelectorAll('[data-set-idx]')) {
      const i = Number(row.dataset.setIdx);
      const set = ex.series[i];
      const suggestion = suggestSet(ex, i, prev);
      const kg = row.querySelector('[data-field="kg"]');
      const reps = row.querySelector('[data-field="reps"]');
      if (kg !== document.activeElement) kg.value = kgText(set.kg);
      if (reps !== document.activeElement) reps.value = set.reps ?? '';
      kg.placeholder = kgText(suggestion.kg) || '—';
      reps.placeholder = String(suggestion.reps ?? '—');
      row.querySelector('.set-check').setAttribute('aria-pressed', String(set.done));
    }
  }

  function syncSets(card, ex) {
    if (!ex.quickLog) {
      updateSummary(ex, Boolean(currentSessionId));
      refreshSetRows(card, ex);
    }
    updateCardProgressionUI(card, ex);
    updateQuickCleanButton();
    updateSessionTotalSets();
  }

  function commitSets(card, ex) {
    syncSets(card, ex);
    persistCurrentEdits();
    renderHeader();
  }

  function toggleSet(card, ex, exIdx, i) {
    const set = ex.series[i];
    if (set.done) {
      set.done = false;
      playMetallicClick(false);
      commitSets(card, ex);
      return;
    }
    fillSet(ex, i);
    const win = getStatsWindowForDate(currentDate);
    const muscleTotal = () => computeRangeStats(win.startDate, win.endDate).byMuscle[ex.muscle] || 0;
    const totalBefore = muscleTotal();
    set.done = true;
    playMetallicClick(true);
    commitSets(card, ex);

    const target = getMuscleTarget(ex.muscle);
    const totalNow = muscleTotal();
    if (totalBefore < target.min && totalNow >= target.min && totalNow <= target.max) {
      const rect = card.getBoundingClientRect();
      spawnSparks(rect.left + rect.width / 2, rect.top + rect.height / 2, 28);
      showToast(`${getMuscleById(ex.muscle).name} en rango óptimo`);
    }
    if (currentDate !== getTodayLocalISO()) return; // corregir otro día no arranca el descanso

    const isPending = (item) => getSeries(item).some((x) => !x.done);
    const pair = getAdjacentSupersetPairs().find((p) => p.idxA === exIdx || p.idxB === exIdx);
    const partner = pair && (pair.idxA === exIdx ? pair.b : pair.a);
    const partnerPending = Boolean(partner) && isPending(partner);
    if (pair && pair.idxA === exIdx && partnerPending) {
      setTimerPreset(25, true, 'Transición biserie');
    } else {
      setTimerPreset(timerChosenSec || (isCompoundExercise(ex) ? 180 : 120), true);
    }
    if (partnerPending) {
      openExercise(partner.id, true);
      return;
    }
    if (isPending(ex)) return;
    const next = findNextPending(exIdx);
    if (next) {
      showToast(`${ex.name}: terminado`, {
        actionLabel: 'Siguiente',
        duration: 6000,
        onAction: () => openExercise(next.id, true),
      });
    } else if (!currentSessionId) {
      showToast('Todas las series hechas', { actionLabel: 'Terminar', duration: 6000, onAction: saveCurrentSession });
    }
  }

  function stepSet(ex, i, field, dir) {
    const set = ex.series[i];
    const suggestion = suggestSet(ex, i, getPrevious(ex));
    if (field === 'kg') {
      const next = (set.kg ?? suggestion.kg ?? 0) + dir * 2.5;
      set.kg = Math.round(Math.max(0, next) * 100) / 100 || null;
    } else {
      set.reps = Math.max(1, (lowReps(set.reps) ?? suggestion.reps ?? 0) + dir);
    }
  }

  function renderExercises() {
    if (!els.exerciseList) return;

    if (currentExercises.length === 0) {
      els.exerciseList.innerHTML = `
        <div class="empty-state">
          <p>No hay ejercicios todavía en esta sesión.</p>
          <p class="muted">Pulsa <strong>«+ Añadir ejercicio»</strong> para empezar.</p>
        </div>
      `;
      return;
    }

    const pairs = getAdjacentSupersetPairs();
    const pairedIndices = new Set();
    for (const p of pairs) {
      pairedIndices.add(p.idxA);
      pairedIndices.add(p.idxB);
    }

    els.exerciseList.innerHTML = currentExercises
      .map((ex, idx) => {
        const muscle = getMuscleById(ex.muscle);
        const isPriority = isPriorityMuscle(ex.muscle);
        const classes = ['exercise-card'];
        if (isPriority) classes.push('is-priority');
        if (ex.superset) classes.push('is-superset');
        if (pairedIndices.has(idx)) classes.push('superset-pair');
        if (ex.quickLog) classes.push('is-quick-log');

        const rirOptionsHtml = RIR_OPTIONS.map(
          (r) => `<option value="${r}" ${ex.rir === r ? 'selected' : ''}>${r === 'F' ? 'Fallo' : `RIR ${r}`}</option>`
        ).join('');

        const prevMatch = ex.quickLog ? null : findPreviousExercise(ex.name, ex.muscle, currentDate);
        const prev = prevMatch?.ex;
        const prevText = prev && prev.weight
          ? `Última vez: ${escapeHtml(prev.sets)} × ${repsText(prev.reps)} con ${pesoText(prev.weight)} kg`
          : '';

        return `
          <article class="${classes.join(' ')}" data-ex-id="${escapeHtml(ex.id)}">
            <button type="button" class="exercise-toggle" data-action="toggle" aria-expanded="false">
              <span class="exercise-info">
                <span class="exercise-name" role="heading" aria-level="3">${escapeHtml(ex.name)}</span>
                <span class="exercise-sub">${isPriority ? ICON_STAR : ''}${escapeHtml(muscle.name)}${ex.superset ? ' · Biserie' : ''}${ex.quickLog ? ' · Rápido' : ''}${prevText ? `. ${prevText}` : ''}</span>
              </span>
              ${ex.quickLog ? '' : '<span class="barbell" data-role="barbell" aria-hidden="true"></span>'}
              <span class="exercise-count mono" data-role="sets-count"></span>
            </button>

            <div class="exercise-body" hidden>
            ${ex.quickLog ? '' : `
              <div class="set-head" aria-hidden="true"><span></span><span>Kg</span><span>Reps</span><span></span></div>
              <div class="set-rows" data-role="set-rows">${buildSetRowsHtml(ex)}</div>
            `}

            <div class="exercise-extra">
              ${buildExerciseProgressionHtml(ex, prevMatch)}
              <div class="exercise-actions">
                <button type="button" class="btn-icon" data-action="edit" aria-label="Editar ${escapeHtml(ex.name)}" title="Editar">${ICON_EDIT}</button>
                <button type="button" class="btn-icon btn-icon-danger" data-action="delete" aria-label="Borrar ${escapeHtml(ex.name)}" title="Borrar">${ICON_TRASH}</button>
              </div>
            </div>

            <div class="exercise-card-controls">
              <div class="sets-stepper" role="group" aria-label="Series directas">
                <button type="button" class="stepper-btn" data-action="dec-sets" aria-label="Restar serie">−</button>
                <span class="sets-value mono" data-role="sets-value">${ex.quickLog ? ex.sets : ex.series.length}</span><span class="sets-unit">series</span>
                <button type="button" class="stepper-btn" data-action="inc-sets" aria-label="Sumar serie">+</button>
              </div>
              <select class="rir-select" data-field="rir" aria-label="RIR">${rirOptionsHtml}</select>
            </div>

            ${ex.notes ? `<p class="exercise-notes">${escapeHtml(ex.notes)}</p>` : ''}
            </div>
          </article>
        `;
      })
      .join('');

    if (openExerciseId !== null && !currentExercises.some((ex) => ex.id === openExerciseId)) {
      openExerciseId = findNextPending()?.id;
    }
    renderSetsProgress();
  }

  function copyPreviousLoadsAll() {
    let filled = 0;
    for (const ex of currentExercises) {
      if (ex.quickLog) continue;
      const prev = findPreviousExercise(ex.name, ex.muscle, currentDate);
      if (!prev) continue;
      const before = JSON.stringify(ex.series);
      ex.series.forEach((set, i) => {
        if (!set.done) fillSet(ex, i, suggestSet(ex, i, prev.ex));
      });
      const changed = JSON.stringify(ex.series) !== before;
      if (changed) updateSummary(ex, Boolean(currentSessionId));
      if (changed) filled++;
    }
    if (filled === 0) {
      showToast('No hay campos vacíos con referencia previa');
      return;
    }
    playMetallicClick(true);
    persistCurrentEdits();
    renderExercises();
    updateQuickCleanButton();
    showToast(`Cargas previas copiadas en ${filled} ejercicio${filled === 1 ? '' : 's'}`);
  }

  // ---------------------------------------------------------------------------
  // Exercise Dialog (Add / Edit)
  // ---------------------------------------------------------------------------
  function populateMuscleSelect() {
    if (!els.exMuscle) return;
    els.exMuscle.innerHTML = DEFAULT_MUSCLES.map(
      (m) => `<option value="${m.id}">${escapeHtml(m.name)}${isPriorityMuscle(m.id) ? ' (prioridad)' : ''}</option>`
    ).join('');
  }

  let exerciseFilter = ''; // músculo elegido en el buscador; vacío = todos

  function ownExercises() {
    const saved = [...getExerciseIndex().values()].map((list) => list[0].ex);
    return [...saved, ...getSplits().flatMap((s) => s.exercises)].map(({ name, muscle }) => ({ name, muscle }));
  }

  function renderExerciseResults(open = true) {
    els.exFinder.hidden = !open;
    if (!open) return;
    const query = els.exName.value;
    els.exFilters.innerHTML = [{ id: '', name: 'Todos' }, ...DEFAULT_MUSCLES].map((m) => `
      <button type="button" class="ex-filter" data-ex-filter="${m.id}" aria-pressed="${m.id === exerciseFilter}">${escapeHtml(m.name)}</button>`).join('');
    const found = searchExercises(query, { muscle: exerciseFilter, own: ownExercises() });
    els.exResults.innerHTML = found.map((ex) => `
      <button type="button" class="ex-result" data-ex-name="${escapeHtml(ex.name)}" data-ex-muscle="${escapeHtml(ex.muscle)}">
        <span>${escapeHtml(ex.name)}</span><small>${ex.own ? 'Tuyo · ' : ''}${escapeHtml(getMuscleById(ex.muscle).name)}</small>
      </button>`).join('') || `<p class="ex-empty">No está en la lista. Puedes guardarlo como «${escapeHtml(query.trim())}» y elegir su músculo abajo.</p>`;
    els.exResults.scrollTop = 0;
  }

  function openExerciseDialog(exercise = null) {
    if (!els.dialog) return;
    populateMuscleSelect();
    // Al editar, las series, los kilos y las repeticiones se cambian en la propia tarjeta.
    for (const input of [els.exSets, els.exWeight, els.exReps]) {
      const field = input?.closest('.form-field');
      if (field) field.hidden = Boolean(exercise) && !(exercise.quickLog && input === els.exSets);
    }

    if (exercise) {
      editingExerciseId = exercise.id;
      if (els.dialogTitle) els.dialogTitle.textContent = 'Editar ejercicio';
      if (els.exName) els.exName.value = exercise.name;
      if (els.exMuscle) els.exMuscle.value = exercise.muscle;
      if (els.exSets) els.exSets.value = String(exercise.sets);
      if (els.exRir) els.exRir.value = exercise.rir;
      if (els.exSuperset) els.exSuperset.checked = Boolean(exercise.superset);
      if (els.exNotes) els.exNotes.value = exercise.notes || '';
    } else {
      editingExerciseId = null;
      if (els.dialogTitle) els.dialogTitle.textContent = 'Añadir ejercicio';
      if (els.exName) els.exName.value = '';
      if (els.exMuscle) els.exMuscle.value = currentSplit === 'B' ? 'biceps' : 'espalda';
      if (els.exSets) els.exSets.value = '3';
      if (els.exWeight) els.exWeight.value = '';
      if (els.exReps) els.exReps.value = '10';
      if (els.exRir) els.exRir.value = '1';
      if (els.exSuperset) els.exSuperset.checked = false;
      if (els.exNotes) els.exNotes.value = '';
    }

    exerciseFilter = '';
    renderExerciseResults(!exercise);
    openDialog(els.dialog);
    // En el móvil, abrir el teclado taparía la lista.
    if (window.matchMedia('(hover: hover)').matches) setTimeout(() => els.exName?.focus(), 40);
  }

  function closeExerciseDialog() {
    closeDialog(els.dialog);
    editingExerciseId = null;
  }

  function handleSaveExercise(e) {
    if (e) e.preventDefault();
    const name = els.exName ? els.exName.value.trim() : '';
    if (!name) {
      showToast('Escribe el nombre del ejercicio');
      els.exName?.focus();
      return;
    }

    const prev = editingExerciseId
      ? currentExercises.find((item) => item.id === editingExerciseId)
      : null;

    const kg = toNumber(els.exWeight?.value);
    const reps = toNumber(els.exReps?.value);
    if (!prev && ((els.exWeight?.value.trim() && kg === null) || (els.exReps?.value.trim() && reps === null))) {
      showToast('Kilos y repeticiones deben ser un número');
      (kg === null && els.exWeight?.value.trim() ? els.exWeight : els.exReps)?.focus();
      return;
    }

    const payload = normalizeExercise({
      ...prev,
      id: editingExerciseId || uid('ex'),
      name,
      muscle: els.exMuscle ? els.exMuscle.value : 'espalda',
      sets: prev && !prev.quickLog ? prev.sets : els.exSets ? els.exSets.value : 3,
      rir: els.exRir ? els.exRir.value : '1',
      superset: els.exSuperset ? els.exSuperset.checked : false,
      notes: els.exNotes ? els.exNotes.value.trim() : '',
      quickLog: Boolean(prev?.quickLog),
    });
    if (!prev) {
      payload.series = Array.from({ length: payload.sets }, () => ({ kg, reps: toReps(reps), done: false }));
      updateSummary(payload, Boolean(currentSessionId));
    }

    if (editingExerciseId) {
      const idx = currentExercises.findIndex((item) => item.id === editingExerciseId);
      if (idx !== -1) {
        currentExercises[idx] = payload;
      }
      showToast('Ejercicio actualizado');
    } else {
      currentExercises.push(payload);
      openExerciseId = payload.id;
      showToast('Ejercicio añadido');
    }

    closeExerciseDialog();
    persistCurrentEdits();
    renderSupersetBar();
    renderExercises();
    renderQuickSetsList();
    updateQuickCleanButton();
    updateSessionTotalSets();
    renderHeader();
  }

  // ---------------------------------------------------------------------------
  // Rest Timer (with 2-phase superset chaining)
  // ---------------------------------------------------------------------------
  function formatTime(sec) {
    const safe = Math.max(0, Math.floor(sec));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function renderTimer() {
    const isDone = !timerRunning && timerRemaining === 0;
    if (els.timerLabel) {
      els.timerLabel.textContent = timerPhaseLabel;
    }
    if (els.timerDisplay) {
      els.timerDisplay.textContent = formatTime(timerRemaining);
      els.timerDisplay.classList.toggle('is-running', timerRunning);
      els.timerDisplay.classList.toggle('is-done', isDone);
    }
    if (els.timerBar) {
      els.timerBar.classList.toggle('is-running', timerRunning);
      els.timerBar.classList.toggle('is-done', isDone);
    }
    if (els.timerToggle) {
      els.timerToggle.textContent = timerRunning
        ? 'Pausar'
        : timerRemaining > 0 && timerRemaining < timerDuration ? 'Seguir' : 'Descansar';
    }
    for (const btn of els.timerPresets) {
      const val = parseInt(btn.dataset.timer, 10);
      btn.classList.toggle('is-active', val === timerDuration);
    }
  }

  function stopTimer(keepQueue = false) {
    timerRunning = false;
    timerEndAt = null;
    rememberTimer();
    updateWakeLock();
    if (!keepQueue) {
      timerQueueNext = null;
      timerPhaseLabel = 'Descanso';
    }
    if (timerIntervalId) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
    renderTimer();
  }

  function startTimer() {
    if (timerRemaining <= 0) {
      timerRemaining = timerDuration;
    }
    timerRunning = true;
    timerEndAt = Date.now() + timerRemaining * 1000;
    rememberTimer();
    updateWakeLock();
    if (timerIntervalId) clearInterval(timerIntervalId);

    timerIntervalId = setInterval(() => {
      const left = Math.ceil((timerEndAt - Date.now()) / 1000);
      if (left <= 0) {
        if (timerQueueNext && timerQueueNext > 0) {
          const nextSec = timerQueueNext;
          timerQueueNext = null;
          timerDuration = nextSec;
          timerRemaining = nextSec;
          timerPhaseLabel = 'Descanso biserie';
          playGentleBeep();
          if (navigator.vibrate) {
            try { navigator.vibrate([100, 60, 100]); } catch { /* ignore */ }
          }
          showToast('¡Cambia al 2º ejercicio! Descanso 2:00 en marcha');
          startTimer();
          return;
        }
        timerRemaining = 0;
        stopTimer(false);
        playGentleBeep();
        if (navigator.vibrate) {
          try { navigator.vibrate([120, 80, 120]); } catch { /* ignore */ }
        }
        showToast('Descanso terminado · ¡a por la siguiente serie!');
        return;
      }
      timerRemaining = left;
      renderTimer();
    }, 200);

    renderTimer();
  }

  // El descanso en marcha sobrevive a una recarga de la app.
  function rememberTimer() {
    try {
      if (timerRunning) {
        localStorage.setItem(TIMER_KEY, JSON.stringify({
          endAt: timerEndAt, duration: timerDuration, label: timerPhaseLabel, next: timerQueueNext,
        }));
      } else {
        localStorage.removeItem(TIMER_KEY);
      }
    } catch { /* sin almacenamiento, el temporizador sigue en memoria */ }
  }

  function restoreTimer() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(TIMER_KEY)); } catch { /* ignorar */ }
    const left = saved ? Math.ceil((saved.endAt - Date.now()) / 1000) : 0;
    if (!(left > 0 && left <= 3600)) {
      rememberTimer();
      return;
    }
    timerDuration = clampInt(saved.duration, 5, 600, 90);
    timerRemaining = left;
    timerPhaseLabel = String(saved.label || 'Descanso');
    timerQueueNext = saved.next || null;
    startTimer();
  }

  // Mantiene la pantalla encendida mientras corre el descanso.
  async function updateWakeLock() {
    if (!timerRunning) {
      wakeLock?.release().catch(() => {});
      wakeLock = null;
      return;
    }
    if (!navigator.wakeLock || document.visibilityState !== 'visible' || (wakeLock && !wakeLock.released)) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!timerRunning || (wakeLock && !wakeLock.released)) lock.release().catch(() => {});
      else wakeLock = lock;
    } catch { /* batería baja o navegador sin permiso */ }
  }

  function addRest(seconds) {
    const wasDone = timerRemaining === 0;
    timerRemaining = Math.min(3600, timerRemaining + seconds);
    if (timerRunning || wasDone) startTimer();
    else renderTimer();
  }

  function toggleTimer() {
    if (timerRunning) {
      stopTimer(true);
    } else {
      startTimer();
    }
  }

  function setTimerPreset(seconds, autoStart = false, phaseLabel = 'Descanso', queueNext = null) {
    const val = clampInt(seconds, 5, 600, 90);
    timerDuration = val;
    timerRemaining = val;
    timerPhaseLabel = phaseLabel;
    timerQueueNext = queueNext;
    stopTimer(true);
    if (autoStart) startTimer();
    else renderTimer();
  }

  function resetTimer() {
    timerRemaining = timerDuration;
    stopTimer(false);
    renderTimer();
  }

  function startSupersetRound() {
    setTimerPreset(25, true, 'Transición biserie', 120);
    playMetallicClick(true);
    showToast('Biserie: 25 s de transición → 2:00 de descanso');
  }

  // ---------------------------------------------------------------------------
  // Weekly View + Cycle Summary + Regional Coverage + Pelland Ref
  // ---------------------------------------------------------------------------
  function renderMonthCalendar(win) {
    if (!els.monthCalendar) return;
    const year = calendarMonthDate.getFullYear();
    const month = calendarMonthDate.getMonth();
    if (els.monthLabel) {
      els.monthLabel.textContent = `${MONTH_LONG[month]} ${year}`;
    }

    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;
    const todayISO = getTodayLocalISO();

    const sessionsByDate = {};
    for (const s of state.sessions) {
      if (!sessionsByDate[s.date]) sessionsByDate[s.date] = [];
      sessionsByDate[s.date].push(s);
    }

    const draftDates = new Set();
    for (const d of Object.values(state.drafts || {})) {
      if (hasNonEmptyDraft(d)) draftDates.add(d.date);
    }

    const cells = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push('<span class="cal-day is-empty" aria-hidden="true"></span>');
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      const iso = toLocalISO(d);
      const daySessions = sessionsByDate[iso] || [];
      const hasSession = daySessions.length > 0;
      const hasDraft = !hasSession && draftDates.has(iso);
      const isRest = Boolean(state.restDays[iso]);
      const isInWindow = win && iso >= win.startISO && iso <= win.endISO;

      const classes = ['cal-day'];
      if (isInWindow) classes.push('is-in-window');
      if (hasSession) classes.push('has-session');
      if (isRest) classes.push('is-rest');
      if (iso === todayISO) classes.push('is-today');
      if (iso === currentDate) classes.push('is-selected');

      let badge = '';
      if (hasSession) {
        const splitCode = daySessions[0].split === 'C' ? 'E' : daySessions[0].split.slice(0, 2);
        badge = `<span class="cal-badge mono">${daySessions.length > 1 ? `${daySessions.length}x` : escapeHtml(splitCode)}</span>`;
      } else if (isRest) {
        badge = '<span class="cal-badge mono">D</span>';
      } else if (hasDraft) {
        badge = '<span class="cal-badge mono">·</span>';
      }

      const title = hasSession
        ? `${formatShortDate(iso)}: ${daySessions.length} sesión(es)`
        : hasDraft
        ? `${formatShortDate(iso)}: borrador pendiente`
        : isRest
        ? `${formatShortDate(iso)}: descanso`
        : `${formatShortDate(iso)}: sin registro`;

      cells.push(
        `<button type="button" class="${classes.join(' ')}" data-cal-iso="${iso}" title="${escapeHtml(title)} · Toca para abrir" aria-label="${escapeHtml(title)}"><span class="cal-num mono">${day}</span>${badge}</button>`
      );
    }

    els.monthCalendar.innerHTML = cells.join('');
  }

  function renderMuscleCardHtml(m, stats) {
    const actual = stats.byMuscle[m.id] || 0;
    const target = getMuscleTarget(m.id);
    const isPriority = isPriorityMuscle(m.id);
    let statusClass = 'is-ok';
    let statusLabel = 'En rango';

    if (actual < target.min) {
      statusClass = 'is-low';
      statusLabel = 'Bajo';
    } else if (actual > target.max) {
      statusClass = 'is-high';
      statusLabel = 'Alto';
    }

    const scaleMax = Math.max(target.max, actual, 1);
    const pct = Math.min(100, Math.round((actual / scaleMax) * 100));

    return `
      <article class="muscle-card ${isPriority ? 'is-priority' : ''} ${actual ? '' : 'is-empty'}">
        <div class="muscle-card-head">
          <div class="muscle-title">
            ${isPriority ? `<span class="priority-star" role="img" aria-label="Prioridad">${ICON_STAR}</span>` : ''}
            <span>${escapeHtml(m.name)}</span>
          </div>
          <div class="muscle-meta">
            <span class="muscle-count mono">${actual} / ${target.min}–${target.max}</span>
            <span class="status-pill ${statusClass}">${statusLabel}</span>
          </div>
        </div>
        <div class="progress-track" role="progressbar" aria-valuenow="${actual}" aria-valuemin="0" aria-valuemax="${scaleMax}">
          <div class="progress-fill ${statusClass}" style="width: ${pct}%"></div>
        </div>
      </article>
    `;
  }

  function renderCycleSummaryBar(win, stats) {
    if (!els.cycleSummaryBar) return;

    const prioIds = Array.isArray(state.profile?.priorityIds) ? state.profile.priorityIds : [];
    const prioInRange = prioIds.filter((id) => {
      const t = getMuscleTarget(id);
      const a = stats.byMuscle[id] || 0;
      return a >= t.min && a <= t.max;
    }).length;

    // Progression ↑ / ↓ across window sessions
    let upCount = 0;
    let downCount = 0;
    for (const s of stats.sessions) {
      for (const ex of s.exercises) {
        if (ex.quickLog) continue;
        const prev = findPreviousExercise(ex.name, ex.muscle, s.date);
        const trend = computeTrendMeta(ex, prev);
        if (trend?.dir === 'up') upCount++;
        else if (trend?.dir === 'down') downCount++;
      }
    }

    // Rest days & A->B overlaps inside window
    let restCount = 0;
    let overlapCount = 0;
    for (let i = 0; i < 7; i++) {
      const iso = toLocalISO(addDays(win.startDate, i));
      if (state.restDays[iso]) restCount++;
      const daySessions = stats.sessions.filter((s) => s.date === iso);
      if (daySessions.length > 0) {
        const allEx = daySessions.flatMap((s) => s.exercises);
        if (isOverlapDay(iso, allEx, daySessions[0].split)) {
          overlapCount++;
        }
      }
    }

    // Fatigue alerts
    const orderedSessions = [...stats.sessions].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (a.updatedAt || '').localeCompare(b.updatedAt || '');
    });
    let consecutiveFatigue = false;
    let streak = 0;
    for (const s of orderedSessions) {
      if (s.recovery === 'tocado' || s.jointPain) {
        streak++;
        if (streak >= 2) {
          consecutiveFatigue = true;
          break;
        }
      } else {
        streak = 0;
      }
    }

    const rirFailHighMuscles = [];
    for (const m of DEFAULT_MUSCLES) {
      const actual = stats.byMuscle[m.id] || 0;
      const t = getMuscleTarget(m.id);
      if (actual > Math.max(t.max, 0) || actual > 20) {
        const hasZeroOrFail = stats.sessions.some((s) =>
          s.exercises.some((ex) => ex.sets > 0 && ex.muscle === m.id && (ex.rir === '0' || ex.rir === 'F'))
        );
        if (hasZeroOrFail) rirFailHighMuscles.push(m.name);
      }
    }

    const alerts = [];
    if (consecutiveFatigue) {
      alerts.push('2+ sesiones seguidas en «Tocado» o con molestia articular: valora recortar 1–2 series o descargar ligero.');
    }
    if (rirFailHighMuscles.length > 0) {
      alerts.push(`Alto volumen a RIR 0/F en ${rirFailHighMuscles.join(', ')}: sube a RIR 1–2 para frenar fatiga.`);
    }

    els.cycleSummaryBar.innerHTML = `
      <div class="cycle-pills">
        <span class="cycle-pill">Prioridades <strong>${prioInRange}/${prioIds.length}</strong></span>
        <span class="cycle-pill">Progresión <strong class="mono">↑${upCount} / ↓${downCount}</strong></span>
        <span class="cycle-pill">Descansos <strong>${restCount}</strong></span>
        <span class="cycle-pill">Solapes A→B <strong>${overlapCount}</strong></span>
      </div>
      ${alerts.length > 0 ? `<div class="cycle-alerts">${alerts.map((a) => `<p class="fatigue-alert-line">${escapeHtml(a)}</p>`).join('')}</div>` : ''}
    `;
  }

  function renderRegionalCoverage(stats) {
    if (!els.regionalCoverage) return;
    const exercises = stats.sessions
      .flatMap((s) => s.exercises)
      .filter((ex) => !ex.quickLog && clampInt(ex.sets, 0, 20, 0) > 0);

    const rowsHtml = REGIONAL_CHECKS.map((group) => {
      const mEx = exercises.filter((ex) => ex.muscle === group.muscle);
      const pills = group.points
        .map((pt) => {
          const hit = mEx.some((ex) => pt.re.test(ex.name) && (!pt.excludeRe || !pt.excludeRe.test(ex.name)));
          return `<span class="cov-pill ${hit ? 'is-hit' : ''}">${escapeHtml(pt.label)}</span>`;
        })
        .join('');
      return `
        <div class="cov-row">
          <span class="cov-label">${escapeHtml(group.title)}</span>
          <div class="cov-pills">${pills}</div>
        </div>
      `;
    }).join('');

    els.regionalCoverage.innerHTML = `
      <div class="section-head">
        <h3 class="chart-title">Zonas trabajadas</h3>
      </div>
      <div class="cov-grid">${rowsHtml}</div>
    `;
  }

  function renderPellandReference(stats) {
    if (!els.pellandRefBody) return;
    const pechoDir = stats.byMuscle.pecho || 0;
    const espaldaDir = stats.byMuscle.espalda || 0;

    const rows = [
      { name: 'Bíceps', id: 'biceps', direct: stats.byMuscle.biceps || 0, indirect: +(espaldaDir * 0.5).toFixed(1), from: 'Espalda' },
      { name: 'Tríceps', id: 'triceps', direct: stats.byMuscle.triceps || 0, indirect: +(pechoDir * 0.5).toFixed(1), from: 'Pecho' },
      { name: 'Deltoide anterior', id: 'deltoide_ant', direct: stats.byMuscle.deltoide_ant || 0, indirect: +(pechoDir * 0.5).toFixed(1), from: 'Pecho' },
      { name: 'Deltoide posterior', id: 'deltoide_post', direct: stats.byMuscle.deltoide_post || 0, indirect: +(espaldaDir * 0.5).toFixed(1), from: 'Espalda' },
    ];

    const warnings = [];
    if (espaldaDir >= getMuscleTarget('espalda').max && (stats.byMuscle.biceps || 0) >= getMuscleTarget('biceps').max) {
      warnings.push('Espalda y bíceps en el techo semanal: vigila fatiga en flexores de codo.');
    }
    if (pechoDir >= getMuscleTarget('pecho').max && (stats.byMuscle.deltoide_ant || 0) >= getMuscleTarget('deltoide_ant').max) {
      warnings.push('Pecho y deltoide anterior en el techo semanal: revisa molestia de hombro.');
    }

    els.pellandRefBody.innerHTML = `
      <p class="section-meta">Solo informativo (0,5× indirecta según Pelland et al. 2026). <strong>NO suma</strong> a KPIs, gráficos ni Rango de Forja.</p>
      <div class="pelland-rows">
        ${rows
          .map((r) => {
            const totalRef = +(r.direct + r.indirect).toFixed(1);
            return `
              <div class="pelland-row">
                <span class="pelland-name">${escapeHtml(r.name)}</span>
                <span class="pelland-val mono">${r.direct} dir. + ~${r.indirect} (${escapeHtml(r.from)}) = <strong>${totalRef}</strong></span>
              </div>
            `;
          })
          .join('')}
      </div>
      ${warnings.length > 0 ? `<div class="pelland-warns">${warnings.map((w) => `<p class="fatigue-alert-line">⚠️ ${escapeHtml(w)}</p>`).join('')}</div>` : ''}
    `;
  }

  // ---------------------------------------------------------------------------
  // Tu cuerpo: fuerza y volumen de cada músculo sobre la figura
  // ---------------------------------------------------------------------------
  const VOLUME_LABELS = ['Sin series', 'Por debajo', 'En objetivo', 'Por encima'];
  let bodyMode = ''; // vacío hasta que se elige: fuerza si hay peso corporal
  let bodyMuscle = '';
  let bodyFormOpen = false;
  let bodyVolume = {};

  function renderBody(byMuscle = bodyVolume) {
    const card = $('#body-card');
    if (!card) return;
    bodyVolume = byMuscle;
    const { bodyWeight, sex } = state.profile;
    const known = Boolean(bodyWeight && sex);
    const mode = bodyMode || (known ? 'fuerza' : 'volumen');
    const strengthMode = mode === 'fuerza';
    const figures = $('#body-figures');
    if (!figures.childElementCount) figures.innerHTML = MUSCULOS.bodyHtml();

    const strength = MUSCULOS.muscleStrength(
      state.sessions,
      { bodyWeight, sex, sinceISO: toLocalISO(addDays(new Date(), -MUSCULOS.RECENT_DAYS)) },
      { getSeries, lowReps }
    );
    const rows = DEFAULT_MUSCLES.map((m) => {
      const sets = byMuscle[m.id] || 0;
      const target = getMuscleTarget(m.id);
      const volume = MUSCULOS.volumeState(sets, target);
      const s = strength[m.id];
      return strengthMode
        ? { m, sets, target, s, tone: s ? `f${s.level}` : 'none', text: s ? MUSCULOS.LEVELS[s.level] : 'Sin datos', order: s ? -s.score : 9 }
        : { m, sets, target, s, tone: `v${volume}`, text: `${sets} de ${target.min}–${target.max}`, order: sets / Math.max(1, target.min) };
    }).sort((a, b) => a.order - b.order);
    if (!rows.some((r) => r.m.id === bodyMuscle)) bodyMuscle = '';

    const showForm = strengthMode && (!known || bodyFormOpen);
    const form = $('#body-form');
    if (form.hidden === showForm) {
      form.hidden = !showForm;
      if (showForm) {
        $('#body-weight').value = bodyWeight ? kgText(bodyWeight) : '';
        $('#body-sex').value = sex;
      }
    }
    card.classList.toggle('needs-weight', strengthMode && !known);
    for (const btn of card.querySelectorAll('[data-body-mode]')) btn.setAttribute('aria-pressed', String(btn.dataset.bodyMode === mode));
    const tones = Object.fromEntries(rows.map((r) => [r.m.id, r.tone]));
    for (const path of figures.querySelectorAll('.body-muscle')) {
      path.dataset.tone = tones[path.dataset.muscle];
      path.classList.toggle('is-selected', path.dataset.muscle === bodyMuscle);
    }
    const legend = strengthMode ? MUSCULOS.LEVELS.map((t, i) => [`f${i}`, t]) : VOLUME_LABELS.map((t, i) => [`v${i}`, t]);
    $('#body-legend').innerHTML = legend.map(([tone, text]) => `<li><i data-tone="${tone}"></i>${text}</li>`).join('');
    $('#body-list').innerHTML = rows.map((r) => `
      <button type="button" class="body-row" data-body-muscle="${r.m.id}" aria-pressed="${r.m.id === bodyMuscle}">
        <i data-tone="${r.tone}" aria-hidden="true"></i><span>${escapeHtml(r.m.name)}</span><span class="body-row-value">${r.text}</span>
      </button>`).join('');
    $('#body-detail').innerHTML = bodyMuscle
      ? bodyMuscleHtml(rows.find((r) => r.m.id === bodyMuscle), known)
      : bodySummaryHtml(rows, strengthMode);
    $('#body-note').innerHTML = strengthMode && known
      ? `Comparado con ${sex === 'f' ? 'mujeres' : 'hombres'} de ${kgText(bodyWeight)} kg. Es orientativo: cada máquina pesa distinto. <button type="button" class="link-btn" data-body-edit>Cambiar peso</button>`
      : '';
  }

  function bodySummaryHtml(rows, strengthMode) {
    const names = (list) => list.map((r) => r.m.name.toLowerCase()).join(', ');
    if (strengthMode) {
      const rated = rows.filter((r) => r.s);
      if (rated.length < 2) return '<p>Marca series con peso y aquí verás tus puntos fuertes y flojos.</p>';
      const n = Math.min(3, Math.floor(rated.length / 2));
      return `<p><strong>Más fuerte:</strong> ${names(rated.slice(0, n))}.</p><p><strong>Más flojo:</strong> ${names(rated.slice(-n).reverse())}.</p>`;
    }
    const low = rows.filter((r) => r.sets < r.target.min && !OPTIONAL_MUSCLE_IDS.has(r.m.id));
    const high = rows.filter((r) => r.sets > r.target.max);
    return `<p>${low.length ? `<strong>Te falta volumen en:</strong> ${names(low.slice(0, 4))}${low.length > 4 ? ` y ${low.length - 4} más` : ''}.` : '<strong>Todos los músculos principales llegan a su mínimo.</strong>'}</p>${high.length ? `<p><strong>Te pasas en:</strong> ${names(high)}.</p>` : ''}`;
  }

  function bodyMuscleHtml({ m, sets, target, s }, known) {
    const week = `<p>En estos 7 días: ${sets} ${sets === 1 ? 'serie' : 'series'}, con objetivo de ${target.min} a ${target.max}.</p>`;
    let text = '';
    if (s) {
      const load = s.body ? (s.kg ? `con ${kgText(s.kg)} kg de lastre` : 'con tu peso') : `con ${kgText(s.kg)} kg`;
      text = `<p>Tu mejor marca: ${escapeHtml(s.name)}, ${s.reps} ${s.reps === 1 ? 'repetición' : 'repeticiones'} ${load} (${formatShortDate(s.date)}).</p>`
        + (s.nextKg === null ? '' : `<p>Te faltan unos ${kgText(Math.max(0.5, roundHalf(s.nextKg - s.e1rm)))} kg en tu máximo a una repetición para ${MUSCULOS.LEVELS[s.level + 1]}.</p>`);
    } else if (known) {
      const options = (EXERCISE_LIBRARY[m.id] || []).filter((name) => MUSCULOS.findLift(name)).slice(0, 3);
      text = options.length
        ? `<p>Sin marcas en los últimos 6 meses. Cuentan, por ejemplo: ${options.map(escapeHtml).join(', ')}.</p>`
        : '<p>Aún no hay con qué comparar este músculo.</p>';
    }
    return `<h3 class="body-detail-title">${escapeHtml(m.name)}${s ? `<span>${MUSCULOS.LEVELS[s.level]}</span>` : ''}</h3>${text}${week}`;
  }

  function bindBody() {
    const card = $('#body-card');
    if (!card) return;
    card.addEventListener('click', (e) => {
      const target = e.target.closest('[data-body-mode], [data-body-muscle], [data-muscle], [data-body-edit]');
      if (!target) return;
      const id = target.dataset.bodyMuscle || target.dataset.muscle;
      if (target.dataset.bodyMode) {
        bodyMode = target.dataset.bodyMode;
        bodyFormOpen = false;
      } else if (id) bodyMuscle = bodyMuscle === id ? '' : id;
      else bodyFormOpen = true;
      renderBody();
      // La lista se ha rehecho: el teclado sigue donde estaba.
      if (target.dataset.bodyMuscle) card.querySelector(`[data-body-muscle="${id}"]`)?.focus({ preventScroll: true });
      if (target.matches('[data-body-edit]')) $('#body-weight').focus();
    });
    $('#body-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const weight = toNumber($('#body-weight').value);
      const sex = $('#body-sex').value;
      if (!(weight >= 30 && weight <= 300)) {
        showToast('Escribe tu peso en kilos, entre 30 y 300');
        $('#body-weight').focus();
        return;
      }
      if (!sex) {
        showToast('Elige con quién comparar');
        $('#body-sex').focus();
        return;
      }
      state.profile = { ...state.profile, bodyWeight: weight, sex };
      touchConfigTimestamp();
      saveState();
      bodyMode = 'fuerza';
      bodyFormOpen = false;
      renderBody();
    });
  }

  // ---------------------------------------------------------------------------
  // Tu progreso: series y tonelaje de las últimas 8 semanas, en total y por músculo
  // ---------------------------------------------------------------------------
  let progressMetric = 'series';
  let progressMuscle = ''; // vacío: todos
  let progressEndISO = '';

  function renderProgress(endISO = progressEndISO) {
    const card = $('#progress-card');
    if (!card) return;
    progressEndISO = endISO;
    const byKilos = progressMetric === 'kilos';
    const all = PROGRESO.weekBlocks(state.sessions, endISO, { getSeries, lowReps, countDone });
    const running = endISO > getTodayLocalISO(); // semana natural a medias: se ve, pero no se juzga
    const valuesOf = (id) => all.map((b) => (id ? b.byMuscle[id] : b.total)?.[progressMetric] || 0);
    const trendOf = (values) => PROGRESO.trend(running ? values.slice(0, -1) : values, byKilos ? 0 : 1);
    const amount = (n) => (byKilos
      ? n >= 1000 ? `${kgText(Math.round(n / 100) / 10)} t` : `${Math.round(n)} kg`
      : `${n} ${n === 1 ? 'serie' : 'series'}`);
    const heights = (values) => {
      const max = Math.max(1, ...values);
      return values.map((v) => (v > 0 ? Math.max(3, Math.round((v / max) * 100)) : 0));
    };

    const muscles = DEFAULT_MUSCLES.map((m) => ({ m, values: valuesOf(m.id) })).filter((x) => x.values.some(Boolean));
    if (!muscles.some((x) => x.m.id === progressMuscle)) progressMuscle = '';
    const values = valuesOf(progressMuscle);
    const judgedOf = (v) => v.at(running ? -2 : -1);
    const t = trendOf(values);
    for (const btn of card.querySelectorAll('[data-progress-metric]')) btn.setAttribute('aria-pressed', String(btn.dataset.progressMetric === progressMetric));

    const what = progressMuscle ? getMuscleById(progressMuscle).name : 'Todo el cuerpo';
    const when = running ? 'la última semana completa' : 'estos 7 días';
    const mean = t && (t.weeks === 1 ? 'la semana anterior' : `tu media de las ${t.weeks} semanas anteriores`);
    $('#progress-verdict').innerHTML = `<span>${escapeHtml(what)}</span> ${t
      ? `<strong>${{ up: 'Subes', eq: 'Te mantienes', down: 'Bajas' }[t.dir]}</strong> ${amount(judgedOf(values))} en ${when}, ${t.dir === 'eq' ? `parecido a ${mean}` : `un ${Math.abs(t.pct)} % ${t.dir === 'up' ? 'más' : 'menos'} que ${mean}`}.`
      : 'Con dos semanas de entrenos verás aquí si subes, te mantienes o bajas.'}`;

    const chart = $('#progress-chart');
    const h = heights(values);
    const day = (iso) => `${Number(iso.slice(8))}/${Number(iso.slice(5, 7))}`;
    chart.setAttribute('aria-label', `${what}, ${byKilos ? 'tonelaje' : 'series'} cada 7 días. ${all.map((b, i) => `Hasta el ${day(b.endISO)}: ${amount(values[i])}`).join('. ')}.`);
    chart.innerHTML = all.map((b, i) => `
      <div class="progress-col"><span class="progress-plot"><b>${values[i] ? (byKilos ? kgText(Math.round(values[i] / 100) / 10) : values[i]) : ''}</b><i style="--h:${h[i] / 100}"></i></span><small>${day(b.endISO)}</small></div>`).join('');

    const missing = (progressMuscle ? all.at(-1).byMuscle[progressMuscle] : all.at(-1).total)?.sinDatos || 0;
    $('#progress-note').textContent = byKilos
      ? `En toneladas: kilos por repeticiones. ${missing ? `${missing === 1 ? 'Una serie sin kilos o repeticiones no suma' : `${missing} series sin kilos o repeticiones no suman`} en los últimos 7 días. ` : ''}Si cambias de ejercicio, el tonelaje cambia aunque rindas igual.`
      : `Cada barra son 7 días, hasta la fecha de abajo.${running ? ' La última semana aún no ha acabado.' : ''}`;

    $('#progress-muscles').innerHTML = muscles.map(({ m, values: v }) => {
      const mt = trendOf(v);
      const word = mt ? { up: `↑ ${mt.pct} %`, eq: '= Igual', down: `↓ ${Math.abs(mt.pct)} %` }[mt.dir] : '';
      return `
      <button type="button" class="progress-muscle" data-progress-muscle="${m.id}" aria-pressed="${m.id === progressMuscle}">
        <span>${escapeHtml(m.name)}</span>
        <span class="progress-mini" aria-hidden="true">${heights(v).map((x) => `<i style="height:${x}%"></i>`).join('')}</span>
        <small>${amount(judgedOf(v))}</small><small>${word}</small>
      </button>`;
    }).join('');
  }

  function bindProgress() {
    $('#progress-card')?.addEventListener('click', (e) => {
      const target = e.target.closest('[data-progress-metric], [data-progress-muscle]');
      if (!target) return;
      const id = target.dataset.progressMuscle;
      if (id) progressMuscle = progressMuscle === id ? '' : id;
      else progressMetric = target.dataset.progressMetric;
      renderProgress();
      if (id) $(`[data-progress-muscle="${id}"]`)?.focus({ preventScroll: true });
    });
  }

  function renderWeekView() {
    for (const btn of els.windowModeBtns) {
      const active = btn.dataset.windowMode === state.windowMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    const win = getActiveWindowRange();
    selectedWeekMonday = getMondayOfWeek(weekAnchorDate);

    if (els.weekRangeLabel) {
      els.weekRangeLabel.textContent = formatDateRange(win.startDate, win.endDate);
    }

    const stats = computeRangeStats(win.startDate, win.endDate);
    const cycleDaysGoal = clampInt(state.profile?.cycleDays, 2, 7, 4);

    renderBody(stats.byMuscle);
    renderProgress(win.endISO);
    if (els.kpiTotalSets) els.kpiTotalSets.textContent = String(stats.totalSets);
    if (els.kpiSessions) els.kpiSessions.textContent = `${stats.sessionCount} / ${cycleDaysGoal}`;
    if (els.kpiPrioritySets) els.kpiPrioritySets.textContent = String(stats.prioritySets);

    // Forge Rank XP capped at target.max per muscle (anti-junk volume)
    const cappedSets = DEFAULT_MUSCLES.reduce(
      (sum, m) => sum + Math.min(stats.byMuscle[m.id] || 0, getMuscleTarget(m.id).max),
      0
    );
    const overflowSets = Math.max(0, stats.totalSets - cappedSets);

    const rank = FORGE_RANKS.find((r) => cappedSets >= r.min && cappedSets <= r.max) || FORGE_RANKS[0];
    if (els.rankBadge) els.rankBadge.textContent = rank.badge;
    if (els.rankTitle) els.rankTitle.textContent = rank.title;
    const overflowNote = overflowSets > 0 ? ` (+${overflowSets} sobre el máx no suman XP)` : '';

    if (rank.nextMin !== null) {
      const span = Math.max(1, rank.nextMin - rank.min);
      const pct = Math.min(100, Math.round(((cappedSets - rank.min) / span) * 100));
      const remaining = Math.max(0, rank.nextMin - cappedSets);
      if (els.rankXpLabel) els.rankXpLabel.textContent = `${cappedSets} / ${rank.nextMin} XP`;
      if (els.rankProgressFill) els.rankProgressFill.style.width = `${pct}%`;
      if (els.rankNextHint) els.rankNextHint.textContent = `Faltan ${remaining} series para subir de rango${overflowNote}`;
    } else {
      if (els.rankXpLabel) els.rankXpLabel.textContent = `${cappedSets} XP · MAX`;
      if (els.rankProgressFill) els.rankProgressFill.style.width = '100%';
      if (els.rankNextHint) els.rankNextHint.textContent = `Rango máximo alcanzado en estos 7 días. Mantén la sobrecarga${overflowNote}`;
    }

    if (els.weekDaysStrip) {
      const todayISO = getTodayLocalISO();
      els.weekDaysStrip.innerHTML = Array.from({ length: 7 }, (_, idx) => {
        const d = addDays(win.startDate, idx);
        const letter = WEEKDAY_LETTER_BY_JS[d.getDay()];
        const iso = toLocalISO(d);
        const sets = stats.daysWithSession[iso] || 0;
        const isRest = Boolean(state.restDays[iso]);
        const classes = ['day-dot'];
        if (sets > 0) classes.push('has-session');
        if (isRest) classes.push('is-rest');
        if (iso === todayISO) classes.push('is-today');
        if (iso === currentDate) classes.push('is-selected');
        const subText = isRest && sets === 0 ? 'D' : sets > 0 ? `${sets}s` : String(d.getDate());
        const titleNote = isRest
          ? `${formatShortDate(iso)}: descanso${sets > 0 ? ` (${sets} series)` : ''}`
          : `${formatShortDate(iso)}: ${sets} series`;
        return `
          <button type="button" class="${classes.join(' ')}" data-day-iso="${iso}" title="${escapeHtml(titleNote)} · Toca para editar" aria-label="${escapeHtml(titleNote)}">
            <span class="day-letter">${letter}</span>
            <span class="day-num mono">${subText}</span>
          </button>
        `;
      }).join('');
    }

    renderMonthCalendar(win);
    renderVolumeCharts(stats);
    renderCycleSummaryBar(win, stats);
    renderRegionalCoverage(stats);
    renderPellandReference(stats);

    if (els.weeklyMuscles) {
      els.weeklyMuscles.innerHTML = BASE_MUSCLES.map((m) => renderMuscleCardHtml(m, stats)).join('');
    }
    if (els.weeklyOptionalMuscles) {
      els.weeklyOptionalMuscles.innerHTML = `
        <div class="section-head optional-head">
          <h3 class="chart-title">Opcionales</h3>
          <span class="section-meta">No cuentan en el % principal</span>
        </div>
        <div class="weekly-muscles">
          ${OPTIONAL_MUSCLES.map((m) => renderMuscleCardHtml(m, stats)).join('')}
        </div>
      `;
    }
  }

  function renderVolumeCharts(stats) {
    const entries = DEFAULT_MUSCLES
      .map((m) => ({
        id: m.id,
        name: m.name,
        sets: stats.byMuscle[m.id] || 0,
        color: MUSCLE_COLORS[m.id] || '#888888',
      }))
      .filter((e) => e.sets > 0)
      .sort((a, b) => b.sets - a.sets);

    const total = stats.totalSets || 0;
    if (els.pieTotalLabel) {
      els.pieTotalLabel.textContent = `${total} ${total === 1 ? 'serie' : 'series'}`;
    }

    if (els.volumePieChart) {
      const r = 64;
      const cx = 84;
      const cy = 84;
      const strokeWidth = 22;
      const circumference = 2 * Math.PI * r;

      if (total <= 0 || entries.length === 0) {
        els.volumePieChart.innerHTML = `
          <svg viewBox="0 0 168 168" width="168" height="168" aria-hidden="true">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="${strokeWidth}" />
            <text x="${cx}" y="${cy - 4}" text-anchor="middle" class="pie-center-num mono" id="pie-center-num">0</text>
            <text x="${cx}" y="${cy + 14}" text-anchor="middle" class="pie-center-sub">Registra series</text>
          </svg>
        `;
      } else {
        let offset = 0;
        const segments = entries
          .map((e) => {
            const frac = e.sets / total;
            const len = Math.max(1.5, frac * circumference);
            const dashOffset = -offset;
            offset += frac * circumference;
            return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${e.color}" stroke-width="${strokeWidth}" stroke-dasharray="${len.toFixed(2)} ${circumference.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${escapeHtml(e.name)}: ${e.sets} series (${Math.round(frac * 100)}%)</title></circle>`;
          })
          .join('');

        els.volumePieChart.innerHTML = `
          <svg viewBox="0 0 168 168" width="168" height="168" aria-hidden="true">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(148,163,184,0.14)" stroke-width="${strokeWidth}" />
            ${segments}
            <text x="${cx}" y="${cy - 2}" text-anchor="middle" class="pie-center-num mono" id="pie-center-num">${total}</text>
            <text x="${cx}" y="${cy + 15}" text-anchor="middle" class="pie-center-sub">series</text>
          </svg>
        `;
      }
    }

    if (els.volumePieLegend) {
      if (entries.length === 0) {
        els.volumePieLegend.innerHTML = '<li class="muted">Sin series registradas en este periodo.</li>';
      } else {
        els.volumePieLegend.innerHTML = entries
          .map((e) => {
            const pct = total > 0 ? Math.round((e.sets / total) * 100) : 0;
            return `
              <li class="pie-legend-item">
                <span class="pie-swatch" style="background:${e.color}" aria-hidden="true"></span>
                <span class="pie-legend-name">${escapeHtml(e.name)}</span>
                <span class="pie-legend-val mono">${e.sets}s · ${pct}%</span>
              </li>
            `;
          })
          .join('');
      }
    }

    // Compliance % computed strictly over the 10 base muscles
    let okCount = 0;
    let lowCount = 0;
    let highCount = 0;
    let zeroCount = 0;

    for (const m of BASE_MUSCLES) {
      const actual = stats.byMuscle[m.id] || 0;
      const target = getMuscleTarget(m.id);
      if (actual === 0) {
        if (target.min === 0) okCount++;
        else zeroCount++;
      } else if (actual >= target.min && actual <= target.max) {
        okCount++;
      } else if (actual < target.min) {
        lowCount++;
      } else {
        highCount++;
      }
    }

    const totalBase = BASE_MUSCLES.length || 1;
    const compliancePct = Math.round((okCount / totalBase) * 100);
    if (els.compliancePct) {
      els.compliancePct.textContent = `${compliancePct}%`;
    }

    if (els.volumeStatusChart) {
      const okW = (okCount / totalBase) * 100;
      const lowW = (lowCount / totalBase) * 100;
      const highW = (highCount / totalBase) * 100;
      const zeroW = (zeroCount / totalBase) * 100;

      els.volumeStatusChart.innerHTML = `
        <div class="compliance-bar" role="img" aria-label="En rango: ${okCount}, Bajo: ${lowCount}, Alto: ${highCount}, Sin series: ${zeroCount}">
          ${okCount > 0 ? `<div class="compliance-seg is-ok" style="width:${okW.toFixed(1)}%"></div>` : ''}
          ${lowCount > 0 ? `<div class="compliance-seg is-low" style="width:${lowW.toFixed(1)}%"></div>` : ''}
          ${highCount > 0 ? `<div class="compliance-seg is-high" style="width:${highW.toFixed(1)}%"></div>` : ''}
          ${zeroCount > 0 ? `<div class="compliance-seg is-zero" style="width:${zeroW.toFixed(1)}%"></div>` : ''}
        </div>
        <div class="compliance-stats">
          <div class="compliance-stat is-ok"><span class="stat-label">En rango</span><strong class="mono">${okCount}</strong></div>
          <div class="compliance-stat is-low"><span class="stat-label">Bajo</span><strong class="mono">${lowCount}</strong></div>
          <div class="compliance-stat is-high"><span class="stat-label">Alto</span><strong class="mono">${highCount}</strong></div>
          <div class="compliance-stat is-zero"><span class="stat-label">Sin series</span><strong class="mono">${zeroCount}</strong></div>
        </div>
        <p class="section-meta compliance-note">Calculado sobre los 10 músculos base (4 opcionales aparte).</p>
      `;
    }
  }

  // ---------------------------------------------------------------------------
  // Multi-Session Picker for Days with >1 Session
  // ---------------------------------------------------------------------------
  function openMultiSessionPicker(iso, sessions) {
    if (!multiSessionDialogEl) {
      multiSessionDialogEl = document.createElement('dialog');
      multiSessionDialogEl.id = 'multi-session-dialog';
      multiSessionDialogEl.className = 'modal-dialog';
      document.body.appendChild(multiSessionDialogEl);
      multiSessionDialogEl.addEventListener('click', (e) => {
        if (e.target === multiSessionDialogEl) closeDialog(multiSessionDialogEl);
      });
    }

    const itemsHtml = sessions
      .map((s) => {
        const meta = getSplitById(s.split);
        const total = countSessionSets(s.exercises);
        const hasQuick = s.exercises.some((ex) => ex.quickLog);
        return `
          <button type="button" class="btn btn-ghost btn-block multi-session-choice" data-pick-sid="${escapeHtml(s.id)}">
            <span><strong>${escapeHtml(meta.label)}</strong> · ${total} series ${hasQuick ? '<span class="quick-badge">Rápido</span>' : ''}</span>
            ${s.notes ? `<span class="muted">${escapeHtml(s.notes.slice(0, 40))}</span>` : ''}
          </button>
        `;
      })
      .join('');

    multiSessionDialogEl.innerHTML = `
      <div class="dialog-form session-multi-picker">
        <div class="dialog-head">
          <h3 class="dialog-title">Sesiones del ${escapeHtml(formatShortDate(iso))}</h3>
        </div>
        <p class="section-meta">Este día tiene ${sessions.length} sesiones guardadas. Elige cuál abrir:</p>
        <div class="multi-session-list">${itemsHtml}</div>
        <div class="dialog-actions">
          <button type="button" class="btn btn-ghost" data-pick-close="1">Cancelar</button>
        </div>
      </div>
    `;

    multiSessionDialogEl.querySelectorAll('[data-pick-sid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.pickSid;
        closeDialog(multiSessionDialogEl);
        loadSessionById(sid);
        switchTab('hoy');
        playMetallicClick(true);
        showToast(`${formatLongDate(iso)}`);
      });
    });
    multiSessionDialogEl.querySelector('[data-pick-close]')?.addEventListener('click', () => {
      closeDialog(multiSessionDialogEl);
    });

    openDialog(multiSessionDialogEl);
  }

  function handleDayNavigation(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    const savedOnDay = state.sessions.filter((s) => s.date === iso);
    if (savedOnDay.length > 1) {
      openMultiSessionPicker(iso, savedOnDay);
      return;
    }
    if (savedOnDay.length === 1) {
      loadSessionForContext(iso, savedOnDay[0].split);
    } else {
      const draftOnDay = Object.values(state.drafts || {}).find(
        (d) => d.date === iso && hasNonEmptyDraft(d)
      );
      const targetSplit = draftOnDay ? draftOnDay.split : ensureValidCurrentSplit();
      loadSessionForContext(iso, targetSplit);
    }
    switchTab('hoy');
    playMetallicClick(true);
    showToast(`${formatLongDate(iso)}`);
  }

  // ---------------------------------------------------------------------------
  // History View (PR Strip + Enriched <details>)
  // ---------------------------------------------------------------------------
  function renderHistoryView() {
    renderHistoryFilterBar();

    if (els.historyPrStrip) {
      const prs = computeBestPRs().slice(0, 10);
      if (prs.length === 0) {
        els.historyPrStrip.innerHTML = '';
        els.historyPrStrip.hidden = true;
      } else {
        els.historyPrStrip.hidden = false;
        els.historyPrStrip.innerHTML = `
          <div class="pr-strip-head">
            <span class="field-label">Mejores 1RM estimados (Epley)</span>
          </div>
          <div class="pr-strip-scroll">
            ${prs
              .map(
                (p) => `
                  <div class="pr-chip">
                    <strong class="pr-chip-name">${escapeHtml(p.name)}</strong>
                    <span class="pr-chip-val mono">${fmtKg(p.e1rm)} kg</span>
                    <span class="pr-chip-meta mono">${fmtKg(p.weight)}×${escapeHtml(p.reps)} · ${escapeHtml(formatShortDate(p.date))}</span>
                  </div>
                `
              )
              .join('')}
          </div>
        `;
      }
    }

    if (!els.historyList) return;

    const filtered = state.sessions
      .filter((s) => historyFilter === 'all' || s.split === historyFilter)
      .sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });

    const split = historySplitView.matches && filtered.length > 0;
    els.historyList.classList.toggle('is-split', split);

    if (filtered.length === 0) {
      els.historyList.innerHTML = `
        <div class="empty-state">
          <p>No hay sesiones guardadas${historyFilter !== 'all' ? ` del ${escapeHtml(getSplitById(historyFilter).label)}` : ''}.</p>
          <p class="muted">Guarda una sesión en «Hoy» o carga la semana de ejemplo en «Ajustes».</p>
        </div>
      `;
      return;
    }

    let detailHtml = '';
    const selected = split ? filtered.find((s) => s.id === historySelectedId) || filtered[0] : null;

    const cards = filtered
      .slice(0, historyLimit)
      .map((s) => {
        const total = countSessionSets(s.exercises);
        const meta = getSplitById(s.split);
        const quickCount = s.exercises.filter((ex) => ex.quickLog).length;
        const normalCount = s.exercises.length - quickCount;
        const modeBadge = quickCount > 0
          ? `<span class="quick-badge">${normalCount > 0 ? 'Mixta · Rápido' : 'Rápido'}</span>`
          : '';
        if (split && s !== selected) return historyPickHtml(s, meta, modeBadge, total, false);

        const recLabel = s.recovery
          ? `Recuperación: ${s.recovery.charAt(0).toUpperCase() + s.recovery.slice(1)}${s.jointPain ? ' · Molestia articular' : ''}`
          : s.jointPain
          ? 'Molestia articular registrada'
          : '';

        const preview = s.exercises
          .filter((ex) => ex.sets > 0)
          .slice(0, 4)
          .map((ex) => {
            const load = !ex.quickLog && ex.weight ? ` · ${pesoText(ex.weight)}×${repsText(ex.reps)}` : '';
            return `${escapeHtml(ex.name)} <span class="mono">${ex.sets}s${load}</span>`;
          })
          .join(' · ');
        const extraCount = Math.max(0, s.exercises.filter((ex) => ex.sets > 0).length - 4);

        const detailsRows = s.exercises
          .map((ex) => {
            const m = getMuscleById(ex.muscle);
            const loadStr = ex.quickLog
              ? 'Rápido'
              : `${ex.weight ? `${pesoText(ex.weight)} kg` : '—'} × ${repsText(ex.reps)} · RIR ${escapeHtml(ex.rir)}`;
            return `
              <li class="history-detail-row">
                <div>
                  <strong>${escapeHtml(ex.name)}</strong>
                  <span class="muted"> (${escapeHtml(m.name)}${ex.superset ? ' · Biserie' : ''})</span>
                  ${ex.notes ? `<div class="muted history-ex-note">${escapeHtml(ex.notes)}</div>` : ''}
                </div>
                <span class="mono">${ex.sets === 0 ? 'Sin hacer' : `${ex.sets}s · ${loadStr}`}</span>
              </li>
            `;
          })
          .join('');

        const card = `
          <article class="history-card" data-session-id="${escapeHtml(s.id)}" data-split-type="${escapeHtml(s.split)}">
            <div class="history-card-head">
              <div>
                <h3 class="history-date">${escapeHtml(formatLongDate(s.date))}</h3>
                <span class="history-split">${escapeHtml(meta.label)} · ${escapeHtml(meta.subtitle || 'Libre')} ${modeBadge}</span>
              </div>
              <div class="history-total mono">${total} series</div>
            </div>
            ${preview ? `<p class="history-exercises">${preview}${extraCount > 0 ? ` +${extraCount}` : ''}</p>` : ''}
            ${recLabel ? `<p class="muted history-recovery-note">${escapeHtml(recLabel)}</p>` : ''}
            ${s.notes ? `<p class="history-notes">«${escapeHtml(s.notes)}»</p>` : ''}
            <details class="history-details"${split ? ' open' : ''}>
              <summary>Ver detalle completo (${s.exercises.length})</summary>
              <ul class="history-detail-list">${detailsRows}</ul>
            </details>
            <div class="history-actions">
              <button type="button" class="btn btn-ghost btn-sm" data-history-action="load">Cargar / Editar</button>
              <button type="button" class="btn btn-danger btn-sm" data-history-action="delete">Eliminar</button>
            </div>
          </article>
        `;
        if (!split) return card;
        detailHtml = card;
        return historyPickHtml(s, meta, modeBadge, total, true);
      })
      .join('');

    const rest = filtered.length - historyLimit;
    const list = rest > 0
      ? `${cards}<button type="button" class="btn btn-ghost history-more" data-history-more>Ver más antiguos (${rest})</button>`
      : cards;
    els.historyList.innerHTML = split
      ? `<div class="history-picks">${list}</div><div class="history-pane" role="region" aria-label="Entreno elegido">${detailHtml}</div>`
      : list;
  }

  function historyPickHtml(s, meta, modeBadge, total, active) {
    return `
      <button type="button" class="history-card history-pick" data-session-id="${escapeHtml(s.id)}" data-split-type="${escapeHtml(s.split)}" data-history-action="select" aria-current="${active}">
        <span>
          <span class="history-date">${escapeHtml(formatLongDate(s.date))}</span>
          <span class="history-split">${escapeHtml(meta.label)} · ${escapeHtml(meta.subtitle || 'Libre')} ${modeBadge}</span>
        </span>
        <span class="history-total mono">${total} series</span>
      </button>
    `;
  }

  // ---------------------------------------------------------------------------
  // Splits Editor & Sharing (#tpl= / FM1:)
  // ---------------------------------------------------------------------------
  function renderSplitsEditor() {
    if (!els.splitsEditor) return;
    const splits = getSplits();
    els.splitsEditor.innerHTML = splits
      .map(
        (s) => `
          <div class="split-edit-row" data-split-row-id="${escapeHtml(s.id)}">
            <div class="split-edit-info">
              <strong>${escapeHtml(s.label)}</strong>
              <div class="muted">${escapeHtml(s.subtitle || 'Libre')} · ${s.exercises.length} ejercicio${s.exercises.length === 1 ? '' : 's'}</div>
            </div>
            <div class="split-edit-actions">
              <button type="button" class="btn btn-ghost btn-sm" data-split-row-action="edit">Editar</button>
              <button type="button" class="btn btn-ghost btn-sm" data-split-row-action="duplicate" ${splits.length >= MAX_SPLITS ? 'disabled' : ''}>Duplicar</button>
            </div>
          </div>
        `
      )
      .join('');
    if (els.btnAddSplit) {
      els.btnAddSplit.disabled = splits.length >= MAX_SPLITS;
    }
  }

  function renderSplitEditorExercises() {
    if (!els.splitEdExercises || !editingSplitDraft) return;
    if (editingSplitDraft.exercises.length === 0) {
      els.splitEdExercises.innerHTML = '<p class="muted">Sin ejercicios base. Pulsa «+ Añadir ejercicio».</p>';
      return;
    }

    els.splitEdExercises.innerHTML = editingSplitDraft.exercises
      .map((ex, idx) => {
        const muscleOpts = DEFAULT_MUSCLES.map(
          (m) => `<option value="${m.id}" ${ex.muscle === m.id ? 'selected' : ''}>${escapeHtml(m.name)}</option>`
        ).join('');
        const rirOpts = RIR_OPTIONS.map(
          (r) => `<option value="${r}" ${ex.rir === r ? 'selected' : ''}>${r}</option>`
        ).join('');
        return `
          <div class="split-ed-ex-row" data-ed-ex-idx="${idx}">
            <input type="text" class="text-input" data-ed-field="name" value="${escapeHtml(ex.name)}" placeholder="Nombre del ejercicio" maxlength="80">
            <select class="select-input" data-ed-field="muscle">${muscleOpts}</select>
            <input type="number" class="number-input" data-ed-field="sets" min="0" max="20" value="${ex.sets}" title="Series">
            <input type="number" class="number-input" data-ed-field="reps" min="1" max="100" value="${escapeHtml(ex.reps)}" placeholder="10" title="Repeticiones" aria-label="Repeticiones">
            <select class="select-input" data-ed-field="rir" title="RIR">${rirOpts}</select>
            <label class="checkbox-row split-ed-ss" title="Biserie">
              <input type="checkbox" data-ed-field="superset" ${ex.superset ? 'checked' : ''}>
              <span>BS</span>
            </label>
            <button type="button" class="btn-icon btn-icon-danger" data-ed-action="remove" aria-label="Quitar ejercicio">✕</button>
          </div>
        `;
      })
      .join('');
  }

  // Las rutinas antiguas traen rangos ("8-12"): al editarlas quedan en su número más bajo.
  function fixedReps(ex) {
    return String(suggestSet(ex, 0, null).reps ?? '');
  }

  function openSplitEditorDialog(splitObj = null) {
    if (!els.splitEditorDialog) return;
    if (splitObj) {
      editingSplitDraft = {
        isNew: false,
        originalId: splitObj.id,
        id: splitObj.id,
        label: splitObj.label,
        subtitle: splitObj.subtitle || '',
        exercises: (splitObj.exercises || []).map((ex) => normalizeExercise({ ...ex, weight: '', reps: fixedReps(ex) })),
      };
      if (els.splitEditorTitle) els.splitEditorTitle.textContent = `Editar ${splitObj.label}`;
      if (els.splitEdId) {
        els.splitEdId.value = splitObj.id;
        els.splitEdId.readOnly = true;
      }
      if (els.btnSplitEdDelete) {
        els.btnSplitEdDelete.hidden = getSplits().length <= 1;
      }
    } else {
      if (getSplits().length >= MAX_SPLITS) {
        showToast(`Máximo ${MAX_SPLITS} splits`);
        return;
      }
      const nextId = generateUniqueSplitId(`S${getSplits().length + 1}`);
      editingSplitDraft = {
        isNew: true,
        originalId: null,
        id: nextId,
        label: `Día ${nextId}`,
        subtitle: '',
        exercises: [],
      };
      if (els.splitEditorTitle) els.splitEditorTitle.textContent = 'Nuevo split';
      if (els.splitEdId) {
        els.splitEdId.value = nextId;
        els.splitEdId.readOnly = false;
      }
      if (els.btnSplitEdDelete) {
        els.btnSplitEdDelete.hidden = true;
      }
    }

    if (els.splitEdLabel) els.splitEdLabel.value = editingSplitDraft.label;
    if (els.splitEdSubtitle) els.splitEdSubtitle.value = editingSplitDraft.subtitle;
    renderSplitEditorExercises();
    openDialog(els.splitEditorDialog);
  }

  function saveSplitFromEditor(e) {
    if (e) e.preventDefault();
    if (!editingSplitDraft) return;
    const rawId = (els.splitEdId?.value || editingSplitDraft.id || '').trim();
    const label = (els.splitEdLabel?.value || '').trim().slice(0, 32);
    const subtitle = (els.splitEdSubtitle?.value || '').trim().slice(0, 64);

    if (!isValidSplitId(rawId)) {
      showToast('El ID debe ser alfanumérico (máx. 16 caracteres, sin espacios)');
      els.splitEdId?.focus();
      return;
    }
    if (!label) {
      showToast('Escribe un nombre para la rutina');
      els.splitEdLabel?.focus();
      return;
    }

    const splits = getSplits();
    if (editingSplitDraft.isNew && splits.some((s) => s.id.toLowerCase() === rawId.toLowerCase())) {
      showToast(`Ya existe una rutina con ID "${rawId}"`);
      els.splitEdId?.focus();
      return;
    }

    const cleanExercises = editingSplitDraft.exercises
      .filter((ex) => String(ex.name || '').trim() !== '')
      .slice(0, 25)
      .map((ex) => normalizeExercise({ ...ex, weight: '' }));

    const nextObj = { id: rawId, label, subtitle, exercises: cleanExercises };
    if (editingSplitDraft.isNew) {
      splits.push(nextObj);
    } else {
      const idx = splits.findIndex((s) => s.id === editingSplitDraft.originalId);
      if (idx !== -1) splits[idx] = nextObj;
    }

    touchConfigTimestamp();
    saveState();
    editingSplitDraft = null;
    closeDialog(els.splitEditorDialog);
    // Hoy muestra la plantilla mientras no haya nada apuntado: hay que rehacerla.
    if (nextObj.id === currentSplit && !currentSessionId && !state.drafts[sessionKey(currentDate, currentSplit)]) {
      loadSessionForContext(currentDate, currentSplit);
    } else {
      renderSplitSwitcher();
    }
    renderHistoryFilterBar();
    renderSplitsEditor();
    renderCoachBanner();
    showToast(`Rutina "${label}" guardada`);
  }

  function deleteSplitFromEditor() {
    if (!editingSplitDraft || editingSplitDraft.isNew) return;
    const splits = getSplits();
    if (splits.length <= 1) {
      showToast('Debe quedar al menos 1 rutina');
      return;
    }
    if (!confirm(`¿Eliminar la rutina "${editingSplitDraft.label}"?\n\nLas sesiones ya guardadas en el Historial se conservarán intactas.`)) {
      return;
    }
    const targetId = editingSplitDraft.originalId;
    state.splits = splits.filter((s) => s.id !== targetId);
    touchConfigTimestamp();
    saveState();
    editingSplitDraft = null;
    closeDialog(els.splitEditorDialog);
    if (currentSplit === targetId) {
      currentSplit = state.splits[0].id;
      loadSessionForContext(currentDate, currentSplit);
    } else {
      renderSplitSwitcher();
    }
    renderHistoryFilterBar();
    renderSplitsEditor();
    renderCoachBanner();
    showToast('Rutina eliminada (historial intacto)');
  }

  function duplicateSplit(splitId) {
    const splits = getSplits();
    if (splits.length >= MAX_SPLITS) {
      showToast(`Máximo ${MAX_SPLITS} splits`);
      return;
    }
    const idx = splits.findIndex((s) => s.id === splitId);
    if (idx === -1) return;
    const orig = splits[idx];
    const newId = generateUniqueSplitId(`${orig.id}2`);
    const copy = {
      id: newId,
      label: `${orig.label.slice(0, 29)} 2`,
      subtitle: orig.subtitle || '',
      exercises: orig.exercises.map((ex) => normalizeExercise({ ...ex, id: uid('ex'), weight: '' })),
    };
    splits.splice(idx + 1, 0, copy);
    touchConfigTimestamp();
    saveState();
    renderSplitSwitcher();
    renderHistoryFilterBar();
    renderSplitsEditor();
    showToast(`Duplicado como "${copy.label}" (${copy.id})`);
  }

  function utf8ToBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToUtf8(b64) {
    let norm = String(b64 || '').replace(/-/g, '+').replace(/_/g, '/');
    while (norm.length % 4) norm += '=';
    const binary = atob(norm);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function shareActiveSplit() {
    const split = getSplitById(currentSplit);
    const payload = {
      v: 1,
      label: split.label,
      subtitle: split.subtitle || '',
      exercises: (split.exercises || []).slice(0, 25).map((ex) => ({
        name: ex.name,
        muscle: ex.muscle,
        sets: clampInt(ex.sets, 0, 20, 3),
        reps: fixedReps(ex),
        rir: RIR_OPTIONS.includes(ex.rir) ? ex.rir : '1',
        superset: Boolean(ex.superset),
      })),
    };
    try {
      const encoded = utf8ToBase64Url(JSON.stringify(payload));
      const code = `FM1:${encoded}`;
      const baseUrl = location.origin && location.origin !== 'null' ? `${location.origin}${location.pathname}` : '';
      const shareText = baseUrl ? `${baseUrl}#tpl=${encoded}\n\nCódigo: ${code}` : code;

      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard
          .writeText(shareText)
          .then(() => showToast(`Plantilla "${split.label}" copiada (sin pesos ni historial)`))
          .catch(() => prompt(`Copia este enlace o código (${split.label}):`, shareText));
      } else {
        prompt(`Copia este enlace o código (${split.label}):`, shareText);
      }
    } catch {
      showToast('No se pudo generar el código de plantilla');
    }
  }

  function parseSharedTemplate(rawInput) {
    const raw = String(rawInput || '').trim();
    if (!raw) return null;

    let b64 = '';
    const hashIdx = raw.indexOf('#tpl=');
    if (hashIdx !== -1) {
      b64 = raw.slice(hashIdx + 5).split(/[&\s]/)[0];
    } else if (raw.startsWith('FM1:')) {
      b64 = raw.slice(4).replace(/\s+/g, '');
    } else {
      return null;
    }

    if (!b64 || b64.length > 16000 || !/^[A-Za-z0-9\-_]+$/.test(b64)) {
      return null;
    }

    try {
      const parsed = JSON.parse(base64UrlToUtf8(b64));
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.exercises)) return null;
      const label = typeof parsed.label === 'string' && parsed.label.trim() ? parsed.label.trim().slice(0, 32) : '';
      if (!label) return null;
      const subtitle = typeof parsed.subtitle === 'string' ? parsed.subtitle.trim().slice(0, 64) : '';
      const exercises = [];
      for (const item of parsed.exercises.slice(0, 25)) {
        if (!item || typeof item !== 'object') continue;
        const name = typeof item.name === 'string' ? item.name.trim().slice(0, 80) : '';
        if (!name || !VALID_MUSCLE_IDS.has(item.muscle)) continue;
        const rirStr = String(item.rir ?? '1').trim().toUpperCase();
        exercises.push(
          normalizeExercise({
            id: uid('ex'),
            name,
            muscle: item.muscle,
            sets: clampInt(item.sets, 0, 20, 3),
            weight: '', // strictly drop any weights
            reps: fixedReps({ sets: 1, reps: String(item.reps ?? '').slice(0, 16) }),
            rir: RIR_OPTIONS.includes(rirStr) ? rirStr : '1',
            superset: Boolean(item.superset),
            notes: '', // strictly drop personal notes
          })
        );
      }
      return { label, subtitle, exercises };
    } catch {
      return null;
    }
  }

  function importSharedTemplateObject(tpl) {
    if (!tpl) {
      showToast('Código o enlace de plantilla no válido');
      return false;
    }
    if (getSplits().length >= MAX_SPLITS) {
      showToast(`Ya tienes el máximo de ${MAX_SPLITS} rutinas. Elimina una antes de importar.`);
      return false;
    }
    const musclesSummary = Array.from(new Set(tpl.exercises.map((ex) => getMuscleById(ex.muscle).name))).join(', ');
    const ok = confirm(
      `¿Importar la plantilla "${tpl.label}"?\n\n${tpl.exercises.length} ejercicios${musclesSummary ? ` (${musclesSummary})` : ''}.\nSe añadirá como una rutina nueva sin tocar tus sesiones.`
    );
    if (!ok) return false;

    const newId = generateUniqueSplitId(tpl.label.replace(/\s+/g, '').slice(0, 8) || 'IMP');
    state.splits.push({ id: newId, label: tpl.label, subtitle: tpl.subtitle, exercises: tpl.exercises });
    touchConfigTimestamp();
    saveState();
    renderSplitSwitcher();
    renderHistoryFilterBar();
    renderSplitsEditor();
    showToast(`Plantilla "${tpl.label}" añadida (${newId})`);
    return true;
  }

  function checkHashTemplate() {
    if (!location.hash || !location.hash.startsWith('#tpl=')) return;
    if (document.body.classList.contains('auth-locked')) return;
    const rawHash = location.hash;
    const tpl = parseSharedTemplate(rawHash);
    try {
      history.replaceState(null, '', `${location.pathname}${location.search}`);
    } catch {
      // ignore
    }
    if (!tpl) {
      showToast('El enlace de plantilla #tpl= no es válido');
      return;
    }
    importSharedTemplateObject(tpl);
  }

  // ---------------------------------------------------------------------------
  // Settings: Targets Editor & Backups List
  // ---------------------------------------------------------------------------
  function renderTargetsEditor() {
    if (!els.targetsEditor) return;
    els.targetsEditor.innerHTML = DEFAULT_MUSCLES.map((m) => {
      const target = getMuscleTarget(m.id);
      return `
        <div class="target-row" data-muscle-id="${m.id}">
          <div class="target-label">
            ${isPriorityMuscle(m.id) ? `<span class="priority-star" role="img" aria-label="Prioridad">${ICON_STAR}</span>` : ''}
            <span>${escapeHtml(m.name)}</span>
          </div>
          <div class="target-inputs">
            <label>
              <span class="sr-only">Mínimo ${escapeHtml(m.name)}</span>
              <input type="number" min="0" max="40" data-target="min" value="${target.min}">
            </label>
            <span class="target-sep">–</span>
            <label>
              <span class="sr-only">Máximo ${escapeHtml(m.name)}</span>
              <input type="number" min="0" max="50" data-target="max" value="${target.max}">
            </label>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderBackupsList() {
    if (!els.backupsList) return;
    const list = loadBackups();
    if (list.length === 0) {
      els.backupsList.innerHTML = '<p class="muted">Aún no hay copias automáticas guardadas. Se generan antes de borrados, importaciones y 1 vez al día.</p>';
      return;
    }
    els.backupsList.innerHTML = list
      .map(
        (b, idx) => `
          <div class="backup-row" data-backup-idx="${idx}">
            <div class="backup-info">
              <strong>${escapeHtml(b.reason || 'Copia automática')}</strong>
              <span class="muted mono">${escapeHtml(formatDateTimeShort(b.createdAt) || b.date || '')} · ${clampInt(b.sessionCount, 0, 99999, 0)} ses.</span>
            </div>
            <div class="backup-actions">
              <button type="button" class="btn btn-ghost btn-sm" data-backup-action="restore">Restaurar</button>
              <button type="button" class="btn btn-ghost btn-sm" data-backup-action="download">Descargar</button>
            </div>
          </div>
        `
      )
      .join('');
  }

  // ---------------------------------------------------------------------------
  // Iron Tools: Plate Calculator & 1RM Estimator (Ajustes)
  // ---------------------------------------------------------------------------
  function renderPlateCalculator() {
    if (!els.plateResult) return;
    const targetRaw = els.plateTarget ? parseFloat(els.plateTarget.value) : 80;
    const barRaw = els.plateBar ? parseFloat(els.plateBar.value) : 20;
    const bar = Number.isFinite(barRaw) && barRaw > 0 ? barRaw : 20;

    if (!Number.isFinite(targetRaw) || targetRaw <= 0) {
      els.plateResult.innerHTML = '<span class="muted">Introduce un peso objetivo válido.</span>';
      return;
    }

    if (targetRaw < bar) {
      els.plateResult.innerHTML = `<span class="muted">El objetivo (${fmtKg(targetRaw)} kg) es menor que la barra (${fmtKg(bar)} kg).</span>`;
      return;
    }

    const perSide = (targetRaw - bar) / 2;
    if (perSide < 0.001) {
      els.plateResult.innerHTML = `<div class="plate-visual"><span class="muted">Solo la barra (${fmtKg(bar)} kg), sin discos.</span></div>`;
      return;
    }

    let remaining = Math.round(perSide * 1000);
    const chips = [];
    for (const p of PLATE_SPECS) {
      const pInt = Math.round(p.weight * 1000);
      while (remaining >= pInt) {
        chips.push(p);
        remaining -= pInt;
      }
    }

    const leftoverKg = remaining / 1000;
    const chipsHtml = chips
      .map((p) => `<span class="plate-chip ${p.cls}" title="${p.label} kg">${p.label}</span>`)
      .join('');

    const remainderNote = leftoverKg > 0.01
      ? `<p class="muted plate-remainder">Sobra ${fmtKg(leftoverKg)} kg/lado sin ajustar (total exacto: ${fmtKg(bar + (perSide - leftoverKg) * 2)} kg).</p>`
      : '';

    els.plateResult.innerHTML = `
      <div class="plate-summary">
        <span class="muted">Por lado:</span>
        <strong class="mono">${fmtKg(perSide)} kg</strong>
      </div>
      <div class="plate-visual" aria-label="Discos por lado">${chipsHtml || '<span class="muted">Sin discos exactos (mínimo 1,25 kg/lado).</span>'}</div>
      ${remainderNote}
    `;
  }

  function renderRmEstimator() {
    if (!els.rmResult) return;
    const w = els.rmWeight ? parseFloat(els.rmWeight.value) : 80;
    const reps = els.rmReps ? parseInt(els.rmReps.value, 10) : 8;

    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(reps) || reps < 1) {
      els.rmResult.innerHTML = '<span class="muted">Introduce carga y repeticiones válidas.</span>';
      return;
    }

    const est = roundHalf(estimate1RM(w, reps));
    const p90 = roundHalf(est * 0.9);
    const p80 = roundHalf(est * 0.8);
    const p70 = roundHalf(est * 0.7);

    els.rmResult.innerHTML = `
      <div class="rm-readout">
        <div class="rm-main">
          <span class="rm-label">1RM estimado (Epley)</span>
          <strong class="rm-value mono">${fmtKg(est)} kg</strong>
        </div>
        <div class="rm-percents mono">
          <span>90%: <strong>${fmtKg(p90)} kg</strong></span>
          <span>80%: <strong>${fmtKg(p80)} kg</strong></span>
          <span>70%: <strong>${fmtKg(p70)} kg</strong></span>
        </div>
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Exports / Imports: JSON, CSV (sanitized), XLSX (lazy SheetJS), Demo, Clear
  // ---------------------------------------------------------------------------
  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJSON() {
    const filename = `libreta-meseta-${getTodayLocalISO()}.json`;
    downloadFile(filename, JSON.stringify(state, null, 2), 'application/json;charset=utf-8');
    showToast('Respaldo JSON exportado');
  }

  /* La app puede quedarse abierta varios días: al volver, pasa a la fecha de hoy.
     Un entreno en curso que cruza la medianoche sigue en su día. */
  function rolloverDay() {
    const today = getTodayLocalISO();
    if (today === knownToday) return;
    if (currentDate === knownToday) {
      const current = state.sessions.find((s) => s.id === currentSessionId) || state.drafts[sessionKey(currentDate, currentSplit)];
      const idleMs = Date.now() - window.FORJA_SYNC.ms(current?.updatedAt);
      if (current && idleMs < ACTIVE_SESSION_MS) return;
      currentDate = today;
    }
    if (toLocalISO(weekAnchorDate) === knownToday) {
      weekAnchorDate = parseLocalISO(today);
      selectedWeekMonday = getMondayOfWeek(weekAnchorDate);
      calendarMonthDate = new Date(weekAnchorDate.getFullYear(), weekAnchorDate.getMonth(), 1);
    }
    knownToday = today;
    refreshAllViews();
  }

  function refreshAllViews() {
    // La libreta acaba de cambiar por debajo: lo que quedara a la espera era de la anterior.
    clearTimeout(inlineInputDebounceTimer);
    inlineInputDebounceTimer = null;
    applyPalette(state.palette);
    renderSoundControls();
    populateMuscleSelect();
    ensureValidCurrentSplit();
    setLogMode(state.logMode || 'exercises', false);
    loadSessionForContext(currentDate, currentSplit);
    renderHeader();
    renderWeekView();
    renderHistoryView();
    renderSplitsEditor();
    renderTargetsEditor();
    renderBackupsList();
    renderPlateCalculator();
    renderRmEstimator();
  }

  function handleImportJSON(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.sessions)) {
          showToast('Archivo JSON no válido');
          return;
        }
        const next = normalizeLoadedState(parsed, state.palette);
        const curDraftCount = Object.values(state.drafts || {}).filter(hasNonEmptyDraft).length;
        const nextDraftCount = Object.values(next.drafts || {}).filter(hasNonEmptyDraft).length;

        const ok = confirm(
          `¿Importar respaldo JSON?\n\nActual: ${state.sessions.length} sesiones · ${curDraftCount} borrador(es)\nEntrante: ${next.sessions.length} sesiones · ${nextDraftCount} borrador(es)\n\nSe guardará una copia automática antes de reemplazar.`
        );
        if (!ok) return;

        if (!backupOrConfirm('Antes de importar JSON')) return;
        state = next;
        const saved = saveState();
        refreshAllViews();
        if (!saved) return;
        showToast(`Importadas ${state.sessions.length} sesiones y ${nextDraftCount} borrador(es)`);
      } catch {
        showToast('Error al leer el archivo JSON');
      } finally {
        if (els.inputImportJson) els.inputImportJson.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function csvCell(val) {
    let str = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[;"\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportCSV() {
    const rows = [
      ['Fecha', 'Día', 'Ejercicio', 'Músculo', 'Series directas', 'Peso (kg)', 'Reps', 'RIR', 'Biserie', 'Notas ejercicio', 'Notas sesión'],
    ];

    const sorted = [...state.sessions].sort((a, b) => a.date.localeCompare(b.date));
    for (const s of sorted) {
      for (const ex of s.exercises) {
        const muscle = getMuscleById(ex.muscle);
        rows.push([
          s.date,
          getSplitById(s.split).label,
          ex.name,
          muscle.name,
          ex.sets,
          ex.weight,
          ex.reps,
          ex.rir,
          ex.superset ? 'Sí' : 'No',
          ex.notes || '',
          s.notes || '',
        ]);
      }
    }

    const csvBody = rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
    const filename = `libreta-meseta-${getTodayLocalISO()}.csv`;
    downloadFile(filename, `\uFEFF${csvBody}`, 'text/csv;charset=utf-8');
    showToast('CSV exportado (listo para Excel)');
  }

  function loadSheetJS() {
    if (window.XLSX && typeof window.XLSX.utils === 'object') {
      return Promise.resolve(window.XLSX);
    }
    if (sheetJsPromise) return sheetJsPromise;
    sheetJsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SHEETJS_URL;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (window.XLSX) resolve(window.XLSX);
        else reject(new Error('XLSX no disponible'));
      };
      script.onerror = () => {
        sheetJsPromise = null;
        reject(new Error('No se pudo cargar SheetJS'));
      };
      document.head.appendChild(script);
    });
    return sheetJsPromise;
  }

  async function exportXLSX() {
    showToast('Preparando Excel (.xlsx)…');
    let XLSX;
    try {
      XLSX = await loadSheetJS();
    } catch {
      showToast('Sin conexión para cargar el motor Excel (.xlsx). Usa CSV o JSON.');
      return;
    }

    // 1. Sesiones
    const sessionRows = [];
    const sorted = [...state.sessions].sort((a, b) => a.date.localeCompare(b.date));
    for (const s of sorted) {
      const splitLabel = getSplitById(s.split).label;
      for (const ex of s.exercises) {
        sessionRows.push({
          Fecha: s.date,
          Split_ID: s.split,
          Dia: splitLabel,
          Ejercicio: ex.name,
          Musculo: getMuscleById(ex.muscle).name,
          Series: ex.sets,
          Peso_kg: toNumber(ex.weight) ?? ex.weight,
          Reps: ex.reps,
          RIR: ex.rir,
          Biserie: ex.superset ? 'Sí' : 'No',
          Rapido: ex.quickLog ? 'Sí' : 'No',
          Notas_ejercicio: ex.notes || '',
          Notas_sesion: s.notes || '',
          Recuperacion: s.recovery || '',
          Molestia_articular: s.jointPain ? 'Sí' : 'No',
          Session_ID: s.id,
        });
      }
    }

    // 2. Resumen_7d
    const win = getActiveWindowRange();
    const stats = computeRangeStats(win.startDate, win.endDate);
    const pechoDir = stats.byMuscle.pecho || 0;
    const espaldaDir = stats.byMuscle.espalda || 0;
    const pellandMap = {
      biceps: +(espaldaDir * 0.5).toFixed(1),
      deltoide_post: +(espaldaDir * 0.5).toFixed(1),
      triceps: +(pechoDir * 0.5).toFixed(1),
      deltoide_ant: +(pechoDir * 0.5).toFixed(1),
    };
    const resumenRows = DEFAULT_MUSCLES.map((m) => {
      const actual = stats.byMuscle[m.id] || 0;
      const t = getMuscleTarget(m.id);
      const estado = actual < t.min ? 'Bajo' : actual > t.max ? 'Alto' : 'En rango';
      return {
        Periodo: `${win.startISO} a ${win.endISO}`,
        Musculo: m.name,
        Grupo: OPTIONAL_MUSCLE_IDS.has(m.id) ? 'Opcional' : 'Base',
        Directas_7d: actual,
        Min_obj: t.min,
        Max_obj: t.max,
        Estado: estado,
        Ref_Pelland_0_5_no_suma: pellandMap[m.id] || 0,
      };
    });

    // 3. Progresion_PRs
    const prRows = computeBestPRs().map((p) => ({
      Ejercicio: p.name,
      Musculo: getMuscleById(p.muscle).name,
      e1RM_Epley_kg: p.e1rm,
      Mejor_peso_kg: p.weight,
      Reps: p.reps,
      Fecha: p.date,
    }));

    // 4. Config
    const configRows = [
      { Clave: 'windowMode', Valor: state.windowMode },
      { Clave: 'cycleDays', Valor: state.profile?.cycleDays ?? 4 },
      { Clave: 'priorityIds', Valor: (state.profile?.priorityIds || []).join(', ') },
      { Clave: 'restDays', Valor: Object.keys(state.restDays || {}).sort().join(', ') },
      { Clave: 'splits', Valor: getSplits().map((s) => `${s.id}:${s.label}`).join(' | ') },
      ...DEFAULT_MUSCLES.map((m) => {
        const t = getMuscleTarget(m.id);
        return { Clave: `target_${m.id}`, Valor: `${t.min}-${t.max}` };
      }),
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sessionRows.length ? sessionRows : [{ Fecha: '', Ejercicio: 'Sin sesiones' }]), 'Sesiones');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumenRows), 'Resumen_7d');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prRows.length ? prRows : [{ Ejercicio: 'Sin datos de peso' }]), 'Progresion_PRs');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(configRows), 'Config');

    const filename = `forja-meseta-${getTodayLocalISO()}.xlsx`;
    XLSX.writeFile(wb, filename);
    showToast('Excel (.xlsx) exportado con 4 hojas');
  }

  function normalizeRowKeys(row) {
    const out = {};
    for (const [k, v] of Object.entries(row || {})) {
      out[normalizeExerciseName(k).replace(/\s+/g, '_')] = v;
    }
    return out;
  }

  function normalizeExcelDate(val) {
    if (typeof val === 'number' && val > 20000 && val < 80000) {
      const utcMs = Math.round((val - 25569) * 86400 * 1000);
      const d = new Date(utcMs);
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    }
    const str = String(val || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
    return '';
  }

  async function handleImportXlsxFile(file) {
    if (!file) return;
    let XLSX;
    try {
      XLSX = await loadSheetJS();
    } catch {
      showToast('Sin conexión para leer Excel (.xlsx).');
      if (els.inputImportXlsx) els.inputImportXlsx.value = '';
      return;
    }

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetName = wb.SheetNames.find((n) => n.toLowerCase() === 'sesiones') || wb.SheetNames[0];
      if (!sheetName) {
        showToast('El archivo Excel no contiene hojas');
        return;
      }
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
      const grouped = new Map();
      let ignored = 0;

      for (const rawRow of rows) {
        const r = normalizeRowKeys(rawRow);
        const date = normalizeExcelDate(r.fecha);
        const exName = String(r.ejercicio || '').trim();
        const muscleId = matchMuscleIdByInput(r.musculo);
        if (!date || !exName || !muscleId) {
          ignored++;
          continue;
        }
        const rawSplit = String(r.split_id || r.dia || 'A').trim();
        let splitId = isValidSplitId(rawSplit) ? rawSplit : '';
        if (!splitId) {
          const matched = getSplits().find((s) => normalizeExerciseName(s.label) === normalizeExerciseName(rawSplit));
          splitId = matched ? matched.id : 'A';
        }
        const sid = String(r.session_id || '').trim() || `xlsx_${date}_${splitId}`;
        const key = sid;
        if (!grouped.has(key)) {
          grouped.set(key, {
            id: sid.startsWith('xlsx_') ? uid('ses') : sid,
            date,
            split: splitId,
            notes: String(r.notas_sesion || '').trim(),
            recovery: normalizeRecovery(String(r.recuperacion || '').toLowerCase().trim()),
            jointPain: /^(si|sí|true|1)$/i.test(String(r.molestia_articular || '').trim()),
            exercises: [],
            updatedAt: new Date().toISOString(),
          });
        }
        grouped.get(key).exercises.push(
          normalizeExercise({
            id: uid('ex'),
            name: exName,
            muscle: muscleId,
            sets: clampInt(r.series ?? r.series_directas, 0, 20, 0),
            weight: r.peso_kg ?? r['peso_(kg)'] ?? '',
            reps: String(r.reps ?? '').trim(),
            rir: String(r.rir ?? '1').trim().toUpperCase(),
            superset: /^(si|sí|true|1)$/i.test(String(r.biserie || '').trim()),
            notes: String(r.notas_ejercicio || '').trim(),
            quickLog: /^(si|sí|true|1)$/i.test(String(r.rapido || '').trim()),
          })
        );
      }

      const incoming = Array.from(grouped.values()).map(normalizeSession);
      const existingIds = new Set(state.sessions.map((s) => s.id));
      const existingDateSplits = new Set(state.sessions.map((s) => sessionKey(s.date, s.split)));
      let newCount = 0;
      let updateCount = 0;
      for (const s of incoming) {
        if (existingIds.has(s.id) || existingDateSplits.has(sessionKey(s.date, s.split))) updateCount++;
        else newCount++;
      }

      pendingXlsxImport = { incoming, newCount, updateCount, ignored, filename: file.name };

      if (els.xlsxPreviewBody) {
        els.xlsxPreviewBody.innerHTML = `
          <p>Archivo: <strong>${escapeHtml(file.name)}</strong></p>
          <ul class="doctrine-list">
            <li><strong>+${newCount}</strong> sesiones nuevas</li>
            <li><strong>${updateCount}</strong> sesiones existentes que se actualizarían</li>
            <li><strong>${ignored}</strong> filas ignoradas (incompletas o inválidas)</li>
          </ul>
          <div class="xlsx-mode-group" role="radiogroup" aria-label="Modo de importación">
            <label class="checkbox-row">
              <input type="radio" name="xlsx-mode" value="merge" checked>
              <span>Combinar (mantener resto de sesiones actuales)</span>
            </label>
            <label class="checkbox-row">
              <input type="radio" name="xlsx-mode" value="replace">
              <span>Reemplazar todas las sesiones actuales</span>
            </label>
          </div>
          <p class="section-meta">Se guardará una copia automática antes de aplicar.</p>
        `;
      }
      if (els.btnXlsxConfirm) {
        els.btnXlsxConfirm.disabled = incoming.length === 0;
      }
      openDialog(els.xlsxPreviewDialog);
    } catch {
      showToast('Error al leer el archivo Excel (.xlsx)');
    } finally {
      if (els.inputImportXlsx) els.inputImportXlsx.value = '';
    }
  }

  function confirmXlsxImport() {
    if (!pendingXlsxImport || pendingXlsxImport.incoming.length === 0) return;
    const modeEl = els.xlsxPreviewBody?.querySelector('input[name="xlsx-mode"]:checked');
    const mode = modeEl?.value === 'replace' ? 'replace' : 'merge';

    if (!backupOrConfirm('Antes de importar Excel')) return;

    if (mode === 'replace') {
      state.sessions = pendingXlsxImport.incoming;
    } else {
      for (const s of pendingXlsxImport.incoming) {
        const idx = state.sessions.findIndex(
          (cur) => cur.id === s.id || (cur.date === s.date && cur.split === s.split)
        );
        if (idx !== -1) state.sessions[idx] = { ...s, id: state.sessions[idx].id };
        else state.sessions.push(s);
      }
    }

    const totalImported = pendingXlsxImport.incoming.length;
    pendingXlsxImport = null;
    closeDialog(els.xlsxPreviewDialog);
    const saved = saveState();
    refreshAllViews();
    if (!saved) return;
    showToast(`Importadas ${totalImported} sesiones desde Excel`);
  }

  function seedDemoWeek() {
    if (!confirm('¿Cargar semana de ejemplo?\n\nSe guardará una copia automática antes de empezar.')) {
      return;
    }

    // Los últimos 7 días, nunca fechas futuras.
    const today = parseLocalISO(getTodayLocalISO());
    const [first, second, third, fourth] = [-6, -5, -3, -2].map((n) => addDays(today, n));

    const demoSessions = [
      {
        date: toLocalISO(first),
        split: 'A',
        notes: 'Buenas sensaciones en jalón y remo.',
        exercises: cloneTemplate('A').map((ex) => {
          const weights = {
            'Jalón al pecho': '65',
            'Remo con apoyo de pecho': '55',
            'Pull-over en polea': '27.5',
            'Press inclinado mancuernas': '28',
            'Press plano barra/máquina': '70',
            'Elevaciones laterales polea': '10',
            'Pájaros / Face pull': '15',
          };
          return { ...ex, weight: weights[ex.name] || '', reps: fixedReps(ex) };
        }),
      },
      {
        date: toLocalISO(second),
        split: 'B',
        notes: 'Biserie bíceps + tríceps muy fluida.',
        exercises: cloneTemplate('B').map((ex) => {
          const weights = {
            'Curl en banco inclinado': '14',
            'Extensión tríceps polea': '27.5',
            'Curl barra/predicador supino': '30',
            'Prensa o Sentadilla': '140',
            'Extensiones de cuádriceps': '60',
            'Peso muerto rumano o Curl femoral': '75',
            'Elevación de gemelos': '80',
          };
          return { ...ex, weight: weights[ex.name] || '', reps: fixedReps(ex) };
        }),
      },
      {
        date: toLocalISO(third),
        split: 'A',
        notes: 'Sesión de ejemplo · leve subida en laterales.',
        exercises: cloneTemplate('A').map((ex) => {
          const weights = {
            'Jalón al pecho': '67.5',
            'Remo con apoyo de pecho': '57.5',
            'Pull-over en polea': '27.5',
            'Press inclinado mancuernas': '28',
            'Press plano barra/máquina': '72.5',
            'Elevaciones laterales polea': '10',
            'Pájaros / Face pull': '17.5',
          };
          return { ...ex, weight: weights[ex.name] || '', reps: fixedReps(ex) };
        }),
      },
      {
        date: toLocalISO(fourth),
        split: 'B',
        notes: 'Sesión de ejemplo · pierna controlada en RIR 1-2.',
        exercises: cloneTemplate('B').map((ex) => {
          const weights = {
            'Curl en banco inclinado': '14',
            'Extensión tríceps polea': '30',
            'Curl barra/predicador supino': '30',
            'Prensa o Sentadilla': '145',
            'Extensiones de cuádriceps': '62.5',
            'Peso muerto rumano o Curl femoral': '77.5',
            'Elevación de gemelos': '82.5',
          };
          return { ...ex, weight: weights[ex.name] || '', reps: fixedReps(ex) };
        }),
      },
    ];

    const conflicts = demoSessions.filter((demo) =>
      state.sessions.some((s) => s.date === demo.date && s.split === demo.split)
    );
    let allowOverwrite = true;
    if (conflicts.length > 0) {
      allowOverwrite = confirm(
        `Hay ${conflicts.length} día(s) de los últimos 7 que ya tienen una sesión real guardada.\n\nPulsa Aceptar para sobrescribirlos o Cancelar para cargar SOLO los días libres.`
      );
    }

    if (!backupOrConfirm('Antes de cargar demo')) return;

    let added = 0;
    for (const demo of demoSessions) {
      const idx = state.sessions.findIndex(
        (s) => s.date === demo.date && s.split === demo.split
      );
      if (idx !== -1 && !allowOverwrite) continue;
      const record = normalizeSession({
        id: idx !== -1 ? state.sessions[idx].id : uid('ses'),
        ...demo,
        updatedAt: new Date().toISOString(),
      });
      if (idx !== -1) state.sessions[idx] = record;
      else state.sessions.push(record);
      delete state.drafts[sessionKey(demo.date, demo.split)];
      added++;
    }

    saveState();
    refreshAllViews();
    showToast(added > 0 ? `Cargadas ${added} sesiones de ejemplo` : 'No había días libres para la demo');
    if (added > 0) switchTab('semana');
  }

  function clearAllData() {
    const typed = prompt(
      'Esta acción borrará todas las sesiones, borradores y descansos (tus rutinas y objetivos se conservan).\nSe guardará una copia automática antes de borrar.\n\nEscribe BORRAR en mayúsculas para confirmar:'
    );
    if (typed !== 'BORRAR') {
      if (typed !== null) showToast('Borrado cancelado (escribe BORRAR exacto)');
      return;
    }

    if (!backupOrConfirm('Antes de borrar todo')) return;
    const keep = {
      theme: state.theme,
      palette: state.palette,
      lastDarkPalette: state.lastDarkPalette,
      soundEnabled: state.soundEnabled,
      windowMode: state.windowMode,
      logMode: state.logMode,
      splits: state.splits,
      targets: state.targets,
      profile: state.profile,
    };
    state = defaultState();
    Object.assign(state, keep);
    const saved = saveState();
    selectedWeekMonday = getMondayOfWeek(parseLocalISO(currentDate));
    refreshAllViews();
    if (!saved) return;
    showToast('Todos los datos borrados (copia guardada en Historial de copias)');
  }

  // ---------------------------------------------------------------------------
  // Event Binding
  // ---------------------------------------------------------------------------
  function bindEvents() {
    for (const btn of els.paletteBtns) {
      btn.addEventListener('click', () => {
        const nextPalette = btn.dataset.palette;
        if (!PALETTES.includes(nextPalette)) return;
        applyPalette(nextPalette);
        playMetallicClick(true);
        saveState();
      });
    }

    els.btnNextLegend?.addEventListener('click', nextLegend);

    els.soundToggle?.addEventListener('change', (e) => {
      state.soundEnabled = Boolean(e.target.checked);
      renderSoundControls();
      saveState();
      if (state.soundEnabled) playMetallicClick(true);
      showToast(state.soundEnabled ? 'Sonidos metálicos activados' : 'Sonidos silenciados');
    });

    // Onboarding
    els.btnOpenOnboarding?.addEventListener('click', openOnboardingDialog);
    els.btnOnboardingSkip?.addEventListener('click', skipOnboarding);
    els.btnOnboardingSave?.addEventListener('click', saveOnboarding);
    els.onboardingDialog?.addEventListener('click', (e) => {
      if (e.target === els.onboardingDialog) closeOnboardingDialog();
    });
    els.onboardingMuscles?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-onb-muscle]');
      if (!chip) return;
      const id = chip.dataset.onbMuscle;
      const idx = onboardingDraftPriorities.indexOf(id);
      if (idx !== -1) {
        onboardingDraftPriorities.splice(idx, 1);
      } else {
        if (onboardingDraftPriorities.length >= 3) {
          showToast('Máximo 3 músculos prioritarios');
          return;
        }
        onboardingDraftPriorities.push(id);
      }
      playMetallicClick(true);
      renderOnboardingChoices();
    });
    for (const btn of els.onboardingDayBtns) {
      btn.addEventListener('click', () => {
        onboardingDraftCycleDays = clampInt(btn.dataset.cycleDays, 2, 7, 4);
        playMetallicClick(true);
        renderOnboardingChoices();
      });
    }

    // Tabs
    for (const btn of els.tabBtns) {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    }

    // Dynamic split switcher delegation
    els.splitSwitcher?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-split]');
      if (!btn) return;
      const nextSplit = btn.dataset.split;
      if (!nextSplit || nextSplit === currentSplit) return;
      loadSessionForContext(currentDate, nextSplit);
    });

    // Coach banner quick switch
    els.coachBanner?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-coach-split]');
      if (!btn) return;
      const sid = btn.dataset.coachSplit;
      if (sid && sid !== currentSplit) {
        loadSessionForContext(currentDate, sid);
        playMetallicClick(true);
      }
    });

    // Drafts bar delegation
    els.draftsBar?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-draft-action]');
      if (!btn) return;
      const chip = btn.closest('[data-draft-key]');
      if (!chip) return;
      const key = chip.dataset.draftKey;
      const draft = state.drafts[key];
      if (!draft) return;

      const action = btn.dataset.draftAction;
      if (action === 'open') {
        loadSessionForContext(draft.date, draft.split);
        playMetallicClick(true);
        showToast(`Borrador retomado (${formatShortDate(draft.date)})`);
      } else if (action === 'discard') {
        if (!confirm(`¿Descartar el borrador del ${formatShortDate(draft.date)} (${getSplitById(draft.split).label})?`)) {
          return;
        }
        delete state.drafts[key];
        saveState();
        if (draft.date === currentDate && draft.split === currentSplit && !currentSessionId) {
          loadSessionForContext(currentDate, currentSplit);
        } else {
          renderDraftsBar();
          renderSessionStatusBadge();
        }
        renderWeekView();
        showToast('Borrador descartado');
      }
    });

    // Date change, Back to today & Rest day toggle
    els.sessionDate?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (!val || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return;
      loadSessionForContext(val, currentSplit);
    });
    els.btnBackToday?.addEventListener('click', () => {
      loadSessionForContext(getTodayLocalISO(), currentSplit);
      showToast('De vuelta al día de hoy');
    });
    els.btnToggleRestDay?.addEventListener('click', toggleRestDay);

    // Buscador de ejercicios
    els.exName?.addEventListener('input', () => renderExerciseResults());
    els.exFinder?.addEventListener('click', (e) => {
      const filter = e.target.closest('[data-ex-filter]');
      const result = e.target.closest('[data-ex-name]');
      if (filter) {
        exerciseFilter = filter.dataset.exFilter;
        const x = els.exFilters.scrollLeft;
        renderExerciseResults();
        els.exFilters.scrollLeft = x;
        els.exFilters.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
        if (exerciseFilter) els.exMuscle.value = exerciseFilter;
      } else if (result) {
        els.exName.value = result.dataset.exName;
        els.exMuscle.value = result.dataset.exMuscle;
        renderExerciseResults(false);
        els.exMuscle.focus({ preventScroll: true });
      }
    });

    // Session notes
    els.sessionNotes?.addEventListener('input', (e) => {
      currentSessionNotes = e.target.value;
      schedulePersist(false);
    });

    // Fatigue controls
    for (const btn of els.recoveryBtns) {
      btn.addEventListener('click', () => {
        const val = btn.dataset.recovery;
        currentSessionRecovery = currentSessionRecovery === val ? '' : normalizeRecovery(val);
        renderFatigueControls();
        playMetallicClick(true);
        persistCurrentEdits();
      });
    }
    els.recoveryJoints?.addEventListener('change', (e) => {
      currentSessionJointPain = Boolean(e.target.checked);
      persistCurrentEdits();
    });

    // Log mode switcher
    for (const btn of els.logModeBtns) {
      btn.addEventListener('click', () => {
        setLogMode(btn.dataset.logMode, true);
        playMetallicClick(true);
      });
    }

    // Copy previous loads & start quick clean
    els.btnCopyPrevLoads?.addEventListener('click', copyPreviousLoadsAll);
    els.btnStartQuickClean?.addEventListener('click', startQuickClean);

    // Quick sets panel delegation
    els.quickSetsList?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-quick-action]');
      if (!btn) return;
      const action = btn.dataset.quickAction;
      if (action === 'view') {
        setLogMode('exercises', true);
        playMetallicClick(true);
        return;
      }
      const row = btn.closest('[data-quick-muscle]');
      if (!row) return;
      const muscleId = row.dataset.quickMuscle;
      const delta = action === 'inc' ? 1 : -1;
      adjustQuickSets(muscleId, delta);
    });

    // Superset bar actions
    els.supersetBar?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-superset-action]');
      if (!btn) return;
      const action = btn.dataset.supersetAction;
      if (action === 'round') startSupersetRound();
      else if (action === 't120') {
        setTimerPreset(120, true, 'Descanso aislado');
        playMetallicClick(true);
      } else if (action === 't180') {
        setTimerPreset(180, true, 'Descanso básico');
        playMetallicClick(true);
      }
    });

    // Exercise list delegation
    els.exerciseList?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const card = btn.closest('[data-ex-id]');
      if (!card) return;
      const exId = card.dataset.exId;
      const exIdx = currentExercises.findIndex((item) => item.id === exId);
      if (exIdx === -1) return;
      const ex = currentExercises[exIdx];

      const action = btn.dataset.action;
      const setRow = btn.closest('[data-set-idx]');
      const setIdx = setRow ? Number(setRow.dataset.setIdx) : -1;
      if (action === 'inc-sets' || action === 'dec-sets') {
        const up = action === 'inc-sets';
        const count = ex.quickLog ? ex.sets : ex.series.length;
        if (up ? count >= MAX_SERIES : count === 0) return;
        const redraw = () => {
          card.querySelector('[data-role="sets-value"]').textContent = String(ex.quickLog ? ex.sets : ex.series.length);
          if (!ex.quickLog) card.querySelector('[data-role="set-rows"]').innerHTML = buildSetRowsHtml(ex);
          commitSets(card, ex);
        };
        let removed = null;
        if (ex.quickLog) ex.sets += up ? 1 : -1;
        else if (up) ex.series.push({ kg: null, reps: null, done: false });
        else removed = ex.series.pop();
        playMetallicClick(up);
        redraw();
        if (removed?.done || removed?.kg || removed?.reps) {
          showToast(`Serie ${count} quitada`, {
            actionLabel: 'Deshacer',
            duration: 5000,
            onAction: () => {
              if (!currentExercises.includes(ex) || !card.isConnected) return;
              ex.series.push(removed);
              redraw();
            },
          });
        }
      } else if (action === 'copy-prev') {
        const prev = findPreviousExercise(ex.name, ex.muscle, currentDate);
        if (!prev) return;
        const before = getSeries(prev.ex).filter((set) => set.done);
        ex.series = Array.from({ length: Math.max(before.length, ex.series.length) }, (_, i) => {
          if (ex.series[i]?.done) return ex.series[i];
          const set = before[Math.min(i, before.length - 1)];
          return { kg: set.kg, reps: lowReps(set.reps), done: false };
        });
        updateSummary(ex, Boolean(currentSessionId));
        ex.rir = RIR_OPTIONS.includes(prev.ex.rir) ? prev.ex.rir : ex.rir;
        playMetallicClick(true);
        persistCurrentEdits();
        renderExercises();
        updateQuickCleanButton();
        showToast(`Copiada referencia de ${formatShortDate(prev.date)}`);
      } else if (action === 'toggle') {
        openExercise(openExerciseId === ex.id ? null : ex.id);
      } else if (action === 'check') {
        toggleSet(card, ex, exIdx, setIdx);
      } else if (action === 'step-kg' || action === 'step-reps') {
        const dir = Number(btn.dataset.dir);
        stepSet(ex, setIdx, action === 'step-kg' ? 'kg' : 'reps', dir);
        playMetallicClick(dir > 0);
        syncSets(card, ex);
        schedulePersist(false);
      } else if (action === 'edit') {
        openExerciseDialog(ex);
      } else if (action === 'delete') {
        const snapshot = {
          exercise: normalizeExercise({ ...ex }),
          index: exIdx,
          date: currentDate,
          split: currentSplit,
        };
        lastDeletedExercise = snapshot;
        currentExercises.splice(exIdx, 1);
        persistCurrentEdits();
        renderSupersetBar();
        renderExercises();
        renderQuickSetsList();
        updateQuickCleanButton();
        updateSessionTotalSets();
        renderHeader();
        showToast('Ejercicio eliminado', {
          actionLabel: 'Deshacer',
          duration: 5000,
          onAction: () => {
            if (!lastDeletedExercise) return;
            const snap = lastDeletedExercise;
            lastDeletedExercise = null;
            if (currentDate === snap.date && currentSplit === snap.split) {
              const pos = Math.min(snap.index, currentExercises.length);
              currentExercises.splice(pos, 0, snap.exercise);
              persistCurrentEdits();
              renderSupersetBar();
              renderExercises();
              renderQuickSetsList();
              updateQuickCleanButton();
              updateSessionTotalSets();
              renderHeader();
            } else {
              const targetSes = state.sessions.find((s) => s.date === snap.date && s.split === snap.split);
              if (targetSes) {
                targetSes.exercises.splice(Math.min(snap.index, targetSes.exercises.length), 0, snap.exercise);
                targetSes.updatedAt = new Date().toISOString();
                saveState();
              } else {
                const k = sessionKey(snap.date, snap.split);
                const dr = state.drafts[k] || { date: snap.date, split: snap.split, notes: '', exercises: [] };
                dr.exercises.splice(Math.min(snap.index, dr.exercises.length), 0, snap.exercise);
                state.drafts[k] = dr;
                saveState();
              }
              renderDraftsBar();
              renderHeader();
            }
            playMetallicClick(true);
          },
        });
      }
    });

    const applyInlineFieldChange = (input, immediate) => {
      const card = input.closest('[data-ex-id]');
      if (!card) return;
      const ex = currentExercises.find((item) => item.id === card.dataset.exId);
      if (!ex) return;

      const field = input.dataset.field;
      const set = ex.series?.[Number(input.closest('[data-set-idx]')?.dataset.setIdx)];
      if (field === 'kg' && set) set.kg = toNumber(input.value);
      else if (field === 'reps' && set) set.reps = toReps(toNumber(input.value));
      else if (field === 'rir') ex.rir = RIR_OPTIONS.includes(input.value) ? input.value : '1';
      else if (field === 'notes') ex.notes = input.value.trim();

      if (set) syncSets(card, ex);
      if (set && immediate) input.value = field === 'kg' ? kgText(set.kg) : set.reps ?? '';
      schedulePersist(immediate);
    };

    els.exerciseList?.addEventListener('input', (e) => {
      const input = e.target.closest('[data-field]');
      if (!input) return;
      applyInlineFieldChange(input, false);
    });

    els.exerciseList?.addEventListener('change', (e) => {
      const input = e.target.closest('[data-field]');
      if (!input) return;
      applyInlineFieldChange(input, true);
    });

    // Add / Save / Clear session buttons
    els.btnAddExercise?.addEventListener('click', () => openExerciseDialog(null));
    els.btnSaveSession?.addEventListener('click', saveCurrentSession);
    els.btnNewBlank?.addEventListener('click', clearCurrentSession);

    // Exercise Dialog
    els.exerciseForm?.addEventListener('submit', handleSaveExercise);
    els.btnCancelExercise?.addEventListener('click', closeExerciseDialog);
    els.btnSaveExercise?.addEventListener('click', handleSaveExercise);
    els.dialog?.addEventListener('click', (e) => {
      if (e.target === els.dialog) closeExerciseDialog();
    });

    // Split Editor Dialog
    els.btnAddSplit?.addEventListener('click', () => openSplitEditorDialog(null));
    els.btnShareSplit?.addEventListener('click', shareActiveSplit);
    els.btnImportTplCode?.addEventListener('click', () => {
      const raw = els.inputImportTplCode?.value || '';
      if (importSharedTemplateObject(parseSharedTemplate(raw))) {
        if (els.inputImportTplCode) els.inputImportTplCode.value = '';
      }
    });
    els.splitsEditor?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-split-row-action]');
      if (!btn) return;
      const row = btn.closest('[data-split-row-id]');
      if (!row) return;
      const sid = row.dataset.splitRowId;
      const action = btn.dataset.splitRowAction;
      if (action === 'edit') {
        const sp = getSplits().find((s) => s.id === sid);
        if (sp) openSplitEditorDialog(sp);
      } else if (action === 'duplicate') {
        duplicateSplit(sid);
      }
    });
    els.btnSplitEdAddEx?.addEventListener('click', () => {
      if (!editingSplitDraft) return;
      if (editingSplitDraft.exercises.length >= 25) {
        showToast('Máximo 25 ejercicios por split');
        return;
      }
      editingSplitDraft.exercises.push(
        normalizeExercise({ id: uid('ex'), name: '', muscle: 'espalda', sets: 3, reps: '10', rir: '1', superset: false })
      );
      renderSplitEditorExercises();
    });
    els.splitEdExercises?.addEventListener('input', (e) => {
      if (!editingSplitDraft) return;
      const input = e.target.closest('[data-ed-field]');
      const row = e.target.closest('[data-ed-ex-idx]');
      if (!input || !row) return;
      const idx = parseInt(row.dataset.edExIdx, 10);
      const ex = editingSplitDraft.exercises[idx];
      if (!ex) return;
      const field = input.dataset.edField;
      if (field === 'name') ex.name = input.value;
      else if (field === 'sets') ex.sets = clampInt(input.value, 0, 20, 3);
      else if (field === 'reps') ex.reps = input.value;
    });
    els.splitEdExercises?.addEventListener('change', (e) => {
      if (!editingSplitDraft) return;
      const input = e.target.closest('[data-ed-field]');
      const row = e.target.closest('[data-ed-ex-idx]');
      if (!input || !row) return;
      const idx = parseInt(row.dataset.edExIdx, 10);
      const ex = editingSplitDraft.exercises[idx];
      if (!ex) return;
      const field = input.dataset.edField;
      if (field === 'muscle' && VALID_MUSCLE_IDS.has(input.value)) ex.muscle = input.value;
      else if (field === 'rir' && RIR_OPTIONS.includes(input.value)) ex.rir = input.value;
      else if (field === 'superset') ex.superset = Boolean(input.checked);
    });
    els.splitEdExercises?.addEventListener('click', (e) => {
      if (!editingSplitDraft) return;
      const btn = e.target.closest('[data-ed-action="remove"]');
      if (!btn) return;
      const row = btn.closest('[data-ed-ex-idx]');
      if (!row) return;
      const idx = parseInt(row.dataset.edExIdx, 10);
      editingSplitDraft.exercises.splice(idx, 1);
      renderSplitEditorExercises();
    });
    els.splitEditorForm?.addEventListener('submit', saveSplitFromEditor);
    els.btnSplitEdSave?.addEventListener('click', saveSplitFromEditor);
    els.btnSplitEdDelete?.addEventListener('click', deleteSplitFromEditor);
    els.btnSplitEdCancel?.addEventListener('click', () => {
      editingSplitDraft = null;
      closeDialog(els.splitEditorDialog);
    });
    els.splitEditorDialog?.addEventListener('click', (e) => {
      if (e.target === els.splitEditorDialog) {
        editingSplitDraft = null;
        closeDialog(els.splitEditorDialog);
      }
    });

    // XLSX Preview Dialog
    els.btnXlsxCancel?.addEventListener('click', () => {
      pendingXlsxImport = null;
      closeDialog(els.xlsxPreviewDialog);
    });
    els.btnXlsxConfirm?.addEventListener('click', confirmXlsxImport);
    els.xlsxPreviewDialog?.addEventListener('click', (e) => {
      if (e.target === els.xlsxPreviewDialog) {
        pendingXlsxImport = null;
        closeDialog(els.xlsxPreviewDialog);
      }
    });

    // Escape key closes open dialogs
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (els.dialog?.open) closeExerciseDialog();
      if (els.splitEditorDialog?.open) {
        editingSplitDraft = null;
        closeDialog(els.splitEditorDialog);
      }
      if (els.xlsxPreviewDialog?.open) {
        pendingXlsxImport = null;
        closeDialog(els.xlsxPreviewDialog);
      }
    });

    // Timer
    for (const btn of els.timerPresets) {
      btn.addEventListener('click', () => {
        timerChosenSec = clampInt(btn.dataset.timer, 5, 600, 90);
        setTimerPreset(timerChosenSec, timerRunning);
        setTimerExpanded(false);
      });
    }
    const setTimerExpanded = (open) => {
      els.timerBar?.classList.toggle('is-expanded', open);
      els.timerExpand?.setAttribute('aria-expanded', String(open));
    };
    els.timerExpand?.addEventListener('click', () => {
      setTimerExpanded(!els.timerBar.classList.contains('is-expanded'));
    });
    els.timerAdd?.addEventListener('click', () => addRest(30));
    els.timerToggle?.addEventListener('click', toggleTimer);
    els.timerReset?.addEventListener('click', resetTimer);

    // Window mode switcher
    for (const btn of els.windowModeBtns) {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.windowMode === 'calendar' ? 'calendar' : 'rolling';
        if (state.windowMode === mode) return;
        state.windowMode = mode;
        saveState();
        playMetallicClick(true);
        renderHeader();
        renderWeekView();
      });
    }

    // Week navigation
    els.btnPrevWeek?.addEventListener('click', () => {
      weekAnchorDate = addDays(weekAnchorDate, -7);
      selectedWeekMonday = getMondayOfWeek(weekAnchorDate);
      calendarMonthDate = new Date(weekAnchorDate.getFullYear(), weekAnchorDate.getMonth(), 1);
      renderWeekView();
    });
    els.btnNextWeek?.addEventListener('click', () => {
      weekAnchorDate = addDays(weekAnchorDate, 7);
      selectedWeekMonday = getMondayOfWeek(weekAnchorDate);
      calendarMonthDate = new Date(weekAnchorDate.getFullYear(), weekAnchorDate.getMonth(), 1);
      renderWeekView();
    });

    // Monthly calendar navigation & day clicks
    els.btnPrevMonth?.addEventListener('click', () => {
      calendarMonthDate = new Date(calendarMonthDate.getFullYear(), calendarMonthDate.getMonth() - 1, 1);
      renderMonthCalendar(getActiveWindowRange());
    });
    els.btnNextMonth?.addEventListener('click', () => {
      calendarMonthDate = new Date(calendarMonthDate.getFullYear(), calendarMonthDate.getMonth() + 1, 1);
      renderMonthCalendar(getActiveWindowRange());
    });
    els.monthCalendar?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cal-iso]');
      if (!btn) return;
      handleDayNavigation(btn.dataset.calIso);
    });
    els.weekDaysStrip?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-day-iso]');
      if (!btn) return;
      handleDayNavigation(btn.dataset.dayIso);
    });

    // History filter bar delegation
    els.historyFilterBar?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-history-filter]');
      if (!btn) return;
      historyFilter = btn.dataset.historyFilter || 'all';
      historyLimit = HISTORY_PAGE;
      renderHistoryView();
    });

    // History card actions
    historySplitView.addEventListener('change', renderHistoryView);

    els.historyList?.addEventListener('click', (e) => {
      if (e.target.closest('details summary') || e.target.closest('summary')) {
        return; // let native <details> toggle smoothly without loading session
      }
      if (e.target.closest('[data-history-more]')) {
        const shown = historyLimit;
        historyLimit += HISTORY_PAGE;
        renderHistoryView();
        els.historyList.querySelectorAll('[data-session-id]')[shown]?.querySelector('button')?.focus({ preventScroll: true });
        return;
      }
      const card = e.target.closest('[data-session-id]');
      if (!card) return;
      const sid = card.dataset.sessionId;
      const session = state.sessions.find((s) => s.id === sid);
      if (!session) return;

      const btn = e.target.closest('[data-history-action]');
      if (!btn) return;
      const action = btn.dataset.historyAction;
      if (action === 'select') {
        historySelectedId = sid;
        renderHistoryView();
        els.historyList.querySelector('.history-pick[aria-current="true"]')?.focus({ preventScroll: true });
      } else if (action === 'load') {
        loadSessionById(session.id);
        switchTab('hoy');
        showToast(`Sesión del ${formatShortDate(session.date)} cargada`);
      } else if (action === 'delete') {
        if (!confirm(`¿Eliminar la sesión del ${formatShortDate(session.date)} (${getSplitById(session.split).label})?\nSe guardará una copia automática antes de borrar.`)) {
          return;
        }
        if (!backupOrConfirm('Antes de borrar sesión')) return;
        state.sessions = state.sessions.filter((s) => s.id !== sid);
        const wasOpen = currentSessionId === sid;
        const saved = saveState();
        if (wasOpen) loadSessionForContext(currentDate, currentSplit);
        renderHeader();
        renderSessionStatusBadge();
        renderHistoryView();
        renderWeekView();
        renderCoachBanner();
        renderLastSessionHint();
        if (saved) showToast('Sesión eliminada');
      }
    });

    // Backups list actions
    els.backupsList?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-backup-action]');
      if (!btn) return;
      const row = btn.closest('[data-backup-idx]');
      if (!row) return;
      const idx = parseInt(row.dataset.backupIdx, 10);
      const list = loadBackups();
      const entry = list[idx];
      if (!entry || !entry.state) return;

      const action = btn.dataset.backupAction;
      if (action === 'download') {
        downloadFile(`forja-backup-${entry.date || 'copia'}-${idx + 1}.json`, JSON.stringify(entry.state, null, 2), 'application/json;charset=utf-8');
        showToast('Copia descargada');
      } else if (action === 'restore') {
        if (!confirm(`¿Restaurar la copia "${entry.reason}" (${entry.sessionCount} sesiones)?\nSe guardará una copia del estado actual antes de restaurar.`)) {
          return;
        }
        if (!backupOrConfirm('Antes de restaurar copia')) return;
        state = normalizeLoadedState(entry.state, state.palette);
        const saved = saveState();
        refreshAllViews();
        if (!saved) return;
        showToast(`Copia restaurada (${state.sessions.length} sesiones)`);
      }
    });

    // Targets editor
    els.targetsEditor?.addEventListener('change', (e) => {
      const input = e.target.closest('[data-target]');
      if (!input) return;
      const row = input.closest('[data-muscle-id]');
      if (!row) return;
      const muscleId = row.dataset.muscleId;
      const current = getMuscleTarget(muscleId);

      const minInput = row.querySelector('[data-target="min"]');
      const maxInput = row.querySelector('[data-target="max"]');

      let min = clampInt(minInput?.value, 0, 40, current.min);
      let max = clampInt(maxInput?.value, 0, 50, current.max);
      if (max < min) max = min;

      state.targets[muscleId] = { min, max };
      if (minInput) minInput.value = String(min);
      if (maxInput) maxInput.value = String(max);
      touchConfigTimestamp();
      saveState();
      renderWeekView();
      renderCoachBanner();
      showToast(`Objetivo de ${getMuscleById(muscleId).name} actualizado`);
    });

    // Iron Tools
    els.plateTarget?.addEventListener('input', renderPlateCalculator);
    els.plateBar?.addEventListener('change', renderPlateCalculator);
    els.rmWeight?.addEventListener('input', renderRmEstimator);
    els.rmReps?.addEventListener('input', renderRmEstimator);

    // Export / Import / Demo / Clear
    els.btnExportJson?.addEventListener('click', exportJSON);
    if (els.btnImportJson && els.btnImportJson.tagName !== 'LABEL') {
      els.btnImportJson.addEventListener('click', () => els.inputImportJson?.click());
    }
    els.inputImportJson?.addEventListener('change', (e) => {
      handleImportJSON(e.target.files?.[0]);
    });
    els.btnExportCsv?.addEventListener('click', exportCSV);
    els.btnExportXlsx?.addEventListener('click', exportXLSX);
    els.btnImportXlsx?.addEventListener('click', () => els.inputImportXlsx?.click());
    els.inputImportXlsx?.addEventListener('change', (e) => {
      handleImportXlsxFile(e.target.files?.[0]);
    });
    els.btnSeedDemo?.addEventListener('click', seedDemoWeek);
    els.btnClearAll?.addEventListener('click', clearAllData);

    window.addEventListener('hashchange', checkHashTemplate);
  }

  // ---------------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------------
  function init() {
    ensureValidCurrentSplit();
    maybeRunDailyBackup();
    backupBeforeSeries();
    applyPalette(state.palette);
    renderSoundControls();
    populateMuscleSelect();
    renderLegend(false);
    renderHeader();
    renderTimer();
    restoreTimer();
    setLogMode(logMode, false);
    loadSessionForContext(currentDate, currentSplit);
    renderWeekView();
    renderHistoryView();
    renderSplitsEditor();
    renderTargetsEditor();
    renderBackupsList();
    renderPlateCalculator();
    renderRmEstimator();
    bindEvents();
    bindBody();
    bindProgress();

    if (corruptDataFound) {
      showToast('La libreta de este dispositivo estaba dañada. Se ha apartado y se recuperará lo que haya en la nube.');
    }

    document.addEventListener('visibilitychange', () => {
      flushPendingEdits();
      if (document.visibilityState === 'visible') {
        rolloverDay();
        updateWakeLock();
      }
    });
    window.addEventListener('pagehide', flushPendingEdits);

    window.addEventListener('storage', (e) => {
      if (e.key !== STORAGE_KEY && e.key !== null) return;
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored === persistedRaw) return;
      if (stored) flushPendingEdits();
      state = loadState();
      refreshAllViews();
    });

    window.addEventListener('forja:cloud-loaded', () => {
      state = loadState();
      maybeRunDailyBackup();
      backupBeforeSeries();
      refreshAllViews();
      if (!state.profile?.onboardingDone && !document.body.classList.contains('auth-locked')) {
        openOnboardingDialog();
      }
      checkHashTemplate();
    });

    const maybePostUnlock = () => {
      if (!state.profile?.onboardingDone && !document.body.classList.contains('auth-locked')) {
        openOnboardingDialog();
      }
      checkHashTemplate();
    };

    window.addEventListener('forja:auth-unlocked', () => {
      setTimeout(maybePostUnlock, 250);
    });

    setTimeout(maybePostUnlock, 400);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
