/* ¡Se me fue el camión! — MISIÓN ESPECIAL · PISTA DE CROSS (terracería, montañas de tierra y trucos).
   Sofía lleva la moto azul de Doña Tóxica a las pistas de terracería a las afueras de Guadalajara:
   montañas de tierra continuas para rampear, equilibrar la moto en el aire, hacer backflips, frontflips,
   superman, sin manos, látigo y caballitos, encadenar combos y caer limpio hasta cruzar la meta.
   Lógica pura y determinista (sin DOM): las pruebas de Node simulan física, rampas, trucos y victorias.

   CONTROLES (mismo snapshot de entrada que el resto del juego)
     right / left        en suelo: acelerar / frenar (y caballito) · en el aire: inclinar adelante (frontflip) / atrás (backflip)
     jumpPressed         en suelo/rampa: impulso de salto (super salto en cresta) · en el aire alto: truco ESTRELLA
     dashPressed         NITRO (sube la velocidad para volar montañas grandes y zanjas; se recarga con trucos)
     kickPressed         en el aire: truco SUPERMAN
     catsPressed         en el aire: truco SIN MANOS (con porra de Luna y Morita)
     downPressed         en el aire: truco LÁTIGO (tailwhip) */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  const TAU = Math.PI * 2;

  const TUNE = Object.freeze({
    vMin: 0,
    vCruise: 390,
    vMax: 635,
    vBoost: 880,
    accel: 760,
    brake: 680,
    vRev: 175,
    revAccel: 520,
    airDragX: 0.11,
    groundDrag: 0.48,
    gravity: 890,
    slopeGravity: 260,
    jumpVy: 345,
    rampJumpBonus: 145,
    launchBoost: 1.28,
    coyote: 0.14,
    jumpBuffer: 0.14,
    airTorque: 23.0,
    maxAngVel: 7.4,
    flipRad: Math.PI * 1.70,
    perfectRad: 0.56,
    cleanRad: 1.05,
    roughRad: 1.42,
    nitroMax: 100,
    boostCost: 30,
    boostTime: 1.5,
    trickMinH: 32,
    wheelieMinV: 150,
    crashRespawn: 1.1,
    /* V88 · Reaparición automática en pista al caer a la zanja: secuencia total ≈0,85 s
       (golpe/lodo/motor ahogado → nube de polvo → reaparece rodando ANTES de la zanja con
       carrerilla medida: solo gas limpia las 6 zanjas; la gracia de gas se cancela frenando). */
    ditchT: 0.85,         // de la caída detectada a estar de vuelta en la pista con control
    ditchFadeT: 0.3,      // tramo final en la zanja: se desvanece entre polvo
    ditchRunup: 760,      // carrerilla antes del borde (fuera de lodo/zanja por construcción)
    ditchVx: 300,         // velocidad inicial moderada (≈crucero), orientación a la derecha
    ditchGrace: 0.9,      // gas de rearranque si no acelera al instante; freno/reversa lo cancela
    slowmo: 0.45,
    /* V63.2 · Suspensión real (resorte + amortiguador, unidades del mundo). La compresión se mide en u hacia abajo.
       Frecuencia ≈ 2,3 Hz y amortiguación 0,45 (subamortiguada): absorbe el golpe y regresa con un rebote leve. */
    suspK: 210,           // rigidez (ω² = 210 → ω ≈ 14,5 rad/s)
    suspC: 13,            // amortiguación (2·ζ·ω con ζ ≈ 0,45: el rebote pasa ~20 % de la compresión)
    suspIn: 0.42,         // fracción de la velocidad de impacto (normal al suelo) que entra a la horquilla
    suspTravel: 20,       // recorrido máximo; más allá, la suspensión «hace tope»
    suspTop: 7,           // extensión máxima (el rebote no estira más que esto)
    hopFrom: 680,         // impacto normal a partir del cual la moto da un rebote leve
    hopK: 0.22,           // u/s de rebote por cada u/s de impacto sobre hopFrom...
    hopMax: 105,          // ...con este tope (≈ 6 u de altura: un brinquito, no un salto)
    landAlign: 0.34,      // al tocar tierra la moto no se «pega» a la pendiente: llega girada como máximo esto (rad) y se acomoda
    // V63.2 · Calibración analógica: palanca/joystick con respuesta en curva (precisión al centro, fuerza al fondo).
    leanCurve: 1.6
  });

  const TRICKS = Object.freeze({
    superman: { id: 'superman', name: 'SUPERMAN', pts: 220, dur: 0.42 },
    nohander: { id: 'nohander', name: 'SIN MANOS', pts: 250, dur: 0.42 },
    whip:     { id: 'whip',     name: 'LÁTIGO',    pts: 280, dur: 0.40 },
    star:     { id: 'star',     name: 'ESTRELLA',  pts: 240, dur: 0.40 }
  });

  const TRACKS = Object.freeze([
    {
      id: 'lomas',
      title: 'LOMAS DE TERRACERÍA',
      subtitle: 'Tarde dorada en las lomas · montañas suaves para rampear y aprender combos',
      length: 7200,
      sky: 'afternoon',
      background: { kind: 'panorama+procedural', layers: ['panorama', 'motivo-pista', 'relieve'], src: 'assets/motocross/pista_cross.webp', motif: 'lomas', parallax: 0.14, coverage: 'full', fallback: 'procedural-cache' },
      parScore: 4200,
      parTime: 11,   // V70 par medido (solo-gas 9,95 · gas+nitro+trucos 8,65; antes 14)
      mission: { id: 'collector', label: 'COLECTA 12 CRISTALES', metric: 'gems', target: 12, bonus: 650 },
      features: [
        { kind: 'mound', x: 760, w: 460, h: 95 },
        { kind: 'ramp', x: 1480, w: 560, h: 155, peak: 0.56 },
        { kind: 'tabletop', x: 2340, w: 720, h: 145, r1: 0.28, r2: 0.68 },
        { kind: 'whoops', x: 3260, count: 4, step: 170, h: 46 },
        { kind: 'mega', x: 4240, w: 860, h: 235, peak: 0.52 },
        { kind: 'mound', x: 5280, w: 520, h: 135 },
        { kind: 'ramp', x: 6020, w: 660, h: 195, peak: 0.55 }
      ],
      gaps: [
        { x1: 4720, x2: 4920, depth: 220 }
      ],
      mud: [
        { x1: 2040, x2: 2210 },
        { x1: 5650, x2: 5830 }
      ],
      boostPads: [1220, 3980, 5860],
      checkpoints: [2220, 4050, 5800]
    },
    {
      id: 'canon',
      title: 'CAÑÓN DE LOS SALTOS',
      subtitle: 'Atardecer en el cañón · rampas dobles, zanjas profundas y grandes vuelos',
      length: 8800,
      sky: 'sunset',
      background: { kind: 'panorama+procedural', layers: ['panorama', 'motivo-pista', 'relieve'], src: 'assets/motocross/pista_canon.webp', seguida: true, motif: 'canon', parallax: 0.14, coverage: 'full', fallback: 'procedural-cache' },
      parScore: 6200,
      parTime: 14,   // V70 par medido (solo-gas 15,35 · con nitro+trucos 11,12; antes 17)
      mission: { id: 'perfect-landings', label: 'LOGRA 3 ATERRIZAJES PERFECTOS', metric: 'perfects', target: 3, bonus: 800 },
      features: [
        { kind: 'ramp', x: 740, w: 540, h: 165, peak: 0.58 },
        { kind: 'mega', x: 1650, w: 820, h: 245, peak: 0.54 },
        { kind: 'mound', x: 2820, w: 540, h: 145 },
        { kind: 'tabletop', x: 3600, w: 780, h: 175, r1: 0.26, r2: 0.66 },
        { kind: 'whoops', x: 4580, count: 5, step: 165, h: 52 },
        { kind: 'mega', x: 5720, w: 920, h: 275, peak: 0.54 },
        { kind: 'ramp', x: 6960, w: 640, h: 205, peak: 0.56 },
        { kind: 'mega', x: 7800, w: 760, h: 230, peak: 0.52 }
      ],
      gaps: [
        { x1: 2120, x2: 2370, depth: 250 },
        { x1: 6240, x2: 6540, depth: 270 }
      ],
      mud: [
        { x1: 1290, x2: 1470 },
        { x1: 4380, x2: 4530 },
        { x1: 7450, x2: 7620 }
      ],
      boostPads: [1480, 3360, 5500, 7480],   // V69 banda 120 u antes (estaba en 7600, al final del lodo)
      checkpoints: [2620, 5360, 7420]
    },
    {
      id: 'freestyle',
      title: 'VOLCÁN DEL FREESTYLE',
      subtitle: 'Parque nocturno iluminado · montañas gigantes para dobles giros y récords',
      length: 10200,
      sky: 'twilight',
      background: { kind: 'panorama+procedural', layers: ['panorama', 'motivo-pista', 'relieve'], src: 'assets/motocross/pista_volcan.webp', motif: 'freestyle-noche', parallax: 0.14, coverage: 'full', fallback: 'procedural-cache' },
      parScore: 8600,
      parTime: 16,   // V70 par medido (solo-gas 16,03 · con nitro+trucos 12,43; antes 20)
      mission: { id: 'air-master', label: 'SUMA 12 TRUCOS AÉREOS', metric: 'tricks', target: 12, bonus: 1000 },
      features: [
        { kind: 'mega', x: 820, w: 820, h: 250, peak: 0.54 },
        { kind: 'tabletop', x: 2020, w: 760, h: 185, r1: 0.25, r2: 0.65 },
        { kind: 'whoops', x: 2980, count: 5, step: 160, h: 54 },
        { kind: 'mega', x: 4160, w: 940, h: 295, peak: 0.54 },
        { kind: 'ramp', x: 5440, w: 660, h: 220, peak: 0.56 },
        { kind: 'mega', x: 6460, w: 960, h: 305, peak: 0.53 },
        { kind: 'tabletop', x: 7860, w: 760, h: 195, r1: 0.24, r2: 0.64 },
        { kind: 'mega', x: 8960, w: 900, h: 275, peak: 0.52 }
      ],
      gaps: [
        { x1: 1290, x2: 1550, depth: 260 },
        { x1: 4690, x2: 5000, depth: 290 },
        { x1: 7000, x2: 7340, depth: 300 }
      ],
      mud: [
        { x1: 2770, x2: 2920 },
        { x1: 5980, x2: 6150 },
        { x1: 8620, x2: 8780 }
      ],
      boostPads: [600, 3920, 5240, 6220, 8660],   // V69 banda 120 u antes (estaba en 8780)
      checkpoints: [1820, 3860, 6160, 8560]
    }
  ]);

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function wrapAngle(a) {
    a = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return a;
  }
  const smoothstep = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

  /** Contribucion de altura de una figura de terracería en x (y >= 0 hacia arriba). */
  function featureHeight(f, x) {
    if (f.kind === 'whoops') {
      const total = f.count * f.step;
      if (x < f.x || x > f.x + total) return 0;
      const u = ((x - f.x) % f.step) / f.step;
      return f.h * 0.5 * (1 - Math.cos(TAU * u));
    }
    const x0 = f.x - f.w * 0.5, x1 = f.x + f.w * 0.5;
    if (x <= x0 || x >= x1) return 0;
    const u = (x - x0) / f.w;
    if (f.kind === 'mound') {
      return f.h * 0.5 * (1 - Math.cos(TAU * u));
    }
    if (f.kind === 'tabletop') {
      const r1 = f.r1 || 0.28, r2 = f.r2 || 0.68;
      if (u < r1) return f.h * smoothstep(u / r1);
      if (u <= r2) return f.h;
      return f.h * smoothstep((1 - u) / (1 - r2));
    }
    // 'ramp' y 'mega': subida con buen labio de despegue y bajada más fluida para recibir el salto.
    const pk = f.peak || 0.54;
    if (u <= pk) {
      const t = u / pk;
      return f.h * (0.35 * smoothstep(t) + 0.65 * Math.pow(t, 1.45));
    }
    const d = (u - pk) / (1 - pk);
    return f.h * Math.cos(d * Math.PI * 0.5) * (1 - 0.18 * d);
  }

  /** Construye el trazado jugable de una pista: muestreador de altura, cristales en arco sobre cada montaña, nitro y metas. */
  function buildTrack(trackIndex) {
    const idx = clamp(trackIndex | 0, 0, TRACKS.length - 1);
    const spec = TRACKS[idx];
    const gaps = (spec.gaps || []).map((g) => Object.assign({}, g));
    const mud = (spec.mud || []).map((m) => Object.assign({}, m));
    const boostPads = (spec.boostPads || []).slice();
    const checkpoints = (spec.checkpoints || []).map((x, i) => ({ id: 'cp' + (i + 1), x, index: i + 1, done: false }));

    function gapAt(x) {
      for (const g of gaps) if (x >= g.x1 && x <= g.x2) return g;
      return null;
    }

    function groundY(x) {
      if (x < 0) return 0;
      const g = gapAt(x);
      if (g) {
        const u = (x - g.x1) / Math.max(1, g.x2 - g.x1);
        const edge = Math.min(u, 1 - u);
        if (edge < 0.08) {
          const t = edge / 0.08;
          return -g.depth * smoothstep(t);
        }
        return -g.depth;
      }
      // Ondulación suave de terracería en todo el recorrido (se aplana en salida y meta).
      const env = smoothstep(Math.min(x / 320, (spec.length - x) / 360));
      let h = (14 + 12 * Math.sin(x * 0.0042) + 6 * Math.sin(x * 0.0115)) * env;
      for (const f of spec.features) h += featureHeight(f, x);
      return Math.max(0, h);
    }

    /* V88 · Punto seguro de reaparición de cada zanja, por construcción: carrerilla de
       TUNE.ditchRunup antes del borde, retrocediendo de 40 en 40 si cae en lodo u otra
       zanja. Nunca dentro de la zanja ni después del obstáculo; medido con bot (solo gas
       desde ahí, sin nitro, limpia las 6 zanjas de las 3 pistas). */
    for (const g of gaps) {
      let rx = g.x1 - TUNE.ditchRunup;
      while (rx > 200 && (gapAt(rx) || mud.some((m) => rx >= m.x1 && rx <= m.x2))) rx -= 40;
      g.respawnX = Math.max(160, Math.round(rx));
      g.runup = g.x1 - g.respawnX;
    }

    function slopeAt(x) {
      if (gapAt(x)) return 0;
      const dx = 4;
      const y1 = groundY(x - dx), y2 = groundY(x + dx);
      return (y2 - y1) / (2 * dx);
    }

    function slopeAngle(x) {
      return -Math.atan(slopeAt(x));
    }

    // Pickups deterministas: arcos de cristales sobre montañas y zanjas, más latas de nitro antes de grandes saltos.
    const pickups = [];
    let pid = 0;
    for (const f of spec.features) {
      if (f.kind === 'whoops') {
        for (let k = 0; k < f.count; k++) {
          const gx = f.x + (k + 0.5) * f.step;
          pickups.push({ id: ++pid, kind: 'gem', x: gx, y: groundY(gx) + 56, got: false });
        }
        continue;
      }
      const pkX = f.kind === 'tabletop' ? f.x : f.x + (f.peak ? (f.peak - 0.5) * f.w : 0);
      const lift = f.kind === 'mega' ? 170 : f.kind === 'ramp' ? 135 : 95;
      const span = f.kind === 'mega' ? 240 : 165;
      for (let k = -2; k <= 2; k++) {
        const gx = pkX + k * (span * 0.45) + (f.kind === 'ramp' || f.kind === 'mega' ? 75 : 0);
        const arc = (1 - (k * k) / 6.5) * lift;
        const base = Math.max(0, groundY(gx));
        pickups.push({ id: ++pid, kind: 'gem', x: Math.round(gx), y: Math.round(base + 54 + arc), got: false });
      }
      if (f.kind === 'mega' || f.kind === 'ramp') {
        const nx = Math.round(f.x - f.w * 0.44);
        if (nx > 300 && !gapAt(nx)) pickups.push({ id: ++pid, kind: 'nitro', x: nx, y: Math.round(groundY(nx) + 46), got: false });
      }
    }
    // Cristales flotantes sobre las zanjas (guían el arco ideal del vuelo).
    for (const g of gaps) {
      const mid = (g.x1 + g.x2) * 0.5, base = Math.max(groundY(g.x1 - 30), groundY(g.x2 + 30));
      for (let k = -1; k <= 1; k++) {
        const gx = mid + k * 70;
        pickups.push({ id: ++pid, kind: 'gem', x: Math.round(gx), y: Math.round(base + 115 + (k === 0 ? 42 : 12)), got: false });
      }
    }
    // Aros de acrobacia aéreos (gates) y obstáculos rompibles de terracería (pacas de paja / barriles).
    const gates = [];
    let gid = 0;
    for (const f of spec.features) {
      if (f.kind !== 'ramp' && f.kind !== 'mega' && f.kind !== 'tabletop') continue;
      const gx = Math.round(f.kind === 'tabletop' ? f.x + f.w * 0.1 : f.x + (f.peak ? (f.peak - 0.5) * f.w : 0) + 125);
      const gy = Math.round(Math.max(0, groundY(gx)) + (f.kind === 'mega' ? 175 : f.kind === 'ramp' ? 140 : 115));
      gates.push({ id: ++gid, x: gx, y: gy, r: 44, hit: false });
    }
    const obstacles = [];
    let oid = 0, nextOx = 820;
    for (let ox = 820; ox < spec.length - 560; ox += 160) {
      if (ox < nextOx) continue;
      if (gapAt(ox) || gapAt(ox - 80) || gapAt(ox + 80)) continue;
      if (Math.abs(slopeAt(ox)) > 0.28) continue;
      obstacles.push({ id: ++oid, kind: (oid % 2 === 0 ? 'barrel' : 'hay'), x: ox, y: Math.round(groundY(ox)), hit: false });
      nextOx = ox + 780;
    }

    pickups.sort((a, b) => a.x - b.x);

    /* V83 · Próximo obstáculo/punto por delante de x: figura (su inicio, con el labio en lipX),
       zanja, checkpoint sin pasar o la meta. Puro y determinista: lo usan el aviso de zanja,
       el marcador del borde y la barra de progreso; no toca la física. */
    const FEATURE_LABEL = { mound: 'LOMA', ramp: 'RAMPA', mega: 'MEGA', tabletop: 'MESA', whoops: 'WHOOPS' };
    function nextAhead(fromX) {
      const x0 = typeof fromX === 'number' ? fromX : 0;
      let best = null;
      const consider = (c) => { if (c.x > x0 + 10 && (!best || c.x < best.x)) best = c; };
      for (const f of spec.features) {
        const start = f.kind === 'whoops' ? f.x : f.x - f.w * 0.5;
        const lipX = f.kind === 'whoops' ? f.x + f.count * f.step
          : f.kind === 'tabletop' ? f.x + (f.r2 || 0.68) * f.w - f.w * 0.5
          : f.x + ((f.peak || 0.54) - 0.5) * f.w;
        consider({ kind: f.kind, x: Math.round(start), lipX: Math.round(lipX), label: FEATURE_LABEL[f.kind] || 'SALTO' });
      }
      for (const g of gaps) consider({ kind: 'gap', x: g.x1, x2: g.x2, label: 'ZANJA' });
      for (const cp of checkpoints) if (!cp.done) consider({ kind: 'checkpoint', x: cp.x, label: 'CHECKPOINT ' + cp.index });
      consider({ kind: 'finish', x: spec.length, label: 'META' });
      if (best) best.dist = Math.round(best.x - x0);
      return best;
    }

    return {
      index: idx, id: spec.id, title: spec.title, subtitle: spec.subtitle,
      background: spec.background,   // V116.3: no se copiaba, y las tres pistas salían con el fondo y el motivo de «lomas»
      length: spec.length, sky: spec.sky, parScore: spec.parScore, parTime: spec.parTime, mission: spec.mission,
      features: spec.features, gaps, mud, boostPads, checkpoints, pickups, gates, obstacles,
      groundY, slopeAt, slopeAngle, gapAt, nextAhead
    };
  }

  /* V83 · Geometría de vista compartida core/render (una sola fuente): píxeles CSS reales,
     vista mundial amplia (~940 u en vertical, ~1020 u en horizontal de teléfono) sin hacer
     la moto diminuta (sprite ≈59 px CSS de ancho en 390) y ancla de cámara por orientación.
     controlsTop es solo la estimación sin DOM; el render mide los botones reales si existen. */
  function viewFor(w, h) {
    const W = Math.max(240, w || 390), H = Math.max(240, h || 844);
    const portrait = H >= W;
    const targetView = portrait ? 940 : (H <= 460 ? 1020 : 1240);
    const k = clamp(W / targetView, 0.38, 1.15);
    return {
      W, H, portrait, k, viewWorldW: W / k,
      anchor: portrait ? 0.34 : 0.36,
      controlsTop: portrait ? H - 212 : (H <= 460 ? H - 190 : H),
      compact: W < 620 || H < 460
    };
  }
  /** Zoom efectivo en vuelo alto (se aleja un poco para ver el aterrizaje); core y render usan el mismo. */
  function airK(baseK, alt) { return baseK * (1 - Math.min(0.22, Math.max(0, alt || 0) / 1400)); }

  function createMotocross(opts = {}) {
    const DIFF = {
      facil:   { lives: 5, angleTol: 0.14, speedMul: 0.96, scoreMul: 0.85, nitroGain: 1.25 },
      normal:  { lives: 4, angleTol: 0,    speedMul: 1.0,  scoreMul: 1.0,  nitroGain: 1.0 },
      dificil: { lives: 3, angleTol: -0.08, speedMul: 1.06, scoreMul: 1.15, nitroGain: 0.9 }
    };
    const S = {
      state: 'idle',
      t: 0,
      difficulty: DIFF[opts.difficulty] ? opts.difficulty : 'normal',
      practice: !!opts.practice,
      trackIndex: 0,
      track: null,
      P: null,
      rivals: [],
      cam: { x: 0, y: 0 },
      view: null,          // V83: vista CSS actual (setView); null = cámara legacy hasta que el render la fija
      _gapWarned: [],      // V83: índices de zanja ya avisados en esta partida
      ditch: null,         // V88: secuencia de reaparición en curso {index,x1,x2,respawnX,t,dur} o null
      fx: [],
      callouts: [],
      events: [],
      timeScale: 1,
      slowT: 0,
      shakeT: 0,
      flashT: 0,
      respawnX: 160,
      stats: null,
      TUNE,
      TRACKS,
      TRICKS
    };
    const D = () => DIFF[S.difficulty];
    const upg = opts.upgrades || {};
    const emit = (type, data) => { S.events.push(Object.assign({ type }, data || {})); };

    /* V87 · Pool fijo de partículas: objetos preasignados y reutilizados, sin asignaciones por
       fotograma y con tope duro. El conteo escala con la calidad adaptativa y el modo calma
       (setFxQuality solo reconfigura cuando el nivel cambia de verdad). Todo nace detrás de la
       moto o bajo ella: nunca tapa moto, zona de aterrizaje, HUD ni controles. */
    const FX_MAX = 180;
    const fxPool = [];
    for (let i = 0; i < FX_MAX; i++) fxPool.push({ x: 0, y: 0, vx: 0, vy: 0, color: '#fff', r: 3, life: 0, maxLife: 1, grav: 420, kind: 'spark' });
    let fxQuality = 1, fxCalm = false;
    const fxScale = () => (fxCalm ? 0.35 : 1) * (fxQuality >= 0.85 ? 1 : fxQuality >= 0.65 ? 0.65 : 0.4);
    function setFxQuality(q, calm) {
      const nq = Math.max(0.4, Math.min(1, +q || 1)), nc = !!calm;
      if (nq === fxQuality && nc === fxCalm) return false;   // sin cambio: no reconfigura
      fxQuality = nq; fxCalm = nc; return true;
    }
    let freeFx = fxPool.slice();
    function clearFx() { S.fx.length = 0; freeFx = fxPool.slice(); }
    function addFx(x, y, vx, vy, color, r, life, grav = 420, kind = 'spark') {
      let f;
      if (S.fx.length >= FX_MAX || !freeFx.length) { f = S.fx.shift(); }   // recicla la más vieja, nunca crece
      else f = freeFx.pop();
      f.x = x; f.y = y; f.vx = vx; f.vy = vy; f.color = color; f.r = r;
      f.life = life; f.maxLife = life; f.grav = grav; f.kind = kind;
      S.fx.push(f);
    }
    const fxCount = (n) => Math.max(1, Math.round(n * fxScale()));
    function fxPoolInfo() { return { active: S.fx.length, cap: FX_MAX, pooled: fxPool.length, scale: +fxScale().toFixed(2), quality: fxQuality, calm: fxCalm }; }
    function dirtSpray(x, y, n, speed = 1) {
      n = fxCount(n);
      for (let i = 0; i < n; i++) {
        const s = ((i * 73 + Math.round(S.t * 100)) % 100) / 100;
        addFx(x - 18 + (s - 0.5) * 18, y + 4, -(70 + s * 190) * speed, (60 + ((i * 41) % 100) * 1.9) * speed,
          i % 3 === 0 ? '#d89b5c' : i % 3 === 1 ? '#9d5b2d' : '#c97e42', 3 + (i % 4) * 1.4, 0.35 + s * 0.3, 520, 'dust');
      }
    }
    function dustCloud(x, y, n = 8, speed = 1) {
      n = fxCount(n);
      for (let i = 0; i < n; i++) {
        const s = ((i * 47 + Math.round(S.t * 80)) % 100) / 100;
        addFx(x - 20 + (s - 0.5) * 28, y + 2 + s * 8,
          -(25 + s * 90) * speed, (18 + (i % 4) * 16) * speed,
          i % 2 ? '#b97843' : '#e0ad70', 5 + (i % 3) * 2.2, 0.48 + s * 0.22, 180, 'cloud');
      }
    }
    function sparkBurst(x, y, n, color) {
      n = fxCount(n);
      for (let i = 0; i < n; i++) {
        const a = (i / Math.max(1, n)) * TAU;
        const sp = 90 + (i % 3) * 65;
        addFx(x, y, Math.cos(a) * sp, Math.sin(a) * sp + 40, color || '#ffe066', 2.6 + (i % 2), 0.32 + (i % 3) * 0.1, 240);
      }
    }
    /* V87 · Humo de escape (detrás y bajo, crece y se disipa), salpicadura grande de lodo/tierra
       de la zanja, chispas de raspado y estelas de nitro pegadas a la moto sin cubrir la pista. */
    function exhaustSmoke(x, y, n, strong) {
      n = fxCount(n);
      for (let i = 0; i < n; i++) {
        const sd = ((i * 61 + Math.round(S.t * 90)) % 100) / 100;
        addFx(x - 30 - sd * 8, y + 16 + sd * 6, -70 - sd * 90, 26 + sd * 34,
          strong ? '#8d9299' : '#b9bec4', strong ? 5.5 : 4.2, 0.55 + sd * 0.35, -60, 'smoke');
      }
    }
    function mudSplash(x, y, n, speed = 1) {
      n = fxCount(n);
      for (let i = 0; i < n; i++) {
        const sd = ((i * 83 + Math.round(S.t * 70)) % 100) / 100, dir = i % 2 ? 1 : -1;
        addFx(x + (sd - 0.5) * 46, y + 3, dir * (40 + sd * 210) * speed, (150 + ((i * 53) % 100) * 2.6) * speed,
          i % 3 === 0 ? '#3d2716' : i % 3 === 1 ? '#5c3c24' : '#7a4a28', 4 + (i % 4) * 1.7, 0.5 + sd * 0.4, 640, 'mud');
      }
    }
    function scrapeSparks(x, y, n) {
      n = fxCount(n);
      for (let i = 0; i < n; i++) {
        const sd = ((i * 37 + Math.round(S.t * 120)) % 100) / 100;
        addFx(x + (sd - 0.5) * 30, y + 4, (sd - 0.5) * 260, 60 + sd * 130, '#ffb14e', 2.2, 0.3 + sd * 0.2, 520, 'scrape');
      }
    }
    function nitroStreak(x, y) {
      if (fxCalm) return;   // calma: sin estelas de velocidad
      addFx(x - 34, y + 12 + ((Math.round(S.t * 60) % 3) - 1) * 7, -420, 0, '#ffd9a0', 2.4, 0.18, 0, 'streak');
    }
    function pushCallout(text, color = '#ffe588', big = false) {
      // V65: el mismo aviso repetido renueva el que ya se ve en vez de apilar copias (la pila se cortaba arriba).
      const dup = S.callouts.find((c) => c.text === text);
      if (dup) { dup.t = 0; dup.dur = big ? 1.55 : 1.1; dup.big = dup.big || big; dup.color = color; return; }
      /* V83 · Máximo 3 avisos visibles (antes 5: la pila tapaba la moto). Un aviso grande
         desplaza al más viejo no grande; uno chico no desplaza a tres grandes. */
      if (S.callouts.length >= 3) {
        const idx = S.callouts.findIndex((c) => !c.big);
        if (idx >= 0) S.callouts.splice(idx, 1);
        else if (big) S.callouts.shift();
        else return;
      }
      S.callouts.push({ text, color, big, t: 0, dur: big ? 1.55 : 1.1 });
    }

    function makePlayer(x) {
      const gy = S.track.groundY(x);
      return {
        x, y: gy, vx: 120, vy: 0,
        angle: S.track.slopeAngle(x), angVel: 0,
        grounded: true,
        coyoteT: 0, jumpBufT: 0,
        nitro: 55, boostT: 0, boostPadCD: 0,
        wheelSpin: 0, susp: 0, suspX: 0, suspV: 0, hopT: 0,
        wheelieT: 0, wheelieTick: 0,
        airT: 0, maxAirH: 0, flipAcc: 0, airBackflips: 0, airFrontflips: 0,
        airTricks: [], airPts: 0, airMult: 1,
        trick: null, trickT: 0, trickDur: 0, trickCD: 0,
        crashT: 0, invT: 0, mudSlow: false,
        lives: D().lives + (upg.extraLives || 0),
        maxLives: D().lives + (upg.extraLives || 0),
        lastLand: null, lastLandT: 0, dustT: 0, throttleT: 0, draftT: 0, draftHold: 0,
        throttle: 0, skidding: false, slopeNow: 0, smokeT: 0, skidSfxT: 0,
        respawnGraceT: 0, respawnFadeT: 0   // V88: gas de rearranque y fundido de entrada tras la zanja
      };
    }

    const RIVAL_SPECS = [
      { id: 'dueno_perro', name: 'EL DUEÑO DEL PERRO #77', num: '77', sprite: 'duenoPerro', jersey: '#c9232c', bike: '#d92d33', helmet: '#ed3b3b', pace: 0.94, offset: 210 },
      { id: 'maestro_enojon', name: 'EL MAESTRO ENOJÓN #14', num: '14', sprite: 'maestro', jersey: '#f1eee9', bike: '#d83a32', helmet: '#ed4038', pace: 0.89, offset: 370 },
      { id: 'senora_cuchara', name: 'LA SEÑORA DE LA CUCHARA #99', num: '99', sprite: 'senoraCuchara', jersey: '#f1a1c1', bike: '#ed68a5', helmet: '#f27ab2', pace: 0.84, offset: 530 }
    ];

    function makeRivals(track, trackIdx) {
      const baseV = (520 + trackIdx * 42) * D().speedMul;
      return RIVAL_SPECS.map((sp) => {
        const x = 160 + sp.offset;
        return {
          id: sp.id, name: sp.name, num: sp.num, sprite: sp.sprite, jersey: sp.jersey, bike: sp.bike, helmet: sp.helmet,
          x, y: track.groundY(x), vx: baseV * sp.pace, vy: 0, angle: track.slopeAngle(x),
          baseV: baseV * sp.pace, wheelSpin: 0, air: false, flipA: 0,
          passed: false, finished: false, dustT: 0
        };
      });
    }

    function newRun(runOpts = {}) {
      S.trackIndex = clamp(runOpts.track | 0, 0, TRACKS.length - 1);
      S.track = buildTrack(S.trackIndex);
      S.state = 'playing';
      S.t = 0; S.timeScale = 1; S.slowT = 0; S.shakeT = 0; S.flashT = 0;
      S.events.length = 0; clearFx(); S.callouts.length = 0; S._gapWarned.length = 0; S.ditch = null;
      S.respawnX = 160;
      S.P = makePlayer(160);
      S.rivals = makeRivals(S.track, S.trackIndex);
      S.cam.x = 0; S.cam.y = S.P.y;
      S.stats = {
        track: S.trackIndex, trackId: S.track.id, score: 0, gems: 0,
        tricks: 0, flips: 0, perfects: 0, bestCombo: 0, crashes: 0,
        wheelieTime: 0, airTime: 0, maxHeight: 0, t: 0,
        place: 4, overtakes: 0, gatesHit: 0, propsSmashed: 0, podiumBonus: 0,
        difficulty: S.difficulty, practice: S.practice, missionProgress: 0,
        missionComplete: false, missionBonus: 0
      };
      emit('chapter', { index: S.trackIndex, total: TRACKS.length, track: S.track });
      emit('sfx', { name: 'crossStart' });
      emit('message', { text: '¡A RAMPEAR! ⚡ REBASA A LOS 3 RIVALES, CRUZA LOS AROS Y GANA EL PODIO', priority: 2 });
    }

    function retry() {
      if (!S.track) { newRun({ track: S.trackIndex }); return; }
      const cp = S.respawnX || 160;
      S.state = 'playing';
      S.slowT = 0; S.timeScale = 1; S.shakeT = 0; S.flashT = 0;
      clearFx(); S.callouts.length = 0; S._gapWarned.length = 0; S.ditch = null;   // V88: reiniciar en plena secuencia la cancela limpio
      S.P = makePlayer(cp);
      for (const r of S.rivals) {
        if (r.x < cp + 120) { r.x = cp + 180; r.y = S.track.groundY(r.x); r.passed = false; }
      }
      if (S.view) snapCam(); else { S.cam.x = Math.max(0, cp - 240); S.cam.y = S.P.y; }
      emit('sfx', { name: 'crossStart' });
      emit('message', { text: 'DE VUELTA A LA TERRACERÍA · ¡A FONDO!', priority: 2 });
    }

    /* V83 · Cámara anclada por vista: la moto va al ~34 % (vertical) / ~36 % (horizontal)
       del ancho, con anticipación acotada por velocidad (a fondo se retrasa ≤6 % del ancho
       para ver más pista por delante). setView re-ancla al instante al girar el teléfono
       SIN tocar P/stats/state: la partida sigue donde iba. */
    function anchorFrac() {
      const v = S.view || viewFor(390, 844);
      const vx = S.P ? clamp(S.P.vx, 0, TUNE.vBoost) : 0;
      return v.anchor - (vx / TUNE.vBoost) * 0.06;
    }
    function camTargetY() {
      const P = S.P, TR = S.track;
      const gy = TR.gapAt(P.x) ? 0 : TR.groundY(P.x);
      return P.grounded ? (P.y + 10) : (gy + Math.min(240, Math.max(0, P.y - gy) * 0.62) + 8);
    }
    function camTargetX() {
      const v = S.view || viewFor(390, 844);
      const P = S.P;
      const alt = Math.max(0, P.y - Math.max(0, S.track.groundY(P.x)));
      const viewW = v.W / airK(v.k, alt);   // con el zoom de vuelo, el ancla se mantiene en pantalla
      return Math.max(-220, P.x - anchorFrac() * viewW);
    }
    function snapCam() { if (S.P && S.track) { S.cam.x = camTargetX(); S.cam.y = camTargetY(); } }
    function setView(w, h) {
      const v = viewFor(w, h);
      const changed = !S.view || S.view.W !== v.W || S.view.H !== v.H;
      S.view = v;
      if (changed) snapCam();   // giro/resize: re-ancla ya, sin reiniciar nada
      return v;
    }
    function nextAhead() { return (S.track && S.P) ? S.track.nextAhead(S.P.x) : null; }

    /* V83 · Pronóstico balístico de aterrizaje (misma gravedad y arrastre aproximado que la
       simulación): dónde va a tocar tierra, con qué pendiente y qué calidad según el ángulo
       proyectado. Solo lectura para dibujar trayectoria y anillo; no cambia la física. */
    function landingForecast() {
      const P = S.P, TR = S.track;
      if (!P || !TR || P.grounded || P.crashT > 0 || S.state !== 'playing') return null;
      let x = P.x, y = P.y, vx = P.vx, vy = P.vy;
      const dt = 1 / 60, points = [];
      for (let i = 0; i < 180; i++) {
        vx *= Math.pow(1 - TUNE.airDragX * 0.75, dt);
        vy -= TUNE.gravity * dt;
        x += vx * dt; y += vy * dt;
        if (i % 4 === 3) points.push({ x: Math.round(x), y: Math.round(y) });
        const g = TR.gapAt(x);
        if (g && y < -45) return { x: Math.round(x), y: Math.round(y), slope: 0, quality: 'gap', t: (i + 1) * dt, points };
        if (!g) {
          const gy = TR.groundY(x);
          if (y <= gy) {
            const t = (i + 1) * dt;
            const diff = Math.abs(wrapAngle(P.angle + P.angVel * t - TR.slopeAngle(x)));
            const tol = D().angleTol;
            const quality = diff <= TUNE.perfectRad + tol ? 'perfect'
              : diff <= TUNE.cleanRad + tol ? 'clean'
              : diff <= TUNE.roughRad + tol ? 'rough' : 'crash';
            return { x: Math.round(x), y: Math.round(gy), slope: TR.slopeAt(x), quality, t, points };
          }
        }
      }
      return null;
    }

    function addAirTrick(id, label, pts, isFlip) {
      const P = S.P;
      const already = P.airTricks.includes(id);
      // V69 anti-spam: desde el 5.º truco del mismo vuelo, rendimiento decreciente ×0,65^n (suelo 0,25).
      const nPrev = P.airTricks.length;
      const decay = nPrev >= 4 ? Math.max(0.25, Math.pow(0.65, nPrev - 3)) : 1;
      const val = Math.round(pts * (already ? 0.65 : 1) * decay);
      P.airTricks.push(id);
      P.airPts += val;
      const uniqueCount = new Set(P.airTricks).size;
      P.airMult = Math.min(4,   // V69 tope 5→4
         1 + Math.max(0, uniqueCount - 1) + Math.floor((P.airBackflips + P.airFrontflips) / 2));
      pushCallout((isFlip ? '★ ' : '✦ ') + label + ' +' + val, isFlip ? '#ffd84d' : '#8ef7ff', isFlip);
      emit('sfx', { name: isFlip ? 'flip' : 'trick' });
      emit('trick', { id, label, pts: val, isFlip, mult: P.airMult });
    }

    function triggerCrash(reason) {
      const P = S.P;
      if (P.crashT > 0 || S.state !== 'playing') return;
      /* V88 · Toda caída dentro de una zanja (limpia, rodando lento, de cabeza contra el
         borde) entra a la reaparición automática; rozar el borde o saltarla no llega aquí. */
      const gapIdx = S.track.gaps.findIndex((g) => P.x >= g.x1 && P.x <= g.x2);
      const inDitch = reason === 'gap' || (gapIdx >= 0 && P.y < 10);
      if (inDitch && gapIdx >= 0) {
        const g = S.track.gaps[gapIdx];
        S.ditch = { index: gapIdx, x1: g.x1, x2: g.x2, respawnX: g.respawnX, runup: g.runup, t: 0, dur: TUNE.ditchT };
        reason = 'gap';
      } else S.ditch = null;
      P.crashT = S.ditch ? TUNE.ditchT : TUNE.crashRespawn;
      P.respawnGraceT = 0; P.respawnFadeT = 0;
      P.vx *= 0.25; P.vy = 0; P.angVel = 0;
      P.airPts = 0; P.airTricks.length = 0; P.airMult = 1;
      P.airBackflips = 0; P.airFrontflips = 0; P.flipAcc = 0;
      P.trick = null; P.trickT = 0;
      P.lives = Math.max(0, P.lives - 1);
      S.stats.crashes++;
      S.shakeT = Math.max(S.shakeT, 0.35);
      S.flashT = 0.22;
      S.slowT = 0.28;
      if (reason === 'gap') {
        // V87 · Caída a la zanja: salpicadura grande de lodo/tierra + raspado; el sonido es
        // golpe sordo + salpicadura + motor que se ahoga (crossDitch) y el continuo se apaga.
        mudSplash(P.x, Math.max(0, P.y), 30, 1.25);
        dirtSpray(P.x, Math.max(0, P.y), 16, 1.3);
        scrapeSparks(P.x, Math.max(0, P.y), 10);
        dustCloud(P.x, Math.max(0, P.y), 10, 1.15);
      } else dirtSpray(P.x, Math.max(0, P.y), 18, 1.35);
      pushCallout(reason === 'gap' ? '¡CAÍSTE A LA ZANJA!' : '¡CAÍDA EN TIERRA!', '#ff7d6b', true);
      emit('crash', { reason, lives: P.lives, ditch: !!S.ditch, gapIndex: S.ditch ? S.ditch.index : -1, respawnX: S.ditch ? S.ditch.respawnX : null });
      emit('sfx', { name: reason === 'gap' ? 'crossDitch' : 'crashDirt' });
    }

    function recoverFromCrash() {
      const P = S.P;
      const ditch = S.ditch; S.ditch = null;   // V88: la secuencia termina aquí, sin estados pegados
      if (P.lives <= 0) {
        // V69 game over con coste: reinicia la pista con 2 cascos y la puntuación ×0,7 (antes fin seco).
        S.stats.score = Math.round(S.stats.score * 0.7);
        S.respawnX = 160;
        const fresh = makePlayer(160);
        fresh.lives = 2; fresh.maxLives = P.maxLives;
        S.P = fresh;
        S.cam.x = 0; S.cam.y = fresh.y;
        exhaustSmoke(fresh.x, fresh.y, 6, true);
        emit('sfx', { name: 'crossRecover' });
        emit('recover', { lives: 2 });
        emit('trackRestart', { score: S.stats.score, lives: 2 });
        emit('message', { text: '¡SIN CASCOS! PISTA REINICIADA · 2 CASCOS · PUNTOS ×0,7', priority: 4 });
        return;
      }
      /* V88 · Zanja: reaparece automáticamente en el punto seguro de ESA zanja, antes del
         obstáculo y con carrerilla para reintentar; no se regala avance ni se duplican
         cristales/checkpoints ya cobrados (quedan como estaban). Otra caída: como antes. */
      let rx = ditch ? ditch.respawnX : Math.max(S.respawnX, P.x - 320);
      if (!ditch && (S.track.gapAt(rx) || S.track.gapAt(rx + 90) || S.track.gapAt(rx - 90))) rx = S.respawnX;
      P.x = rx;
      P.y = S.track.groundY(rx);
      P.vx = ditch ? TUNE.ditchVx : 180; P.vy = 0;
      P.angle = S.track.slopeAngle(rx); P.angVel = 0;
      P.grounded = true; P.crashT = 0; P.invT = 1.1;
      P.airT = 0; P.flipAcc = 0; P.trick = null; P.trickT = 0;
      P.suspX = 0; P.suspV = 0; P.hopT = 0;   // V63.2: la horquilla reaparece en reposo
      P.nitro = Math.max(P.nitro, 35);
      if (ditch) {
        P.boostPadCD = Math.max(P.boostPadCD, 0.9);   // la banda turbo cercana no dispara al aparecer
        P.respawnGraceT = TUNE.ditchGrace;
        P.respawnFadeT = 0.28;
        dustCloud(P.x, P.y, 12, 1.1);                  // nube de polvo de la reaparición
      }
      exhaustSmoke(P.x, P.y, 6, true);                 // motor rearrancando con humo (V87)
      snapCam();                                       // V88: cámara ya encuadrada en ella, sin paneo desde la zanja
      emit('sfx', { name: 'crossRecover' });
      emit('recover', { lives: P.lives, ditch: !!ditch });
      if (ditch) {
        // Aviso corto en la zona segura de callouts (V83): no tapa HUD, controles ni la acción.
        pushCallout('¡DE VUELTA A LA PISTA!', '#a9ff8e', true);
        emit('ditchRespawn', { index: ditch.index, respawnX: rx, runup: ditch.runup, lives: P.lives });
      } else {
        emit('message', { text: '¡ARRIBA! CASCO ' + P.lives + '/' + P.maxLives + ' · EQUILIBRA AL ATERRIZAR', priority: 2 });
      }
    }

    function calcRank(st) {
      const par = S.track.parScore * D().scoreMul;
      if (st.score >= par * 1.15 && st.crashes === 0) return 'S';
      if (st.score >= par * 0.85 && st.crashes <= 1) return 'A';
      if (st.score >= par * 0.5) return 'B';
      return 'C';
    }

    function calcStars(st) {
      const par = S.track.parScore * D().scoreMul;
      let stars = 1;
      if (st.score >= par * 0.72 || st.tricks >= 5) stars = 2;
      if (st.score >= par && st.crashes <= 1) stars = 3;
      return stars;
    }

    function currentPlace() {
      if (!S.P || !S.rivals) return 1;
      let ahead = 0;
      for (const r of S.rivals) if (r.finished || r.x > S.P.x) ahead++;
      return 1 + ahead;
    }

    function updateMission() {
      const mission = S.track && S.track.mission;
      if (!mission || !S.stats) return;
      const progress = Math.min(mission.target, S.stats[mission.metric] | 0);
      S.stats.missionProgress = progress;
      if (!S.stats.missionComplete && progress >= mission.target) {
        S.stats.missionComplete = true;
        S.stats.missionBonus = mission.bonus | 0;
        S.stats.score += mission.bonus | 0;
        pushCallout('¡DESAFÍO COMPLETADO! +' + mission.bonus, '#a9ff8e', true);
        emit('mission', { id: mission.id, label: mission.label, bonus: mission.bonus, target: mission.target });
        emit('sfx', { name: 'power' });
      }
    }

    function summary() {
      updateMission();
      if (S.stats && S.state !== 'won') S.stats.place = currentPlace();
      const st = Object.assign({}, S.stats);
      st.rank = calcRank(st);
      st.stars = calcStars(st);
      st.trackTitle = S.track ? S.track.title : '';
      st.mission = S.track ? S.track.mission : null;
      return st;
    }

    function finishTrack() {
      if (S.state !== 'playing') return;
      S.state = 'won';
      S.slowT = 0.7;
      const P = S.P;
      const place = currentPlace();
      S.stats.place = place;
      // Si cruzó la meta volando con trucos, ¡también se acreditan!
      if (!P.grounded && P.airPts > 0) {
        const gain = Math.round(P.airPts * P.airMult * 1.25);
        S.stats.score += gain;
        S.stats.tricks += P.airTricks.length;
        S.stats.flips += P.airBackflips + P.airFrontflips;
        S.stats.bestCombo = Math.max(S.stats.bestCombo, gain);
      }
      // Bono por cascos intactos, velocidad (V69: ×18, tope 350) y podio frente a los 3 rivales.
      const timeBonus = Math.min(350, Math.max(0, Math.round((S.track.parTime - S.stats.t) * 18)));   // V69 bono ×18 tope 350
      const cleanBonus = S.stats.crashes === 0 ? 500 : 0;
      const podiumBonus = place === 1 ? 450 : place === 2 ? 220 : place === 3 ? 100 : 0;
      S.stats.podiumBonus = podiumBonus;
      S.stats.score += timeBonus + cleanBonus + podiumBonus;
      sparkBurst(P.x, P.y + 40, 26, '#ffe066');
      sparkBurst(P.x + 28, P.y + 62, 16, '#7dffb3');
      sparkBurst(P.x - 24, P.y + 56, 16, '#8ef5ff');
      emit('sfx', { name: 'crossFinish' });
      const sum = summary();
      emit('victory', { stats: sum, stars: sum.stars, rank: sum.rank, track: S.trackIndex, nextTrack: S.trackIndex + 1 < TRACKS.length ? S.trackIndex + 1 : null });
    }

    /* V63.2 · Horquilla: integra la compresión con un resorte amortiguado (Euler semiimplícito, estable a 60 Hz).
       En el aire la suspensión se extiende a su posición libre; con tope en ambos extremos. */
    function stepSuspension(P, dt) {
      const k = TUNE.suspK, c = TUNE.suspC;
      const target = P.grounded || P.hopT > 0 ? 0 : -2;   // en el aire cuelga un poco extendida (no en el brinquito del rebote)
      P.suspV += (-k * (P.suspX - target) - c * P.suspV) * dt;
      P.suspX += P.suspV * dt;
      if (P.suspX > TUNE.suspTravel) { P.suspX = TUNE.suspTravel; if (P.suspV > 0) P.suspV = 0; }
      if (P.suspX < -TUNE.suspTop) { P.suspX = -TUNE.suspTop; if (P.suspV < 0) P.suspV = 0; }
      if (Math.abs(P.suspX) < 0.02 && Math.abs(P.suspV) < 0.05) { P.suspX = 0; P.suspV = 0; }
    }
    /** V63.2: inclinación analógica (−1…1) a partir de la entrada: palanca con curva, o botones a fondo. */
    function leanInput(inp) {
      const a = inp.leanAxis;
      if (typeof a === 'number' && a === a && a !== 0) return Math.sign(a) * Math.pow(Math.min(1, Math.abs(a)), TUNE.leanCurve);
      return inp.left ? -1 : inp.right ? 1 : 0;
    }

    function step(dtReal, inp) {
      if (S.state !== 'playing') return;
      inp = inp || {};
      if (NS.Accessibility && NS.Accessibility.calm()) { S.slowT=0; S.shakeT=0; S.flashT=0; S.timeScale=1; }
      if (S.slowT > 0) { S.slowT -= dtReal; S.timeScale += (TUNE.slowmo - S.timeScale) * Math.min(1, dtReal * 10); }
      else S.timeScale += (1 - S.timeScale) * Math.min(1, dtReal * 6);
      const dt = dtReal * S.timeScale;
      S.t += dt; S.stats.t += dtReal;
      if (S.shakeT > 0) S.shakeT = Math.max(0, S.shakeT - dtReal);
      if (S.flashT > 0) S.flashT = Math.max(0, S.flashT - dtReal);

      // Actualiza partículas y carteles flotantes sin reasignar arreglos.
      let fxW = 0;
      for (let i = 0; i < S.fx.length; i++) {
        const f = S.fx[i];
        f.life -= dt;
        if (f.life <= 0) { freeFx.push(f); continue; }   // compactación sin splice + devolución al pool (V83)
        f.vy -= f.grav * dt;
        f.x += f.vx * dt; f.y += f.vy * dt;
        S.fx[fxW++] = f;
      }
      S.fx.length = fxW;
      let cw = 0;
      for (let i = 0; i < S.callouts.length; i++) {
        const c = S.callouts[i];
        c.t += dtReal;
        if (c.t < c.dur) S.callouts[cw++] = c;
      }
      S.callouts.length = cw;

      const P = S.P, TR = S.track, d = D();
      if (P.invT > 0) P.invT = Math.max(0, P.invT - dt);
      if (P.lastLandT > 0) P.lastLandT = Math.max(0, P.lastLandT - dtReal);
      if (P.boostPadCD > 0) P.boostPadCD = Math.max(0, P.boostPadCD - dt);
      P.dustT = Math.max(0, P.dustT - dtReal);
      if (P.respawnFadeT > 0) P.respawnFadeT = Math.max(0, P.respawnFadeT - dtReal);   // V88
      P.throttleT = Math.max(0, P.throttleT - dtReal);
      P.susp = Math.max(0, P.susp - dt * 4.5);
      stepSuspension(P, dt);
      if (P.hopT > 0) P.hopT = Math.max(0, P.hopT - dt);

      if (P.crashT > 0) {
        P.throttle = 0; P.skidding = false;
        if (S.ditch) S.ditch.t += dtReal;   // V88: reloj de la secuencia (pausar congela el step: sin saltos)
        // V87: en la zanja sigue salpicando lodo y raspando mientras el motor se apaga.
        if (Math.floor(S.t * 18) % 3 === 0) { mudSplash(P.x, Math.max(0, P.y), 2, 0.55); scrapeSparks(P.x, Math.max(0, P.y), 2); }
        // V88: tramo final, nube de polvo que la envuelve antes de reaparecer en la pista.
        if (S.ditch && P.crashT <= TUNE.ditchFadeT && Math.floor(S.t * 24) % 2 === 0) dustCloud(P.x, Math.max(0, P.y), 5, 1.2);
        P.crashT -= dtReal;
        if (P.crashT <= 0) recoverFromCrash();
        return;
      }

      // Nitro activado por el jugador.
      if (inp.dashPressed && P.vx > 40 && P.nitro >= TUNE.boostCost && P.boostT <= 0) {   // V62.1: el nitro no empuja en reversa
        P.nitro = Math.max(0, P.nitro - TUNE.boostCost);
        P.boostT = TUNE.boostTime + (upg.dashBonus || 0) * 0.25;
        P.vx = Math.max(P.vx + 130, TUNE.vCruise + 180);
        S.shakeT = Math.max(S.shakeT, 0.14);
        emit('sfx', { name: 'nitro' });
        emit('boost', {});
      }
      if (P.boostT > 0) {
        P.boostT = Math.max(0, P.boostT - dt);
        addFx(P.x - 36, P.y + 18, -P.vx * 0.35 - 90, 20, '#ff8e3c', 5.5, 0.22, -40);
        nitroStreak(P.x, P.y);
        if (P.grounded && Math.floor(S.t * 30) % 2 === 0) dirtSpray(P.x - 10, P.y, 3, 1.5);
      }

      if (inp.jumpPressed) P.jumpBufT = TUNE.jumpBuffer;
      else P.jumpBufT = Math.max(0, P.jumpBufT - dt);

      const maxV = (P.boostT > 0 ? TUNE.vBoost : TUNE.vMax) * d.speedMul;
      const inMud = P.grounded && TR.mud.some((m) => P.x >= m.x1 && P.x <= m.x2);
      P.mudSlow = inMud;

      if (P.grounded) {
        P.coyoteT = TUNE.coyote;
        const slopeNow = TR.slopeAt(P.x);
        const gAngle = TR.slopeAngle(P.x);
        // V62.1 · Manejo con botones propios: ACELERAR (gasHeld), REVERSA/FRENO (reverseHeld),
        // ATRÁS (←) y ADELANTE (→). La reversa frena primero y luego retrocede despacio.
        const rev = !!inp.reverseHeld;
        /* V88 · Gas de rearranque tras reaparecer: si no acelera al instante, el motor la
           saca rodando con carrerilla; frenar/reversa lo cancela y el control es suyo ya. */
        if (P.respawnGraceT > 0) { if (rev) P.respawnGraceT = 0; else P.respawnGraceT = Math.max(0, P.respawnGraceT - dt); }
        const graceGas = P.respawnGraceT > 0 && !rev;
        const gas = !!(inp.gasHeld || (inp.right && !rev) || P.boostT > 0 || graceGas);
        const leanBack = !!inp.left && !rev;
        const leanFwd = !!(inp.right && inp.gasHeld && !rev);
        // V87 · Estado real para el motor procedural: gas, pendiente y derrape.
        P.slopeNow = slopeNow;
        P.throttle = P.boostT > 0 || graceGas ? 1 : gas ? (inp.gasAmt > 0 && inp.gasAmt < 1 ? Math.max(0.35, inp.gasAmt) : 1) : 0;
        const skidding = rev && P.vx > 200;
        if (skidding && !P.skidding && P.skidSfxT <= 0) { emit('sfx', { name: 'crossSkid' }); P.skidSfxT = 0.9; }
        P.skidding = skidding;
        P.skidSfxT = Math.max(0, P.skidSfxT - dtReal);
        P.smokeT = Math.max(0, P.smokeT - dtReal);
        if (P.throttle > 0.65 && P.smokeT <= 0) { exhaustSmoke(P.x, P.y, P.boostT > 0 ? 3 : 2, P.throttle > 0.9); P.smokeT = 0.14; }

        // Aceleración / freno / reversa en terracería.
        const effMax = inMud ? maxV * 0.72 : maxV;
        const revMax = TUNE.vRev * d.speedMul;
        if (rev) {
          if (P.vx > 20) P.vx = Math.max(0, P.vx - TUNE.brake * 1.35 * dt);
          else P.vx = Math.max(-revMax, P.vx - TUNE.revAccel * (inMud ? 0.7 : 1) * dt);
        } else if (gas) {
          // V63.2: gatillo analógico (gasAmt 0…1); botones y teclado van a fondo. Nunca menos del 35 % si se acelera.
          const throttle = !graceGas && inp.gasAmt > 0 && inp.gasAmt < 1 && P.boostT <= 0 ? Math.max(0.35, inp.gasAmt) : 1;
          const thrust = (P.boostT > 0 ? TUNE.accel * 1.65 : TUNE.accel) * throttle * (inMud ? 0.65 : 1) * (leanFwd ? 1.08 : 1);
          P.vx += thrust * dt;
          // En rampas grandes, si traes nitro lleno y aceleras, se activa solo para volar sin botones extra.
          if (slopeNow > 0.32 && P.vx > 340 && P.nitro >= 85 && P.boostT <= 0) {   // V69 nitro automático solo casi lleno y rampa fuerte
            P.nitro = Math.max(0, P.nitro - TUNE.boostCost);
            P.boostT = TUNE.boostTime * 0.85;
            emit('sfx', { name: 'nitro' });
            emit('boost', {});
          }
        } else if (leanBack) {
          // Sin acelerar, ATRÁS frena suavemente para acomodarse antes de una loma.
          P.vx = Math.max(0, P.vx - TUNE.brake * 0.65 * dt);
        } else {
          P.vx *= Math.pow(TUNE.groundDrag, dt);
        }
        // Gravedad de pendiente (subir frena poco para nunca atorarse en lomas, bajar embala la moto).
        // En reversa la pendiente empuja hacia la moto, no a favor: se invierte el signo.
        const slopeDir = P.vx < 0 ? -1 : 1;
        P.vx -= clamp(slopeNow, -0.85, 0.85) * TUNE.slopeGravity * dt * slopeDir;
        P.vx = clamp(P.vx, -revMax, effMax);

        // Caballito (wheelie) al inclinar ATRÁS con velocidad (y sin perder empuje si también aceleras).
        const wantWheelie = leanBack && P.vx >= TUNE.wheelieMinV && !inMud;
        if (wantWheelie) {
          const target = gAngle - 0.48;
          P.angle += (target - P.angle) * Math.min(1, dt * 10);
          P.wheelieT += dt;
          P.wheelieTick += dt;
          S.stats.wheelieTime += dt;
          if (P.wheelieTick >= 0.45) {
            P.wheelieTick = 0;
            S.stats.score += 45;
            P.nitro = Math.min(TUNE.nitroMax, P.nitro + 5 * d.nitroGain);
            pushCallout('CABALLITO +45', '#a9ff8e', false);
            emit('sfx', { name: 'wheelie' });
          }
        } else if (leanFwd) {
          const target = gAngle + 0.14;
          P.angle += wrapAngle(target - P.angle) * Math.min(1, dt * 12);
          P.wheelieT = 0; P.wheelieTick = 0;
        } else {
          P.angle += wrapAngle(gAngle - P.angle) * Math.min(1, dt * 15);
          P.wheelieT = 0; P.wheelieTick = 0;
        }
        P.angVel = 0;

        // Polvo de terracería en la llanta trasera.
        if (P.vx > 130 && Math.floor(S.t * 30) % 2 === 0) {
          addFx(P.x - 24, P.y + 4, -P.vx * 0.25 - 40, 45 + (P.vx / maxV) * 65,
            inMud ? '#5c3c24' : '#c68952', inMud ? 4.5 : 3.5, 0.34, 240, 'dust');
        }
        /* V83 · Derrape y lodo se leen en el polvo (sin tocar física): frenar/reversa a
           velocidad levanta tierra hacia adelante; el lodo salpica oscuro y pesado. */
        if (rev && P.vx > 130 && P.dustT <= 0) {
          dirtSpray(P.x + 22, P.y + 3, P.vx > 380 ? 8 : 5, Math.min(1.3, P.vx / 340));
          dustCloud(P.x + 14, P.y + 2, 4, 0.8);
          P.dustT = 0.18;
        } else if (inMud && P.vx > 150 && Math.floor(S.t * 24) % 2 === 0) {
          addFx(P.x - 20, P.y + 5, -P.vx * 0.32, 95 + (P.vx / maxV) * 80, '#4a2e18', 5.2, 0.42, 620, 'dust');
          addFx(P.x - 8, P.y + 8, -P.vx * 0.2, 130, '#5c3c24', 4.2, 0.38, 620, 'dust');
        }
        // V62.2 · Respuesta premium del acelerador: una ráfaga visible y un golpe
        // de llanta con enfriamiento para que el efecto no se dispare cada frame.
        if (gas && P.vx > 115 && P.dustT <= 0) {
          const burst = P.vx > 300 ? 7 : 4;
          dirtSpray(P.x - 8, P.y + 3, burst, Math.min(1.45, P.vx / 290));
          P.dustT = P.vx > 300 ? 0.16 : 0.25;
          if (P.throttleT <= 0) {
            emit('sfx', { name: 'crossThrottle' });
            P.throttleT = 0.42;
          }
        }

        // Bandas de impulso (boost pads) antes de montañas grandes.
        if (P.boostPadCD <= 0 && P.vx > 60) {   // V62.1: la banda de impulso no lanza la moto si va en reversa
          for (const bx of TR.boostPads) {
            if (Math.abs(P.x - bx) < 42) {
              P.boostPadCD = 0.7;
              P.vx = Math.max(P.vx + 190, TUNE.vMax * 1.12);
              P.boostT = Math.max(P.boostT, 0.65);
              P.nitro = Math.min(TUNE.nitroMax, P.nitro + 14);
              pushCallout('¡IMPULSO TURBO!', '#ffba52', false);
              emit('sfx', { name: 'nitro' });
              sparkBurst(P.x, P.y + 12, 10, '#ffcb57');
              break;
            }
          }
        }

        // Avance horizontal y despegue automático en crestas o por salto activo.
        const prevX = P.x;
        P.x += P.vx * dt;
        const nextGap = TR.gapAt(P.x);
        const nextGY = TR.groundY(P.x);
        const slopeNext = TR.slopeAt(P.x);
        const vyAlong = P.vx * slopeNow;

        // ¿Salto activo del jugador (teclado/pruebas) o despegue natural por rampa/cresta/zanja?
        const crestDrop = !nextGap && P.vx > 215 && (P.y + vyAlong * dt - 0.5 * TUNE.gravity * dt * dt > nextGY + 1.5);
        const rampLip = !nextGap && P.vx > 225 && slopeNow > 0.14 && slopeNext < slopeNow - 0.07;
        const enteredGap = !!nextGap;

        if (P.jumpBufT > 0) {   // V62.1: el salto ya no exige soltar el gas (botón RAMPA propio)
          P.jumpBufT = 0; P.coyoteT = 0; P.grounded = false;
          const onRamp = slopeNow > 0.1;
          P.vy = Math.max(vyAlong * TUNE.launchBoost, 0) + TUNE.jumpVy + (onRamp ? TUNE.rampJumpBonus : 0);
          P.y = Math.max(P.y, TR.groundY(prevX)) + 4;
          P.airT = 0; P.maxAirH = 0; P.flipAcc = 0; P.airBackflips = 0; P.airFrontflips = 0; P.hopT = 0;
          P.airTricks.length = 0; P.airPts = 0; P.airMult = 1; P.trick = null; P.trickT = 0;
          dirtSpray(P.x, P.y, 10, 1);
          dustCloud(P.x, P.y, 7, 1.05);
          if (onRamp) pushCallout('¡SUPER RAMPA!', '#ffe066', false);
          emit('launch', { x: P.x, y: P.y, vy: P.vy, boost: onRamp });
          emit('sfx', { name: 'crossTakeoff' });
        } else if (enteredGap || crestDrop || rampLip) {
          P.jumpBufT = 0;
          P.grounded = false;
          const mult = slopeNow > 0.14 ? TUNE.launchBoost : 1.08;
          const extra = gas && slopeNow > 0.14 ? 95 : (slopeNow > 0.16 ? 70 : 0);
          P.vy = Math.max(vyAlong * mult + extra, enteredGap ? Math.max(vyAlong, 110) : vyAlong);
          P.y = Math.max(P.y, TR.groundY(prevX)) + 2;
          P.airT = 0; P.maxAirH = 0; P.flipAcc = 0; P.airBackflips = 0; P.airFrontflips = 0; P.hopT = 0;
          P.airTricks.length = 0; P.airPts = 0; P.airMult = 1; P.trick = null; P.trickT = 0;
          if (P.vy > 175) {
            dirtSpray(P.x, P.y, 9, 0.95);
            dustCloud(P.x, P.y, 6, 0.9);
            emit('launch', { x: P.x, y: P.y, vy: P.vy, boost: extra > 0 });
            emit('sfx', { name: 'crossTakeoff' });
          }
        } else {
          P.y = nextGY;
          P.vy = vyAlong;
        }
      } else {
        // ---------- EN EL AIRE: inclinación ATRÁS / ADELANTE, flips y nivelado suave ----------
        P.coyoteT = Math.max(0, P.coyoteT - dt);
        if (P.jumpBufT > 0 && P.coyoteT > 0) {
          // Salto de cortesía justo al salir de la cresta de la montaña.
          P.jumpBufT = 0; P.coyoteT = 0;
          P.vy = Math.max(P.vy + 190, TUNE.jumpVy + 90);
          pushCallout('¡SUPER RAMPA!', '#ffe066', false);
          emit('sfx', { name: 'ramp' });
        }

        P.airT += dt;
        S.stats.airTime += dt;
        const clearance = P.y - Math.max(0, TR.groundY(P.x));
        if (clearance > P.maxAirH) P.maxAirH = clearance;
        if (clearance > S.stats.maxHeight) S.stats.maxHeight = Math.round(clearance);

        if (P.respawnGraceT > 0) P.respawnGraceT = Math.max(0, P.respawnGraceT - dt);   // V88
        P.throttle = P.boostT > 0 || P.respawnGraceT > 0 ? 1 : inp.gasHeld ? (inp.gasAmt > 0 && inp.gasAmt < 1 ? Math.max(0.35, inp.gasAmt) : 1) : 0;
        P.skidding = false; P.slopeNow = 0;
        P.smokeT = Math.max(0, P.smokeT - dtReal);
        if (P.throttle > 0.8 && P.smokeT <= 0) { exhaustSmoke(P.x, P.y, 2, true); P.smokeT = 0.16; }
        // Física de vuelo (mantener ACELERAR en el aire conserva mejor el impulso horizontal).
        P.vx *= Math.pow(1 - (inp.gasHeld ? TUNE.airDragX * 0.45 : TUNE.airDragX), dt);
        if (P.boostT > 0) P.vx = Math.min(maxV, P.vx + 220 * dt);
        P.vy -= TUNE.gravity * dt;
        P.x += P.vx * dt;
        P.y += P.vy * dt;

        // Control de inclinación en el aire (↶ ATRÁS = backflip, ↷ ADELANTE = frontflip).
        const lean = leanInput(inp);
        if (lean) P.angVel += TUNE.airTorque * lean * dt;   // V63.2: proporcional a cuánto se inclina la palanca
        else {
          P.angVel *= Math.pow(0.025, dt);
          // Auto-nivelado suave hacia la pendiente del terreno cuando sueltas ATRÁS/ADELANTE estando casi derecha.
          const gAng = TR.gapAt(P.x) ? 0 : TR.slopeAngle(P.x);
          const diff = wrapAngle(gAng - P.angle);
          if (Math.abs(diff) < 1.15 && Math.abs(P.angVel) < 2.2) {
            P.angle = wrapAngle(P.angle + diff * Math.min(1, dt * 3.2));
          }
        }
        P.angVel = clamp(P.angVel, -TUNE.maxAngVel, TUNE.maxAngVel);
        const dAng = P.angVel * dt;
        P.angle = wrapAngle(P.angle + dAng);
        P.flipAcc += dAng;

        // Detección de backflip / frontflip completos.
        if (P.flipAcc <= -TUNE.flipRad) {
          P.flipAcc += TAU;
          P.airBackflips++;
          const n = P.airBackflips;
          addAirTrick('backflip', n >= 2 ? 'DOBLE BACKFLIP' : 'BACKFLIP', n >= 2 ? 550 : 350, true);
          sparkBurst(P.x, P.y + 20, 12, '#ffd84d');
        } else if (P.flipAcc >= TUNE.flipRad) {
          P.flipAcc -= TAU;
          P.airFrontflips++;
          const n = P.airFrontflips;
          addAirTrick('frontflip', n >= 2 ? 'DOBLE FRONTFLIP' : 'FRONTFLIP', n >= 2 ? 600 : 400, true);
          sparkBurst(P.x, P.y + 20, 12, '#8ef7ff');
        }

        // Trucos con botones en el aire.
        if (P.trickT > 0) {
          P.trickT = Math.max(0, P.trickT - dt);
          if (P.trickT <= 0) P.trick = null;
        }
        if (P.trickCD > 0) P.trickCD = Math.max(0, P.trickCD - dt);
        if (P.trickT <= 0 && P.trickCD <= 0 && clearance >= TUNE.trickMinH) {   // V69 enfriamiento global 0,55 s
          let chosen = null;
          if (inp.kickPressed) chosen = TRICKS.superman;
          else if (inp.catsPressed) chosen = TRICKS.nohander;
          else if (inp.downPressed) chosen = TRICKS.whip;
          else if (inp.jumpPressed && P.airT > 0.18 && clearance >= 55) chosen = TRICKS.star;
          if (chosen) {
            P.trick = chosen.id; P.trickT = chosen.dur; P.trickDur = chosen.dur; P.trickCD = 0.55;
            addAirTrick(chosen.id, chosen.name, chosen.pts, false);
            sparkBurst(P.x, P.y + 24, 9, chosen.id === 'nohander' ? '#ffd97d' : '#96f2ff');
          }
        }

        // Comprobación de caída a una zanja o aterrizaje en la tierra.
        const g = TR.gapAt(P.x);
        if (g && P.y < -45) {
          triggerCrash('gap');
        } else if (!g) {
          const gy = TR.groundY(P.x);
          if (P.y <= gy) {
            P.y = gy;
            P.grounded = true;
            const gAngle = TR.slopeAngle(P.x);
            // V63.2 · Golpe contra el suelo: componente de la velocidad normal a la pendiente (positivo = choca contra ella)
            const sl = TR.slopeAt(P.x), nrm = Math.sqrt(1 + sl * sl);
            const impact = Math.max(0, (P.vx * sl - P.vy) / nrm);
            const wasHop = P.hopT > 0;
            P.hopT = 0;   // el rebote termina al volver a tocar tierra
            const diff = Math.abs(wrapAngle(P.angle - gAngle));
            const tol = d.angleTol;

            if (P.airT >= 0.34 && !wasHop) {
              if (diff <= TUNE.perfectRad + tol) {
                const triple = P.airTricks.length >= 3;
                const base = (P.airPts > 0 ? Math.round(P.airPts * P.airMult * 1.5) : 90) + (triple ? 120 : 0);
                S.stats.score += base;
                S.stats.perfects++;
                S.stats.tricks += P.airTricks.length;
                S.stats.flips += P.airBackflips + P.airFrontflips;
                S.stats.bestCombo = Math.max(S.stats.bestCombo, base);
                P.nitro = Math.min(TUNE.nitroMax, P.nitro + (18 + P.airTricks.length * 6) * d.nitroGain);
                P.vx = Math.min(maxV, P.vx + (triple ? 110 : 70));
                if (P.airTricks.length >= 2) P.boostT = Math.max(P.boostT, triple ? 1.05 : 0.55);
                P.susp = 1; P.lastLand = 'perfect'; P.lastLandT = 1.25;
                dirtSpray(P.x, P.y, clamp(Math.round(impact / 70), 8, 22), 1.1); dustCloud(P.x, P.y, clamp(Math.round(impact / 95), 6, 16), 1.25); // V83 polvo según impacto
                sparkBurst(P.x, P.y + 12, triple ? 20 : 14, '#ffe66d');
                pushCallout(triple ? '🔥 ¡SUPER COMBO TRIPLE! +' + base : P.airPts > 0 ? '¡ATERRIZAJE PERFECTO! +' + base : '¡SALTO PERFECTO! +' + base, triple ? '#ffcf56' : '#a9ff8e', true);
                emit('land', { quality: 'perfect', gain: base, tricks: P.airTricks.length });
                emit('sfx', { name: 'perfectLand' });
              } else if (diff <= TUNE.cleanRad + tol) {
                const triple = P.airTricks.length >= 3;
                const base = (P.airPts > 0 ? Math.round(P.airPts * P.airMult) : 45) + (triple ? 90 : 0);
                S.stats.score += base;
                S.stats.tricks += P.airTricks.length;
                S.stats.flips += P.airBackflips + P.airFrontflips;
                S.stats.bestCombo = Math.max(S.stats.bestCombo, base);
                P.nitro = Math.min(TUNE.nitroMax, P.nitro + (10 + P.airTricks.length * 4) * d.nitroGain);
                if (triple) { P.boostT = Math.max(P.boostT, 0.75); sparkBurst(P.x, P.y + 12, 12, '#ffe066'); }
                P.susp = 0.85; P.lastLand = 'clean'; P.lastLandT = 1.0;
                dirtSpray(P.x, P.y, clamp(Math.round(impact / 85), 6, 17), 0.9); dustCloud(P.x, P.y, clamp(Math.round(impact / 115), 5, 12), 0.95);
                if (P.airPts > 0) pushCallout(triple ? '🔥 ¡COMBO TRIPLE! +' + base : '¡LIMPIO! +' + base, triple ? '#ffd86b' : '#9ef5ff', triple);
                emit('land', { quality: 'clean', gain: base, tricks: P.airTricks.length });
                emit('sfx', { name: impact > 780 ? 'crossLandHard' : 'crossLandSoft' });
              } else if (diff <= TUNE.roughRad + tol) {
                const base = Math.round(P.airPts * 0.5);
                S.stats.score += base;
                S.stats.tricks += P.airTricks.length;
                S.stats.flips += P.airBackflips + P.airFrontflips;
                P.vx *= 0.78;
                P.susp = 1; P.lastLand = 'rough'; P.lastLandT = 1.0;
                S.shakeT = Math.max(S.shakeT, 0.16);
                dirtSpray(P.x, P.y, clamp(Math.round(impact / 75), 7, 20), 1.0); dustCloud(P.x, P.y, clamp(Math.round(impact / 100), 6, 14), 1.05);
                pushCallout(base > 0 ? 'ATERRIZAJE TORPE +' + base : '¡CASI TE CAES!', '#ffb86b', false);
                emit('land', { quality: 'rough', gain: base, tricks: P.airTricks.length });
                emit('sfx', { name: 'crossLandHard' });
              } else {
                triggerCrash('flip');
              }
            }
            if (P.crashT <= 0) {
              // V63.2: la moto toca tierra con su propio ángulo (acotado) y la horquilla la acomoda a la pendiente en ~0,2 s.
              const da = wrapAngle(P.angle - gAngle);
              P.angle = gAngle + clamp(da, -TUNE.landAlign, TUNE.landAlign); P.angVel = 0;
              // La velocidad horizontal se conserva igual que antes (medido: proyectarla sobre la pendiente frenaba
              // de más en subidas y provocaba caídas en barrancos que antes se libraban).
              P.vy = P.vx * TR.slopeAt(P.x);
              // La horquilla recibe el golpe (compresión con velocidad inicial) y hace tope si es enorme.
              P.suspV += Math.min(impact, 1400) * TUNE.suspIn;
              if (impact > 1150) { S.shakeT = Math.max(S.shakeT, 0.12); emit('suspBottom', { impact: Math.round(impact) }); }
              emit('touchdown', { impact: Math.round(impact), hop: wasHop });
              // Rebote leve: con un golpe fuerte la moto da un brinquito y vuelve a asentarse (una sola vez por salto).
              if (!wasHop && impact > TUNE.hopFrom) {
                P.vy += Math.min(TUNE.hopMax, (impact - TUNE.hopFrom) * TUNE.hopK);
                P.grounded = false; P.hopT = 0.6; P.coyoteT = TUNE.coyote;
                P.y = gy + 0.5;
              }
              P.airT = 0; P.flipAcc = 0; P.airPts = 0; P.airTricks.length = 0; P.airMult = 1;
              P.airBackflips = 0; P.airFrontflips = 0; P.trick = null; P.trickT = 0;
            }
          }
        }
      }

      // Giro visual de llantas.
      P.wheelSpin += (P.vx / 26) * dt;

      // Rivales de carrera (IA fluida sobre terracería y rampas, estela de succión y rebases sin frenar a Sofía).
      let drafting = false;
      for (const r of S.rivals) {
        if (r.finished) continue;
        const delta = P.x - r.x;
        // Ajuste elástico sutil para mantener la carrera disputada y emocionante.
        const rubber = clamp(delta * 0.16, -95, 115);
        const targetV = clamp(r.baseV + rubber, 320, TUNE.vMax * 1.04 * d.speedMul);
        r.vx += (targetV - r.vx) * Math.min(1, dt * 2.4);
        const slR = TR.slopeAt(r.x);
        if (!r.air) {
          r.x += r.vx * dt;
          const nextGapR = TR.gapAt(r.x);
          const nextGYR = TR.groundY(r.x);
          if (nextGapR || (slR > 0.16 && TR.slopeAt(r.x) < slR - 0.08)) {
            r.air = true;
            r.vy = Math.max(r.vx * Math.max(slR, 0.25) * 1.15, 290);
            r.y += 4;
            r.flipA = 0;
          } else {
            r.y = nextGYR;
            r.angle += wrapAngle(TR.slopeAngle(r.x) - r.angle) * Math.min(1, dt * 12);
          }
          r.dustT -= dt;
          if (r.dustT <= 0 && Math.abs(r.x - P.x) < 760) {
            r.dustT = 0.2;
            addFx(r.x - 22, r.y + 4, -r.vx * 0.2, 42, '#c88b55', 3.4, 0.28, 220, 'dust');
          }
        } else {
          r.vy -= TUNE.gravity * dt;
          r.x += r.vx * dt;
          r.y += r.vy * dt;
          r.angle = wrapAngle(r.angle * Math.pow(0.25, dt));
          if (!TR.gapAt(r.x)) {
            const gyR = TR.groundY(r.x);
            if (r.y <= gyR) { r.y = gyR; r.vy = 0; r.air = false; r.angle = TR.slopeAngle(r.x); }
          } else if (r.y < -40) {
            r.y = 40; r.vy = 220;
          }
        }
        r.wheelSpin += (r.vx / 26) * dt;
        if (r.x >= TR.length) r.finished = true;

        // Succión aerodinámica (drafting) detrás del rival.
        if (r.x > P.x + 28 && r.x - P.x < 195 && Math.abs(r.y - P.y) < 95 && P.vx > 230) drafting = true;
        // Rebase limpio.
        if (!r.passed && P.x > r.x + 26) {
          r.passed = true;
          S.stats.overtakes++;
          S.stats.score += 180;
          P.nitro = Math.min(TUNE.nitroMax, P.nitro + 10 * d.nitroGain);
          sparkBurst(P.x + 18, P.y + 36, 10, '#8ef5ff');
          pushCallout('¡REBASE A ' + r.name + '! +180', '#9effb8', false);
          emit('sfx', { name: 'overtake' });
        } else if (r.passed && P.x < r.x - 45) {
          r.passed = false;
        }
      }
      if (drafting) {
        P.draftT = Math.min(1, (P.draftT || 0) + dt * 3);
        P.draftHold = (P.draftHold || 0) + dt;
        if (P.vx < maxV) P.vx = Math.min(maxV, P.vx + 68 * dt);
        P.nitro = Math.min(TUNE.nitroMax, P.nitro + 6 * dt);
        if (P.draftHold >= 0.65) {
          P.draftHold = 0;
          P.vx = Math.min(maxV * 1.08, P.vx + 135);
          P.nitro = Math.min(TUNE.nitroMax, P.nitro + 10);
          sparkBurst(P.x + 22, P.y + 26, 12, '#8ef5ff');
          pushCallout('💨 ¡SUCCIÓN TURBO!', '#8ef5ff', false);
          emit('sfx', { name: 'nitro' });
        }
      } else {
        P.draftT = Math.max(0, (P.draftT || 0) - dt * 4);
        P.draftHold = Math.max(0, (P.draftHold || 0) - dt * 1.2);
      }
      S.stats.place = currentPlace();

      // Aros aéreos de acrobacia (gates).
      for (const g of TR.gates) {
        if (g.hit || g.x < P.x - 90 || g.x > P.x + 90) continue;
        if (Math.abs(P.x - g.x) <= g.r && Math.abs((P.y + 28) - g.y) <= g.r + 18) {
          g.hit = true;
          S.stats.gatesHit++;
          const gain = P.grounded ? 160 : 220;
          S.stats.score += gain;
          P.nitro = Math.min(TUNE.nitroMax, P.nitro + 16 * d.nitroGain);
          if (!P.grounded) { P.airPts += 140; P.airMult = Math.min(5, P.airMult + 1); }
          sparkBurst(g.x, g.y, 16, '#7dffb3');
          pushCallout('✦ ARO ACROBÁTICO +' + gain, '#7dffb3', true);
          emit('sfx', { name: 'stuntGate' });
        }
      }

      // Pacas de paja y barriles rompibles (dan nitro y puntos sin frenar a la moto).
      for (const ob of TR.obstacles) {
        if (ob.hit || ob.x < P.x - 80 || ob.x > P.x + 80) continue;
        if (Math.abs(P.x - ob.x) <= 36 && P.y <= ob.y + 42) {
          ob.hit = true;
          S.stats.propsSmashed++;
          S.stats.score += 85;
          P.nitro = Math.min(TUNE.nitroMax, P.nitro + 7 * d.nitroGain);
          S.shakeT = Math.max(S.shakeT, 0.06);
          dirtSpray(ob.x, ob.y + 16, 12, 1.2);
          sparkBurst(ob.x, ob.y + 24, 8, ob.kind === 'hay' ? '#ffd966' : '#ff9955');
          pushCallout(ob.kind === 'hay' ? '¡PACA DESTROZADA! +85' : '¡BARRIL ROTO! +85', '#ffd98a', false);
          emit('sfx', { name: 'crateBurst' });
        }
      }

      // Recogida de cristales y latas de nitro.
      const grabR = 54 + (upg.magnetBonus || 0) * 18;
      for (const pk of TR.pickups) {
        if (pk.got) continue;
        if (pk.x < P.x - 140) continue;
        if (pk.x > P.x + 140) break;
        if (Math.hypot(pk.x - P.x, pk.y - (P.y + 32)) <= grabR) {
          pk.got = true;
          if (pk.kind === 'gem') {
            S.stats.gems++; S.stats.score += 50;
            sparkBurst(pk.x, pk.y, 6, '#84f6ff');
            emit('sfx', { name: 'gem' });
          } else if (pk.kind === 'nitro') {
            P.nitro = Math.min(TUNE.nitroMax, P.nitro + 36);
            pushCallout('+NITRO', '#ffba52', false);
            sparkBurst(pk.x, pk.y, 8, '#ffba52');
            emit('sfx', { name: 'power' });
          }
        }
      }
      updateMission();

      // Puntos de control (checkpoints).
      for (const cp of TR.checkpoints) {
        if (!cp.done && P.x >= cp.x) {
          cp.done = true;
          S.respawnX = cp.x;
          if (P.lives < P.maxLives) P.lives++;
          pushCallout('CHECKPOINT ' + cp.index, '#98ffb0', false);
          emit('checkpoint', { index: cp.index, x: cp.x });
          emit('sfx', { name: 'checkpoint' });
        }
      }

      // Meta final.
      if (P.x >= TR.length) finishTrack();

      /* V83 · Aviso único por zanja al acercarse (≈1 s antes a velocidad de crucero):
         se reinicia en newRun/retry, nunca se repite para la misma zanja. */
      for (let gi = 0; gi < TR.gaps.length; gi++) {
        const g = TR.gaps[gi];
        if (!S._gapWarned.includes(gi) && P.x < g.x1 && g.x1 - P.x <= 620 && P.vx > 60) {
          S._gapWarned.push(gi);
          pushCallout('⚠ ZANJA', '#ffb86b', true);
          emit('gapWarn', { index: gi, x: g.x1, dist: Math.round(g.x1 - P.x) });
        }
      }

      /* V83 · Cámara: con vista fijada (render) ancla la moto al 34/36 % con anticipación
         acotada; sin vista (bots de Node) conserva el seguimiento legacy. La física no cambia. */
      if (S.view) {
        S.cam.x += (camTargetX() - S.cam.x) * Math.min(1, dt * 8);
        S.cam.y += (camTargetY() - S.cam.y) * Math.min(1, dt * 5.5);
      } else {
        const lookX = P.x - 240 + clamp(P.vx * 0.22, 0, 140);
        S.cam.x += (Math.max(0, lookX) - S.cam.x) * Math.min(1, dt * 8);
        S.cam.y += (camTargetY() - S.cam.y) * Math.min(1, dt * 5.5);
      }
    }

    function drainEvents() { const out = S.events.slice(); S.events.length = 0; return out; }

    Object.assign(S, { newRun, retry, step, drainEvents, summary, triggerCrash, pushCallout, setView, resizeView: setView, nextAhead, landingForecast, setFxQuality, fxPoolInfo });   // V65/V83
    return S;
  }

  /** Guarda avance al llegar a una pista. */
  function applyCheckpoint(save, trackIndex) {
    if (!save || typeof save !== 'object') return;
    if (!save.missions) save.missions = {};
    save.missions.motocross = Math.max(save.missions.motocross | 0, Math.min(TRACKS.length, (trackIndex | 0) + 1));
  }

  /** Guarda victoria de una pista de cross: récords, mejor rango, banco de cristales y progreso. */
  function applyVictory(save, stats) {
    if (!save || typeof save !== 'object' || !stats) return;
    if (!save.missions) save.missions = {};
    if (!save.cleared) save.cleared = {};
    if (!save.ranks) save.ranks = {};
    if (!save.motocross || typeof save.motocross !== 'object') {
      save.motocross = { wins: 0, bestScore: 0, bestCombo: 0, bestTricks: 0, trackScores: {}, trackRanks: {} };
    }
    const m = save.motocross;
    if (!m.trackScores) m.trackScores = {};
    if (!m.trackRanks) m.trackRanks = {};
    const tid = stats.trackId || (TRACKS[stats.track | 0] && TRACKS[stats.track | 0].id) || 'lomas';
    const order = { C: 1, B: 2, A: 3, S: 4 };
    m.wins = (m.wins | 0) + 1;
    m.bestScore = Math.max(m.bestScore | 0, stats.score | 0);
    m.bestCombo = Math.max(m.bestCombo | 0, stats.bestCombo | 0);
    m.bestTricks = Math.max(m.bestTricks | 0, stats.tricks | 0);
    m.trackScores[tid] = Math.max(m.trackScores[tid] | 0, stats.score | 0);
    const rank = stats.rank || 'B';
    if ((order[rank] || 0) > (order[m.trackRanks[tid]] || 0)) m.trackRanks[tid] = rank;
    if ((order[rank] || 0) > (order[save.ranks.motocross] || 0)) save.ranks.motocross = rank;
    m.lastRank = rank;
    save.missions.motocross = Math.max(save.missions.motocross | 0, Math.min(TRACKS.length, (stats.track | 0) + 2));
    if (TRACKS.every((t) => (m.trackScores[t.id] | 0) > 0) || (stats.track | 0) >= TRACKS.length - 1) {
      save.cleared.motocross = (save.cleared.motocross | 0) + 1;
      // La última pista abre el nivel narrativo que continúa a la carrera.
      save.missions.puente_grande = Math.max(save.missions.puente_grande | 0, 1);
    }
    // V70 · Depósito con rendimiento decreciente: primera vez en la pista 100 %, repetirla 50 %
    // (redondeo a favor). Reto único de misión por pista: +15 la primera vez que se cumple el desafío.
    if (!save.deposited) save.deposited = {};
    if (!m.missionsDone) m.missionsDone = {};
    const raw = (stats.gems | 0) + Math.floor((stats.score | 0) / 350);
    const depKey = 'cross:' + tid;
    const reduced = !!save.deposited[depKey];
    save.deposited[depKey] = 1;
    let banked = reduced ? Math.ceil(raw / 2) : raw;
    stats.depositReduced = reduced;
    stats.retoReward = 0;
    if (stats.missionComplete && !m.missionsDone[tid]) {
      m.missionsDone[tid] = 1;
      stats.retoReward = 15;
      banked += 15;
    }
    save.bank = (save.bank | 0) + banked;
    if (NS.Progress) NS.Progress.add(save, 'gems', banked);
    return banked;
  }

  NS.Motocross = { createMotocross, buildTrack, applyCheckpoint, applyVictory, wrapAngle, viewFor, airK, TUNE, TRACKS, TRICKS };
})(typeof globalThis !== 'undefined' ? globalThis : window);
