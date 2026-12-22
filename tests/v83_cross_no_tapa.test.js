/* V83 · Cross: nada tapa el juego ni los controles (vertical, horizontal y escritorio).
   Layout puro del render en píxeles CSS reales, cámara anclada con giro sin reinicio,
   próximo obstáculo, aviso único de zanja, pronóstico de aterrizaje, callouts ≤3 y el
   bot de cross_tricks completando las 3 pistas cerca de los pares 11/14/16.
   Uso: node tests/v83_cross_no_tapa.test.js */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'Se_Me_Fue_El_Camion.html'), 'utf8');
const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map(m => m[1]);
const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/app/motocross_render.js'), 'utf8'), ctx,
  { filename: 'js/app/motocross_render.js' });
const NS = ctx.CAMION, DT = 1 / 60;
const tests = []; const test = (n, fn) => tests.push({ n, fn });
function assert(c, m) { if (!c) throw new Error(m); }
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

function run(track = 1) {
  const S = NS.Motocross.createMotocross({ difficulty: 'normal' });
  S.newRun({ track }); S.drainEvents();
  return S;
}
const SCREENS = [[390, 844], [844, 390], [1280, 720]];

test('layout en 390×844 / 844×390 / 1280×720: vista amplia, moto y HUD sobre controles', () => {
  for (const [W, H] of SCREENS) {
    const S = run(1);   // Cañón: el título que antes desbordaba el panel
    for (let i = 0; i < 180; i++) S.step(DT, { gasHeld: true });
    S.drainEvents();
    S.setView(W, H);
    const L = NS.MotocrossRender.layout(S, W, H);
    assert(L.W === W && L.H === H, W + '×' + H + ' W/H CSS');
    assert(L.viewWorldW >= 780, W + '×' + H + ' vista ' + Math.round(L.viewWorldW) + 'u < 780');
    assert(L.bike.y < L.controlsTop - 6, W + '×' + H + ' moto en franja de controles: ' + Math.round(L.bike.y) + ' vs ' + L.controlsTop);
    assert(L.bike.x / W > 0.24 && L.bike.x / W < 0.45, W + '×' + H + ' ancla moto ' + (L.bike.x / W).toFixed(2));
    assert(L.nextAheadPx >= 120, W + '×' + H + ' margen delantero ' + Math.round(L.nextAheadPx) + 'px');
    assert(L.mission.bottom < L.controlsTop, W + '×' + H + ' desafío sobre controles');
    assert(L.hudL.bottom <= L.mission.bottom && L.hudR.right <= W, W + '×' + H + ' paneles dentro');
    assert(L.title.fontPx * L.title.text.length * 0.62 <= L.title.maxW + 1,
      W + '×' + H + ' título no cabe: ' + L.title.text);
    // Obstáculo a <550 u: visible por delante (no tras el borde).
    if (L.nextAhead && L.nextAhead.dist < 550)
      assert(L.nextPx <= L.nextAheadPx, W + '×' + H + ' próximo obstáculo fuera de pantalla');
    console.log('    ' + W + '×' + H + ' k=' + L.k.toFixed(3) + ' vista=' + Math.round(L.viewWorldW) +
      'u moto=(' + Math.round(L.bike.x) + ',' + Math.round(L.bike.y) + ') controlsTop=' + L.controlsTop +
      ' margen=' + Math.round(L.nextAheadPx) + 'px sprite=' + Math.round(L.spriteW) + 'px');
  }
  const Lp = NS.MotocrossRender.layout(run(0), 390, 844);
  assert(Lp.spriteW >= 50 && Lp.spriteW <= 75, 'sprite vertical ' + Math.round(Lp.spriteW) + 'px fuera de 50-75');
});

test('layout(cross) sin W/H y peor caso: 5 callouts + combo no tapan moto ni controles', () => {
  const S = run(1);
  for (let i = 0; i < 240; i++) S.step(DT, { gasHeld: true });
  S.drainEvents();
  const L0 = NS.MotocrossRender.layout(S);   // sin W/H: métricas por defecto en Node
  assert(L0.W > 0 && L0.H > 0 && L0.viewWorldW >= 780, 'layout sin W/H en Node');
  // Peor caso del QA: en el aire con combo y 5 avisos grandes.
  S.P.grounded = false; S.P.y = S.track.groundY(S.P.x) + 190;
  S.P.airPts = 640; S.P.airMult = 3; S.P.airTricks = ['backflip', 'superman', 'whip'];
  for (const t of ['¡ATERRIZAJE PERFECTO! +1280', 'CHECKPOINT 2', '¡IMPULSO TURBO!', 'CABALLITO +45', '¡DESAFÍO COMPLETADO! +800'])
    S.pushCallout(t, '#ffe588', true);
  assert(S.callouts.length === 3, 'callouts visibles ' + S.callouts.length + ' ≠ 3');
  for (const [W, H] of SCREENS) {
    S.setView(W, H);
    const L = NS.MotocrossRender.layout(S, W, H);
    assert(L.callouts.length <= 3, W + '×' + H + ' callouts en layout');
    for (const c of L.callouts) {
      assert(c.y < L.controlsTop - 4, W + '×' + H + ' callout sobre controles: ' + c.y + ' vs ' + L.controlsTop);
      const tapaMoto = c.x + c.w / 2 > L.bike.x - L.spriteW / 2 && c.x - c.w / 2 < L.bike.x + L.spriteW / 2 &&
        c.bottom > L.bike.y - L.spriteH && c.y - c.h / 2 < L.bike.y + 6;
      assert(!tapaMoto, W + '×' + H + ' callout tapa la moto: ' + JSON.stringify(c) + ' moto ' + JSON.stringify(L.bike));
    }
    assert(L.mission.bottom < L.controlsTop, W + '×' + H + ' desafío sobre controles (peor caso)');
    assert(!L.combo.visible && L.callouts.length === 0, W + '×' + H + ' sin pill de combo ni callouts (V107)');
  }
});

test('giro sin reinicio: setView re-ancla la cámara y no toca partida', () => {
  const S = run(0);
  S.setView(390, 844);
  for (let i = 0; i < 200; i++) S.step(DT, { gasHeld: true });
  S.drainEvents();
  const antes = { x: S.P.x, y: S.P.y, t: S.stats.t, score: S.stats.score, state: S.state };
  S.setView(844, 390);   // giro a horizontal
  assert(S.P.x === antes.x && S.P.y === antes.y && S.stats.t === antes.t &&
    S.stats.score === antes.score && S.state === antes.state, 'el giro reinició la partida');
  let L = NS.MotocrossRender.layout(S, 844, 390);
  assert(L.bike.x / 844 > 0.26 && L.bike.x / 844 < 0.44, 'moto re-anclada horizontal: ' + (L.bike.x / 844).toFixed(2));
  assert(L.bike.y < L.controlsTop - 6, 'moto sobre controles tras giro');
  S.setView(390, 844);   // vuelta a vertical
  assert(S.P.x === antes.x && S.stats.t === antes.t, 'la vuelta reinició la partida');
  L = NS.MotocrossRender.layout(S, 390, 844);
  assert(L.bike.x / 390 > 0.24 && L.bike.x / 390 < 0.44, 'moto re-anclada vertical: ' + (L.bike.x / 390).toFixed(2));
  // Mismo tamaño otra vez: no debe saltar la cámara.
  const camX = S.cam.x; S.setView(390, 844);
  assert(S.cam.x === camX, 'setView del mismo tamaño movió la cámara');
});

test('nextAhead correcto por pista (figura, zanja, checkpoint, meta)', () => {
  const esperado = [['mound', 'LOMA'], ['ramp', 'RAMPA'], ['mega', 'MEGA']];
  for (let t = 0; t < 3; t++) {
    const S = run(t);
    const n = S.nextAhead();
    assert(n && n.kind === esperado[t][0] && n.label === esperado[t][1] && n.dist > 0,
      'pista ' + t + ' salida: ' + JSON.stringify(n));
    assert(S.track.nextAhead(S.P.x).kind === n.kind, 'pista ' + t + ' track.nextAhead coincide');
  }
  const S = run(1);   // Cañón: primera zanja en 2120
  S.P.x = 1320;
  const g = S.nextAhead();
  assert(g.kind === 'gap' && g.label === 'ZANJA' && g.x === 2120 && g.dist === 800, 'zanja: ' + JSON.stringify(g));
  S.P.x = S.track.length - 300;
  const f = S.nextAhead();
  assert(f.kind === 'finish' && f.label === 'META' && f.dist === 300, 'meta: ' + JSON.stringify(f));
});

test('aviso de zanja una sola vez por zanja; se reinicia en retry', () => {
  const S = run(1);
  const gap = S.track.gaps[0];
  const coloca = () => {
    Object.assign(S.P, { x: gap.x1 - 500, y: S.track.groundY(gap.x1 - 500), vx: 300, vy: 0, grounded: true, crashT: 0 });
  };
  coloca();
  let avisos = 0;
  for (let i = 0; i < 20; i++) { S.step(DT, { gasHeld: true }); avisos += S.drainEvents().filter(e => e.type === 'gapWarn').length; }
  assert(avisos === 1, 'avisos de zanja: ' + avisos);
  assert(S.callouts.filter(c => c.text === '⚠ ZANJA').length <= 1, 'callout de zanja duplicado');
  S.retry(); S.drainEvents(); coloca();
  avisos = 0;
  for (let i = 0; i < 20; i++) { S.step(DT, { gasHeld: true }); avisos += S.drainEvents().filter(e => e.type === 'gapWarn').length; }
  assert(avisos === 1, 'tras retry debe avisar otra vez: ' + avisos);
});

test('landingForecast razonable y coherente con la simulación', () => {
  const S = run(0);
  assert(S.landingForecast() === null, 'en suelo no hay pronóstico');
  const x = 1000;
  Object.assign(S.P, { x, y: S.track.groundY(x) + 220, vx: 520, vy: 160, angle: 0, angVel: 0, grounded: false, airT: 0.3, coyoteT: 0, hopT: 0 });
  const f = S.landingForecast();
  assert(f && f.x > x && f.t > 0.3 && f.t < 2.5, 'pronóstico: ' + JSON.stringify(f));
  assert(['perfect', 'clean', 'rough', 'crash', 'gap'].includes(f.quality), 'calidad ' + f.quality);
  assert(f.points.length >= 3, 'trayectoria con puntos');
  let landX = null;
  for (let i = 0; i < 240 && landX === null; i++) {
    S.step(DT, { gasHeld: true });
    for (const e of S.drainEvents()) if (e.type === 'touchdown' && !e.hop) landX = S.P.x;
    if (S.P.grounded && landX === null) landX = S.P.x;
  }
  assert(landX !== null && Math.abs(landX - f.x) < 180,
    'aterrizaje real ' + Math.round(landX) + ' vs pronóstico ' + f.x);
});

test('callouts: máximo 3, el grande desplaza y el chico no desplaza a tres grandes', () => {
  const S = run(0); S.callouts.length = 0;
  S.pushCallout('A', '#fff', false); S.pushCallout('B', '#fff', false); S.pushCallout('C', '#fff', false);
  S.pushCallout('GRANDE', '#fff', true);
  assert(S.callouts.length === 3 && S.callouts.some(c => c.text === 'GRANDE') && !S.callouts.some(c => c.text === 'A'),
    'el grande desplaza al más viejo: ' + S.callouts.map(c => c.text).join(','));
  const S2 = run(0); S2.callouts.length = 0;
  for (const t of ['G1', 'G2', 'G3']) S2.pushCallout(t, '#fff', true);
  S2.pushCallout('chico', '#fff', false);
  assert(S2.callouts.length === 3 && !S2.callouts.some(c => c.text === 'chico'), 'chico no desplaza a grandes');
});

function bot(track) {   // mismo bot que cross_tricks (gas+nitro+trucos)
  const S = NS.Motocross.createMotocross({ difficulty: 'normal' });
  S.newRun({ track }); S.drainEvents();
  let trickCD = 0, crashes = 0;
  for (let i = 0; i < 90 * 60 && S.state === 'playing'; i++) {
    const P = S.P, inp = { gasHeld: true };
    if (P.grounded && P.nitro >= 40) inp.dashPressed = true;
    if (!P.grounded) {
      const target = Math.atan(S.track.slopeAt(P.x + 120));
      const err = wrap(target - P.angle);
      inp.leanAxis = Math.max(-1, Math.min(1, err * 2.2 - P.angVel * 0.35));
      if (P.airT > 0.2 && trickCD <= 0 && Math.abs(err) < 0.5) { inp.kickPressed = true; trickCD = 45; }
    }
    trickCD--; S.step(DT, inp);
    for (const e of S.drainEvents()) if (e.type === 'crash') crashes++;
  }
  return { t: S.stats.t, state: S.state, crashes, par: NS.Motocross.TRACKS[track].parTime };
}

test('bot completa las 3 pistas cerca de los pares 11/14/16', () => {
  for (let t = 0; t < 3; t++) {
    const r = bot(t);
    console.log('    pista ' + t + ' bot ' + r.t.toFixed(2) + 's par ' + r.par + ' choques ' + r.crashes);
    assert(r.state === 'won', 'pista ' + t + ' estado ' + r.state);
    assert(r.t < r.par && r.t > r.par - 6, 'pista ' + t + ' tiempo ' + r.t.toFixed(2) + ' vs par ' + r.par);
  }
});

let fail = 0;
for (const t of tests) { try { t.fn(); console.log('  ok  ' + t.n); } catch (e) { fail++; console.log('  FALLO  ' + t.n + ' — ' + e.message); } }
console.log('v83_cross_no_tapa: ' + (tests.length - fail) + '/' + tests.length);
process.exit(fail ? 1 : 0);
