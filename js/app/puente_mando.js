/* Puente Grande · el mando (V116.3): dedos, ratón, teclado y mando de consola entran por aquí.
   · Un pulgar basta: la palanca nace donde cae el dedo y lo sigue; las armas disparan solas.
   · El otro pulgar pelea: GOLPE sostenido sigue pegando mientras haya alguien cerca, PATADA y ESQUIVA se alcanzan rodando
     el dedo, y deslizar en un hueco esquiva hacia ese lado.
   · Lo que se aprieta un instante antes de tiempo no se pierde: sale en cuanto se puede.
   Este archivo no dibuja el juego ni conoce a los enemigos: solo dice hacia dónde y qué botón. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  /* Medidas en px de pantalla: el pulgar no crece con el lienzo. Media palanca ya es toda la velocidad. */
  const PALANCA = { radio: 52, muerta: 0.14, llena: 0.5, minima: 0.28, sigue: 0.9 };
  const MARGEN = { solo: 26, conPalanca: 44, rodar: 6, pausa: 10 };   // cuánto perdona un botón a un toque que cayó afuera
  const DESLIZ = { px: 28, ms: 260 };
  const ANTES = 200;      // ms que se guarda una orden apretada antes de tiempo
  const PAD = { A: 0, B: 1, X: 2, RB: 5, RT: 7, SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

  /** Dirección y fuerza de una palanca de radio R: [0,0] en la zona muerta y largo 1 desde `llena`. */
  function eje(dx, dy, R) {
    const m = Math.hypot(dx, dy), f = m / R;
    if (!(f > PALANCA.muerta)) return [0, 0];
    const k = Math.min(1, PALANCA.minima + (1 - PALANCA.minima) * (f - PALANCA.muerta) / (PALANCA.llena - PALANCA.muerta));
    return [dx / m * k, dy / m * k];
  }
  /** Centro de la palanca cuando el dedo se pasa de la orilla: lo sigue, y dar la vuelta cuesta siempre lo mismo. */
  function sigue(bx, by, x, y, R) {
    const dx = x - bx, dy = y - by, m = Math.hypot(dx, dy), tope = R * PALANCA.sigue;
    return m > tope ? [x - dx / m * tope, y - dy / m * tope] : [bx, by];
  }
  /** El botón redondo más cercano a un punto, si queda a `margen` px o menos de su orilla. */
  function cercano(botones, x, y, margen) {
    let mejor = null, d0 = margen;
    for (const b of botones) { const d = Math.hypot(x - b.x, y - b.y) - b.r; if (d <= d0) { d0 = d; mejor = b; } }
    return mejor;
  }

  /* o: { ventana, palanca, botones: [{ id, el }], pausa,          lo que se toca
          jugando(), puedeNacer(evento), zurdo(), escala(), teclas(),   lo que pregunta
          accion(id, dir) → si se pudo, menu(orden), usa('dedo'|'mando'), despierta(), ahora() } */
  function crear(o) {
    const ventana = o.ventana, ahora = o.ahora || (() => performance.now());
    const pal = { on: false, id: null, bx: 0, by: 0, dx: 0, dy: 0, R: PALANCA.radio };
    const dedos = new Map(), sosten = { golpe: 0, patada: 0 }, espera = { id: '', dir: null, hasta: 0 };
    const pad = { x: 0, y: 0, prev: [], golpe: false, patada: false, nav: '', navT: 0, vivo: false };
    let cajas = null, casa = { x: 0, y: 0 }, ultima = { x: 0, y: 0, t: -1e9 };

    /* ---------- dónde está cada cosa ---------- */
    function mide() {
      const de = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: Math.max(r.width, r.height) / 2 }; };
      cajas = o.botones.map((b) => Object.assign(de(b.el), { id: b.id, el: b.el })).filter((b) => b.r > 0);
      const p = o.pausa && de(o.pausa);
      if (p && p.r > 0) cajas.pausa = Object.assign(p, { id: 'pausa', el: o.pausa });
      pal.R = PALANCA.radio * o.escala();
      const margen = pal.R + 18;
      casa = { x: o.zurdo() ? ventana.innerWidth - margen : margen, y: ventana.innerHeight - margen };
      if (!pal.on) pinta();
    }
    function pinta() {
      const el = o.palanca; if (!el) return;
      const x = pal.on ? pal.bx : casa.x, y = pal.on ? pal.by : casa.y, tope = pal.R * PALANCA.sigue;
      const m = Math.hypot(pal.dx, pal.dy), k = m > tope ? tope / m : 1;
      el.style.setProperty('--r', pal.R + 'px');
      el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      el.firstElementChild.style.transform = 'translate3d(' + (pal.dx * k).toFixed(1) + 'px,' + (pal.dy * k).toFixed(1) + 'px,0)';
      el.classList.toggle('viva', pal.on);
    }

    /* ---------- palanca ---------- */
    function nace(id, x, y) { Object.assign(pal, { on: true, id, bx: x, by: y, dx: 0, dy: 0 }); dedos.set(id, { tipo: 'palanca' }); pinta(); }
    function mueve(x, y) {
      [pal.bx, pal.by] = sigue(pal.bx, pal.by, x, y, pal.R);
      pal.dx = x - pal.bx; pal.dy = y - pal.by; pinta();
    }
    function muere() { Object.assign(pal, { on: false, id: null, dx: 0, dy: 0 }); pinta(); }
    const suMitad = (x) => (x < ventana.innerWidth / 2) !== o.zurdo();

    /* ---------- botones ---------- */
    function aprieta(d, b) {
      d.boton = b.id; b.el.classList.add('pressed');
      if (b.id in sosten && !d[b.id]) { d[b.id] = true; sosten[b.id]++; }
      pide(b.id);
    }
    function apaga(d) {
      for (const k in sosten) if (d[k]) { d[k] = false; sosten[k] = Math.max(0, sosten[k] - 1); }
      const siguen = new Set([...dedos.values()].filter((v) => v !== d).map((v) => v.boton));
      for (const b of o.botones) if (!siguen.has(b.id)) b.el.classList.remove('pressed');
    }
    /** Una orden: si todavía no se puede (recarga), se guarda un instante y sale sola. */
    function pide(id, dir) {
      if (o.accion(id, dir || null)) { if (espera.id === id) espera.id = ''; return true; }
      Object.assign(espera, { id, dir: dir || null, hasta: ahora() + ANTES }); return false;
    }

    /* ---------- dedos y ratón ---------- */
    function baja(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const x = e.clientX, y = e.clientY, id = e.pointerId, jugando = o.jugando();
      if (jugando || e.pointerType !== 'mouse') o.usa('dedo');   // con ratón, los botones salen al hacer clic en la calle
      o.despierta();
      if (!jugando && !o.puedeNacer(e)) return;
      if (!cajas) mide();
      if (jugando) {
        e.preventDefault();
        const p = cajas.pausa;
        if (p && Math.hypot(x - p.x, y - p.y) <= p.r + MARGEN.pausa) { p.el.classList.add('pressed'); dedos.set(id, { tipo: 'pausa' }); return; }
        const b = cercano(cajas, x, y, pal.on ? MARGEN.conPalanca : MARGEN.solo);
        if (b) { const d = { tipo: 'boton' }; dedos.set(id, d); aprieta(d, b); return; }
      }
      const base = pal.on && dedos.get(pal.id);
      if (!pal.on || (suMitad(x) && base && !base.suya)) {   // el pulgar de moverse manda aunque el otro haya llegado antes
        if (pal.on) dedos.set(pal.id, { tipo: 'nada' });
        nace(id, x, y); dedos.get(id).suya = suMitad(x);
      } else if (jugando) dedos.set(id, { tipo: 'desliz', x, y, t: ahora() });
      if (e.pointerType === 'mouse' && e.target && e.target.setPointerCapture) try { e.target.setPointerCapture(id); } catch (_) { /* ya se fue */ }
    }
    function sigueDedo(e) {
      const d = dedos.get(e.pointerId); if (!d) return;
      const x = e.clientX, y = e.clientY;
      if (d.tipo === 'palanca') mueve(x, y);
      else if (d.tipo === 'boton' && cajas && o.jugando()) {
        const b = cercano(cajas, x, y, -MARGEN.rodar);
        if (b && b.id !== d.boton) {
          for (const c of cajas) if (c.id === d.boton && !(c.id in sosten)) c.el.classList.remove('pressed');
          aprieta(d, b);
        }
      } else if (d.tipo === 'desliz' && o.jugando()) {
        const dx = x - d.x, dy = y - d.y, m = Math.hypot(dx, dy);
        if (m >= DESLIZ.px) { if (ahora() - d.t <= DESLIZ.ms) pide('esquiva', [dx / m, dy / m]); d.tipo = 'nada'; }
      }
    }
    function sube(e) {
      const d = dedos.get(e.pointerId); if (!d) return;
      dedos.delete(e.pointerId);
      if (d.tipo === 'palanca' && pal.id === e.pointerId) muere();
      else if (d.tipo === 'boton') apaga(d);
      else if (d.tipo === 'pausa') {
        const p = cajas && cajas.pausa; o.pausa.classList.remove('pressed');
        if (p && e.type === 'pointerup' && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= p.r + 24) o.accion('pausa');
      }
    }
    /** Suelta todo (pausa, final, app a segundo plano). */
    function suelta() {
      for (const [id, d] of [...dedos]) { dedos.delete(id); apaga(d); }
      if (o.pausa) o.pausa.classList.remove('pressed');
      sosten.golpe = sosten.patada = 0; espera.id = ''; muere();
    }

    /* ---------- mando de consola ---------- */
    function leePad(t) {
      const lista = ventana.navigator && ventana.navigator.getGamepads ? ventana.navigator.getGamepads() : [];
      let g = null; for (const x of lista || []) if (x && x.connected !== false && x.buttons && x.buttons.length) { g = x; break; }
      if (!g) { pad.x = pad.y = 0; pad.prev.length = 0; pad.golpe = pad.patada = pad.vivo = false; return; }
      const va = (i) => { const b = g.buttons[i]; return !!b && (b.pressed || b.value > 0.5); };
      const toque = (i) => va(i) && !pad.prev[i];
      const ax = (g.axes && g.axes[0]) || 0, ay = (g.axes && g.axes[1]) || 0;
      const cx = (va(PAD.RIGHT) ? 1 : 0) - (va(PAD.LEFT) ? 1 : 0), cy = (va(PAD.DOWN) ? 1 : 0) - (va(PAD.UP) ? 1 : 0);
      if (cx || cy || Math.hypot(ax, ay) > 0.35 || g.buttons.some((b) => b && b.pressed)) { if (!pad.vivo) o.despierta(); pad.vivo = true; o.usa('mando'); }
      if (o.jugando()) {
        /* Radio muerto de 0,2: la palanca suelta de un mando gastado queda en 0,1 o 0,15. A 0,75 ya va a fondo. */
        const m = Math.hypot(ax, ay), k = m > 0.2 ? Math.min(1, PALANCA.minima + (1 - PALANCA.minima) * (m - 0.2) / 0.55) : 0;
        const c = Math.hypot(cx, cy) || 1;
        pad.x = cx || cy ? cx / c : k ? ax / m * k : 0; pad.y = cx || cy ? cy / c : k ? ay / m * k : 0;
        pad.golpe = va(PAD.A); pad.patada = va(PAD.X);
        if (toque(PAD.B) || toque(PAD.RB) || toque(PAD.RT)) pide('esquiva');
        if (toque(PAD.X)) pide('patada');
        if (toque(PAD.A)) pide('golpe');
        if (toque(PAD.START) || toque(PAD.SELECT)) o.accion('pausa');
        pad.nav = '';
      } else {
        pad.x = pad.y = 0; pad.golpe = pad.patada = false;
        const dir = cy < 0 || ay < -0.5 ? 'arriba' : cy > 0 || ay > 0.5 ? 'abajo' : cx < 0 || ax < -0.5 ? 'izquierda' : cx > 0 || ax > 0.5 ? 'derecha' : '';
        if (dir !== pad.nav) { pad.nav = dir; pad.navT = t + 400; if (dir) o.menu(dir); }
        else if (dir && t >= pad.navT) { pad.navT = t + 140; o.menu(dir); }
        if (toque(PAD.A)) o.menu('aceptar'); else if (toque(PAD.B)) o.menu('atras');
        else if (toque(PAD.START)) o.menu('seguir');
      }
      for (let i = 0; i < g.buttons.length; i++) pad.prev[i] = va(i);
    }

    /* ---------- lo que consulta el juego ---------- */
    function direccion() {
      const k = o.teclas(); let x = 0, y = 0;
      if (k.arrowleft || k.a) x -= 1; if (k.arrowright || k.d) x += 1;
      if (k.arrowup || k.w) y -= 1; if (k.arrowdown || k.s) y += 1;
      if (pal.on) { const v = eje(pal.dx, pal.dy, pal.R); if (v[0] || v[1]) [x, y] = v; } else if (pad.x || pad.y) { x = pad.x; y = pad.y; }
      const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      if (m > 0) ultima = { x: x / Math.min(1, m), y: y / Math.min(1, m), t: ahora() };
      return [x, y];
    }
    /** Hacia dónde iba hace un momento: quien juega con un dedo suelta la palanca para tocar ESQUIVA. */
    const reciente = () => (ahora() - ultima.t <= 600 ? [ultima.x, ultima.y] : null);
    /** Una vez por cuadro: mando de consola y órdenes guardadas. */
    function cuadro(t) {
      leePad(t);
      if (espera.id && (!o.jugando() || o.accion(espera.id, espera.dir) || ahora() > espera.hasta)) espera.id = '';   // se intenta aunque el cuadro llegue tarde
    }
    const sostiene = (id) => { const k = o.teclas(); return sosten[id] > 0 || pad[id] || !!k[id === 'golpe' ? 'j' : 'k']; };

    const op = { capture: true, passive: false };
    ventana.addEventListener('pointerdown', baja, op); ventana.addEventListener('pointermove', sigueDedo, op);
    ventana.addEventListener('pointerup', (e) => { o.despierta(); sube(e); }, op); ventana.addEventListener('pointercancel', sube, op);
    ventana.addEventListener('blur', () => suelta());
    ventana.addEventListener('resize', () => { cajas = null; ventana.requestAnimationFrame(mide); });
    return { palanca: pal, direccion, reciente, sostiene, pide, cuadro, suelta, mide, olvida: () => { cajas = null; } };
  }
  NS.PuenteMando = { crear, eje, sigue, cercano, PALANCA, MARGEN, DESLIZ, ANTES };
})(typeof globalThis !== 'undefined' ? globalThis : window);
