/* ¡Se me fue el camión! — CARRERA DE SOFÍA (V59.3.0): continuar la historia, misiones terminadas, estadísticas, logros
   y porcentaje completado. Lógica pura sobre el objeto de guardado (sin DOM), como upgrades.js.
   · Continuar: cada mundo ya guardaba la parada más lejana a la que se llegó (save.missions). Si el mundo no se ha
     terminado, el botón principal del menú sigue desde ahí; al abrir el juego se elige el primer mundo de la historia
     que falta terminar.
   · Terminadas: save.cleared[id] = veces que se terminó cada misión. Antes no se guardaba: `missions` también sube con
     solo llegar a la última parada y el menú libre deja empezar cualquier mundo, así que no servía para saberlo.
   · Estadísticas: save.stats (tiempo jugado, enemigos, jefes, caídas, cristales al banco, ayudas de las gatas, derribos).
   · Logros: save.ach[id] = 1. check(save) desbloquea los que ya se cumplen con lo guardado y devuelve los nuevos; así
     también se reconocen al cargar una partida de antes de V59.3.0.
   La práctica (selección libre) nunca llega aquí: Game juega con una copia del guardado que no se escribe. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  /** Orden de la historia: La Calzada va entre Guadalajara y el submarino. */
  const ORDER = ['escuela', 'guadalajara', 'calzada', 'submarino', 'espacial', 'parafalls'];
  const EXTRA_ORDER = ['motocross', 'puente_grande', 'huentitan', 'metro_l3'];
  const WORLD = { escuela: 'LA ESCUELA', guadalajara: 'GUADALAJARA', calzada: 'LA CALZADA', submarino: 'EL SUBMARINO', espacial: 'EL ESPACIO', parafalls: 'CASCADAS DEL CIELO', motocross: 'MOTOCROSS', puente_grande: 'PUENTE GRANDE', huentitan: 'HUENTITÁN', metro_l3: 'METRO LÍNEA 3', zona_cero: 'ZONA CERO · SOFÍA' };
  /** Zonas secretas de la historia (room.secret en world.js) y jefes secretos (foe.kind); una prueba los compara con el mundo. */
  const SECRETS = ['aula_escolar', 'santuario', 'estacion'];
  const SECRET_BOSSES = ['pulpo_abismo', 'marciano'];
  const STATS = ['time', 'kills', 'bosses', 'deaths', 'gems', 'cats', 'takedowns'];

  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const pos = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0);

  /** Tramos de un mundo (la Calzada: sus 5 tramos de persecución). */
  function length(id) {
    if (id === 'calzada') return NS.Chase ? NS.Chase.SECTIONS.length : 5;
    if (id === 'motocross') return NS.Motocross && NS.Motocross.TRACKS ? NS.Motocross.TRACKS.length : 3;
    if (id === 'zona_cero') return 7;   // V77: las 7 zonas de Guadalajara de Zona Cero
    if (EXTRA_ORDER.includes(id)) return 1;
    const M = NS.LEVELS && NS.LEVELS.MISSIONS && NS.LEVELS.MISSIONS.find((m) => m.id === id);
    return M ? M.levels.length : 0;
  }
  /** Ids de todos los tramos con contrato (para las medallas de objetivo opcional). */
  function tramoIds() {
    const P = NS.Contracts && NS.Contracts.PLAN, out = [];
    for (const M of (NS.LEVELS && NS.LEVELS.MISSIONS) || []) for (const d of M.levels) if (!P || (P[d.id] && P[d.id].bonus)) out.push(d.id);
    return out;
  }

  /** Partidas anteriores a V59.3.0: qué misiones se terminaron, con lo que sí se guardaba. La calificación (se guarda al
      ganar desde la parada 1), las victorias de la Calzada y el epílogo lo prueban; además, ganar deja el mundo completo
      abierto y abre el siguiente, así que «todas sus paradas + la siguiente misión abierta» también cuenta. */
  function migrateCleared(save) {
    const out = {}, ranks = isObj(save.ranks) ? save.ranks : {}, m = isObj(save.missions) ? save.missions : {};
    ORDER.forEach((id, i) => {
      const next = ORDER[i + 1], n = length(id);
      if (ranks[id] || (id === 'calzada' && save.chase && save.chase.wins > 0) || (id === 'parafalls' && save.epilogue) ||
          (next && n > 0 && (m[id] | 0) >= n && (m[next] | 0) >= 1)) out[id] = 1;
    });
    return out;
  }
  /** Cristales que pasaron por el banco: lo que hay más lo gastado en mejoras (no se guardaba el total). */
  function bankedSoFar(save) {
    let n = pos(save.bank);
    const UP = NS.Upgrades;
    if (UP && isObj(save.upgrades)) for (const u of UP.CATALOG) for (let l = 0; l < UP.level(save, u.id); l++) n += u.cost[l];
    return n;
  }

  /** Deja el guardado con todo lo que usa este módulo (idempotente). */
  function ensure(save) {
    if (!isObj(save.stats)) save.stats = { gems: bankedSoFar(save) };
    for (const k of STATS) save.stats[k] = pos(save.stats[k]);
    if (!isObj(save.cleared)) save.cleared = migrateCleared(save);
    if (!isObj(save.ach)) save.ach = {};
    if (!isObj(save.feats)) save.feats = {};
    if (!isObj(save.beaten)) save.beaten = {};
    return save;
  }
  /** Suma a una estadística. */
  function add(save, key, n = 1) {
    if (!isObj(save.stats)) ensure(save);
    save.stats[key] = pos(save.stats[key]) + (Number.isFinite(n) && n > 0 ? n : 0);
    return save.stats[key];
  }
  /** Misión terminada (fuera de práctica). run: { fullRun, hits, deaths, difficulty }. Las hazañas solo cuentan desde
      la parada 1, como la calificación. */
  function win(save, id, run) {
    ensure(save);
    save.cleared[id] = (save.cleared[id] | 0) + 1;
    if (run && run.fullRun) {
      if (!(run.hits > 0) && !(run.deaths > 0)) save.feats.intacta = 1;
      if (run.difficulty === 'dificil') save.feats.dificil = 1;
    }
  }
  /** Jefe vencido: cuenta para la estadística; los secretos además quedan anotados. */
  function bossBeaten(save, kind, secret) {
    add(save, 'bosses');
    if (secret && SECRET_BOSSES.includes(kind)) save.beaten[kind] = 1;
  }
  /** Sucesos de la Calzada que cuentan (main.js los pasa fuera de práctica). El tráiler no emite «takedown». */
  function chaseEvent(save, e) {
    if (!e) return;
    if (e.type === 'takedown') add(save, 'takedowns');
    else if (e.type === 'bossDefeated') { add(save, 'bosses'); if (!e.mini) add(save, 'takedowns'); }
    else if (e.type === 'cats') add(save, 'cats');
    else if (e.type === 'gameover') add(save, 'deaths');
  }

  const cleared = (s, id) => (s.cleared && s.cleared[id]) > 0;
  /** Parada (índice) desde la que se continúa un mundo: la más lejana alcanzada, si el mundo no se ha terminado. */
  function resume(save, id) {
    if (cleared(save, id)) return 0;
    const n = ((isObj(save.missions) && save.missions[id]) | 0) - 1;
    return Math.max(0, Math.min(length(id) - 1, n));
  }
  /** Primer mundo de la historia que falta terminar (null: la historia está completa). */
  function nextStory(save) { return ORDER.find((id) => !cleared(save, id)) || null; }
  const allComplete = (save) => !nextStory(save) && EXTRA_ORDER.every((id) => cleared(save, id));
  const extrasPending = (save) => EXTRA_ORDER.filter((id) => !cleared(save, id));

  /* ---------- Logros ---------- */
  const keys = (s) => (NS.STORY ? NS.STORY.ITEMS.filter((it) => s.items && s.items[it.id]).length : 0);
  const secrets = (s) => SECRETS.filter((id) => s.secrets && s.secrets[id]).length;
  const medals = (s) => tramoIds().filter((id) => s.contracts && s.contracts[id] && s.contracts[id].bonus).length;
  const ranksS = (s) => ORDER.filter((id) => s.ranks && s.ranks[id] === 'S').length;
  const upgradesMaxed = (s) => { const UP = NS.Upgrades; return UP ? UP.CATALOG.filter((u) => UP.level(s, u.id) >= u.cost.length).length : 0; };
  const anyUpgrade = (s) => { const UP = NS.Upgrades; return UP ? UP.CATALOG.some((u) => UP.level(s, u.id) > 0) : false; };
  const story = (id, icon, name, text) => ({ id, cat: 'HISTORIA', icon, name, text, ok: (s) => cleared(s, id) });
  // goal/value: logros con avance (el panel muestra «12 / 20» mientras faltan).
  const ACHIEVEMENTS = [
    story('escuela', '🎒', '¡ALCANCÉ LA RUTA 6!', 'Termina La Escuela.'),
    story('guadalajara', '🌆', 'TAPATÍA DE CORAZÓN', 'Cruza Guadalajara hasta la Plaza de las Jacarandas.'),
    story('calzada', '🏍', 'PILOTO DE LA CALZADA', 'Escapa por La Calzada y vuela sobre la barranca.'),
    story('submarino', '🔱', 'REINA DEL ABISMO', 'Vence a Poseidón y abre la escotilla del fondo del mar.'),
    story('espacial', '🚀', 'DE VUELTA A LA TIERRA', 'Vence al Emperador Marciano y toma el módulo de regreso.'),
    story('parafalls', '🌈', 'CASCADAS DEL CIELO', 'Termina las Cascadas del Cielo.'),
    { id: 'zona_cero', cat: 'HISTORIA', icon: '🧟', name: 'GUADALAJARA LIBERADA', text: 'Libera las 7 zonas de Zona Cero · Sofía (se abre al pasar La Calzada).', goal: 7, value: (s) => Math.min(7, (s.cleared && s.cleared.zona_cero) | 0) },
    { id: 'extras', cat: 'HISTORIA', icon: '🏁', name: 'TODO COMPLETO', text: 'Termina también Motocross, Puente Grande, Huentitán y Metro Línea 3.', goal: EXTRA_ORDER.length, value: (s) => EXTRA_ORDER.filter((id) => cleared(s, id)).length },
    { id: 'llave', cat: 'COLECCIÓN', icon: '🔑', name: 'LA PRIMERA LLAVE', text: 'Recupera un objeto de la mochila con su llave USB.', ok: (s) => keys(s) >= 1 },
    { id: 'llaves', cat: 'COLECCIÓN', icon: '💾', name: 'ARCHIVO 01 COMPLETO', text: 'Recupera las seis llaves USB.', goal: 6, value: keys },
    { id: 'epilogo', cat: 'COLECCIÓN', icon: '🎬', name: 'NOS VEMOS EN PUENTE GRANDE', text: 'Desbloquea la escena post-créditos.', ok: (s) => !!s.epilogue },
    { id: 'secreto', cat: 'COLECCIÓN', icon: '🕳', name: '¿QUÉ HAY AHÍ ABAJO?', text: 'Entra a una zona secreta.', ok: (s) => secrets(s) >= 1 },
    { id: 'secretos', cat: 'COLECCIÓN', icon: '🗺', name: 'EXPLORADORA', text: 'Entra a las tres zonas secretas.', goal: SECRETS.length, value: secrets },
    { id: 'jefe', cat: 'COMBATE', icon: '⭐', name: '¡JEFE DERROTADO!', text: 'Vence a tu primer jefe.', ok: (s) => s.stats.bosses >= 1 },
    { id: 'jefes', cat: 'COMBATE', icon: '👑', name: 'CAZADORA DE JEFES', text: 'Vence a 20 jefes.', goal: 20, value: (s) => s.stats.bosses },
    { id: 'ocultos', cat: 'COMBATE', icon: '🐙', name: 'LO QUE NADIE VIO', text: 'Vence a los dos jefes secretos.', goal: SECRET_BOSSES.length, value: (s) => SECRET_BOSSES.filter((k) => s.beaten[k]).length },
    { id: 'enemigos', cat: 'COMBATE', icon: '💥', name: 'LIMPIANDO EL CAMINO', text: 'Derrota a 200 enemigos.', goal: 200, value: (s) => s.stats.kills },
    { id: 'gatas', cat: 'COMBATE', icon: '🐾', name: 'EQUIPO GATUNO', text: 'Pide ayuda a Luna y Morita 30 veces.', goal: 30, value: (s) => s.stats.cats },
    { id: 'derribos', cat: 'COMBATE', icon: '🚓', name: '¡FUERA DE LA CALZADA!', text: 'Derriba 6 vehículos en una sola persecución (y gánala).', ok: (s) => !!(s.chase && s.chase.bestTakedowns >= 6) },
    { id: 'rangoS', cat: 'HABILIDAD', icon: '🏅', name: 'CALIFICACIÓN S', text: 'Consigue una S en cualquier misión.', ok: (s) => ranksS(s) >= 1 },
    { id: 'rangosS', cat: 'HABILIDAD', icon: '🏆', name: 'PERFECCIONISTA', text: 'Consigue S en las seis misiones.', goal: ORDER.length, value: ranksS },
    { id: 'intacta', cat: 'HABILIDAD', icon: '💖', name: 'SIN UN RASGUÑO', text: 'Termina una misión desde la parada 1 sin recibir un solo golpe.', ok: (s) => !!s.feats.intacta },
    { id: 'dificil', cat: 'HABILIDAD', icon: '🔥', name: 'NIVEL EXPERTA', text: 'Termina una misión en DIFÍCIL desde la parada 1.', ok: (s) => !!s.feats.dificil },
    { id: 'opcionales', cat: 'HABILIDAD', icon: '🎖', name: 'Y UN POQUITO MÁS', text: 'Cumple el objetivo opcional de 10 tramos.', goal: 10, value: medals },
    { id: 'medallas', cat: 'HABILIDAD', icon: '🥇', name: 'TODAS LAS MEDALLAS', text: 'Cumple el objetivo opcional de todos los tramos.', goal: () => tramoIds().length, value: medals },
    { id: 'mejora', cat: 'TIENDA', icon: '🛒', name: 'CLIENTA DE DOÑA TÓXICA', text: 'Compra tu primera mejora.', ok: anyUpgrade },
    { id: 'mejoras', cat: 'TIENDA', icon: '⚡', name: 'TODO AL MÁXIMO', text: 'Sube todas las mejoras al nivel máximo.', goal: () => (NS.Upgrades ? NS.Upgrades.CATALOG.length : 6), value: upgradesMaxed },
    { id: 'banco', cat: 'TIENDA', icon: '💎', name: 'ALCANCÍA LLENA', text: 'Guarda 1 000 cristales en el banco (en total).', goal: 1000, value: (s) => s.stats.gems }
  ];
  const goalOf = (a) => (typeof a.goal === 'function' ? a.goal() : a.goal);
  /** Avance de un logro: { have, of } (of = 0 si es de sí/no). */
  function progressOf(save, a) {
    if (a.value) { const of = goalOf(a); return { have: Math.min(of, Math.floor(a.value(save) || 0)), of }; }
    return { have: a.ok(save) ? 1 : 0, of: 0 };
  }
  const done = (save, a) => (a.value ? (a.value(save) || 0) >= goalOf(a) : !!a.ok(save));
  /** Desbloquea los logros que ya se cumplen y devuelve los nuevos (en el orden del catálogo). */
  function check(save) {
    ensure(save);
    const out = [];
    for (const a of ACHIEVEMENTS) if (!save.ach[a.id] && done(save, a)) { save.ach[a.id] = 1; out.push(a); }
    return out;
  }

  /** Porcentaje completado: cada misión, llave USB, zona secreta y logro cuenta igual. */
  function completion(save) {
    ensure(save);
    const parts = [
      { id: 'misiones', label: 'MISIONES TERMINADAS', have: ORDER.filter((id) => cleared(save, id)).length, of: ORDER.length },
      { id: 'extras', label: 'EXTRAS TERMINADOS', have: EXTRA_ORDER.filter((id) => cleared(save, id)).length, of: EXTRA_ORDER.length },
      { id: 'llaves', label: 'LLAVES USB', have: keys(save), of: NS.STORY ? NS.STORY.ITEMS.length : 6 },
      { id: 'secretos', label: 'ZONAS SECRETAS', have: secrets(save), of: SECRETS.length },
      { id: 'logros', label: 'LOGROS', have: ACHIEVEMENTS.filter((a) => save.ach[a.id]).length, of: ACHIEVEMENTS.length }
    ];
    const have = parts.reduce((n, p) => n + p.have, 0), of = parts.reduce((n, p) => n + p.of, 0);
    return { pct: of ? Math.floor((100 * have) / of) : 0, parts };
  }

  NS.Progress = { ORDER, EXTRA_ORDER, WORLD, allComplete, extrasPending, SECRETS, SECRET_BOSSES, STATS, ACHIEVEMENTS, ensure, add, win, bossBeaten, chaseEvent,
    resume, nextStory, length, tramoIds, check, progressOf, completion, migrateCleared, bankedSoFar };
})(typeof globalThis !== 'undefined' ? globalThis : window);
