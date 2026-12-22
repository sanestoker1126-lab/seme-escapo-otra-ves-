/* pg_store.js — opciones persistentes (localStorage) con defaults y try/catch.
   No es estado de simulación; son preferencias del jugador. */
(function (global) {
  "use strict";
  var KEY = "pg_combate_opts_v1";
  var DEF = {
    difficulty: 2,       // 1 fácil, 2 normal, 3 difícil
    roundsToWin: 2,      // best-of-(2*n-1)
    roundTime: 99,
    volume: 0.8,
    musicVolume: 0.5,
    muted: false,
    stage: 0,
    lastP1: null,
    lastP2: null,
    lastMode: null,
    fxQuality: "full",   // "full" | "simple" (sin sprites de FX: equipos modestos)
    vibrate: true,       // vibración al recibir golpes (solo si navigator.vibrate existe)
    touchPad: "auto",    // "auto" | "on" | "off"
    touchDeadZone: 0.30, // 0.20 pequeña | 0.30 normal | 0.40 amplia
    touchLayout: "classic", // "classic" | "arcade"
    touchScale: 1,       // tamaño de los controles táctiles (0.7–1.4)
    touchOpacity: 0.85,  // opacidad de los controles táctiles (0.3–1)
    touchStick: "float", // "float" (aparece donde apoyas el pulgar) | "fixed"
    touchLefty: false,   // zurdo: botones a la izquierda, joystick a la derecha
    touchArena: "clear", // "clear" (la arena entre los controles) | "immersive" (pantalla completa, controles encima)
    showBoxes: false,    // modo debug de cajas al iniciar un combate
    shake: null,         // "full" | "soft" | "off"; null = según el sistema ("reducir movimiento" -> suave)
    blood: "full",       // sangre en los golpes: "full" | "low" | "off" (solo dibujo)
    gameSpeed: "80",     // velocidad del combate: "100" | "90" | "80" (% del ritmo original; solo cuántos pasos por segundo)
    hitResponse: "fast", // respuesta de TUS golpes: "fast" (salen al apretar) | "slow" (con la preparación larga de antes); la CPU siempre prepara
    glow: "low",         // resplandores (auras, halos, destellos de impacto): "full" | "low" | "min" (solo dibujo)
    gfx: "auto",         // calidad gráfica: "auto" (lo más nítido que el teléfono aguante) | "alta" | "media" | "ahorro" (solo dibujo)
    gfxV: 2,             // versión de la opción anterior (ver migrate)
    meter: false,        // medidor de respuesta en pantalla (cuadros/s, nitidez y ms del botón al dibujo)
    keysP1: null,        // reasignación de teclas {accion:[tecla]} (null = por defecto)
    keysP2: null,
    unlocked: []         // personajes ocultos desbloqueados (ids del roster); "Restablecer opciones" NO los borra
  };
  // Si el navegador bloquea el almacenamiento (modo privado, política), las opciones siguen en memoria
  // durante la sesión y el motivo queda en PGStore.persistError (la pantalla de opciones lo muestra).
  var persistError = null;
  // 2026-12-22b: la calidad de fábrica pasó de "alta" a "auto" (Alta podía atrasar los golpes). Aquí se guardan TODAS las
  // opciones juntas, así que en una "alta" vieja no se distingue si era la de fábrica o elegida a mano: pasa a "auto" UNA vez;
  // "media" y "ahorro" solo pudieron elegirse a mano y se respetan.
  function migrate(saved){
    var o = Object.assign({}, DEF, saved);
    if (!(saved && saved.gfxV >= 2)){ if (o.gfx === "alta") o.gfx = "auto"; o.gfxV = 2; }
    return o;
  }
  function read(){
    try { var s = localStorage.getItem(KEY); if (!s) return Object.assign({}, DEF);
      return migrate(JSON.parse(s)); }
    catch(e){ persistError = "No se pudieron leer las opciones guardadas (" + e.message + "); se usan las de fábrica."; return Object.assign({}, DEF); }
  }
  function write(o){
    try { localStorage.setItem(KEY, JSON.stringify(o)); persistError = null; }
    catch(e){ persistError = "Este navegador no permite guardar opciones (" + e.message + "); valen solo en esta sesión."; }
  }
  var cache = read();
  global.PGStore = {
    all: function(){ return cache; },
    get: function(k){ return cache[k]; },
    set: function(k, v){ cache[k] = v; write(cache); return v; },
    merge: function(obj){ Object.assign(cache, obj); write(cache); return cache; },
    // restablecer opciones = preferencias de fábrica; lo desbloqueado jugando se conserva
    reset: function(){ var keep = (cache.unlocked || []).slice(); cache = Object.assign({}, DEF, { unlocked: keep }); write(cache); return cache; },
    isUnlocked: function(id){ return (cache.unlocked || []).indexOf(id) >= 0; },
    unlock: function(id){ var u = (cache.unlocked || []).slice(); if (u.indexOf(id) < 0) u.push(id); cache.unlocked = u; write(cache); return u; },
    DEFAULTS: DEF,
    get persistError(){ return persistError; }
  };
})(window);
