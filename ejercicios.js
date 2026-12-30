/* Forja Meseta — Biblioteca de ejercicios y buscador: datos y funciones puras, sin DOM ni red.
   Lo usan app.js en el navegador (window.FORJA_EJERCICIOS) y los tests en Node.
   Los nombres enlazan el historial de cada uno: se pueden añadir, no renombrar. */
(() => {
  'use strict';

  const LIBRARY = {
    espalda: [
      'Jalón al pecho', 'Jalón agarre neutro', 'Remo con apoyo de pecho', 'Remo con barra', 'Remo en polea baja', 'Pull-over en polea', 'Dominadas',
      'Dominadas supinas', 'Dominadas agarre neutro', 'Dominadas asistidas', 'Jalón supino', 'Jalón agarre ancho', 'Jalón a una mano', 'Jalón en máquina convergente',
      'Pull-over en máquina', 'Pull-over con mancuerna', 'Remo Pendlay', 'Remo con barra supino', 'Remo con mancuerna a una mano', 'Remo en barra T', 'Remo en T con apoyo',
      'Remo en máquina', 'Remo en máquina a una mano', 'Remo en polea a una mano', 'Remo en polea agarre ancho', 'Remo en multipower', 'Remo seal', 'Remo Meadows', 'Remo invertido',
      'Remo con mancuernas en banco inclinado', 'Peso muerto', 'Rack pull',
    ],
    biceps: [
      'Curl en banco inclinado', 'Curl barra EZ', 'Curl predicador', 'Curl martillo', 'Curl en polea baja',
      'Curl con barra', 'Curl con mancuernas', 'Curl alterno con mancuernas', 'Curl concentrado', 'Curl araña', 'Curl bayesian en polea', 'Curl en polea alta', 'Curl en máquina',
      'Curl predicador en máquina', 'Curl predicador con mancuerna', 'Curl martillo en polea con cuerda', 'Curl martillo cruzado', 'Curl Zottman', 'Curl 21', 'Curl drag con barra',
    ],
    pecho: [
      'Press inclinado mancuernas', 'Press plano barra/máquina', 'Press inclinado máquina', 'Cruces en polea', 'Fondos en paralelas',
      'Press de banca', 'Press de banca con pausa', 'Press plano mancuernas', 'Press plano máquina', 'Press inclinado barra', 'Press inclinado multipower', 'Press plano multipower',
      'Press declinado barra', 'Press declinado máquina', 'Press convergente', 'Press en el suelo', 'Cruces en polea alta', 'Cruces en polea baja', 'Cruces en polea en banco inclinado',
      'Aperturas con mancuernas', 'Aperturas inclinadas con mancuernas', 'Aperturas en máquina (peck deck)', 'Flexiones', 'Flexiones con lastre', 'Fondos asistidos',
    ],
    deltoide_lat: [
      'Elevaciones laterales polea', 'Elevaciones laterales mancuernas', 'Elevaciones laterales máquina',
      'Elevaciones laterales sentado', 'Elevaciones laterales en banco inclinado', 'Elevaciones laterales polea a una mano', 'Elevaciones laterales tras la espalda en polea',
      'Elevaciones laterales inclinado agarrado', 'Elevaciones en Y en polea',
    ],
    deltoide_post: [
      'Pájaros / Face pull', 'Pájaros en máquina (peck deck inverso)', 'Pájaros con mancuernas',
      'Face pull', 'Pájaros en polea', 'Pájaros en polea a una mano', 'Pájaros con apoyo de pecho', 'Remo al deltoide posterior', 'Remo abierto en polea',
    ],
    deltoide_ant: [
      'Press militar mancuernas', 'Press militar barra/máquina', 'Elevaciones frontales',
      'Press militar barra', 'Press militar sentado', 'Press militar multipower', 'Press de hombros en máquina', 'Press Arnold', 'Press landmine', 'Push press',
      'Elevaciones frontales en polea', 'Elevaciones frontales con disco',
    ],
    triceps: [
      'Extensión tríceps polea', 'Extensión sobre la cabeza en polea', 'Press francés', 'Fondos en banco / máquina',
      'Extensión tríceps con cuerda', 'Extensión tríceps con barra en polea', 'Extensión tríceps a una mano en polea', 'Extensión sobre la cabeza con mancuerna', 'Extensión cruzada en polea',
      'Press francés con mancuernas', 'Press francés en banco inclinado', 'Press de banca agarre cerrado', 'Press JM', 'Patada de tríceps en polea', 'Patada de tríceps con mancuerna',
      'Fondos en máquina', 'Fondos entre bancos', 'Flexiones diamante', 'Extensión tríceps en máquina',
    ],
    cuadriceps: [
      'Prensa o Sentadilla', 'Sentadilla hack', 'Extensiones de cuádriceps', 'Zancadas / Búlgaras',
      'Sentadilla con barra', 'Sentadilla frontal', 'Sentadilla con pausa', 'Sentadilla multipower', 'Sentadilla goblet', 'Sentadilla péndulo', 'Sentadilla belt squat', 'Sentadilla en máquina V',
      'Sentadilla sissy', 'Prensa 45°', 'Prensa horizontal', 'Prensa a una pierna', 'Prensa pies bajos', 'Extensiones a una pierna', 'Sentadilla búlgara', 'Sentadilla búlgara multipower',
      'Zancadas caminando', 'Zancadas atrás', 'Subidas al cajón',
    ],
    isquios: [
      'Peso muerto rumano', 'Curl femoral tumbado', 'Curl femoral sentado', 'Hip thrust',
      'Peso muerto rumano mancuernas', 'Peso muerto rumano a una pierna', 'Peso muerto piernas rígidas', 'Peso muerto sumo', 'Peso muerto barra hexagonal', 'Buenos días',
      'Curl femoral de pie', 'Curl femoral a una pierna', 'Curl nórdico', 'Glute ham raise', 'Hiperextensiones', 'Hip thrust en máquina', 'Hip thrust multipower', 'Hip thrust a una pierna',
      'Puente de glúteo', 'Patada de glúteo en polea', 'Patada de glúteo en máquina', 'Pull through en polea', 'Abductores en máquina', 'Abducción en polea', 'Prensa pies altos',
    ],
    gemelo: [
      'Elevación de gemelos de pie', 'Elevación de gemelos sentado', 'Gemelos en prensa',
      'Elevación de gemelos multipower', 'Elevación de gemelos en hack', 'Elevación de gemelos a una pierna', 'Elevación de gemelos con mancuerna', 'Gemelos burro (donkey)', 'Tibial anterior',
    ],
    abdomen: [
      'Crunch en polea', 'Elevación de piernas colgado', 'Rueda abdominal', 'Crunch en máquina',
      'Crunch', 'Crunch declinado', 'Crunch inverso', 'Elevación de rodillas colgado', 'Elevación de piernas tumbado', 'Elevación de piernas en paralelas', 'Dragon flag', 'Plancha con lastre',
      'Leñador en polea', 'Press Pallof', 'Giro ruso', 'Flexión lateral con mancuerna',
    ],
    antebrazos: [
      'Curl de muñeca', 'Curl inverso barra/Z', 'Paseo del granjero',
      'Curl de muñeca tras la espalda', 'Extensión de muñeca', 'Curl inverso en polea', 'Rodillo de muñeca', 'Colgarse de la barra', 'Pinza con disco', 'Cerrar la pinza (gripper)',
    ],
    trapecio: [
      'Encogimientos con mancuernas', 'Encogimientos en multipower', 'Remo al mentón ancho',
      'Encogimientos con barra', 'Encogimientos en polea', 'Encogimientos en máquina', 'Encogimientos en banco inclinado', 'Encogimientos barra hexagonal', 'Remo al mentón en polea', 'Elevaciones en Y en banco inclinado',
      'Remo Kelso',
    ],
    aductores: [
      'Aductores en máquina', 'Sentadilla sumo', 'Aducción en polea',
      'Plancha Copenhague', 'Zancada lateral', 'Sentadilla cosaca', 'Prensa pies abiertos',
    ],
  };

  const plain = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

  // Otras formas de llamar a lo mismo: se buscan, pero no se enseñan.
  const ALIASES = [
    [/press.*banca|press plano/, 'bench banca pecho plano'], [/sentadilla/, 'squat'], [/peso muerto/, 'deadlift'], [/rumano/, 'rdl'], [/jalon/, 'pulldown polea alta'],
    [/dominada/, 'pull up chin up'], [/remo/, 'row'], [/peck deck/, 'contractora fly mariposa'], [/apertura|cruce/, 'fly'], [/militar|hombro/, 'hombro overhead ohp'],
    [/lateral/, 'hombro'], [/pajaro|face pull/, 'hombro deltoide posterior'], [/predicador/, 'scott banco'], [/multipower/, 'smith guiada'], [/hexagonal/, 'trap bar'],
    [/femoral/, 'leg curl isquio'], [/extensiones de cuadriceps|extensiones a una/, 'leg extension cuadriceps'], [/prensa/, 'leg press'], [/hip thrust|gluteo/, 'gluteo cadera'],
    [/zancada/, 'lunge'], [/fondos/, 'dips'], [/encogimiento/, 'shrug trapecio'], [/paseo del granjero/, 'farmer walk'], [/plancha/, 'plank'], [/flexiones/, 'push up'],
    [/hiperextensiones/, 'lumbar espalda baja'], [/gemelo/, 'calf pantorrilla'], [/triceps/, 'pushdown'], [/frances/, 'rompecraneos skullcrusher triceps'], [/subidas/, 'step up'],
  ];

  const entry = (name, muscle, own = false) => {
    const text = plain(name);
    return { name, muscle, own, text, search: ` ${text} ${ALIASES.filter(([re]) => re.test(text)).map(([, words]) => words).join(' ')}` };
  };
  const ALL = Object.entries(LIBRARY).flatMap(([muscle, names]) => names.map((name) => entry(name, muscle)));

  /* Busca por trozos de palabra, en cualquier orden. Los ejercicios propios (`own`: [{ name, muscle }])
     salen primero y sustituyen a los iguales de la biblioteca. */
  function searchExercises(query, { muscle = '', own = [] } = {}) {
    const seen = new Set();
    const mine = own.map((ex) => entry(ex.name, ex.muscle, true));
    const words = plain(query).split(' ').filter(Boolean);
    return [...mine, ...ALL]
      .filter((ex) => ex.text && !seen.has(ex.text) && seen.add(ex.text))
      .filter((ex) => (!muscle || ex.muscle === muscle) && words.every((w) => ex.search.includes(` ${w}`)))
      .map((ex, i) => ({ ex, i, rank: words.length && ex.text.startsWith(words[0]) ? 0 : 1 }))
      .sort((a, b) => a.rank - b.rank || b.ex.own - a.ex.own || a.i - b.i)
      .map(({ ex }) => ({ name: ex.name, muscle: ex.muscle, own: ex.own }));
  }

  const api = { LIBRARY, searchExercises };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.FORJA_EJERCICIOS = api;
})();
