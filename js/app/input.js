/* ¡Se me fue el camión! — entrada unificada (teclado + joystick virtual + botones táctiles).
   Los flancos (pulsar SALTAR, DASH, BAJAR) se retienen hasta que un paso de simulación los consume,
   así no se pierden aunque un fotograma no ejecute ningún paso (pantallas de 120/144 Hz). */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  function createInput(opts = {}) {
    const held = { left: false, right: false, up: false, down: false, jump: false, dash: false, kick: false, cats: false, gas: false, reverse: false };
    const stick = { left: false, right: false, up: false, down: false, upSoft: false, downSoft: false, mag: 1, lean: 0 };
    const edge = { jump: false, dash: false, kick: false, down: false, cats: false, pause: false };
    // V59.1.0 · Mando (Gamepad API, distribución estándar). Lo sostenido va aparte y se suma en snapshot().
    const pad = { left: false, right: false, up: false, down: false, jump: false, active: false, mag: 1, digital: false, lean: 0, gas: false, gasAmt: 0, rev: false, dash: false };
    // V63 · Analógico: radio muerto y respuesta del mando y del joystick táctil (CONFIG.analog).
    const AN = () => (NS.CONFIG && NS.CONFIG.analog) || { deadzone: 0.18, walkMin: 0.38 };
    const ramp = (v, dz) => Math.max(0, Math.min(1, (Math.abs(v) - dz) / Math.max(0.01, 1 - dz)));
    // V63.2 · Calibración del Cross (CONFIG.analog.cross): de la zona muerta al tope «full», con signo.
    const XC = () => (AN().cross) || { leanDz: 0.26, touchLeanDz: 0.34, leanFull: 0.92, gasUp: 0.42, trigDz: 0.06, revTrig: 0.3 };
    const leanOf = (v, dz, full) => { const a = Math.abs(v); return a <= dz ? 0 : Math.sign(v) * Math.min(1, (a - dz) / Math.max(0.01, full - dz)); };
    const listeners = [];
    const on = (el, type, fn, o) => { el.addEventListener(type, fn, o); listeners.push([el, type, fn, o]); };
    const $ = (id) => document.getElementById(id);

    const KEYMAP = {
      ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
      ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', KeyK: 'jump',
      ArrowDown: 'down', KeyS: 'down', ShiftLeft: 'dash', ShiftRight: 'dash', KeyJ: 'dash', KeyL: 'dash', KeyX: 'kick', KeyU: 'kick', KeyC: 'cats', KeyE: 'cats'
    };
    /* V62.1 · Pista de Cross: el teclado deja de compartir tecla entre gas y salto. Con el modo activo,
       ARRIBA/W/ESPACIO aceleran, ABAJO/S frenan y dan reversa, y el salto manual queda en K (como en los botones). */
    const isCross = () => !!(typeof document !== 'undefined' && document.body && document.body.classList.contains('crossMode'));
    const CROSS_KEYS = { Space: 'gas', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'reverse', KeyS: 'reverse' };
    /* V116.3 · La Calzada: la palanca SOLO sube y baja de carril; ACELERAR y TURBO son botones. En el teclado, lo mismo:
       ↑ ↓ carriles, → o ESPACIO acelera, ← frena, SHIFT/J turbo, K o X patada. */
    const isChase = () => !!(typeof document !== 'undefined' && document.body && document.body.classList.contains('chaseMode') && !document.body.classList.contains('crossMode'));
    const CHASE_KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowRight: 'gas', KeyD: 'gas', Space: 'gas', ArrowLeft: 'reverse', KeyA: 'reverse', KeyK: 'kick' };
    const keyFor = (code) => (isCross() ? CROSS_KEYS[code] : isChase() ? CHASE_KEYS[code] : '') || KEYMAP[code];
    const downKeys = new Map();   // código → acción, para soltarla aunque el modo cambie a mitad de pulsación
    /* V67 · Fuentes por acción: soltar UNA entrada equivalente (← con A también pulsada, o un botón
       táctil con la tecla) ya no cancela la acción mientras otra fuente la siga sosteniendo. */
    const sources = {}; for (const k in held) sources[k] = new Set();
    const pressSource = (id, k) => {
      if (!sources[k]) return false;
      const was = held[k]; sources[k].add(id); held[k] = sources[k].size > 0;
      return !was && held[k];
    };
    const releaseSource = (id, k) => { if (sources[k]) { sources[k].delete(id); held[k] = sources[k].size > 0; } };
    const edgeFor = (k) => { if (k === 'jump' || k === 'up') edge.jump = true; if (k === 'dash') edge.dash = true; if (k === 'kick') edge.kick = true; if (k === 'down') edge.down = true; if (k === 'cats') edge.cats = true; };
    // V66 · Flancos rancios: pulsar SALTAR/DASH con un panel abierto o en cinemática dejaba el flanco
    // guardado y se ejecutaba al volver al juego. Con panel o cinemática las teclas de juego no registran
    // nada (igual que el mando, que en panel navega y en cinemática avanza), y poll() limpia los flancos
    // al abrir/cerrar el panel y al entrar/salir de la cinemática. La pausa no se limpia: ESC/P sigue mandando.
    const panelOpen = () => !!(typeof document !== 'undefined' && document.body && document.body.dataset && document.body.dataset.panel);
    const cineOn = () => !!(NS.ToxiPlayer && NS.ToxiPlayer.active);
    const blocked = () => panelOpen() || cineOn();
    const clearEdges = () => { edge.jump = edge.dash = edge.kick = edge.down = edge.cats = false; };
    on(window, 'keydown', (e) => {
      if (e.code === 'F2') { e.preventDefault(); if (opts.onDebug) opts.onDebug(); return; }
      if (e.code === 'KeyP' || e.code === 'Escape') { e.preventDefault(); if (!e.repeat && !cineOn()) edge.pause = true; return; }   // V67: en cinemática ESC/P es de la cinemática, no deja pausa rancia
      const k = keyFor(e.code);
      if (!k) return;
      e.preventDefault();
      if (blocked()) return;   // V66: en panel/cinemática no se guarda ni sostenido ni flanco
      if (!e.repeat && pressSource('key:' + e.code, k)) edgeFor(k);
      if (!e.repeat && isCross() && (e.code === 'ArrowDown' || e.code === 'KeyS') && !blocked()) edge.down = true;   // V69 en el aire ↓ = LÁTIGO (en suelo sigue frenando)
      else pressSource('key:' + e.code, k);
      downKeys.set(e.code, k);
      if (opts.onActivity) opts.onActivity();
    });
    on(window, 'keyup', (e) => { const k = downKeys.get(e.code) || KEYMAP[e.code]; downKeys.delete(e.code); if (k) releaseSource('key:' + e.code, k); });

    /* Botones táctiles: captura de puntero y multitáctil.
       V116.3 · Con el dedo (no con el ratón) perdonan más:
       · un toque que cae en el hueco entre dos botones, o apenas afuera de uno, cuenta para el más cercano;
       · deslizar el pulgar de un botón a otro aprieta el segundo sin levantar el dedo. BAJAR y GATAS solo se
         aprietan de forma directa: rozarlos al pasar tiraría a Sofía de la plataforma o gastaría la orden;
       · en Cross y en la Calzada, pasar de ACELERAR a NITRO, RAMPA, TURBO o PATADA no suelta el acelerador. */
    const buttons = Array.from(document.querySelectorAll('[data-key]'));
    const CERCA = 26, DESLIZA = new Set(['jump', 'kick', 'dash', 'gas', 'reverse']), CON_GAS = new Set(['jump', 'dash', 'kick']);
    const dedos = new Map();   // pointerId → { b: botón apretado ahora, gas: ACELERAR que sigue sostenido por el mismo dedo }
    const esDedo = (e) => e.pointerType !== 'mouse';
    const idDe = (b, p) => 'btn:' + buttons.indexOf(b) + ':' + p;
    function apretar(b, p) {
      const k = b.dataset.key;
      if (pressSource(idDe(b, p), k)) edgeFor(k);
      b.classList.add('pressed'); b.setAttribute('aria-pressed', 'true');
      if (opts.onActivity) opts.onActivity();
    }
    function soltar(b, p) {
      const k = b.dataset.key; releaseSource(idDe(b, p), k);
      if (!held[k]) { b.classList.remove('pressed'); b.setAttribute('aria-pressed', 'false'); }
    }
    function soltarDedo(p) { const d = dedos.get(p); if (!d) return; dedos.delete(p); soltar(d.b, p); if (d.gas) soltar(d.gas, p); }
    /** Distancia del punto al borde del botón (negativa adentro). Vale para círculos y para los rectángulos de Cross. */
    function alBorde(b, x, y) {
      const r = b.getBoundingClientRect(), rx = r.width / 2, ry = r.height / 2; if (!rx) return Infinity;
      const m = Math.min(rx, ry), dx = Math.max(0, Math.abs(x - r.left - rx) - (rx - m)), dy = Math.max(0, Math.abs(y - r.top - ry) - (ry - m));
      return Math.hypot(dx, dy) - m;
    }
    /** Botón visible cuyo borde queda más cerca del punto, si está a menos de `margen` px (negativo: hay que estar adentro). */
    function botonEn(x, y, margen) {
      let mejor = null, d0 = Infinity;
      for (const b of buttons) {
        if (!b.offsetParent) continue;
        const d = alBorde(b, x, y);
        if (d < d0) { d0 = d; mejor = b; }
      }
      return d0 <= margen ? mejor : null;
    }
    buttons.forEach((b) => {
      on(b, 'pointerdown', (e) => {
        e.preventDefault();
        try { b.setPointerCapture(e.pointerId); } catch (_) { /* sin captura en algunos visores */ }
        if (blocked()) return;   // V66: igual que el teclado, sin flancos rancios bajo un panel
        soltarDedo(e.pointerId); dedos.set(e.pointerId, { b, gas: null }); apretar(b, e.pointerId);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) on(b, t, (e) => { e.preventDefault(); soltarDedo(e.pointerId); });
      on(b, 'contextmenu', (e) => e.preventDefault());
    });
    function deslizar(e) {
      const d = dedos.get(e.pointerId);
      if (!d || !esDedo(e)) return;
      const n = botonEn(e.clientX, e.clientY, -5);
      // Con el acelerador puesto, salirse del segundo botón (TURBO, NITRO…) hacia un hueco lo suelta y sigue acelerando.
      if (!n && d.gas && alBorde(d.b, e.clientX, e.clientY) > 12) { soltar(d.b, e.pointerId); d.b = d.gas; d.gas = null; return; }
      if (!n || n === d.b || !DESLIZA.has(n.dataset.key)) return;
      if (n === d.gas) { soltar(d.b, e.pointerId); d.b = n; d.gas = null; return; }   // de regreso al acelerador
      if (d.b.dataset.key === 'gas' && CON_GAS.has(n.dataset.key)) d.gas = d.b;
      else { soltar(d.b, e.pointerId); if (d.gas && !CON_GAS.has(n.dataset.key)) { soltar(d.gas, e.pointerId); d.gas = null; } }
      d.b = n; apretar(n, e.pointerId);
    }

    /* Joystick: izquierda/derecha para mover, abajo para BAJAR (flanco), arriba no salta (evita saltos accidentales).
       V116.3 · Palanca flotante. Antes solo respondía si el pulgar caía dentro del círculo. Ahora, en su mitad de la
       pantalla, el círculo va a donde cae el dedo; si el dedo se pasa del borde lo sigue, y así dar la vuelta cuesta
       siempre el mismo recorrido. Al soltar vuelve a su lugar. Tocar el círculo donde está funciona como siempre. */
    const base = $('stickBase'), knob = $('stickKnob');
    let pointer = null, cx = 0, cy = 0, rad = 48, casaX = 0, casaY = 0, esc = 1, vertical = false, alto = 48, refY = 0;
    const tope = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
    const zurdo = () => document.body.classList.contains('lefty');
    function medirStick() {
      base.style.left = base.style.top = '';
      const r = base.getBoundingClientRect(); rad = r.width / 2 || 48; alto = r.height / 2 || rad; esc = base.offsetWidth ? r.width / base.offsetWidth : 1;
      cx = casaX = r.left + rad; cy = casaY = r.top + r.height / 2;
    }
    function llevarStick(x, y) {
      const W = root.innerWidth, H = root.innerHeight, m = rad * 0.8;
      cx = zurdo() ? tope(x, W * 0.54, W - m) : tope(x, m, W * 0.46); cy = tope(y, H * 0.34, H - alto * 0.8);
      base.style.left = ((cx - casaX) / esc).toFixed(1) + 'px'; base.style.top = ((cy - casaY) / esc).toFixed(1) + 'px';
    }
    /** ¿El toque cae en la mitad de la palanca, abajo de los marcadores? */
    function enZona(x, y) {
      const W = root.innerWidth, H = root.innerHeight, lado = zurdo() ? W - x : x;
      return lado <= W * (W > H ? 0.42 : 0.5) && y >= H * (W > H ? 0.36 : 0.55);
    }
    /** Lado de los botones, abajo de los marcadores: en la Calzada, un toque ahí que no cae en otro botón acelera. */
    function ladoBotones(x, y) {
      const W = root.innerWidth, H = root.innerHeight, lado = zurdo() ? x : W - x;
      return lado <= W * (W > H ? 0.42 : 0.5) && y >= H * (W > H ? 0.36 : 0.55);
    }
    const acelera = buttons.find((b) => b.dataset.key === 'gas' && b.closest && b.closest('.chaseControls'));
    /* V116.3 · Palanca de la Calzada: un riel de arriba a abajo. A los lados no hace nada. Tocar la flecha ↑ o ↓ cambia
       de carril al instante; tocar en cualquier otra parte de su lado pone ahí el centro, sin que el riel se mueva (no tapa
       la calle). Desde el centro bastan PRENDE px (2,5 mm) y al regresar a APAGA px se suelta, para que un pulgar que
       tiembla en el límite no cambie dos veces. */
    const PRENDE = 16, APAGA = 9;
    function moverCarril(e) {
      const y = e.clientY, tira = alto * 0.86;
      if (Math.abs(y - refY) > tira) refY = y - Math.sign(y - refY) * tira;      // el centro sigue al dedo que se pasa
      const d = y - refY, sube = d < -(stick.up ? APAGA : PRENDE), baja = d > (stick.down ? APAGA : PRENDE);
      if (!blocked()) { if (sube && !stick.up) edge.jump = true; if (baja && !stick.down) edge.down = true; }
      stick.up = stick.upSoft = sube; stick.down = stick.downSoft = baja;
      base.classList.toggle('sube', sube); base.classList.toggle('baja', baja);
      const lim = alto * 0.58; knob.style.left = '50%'; knob.style.top = `calc(50% + ${tope(d, -lim, lim) / esc}px)`;
    }
    function releaseStick() {
      pointer = null; stick.left = stick.right = stick.up = stick.down = stick.upSoft = stick.downSoft = false; stick.mag = 1; stick.lean = 0;
      if (knob) { knob.style.left = '50%'; knob.style.top = '50%'; }
      if (base) { base.classList.remove('pressed', 'sube', 'baja'); base.style.left = base.style.top = ''; }
    }
    function tomarStick(e) {
      pointer = e.pointerId; medirStick(); vertical = isChase();
      if (vertical) {
        refY = Math.abs(e.clientX - casaX) <= rad * 1.3 && Math.abs(e.clientY - casaY) <= alto * 1.1 ? casaY : e.clientY;
      } else
      // Cerca del círculo cuenta como tocarlo (la dirección sale de su centro); lejos, el centro es el dedo.
      if (Math.hypot(e.clientX - casaX, e.clientY - casaY) > rad * 1.5) llevarStick(e.clientX, e.clientY);
      base.classList.add('pressed'); moveStick(e); if (opts.onActivity) opts.onActivity();
    }
    function moveStick(e) {
      if (vertical) { moverCarril(e); return; }
      let dx = e.clientX - cx, dy = e.clientY - cy, len = Math.hypot(dx, dy);
      const sigue = rad * 1.15;
      if (len > sigue && esDedo(e)) {
        const q = (len - sigue) / len; llevarStick(cx + dx * q, cy + dy * q);
        dx = e.clientX - cx; dy = e.clientY - cy; len = Math.hypot(dx, dy);
      }
      const max = rad * 0.62, k = len > max ? max / len : 1;
      const nx = dx * k, ny = dy * k, th = max * 0.20;         // zona muerta más chica: responde antes
      knob.style.left = `calc(50% + ${nx / esc}px)`; knob.style.top = `calc(50% + ${ny / esc}px)`;
      const cross = isCross(), xc = XC();
      // V63.2 · En Cross la inclinación pide más recorrido (zona muerta propia) y es analógica: poco = gira despacio.
      const lth = cross ? max * xc.touchLeanDz : th;
      stick.left = nx < -lth; stick.right = nx > lth;
      stick.lean = cross ? leanOf(nx / max, xc.touchLeanDz, xc.leanFull) : 0;
      // V63: cuánto se inclina el joystick (de la zona muerta al tope): poco inclinado, Sofía camina despacio.
      stick.mag = Math.max(0, Math.min(1, (Math.abs(nx) - th) / Math.max(1, max * 0.65 - th)));   // a fondo desde el 65 % del recorrido
      // Empujar el stick hacia ARRIBA salta (flanco): permite mover y saltar con el mismo pulgar.
      // V63.2: en Cross ARRIBA es gas y basta con subirlo un poco menos (42 % del recorrido).
      const up = ny < -max * (cross ? xc.gasUp : 0.6);
      if (up && !stick.up && !isCross() && !blocked()) edge.jump = true;   // V62.1: en Cross, arriba es GAS (el salto va en su botón)
      stick.up = up;
      // BAJAR en el stick: solo empuje recto y deliberado, para no caer por las plataformas al correr.
      const down = ny > max * 0.74 && Math.abs(nx) < max * 0.4;
      if (down && !stick.down && !blocked()) edge.down = true;   // V69: en Cross abajo frena en suelo y en el aire hace LÁTIGO
      stick.down = down;
      // V52 · Nadar: arriba/abajo sostenidos en cualquier ángulo (bucear en diagonal es natural).
      stick.upSoft = ny < -max * 0.45;
      stick.downSoft = ny > max * 0.45;
    }
    if (base) {
      on(base, 'pointerdown', (e) => { e.preventDefault(); if (pointer !== null && pointer !== e.pointerId) return; try { base.setPointerCapture(e.pointerId); } catch (_) {} tomarStick(e); });
      on(base, 'lostpointercapture', (e) => { if (e.pointerId === pointer) releaseStick(); });
    }
    // V116.3 · Toques que caen fuera de los controles, y el seguimiento del dedo dondequiera que haya empezado.
    const ajeno = (t) => !!(t && t.closest && t.closest('button,a,input,select,textarea,summary,[data-key],#stickBase,.panel,[role="dialog"],iframe'));
    on(window, 'pointerdown', (e) => {
      if (!esDedo(e) || !document.body.classList.contains('playing') || blocked() || ajeno(e.target)) return;
      if (base && pointer === null && base.offsetParent && enZona(e.clientX, e.clientY)) { e.preventDefault(); tomarStick(e); return; }
      const b = botonEn(e.clientX, e.clientY, CERCA) || (acelera && isChase() && ladoBotones(e.clientX, e.clientY) ? acelera : null);
      if (b) { e.preventDefault(); soltarDedo(e.pointerId); dedos.set(e.pointerId, { b, gas: null }); apretar(b, e.pointerId); }
    });
    on(window, 'pointermove', (e) => { if (e.pointerId === pointer) { e.preventDefault(); moveStick(e); } else if (dedos.size) deslizar(e); });
    for (const t of ['pointerup', 'pointercancel']) on(window, t, (e) => { if (e.pointerId === pointer) releaseStick(); else soltarDedo(e.pointerId); });

    function releaseAll() {
      for (const k in held) { held[k] = false; if (sources[k]) sources[k].clear(); }
      downKeys.clear();
      pad.left = pad.right = pad.up = pad.down = pad.jump = false; pad.mag = 1; pad.lean = 0; pad.gas = pad.rev = pad.dash = false; pad.gasAmt = 0;
      for (const k in edge) edge[k] = false;
      dedos.clear(); releaseStick();
      for (const b of buttons) { b.classList.remove('pressed'); b.setAttribute('aria-pressed', 'false'); }
    }
    on(window, 'blur', releaseAll);

    // V66 · Objeto reutilizado: snapshot() se llama en cada paso de simulación y el núcleo lo lee al
    // momento (nadie lo guarda), así que no hace falta asignar uno nuevo por paso. Todos los campos se
    // reescriben siempre, incluidos leanAxis/gasAmt fuera de Cross, para que no quede un valor rancio.
    const snap = { left: false, right: false, jumpPressed: false, jumpHeld: false, dashPressed: false, kickPressed: false,
      downPressed: false, catsPressed: false, gasHeld: false, reverseHeld: false, upHeld: false, downHeld: false, dashHeld: false,
      moveMag: 1, leanAxis: 0, gasAmt: 0 };
    /** Estado para un paso de simulación; consume los flancos. */
    function snapshot() {
      const cross = isCross(), chase = !cross && isChase(), s = snap;
      s.left = held.left || stick.left || pad.left; s.right = held.right || stick.right || pad.right;
      s.jumpPressed = edge.jump; s.jumpHeld = held.jump || stick.up || pad.jump;
      s.dashPressed = edge.dash; s.kickPressed = edge.kick; s.downPressed = edge.down; s.catsPressed = edge.cats;
      s.gasHeld = held.gas || stick.up || (cross ? (pad.up || pad.gas) : (held.jump || pad.jump));
      s.reverseHeld = held.reverse || (cross && (stick.downSoft || pad.down || pad.rev));
      s.upHeld = held.up || stick.upSoft || pad.up; s.downHeld = held.down || stick.downSoft || pad.down;   // V52: nadar
      // V63 · Inclinación de la palanca: el teclado y la cruceta siempre van a fondo (1).
      s.moveMag = (held.left || held.right || pad.digital) ? 1 : (stick.left || stick.right) ? stick.mag : (pad.left || pad.right) ? pad.mag : 1;
      if (s.left && s.right) { s.left = false; s.right = false; }
      if (cross) {
        // V63.2 · Cross: inclinación analógica (−1…1, la curva la aplica el núcleo). Teclado y cruceta van a fondo.
        const digital = held.left || held.right || pad.digital;
        s.leanAxis = digital || !(s.left || s.right) ? 0 : (stick.left || stick.right) ? stick.lean : pad.lean;
        // Gas analógico solo cuando el único que acelera es el gatillo RT; botón, tecla, ARRIBA o ADELANTE van a fondo.
        const fullGas = held.gas || stick.up || pad.up || s.right;
        s.gasAmt = fullGas ? 1 : pad.gas ? pad.gasAmt : 0;
      } else { s.leanAxis = 0; s.gasAmt = 0; }
      s.dashHeld = chase && (held.dash || pad.dash);
      if (chase) {   // V116.3: a los lados, nada; arriba y abajo solo cambian de carril
        s.left = s.right = s.jumpHeld = false; s.moveMag = 1;
        s.gasHeld = held.gas || pad.gas; s.reverseHeld = held.reverse || pad.rev;
      }
      clearEdges();
      return s;
    }
    /* V63.2 · En la pista de Cross: palanca o cruceta ARRIBA o el gatillo RT (analógico) aceleran, ABAJO o LT frenan y dan
       reversa, a los lados inclinas (proporcional), A salta, B o RB nitro, X SUPERMAN, Y o LB SIN MANOS.
       V59.1.0 · Mando. Se lee una vez por cuadro (main.js llama a poll aunque el juego esté en pausa o en un menú).
       Jugando: palanca o cruceta mueven (arriba/abajo: nadar y carriles de la Calzada), A salta, X patea, B o los
       gatillos derechos hacen DASH, Y o LB mandan a las gatas, START o SELECT pausan. BAJAR: cruceta abajo, o la palanca
       empujada recta y a fondo (como el joystick de la pantalla).
       V116.3 · En la Calzada: palanca o cruceta solo cambian de carril, RT o A aceleran, LT frena, B o RB es TURBO, X patea.
       Con un panel abierto, la cruceta y la palanca mueven el foco (opts.onPadNav), A acepta y
       B regresa; START reanuda desde la pausa. Durante la cinemática de la Toxifamilia, A avanza y B o START la cierran. */
    const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
    const padPrev = new Array(32).fill(false); let padStickDown = false, navDir = null, navNext = 0;   // V67: reutilizado, sin asignar por fotograma
    let lastPanel = '', lastCine = false;   // V66: para limpiar flancos al abrir/cerrar panel o cinemática
    function readPad() {
      const list = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
      if (!list) return null;
      for (const gp of list) if (gp && gp.connected !== false && gp.buttons && gp.buttons.length) return gp;
      return null;
    }
    function poll(now = (typeof performance !== 'undefined' ? performance.now() : Date.now())) {
      // V66 · Abrir/cerrar un panel o entrar/salir de la cinemática descarta los flancos pendientes,
      // vengan del teclado, de los botones táctiles o del mando. Se mira antes de leer el mando para
      // que también valga jugando solo con teclado (main.js llama a poll() cada fotograma).
      const panelNow = (typeof document !== 'undefined' && document.body && document.body.dataset) ? document.body.dataset.panel || '' : '';
      const cineNow = cineOn();
      if (cineNow) edge.pause = false;   // V67: ninguna pausa sobrevive a la cinemática
      if (panelNow !== lastPanel || cineNow !== lastCine) { clearEdges(); if (cineNow) edge.pause = false; lastPanel = panelNow; lastCine = cineNow; }
      const gp = readPad();
      if (!gp) { padPrev.fill(false); pad.left = pad.right = pad.up = pad.down = pad.jump = false; pad.mag = 1; pad.digital = false; pad.lean = 0; pad.gas = pad.rev = pad.dash = false; pad.gasAmt = 0; return; }
      const btn = (i) => { const x = gp.buttons[i]; return !!x && (x.pressed || x.value > 0.5); };
      const tap = (i) => btn(i) && !padPrev[i];
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      // V63: radio muerto radial (la palanca suelta a veces queda en 0,1–0,15) y respuesta proporcional.
      const dz = AN().deadzone, rad = Math.hypot(ax, ay), live = rad > dz;
      const body0 = typeof document !== 'undefined' ? document.body : null;
      const crossOn = !!(body0 && body0.classList && body0.classList.contains('crossMode')), xc = XC();
      // V63.2: en Cross, inclinar pide más palanca que caminar (que el «drift» de un mando gastado no voltee la moto).
      const ldz = crossOn ? Math.max(dz, xc.leanDz) : dz;
      const left = btn(PAD.LEFT) || (live && ax < -ldz), right = btn(PAD.RIGHT) || (live && ax > ldz);
      pad.digital = btn(PAD.LEFT) || btn(PAD.RIGHT);
      pad.mag = live ? ramp(ax, dz) : 0;
      pad.lean = crossOn && live ? leanOf(ax, ldz, xc.leanFull) : 0;
      // Gatillos analógicos (distribución estándar: botones 6 y 7 con .value de 0 a 1).
      const trig = (i) => { const x = gp.buttons[i]; return x ? (typeof x.value === 'number' ? x.value : (x.pressed ? 1 : 0)) : 0; };
      const rt = trig(PAD.RT), lt = trig(PAD.LT);
      const up = btn(PAD.UP) || ay < -0.5, down = btn(PAD.DOWN) || ay > 0.5;
      const any = left || right || up || down || gp.buttons.some((x) => x && x.pressed);
      if (any && !pad.active) { pad.active = true; if (typeof document !== 'undefined' && document.body) document.body.classList.add('padOn'); if (opts.onPadActive) opts.onPadActive(); }
      if (any && opts.onActivity) opts.onActivity();
      const body = typeof document !== 'undefined' ? document.body : null;
      const panel = body && body.dataset ? body.dataset.panel || '' : '';
      const toxi = NS.ToxiPlayer && NS.ToxiPlayer.active;
      const key = (k) => { if (typeof document !== 'undefined' && typeof KeyboardEvent !== 'undefined') document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); };
      if (toxi) {
        pad.left = pad.right = pad.up = pad.down = pad.jump = false; pad.lean = 0; pad.gas = pad.rev = pad.dash = false; pad.gasAmt = 0;
        if (tap(PAD.A)) key('Enter');
        else if (tap(PAD.B) || tap(PAD.START)) key('Escape');
      } else if (panel) {
        pad.left = pad.right = pad.up = pad.down = pad.jump = false; pad.lean = 0; pad.gas = pad.rev = pad.dash = false; pad.gasAmt = 0;
        // Dirección con repetición al sostener (0,4 s y luego cada 0,14 s).
        // En los menús la palanca pide una inclinación clara (0,5) para no saltar de opción por accidente.
        const navL = btn(PAD.LEFT) || ax < -0.5, navR = btn(PAD.RIGHT) || ax > 0.5;
        const dir = up ? 'up' : down ? 'down' : navL ? 'left' : navR ? 'right' : null;
        if (dir !== navDir) { navDir = dir; navNext = now + 400; if (dir && opts.onPadNav) opts.onPadNav(dir); }
        else if (dir && now >= navNext) { navNext = now + 140; if (opts.onPadNav) opts.onPadNav(dir); }
        if (tap(PAD.START) && panel === 'pausePanel') edge.pause = true;
        else if ((tap(PAD.A) || tap(PAD.START)) && opts.onPadNav) opts.onPadNav('accept');
        else if (tap(PAD.B) && opts.onPadNav) opts.onPadNav('back');
      } else {
        navDir = null;
        const chase = isChase();
        pad.left = !chase && left; pad.right = !chase && right; pad.jump = !chase && btn(PAD.A);
        // En la Calzada la palanca se suelta un poco más adentro de donde prende: en el límite no cambia dos carriles.
        pad.up = up || (chase && pad.up && ay < -0.32); pad.down = down || (chase && pad.down && ay > 0.32);
        if (!chase && tap(PAD.A)) edge.jump = true;
        // V63.2 · Cross: RT es acelerador analógico y LT reversa; el nitro pasa a B o RB.
        pad.gas = crossOn ? rt > xc.trigDz : chase && (rt > 0.2 || btn(PAD.A));
        pad.gasAmt = pad.gas ? Math.max(0.01, ramp(rt, xc.trigDz)) : 0;
        pad.rev = (crossOn || chase) && lt > xc.revTrig;
        pad.dash = chase && (btn(PAD.B) || btn(PAD.RB));
        if (tap(PAD.B) || tap(PAD.RB) || (!crossOn && !chase && tap(PAD.RT))) edge.dash = true;
        if (tap(PAD.X)) edge.kick = true;
        if (tap(PAD.Y) || tap(PAD.LB)) edge.cats = true;
        const stickDown = ay > 0.74 && Math.abs(ax) < 0.4;
        if (!chase && (tap(PAD.DOWN) || (stickDown && !padStickDown))) edge.down = true;   // en la Calzada basta pad.down: con los dos bajaba dos carriles
        padStickDown = stickDown;
        if (tap(PAD.START) || tap(PAD.SELECT)) edge.pause = true;
      }
      for (let i = 0; i < padPrev.length; i++) { const x = gp.buttons[i]; padPrev[i] = !!x && (x.pressed || x.value > 0.5); }
    }
    // Un toque en la pantalla devuelve los controles táctiles (el mando los esconde para no tapar el juego).
    on(window, 'pointerdown', (e) => {
      if (pad.active) { pad.active = false; if (typeof document !== 'undefined' && document.body) document.body.classList.remove('padOn'); }
      if (e && e.pointerType === 'touch' && typeof document !== 'undefined' && document.body) document.body.classList.remove('keysOn');
    }, true);
    // V60: jugar con el teclado también los esconde (en una computadora con pantalla táctil, un toque los devuelve).
    on(window, 'keydown', (e) => {
      if (!e || e.repeat || !(e.key && /^(Arrow|[ wasdWASDjkJKxzXZcC]$)/.test(e.key))) return;
      if (typeof document !== 'undefined' && document.body && !document.body.classList.contains('keysOn')) document.body.classList.add('keysOn');
    }, true);
    on(window, 'gamepadconnected', (e) => { if (opts.onPadConnect) opts.onPadConnect(e.gamepad); });

    function consumePause() { const p = edge.pause; edge.pause = false; return p; }
    function destroy() { for (const [el, t, fn, o] of listeners) el.removeEventListener(t, fn, o); listeners.length = 0; }
    /** Para QA: inyectar estados sin eventos del DOM. */
    function inject(o) { Object.assign(held, o.held || {}); Object.assign(edge, o.edge || {}); }

    return { snapshot, consumePause, releaseAll, destroy, inject, poll, held, edge, pad };
  }

  NS.Input = { createInput };
})(typeof globalThis !== 'undefined' ? globalThis : window);
