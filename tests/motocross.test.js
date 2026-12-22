/* ¡Se me fue el camión! — pruebas de la pista de Cross (V63.2).
   Uso:  node tests/motocross.test.js
   Carga js/core en el orden del HTML (sin DOM) y verifica:
   · la suspensión: comprime al caer, regresa con un rebote leve (menos de la mitad de la compresión) y se asienta;
   · el brinquito del rebote: solo con golpes fuertes, de pocas unidades y una sola vez;
   · el tope de horquilla en caídas enormes y el reinicio de la horquilla al reaparecer tras una caída;
   · la inclinación analógica (curva) y el acelerador analógico;
   · que manejar solo con gas termina las 3 pistas casi igual que en V63.1 (sin choques nuevos). */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');

function loadCore() {
  const html = fs.readFileSync(path.join(ROOT, 'Se_Me_Fue_El_Camion.html'), 'utf8');
  const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map((m) => m[1]);
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx.CAMION;
}
const NS = loadCore();
const MX = NS.Motocross, TUNE = MX.TUNE, DT = 1 / 60;

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }

function run(track = 0, difficulty = 'normal') {
  const S = MX.createMotocross({ difficulty });
  S.newRun({ track });
  S.drainEvents();
  return S;
}
/** El tramo más plano de la pista (sin barrancos a ±240 u y con la menor pendiente posible) para soltar la moto. */
function flatX(S) {
  const T = S.track;
  let best = null;
  for (let x = 600; x < T.length - 600; x += 20) {
    let m = 0, gap = false;
    for (let d = -240; d <= 240; d += 10) { if (T.gapAt(x + d)) gap = true; m = Math.max(m, Math.abs(T.slopeAt(x + d))); }
    if (!gap && (!best || m < best[1])) best = [x, m];
  }
  if (!best || best[1] > 0.12) throw new Error('la pista no tiene un tramo casi plano');
  return best[0];
}
/** Suelta la moto derecha a 40 u del piso con una velocidad vertical dada (negativa = cayendo). */
function drop(S, vy, vx = 260) {
  const P = S.P, x = flatX(S);
  Object.assign(P, { x, y: S.track.groundY(x) + 40, vx, vy, angle: 0, angVel: 0, grounded: false, airT: 0.1, coyoteT: 0, hopT: 0, suspX: 0, suspV: 0 });
  return P;
}
/** Avanza hasta el primer toque de tierra (sin contar rebotes); devuelve el evento. */
function untilTouchdown(S, inp = {}) {
  for (let i = 0; i < 120; i++) {
    S.step(DT, inp);
    for (const e of S.drainEvents()) if (e.type === 'touchdown' && !e.hop) return e;
  }
  throw new Error('nunca tocó tierra');
}

test('la horquilla comprime, rebota leve y se asienta', () => {
  const S = run(0), P = drop(S, -700);
  const td = untilTouchdown(S);
  assert(td.impact > 600 && td.impact < 800, 'impacto inesperado ' + td.impact);
  let max = 0, min = 0, settledAt = -1;
  for (let i = 0; i < 90; i++) {
    S.step(DT, {}); S.drainEvents();
    max = Math.max(max, P.suspX); min = Math.min(min, P.suspX);
    if (settledAt < 0 && i > 20 && Math.abs(P.suspX) < 0.3 && Math.abs(P.suspV) < 3) settledAt = i;
  }
  assert(max > 7 && max < TUNE.suspTravel, 'compresión fuera de rango: ' + max.toFixed(2));
  assert(min < -0.5, 'no hubo rebote visible: ' + min.toFixed(2));
  assert(-min < max * 0.5, 'rebote demasiado fuerte: ' + min.toFixed(2) + ' contra ' + max.toFixed(2));
  assert(settledAt > 0 && settledAt < 60, 'no se asentó en 1 s (cuadro ' + settledAt + ')');
});

test('un golpe suave no rebota la moto; uno fuerte da un brinquito pequeño, una sola vez', () => {
  let S = run(0), P = drop(S, -420);
  untilTouchdown(S);
  assert(P.grounded && P.hopT === 0, 'rebotó con un golpe suave');

  S = run(0); P = drop(S, -1000);
  const td = untilTouchdown(S);
  assert(td.impact > TUNE.hopFrom, 'impacto bajo ' + td.impact);
  assert(!P.grounded && P.hopT > 0, 'no dio el brinquito');
  let h = 0, hops = 0, back = -1;
  for (let i = 0; i < 60; i++) {
    S.step(DT, {});
    for (const e of S.drainEvents()) if (e.type === 'touchdown') { if (e.hop) { hops++; if (back < 0) back = i; } else throw new Error('el rebote contó como salto'); }
    if (!P.grounded) h = Math.max(h, P.y - S.track.groundY(P.x));
  }
  assert(hops === 1, 'rebotes: ' + hops);
  assert(h > 0.5 && h < 10, 'altura del brinquito ' + h.toFixed(2));
  assert(back >= 0 && back < 20, 'tardó en volver al piso: ' + back);
  assert(P.grounded, 'quedó en el aire');
});

test('el rebote no cuenta como aterrizaje para puntos', () => {
  const S = run(0), P = drop(S, -1000);
  P.airT = 0.6;   // salto real: este sí puntúa
  untilTouchdown(S);
  const score = S.stats.score;
  for (let i = 0; i < 40; i++) { S.step(DT, {}); S.drainEvents(); }
  assert(S.stats.score === score, 'el brinquito sumó puntos: ' + score + ' → ' + S.stats.score);
});

test('una caída enorme hace tope de horquilla', () => {
  const S = run(0); drop(S, -1500);
  let bottom = false;
  for (let i = 0; i < 60; i++) { S.step(DT, {}); for (const e of S.drainEvents()) if (e.type === 'suspBottom') bottom = true; }
  assert(bottom, 'no hubo tope');
  assert(S.P.suspX <= TUNE.suspTravel, 'pasó del recorrido');
});

test('tras una caída la moto reaparece con la horquilla en reposo', () => {
  const S = run(0), P = drop(S, -900);
  P.angle = Math.PI; P.airT = 0.8;   // cae de cabeza
  let crashed = false;
  for (let i = 0; i < 200; i++) {
    // Justo antes de reaparecer, la horquilla todavía «trae» movimiento: reaparecer debe dejarla en reposo.
    if (crashed && P.crashT > 0 && P.crashT <= DT * 1.5) { P.suspX = 12; P.suspV = 80; P.hopT = 0.3; }
    S.step(DT, {});
    for (const e of S.drainEvents()) if (e.type === 'crash') crashed = true;
    if (crashed && P.crashT <= 0) break;
  }
  assert(crashed, 'no se cayó');
  assert(P.suspX === 0 && P.suspV === 0 && P.hopT === 0, `horquilla sin reiniciar: ${P.suspX} ${P.suspV} ${P.hopT}`);
});

test('la inclinación analógica sigue la curva (media palanca ≈ 33 % del giro)', () => {
  const spin = (inp) => {
    const S = run(0), P = drop(S, 0);
    P.y += 400;   // bien alto: nada lo toca durante la medición
    for (let i = 0; i < 12; i++) { S.step(DT, inp); S.drainEvents(); }
    return P.angVel;
  };
  const full = spin({ right: true }), axisFull = spin({ right: true, leanAxis: 1 }), half = spin({ right: true, leanAxis: 0.5 }), back = spin({ left: true, leanAxis: -0.5 });
  assert(Math.abs(full - axisFull) < 1e-9, 'palanca a fondo ≠ botón');
  const ratio = half / full, expect = Math.pow(0.5, TUNE.leanCurve);
  assert(Math.abs(ratio - expect) < 0.02, `proporción ${ratio.toFixed(3)} (esperada ${expect.toFixed(3)})`);
  assert(Math.abs(back + half) < 1e-9, 'la inclinación no es simétrica');
});

test('el acelerador analógico: medio gatillo acelera menos que a fondo', () => {
  const speed = (inp) => {
    const S = run(0), P = S.P;
    const x = flatX(S);
    Object.assign(P, { x, y: S.track.groundY(x), vx: 60, vy: 0, angle: 0, grounded: true });
    for (let i = 0; i < 30; i++) { S.step(DT, inp); S.drainEvents(); }
    return P.vx;
  };
  const full = speed({ gasHeld: true }), half = speed({ gasHeld: true, gasAmt: 0.5 }), none = speed({});
  assert(half < full - 20, `medio ${half.toFixed(1)} vs a fondo ${full.toFixed(1)}`);
  assert(half > none + 20, `medio ${half.toFixed(1)} vs nada ${none.toFixed(1)}`);
});

test('solo con gas: las 3 pistas terminan bajo el par V69 (nitro automático exigente: el bot no pulsa nitro)', () => {
  // V69 medido: 9,95 / 15,35 / 16,03 s (par 14/17/20); antes 9,6/12,0/13,1 con nitro automático fácil.
  const BASE = [10.0, 15.4, 16.1];
  for (let t = 0; t < 3; t++) {
    const S = run(t);
    let crashes = 0;
    for (let i = 0; i < 90 * 60 && S.state === 'playing'; i++) {
      S.step(DT, { gasHeld: true });
      for (const e of S.drainEvents()) if (e.type === 'crash') crashes++;
      const P = S.P;
      assert(Number.isFinite(P.x + P.y + P.vx + P.vy + P.suspX + P.suspV), 'NaN en la pista ' + t);
    }
    assert(S.state === 'won', `pista ${t}: estado ${S.state}`);
    assert(crashes <= 1, `pista ${t}: ${crashes} choques`);
    assert(S.stats.t <= BASE[t] * 1.04, `pista ${t}: ${S.stats.t.toFixed(2)} s (antes ${BASE[t]})`);
  }
});

test('V65 avisos: el mismo callout repetido se renueva y no apila copias', () => {
  const S = run(0);
  S.callouts.length = 0;
  S.pushCallout('¡ATERRIZAJE PERFECTO! +100', '#a9ff8e', true);
  S.callouts[0].t = 0.9;
  S.pushCallout('¡ATERRIZAJE PERFECTO! +100', '#a9ff8e', true);
  assert(S.callouts.length === 1, 'apiló copias: ' + S.callouts.length);
  assert(S.callouts[0].t === 0, 'no renovó el aviso');
  S.pushCallout('OTRO AVISO', '#ffe588', false);
  assert(S.callouts.length === 2, 'un aviso distinto debe apilarse');
});

let fail = 0;
for (const t of tests) {
  try { t.fn(); console.log('✓', t.name); }
  catch (e) { fail++; console.log('✗', t.name, '\n   ', e.message); }
}
console.log(`\n${tests.length - fail}/${tests.length} pruebas superadas`);
process.exit(fail ? 1 : 0);
