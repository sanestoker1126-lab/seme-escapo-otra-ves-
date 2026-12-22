/* pg_quality.js — CALIDAD GRÁFICA (2026-12-22). Solo dibujo: la simulación, la red y la huella de test_sim no la ven.
   Opciones › Pantalla › "Calidad gráfica": Automática (de fábrica desde 2026-12-22b) · Alta · Media · Ahorro. Niveles y
   números en data/config.json render.quality (si faltan, los de aquí).
   - AUTOMÁTICA (clase Auto) = primero la RESPUESTA. Hasta la 9.ª entrega la de fábrica era Alta: donde la gráfica no
     alcanza, el botón tardaba hasta 3 veces más en verse (qa/runs/2026-12-22b). Ahora arranca en el escalón más barato y
     SOLO sube si el teléfono demuestra que le sobra: en la presentación de cada ronda (nadie pelea) dibuja el escalón
     siguiente a ×`margin` su resolución (1.3 = 69 % más píxeles) y se queda con él si conserva los cuadros/s que tenía. Peleando
     nunca sube; si baja de lowFps ≈2 s seguidos, afloja (más rápido que las manuales, que esperan ≈5 s).
   - NITIDEZ: el lienzo se dibuja a la densidad real de la pantalla con tope (Alta 2 · Media 1.5 · Ahorro 1). Hasta la
     8.ª entrega iba SIEMPRE a 1: en un teléfono de densidad 2.75 el navegador estiraba la imagen 2.75 veces (borrosa).
   - LUZ DE ESCENARIO (solo Alta): borde de luz en cada luchador con la dirección y el color de las lámparas MEDIDAS del
     fondo (data/stages.json lights) y el tono ambiente medido de la imagen (stages.json ambient). Ver rimFor.
   - RED DE SEGURIDAD de Alta/Media (Governor): mide el combate en ventanas de `windowMs`. Si `confirm` ventanas SEGUIDAS van a menos
     de lowFps cuadros/s (≈5 s: un especial pesado de 2-3 s no basta), PRUEBA el escalón siguiente durante `trialMs`
     (la media de esa ventana; el primer tramo tras el cambio, `warmupMs`, no cuenta): si ahí alcanza lowFps o mejoró al
     menos ×gain, se queda y sigue vigilando (si sigue lenta, otros ≈5 s y prueba el siguiente: cada escalón de más tiene
     que ganarse); si no mejoró, prueba el siguiente enseguida (un escalón que solo apaga la luz puede no servir donde lo
     caro es la resolución). Si ninguno mejoró
     (p. ej. el teléfono limita a 30 cuadros por ahorro de batería, o el cuello es el procesador), REGRESA al último
     escalón comprobado y no vuelve a probar. Nunca sube sola (la que sube es Automática, y solo en las presentaciones).
   - LO RECUERDA en el teléfono (localStorage "pg_gfx_red_v1", por nivel y densidad de pantalla) para no repetir la prueba
     en cada arranque; caduca a los `keepDays` días del último cambio. Elegir otra vez el nivel en Opciones lo olvida.
   Todo es función pura de sus entradas (se prueba en Node: tools/acabado_test.mjs). TODO: VERIFICAR en teléfono real. */
(function (global) {
  "use strict";
  // escalones de más caro a más barato: resolución máxima del lienzo y si va la luz de borde
  var STEPS = [ { res: 2, rim: true }, { res: 1.5, rim: true }, { res: 1.5, rim: false }, { res: 1, rim: false } ];
  // nivel elegido -> primer escalón y sombra de silueta (la mancha suave bajo los pies va en todos)
  var LEVELS = { auto: { start: 3, sil: true, auto: true }, alta: { start: 0, sil: true }, media: { start: 2, sil: true }, ahorro: { start: 3, sil: false } };
  // Ventanas cortas y muchas seguidas: con cuadros de 16.7/33.3 ms (sincronía vertical), una ventana de 1 s cuenta como lenta
  // si ~17 % de sus cuadros van a 35 cuadros/s; pedir 5 seguidas exige ≈3.5 s de lentitud continua antes de tocar nada.
  var GOV = { lowFps: 55, windowMs: 1000, confirm: 5, trialMs: 2500, minFrames: 20, warmupMs: 700, gain: 1.12, minMs: 4, maxMs: 250, trim: 0.05, keepDays: 7 };
  // AUTOMÁTICA. Subida: settleMs (el arranque no cuenta) + baseMs (ritmo actual, solo si no se conoce de la pelea) y por escalón
  // warmupMs + trialMs, con al menos reserveMs de presentación por delante. keep = fracción de cuadros/s que debe conservar;
  // abort = por debajo de esa fracción la prueba se corta antes de tiempo; strikes = fallos de un escalón para no volver a
  // probarlo. Peleando: confirm/fightTrialMs/fightWarmupMs mandan sobre los del governor. drops = caídas sin mejora toleradas.
  // capFps = lo que pase de ahí no cuenta: una pantalla de 120 que baja sola a 60 (nadie la toca) no es una prueba fallida.
  var AUTO = { margin: 1.3, settleMs: 250, baseMs: 400, warmupMs: 350, trialMs: 850, reserveMs: 150, keep: 0.97, abort: 0.75, abortMs: 300, capFps: 60,
               strikes: 2, drops: 2, confirm: 2, fightTrialMs: 1200, fightWarmupMs: 500 };
  var KEY = "pg_gfx_red_v1", resets = 0;
  var RIM = { px: 1.5, k: 0.34, topK: 0.07, topPx: 1.2, amb: 0.10, ref: 0.12, minK: 0.45, pow: 2, fall: 0.8 };
  // sombra de silueta: alto (fracción del luchador), opacidad, inclinación máxima (radianes) y altura de salto a la que
  // ya no se ve (px de arena; en el aire queda solo la mancha suave)
  var SIL = { h: 0.26, a: 0.34, lean: 0.75, fade: 70 };

  function own(o, k){ return o != null && Object.prototype.hasOwnProperty.call(o, k); }
  function conf(cfg){
    var q = cfg && cfg.render && cfg.render.quality;
    var steps = (q && Array.isArray(q.steps) && q.steps.length) ? q.steps : STEPS;
    var levels = (q && q.levels && typeof q.levels === "object") ? q.levels : LEVELS;
    var gov = {}, rim = {}, sil = {}, auto = {}, k;
    for (k in AUTO) auto[k] = (q && q.auto && typeof q.auto[k] === "number") ? q.auto[k] : AUTO[k];
    for (k in GOV) gov[k] = (q && q.governor && typeof q.governor[k] === "number") ? q.governor[k] : GOV[k];
    for (k in RIM) rim[k] = (q && q.rim && typeof q.rim[k] === "number") ? q.rim[k] : RIM[k];
    for (k in SIL) sil[k] = (q && q.sil && typeof q.sil[k] === "number") ? q.sil[k] : SIL[k];
    return { steps: steps, levels: levels, def: (q && q.default) || "auto", gov: gov, rim: rim, sil: sil, auto: auto };
  }
  // nivel válido (el guardado, o el de fábrica si el guardado no existe)
  function level(cfg, v){ var C = conf(cfg); return own(C.levels, v) ? v : (own(C.levels, C.def) ? C.def : own(C.levels, "auto") ? "auto" : "alta"); }
  // escalones EFECTIVOS en esta pantalla: la resolución nunca pasa de la densidad real (mínimo 1) y se quitan los
  // repetidos (en un monitor de densidad 1, "2 con luz" y "1.5 con luz" son lo mismo: probarlos no serviría de nada)
  function ladder(cfg, dpr){
    var C = conf(cfg), d = (isFinite(+dpr) && +dpr > 0) ? Math.max(1, +dpr) : 1, out = [];
    for (var i = 0; i < C.steps.length; i++){
      var s = C.steps[i], r = Math.max(1, Math.min(+s.res || 1, d)), rim = !!s.rim, last = out[out.length - 1];
      r = Math.round(r * 100) / 100;
      if (last && last.res === r && last.rim === rim) continue;
      out.push({ res: r, rim: rim, step: i });
    }
    return out;
  }
  // índice (en ladder) del primer escalón del nivel
  function startIndex(cfg, v, dpr){
    var C = conf(cfg), L = C.levels[level(cfg, v)] || {}, st = +L.start || 0, lad = ladder(cfg, dpr);
    for (var i = 0; i < lad.length; i++) if (lad[i].step >= st) return i;
    return lad.length - 1;
  }
  function isAuto(cfg, v){ var C = conf(cfg), L = C.levels[level(cfg, v)]; return !!(L && L.auto); }
  function silFor(cfg, v){ var C = conf(cfg), L = C.levels[level(cfg, v)]; return !!(L && L.sil); }

  // cuadros por segundo de una ventana: media recortada (sin el `trim` de cuadros más largos: una pausa de recolección
  // de basura no debe bajar la calidad) — devuelve 0 si no hay datos
  function fpsOf(buf, trim){
    if (!buf || !buf.length) return 0;
    var a = buf.slice().sort(function(x, y){ return x - y; }), n = Math.max(1, Math.floor(a.length * (1 - (trim || 0)))), s = 0;
    for (var i = 0; i < n; i++) s += a[i];
    return s > 0 ? 1000 / (s / n) : 0;
  }

  // RED DE SEGURIDAD: se le pasa la duración de cada cuadro de combate (ms). Devuelve -1 (nada que hacer) o el índice
  // de escalón que hay que aplicar ya. Estados: watch (mide) · trial (prueba escalones más baratos) · locked · off.
  // ok = último escalón COMPROBADO (es lo que se recuerda: si la pelea acaba a media prueba, la siguiente arranca ahí);
  // base/before = escalón comprobado desde el que se prueba y sus cuadros/s. mode "locked" al crear = ya no prueba.
  function Governor(cfg, n, idx, mode){
    this.g = conf(cfg).gov; this.n = Math.max(1, n | 0); this.idx = Math.max(0, Math.min(this.n - 1, idx | 0));
    this.mode = (this.idx >= this.n - 1) ? "off" : (mode === "locked" ? "locked" : "watch");
    this.buf = []; this.acc = 0; this.skip = this.g.warmupMs; this.slow = 0; this.before = 0; this.log = [];
    this.base = this.ok = this.idx;
  }
  Governor.prototype._go = function(a, f1){       // pasa al escalón siguiente y descarta el primer tramo (el cambio da un tirón)
    this.idx++; this.mode = "trial"; this.skip = this.g.warmupMs; this.log.push({ a: a, idx: this.idx, fps: f1 }); return this.idx;
  };
  Governor.prototype.feed = function(ms){
    if (this.mode === "off" || this.mode === "locked") return -1;
    if (!(ms >= this.g.minMs && ms <= this.g.maxMs)) return -1;      // pestaña oculta, pausa del sistema o basura
    if (this.skip > 0){ this.skip -= ms; return -1; }                 // recién aplicado: el primer tramo no cuenta
    this.buf.push(ms); this.acc += ms;
    if (this.acc < (this.mode === "trial" ? this.g.trialMs : this.g.windowMs) || this.buf.length < this.g.minFrames) return -1;
    var fps = fpsOf(this.buf, this.g.trim), f1 = Math.round(fps * 10) / 10, last = this.idx >= this.n - 1;
    this.buf.length = 0; this.acc = 0;
    if (this.mode === "watch"){
      if (fps >= this.g.lowFps || last){ this.slow = 0; return -1; }
      if (++this.slow < this.g.confirm) return -1;                    // pocas ventanas lentas (un especial) no bastan
      this.slow = 0; this.before = fps; this.base = this.idx;
      return this._go("prueba", f1);
    }
    // trial: alcanza, o ayudó sin alcanzar -> comprobado; vuelve a vigilar (si sigue lenta, la vigilancia lo notará de nuevo)
    if (fps >= this.g.lowFps || fps >= this.before * this.g.gain){
      this.ok = this.base = this.idx; this.slow = 0; this.mode = last ? "off" : "watch";
      this.log.push({ a: fps >= this.g.lowFps ? "se queda" : "ayudó", idx: this.idx, fps: f1 }); return -1;
    }
    if (!last) return this._go("prueba", f1);                         // no ayudó: el siguiente ya, contra el mismo `before`
    this.idx = this.ok = this.base; this.mode = "locked"; this.log.push({ a: "regresa", idx: this.idx, fps: f1 });
    return this.idx;
  };

  // AUTOMÁTICA: un objeto por pelea. S = memoria de la sesión { idx, ceil, fails, drops, fps } (índices de la escalera `lad`:
  // 0 = lo más nítido): idx = escalón comprobado; ceil = el más nítido que aún se puede probar; fails[i] = veces que falló i;
  // fps = mejor segundo reciente de pelea. feed(ms, calma) por cuadro: calma = ms que quedan de presentación (0 = peleando).
  // Devuelve null o { idx, k }: dibujar YA el escalón idx a k veces su resolución. dirty = hay algo nuevo que guardar.
  function Auto(cfg, lad, S){
    this.C = conf(cfg); this.cfg = cfg; this.A = this.C.auto; this.lad = lad; this.S = S; this.n = lad.length;
    this.mode = "espera"; this.base = 0; this.cand = -1; this.log = []; this.dirty = false; this.out = { idx: S.idx, k: 1 };
    this.wins = []; this.wN = 0; this.wMs = 0; this._reset(this.A.settleMs); this._watch(S.idx);
  }
  Auto.prototype._reset = function(skip){ this.buf = []; this.acc = 0; this.skip = skip || 0; };
  Auto.prototype._watch = function(idx){      // vigilancia de la pelea desde el escalón idx, con los tiempos cortos de Automática
    var g = {}, k; for (k in this.C.gov) g[k] = this.C.gov[k];
    g.confirm = this.A.confirm; g.trialMs = this.A.fightTrialMs; g.warmupMs = this.A.fightWarmupMs;
    this.gov = new Governor(this.cfg, this.n, idx, "watch"); this.gov.g = g; this.gov.skip = g.warmupMs;
  };
  Auto.prototype._out = function(idx, k){ this.out.idx = idx; this.out.k = k; return this.out; };
  Auto.prototype._try = function(calm){       // ¿hay escalón que probar y presentación suficiente? empieza la prueba
    var A = this.A, c = this.S.idx - 1;
    if (c < 0 || c < this.S.ceil || !(this.base >= this.C.gov.lowFps) || calm < A.warmupMs + A.trialMs + A.reserveMs) return false;
    this.cand = c; this.mode = "prueba"; this._reset(A.warmupMs); return true;
  };
  Auto.prototype._climb = function(ms, calm){
    var A = this.A, S = this.S;
    if (this.mode === "espera"){              // empieza una presentación
      if (S.fps > 0){ this.base = S.fps; this.mode = "lista"; } else { this.base = 0; this.mode = "base"; this._reset(A.settleMs); }
    }
    if (this.mode === "lista"){ if (this._try(calm)) return this._out(this.cand, A.margin); this.mode = "fin"; return null; }
    if (this.mode === "fin" || !(ms >= this.C.gov.minMs && ms <= this.C.gov.maxMs)) return null;
    if (this.mode === "prueba" && calm < Math.max(0, this.skip) + A.trialMs - this.acc){       // saltaron la presentación: ya no alcanza el tiempo
      this.mode = "fin"; return this._out(S.idx, 1);                       // se deja ahora (no al empezar a pelear) y sin castigo
    }
    if (this.skip > 0){ this.skip -= ms; return null; }
    this.buf.push(ms); this.acc += ms;
    if (this.mode === "base"){
      if (this.acc < A.baseMs) return null;
      this.base = fpsOf(this.buf, this.C.gov.trim); this.mode = "lista"; return null;
    }
    var fps = 0, done = this.acc >= A.trialMs;
    if (done || this.acc >= A.abortMs) fps = fpsOf(this.buf, this.C.gov.trim);
    var ref = Math.min(this.base, A.capFps);      // ritmo que hay que conservar
    if (!done && !(this.acc >= A.abortMs && fps < ref * A.abort)) return null;
    var f1 = Math.round(fps * 10) / 10, c = this.cand;
    if (done && fps >= ref * A.keep && fps >= this.C.gov.lowFps){
      S.idx = c; S.fails[c] = 0; this.dirty = true; this.log.push({ a: "sube", idx: c, fps: f1 }); this._watch(c);
      if (this._try(calm)) return this._out(this.cand, A.margin);      // queda presentación: directo al siguiente
      this.mode = "fin"; return this._out(c, 1);
    }
    S.fails[c] = (S.fails[c] || 0) + 1; if (S.fails[c] >= A.strikes) S.ceil = S.idx;
    this.dirty = true; this.log.push({ a: "no alcanza", idx: c, fps: f1 }); this.mode = "fin"; return this._out(S.idx, 1);
  };
  Auto.prototype.feed = function(ms, calm){
    var S = this.S;
    if (calm > 0) return this._climb(ms, calm);
    if (this.mode === "prueba"){ this.mode = "espera"; return this._out(S.idx, 1); }     // se acabó la presentación a media prueba: sin castigo
    this.mode = "espera";
    if (ms >= this.C.gov.minMs && ms <= this.C.gov.maxMs){             // mejor segundo de los últimos 8: referencia para la próxima subida
      this.wN++; this.wMs += ms;
      if (this.wMs >= 1000){ this.wins.push(1000 * this.wN / this.wMs); if (this.wins.length > 8) this.wins.shift(); this.wN = this.wMs = 0; S.fps = Math.max.apply(null, this.wins); }
    }
    var q = this.gov.feed(ms), L = this.gov.log;
    if (L.length){ this.log.push.apply(this.log, L); L.length = 0; }
    if (this.gov.mode === "locked"){          // ningún escalón ayudó: aquí manda la respuesta -> el más barato, y no se le castiga hasta repetirse
      S.idx = this.n - 1; S.drops = (S.drops || 0) + 1; if (S.drops >= this.A.drops) S.ceil = S.idx;
      this.dirty = true; this._watch(S.idx); return this._out(S.idx, 1);
    }
    if (this.gov.ok > S.idx){ S.idx = this.gov.ok; S.ceil = S.idx; this.dirty = true; }  // bajar SÍ sirvió: ese es el techo (caduca con lo guardado)
    return q >= 0 ? this._out(q, 1) : null;
  };

  // MEDIDOR DE RESPUESTA (Opciones › Pantalla; apagado de fábrica): números del teléfono de quien juega, para no adivinar.
  // frame() se llama con cada cuadro YA mandado a dibujar: ms = lo que duró, now = hora, free = el luchador podía pegar,
  // atk = está pegando, tapAt = hora del último toque de un botón de ataque. Golpe medido = toque con el luchador LIBRE →
  // primer cuadro de su ataque mandado a dibujar; si estaba ocupado (otro golpe, lo golpearon) no cuenta: ahí la espera es
  // del combate. NO incluye lo que tarden después la gráfica y la pantalla (el navegador no lo dice). Devuelve true si hay
  // que rehacer el texto (2 veces por segundo).
  function Meter(){ this.hits = []; this.tap = 0; this.ok = this.free = false; this.n = 0; this.ms = 0; this.fps = 0; }
  Meter.prototype.frame = function(ms, now, free, atk, tapAt){
    if (tapAt && tapAt !== this.tap){ this.tap = tapAt; this.ok = this.free; }      // libre en el último cuadro dibujado
    if (this.ok && atk){ var d = now - this.tap; this.ok = false; if (d > 0 && d < 500){ this.hits.push(d); if (this.hits.length > 9) this.hits.shift(); } }
    else if (this.ok && !free) this.ok = false;
    this.free = free; this.n++; this.ms += ms;
    if (this.ms < 500) return false;
    this.fps = 1000 * this.n / this.ms; this.n = this.ms = 0; return true;
  };
  Meter.prototype.median = function(){ if (!this.hits.length) return null; var a = this.hits.slice().sort(function(x, y){ return x - y; }); return a[a.length >> 1]; };
  Meter.prototype.text = function(res){ var h = this.median(); return Math.round(this.fps) + " cuadros/s · nitidez ×" + (+res || 1) + " · golpe " + (h == null ? "—" : Math.round(h) + " ms"); };

  // ---- lo aprendido, en el teléfono (store = localStorage o algo con getItem/setItem/removeItem) ----
  // devuelve { idx, mode } en la escalera `lad` o null si no hay, es de otro nivel/pantalla/escalera o caducó
  function recall(store, cfg, lv, dpr, lad, now){
    try {
      var raw = store && store.getItem(KEY); if (!raw || !lad || !lad.length) return null;
      var r = JSON.parse(raw), days = conf(cfg).gov.keepDays, age = now - (+r.t);
      if (!r || r.v !== 1 || r.level !== lv || r.dpr !== dpr || r.n !== lad.length) return null;
      if (!(age >= 0 && age < days * 864e5)) return null;
      for (var i = 0; i < lad.length; i++) if (lad[i].step === r.step)
        return { idx: i, mode: r.mode === "locked" ? "locked" : "watch", ceil: Math.max(0, Math.min(i, r.ceil | 0)) };
    } catch (e) {}
    return null;
  }
  function remember(store, lv, dpr, lad, idx, mode, now, ceil){       // ceil: solo Automática (índice más nítido que aún puede probar)
    try {
      if (!store || !lad || !lad[idx]) return false;
      var r = { v: 1, level: lv, dpr: dpr, n: lad.length, step: lad[idx].step, mode: mode === "locked" ? "locked" : "watch", t: now };
      if (ceil != null) r.ceil = ceil | 0;
      store.setItem(KEY, JSON.stringify(r));
      return true;
    } catch (e) { return false; }
  }
  // Opciones › Calidad gráfica (aunque sea el mismo nivel): se olvida lo aprendido y la próxima pelea vuelve a probar
  function forget(store){ resets++; try { if (store) store.removeItem(KEY); } catch (e) {} }
  function resetCount(){ return resets; }

  // texto para el panel de diagnóstico (?diag=1): estado que deja pg_game.js en PGQuality.state
  function describe(){
    var S = global.PGQuality && global.PGQuality.state; if (!S) return "calidad gráfica: sin pelea todavía";
    var L = (S.log || []).slice(-4).map(function(x){ return x.a + " " + x.idx + " (" + x.fps + ")"; }).join(" → ");
    return "calidad gráfica: " + S.level + " · dibujo ×" + S.res + " · luz " + (S.rim ? "sí" : "no") + (S.k > 1 ? " (probando)" : "") + " · red " + S.mode +
           " · escalón " + S.idx + "/" + (S.n - 1) + (S.from ? " (" + S.from + ")" : "") + (L ? " · " + L : "");
  }

  // ---- color ----
  function hex(c){ return typeof c === "number" ? (c & 0xffffff) : (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c)) ? parseInt(c.slice(1), 16) : null; }
  function rimOut(){ return { dx: 0, dy: -1, col: [1, 1, 1], k: 0, top: [1, 1, 1], topK: 0, amb: [1, 1, 1], lit: false }; }

  // LUZ DE BORDE para un luchador cuyo pecho está en (x, y) del mundo. lights = [{x, y, r, a, tint}] en coordenadas del
  // mundo (PGStage.lightInfo: las lámparas medidas del fondo). Peso de cada lámpara: w = a·r / max(r, distancia); la
  // dirección y el color son el promedio ponderado con w^pow (así no salta de golpe al pasar de una lámpara a otra).
  // ambient = tono medido de la imagen (número 0xrrggbb o "#rrggbb"; null = neutro): solo su MATIZ (canal mayor = 1),
  // para que una imagen oscura no oscurezca al luchador. Escribe en `out` (rimOut(); sin basura por cuadro):
  // dirección unitaria HACIA la luz (y positiva hacia abajo, como la pantalla), color 0..1, fuerza k, luz de arriba
  // (top, topK) y multiplicador ambiente (amb). C = conf(cfg) o el cfg mismo.
  function rimFor(C, lights, ambient, x, y, out){
    C = (C && C.rim && C.gov) ? C : conf(C); out = out || rimOut();
    var R = C.rim, sx = 0, sy = 0, cr = 0, cg = 0, cb = 0, W = 0, wmax = 0, L = lights || [];
    for (var i = 0; i < L.length; i++){
      var l = L[i], vx = l.x - x, vy = l.y - y, d = Math.max(1, Math.sqrt(vx * vx + vy * vy));
      var w = (+l.a || 0) * (+l.r || 0) / Math.max(+l.r || 1, d); if (!(w > 0)) continue;
      var p = Math.pow(w, R.pow), t = hex(l.tint); if (t == null) t = 0xffd6a0;
      sx += p * vx / d; sy += p * vy / d; W += p; if (w > wmax) wmax = w;
      cr += p * ((t >> 16) & 255) / 255; cg += p * ((t >> 8) & 255) / 255; cb += p * (t & 255) / 255;
    }
    var a = hex(ambient), hr = 1, hg = 1, hb = 1;
    if (a != null){ var ar = ((a >> 16) & 255) / 255, ag = ((a >> 8) & 255) / 255, ab = (a & 255) / 255, m = Math.max(ar, ag, ab);
      if (m > 0.02){ hr = ar / m; hg = ag / m; hb = ab / m; } }
    out.top[0] = hr + (1 - hr) * 0.55; out.top[1] = hg + (1 - hg) * 0.55; out.top[2] = hb + (1 - hb) * 0.55;   // matiz aclarado
    out.amb[0] = 1 + (hr - 1) * R.amb; out.amb[1] = 1 + (hg - 1) * R.amb; out.amb[2] = 1 + (hb - 1) * R.amb;
    out.topK = R.topK;
    var len = Math.sqrt(sx * sx + sy * sy);
    if (W > 0 && len > 1e-6){
      out.dx = sx / len; out.dy = sy / len; out.col[0] = cr / W; out.col[1] = cg / W; out.col[2] = cb / W;
      out.k = R.k * Math.max(R.minK, Math.min(1, wmax / R.ref)); out.lit = true;
    } else {   // sin lámparas medidas: solo la luz de arriba, con el matiz del ambiente
      out.dx = 0; out.dy = -1; out.col[0] = out.top[0]; out.col[1] = out.top[1]; out.col[2] = out.top[2];
      out.k = R.k * R.minK; out.lit = false;
    }
    return out;
  }

  global.PGQuality = { STEPS: STEPS, LEVELS: LEVELS, GOV: GOV, AUTO: AUTO, RIM: RIM, SIL: SIL, KEY: KEY, conf: conf, level: level, ladder: ladder,
                       startIndex: startIndex, isAuto: isAuto, silFor: silFor, fpsOf: fpsOf, Governor: Governor, Auto: Auto, Meter: Meter, recall: recall, remember: remember,
                       forget: forget, resetCount: resetCount, describe: describe, rimFor: rimFor, rimOut: rimOut, hex: hex, state: null };
})(typeof window !== "undefined" ? window : globalThis);
