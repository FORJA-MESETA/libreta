(() => {
  'use strict';

  const STORAGE_KEY = 'libreta_meseta_v1';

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

  const MUSCLE_COLORS = {
    espalda: '#E63B2E',
    biceps: '#E0A838',
    pecho: '#FF6B4A',
    deltoide_lat: '#38BDF8',
    deltoide_post: '#818CF8',
    deltoide_ant: '#94A3B8',
    triceps: '#F59E0B',
    cuadriceps: '#3FB973',
    isquios: '#14B8A6',
    gemelo: '#A78BFA',
    abdomen: '#FB7185',
    antebrazos: '#D97706',
    trapecio: '#60A5FA',
    aductores: '#34D399',
  };

  const SPLIT_META = {
    A: { label: 'Día A', subtitle: 'Pecho · Espalda · Hombro' },
    B: { label: 'Día B', subtitle: 'Bíceps · Tríceps · Pierna' },
    C: { label: 'Extra', subtitle: 'Sesión libre' },
  };

  const TEMPLATES = {
    A: [
      { name: 'Jalón al pecho', muscle: 'espalda', sets: 3, weight: '', reps: '8-10', rir: '1', superset: false, notes: 'Prioridad · control en excéntrica' },
      { name: 'Remo con apoyo de pecho', muscle: 'espalda', sets: 3, weight: '', reps: '8-10', rir: '1', superset: false, notes: 'Prioridad · pausa breve arriba' },
      { name: 'Pull-over en polea', muscle: 'espalda', sets: 2, weight: '', reps: '10-12', rir: '1', superset: false, notes: 'Estiramiento dorsal completo' },
      { name: 'Press inclinado mancuernas', muscle: 'pecho', sets: 3, weight: '', reps: '6-10', rir: '1', superset: false, notes: '' },
      { name: 'Press plano barra/máquina', muscle: 'pecho', sets: 2, weight: '', reps: '8-10', rir: '1', superset: false, notes: '' },
      { name: 'Elevaciones laterales polea', muscle: 'deltoide_lat', sets: 4, weight: '', reps: '10-12', rir: '1', superset: false, notes: '' },
      { name: 'Pájaros / Face pull', muscle: 'deltoide_post', sets: 2, weight: '', reps: '12', rir: '1', superset: false, notes: '' },
    ],
    B: [
      { name: 'Curl en banco inclinado', muscle: 'biceps', sets: 3, weight: '', reps: '8-12', rir: '1', superset: true, notes: 'Biserie · empezar por bíceps' },
      { name: 'Extensión tríceps polea', muscle: 'triceps', sets: 3, weight: '', reps: '8-12', rir: '1', superset: true, notes: 'Biserie · 20-30 s descanso' },
      { name: 'Curl barra/predicador supino', muscle: 'biceps', sets: 2, weight: '', reps: '8-10', rir: '1', superset: false, notes: 'Prioridad' },
      { name: 'Prensa o Sentadilla', muscle: 'cuadriceps', sets: 3, weight: '', reps: '8-10', rir: '2', superset: false, notes: '2-3 min de descanso' },
      { name: 'Extensiones de cuádriceps', muscle: 'cuadriceps', sets: 2, weight: '', reps: '10-12', rir: '1', superset: false, notes: '' },
      { name: 'Peso muerto rumano o Curl femoral', muscle: 'isquios', sets: 3, weight: '', reps: '8-10', rir: '1', superset: false, notes: '' },
      { name: 'Elevación de gemelos', muscle: 'gemelo', sets: 3, weight: '', reps: '10-12', rir: '1', superset: false, notes: 'Pausa abajo en estiramiento' },
    ],
    C: [],
  };

  const RIR_OPTIONS = ['0', '1', '2', '3', 'F'];
  const DAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const MONTH_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const WEEKDAY_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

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
  ];

  const FORGE_RANKS = [
    { badge: 'I', title: 'Novato de Hierro', min: 0, max: 14, nextMin: 15 },
    { badge: 'II', title: 'Aspirante del Acero', min: 15, max: 34, nextMin: 35 },
    { badge: 'III', title: 'Guerrero del Templo', min: 35, max: 59, nextMin: 60 },
    { badge: 'IV', title: 'Bestia Olímpica', min: 60, max: 84, nextMin: 85 },
    { badge: 'V', title: 'Leyenda del Hierro', min: 85, max: Infinity, nextMin: null },
  ];

  const EXERCISE_LIBRARY = {
    espalda: [
      'Jalón al pecho',
      'Jalón agarre neutro',
      'Remo con apoyo de pecho',
      'Remo con barra',
      'Remo en polea baja',
      'Pull-over en polea',
      'Dominadas',
    ],
    biceps: [
      'Curl en banco inclinado',
      'Curl barra EZ',
      'Curl predicador',
      'Curl martillo',
      'Curl en polea baja',
    ],
    pecho: [
      'Press inclinado mancuernas',
      'Press plano barra/máquina',
      'Press inclinado máquina',
      'Cruces en polea',
      'Fondos en paralelas',
    ],
    deltoide_lat: [
      'Elevaciones laterales polea',
      'Elevaciones laterales mancuernas',
      'Elevaciones laterales máquina',
    ],
    deltoide_post: [
      'Pájaros / Face pull',
      'Pájaros en máquina (peck deck inverso)',
      'Pájaros con mancuernas',
    ],
    deltoide_ant: [
      'Press militar mancuernas',
      'Press militar barra/máquina',
      'Elevaciones frontales',
    ],
    triceps: [
      'Extensión tríceps polea',
      'Extensión sobre la cabeza en polea',
      'Press francés',
      'Fondos en banco / máquina',
    ],
    cuadriceps: [
      'Prensa o Sentadilla',
      'Sentadilla hack',
      'Extensiones de cuádriceps',
      'Zancadas / Búlgaras',
    ],
    isquios: [
      'Peso muerto rumano',
      'Curl femoral tumbado',
      'Curl femoral sentado',
      'Hip thrust',
    ],
    gemelo: [
      'Elevación de gemelos de pie',
      'Elevación de gemelos sentado',
      'Gemelos en prensa',
    ],
    abdomen: [
      'Crunch en polea',
      'Elevación de piernas colgado',
      'Rueda abdominal',
      'Crunch en máquina',
    ],
    antebrazos: [
      'Curl de muñeca',
      'Curl inverso barra/Z',
      'Paseo del granjero',
    ],
    trapecio: [
      'Encogimientos con mancuernas',
      'Encogimientos en multipower',
      'Remo al mentón ancho',
    ],
    aductores: [
      'Aductores en máquina',
      'Sentadilla sumo',
      'Aducción en polea',
    ],
  };

  // ---------------------------------------------------------------------------
  // State & Persistence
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
      windowMode: 'rolling', // 'rolling' (últimos 7 días) | 'calendar' (L-D)
      profile: {
        onboardingDone: false,
        priorityIds: ['espalda', 'biceps'],
        cycleDays: 4,
      },
      targets,
      sessions: [], // { id, date: 'YYYY-MM-DD', split: 'A'|'B'|'C', notes, exercises: [], updatedAt }
      drafts: {},   // key `${date}_${split}` -> { date, split, notes, exercises: [] }
      restDays: {}, // key 'YYYY-MM-DD' -> true
    };
  }

  function normalizeProfile(raw) {
    const validIds = DEFAULT_MUSCLES.map((m) => m.id);
    const defaultPriorities = ['espalda', 'biceps'];
    if (!raw || typeof raw !== 'object') {
      return { onboardingDone: false, priorityIds: defaultPriorities, cycleDays: 4 };
    }
    const priorityIds = Array.isArray(raw.priorityIds)
      ? raw.priorityIds.filter((id, idx, arr) => validIds.includes(id) && arr.indexOf(id) === idx).slice(0, 3)
      : defaultPriorities;
    return {
      onboardingDone: Boolean(raw.onboardingDone),
      priorityIds,
      cycleDays: clampInt(raw.cycleDays, 2, 7, 4),
    };
  }

  function isPriorityMuscle(muscleId) {
    if (state?.profile && Array.isArray(state.profile.priorityIds)) {
      return state.profile.priorityIds.includes(muscleId);
    }
    return getMuscleById(muscleId).priority;
  }

  function loadState() {
    const base = defaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return base;

      if (PALETTES.includes(parsed.palette)) {
        base.palette = parsed.palette;
      } else if (parsed.theme === 'light') {
        base.palette = 'tiza';
      } else {
        base.palette = 'hierro';
      }

      if (PALETTES.includes(parsed.lastDarkPalette) && parsed.lastDarkPalette !== 'tiza') {
        base.lastDarkPalette = parsed.lastDarkPalette;
      } else if (base.palette !== 'tiza') {
        base.lastDarkPalette = base.palette;
      }

      base.theme = base.palette === 'tiza' ? 'light' : 'dark';
      base.soundEnabled = parsed.soundEnabled !== false;
      base.windowMode = parsed.windowMode === 'calendar' ? 'calendar' : 'rolling';
      base.profile = normalizeProfile(parsed.profile);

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
          if (v && typeof v === 'object' && Array.isArray(v.exercises)) {
            base.drafts[k] = {
              date: typeof v.date === 'string' ? v.date : getTodayLocalISO(),
              split: ['A', 'B', 'C'].includes(v.split) ? v.split : 'A',
              notes: typeof v.notes === 'string' ? v.notes : '',
              exercises: v.exercises.map(normalizeExercise),
            };
          }
        }
      }
      return base;
    } catch {
      return base;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      window.dispatchEvent(new CustomEvent('forja:state-saved'));
    } catch {
      showToast('No se pudo guardar en el dispositivo');
    }
  }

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

  function getTodayLocalISO() {
    const d = new Date();
    return toLocalISO(d);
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
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
    return next;
  }

  function getMondayOfWeek(date) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const dow = d.getDay(); // 0=Sun, 1=Mon...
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

  function formatWeekRange(monday) {
    const sunday = addDays(monday, 6);
    const mDay = monday.getDate();
    const sDay = sunday.getDate();
    const mMonth = MONTH_SHORT[monday.getMonth()];
    const sMonth = MONTH_SHORT[sunday.getMonth()];
    if (monday.getMonth() === sunday.getMonth()) {
      return `${mDay} – ${sDay} ${sMonth} ${sunday.getFullYear()}`;
    }
    if (monday.getFullYear() === sunday.getFullYear()) {
      return `${mDay} ${mMonth} – ${sDay} ${sMonth} ${sunday.getFullYear()}`;
    }
    return `${mDay} ${mMonth} ${monday.getFullYear()} – ${sDay} ${sMonth} ${sunday.getFullYear()}`;
  }

  function getMuscleById(id) {
    return DEFAULT_MUSCLES.find((m) => m.id === id) || DEFAULT_MUSCLES[0];
  }

  function getMuscleTarget(id) {
    const def = getMuscleById(id);
    return state.targets[id] || { min: def.min, max: def.max };
  }

  function isValidSession(s) {
    return Boolean(
      s &&
      typeof s === 'object' &&
      typeof s.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(s.date) &&
      ['A', 'B', 'C'].includes(s.split) &&
      Array.isArray(s.exercises)
    );
  }

  function normalizeExercise(ex) {
    const validMuscle = DEFAULT_MUSCLES.some((m) => m.id === ex?.muscle)
      ? ex.muscle
      : 'espalda';
    const validRir = RIR_OPTIONS.includes(String(ex?.rir ?? '1'))
      ? String(ex.rir)
      : '1';
    return {
      id: typeof ex?.id === 'string' && ex.id ? ex.id : uid('ex'),
      name: typeof ex?.name === 'string' ? ex.name.trim() : 'Ejercicio',
      muscle: validMuscle,
      sets: clampInt(ex?.sets, 0, 20, 3),
      weight: ex?.weight === '' || ex?.weight === null || ex?.weight === undefined ? '' : String(ex.weight),
      reps: typeof ex?.reps === 'string' ? ex.reps.trim() : '8-12',
      rir: validRir,
      superset: Boolean(ex?.superset),
      notes: typeof ex?.notes === 'string' ? ex.notes.trim() : '',
      ...(ex?.quickLog ? { quickLog: true } : {}),
    };
  }

  function normalizeSession(s) {
    return {
      id: typeof s.id === 'string' && s.id ? s.id : uid('ses'),
      date: s.date,
      split: s.split,
      notes: typeof s.notes === 'string' ? s.notes : '',
      exercises: s.exercises.map(normalizeExercise),
      updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : new Date().toISOString(),
    };
  }

  function cloneTemplate(split) {
    const list = TEMPLATES[split] || [];
    return list.map((ex) => normalizeExercise({ ...ex, id: uid('ex') }));
  }

  function countSessionSets(exercises) {
    return (exercises || []).reduce((acc, ex) => acc + clampInt(ex.sets, 0, 20, 0), 0);
  }

  function sessionKey(date, split) {
    return `${date}_${split}`;
  }

  // ---------------------------------------------------------------------------
  // Runtime State
  // ---------------------------------------------------------------------------
  let state = loadState();
  let currentTab = 'hoy';
  let logMode = 'exercises'; // 'exercises' | 'quick'
  let currentDate = getTodayLocalISO();
  let currentSplit = 'A';
  let currentExercises = [];
  let currentSessionNotes = '';
  let currentSessionId = null; // null if not yet saved
  let editingExerciseId = null;

  let selectedWeekMonday = getMondayOfWeek(parseLocalISO(currentDate));
  let weekAnchorDate = parseLocalISO(currentDate);
  let calendarMonthDate = new Date(weekAnchorDate.getFullYear(), weekAnchorDate.getMonth(), 1);
  let historyFilter = 'all';
  let currentLegendIdx = Math.floor(Math.random() * LEGENDS.length);
  let onboardingDraftPriorities = [];
  let onboardingDraftCycleDays = 4;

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
  let toastTimeoutId = null;
  let audioCtx = null;

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const els = {
    headerTodayLabel: $('#header-today-label'),
    headerWeekBadge: $('#header-week-badge'),
    headerSoundBtn: $('#header-sound-btn'),
    themeToggle: $('#theme-toggle'),
    paletteBtns: $$('[data-palette]'),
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
    splitBtns: $$('[data-split]'),
    sessionDate: $('#session-date'),
    btnToggleRestDay: $('#btn-toggle-rest-day'),
    restDayCard: $('#rest-day-card'),
    lastSessionHint: $('#last-session-hint'),
    timerBar: $('.timer-bar'),
    timerDisplay: $('#timer-display'),
    timerPresets: $$('[data-timer]'),
    timerToggle: $('#timer-toggle'),
    timerReset: $('#timer-reset'),
    logModeBtns: $$('[data-log-mode]'),
    exerciseList: $('#exercise-list'),
    quickSetsPanel: $('#quick-sets-panel'),
    quickSetsList: $('#quick-sets-list'),
    btnAddExercise: $('#btn-add-exercise'),
    sessionNotes: $('#session-notes'),
    sessionTotalSets: $('#session-total-sets'),
    btnNewBlank: $('#btn-new-blank'),
    btnSaveSession: $('#btn-save-session'),
    // Dialog
    dialog: $('#add-exercise-dialog'),
    exerciseForm: $('#exercise-form'),
    dialogTitle: $('#dialog-title'),
    exPresetSelect: $('#ex-preset-select'),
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
    weeklyMuscles: $('#weekly-muscles'),
    // Historial
    historyFilters: $$('[data-history-filter]'),
    historyList: $('#history-list'),
    // Ajustes
    soundToggle: $('#sound-toggle'),
    btnOpenOnboarding: $('#btn-open-onboarding'),
    targetsEditor: $('#targets-editor'),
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
    btnSeedDemo: $('#btn-seed-demo'),
    btnClearAll: $('#btn-clear-all'),
    // Toast
    toast: $('#toast'),
  };

  // ---------------------------------------------------------------------------
  // Toast & Theme
  // ---------------------------------------------------------------------------
  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    if (toastTimeoutId) clearTimeout(toastTimeoutId);
    toastTimeoutId = setTimeout(() => {
      els.toast.classList.remove('is-visible');
    }, 2600);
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

    const isDark = theme === 'dark';
    if (els.themeToggle) {
      els.themeToggle.setAttribute('aria-pressed', String(isDark));
      els.themeToggle.setAttribute('title', isDark ? 'Cambiar a modo tiza claro' : 'Volver a paleta oscura');
      els.themeToggle.innerHTML = isDark
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-14.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-14.07 7.07 1.41-1.41m11.32-11.32 1.41-1.41"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    }
  }

  function applyTheme(theme) {
    if (theme === 'light') {
      applyPalette('tiza');
    } else {
      applyPalette(state.lastDarkPalette && state.lastDarkPalette !== 'tiza' ? state.lastDarkPalette : 'hierro');
    }
  }

  function toggleTheme() {
    if (state.palette === 'tiza') {
      applyPalette(state.lastDarkPalette && state.lastDarkPalette !== 'tiza' ? state.lastDarkPalette : 'hierro');
    } else {
      applyPalette('tiza');
    }
    saveState();
  }

  function renderSoundControls() {
    const enabled = Boolean(state.soundEnabled);
    if (els.soundToggle) {
      els.soundToggle.checked = enabled;
    }
    if (els.headerSoundBtn) {
      els.headerSoundBtn.classList.toggle('is-muted', !enabled);
      els.headerSoundBtn.setAttribute('aria-pressed', String(enabled));
      els.headerSoundBtn.setAttribute('title', enabled ? 'Silenciar sonidos' : 'Activar sonidos');
      els.headerSoundBtn.innerHTML = enabled
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
    }
  }

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    renderSoundControls();
    saveState();
    if (state.soundEnabled) playMetallicClick(true);
    showToast(state.soundEnabled ? 'Sonidos metálicos activados' : 'Sonidos silenciados');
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
            ${selected ? '⭐ ' : ''}${escapeHtml(m.name)}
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
    if (typeof els.onboardingDialog.showModal === 'function') {
      if (!els.onboardingDialog.open) els.onboardingDialog.showModal();
    } else {
      els.onboardingDialog.setAttribute('open', '');
    }
  }

  function closeOnboardingDialog() {
    if (!els.onboardingDialog) return;
    if (typeof els.onboardingDialog.close === 'function') {
      if (els.onboardingDialog.open) els.onboardingDialog.close();
    } else {
      els.onboardingDialog.removeAttribute('open');
    }
  }

  function saveOnboarding() {
    const prevPriorities = new Set(state.profile?.priorityIds || []);
    const nextPriorities = onboardingDraftPriorities.slice(0, 3);
    state.profile = {
      onboardingDone: true,
      priorityIds: nextPriorities,
      cycleDays: clampInt(onboardingDraftCycleDays, 2, 7, 4),
    };

    // Gently bump weekly targets if a newly prioritized muscle has a low ceiling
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

    saveState();
    closeOnboardingDialog();
    populateMuscleSelect();
    populateExercisePresetSelect();
    renderHeader();
    renderExercises();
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
      // ignore audio errors
    }
  }

  function playSaveChord() {
    if (!state.soundEnabled) return;
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freqs = [293.66, 440, 587.33]; // D4 - A4 - D5 metallic fifth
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
      // ignore audio errors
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
      const life = 0.55 + Math.random() * 0.35; // <= ~0.9s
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
      p.vy += 460 * dt; // gravity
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
  // Header & Navigation
  // ---------------------------------------------------------------------------
  function renderHeader() {
    if (els.headerTodayLabel) {
      els.headerTodayLabel.textContent = formatLongDate(getTodayLocalISO());
    }
    if (els.headerWeekBadge) {
      const todayMonday = getMondayOfWeek(parseLocalISO(getTodayLocalISO()));
      const stats = computeWeekStats(todayMonday);
      els.headerWeekBadge.textContent = `${stats.totalSets} series · sem`;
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
      renderTargetsEditor();
      renderPlateCalculator();
      renderRmEstimator();
    }
  }

  // ---------------------------------------------------------------------------
  // Session Loading & Saving (Hoy)
  // ---------------------------------------------------------------------------
  function loadSessionForContext(date, split) {
    currentDate = date;
    currentSplit = split;

    if (els.sessionDate && els.sessionDate.value !== date) {
      els.sessionDate.value = date;
    }

    for (const btn of els.splitBtns) {
      const active = btn.dataset.split === split;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    const existing = state.sessions.find((s) => s.date === date && s.split === split);
    const draft = state.drafts[sessionKey(date, split)];

    if (existing) {
      currentSessionId = existing.id;
      currentSessionNotes = existing.notes || '';
      currentExercises = existing.exercises.map((ex) => normalizeExercise({ ...ex }));
    } else if (draft) {
      currentSessionId = null;
      currentSessionNotes = draft.notes || '';
      currentExercises = draft.exercises.map((ex) => normalizeExercise({ ...ex }));
    } else {
      currentSessionId = null;
      currentSessionNotes = '';
      currentExercises = cloneTemplate(split);
    }

    if (els.sessionNotes) {
      els.sessionNotes.value = currentSessionNotes;
    }

    renderEditingBanner();
    renderRestDayState();
    renderLastSessionHint();
    renderExercises();
    renderQuickSetsList();
    updateSessionTotalSets();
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
    renderWeekView();
    renderHistoryView();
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
          exercises: currentExercises.map((ex) => normalizeExercise({ ...ex })),
          updatedAt: new Date().toISOString(),
        };
        delete state.drafts[sessionKey(currentDate, currentSplit)];
        saveState();
        renderHeader();
        return;
      }
    }

    state.drafts[sessionKey(currentDate, currentSplit)] = {
      date: currentDate,
      split: currentSplit,
      notes: currentSessionNotes,
      exercises: currentExercises.map((ex) => normalizeExercise({ ...ex })),
    };
    saveState();
  }

  function saveCurrentSession() {
    const activeExercises = currentExercises.map((ex) => normalizeExercise({ ...ex }));
    const total = countSessionSets(activeExercises);

    if (activeExercises.length === 0) {
      showToast('Añade al menos un ejercicio antes de guardar');
      return;
    }

    const existingIdx = state.sessions.findIndex(
      (s) => s.date === currentDate && s.split === currentSplit
    );

    const record = {
      id: existingIdx !== -1 ? state.sessions[existingIdx].id : uid('ses'),
      date: currentDate,
      split: currentSplit,
      notes: (els.sessionNotes ? els.sessionNotes.value : currentSessionNotes).trim(),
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
    saveState();

    renderHeader();
    renderLastSessionHint();
    renderWeekView();
    renderHistoryView();
    playSaveChord();
    const saveRect = els.btnSaveSession?.getBoundingClientRect();
    spawnSparks(
      saveRect ? saveRect.left + saveRect.width / 2 : null,
      saveRect ? saveRect.top + saveRect.height / 2 : null,
      44
    );
    showToast(`Sesión guardada · ${total} series directas`);
  }

  function clearCurrentSession() {
    const hasContent = currentExercises.length > 0 || currentSessionNotes.trim() !== '';
    if (hasContent && !confirm('¿Limpiar los ejercicios de esta sesión en pantalla?')) {
      return;
    }
    currentExercises = [];
    currentSessionNotes = '';
    if (els.sessionNotes) els.sessionNotes.value = '';
    persistCurrentEdits();
    renderExercises();
    updateSessionTotalSets();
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

    if (!previous) {
      const meta = SPLIT_META[currentSplit] || SPLIT_META.A;
      els.lastSessionHint.innerHTML = `Sin sesión previa de <strong>${escapeHtml(meta.label)}</strong>. ${
        currentSplit === 'C'
          ? 'Añade ejercicios libres para este día.'
          : 'Plantilla base cargada según La Meseta.'
      }`;
      return;
    }

    const total = countSessionSets(previous.exercises);
    const top = previous.exercises
      .filter((ex) => ex.sets > 0)
      .slice(0, 3)
      .map((ex) => `${escapeHtml(ex.name)} (${ex.sets}s)`)
      .join(' · ');

    els.lastSessionHint.innerHTML = `Última <strong>${escapeHtml(SPLIT_META[previous.split].label)}</strong> (${escapeHtml(formatShortDate(previous.date))}): <strong>${total} series</strong>${top ? ` — ${top}` : ''}`;
  }

  function setLogMode(mode) {
    logMode = mode === 'quick' ? 'quick' : 'exercises';
    for (const btn of els.logModeBtns) {
      const active = btn.dataset.logMode === logMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    const isQuick = logMode === 'quick';
    if (els.exerciseList) els.exerciseList.hidden = isQuick;
    if (els.btnAddExercise) els.btnAddExercise.hidden = isQuick;
    if (els.quickSetsPanel) els.quickSetsPanel.hidden = !isQuick;
    if (isQuick) {
      renderQuickSetsList();
    } else {
      renderExercises();
    }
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
          const s = clampInt(ex.sets, 0, 20, 0);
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
              <div class="quick-muscle-name">${isPriority ? '⭐ ' : ''}${escapeHtml(m.name)}</div>
              <div class="quick-muscle-meta mono">Obj. ${target.min}–${target.max}${breakdown}</div>
            </div>
            <div class="sets-stepper" aria-label="Series directas ${escapeHtml(m.name)}">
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

    if (delta > 0) {
      const prevStats = computeRangeStats(getActiveWindowRange().startDate, getActiveWindowRange().endDate);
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

      const nextStats = computeRangeStats(getActiveWindowRange().startDate, getActiveWindowRange().endDate);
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
    }
  }

  // ---------------------------------------------------------------------------
  // Exercise List Rendering
  // ---------------------------------------------------------------------------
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

    els.exerciseList.innerHTML = currentExercises
      .map((ex) => {
        const muscle = getMuscleById(ex.muscle);
        const isPriority = isPriorityMuscle(ex.muscle);
        const classes = ['exercise-card'];
        if (isPriority) classes.push('is-priority');
        if (ex.superset) classes.push('is-superset');

        const rirOptionsHtml = RIR_OPTIONS.map(
          (r) => `<option value="${r}" ${ex.rir === r ? 'selected' : ''}>${r === 'F' ? 'Fallo' : `RIR ${r}`}</option>`
        ).join('');

        return `
          <article class="${classes.join(' ')}" data-ex-id="${escapeHtml(ex.id)}">
            <div class="exercise-card-top">
              <div class="exercise-info">
                <h3 class="exercise-name">${escapeHtml(ex.name)}</h3>
                <div class="exercise-badges">
                  <span class="muscle-badge">${isPriority ? '⭐ ' : ''}${escapeHtml(muscle.name)}</span>
                  ${ex.superset ? '<span class="superset-badge">Biserie</span>' : ''}
                </div>
              </div>
              <div class="exercise-actions">
                <button type="button" class="btn-icon" data-action="edit" aria-label="Editar ${escapeHtml(ex.name)}" title="Editar">✎</button>
                <button type="button" class="btn-icon btn-icon-danger" data-action="delete" aria-label="Borrar ${escapeHtml(ex.name)}" title="Borrar">✕</button>
              </div>
            </div>

            <div class="exercise-card-controls">
              <div class="sets-stepper" aria-label="Series directas">
                <button type="button" class="stepper-btn" data-action="dec-sets" aria-label="Restar serie">−</button>
                <span class="sets-value mono" data-role="sets-value">${ex.sets}</span>
                <button type="button" class="stepper-btn" data-action="inc-sets" aria-label="Sumar serie">+</button>
              </div>

              <div class="exercise-fields">
                <label class="inline-field">
                  <span>kg</span>
                  <input type="number" step="0.5" min="0" inputmode="decimal" data-field="weight" value="${escapeHtml(ex.weight)}" placeholder="—">
                </label>
                <label class="inline-field">
                  <span>reps</span>
                  <input type="text" data-field="reps" value="${escapeHtml(ex.reps)}" placeholder="8-12">
                </label>
                <label class="inline-field">
                  <span>RIR</span>
                  <select data-field="rir">${rirOptionsHtml}</select>
                </label>
              </div>
            </div>

            ${ex.notes ? `<p class="exercise-notes">${escapeHtml(ex.notes)}</p>` : ''}
          </article>
        `;
      })
      .join('');
  }

  // ---------------------------------------------------------------------------
  // Exercise Dialog (Add / Edit)
  // ---------------------------------------------------------------------------
  function populateMuscleSelect() {
    if (!els.exMuscle) return;
    els.exMuscle.innerHTML = DEFAULT_MUSCLES.map(
      (m) => `<option value="${m.id}">${isPriorityMuscle(m.id) ? '⭐ ' : ''}${escapeHtml(m.name)}</option>`
    ).join('');
  }

  function populateExercisePresetSelect() {
    if (!els.exPresetSelect) return;
    const groups = DEFAULT_MUSCLES.map((m) => {
      const items = EXERCISE_LIBRARY[m.id] || [];
      if (items.length === 0) return '';
      const opts = items
        .map((name) => `<option value="${escapeHtml(m.id)}::${escapeHtml(name)}">${escapeHtml(name)}</option>`)
        .join('');
      return `<optgroup label="${isPriorityMuscle(m.id) ? '⭐ ' : ''}${escapeHtml(m.name)}">${opts}</optgroup>`;
    }).join('');
    els.exPresetSelect.innerHTML = `<option value="">— Elegir de la biblioteca (o escribe abajo) —</option>${groups}`;
  }

  function openExerciseDialog(exercise = null) {
    if (!els.dialog) return;
    populateMuscleSelect();
    populateExercisePresetSelect();
    if (els.exPresetSelect) els.exPresetSelect.value = '';

    if (exercise) {
      editingExerciseId = exercise.id;
      if (els.dialogTitle) els.dialogTitle.textContent = 'Editar ejercicio';
      if (els.exName) els.exName.value = exercise.name;
      if (els.exMuscle) els.exMuscle.value = exercise.muscle;
      if (els.exSets) els.exSets.value = String(exercise.sets);
      if (els.exWeight) els.exWeight.value = exercise.weight;
      if (els.exReps) els.exReps.value = exercise.reps;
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
      if (els.exReps) els.exReps.value = '8-12';
      if (els.exRir) els.exRir.value = '1';
      if (els.exSuperset) els.exSuperset.checked = false;
      if (els.exNotes) els.exNotes.value = '';
    }

    if (typeof els.dialog.showModal === 'function') {
      if (!els.dialog.open) els.dialog.showModal();
    } else {
      els.dialog.setAttribute('open', '');
    }

    setTimeout(() => els.exName?.focus(), 40);
  }

  function closeExerciseDialog() {
    if (!els.dialog) return;
    if (typeof els.dialog.close === 'function') {
      if (els.dialog.open) els.dialog.close();
    } else {
      els.dialog.removeAttribute('open');
    }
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

    const payload = normalizeExercise({
      id: editingExerciseId || uid('ex'),
      name,
      muscle: els.exMuscle ? els.exMuscle.value : 'espalda',
      sets: els.exSets ? els.exSets.value : 3,
      weight: els.exWeight ? els.exWeight.value.trim() : '',
      reps: els.exReps ? els.exReps.value.trim() : '8-12',
      rir: els.exRir ? els.exRir.value : '1',
      superset: els.exSuperset ? els.exSuperset.checked : false,
      notes: els.exNotes ? els.exNotes.value.trim() : '',
    });

    if (editingExerciseId) {
      const idx = currentExercises.findIndex((item) => item.id === editingExerciseId);
      if (idx !== -1) {
        currentExercises[idx] = payload;
      }
      showToast('Ejercicio actualizado');
    } else {
      currentExercises.push(payload);
      showToast('Ejercicio añadido');
    }

    closeExerciseDialog();
    persistCurrentEdits();
    renderExercises();
    updateSessionTotalSets();
  }

  // ---------------------------------------------------------------------------
  // Rest Timer (Web Audio API gentle beep)
  // ---------------------------------------------------------------------------
  function formatTime(sec) {
    const safe = Math.max(0, Math.floor(sec));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function renderTimer() {
    const isDone = !timerRunning && timerRemaining === 0;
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
      els.timerToggle.textContent = timerRunning ? 'Pausar' : 'Iniciar';
    }
    for (const btn of els.timerPresets) {
      const val = parseInt(btn.dataset.timer, 10);
      btn.classList.toggle('is-active', val === timerDuration);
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

      // Gym bell double chime
      playTone(880, now, 0.55, 0.14);
      playTone(1318.5, now, 0.32, 0.07);
      playTone(880, now + 0.28, 0.65, 0.13);
    } catch {
      // Audio blocked or unsupported
    }
  }

  function stopTimer() {
    timerRunning = false;
    timerEndAt = null;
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
    if (timerIntervalId) clearInterval(timerIntervalId);

    timerIntervalId = setInterval(() => {
      const left = Math.ceil((timerEndAt - Date.now()) / 1000);
      if (left <= 0) {
        timerRemaining = 0;
        stopTimer();
        playGentleBeep();
        if (navigator.vibrate) {
          try {
            navigator.vibrate([120, 80, 120]);
          } catch {
            // ignore
          }
        }
        showToast('Descanso terminado · ¡a por la siguiente serie!');
        return;
      }
      timerRemaining = left;
      renderTimer();
    }, 200);

    renderTimer();
  }

  function toggleTimer() {
    if (timerRunning) {
      stopTimer();
    } else {
      startTimer();
    }
  }

  function setTimerPreset(seconds) {
    const val = clampInt(seconds, 5, 600, 90);
    timerDuration = val;
    timerRemaining = val;
    stopTimer();
    renderTimer();
  }

  function resetTimer() {
    timerRemaining = timerDuration;
    stopTimer();
    renderTimer();
  }

  // ---------------------------------------------------------------------------
  // Weekly Calculation & View (Rolling 7d / Calendar L-D + Monthly Calendar)
  // ---------------------------------------------------------------------------
  const MONTH_LONG = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ];
  const WEEKDAY_LETTER_BY_JS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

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

  function getActiveWindowRange() {
    if (state.windowMode === 'calendar') {
      const startDate = getMondayOfWeek(weekAnchorDate);
      const endDate = addDays(startDate, 6);
      return {
        startDate,
        endDate,
        startISO: toLocalISO(startDate),
        endISO: toLocalISO(endDate),
      };
    }
    // rolling 7 days ending on weekAnchorDate
    const endDate = new Date(weekAnchorDate.getFullYear(), weekAnchorDate.getMonth(), weekAnchorDate.getDate());
    const startDate = addDays(endDate, -6);
    return {
      startDate,
      endDate,
      startISO: toLocalISO(startDate),
      endISO: toLocalISO(endDate),
    };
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
        const sets = clampInt(ex.sets, 0, 20, 0);
        // Rule: 1.0 direct set, 0.0 indirect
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

  function computeWeekStats(monday) {
    return computeRangeStats(monday, addDays(monday, 6));
  }

  function renderMonthCalendar(win) {
    if (!els.monthCalendar) return;
    const year = calendarMonthDate.getFullYear();
    const month = calendarMonthDate.getMonth();
    if (els.monthLabel) {
      els.monthLabel.textContent = `${MONTH_LONG[month]} ${year}`;
    }

    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday-first
    const todayISO = getTodayLocalISO();

    const sessionsByDate = {};
    for (const s of state.sessions) {
      if (!sessionsByDate[s.date]) sessionsByDate[s.date] = [];
      sessionsByDate[s.date].push(s);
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
        const splitCode = daySessions[0].split === 'C' ? 'E' : daySessions[0].split;
        badge = `<span class="cal-badge mono">${daySessions.length > 1 ? `${daySessions.length}x` : splitCode}</span>`;
      } else if (isRest) {
        badge = '<span class="cal-badge mono">D</span>';
      }

      const title = hasSession
        ? `${formatShortDate(iso)}: ${daySessions.length} sesión(es)`
        : isRest
        ? `${formatShortDate(iso)}: descanso`
        : `${formatShortDate(iso)}: sin registro`;

      cells.push(
        `<button type="button" class="${classes.join(' ')}" data-cal-iso="${iso}" title="${escapeHtml(title)} · Toca para abrir" aria-label="${escapeHtml(title)}"><span class="cal-num mono">${day}</span>${badge}</button>`
      );
    }

    els.monthCalendar.innerHTML = cells.join('');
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

    if (els.kpiTotalSets) els.kpiTotalSets.textContent = String(stats.totalSets);
    if (els.kpiSessions) els.kpiSessions.textContent = `${stats.sessionCount} / ${cycleDaysGoal}`;
    if (els.kpiPrioritySets) els.kpiPrioritySets.textContent = String(stats.prioritySets);

    // Rango de Forja (XP weekly rank)
    const rank = FORGE_RANKS.find((r) => stats.totalSets >= r.min && stats.totalSets <= r.max) || FORGE_RANKS[0];
    if (els.rankBadge) els.rankBadge.textContent = rank.badge;
    if (els.rankTitle) els.rankTitle.textContent = rank.title;
    if (rank.nextMin !== null) {
      const span = Math.max(1, rank.nextMin - rank.min);
      const pct = Math.min(100, Math.round(((stats.totalSets - rank.min) / span) * 100));
      const remaining = Math.max(0, rank.nextMin - stats.totalSets);
      if (els.rankXpLabel) els.rankXpLabel.textContent = `${stats.totalSets} / ${rank.nextMin} series`;
      if (els.rankProgressFill) els.rankProgressFill.style.width = `${pct}%`;
      if (els.rankNextHint) els.rankNextHint.textContent = `Faltan ${remaining} series directas para subir de rango`;
    } else {
      if (els.rankXpLabel) els.rankXpLabel.textContent = `${stats.totalSets} series · MAX`;
      if (els.rankProgressFill) els.rankProgressFill.style.width = '100%';
      if (els.rankNextHint) els.rankNextHint.textContent = 'Rango máximo alcanzado en estos 7 días. Mantén la sobrecarga.';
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

    if (els.weeklyMuscles) {
      els.weeklyMuscles.innerHTML = DEFAULT_MUSCLES.map((m) => {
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
          <article class="muscle-card ${isPriority ? 'is-priority' : ''}">
            <div class="muscle-card-head">
              <div class="muscle-title">
                ${isPriority ? '<span class="priority-star" aria-label="Prioridad">⭐</span>' : ''}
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
      }).join('');
    }
  }

  function renderVolumeCharts(stats) {
    // 1. Donut / Pie Chart (#volume-pie-chart, #volume-pie-legend, #pie-total-label)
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
            <text x="${cx}" y="${cy + 15}" text-anchor="middle" class="pie-center-sub">SERIES</text>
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

    // 2. Compliance Summary (#volume-status-chart, #compliance-pct)
    let okCount = 0;
    let lowCount = 0;
    let highCount = 0;
    let zeroCount = 0;

    for (const m of DEFAULT_MUSCLES) {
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

    const totalMuscles = DEFAULT_MUSCLES.length || 1;
    const compliancePct = Math.round((okCount / totalMuscles) * 100);
    if (els.compliancePct) {
      els.compliancePct.textContent = `${compliancePct}%`;
    }

    if (els.volumeStatusChart) {
      const okW = (okCount / totalMuscles) * 100;
      const lowW = (lowCount / totalMuscles) * 100;
      const highW = (highCount / totalMuscles) * 100;
      const zeroW = (zeroCount / totalMuscles) * 100;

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
      `;
    }
  }

  // ---------------------------------------------------------------------------
  // History View (Historial)
  // ---------------------------------------------------------------------------
  function renderHistoryView() {
    for (const btn of els.historyFilters) {
      const active = btn.dataset.historyFilter === historyFilter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    if (!els.historyList) return;

    const filtered = state.sessions
      .filter((s) => historyFilter === 'all' || s.split === historyFilter)
      .sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return (b.updatedAt || '').localeCompare(a.updatedAt || '');
      });

    if (filtered.length === 0) {
      els.historyList.innerHTML = `
        <div class="empty-state">
          <p>No hay sesiones guardadas${historyFilter !== 'all' ? ` del ${escapeHtml(SPLIT_META[historyFilter]?.label || historyFilter)}` : ''}.</p>
          <p class="muted">Guarda una sesión en «Hoy» o carga la semana de ejemplo en «Ajustes».</p>
        </div>
      `;
      return;
    }

    els.historyList.innerHTML = filtered
      .map((s) => {
        const total = countSessionSets(s.exercises);
        const meta = SPLIT_META[s.split] || SPLIT_META.A;
        const preview = s.exercises
          .filter((ex) => ex.sets > 0)
          .slice(0, 4)
          .map((ex) => `${escapeHtml(ex.name)} <span class="mono">${ex.sets}s</span>`)
          .join(' · ');
        const extraCount = Math.max(0, s.exercises.filter((ex) => ex.sets > 0).length - 4);

        return `
          <article class="history-card" data-session-id="${escapeHtml(s.id)}" data-split-type="${escapeHtml(s.split)}">
            <div class="history-card-head">
              <div>
                <h3 class="history-date">${escapeHtml(formatLongDate(s.date))}</h3>
                <span class="history-split">${escapeHtml(meta.label)} · ${escapeHtml(meta.subtitle)}</span>
              </div>
              <div class="history-total mono">${total} series</div>
            </div>
            ${preview ? `<p class="history-exercises">${preview}${extraCount > 0 ? ` +${extraCount}` : ''}</p>` : ''}
            ${s.notes ? `<p class="history-notes">«${escapeHtml(s.notes)}»</p>` : ''}
            <div class="history-actions">
              <button type="button" class="btn btn-ghost btn-sm" data-history-action="load">Cargar / Editar</button>
              <button type="button" class="btn btn-danger btn-sm" data-history-action="delete">Eliminar</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // ---------------------------------------------------------------------------
  // Settings / Targets Editor (Ajustes)
  // ---------------------------------------------------------------------------
  function renderTargetsEditor() {
    if (!els.targetsEditor) return;
    els.targetsEditor.innerHTML = DEFAULT_MUSCLES.map((m) => {
      const target = getMuscleTarget(m.id);
      return `
        <div class="target-row" data-muscle-id="${m.id}">
          <div class="target-label">
            ${isPriorityMuscle(m.id) ? '<span class="priority-star">⭐</span>' : ''}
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

  // ---------------------------------------------------------------------------
  // Iron Tools: Plate Calculator & 1RM Estimator (Ajustes)
  // ---------------------------------------------------------------------------
  const PLATE_SPECS = [
    { weight: 25, cls: 'p-25', label: '25' },
    { weight: 20, cls: 'p-20', label: '20' },
    { weight: 15, cls: 'p-15', label: '15' },
    { weight: 10, cls: 'p-10', label: '10' },
    { weight: 5, cls: 'p-5', label: '5' },
    { weight: 2.5, cls: 'p-25d', label: '2.5' },
    { weight: 1.25, cls: 'p-125', label: '1.25' },
  ];

  function roundHalf(val) {
    return Math.round(val * 2) / 2;
  }

  function fmtKg(val) {
    return Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, '');
  }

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

    let remaining = Math.round(perSide * 1000); // milligrams-like integer math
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
      ? `<p class="muted plate-remainder">Sobra ${fmtKg(roundHalf(leftoverKg))} kg/lado sin ajustar (total exacto: ${fmtKg(bar + (perSide - leftoverKg) * 2)} kg).</p>`
      : '';

    els.plateResult.innerHTML = `
      <div class="plate-summary">
        <span class="muted">Por lado:</span>
        <strong class="mono">${fmtKg(perSide)} kg</strong>
      </div>
      <div class="plate-visual" aria-label="Discos por lado">${chipsHtml || '<span class="muted">Sin discos exactos (mínimo 1.25 kg/lado).</span>'}</div>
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

    const clampedReps = Math.min(30, Math.max(1, reps));
    const raw1RM = clampedReps === 1 ? w : w * (1 + clampedReps / 30);
    const est = roundHalf(raw1RM);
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
  // Backup: Export JSON / Import JSON / Export CSV / Seed Demo / Clear All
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
        const next = defaultState();
        next.palette = PALETTES.includes(parsed.palette)
          ? parsed.palette
          : parsed.theme === 'light'
          ? 'tiza'
          : state.palette;
        next.lastDarkPalette = PALETTES.includes(parsed.lastDarkPalette) && parsed.lastDarkPalette !== 'tiza'
          ? parsed.lastDarkPalette
          : next.palette !== 'tiza'
          ? next.palette
          : state.lastDarkPalette;
        next.theme = next.palette === 'tiza' ? 'light' : 'dark';
        next.soundEnabled = parsed.soundEnabled !== undefined ? Boolean(parsed.soundEnabled) : state.soundEnabled;
        next.windowMode = parsed.windowMode === 'calendar' ? 'calendar' : 'rolling';
        next.profile = normalizeProfile(parsed.profile);
        if (parsed.targets && typeof parsed.targets === 'object') {
          for (const m of DEFAULT_MUSCLES) {
            const t = parsed.targets[m.id];
            if (t && typeof t === 'object') {
              const min = clampInt(t.min, 0, 40, m.min);
              const max = clampInt(t.max, min, 50, Math.max(min, m.max));
              next.targets[m.id] = { min, max };
            }
          }
        }
        next.sessions = parsed.sessions.filter(isValidSession).map(normalizeSession);
        next.restDays = {};
        if (parsed.restDays && typeof parsed.restDays === 'object') {
          for (const [iso, val] of Object.entries(parsed.restDays)) {
            if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && val) {
              next.restDays[iso] = true;
            }
          }
        }
        state = next;
        saveState();
        applyPalette(state.palette);
        renderSoundControls();
        loadSessionForContext(currentDate, currentSplit);
        renderHeader();
        renderWeekView();
        renderHistoryView();
        renderTargetsEditor();
        showToast(`Importadas ${state.sessions.length} sesiones`);
      } catch {
        showToast('Error al leer el archivo JSON');
      } finally {
        if (els.inputImportJson) els.inputImportJson.value = '';
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  function csvCell(val) {
    const str = String(val ?? '');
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
          SPLIT_META[s.split]?.label || s.split,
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

  function seedDemoWeek() {
    const mon = getMondayOfWeek(parseLocalISO(getTodayLocalISO()));
    const tue = addDays(mon, 1);
    const thu = addDays(mon, 3);
    const fri = addDays(mon, 4);

    const demoSessions = [
      {
        date: toLocalISO(mon),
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
          return { ...ex, weight: weights[ex.name] || '' };
        }),
      },
      {
        date: toLocalISO(tue),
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
          return { ...ex, weight: weights[ex.name] || '' };
        }),
      },
      {
        date: toLocalISO(thu),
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
          return { ...ex, weight: weights[ex.name] || '' };
        }),
      },
      {
        date: toLocalISO(fri),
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
          return { ...ex, weight: weights[ex.name] || '' };
        }),
      },
    ];

    for (const demo of demoSessions) {
      const idx = state.sessions.findIndex(
        (s) => s.date === demo.date && s.split === demo.split
      );
      const record = normalizeSession({
        id: idx !== -1 ? state.sessions[idx].id : uid('ses'),
        ...demo,
        updatedAt: new Date().toISOString(),
      });
      if (idx !== -1) {
        state.sessions[idx] = record;
      } else {
        state.sessions.push(record);
      }
      delete state.drafts[sessionKey(demo.date, demo.split)];
    }

    selectedWeekMonday = mon;
    saveState();
    renderHeader();
    loadSessionForContext(currentDate, currentSplit);
    renderWeekView();
    renderHistoryView();
    showToast('Semana de ejemplo cargada');
    switchTab('semana');
  }

  function clearAllData() {
    if (!confirm('¿Seguro que quieres borrar todas las sesiones y restaurar los objetivos por defecto? Esta acción no se puede deshacer.')) {
      return;
    }
    const theme = state.theme;
    const palette = state.palette;
    const lastDarkPalette = state.lastDarkPalette;
    const soundEnabled = state.soundEnabled;
    state = defaultState();
    state.theme = theme;
    state.palette = palette;
    state.lastDarkPalette = lastDarkPalette;
    state.soundEnabled = soundEnabled;
    saveState();
    selectedWeekMonday = getMondayOfWeek(parseLocalISO(currentDate));
    loadSessionForContext(currentDate, currentSplit);
    renderHeader();
    renderWeekView();
    renderHistoryView();
    renderTargetsEditor();
    showToast('Todos los datos han sido borrados');
  }

  // ---------------------------------------------------------------------------
  // Event Binding
  // ---------------------------------------------------------------------------
  function bindEvents() {
    // Theme & Palette switcher
    els.themeToggle?.addEventListener('click', toggleTheme);
    for (const btn of els.paletteBtns) {
      btn.addEventListener('click', () => {
        const nextPalette = btn.dataset.palette;
        if (!PALETTES.includes(nextPalette)) return;
        applyPalette(nextPalette);
        playMetallicClick(true);
        saveState();
      });
    }

    // Legend banner
    els.btnNextLegend?.addEventListener('click', nextLegend);

    // Sound toggles (header + Ajustes synced)
    els.headerSoundBtn?.addEventListener('click', toggleSound);
    els.soundToggle?.addEventListener('change', (e) => {
      state.soundEnabled = Boolean(e.target.checked);
      renderSoundControls();
      saveState();
      if (state.soundEnabled) playMetallicClick(true);
      showToast(state.soundEnabled ? 'Sonidos metálicos activados' : 'Sonidos silenciados');
    });

    // Onboarding wizard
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

    // Tab navigation
    for (const btn of els.tabBtns) {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    }

    // Split switcher
    for (const btn of els.splitBtns) {
      btn.addEventListener('click', () => {
        const nextSplit = btn.dataset.split;
        if (!nextSplit || nextSplit === currentSplit) return;
        loadSessionForContext(currentDate, nextSplit);
      });
    }

    // Date change, Back to today & Rest day toggle
    els.sessionDate?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (!val || !/^\d{4}-\d{2}-\d{2}$/.test(val)) return;
      loadSessionForContext(val, currentSplit);
    });
    els.btnBackToday?.addEventListener('click', () => {
      const todayISO = getTodayLocalISO();
      loadSessionForContext(todayISO, currentSplit);
      showToast('De vuelta al día de hoy');
    });
    els.btnToggleRestDay?.addEventListener('click', toggleRestDay);

    // Quick exercise preset library
    els.exPresetSelect?.addEventListener('change', (e) => {
      const raw = e.target.value;
      if (!raw || !raw.includes('::')) return;
      const [muscleId, ...nameParts] = raw.split('::');
      const exName = nameParts.join('::');
      if (els.exMuscle && DEFAULT_MUSCLES.some((m) => m.id === muscleId)) {
        els.exMuscle.value = muscleId;
      }
      if (els.exName && exName) {
        els.exName.value = exName;
      }
    });

    // Session notes
    els.sessionNotes?.addEventListener('input', (e) => {
      currentSessionNotes = e.target.value;
      persistCurrentEdits();
    });

    // Log mode switcher (Por ejercicios / Modo rápido)
    for (const btn of els.logModeBtns) {
      btn.addEventListener('click', () => {
        setLogMode(btn.dataset.logMode);
        playMetallicClick(true);
      });
    }

    // Quick sets panel delegation
    els.quickSetsList?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-quick-action]');
      if (!btn) return;
      const row = btn.closest('[data-quick-muscle]');
      if (!row) return;
      const muscleId = row.dataset.quickMuscle;
      const delta = btn.dataset.quickAction === 'inc' ? 1 : -1;
      adjustQuickSets(muscleId, delta);
    });

    // Exercise list delegation
    els.exerciseList?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const card = btn.closest('[data-ex-id]');
      if (!card) return;
      const exId = card.dataset.exId;
      const ex = currentExercises.find((item) => item.id === exId);
      if (!ex) return;

      const action = btn.dataset.action;
      if (action === 'inc-sets') {
        const prevStats = computeWeekStats(getMondayOfWeek(parseLocalISO(currentDate)));
        const prevMuscleTotal = prevStats.byMuscle[ex.muscle] || 0;
        const target = getMuscleTarget(ex.muscle);

        ex.sets = Math.min(20, ex.sets + 1);
        const valEl = card.querySelector('[data-role="sets-value"]');
        if (valEl) valEl.textContent = String(ex.sets);
        playMetallicClick(true);
        updateSessionTotalSets();
        persistCurrentEdits();

        // Spark celebration if this bump lands the muscle into optimal range
        const nextStats = computeWeekStats(getMondayOfWeek(parseLocalISO(currentDate)));
        const nextMuscleTotal = nextStats.byMuscle[ex.muscle] || 0;
        if (prevMuscleTotal < target.min && nextMuscleTotal >= target.min && nextMuscleTotal <= target.max) {
          const rect = btn.getBoundingClientRect();
          spawnSparks(rect.left + rect.width / 2, rect.top + rect.height / 2, 28);
          showToast(`${getMuscleById(ex.muscle).name} en rango óptimo`);
        }
      } else if (action === 'dec-sets') {
        ex.sets = Math.max(0, ex.sets - 1);
        const valEl = card.querySelector('[data-role="sets-value"]');
        if (valEl) valEl.textContent = String(ex.sets);
        playMetallicClick(false);
        updateSessionTotalSets();
        persistCurrentEdits();
      } else if (action === 'edit') {
        openExerciseDialog(ex);
      } else if (action === 'delete') {
        currentExercises = currentExercises.filter((item) => item.id !== exId);
        persistCurrentEdits();
        renderExercises();
        updateSessionTotalSets();
        showToast('Ejercicio eliminado');
      }
    });

    els.exerciseList?.addEventListener('change', (e) => {
      const input = e.target.closest('[data-field]');
      if (!input) return;
      const card = input.closest('[data-ex-id]');
      if (!card) return;
      const ex = currentExercises.find((item) => item.id === card.dataset.exId);
      if (!ex) return;

      const field = input.dataset.field;
      if (field === 'weight') ex.weight = input.value.trim();
      if (field === 'reps') ex.reps = input.value.trim();
      if (field === 'rir') ex.rir = RIR_OPTIONS.includes(input.value) ? input.value : '1';
      persistCurrentEdits();
    });

    // Add / Save / Clear session buttons
    els.btnAddExercise?.addEventListener('click', () => openExerciseDialog(null));
    els.btnSaveSession?.addEventListener('click', saveCurrentSession);
    els.btnNewBlank?.addEventListener('click', clearCurrentSession);

    // Dialog buttons
    els.exerciseForm?.addEventListener('submit', handleSaveExercise);
    els.btnCancelExercise?.addEventListener('click', closeExerciseDialog);
    els.btnSaveExercise?.addEventListener('click', handleSaveExercise);
    els.dialog?.addEventListener('click', (e) => {
      if (e.target === els.dialog) closeExerciseDialog();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && els.dialog?.hasAttribute('open')) {
        closeExerciseDialog();
      }
    });

    // Timer
    for (const btn of els.timerPresets) {
      btn.addEventListener('click', () => setTimerPreset(btn.dataset.timer));
    }
    els.timerToggle?.addEventListener('click', toggleTimer);
    els.timerReset?.addEventListener('click', resetTimer);

    // Window mode switcher (Últimos 7 días / Semana L-D)
    for (const btn of els.windowModeBtns) {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.windowMode === 'calendar' ? 'calendar' : 'rolling';
        if (state.windowMode === mode) return;
        state.windowMode = mode;
        saveState();
        playMetallicClick(true);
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
      const iso = btn.dataset.calIso;
      if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
      const savedOnDay = state.sessions.find((s) => s.date === iso);
      const targetSplit = savedOnDay ? savedOnDay.split : currentSplit;
      loadSessionForContext(iso, targetSplit);
      switchTab('hoy');
      playMetallicClick(true);
      showToast(`${formatLongDate(iso)}`);
    });

    // Clickable L-D strip: jump to any day in Hoy
    els.weekDaysStrip?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-day-iso]');
      if (!btn) return;
      const iso = btn.dataset.dayIso;
      if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
      const savedOnDay = state.sessions.find((s) => s.date === iso);
      const targetSplit = savedOnDay ? savedOnDay.split : currentSplit;
      loadSessionForContext(iso, targetSplit);
      switchTab('hoy');
      playMetallicClick(true);
      showToast(`${formatLongDate(iso)}`);
    });

    // History filters & actions
    for (const btn of els.historyFilters) {
      btn.addEventListener('click', () => {
        historyFilter = btn.dataset.historyFilter || 'all';
        renderHistoryView();
      });
    }

    els.historyList?.addEventListener('click', (e) => {
      const card = e.target.closest('[data-session-id]');
      if (!card) return;
      const sid = card.dataset.sessionId;
      const session = state.sessions.find((s) => s.id === sid);
      if (!session) return;

      const btn = e.target.closest('[data-history-action]');
      const action = btn ? btn.dataset.historyAction : 'load';
      if (action === 'load') {
        loadSessionForContext(session.date, session.split);
        switchTab('hoy');
        showToast(`Sesión del ${formatShortDate(session.date)} cargada`);
      } else if (action === 'delete') {
        if (!confirm(`¿Eliminar la sesión del ${formatShortDate(session.date)} (${SPLIT_META[session.split]?.label || session.split})?`)) {
          return;
        }
        state.sessions = state.sessions.filter((s) => s.id !== sid);
        if (currentSessionId === sid) {
          currentSessionId = null;
        }
        saveState();
        renderHeader();
        renderHistoryView();
        renderWeekView();
        renderLastSessionHint();
        showToast('Sesión eliminada');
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
      saveState();
      renderWeekView();
      showToast(`Objetivo de ${getMuscleById(muscleId).name} actualizado`);
    });

    // Iron Tools (Calculadoras)
    els.plateTarget?.addEventListener('input', renderPlateCalculator);
    els.plateBar?.addEventListener('change', renderPlateCalculator);
    els.rmWeight?.addEventListener('input', renderRmEstimator);
    els.rmReps?.addEventListener('input', renderRmEstimator);

    // Backup & Demo buttons
    els.btnExportJson?.addEventListener('click', exportJSON);
    if (els.btnImportJson && els.btnImportJson.tagName !== 'LABEL') {
      els.btnImportJson.addEventListener('click', () => els.inputImportJson?.click());
    }
    els.inputImportJson?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      handleImportJSON(file);
    });
    els.btnExportCsv?.addEventListener('click', exportCSV);
    els.btnSeedDemo?.addEventListener('click', seedDemoWeek);
    els.btnClearAll?.addEventListener('click', clearAllData);
  }

  // ---------------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------------
  function init() {
    applyPalette(state.palette);
    renderSoundControls();
    populateMuscleSelect();
    populateExercisePresetSelect();
    renderLegend(false);
    renderHeader();
    renderTimer();
    loadSessionForContext(currentDate, currentSplit);
    setLogMode(logMode);
    renderWeekView();
    renderHistoryView();
    renderTargetsEditor();
    renderPlateCalculator();
    renderRmEstimator();
    bindEvents();

    window.addEventListener('forja:cloud-loaded', () => {
      state = loadState();
      applyPalette(state.palette);
      renderSoundControls();
      populateMuscleSelect();
      populateExercisePresetSelect();
      renderHeader();
      loadSessionForContext(currentDate, currentSplit);
      renderWeekView();
      renderHistoryView();
      renderTargetsEditor();
      renderPlateCalculator();
      renderRmEstimator();
      if (!state.profile?.onboardingDone && !document.body.classList.contains('auth-locked')) {
        openOnboardingDialog();
      }
    });

    const maybeShowOnboarding = () => {
      if (!state.profile?.onboardingDone && !document.body.classList.contains('auth-locked')) {
        openOnboardingDialog();
      }
    };

    window.addEventListener('forja:auth-unlocked', () => {
      setTimeout(maybeShowOnboarding, 250);
    });

    setTimeout(maybeShowOnboarding, 400);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
