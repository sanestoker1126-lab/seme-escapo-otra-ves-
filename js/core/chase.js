/* ¡Se me fue el camión! — MISIÓN ESPECIAL · LA CALZADA (persecución en vehículo).
   Sofía arranca la moto de su mamá (Doña Tóxica) junto al Parque Agua Azul y cruza la Calzada Olímpica perseguida
   por patrullas y por la banda
   de Los Zopilotes. Tres carriles vistos de lado; el camino avanza en x (unidades de mundo ≈ px con zoom 1).
   Lógica pura y determinista (sin DOM): la misma semilla y las mismas entradas dan la misma partida, por lo que
   las pruebas de Node pueden recorrerla completa con un bot.

   CONTROLES (V116.3 · la palanca solo sube y baja; acelerar y turbo son botones, ver js/app/input.js)
     gasHeld (o right)   ACELERAR mientras se sostiene; al soltarlo la moto pierde velocidad hasta TUNE.coast
     reverseHeld (left)  frenar a fondo (teclado ← y gatillo LT; en el teléfono basta soltar ACELERAR)
     jumpPressed         carril de arriba (más lejano)     · palanca arriba, flecha ↑, W
     downPressed         carril de abajo (más cercano)     · palanca abajo, flecha ↓, S
     upHeld / downHeld   sostener sigue al carril siguiente cada TUNE.laneRepeat segundos
     dashPressed         TURBO (gasta 35 de la barra; rompe vallas y embiste con fuerza)
     dashHeld            sostener TURBO enciende otro al acabarse, si la barra alcanza
     kickPressed         PATADA lateral de Sofía contra el vehículo que va junto a la moto; en el aire, giro
     catsPressed         GATAS: Luna salta al enemigo más cercano (en el jefe, solo con las puertas abiertas)

   TRAMOS (cada uno es un punto de reaparición):
     0 ARRANQUE · 1 LAS PATRULLAS · 2 LAS RAMPAS DE LA OBRA · 3 LOS ZOPILOTES · 4 EL TRÁILER BLINDADO */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  const LANES = 3;

  /* V66 · ESCALA EN METROS. Todo el tamaño de vehículos y de Sofía sale de aquí: 38 unidades de mundo por metro.
     Antes la moto de Sofía medía 170 u y un sedán 128 u (la moto era más larga que el coche); ahora cada vehículo
     mide lo que mide en la calle y KIND/TUNE se derivan de estas medidas reales (redondeadas a unidades enteras).
     Las velocidades ya eran plausibles con esta escala y no cambian: crucero 560 u/s ≈ 53 km/h, tope 800 ≈ 76 km/h,
     nitro 1120 ≈ 106 km/h, mínimo 250 ≈ 24 km/h (kmh = u/s ÷ 38 × 3.6; ver SCALE.kmh). */
  const U_PER_M = 38;
  const m2u = (m) => Math.round(m * U_PER_M);
  const veh = (lenM, hM) => Object.freeze({ lenM, hM, lenU: m2u(lenM), hU: m2u(hM) });
  const SCALE = Object.freeze({
    uPerM: U_PER_M,
    laneM: 3.5, laneU: m2u(3.5),                       // carril de avenida: 3.5 m (133 u)
    sofia: Object.freeze({ motoLenM: 2.2, seatedHM: 1.55, motoLenU: m2u(2.2), seatedHU: m2u(1.55) }),
    vehicles: Object.freeze({
      sedan: veh(4.5, 1.45), taxi: veh(4.5, 1.45), vocho: veh(4.0, 1.53),
      pickup: veh(5.3, 1.85), microbus: veh(7.0, 2.9),   // tráfico civil nuevo con arte (V83)
      patrol: veh(4.7, 1.62), suv: veh(4.9, 1.8),
      // Motos: el largo es el de la moto; el alto es el piloto sentado (el niño, más bajo; el maestro, más alto).
      moto: veh(2.1, 1.55), kid: veh(2.2, 1.35), maestro: veh(2.3, 1.7),
      mjefe: veh(2.2, 1.7), cuchara: veh(2.0, 1.6),   // scooter de la Señora de la Cuchara
      truck: veh(11, 4.0)                              // tráiler/camión: 11 m de largo, 4 m de alto
    }),
    cone: Object.freeze({ hM: 0.75, hU: m2u(0.75) }),
    barrier: Object.freeze({ hM: 1.0, hU: m2u(1.0) }),
    toU: m2u,
    kmh: (uPerS) => uPerS / U_PER_M * 3.6
  });
  const TUNE = Object.freeze({
    cruise: 560, vMin: 250, vMax: 800, vBoost: 1120,
    accel: 520, brake: 900, drift: 260,
    // V116.3 · Sin ACELERAR la moto baja sola a `coast` (41 km/h: más rápido que el tráfico, así nadie la choca por
    // detrás, pero sin velocidad para rozones ni para librar una zanja). `overrun`: al acabarse el turbo la velocidad
    // regresa al tope en medio segundo; antes caía de 1120 a 800 en un solo cuadro y la cámara daba un tirón.
    coast: 430, engineBrake: 360, overrun: 640,
    laneSpeed: 6.5,           // carriles por segundo al cambiar
    laneRepeat: 0.45,         // V116.3: sostener la palanca cruza otro carril (el cambio dura 0,15 s: sobra tiempo de soltar)
    laneBuffer: 0.3,          // V116.3: el cambio pedido en el aire se cumple al aterrizar
    gravity: 1500, rampLift: 0.9, rampMaxVz: 980,
    boostCost: 35, boostTime: 1.6, nitroMax: 100,
    ramTime: 0.32, ramCooldown: 0.75, ramReach: 150,
    catsCooldown: 7, catsRange: 1100,
    invuln: 1.25, slowmo: 0.42,
    // V66: la moto de Doña Tóxica a escala real: 2.2 m de largo (84 u), Sofía sentada 1.55 m (59 u).
    busLen: SCALE.sofia.motoLenU, busH: SCALE.sofia.seatedHU,
    chainTime: 5.5            // V69: 4,5→5,5 s para renovar la cadena (antes se rompía entre civiles)
  });
  const kindOf = (name, hp) => Object.freeze({ len: SCALE.vehicles[name].lenU, h: SCALE.vehicles[name].hU,
    lenM: SCALE.vehicles[name].lenM, hM: SCALE.vehicles[name].hM, hp });
  const KIND = Object.freeze({
    sedan: kindOf('sedan', 0), taxi: kindOf('taxi', 0), vocho: kindOf('vocho', 0),
    pickup: kindOf('pickup', 0), microbus: kindOf('microbus', 0),
    patrol: kindOf('patrol', 2), suv: kindOf('suv', 2), moto: kindOf('moto', 1),
    // Perseguidores en moto: el niño de las piedras y El Maestro Enojón.
    kid: kindOf('kid', 2), maestro: kindOf('maestro', 3),
    // El Maestro Enojón en su moto roja: jefe del tramo 2. La Señora de la Cuchara en su scooter rosa: jefa del tramo 3.
    mjefe: kindOf('mjefe', 5), cuchara: kindOf('cuchara', 5),
    truck: kindOf('truck', 6)
  });
  /* V71 · Background por tramo: panorama alineado al tramo (no ciclo) y tarjeta de capítulo;
     patrullas/zopilotes generan su tarjeta procedural y el tráiler usa fondo procedural de barranca. */
  const SECTIONS = Object.freeze([
    { id: 'arranque', x: 0, title: 'ARRANQUE · AVENIDA ALCALDE',
      line: 'Sofía arranca la moto de su mamá. Pasa rozando el tráfico para encadenar rozones, junta nitro y llega a la Calzada.',
      background: { kind: 'panorama', layers: ['panorama-tramo', 'banqueta', 'calle'], src: 'assets/calzada/fondos/agua_azul.webp', parallax: 0.35, coverage: 'full', fallback: 'procedural-cache', card: 'assets/calzada/tarjetas/arranque.webp' } },
    { id: 'patrullas', x: 9000, title: 'LAS PATRULLAS Y EL MAESTRO',
      line: 'Patrullas y El Maestro Enojón en moto: derríbalos con estilo y mantén viva la cadena. Al final, el duelo con su moto roja: patéalo cuando levante la regla y embístelo cuando frene.',
      background: { kind: 'panorama', layers: ['panorama-tramo', 'banqueta', 'calle'], src: 'assets/calzada/fondos/macro_calzada.webp', parallax: 0.35, coverage: 'full', fallback: 'procedural-cache', card: 'procedural:patrullas' } },
    { id: 'rampas', x: 24000, title: 'LAS RAMPAS DE LA OBRA',
      line: 'El puente está a medio construir: toma las rampas con velocidad para volar sobre las zanjas. Al final, la Señora de la Cuchara en su scooter rosa: patéala cuando levante la cuchara y embístela cuando frene.',
      background: { kind: 'panorama', layers: ['panorama-tramo', 'banqueta', 'calle'], src: 'assets/calzada/fondos/mercado_san_juan.webp', parallax: 0.35, coverage: 'full', fallback: 'procedural-cache', card: 'assets/calzada/tarjetas/rampas.webp' } },
    { id: 'zopilotes', x: 38500, title: 'LOS ZOPILOTES Y EL NIÑO',
      line: 'Los Zopilotes lanzan barriles y el niño de las piedras te apunta desde su moto. Mira el carril marcado, cámbiate y no dejes caer la cadena.',
      background: { kind: 'panorama', layers: ['panorama-tramo', 'banqueta', 'calle'], src: 'assets/calzada/fondos/morelos.webp', parallax: 0.35, coverage: 'full', fallback: 'procedural-cache', card: 'procedural:zopilotes' } },
    { id: 'trailer', x: 53000, title: 'EL TRÁILER BLINDADO',
      line: 'El tráiler de Los Zopilotes bloquea la Calzada. Cuando abra las puertas, embístelo por detrás y cierra la cadena con el derribo final.',
      background: { kind: 'panorama-procedural', layers: ['cielo-atardecer', 'barranca', 'puente-roto', 'guarnicion'], motif: 'barranca-puente', parallax: 0.35, coverage: 'full', fallback: 'procedural-cache', card: 'assets/calzada/tarjetas/trailer.webp' } }
  ]);
  // V62.2 · Diálogos breves de «Atrápame / La Calzada».
  const ROAD_DIALOGUE = Object.freeze({
    sedan: ['COCHE: ¡Aguas, muchacha! · SOFÍA: ¡Voy de paso, permiso!', 'COCHE: ¡No me rebases! · SOFÍA: ¡El camión no espera!'],
    taxi: ['TAXI: ¡Súbete o quítate! · SOFÍA: ¡Hoy manejo yo!', 'TAXI: ¡Esta avenida es mía! · SOFÍA: ¡Entonces sígueme!'],
    vocho: ['VOCHO: ¡Cuidado con la pintura! · SOFÍA: ¡No pienso rayarte!', 'VOCHO: ¡Pícale, niña! · SOFÍA: ¡Eso intento!'],
    patrol: ['PATRULLA: ¡Detén la moto! · SOFÍA: ¡Primero alcáncenme!', 'PATRULLA: ¡Última advertencia! · SOFÍA: ¡La última la decide la meta!'],
    suv: ['CAMIONETA: ¡Los Zopilotes mandan aquí! · SOFÍA: ¡Hoy cambian de dueño!', 'CAMIONETA: ¡Te vamos a cerrar! · SOFÍA: ¡Hay tres carriles, elijan uno!'],
    moto: ['MOTO: ¡Te voy a cerrar el paso! · SOFÍA: ¡Inténtalo sin caerte!', 'MOTO: ¡Estas tachuelas son para ti! · SOFÍA: ¡Yo salto más alto!'],
    kid: ['NIÑO: ¡Piedra va! · SOFÍA: ¡Pues yo cambio de carril!', 'NIÑO: ¡No te escaparás! · SOFÍA: ¡Mira cómo acelero!'],
    maestro: ['MAESTRO: ¡Te voy a dar un reglazo! · SOFÍA: ¡Levanta la regla y te paso!', 'MAESTRO: ¡Frena ahora! · SOFÍA: ¡Ni soñando!'],
    mjefe: ['MAESTRO: ¡Esta moto roja te alcanza! · SOFÍA: ¡La mía conoce la ruta!', 'MAESTRO: ¡No pasarás! · SOFÍA: ¡Ya pasé la primera curva!'],
    cuchara: ['SEÑORA: ¡Te voy a servir un cucharazo! · SOFÍA: ¡Yo prefiero nitro!', 'SEÑORA: ¡Frena, muchacha! · SOFÍA: ¡La meta está adelante!'],
    pickup: ['PICKUP: ¡Órale, muchacha, con cuidado! · SOFÍA: ¡Voy pegada al camión!', 'PICKUP: ¡Esa moto no es pa\' ti! · SOFÍA: ¡Hoy sí!'],
    microbus: ['MICROBÚS: ¡Suben, suben, últimos lugares! · SOFÍA: ¡Yo sigo de largo!', 'MICROBÚS: ¡Aguas con la puerta! · SOFÍA: ¡Ya pasé!'],
    truck: ['TRÁILER: ¡La Calzada termina aquí! · SOFÍA: ¡Todavía me queda un salto!', 'TRÁILER: ¡No pasarás mis puertas! · SOFÍA: ¡Cuando se abran, será mi turno!']
  });
  /* V58.8.37 · Duelos en la Calzada: misma mecánica avisada (golpe con el arma, embestida y salto con media vida);
     cambian el arma, los textos y el lugar. La Señora de la Cuchara es otro personaje: no es Doña Tóxica. */
  const DUELS = Object.freeze({
    mjefe: { name: 'EL MAESTRO ENOJÓN · MOTO ROJA', weapon: 'regla', jump: 'caballito', dash: 'dash',
      intro: '¡EL MAESTRO EN SU MOTO ROJA! PATÉALO CUANDO LEVANTE LA REGLA Y ESQUIVA SUS EMBESTIDAS',
      phase: '¡EL MAESTRO SE ENFURECE! AHORA TAMBIÉN SALTA EN CABALLITO',
      jumpWarn: '¡CABALLITO! VA A CAER EN EL CARRIL MARCADO',
      swingHit: '¡REGLAZO! PATÉALO MIENTRAS LEVANTA LA REGLA',
      block: '¡SE CUBRE CON LA REGLA! PATÉALO CUANDO LA LEVANTE O EMBÍSTELO CUANDO FRENE',
      down: '¡EL MAESTRO SE QUEDÓ SIN MOTO! +1 REPARACIÓN · ADELANTE, LAS RAMPAS DE LA OBRA' },
    cuchara: { name: 'LA SEÑORA DE LA CUCHARA · SCOOTER ROSA', weapon: 'cuchara', jump: 'salto', dash: 'scooter',
      intro: '¡LA SEÑORA DE LA CUCHARA! PATÉALA CUANDO LEVANTE LA CUCHARA Y ESQUIVA SUS EMBESTIDAS',
      phase: '¡LA SEÑORA SE ENFURECE! AHORA TAMBIÉN SALTA CON EL SCOOTER',
      jumpWarn: '¡SALTO EN SCOOTER! VA A CAER EN EL CARRIL MARCADO',
      swingHit: '¡CUCHARAZO! PATÉALA MIENTRAS LEVANTA LA CUCHARA',
      block: '¡SE CUBRE CON LA CUCHARA! PATÉALA CUANDO LA LEVANTE O EMBÍSTELA CUANDO FRENE',
      down: '¡LA SEÑORA SE QUEDÓ SIN SCOOTER! +1 REPARACIÓN · ADELANTE, LOS ZOPILOTES' }
  });
  const BOSS_X = 55500;            // donde aparece el tráiler (el tramo 4 sigue hasta vencerlo)
  const FINALE_GAP = 1500;         // distancia del jefe vencido al puente roto de la barranca

  /* PRNG determinista (mulberry32). */
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  /* Hash determinista de un id (FNV-1a): la reacción de cada civil sale de aquí, sin rnd() en el paso. */
  function hashId(id) {
    let h = 2166136261; const s = String(id);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  const sectionAt = (x) => { let i = 0; for (let k = 0; k < SECTIONS.length; k++) if (x >= SECTIONS[k].x) i = k; return i; };

  /* ---------- Trazado de la Calzada ----------
     Los obstáculos fijos se colocan por «filas» (misma x): una fila bloquea como mucho dos carriles, así siempre hay
     un hueco. Las zanjas cruzan los tres carriles y llevan rampa en al menos uno, con margen para alinearse. */
  function buildCourse(seed, diffKey) {
    const R = rng(seed || 6);
    const hard = diffKey === 'dificil', easy = diffKey === 'facil';
    const statics = [], traffic = [], triggers = [], gaps = [];
    let id = 0;
    const add = (o) => { o.id = ++id; statics.push(o); return o; };
    const row = (x, kind, lanes) => lanes.forEach((l) => add({ kind, x: x + Math.round((R() - 0.5) * 30), lane: l }));
    const twoLanes = () => { const free = Math.floor(R() * LANES); return [0, 1, 2].filter((l) => l !== free); };
    const oneLane = () => [Math.floor(R() * LANES)];
    const civilian = () => ['sedan', 'taxi', 'vocho', 'sedan', 'pickup', 'microbus'][Math.floor(R() * 6)];

    // Tramo 0 · tutorial: conos, tráfico lento y las primeras latas de nitro.
    for (let x = 1400; x < 8600; x += 900 + Math.round(R() * 300)) {
      const k = (x / 900) | 0;
      if (k % 3 === 0) row(x, 'cone', oneLane());
      else if (k % 3 === 1) traffic.push({ kind: civilian(), x, lane: Math.floor(R() * LANES), v: 300 + R() * 60 });
      else add({ kind: 'nitro', x, lane: Math.floor(R() * LANES) });
    }
    traffic.push({ kind: 'sedan', x: 2600, lane: 0, v: 320 }, { kind: 'taxi', x: 6200, lane: 2, v: 320 });   // V69 civiles de práctica para rozones
    add({ kind: 'ramp', x: 6800, lane: 1 });   // V69 rampa de práctica sin zanja
    add({ kind: 'repair', x: 7600, lane: 1 });

    // Tramo 1 · patrullas: tres oleadas que salen por detrás + tráfico que estorba.
    // Tramo 1: patrullas y El Maestro Enojón se alternan (el maestro llega después de la primera patrulla).
    const waves = hard ? [[9800, 'patrol', 2], [12400, 'maestro', 2], [15200, 'patrol', 3], [18000, 'maestro', 2], [20600, 'patrol', 1]]
      : easy ? [[10400, 'patrol', 1], [14200, 'maestro', 1], [18400, 'patrol', 1]]
      : [[9800, 'patrol', 2], [12600, 'maestro', 2], [16000, 'patrol', 2], [19600, 'maestro', 1]];
    waves.forEach(([x, kind, count]) => triggers.push({ x, kind, count, done: false }));
    const trafficChance = (x, base) => base * (1.18 - clamp(x / BOSS_X, 0, 1) * 0.78);
    for (let x = 9600; x < 23400; x += 1100 + Math.round(R() * 400)) {
      if (R() < trafficChance(x, 0.55)) traffic.push({ kind: civilian(), x, lane: Math.floor(R() * LANES), v: 280 + R() * 90 });
      else if (R() < 0.5) row(x, 'cone', oneLane());
      else row(x, 'barrier', oneLane());
    }
    [11600, 17200, 22000].forEach((x) => add({ kind: 'nitro', x, lane: Math.floor(R() * LANES) }));
    [13400, 19200].forEach((x) => add({ kind: 'barrel_fuel', x, lane: Math.floor(R() * LANES) }));
    add({ kind: 'repair', x: 21500, lane: 0 });
    // V58.8.29: al final del tramo, el duelo con El Maestro Enojón en su moto roja (la avenida se despeja).
    triggers.push({ x: hard ? 22000 : easy ? 20200 : 21000, kind: 'mjefe', count: 1, done: false });

    // Tramo 2 · rampas: zanjas de la obra con rampas, cada vez más largas.
    const gapSpecs = [[26400, 260, [0, 1, 2]], [29200, 320, [1, 2]], [32000, 380, [0, 2]], [34900, 440, [1]]];
    gapSpecs.forEach(([x, len, rampLanes]) => {
      gaps.push({ x1: x, x2: x + len });
      rampLanes.forEach((l) => add({ kind: 'ramp', x: x - 150, lane: l }));
      // Letrero de obra 900 u antes: marca en qué carriles está la rampa (el render lo dibuja).
      add({ kind: 'sign', x: x - 900, lane: -1, ramps: rampLanes.slice(), gapLen: len });
      add({ kind: 'nitro', x: x - 900, lane: rampLanes[0] });
      add({ kind: 'gem', x: x + len / 2, lane: rampLanes[0], z: 130 });
    });
    add({ kind: 'oil', x: 27900, lane: 1 }); add({ kind: 'oil', x: 33500, lane: 0 });
    add({ kind: 'barrel_fuel', x: 30900, lane: 2 });
    add({ kind: 'repair', x: 36500, lane: 2 });
    // V58.8.37: al final de las rampas, el duelo con la Señora de la Cuchara (la avenida se despeja, como con el Maestro).
    triggers.push({ x: hard ? 37200 : easy ? 36800 : 37000, kind: 'cuchara', count: 1, done: false });
    triggers.push({ x: 30400, kind: 'kid', count: 1, done: false });   // el niño de las piedras entre las rampas

    // Tramo 3 · Los Zopilotes: camionetas que lanzan barriles y motos que tiran tachuelas.
    triggers.push({ x: 39200, kind: 'suv', count: 1, done: false });
    triggers.push({ x: 43600, kind: 'kid', count: 1, done: false });
    triggers.push({ x: 47200, kind: 'suv', count: easy ? 1 : 2, done: false });
    triggers.push({ x: 50200, kind: 'moto', count: 1, done: false });
    triggers.push({ x: 51200, kind: 'maestro', count: easy ? 0 : 1, done: false });
    for (let x = 39000; x < 52500; x += 1300 + Math.round(R() * 400)) {
      if (R() < trafficChance(x, 0.45)) traffic.push({ kind: civilian(), x, lane: Math.floor(R() * LANES), v: 300 + R() * 80 });
      else row(x, R() < 0.5 ? 'barrier' : 'cone', R() < 0.35 ? twoLanes() : oneLane());
    }
    [41000, 45800, 51500].forEach((x) => add({ kind: 'nitro', x, lane: Math.floor(R() * LANES) }));
    [42300, 48800].forEach((x) => add({ kind: 'barrel_fuel', x, lane: Math.floor(R() * LANES) }));
    add({ kind: 'repair', x: 52200, lane: 1 });
    // Tramo 4 · el tráiler aparece más adelante (ver spawnBoss).
    triggers.push({ x: BOSS_X - 900, kind: 'boss', count: 1, done: false });

    // Cristales sueltos por toda la ruta (puntos).
    for (let x = 2000; x < 52000; x += 1500 + Math.round(R() * 700)) {
      if (!gaps.some((g) => x > g.x1 - 600 && x < g.x2 + 300)) add({ kind: 'gem', x, lane: Math.floor(R() * LANES) });
    }
    statics.sort((a, b) => a.x - b.x);
    traffic.sort((a, b) => a.x - b.x);
    return { statics, traffic, triggers, gaps, length: BOSS_X + 6000 };
  }

  function createChase(opts = {}) {
    const C = NS.CONFIG || {};
    const DIFF = { facil: { hp: 8, aggr: 0.8, boss: 5, mb: 4 }, normal: { hp: 6, aggr: 1, boss: 6, mb: 6 }, dificil: { hp: 4, aggr: 1.25, boss: 7, mb: 7 } };
    const S = {
      state: 'idle', t: 0, seed: opts.seed || 6, difficulty: DIFF[opts.difficulty] ? opts.difficulty : 'normal',
      practice: !!opts.practice, events: [], P: null, course: null, foes: [], fx: [], debris: [], projectiles: [],
      section: 0, checkpoint: 0, deaths: opts.deaths || 0, timeScale: 1, slowT: 0, shakeT: 0, flashT: 0,
      boss: null, mb: null, shift: 0, finale: null, cam: { x: 0, off: 160, v: 0 }, stats: null, cats: { cd: 0, t: 0, target: null },
      // V66: cadena de riesgo estilo Burnout y cartel de derribo (lo dibuja el render; aquí solo vive el estado).
      chain: { n: 0, mult: 1, t: 0, best: 0, totalGiven: false }, banner: null,
      helpers: { luna: false, morita: false }, TUNE, SECTIONS, LANES, SCALE
    };
    const D = () => DIFF[S.difficulty];
    let rnd = rng((S.seed * 7919) ^ 0x5eed);
    const emit = (type, data) => { S.events.push(Object.assign({ type }, data || {})); };
    function roadDialogue(kind) {
      const lines = ROAD_DIALOGUE[kind] || ROAD_DIALOGUE.sedan;
      return lines[Math.floor(rnd() * lines.length)];
    }
    const msgCD = Object.create(null);
    const message = (key, text, priority = 2, cd = 2.4) => {
      if (msgCD[key] && S.t < msgCD[key]) return;
      msgCD[key] = S.t + cd; emit('message', { text, priority });
    };

    function newRun(o = {}) {
      if (o.difficulty && DIFF[o.difficulty]) S.difficulty = o.difficulty;
      if (o.practice != null) S.practice = !!o.practice;
      const start = clamp(o.section | 0, 0, SECTIONS.length - 1);
      S.course = buildCourse(S.seed, S.difficulty);
      rnd = rng((S.seed * 7919) ^ (start + 1) * 0x9e37);
      const x0 = SECTIONS[start].x + 200;
      // Los objetos fijos y el tráfico detrás del punto de salida ya no estorban.
      S.course.statics = S.course.statics.filter((s) => s.x > x0 + 500);
      S.course.traffic = S.course.traffic.filter((c) => c.x > x0 + 900);
      S.course.triggers.forEach((tr) => { tr.done = tr.x < x0; });
      // V66: cada civil guarda su velocidad de crucero y su reacción (acelerar o apartarse) sale de un hash de su
      // id: determinista, sin gastar rnd() en el paso de simulación.
      S.foes = S.course.traffic.map((c, i) => {
        const id = 'tr' + i, h = hashId(id);
        return { id, kind: c.kind, civil: true, x: c.x, lane: c.lane, ly: c.lane, v: c.v, vCruise: c.v, hp: 0,
          state: 'drive', t: 0, react: (h & 1) ? 'yield' : 'accel', yieldDir: (h & 2) ? 1 : -1, horned: false };
      });
      S.projectiles = []; S.fx = []; S.debris = [];
      S.P = {
        x: x0, v: TUNE.cruise * 0.8, lane: 1, ly: 1, z: 0, vz: 0, air: false, airT: 0, airMax: 0, overGap: false,
        // V58.8.27: mejoras de la tienda (MOTO REFORZADA, TANQUE DE NITRO).
        hp: D().hp + ((opts.upgrades && opts.upgrades.chaseHp) | 0), maxHp: D().hp + ((opts.upgrades && opts.upgrades.chaseHp) | 0),
        nitro: Math.min(TUNE.nitroMax, (start === 0 ? 30 : 60) + ((opts.upgrades && opts.upgrades.chaseNitro) | 0)), boostT: 0, invT: 1.2, ramCD: 0, ramT: 0, ramDir: 0,
        wobbleT: 0, wobbleDir: 1, hurtT: 0, tilt: 0, laneCD: 0, drafting: false, airStunts: 0, airTrickT: 0,
        holdDir: 0, holdT: 0, airLane: 0, airLaneT: 0
      };
      prevUp = prevDown = false;
      S.section = start; S.checkpoint = start; S.boss = null; S.finale = null; S.mb = null; S.shift = 0;
      S.helpers = { luna: false, morita: false };
      S.timeScale = 1; S.slowT = 0; S.shakeT = 0; S.flashT = 0;
      S.cats = { cd: 0, t: 0, target: null };
      S.chain = { n: 0, mult: 1, t: 0, best: 0, totalGiven: false };
      S.banner = null;
      S.stats = Object.assign({ score: 0, takedowns: 0, nearMiss: 0, jumps: 0, gems: 0, hits: 0, bankedGems: 0, bankedScore: 0, bankedTotal: 0, startSection: start, t: 0,
        chainBest: 0, takedownStyles: {}, routeMax: x0, distFrac: 0 }, o.carry || {});   // V69 anti-farmeo
      S.cam.x = S.P.x - 160; S.cam.off = 160; S.cam.v = S.P.v;
      S.t = 0; S.state = 'playing'; S.events.length = 0;
      emit('chapter', { index: start, section: SECTIONS[start], total: SECTIONS.length });
      return S;
    }
    function retry() { const st=S.stats; newRun({ section: S.checkpoint, carry: { score: Math.round(st.score * 0.5), hits: st.hits | 0, takedowns: st.takedowns | 0, gems: st.bankedGems | 0, bankedGems: st.bankedGems | 0, bankedScore: Math.round((st.bankedScore | 0) * 0.5), bankedTotal: st.bankedTotal | 0 } }); S.deaths++; }

    /* ---------- Utilidades de colisión ---------- */
    const laneOverlap = (a, b, tol = 0.55) => Math.abs(a - b) < tol;
    const xOverlap = (ax, alen, bx, blen) => Math.abs(ax - bx) < (alen + blen) / 2;

    /* V66 · CADENA DE RIESGO (estilo Burnout). Cada acción arriesgada (rozón, derribo, acrobacia, romper una valla
       con nitro, empujar un civil con nitro) suma un eslabón y renueva el reloj (TUNE.chainTime). El multiplicador
       sube con la cadena: ×1, ×2 desde 2, ×3 desde 5 y ×5 desde 8; puntos y nitro de la acción se multiplican
       (el nitro sigue topado por la barra). Al llegar a ×3 por primera vez en la cadena, el nitro se llena entero.
       Recibir un golpe o dejar que el reloj expire rompe la cadena. */
    function award(action, basePoints, baseNitro) {
      const ch = S.chain, prevMult = ch.mult;
      ch.n++; ch.t = TUNE.chainTime;
      ch.best = Math.max(ch.best, ch.n);
      if (S.stats) S.stats.chainBest = Math.max(S.stats.chainBest | 0, ch.best);
      ch.mult = ch.n >= 8 ? 5 : ch.n >= 5 ? 3 : ch.n >= 2 ? 2 : 1;
      const points = Math.round(basePoints * ch.mult);
      const nitro = Math.round((baseNitro || 0) * ch.mult);
      S.stats.score += points;
      if (nitro) P_nitro(nitro);
      emit('chain', { action, n: ch.n, mult: ch.mult, points, nitro });
      if (ch.mult >= 3 && prevMult < 3 && !ch.totalGiven) {
        ch.totalGiven = true;
        S.P.nitro = TUNE.nitroMax;
        message('nitroTotal', '¡NITRO TOTAL! CADENA ×3', 4, 1);
        emit('sfx', { name: 'power' });
      }
      return { points, nitro, mult: ch.mult, n: ch.n };
    }
    function breakChain(why) {
      const ch = S.chain;
      if (ch.n > 0) emit('chainBreak', { why, n: ch.n, mult: ch.mult, best: ch.best });
      ch.n = 0; ch.mult = 1; ch.t = 0; ch.totalGiven = false;
    }
    /* V69 · Carril libre garantizado: si a ±900 u hay una fila que bloquea 2 carriles, el carril libre
       no se marca con proyectil (la piedra/tachuela/barril/caja no puede cerrar la única salida). */
    function freeLaneBlocked(lane, x) {
      const rows = new Map();
      for (const s of S.course.statics) {
        if (s.got || s.held || (s.kind !== 'cone' && s.kind !== 'barrier') || Math.abs(s.x - x) > 900) continue;
        const key = Math.round(s.x / 140);
        if (!rows.has(key)) rows.set(key, new Set());
        rows.get(key).add(s.lane);
      }
      for (const set of rows.values()) if (set.size >= 2 && !set.has(lane)) return true;
      return false;
    }
    function hurt(reason, push) {
      const P = S.P;
      if (P.invT > 0 || S.state !== 'playing') return false;
      P.hp -= 1; P.invT = TUNE.invuln; P.hurtT = 0.45; S.shakeT = 0.4; S.flashT = 0.18;
      breakChain('hurt');   // V66: un golpe rompe la cadena de riesgo
      S.stats.hits = (S.stats.hits | 0) + 1;   // V60: golpes recibidos (hazaña «sin un rasguño»)
      P.v = Math.max(TUNE.vMin, P.v * 0.72);
      if (push) { P.ly = clamp(P.ly + push * 0.35, 0, LANES - 1); }
      emit('hurt', { reason, hp: P.hp });
      sparks(P.x + TUNE.busLen * 0.3, P.ly, 14, '#ffd27a');
      if (P.hp <= 0) lose(reason);
      return true;
    }
    function lose(reason) {
      S.state = 'lost'; S.P.v = 0;
      emit('gameover', { reason, section: S.checkpoint, stats: summary() });
    }
    function sparks(x, ly, n, color) { for (let i = 0; i < n; i++) S.fx.push({ kind: 'spark', x, ly, z: 20 + rnd() * 40, vx: (rnd() - 0.3) * 420, vz: 120 + rnd() * 300, t: 0, life: 0.45 + rnd() * 0.3, color }); }
    function explode(x, ly, big) {
      S.fx.push({ kind: 'boom', x, ly, t: 0, life: big ? 1.1 : 0.75, r: big ? 220 : 120 });
      for (let i = 0; i < (big ? 26 : 14); i++) S.debris.push({ x, ly, z: 30, vx: (rnd() - 0.5) * 700, vz: 250 + rnd() * 500, rot: rnd() * 6, vr: (rnd() - 0.5) * 14, t: 0, life: 1.4, s: 6 + rnd() * 12 });
      S.shakeT = Math.max(S.shakeT, big ? 0.8 : 0.45); S.flashT = Math.max(S.flashT, big ? 0.3 : 0.12);
      emit('sfx', { name: big ? 'explosionBig' : 'explosion' });
    }
    function slowmo(sec, why) { if (NS.Accessibility && NS.Accessibility.calm()) { S.slowT=0; S.timeScale=1; return; } S.slowT = Math.max(S.slowT, sec); if (why) emit('slowmo', { why }); }

    /* ---------- Enemigos ---------- */
    function spawn(kind, x, lane, extra) {
      const k = KIND[kind];
      const f = Object.assign({ id: kind + (S.foes.length + 1) + '_' + Math.round(x), kind, x, lane, ly: lane, v: S.P.v, hp: k.hp, maxHp: k.hp,
        state: 'approach', t: 0, cd: 1.2 + rnd() * 0.6, tele: 0, targetLane: lane, dead: false, spin: 0 }, extra || {});
      S.foes.push(f);
      emit('foeSpawn', { foe: f });
      return f;
    }
    function fireTrigger(tr) {
      const P = S.P;
      if (tr.kind === 'boss') { spawnBoss(); return; }
      if (DUELS[tr.kind]) { spawnDuelBoss(tr.kind); return; }
      for (let i = 0; i < tr.count; i++) {
        const lanes = [0, 1, 2].filter((l) => l !== P.lane);
        const lane = lanes[(i + (tr.x / 100 | 0)) % lanes.length];
        if (tr.kind === 'patrol') spawn('patrol', P.x - 700 - i * 260, lane);
        else if (tr.kind === 'suv') spawn('suv', P.x + 900 + i * 380, lane, { state: 'lead' });
        else if (tr.kind === 'moto') spawn('moto', P.x - 500 - i * 200, lane);
        else if (tr.kind === 'kid' || tr.kind === 'maestro') spawn(tr.kind, P.x - 650 - i * 300, lane);
      }
      if (!tr.count) return;
      const say = { patrol: '¡PATRULLAS! NO DEJES QUE SE TE EMPAREJEN', suv: '¡LOS ZOPILOTES! VIGILA LOS BARRILES', moto: '¡MOTOS! TIRAN TACHUELAS EN EL CARRIL MARCADO',
        kid: '¡EL NIÑO DE LAS PIEDRAS! CUANDO MARQUE TU CARRIL, CÁMBIATE', maestro: '¡EL MAESTRO ENOJÓN! SI LEVANTA LA REGLA, ALÉJATE UN CARRIL O PATÉALO' };
      message('spawn' + tr.kind, say[tr.kind] + ' · ' + roadDialogue(tr.kind), 3, 6);
      emit('sfx', { name: tr.kind === 'patrol' ? 'siren' : 'alert' });
    }
    function spawnBoss() {
      const P = S.P;
      const b = spawn('truck', P.x + 1000, 1, { boss: true, hp: D().boss, maxHp: D().boss, state: 'enter', pattern: 0, doors: 0, dropN: 0, name: 'EL TRÁILER BLINDADO' });
      S.boss = b;
      // El tráiler pelea solo: los perseguidores que quedaban se retiran (frenan y salen de cuadro).
      for (const f of S.foes) if (!f.civil && !f.dead && f !== b) { f.state = 'leave'; f.targetLane = f.lane; }
      S.projectiles = S.projectiles.filter((q) => q.x < P.x);
      emit('bossIntro', { foe: b });
      slowmo(1.2, 'boss');
    }

    /* V58.8.29 · Duelo con El Maestro Enojón en su moto roja (fin del tramo 2); V58.8.37: igual con la Señora de la
       Cuchara en su scooter rosa (fin de las rampas), con sus propios textos (DUELS). Mientras dura, lo que sigue de la
       ruta (tráfico, obstáculos, zanjas y disparadores) se aparta y la avenida queda despejada; al vencerlo vuelve a
       colocarse delante, a la misma distancia de antes. Tres ataques, todos avisados: el reglazo (su carril y los
       vecinos: patéalo durante el aviso), la embestida por tu carril (cámbiate; luego frena delante y se le puede
       embestir por detrás) y, con media vida, el caballito que cae sobre el carril marcado. */
    const MB_HOLD = 1e6;
    const mbActive = () => !!(S.mb && !S.mb.dead);
    function spawnDuelBoss(kind) {
      const DU = DUELS[kind];
      const P = S.P, pivot = P.x + 700;
      for (const f of S.foes) if (!f.civil && !f.dead) { f.state = 'leave'; f.targetLane = f.lane; }
      S.foes = S.foes.filter((f) => !(f.civil && f.x > pivot - 300));
      const hold = (o) => { if (o.x > pivot) { o.x += MB_HOLD; o.held = true; } };
      S.course.statics.forEach(hold);
      S.course.triggers.forEach((tr) => { if (!tr.done) hold(tr); });
      S.course.gaps.forEach((g) => { if (g.x1 > pivot) { g.x1 += MB_HOLD; g.x2 += MB_HOLD; g.held = true; } });
      S.projectiles = S.projectiles.filter((q) => q.x < P.x);
      const lane = P.lane === 1 ? 0 : 1;
      const b = spawn(kind, P.x - 700, lane, { miniboss: true, hp: D().mb, maxHp: D().mb, state: 'enter', pattern: 0, hitCD: 0, z: 0,
        name: DU.name });
      S.mb = b; S.mbPivot = pivot;
      emit('bossIntro', { foe: b, mini: true });
      slowmo(1.0, 'boss');
      message('mb' + kind, DU.intro, 5, 6);
    }
    function releaseCourse() {
      const P = S.P, delta = P.x + 900 - S.mbPivot;
      const back = (o) => { if (o.held) { o.x += delta - MB_HOLD; o.held = false; } };
      S.course.statics.forEach(back); S.course.triggers.forEach(back);
      S.course.gaps.forEach((g) => { if (g.held) { g.x1 += delta - MB_HOLD; g.x2 += delta - MB_HOLD; g.held = false; } });
      S.shift += delta;
    }
    /* V66 · Derribos con estilo: el porqué del golpe final clasifica el derribo, alimenta la cadena y pone el
       cartel ¡TAKEDOWN! que dibuja el render (S.banner). El conteo de derribos no cambia: la estrella de ≥6
       derribos vale lo mismo que antes. */
    const TAKEDOWN_STYLES = { kick: 'DERRIBO LATERAL', boost: 'EMBESTIDA NITRO', ram: 'EMBESTIDA', cats: 'DERRIBO DE LAS GATAS' };
    function registerTakedown(f, why, basePoints, baseNitro) {
      const style = TAKEDOWN_STYLES[why] ? why : 'ram';
      S.stats.takedowns++;
      if (!S.stats.takedownStyles) S.stats.takedownStyles = {};
      S.stats.takedownStyles[style] = (S.stats.takedownStyles[style] | 0) + 1;
      const a = award('takedown', basePoints, baseNitro);
      S.banner = { text: '¡TAKEDOWN!', sub: TAKEDOWN_STYLES[style] + ' ×' + a.mult, t: 1.6 };
      emit('takedown', { foe: f, total: S.stats.takedowns, style, mult: a.mult, points: a.points });
      return a;
    }
    function mbDown(f, why) {
      const P = S.P;
      f.dead = true; f.deadT = 0; f.z = 0;
      registerTakedown(f, why, 2500, 40);
      explode(f.x, f.ly, false);
      slowmo(1.6, 'bossDown');
      emit('bossDefeated', { foe: f, mini: true });
      message('mbDown' + f.kind, DUELS[f.kind].down, 5, 5);
      P.hp = Math.min(P.maxHp, P.hp + 1);
      releaseCourse();
    }
    function mbAI(f, dt) {
      const P = S.P, aggr = D().aggr, enraged = f.hp <= f.maxHp / 2, dx = f.x - P.x, DU = DUELS[f.kind];
      f.cd -= dt; f.hitCD = Math.max(0, f.hitCD - dt);
      const pace = (want, lim = 300) => { f.v = P.v + clamp((want - dx) * 1.6, -lim, lim + 120); };
      // Carril de al lado de Sofía; no cruza a través de ella (si tendría que hacerlo, se espera atrás).
      const side = () => {
        const want = P.lane === 1 ? (f.lane === 2 ? 2 : 0) : 1;
        if (Math.abs(dx) < 240 && (f.ly - P.ly) * (want - P.ly) < 0) return f.lane;
        return want;
      };
      if (enraged && !f.phase2) { f.phase2 = true; emit('bossPhase', { foe: f }); message('mbPhase' + f.kind, DU.phase, 4, 3); }
      if (f.state === 'enter') {
        pace(-260); f.targetLane = side();
        if (Math.abs(dx + 260) < 90) { f.state = 'ride'; f.cd = 1.0; }
      } else if (f.state === 'ride') {
        pace(0); f.targetLane = side();
        if (f.cd <= 0 && Math.abs(dx) < 120) {
          const atk = ['swing', 'dash', 'wheelie'][f.pattern++ % (enraged ? 3 : 2)];
          f.atk = atk; f.state = 'tele';
          f.tele = (atk === 'swing' ? (enraged ? 0.8 : 1.0) : 1.0) / aggr;   // V69 aviso de reglazo 0,9→1,0 s f.teleMax = f.tele;
          f.dropLane = atk === 'swing' ? null : P.lane;
          emit('foeWindup', { foe: f });
          if (atk === 'dash') message('mbDash', '¡VA A EMBESTIR POR TU CARRIL! CÁMBIATE', 3, 2);
          if (atk === 'wheelie') message('mbJump', DU.jumpWarn, 3, 2);
        }
      } else if (f.state === 'tele') {
        f.tele -= dt;
        if (f.atk === 'swing') pace(0);
        else if (f.atk === 'dash') { pace(-420, 380); if (dx < -200) f.targetLane = f.dropLane; }
        else pace(-30);
        if (f.tele <= 0) {
          if (f.atk === 'swing') { f.state = 'swing'; f.swingT = 0.42; f.swingHit = false; emit('sfx', { name: 'kick' }); }
          else if (f.atk === 'dash') { f.state = 'dash'; f.dashT = 1.6; f.lane = f.targetLane = f.dropLane; emit('sfx', { name: 'nitro' }); }
          else { f.state = 'jump'; f.jumpT = 0; f.fromLane = f.lane; f.targetLane = f.dropLane; emit('sfx', { name: 'ramp' }); }
        }
      } else if (f.state === 'swing') {
        pace(0); f.swingT -= dt;
        if (!f.swingHit && Math.abs(f.ly - P.ly) < 1.3 && Math.abs(f.x - P.x) < 150 && P.z < 60) {
          f.swingHit = true;
          if (hurt(DU.weapon, Math.sign(P.ly - f.ly) || 1)) message(DU.weapon, DU.swingHit, 3, 2);
        }
        if (f.swingT <= 0) { f.state = 'ride'; f.cd = (enraged ? 1.4 : 2.0) / aggr; }
      } else if (f.state === 'dash') {
        f.dashT -= dt; f.v = P.v + 820;
        if (dx > 520 || f.dashT <= 0) { f.state = 'dizzy'; f.dizzyT = enraged ? 1.5 : 1.9; emit('sfx', { name: 'chaseSkid' }); }
      } else if (f.state === 'jump') {
        const dur = 0.85; f.jumpT += dt; f.v = P.v + 330;
        f.z = Math.sin(Math.min(1, f.jumpT / dur) * Math.PI) * 130;
        if (f.jumpT >= dur) {
          f.z = 0; f.state = 'dizzy'; f.dizzyT = 1.3;
          S.fx.push({ kind: 'boom', x: f.x, ly: f.lane, t: 0, life: 0.45, r: 80 }); S.shakeT = Math.max(S.shakeT, 0.3);
          emit('sfx', { name: 'stomp' });
          if (laneOverlap(f.lane, P.ly, 0.5) && Math.abs(f.x - P.x) < 300 && P.z < 60) hurt(DU.jump);
        }
      } else if (f.state === 'dizzy') {
        // Frena delante de Sofía: es el momento de embestirlo por detrás (o de patearlo si va al lado).
        f.dizzyT -= dt; f.v = P.v - 90;
        if (f.dizzyT <= 0) { f.state = 'ride'; f.cd = 1.2 / aggr; }
      } else if (f.state === 'hit') {
        f.hitT -= dt; f.v = P.v - 200;
        if (f.hitT <= 0) { f.state = 'ride'; f.cd = Math.max(f.cd, 0.9); }
      }
      // Al volver a emparejarse desde adelante, toma el carril de al lado antes de alcanzar a Sofía.
      if ((f.state === 'ride' || f.state === 'hit') && dx > 120) {
        f.targetLane = side();
        if (Math.abs(f.ly - P.ly) < 0.75) f.v = Math.max(f.v, P.v + 60);   // no frena encima de Sofía: primero se aparta
      }
    }

    function foeAI(f, dt) {
      const P = S.P, aggr = D().aggr;
      f.t += dt;
      if (f.dead) {
        f.spin += dt * 9; f.v = Math.max(0, f.v - 900 * dt); f.x += f.v * dt;
        f.deadT = (f.deadT || 0) + dt;
        return;
      }
      if (f.civil) {
        /* V66 · Tráfico vivo, determinista (sin rnd() aquí): cada civil tiene su velocidad de crucero y su reacción
           fijada por el hash de su id. Si Sofía viene detrás en su carril, más rápido y a menos de 320 u, o acelera
           o se aparta media franja (±0.45 de carril, siempre dentro de [-0.5, 2.5]) y toca el claxon una vez.
           Apartarse no vale junto a una zanja ni en pleno duelo: ahí acelera, para no cerrar la salida justa.
           Si lleva un vehículo delante en su carril a menos de 240 u, frena hacia su velocidad; si no, vuelve a
           su crucero y a su carril. */
        if (f.vCruise == null) f.vCruise = f.v;
        if (!f.react) { const h = hashId(f.id); f.react = (h & 1) ? 'yield' : 'accel'; f.yieldDir = (h & 2) ? 1 : -1; }
        let targetV = f.vCruise, targetLy = f.lane;
        let ahead = null;
        for (const o of S.foes) {
          if (o === f || o.dead || o.state === 'leave') continue;
          const odx = o.x - f.x;
          if (odx > 0 && odx < 240 && Math.abs(o.ly - f.ly) < 0.5 && (!ahead || odx < ahead.x - f.x)) ahead = o;
        }
        if (ahead) targetV = Math.min(targetV, ahead.v);
        const dxP = f.x - P.x;   // Sofía detrás: el civil va delante de ella
        if (dxP > 0 && dxP < 320 && Math.abs(P.ly - f.ly) < 0.5 && P.v > f.v) {
          if (!f.horned) { f.horned = true; emit('sfx', { name: 'horn' }); }
          const gapNear = S.course && S.course.gaps.some((g) => f.x > g.x1 - 800 && f.x < g.x2 + 200);
          if (f.react === 'yield' && !gapNear && !mbActive() && !(S.boss && !S.boss.dead))
            targetLy = clamp(f.lane + (f.yieldDir || 1) * 0.45, -0.5, 2.5);
          else targetV = Math.max(targetV, Math.min(P.v + 40, f.vCruise + 280));
        }
        // Mientras Sofía lo está pasando de cerca, no vuelve a su carril encima de ella: aguanta donde está.
        if (targetLy === f.lane && Math.abs(dxP) < 280 && Math.abs(P.ly - f.ly) < 1.0) targetLy = f.ly;
        f.v += clamp(targetV - f.v, -460 * dt, 320 * dt);   // frena más fuerte de lo que acelera
        f.x += f.v * dt;
        if (f.bumpT > 0) { f.bumpT -= dt; f.ly += (f.bumpLane - f.ly) * Math.min(1, dt * 6); }
        else f.ly += clamp(targetLy - f.ly, -0.85 * dt, 0.85 * dt);
        f.ly = clamp(f.ly, -0.5, 2.5);
        if (!f.talked && Math.abs(f.x - P.x) < 330) {
          f.talked = true;
          message('trafficTalk', roadDialogue(f.kind), 1, 6.5);
        }
        return;
      }
      const dx = f.x - P.x;
      // Durante un duelo de jefe los demás perseguidores se retiran aunque los hayan golpeado.
      if (!f.boss && !f.miniboss && f.state !== 'leave' && (mbActive() || (S.boss && !S.boss.dead))) { f.state = 'leave'; f.targetLane = f.lane; }
      if (f.state === 'leave') {
        f.v = Math.max(0, P.v - 480); f.x += f.v * dt;
        f.ly += (f.lane - f.ly) * Math.min(1, dt * 3);
        if (dx < -1200) { f.dead = true; f.gone = true; }
        return;
      }
      if (f.kind === 'patrol' || f.kind === 'moto' || f.kind === 'kid' || f.kind === 'maestro') {
        // Alcanzar a la moto por un carril vecino, avisar (sirena/luces) y cerrarse sobre él.
        f.cd -= dt;
        const side = P.lane === 0 ? 1 : P.lane === 2 ? 1 * -1 : (f.lane < P.lane ? -1 : 1);
        if (f.state === 'approach') {
          const want = f.kind === 'moto' ? 120 : f.kind === 'kid' ? -70 : 10;
          f.v = P.v + clamp((want - dx) * 1.6, -260, 420 * aggr);
          // El niño lanza desde lejos: si Sofía va por una orilla, él va por la otra, para que siempre le quede un
          // carril libre al lado (si no, la piedra la dejaría sin salida).
          const want2 = f.kind === 'kid' && P.lane !== 1 ? 2 - P.lane : clamp(P.lane + side, 0, LANES - 1);
          // No cruza a través de la moto: si para llegar a su carril tendría que atravesarlo, se queda atrás.
          if (Math.abs(dx) < 260 && (f.ly - P.ly) * (want2 - P.ly) < 0) f.v = P.v - 220;
          else f.targetLane = want2;
          if (Math.abs(dx - want) < 90 && f.cd <= 0 && !((f.kind === 'kid' || f.kind === 'moto') && freeLaneBlocked(P.lane, P.x + 520))) {
            f.state = 'tele'; f.tele = (f.kind === 'kid' || f.kind === 'maestro' ? 0.85 : 0.75) / aggr; f.teleMax = f.tele;
            if (f.kind === 'moto' || f.kind === 'kid') f.dropLane = P.lane;
            emit('foeWindup', { foe: f });
          }
        } else if (f.state === 'tele') {
          f.v = P.v + clamp(((f.kind === 'kid' ? -70 : 10) - dx) * 1.6, -200, 300);
          f.tele -= dt;
          if (f.tele <= 0) {
            if (f.kind === 'kid') {
              // Lanza la piedra en arco hacia el carril marcado: cae justo donde va a estar Sofía si no se mueve.
              S.projectiles.push({ kind: 'rock', x: f.x + 50, lane: f.dropLane, ly: f.dropLane, fromLy: f.ly, v: P.v + 140, z: 60, vz: 420, t: 0 });
              f.state = 'throw'; f.throwT = 0.4;
              emit('sfx', { name: 'dash' });
            } else if (f.kind === 'maestro') {
              f.state = 'swing'; f.swingT = 0.42; f.swingHit = false;
              emit('sfx', { name: 'kick' });
            } else if (f.kind === 'moto') {
              // La moto de Los Zopilotes suelta tachuelas en el carril marcado, delante de Sofía.
              S.projectiles.push({ kind: 'spikes', x: P.x + 520, lane: f.dropLane, ly: f.dropLane, v: 0, t: 0 });
              f.state = 'recover'; f.cd = 2.6 / aggr; f.targetLane = (f.lane + 1) % LANES;
            } else { f.state = 'ram'; f.ramT = 0.38; f.targetLane = P.lane; }
          }
        } else if (f.state === 'throw') {
          f.v = P.v + clamp((-70 - dx) * 1.6, -200, 300);
          f.throwT -= dt;
          if (f.throwT <= 0) { f.state = 'recover'; f.cd = 2.6 / aggr; }
        } else if (f.state === 'swing') {
          // El reglazo alcanza el carril de al lado (no solo el suyo).
          f.v = P.v + clamp((10 - dx) * 1.6, -200, 300);
          f.swingT -= dt;
          if (!f.swingHit && Math.abs(f.ly - P.ly) < 1.3 && Math.abs(f.x - P.x) < 150 && P.z < 60) {
            f.swingHit = true;
            if (hurt('regla', Math.sign(P.ly - f.ly) || 1)) message('regla', '¡REGLAZO! ALÉJATE UN CARRIL CUANDO LEVANTE LA REGLA', 3, 2);
          }
          if (f.swingT <= 0) { f.state = 'recover'; f.cd = 2.0 / aggr; }
        } else if (f.state === 'ram') {
          f.v = P.v + clamp((10 - dx) * 2, -200, 300);
          f.ramT -= dt;
          if (f.ramT <= 0) { f.state = 'recover'; f.cd = 1.8 / aggr; f.targetLane = clamp(f.lane, 0, LANES - 1); }
        } else if (f.state === 'recover') {
          f.v = P.v - 140;
          if (f.cd < 1.0) f.state = 'approach';
        } else if (f.state === 'stunned') {
          f.v = Math.max(120, P.v - 360); f.stunT -= dt;
          if (f.stunT <= 0) { f.state = 'recover'; f.cd = 1.6; }
        }
        // Una patrulla que queda muy atrás se rinde y sale de escena.
        if (dx < -1500) { f.dead = true; f.gone = true; }
      } else if (f.kind === 'suv') {
        // Va delante de la moto y lanza barriles hacia atrás por un carril marcado.
        f.cd -= dt;
        const want = 560;
        f.v = P.v + clamp((want - dx) * 1.2, -300, 300);
        if (f.state === 'lead' && f.cd <= 0 && !freeLaneBlocked(P.lane, P.x + 560)) { f.state = 'tele'; f.tele = 0.9 / aggr; f.dropLane = P.lane; emit('foeWindup', { foe: f }); }
        else if (f.state === 'tele') {
          f.tele -= dt;
          if (f.tele <= 0) {
            S.projectiles.push({ kind: 'barrel', x: f.x - 90, lane: f.dropLane, ly: f.dropLane, v: P.v - 420, t: 0, spin: 0 });
            f.state = 'lead'; f.cd = (2.4 + rnd() * 0.8) / aggr;
            if (rnd() < 0.5) f.targetLane = [0, 1, 2].filter((l) => l !== f.lane)[Math.floor(rnd() * 2)];
          }
        } else if (f.state === 'stunned') { f.stunT -= dt; f.v = P.v - 200; if (f.stunT <= 0) { f.state = 'lead'; f.cd = 1.5; } }
      } else if (DUELS[f.kind]) mbAI(f, dt);
      else if (f.kind === 'truck') bossAI(f, dt);
      f.x += f.v * dt;
      if (f.targetLane != null) { f.lane = f.targetLane; f.ly += (f.targetLane - f.ly) * Math.min(1, dt * (f.state === 'ram' ? 7 : 3.2)); }
    }

    /* El tráiler: entra, alterna ráfagas de cajas (dos carriles marcados) con ventanas de puertas abiertas en las que
       se le puede embestir por detrás. Al 50 % de vida acelera las ráfagas y zigzaguea. */
    function bossAI(b, dt) {
      const P = S.P, aggr = D().aggr, enraged = b.hp <= b.maxHp / 2;
      const dx = b.x - P.x;
      b.cd -= dt;
      if (b.state === 'enter') {
        b.v = P.v + clamp((600 - dx) * 1.4, -300, 300);
        if (Math.abs(dx - 600) < 120) { b.state = 'drive'; b.cd = 1.2; }
      } else if (b.state === 'drive') {
        b.v = P.v + clamp((540 - dx) * 1.3, -300, 300);
        if (b.cd <= 0) {
          b.state = 'tele'; b.tele = (enraged ? 0.75 : 0.95) / aggr;
          const free = Math.floor(rnd() * LANES);
          b.dropLanes = [0, 1, 2].filter((l) => l !== free);
          if (freeLaneBlocked(free, P.x + 400)) b.dropLanes = b.dropLanes.slice(0, 1);   // V69 no cerrar la única salida
          emit('foeWindup', { foe: b });
        }
      } else if (b.state === 'tele') {
        b.v = P.v + clamp((540 - dx) * 1.3, -300, 300);
        b.tele -= dt;
        if (b.tele <= 0) {
          for (const l of b.dropLanes) S.projectiles.push({ kind: 'crate', x: b.x - KIND.truck.len / 2 - 10, lane: l, ly: l, v: P.v - (enraged ? 520 : 430), t: 0, spin: 0 });
          b.dropN++;
          emit('sfx', { name: 'clank' });
          // Tras la última ráfaga espera a que las cajas pasen a la moto antes de abrir: nunca hay que alinearse
          // con el tráiler mientras sus cajas siguen cayendo en ese carril.
          if (b.dropN >= (enraged ? 3 : 2)) { b.state = 'cool'; b.coolT = 1.5; b.dropN = 0; }
          else { b.state = 'drive'; b.cd = (enraged ? 0.9 : 1.3) / aggr; }
        }
      } else if (b.state === 'cool') {
        b.v = P.v + clamp((540 - dx) * 1.3, -300, 300);
        b.coolT -= dt;
        if (b.coolT <= 0 && !S.projectiles.some((q) => q.x > P.x - 80)) {
          b.state = 'doors'; b.doorsT = enraged ? 2.8 : 3.6;
          message('doors', '¡PUERTAS ABIERTAS! EMBÍSTELO POR DETRÁS (NITRO = DOBLE)', 4, 3); emit('sfx', { name: 'alert' });
        }
      } else if (b.state === 'doors') {
        // Frena para que la moto lo alcance.
        b.doors = Math.min(1, b.doors + dt * 3);
        b.v = P.v - 120;
        b.doorsT -= dt;
        if (dx < (KIND.truck.len + TUNE.busLen) / 2 + 40) b.v = P.v + 40;
        if (b.doorsT <= 0) { b.state = 'drive'; b.cd = 1.4; }
      } else if (b.state === 'hit') {
        b.hitT -= dt; b.v = P.v + 380;
        if (b.hitT <= 0) { b.state = 'drive'; b.cd = 1.1; }
      }
      if (b.state !== 'doors') b.doors = Math.max(0, b.doors - dt * 2.5);
      if (enraged && b.state === 'drive' && !b.phase2) { b.phase2 = true; emit('bossPhase', { foe: b }); message('phase', '¡SEGUNDA FASE! EL TRÁILER ACELERA Y ZIGZAGUEA', 4, 3); }
      if (enraged && (b.state === 'drive') && Math.floor(S.t * 0.7) % 2 !== (b.zig || 0)) { b.zig = Math.floor(S.t * 0.7) % 2; b.targetLane = b.zig ? 0 : 2; }
      else if (!enraged && b.state === 'drive') b.targetLane = 1;
    }
    function damageFoe(f, n, why) {
      if (f.dead || f.civil) return false;
      if (f.miniboss) {
        f.blocked = false;
        if (f.hitCD > 0 || f.state === 'jump' || f.state === 'enter') return false;
        // Se cubre con la regla salvo mientras la levanta, mientras golpea o cuando frena aturdido (las gatas sí pasan).
        const open = (f.state === 'tele' && f.atk === 'swing') || f.state === 'swing' || f.state === 'dizzy';
        if (!open && why !== 'cats') {
          f.hitCD = 0.3; f.blocked = true; emit('sfx', { name: 'clank' }); sparks(f.x, f.ly, 6, '#cfd8e6');
          message('mbBlock', (DUELS[f.kind] || DUELS.mjefe).block, 3, 3);
          return false;
        }
        f.hp -= n; f.hitCD = 0.55;
        emit('bossHit', { foe: f, hp: f.hp });
        sparks(f.x, f.ly, 16, '#ffe08a');
        S.shakeT = Math.max(S.shakeT, 0.3);
        if (f.hp <= 0) mbDown(f, why); else { f.state = 'hit'; f.hitT = 0.5; f.swingHit = true; }
        return true;
      }
      if (f.boss) {
        // Ni el nitro atraviesa el blindaje: el tráiler solo recibe daño con las puertas abiertas.
        if (f.state !== 'doors') { message('armor', '¡ESTÁ BLINDADO! ESPERA A QUE ABRA LAS PUERTAS', 3, 2); emit('sfx', { name: 'clank' }); return false; }
        f.hp -= n; f.state = 'hit'; f.hitT = 0.8; f.doors = 0;
        emit('bossHit', { foe: f, hp: f.hp });
        sparks(f.x - KIND.truck.len / 2, f.ly, 22, '#ffe08a');
        S.shakeT = Math.max(S.shakeT, 0.35);
        if (f.hp <= 0) bossDown(f, why);
        return true;
      }
      f.hp -= n;
      sparks(f.x, f.ly, 10, '#ffd27a');
      emit('foeHit', { foe: f });
      if (f.hp <= 0) {
        const heavy = f.kind === 'suv' || f.kind === 'maestro';
        f.dead = true; f.deadT = 0;
        registerTakedown(f, why, f.kind === 'suv' ? 900 : 600, 15);
        explode(f.x, f.ly, false);
        slowmo(0.55, 'takedown');   // V66: respiro breve para saborear el derribo
        // Chatarra incandescente adicional: el vehículo queda reconocible mientras se aleja.
        sparks(f.x - KIND[f.kind].len * 0.25, f.ly, 8, '#ff9f42');
        S.fx.push({ kind: 'shock', x: f.x, ly: f.ly, t: 0, life: 0.42, r: heavy ? 190 : 145 });
        S.flashT = Math.max(S.flashT || 0, 0.14);
        S.shakeT = Math.max(S.shakeT, heavy ? 0.34 : 0.24);
        message('td', '¡DERRIBO! ' + ({ patrol: 'PATRULLA', suv: 'CAMIONETA', moto: 'MOTO', kid: 'EL NIÑO DE LAS PIEDRAS', maestro: 'EL MAESTRO ENOJÓN' }[f.kind] || '') + ' FUERA', 3, 0.6);
      } else { f.state = 'stunned'; f.stunT = 1.1; }
      return true;
    }
    function bossDown(b, why) {
      b.dead = true; b.deadT = 0;
      registerTakedown(b, why, 5000, 50);
      explode(b.x, b.ly, true); explode(b.x - 140, b.ly, true);
      slowmo(2.2, 'bossDown');
      emit('bossDefeated', { foe: b });
      message('bossDown', '¡TRÁILER DERRIBADO! EL PUENTE DE LA BARRANCA ESTÁ ADELANTE: ¡A FONDO!', 5, 5);
      S.finale = { x1: S.P.x + FINALE_GAP, x2: S.P.x + FINALE_GAP + 2400, started: false, t: 0 };
      // La rampa final cubre los tres carriles: la película termina volando sobre la barranca.
      for (let l = 0; l < LANES; l++) S.course.statics.push({ id: 'finale' + l, kind: 'ramp', x: S.finale.x1 - 160, lane: l, big: true });
      S.course.gaps.push({ x1: S.finale.x1, x2: S.finale.x2, finale: true });
      // Sin más proyectiles ni enemigos en la recta final.
      S.projectiles.length = 0;
      for (const f of S.foes) if (!f.civil && !f.dead) { f.dead = true; f.deadT = 0; }
    }
    const P_nitro = (n) => { S.P.nitro = Math.min(TUNE.nitroMax, S.P.nitro + n); };
    /** Perseguidor al que llegaría la patada ahora mismo (el más cercano junto a la moto), o null. */
    function kickTarget() {
      const P = S.P; let best = null, d0 = Infinity;
      for (const f of S.foes) {
        if (f.dead || f.civil) continue;
        const dl = Math.abs(f.ly - P.ly), dx = Math.abs(f.x - P.x);
        if (dl > 0.5 && dl < 1.6 && dx < TUNE.busLen / 2 + KIND[f.kind].len / 2 + SCALE.toU(1) && dx < d0) { d0 = dx; best = f; }
      }
      return best;
    }
    /** ¿Conviene patear ya? Enciende el botón PATADA: el jefe del duelo solo recibe daño con la guardia abierta. */
    function kickReady() {
      if (S.state !== 'playing' || S.P.air || S.P.ramCD > 0) return false;
      const f = kickTarget();
      return !!f && !f.boss && (!f.miniboss || (f.state === 'tele' && f.atk === 'swing') || f.state === 'swing' || f.state === 'dizzy');
    }

    /* ---------- Paso de simulación ---------- */
    let prevUp = false, prevDown = false;
    function step(dtReal, inp) {
      if (S.state !== 'playing' && S.state !== 'finale') return;
      inp = inp || {};
      // Cámara lenta: el tiempo de juego corre más despacio, la entrada no.
      if (S.slowT > 0) { S.slowT -= dtReal; S.timeScale += (TUNE.slowmo - S.timeScale) * Math.min(1, dtReal * 10); }
      else S.timeScale += (1 - S.timeScale) * Math.min(1, dtReal * 5);
      const dt = dtReal * S.timeScale;
      // V66: la cadena y el cartel corren en tiempo real (la cámara lenta del derribo no los estira).
      if (S.chain.n > 0) { S.chain.t -= dtReal; if (S.chain.t <= 0) breakChain('expire'); }
      if (S.banner) { S.banner.t -= dtReal; if (S.banner.t <= 0) S.banner = null; }
      const previousT = S.t;
      S.t += dt; S.stats.t += dtReal;
      // Las ayudantes se conocen por separado para que cada llegada tenga su propio momento.
      if (!S.helpers.luna && previousT < 1.8 && S.t >= 1.8) {
        S.helpers.luna = true;
        message('helperLuna', '¡LUNA SE UNE! PUEDE DISTRAER A LOS PERSEGUIDORES', 3, 8);
        emit('sfx', { name: 'luna' });
      }
      if (!S.helpers.morita && previousT < 4.2 && S.t >= 4.2) {
        S.helpers.morita = true;
        message('helperMorita', '¡MORITA LLEGÓ! TRAE CRISTALES Y ABRE CAMINO', 3, 8);
        emit('sfx', { name: 'morita' });
      }
      const P = S.P;
      if (S.state === 'finale') { finaleStep(dt); return; }

      // Velocidad y succión (drafting) detrás de vehículos en el mismo carril.
      const vTop = P.boostT > 0 ? TUNE.vBoost : TUNE.vMax;
      P.drafting = false;
      if (!P.air) {
        for (let fi = 0; fi < S.foes.length; fi++) {
          const f = S.foes[fi];
          if (f.dead || Math.abs(f.ly - P.ly) >= 0.42) continue;
          const dx = f.x - P.x;
          if (dx > 80 && dx < 310) {
            P.drafting = true;
            P_nitro(10 * dt);
            break;
          }
        }
        const gas = !!(inp.gasHeld || inp.right), brake = !!(inp.reverseHeld || inp.left);
        if (brake) P.v = Math.max(TUNE.vMin, P.v - TUNE.brake * dt);
        else if (P.v > vTop) P.v = Math.max(vTop, P.v - TUNE.overrun * dt);
        else if (gas) P.v = Math.min(vTop, P.v + TUNE.accel * dt);
        else P.v += clamp(TUNE.coast - P.v, -TUNE.engineBrake * dt, TUNE.drift * dt);
        if (P.drafting && P.v < vTop) P.v = Math.min(vTop, P.v + 180 * dt);
        if (P.boostT > 0) P.v = Math.min(TUNE.vBoost, P.v + 1400 * dt);
      }
      P.v = clamp(P.v, 0, TUNE.vBoost);
      // Carriles. Un empujón (flanco) cambia uno; sostenerlo sigue al que queda. V116.3: pedido en el aire, se guarda
      // y se cumple al tocar el suelo (antes se perdía y había que repetirlo).
      const upEdge = !!inp.jumpPressed || (!!inp.upHeld && !prevUp);
      const downEdge = !!inp.downPressed || (!!inp.downHeld && !prevDown);
      prevUp = !!inp.upHeld; prevDown = !!inp.downHeld;
      const held = prevUp === prevDown ? 0 : prevUp ? -1 : 1;
      if (held !== P.holdDir || upEdge || downEdge || P.air) { P.holdDir = held; P.holdT = 0; }
      else if (held) P.holdT += dt;
      let move = upEdge === downEdge ? 0 : upEdge ? -1 : 1;
      if (P.air) {
        if (move) { P.airLane = move; P.airLaneT = TUNE.laneBuffer; }
        else if (P.airLaneT > 0 && held !== P.airLane) P.airLaneT -= dt;   // mientras se sostenga, no caduca
      } else {
        if (P.airLaneT > 0) { if (!move) move = P.airLane; P.airLaneT = 0; }
        if (!move && held && P.holdT >= TUNE.laneRepeat) { move = held; P.holdT = 0; }
        const to = clamp(P.lane + move, 0, LANES - 1);
        if (to !== P.lane) { P.lane = to; emit('sfx', { name: 'chaseSkid' }); }
      }
      let targetLy = P.lane;
      if (P.wobbleT > 0) { P.wobbleT -= dt * (inp.gasHeld || inp.right ? 1 : 2.2);   // V116.3: «suelta el acelerador» de verdad endereza la moto antes
        targetLy += Math.sin(P.wobbleT * 18) * 0.35 * P.wobbleDir; }
      if (P.ramT > 0) { P.ramT -= dt; targetLy += P.ramDir * 0.45 * Math.sin((1 - P.ramT / TUNE.ramTime) * Math.PI); }
      const prevLy = P.ly;
      P.ly += clamp(targetLy - P.ly, -TUNE.laneSpeed * dt, TUNE.laneSpeed * dt);
      P.tilt = clamp((P.ly - prevLy) / Math.max(dt, 1e-4) * 0.05, -0.12, 0.12);
      // Nitro + onda expansiva de sobrecarga (despeja proyectiles cercanos y aturde perseguidores al lado).
      if (inp.dashPressed || (inp.dashHeld && P.boostT <= 0 && P.nitro >= TUNE.boostCost)) {
        if (P.nitro >= TUNE.boostCost && P.boostT <= 0) {
          P.nitro -= TUNE.boostCost; P.boostT = TUNE.boostTime;
          S.fx.push({ kind: 'shock', x: P.x, ly: P.ly, t: 0, life: 0.42, r: 175 });
          sparks(P.x, P.ly, 14, '#8ef7ff');
          let blasted = 0;
          for (const f of S.foes) {
            if (!f.dead && !f.civil && !f.boss && !f.miniboss && Math.abs(f.x - P.x) < 280 && Math.abs(f.ly - P.ly) < 1.25) {
              f.state = 'stunned'; f.stunT = Math.max(f.stunT || 0, 1.15);
              blasted++;
            }
          }
          for (const q of S.projectiles) {
            if (!q.hit && Math.abs(q.x - P.x) < 280 && Math.abs(q.ly - P.ly) < 1.15) {
              q.hit = true;
              S.stats.score += 75;
              sparks(q.x, q.ly, 8, '#ffe066');
            }
          }
          if (blasted > 0) S.stats.score += blasted * 90;
          emit('boost'); emit('sfx', { name: 'nitro' });
        }
        else if (P.boostT <= 0) { emit('noTurbo'); message('noNitro', 'TURBO VACÍO · JUNTA LATAS ⚡ O HAZ ACROBACIAS', 1, 2); }
      }
      if (P.boostT > 0) P.boostT -= dt;
      if (P.airTrickT > 0) P.airTrickT = Math.max(0, P.airTrickT - dt);
      // Embestida lateral (en tierra) o acrobacia aérea sobre rampas.
      P.ramCD -= dt;
      if (P.air && P.z > 25 && P.airTrickT <= 0 && (inp.kickPressed || inp.catsPressed)) {   // V116.3: la palanca ya no hace giros, solo cambia de carril
        P.airStunts = (P.airStunts || 0) + 1;
        P.airTrickT = 0.42;
        P_nitro(12);
        S.stats.score += 180;
        sparks(P.x, P.ly, 10, '#ffe66d');
        emit('sfx', { name: 'power' });
        message('airStunt', '✦ ¡GIRO EN EL AIRE! +180 · +NITRO', 2, 0.8);
      } else if (inp.kickPressed && P.ramCD <= 0 && !P.air) {
        const tgt = kickTarget();
        P.ramDir = tgt ? Math.sign(tgt.ly - P.ly) : (P.lane === 0 ? 1 : P.lane === 2 ? -1 : 1);
        P.ramT = TUNE.ramTime; P.ramCD = TUNE.ramCooldown;
        emit('sfx', { name: 'chaseSkid' });
        if (tgt) {
          damageFoe(tgt, P.boostT > 0 ? 2 : 1, 'kick');   // V66: patada lateral = DERRIBO LATERAL
          if (!tgt.dead && !tgt.boss) { tgt.targetLane = clamp(tgt.lane + P.ramDir, 0, LANES - 1); tgt.ly += P.ramDir * 0.4; }
          S.shakeT = Math.max(S.shakeT, 0.25);
          emit('sfx', { name: 'crash' });
        }
      }
      // Gatas.
      S.cats.cd = Math.max(0, S.cats.cd - dt);
      if (S.cats.t > 0) {
        S.cats.t -= dt;
        if (S.cats.t <= 0 && S.cats.target) { const tg = S.cats.target; S.cats.target = null; if (!tg.dead) { damageFoe(tg, 1, 'cats'); if (!tg.boss && !tg.miniboss && !tg.dead) { tg.state = 'stunned'; tg.stunT = 1.6; } } }
      }
      if (inp.catsPressed && !P.air) {
        if (S.cats.cd > 0) message('catsCd', 'LAS GATITAS RECUPERAN EL ALIENTO…', 1, 1.5);
        else {
          const cands = S.foes.filter((f) => !f.dead && !f.civil && Math.abs(f.x - P.x) < TUNE.catsRange);
          cands.sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x));
          if (cands[0] && S.helpers.luna) { S.cats.target = cands[0]; S.cats.t = 0.55; S.cats.cd = TUNE.catsCooldown; S.cats.from = { x: P.x, ly: P.ly }; emit('cats', { target: cands[0] }); message('cats', S.helpers.morita ? '¡LUNA Y MORITA AL ATAQUE!' : '¡LUNA AL ATAQUE!', 2, 1); }
          else message('catsNone', 'NO HAY PERSEGUIDORES CERCA', 1, 1.5);
        }
      }

      // Avance y saltos.
      const x0 = P.x;
      P.x += P.v * dt;
      if (P.air) {
        P.vz -= TUNE.gravity * dt; P.z += P.vz * dt; P.airT += dt;
        P.airMax = Math.max(P.airMax, P.z);
        if (P.z <= 0) land();
      }
      // Rampas.
      for (const s of S.course.statics) {
        if (s.kind !== 'ramp' || s.used) continue;
        if (s.x > P.x + 40) break;
        if (s.x + 60 >= x0 && s.x + 60 <= P.x + 1 && laneOverlap(s.lane, P.ly, 0.5) && !P.air) {
          s.used = true;
          P.air = true; P.z = 1; P.airT = 0; P.airMax = 0;
          P.vz = Math.min(TUNE.rampMaxVz * (s.big ? 1.35 : 1), Math.max(260, P.v * TUNE.rampLift * (s.big ? 1.25 : 1)));
          emit('ramp', { big: !!s.big }); emit('sfx', { name: 'ramp' });
          const g = S.course.gaps.find((q) => q.x1 > P.x && q.x1 - P.x < 400);
          if (g && g.finale) startFinale();
          else if (g || P.vz > 560) slowmo(Math.min(1.3, 2 * P.vz / TUNE.gravity * 0.7), 'jump');
        }
      }
      if (S.state === 'finale') return;
      // Zanjas: si se pasa por encima sin estar en el aire, se cae.
      const gap = S.course.gaps.find((g) => P.x > g.x1 + 30 && P.x < g.x2);
      if (gap && !P.air) fallInGap(gap);

      collide(dt);
      // Enemigos, proyectiles y disparadores.
      for (const tr of S.course.triggers) if (!tr.done && P.x >= tr.x) { tr.done = true; fireTrigger(tr); }
      for (const f of S.foes) foeAI(f, dt);
      let fw = 0;
      for (let i = 0; i < S.foes.length; i++) {
        const f = S.foes[i];
        if (!(f.dead && ((f.deadT || 0) > 2.5 || f.gone)) && f.x > P.x - 2600 && f.x < P.x + 9000) S.foes[fw++] = f;
      }
      S.foes.length = fw;
      for (const q of S.projectiles) {
        q.x += q.v * dt; q.t += dt; q.spin = (q.spin || 0) + dt * 8;
        if (q.kind === 'rock' && !q.hit) {
          q.z += q.vz * dt; q.vz -= 1200 * dt;
          q.ly += (q.lane - q.ly) * Math.min(1, dt * 4);
          if (q.z <= 0) {
            // Cae en el carril marcado y se queda ahí como obstáculo: o cae encima de Sofía o ella choca con
            // ella después si no se cambia de carril.
            q.z = 0; q.vz = 0; q.v = 0; q.landed = true; q.ly = q.lane;
            emit('sfx', { name: 'stomp' });
            if (laneOverlap(q.lane, P.ly, 0.45) && xOverlap(P.x, TUNE.busLen * 0.9, q.x, 50) && P.z < 60) {
              q.hit = true;
              S.fx.push({ kind: 'boom', x: q.x, ly: q.lane, t: 0, life: 0.4, r: 50 });
              if (P.boostT > 0) S.stats.score += 100; else hurt('piedra');
            }
          }
        }
      }
      let qw = 0;
      for (let i = 0; i < S.projectiles.length; i++) {
        const q = S.projectiles[i];
        if (q.x > P.x - 600 && !q.hit && q.t < 12) S.projectiles[qw++] = q;
      }
      S.projectiles.length = qw;
      // Tramos y puntos de reaparición (durante el duelo con el maestro la ruta está en pausa).
      const sec = mbActive() ? S.section : sectionAt(P.x - S.shift);
      if (sec > S.section) {
        S.section = sec;
        if (sec > S.checkpoint) { S.checkpoint = sec; emit('checkpoint', { section: sec, stats: S.stats }); }
        emit('chapter', { index: sec, section: SECTIONS[sec], total: SECTIONS.length });
      }
      // V69 anti-farmeo: la distancia solo puntúa al superar el máximo de ruta (tope BOSS_X+1500);
      // quedarse estancado 60 s da Δ=0.
      const routeX = Math.min(P.x - S.shift, BOSS_X + 1500);
      if (routeX > S.stats.routeMax) {
        S.stats.distFrac += (routeX - S.stats.routeMax) * 0.05;
        const whole = Math.floor(S.stats.distFrac);
        if (whole > 0) { S.stats.score += whole; S.stats.distFrac -= whole; }
        S.stats.routeMax = routeX;
      }
      P.invT = Math.max(0, P.invT - dt); P.hurtT = Math.max(0, P.hurtT - dt);
      if (NS.Accessibility && NS.Accessibility.calm()) { S.shakeT=0; S.flashT=0; S.slowT=0; S.timeScale=1; }
      S.shakeT = Math.max(0, S.shakeT - dtReal); S.flashT = Math.max(0, S.flashT - dtReal);
      tickFx(dt);
      camara(dtReal);
    }
    /* V116.3 · Cámara. La anterior perseguía a la moto con retraso: mientras más rápido, más al centro quedaba Sofía y menos
       camino se veía (medido acostado: 0,62 s por delante acelerando y 0,44 s con turbo; parado, 0,26 y 0,13 s). Ahora va a
       distancia fija y se cumple el ancla que elige el dibujo. Si alguien la persigue o va a su lado se abre un poco hacia
       atrás; al acelerar, Sofía se adelanta y la cámara la alcanza en medio segundo. */
    function camara(dtReal) {
      const P = S.P, C = S.cam;
      let atras = 0;
      for (const f of S.foes) {
        if (f.civil || f.dead || f.boss || f.kind === 'suv' || f.state === 'leave' || f.x > P.x + 60 || f.x < P.x - 900) continue;
        atras = 90; break;
      }
      C.v += (P.v - C.v) * Math.min(1, dtReal * 3);
      C.off += (150 + atras + clamp((P.v - C.v) * 0.3, -40, 80) - C.off) * Math.min(1, dtReal * 2.4);
      C.x = P.x - C.off;
    }
    function land() {
      const P = S.P;
      P.air = false; P.z = 0; P.vz = 0;
      S.stats.jumps++;
      const stunts = P.airStunts || 0;
      P.airStunts = 0; P.airTrickT = 0;
      const big = P.airMax > 140 || stunts > 0;
      const bonus = Math.round(P.airT * 600) + stunts * 150;
      const a = award('stunt', bonus, (big ? 25 : 12) + stunts * 8);   // V66: aterrizar suma a la cadena (una vez por salto, con sus giros)
      if (stunts > 0) P.v = Math.min(TUNE.vBoost, P.v + 120);
      S.shakeT = Math.max(S.shakeT, big ? 0.35 : 0.18);
      sparks(P.x - 60, P.ly, big ? 18 : 8, '#ffcf7a');
      emit('land', { air: P.airT, big, bonus: a.points, stunts }); emit('sfx', { name: 'landing' });
      if (big) message('stunt', (stunts > 0 ? '¡ATERRIZAJE TURBO! +' : '¡ACROBACIA! +') + a.points + (a.mult > 1 ? ' ×' + a.mult : '') + ' · NITRO', 2, 1);
    }
    function fallInGap(g) {
      const P = S.P;
      emit('sfx', { name: 'hard' });
      message('gap', '¡A LA ZANJA! LA RAMPA SE TOMA A FONDO O CON NITRO', 3, 1.5);
      P.invT = 0; hurt('gap');
      if (S.state !== 'playing') return;
      // La moto reaparece del otro lado (la grúa de la obra lo saca), más lento.
      P.x = g.x2 + 120; P.v = TUNE.cruise * 0.7; P.invT = TUNE.invuln * 1.4;
      S.cam.x = P.x - 160; S.cam.off = 160;
    }
    function collide(dt) {
      const P = S.P, busLen = TUNE.busLen;
      // Fijos.
      for (const s of S.course.statics) {
        if (s.x > P.x + 400) break;
        if (s.got || s.kind === 'ramp' || s.x < P.x - 400) continue;
        // Ancho a escala: cono 0.75 m, barrera 1.0 m; los recogibles conservan su caja generosa de ~1 m.
        const sLen = s.kind === 'cone' ? SCALE.cone.hU : s.kind === 'barrier' ? SCALE.barrier.hU : 40;
        if (!xOverlap(P.x, busLen * 0.9, s.x, sLen) || !laneOverlap(s.lane, P.ly)) continue;
        const zok = (s.z || 0) === 0 ? P.z < 40 : Math.abs(P.z - s.z) < 90;
        if (!zok) continue;
        if (s.kind === 'nitro') { s.got = true; P_nitro(30); S.stats.score += 100; emit('sfx', { name: 'power' }); message('nitro', '+NITRO ⚡', 1, 0.6); }
        else if (s.kind === 'repair') { s.got = true; P.hp = Math.min(P.maxHp, P.hp + 1); emit('sfx', { name: 'item' }); message('repair', '¡REPARACIÓN! +1 A LA MOTO', 2, 0.6); }
        else if (s.kind === 'gem') { s.got = true; S.stats.gems++; S.stats.score += 150; emit('sfx', { name: 'gem' }); }
        else if (s.kind === 'cone') { s.got = true; s.flyT = 0; S.stats.score += 25; P.v *= 0.95; emit('sfx', { name: 'stomp' }); debrisAt(s, '#ff7a2f', 5); }
        else if (s.kind === 'oil') { s.got = true; P.wobbleT = 0.9; P.wobbleDir = P.lane === 2 ? -1 : 1; message('oil', '¡ACEITE! SUELTA EL ACELERADOR', 2, 1.5); emit('sfx', { name: 'chaseSkid' }); }
        else if (s.kind === 'barrier') {
          s.got = true; debrisAt(s, '#ffd23a', 9);
          if (P.boostT > 0) { award('barrier', 200, 6); emit('sfx', { name: 'crash' }); S.shakeT = Math.max(S.shakeT, 0.2); }
          else hurt('barrier');
        } else if (s.kind === 'barrel_fuel') {
          s.got = true;
          explode(s.x, s.lane, P.boostT > 0);
          debrisAt(s, '#ff5b3b', 12);
          if (P.boostT > 0 || P.ramT > 0) {
            S.stats.score += 350; P_nitro(16);
            let blasted = 0;
            for (const f of S.foes) {
              if (!f.dead && !f.civil && !f.boss && !f.miniboss && Math.abs(f.x - s.x) < 540) {
                damageFoe(f, 2, 'boost');
                blasted++;
              }
            }
            message('fuelBarrel', blasted > 0 ? '💥 ¡BIDÓN EXPLOSIVO! ×' + blasted + ' · +350 PTS' : '💥 ¡BIDÓN EXPLOSIVO! +350 PTS · +NITRO', 3, 1.5);
          } else hurt('barrel_fuel');
        }
      }
      // Proyectiles.
      for (const q of S.projectiles) {
        if (q.hit || (q.kind === 'rock' && !q.landed) || !laneOverlap(q.lane, P.ly, 0.42) || P.z > 60) continue;
        const len = q.kind === 'spikes' ? 90 : 60;
        if (!xOverlap(P.x, busLen * 0.9, q.x, len)) continue;
        q.hit = true;
        if (q.kind === 'spikes') { if (P.boostT > 0) { S.stats.score += 100; } else { hurt('spikes'); P.wobbleT = 0.6; } }
        else { explodeSmall(q); if (P.boostT > 0 && (q.kind === 'barrel' || q.kind === 'rock')) S.stats.score += 150; else hurt(q.kind === 'rock' ? 'piedra' : q.kind); }
      }
      // Vehículos. V66: el contacto real es |Δly| < 0.38 de carril (media anchura del coche ≈0.26 + media moto
      // ≈0.12, con carril de 3.5 m); entre 0.38 y 1.2 es rozón, no choque.
      for (const f of S.foes) {
        if (f.dead || f.boss && f.state === 'enter' || f.state === 'leave') continue;   // los que se retiran ya no estorban
        const k = KIND[f.kind];
        const dly = Math.abs(f.ly - P.ly);
        if (!xOverlap(P.x, busLen * 0.92, f.x, k.len * 0.92) || dly >= 0.38 || P.z > k.h * 0.8) {
          /* Rozón de verdad, una vez por vehículo: carril vecino (|Δly| 0.62–1.2) o mismo carril apretado
             (0.38–0.62), adelantando de verdad (velocidad relativa > 160 u/s y Sofía a más de 600), sin volar. */
          if (!f.nearDone && !P.air && dly >= 0.38 && dly <= 1.2 && Math.abs(f.x - P.x) < 45 && P.v >= 575 && P.v - f.v > 140) {   // V69 rozón alcanzable en crucero
            f.nearDone = true; S.stats.nearMiss++;
            const a = award('nearMiss', 75, 8);
            sparks((P.x + f.x) * 0.5, (P.ly + f.ly) * 0.5, 10, '#8ef7ff');
            emit('nearMiss', { foe: f, mult: a.mult, points: a.points, nitro: a.nitro, n: a.n });
            message('near', '¡ROZÓN!' + (a.mult > 1 ? ' ×' + a.mult : '') + ' +NITRO', 1, 0.5);
          }
          continue;
        }
        const behind = f.x > P.x;   // el vehículo va delante: lo golpeamos con el frente de la moto
        if (f.civil) {
          if (P.boostT > 0 && behind) {
            f.bumpT = 0.6;
            f.bumpLane = clamp(f.lane === 0 ? -0.5 : f.lane === 2 ? 2.5 : f.lane + (rnd() < 0.5 ? -1 : 1) * 0.8, -0.5, 2.5);
            f.x += 60; f.v += 300; award('push', 120, 6);
            emit('sfx', { name: 'crash' }); S.shakeT = Math.max(S.shakeT, 0.15);
          } else {
            // Choque justo: estrellarse contra un civil a más de 750 sin nitro se siente (cámara lenta, velocidad
            // al mínimo, invulnerabilidad larga, cadena rota) pero cuesta lo mismo de siempre: 1 HP, sin extra.
            const wreck = P.v > 750 && P.boostT <= 0;
            if (hurt('traffic')) {
              if (wreck) {
                slowmo(0.7, 'wreck'); P.v = TUNE.vMin;
                P.invT = Math.max(P.invT, TUNE.invuln * 1.8);
                message('wreck', '¡CHOQUE!', 3, 1);
              }
              if (behind) { f.x = P.x + busLen / 2 + k.len / 2 + 8; f.v = Math.max(f.v, P.v + 60); }
            }
          }
          continue;
        }
        if (f.miniboss) {
          if (f.state === 'jump' && f.z > 40) continue;
          if (f.state === 'dash') { hurt((DUELS[f.kind] || DUELS.mjefe).dash, Math.sign(P.ly - f.ly) || 1); continue; }
          if (behind && f.x - P.x > (busLen + k.len) * 0.3) {   // embestida por detrás (no un roce de lado)
            if (!damageFoe(f, P.boostT > 0 ? 2 : 1, P.boostT > 0 ? 'boost' : 'ram') && f.blocked) hurt('crash');   // lo para con la regla
            P.v = Math.max(TUNE.vMin, f.v - 160); P.x = f.x - busLen / 2 - k.len / 2 - 6;
          } else if (!behind) { f.v = P.v - 260; f.x = Math.min(f.x, P.x - busLen / 2 - k.len / 2 - 4); }   // roce: solo lo frena
          else f.targetLane = clamp(f.lane + (Math.sign(f.ly - P.ly) || 1), 0, LANES - 1);
          continue;
        }
        if (f.boss) {
          if (behind) {
            const ok = damageFoe(f, P.boostT > 0 ? 2 : 1, P.boostT > 0 ? 'boost' : 'ram');
            if (!ok && P.boostT <= 0) hurt('truck');
            P.v = Math.max(TUNE.vMin, f.v - 160);
            P.x = f.x - busLen / 2 - k.len / 2 - 6;
          }
          continue;
        }
        if (behind && P.boostT > 0) { damageFoe(f, 2, 'boost'); P.x -= 10; continue; }
        // Patrulla o moto de la banda encima de Sofía: la embestida de ellos (o un choque frontal) quita carrocería.
        if (hurt(f.kind === 'patrol' && f.state === 'ram' ? 'ram' : 'crash', Math.sign(P.ly - f.ly) || 1)) {
          if (!f.dead) { f.state = 'recover'; f.cd = 1.6; f.targetLane = clamp(f.lane + (Math.sign(f.ly - P.ly) || 1), 0, LANES - 1); }
          if (behind) { f.x = P.x + busLen / 2 + k.len / 2 + 10; }
        }
      }
    }
    function debrisAt(s, color, n) { for (let i = 0; i < n; i++) S.debris.push({ x: s.x, ly: s.lane, z: 10, vx: 200 + rnd() * 500, vz: 200 + rnd() * 350, rot: rnd() * 6, vr: (rnd() - 0.5) * 16, t: 0, life: 1, s: 5 + rnd() * 7, color }); }
    function explodeSmall(q) { S.fx.push({ kind: 'boom', x: q.x, ly: q.ly, t: 0, life: 0.5, r: 70 }); emit('sfx', { name: 'explosion' }); }
    function tickFx(dt) {
      let fxW = 0;
      for (let i = 0; i < S.fx.length; i++) {
        const p = S.fx[i];
        p.t += dt;
        if (p.kind === 'spark' || p.kind === 'drop') {
          p.x += p.vx * dt;
          p.vz -= (p.kind === 'drop' ? 1400 : 900) * dt;
          p.z += p.vz * dt;
        }
        if (p.t < p.life) S.fx[fxW++] = p;
      }
      S.fx.length = fxW;
      let dbW = 0;
      for (let i = 0; i < S.debris.length; i++) {
        const d = S.debris[i];
        d.t += dt; d.x += d.vx * dt; d.vz -= 1300 * dt; d.z = Math.max(0, d.z + d.vz * dt); d.rot += d.vr * dt;
        if (d.t < d.life) S.debris[dbW++] = d;
      }
      S.debris.length = dbW;
    }

    /* ---------- Final de película ---------- */
    function startFinale() {
      const P = S.P;
      S.state = 'finale'; S.finale.started = true; S.finale.t = 0; S.finale.splash = false;
      P.vz = 760; P.v = Math.max(P.v, 900); P.air = true;
      S.slowT = 0; S.timeScale = 1;
      emit('finale'); emit('sfx', { name: 'ramp' });
    }
    /* La moto vuela sobre la barranca en cámara lenta y cae al agua de la presa (WATER_Z bajo la calzada). */
    const WATER_Z = -260;
    function finaleStep(dt) {
      const P = S.P, F = S.finale;
      F.t += dt;
      S.timeScale = F.t > 0.35 && F.t < 1.55 ? TUNE.slowmo * 0.9 : 1;
      if (!F.splash) {
        P.x += P.v * dt; P.vz -= TUNE.gravity * 0.6 * dt; P.z += P.vz * dt;
        if (P.z <= WATER_Z) {
          F.splash = true; F.splashT = F.t; P.z = WATER_Z; P.vz = -60; P.v *= 0.25;
          S.fx.push({ kind: 'splash', x: P.x, ly: P.ly, z: WATER_Z, t: 0, life: 1.6, r: 260 });
          for (let i = 0; i < 40; i++) S.fx.push({ kind: 'drop', x: P.x + (rnd() - 0.5) * 200, ly: P.ly, z: WATER_Z, vx: (rnd() - 0.5) * 500, vz: 300 + rnd() * 700, t: 0, life: 1.2 + rnd() * 0.5 });
          S.shakeT = 0.6; S.flashT = 0.25;
          emit('splash'); emit('sfx', { name: 'splashBig' });
        }
      } else {
        P.x += P.v * dt; P.v *= Math.max(0, 1 - dt * 1.5); P.z += P.vz * dt; P.vz = Math.max(-140, P.vz - 80 * dt);
      }
      S.cam.x += ((P.x - 200) - S.cam.x) * Math.min(1, dt * 4);
      tickFx(dt);
      if (F.splash && F.t - F.splashT > 1.4 && !F.done) {
        F.done = true; S.state = 'won';
        S.stats.score += 3000;
        emit('victory', { stats: summary(), stars: stars() });
      }
    }
    function stars() { return 1 + (S.deaths === 0 && S.stats.startSection === 0 ? 1 : 0) + (S.stats.takedowns >= 6 ? 1 : 0); }
    function summary() {
      // V66: chainBest y los contadores (rozones, derribos y derribos por estilo) viajan en el resumen.
      return Object.assign({}, S.stats, { takedownStyles: Object.assign({}, S.stats.takedownStyles),
        chainBest: Math.max(S.stats.chainBest | 0, S.chain.best),
        chain: { n: S.chain.n, mult: S.chain.mult, best: S.chain.best },
        hp: S.P.hp, maxHp: S.P.maxHp, deaths: S.deaths, section: S.section, practice: S.practice, difficulty: S.difficulty });
    }
    function drainEvents() { const e = S.events.slice(); S.events.length = 0; return e; }

    /** Posición en el trazado original (para la barra de progreso): el duelo del maestro no avanza la ruta. */
    const routeX = () => (mbActive() ? S.mbPivot - 700 : S.P.x - S.shift);
    Object.assign(S, { routeX, newRun, retry, step, kickTarget, kickReady, drainEvents, summary, stars, hurt, spawn, damageFoe, WATER_Z });
    return S;
  }

  /* Progreso: llegar a un tramo lo deja abierto en el menú; ganar abre la misión 3 (el submarino). */
  const bankValue=(stats)=>Math.max(0,(stats&&stats.gems|0))+Math.floor(Math.max(0,stats&&stats.score|0)/500);
  function depositDelta(save,stats){
    if(!stats) return {banked:0,total:0};
    const total=bankValue(stats), already=Math.max(0,stats.bankedTotal|0), delta=Math.max(0,total-already);
    // V70 · Rendimiento decreciente: primera ruta 100 %, repetirla 50 % (redondeo a favor). La tasa se
    // fija en la primera llamada de la partida (stats.depositRate): los depósitos por miniboss de la
    // primera pasada no se castigan entre sí. Reto único de cadena ×5 (8 eslabones): +25 una vez.
    if(!save.deposited) save.deposited={};
    if(stats.depositRate===undefined){
      stats.depositRate=save.deposited['calzada:ruta']?0.5:1;
      save.deposited['calzada:ruta']=1;
    }
    const reduced=stats.depositRate<1;
    let banked=reduced?Math.ceil(delta/2):delta;
    save.chase=save.chase||{};
    save.chase.bestChain=Math.max(save.chase.bestChain|0,stats.chainBest|0);
    let retoReward=0;
    if((stats.chainBest|0)>=8&&!save.chase.chainReto){
      save.chase.chainReto=1; retoReward=25; banked+=25;
    }
    const UP=NS.Upgrades; if(UP&&banked) UP.deposit(save,banked);
    stats.bankedGems=stats.gems|0; stats.bankedScore=stats.score|0; stats.bankedTotal=Math.max(already,total);
    const PR=NS.Progress; if(PR&&banked) PR.add(save,'gems',banked);
    return {banked,total:stats.bankedTotal,reduced,retoReward};
  }
  function applyCheckpoint(save, section, stats) {
    if (!save.missions) save.missions = {};
    save.missions.calzada = Math.max(save.missions.calzada || 0, (section | 0) + 1);
    const d=depositDelta(save,stats);
    return {save,banked:d.banked,bankedTotal:d.total};
  }
  function applyVictory(save, stats) {
    const dep=depositDelta(save,stats);
    applyCheckpoint(save, SECTIONS.length - 1);
    save.missions.submarino = Math.max(save.missions.submarino || 0, 1);
    save.chase = save.chase || {};
    let rank=null;
    if (stats) {
      save.chase.bestScore = Math.max(save.chase.bestScore || 0, stats.score | 0);
      save.chase.bestTakedowns = Math.max(save.chase.bestTakedowns || 0, stats.takedowns | 0);
      if (stats.startSection === 0 && (!save.chase.bestTime || stats.t < save.chase.bestTime)) save.chase.bestTime = Math.round(stats.t);
    }
    save.chase.wins = (save.chase.wins || 0) + 1;
    const UP = NS.Upgrades;
    if (UP && stats && stats.startSection === 0) {
      const g = UP.rank({ contracts: { total: 1, main: 1, bonus: (stats.takedowns | 0) >= 6 ? 1 : 0 }, lives: stats.hp, maxLives: stats.maxHp, deaths: stats.deaths });
      rank=g.rank; save.chase.lastRank = g.rank; UP.recordRank(save, 'calzada', g.rank);
    }
    const PR = NS.Progress;
    if (PR && stats) PR.win(save, 'calzada', { fullRun: stats.startSection === 0, hits: stats.hits | 0, deaths: stats.deaths | 0, difficulty: stats.difficulty });
    return {save,banked:dep.banked,bankedTotal:dep.total,rank,reduced:dep.reduced,retoReward:dep.retoReward};
  }

  NS.Chase = { createChase, buildCourse, applyCheckpoint, applyVictory, bankValue, depositDelta, SECTIONS, TUNE, KIND, LANES, BOSS_X, sectionAt, DUELS, SCALE };
})(typeof globalThis !== 'undefined' ? globalThis : window);
