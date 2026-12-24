/* ¡Se me fue el camión! — arranque del navegador.
   Bucle: paso fijo de 1/60 s con acumulador (máx. 5 pasos por fotograma, dt real acotado a 0,1 s);
   la simulación no depende de la tasa de refresco. Al ocultar la pestaña se pausa y se suelta toda entrada. */
(function (root) {
  'use strict';
  const NS = root.CAMION;
  const C = NS.CONFIG, ST = NS.STORY, R = NS.Render;
  const DT = C.phys.dt || 1 / 60, MAX_STEPS = 5;
  const params = new URLSearchParams(location.search);
  const QA = params.has('qa'), MANUAL = QA && params.get('manual') === '1';
  const AUTOSTART = params.get('autostart') === '1';
  // V60: la pantalla de título se salta en las pruebas automáticas (?qa=1) o ?autostart=1 salvo que se pida con title=1.
  const SHOW_TITLE = !AUTOSTART && (!QA || params.get('title') === '1');

  /* ---------- Almacenamiento (opcional: algunos visores lo bloquean) ---------- */
  const store = {
    get(k, d) { try { const v = root.localStorage.getItem(k); return v === null ? d : v; } catch (_) { return d; } },
    set(k, v) { try { root.localStorage.setItem(k, String(v)); } catch (_) { /* sin almacenamiento */ } }
  };
  // V116.4 · Medidas de resolución cuando dibuja el procesador (ver adaptaLigero).
  const LIG = !!(NS.Lienzo && NS.Lienzo.procesador), NIVELES = [1, 0.83, 0.68, 0.55];
  let nivel = LIG ? +store.get('camion-nivel-dibujo', '1') : 1, techo = 0, lento = 0, holgado = 0, ocupado = 0, mitad = false, espera60 = 12000, volvio = 0;
  if (!NIVELES[nivel]) nivel = 1;
  const SAVE_KEY = 'camion-v36-save';
  const LEVEL_COUNT = NS.LEVELS.LEVEL_SEQUENCE.length;
  let survive = false;
  function loadSave() {
    let s = null;
    for (const key of [SAVE_KEY, 'camion-v35-save', 'camion-v34-save', 'camion-v33-save']) {
      try { s = JSON.parse(store.get(key, 'null')); } catch (_) { s = null; }
      if (s && typeof s === 'object') break;
    }
    if (!s || typeof s !== 'object') {
      // Migración desde la v21: tramos desbloqueados y récords.
      s = NS.Game.defaultSave();
      s.unlocked = Math.max(1, Math.min(LEVEL_COUNT, +store.get('camion-unlocked', '1') || 1));
      s.bestScore = +store.get('camion-best-score', '0') || 0;
      s.bestDepth = +store.get('camion-descent-best', '0') || 0;
    }
    s.unlocked = Math.max(1, Math.min(LEVEL_COUNT, +s.unlocked || 1));
    return s;
  }
  /* V50 · Opciones. Cada una se guarda en localStorage como camion-opt-<nombre>.
     Las de música/efectos pasaron de SÍ/NO a volumen (se migra el valor anterior). */
  const OPTION_SPEC = {
    difficulty: ['facil', 'normal', 'dificil'],
    musicVol: [0, 25, 50, 75, 100], sfxVol: [0, 25, 50, 75, 100],
    vib: [true, false], shake: ['normal', 'suave', 'no'], zoom: ['cerca', 'normal', 'lejos'],
    ctlSize: ['chico', 'normal', 'grande'], textSize: ['normal', 'grande'], lefty: [false, true], landingRing: [true, false],
    catsHelp: [true, false], relaxed: [false, true], freeSelect: [false, true], cinematics: [true, false], fps: [false, true],
    ninaLook: ['original', 'rosa'],   // V58.6: ropa de calle (Guadalajara y la isla); el uniforme, el buzo y el astronauta van por nivel
    misiones: ['obligatorias', 'opcionales'],   // V58.8.24: contratos de tramo (js/core/contracts.js)
    quality: ['4k', 'auto', 'alta', 'rendimiento'],   // V65: modo 4K UHD + resolución fija o adaptativa
    dibujo: ['auto', 'procesador', 'grafica'],   // V116.4: quién dibuja el lienzo (js/app/lienzo.js); se aplica al volver a cargar
    cineFx: [true, false], hdrBloom: [true, false], volumetrics: [true, false],
    adornos: [false, true],   // V116.2: puestos, letreros, edificios y clima dibujados con código, encima de los fondos pintados
    controlHints: [true, false], steps: [true, false], contrast: [false, true]   // V63.1 / V65: cine, HDR bloom, rayos, avisos, pasos · contraste (línea Sofevi)
  };
  const readOpt = (k, def) => {
    const raw = store.get('camion-opt-' + k, null);
    if (raw === null) return def;
    const list = OPTION_SPEC[k];
    if (typeof def === 'boolean') return raw === '1';
    if (typeof def === 'number') { const n = +raw; return list.includes(n) ? n : def; }
    return list.includes(raw) ? raw : def;
  };
  const opt = {
    difficulty: store.get('camion-opt-diff', store.get('camion-opt-hard', '0') === '1' ? 'dificil' : 'normal'),
    musicVol: readOpt('musicVol', store.get('camion-opt-music', '1') === '1' ? 100 : 0),
    sfxVol: readOpt('sfxVol', store.get('camion-opt-sfx', '1') === '1' ? 100 : 0),
    vib: readOpt('vib', true), shake: readOpt('shake', 'normal'), zoom: readOpt('zoom', 'normal'),
    ctlSize: readOpt('ctlSize', 'normal'), textSize: readOpt('textSize', 'normal'), lefty: readOpt('lefty', false), landingRing: readOpt('landingRing', true),
    catsHelp: readOpt('catsHelp', true), relaxed: readOpt('relaxed', false), freeSelect: readOpt('freeSelect', false),
    cinematics: readOpt('cinematics', true), fps: readOpt('fps', false),
    ninaLook: readOpt('ninaLook', 'original'),
    misiones: readOpt('misiones', 'obligatorias'),
    quality: readOpt('quality', (typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0) ? 'auto' : '4k'),
    cineFx: readOpt('cineFx', true), hdrBloom: readOpt('hdrBloom', true), volumetrics: readOpt('volumetrics', true), adornos: readOpt('adornos', false),
    controlHints: readOpt('controlHints', true), steps: readOpt('steps', true), contrast: readOpt('contrast', false),
    dibujo: readOpt('dibujo', 'auto')
  };
  // V116.1.1 · El 4K de fábrica (computadora) no lo eligió nadie: si el equipo no lo sostiene, pasa solo a AUTOMÁTICA
  // (ver adaptQuality). En cuanto el jugador toca «Calidad gráfica», su elección manda y ya no se cambia sola.
  let uhdFactory = opt.quality === '4k' && store.get('camion-opt-quality', null) === null, uhdSlowMs = 0;
  const contractMode = () => (opt.misiones === 'opcionales' ? 'opcional' : true);
  if (!C.difficulty[opt.difficulty]) opt.difficulty = 'normal';
  Object.defineProperty(opt, 'music', { get: () => opt.musicVol > 0, enumerable: false });
  Object.defineProperty(opt, 'sfx', { get: () => opt.sfxVol > 0, enumerable: false });
  const reducedMotion = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const calm = () => NS.Accessibility ? NS.Accessibility.isCalm(opt.shake, reducedMotion()) : opt.shake==='no'||reducedMotion();
  const syncCalm = () => { const c=calm(); if(NS.Accessibility) NS.Accessibility.setCalm(c); return c; };
  const cinematicSeen = () => !opt.cinematics || store.get('camion-cinematic-seen', '0') === '1';
  // V58.2: la llegada al mar (Sofía asombrada + recuerdo con su papito Estoker) se ve la primera vez que empieza la misión 3.
  const MARINE_CINE_KEY = 'camion-cinematic-marino-seen';
  const GDL_CINE_KEY = 'camion-cinematic-guadalajara-seen';
  const SPACE_CINE_KEY = 'camion-cinematic-espacio-seen';
  const PARAFALLS_CINE_KEY = 'camion-cinematic-parafalls-seen';
  const marineCineSeen = () => store.get(MARINE_CINE_KEY, '0') === '1';
  const guadalajaraCineSeen = () => store.get(GDL_CINE_KEY, '0') === '1';
  const parafallsCineSeen = () => store.get(PARAFALLS_CINE_KEY, '0') === '1';
  const refreshCineMenu = () => { if (NS.ToxiPlayer) NS.ToxiPlayer.refreshMenu(!!G.save.epilogue, marineCineSeen(), guadalajaraCineSeen(), parafallsCineSeen(), store.get(SPACE_CINE_KEY, '0') === '1'); };
  // El reproductor carga después de este archivo: al estar listo recibe el vestuario y pinta los botones del menú.
  root.addEventListener('camion:toxiplayer-ready', () => {
    if (NS.ToxiPlayer.setLook) NS.ToxiPlayer.setLook(opt.ninaLook);
    refreshCineMenu();
  });
  const FOE_TIPS = {
    guardian: 'GUARDIÁN · levanta el brazo antes de cargar: salta o espera a que se canse',   // V58.8.39: mismo formato que los demás
    rat: 'RATA · cae encima, patéala o usa DASH',
    dog: 'PERRO · avisa antes de embestir: salta y contraataca',
    bravo: 'PERRO BRAVO · el DASH rebota: písalo o patéalo cuando se maree',
    chile: 'CHILE · dispara semillas: el DASH las rompe',
    bat: 'MURCIÉLAGO · despierta si te acercas y te persigue',
    pigeon: 'PALOMA · suelta «regalitos» si pasas debajo',
    kid: 'NIÑO · lanza piedras de lejos y embiste de cerca',
    piranha: 'PIRAÑA · vigila el agua y esquiva su carrera',
    shark: 'TIBURÓN · espera a que termine de embestir y golpéalo mareado',
    pulpo: 'PULPO · se infla antes de lanzar tinta: esquívala o rómpela con DASH',
    poseidon: 'POSEIDÓN · embiste con el tridente y lanza olas: golpéalo cuando quede mareado',
    drone: 'DRON · esquiva la marca y destruye su plasma con DASH',
    crab: 'CANGREJO · corre de lado: písalo, patéalo o usa DASH',
    robot: 'ROBOT · embiste tras encender su visor: salta y golpéalo cuando se maree',
    // V58.7 · zonas secretas
    pulpito: 'PULPITO · de cerca se encoge y suelta un tentazo; de lejos escupe tinta: el DASH la rompe',
    buzito: 'NIÑO BUZO · arroja piedras bajo el agua: esquívalas nadando o rómpelas con DASH',
    marciano: 'MARCIANO · su puño brilla antes de disparar: muévete en cuanto lo veas',
    astronino: 'NIÑO ASTRONAUTA · lanza piedras lunares de lejos y embiste de cerca'
  };
  const seenFoeKinds = new Set();
  const bossCinematicSeen = new Set();

  /* ---------- Módulos ---------- */
  const canvas = document.getElementById('game');
  R.init(canvas);
  const audio = NS.Audio.createAudio(opt);
  const G = NS.Game.createGame({ save: loadSave(), difficulty: opt.difficulty, onSave: (s) => store.set(SAVE_KEY, JSON.stringify(s)),
    assist: { catsHelp: opt.catsHelp, relaxed: opt.relaxed, contracts: contractMode() } });
  const input = NS.Input.createInput({ onDebug: () => { const on = R.toggleDebug(); ui.toast(on ? 'DEPURACIÓN: SÓLIDOS ROJOS · SUPERFICIES VERDES · BAJABLES ROSAS' : 'DEPURACIÓN DESACTIVADA', 3); },
    // V59.1.0 · Mando: navegar paneles, enfocar el botón principal al abrirlos y avisar al conectarlo.
    onPadNav: (action) => ui.padNav(action),
    onPadActive: () => ui.usingPad(),
    onPadConnect: () => ui.toast(cross ? 'MANDO CONECTADO · RT ACELERA · LT REVERSA · PALANCA INCLINA · A SALTA · B NITRO'
      : chase ? 'MANDO CONECTADO · RT ACELERA · LT FRENA · PALANCA CAMBIA DE CARRIL · B TURBO · X PATADA · Y GATAS'
      : 'MANDO CONECTADO · A SALTA · X PATEA · B DASH · Y GATAS · START PAUSA', 2, 4) });
  const ui = NS.UI.createUI({
    start: (mission, tramo) => startRun(mission, tramo),
    retry: () => { audio.ensure(); input.releaseAll(); ui.clearOverlays(); if (cross) { retryCross(); return; } if (chase) { retryChase(); return; } G.retry(); afterStart(); },
    retryFromCheckpoint: () => { audio.ensure(); input.releaseAll(); ui.clearOverlays(); if (cross) { retryCross(); return; } if (chase) { retryChase(); return; } G.retry(); afterStart(); },
    menu: () => toMenu(),
    togglePause: () => togglePause(),
    option: (k) => setOption(k),
    resetProgress: () => resetProgress(),
    story: () => playStory(),
    cine: () => openCine(),
    movie: (i, all) => playMovie(i, all),
    epilogue: () => playEpilogue(),
    // V58.8.27 · Tienda de mejoras: compra con el banco de cristales y guarda al instante.
    getSave: () => G.save,
    buy: (id) => {
      audio.ensure();
      const r = NS.Upgrades ? NS.Upgrades.buy(G.save, id) : { ok: false };
      // V60: comprar también puede desbloquear logros (primera mejora, todo al máximo); se anuncian en la tienda.
      if (r.ok) { r.achievements = NS.Progress ? NS.Progress.check(G.save) : []; store.set(SAVE_KEY, JSON.stringify(G.save)); audio.sfx(r.achievements.length ? 'uiUnlock' : 'item'); } else audio.sfx('alert');
      ui.paintMenu(G, opt);
      return r;
    },
    click: () => { audio.ensure(); audio.sfx('ui'); },
    nav: () => { audio.ensure(); audio.sfx('uiNav'); },
    back: () => { audio.ensure(); audio.sfx('uiBack'); },
    opcionesListas: () => aplicaDibujo(),   // V116.4
    duck: (on) => { if (audio.setDuck) audio.setDuck(on); },
    titleStart: () => leaveTitle(),
    exportSave: () => exportSave(),          // V62 · respaldo de partida
    importSave: (file) => importSave(file)
  });
  /* V60 · Título → menú: el toque desbloquea el audio del navegador y arranca la música del menú. */
  let titleOn = false;
  function leaveTitle() {
    if (!titleOn) return;
    titleOn = false;
    audio.ensure(); audio.sfx('ui');
    menuMusic();
    ui.show('menu');
    document.body.classList.add('menuEnter');
    root.setTimeout(() => document.body.classList.remove('menuEnter'), 1100);
  }
  /** Música del menú (la misma canción de fondo, sin ambiente de calle). Llamarla otra vez no la reinicia. */
  function menuMusic() { audio.setTramo(0, false, 'menu'); if (opt.music) audio.start(); }

  /* V58.8.24 · MISIÓN ESPECIAL · LA CALZADA y V60.7.0 · MISIÓN ESPECIAL · PISTA DE CROSS (terracería y trucos).
     Mientras alguna está activa, el bucle simula y dibuja su modo en lugar del mundo de plataformas. */
  const CR = NS.ChaseRender;
  if (CR) CR.init(canvas);
  const MXR = NS.MotocrossRender;
  if (MXR) MXR.init(canvas);
  let chase = null, cross = null;
  const CALZADA_CINE_KEY = 'camion-cinematic-calzada-seen';
  const CROSS_CINE_KEY = 'camion-cinematic-cross-seen';   // V85: llegada de Sofía a la pista de Cross
  const CROSS_FLASHBACK_KEY = 'camion-cinematic-cross-flashback-viridiana-seen';   // V88: historia nueva, se ve una vez
  const CTL_MODES = {
    chase: { jump: ['↑', 'CARRIL ↑'], down: ['↓', 'CARRIL ↓'], kick: ['◒', 'PATADA'], dash: ['✦', 'TURBO'], cats: ['🐾', 'GATAS'], stick: 'CARRIL' },   // V116.3: sus botones son .chaseControls
    cross: { jump: ['↑', 'RAMPA'], down: ['🌀', 'LÁTIGO'], kick: ['★', 'SUPERMAN'], dash: ['✦', 'NITRO'], cats: ['🐾', 'SIN MANOS'], stick: 'MOTOR' }
  };
  const ctlSaved = new Map();
  function relabelControls(mode) {
    const map = mode && CTL_MODES[mode];
    for (const k of ['jump', 'down', 'kick', 'dash', 'cats']) {
      const b = document.querySelector('.ctl[data-key="' + k + '"]'); if (!b) continue;
      const sm = b.querySelector('small'), sp = b.querySelector('span');
      if (map) { if (!ctlSaved.has(k)) ctlSaved.set(k, [sp && sp.textContent, sm && sm.textContent, b.getAttribute('aria-label')]); if (sp) sp.textContent = map[k][0]; if (sm) sm.textContent = map[k][1]; b.setAttribute('aria-label', map[k][1]); }
      else if (ctlSaved.has(k)) { const [a, c, l] = ctlSaved.get(k); if (sp) sp.textContent = a; if (sm) sm.textContent = c; if (l) b.setAttribute('aria-label', l); }
    }
    const lbl = document.getElementById('stickLabel');
    if (lbl) { if (map) { lbl.dataset.prev = lbl.dataset.prev || lbl.textContent; lbl.textContent = map.stick; } else if (lbl.dataset.prev) lbl.textContent = lbl.dataset.prev; }
    document.body.classList.toggle('chaseMode', !!map);
    document.body.classList.toggle('crossMode', mode === 'cross');
  }
  function startChase(section, skipIntro) {
    audio.ensure();
    exitCross();
    const practice = !!opt.freeSelect;
    const go = () => {
      input.releaseAll(); ui.clearOverlays();
      chase = NS.Chase.createChase({ difficulty: opt.difficulty, practice, seed: 6, upgrades: NS.Upgrades ? NS.Upgrades.effects(G.save) : null });
      chase.newRun({ section });
      if (G.world) G.state = 'menu';
      relabelControls('chase');
      ui.show(null);
      R.preload(CR.urls().concat(Object.values(CALZADA_CARD_ART)), 3).catch(() => {});
      audio.setTramo(0, false, 'calzada');
      if (opt.music) audio.start();
      audio.sfx('motor'); audio.sfx('honk');
      acc = 0;
      handleChaseEvents(chase.drainEvents());
    };
    if (!skipIntro && section === 0 && opt.cinematics && store.get(CALZADA_CINE_KEY, '0') !== '1' && NS.ToxiPlayer) {
      const done = () => { if (!practice) store.set(CALZADA_CINE_KEY, '1'); refreshCineMenu(); go(); };
      if (!NS.ToxiPlayer.play({ set: 'calzada', finishLabel: '¡ARRANCA!', onDone: done })) go();
    } else go();
  }
  /* V116.3 · Los botones de La Calzada dicen su estado (sin letreros sobre el juego). Se llama en cada cuadro y solo toca
     la página cuando algo cambió: el aro de TURBO va en 40 pasos. ACELERAR late hasta que se usa por primera vez. */
  const mando = { b: null, visto: Object.create(null), usado: false };
  function pintaMando() {
    if (!mando.b) { const q = (k) => document.querySelector('.chaseControls .' + k); mando.b = { gas: q('gas'), dash: q('dash'), kick: q('kick'), cats: q('cats') }; }
    const B = mando.b, V = mando.visto, P = chase.P, TU = NS.Chase.TUNE; if (!B.gas || !P) return;
    const clase = (b, c, on) => { const k = b + '.' + c; if (V[k] !== on) { V[k] = on; B[b].classList.toggle(c, on); } };
    const valor = (b, c, v, pasos) => { const k = b + c, t = (Math.round(Math.max(0, Math.min(1, v)) * pasos) / pasos).toFixed(3); if (V[k] !== t) { V[k] = t; B[b].style.setProperty(c, t); } };
    if (!mando.usado && (input.held.gas || input.pad.gas)) mando.usado = true;
    clase('gas', 'pista', !mando.usado && chase.state === 'playing');
    const fin = chase.state === 'finale' || chase.state === 'won';      // el salto final se ve solo: sin botones encima
    if (V.fin !== fin) { V.fin = fin; document.body.classList.toggle('chaseFin', fin); }
    valor('dash', '--n', P.nitro / TU.nitroMax, 40);
    clase('dash', 'on', P.boostT > 0); clase('dash', 'ready', P.boostT <= 0 && P.nitro >= TU.boostCost);
    clase('kick', 'aire', !!P.air && P.z > 25); clase('kick', 'ya', chase.kickReady());
    valor('cats', '--cd', chase.cats.cd / TU.catsCooldown, 20); clase('cats', 'ready', chase.cats.cd <= 0);
  }
  function turboVacio() {
    audio.vibrate && audio.vibrate(12);
    const b = mando.b && mando.b.dash;
    if (b && b.animate) b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 240 });
  }
  function exitChase() {
    if (!chase) return;
    if (audio.engine) audio.engine(false);
    chase = null; relabelControls(false);
  }
  function retryChase() { if (!chase) return; chase.retry(); ui.show(null); if (opt.music) audio.start(); audio.sfx('motor'); handleChaseEvents(chase.drainEvents()); }

  // V63.4 · Tarjetas de tramo de La Calzada con las panorámicas aportadas (solo donde el arte coincide con el juego:
  // «patrullas de noche» no se usa porque ese tramo es de día).
  const CALZADA_CARD_ART = Object.freeze({ arranque: 'assets/calzada/tarjetas/arranque.webp', rampas: 'assets/calzada/tarjetas/rampas.webp', trailer: 'assets/calzada/tarjetas/trailer.webp' });
  /** V63.6 · Una nota por estrella ganada, al ritmo en que aparecen (la escalera de cristales sube de tono sola). */
  let starTimers = [];
  function starChime(n) {
    for (const t of starTimers) clearTimeout(t);
    starTimers = [];
    const k = Math.max(0, Math.min(3, n | 0)), step = ui.STAR_STEP || 0.32;
    for (let i = 0; i < k; i++) starTimers.push(setTimeout(() => audio.sfx('gem'), (0.35 + i * step) * 1000 + 120));
    if (k === 3) starTimers.push(setTimeout(() => audio.sfx('perfectLand'), (0.35 + 3 * step) * 1000 + 160));
  }
  // Corrección V86/V87 · Nada tapa la cinemática Cross: el banner de tramo, el aviso
  // «¡A RAMPEAR!» y la pista inicial esperan en cola mientras el flashback de Papito
  // (V86) o la llegada de Sofía (V85) estén activos, y salen al entrar a gameplay,
  // igual que en una entrada normal sin cinemática. Saltar una fase no los suelta:
  // solo se sueltan cuando ya no queda ninguna fase activa.
  let crossCinePending = [];
  const crossCineActive = () => !!(MXR && MXR.cinematicActive && MXR.cinematicActive());
  function flushCrossCinePending() {
    if (!crossCinePending.length || crossCineActive()) return;
    const list = crossCinePending; crossCinePending = [];
    handleCrossEvents(list);
  }
  function startCross(trackIndex) {
    if (!NS.Motocross || !MXR) return;
    crossCinePending = [];
    audio.ensure();
    exitChase();
    const practice = !!opt.freeSelect;
    input.releaseAll(); ui.clearOverlays();
    cross = NS.Motocross.createMotocross({ difficulty: opt.difficulty, practice, upgrades: NS.Upgrades ? NS.Upgrades.effects(G.save) : null });
    cross.newRun({ track: trackIndex | 0 });
    if (G.world) G.state = 'menu';
    relabelControls('cross');
    ui.show(null);
    R.preload(MXR.urls(), 3).catch(() => {});
    // V85 · Cinemática de llegada (primera vez, como La Calzada): Sofía camina a la pista y se
    // sube a la moto dentro del propio Cross; saltable con cualquier tecla/botón/tap, sin tocar
    // guardado ni balance. Con cinemáticas apagadas o modo calma entra directo a jugar.
    // V86/V88 · Primera vez: flashback de Papito Stoker (papá de Sofía, no conductor de
    // Cross; pasó en su moto y conoció a Viridiana) y después la llegada V85. Saltable por fase.
    const showFlashback = opt.cinematics && !calm() && store.get(CROSS_FLASHBACK_KEY, '0') !== '1' && MXR.startFlashback;
    const showIntro = opt.cinematics && !calm() && store.get(CROSS_CINE_KEY, '0') !== '1' && MXR.startIntro;
    if (showFlashback) {
      MXR.startFlashback(showIntro);
      if (!practice) store.set(CROSS_FLASHBACK_KEY, '1');
      if (showIntro && !practice) store.set(CROSS_CINE_KEY, '1');
    } else if (showIntro) {
      MXR.startIntro();
      if (!practice) store.set(CROSS_CINE_KEY, '1');
    } else if (MXR.skipIntro) MXR.skipIntro();
    audio.setTramo(0, false, 'cross');
    if (opt.music) audio.start();
    if (cross.setFxQuality) cross.setFxQuality(quality, calm());   // V87: conteo FX por calidad/calma
    acc = 0;
    if (interp) interp.reset();
    handleCrossEvents(cross.drainEvents());
  }
  function exitCross() {
    crossCinePending = [];
    if (MXR && MXR.skipIntro) MXR.skipIntro();
    if (!cross) return;
    if (audio.crossEngineOff) audio.crossEngineOff();   // V87: sin osciladores huérfanos al salir
    if (audio.engine) audio.engine(false);
    cross = null; relabelControls(false);
  }
  function retryCross() { if (!cross) return; crossCinePending = []; if (MXR.skipIntro) MXR.skipIntro(); cross.retry(); ui.show(null); if (opt.music) audio.start(); if (interp) interp.reset(); handleCrossEvents(cross.drainEvents()); }
  // V69 avisos de primera vez por guardado (una sola vez, no en cada reintento).
  function firstHint(key, text) {
    G.save.hints69 = G.save.hints69 || {};
    if (G.save.hints69[key]) return;
    G.save.hints69[key] = true; saveNow();
    /* V105: indicaciones de primera vez fuera del gameplay (estan en la guia/selector). */
  }
  function handleCrossEvents(list) {
    for (const e of list) {
      // Durante la cinemática Cross ningún aviso de entrada tapa la escena: se difiere.
      if ((e.type === 'chapter' || e.type === 'message') && crossCineActive()) { crossCinePending.push(e); continue; }
      switch (e.type) {
        case 'message': ui.toast(e.text, e.priority, 2.4); break;
        case 'chapter': ui.chapter(e.index, { title: e.track.title, line: e.track.subtitle, driver: (input.pad && input.pad.active)
          ? 'Mando: RT acelera (suave o a fondo), LT reversa, la palanca inclina poco o mucho, A salta, B nitro. En el aire: X SUPERMAN, Y SIN MANOS, abajo LÁTIGO.'
          : 'Acelera con ⚡, frena y retrocede con ↺, salta con K. Joystick: arriba gas, abajo reversa, a los lados inclinas (poco o mucho). En el aire: ↓ LÁTIGO, SUPERMAN o SIN MANOS.' }, e.total, true);
          if (e.index === 0) firstHint('cross1', 'PRIMERA PISTA: EN EL AIRE ↓ = LÁTIGO · K EN LO ALTO = ESTRELLA · ATERRIZA CON LA PENDIENTE'); break;
        case 'sfx': audio.sfx(e.name); break;
        case 'boost': audio.vibrate && audio.vibrate(20); break;
        case 'mission': audio.vibrate && audio.vibrate(28); break;   // V65: sin toast duplicado; el aviso grande ya sale en el juego (callout)
        case 'crash': ui.hurtFlash(); if (e.reason !== 'gap') audio.vibrate && audio.vibrate(45); break;   // V87: la zanja vibra por VIB.crossDitch
        // V63.2 · Suspensión: el rebote se asienta con un golpecito suave; a tope, «clonk» de horquilla.
        case 'touchdown': if (e.hop) { audio.sfx('crossSettle'); audio.vibrate && audio.vibrate(12); } break;
        case 'suspBottom': audio.sfx('suspBottom'); break;
        case 'checkpoint': if (!cross.practice) { NS.Motocross.applyCheckpoint(G.save, cross.trackIndex); saveNow(); } break;
        case 'gameover':
          audio.stop(); audio.sfx('lose');
          if (!cross.practice && NS.Progress) { NS.Progress.add(G.save, 'deaths', 1); saveNow(); }
          ui.showCrossResult({ won: false, stats: e.stats, track: e.track, reason: e.reason });
          break;
        case 'victory': {
          audio.sfx('win'); audio.sfx('luna'); audio.sfx('morita');
          let banked = null;
          if (!cross.practice) { banked = NS.Motocross.applyVictory(G.save, e.stats); saveNow(); }
          ui.showCrossResult({ won: true, stats: e.stats, stars: e.stars, rank: e.rank, nextTrack: e.nextTrack,
            nextMission: e.nextTrack == null && !cross.practice ? 'puente_grande' : null, banked, bank: G.save.bank });
          starChime(e.stars);
          break;
        }
        default: break;
      }
    }
  }
  function saveNow() { if (!(chase && chase.practice) && !(cross && cross.practice)) store.set(SAVE_KEY, JSON.stringify(G.save)); }
  let lastTakedownFxAt = -Infinity;   // V66: derribo y su letrero pueden llegar juntos; la háptica no se duplica
  function handleChaseEvents(list) {
    // V60: la Calzada (fuera de práctica) también cuenta derribos, jefes, ayudas de las gatas y caídas.
    const PRG = NS.Progress, counts = !!(PRG && chase && !chase.practice);
    let check = false;
    for (const e of list) {
      if (counts) { PRG.chaseEvent(G.save, e); if (e.type === 'takedown' || e.type === 'bossDefeated' || e.type === 'cats') check = true; }
      switch (e.type) {
        case 'message': ui.toast(e.text, e.priority, 2); break;
        case 'chapter': if (e.index === 0) firstHint('calzada0', 'PRIMER ACTO: PASA ROZANDO CIVILES PARA ENCADERAR · LA RAMPA DEL CENTRO ES DE PRÁCTICA'); ui.chapter(e.index, { title: e.section.title, line: e.section.line, art: CALZADA_CARD_ART[e.section.id] || (CR.cardArt ? CR.cardArt(e.section.id) : null), driver: e.index === 4 ? 'Al fondo, la barranca. Del otro lado sigue el camino a Puente Grande.' : 'Sirenas a lo lejos. ¡No te detengas!' }, e.total, true); if (chase.t > 0.5) audio.sfx('chapter'); break;
        case 'checkpoint': { audio.sfx('checkpoint'); let dep=null; if (!chase.practice) { dep=NS.Chase.applyCheckpoint(G.save, e.section, e.stats); if(PRG&&dep.banked) check=true; saveNow(); } ui.toast('PUNTO DE REAPARICIÓN · TRAMO ' + (e.section + 1) + (dep&&dep.banked?' · +'+dep.banked+' ◆ AL BANCO':''), 2, 1.6); break; }
        case 'sfx': audio.sfx(e.name); break;
        case 'hurt': audio.sfx('hurt'); ui.hurtFlash(); break;   // V67: la háptica va solo en VIB.hurt (antes vibraba dos veces)
        case 'boost': audio.vibrate && audio.vibrate(20); break;
        case 'cats': audio.sfx('cats'); audio.sfx('lunaAlert'); break;
        case 'noTurbo': turboVacio(); break;
        case 'takedown': audio.sfx('otroGato'); audio.vibrate && audio.vibrate([25, 30, 45]); lastTakedownFxAt = performance.now(); break;
        // V66 · Eventos de racha (si el núcleo los emite): sonido y vibración suaves, sin toast — el letrero
        // en pantalla ya lo anuncia y un aviso más taparía la caja de desafío. El tono sube con la racha.
        case 'nearMiss': audio.sfx('nearMiss', 1 + Math.min(0.5, 0.06 * (e.chain || e.n || e.mult || 0))); break;   // la háptica va en la tabla VIB de audio.js
        case 'chain': audio.sfx('chain', 1 + Math.min(0.5, 0.05 * (e.chain || e.n || e.mult || 0))); break;
        case 'chainBreak': audio.sfx('chainBreak'); break;
        case 'takedownBanner':
          if (performance.now() - lastTakedownFxAt > 500) { audio.sfx('takedown'); lastTakedownFxAt = performance.now(); }   // háptica en VIB
          break;
        case 'foeWindup': if (e.foe.boss) audio.bossCue('drone', 'windup', 0); else audio.sfx('alert'); break;
        case 'bossIntro': audio.bossCue('drone', 'intro', 0); ui.toast('JEFE: ' + e.foe.name, 4, 2.6); break;
        case 'bossHit': audio.bossCue('drone', 'hit', 0); break;
        case 'bossPhase': audio.bossCue('drone', 'windup', 0); break;
        case 'bossDefeated': { audio.bossCue('drone', 'defeat', 0);
          // V69: depósito idempotente al caer cada miniboss (depositDelta V68: repetir no duplica).
          if (e.mini && !chase.practice) { const dep = NS.Chase.depositDelta(G.save, chase.stats); if (dep.banked) { saveNow(); ui.toast('DEPÓSITO · +' + dep.banked + ' ◆ AL BANCO' + (dep.retoReward ? ' · ◆ RETO DE CADENA ×5 +' + dep.retoReward : dep.reduced ? ' · DEPÓSITO REDUCIDO POR REPETICIÓN' : ''), 3, 1.8); } }
          break; }
        case 'finale': ui.clearOverlays(); audio.stop(); audio.sfx('honk'); break;
        case 'splash': audio.vibrate && audio.vibrate([40, 30, 60]); break;
        case 'gameover':
          audio.stop(); audio.sfx('lose');
          ui.showChaseResult({ won: false, stats: e.stats, section: e.section, reason: e.reason, banked: e.stats?e.stats.bankedTotal|0:0, bank: chase.practice?null:G.save.bank });
          break;
        case 'victory': {
          audio.sfx('win'); audio.sfx('luna'); audio.sfx('morita');
          let achievements = [];
          let dep=null; if (!chase.practice) { dep=NS.Chase.applyVictory(G.save, e.stats); if (PRG) achievements = PRG.check(G.save); saveNow(); }
          const show = () => { ui.showChaseResult({ won: true, stats: e.stats, stars: e.stars, best: G.save.chase, achievements, banked: dep?dep.bankedTotal:(e.stats.bankedTotal|0), bank: chase.practice?null:G.save.bank, rank: dep?dep.rank:null, reduced: dep?dep.reduced:false, retoReward: dep?dep.retoReward:0 }); starChime(e.stars || 1); };
          if (opt.cinematics && NS.ToxiPlayer && NS.ToxiPlayer.play({ set: 'calzada_fin', finishLabel: 'CONTINUAR', onDone: show })) break;
          show();
          break;
        }
        default: break;
      }
    }
    if (check && chase && chase.state === 'playing') {
      const got = PRG.check(G.save);
      if (got.length) { for (const a of got) ui.achievement(a); audio.sfx('key'); saveNow(); }
    }
  }

  /** Aplica las opciones a cada módulo (se llama al arrancar y tras cada cambio). */
  function applyOptions() {
    G.assist.catsHelp = opt.catsHelp; G.assist.relaxed = opt.relaxed; G.assist.contracts = contractMode();
    const highFx = opt.quality !== 'rendimiento';
    const isCalm = syncCalm(), shakeMul = isCalm ? 0 : { normal: 1, suave: 0.45, no: 0 }[opt.shake];
    R.setOptions({
      shake: shakeMul, calm: isCalm, contrast: !!opt.contrast,
      landingRing: opt.landingRing,
      ninaLook: opt.ninaLook,
      quality: opt.quality,
      cine: opt.cineFx,
      grade: opt.cineFx && highFx,
      bloom: opt.hdrBloom && highFx,
      volumetrics: opt.volumetrics && highFx,
      adornos: !!opt.adornos
    });
    if (CR) CR.setOptions({ adornos: !!opt.adornos, shake: shakeMul, calm: isCalm, contrast: !!opt.contrast, zoomMul: { cerca: 1.12, normal: 1, lejos: 0.82 }[opt.zoom] || 1, fx: opt.quality === 'rendimiento' ? 0.7 : 1 });   // V66.1: la opción ZOOM también manda en La Calzada
    if (MXR) MXR.setOptions({ adornos: !!opt.adornos, shake: shakeMul, calm: isCalm, contrast: !!opt.contrast, fx: opt.quality === 'rendimiento' ? 0.7 : 1 });
    if (cross && cross.setFxQuality) cross.setFxQuality(quality, isCalm);
    if (NS.ToxiPlayer && NS.ToxiPlayer.setLook) NS.ToxiPlayer.setLook(opt.ninaLook);
    const zf = { cerca: 0.86, normal: 1, lejos: 1.2 }[opt.zoom] || 1;
    G.viewScale = zf;
    const body = document.body;
    // V67: «grande» (1.2) en vertical estrecho solapaba joystick y racimo; se limita por ancho/orientación.
    const ctlBase = { chico: 0.84, normal: 1, grande: 1.2 }[opt.ctlSize] || 1;
    const vw = root.innerWidth || 0, vh = root.innerHeight || 0;
    const ctlCap = vw && vh && vw < vh ? Math.max(0.84, Math.min(1.2, vw / 430)) : (vh && vh < 420 ? Math.max(0.84, Math.min(1.2, vh / 360)) : 1.2);
    body.style.setProperty('--ctl-scale', String(Math.min(ctlBase, ctlCap)));
    body.classList.toggle('lefty', !!opt.lefty);
    body.classList.toggle('bigText', opt.textSize === 'grande');   // V59.2.0: marcador, avisos y letreros más grandes
    body.classList.toggle('showFps', !!opt.fps); body.classList.toggle('contrast', !!opt.contrast); body.classList.toggle('calm', isCalm);
    body.classList.toggle('uhd4k', opt.quality === '4k');
    audio.setVolumes(opt.musicVol / 100, opt.sfxVol / 100);
    // V65 · Calidad gráfica: 4K ULTRA (1.0 + supersampling 4K), MÁXIMA (1.0) y RENDIMIENTO (0.7) fijan la resolución.
    if (opt.quality === '4k' || opt.quality === 'alta' || opt.quality === 'rendimiento') {
      quality = opt.quality === 'rendimiento' ? 0.7 : 1;
      R.setQuality(quality);
    } else if (LIG) { quality = NIVELES[nivel]; R.setQuality(quality); }   // V116.4: la última medida que aguantó este teléfono
    resize();
  }

  // V58.6: los botones rápidos MÚSICA y EFECTOS (pausa) apagan y vuelven a encender el sonido. Antes llamaban a
  // 'music'/'sfx', que no existían en OPTION_SPEC (desde V50 son volúmenes), y tocarlos no hacía nada.
  const lastVol = { musicVol: 100, sfxVol: 100 };
  function setOption(k) {
    audio.ensure();
    if (k === 'music' || k === 'sfx') {
      const key = k + 'Vol';
      if (opt[key] > 0) { lastVol[key] = opt[key]; opt[key] = 0; } else opt[key] = lastVol[key] || 100;
      store.set('camion-opt-' + key, String(opt[key]));
      if (key === 'musicVol') { if (opt.music && (G.state === 'playing' || G.state === 'transition')) audio.start(); else if (!opt.music) audio.stop(); }
      applyOptions(); ui.paintOpts(opt); audio.sfx('ui');
      return;
    }
    const list = OPTION_SPEC[k];
    if (!list) return;
    const cur = opt[k], i = list.indexOf(cur);
    const next = list[(i + 1) % list.length];
    opt[k] = next;
    if (k === 'quality') uhdFactory = false;
    if (k === 'difficulty') { store.set('camion-opt-diff', next); G.difficulty = next; }
    else store.set('camion-opt-' + k, typeof next === 'boolean' ? (next ? '1' : '0') : String(next));
    if (k === 'musicVol') { if (opt.music && (G.state === 'playing' || G.state === 'transition')) audio.start(); else if (!opt.music) audio.stop(); }
    applyOptions();
    ui.paintOpts(opt);
    if (k === 'freeSelect') ui.paintMenu(G, opt);
    audio.sfx('ui');
    if (k === 'vib' && opt.vib) audio.vibrate(30);
  }

  function resetProgress() {
    for (const key of [SAVE_KEY, 'camion-v35-save', 'camion-v34-save', 'camion-v33-save', 'camion-unlocked', 'camion-best-score', 'camion-descent-best', 'camion-cinematic-seen', MARINE_CINE_KEY, GDL_CINE_KEY, SPACE_CINE_KEY, 'camion-cinematic-calzada-seen', 'camion-cinematic-cross-seen', 'camion-cinematic-cross-flashback-viridiana-seen', PARAFALLS_CINE_KEY, 'camion-puente-grande-arrival', 'camion-puente-grande-cleared', 'camion-zona-cero-anunciado']) {
      try { root.localStorage.removeItem(key); } catch (_) { /* sin almacenamiento */ }
    }
    for (let i = 0; i < 40; i++) { try { root.localStorage.removeItem('camion-boss-cinematic-v38-scene-' + i); } catch (_) { /* nada */ } }
    bossCinematicSeen.clear();
    G.save = NS.Game.defaultSave();
    if (NS.Progress) NS.Progress.ensure(G.save);
    store.set(SAVE_KEY, JSON.stringify(G.save));
    ui.paintMenu(G, opt);
    refreshCineMenu();
    ui.toast('PROGRESO BORRADO', 2, 2);
  }

  /* V62 · EDICIÓN PREMIUM · Respaldo de la partida: un JSON legible con versión y fecha. Sirve para cambiar de
     teléfono, guardar una copia o recuperar el progreso si el navegador borra los datos. */
  function exportSave() {
    try {
      const payload = {
        juego: 'Se me fue el camión',
        formato: 1,
        version: C.version,
        exportado: new Date().toISOString(),
        partida: G.save
      };
      const name = 'se-me-fue-el-camion-v' + C.version + '-partida.json', text = JSON.stringify(payload, null, 2);
      // V64.1 · En la app Android no hay descargas: la app abre «Guardar como» de Android y avisa cómo terminó.
      if (root.CamionAndroid && root.CamionAndroid.guardarPartida) { root.CamionAndroid.guardarPartida(name, text); return; }
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      root.setTimeout(() => URL.revokeObjectURL(url), 4000);
      ui.toast('PARTIDA EXPORTADA', 3, 2);
    } catch (_) { ui.toast('NO SE PUDO EXPORTAR', 3, 5); }
  }
  function importSave(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result));
        const save = raw && raw.partida ? raw.partida : raw;
        if (!save || typeof save !== 'object' || Array.isArray(save) || !save.missions || typeof save.missions !== 'object' || Array.isArray(save.missions)) throw new Error('formato');
        // V67: normalizar contra defaults y rangos antes de reemplazar (banco, mejoras, misiones, stats…).
        const clean = NS.Game.normalizeSave ? NS.Game.normalizeSave(save) : save;
        if (!root.confirm('¿Reemplazar tu partida actual por la del archivo? El progreso de este dispositivo se perderá.')) return;
        G.save = clean;
        if (NS.Progress) NS.Progress.ensure(G.save);
        store.set(SAVE_KEY, JSON.stringify(G.save));
        ui.paintMenu(G, opt);
        refreshCineMenu();
        ui.toast('PARTIDA IMPORTADA · V' + C.version, 3, 2);
      } catch (_) { ui.toast('ARCHIVO NO VÁLIDO', 3, 5); }
    };
    reader.onerror = () => ui.toast('NO SE PUDO LEER EL ARCHIVO', 3, 5);
    reader.readAsText(file);
  }

  /* V77 · ZONA CERO · SOFÍA: nivel nuevo tras pasar La Calzada («atrapame»). El juego completo vive en
     zona_cero.html (archivo único) dentro de un iframe a pantalla completa: funciona web y en el APK sin red,
     y su guardado (claves sofia-zona-cero-*) no pisa el de este juego (camion-*). El puente de zona_cero.html
     avisa por postMessage al salir y cuando libera una zona nueva: +50 ◆ por zona, una sola vez por zona. */
  const calzadaGanada = () => !!G.save && ((G.save.cleared && G.save.cleared.calzada > 0) || (G.save.chase && G.save.chase.wins > 0));
  const zonaUnlocked = () => C.todoAbierto || calzadaGanada();   // V116.4: abierta desde el inicio
  let zonaOverlay = null, zonaFrame = null, zonaRewardMsg = '';
  let zonaBack = null, zonaBackT = 0, zonaPartida = false;
  /* V116.3: «← SE ME ESCAPÓ» estaba encima de la calle y un roce cerraba la zona a media partida. La página avisa cada segundo
     y medio si se está jugando (o si una hoja suya ocupa esa esquina) y mientras tanto el botón se guarda; si deja de avisar,
     a los 5 segundos regresa solo, para que nadie se quede sin salida. */
  function zonaBoton(ver) {
    clearTimeout(zonaBackT);
    if (!zonaBack) return;
    zonaBack.style.display = ver ? '' : 'none';
    if (!ver) zonaBackT = setTimeout(() => zonaBoton(true), 5000);
  }
  function closeZonaCero() {
    if (zonaOverlay) { zonaOverlay.remove(); zonaOverlay = null; zonaFrame = null; }
    clearTimeout(zonaBackT); zonaBack = null; zonaPartida = false;
    document.body.classList.remove('zonaCeroOn', 'zonaCeroMenu');
    ui.paintMenu(G, opt); ui.show('menu');
    if (!titleOn) menuMusic();
    if (zonaRewardMsg) { ui.toast(zonaRewardMsg, 3, 3.2); zonaRewardMsg = ''; }
  }
  /** `zona` (0 a 6): la parada elegida en el menú; sin ella, la página abre en la primera zona que falta liberar. */
  function openZonaCero(zona) {
    if (!zonaUnlocked()) { ui.toast('🔒 PASA LA CALZADA · ATRÁPAME PARA ABRIR ZONA CERO', 4, 2.6); return; }
    input.releaseAll(); ui.clearOverlays(); audio.stop();
    if (zonaOverlay) zonaOverlay.remove();
    const ov = document.createElement('div');
    ov.id = 'zonaCeroOverlay';
    ov.setAttribute('style', 'position:fixed;inset:0;z-index:60;background:#12081f url(assets/zona_cero/entrada_arcos.webp) center/cover no-repeat');
    const fr = document.createElement('iframe');
    const pide = [zona >= 0 && zona < 7 ? 'zona=' + ((zona | 0) + 1) : '', C.todoAbierto ? '' : 'candados=1'].filter(Boolean).join('&');
    fr.src = 'zona_cero.html' + (pide ? '?' + pide : ''); fr.title = 'Zona Cero · Sofía';
    fr.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;border:0;background:transparent');
    fr.setAttribute('allow', 'autoplay; fullscreen; gamepad');
    const loading = document.createElement('div');
    loading.id = 'zonaCeroLoading'; loading.textContent = '🧟 CARGANDO ZONA CERO…';
    loading.setAttribute('style', 'position:absolute;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2;padding:10px 16px;border-radius:999px;background:rgba(10,6,24,.85);color:#eaffd0;font:800 14px system-ui,sans-serif;pointer-events:none');
    fr.addEventListener('load', () => { loading.remove(); try { fr.focus(); } catch (_) { /* nada */ } });
    const back = document.createElement('button');
    back.type = 'button'; back.textContent = '← SE ME ESCAPÓ';
    back.setAttribute('aria-label', 'Volver a Se me escapó otra vez');
    back.setAttribute('style', 'position:absolute;top:max(8px,env(safe-area-inset-top));left:max(8px,env(safe-area-inset-left));z-index:2;min-height:44px;padding:10px 14px;border-radius:999px;border:2px solid #b6ff5e;background:rgba(10,6,24,.82);color:#eaffd0;font:800 13px system-ui,sans-serif;cursor:pointer');
    // V116.3: con una partida en pausa, salir la pierde: el primer toque lo dice y el segundo sale.
    back.addEventListener('click', (ev) => {
      if (!zonaPartida || back.dataset.seguro) return;
      ev.stopImmediatePropagation();
      back.dataset.seguro = '1'; back.textContent = '¿SALIR? PIERDES LA PARTIDA';
      setTimeout(() => { delete back.dataset.seguro; back.textContent = '← SE ME ESCAPÓ'; }, 2600);
    }, true);
    back.onclick = closeZonaCero;
    clearTimeout(zonaBackT); zonaBack = back; zonaPartida = false;
    ov.appendChild(fr); ov.appendChild(loading); ov.appendChild(back); zonaFrame = fr;
    document.body.appendChild(ov);
    zonaOverlay = ov;
    // V116.1: con la clase, el gesto desde el borde de Android no saca del nivel a media partida (guarda de la V64.1).
    document.body.classList.add('zonaCeroOn');
    try { fr.focus(); } catch (_) { /* nada */ }
  }
  root.addEventListener('message', (e) => {
    const d = e && e.data;
    if (!d || typeof d !== 'object') return;
    // V78: solo el iframe de Zona Cero puede cerrar el nivel o pagar cristales.
    if ((d.type === 'zona-cero:close' || d.type === 'zona-cero:progress') && (!zonaFrame || e.source !== zonaFrame.contentWindow)) return;
    if (d.type === 'zona-cero:close') { closeZonaCero(); return; }
    if (d.type === 'zona-cero:estado') {
      if (!zonaFrame || e.source !== zonaFrame.contentWindow) return;
      zonaPartida = !!d.partida; zonaBoton(!d.jugando && !d.hoja);
      document.body.classList.toggle('zonaCeroMenu', !d.jugando);
      return;
    }
    if (d.type === 'zona-cero:progress') {
      const zones = Math.max(0, Math.min(7, d.cleared | 0));
      if (!G.save.cleared) G.save.cleared = {};
      if (!G.save.missions) G.save.missions = {};
      const rewarded = Math.max(0, Math.min(7, G.save.zonaCeroRewarded | 0));
      if (zones > rewarded) {
        const gain = (zones - rewarded) * 50;
        G.save.bank = (G.save.bank | 0) + gain;
        G.save.zonaCeroRewarded = zones;
        zonaRewardMsg = '🧟 ZONA CERO · +' + gain + ' ◆ AL BANCO';
      }
      G.save.cleared.zona_cero = Math.max(G.save.cleared.zona_cero | 0, zones);
      G.save.missions.zona_cero = Math.max(G.save.missions.zona_cero | 0, Math.min(7, zones + 1));
      store.set(SAVE_KEY, JSON.stringify(G.save));
    }
  });
  /* Tarjeta una sola vez, al volver al menú ya con La Calzada pasada (la historia sigue en Zona Cero, aunque ya se pudiera entrar). */
  function maybeAnnounceZonaCero() {
    if (!calzadaGanada() || store.get('camion-zona-cero-anunciado', '0') === '1' || document.getElementById('zonaUnlockCard')) return;
    store.set('camion-zona-cero-anunciado', '1');
    const ov = document.createElement('div');
    ov.id = 'zonaUnlockCard';
    ov.setAttribute('style', 'position:fixed;inset:0;z-index:61;display:grid;place-items:center;background:rgba(8,4,20,.72);padding:16px');
    // V83: la tarjeta nunca es más alta que la pantalla (en horizontal los botones
    // quedaban fuera): alto acotado con scroll propio e imagen con tope en dvh.
    ov.innerHTML = '<div class="zonaUnlockBox" style="max-width:560px;width:100%;max-height:calc(100dvh - 32px);overflow-y:auto;border-radius:18px;border:2px solid #b6ff5e;background:#170b2e;color:#fff;font-family:system-ui,sans-serif;text-align:center;box-shadow:0 18px 60px rgba(0,0,0,.6)">' +
      '<img class="zonaUnlockImg" src="assets/zona_cero/desbloqueo_minerva.webp" alt="La Minerva al atardecer, Zona Cero" style="width:100%;display:block;max-height:34dvh;object-fit:cover">' +
      '<div class="zonaUnlockBody" style="padding:16px 18px 18px"><div style="letter-spacing:.18em;font-size:12px;color:#b6ff5e;font-weight:800">' + (C.todoAbierto ? 'LA HISTORIA SIGUE AQUÍ' : 'NIVEL NUEVO DESBLOQUEADO') + '</div>' +
      '<h2 style="margin:6px 0 8px;font-size:28px">🧟 ZONA CERO · SOFÍA</h2>' +
      '<p style="margin:0 0 14px;line-height:1.45">Pasaste La Calzada. Guadalajara cayó ante los infectados: defiéndela zona por zona y gana cristales para tu banco.</p>' +
      '<button type="button" data-zona-enter style="padding:12px 22px;border-radius:999px;border:0;background:#b6ff5e;color:#170b2e;font:900 16px system-ui,sans-serif;cursor:pointer">¡A DEFENDER GUADALAJARA!</button> ' +
      '<button type="button" data-zona-later style="padding:12px 18px;border-radius:999px;border:2px solid #b6ff5e;background:transparent;color:#eaffd0;font:800 15px system-ui,sans-serif;cursor:pointer">AHORA NO</button></div></div>';
    ov.querySelector('[data-zona-enter]').onclick = () => { ov.remove(); openZonaCero(); };
    ov.querySelector('[data-zona-later]').onclick = () => ov.remove();
    document.body.appendChild(ov);
  }
  function startRun(mission, tramo, skipIntro) {
    audio.ensure();
    if (mission === 'zona_cero') { openZonaCero(tramo); return; }
    if (mission === 'puente_grande') {
      input.releaseAll(); ui.clearOverlays(); audio.stop();
      survive = true;
      if (NS.IntegratedSurvive) { NS.IntegratedSurvive.skipArrival = !opt.cinematics || store.get('camion-puente-grande-arrival', '0') === '1'; NS.IntegratedSurvive.options = { adornos: opt.adornos ? 1 : 0, dificultad: opt.difficulty, shake: opt.shake, botones: opt.ctlSize, zurdos: opt.lefty?1:0, texto: opt.textSize, musica: opt.musicVol, efectos: opt.sfxVol, vib: opt.vib?1:0, calm: calm()?1:0, contraste: opt.contrast?1:0, calidad: opt.quality === 'rendimiento' ? 'rendimiento' : opt.quality === 'auto' || uhdFactory ? 'auto' : 'alta' }; }
      if (opt.cinematics && store.get('camion-puente-grande-arrival', '0') !== '1') store.set('camion-puente-grande-arrival', '1');
      if (NS.IntegratedSurvive) NS.IntegratedSurvive.open();
      return;
    }
    if (mission === 'calzada') { startChase(tramo | 0, skipIntro); return; }
    if (mission === 'motocross') { startCross(tramo | 0); return; }
    exitChase();
    exitCross();
    const isSpecial = typeof mission === 'string' && NS.LEVELS && NS.LEVELS.SPECIAL_MISSIONS && NS.LEVELS.SPECIAL_MISSIONS[mission];
    if (!isSpecial) mission = mission | 0;
    tramo = tramo | 0;
    const practice = !!opt.freeSelect; // acceder a cualquier tramo no falsifica el progreso ni fuerza práctica
    const go = () => {
      if (!practice && mission === 0 && tramo === 0) store.set('camion-cinematic-seen', '1');
      input.releaseAll(); ui.clearOverlays();
      if(mission===2){bossCinematicSeen.delete('practice:2');bossCinematicSeen.delete('story:2');}
      G.newRun({ mission, startTramo: tramo, difficulty: opt.difficulty, practice });
      afterStart();
    };
    if (!skipIntro && mission === 0 && tramo === 0 && !cinematicSeen()) {
      if (NS.ToxiPlayer && NS.ToxiPlayer.play({ set: 'prologo', onDone: go })) return;
      ui.showCinematic(go);
    } else if (!skipIntro && mission === 1 && tramo === 0 && opt.cinematics && !guadalajaraCineSeen() && NS.ToxiPlayer) {
      const arrive = () => { if (!practice) store.set(GDL_CINE_KEY, '1'); refreshCineMenu(); go(); };
      // V58.8.30: la llegada al centro ya va con la ropa de calle con la que se juega Guadalajara.
      if (!NS.ToxiPlayer.play({ set: 'guadalajara', look: opt.ninaLook, finishLabel: '¡AL CENTRO!', onDone: arrive })) go();
    } else if (!skipIntro && mission === 2 && tramo === 0 && opt.cinematics && !marineCineSeen() && NS.ToxiPlayer) {
      // Terminarla o saltarla cuenta como vista (se repite desde el menú) y en ambos casos empieza la misión.
      const dive = () => { if (!practice) store.set(MARINE_CINE_KEY, '1'); refreshCineMenu(); go(); };
      if (!NS.ToxiPlayer.play({ set: 'marino', look: opt.ninaLook, finishLabel: '¡AL AGUA!', onDone: dive })) go();
    } else if (!skipIntro && mission === 3 && tramo === 0 && opt.cinematics && store.get(SPACE_CINE_KEY, '0') !== '1' && NS.ToxiPlayer) {
      const land = () => { if (!practice) store.set(SPACE_CINE_KEY, '1'); refreshCineMenu(); go(); };
      if (!NS.ToxiPlayer.play({ set: 'espacio', finishLabel: '¡A LA ESTACIÓN!', onDone: land })) go();
    } else if (!skipIntro && mission === 4 && tramo === 0 && opt.cinematics && !parafallsCineSeen()) {
      const enterParafalls = () => { if (!practice) store.set(PARAFALLS_CINE_KEY, '1'); refreshCineMenu(); go(); };
      if (!NS.ToxiPlayer || !NS.ToxiPlayer.play({ set: 'parafalls', finishLabel: '¡AL PARAFALLS!', onDone: enterParafalls })) go();
    } else go();
  }
  function playStory() {
    audio.ensure();
    if (NS.ToxiPlayer && NS.ToxiPlayer.play({ set: 'prologo', onDone: (fin) => { if (fin) startRun(0, 0, true); } })) return true;
    return false;
  }
  function playEpilogue() { audio.ensure(); return !!(NS.ToxiPlayer && NS.ToxiPlayer.play({ set: 'epilogo' })); }
  /* ---------- V60.2 · La película (V60.3: de corrido) ----------
     Todas las cinemáticas del juego en el orden de la historia, con las de los jefes (sin su «plan de batalla»), una
     tras otra y con una tarjeta de título negra entre cada una. 🎬 PELÍCULA la pasa completa, desde el principio. */
  const CINE = [ // V111: bg = arte verdadero del mundo en la tarjeta de capitulo (antes negro puro)
    { set: 'prologo', title: '¡SONÓ LA CAMPANA!', bg: 'assets/scenes/school_miguel_hidalgo/01_aulas_superiores.webp', kicker: 'LA ESCUELA · PRÓLOGO', line: 'Sofía sale del salón con Luna y Morita. En la mochila lleva seis llaves que nadie debe ver.' },
    { boss: 'dog', title: 'EL PERRO FURIOSO', bg: 'assets/scenes/school_miguel_hidalgo/02_patio_escolar.webp', kicker: 'LA ESCUELA · JEFE', line: 'Un ladrido retumba en la azotea: alguien bloquea la escalera hacia abajo.' },
    { set: 'guadalajara', title: 'RUMBO A GUADALAJARA', bg: 'assets/scenes/guadalajara_pro_v2/bg_centro_historico_pro_v2.webp', kicker: 'GUADALAJARA · LLEGADA', line: 'En el camión, Sofía cambia el uniforme por su ropa de calle. Destino: el centro.' },
    { boss: 'kid', title: 'EL DUEÑO DEL PERRO', bg: 'assets/scenes/generated/plaza_jacarandas_noche.webp', kicker: 'GUADALAJARA · JEFE', line: 'El perro se escapó, y su dueño, de 12 años, cree que Sofía lo asustó.' },
    { set: 'calzada', title: '¡POR FIN, LA RUTA 6!', bg: 'assets/scenes/generated/terminal_guadalajara_amanecer.webp', kicker: 'LA CALZADA · LA MOTO', line: 'Junto al Parque Agua Azul espera una moto que Sofía conoce muy bien.' },
    { set: 'calzada_fin', title: 'EL VUELO', bg: 'assets/scenes/generated/barranca_bosque_lago_v116.webp', kicker: 'LA CALZADA · EL FINAL', line: 'Al final de la Calzada, el puente de la barranca… y el río abajo.' },
    { set: 'marino', title: '¿DÓNDE ESTOY?', bg: 'assets/cinematica/marino/fondo_playa.webp', kicker: 'EL SUBMARINO · LLEGADA', line: 'Sofía despierta en una isla y recuerda lo que Papito Estoker le contaba del mar.' },
    { boss: 'poseidon', title: 'POSEIDÓN, REY DEL MAR', bg: 'assets/cinematica/marino/fondo_santuario.webp', kicker: 'EL SUBMARINO · JEFE', line: 'En el santuario del fondo, una figura enorme cierra el paso con su tridente.' },
    { set: 'espacio', title: 'RUMBO A LA LUNA', bg: 'assets/cinematica/llegadas/estacion_lunar.webp', kicker: 'EL ESPACIO · LLEGADA', line: 'Una cápsula en el fondo del mar lleva a la estación sobre el cráter.' },
    { boss: 'drone', title: 'EL EMPERADOR MARCIANO', bg: 'assets/backgrounds/secretos/espacial_oculto.webp', kicker: 'EL ESPACIO · JEFE', line: 'Frente al módulo de regreso a la Tierra, algo flota y cierra el paso.' },
    { set: 'parafalls', title: 'EL PORTAL DE PARAFALLS', bg: 'assets/cinematica/parafalls/portal_reveal.webp', kicker: 'CASCADAS DEL CIELO · LLEGADA', line: 'De vuelta en la Tierra, una luz entre las cascadas abre un portal.' },
    { boss: 'guardian_rey', title: 'EL GRAN GUARDIÁN', bg: 'assets/scenes/waterfalls/parafalls_v2/scene_01.webp', kicker: 'CASCADAS DEL CIELO · JEFE', line: 'Frente al portal, el niño que nunca se fue de las cascadas cierra el paso.' },
    { set: 'puente_grande', title: 'PUENTE GRANDE: SOBREVIVE', bg: 'assets/zona_cero/entrada_arcos.webp', kicker: 'PUENTE GRANDE · DESAFÍO FINAL', line: 'La Toxifamilia espera frente a los muros. Sofía debe resistir 15 minutos para abrir la puerta.' },
    { set: 'epilogo', title: 'JUSTO A TIEMPO', bg: 'assets/scenes/generated/zapopan_basilica_noche.webp', kicker: 'ESCENA FINAL', line: 'A 500 metros del muro de Puente Grande, las seis llaves llegan a su destino.' }
  ];
  const cineChapters = () => CINE.map((c, i) => Object.assign({}, c, { n: i + 1 }));
  // V60.3: 🎬 PELÍCULA pasa la historia completa de corrido, sin lista ni candados (como ver una película).
  function openCine() { audio.ensure(); if (G.state !== 'menu') return; playMovie(0, true); }
  let movieRun = 0;
  /** all: todos los capítulos desde `from`; si no, solo el capítulo `from`. */
  function playMovie(from, all) {
    const list = cineChapters().filter((c, i) => (all ? i >= from : i === from));
    if (!list.length) return;
    audio.ensure();
    const run = ++movieRun;
    const bar = document.getElementById('cineBar');
    const finish = () => { if (run !== movieRun) return; movieRun++; if (bar) bar.hidden = true; document.body.classList.remove('cineMovie'); toMenu(); };
    let k = 0;
    const step = () => {
      if (run !== movieRun) return;
      if (k >= list.length) { finish(); return; }
      const c = list[k++], last = k >= list.length;
      ui.showCineCard(c, k, list.length, () => {
        if (run !== movieRun) return;
        if (bar) { bar.textContent = 'CAPÍTULO ' + String(c.n).padStart(2, '0') + ' · ' + c.title; bar.hidden = false; }
        // Terminar o saltar el capítulo sigue con el siguiente; para salir de la película está la tarjeta (✕ SALIR).
        const done = () => { if (bar) bar.hidden = true; step(); };
        const ok = c.set ? NS.ToxiPlayer && NS.ToxiPlayer.play({ set: c.set, look: opt.ninaLook, finishLabel: last ? 'FIN ■' : 'CONTINUAR ▶', onDone: done })
          : ui.showBossCinematic({ kind: c.boss }, done, { movie: true });
        if (!ok) done();
      }, finish);
    };
    step();
  }
  /* La Toxifamilia: entrega una mision SOLO al completar sus escenas.
     Mantiene intacta la seleccion normal del menu y no repite el intro de Sofía. */
  root.addEventListener('camion:toxifamilia:start-mission', (event) => {
    if (G.state !== 'menu') return;
    const detail = event && event.detail || {};
    const m = detail.mission, tramo = detail.tramo;
    if (Number.isInteger(m) && m >= 0 && m < ((NS.LEVELS && NS.LEVELS.MISSIONS && NS.LEVELS.MISSIONS.length) || 0) &&
        Number.isInteger(tramo) && tramo >= 0 && tramo < LEVEL_COUNT) {
      startRun(m, tramo, true);
    }
  });

  let surviveGano = false;   // V116.3: la cinemática del final espera a que se cierre Puente Grande (antes de salir se puede jugar OTRA VEZ)
  function onSurviveClose(){
    if (surviveGano) {
      surviveGano = false;
      if (NS.ToxiPlayer && NS.ToxiPlayer.play({ set: 'puente_grande', ids: ['pg_cierre', 'pg_panel', 'pg_amanecer'], finishLabel: 'VOLVER A MISIONES', onDone: onSurviveClose })) return;
    }
    survive=false;
    ui.paintMenu(G,opt); ui.show('menu');
    if (!titleOn) menuMusic();
  }
  function onSurviveVictory(stats, sigue){
    store.set('camion-puente-grande-cleared', '1');
    if (!G.save.missions) G.save.missions = {};
    if (!G.save.cleared) G.save.cleared = {};
    G.save.missions.puente_grande = Math.max(G.save.missions.puente_grande | 0, 1);
    G.save.cleared.puente_grande = (G.save.cleared.puente_grande | 0) + 1;
    store.set(SAVE_KEY, JSON.stringify(G.save));
    surviveGano = true;
    if (!sigue) onSurviveClose();
  }
  function onSurviveGameover(stats, sigue){ if (!sigue) onSurviveClose(); }
  function wireSurviveCallbacks(){
    if (!NS.IntegratedSurvive) return;
    NS.IntegratedSurvive.onClose=onSurviveClose;
    NS.IntegratedSurvive.onVictory=onSurviveVictory;
    NS.IntegratedSurvive.onGameover=onSurviveGameover;
  }
  root.addEventListener('camion:survive-ready', wireSurviveCallbacks);
  wireSurviveCallbacks();

  /* V63 · Controles de cada mundo: al empezar una misión, un aviso breve con lo que cambia en ese mundo (después del
     cartel del tramo, para no taparlo). El texto se adapta a mando, teclado o pantalla táctil. */
  let bossScanT = 0, hintTimer = 0;
  const CONTROL_HINTS = {
    escuela: 'LA ESCUELA · Suelta SALTAR antes para un salto corto · ↓ en tarimas para bajar · el DASH rompe cajas',
    guadalajara: 'GUADALAJARA · Los toldos rebotan (mantén SALTAR para subir más) · DASH contra un borde bajo: lo subes de un impulso',
    submarino: 'EL SUBMARINO · SALTAR = brazada hacia donde apuntas · ↑/↓ bucear · mantén SALTAR al subir: ¡salto de delfín!',
    espacial: 'LUNA HUECA · Gravedad baja e inercia: frena con tiempo · mantén SALTAR cayendo para el propulsor',
    parafalls: 'CASCADAS · Mantén SALTAR cayendo = paracaídas · PATADA dos veces = Puñetazo Blox · ↓ junto a un plano = construir',
    huentitan: 'HUENTITÁN · Cuerdas y tirolesas: SALTAR te suelta con impulso, ↓ te deja caer',
    metro_l3: 'METRO L3 · Mantén ↓ quieta para mirar abajo antes de saltar a las vías'
  };
  function controlHint() {
    const base = CONTROL_HINTS[G.missionId];
    if (!base) return null;
    const b = document.body.classList;
    const dev = b.contains('padOn') ? 'Mando: inclina poco la palanca para caminar despacio' : b.contains('keysOn') ? 'Teclado: mantén ↓ quieta para mirar abajo' : 'Joystick: inclínalo poco para caminar despacio';
    return base + ' · ' + dev;
  }
  const hintsShown = new Set();   // una vez por misión y sesión: los reintentos no lo repiten
  function scheduleControlHint() {
    clearTimeout(hintTimer);
    const text = controlHint();
    if (!text || !opt.controlHints || hintsShown.has(G.missionId)) return;
    hintsShown.add(G.missionId);
    /* V105: sin indicacion de controles sobre el juego; vive en la guia. */
  }

  function afterStart() {
    lastCombo = 0;
    seenFoeKinds.clear();
    scheduleControlHint();
    ui.show(null);
    acc = 0;
    R.enterWorld(G.missionId);
    R.preload(R.entryArt(G)).catch(() => {});
    // V58.3: primero el tema (para que el mar arranque directo con su banda sonora) y luego la música.
    audio.setTramo(G.tramo, !!G.room, sceneTheme(G.tramo));
    if (opt.music) audio.start();
    handleEvents(G.drainEvents());
  }
  function toMenu() {
    // V60: volver de un panel del menú (guía, logros…) no corta la música; volver de una partida sí la cambia.
    const fromPlay = !!chase || !!cross || survive || G.state !== 'menu';
    if (fromPlay) audio.stop();
    input.releaseAll(); ui.clearOverlays();
    // V60: guarda los contadores de la partida (tiempo jugado, enemigos…); en práctica G.save no cambió.
    if (G.run && !G.run.practice) store.set(SAVE_KEY, JSON.stringify(G.save));
    exitChase();
    exitCross();
    if (survive) {
      survive = surviveGano = false;
      if (NS.IntegratedSurvive) NS.IntegratedSurvive.close({ notify: false });
    }
    if (audio.setDuck) audio.setDuck(false);
    if (G.world) { G.state = 'menu'; }
    ui.paintMenu(G, opt); ui.show('menu');
    if (aplicaDibujo()) return;
    if (!titleOn) menuMusic();
    maybeAnnounceZonaCero();
  }
  /** V116.4 · «Dibujo del juego» se decide antes de crear el primer lienzo: al volver al menú con otra elección, el juego se vuelve a cargar. */
  function aplicaDibujo() {
    if (!NS.Lienzo || QA || opt.dibujo === NS.Lienzo.pedido || /[?&]dibujo=/.test(root.location.search)) return false;
    root.location.reload(); return true;
  }
  const sceneTheme = (i) => { const sc = G.world && G.world.scenes[i]; return sc ? (sc.bg === 'metro' ? 'metro' : sc.bg === 'barranca' ? 'huentitan' : sc.theme) : 'guadalajara'; };
  // V58.8.43 / V60.7: la pausa muestra la misión del tramo actual, La Calzada o Pista de Cross.
  function showPause() { ui.paintPause(chase || cross ? null : G, cross || chase); ui.show('pausePanel'); }
  function togglePause() {
    // V67: con otro panel abierto (opciones desde pausa, menú…) ESC/P no reanuda ni cierra ese panel;
    // solo se pausa sin panel y se reanuda desde el panel de pausa.
    const panel = ui.activePanel ? ui.activePanel() : (document.body.dataset.panel || null);
    if (panel && panel !== 'pausePanel') return;
    if (cross) {
      if (cross.state === 'paused') { cross.state = 'playing'; input.releaseAll(); ui.show(null); audio.resume(); audio.sfx('pauseClose'); }
      else if (cross.state === 'playing') { cross.state = 'paused'; input.releaseAll(); audio.pause(); audio.sfx('pauseOpen'); showPause(); }
      return;
    }
    if (chase) {
      if (chase.state === 'paused') { chase.state = 'playing'; input.releaseAll(); ui.show(null); audio.resume(); audio.sfx('pauseClose'); }
      else if (chase.state === 'playing') { chase.state = 'paused'; input.releaseAll(); audio.pause(); audio.sfx('pauseOpen'); showPause(); }
      return;
    }
    if (G.state === 'paused') { G.resume(); input.releaseAll(); ui.show(null); audio.resume(); audio.sfx('pauseClose'); }
    else if (G.state === 'playing' || G.state === 'transition') { G.pause(); input.releaseAll(); audio.pause(); audio.sfx('pauseOpen'); showPause(); }
  }

  // Avisos de combate útiles, limitados para no llenar la pantalla en móviles.
  let combatHintT = -999;
  function combatHint(message, priority = 3) {
    const now = G.run ? G.run.t : (G.world ? G.world.t : 0);
    if (now - combatHintT < 1.7) return;
    combatHintT = now;
    ui.toast(message, priority, 1.6);
  }

  /* ---------- Eventos del juego → interfaz y audio ---------- */
  function handleEvents(list) {
    for (const e of list) {
      switch (e.type) {
        case 'message': ui.toast(e.text, e.priority); break;
        case 'chapter': {
          // V58.8.24: el cartel del tramo presenta su misión (por qué, objetivo, efecto y opcional).
          const CTS = NS.Contracts, c = e.contract;
          const ch = c && CTS ? { title: e.chapter.title, line: c.why, driver: CTS.briefText(c) + (c.bonus ? ' · ' + CTS.bonusText(c).replace(/^✓ /, '') : '') + (c.reto ? ' · ' + CTS.retoText(c).replace(/^✓ /, '') : '') } : e.chapter;
          ui.chapter(e.index, ch, G.world.scenes.length, e.scene && e.scene.def && e.scene.def.isNew);
        } audio.setTramo(e.index, false, sceneTheme(e.index)); if (G.run && G.run.t > 0.5) audio.sfx('chapter'); break;
        case 'sfx': audio.sfx(e.name); break;
        case 'bossWindup':
          e.foe.bossWindupStart = animT;
          audio.bossCue(e.foe.kind, 'windup', e.foe.scene);
          break;
        case 'bossHit':
          impact(HIT_STOP.boss);
          e.foe.bossHitStart = animT;
          G.shakeT = Math.max(G.shakeT || 0, 0.18);
          audio.bossCue(e.foe.kind, 'hit', e.foe.scene);
          break;
        case 'bossPhase':
          // El cambio de fase tiene un único disparo por jefe al 50 % de vida.
          // V70: aviso específico por kind (cada jefe cambia de patrón, no solo «se acelera»).
          if (e.foe) {
            slowMo(0.55, 0.36);
            impact(0.075);
            audio.sfx('bossPhase');
            audio.bossCue(e.foe.kind, 'windup', e.foe.scene);
            if (NS.NextGenFX) {
              NS.NextGenFX.emitRipple(e.foe.x, e.foe.y - (e.foe.h || 42) * 0.45, 16, 130, '#ff8e5a', 4);
              NS.NextGenFX.emitPopup(e.foe.x, e.foe.y - (e.foe.h || 42) - 18, '¡FASE II!', '#ffd866', 15);
            }
            const PHASE_TEXT = {
              chile: '¡RÁFAGA DE SEMILLAS!', poseidon: '¡OLA EN ABANICO!', dog: '¡DOBLE EMBESTIDA!',
              bravo: '¡DOBLE EMBESTIDA!', kid: '¡PIEDRA DOBLE!', bat: '¡DOBLE PICADA!',
              pigeon: '¡DOBLE REGALITO!', rat: '¡SE APURA TRAS LA PAUSA!', maestro: '¡GRITO DEL MAESTRO!',
              guardian_rey: '¡OLAS EN LA REPISA!', pulpo_abismo: '¡ABANICO DE TINTA!', marciano: '¡ORBE DOBLE!',
              drone: '¡ABANICO DE PLASMA!', guardian: '¡EMBESTIDA FURIOSA!', robot: '¡EMBESTIDA FURIOSA!',
              shark: '¡EMBESTIDA FURIOSA!', crab: '¡SE APURA!', pulpo: '¡TINTA RÁPIDA!'
            };
            const what = e.foe.skin === 'emperador_marciano' ? '¡LLUVIA DE METEORITOS!' : (PHASE_TEXT[e.foe.kind] || 'SE ACELERA');
            ui.toast('¡SEGUNDA FASE! ' + (e.foe.bossName || 'EL JEFE') + ' · ' + what, 4, 3);
          }
          break;
        case 'shotDeflected':
          impact(0.038);
          G.shakeT = Math.max(G.shakeT || 0, 0.1);
          if (NS.NextGenFX && e.shot) {
            NS.NextGenFX.emitRipple(e.shot.x, e.shot.y, 10, 62, '#7ef5ff', 3);
            NS.NextGenFX.emitPopup(e.shot.x, e.shot.y - 18, '¡DESVÍO!', '#7ef5ff', 13);
          }
          break;
        case 'counterHit':
          impact(0.055);
          audio.sfx('parry');
          if (NS.NextGenFX && e.foe) {
            NS.NextGenFX.emitRipple(e.foe.x, e.foe.y - (e.foe.h || 36) * 0.45, 12, 84, '#ffe46e', 3.4);
            NS.NextGenFX.emitPopup(e.foe.x, e.foe.y - (e.foe.h || 36) - 16, '¡CONTRAATAQUE!', '#ffe46e', 14);
          }
          break;
        case 'bossBlock':
          combatHint('EL JEFE BLOQUEA DE FRENTE · ESQUIVA Y ATACA POR DETRÁS', 3);
          audio.sfx('alert'); break;
        case 'clank':
          combatHint('ARMADURA ACTIVA · ESPERA A QUE EL PERRO SE MAREE', 3);
          audio.sfx('alert'); break;
        case 'foeHit':
          impact(0.028);
          G.shakeT = Math.max(G.shakeT || 0, 0.08);
          audio.sfx('foeHit');
          break;
        case 'hurt': audio.sfx(e.kind === 'fall' ? 'hard' : 'hurt'); ui.hurtFlash(); break;
        case 'shieldBreak': audio.sfx('hurt'); break;
        case 'dying': audio.stop(); audio.sfx('lose'); break;
        case 'gameover': ui.showGameOver(e, G); break;
        case 'victoryStart': audio.stop(); if (G.mission < 2) { audio.sfx('honk'); audio.sfx('motor'); } audio.sfx('win'); audio.sfx('luna'); audio.sfx('morita'); break;
        case 'victory': ui.showVictory(e); starChime(e.stars); refreshCineMenu(); break;
        case 'gem': audio.sfx('gem'); break;
        case 'power': audio.sfx('power'); break;
        case 'key': audio.sfx('key'); break;
        case 'item': audio.sfx('item'); ui.itemCard(e.item, e.first, e.count, e.total); break;
        case 'achievement': audio.sfx('uiUnlock'); ui.achievement(e.a); break;   // V60
        case 'gateOpen': audio.sfx('gate'); break;
        case 'doorEnter': audio.sfx('door'); break;
        case 'secretFound': audio.sfx('item'); audio.vibrate && audio.vibrate([30, 40, 30]); break;   // V58.7
        case 'secretNear': audio.sfx('drip'); break;   // V58.7: un goteo apenas audible junto a la grieta
        case 'doorSwap': if (interp) interp.reset(); audio.setTramo(G.tramo, !!e.room, sceneTheme(G.tramo)); break;
        case 'checkpoint': audio.sfx('checkpoint'); audio.sfx(((e.cp?.scene ?? G.tramo) % 2) ? 'morita' : 'luna'); break;
        case 'companionWarning':
          audio.sfx(e.cat === 'morita' ? 'moritaAlert' : 'lunaAlert');
          ui.toast((e.cat === 'morita' ? 'MORITA' : 'LUNA') + ': ¡CUIDADO!', 2, 0.9);
          break;
        case 'companionAssist':
          audio.sfx(e.cat === 'morita' ? 'moritaAlert' : 'lunaAlert');
          ui.toast((e.cat === 'morita' ? 'MORITA' : 'LUNA') + ' distrajo al enemigo', 2, 1.1);
          break;
        case 'companionPurr': audio.sfx(e.cat === 'morita' ? 'moritaPurr' : 'lunaPurr'); break;
        case 'catCommand': audio.sfx('cats'); audio.sfx(e.cat === 'morita' ? 'moritaAlert' : 'lunaAlert'); audio.vibrate && audio.vibrate(25); break;
        case 'catScratch': audio.sfx('stomp'); audio.sfx('luna'); break;   // V58.2: el arañazo de Luna al caer sobre el enemigo
        case 'ropeGrab': audio.sfx('zip'); break;
        case 'ropeJump': case 'ropeDrop': audio.sfx('zipOff'); break;
        case 'crate': impact(0.022); audio.sfx('stomp'); break;
        case 'enemyDiscovered':
          // V58.2: el otro gato maúlla al encontrar un enemigo (con su propio enfriamiento en audio.js).
          if (e.foe && !e.foe.dead && (e.foe.scene | 0) >= G.tramo) audio.sfx('otroGato');
          if (e.foe?.isBoss && e.foe.secret) {
            // V58.7: jefe de una zona secreta: aviso propio, sin la cinemática de los jefes de las dos primeras paradas.
            e.foe.bossIntroStart = animT;
            G.shakeT = Math.max(G.shakeT || 0, 0.1);
            audio.bossCue(e.foe.kind, 'intro', e.foe.scene);
            // V64: tarjeta de entrada de cine (con cámara lenta breve) en vez del aviso de texto.
            if (ui.bossCard(G, e.foe)) { slowMo(0.4, 0.8); audio.sfx('epicBoom'); } else ui.toast('JEFE SECRETO: ' + e.foe.bossName, 4, 2.6);
          } else if (e.foe?.isBoss) {
            if ((e.foe.scene | 0) < G.tramo) break; // jefe de un tramo ya superado que asoma arriba: sin aviso
            e.foe.bossIntroStart = animT;
            const sceneIndex = e.foe.scene | 0;
            const introIndex = ui.bossCinematicIndex(e.foe.kind);
            const seenKey = 'camion-boss-cinematic-v38-scene-' + introIndex;
            const sessionKey = (G.run.practice ? 'practice:' : 'story:') + introIndex;
            const allowCine = sceneIndex < 2 || e.foe.kind === 'poseidon' || e.foe.kind === 'guardian_rey';
            const firstIntro = introIndex != null && opt.cinematics && allowCine &&
              !bossCinematicSeen.has(sessionKey) && (e.foe.kind==='poseidon'||store.get(seenKey, '0') !== '1');
            const showing = firstIntro && ui.showBossCinematic(e.foe, () => {
              if (!G.run.practice) store.set(seenKey, '1');
              input.releaseAll(); ui.show(null); G.resume(); audio.resume();
            });
            if (showing) {
              bossCinematicSeen.add(sessionKey);
              input.releaseAll(); G.shakeT = 0; G.pause(); audio.pause();
            } else {
              G.shakeT = Math.max(G.shakeT || 0, 0.1);
              // V64: sin cinemática (ya vista o apagada), la tarjeta de entrada presenta al jefe.
              if (ui.bossCard(G, e.foe)) { slowMo(0.4, 0.8); audio.sfx('epicBoom'); }
              else ui.toast((G.world.scenes[e.foe.scene]?.def?.final ? 'JEFE FINAL: ' : 'JEFE: ') + e.foe.bossName, 4, 2.5);
            }
            audio.bossCue(e.foe.kind, 'intro', sceneIndex);
            if (e.foe.kind==='guardian_rey' && store.get('camion-guardian-blox-hint','0')!=='1') { if(!G.run.practice) store.set('camion-guardian-blox-hint','1'); setTimeout(()=>ui.toast('PATADA ×2 = PUÑETAZO BLOX',4,3.4), showing?600:1800); }
          } else if (e.foe && !seenFoeKinds.has(e.foe.kind)) {
            // V50: la primera vez que aparece cada tipo de enemigo se explica cómo vencerlo (antes, cada
            // enemigo nuevo mostraba "¡CUIDADO, ENEMIGO!" y sonaba como si hubieras tomado un cristal).
            seenFoeKinds.add(e.foe.kind);
            audio.sfx('alert');
            /* V105: sin consejo de enemigo sobre la pelea. */
          }
          break;
        case 'foeKilled':
          impact(e.foe?.isBoss ? HIT_STOP.bossDown : HIT_STOP.foe);   // V60
          if (e.foe?.isBoss) {
            e.foe.bossDefeatStart = animT;
            G.shakeT = Math.max(G.shakeT || 0, 0.22);
            audio.bossCue(e.foe.kind, 'defeat', e.foe.scene);
            setTimeout(() => audio.sfx('otroGato'), 1450);
            // V64: el golpe final se ve: destello, cámara lenta y sello «¡VENCIDO!».
            // V63.7: el Gran Guardián vuelve a ser niño y el portal de las cascadas se enciende.
            const sub = e.foe.kind === 'guardian_rey' ? 'VUELVE A SER NIÑO · EL PORTAL SE ENCIENDE' : '';
            if (ui.bossDown(G, e.foe, sub)) { slowMo(0.3, 1.1); audio.sfx('epicBoom'); }
            else if (sub) ui.toast('¡EL GRAN GUARDIÁN ' + sub + '!', 4, 3.2);
            else ui.toast(ST.MESSAGES.bossDefeated + ': ' + e.foe.bossName, 4, 2.2);
          } else { audio.sfx('stomp'); audio.sfx('otroGato'); }
          break;
        case 'sign': ui.sign(e.sign.text); break;
        case 'contractMain': audio.sfx('item'); audio.vibrate && audio.vibrate([30, 40, 30]); break;
        case 'contractBonus': audio.sfx('key'); break;
        case 'contractFail': audio.stop(); audio.sfx('lose'); break;
        case 'windWarn': audio.sfx('alert'); break;
        case 'busSeen': {
          const goals = { submarino: 'LA ESCOTILLA ESTÁ CERCA', espacial: 'EL MÓDULO ESPERA EN LA BASE', parafalls: 'EL PORTAL ESTÁ EN LA REPISA CIRCULAR' };
          ui.toast(goals[G.missionId] || ST.MESSAGES.busWaiting, 3, 3.2);
          if (G.mission < 2) audio.sfx('honk');
          break;
        }
        case 'rescued': if (interp) interp.reset(); ui.toast('VUELVES A LA ÚLTIMA PARADA', 2); break;
        case 'runStart': if (interp) interp.reset(); break;
        default: break;
      }
    }
  }

  // La toma de llegada se dibuja en el mismo Canvas que la partida. El ensayo de cámara
  // usa un estado de práctica independiente para que un replay nunca altere el guardado.
  let landing = null, lastMenuPaint = -Infinity;
  NS.Arrival = {
    show(mission) {
      if (!Number.isInteger(mission)) { landing = null; return; }
      const shot = NS.Game.createGame({});
      shot.newRun({ mission, practice: true, difficulty: opt.difficulty });
      shot.setView(root.innerWidth, root.innerHeight);
      const cp = shot.checkpoint, floor = cp.plat;
      const direction = cp.x - floor.x1 >= floor.x2 - cp.x ? 1 : -1;
      const origin = NS.util.clamp(cp.x - direction * 85, floor.x1 + 17, floor.x2 - 17);
      landing = { shot, origin, direction, elapsed: 0 };
      R.enterWorld(shot.missionId);
      R.preload(R.entryArt(shot)).catch(() => {});
      paintLanding(0);
    }
  };
  function paintLanding(dt) {
    const { shot, origin, direction } = landing, cp = shot.checkpoint, p = shot.P;
    const floor = cp.plat, t = landing.elapsed += dt;
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const progress = reduced ? 1 : Math.min(1, t / 1.7);
    const ease = progress * progress * (3 - 2 * progress);
    p.x = origin + (cp.x - origin) * ease; p.y = floor.y - p.h / 2;
    p.face = direction; p.vx = reduced ? 0 : (cp.x - origin) * 6 * progress * (1 - progress) / 1.7;
    p.state = Math.abs(p.vx) > 4 ? 'run' : 'idle'; p.animT = p.stateT = reduced ? 0 : t;
    for (const [name, side] of [['luna', -1], ['morita', 1]]) {
      const cat = shot.companions.agents[name];
      cat.x = NS.util.clamp(p.x + side * 44, floor.x1 + 9, floor.x2 - 9);
      cat.y = floor.y; cat.moving = p.state === 'run'; cat.face = direction;
    }
    const v = shot.view, b = shot.world.bounds;
    shot.cam.x = v.w >= b.x2 - b.x1 ? (b.x1 + b.x2 - v.w) / 2 :
      NS.util.clamp(cp.x - v.w / 2, b.x1, b.x2 - v.w);
    // En retrato se acerca el plano a la superficie para que el mural ocupe la toma.
    const footRatio = v.pxW < v.pxH && !shot.world.shore ? .51 : .64;
    shot.cam.y = cp.y - v.h * footRatio;
    shot.world.t = reduced ? 0 : t;
    R.draw(shot, shot.world.t);
  }

  /* ---------- Bucle ---------- */
  let acc = 0, last = performance.now(), animT = 0, errors = 0, hudT = 0, qAcc = 0, qN = 0, quality = LIG ? NIVELES[nivel] : 1, lastCombo = 0;
  // V116.4 · Cuánto trabaja de verdad el hilo en cada cuadro: este mensaje llega cuando el navegador ya terminó de pintarlo.
  let cuadroN = 0, inicioCuadro = 0; const canal = LIG && !MANUAL && typeof MessageChannel === 'function' ? new MessageChannel() : null;
  if (canal) canal.port1.onmessage = () => { ocupado += (Math.min(100, performance.now() - inicioCuadro) - ocupado) * 0.05; };
  // V66 · Bucle de errores: un solo aviso (con enfriamiento) y, si el fallo se repite cada fotograma,
  // pausa con mensaje de recargar en vez de inundar de toasts prioridad 9 a 60 por segundo.
  let errStreak = 0, errToastAt = -Infinity, errHalted = false;
  function noteError(err, now) {
    errors++; errStreak++;
    console.error(err);
    if (errStreak === 1 && now - errToastAt > 15000) {
      errToastAt = now;
      ui.toast('Error del juego: ' + (err && err.message ? err.message : err), 9, 5);
    }
    if (errStreak >= 30 && !errHalted) {
      errHalted = true;
      try {
        if (cross && cross.state === 'playing') { cross.state = 'paused'; audio.pause(); showPause(); }
        else if (chase && chase.state === 'playing') { chase.state = 'paused'; audio.pause(); showPause(); }
        else if (!chase && !cross && (G.state === 'playing' || G.state === 'transition')) { G.pause(); audio.pause(); showPause(); }
        if (audio.engine) audio.engine(false);
      } catch (_) { /* si ni pausar se puede, al menos queda el aviso */ }
      ui.toast('Algo salió mal y el juego se pausó. Recarga la página para seguir jugando.', 9, 8);
    }
  }
  function noteFrameOk() { errStreak = 0; errHalted = false; }
  const PERF = { enabled: QA && (params.has('metrics') || params.has('stress')), ema: 16.667, frame: 16.667, fps: 60, frames: 0, lastMetric: 0, slow: 0, fast: 0, cooldown: 0, history: [], stressUntil: 0, stressMs: 0, stressSpikes: 0 };
  let perfOverlay = null;
  function ensurePerfOverlay() {
    if (!PERF.enabled || perfOverlay) return;
    perfOverlay = document.createElement('pre'); perfOverlay.id = 'camionPerfOverlay';
    perfOverlay.style.cssText = 'position:fixed;z-index:10000;left:6px;top:6px;margin:0;padding:6px 8px;background:rgba(0,0,0,.78);color:#9ff;font:11px/1.35 monospace;pointer-events:none;border:1px solid rgba(150,240,255,.45);white-space:pre';
    document.body.appendChild(perfOverlay);
  }
  function perfSnapshot(now) {
    const rm = R.metrics ? R.metrics() : {};
    return { t: Math.round(now), fps: Math.round(PERF.fps * 10) / 10, ema: Math.round(PERF.ema * 100) / 100, frame: Math.round(PERF.frame * 100) / 100, quality: Math.round(quality * 100) / 100, particles: null, canvas: (rm.width || 0) + 'x' + (rm.height || 0), qScale: rm.qScale == null ? quality : rm.qScale };
  }
  function updatePerfOverlay(now) {
    if (!PERF.enabled) return; ensurePerfOverlay();
    if (!perfOverlay || now - PERF.lastMetric < 250) return; PERF.lastMetric = now;
    const m = perfSnapshot(now), particle = cross ? 'cross' : chase ? 'chase' : 'fx';
    perfOverlay.textContent = 'QA RENDIMIENTO\nFPS ' + m.fps + ' · EMA ' + m.ema + ' ms\nFRAME ' + m.frame + ' ms · Q ' + m.quality + '\nCANVAS ' + m.canvas + ' · ' + particle + '\nESTRÉS ' + (PERF.stressUntil > now ? Math.round(PERF.stressUntil-now) + ' ms' : 'OFF');
  }
  function busyStress(now) {
    if (!PERF.stressUntil || now >= PERF.stressUntil) return;
    const end = performance.now() + PERF.stressMs; while (performance.now() < end) {}
  }
  function startStress(durationMs = 2500, spikeMs = 35) {
    if (!QA) return { ok:false, reason:'QA requerido' };
    PERF.stressUntil = performance.now() + Math.max(1, +durationMs || 2500); PERF.stressMs = Math.max(1, Math.min(120, +spikeMs || 35)); PERF.stressSpikes++;
    return { ok:true, until:PERF.stressUntil, spikeMs:PERF.stressMs };
  }
  function stopStress() { PERF.stressUntil = 0; PERF.stressMs = 0; return perfSnapshot(performance.now()); }
  function validateStressTest() { return { ok: PERF.history.length > 0, quality, history: PERF.history.slice(-20), metrics: perfSnapshot(performance.now()) }; }
  // V60 · Interpolación del dibujo (js/core/interp.js). Estados en los que cada paso avanza el reloj del mundo.
  const interp = NS.Interp ? NS.Interp.createInterp() : null;
  // V60 · Pausa de impacto: al vencer a un enemigo o golpear a un jefe el mundo se congela unas centésimas (el golpe
  // «pesa»). Solo frena el reloj del bucle: la simulación da los mismos pasos, nada más un poco después.
  let hitStop = 0;
  const HIT_STOP = { foe: 0.045, boss: 0.08, bossDown: 0.16 };
  const impact = (s) => { if (!calm() && !MANUAL) hitStop = Math.max(hitStop, s); };
  // V64 · Cámara lenta breve (entrada y derrota de un jefe): la simulación avanza a `k` de la velocidad durante
  // `s` segundos reales. Afecta a todos por igual (también a los jefes), así que no regala ni quita ventaja.
  let slowT = 0, slowK = 1;
  const slowMo = (k, s) => { if (MANUAL || calm()) { slowT=0; slowK=1; return; } slowK = k; slowT = Math.max(slowT, s); };
  const LIVE_STATES = new Set(['playing', 'transition', 'dying', 'victory']);
  function frame(now) {
    // V116.4 · En una pantalla de 120 Hz el navegador pide 120 cuadros por segundo; la simulación es de 60 y dibujar el
    // doble solo calienta el teléfono y deja la mitad del tiempo para cada cuadro.
    if (LIG && !MANUAL && now - last < (mitad ? 25 : 10) && now > last) { root.requestAnimationFrame(frame); return; }
    if (canal) { inicioCuadro = performance.now(); canal.port2.postMessage(0); }
    if (!(++cuadroN % 16)) checkViewSize();   // V83: giro sin evento resize -> canvas/controles se reacomodan solos. V116.4: preguntar el tamaño obliga al navegador a acomodar la página; basta 4 veces por segundo
    // V78: con Zona Cero abierto, el juego principal no simula ni dibuja detrás del iframe
    // (ahorra batería y la pausa del mando no se abre escondida).
    if (zonaOverlay) { last = now; acc = 0; root.requestAnimationFrame(frame); return; }
    const frameElapsed = Math.max(0, (now - last) / 1000);
    const real = Math.min(0.1, frameElapsed);
    last = now;
    try {
      input.poll(now);   // V59.1.0: el mando se lee cada cuadro (también en pausa, en los menús y en las cinemáticas)
      if (NS.ToxiPlayer && NS.ToxiPlayer.active) {
        input.consumePause();   // V67: la pausa pulsada en cinemática se descarta, no abre al terminar
        acc = 0; qAcc = 0; qN = 0;
        if (audio.engine) audio.engine(false);
        if (landing) paintLanding(real);
        noteFrameOk();
        root.requestAnimationFrame(frame);
        return;
      }
      if (input.consumePause()) togglePause();
      if (cross) {
        // V85 · Durante la cinemática de llegada no se simula: cualquier entrada la salta al instante.
        if (MXR.cinematicActive && MXR.cinematicActive()) {
          const s = input.snapshot();
          if (s.left || s.right || s.jumpPressed || s.jumpHeld || s.dashPressed || s.kickPressed || s.downPressed || s.catsPressed || s.gasHeld || s.reverseHeld) MXR.skipCinematic();
          acc = 0;
        } else if (!MANUAL) {
          acc += real;
          const steps = Math.min(MAX_STEPS, Math.floor(acc / DT));
          for (let i = 0; i < steps; i++) {
            if (interp && i === steps - 1) interp.captureCross(cross);
            if (cross.state === 'playing' && !cross.practice && NS.Progress) NS.Progress.add(G.save, 'time', DT);
            cross.step(DT, input.snapshot()); acc -= DT;
          }
          if (steps === MAX_STEPS) acc = 0;
        }
        animT += real;
        handleCrossEvents(cross.drainEvents());
        flushCrossCinePending();   // al acabar/saltar la última fase, el banner sale ya en gameplay
        if (cross && audio.crossEngine) {
          // V87 · Motor motocross ligado a la física real; en la llegada V85 suena bajito
          // (duck) sin tapar diálogo, en el flashback no suena, y en la zanja se ahoga.
          const P = cross.P, cine = MXR.cinematicActive && MXR.cinematicActive();
          const intro = MXR.introActive && MXR.introActive();
          if (cine) audio.crossEngine(intro ? { on: true, gas: 0.12, speed: 0, grounded: true, duck: true } : { on: false });
          else audio.crossEngine({
            on: cross.state === 'playing' && !!P,
            gas: P ? P.throttle || 0 : 0,
            speed: P ? Math.abs(P.vx) / NS.Motocross.TUNE.vMax : 0,
            grounded: !!(P && P.grounded), slope: P ? P.slopeNow || 0 : 0,
            boost: !!(P && P.boostT > 0), skid: !!(P && P.skidding), mud: !!(P && P.mudSlow),
            choke: !!(P && P.crashT > 0)
          });
        }
        ui.tick(real);
        tickFps(real);
        // V116.1.1 · La calidad se ajusta ANTES de dibujar (aquí, en la Calzada y en los niveles): cambiar el tamaño del
        // lienzo lo borra, y al hacerlo después del dibujo cada ajuste automático enseñaba un cuadro negro.
        if (!MANUAL && cross.state === 'playing') adaptQuality(frameElapsed, now);
        const lerpOn = !!(interp && !MANUAL && cross && interp.applyCross(cross, acc / DT));
        try { MXR.draw(cross, animT); } finally { if (lerpOn) interp.restore(); }
        noteFrameOk();
        root.requestAnimationFrame(frame);
        return;
      }
      if (chase) {
        if (!MANUAL) {
          acc += real;
          // V60: antes del último paso del cuadro se guarda dónde estaba cada cosa, para dibujar en el punto intermedio.
          const steps = Math.min(MAX_STEPS, Math.floor(acc / DT));
          for (let i = 0; i < steps; i++) {
            if (interp && i === steps - 1) interp.captureChase(chase);
            // V60: tiempo jugado (fuera de práctica) mientras se maneja.
            if (chase.state === 'playing' && !chase.practice && NS.Progress) NS.Progress.add(G.save, 'time', DT);
            chase.step(DT, input.snapshot()); acc -= DT;
          }
          if (steps === MAX_STEPS) acc = 0;
        }
        animT += real;
        handleChaseEvents(chase.drainEvents());
        if (chase) pintaMando();
        // V58.8.30: motor de la moto, con el tono de la velocidad (en el salto final suena hasta el chapuzón).
        if (chase && audio.engine) {
          const P = chase.P, live = chase.state === 'playing' || (chase.state === 'finale' && !(chase.finale && chase.finale.splash));
          audio.engine(live, P ? P.v / NS.Chase.TUNE.vMax : 0, !!(P && P.boostT > 0));
        }
        ui.tick(real);
        tickFps(real);
        // V58.8.30: la Calzada también adapta la resolución y recorta sus efectos en equipos lentos (antes salía antes
        // de llegar al ajuste de abajo y nunca se adaptaba). V116.1.1: antes de dibujar.
        if (!MANUAL && chase.state === 'playing') adaptQuality(frameElapsed, now);
        const lerpOn = !!(interp && !MANUAL && chase && interp.applyChase(chase, acc / DT));
        try { CR.draw(chase, animT); } finally { if (lerpOn) interp.restore(); }
        noteFrameOk();
        root.requestAnimationFrame(frame);
        return;
      }
      if (!MANUAL) {
        if (hitStop > 0 && G.state === 'playing') hitStop = Math.max(0, hitStop - real);
        else {
          hitStop = 0;
          const k = slowT > 0 && G.state === 'playing' ? slowK : 1;
          if (slowT > 0) slowT = Math.max(0, slowT - real);
          acc += real * k;
        }
        const steps = Math.min(MAX_STEPS, Math.floor(acc / DT));
        for (let i = 0; i < steps; i++) {
          if (interp && i === steps - 1) interp.captureGame(G);
          G.step(DT, input.snapshot()); acc -= DT;
        }
        if (steps === MAX_STEPS) acc = 0;
      }
      animT = G.world ? G.world.t : animT + real;
      handleEvents(G.drainEvents());
      if (G.state === 'playing' && G.run) {
        const curCombo = G.run.combo | 0;
        for (const mark of [3, 6, 10]) {
          if (curCombo >= mark && lastCombo < mark) { audio.sfx('combo'); break; }
        }
        lastCombo = curCombo;
      } else {
        lastCombo = 0;
      }
      if (audio.setFever) {
        const P = G.state === 'playing' ? G.P : null;
        audio.setFever(!!(P && (P.recreo || P.fiestaTapatia || P.mareaPoseidon || P.supernova || P.hyperBlox || P.espirituBarranca || P.trenExpres)));
      }
      // V63: sumergida, la mezcla se apaga (pasabajos); con un jefe en pantalla, la banda sintetizada sube de intensidad.
      if (audio.setUnderwater) audio.setUnderwater(!!(G.state === 'playing' && G.P && G.P.water && G.P.submerged));
      if (audio.setIntensity && (bossScanT -= real) <= 0) {
        bossScanT = 0.3;
        const P = G.state === 'playing' ? G.P : null;
        audio.setIntensity(P && G.world && G.world.foes.some((f) => f.isBoss && !f.dead && f.bossIntroStart != null && Math.abs(f.y - P.y) < 520 && Math.abs(f.x - P.x) < 700) ? 2 : 0);
      }
      ui.tick(real);
      tickFps(real);
      busyStress(now);
      updatePerfOverlay(now);
      hudT -= real;
      if (hudT <= 0) { ui.hud(G); hudT = 0.1; }
      if (!MANUAL && G.state === 'playing') adaptQuality(frameElapsed, now);   // V116.1.1: antes de dibujar
      if (G.state !== 'menu' || (!titleOn && now - lastMenuPaint >= 1200)) {
        // V60: posiciones y reloj de animación en el punto intermedio entre los dos últimos pasos (ver js/core/interp.js).
        // El reloj solo se corre hacia atrás si la simulación avanzó (en pausa o en un panel se dibuja tal cual).
        const a = Math.min(1, acc / DT), live = LIVE_STATES.has(G.state);
        const lerpOn = !!(interp && !MANUAL && live && interp.applyGame(G, a));
        try { R.draw(G, lerpOn ? animT - (1 - a) * DT : animT); } finally { if (lerpOn) interp.restore(); }
        lastMenuPaint = now;
      }
      noteFrameOk();
    } catch (err) {
      noteError(err, now);
    }
    root.requestAnimationFrame(frame);
  }
  /* Controlador EMA: un pico aislado no cambia la calidad; la resolución se ajusta con cooldown. */
  let qGood = 0, qHoldUntil = 0, fxSent = -1;
  /* V116.4 · Con el procesador dibujando, cada cambio de resolución obliga a rehacer los fondos guardados: no puede subir y
     bajar de a poquito como con la gráfica. Hay cuatro medidas (NIVELES). Se empieza en la última que aguantó este
     teléfono; baja si va lento más de un segundo seguido, y sube solo si al hilo le sobra la mitad del tiempo durante un
     buen rato, sin volver en esta sesión a una que ya no aguantó. */
  function adaptaLigero(ms, now) {
    if ((G.state === 'playing' && !chase && !cross && G.world && G.world.t < 2) || ms > 200) { lento = holgado = 0; return; }   // al entrar a un tramo se está cargando
    const apunta = (to) => { PERF.history.push({ t: Math.round(now), from: quality, to, ema: Math.round(PERF.ema * 100) / 100, ocupado: Math.round(ocupado * 10) / 10 }); if (PERF.history.length > 40) PERF.history.shift(); };
    if (mitad) {   // dibujando un cuadro sí y uno no: regresa a 60 cuando al hilo le sobra tiempo de verdad
      holgado = !(ocupado > 0) || ocupado > 14 ? 0 : ocupado < 12 ? holgado + ms : holgado;
      if (holgado > espera60) { mitad = false; volvio = now; lento = holgado = 0; PERF.ema = 16.667; PERF.cooldown = now + 1500; apunta('60'); }
      return;
    }
    const ultimo = nivel === NIVELES.length - 1;
    if (PERF.ema > (ultimo ? 23 : 19.6)) { lento += ms; holgado = 0; }
    else if (PERF.ema < 17.8 && ocupado > 0 && ocupado < 8) { holgado += ms; lento = 0; }
    else lento = holgado = 0;
    if (now < PERF.cooldown) return;
    /* Ni en la medida más ligera alcanza para 60: mejor 30 parejos que brincar entre 30 y 50, que es lo que se siente
       trabado. Si al volver a 60 no aguanta ni 20 s, la siguiente vez espera el doble antes de intentarlo. */
    if (ultimo && lento > 2000) {
      mitad = true; if (volvio && now - volvio < 20000) espera60 = Math.min(120000, espera60 * 2);
      lento = holgado = 0; apunta('30'); return;
    }
    let n = nivel;
    if (lento > 1200) { n = Math.min(NIVELES.length - 1, nivel + (PERF.ema > 28 ? 2 : 1)); if (n !== nivel) techo = Math.max(techo, nivel + 1); }
    else if (holgado > 15000 && nivel > techo) n = nivel - 1;
    if (n === nivel) return;
    apunta(NIVELES[n]);
    nivel = n; quality = NIVELES[n]; lento = holgado = 0; PERF.cooldown = now + 3500;
    R.setQuality(quality); store.set('camion-nivel-dibujo', String(n));
  }
  function adaptQuality(frameElapsed, now) {
    const ms = Math.max(0.1, Math.min(250, frameElapsed * 1000));
    PERF.frame = ms; PERF.ema += (ms - PERF.ema) * 0.08; PERF.fps = 1000 / Math.max(1, PERF.ema); PERF.frames++;
    // V64.4 · Los efectos de la Calzada y del Cross siguen a la calidad también cuando es fija: antes, con RENDIMIENTO,
    // solo bajaba la resolución y la escena seguía con todos sus efectos.
    if (quality !== fxSent) {   // V65: solo al cambiar (antes se asignaban dos objetos por fotograma)
      fxSent = quality;
      if (CR && CR.setOptions) CR.setOptions({ fx: quality });
      if (MXR && MXR.setOptions) MXR.setOptions({ fx: quality });
      if (cross && cross.setFxQuality) cross.setFxQuality(quality, calm());
    }
    // V116.1.1 · 3 s seguidos por debajo de 45 FPS con el 4K de fábrica: no es un tropiezo de carga, es que no alcanza.
    // Se guarda, para no repetir esos segundos lentos cada vez que se abre el juego. Sin aviso sobre el juego (V107).
    if (uhdFactory && opt.quality === '4k') {
      uhdSlowMs = PERF.ema > 22 ? uhdSlowMs + ms : 0;
      if (uhdSlowMs > 3000) {
        uhdFactory = false; opt.quality = 'auto'; store.set('camion-opt-quality', 'auto');
        PERF.history.push({ t: Math.round(now), from: '4k', to: 'auto', ema: Math.round(PERF.ema * 100) / 100 });
        PERF.slow = 0; PERF.fast = 0; PERF.cooldown = now + 1500;
        applyOptions(); ui.paintOpts(opt);
      }
      return;
    }
    if (opt.quality !== 'auto') return;   // V62 · calidad fija elegida en Opciones: no se toca sola
    if (LIG) { adaptaLigero(ms, now); return; }
    // V65: a 60 Hz el fotograma dura 16,7 ms por vsync; exigir EMA < 13 para subir calidad hacía imposible
    // recuperarla en pantallas de 60 Hz (bajaba y ya no volvía). Ahora «rápido» es sostener el ritmo de 60.
    if (PERF.ema > 19.5) { PERF.slow++; PERF.fast = 0; qGood = 0; }
    else if (PERF.ema < 17.4) { PERF.fast++; PERF.slow = 0; qGood++; }
    else { PERF.slow = 0; PERF.fast = 0; qGood = 0; }
    let changed = false, previous = quality;
    // V66 · La espera antes de recuperar calidad solo se arma al BAJAR. Antes se empujaba en cada llamada
    // con quality<1 (qHoldUntil=now+1000 siempre por delante), así que now>=qHoldUntil era inalcanzable y
    // la calidad automática bajaba pero nunca volvía a subir.
    if (PERF.slow >= 10 && quality > 0.55 && now >= PERF.cooldown) { quality = Math.max(0.55, quality - 0.08); changed = true; PERF.slow = 0; PERF.cooldown = now + 2500; qHoldUntil = now + 6000; }
    else if (PERF.fast >= 120 && quality < 1 && now >= qHoldUntil && now >= PERF.cooldown) { quality = Math.min(1, quality + 0.04); changed = true; PERF.fast = 0; PERF.cooldown = now + 5000; }
    if (changed) { R.setQuality(quality); PERF.history.push({ t: Math.round(now), from: previous, to: quality, ema: Math.round(PERF.ema * 100) / 100 }); if (PERF.history.length > 40) PERF.history.shift(); }
    if (changed) {
      if (CR && CR.setOptions) CR.setOptions({ fx: quality });
      if (MXR && MXR.setOptions) MXR.setOptions({ fx: quality });
      if (cross && cross.setFxQuality) cross.setFxQuality(quality, calm());
    }
  }

  /* V83 · Giro/resize robusto: antes solo se escuchaba resize y orientationchange con
     un único reintento a 120 ms; si el evento no llegaba o llegaba tarde, el canvas
     quedaba con el tamaño de la orientación anterior (medido 680×1471 en horizontal).
     Ahora: resize + orientationchange con reintentos 0/120/350 ms + visualViewport, y
     auto-sanación en el loop comparando el tamaño aplicado. Nunca toca el estado de
     la partida: girar a mitad de juego no reinicia nada. */
  let lastViewW = 0, lastViewH = 0;
  function resize() {
    const vw = root.innerWidth || 0, vh = root.innerHeight || 0;
    lastViewW = vw; lastViewH = vh;
    R.resize(); G.setView(vw, vh); if (landing) landing.shot.setView(vw, vh);
    lastMenuPaint = -Infinity;   // V116.1.1: cambiar el tamaño borra el lienzo y el menú tardaba hasta 1,2 s en repintar su fondo
    // Cross/Calzada: avisar del nuevo viewport si su núcleo/render expone setView
    // (guardas: no se depende de que ya exista).
    if (cross && typeof cross.setView === 'function') cross.setView(vw, vh);
    if (chase && typeof chase.setView === 'function') chase.setView(vw, vh);
    if (MXR && typeof MXR.setView === 'function') MXR.setView(vw, vh);
    if (CR && typeof CR.setView === 'function') CR.setView(vw, vh);
    // V67: el tope de --ctl-scale depende del ancho/orientación actuales.
    const b = document.body, base = { chico: 0.84, normal: 1, grande: 1.2 }[opt.ctlSize] || 1;
    const cap = vw && vh && vw < vh ? Math.max(0.84, Math.min(1.2, vw / 430)) : (vh && vh < 420 ? Math.max(0.84, Math.min(1.2, vh / 360)) : 1.2);
    if (b) {
      b.style.setProperty('--ctl-scale', String(Math.min(base, cap)));
      b.classList.toggle('portrait', !!vw && !!vh && vw < vh);
      b.classList.toggle('landscape', !!vw && !!vh && vw >= vh);
    }
    if (ui && typeof ui.placeToast === 'function') ui.placeToast();
  }
  function checkViewSize() {
    const vw = root.innerWidth || 0, vh = root.innerHeight || 0;
    if (vw && vh && (vw !== lastViewW || vh !== lastViewH)) resize();
  }
  function scheduleResize() {
    resize();
    if (root.requestAnimationFrame) root.requestAnimationFrame(resize);
    setTimeout(resize, 120); setTimeout(resize, 350);
  }
  let fpsT = 0, fpsN = 0;
  /** V116.4 · Junto a los FPS: tamaño del lienzo, quién lo dibuja y los ms que trabaja el hilo. Una captura con esto dice qué pasa en ese teléfono. */
  const fpsDetalle = () => { const m = R.metrics(); return ' · ' + m.width + '×' + m.height + (LIG ? ' P · ' + Math.round(ocupado) + ' ms' : ' G'); };
  function tickFps(real) {
    if (!opt.fps) return;
    fpsT += real; fpsN++;
    if (fpsT >= 0.5) { const el = document.getElementById('fpsMeter'); if (el) el.textContent = Math.round(fpsN / fpsT) + ' FPS · ' + Math.round(G.view.zoom * 100) + '%' + fpsDetalle(); fpsT = 0; fpsN = 0; }
  }
  // V85 · Tap en cualquier parte salta la cinemática de llegada a Cross.
  canvas.addEventListener('pointerdown', () => { if (cross && MXR.cinematicActive && MXR.cinematicActive()) MXR.skipCinematic(); });
  root.addEventListener('resize', scheduleResize);
  root.addEventListener('orientationchange', scheduleResize);
  if (root.visualViewport && root.visualViewport.addEventListener)
    root.visualViewport.addEventListener('resize', scheduleResize);
  // V83: red de seguridad si ni el evento ni el rAF llegan (pestaña frenada, WebView):
  // comparar el tamaño 4 veces por segundo cuesta nada y solo redimensiona si cambió.
  setInterval(checkViewSize, 250);
  // V63.1: si el mando se desconecta (batería, Bluetooth) a media partida, el juego se pausa en vez de seguir sin control.
  root.addEventListener('gamepaddisconnected', () => {
    if (navigator.getGamepads && [...navigator.getGamepads()].some((g) => g && g.connected)) return;   // queda otro mando
    input.releaseAll();
    let paused = false;
    if (cross && cross.state === 'playing') { cross.state = 'paused'; audio.pause(); showPause(); paused = true; }
    else if (chase && chase.state === 'playing') { chase.state = 'paused'; audio.pause(); showPause(); paused = true; }
    else if (!chase && !cross && (G.state === 'playing' || G.state === 'transition')) { G.pause(); audio.pause(); showPause(); paused = true; }
    document.body.classList.remove('padOn'); if (input.pad) input.pad.active = false;   // los botones táctiles vuelven
    ui.toast(paused ? 'MANDO DESCONECTADO · JUEGO EN PAUSA' : 'MANDO DESCONECTADO', 3, 3);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      input.releaseAll();
      if (cross && cross.state === 'playing') { cross.state = 'paused'; showPause(); }
      else if (chase && chase.state === 'playing') { chase.state = 'paused'; showPause(); }
      else if (!chase && !cross && (G.state === 'playing' || G.state === 'transition')) { G.pause(); showPause(); }
      audio.suspend();
    } else { last = performance.now(); acc = 0; qAcc = 0; qN = 0; }
  });

  /* V64.1 · App Android: MainActivity pregunta aquí qué hacer con el botón ATRÁS del sistema. Hace lo que haría B en
     el mando: cierra la cinemática o el panel abierto, reanuda la pausa o pausa la partida. Dentro de Puente
     Grande lo atiende su página. Devuelve false en el título, el menú y los resultados: ahí la app se minimiza (la
     partida queda donde estaba). El ESC sintético lleva solo «key», como el del mando: lo atienden la
     cinemática y los paneles, no la pausa de input.js (que mira «code»). */
  function androidBack() {
    // V116.3: ATRÁS dentro de Zona Cero lo atiende primero su página (cierra una hoja, pausa, sigue o vuelve a las zonas);
    // solo desde su menú, donde no hay nada que perder, regresa a este juego. Antes cerraba la partida sin preguntar.
    if (zonaOverlay && zonaFrame) {
      let hecho = false;
      try { hecho = !!(zonaFrame.contentWindow.ZC_ATRAS && zonaFrame.contentWindow.ZC_ATRAS()); } catch (_) { /* aún no carga */ }
      if (hecho) return true;
    }
    // V78: ATRÁS dentro de Zona Cero vuelve al menú, no minimiza la app.
    if (zonaOverlay) { closeZonaCero(); return true; }
    const unlockCard = document.getElementById('zonaUnlockCard');
    if (unlockCard) { unlockCard.remove(); return true; }
    if (NS.ToxiPlayer && NS.ToxiPlayer.active) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return true;
    }
    if (document.body.classList.contains('surviveOn')) {
      if (NS.IntegratedSurvive) NS.IntegratedSurvive.back();   // V116.3: Puente Grande ya tiene pausa; salir de ella pide un segundo toque
      return true;
    }
    if (ui.goBack()) return true;
    const live = cross ? cross.state === 'playing' : chase ? chase.state === 'playing' : (G.state === 'playing' || G.state === 'transition');
    if (live) { togglePause(); return true; }
    return !cross && !chase && LIVE_STATES.has(G.state);   // muriendo o ganando: no minimizar a media animación
  }
  if (root.CamionAndroid) root.CAMION_ANDROID_BACK = androidBack;
  /* V64.1 · App Android con navegación por gestos: mientras se juega (sin panel encima, o en Puente Grande), deslizar
     desde el borde no es ATRÁS; los controles táctiles están pegados a los bordes y un pulgar que entra desde fuera
     pausaría la partida. En menús, pausa y resultados el gesto vuelve a funcionar. */
  if (root.CamionAndroid && typeof root.CamionAndroid.bordes === 'function') {
    let bordes = null;
    const revisarBordes = () => {
      const c = document.body.classList, on = c.contains('playing') || c.contains('surviveOn') || (c.contains('zonaCeroOn') && !c.contains('zonaCeroMenu'));
      if (on === bordes) return;
      bordes = on;
      try { root.CamionAndroid.bordes(on); } catch (e) { /* sin puente: no pasa nada */ }
    };
    new MutationObserver(revisarBordes).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    revisarBordes();
  }

  /* ---------- Carga ---------- */
  async function boot() {
    ui.setLoading('CARGANDO ESCENARIOS…', false);
    applyOptions();
    // Fondo del menú: la azotea del tramo 1, congelada.
    G.newRun({ mission: 0, practice: true, startTramo: 0, difficulty: opt.difficulty });
    G.state = 'menu'; G.drainEvents();
    // V60: una partida de antes reconoce de una vez los logros que ya había cumplido (un solo aviso en el menú).
    const already = NS.Progress ? NS.Progress.check(G.save) : [];
    if (already.length) { store.set(SAVE_KEY, JSON.stringify(G.save)); ui.menuNotice('🏆 ' + (already.length === 1 ? '1 LOGRO DESBLOQUEADO' : already.length + ' LOGROS DESBLOQUEADOS') + ' CON TU PROGRESO'); }
    ui.paintMenu(G, opt);
    titleOn = SHOW_TITLE;
    ui.show(titleOn ? 'title' : 'menu');
    if (AUTOSTART) startRun(0, 0, true);
    refreshCineMenu();
    root.requestAnimationFrame(frame);
    R.enterWorld(G.missionId);
    const essential = R.entryArt(G);
    // Cuatro recursos críticos se solicitan en paralelo; las listas generales conservan el límite de 3.
    let timer;
    const loading = R.preload(essential, 4, (loaded, total) => ui.titleProgress(loaded / Math.max(1, total)));
    const res = await Promise.race([loading, new Promise((r) => { timer = setTimeout(() => r(null), titleOn ? 6000 : 1500); })]);
    clearTimeout(timer);
    ui.titleProgress(1);
    ui.setLoading('JUGAR HISTORIA', true);
    ui.titleReady();
    prepareOffline();
    if (!res) ui.toast('Algunos gráficos terminarán de cargar durante la partida.', 2, 3);
    else if (res.some((ok) => !ok)) ui.toast('No se pudo cargar todo el arte: extrae el ZIP completo con la carpeta assets.', 5, 6);
  }

  root.addEventListener('error', (e) => {
    // V66: mismo enfriamiento que el bucle de fotogramas; un error repetido no inunda de avisos.
    const now = performance.now(); errors++;
    if (now - errToastAt > 15000) { errToastAt = now; ui.toast('Error: ' + (e.message || 'desconocido'), 9, 5); }
  });
  function prepareOffline() {
    // V64.1 · En la app Android todo viene dentro del APK: no hace falta (ni se instala) el service worker.
    if (root.CamionAndroid || !('serviceWorker' in navigator) || !/^https?:/.test(location.protocol) || QA) return;
    const install = () => navigator.serviceWorker.register('sw.js').catch(() => {});
    if (root.requestIdleCallback) root.requestIdleCallback(install, { timeout: 2000 });
    else root.setTimeout(install, 450);
  }

  if (QA) {
    root.CAMION_QA = {
      G, input, R, ui, opt, audio,
      step(n, inp) { for (let i = 0; i < n; i++) G.step(DT, Object.assign({ left: false, right: false, jumpPressed: false, jumpHeld: false, dashPressed: false, downPressed: false, upHeld: false, downHeld: false }, typeof inp === 'function' ? inp(i) : inp || {})); handleEvents(G.drainEvents()); ui.hud(G); },
      draw() { R.draw(G, G.world ? G.world.t : 0); },
      start: startRun, menu: toMenu, togglePause,
      get chase() { return chase; },
      chaseStep(n, inp) { for (let i = 0; i < n; i++) chase.step(DT, Object.assign({}, typeof inp === 'function' ? inp(i) : inp || {})); handleChaseEvents(chase.drainEvents()); },
      chaseDraw(t) { CR.draw(chase, t == null ? chase.t : t); },
      get cross() { return cross; },
      crossStep(n, inp) { for (let i = 0; i < n; i++) cross.step(DT, Object.assign({}, typeof inp === 'function' ? inp(i) : inp || {})); handleCrossEvents(cross.drainEvents()); },
      crossDraw(t) { MXR.draw(cross, t == null ? cross.t : t); },
      metrics() { return perfSnapshot(performance.now()); },
      startStress, stopStress, validateStressTest,
      get quality() { return quality; }, get perfHistory() { return PERF.history.slice(); }
    };
  }
  boot().catch((err) => { console.error(err); ui.setLoading('RECARGAR E INTENTAR', true); ui.toast('Error al iniciar: ' + (err.message || err), 9, 8); });
})(typeof globalThis !== 'undefined' ? globalThis : window);
