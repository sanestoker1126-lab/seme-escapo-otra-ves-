/* ¡Se me fue el camión! — dibujo de la MISIÓN ESPECIAL · PISTA DE CROSS (terracería y trucos).
   Vista lateral 2D sobre el mismo <canvas> del juego: cielo y panorama pintado de terracería en Jalisco,
   montañas de tierra continuas con estratos y huellas, rampas, zanjas, banderines, cristales en arco,
   Sofía en la moto azul con Luna y Morita, efectos de polvo/nitro/trucos y HUD de combo sobre el lienzo. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  const TAU = Math.PI * 2;

  // V83 · Hoja nueva de 8 frames: manejo, acelerando, caballito, despegue, ápice, aterrizaje, caída, recuperación.
  const MOTO_CROSS = Object.freeze({
    src: 'assets/motocross/moto_cross_sheet_v2.webp',
    cell: [256, 256],
    anchor: [128, 246],
    frames: [[0, 0], [256, 0], [512, 0], [768, 0], [1024, 0], [1280, 0], [1536, 0], [1792, 0]],
    ride: 0, accel: 1, wheelie: 2, takeoff: 3, air: 4, land: 5, crash: 6, recover: 7
  });
  const RIVAL_CROSS = Object.freeze({
    duenoPerro: 'assets/motocross/rivals/dueno_perro_cross_atlas.webp',
    maestro: 'assets/motocross/rivals/maestro_cross_atlas.webp',
    senoraCuchara: 'assets/motocross/rivals/senora_cuchara_cross_atlas.webp'
  });
  const RIVAL_CROSS_FRAMES = Object.freeze({
    cell: [256, 200], anchor: [128, 195],
    frames: [[0, 0], [256, 0], [512, 0], [768, 0]],
    ride: 0, wheelie: 1, air: 2, crash: 3
  });
  let crossPrevGrounded = true, crossLandT = 0;   // V83: ventana breve del frame de aterrizaje
  // V85 · Cinemática de llegada a la pista: Sofía camina, se detiene, agarra el manubrio,
  // pasa la pierna, se sienta, queda lista y arranca enlazando con el frame ride del gameplay.
  // Celda 448×256 (la caminata necesita aire a la izquierda), ancla 256,246: la moto mide lo
  // mismo que en la hoja Cross (232 px de ancho, base y=246), así no brinca al pasar a jugar.
  const CROSS_INTRO = Object.freeze({
    src: 'assets/motocross/cross_intro_sheet.webp',
    cell: [448, 256], anchor: [256, 246],
    names: ['llega_camina_1', 'llega_camina_2', 'se_detiene', 'agarra_manubrio', 'pasa_pierna', 'sentada_acomoda', 'lista', 'arranca'],
    durations: [0.42, 0.42, 0.5, 0.5, 0.65, 0.5, 0.55, 0.6]   // segundos por frame; total ≈ 4,1 s, saltable al instante
  });
  const INTRO_TOTAL = CROSS_INTRO.durations.reduce((a, b) => a + b, 0);
  // V86/V88 · Flashback de Papito Stoker, papá de Sofía: NO es conductor de Cross.
  // Un día solo pasó por la pista andando en su moto de calle y ahí conoció a Viridiana,
  // el amor de su vida, conduciendo su moto de Cross. Él se lo cuenta a Sofía.
  // Frames 2-8 en sepia (recuerdo); 9-11 presente con Viridiana, mamá de Sofía.
  const CROSS_FLASHBACK = Object.freeze({
    src: 'assets/motocross/cross_flashback_sheet.webp',
    cell: [448, 256], anchor: [256, 246],
    names: ['presente_cuenta', 'presente_escucha', 'estoker_pasa', 'estoker_se_detiene', 'viridiana_curva', 'viridiana_salto', 'viridiana_saluda', 'se_conocen', 'enamorados', 'presente_familia', 'presente_consejo', 'sofia_decidida'],
    durations: [1.7, 1.9, 1.6, 1.6, 1.5, 1.5, 1.7, 1.9, 1.8, 1.7, 1.7, 1.6],
    dialogues: [
      '¿Ves esta pista, mija? Aquí conocí a tu mamá.',
      'Yo no corría Cross. Solo pasé por aquí un día…',
      'Andaba en mi moto, de pasada, sin buscar nada.',
      'Y de pronto la vi… y me detuve a mirarla.',
      'Viridiana venía en su moto, ¡volando en la curva!',
      'Saltó tan bonito que se me paró el corazón.',
      'Terminó su vuelta, se quitó el casco y me saludó.',
      'Me acerqué temblando… y nos pusimos a platicar.',
      'Ese día supe que era el amor de mi vida.',
      'Y míranos ahora: esta pista nos hizo familia.',
      'Escucha: maneja con el corazón, como tu mamá.',
      'Ahora te toca a ti, Sofía. ¡A rodar!'
    ]
  });
  const FLASHBACK_TOTAL = CROSS_FLASHBACK.durations.reduce((a, b) => a + b, 0);
  let cinePhase = null;   // null | 'flashback' | 'intro'
  let cineT0 = -1, cineThenIntro = false;
  const introNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function startIntro() { cinePhase = 'intro'; cineT0 = introNow(); }
  function startFlashback(thenIntro) { cinePhase = 'flashback'; cineThenIntro = !!thenIntro; cineT0 = introNow(); }
  function skipIntro() { cinePhase = null; cineT0 = -1; cineThenIntro = false; }
  function skipCinematic() {
    if (cinePhase === 'flashback' && cineThenIntro) { cineThenIntro = false; startIntro(); }
    else skipIntro();
  }
  function cineElapsed() { return cineT0 < 0 ? -1 : (introNow() - cineT0) / 1000; }
  function frameAt(durations, total, t) {
    if (t < 0 || t >= total) return -1;
    let acc = 0;
    for (let i = 0; i < durations.length; i++) { acc += durations[i]; if (t < acc) return i; }
    return -1;
  }
  function introFrameAt(t) { return frameAt(CROSS_INTRO.durations, INTRO_TOTAL, t); }
  function flashbackFrameAt(t) { return frameAt(CROSS_FLASHBACK.durations, FLASHBACK_TOTAL, t); }
  function flashbackActive() {
    if (cinePhase !== 'flashback') return false;
    if (cineElapsed() >= FLASHBACK_TOTAL) { skipCinematic(); return false; }
    return true;
  }
  function introActive() {
    if (cinePhase === 'flashback') flashbackActive();   // puede encadenar a la intro al terminar
    if (cinePhase !== 'intro') return false;
    if (cineElapsed() >= INTRO_TOTAL) { skipIntro(); return false; }
    return true;
  }
  function cinematicActive() { return flashbackActive() || introActive(); }
  function flashbackDialogue() {
    const fi = flashbackFrameAt(cineElapsed());
    return fi >= 0 ? CROSS_FLASHBACK.dialogues[fi] : '';
  }
  const SOFIA_MOTO = Object.freeze({
    src: 'assets/calzada/moto/sofia_moto_azul.webp',
    cell: [205, 151],
    anchor: [120, 143],
    frames: [
      [0,0],[205,0],[410,0],[615,0],[820,0],[1025,0],[1230,0],
      [0,151],[205,151],[410,151],[615,151],[820,151],[1025,151],[1230,151],
      [0,302],[205,302],[410,302],[615,302],[820,302],[1025,302],[1230,302]
    ],
    ride: [1, 2, 3, 4], fast: [7, 5], boost: [8, 9], wheelie: [13, 14], air: 6, hurt: 19, crash: 20
  });
  const BACKDROP = 'assets/motocross/pista_cross.webp';
  /* V116.3 · Cada pista con su pintura (antes las tres usaban el mismo atardecer con un velo de color encima): las lomas, el
     cañón al atardecer y el volcán de noche. `src` viene de la propia pista; mientras carga se usa la de las lomas. */
  const TIERRA = 'assets/motocross/tierra.webp';
  const FONDOS = ['assets/motocross/pista_canon.webp', 'assets/motocross/pista_volcan.webp'];
  const fondoPista = (S) => {
    const propio = getImg((S && S.track && S.track.background && S.track.background.src) || BACKDROP);
    return imgOk(propio) ? propio : getImg(BACKDROP);
  };
  const LUNA = 'assets/companions/luna.png';
  const MORITA = 'assets/companions/morita.png';
  const urls = () => [BACKDROP, TIERRA, ...FONDOS, MOTO_CROSS.src, CROSS_FLASHBACK.src, CROSS_INTRO.src, SOFIA_MOTO.src, LUNA, MORITA, ...Object.values(RIVAL_CROSS)];

  const PALETTES = {
    afternoon: {
      sky: ['#2e5c94', '#729bc4', '#f4b572', '#ffd898'],
      sun: '#fff4c4', sunGlow: 'rgba(255,220,140,0.45)',
      farHill: '#54687d', midHill: '#7a5a44', nearHill: '#9e6238',
      dirtTop: '#eba45b', dirtMid: '#b55c2a', dirtDeep: '#5c2b14', dirtEdge: '#ffd294',
      tint: 'rgba(255,190,115,0.12)', floodlights: false
    },
    sunset: {
      sky: ['#241942', '#7a335c', '#db664b', '#ffb86c'],
      sun: '#ffd88a', sunGlow: 'rgba(255,140,85,0.48)',
      farHill: '#4c324f', midHill: '#6e3a38', nearHill: '#8a462b',
      dirtTop: '#e88b4e', dirtMid: '#9e4422', dirtDeep: '#4a1e10', dirtEdge: '#ffc288',
      tint: 'rgba(215,82,58,0.16)', floodlights: false
    },
    twilight: {
      sky: ['#0b1029', '#1b2452', '#39326b', '#754673'],
      sun: '#ffe8b6', sunGlow: 'rgba(180,155,255,0.3)',
      farHill: '#1d2244', midHill: '#2d2846', nearHill: '#4b3332',
      dirtTop: '#e0955c', dirtMid: '#9a4e28', dirtDeep: '#47220f', dirtEdge: '#ffc894',
      tint: 'rgba(26,34,78,0.45)', floodlights: true   // V99 parque nocturno iluminado: tierra legible sin lavar la noche
    }
  };

  const LZ = NS.Lienzo && NS.Lienzo.procesador ? NS.Lienzo : null;   // V116.4: dibuja el procesador (js/app/lienzo.js)
  let canvas = null, ctx = null, shakeMul = 1, fxQual = 1, calmOpt=false, contrastOpt=false;
  const imgCache = new Map();
  const GRAD_CACHE = { ctx: null, skyKey: '', sky: null, sunKey: '', sun: null, gap: null, dirtKey: '', dirt: null, hondoKey: '', hondo: null };
  function syncGradCtx() {
    if (GRAD_CACHE.ctx !== ctx) {
      GRAD_CACHE.ctx = ctx;
      GRAD_CACHE.skyKey = ''; GRAD_CACHE.sky = null;
      GRAD_CACHE.sunKey = ''; GRAD_CACHE.sun = null;
      GRAD_CACHE.hondoKey = ''; GRAD_CACHE.hondo = null;
      GRAD_CACHE.gap = null;
      GRAD_CACHE.dirtKey = ''; GRAD_CACHE.dirt = null;
    }
  }

  function getImg(src) {
    if (NS.Render && NS.Render.image) return NS.Render.image(src);
    if (imgCache.has(src)) return imgCache.get(src);
    if (typeof Image === 'undefined') return null;
    const im = new Image(); im.src = src; imgCache.set(src, im); return im;
  }
  const imgOk = (im) => !!(im && im.complete && !im.espera && im.naturalWidth > 0);

  function init(c) { canvas = c; ctx = c ? c.getContext('2d') : null; }
  /* V116.2 · Adornos dibujados (Opciones): el motivo de la pista, la grada, el arco con cascada, el arco inflable, las
     cercas y los banderines de fiesta son figuras planas que tapaban el panorama pintado. De fábrica van apagados. */
  let adornosOpt = false;
  function setOptions(o = {}) {
    if (o.adornos != null) adornosOpt = !!o.adornos;
    if(o.calm!=null)calmOpt=!!o.calm; if(o.contrast!=null)contrastOpt=!!o.contrast; if (o.shake != null) shakeMul = calmOpt?0:o.shake;
    if (o.fx != null) fxQual = o.fx;
  }

  function rr(x, y, w, h, r, fill, stroke, lw = 1.5) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }

  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* V83 · Píxeles CSS reales con el DPR EFECTIVO del renderer principal (capado por calidad),
     nunca window.devicePixelRatio crudo: antes, en un teléfono 390×844 DPR3 con canvas
     680×1471, Cross dibujaba en un sistema lógico de ~227×490 y el HUD salía gigante. */
  function metricsCss() {
    let W = 0, H = 0, dpr = 1;
    try {
      const m = NS.Render && NS.Render.metrics && NS.Render.metrics();
      if (m) { W = m.cssWidth || 0; H = m.cssHeight || 0; dpr = m.dpr || 1; }
    } catch (e) { /* sin renderer: respaldo abajo */ }
    if ((!W || !H) && canvas && canvas.clientWidth) { W = canvas.clientWidth; H = canvas.clientHeight; }
    if (canvas && W > 0 && canvas.width > 0) dpr = canvas.width / W;   // razón real del respaldo
    if (!W || !H) {
      W = (typeof window !== 'undefined' && window.innerWidth) || 390;
      H = (typeof window !== 'undefined' && window.innerHeight) || 844;
      if (canvas && W > 0 && canvas.width > 0) dpr = canvas.width / W;
    }
    return { W, H, dpr: dpr || 1 };
  }

  /* V83 · Franja de controles táctiles: en navegador se miden los botones Cross visibles
     (#touch .ctl / botones / #stickBase); sin DOM o sin táctil visible, estimación por
     orientación (vertical H-212, horizontal corto H-190, escritorio H). */
  let controlsCache = { key: '', top: 0, at: 0 };
  function measureControlsTop(W, H, estimate) {
    if (typeof document === 'undefined' || !document.querySelectorAll) return estimate;
    const key = W + 'x' + H, now = Date.now();
    if (controlsCache.key === key && now - controlsCache.at < 250) return controlsCache.top;
    try {
      const els = document.querySelectorAll('#touch .ctl, #touch button, #stickBase');
      const cRect = canvas && canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      let top = Infinity;
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (!r || r.width <= 0 || r.height <= 0) continue;
        const cs = typeof getComputedStyle !== 'undefined' ? getComputedStyle(el) : null;
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity <= 0.05)) continue;
        const t = r.top - (cRect ? cRect.top : 0);
        if (t > H * 0.35 && t < H) top = Math.min(top, t);
      }
      const result = top !== Infinity ? clamp(top, H * 0.4, H) : estimate;
      controlsCache = { key, top: result, at: now };
      return result;
    } catch (e) { /* medición imposible: estimación */ }
    return estimate;
  }

  /* V83 · Geometría única de Cross (pura: no muta el estado; W/H opcionales = métricas CSS
     actuales). draw/drawHud y las pruebas usan ESTA geometría, sin duplicarla.
     Garantías: vista ≥780 u, moto/desafío/callouts sobre controlsTop, margen delantero
     (nextAheadPx = px de pista visibles por delante de la moto) ≥120, callouts ≤3 y
     desplazados si taparían la moto. */
  function layout(S, W, H) {
    const explicit = W > 0 && H > 0;
    if (!explicit) { const m = metricsCss(); W = m.W; H = m.H; }
    const view = (NS.Motocross && NS.Motocross.viewFor)
      ? NS.Motocross.viewFor(W, H)
      : { W, H, portrait: H >= W, k: W / 940, viewWorldW: 940, anchor: 0.34, controlsTop: H, compact: W < 620 };
    /* En navegador se miden los botones reales aunque W/H vengan dados (draw), siempre que
       coincidan con el viewport actual; en Node, estimación por orientación. */
    let controlsTop = view.controlsTop;
    if (!explicit) controlsTop = measureControlsTop(W, H, view.controlsTop);
    else if (typeof document !== 'undefined') {
      const m = metricsCss();
      if (Math.abs(m.W - W) <= 2 && Math.abs(m.H - H) <= 2) controlsTop = measureControlsTop(W, H, view.controlsTop);
    }
    const P = S && S.P, TR = S && S.track, cam = (S && S.cam) || { x: 0, y: 0 };
    const alt = P && TR ? Math.max(0, P.y - Math.max(0, TR.groundY(P.x))) : 0;
    const k = (NS.Motocross && NS.Motocross.airK) ? NS.Motocross.airK(view.k, alt) : view.k;
    const pad = view.compact ? 8 : 16, pauseReserve = 54;
    const box = (x, y, w, h) => ({ x, y, w, h, right: x + w, bottom: y + h });
    let hudL, hudR, mission;
    if (view.portrait) {
      /* Vertical: UNA franja compacta (antes dos paneles apilados ≈190 px) + desafío slim. */
      const w = W - pad * 2 - pauseReserve;
      hudL = box(pad, pad, w, 52);
      hudR = box(pad + w * 0.56, pad, w * 0.44, 52);   // segmento derecho de la misma franja
      mission = box(pad, pad + 58, W - pad * 2, 24);
    } else if (H <= 460) {
      hudL = box(pad, pad, 232, 48);
      hudR = box(W - pad - pauseReserve - 196, pad, 196, 48);
      mission = box(W - pad - 340, pad + 54, 340, 22);   // a la derecha: el centro queda para la moto/combo
    } else {
      hudL = box(pad, pad, 262, 60);
      hudR = box(W - pad - 58 - 216, pad, 216, 60);
      mission = box(W / 2 - 190, pad + 68, 380, 26);
    }
    const groundY = view.portrait ? Math.min(H * 0.66, controlsTop - 64)
      : H <= 460 ? Math.min(H * 0.52, controlsTop - 22)
      : Math.min(H * 0.68, controlsTop - 120);
    const bike = P ? { x: (P.x - cam.x) * k, y: groundY - (P.y - cam.y) * k } : { x: W * view.anchor, y: groundY };
    const spriteW = 143 * k, spriteH = 112 * k;
    const overlapsBike = (cx, w, y, h) =>
      cx + w / 2 > bike.x - spriteW / 2 && cx - w / 2 < bike.x + spriteW / 2 &&
      y + h > bike.y - spriteH && y < bike.y + 6;
    const shiftAway = (cx, w, y, h) => {
      if (!overlapsBike(cx, w, y, h)) return cx;
      const cands = [W - w / 2 - pad, w / 2 + pad].filter((c) => !overlapsBike(c, w, y, h));
      if (!cands.length) return cx;
      return cands.sort((a, b) => Math.abs(b - bike.x) - Math.abs(a - bike.x))[0];
    };
    const comboVisible = false; // V107: sin pill de combo sobre la pista; el puntaje vive en el HUD
    const comboW = Math.min(W - pad * 2, 340);
    const comboCx = shiftAway(view.portrait || H > 460 ? W / 2 : W * 0.38, comboW, mission.bottom + 6, 22);
    const combo = Object.assign(box(comboCx - comboW / 2, mission.bottom + 6, comboW, 22),
      { cx: comboCx, visible: comboVisible });
    const stackTop = mission.bottom + (comboVisible ? combo.h + 12 : 10);
    const step = view.compact ? 23 : 27;
    const src = []; // V107: sin callouts sobre la pista (Viridiana: quitar la pill slim)
    const callouts = src.map((c, i) => {
      const w = Math.min(W - pad * 2, c.text.length * (c.big ? 9.5 : 7.5) + 30);
      const y = stackTop + i * step;
      const cx = shiftAway(W / 2, w, y, 20);
      return { x: cx, y: y + 10, w, h: 20, bottom: y + 20, text: c.text, big: !!c.big };
    });
    const helpVisible = false; // V105: sin linea de ayuda sobre la pista
    const helpW = Math.min(W - pad * 2, 520);
    const help = Object.assign(box(W / 2 - helpW / 2, mission.bottom + 6, helpW, 20), { visible: helpVisible });
    const next = (S && S.nextAhead) ? S.nextAhead() : null;
    const titleMaxW = view.portrait ? hudL.w * 0.54 : hudL.w - 20;
    const titleText = TR ? TR.title : '';
    return {
      W, H, k, baseK: view.k, viewWorldW: W / k, portrait: view.portrait, compact: view.compact,
      anchor: view.anchor, controlsTop, groundY, bike, spriteW, spriteH,
      hudL, hudR, mission, combo, callouts, help,
      hudBottom: mission.bottom,
      nextAhead: next,
      nextAheadPx: W - bike.x,
      nextPx: next && P ? (next.x - P.x) * k : null,
      title: { text: titleText, maxW: titleMaxW, fontPx: clamp(Math.floor(titleMaxW / Math.max(1, titleText.length * 0.62)), 8, 13) }
    };
  }

  /** Achica la fuente hasta que el texto quepa (título de pista, desafío, callouts). */
  function fitFont(text, maxW, px, weight) {
    let p = px;
    ctx.font = (weight || 900) + ' ' + p + 'px system-ui,sans-serif';
    while (p > 7 && ctx.measureText(text).width > maxW) {
      p -= 0.5;
      ctx.font = (weight || 900) + ' ' + p + 'px system-ui,sans-serif';
    }
    return p;
  }
  function truncText(text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    while (text.length > 3 && ctx.measureText(text + '…').width > maxW) text = text.slice(0, -1);
    return text + '…';
  }


  /* V71 · Motivo de fondo por pista (sprite cacheado 1024 × 420, envuelto en x): lomas con
     agaves y mezquites, paredes de cañón con estratos, freestyle nocturno con torres de
     reflectores y grada. Se dibuja sobre el panorama común: cada pista se reconoce sin leer. */
  const motifCache = new Map();
  function motifSprite(motif) {
    if (motifCache.has(motif)) return motifCache.get(motif);
    let cv = null;
    if (typeof document !== 'undefined') {
      cv = document.createElement('canvas'); cv.width = 1024; cv.height = 420;
      const x = cv.getContext('2d');
      let seed = motif === 'canon' ? 41 : motif === 'freestyle-noche' ? 67 : 23;
      const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      const ell = (cx, cy, rx, ry, c, a) => { x.globalAlpha = a; x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1; };
      if (motif === 'canon') {
        for (const side of [0, 1]) {   // paredes del cañón a ambos lados del mosaico
          const bx = side ? 1024 : 0, dir = side ? -1 : 1;
          const layers = [['#8a4a34', 300], ['#a85c3c', 250], ['#c4744a', 196], ['#d98a58', 140]];
          layers.forEach(([c, wdt], li) => {
            x.fillStyle = c; x.globalAlpha = 0.96; x.beginPath();
            x.moveTo(bx, 420); x.lineTo(bx, 60 + li * 26);
            for (let yy = 60 + li * 26; yy <= 420; yy += 44) x.lineTo(bx + dir * (wdt - li * 34 + Math.sin(yy * 0.02 + li) * 26), yy);
            x.lineTo(bx, 420); x.closePath(); x.fill(); x.globalAlpha = 1;
          });
          x.strokeStyle = 'rgba(70,34,22,0.55)'; x.lineWidth = 4;
          for (let yy = 120; yy < 420; yy += 42) { x.beginPath(); x.moveTo(bx, yy); x.lineTo(bx + dir * (250 - (yy - 120) * 0.24), yy + 10); x.stroke(); }
        }
        for (let i = 0; i < 10; i++) ell(330 + rnd() * 360, 60 + rnd() * 120, 40 + rnd() * 60, 12, '#e8a878', 0.35);
      } else if (motif === 'freestyle-noche') {
        for (let i = 0; i < 120; i++) ell(rnd() * 1024, rnd() * 190, 1.4, 1.4, '#e8ecff', 0.35 + rnd() * 0.55);
        // Luna creciente. V116.3: se recorta; con un círculo del color del cielo viejo salía un disco oscuro sobre el volcán.
        ell(856, 74, 30, 30, '#f2ecd8', 0.95); x.globalCompositeOperation = 'destination-out'; ell(844, 66, 26, 26, '#000', 1); x.globalCompositeOperation = 'source-over';
        for (let t = 0; t < 3; t++) {   // torres de reflectores con cono de luz
          const tx = 150 + t * 360;
          x.strokeStyle = '#39445e'; x.lineWidth = 9; x.beginPath(); x.moveTo(tx, 420); x.lineTo(tx, 128); x.stroke();
          x.lineWidth = 4; x.beginPath(); x.moveTo(tx - 26, 420); x.lineTo(tx, 210); x.moveTo(tx + 26, 420); x.lineTo(tx, 210); x.stroke();
          x.fillStyle = '#232c44'; x.fillRect(tx - 52, 92, 104, 38);
          for (let l = 0; l < 4; l++) { ell(tx - 36 + l * 24, 111, 9, 9, '#fff2c4', 0.98); }
          const cone = x.createLinearGradient(0, 128, 0, 420);
          cone.addColorStop(0, 'rgba(255,242,196,0.34)'); cone.addColorStop(1, 'rgba(255,242,196,0.02)');
          x.fillStyle = cone; x.beginPath(); x.moveTo(tx - 46, 130); x.lineTo(tx + 46, 130); x.lineTo(tx + 170, 420); x.lineTo(tx - 170, 420); x.closePath(); x.fill();
        }
        x.fillStyle = '#1a2138'; x.globalAlpha = 0.92; x.fillRect(0, 356, 1024, 64); x.globalAlpha = 1;  // grada
        for (let i = 0; i < 130; i++) ell(rnd() * 1024, 366 + rnd() * 44, 3.4, 4.4, ['#e8b84e', '#7ab5c9', '#e86a92', '#dfe8ff'][i % 4], 0.8);
        for (let i = 0; i < 8; i++) { const bx = 60 + i * 128;   // banderines de meta
          x.fillStyle = i % 2 ? '#f2c14e' : '#e86a4e'; x.globalAlpha = 0.92;
          x.beginPath(); x.moveTo(bx, 300); x.lineTo(bx + 44, 312); x.lineTo(bx, 326); x.closePath(); x.fill(); }
        x.globalAlpha = 1;
      } else {   // lomas: mezquites, agaves y cercas de terracería
        for (let i = 0; i < 7; i++) {
          const cx = 70 + i * 148 + rnd() * 40, base = 420, h = 120 + rnd() * 80;
          x.strokeStyle = '#4a3423'; x.lineWidth = 9; x.beginPath(); x.moveTo(cx, base); x.quadraticCurveTo(cx + 8, base - h * 0.6, cx - 6, base - h); x.stroke();
          x.lineWidth = 5; x.beginPath(); x.moveTo(cx, base - h * 0.62); x.lineTo(cx - 44, base - h - 16);
          x.moveTo(cx, base - h * 0.7); x.lineTo(cx + 48, base - h - 8); x.stroke();
          ell(cx, base - h - 22, 62, 26, '#5d7a3e', 0.92); ell(cx - 42, base - h - 6, 40, 19, '#6d8a48', 0.9);
          ell(cx + 44, base - h - 2, 42, 20, '#546e38', 0.9);
        }
        for (let i = 0; i < 12; i++) { const cx = 36 + i * 88 + rnd() * 30, cy = 420;
          x.fillStyle = '#3d7d82';
          for (let b = -3; b <= 3; b++) { x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + b * 11, cy - (44 - Math.abs(b) * 7)); x.lineTo(cx + b * 5 + 4, cy); x.closePath(); x.fill(); } }
        x.strokeStyle = '#6a4a30'; x.lineWidth = 5;
        for (let i = 0; i < 9; i++) { const px = 30 + i * 124; x.beginPath(); x.moveTo(px, 420); x.lineTo(px, 356); x.stroke(); }
        x.lineWidth = 3.4; x.beginPath(); x.moveTo(0, 372); x.lineTo(1024, 366); x.moveTo(0, 396); x.lineTo(1024, 392); x.stroke();
      }
    }
    motifCache.set(motif, cv);
    return cv;
  }

  function drawSkyAndBackdrop(S, W, H, pal, T, baseGroundScreenY, k, hasta = H) {
    syncGradCtx();
    /* V100 · Solo capas verdaderas: el degradado de cielo viejo ya no se pinta debajo del
       panorama (lo tapaba); queda solo como respaldo si el panorama no carga. */
    const bg0 = fondoPista(S);
    if (!imgOk(bg0)) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, pal.sky[0]); g.addColorStop(0.38, pal.sky[1]);
      g.addColorStop(0.72, pal.sky[2]); g.addColorStop(1, pal.sky[3]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    // Panorama pintado de terracería con mosaico espejo alternado (sin costuras verticales ni hueco superior).
    const bg = bg0;
    const hasBg = imgOk(bg);
    if (hasBg) {
      const drawH = H * 1.08;
      const drawW = drawH * (bg.naturalWidth / bg.naturalHeight);
      const rawScroll = S.cam.x * 0.14;
      const startTile = Math.floor(rawScroll / drawW), seguida = !!(S.track && S.track.background && S.track.background.seguida) && bg !== getImg(BACKDROP);   // V116.5: el cañón ya empalma solo; en espejo juntaba sus dos orillas oscuras en una mancha negra
      const startX = -((rawScroll % drawW + drawW) % drawW);
      const yShift = Math.max(-H * 0.06, Math.min(H * 0.02, -S.cam.y * 0.04));
      if (LZ) {
        // V116.4 · Siempre sale del mismo tamaño: se guarda ya reducido (con su velo) y se copia solo lo que la tierra no tapa.
        const e = canvas.width / W, wp = Math.round(drawW * e), hp = Math.round(drawH * e), velo = bg === getImg(BACKDROP) ? [pal.tint, 1] : null, n0 = Math.floor(rawScroll * e / wp);
        const abajo = Math.min(canvas.height, Math.ceil(hasta * e) + 2);
        for (let n = n0; ; n++) {
          const x = Math.round(n * wp - rawScroll * e); if (x >= canvas.width) break;
          LZ.imagen(ctx, bg, 0, 0, bg.naturalWidth, bg.naturalHeight, x, Math.round(yShift * e), wp, hp, { x0: 0, y0: 0, x1: canvas.width, y1: abajo }, velo, 1, null, !seguida && ((n % 2) + 2) % 2 === 1);
        }
      } else {
      ctx.save();
      ctx.globalAlpha = 1;   // V100: panorama verdadero opaco, sin cielo viejo asomando debajo
      for (let i = 0, x = startX; x < W + drawW; i++, x += drawW) {
        const mirror = !seguida && (((startTile + i) % 2) + 2) % 2 === 1;
        if (mirror) {
          ctx.save();
          ctx.translate(x + drawW, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(bg, -0.5, yShift, drawW + 1.5, drawH);
          ctx.restore();
        } else {
          ctx.drawImage(bg, x - 0.5, yShift, drawW + 1.5, drawH);
        }
      }
      if (bg === getImg(BACKDROP)) { ctx.fillStyle = pal.tint; ctx.fillRect(0, 0, W, H); }   // V116.3: el cañón y el volcán ya traen su luz
      ctx.restore();
      }
    } else {
      // Respaldo procedural: sol / luna y siluetas de la Sierra.
      const sx = W * 0.72, sy = H * 0.24;
      const sunKey = pal.sun + '|' + W + '|' + H;
      if (GRAD_CACHE.sunKey !== sunKey || !GRAD_CACHE.sun) {
        GRAD_CACHE.sunKey = sunKey;
        const rg = ctx.createRadialGradient(sx, sy, 8, sx, sy, Math.min(W, H) * 0.34);
        rg.addColorStop(0, pal.sun); rg.addColorStop(0.35, pal.sunGlow); rg.addColorStop(1, 'rgba(255,220,140,0)');
        GRAD_CACHE.sun = rg;
      }
      ctx.fillStyle = GRAD_CACHE.sun; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = pal.sun; ctx.beginPath(); ctx.arc(sx, sy, Math.min(W, H) * 0.06, 0, TAU); ctx.fill();
    }

    // V71 · Motivo propio de la pista sobre el panorama (o sobre el respaldo si la imagen falló).
    {
      const motif = (S.track && S.track.background && S.track.background.motif) || 'lomas';
      const spr = adornosOpt || !hasBg ? motifSprite(motif) : null;
      if (spr) {
        const mh = Math.min(H * 0.74, Math.max(240, baseGroundScreenY * 0.86)), mw = mh * 1024 / 420;
        const baseY = Math.min(H, baseGroundScreenY + 26 * k);
        const off = -(((S.cam.x * 0.22) % mw) + mw) % mw;
        ctx.save(); ctx.globalAlpha = hasBg ? 0.96 : 1;
        for (let x = off - mw; x < W + mw; x += mw) ctx.drawImage(spr, x, baseY - mh, mw + 1, mh);
        ctx.restore();
      }
    }

    // Estrellas en Pista 3 (Volcán del Freestyle). V116.3: solo sin panorama; con él eran puntitos blancos encima de las montañas.
    if (pal.floodlights && !hasBg) {
      ctx.fillStyle = 'rgba(255,250,230,0.75)';
      for (let i = 0; i < 34; i++) {
        const sx = (hash(i * 3.1) * W), sy = hash(i * 7.3) * H * 0.34;
        const tw = 0.5 + 0.5 * Math.sin(T * 2.5 + i);
        ctx.globalAlpha = 0.35 + 0.55 * tw;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    // Relieve de paralaje anclado al nivel del terreno (nunca flota desconectado en saltos altos).
    const drawRidge = (par, baseY, amp, freq, col, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, H + 40);
      const off = S.cam.x * par;
      for (let x = 0; x <= W + 24; x += 24) {
        const wx = x + off;
        const y = baseY - Math.abs(Math.sin(wx * freq) * amp) - Math.sin(wx * freq * 2.3 + 1.4) * amp * 0.35;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H + 40); ctx.closePath(); ctx.fill();
      ctx.restore();
    };
    if (!hasBg) {
      // V71 · Respaldo completo si el panorama no carga: tres relieves + motivo, nunca cielo plano.
      drawRidge(0.14, Math.min(H * 0.84, baseGroundScreenY - 52 * k), H * 0.16, 0.0021, pal.farHill, 0.95);
      drawRidge(0.26, Math.min(H * 0.90, baseGroundScreenY - 26 * k), H * 0.11, 0.0033, pal.midHill, 0.97);
      drawRidge(0.42, Math.min(H * 0.96, baseGroundScreenY + 6 * k), H * 0.07, 0.0052, pal.nearHill, 0.9);
    }
    /* V100: fuera el relieve procedural viejo sobre el panorama+motivo verdaderos;
       los relieves quedan solo en el respaldo sin panorama (arriba). */
  }

  /** Haz de reflector con orilla suave (una sola vez, en un lienzo chico). */
  let hazCv = null;
  function hazFoco() {
    if (hazCv || typeof document === 'undefined') return hazCv;
    const w = 128, h = 128, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const x = cv.getContext('2d'), im = x.createImageData(w, h), d = im.data;
    for (let j = 0; j < h; j++) {
      const v = j / (h - 1), ancho = 0.10 + 0.86 * v, fuerza = 0.34 * Math.pow(1 - v, 1.15) + 0.05 * (1 - v);
      for (let i = 0; i < w; i++) {
        const u = Math.abs((i - (w - 1) / 2) / ((w - 1) / 2)) / ancho, o = (j * w + i) * 4;
        d[o] = 255; d[o + 1] = 238; d[o + 2] = 190; d[o + 3] = u >= 1 ? 0 : Math.round(255 * fuerza * Math.pow(1 - u * u, 1.6));
      }
    }
    x.putImageData(im, 0, 0);
    return (hazCv = cv);
  }

  /* V116.3 · La lata de nitro se pone en el mismo punto que el letrero de cada RAMPA y MEGA (11 de 11 quedaban tapados).
     Cada letrero busca, hacia atrás, el primer lugar libre de latas, cristales, banderas de control, zanjas y la salida. */
  /* V83 · Carteles para TODAS las figuras (antes solo RAMPA/MEGA): mesa, whoops y loma también se anuncian, con color propio. */
  const SIGNS = { mega: ['▲ MEGA', '#d94826'], ramp: ['▲ RAMPA', '#f2a829'], tabletop: ['▬ MESA', '#2e8f86'],
    whoops: ['∿ WHOOPS', '#7a5fd0'], mound: ['▲ LOMA', '#8a6a3a'] };
  const letrerosPista = new WeakMap();
  function lugarLetreros(TR) {
    let m = letrerosPista.get(TR);
    if (m) return m;
    letrerosPista.set(TR, m = new Map());
    for (const f of TR.features) {
      const s = SIGNS[f.kind];
      if (!s) continue;
      const base = f.kind === 'whoops' ? f.x - 70 : f.x - f.w * 0.42, w = (s[0].length * 13 + 16) / 2;   // ancho en el teléfono parado, donde la letra mínima lo agranda
      const libre = (x) => {
        if (x < 230 || TR.gapAt(x) || Math.abs(Math.round(x / 560) * 560 + 12 - x) < 22) return false;   // tampoco sobre un banderín (uno cada 560)
        const y = TR.groundY(x);
        return !TR.pickups.some((p) => Math.abs(p.x - x) < w + 16 && p.y - y > 28 && p.y - y < 88) && !TR.checkpoints.some((c) => x + w > c.x - 6 && x - w < c.x + 56);
      };
      m.set(f, base - ([0, 90, 110, 130, 155, 180, 210, 250].find((d) => libre(base - d)) || 0));
    }
    return m;
  }

  function drawTrackDecor(S, TR, pal, sx, sy, k, viewX1, viewX2, T) {
    // Postes de madera, banderines de motocross, agaves y reflectores a lo largo del terreno.
    const step = 280;
    const first = Math.max(0, Math.floor(viewX1 / step) * step);
    for (let wx = first; wx <= viewX2 + step; wx += step) {
      if (wx > TR.length + 300 || TR.gapAt(wx)) continue;
      const gy = TR.groundY(wx);
      const x = sx(wx), y = sy(gy);
      const r = hash(wx * 0.013);
      // Banderín de carrera cada dos postes.
      if (Math.round(wx / step) % 2 === 0) {
        const ph = 42 * k;
        ctx.strokeStyle = '#5c3b22'; ctx.lineWidth = Math.max(1.5, 3 * k);
        ctx.beginPath(); ctx.moveTo(x, y + 3 * k); ctx.lineTo(x, y - ph); ctx.stroke();
        const wave = Math.sin(T * 6 + wx * 0.02) * 4 * k;
        // V116.3 · Tela con vuelo y su lado en sombra; antes, un triángulo de un solo color.
        const punta = x + 25 * k, py = y - ph + 7 * k + wave, seno = -wave * 0.55;
        ctx.fillStyle = r < 0.33 ? '#f6bf3c' : r < 0.66 ? '#ef6d2f' : '#e4e8ee';
        ctx.beginPath(); ctx.moveTo(x, y - ph);
        ctx.quadraticCurveTo(x + 12 * k, y - ph + 1 * k + seno, punta, py);
        ctx.quadraticCurveTo(x + 12 * k, y - ph + 13 * k + seno, x, y - ph + 15 * k);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(46,18,30,0.26)';
        ctx.beginPath(); ctx.moveTo(x, y - ph + 8 * k);
        ctx.quadraticCurveTo(x + 12 * k, y - ph + 8.5 * k + seno, punta, py);
        ctx.quadraticCurveTo(x + 12 * k, y - ph + 13 * k + seno, x, y - ph + 15 * k);
        ctx.closePath(); ctx.fill();
      } else if (r > 0.35 && adornosOpt) {
        // Agave azul de Jalisco junto a la pista. V116.3: triángulos planos bajo la moto; solo con «Adornos dibujados».
        ctx.fillStyle = pal.floodlights ? '#32636b' : '#3d7d82';
        for (let b = -2; b <= 2; b++) {
          ctx.beginPath();
          ctx.moveTo(x, y + 2 * k);
          ctx.lineTo(x + b * 9 * k, y - (20 - Math.abs(b) * 3) * k);
          ctx.lineTo(x + b * 4 * k + 3 * k, y + 2 * k);
          ctx.closePath(); ctx.fill();
        }
      }
      /* V83 · Identidad por pista junto a la tierra (procedural, sin arte nuevo):
         Lomas cerca de rancho, Cañón rocas con estratos, Freestyle banderines de fiesta. */
      if (!adornosOpt) { /* V116.2: sin figuras planas sobre el panorama */ }
      else if (TR.id === 'lomas' && Math.round(wx / step) % 2 === 1) {
        ctx.strokeStyle = '#6a4a30'; ctx.lineWidth = Math.max(1.5, 3 * k);
        for (const fx of [34, 74]) { ctx.beginPath(); ctx.moveTo(x + fx * k, y + 2 * k); ctx.lineTo(x + fx * k, y - 26 * k); ctx.stroke(); }
        ctx.lineWidth = Math.max(1, 2 * k);
        ctx.beginPath(); ctx.moveTo(x + 30 * k, y - 20 * k); ctx.lineTo(x + 78 * k, y - 18 * k);
        ctx.moveTo(x + 30 * k, y - 10 * k); ctx.lineTo(x + 78 * k, y - 9 * k); ctx.stroke();
      } else if (TR.id === 'canon' && r > 0.3) {
        const rx = x + 52 * k, rw2 = (26 + r * 22) * k, rh2 = (16 + r * 14) * k;
        ctx.fillStyle = '#7a4630';
        ctx.beginPath(); ctx.ellipse(rx, y - rh2 * 0.4, rw2, rh2, 0, Math.PI, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(46,24,14,0.6)'; ctx.lineWidth = Math.max(1, 2 * k);
        for (let li = 1; li <= 2; li++) {
          ctx.beginPath(); ctx.ellipse(rx, y - rh2 * 0.4, rw2 * (1 - li * 0.22), rh2 * (1 - li * 0.3), 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
        }
      } else if (TR.id === 'freestyle') {
        const x2 = x + 128 * k, y2 = sy(TR.groundY(wx + 128 / Math.max(k, 0.01))) - 44 * k;
        ctx.strokeStyle = 'rgba(240,240,255,0.55)'; ctx.lineWidth = Math.max(1, 1.6 * k);
        ctx.beginPath(); ctx.moveTo(x, y - 44 * k);
        ctx.quadraticCurveTo((x + x2) / 2, Math.max(y, y2) - 26 * k, x2, y2); ctx.stroke();
        for (let bi = 1; bi <= 5; bi++) {
          const bt = bi / 6, bx2 = x + (x2 - x) * bt;
          const by2 = (1 - bt) * (1 - bt) * (y - 44 * k) + 2 * (1 - bt) * bt * (Math.max(y, y2) - 26 * k) + bt * bt * y2;
          ctx.fillStyle = ['#f2c14e', '#e86a4e', '#7ab5c9', '#e86a92'][bi % 4];
          ctx.beginPath(); ctx.moveTo(bx2 - 6 * k, by2); ctx.lineTo(bx2 + 6 * k, by2); ctx.lineTo(bx2, by2 + 11 * k); ctx.closePath(); ctx.fill();
        }
      }
      if (pal.floodlights && Math.round(wx / step) % 4 === 0) {
        // Torre de reflector de estadio nocturno (gradiente unitario en caché).
        const th = 165 * k;
        ctx.strokeStyle = '#475270'; ctx.lineWidth = Math.max(2, 4 * k);
        ctx.beginPath(); ctx.moveTo(x, y + 4 * k); ctx.lineTo(x, y - th); ctx.stroke();
        rr(x - 20 * k, y - th - 11 * k, 40 * k, 14 * k, 3 * k, '#1d2438', '#7f95bd', 1);
        /* V116.3 · El haz era un triángulo de orilla dura y la lámpara una caja apagada: ahora el haz se desvanece a los lados y
           hacia abajo, y se ven sus cuatro focos encendidos. */
        const haz = hazFoco();
        if (haz) {
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(haz, x - 118 * k, y - th - 2 * k, 236 * k, th + 12 * k);
          ctx.restore();
        }
        for (let l = 0; l < 4; l++) {
          ctx.fillStyle = '#fff6cf'; ctx.beginPath(); ctx.arc(x + (l * 9.4 - 14.1) * k, y - th - 4 * k, 3.4 * k, 0, TAU); ctx.fill();
        }
      }
    }

    const lugares = lugarLetreros(TR);
    for (const f of TR.features) {
      const sign = SIGNS[f.kind];
      if (!sign) continue;
      const signX = lugares.get(f);
      if (signX < viewX1 - 80 || signX > viewX2 + 80 || TR.gapAt(signX)) continue;
      const x = sx(signX), y = sy(TR.groundY(signX));
      ctx.font = '900 ' + Math.max(8, Math.round(10 * k)) + 'px system-ui,sans-serif';
      const sw = Math.max(52 * k, ctx.measureText(sign[0]).width + 16 * k);   // V116.3: «RAMPA» tocaba la orilla de su letrero
      ctx.strokeStyle = '#4f331c'; ctx.lineWidth = Math.max(2, 3.2 * k);
      ctx.beginPath(); ctx.moveTo(x, y + 2 * k); ctx.lineTo(x, y - 48 * k); ctx.stroke();
      rr(x - sw / 2, y - 70 * k, sw, 24 * k, 4 * k, sign[1], '#fff2c2', 1.6);
      ctx.fillStyle = '#fff9e6';
      ctx.textAlign = 'center';
      ctx.fillText(sign[0], x, y - 57.4 * k);
    }

    // V83 · Línea de salida ajedrezada sobre la tierra (la cámara ya puede ver antes de ella).
    if (160 >= viewX1 - 40 && 160 <= viewX2 + 40) {
      const x = sx(160), y = sy(TR.groundY(160));
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? '#181c24' : '#ffffff';
        ctx.fillRect(x - 14 * k + i * 7 * k, y + 1 * k, 7 * k, 5 * k);
      }
    }

    // Puntos de control (checkpoints).
    for (const cp of TR.checkpoints) {
      if (cp.x < viewX1 - 80 || cp.x > viewX2 + 80) continue;
      const x = sx(cp.x), y = sy(TR.groundY(cp.x));
      const h = 88 * k;
      ctx.strokeStyle = cp.done ? '#7ff5a2' : '#f2ede4'; ctx.lineWidth = Math.max(2, 4 * k);
      ctx.beginPath(); ctx.moveTo(x, y + 2 * k); ctx.lineTo(x, y - h); ctx.stroke();
      rr(x, y - h, 52 * k, 22 * k, 4 * k, cp.done ? '#1e7844' : '#2a3748', cp.done ? '#9effbc' : '#ffd573', 1.5);
      ctx.fillStyle = '#fff'; ctx.font = '800 ' + Math.max(8, Math.round(9.5 * k)) + 'px system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cp.done ? '✓ CP ' + cp.index : 'CP ' + cp.index, x + 26 * k, y - h + 11.6 * k);
    }

    // Arco de META al final de la pista.
    if (TR.length >= viewX1 - 120 && TR.length <= viewX2 + 120) {
      const x = sx(TR.length), y = sy(TR.groundY(TR.length));
      const ah = 155 * k;
      ctx.fillStyle = '#332419';
      ctx.fillRect(x - 10 * k, y - ah, 10 * k, ah + 8 * k);
      ctx.fillRect(x + 26 * k, y - ah, 10 * k, ah + 8 * k);
      rr(x - 24 * k, y - ah - 28 * k, 74 * k, 32 * k, 6 * k, '#161b26', '#ffd966', 2.2);
      // Cuadros ajedrezados arriba del cartel.
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#181c24';
        ctx.fillRect(x - 20 * k + i * 8.2 * k, y - ah - 25 * k, 8.2 * k, 7 * k);
      }
      ctx.fillStyle = '#ffe580'; ctx.font = '900 ' + Math.max(10, Math.round(13 * k)) + 'px system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★ META ★', x + 13 * k, y - ah - 5 * k);
    }
  }

  /* V102 · Prop protagonista por pista, grande y animado, tras el terreno (nunca sobre la moto):
     Lomas grada con público que salta, Cañón arco de roca con cascada, Freestyle arco inflable
     de meta con pantalla. Se repite cada 1120 u para que se vea en cualquier parada. */
  const VIDA102 = { pistas: 3, props: { lomas: 'grada', canon: 'arco_cascada', freestyle: 'arco_meta' } };
  function drawVida102(S, TR, sx, sy, k, viewX1, viewX2, T) {
    if (!adornosOpt) return;   // V116.2
    const kind = VIDA102.props[TR.id];
    if (!kind) return;
    const step = 1120;
    const first = Math.max(step * 0.6, Math.floor(viewX1 / step) * step + step * 0.6);
    for (let wx = first; wx <= viewX2 + step; wx += step) {
      if (wx > TR.length + 200) continue;
      const x = sx(wx), y = sy(TR.groundY(wx));
      const u = (n) => n * k;
      if (kind === 'grada') {
        ctx.fillStyle = '#7a5a40';
        ctx.beginPath(); ctx.moveTo(x - u(120), y + u(6)); ctx.lineTo(x - u(96), y - u(96)); ctx.lineTo(x + u(96), y - u(96)); ctx.lineTo(x + u(120), y + u(6)); ctx.closePath(); ctx.fill();
        for (let r = 0; r < 4; r++) {
          ctx.fillStyle = r % 2 ? '#8a6a4c' : '#6a4e36';
          ctx.fillRect(x - u(108 - r * 7), y - u(24 + r * 19), u(216 - r * 14), u(17));
        }
        const cols = ['#e84c3d', '#f2c14e', '#4a9ad8', '#7ac74f', '#e86aa8', '#f6efe0'];
        for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) {
          const px = x - u(88 - r * 7) + i * u(22 - r * 1.4);
          const jump = Math.abs(Math.sin(T * 4.4 + i * 1.3 + r * 2)) * u(7);
          const py = y - u(34 + r * 19) - jump;
          ctx.fillStyle = cols[(i + r * 3) % 6];
          ctx.beginPath(); ctx.arc(px, py - u(9), u(6.4), 0, Math.PI * 2); ctx.fill();
          ctx.fillRect(px - u(6), py - u(4), u(12), u(13));
          ctx.strokeStyle = cols[(i + r * 3) % 6]; ctx.lineWidth = Math.max(1.6, u(3.4));
          ctx.beginPath(); ctx.moveTo(px - u(5), py); ctx.lineTo(px - u(13), py - u(12) - jump * 0.6); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(px + u(5), py); ctx.lineTo(px + u(13), py - u(12) - jump * 0.6); ctx.stroke();
        }
        ctx.strokeStyle = '#5a4632'; ctx.lineWidth = u(6);
        for (const dx of [-104, 104]) { ctx.beginPath(); ctx.moveTo(x + u(dx), y - u(84)); ctx.lineTo(x + u(dx), y - u(138)); ctx.stroke(); }
        ctx.fillStyle = '#c0392b';
        ctx.beginPath(); ctx.moveTo(x - u(118), y - u(138)); ctx.lineTo(x, y - u(162)); ctx.lineTo(x + u(118), y - u(138)); ctx.lineTo(x + u(104), y - u(126)); ctx.lineTo(x - u(104), y - u(126)); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
        ctx.font = '900 ' + Math.max(10, u(17)) + 'px system-ui,sans-serif';
        ctx.fillText('RANCHO · LOMAS', x, y - u(132)); ctx.textAlign = 'left';
      } else if (kind === 'arco_cascada') {
        ctx.fillStyle = '#8a4e30';
        ctx.beginPath();
        ctx.moveTo(x - u(118), y + u(8)); ctx.quadraticCurveTo(x - u(118), y - u(150), x, y - u(158));
        ctx.quadraticCurveTo(x + u(118), y - u(150), x + u(118), y + u(8));
        ctx.lineTo(x + u(62), y + u(8)); ctx.quadraticCurveTo(x + u(58), y - u(96), x, y - u(102));
        ctx.quadraticCurveTo(x - u(58), y - u(96), x - u(62), y + u(8)); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(70,38,20,0.65)'; ctx.lineWidth = u(4);
        for (let i = 1; i <= 3; i++) {
          ctx.beginPath();
          ctx.moveTo(x - u(118 - i * 13), y - u(30 + i * 30));
          ctx.quadraticCurveTo(x, y - u(120 + i * 12), x + u(118 - i * 13), y - u(30 + i * 30)); ctx.stroke();
        }
        ctx.fillStyle = '#a86a42';
        ctx.beginPath(); ctx.ellipse(x - u(88), y - u(120), u(30), u(15), -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x + u(86), y - u(108), u(26), u(13), 0.4, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 5; i++) {
          const fx = x - u(24) + i * u(12);
          ctx.strokeStyle = 'rgba(170,230,255,0.85)'; ctx.lineWidth = u(4.4);
          ctx.beginPath(); ctx.moveTo(fx, y - u(100));
          for (let sIdx = 0; sIdx <= 5; sIdx++)
            ctx.lineTo(fx + Math.sin(T * 6 + sIdx * 1.6 + i) * u(3), y - u(100) + sIdx * u(19));
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(120,210,240,0.8)';
        ctx.beginPath(); ctx.ellipse(x, y + u(2), u(46), u(9), 0, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 6; i++) {
          const p = ((T * 0.8 + i * 0.17) % 1);
          ctx.fillStyle = 'rgba(220,245,255,' + (0.75 * (1 - p)).toFixed(2) + ')';
          ctx.beginPath(); ctx.arc(x - u(30) + i * u(12), y - u(6) - p * u(20), u(3 + p * 5), 0, Math.PI * 2); ctx.fill();
        }
      } else {
        for (const dx of [-96, 96]) {
          ctx.fillStyle = '#274b9e';
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x + u(dx - 17), y - u(150), u(34), u(156), u(15)); else ctx.rect(x + u(dx - 17), y - u(150), u(34), u(156));
          ctx.fill();
          ctx.fillStyle = '#f2c14e'; ctx.fillRect(x + u(dx - 17), y - u(96), u(34), u(13));
          ctx.fillRect(x + u(dx - 17), y - u(44), u(34), u(13));
        }
        ctx.fillStyle = '#1c3a7e';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x - u(113), y - u(186), u(226), u(44), u(20)); else ctx.rect(x - u(113), y - u(186), u(226), u(44));
        ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
        ctx.font = '900 ' + Math.max(11, u(21)) + 'px system-ui,sans-serif';
        ctx.fillText('FREESTYLE', x, y - u(156)); ctx.textAlign = 'left';
        for (let i = 0; i < 9; i++) {
          ctx.fillStyle = ['#ffd98a', '#ff9d7a', '#9fe8d8', '#f2b8e6'][i % 4];
          ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(T * 5 + i * 1.2));
          ctx.beginPath(); ctx.arc(x - u(96) + i * u(24), y - u(140), u(5), 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = '#101c2c'; ctx.fillRect(x + u(128), y - u(168), u(96), u(64));
        ctx.fillStyle = '#2a5a8a'; ctx.fillRect(x + u(134), y - u(162), u(84), u(52));
        const bx = x + u(176) + Math.sin(T * 1.8) * u(18), by = y - u(138) - Math.abs(Math.sin(T * 2.6)) * u(14);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = u(4);
        for (const dx of [-15, 15]) { ctx.beginPath(); ctx.arc(bx + u(dx), by, u(8), 0, Math.PI * 2); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(bx - u(15), by); ctx.lineTo(bx, by - u(12)); ctx.lineTo(bx + u(15), by); ctx.stroke();
        ctx.strokeStyle = '#5a4632'; ctx.lineWidth = u(6);
        ctx.beginPath(); ctx.moveTo(x + u(176), y - u(104)); ctx.lineTo(x + u(176), y); ctx.stroke();
      }
    }
  }
  /* V116.3 · Tierra pintada (capas, piedras con luz y sombra) en vez de color liso con rayas y óvalos. Va pegada al mundo,
     con la tinta de cada pista, y encima lleva la luz de la superficie y la sombra de lo hondo. Un solo dibujo grande por
     cuadro en lugar de diez trazos de lado a lado más las piedritas. */
  const TINTA = { afternoon: null, sunset: 'rgb(255,222,212)', twilight: 'rgb(214,190,222)' };
  let tierraCv = null, tierraClave = '';
  const conAlfa = (hex, a) => 'rgba(' + parseInt(hex.slice(1, 3), 16) + ',' + parseInt(hex.slice(3, 5), 16) + ',' + parseInt(hex.slice(5, 7), 16) + ',' + a + ')';
  function tierraTenida(im, TR) {
    const tinta = TINTA[TR.sky];
    if (!tinta || typeof document === 'undefined') return im;
    if (tierraClave !== tinta) {
      tierraClave = tinta;
      tierraCv = tierraCv || document.createElement('canvas'); tierraCv.width = im.naturalWidth; tierraCv.height = im.naturalHeight;
      const x = tierraCv.getContext('2d');
      x.globalCompositeOperation = 'source-over'; x.drawImage(im, 0, 0);
      x.globalCompositeOperation = 'multiply'; x.fillStyle = tinta; x.fillRect(0, 0, tierraCv.width, tierraCv.height);
    }
    return tierraCv;
  }
  /* V116.4 · LA TIERRA POR LOSETAS (cuando dibuja el procesador). Recortar la pintura con la forma de la loma y ponerle
     encima la sombra de lo hondo y seis brochazos de luz costaba 4 ms por cuadro, más que todo lo demás junto. Nada de eso
     cambia: se pinta una vez, pegado al mundo, en pedazos de 256 px, y en cada cuadro se copian los que se ven. Al saltar,
     la cámara se aleja y salen los mismos pedazos, estirados. La sombra de lo hondo, que iba pegada a la pantalla, ahora
     sigue la altura del terreno. */
  const LADO = 256, PASO = 12;
  function tierraPorLosetas(TR, pal, W, H, L, cam, shX, shY) {
    const im = getImg(TIERRA);
    if (!LZ || !imgOk(im)) return false;
    const e = canvas.width / W, K = L.baseK * e, s = L.k / L.baseK, id = TR.lzId || (TR.lzId = 'tierra' + (++tierraSerie));
    const clave = id + '|' + K.toFixed(4) + '|' + TR.sky + (pal.floodlights && fxQual >= 0.62 ? '|luz' : ''), ox = (shX - cam.x * L.k) * e, oy = (L.groundY + shY + cam.y * L.k) * e;
    const suelo = (x) => TR.groundY(x);
    // Altura del terreno sin sus lomas: desde ahí se mide lo hondo.
    const llano = (x) => { const c = TR.lzLlano || (TR.lzLlano = new Map()), i = Math.round(x / 24); let v = c.get(i); if (v === undefined) { let t = 0, n = 0; for (let d = -264; d <= 264; d += 24) if (!TR.gapAt(i * 24 + d)) { t += suelo(i * 24 + d); n++; } v = n ? t / n : 0; c.set(i, v); } return v; };
    // De arriba abajo, en px de la capa: dónde empieza y dónde termina la cresta en este pedazo.
    const cresta = (X, w) => { const c = TR.lzCresta && TR.lzCresta.K === K ? TR.lzCresta : (TR.lzCresta = { K, m: new Map() }), i = Math.round(X / LADO); let v = c.m.get(i); if (!v) { let a = Infinity, b = -Infinity; for (let wx = X / K - 24; wx <= (X + w) / K + 24; wx += PASO) { const y = -suelo(wx) * K; if (y < a) a = y; if (y > b) b = y; } v = [a - 6 * K, b + 8 * K]; c.m.set(i, v); } return v; };
    const pinta = (x, X, Y, w, h) => {
      const src = tierraTenida(im, TR), a = Math.floor((X / K - 90) / PASO) * PASO, b = (X + w) / K + 90, pts = [];
      for (let wx = a; wx <= b; wx += PASO) pts.push([wx, wx * K - X, -suelo(wx) * K - Y]);
      const linea = (dy, sinZanjas) => { x.beginPath(); let abre = true; for (const [wx, px, py] of pts) { if (sinZanjas && TR.gapAt(wx)) { abre = true; continue; } if (abre) { x.moveTo(px, py + dy); abre = false; } else x.lineTo(px, py + dy); } };
      x.save();
      linea(0); x.lineTo(pts[pts.length - 1][1], h + 40); x.lineTo(pts[0][1], h + 40); x.closePath();
      x.fillStyle = pal.dirtMid; x.fill(); x.clip();
      const tw = 900 * K, th = tw * im.naturalHeight / im.naturalWidth, y0 = -420 * K - Y;
      for (let y = y0 + Math.floor(-y0 / th) * th; y < h + 2; y += th) for (let px = Math.floor(X / tw) * tw - X; px < w + 2; px += tw) x.drawImage(src, px, y, tw + 0.6, th + 0.6);
      // Lo hondo se oscurece, por columnas que siguen la altura del terreno.
      const alto = Math.round(292 * K), g = x.createLinearGradient(0, 0, 0, alto);
      g.addColorStop(0, conAlfa(pal.dirtDeep, 0)); g.addColorStop(0.45, conAlfa(pal.dirtDeep, 0.30)); g.addColorStop(1, conAlfa(pal.dirtDeep, 0.78));
      for (let i = 0; i < pts.length - 1; i++) {
        const c1 = Math.round(pts[i][1]), c2 = Math.round(pts[i + 1][1]); if (c2 < 0 || c1 > w) continue;
        const arriba = Math.round(-(llano(pts[i][0] + PASO / 2) + 80) * K - Y);
        if (arriba < h && arriba + alto > 0) { x.save(); x.translate(0, arriba); x.fillStyle = g; x.fillRect(c1, 0, c2 - c1, alto); x.restore(); }
        if (arriba + alto < h) { x.fillStyle = conAlfa(pal.dirtDeep, 0.78); x.fillRect(c1, arriba + alto, c2 - c1, h - arriba - alto); }
      }
      // La capa de arriba recibe la luz.
      x.lineJoin = 'round'; x.strokeStyle = conAlfa(pal.dirtTop, 0.072); linea(0);
      for (const g of [124, 100, 78, 58, 40, 24]) { x.lineWidth = g * K; x.stroke(); }
      if (pal.floodlights && fxQual >= 0.62) for (let wx = Math.floor((X / K - 420) / 520) * 520; wx <= (X + w) / K + 420; wx += 520) {
        if (TR.gapAt(wx)) continue;
        x.save(); x.translate((wx + 160) * K - X, -suelo(wx + 160) * K - Y + 40 * K); x.scale(1, 0.46);
        const l = x.createRadialGradient(0, 0, 8 * K, 0, 0, 240 * K);
        l.addColorStop(0, 'rgba(255,214,150,0.22)'); l.addColorStop(0.5, 'rgba(255,214,150,0.09)'); l.addColorStop(1, 'rgba(255,214,150,0)');
        x.fillStyle = l; x.fillRect(-240 * K, -240 * K, 480 * K, 480 * K); x.restore();
      }
      x.restore();
      // La orilla asoleada y la huella de las llantas.
      x.lineCap = 'round'; x.lineJoin = 'round';
      x.strokeStyle = pal.dirtEdge; x.lineWidth = Math.max(3 * e, 7 * K); linea(1.5 * K, true); x.stroke();
      x.strokeStyle = 'rgba(72,34,14,0.55)'; x.lineWidth = Math.max(1.5 * e, 2.5 * K); linea(6 * K, true); x.stroke();
    };
    const orilla = LZ.capa(clave + '|orilla', LADO, LADO, false), honda = LZ.capa(clave + '|honda', LADO, LADO, true);
    if (!orilla.dentro) {
      orilla.dentro = (X, Y, w, h) => { const [a, b] = cresta(X, w); return Y + h > a && Y < b; };
      honda.dentro = (X, Y, w) => Y >= cresta(X, w)[1];
    }
    for (const c of [honda, orilla]) LZ.ponA(ctx, c, ox, oy, s, 0, 0, canvas.width, canvas.height, pinta);
    return true;
  }
  let tierraSerie = 0;
  function tierraPintada(S, TR, pal, W, H, sx, sy, k, pts) {
    const im = getImg(TIERRA);
    if (!imgOk(im)) return false;
    const src = tierraTenida(im, TR);
    let alto = H;
    for (const p of pts) if (p[2] < alto) alto = p[2];
    alto = Math.max(-4, alto);
    const tw = 900 * k, th = tw * im.naturalHeight / im.naturalWidth;
    const x0 = sx(Math.floor(((pts[0][0]) / 900)) * 900), y0 = sy(420), fin = Math.min(W + 4, pts[pts.length - 1][1]);
    for (let y = y0 + Math.floor((alto - y0) / th) * th; y < H + 2; y += th)
      for (let x = x0; x < fin; x += tw) if (x + tw > -2) ctx.drawImage(src, x, y, tw + 0.6, th + 0.6);
    // Lo hondo se oscurece; la capa de arriba recibe la luz y sigue la forma de la loma.
    const clave = pal.dirtDeep + '|' + H;
    if (GRAD_CACHE.hondoKey !== clave || !GRAD_CACHE.hondo) {
      GRAD_CACHE.hondoKey = clave;
      const g = ctx.createLinearGradient(0, H * 0.34, 0, H);
      g.addColorStop(0, conAlfa(pal.dirtDeep, 0)); g.addColorStop(0.45, conAlfa(pal.dirtDeep, 0.30)); g.addColorStop(1, conAlfa(pal.dirtDeep, 0.78));
      GRAD_CACHE.hondo = g;
    }
    ctx.fillStyle = GRAD_CACHE.hondo; ctx.fillRect(0, Math.max(0, alto), W, H);
    ctx.lineJoin = 'round'; ctx.strokeStyle = conAlfa(pal.dirtTop, 0.072);
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) if (i === 0) ctx.moveTo(pts[i][1], pts[i][2]); else ctx.lineTo(pts[i][1], pts[i][2]);
    for (const g of [124, 100, 78, 58, 40, 24]) { ctx.lineWidth = g * k; ctx.stroke(); }   // seis pasos chicos: con tres se veían escalones en la cresta
    return true;
  }

  function drawTerrain(S, TR, pal, W, H, sx, sy, k, viewX1, viewX2, T, porLosetas) {
    const step = 12;
    const xStart = Math.floor(viewX1 / step) * step - step;
    const xEnd = viewX2 + step * 2;

    // 1. Zanjas / barrancos (fondo rocoso oscuro antes de la tierra).
    if (!GRAD_CACHE.gap) {
      const dg = ctx.createLinearGradient(0, 0, 0, 180);
      dg.addColorStop(0, '#2a1812'); dg.addColorStop(1, '#090606');
      GRAD_CACHE.gap = dg;
    }
    for (const g of TR.gaps) {
      if (g.x2 < xStart || g.x1 > xEnd) continue;
      const gx1 = sx(g.x1), gx2 = sx(g.x2), topY = sy(Math.max(TR.groundY(g.x1 - 24), TR.groundY(g.x2 + 24)));
      const gh = Math.max(20, H - topY + 20);
      ctx.save();
      ctx.translate(0, topY);
      ctx.scale(1, gh / 180);
      ctx.fillStyle = GRAD_CACHE.gap; ctx.fillRect(gx1 - 6 * k, 0, gx2 - gx1 + 12 * k, 180);
      ctx.restore();
      // Postes de precaución en ambos bordes de la zanja.
      for (const edgeX of [g.x1 - 12, g.x2 + 12]) {
        const px = sx(edgeX), py = sy(TR.groundY(edgeX));
        rr(px - 4 * k, py - 26 * k, 8 * k, 28 * k, 2 * k, '#ff5c40', '#fff4d4', 1);
      }
      /* V83 · Chevrones de aviso sobre ambos bordes (apuntan a la zanja, laten suave):
         la zanja se lee de lejos, no solo cuando ya estás encima. */
      const bob = Math.sin(T * 5) * 2.5 * k;
      for (const [edgeX, dir] of [[g.x1 - 26, 1], [g.x2 + 26, -1]]) {
        const px = sx(edgeX), py = sy(TR.groundY(edgeX)) - 44 * k + bob;
        for (let ci = 0; ci < 3; ci++) {
          ctx.strokeStyle = ci === 1 ? '#ffffff' : '#ff5c40';
          ctx.lineWidth = Math.max(2, 3.4 * k); ctx.lineCap = 'round';
          const ox = px + dir * ci * 11 * k;
          ctx.beginPath();
          ctx.moveTo(ox - dir * 6 * k, py - 8 * k); ctx.lineTo(ox + dir * 4 * k, py); ctx.lineTo(ox - dir * 6 * k, py + 8 * k);
          ctx.stroke();
        }
      }
    }

    // 2. Cuerpo esculpido de las montañas de tierra (polígono continuo con estratos).
    ctx.beginPath();
    let started = false;
    const pts = [];
    for (let wx = xStart; wx <= xEnd; wx += step) {
      const gy = TR.groundY(wx);
      const x = sx(wx), y = sy(gy);
      pts.push([wx, x, y, gy]);
      if (!started) { ctx.moveTo(x, H + 40); ctx.lineTo(x, y); started = true; }
      else ctx.lineTo(x, y);
    }
    const yaEsta = porLosetas ? porLosetas() : false;
    if (pts.length) {
      if (!yaEsta) {
      ctx.lineTo(pts[pts.length - 1][1], H + 40);
      ctx.closePath();
      const dKey = pal.dirtTop + '|' + H;
      if (GRAD_CACHE.dirtKey !== dKey || !GRAD_CACHE.dirt) {
        GRAD_CACHE.dirtKey = dKey;
        const fill = ctx.createLinearGradient(0, H * 0.25, 0, H);
        fill.addColorStop(0, pal.dirtTop);
        fill.addColorStop(0.26, pal.dirtMid);
        fill.addColorStop(1, pal.dirtDeep);
        GRAD_CACHE.dirt = fill;
      }
      ctx.fillStyle = GRAD_CACHE.dirt; ctx.fill();

      // Estratos de tierra compactada y piedritas dentro de las montañas.
      ctx.save();
      ctx.clip();
      const pintada = tierraPintada(S, TR, pal, W, H, sx, sy, k, pts);
      if (!pintada) {
      /* V116.2 · Estratos más suaves de fábrica (la 67 los tenía tenues); con adornos, los marcados de la V110. */
      const estratoOsc = adornosOpt ? 'rgba(42,18,8,0.34)' : 'rgba(42,18,8,0.20)', estratoCla = adornosOpt ? 'rgba(255,205,150,0.20)' : 'rgba(255,205,150,0.07)';
      ctx.strokeStyle = estratoOsc;   // V110 estratos legibles: la masa de tierra era plana en captura
      ctx.lineWidth = Math.max(2, 5 * k);
      for (let band = 1; band <= 5; band++) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const [wx, x, y] = pts[i];
          const by = y + band * 36 * k + Math.sin(wx * 0.015 + band) * 8 * k;
          if (i === 0) ctx.moveTo(x, by); else ctx.lineTo(x, by);
        }
        ctx.stroke();
        ctx.strokeStyle = estratoCla;   // filo claro bajo cada estrato (luz de la hora)
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const [wx, x, y] = pts[i];
          const by = y + band * 36 * k + 6 * k + Math.sin(wx * 0.015 + band) * 8 * k;
          if (i === 0) ctx.moveTo(x, by); else ctx.lineTo(x, by);
        }
        ctx.stroke();
        ctx.strokeStyle = estratoOsc;
      }
      // V110 surcos de llanta bajando el talud y matas de pasto seco en la cara.
      ctx.lineWidth = Math.max(1.5, 3 * k);
      if (adornosOpt) for (let wx = Math.floor(xStart / 150) * 150; wx <= xEnd; wx += 150) {   // V116.2: se leían como grietas con pasto flotando dentro de la tierra
        if (TR.gapAt(wx)) continue;
        const r3 = hash(wx * 0.21), gx = sx(wx + r3 * 60), gy2 = sy(TR.groundY(wx));
        ctx.strokeStyle = 'rgba(52,24,10,0.30)';
        ctx.beginPath(); ctx.moveTo(gx, gy2 + 10 * k);
        ctx.quadraticCurveTo(gx + 18 * k, gy2 + 60 * k, gx + 8 * k, gy2 + 118 * k); ctx.stroke();
        ctx.strokeStyle = 'rgba(150,160,90,0.55)'; ctx.lineWidth = Math.max(1.2, 2 * k);
        for (let l = -2; l <= 2; l++) { ctx.beginPath(); ctx.moveTo(gx + 40 * k, gy2 + 26 * k); ctx.lineTo(gx + (40 + l * 5) * k, gy2 + 12 * k); ctx.stroke(); }
        ctx.lineWidth = Math.max(1.5, 3 * k);
      }
      // Piedras y texturas deterministas dentro del talud.
      const rStep = 64;
      for (let wx = Math.floor(xStart / rStep) * rStep; wx <= xEnd; wx += rStep) {
        if (TR.gapAt(wx)) continue;
        const r1 = hash(wx * 0.07), r2 = hash(wx * 0.13);
        const rx = sx(wx + (r1 - 0.5) * 32), ry = sy(TR.groundY(wx)) + (20 + r2 * 95) * k;
        ctx.fillStyle = r1 > 0.5 ? (adornosOpt ? 'rgba(255,210,160,0.30)' : 'rgba(255,210,160,0.16)') : (adornosOpt ? 'rgba(30,12,4,0.40)' : 'rgba(30,12,4,0.22)');   // V110 piedras legibles
        ctx.beginPath(); ctx.ellipse(rx, ry, (5 + r1 * 8) * k, (3 + r2 * 4) * k, r1, 0, TAU); ctx.fill();
      }
      }
      /* V99 · Charcos de luz de los reflectores sobre la cara de la tierra
         (solo freestyle nocturno): el parque se lee iluminado y la masa de
         tierra deja de ser un bloque oscuro; tras la cresta, sin tapar la
         zona de aterrizaje ni los controles. Calidad baja los omite. */
      if (pal.floodlights && fxQual >= 0.62) {
        for (let wx = Math.floor(xStart / 520) * 520; wx <= xEnd; wx += 520) {
          if (TR.gapAt(wx)) continue;
          const px = sx(wx + 160), py = sy(TR.groundY(wx + 160)) + 40 * k;
          /* V116.3 · El círculo de luz se recortaba en una elipse y dejaba una orilla redonda en la tierra: el degradado se
             aplasta con la elipse y llega a cero justo en su borde. */
          ctx.save(); ctx.translate(px, py); ctx.scale(1, 0.46);
          const g = ctx.createRadialGradient(0, 0, 8 * k, 0, 0, 240 * k);
          g.addColorStop(0, 'rgba(255,214,150,0.22)'); g.addColorStop(0.5, 'rgba(255,214,150,0.09)');
          g.addColorStop(1, 'rgba(255,214,150,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(0, 0, 240 * k, 0, TAU); ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();

      // Capa superior soleada de terracería (marca con total nitidez dónde pisa la llanta).
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = pal.dirtEdge; ctx.lineWidth = Math.max(3, 7 * k);
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const [wx, x, y] = pts[i];
        if (TR.gapAt(wx)) continue;
        const prevGap = i > 0 && TR.gapAt(pts[i - 1][0]);
        if (i === 0 || prevGap) ctx.moveTo(x, y + 1.5 * k); else ctx.lineTo(x, y + 1.5 * k);
      }
      ctx.stroke();

      // Huella oscura de rodadura sobre la cresta de tierra.
      ctx.strokeStyle = 'rgba(72,34,14,0.55)'; ctx.lineWidth = Math.max(1.5, 2.5 * k);
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const [wx, x, y] = pts[i];
        if (TR.gapAt(wx)) continue;
        const prevGap = i > 0 && TR.gapAt(pts[i - 1][0]);
        if (i === 0 || prevGap) ctx.moveTo(x, y + 6 * k); else ctx.lineTo(x, y + 6 * k);
      }
      ctx.stroke();
      }

      /* V83 · Labio de despegue resaltado (rampa/mega/mesa): el punto exacto donde la
         moto sale volando brilla sobre la cresta. */
      ctx.lineCap = 'round';
      for (const f of TR.features) {
        if (f.kind !== 'ramp' && f.kind !== 'mega' && f.kind !== 'tabletop') continue;
        const lipX = f.kind === 'tabletop' ? f.x + ((f.r2 || 0.68) - 0.5) * f.w : f.x + ((f.peak || 0.54) - 0.5) * f.w;
        if (lipX < viewX1 - 60 || lipX > viewX2 + 60) continue;
        ctx.strokeStyle = 'rgba(255,243,176,' + (0.55 + 0.3 * Math.sin(T * 6)).toFixed(2) + ')';
        ctx.lineWidth = Math.max(2.5, 4.5 * k);
        ctx.beginPath();
        for (let wx = lipX - 48; wx <= lipX + 8; wx += 8) {
          const x = sx(wx), y = sy(TR.groundY(wx)) - 2 * k;
          if (wx === lipX - 48) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    // 3. Charcos de lodo en terracería.
    for (const m of TR.mud) {
      if (m.x2 < viewX1 || m.x1 > viewX2) continue;
      ctx.strokeStyle = '#472a16'; ctx.lineWidth = Math.max(5, 11 * k); ctx.lineCap = 'round';
      ctx.beginPath();
      for (let wx = m.x1; wx <= m.x2; wx += 14) {
        const x = sx(wx), y = sy(TR.groundY(wx)) + 2 * k;
        if (wx === m.x1) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(145,105,70,0.45)'; ctx.lineWidth = Math.max(2, 3 * k);
      ctx.stroke();
      // V83 · Burbujas y brillo húmedo: el lodo se distingue de la tierra seca de un vistazo.
      ctx.fillStyle = 'rgba(190,150,105,0.75)';
      for (let wx = m.x1 + 18; wx <= m.x2 - 10; wx += 34) {
        const bx2 = sx(wx + hash(wx * 0.31) * 14), by2 = sy(TR.groundY(wx)) - 1 * k;
        ctx.beginPath(); ctx.ellipse(bx2, by2, (4 + hash(wx) * 4) * k, 2.2 * k, 0, 0, TAU); ctx.fill();
      }
    }

    // 4. Bandas turbo (boost pads) con flechas animadas sobre la tierra.
    for (const bx of TR.boostPads) {
      if (bx < viewX1 - 80 || bx > viewX2 + 80) continue;
      const x = sx(bx), y = sy(TR.groundY(bx)), ang = TR.slopeAngle(bx);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(ang);
      // V83 · Resplandor bajo la banda turbo (se ve antes de pisarla).
      ctx.fillStyle = 'rgba(255,176,56,' + (0.16 + 0.08 * Math.sin(T * 7 + bx)).toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(0, 0, 46 * k, 11 * k, 0, 0, TAU); ctx.fill();
      rr(-32 * k, -4 * k, 64 * k, 9 * k, 3 * k, '#291a10', '#ffd052', 1.4);
      const ph = (T * 5) % 1;
      for (let i = -1; i <= 1; i++) {
        const cx = (i * 18 + ph * 10 - 5) * k;
        ctx.fillStyle = i === 1 ? '#fff7b8' : '#ffae38';
        ctx.beginPath(); ctx.moveTo(cx - 5 * k, -3 * k); ctx.lineTo(cx + 4 * k, 0.5 * k); ctx.lineTo(cx - 5 * k, 4 * k); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawPickups(S, TR, sx, sy, k, viewX1, viewX2, T) {
    for (const pk of TR.pickups) {
      if (pk.got || pk.x < viewX1 - 40 || pk.x > viewX2 + 40) continue;
      const x = sx(pk.x), y = sy(pk.y + Math.sin(T * 4.5 + pk.id) * 6);
      if (pk.kind === 'gem') {
        const r = 11 * k;
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = 'rgba(120,245,255,0.28)';
        ctx.beginPath(); ctx.arc(0, 0, r * 1.5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#7bf5ff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.2, 1.8 * k);
        ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.78, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.78, 0); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
      } else if (pk.kind === 'nitro') {
        const r = 13 * k;
        ctx.save(); ctx.translate(x, y);
        ctx.fillStyle = 'rgba(255,175,65,0.32)'; ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, TAU); ctx.fill();
        rr(-9 * k, -13 * k, 18 * k, 26 * k, 5 * k, '#ff7a29', '#fff0b3', 1.8);
        ctx.fillStyle = '#fff9d6'; ctx.font = '900 ' + Math.max(9, Math.round(12 * k)) + 'px system-ui,sans-serif';
        ctx.textAlign = 'center'; ctx.fillText('✦', 0, 4 * k);
        ctx.restore();
      }
    }
  }

  function drawGatesAndObstacles(S, TR, sx, sy, k, viewX1, viewX2, T) {
    // Aros de acrobacia aéreos
    for (const g of (TR.gates || [])) {
      if (g.x < viewX1 - 80 || g.x > viewX2 + 80) continue;
      const x = sx(g.x), y = sy(g.y);
      const rx = 14 * k, ry = g.r * k;
      ctx.save();
      ctx.translate(x, y);
      if (g.hit) ctx.globalAlpha = 0.28;
      ctx.strokeStyle = g.hit ? '#7dffb3' : (Math.floor(T * 8) % 2 ? '#ffe066' : '#58f2b0');
      ctx.lineWidth = Math.max(3, 5.5 * k);
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, 2 * k);
      ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.72, ry * 0.85, 0, 0, TAU); ctx.stroke();
      if (!g.hit) {
        ctx.fillStyle = '#fff5b8'; ctx.font = '900 ' + Math.max(8, Math.round(9.5 * k)) + 'px system-ui,sans-serif';
        ctx.textAlign = 'center'; ctx.fillText('★ ARO', 0, -ry - 6 * k);
      }
      ctx.restore();
    }
    // Pacas de paja y barriles rompibles
    for (const ob of (TR.obstacles || [])) {
      if (ob.hit || ob.x < viewX1 - 60 || ob.x > viewX2 + 60) continue;
      const x = sx(ob.x), y = sy(ob.y);
      ctx.save();
      ctx.translate(x, y);
      if (ob.kind === 'hay') {
        rr(-18 * k, -26 * k, 36 * k, 26 * k, 4 * k, '#e8b948', '#8f5f1e', 1.6);
        ctx.strokeStyle = '#9c6822'; ctx.lineWidth = 1.6 * k;
        ctx.beginPath(); ctx.moveTo(-16 * k, -17 * k); ctx.lineTo(16 * k, -17 * k);
        ctx.moveTo(-16 * k, -9 * k); ctx.lineTo(16 * k, -9 * k); ctx.stroke();
      } else {
        rr(-13 * k, -30 * k, 26 * k, 30 * k, 3 * k, '#b5462b', '#4d1b0f', 1.6);
        ctx.fillStyle = '#ffd24d'; ctx.fillRect(-12 * k, -18 * k, 24 * k, 5 * k);
      }
      ctx.restore();
    }
  }

  function drawRivals(S, TR, sx, sy, k, viewX1, viewX2, T) {
    for (const r of (S.rivals || [])) {
      if (r.x < viewX1 - 120 || r.x > viewX2 + 120) continue;
      const bx = sx(r.x), by = sy(r.y);
      const groundAt = TR.gapAt(r.x) ? -200 : TR.groundY(r.x);
      const alt = Math.max(0, r.y - groundAt);
      if (!TR.gapAt(r.x) && alt < 300) {
        const shScale = Math.max(0.3, 1 - alt / 350);
        ctx.fillStyle = 'rgba(18,10,5,' + (0.35 * shScale).toFixed(2) + ')';
        ctx.beginPath(); ctx.ellipse(bx, sy(groundAt) + 2 * k, 40 * k * shScale, 6 * k * shScale, 0, 0, TAU); ctx.fill();
      }
      const rivalSprite = RIVAL_CROSS[r.sprite];
      const rivalIm = rivalSprite ? getImg(rivalSprite) : null;
      const hasRivalSprite = imgOk(rivalIm);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(r.angle || 0);
      if (hasRivalSprite) {
        let fi = RIVAL_CROSS_FRAMES.ride;
        if (r.crashT > 0) fi = RIVAL_CROSS_FRAMES.crash;
        else if (r.air) fi = r.vy > 25 ? RIVAL_CROSS_FRAMES.wheelie : RIVAL_CROSS_FRAMES.air;
        else if ((r.angle || 0) < -0.28) fi = RIVAL_CROSS_FRAMES.wheelie;
        const [fx, fy] = RIVAL_CROSS_FRAMES.frames[fi];
        const [cw, ch] = RIVAL_CROSS_FRAMES.cell, [ax, ay] = RIVAL_CROSS_FRAMES.anchor;
        const sc = 0.42 * k;
        ctx.drawImage(rivalIm, fx, fy, cw, ch, -ax * sc, -ay * sc, cw * sc, ch * sc);
      } else {
        // Respaldo vectorial mientras cargan los atlas o si un recurso falta.
        for (const wx of [-24 * k, 24 * k]) {
          ctx.fillStyle = '#181c22'; ctx.beginPath(); ctx.arc(wx, -12 * k, 12.5 * k, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#9aa8ba'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.arc(wx, -12 * k, 6.5 * k, 0, TAU); ctx.stroke();
        }
        rr(-26 * k, -31 * k, 50 * k, 12 * k, 5 * k, r.bike, '#fff4d4', 1.3);
        ctx.fillStyle = '#202632'; ctx.fillRect(-6 * k, -23 * k, 18 * k, 8 * k);
        ctx.fillStyle = r.jersey;
        ctx.beginPath(); ctx.ellipse(-4 * k, -42 * k, 11 * k, 13 * k, 0.25, 0, TAU); ctx.fill();
        ctx.fillStyle = r.helmet;
        ctx.beginPath(); ctx.arc(4 * k, -55 * k, 8.5 * k, 0, TAU); ctx.fill();
        ctx.fillStyle = '#101520'; ctx.fillRect(6 * k, -58 * k, 6 * k, 4.5 * k);
      }
      ctx.restore();
      // Etiqueta de dorsal rival
      const badgeTop = by - (hasRivalSprite ? 102 : 78) * k;
      rr(bx - 18 * k, badgeTop, 36 * k, 15 * k, 3 * k, 'rgba(12,18,30,0.84)', r.bike, 1);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 ' + Math.max(8, Math.round(9 * k)) + 'px system-ui,sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('#' + r.num, bx, badgeTop + 11 * k);
    }
    ctx.textAlign = 'left';
  }


  /* V115 · Sombras azuladas en el aire del Cross: pool fijo de 20 fantasmas de la moto en coordenadas
     del mundo, silueta azul cacheada de la hoja; calma las apaga y la calidad baja las espacia. */
  const XTRAIL_N = 20, xTrail = [];
  for (let i = 0; i < XTRAIL_N; i++) xTrail.push({ on: false, x: 0, y: 0, angle: 0, fx: 0, fy: 0, age: 0, life: 0.4, seq: 0 });
  let xTrailHead = 0, xTrailSeq = 0, xTrailSpawned = 0, xTrailLastT = -1, xTrailNextAt = 0, xSil = null;
  function crossSilhouette(im) {
    if (xSil && xSil.src === im.src) return xSil.c;
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = '#1d6fff'; x.fillRect(0, 0, c.width, c.height);
    xSil = { src: im.src, c }; return c;
  }
  function drawCrossTrail(S, sx, sy, k, T) {
    let dt = xTrailLastT < 0 ? 0 : T - xTrailLastT; xTrailLastT = T;
    if (!(dt >= 0) || dt > 0.5) { for (const g of xTrail) g.on = false; return; }
    dt = Math.min(dt, 0.05);
    const im = getImg(MOTO_CROSS.src); if (!imgOk(im)) return;
    const sil = crossSilhouette(im), [cw, ch] = MOTO_CROSS.cell, [ax, ay] = MOTO_CROSS.anchor, sc = 0.56 * k;
    let lastSeq = 0;
    for (let pass = 0; pass < XTRAIL_N; pass++) {
      let g = null;
      for (const c of xTrail) if (c.on && c.seq > lastSeq && (!g || c.seq < g.seq)) g = c;
      if (!g) break; lastSeq = g.seq;
      g.age += dt; const kk = 1 - g.age / g.life;
      if (kk <= 0) { g.on = false; continue; }
      ctx.save(); ctx.globalAlpha = 0.5 * kk * kk + 0.07 * kk;
      ctx.translate(sx(g.x), sy(g.y)); ctx.rotate(g.angle);
      ctx.drawImage(sil, g.fx, g.fy, cw, ch, -ax * sc, -ay * sc, cw * sc, ch * sc);
      ctx.restore();
    }
  }
  function captureCrossTrail(S, T, fx, fy) {
    const P = S.P;
    if (calmOpt || P.grounded || P.crashT > 0 || cinematicActive() || T < xTrailNextAt) return;
    xTrailNextAt = T + (fxQual >= 0.85 ? 0.055 : fxQual >= 0.62 ? 0.07 : 0.1);
    const g = xTrail[xTrailHead]; xTrailHead = (xTrailHead + 1) % XTRAIL_N;
    g.on = true; g.x = P.x; g.y = P.y; g.angle = P.angle; g.fx = fx; g.fy = fy;
    g.age = 0; g.life = fxQual >= 0.62 ? 0.6 : 0.42; g.seq = ++xTrailSeq; xTrailSpawned++;
  }
  function crossTrailStats() { let active = 0; for (const g of xTrail) if (g.on) active++; return { active, spawned: xTrailSpawned, pool: XTRAIL_N, calm: calmOpt, q: fxQual }; }

  function drawBike(S, TR, sx, sy, k, T) {
    const P = S.P;
    drawCrossTrail(S, sx, sy, k, T);   // V115: sombras azuladas tras la moto en el aire
    const bx = sx(P.x), by = sy(P.y);
    const groundAt = TR.gapAt(P.x) ? -200 : TR.groundY(P.x);
    const alt = Math.max(0, P.y - groundAt);

    // Sombra suave sobre la tierra (indica qué tan alto vuela Sofía).
    if (!TR.gapAt(P.x) && alt < 380) {
      const shScale = Math.max(0.28, 1 - alt / 420);
      ctx.save();
      ctx.translate(sx(P.x), sy(groundAt) + 2 * k);
      ctx.rotate(TR.slopeAngle(P.x));
      ctx.fillStyle = 'rgba(18,10,5,' + (0.42 * shScale).toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(0, 0, 52 * k * shScale, 8 * k * shScale, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // Arco de ayuda de inclinación cuando gira mucho en el aire (muestra la zona verde de aterrizaje limpio).
    if (!P.grounded && alt > 48 && Math.abs(P.angle) > 0.45 && P.crashT <= 0) {
      const landAng = TR.gapAt(P.x) ? 0 : TR.slopeAngle(P.x);
      ctx.save();
      ctx.translate(bx, by - 28 * k);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 3 * k;
      ctx.beginPath(); ctx.arc(0, 0, 54 * k, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(130,255,165,0.68)'; ctx.lineWidth = 4 * k;
      ctx.beginPath(); ctx.arc(0, 0, 54 * k, landAng - 0.55 - Math.PI / 2, landAng + 0.55 - Math.PI / 2); ctx.stroke();
      const tipX = Math.sin(P.angle) * 54 * k, tipY = -Math.cos(P.angle) * 54 * k;
      ctx.fillStyle = '#ffe566'; ctx.beginPath(); ctx.arc(tipX, tipY, 4.5 * k, 0, TAU); ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(P.angle);
    /* V88 · Fundido de la reaparición: en la zanja se desvanece entre el polvo (últimos
       0,3 s de la secuencia) y en la pista entra con fundido breve ya rodando. */
    if (S.ditch && P.crashT > 0 && P.crashT <= 0.3) ctx.globalAlpha = 0.15 + 0.85 * (P.crashT / 0.3);
    else if (P.respawnFadeT > 0) ctx.globalAlpha = Math.max(0.55, 1 - 0.45 * (P.respawnFadeT / 0.28));
    // V63.2 · Horquilla: la compresión (P.suspX, u) aplasta la moto desde el punto de contacto (las llantas no se
    // hunden en la tierra) y el rebote la estira. Se aplica en el marco de la moto para que siga la pendiente.
    const sX = typeof P.suspX === 'number' ? Math.max(-7, Math.min(20, P.suspX)) : P.susp * 10;
    if (sX) ctx.scale(1 + sX * 0.003, 1 - sX * 0.0075);

    // Transformación acrobática para LÁTIGO (tailwhip) o efecto visual de trucos en el aire.
    const trickFrac = P.trickT > 0 && P.trickDur > 0 ? Math.sin((P.trickT / P.trickDur) * Math.PI) : 0;
    if (P.trick === 'whip') {
      ctx.scale(1 - 0.34 * trickFrac, 1 + 0.08 * trickFrac);
    }

    // Aura de trucos acrobáticos y calor dorado por encadenar 2+ trucos o Súper Combo Triple en el aire.
    if (!P.grounded && ((P.airTricks && P.airTricks.length >= 2) || (P.airMult || 1) >= 3)) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const superCombo = (P.airMult || 1) >= 3 || (P.airTricks && P.airTricks.length >= 3);
      const pulse = 0.55 + 0.35 * Math.sin(T * 14);
      ctx.strokeStyle = superCombo ? 'rgba(255,196,60,' + pulse.toFixed(2) + ')' : 'rgba(255,232,120,' + (pulse * 0.65).toFixed(2) + ')';
      ctx.lineWidth = (superCombo ? 4.2 : 2.5) * k;
      ctx.beginPath(); ctx.ellipse(0, -28 * k, 52 * k, 32 * k, 0, 0, TAU); ctx.stroke();
      if (superCombo) {
        ctx.strokeStyle = 'rgba(110,242,255,' + (pulse * 0.72).toFixed(2) + ')';
        ctx.lineWidth = 2.2 * k;
        ctx.beginPath(); ctx.ellipse(0, -28 * k, 62 * k, 38 * k, 0, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }
    if (P.trick && trickFrac > 0.05) {
      ctx.save();
      const col = P.trick === 'superman' ? 'rgba(90,235,255,' : P.trick === 'nohander' ? 'rgba(255,222,110,' : P.trick === 'whip' ? 'rgba(255,148,70,' : 'rgba(175,255,115,';
      ctx.strokeStyle = col + (0.7 * trickFrac).toFixed(2) + ')';
      ctx.lineWidth = 3.5 * k;
      ctx.beginPath(); ctx.arc(0, -34 * k, (44 + 14 * trickFrac) * k, 0, TAU); ctx.stroke();
      if (P.trick === 'superman') {
        for (let i = 0; i < 4; i++) {
          ctx.strokeStyle = 'rgba(120,245,255,' + (0.55 * trickFrac).toFixed(2) + ')';
          ctx.beginPath(); ctx.moveTo(-25 * k, (-45 + i * 11) * k); ctx.lineTo((-72 - i * 8) * k, (-43 + i * 11) * k); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Llama de nitro detrás del escape.
    if (P.boostT > 0 && P.crashT <= 0) {
      const fl = (32 + Math.sin(T * 55) * 10) * k;
      const fg = ctx.createLinearGradient(-46 * k, -16 * k, -46 * k - fl, -16 * k);
      fg.addColorStop(0, '#fff7bd'); fg.addColorStop(0.45, '#ff882e'); fg.addColorStop(1, 'rgba(255,70,20,0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.moveTo(-42 * k, -23 * k); ctx.lineTo(-42 * k - fl, -16 * k); ctx.lineTo(-42 * k, -9 * k); ctx.closePath(); ctx.fill();
    }

    // V85 · Cinemática de llegada: frame de la hoja intro en el mismo ancla/escala que el gameplay.
    // Si la hoja no cargó, se salta sola y entra directo el sprite de juego (fallback).
    if (cinematicActive()) {
      const fb = cinePhase === 'flashback';
      const sheet = fb ? CROSS_FLASHBACK : CROSS_INTRO;
      const cineIm = getImg(sheet.src);
      const fi = fb ? flashbackFrameAt(cineElapsed()) : introFrameAt(cineElapsed());
      if (imgOk(cineIm) && fi >= 0) {
        const [cw, ch] = sheet.cell, [ax, ay] = sheet.anchor;
        const sc = (fb ? 0.82 : 0.56) * k;   // flashback más grande para leer la historia; ancla/pies igual
        ctx.drawImage(cineIm, fi * cw, 0, cw, ch, -ax * sc, -ay * sc, cw * sc, ch * sc);
        ctx.restore();
        return;
      }
      // La hoja puede venir en camino (precarga): se espera un respiro antes de rendirse.
      if (cineElapsed() > 1.5) skipCinematic();
      else { ctx.restore(); return; }
    }

    // Sprite principal de Sofía en la moto de cross (con respaldo a la moto azul si aún carga).
    const crossIm = getImg(MOTO_CROSS.src);
    const im = getImg(SOFIA_MOTO.src);
    if (imgOk(crossIm)) {
      if (!crossPrevGrounded && P.grounded && P.crashT <= 0) crossLandT = 0.22;
      crossPrevGrounded = P.grounded;
      crossLandT = Math.max(0, crossLandT - 1 / 60);
      let fi = MOTO_CROSS.ride;
      if (P.crashT > 0) fi = P.crashT > 0.45 ? MOTO_CROSS.crash : MOTO_CROSS.recover;
      else if (P.wheelieT > 0.04) fi = MOTO_CROSS.wheelie;
      else if (!P.grounded) fi = P.angle < -0.35 ? MOTO_CROSS.wheelie : (P.vy > 260 ? MOTO_CROSS.takeoff : MOTO_CROSS.air);
      else if (crossLandT > 0) fi = MOTO_CROSS.land;
      else if (P.boostT > 0 || P.vx > 520) fi = MOTO_CROSS.accel;
      const [fx, fy] = MOTO_CROSS.frames[fi];
      const [cw, ch] = MOTO_CROSS.cell, [ax, ay] = MOTO_CROSS.anchor;
      const sc = 0.56 * k;
      const vib = P.grounded && P.vx > 80 ? Math.sin(T * 36) * 1.1 * k : 0;
      captureCrossTrail(S, T, fx, fy);
      ctx.drawImage(crossIm, fx, fy, cw, ch, -ax * sc, -ay * sc + vib, cw * sc, ch * sc);

      // Luna y Morita animadas en la parte trasera de la moto de cross.
      const hop = P.trick === 'nohander' ? -18 * trickFrac * k : Math.abs(Math.sin(T * 9)) * 2.5 * k;
      const luna = getImg(LUNA), morita = getImg(MORITA);
      if (imgOk(luna)) ctx.drawImage(luna, -60 * k, -58 * k - hop, 24 * k, 24 * k);
      if (imgOk(morita)) ctx.drawImage(morita, -44 * k, -55 * k - hop * 0.85, 22 * k, 22 * k);
    } else if (imgOk(im)) {
      let fi = SOFIA_MOTO.ride[Math.floor(T * 10) % SOFIA_MOTO.ride.length];
      if (P.crashT > 0) fi = SOFIA_MOTO.crash;
      else if (P.boostT > 0) fi = SOFIA_MOTO.boost[Math.floor(T * 16) % SOFIA_MOTO.boost.length];
      else if (P.wheelieT > 0.05) fi = SOFIA_MOTO.wheelie[Math.floor(T * 8) % SOFIA_MOTO.wheelie.length];
      else if (!P.grounded) fi = P.angle < -0.25 ? SOFIA_MOTO.wheelie[0] : SOFIA_MOTO.air;
      else if (P.vx > 420) fi = SOFIA_MOTO.fast[Math.floor(T * 12) % SOFIA_MOTO.fast.length];

      const [fx, fy] = SOFIA_MOTO.frames[fi];
      const [cw, ch] = SOFIA_MOTO.cell, [ax, ay] = SOFIA_MOTO.anchor;
      const sc = 0.64 * k;
      ctx.drawImage(im, fx, fy, cw, ch, -ax * sc, -ay * sc, cw * sc, ch * sc);

      const hop = P.trick === 'nohander' ? -18 * trickFrac * k : Math.abs(Math.sin(T * 9)) * 2.5 * k;
      const luna = getImg(LUNA), morita = getImg(MORITA);
      if (imgOk(luna)) ctx.drawImage(luna, -56 * k, -52 * k - hop, 24 * k, 24 * k);
      if (imgOk(morita)) ctx.drawImage(morita, -40 * k, -49 * k - hop * 0.85, 22 * k, 22 * k);
    } else {
      // Respaldo vectorial limpio si la imagen aún carga.
      ctx.fillStyle = '#1d2733';
      ctx.beginPath(); ctx.arc(-28 * k, -14 * k, 15 * k, 0, TAU); ctx.arc(28 * k, -14 * k, 15 * k, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffd56b'; ctx.lineWidth = 2.5 * k;
      ctx.beginPath(); ctx.arc(-28 * k, -14 * k, 8 * k, 0, TAU); ctx.arc(28 * k, -14 * k, 8 * k, 0, TAU); ctx.stroke();
      rr(-32 * k, -38 * k, 64 * k, 16 * k, 6 * k, '#2259b8', '#9bd2ff', 1.5);
      ctx.fillStyle = '#e8385b'; ctx.beginPath(); ctx.arc(-6 * k, -52 * k, 12 * k, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffdcb8'; ctx.beginPath(); ctx.arc(-2 * k, -66 * k, 8 * k, 0, TAU); ctx.fill();
    }

    // Estrellitas sobre la cabeza si hubo caída.
    if (P.crashT > 0) {
      for (let i = 0; i < 3; i++) {
        const a = T * 7 + i * (TAU / 3);
        ctx.fillStyle = '#ffe566';
        ctx.beginPath(); ctx.arc(Math.cos(a) * 18 * k, -66 * k + Math.sin(a) * 6 * k, 3.5 * k, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawFx(S, sx, sy, k) {
    // V87: todo se dibuja ANTES de la moto (detrás/bajo ella), con alfa acotada: humo de escape,
    // lodo de zanja, chispas de raspado y estelas de nitro sin tapar moto ni aterrizaje.
    for (const f of S.fx) {
      const a = Math.max(0, Math.min(1, f.life / f.maxLife));
      if (f.kind === 'streak') {
        ctx.globalAlpha = a * 0.35; ctx.strokeStyle = f.color; ctx.lineWidth = Math.max(1, 1.8 * k); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sx(f.x), sy(f.y)); ctx.lineTo(sx(f.x - 46), sy(f.y)); ctx.stroke();
        continue;
      }
      if (f.kind === 'scrape') {
        ctx.globalAlpha = a * 0.9; ctx.strokeStyle = f.color; ctx.lineWidth = Math.max(1, 1.6 * k); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sx(f.x), sy(f.y)); ctx.lineTo(sx(f.x - f.vx * 0.045), sy(f.y - f.vy * 0.045)); ctx.stroke();
        continue;
      }
      ctx.globalAlpha = f.kind === 'cloud' ? a * 0.48 : f.kind === 'dust' ? a * 0.78
        : f.kind === 'smoke' ? a * 0.34 : f.kind === 'mud' ? a * 0.92 : a;
      ctx.fillStyle = f.color;
      const grow = f.kind === 'smoke' ? 1 + (1 - a) * 1.6 : 1;   // el humo crece al disiparse
      ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), f.r * grow * k, 0, TAU); ctx.fill();
      if (f.kind === 'cloud') {
        // Segunda mancha suave para dar volumen a la nube sin imágenes externas.
        ctx.globalAlpha = a * 0.22;
        ctx.beginPath(); ctx.arc(sx(f.x + 7), sy(f.y - 3), f.r * 1.45 * k, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  /* V83 · HUD compacto sobre la geometría de layout(): franja única en vertical, título que
     siempre cabe (fuente ajustada + truncado), desafío slim, combo en pill delgada, callouts
     ≤3 en pills semitransparentes fuera de la moto y de los controles, ayuda solo al inicio
     y arriba (nunca sobre los controles). */
  function drawHud(S, T, L) {
    const P = S.P, TR = S.track, st = S.stats, W = L.W;
    const pad = L.compact ? 8 : 16;
    const mm = Math.floor(st.t / 60), ss = String(Math.floor(st.t % 60)).padStart(2, '0');
    let hearts = '';
    for (let i = 0; i < P.maxLives; i++) hearts += (i < P.lives ? '♥' : '♡') + (i < P.maxLives - 1 ? ' ' : '');
    const kmh = Math.round(Math.abs(P.vx) * 0.16) + ' km/h';
    // V64.5 · Lugar frente a los 3 rivales (1.º/4) junto al tiempo, en la franja del HUD V83.
    const place = st.place || 1, placeTxt = S.rivals && S.rivals.length ? place + '.º/' + (S.rivals.length + 1) + ' · ' : '';
    const nf = Math.max(0, Math.min(1, P.nitro / S.TUNE.nitroMax));
    const nitroCol = P.boostT > 0 ? '#fff08a' : nf >= 0.3 ? '#ff9436' : '#6c7c8f';

    // Barra de progreso con ticks: checkpoints, zanjas, meta y próximo obstáculo (V83).
    const progressBar = (bx, by, bw) => {
      rr(bx, by, bw, 6, 3, 'rgba(255,255,255,0.16)');
      const prog = Math.max(0, Math.min(1, P.x / TR.length));
      rr(bx, by, Math.max(6, bw * prog), 6, 3, '#ffbe4f');
      const tick = (wx, col, hgt) => {
        const tx = bx + bw * clamp(wx / TR.length, 0, 1);
        ctx.fillStyle = col; ctx.fillRect(tx - 1, by + 3 - hgt / 2, 2, hgt);
      };
      for (const cp of TR.checkpoints) tick(cp.x, cp.done ? '#7ff5a2' : 'rgba(255,255,255,0.85)', 10);
      for (const g of TR.gaps) tick(g.x1, '#ff5c40', 12);
      tick(TR.length, '#ffffff', 12);
      if (L.nextAhead) tick(L.nextAhead.x, 'rgba(255,230,140,' + (0.55 + 0.4 * Math.sin(T * 6)).toFixed(2) + ')', 14);
    };
    const nitroBar = (bx, by, bw, bh = 8) => {
      rr(bx, by, bw, bh, bh / 2, 'rgba(255,255,255,0.14)');
      rr(bx, by, Math.max(0, bw * nf), bh, bh / 2, nitroCol);
    };

    if (L.portrait) {
      const b = L.hudL;
      rr(b.x, b.y, b.w, b.h, 11, 'rgba(14,22,36,0.86)', 'rgba(255,194,102,0.55)', 1.5);
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff';
      fitFont(TR.title, L.title.maxW, 12);
      /* V116.3 · La barra de avance cruzaba el renglón de la pista y la de nitro, y los corazones tocaban la orilla. Cuatro
         renglones que no se tocan: título y puntos · pista, corazones y cristales · avance · nitro y velocidad. */
      ctx.fillText(truncText(TR.title, L.title.maxW), b.x + 10, b.y + 11.5);
      ctx.textAlign = 'right'; ctx.fillStyle = '#ffe58a'; ctx.font = '900 12px system-ui,sans-serif';
      ctx.fillText(st.score + ' PTS', b.right - 10, b.y + 11.5);
      ctx.fillStyle = '#8ef5ff'; ctx.font = '900 10px system-ui,sans-serif';
      const gemTxt = '◆ ' + st.gems, gemW = ctx.measureText(gemTxt).width;
      ctx.fillText(gemTxt, b.right - 10, b.y + 23.5);
      ctx.fillStyle = '#ff8c9e'; ctx.font = '800 10px system-ui,sans-serif';
      ctx.fillText(hearts, b.right - 20 - gemW, b.y + 23.5);
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffcb6b'; ctx.font = '900 9px system-ui,sans-serif';
      ctx.fillText('PISTA ' + (TR.index + 1) + '/' + S.TRACKS.length + ' · ' + placeTxt + mm + ':' + ss, b.x + 10, b.y + 23.5);
      progressBar(b.x + 10, b.y + 32, b.w - 20);
      ctx.fillStyle = '#ffd59a'; ctx.font = '800 8px system-ui,sans-serif';
      ctx.fillText('✦ NITRO', b.x + 10, b.bottom - 6.5);
      nitroBar(b.x + 52, b.bottom - 9.5, Math.max(40, b.w - 52 - 60), 6);
      ctx.textAlign = 'right'; ctx.fillStyle = '#cfe4f7'; ctx.font = '800 9px system-ui,sans-serif';
      ctx.fillText(kmh, b.right - 10, b.bottom - 6.5);
    } else {
      const b = L.hudL, r = L.hudR, tall = b.h >= 56;
      rr(b.x, b.y, b.w, b.h, 11, 'rgba(14,22,36,0.86)', 'rgba(255,194,102,0.55)', 1.5);
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffcb6b'; ctx.font = '900 9px system-ui,sans-serif';
      ctx.fillText('PISTA ' + (TR.index + 1) + '/' + S.TRACKS.length + ' · CROSS', b.x + 11, b.y + (tall ? 11 : 14));
      /* V116.2 · En teléfono acostado la caja mide 48 px y los corazones y el tiempo caían encima de la barra de
         avance. Ahí van a la derecha de los dos primeros renglones, y la barra queda sola abajo. */
      ctx.font = '800 11px system-ui,sans-serif';
      const titleW = tall ? L.title.maxW : Math.min(L.title.maxW, b.w - 30 - ctx.measureText(hearts).width);
      ctx.fillStyle = '#ffffff';
      fitFont(TR.title, titleW, tall ? 13 : 12);
      ctx.fillText(truncText(TR.title, titleW), b.x + 11, b.y + (tall ? 25 : 28));   // V116.3: en pantalla grande las marcas de la barra cortaban las letras del título
      progressBar(b.x + 11, b.y + (tall ? 36 : 36.5), b.w - 22);
      ctx.fillStyle = '#ff8c9e'; ctx.font = '800 11px system-ui,sans-serif';
      if (tall) ctx.fillText(hearts, b.x + 11, b.bottom - 8.5);
      else { ctx.textAlign = 'right'; ctx.fillText(hearts, b.right - 11, b.y + 28); }
      ctx.textAlign = 'right'; ctx.fillStyle = place === 1 ? '#ffe066' : '#d4e4f5'; ctx.font = (placeTxt ? '900' : '700') + ' 10px system-ui,sans-serif';
      ctx.fillText(placeTxt + mm + ':' + ss, b.right - 11, tall ? b.bottom - 8.5 : b.y + 14);
      rr(r.x, r.y, r.w, r.h, 11, 'rgba(14,22,36,0.86)', 'rgba(125,235,255,0.48)', 1.5);
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffe58a'; ctx.font = '900 13px system-ui,sans-serif';
      const y1 = r.y + (tall ? 17 : 13);   // V116.3: en teléfono los puntos tocaban la barra y el renglón de abajo, el borde de la caja
      ctx.fillText(st.score + ' PTS', r.x + 11, y1);
      ctx.textAlign = 'right'; ctx.fillStyle = '#8ef5ff'; ctx.font = '900 12px system-ui,sans-serif';
      ctx.fillText('◆ ' + st.gems, r.right - 11, y1);
      nitroBar(r.x + 11, r.y + (tall ? 28 : 22), r.w - 22);
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffd59a'; ctx.font = '800 9px system-ui,sans-serif';
      ctx.fillText(P.boostT > 0 ? '✦ NITRO ACTIVO' : '✦ NITRO', r.x + 11, r.bottom - (tall ? 13 : 10));
      ctx.textAlign = 'right'; ctx.fillStyle = '#cfe4f7'; ctx.font = '800 10px system-ui,sans-serif';
      ctx.fillText(kmh, r.right - 11, r.bottom - (tall ? 13 : 10));
    }

    // Desafío slim (una línea + progreso fino), siempre sobre la franja de controles.
    if (TR.mission) {
      const m = TR.mission, b = L.mission;
      const progress = Math.min(m.target, S.stats.missionProgress | 0);
      rr(b.x, b.y, b.w, b.h, 9, 'rgba(17,28,42,0.88)', S.stats.missionComplete ? '#a9ff8e' : '#ffcb6b', 1.4);
      const mLeft = S.stats.missionComplete ? '✓ DESAFÍO COMPLETADO' : 'DESAFÍO · ' + m.label;
      const mRight = progress + '/' + m.target + ' · +' + m.bonus;
      let mfs = L.compact ? 9 : 10;
      ctx.font = '900 ' + mfs + 'px system-ui,sans-serif';
      while (mfs > 6.5 && ctx.measureText(mLeft).width + ctx.measureText(mRight).width + 12 > b.w - 18) {
        mfs -= 0.5; ctx.font = '900 ' + mfs + 'px system-ui,sans-serif';
      }
      ctx.textAlign = 'left'; ctx.fillStyle = S.stats.missionComplete ? '#a9ff8e' : '#ffe2a0';
      ctx.fillText(truncText(mLeft, b.w - 18 - ctx.measureText(mRight).width - 10), b.x + 9, b.y + b.h / 2 + 1);
      ctx.textAlign = 'right'; ctx.fillStyle = '#e9f5ff';
      ctx.fillText(mRight, b.right - 9, b.y + b.h / 2 + 1);
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(b.x + 9, b.bottom - 5, b.w - 18, 3);
      ctx.fillStyle = S.stats.missionComplete ? '#a9ff8e' : '#ffb24c';
      ctx.fillRect(b.x + 9, b.bottom - 5, (b.w - 18) * (progress / m.target), 3);
    }

    // Combo en pill delgada (antes caja gigante centrada sobre la moto).
    if (L.combo.visible) {
      const label = P.airTricks.slice(-3).map((id) => ({ backflip: 'BACKFLIP', frontflip: 'FRONTFLIP', superman: 'SUPERMAN', nohander: 'SIN MANOS', whip: 'LÁTIGO', star: 'ESTRELLA' }[id] || id.toUpperCase())).join(' + ');
      const text = '✦ ' + label + ' · ' + Math.round(P.airPts * P.airMult) + ' ×' + P.airMult;
      const b = L.combo;
      rr(b.x, b.y, b.w, b.h, 11, 'rgba(22,16,38,0.82)', '#ffd84d', 1.6);
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffe985';
      fitFont(text, b.w - 18, 12);
      ctx.fillText(truncText(text, b.w - 18), b.cx, b.y + b.h / 2 + 4);
    }

    // Callouts ≤3 en pills semitransparentes, en las posiciones de layout() (fuera de moto/controles).
    for (let i = 0; i < L.callouts.length; i++) {
      const pos = L.callouts[i];
      const c = S.callouts[S.callouts.length - 1 - i];
      if (!c) continue;
      const frac = c.t / c.dur;
      const alpha = frac < 0.15 ? frac / 0.15 : frac > 0.7 ? (1 - frac) / 0.3 : 1;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      rr(pos.x - pos.w / 2, pos.y - pos.h / 2, pos.w, pos.h, 10, 'rgba(12,16,28,0.62)', null);
      ctx.textAlign = 'center';
      fitFont(c.text, pos.w - 16, c.big ? 15 : 12);
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(12,16,28,0.85)';
      const txt = truncText(c.text, pos.w - 16);
      ctx.strokeText(txt, pos.x, pos.y + 4.5);
      ctx.fillStyle = c.color;
      ctx.fillText(txt, pos.x, pos.y + 4.5);
      ctx.restore();
    }

    // Ayuda de controles: solo los primeros segundos, arriba bajo el desafío, nunca sobre controles.
    if (L.help.visible) {
      const b = L.help;
      const a = st.t > 3.8 ? (5 - st.t) / 1.2 : 0.92;
      ctx.save(); ctx.globalAlpha = clamp(a, 0, 1);
      rr(b.x, b.y, b.w, b.h, 10, 'rgba(12,18,30,0.78)', 'rgba(255,212,120,0.4)', 1);
      const text = L.portrait ? '⚡ GAS · ↑ RAMPA · ✦ NITRO · ←→ INCLINA'
        : '⚡ GAS · ↺ REVERSA · ↑ RAMPA · ✦ NITRO · ←→ INCLINA · TRUCOS EN EL AIRE';
      ctx.textAlign = 'center'; ctx.fillStyle = '#f5ecd4';
      fitFont(text, b.w - 16, 10, 800);
      ctx.fillText(truncText(text, b.w - 16), W / 2, b.y + b.h / 2 + 3.5);
      ctx.restore();
    }
    ctx.textAlign = 'left';
  }

  /* V83 · Trayectoria punteada + anillo de aterrizaje previsto (color por calidad):
     pequeño, sin tapar la moto; si el anillo caería tras los controles, marcador ▼ encima. */
  function drawForecast(S, sx, sy, k, L, T) {
    const P = S.P;
    if (P.grounded || P.crashT > 0 || !S.landingForecast) return;
    const alt = Math.max(0, P.y - Math.max(0, S.track.groundY(P.x)));
    if (alt < 25) return;
    const f = S.landingForecast();
    if (!f) return;
    const col = { perfect: '#7dff9a', clean: '#8ef7ff', rough: '#ffb86b', crash: '#ff7d6b', gap: '#ff5c40' }[f.quality] || '#ffffff';
    ctx.save();
    ctx.fillStyle = col;
    for (let i = 0; i < f.points.length; i++) {
      const pt = f.points[i], px = sx(pt.x), py = sy(pt.y);
      if (px < -10 || px > L.W + 10 || py > L.controlsTop - 4) continue;
      ctx.globalAlpha = 0.28 + 0.5 * (i / Math.max(1, f.points.length));
      ctx.beginPath(); ctx.arc(px, py, Math.max(1.6, 2.6 * k), 0, TAU); ctx.fill();
    }
    const rx = sx(f.x), ry = sy(f.y);
    ctx.globalAlpha = 0.95;
    if (rx > -30 && rx < L.W + 30 && ry <= L.controlsTop - 6) {
      const pulse = 1 + 0.12 * Math.sin(T * 8);
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, 3 * k);
      ctx.beginPath(); ctx.ellipse(rx, ry + 2 * k, 30 * k * pulse, 8 * k * pulse, 0, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(rx, ry + 2 * k, 12 * k, 3.5 * k, 0, 0, TAU); ctx.stroke();
    } else if (rx > -30 && rx < L.W + 30) {
      ctx.fillStyle = col;
      const mx = clamp(rx, 16, L.W - 16), my = L.controlsTop - 16;
      ctx.beginPath(); ctx.moveTo(mx - 8, my - 8); ctx.lineTo(mx + 8, my - 8); ctx.lineTo(mx, my + 2); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function draw(S, T) {
    if (!ctx || !canvas || !S || !S.track || !S.P) return;
    /* V83 · CSS reales + DPR efectivo; setView re-ancla la cámara si giró el teléfono
       (sin reiniciar la partida) y layout() da la geometría única de este cuadro. */
    const m = metricsCss();
    const W = m.W, H = m.H;
    if (S.setView) S.setView(W, H);
    const L = layout(S, W, H);
    if (LZ) LZ.nuevoCuadro();
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = fxQual >= 0.85 ? 'high' : 'medium';
    ctx.setTransform(m.dpr, 0, 0, m.dpr, 0, 0);

    const TR = S.track, P = S.P;
    const pal = PALETTES[TR.sky] || PALETTES.afternoon;
    const k = L.k;
    const traumaX = S.shakeT > 0 && shakeMul > 0 ? Math.min(1, S.shakeT * 3.5) * shakeMul : 0;
    const shake = traumaX * traumaX * 11;   // V65: trauma al cuadrado, como en el plataformas
    const shX = shake ? Math.sin(T * 67) * shake : 0;
    const shY = shake ? Math.cos(T * 53) * shake : 0;
    const sx = (wx) => (wx - S.cam.x) * k + shX;
    const sy = (wy) => L.groundY + shY - (wy - S.cam.y) * k;
    const viewX1 = S.cam.x - 120 / k, viewX2 = S.cam.x + (W + 140) / k;

    let hasta = 0;   // hasta dónde se alcanza a ver el cielo
    if (LZ && !adornosOpt) { for (let wx = viewX1; wx <= viewX2; wx += 24) hasta = Math.max(hasta, sy(TR.groundY(wx))); hasta = Math.min(H, hasta + 12 * k); } else hasta = H;
    drawSkyAndBackdrop(S, W, H, pal, T, sy(0), k, hasta);
    drawTrackDecor(S, TR, pal, sx, sy, k, viewX1, viewX2, T);
    drawVida102(S, TR, sx, sy, k, viewX1, viewX2, T);   // V102: prop protagonista por pista, tras el terreno
    drawTerrain(S, TR, pal, W, H, sx, sy, k, viewX1, viewX2, T, LZ && !adornosOpt ? () => tierraPorLosetas(TR, pal, W, H, L, S.cam, shX, shY) : null);
    drawPickups(S, TR, sx, sy, k, viewX1, viewX2, T);
    drawGatesAndObstacles(S, TR, sx, sy, k, viewX1, viewX2, T);
    drawRivals(S, TR, sx, sy, k, viewX1, viewX2, T);
    drawForecast(S, sx, sy, k, L, T);
    drawFx(S, sx, sy, k);
    drawBike(S, TR, sx, sy, k, T);
    if ((P.draftT || 0) > 0.05) {
      ctx.save();
      ctx.strokeStyle = 'rgba(130,245,255,' + (0.45 * P.draftT).toFixed(2) + ')';
      ctx.lineWidth = Math.max(1.5, 2.2 * k);
      for (let i = 0; i < 4; i++) {
        const dy = (-12 - i * 14) * k;
        const dx = ((T * 360 + i * 28) % 90) * k;
        ctx.beginPath(); ctx.moveTo(sx(P.x) + (42 - dx * 0.4) * k, sy(P.y) + dy); ctx.lineTo(sx(P.x) - (25 + dx * 0.5) * k, sy(P.y) + dy); ctx.stroke();
      }
      ctx.restore();
    }
    // V116.4: con el procesador, sin rayos ni resplandor de pantalla completa, como en la ciudad: eran 3 de los 7 ms del cuadro y casi no se notan.
    if (!LZ && NS.NextGenFX && NS.NextGenFX.drawCrossPost) NS.NextGenFX.drawCrossPost(ctx, S, W, H, pal, T, fxQual);

    // Líneas cinéticas periféricas a máxima velocidad o con Nitro
    if (Math.abs(P.vx || 0) > 640 || P.boostT > 0 || P.nitroT > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = P.boostT > 0 ? 'rgba(128,242,255,0.28)' : 'rgba(255,228,162,0.18)';
      ctx.lineWidth = Math.max(1.4, 1.8 * k);
      for (let i = 0; i < 6; i++) {
        const y0 = H * (0.14 + i * 0.13);
        const x0 = W - (((T * 780 + i * 173) % (W * 0.45)));
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 - (46 + (i % 3) * 22) * k, y0);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* V83 · Chip del próximo obstáculo si aún está fuera de pantalla (borde derecho,
       fuera de controles y del HUD): sabes qué viene y a cuánto. */
    const next = L.nextAhead;
    if (next && L.nextPx !== null && L.nextPx > L.nextAheadPx - 10 && next.dist < 1500 && S.state === 'playing') {
      const icon = next.kind === 'gap' ? '⚠' : next.kind === 'finish' ? '★' : next.kind === 'checkpoint' ? '✓' : '▲';
      const text = icon + ' ' + next.label + ' · ' + Math.max(1, Math.round(next.dist / 10)) + ' m →';
      ctx.font = '900 11px system-ui,sans-serif';
      const cw = ctx.measureText(text).width + 22;
      const cy = clamp(L.bike.y - 66, L.mission.bottom + 36, L.controlsTop - 34);
      if (cy > L.mission.bottom + 20 && cy < L.controlsTop - 12) {
        rr(W - cw - 8, cy - 12, cw, 24, 12, next.kind === 'gap' ? 'rgba(80,24,16,0.85)' : 'rgba(14,22,36,0.82)',
          next.kind === 'gap' ? '#ff8a70' : 'rgba(255,212,120,0.65)', 1.4);
        ctx.textAlign = 'center';
        ctx.fillStyle = next.kind === 'gap' ? '#ffd9cf' : '#ffe9bd';
        ctx.fillText(text, W - cw / 2 - 8, cy + 4);
      }
    }

    // V65/V83 · Líneas de velocidad en los bordes (entre HUD y controles, sin tapar la moto).
    if (fxQual >= 0.7 && S.state === 'playing') {
      const spK = Math.max(0, Math.min(1, (Math.abs(P.vx) - 620) / 520)) * (P.boostT > 0 ? 1 : 0.5);
      if (spK > 0.04) {
        ctx.save(); ctx.lineCap = 'round';
        const yTop = L.mission.bottom + 14, yBot = Math.max(yTop + 10, L.controlsTop - 12);
        const n = Math.round(16 * spK);
        for (let i = 0; i < n; i++) {
          const lane = (i * 0.61803 + Math.floor(T * 10) * 0.173) % 1;
          const y = yTop + lane * (yBot - yTop);
          const edge = lane < 0.5 ? lane * 2 : (1 - lane) * 2;
          const len = (50 + edge * 150) * spK;
          const x0 = W - ((i * 211.7 + T * 3200) % (W * 0.5));
          ctx.strokeStyle = 'rgba(255,240,210,' + (0.04 + 0.15 * spK * (0.4 + edge * 0.6)).toFixed(3) + ')';
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 - len, y); ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Destello de impacto.
    if (S.flashT > 0) {
      ctx.fillStyle = 'rgba(255,110,80,' + (S.flashT * 1.4).toFixed(2) + ')';
      ctx.fillRect(0, 0, W, H);
    }

    /* V83 · Cámara lenta sin tapar HUD ni controles: viñeta + franja superior ≤3,5 % H
       (la inferior solo sin controles táctiles, en escritorio). */
    if (S.slowT > 0.04) {
      const a = Math.min(1, S.slowT * 4);
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.72);
      vg.addColorStop(0, 'rgba(6,8,16,0)');
      vg.addColorStop(1, 'rgba(6,8,16,' + (0.5 * a).toFixed(2) + ')');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      const bh = Math.min(H * 0.035, 14 * a);
      ctx.fillStyle = 'rgba(6,8,16,0.82)';
      ctx.fillRect(0, 0, W, bh);
      if (L.controlsTop >= H - 4) ctx.fillRect(0, H - bh, W, bh);
      // V67 · Halo táctico alrededor de la moto durante la cámara lenta (no tapa HUD ni controles).
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(128,242,255,' + (0.34 * a).toFixed(3) + ')';
      ctx.lineWidth = 2.4 * k;
      ctx.beginPath();
      ctx.ellipse(sx(P.x), sy(P.y) - 24 * k, 74 * k * (1.12 - 0.12 * a), 44 * k, P.angle || 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    drawHud(S, T, L);
    // V86 · Diálogo de Papito Stoker: panel bajo, sobre los controles, sin tapar la acción.
    if (flashbackActive()) {
      const fi = flashbackFrameAt(cineElapsed());
      if (fi >= 2 && fi <= 9) { ctx.fillStyle = 'rgba(122,82,32,0.16)'; ctx.fillRect(0, 0, W, H); }
      const pw = Math.min(W - 24, 560), ph = 68;
      const px = (W - pw) / 2, py = Math.max(L.mission.bottom + 34, L.controlsTop - ph - 10);
      rr(px, py, pw, ph, 12, 'rgba(20,14,8,0.86)', 'rgba(255,212,120,0.75)', 1.6);
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffd478';
      ctx.font = '900 12px system-ui,sans-serif';
      ctx.fillText(fi >= 2 && fi <= 9 ? 'PAPITO STOKER · RECUERDO' : 'PAPITO STOKER', px + 14, py + 19);
      ctx.fillStyle = '#fff6e0';
      ctx.font = '700 ' + (W < 520 ? 14 : 16) + 'px system-ui,sans-serif';
      const words = flashbackDialogue().split(' '), lines = [''];
      for (const w of words) {
        const trial = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w;
        if (ctx.measureText(trial).width > pw - 28 && lines.length < 2) lines.push(w);
        else lines[lines.length - 1] = trial;
      }
      lines.forEach((ln, i) => ctx.fillText(ln, px + 14, py + 42 + i * 19));
    }
    // V85 · Aviso de salto de la cinemática: chip chico arriba a la derecha, sin tapar HUD ni controles.
    if (cinematicActive()) {
      ctx.font = '900 11px system-ui,sans-serif';
      const label = 'SALTAR ▸';
      const cw = ctx.measureText(label).width + 22;
      const cy = Math.min((L.mission ? L.mission.bottom : 54) + 8, L.controlsTop - 32);
      rr(8, cy, cw, 24, 12, 'rgba(14,22,36,0.72)', 'rgba(255,212,120,0.65)', 1.4);
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9bd';
      ctx.fillText(label, 8 + cw / 2, cy + 16);
    }
    ctx.restore();
  }

  NS.MotocrossRender = { init, setOptions, draw, lugarLetreros, SIGNS, fondoPista, crossTrailStats, vida102: VIDA102, layout, metricsCss, urls, PALETTES, CROSS_INTRO, INTRO_TOTAL, CROSS_FLASHBACK, FLASHBACK_TOTAL, startIntro, startFlashback, skipIntro, skipCinematic, introActive, flashbackActive, cinematicActive, introFrameAt, flashbackFrameAt, flashbackDialogue };
})(typeof globalThis !== 'undefined' ? globalThis : window);
