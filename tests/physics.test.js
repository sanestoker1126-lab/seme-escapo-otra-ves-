/* ¡Se me fue el camión! — pruebas de física y colisiones (V63).
   Uso:  node tests/physics.test.js
   Carga los módulos de js/core en el mismo orden que el HTML (sin DOM) y verifica:
   · que el salto, la carrera y el dash conservan exactamente sus alcances (el diseño de niveles depende de ellos);
   · las mejoras V63: corrección de esquina, subida a bordes con dash, bordillos, palanca analógica y nado;
   · que ninguna caída a velocidad terminal atraviesa un sólido delgado;
   · que todas las misiones se construyen y se simulan 20 s con entrada pseudoaleatoria sin errores ni NaN. */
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
const PHY = NS.Physics, C = NS.CONFIG, DT = C.sim.fixedDt;

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
function near(a, b, eps, msg) { if (!(Math.abs(a - b) <= eps)) throw new Error(`${msg}: esperado ${b} ±${eps}, recibido ${a}`); }

/** Mundo mínimo: un piso de un sentido en y = 0 y los sólidos que se pidan. */
function world(opts = {}) {
  const floor = { x1: -2000, x2: 2000, y: 0, prevY: 0, kind: 'floor', drop: false };
  const W = { solids: opts.solids || [], platforms: opts.noFloor ? [] : [floor], hazards: [], waters: opts.waters || [], zips: [], ropes: [] };
  if (opts.theme) { W.scenes = [{ theme: opts.theme }]; W.sceneAt = () => 0; }
  if (opts.solidFloor) { W.platforms = []; W.solids.push({ x1: -2000, x2: 2000, y1: 0, y2: 60, kind: 'block' }); }
  return W;
}
function player(W, x = 0, foot = 0) {
  const P = PHY.createPlayer(x, foot);
  P.ground = W.platforms[0] || W.solids.find((s) => s.y1 === foot && s.x1 <= x && s.x2 >= x) || null;
  return P;
}
function run(P, W, frames, inpFn) {
  const evs = [];
  for (let i = 0; i < frames; i++) { const e = PHY.stepPlayer(P, W, inpFn(i), DT, []); evs.push(...e); }
  return evs;
}
function jumpHeight(W) {
  const P = player(W);
  let top = 0;
  run(P, W, 90, (i) => { top = Math.min(top, P.y + P.h / 2); return { jumpPressed: i === 0, jumpHeld: true }; });
  return -Math.min(top, P.y + P.h / 2);
}

/* ---------- Alcances que el diseño de niveles da por hechos ---------- */
const BASE_JUMP = 126.794;   // medido en V62.3 antes de los cambios V63
const BASE_RUN = 406.28;     // tope real en suelo de V62.3 (el freno blando de la carrera se asienta sobre `move`)
const BASE_AIR = 365.0;      // tope en el aire de V62.3
test('el salto completo conserva su altura (sin tema)', () => near(jumpHeight(world()), BASE_JUMP, 0.01, 'altura de salto'));
for (const th of Object.keys(C.feel)) {
  test(`el salto conserva su altura con la sensación «${th}»`, () => near(jumpHeight(world({ theme: th })), BASE_JUMP, 0.01, 'altura de salto ' + th));
  test(`la velocidad máxima (suelo y aire) no cambia con «${th}»`, () => {
    for (const air of [false, true]) {
      const W = world({ theme: th, noFloor: air }), P = player(W, 0, air ? -5000 : 0);
      if (air) P.ground = null;
      run(P, W, 120, () => ({ right: true }));
      near(P.vx, air ? BASE_AIR : BASE_RUN, 0.05, (air ? 'aire ' : 'suelo ') + th);
    }
  });
}
test('cascadas_02 usa la sensación «cascadas»', () => {
  const W = world({ theme: 'cascadas_02' });
  assert(PHY.feelOf(W, player(W)) === C.feel.cascadas, 'no tomó la clave base');
});
test('el dash conserva su recorrido', () => {
  const W = world(), P = player(W);
  let endX = null;
  for (let i = 0; i < 30 && endX === null; i++) if (PHY.stepPlayer(P, W, { dashPressed: i === 0 }, DT, []).some((e) => e.type === 'dashEnd')) endX = P.x;
  assert(endX > 105 && endX < 135, 'recorrido del dash fuera de rango: ' + endX);
});
test('Sofía se queda parada sobre el piso (el banco de pruebas es válido)', () => {
  const W = world(), P = player(W);
  run(P, W, 60, () => ({}));
  near(P.y + P.h / 2, 0, 0.01, 'pies en el piso');
  assert(P.ground === W.platforms[0], 'no está apoyada');
});

/* ---------- Corrección de esquina ---------- */
function ceilingJump(offset) {
  // Techo de 40 u de grosor a 90 u sobre el piso; su borde izquierdo queda `offset` u dentro de la cabeza de Sofía.
  const hw = C.player.w / 2, ceil = { x1: hw - offset, x2: 400, y1: -152, y2: -112, kind: 'block' };
  const W = world({ solids: [ceil] }), P = player(W);
  let top = 0;
  const evs = run(P, W, 60, (i) => { top = Math.min(top, P.y + P.h / 2); return { jumpPressed: i === 0, jumpHeld: true }; });
  return { P, top: -top, evs };
}
test('rozar el canto del techo con la cabeza ya no corta el salto', () => {
  const r = ceilingJump(6);
  assert(r.evs.some((e) => e.type === 'cornerNudge'), 'no hubo corrección de esquina');
  assert(!r.evs.some((e) => e.type === 'bonk'), 'chocó con el techo');
  near(r.top, BASE_JUMP, 0.5, 'altura tras la corrección');
});
test('un techo de lleno sigue frenando el salto', () => {
  const r = ceilingJump(14);
  assert(r.evs.some((e) => e.type === 'bonk'), 'debía chocar');
  assert(!r.evs.some((e) => e.type === 'cornerNudge'), 'no debía corregir');
});

/* ---------- Bordes con dash y bordillos ---------- */
function ledge(h, opts = {}) {
  const s = { x1: 60, x2: 600, y1: -h, y2: 40, kind: opts.kind || 'block' };
  const W = world({ solids: [s] }), P = player(W);
  const evs = run(P, W, opts.frames || 40, (i) => (opts.dash ? { right: true, dashPressed: i === 2 } : { right: true }));
  return { P, evs, s };
}
test('el dash sube a una cornisa de 14 u', () => {
  const r = ledge(14, { dash: true });
  assert(r.evs.some((e) => e.type === 'ledgePop' && e.dash), 'no subió');
  assert(r.P.x > 100, 'se quedó contra el borde: x=' + r.P.x.toFixed(1));
  near(r.P.y + r.P.h / 2, -14, 1, 'pies sobre la cornisa');
});
test('el dash sigue chocando con una pared de 30 u', () => {
  const r = ledge(30, { dash: true });
  assert(!r.evs.some((e) => e.type === 'ledgePop'), 'no debía subir');
  assert(r.P.x <= 60 - C.player.w / 2 + 0.01, 'atravesó la pared');
});
test('caminando se sube un bordillo de 8 u', () => {
  const r = ledge(8);
  assert(r.evs.some((e) => e.type === 'ledgePop'), 'no subió el bordillo');
  near(r.P.y + r.P.h / 2, -8, 1, 'pies sobre el bordillo');
});
test('caminando NO se sube un escalón de 14 u (hay que saltar)', () => {
  const r = ledge(14);
  assert(!r.evs.some((e) => e.type === 'ledgePop'), 'subió sin saltar');
});
test('las orillas de las pozas nunca se suben solas', () => {
  const r = ledge(6, { kind: 'bank' });
  assert(!r.evs.some((e) => e.type === 'ledgePop'), 'subió una orilla');
});
test('no sube a un borde si arriba no cabe', () => {
  const W = world({ solids: [{ x1: 60, x2: 600, y1: -8, y2: 40, kind: 'block' }, { x1: 40, x2: 600, y1: -80, y2: -60, kind: 'block' }] });
  const P = player(W);
  const evs = run(P, W, 40, () => ({ right: true }));
  assert(!evs.some((e) => e.type === 'ledgePop'), 'subió a un hueco donde no cabe');
});

/* ---------- Sin túnel ---------- */
test('una caída a velocidad terminal no atraviesa un sólido de 14 u', () => {
  const W = world({ noFloor: true, solids: [{ x1: -200, x2: 200, y1: 0, y2: 14, kind: 'block' }] });
  for (let off = 0; off < 17; off += 0.7) {
    const P = PHY.createPlayer(0, -400 - off); P.vy = C.phys.fallMax;
    run(P, W, 60, () => ({}));
    near(P.y + P.h / 2, 0, 0.01, 'pies sobre el sólido (desfase ' + off.toFixed(1) + ')');
  }
});

/* ---------- Palanca analógica ---------- */
test('inclinar poco la palanca camina más lento', () => {
  const W = world(), P = player(W);
  run(P, W, 120, () => ({ right: true, moveMag: 0.5 }));
  near(P.vx, C.phys.move * 0.5, 1, 'velocidad con la palanca a la mitad');
  const Q = player(W);
  run(Q, W, 120, () => ({ right: true, moveMag: 0.05 }));
  near(Q.vx, C.phys.move * C.analog.walkMin, 1, 'velocidad mínima');
});

/* ---------- Nado ---------- */
function pool() { return world({ noFloor: true, solids: [{ x1: -600, x2: 600, y1: 400, y2: 460, kind: 'block' }], waters: [{ x1: -500, x2: 500, y: 100, y2: 400, deep: true }] }); }
test('al flotar quieta, Sofía se estabiliza en la superficie y se mece', () => {
  const W = pool(), P = PHY.createPlayer(0, 100 + 62);
  let lo = Infinity, hi = -Infinity;
  run(P, W, 600, (i) => { if (i > 300) { lo = Math.min(lo, P.y); hi = Math.max(hi, P.y); } return {}; });
  const fy = PHY.floatYOf(W.waters[0], P);
  assert(Math.abs((lo + hi) / 2 - fy) < 2, 'no flota en la superficie: ' + ((lo + hi) / 2).toFixed(1) + ' vs ' + fy.toFixed(1));
  assert(hi - lo > 1.5 && hi - lo < 8, 'oleaje fuera de rango: ' + (hi - lo).toFixed(2));
});
test('un clavado desde lo alto llega más hondo que uno corto, sin tocar el fondo', () => {
  const depth = (h) => {
    const W = pool(), P = PHY.createPlayer(0, 100 - h);
    let maxY = 0; run(P, W, 240, () => { maxY = Math.max(maxY, P.y); return {}; });
    return maxY;
  };
  const shallow = depth(40), high = depth(400);
  assert(high > shallow + 10, 'el clavado alto no llegó más hondo');
  assert(high + 31 < 400, 'tocó el fondo');
});
test('la brazada empuja hacia donde apunta el joystick', () => {
  const W = pool(), P = PHY.createPlayer(0, 300); P.water = W.waters[0]; P.waterT = 1;
  PHY.stepPlayer(P, W, { jumpPressed: true, right: true }, DT, []);
  assert(P.vx > C.water.swimAccel * DT + 50, 'la brazada no dio impulso lateral: vx=' + P.vx.toFixed(1));
});
test('salto de delfín: brazada con SALTAR sostenido saca a Sofía del agua', () => {
  const W = pool(), P = PHY.createPlayer(0, 240); P.water = W.waters[0]; P.waterT = 1;
  let out = false;
  const evs = run(P, W, 90, (i) => { if (P.y + P.h / 2 < 100) out = true; return { jumpPressed: i % 16 === 0, jumpHeld: true }; });
  assert(evs.some((e) => e.type === 'waterJump' && e.breach), 'no hubo salto de delfín');
  assert(out, 'no salió del agua');
});
test('sin SALTAR sostenido, subir nadando no saca a Sofía del agua', () => {
  const W = pool(), P = PHY.createPlayer(0, 240); P.water = W.waters[0]; P.waterT = 1;
  const evs = run(P, W, 120, () => ({ upHeld: true }));
  assert(!evs.some((e) => e.type === 'waterJump'), 'salió sola');
});

/* ---------- Todas las misiones: construcción y simulación ---------- */
const missions = NS.LEVELS.MISSIONS.map((m, i) => ({ id: m.id, mission: i }))
  .concat(Object.keys(NS.LEVELS.SPECIAL_MISSIONS).filter((k) => !NS.LEVELS.SPECIAL_MISSIONS[k].survive).map((k) => ({ id: k, mission: k })));
for (const m of missions) {
  test(`misión «${m.id}»: 20 s de juego simulado sin errores ni NaN`, () => {
    const G = NS.Game.createGame({ save: { missions: { escuela: 9, guadalajara: 9, submarino: 9, espacial: 9, parafalls: 9 } } });
    G.newRun({ mission: m.mission, seed: 7 });
    const rng = NS.util.makeRng(1234);
    let held = {};
    for (let i = 0; i < 1200; i++) {
      if (i % 20 === 0) held = { left: rng() < 0.3, right: rng() < 0.55, jumpHeld: rng() < 0.4, upHeld: rng() < 0.2, downHeld: rng() < 0.15, moveMag: rng() < 0.2 ? 0.5 : undefined };
      if (held.left && held.right) held.left = false;
      G.step(DT, Object.assign({}, held, { jumpPressed: i % 17 === 0, dashPressed: i % 53 === 0, kickPressed: i % 41 === 0, downPressed: false, catsPressed: false }));
      G.drainEvents();
      if (G.state === 'gameover' || G.state === 'won') break;
      for (const k of ['x', 'y', 'vx', 'vy']) assert(Number.isFinite(G.P[k]), `${k} no es finito en el paso ${i}`);
    }
  });
}

/* ---------- V63.4 · Saltar al aparecer no reprueba el tramo de arriba ---------- */
test('con contratos obligatorios, saltar al empezar cualquier tramo no termina la partida', () => {
  const bad = [];
  for (const m of NS.LEVELS.MISSIONS.map((mm, i) => ({ id: mm.id, mission: i, n: mm.levels.length }))) {
    for (let t = 1; t < m.n; t++) {
      const G = NS.Game.createGame({ save: { missions: { escuela: 30, guadalajara: 30, submarino: 30, espacial: 30, parafalls: 30 } }, assist: { contracts: true } });
      G.newRun({ mission: m.mission, startTramo: t, seed: 7 });
      for (let i = 0; i < 150 && G.state === 'playing'; i++) {
        G.step(DT, { right: i % 40 < 30, jumpPressed: i % 45 === 0, jumpHeld: i % 45 < 12 });
        G.drainEvents();
      }
      // (Regresar al tramo de arriba subiendo de verdad —escaleras, nadando— está permitido; reprobarlo, no.)
      if (G.state === 'gameover') bad.push(`${m.id}#${t}:${G.state}/tramo ${G.tramo}`);
    }
  }
  assert(!bad.length, 'fallaron: ' + bad.join(' '));
});

/* ---------- V63.1 · Pasos y encuadre de jefes (game.js) ---------- */
test('corriendo en el suelo suenan pasos con material, a ritmo de zancada', () => {
  const G = NS.Game.createGame({});
  G.newRun({ mission: 0, seed: 7 });
  let steps = [], t = 0;
  for (let i = 0; i < 240; i++) {
    G.step(DT, { right: i < 120, left: i >= 120 });
    for (const e of G.drainEvents()) if (e.type === 'sfx' && /^step:/.test(e.name)) steps.push(e.name);
  }
  assert(steps.length >= 4, 'muy pocos pasos: ' + steps.length);
  assert(steps.length <= 4 * 16, 'demasiados pasos: ' + steps.length);
  assert(steps.every((n) => /^step:(concrete|stone|tile|wood|metal|sand|cloth)$/.test(n)), 'material desconocido: ' + steps.join(','));
});
test('quieta o en el aire no suenan pasos', () => {
  const G = NS.Game.createGame({});
  G.newRun({ mission: 0, seed: 7 });
  let n = 0;
  for (let i = 0; i < 120; i++) { G.step(DT, {}); for (const e of G.drainEvents()) if (e.type === 'sfx' && /^step:/.test(e.name)) n++; }
  assert(n === 0, 'sonaron pasos estando quieta: ' + n);
});
test('con un jefe cerca la cámara se corre hacia él (acotado) y vuelve al alejarse', () => {
  const G = NS.Game.createGame({});
  G.newRun({ mission: 0, seed: 7 });
  const P = G.P, boss = G.world.foes.find((f) => f.isBoss);
  assert(boss, 'la misión no tiene jefe');
  const real = { x: boss.x, y: boss.y, region: boss.region };
  boss.x = P.x + G.view.w * 0.6; boss.y = P.y; boss.region = G.region; boss.frozenForTest = true;
  for (let i = 0; i < 180; i++) { boss.x = P.x + G.view.w * 0.6; boss.y = P.y; G.step(DT, {}); G.drainEvents(); }
  assert(G.camBias > G.view.w * 0.1, 'no encuadró al jefe: ' + G.camBias);
  assert(G.camBias <= G.view.w * 0.18 + 0.01, 'se corrió demasiado: ' + G.camBias);
  boss.dead = true;
  for (let i = 0; i < 240; i++) { G.step(DT, {}); G.drainEvents(); }
  assert(Math.abs(G.camBias) < 2, 'no volvió: ' + G.camBias);
  Object.assign(boss, real);
});

/* ---------- V65 · Control premium: coyote, buffer, salto variable, impacto y derrape ---------- */
test('V65 coyote: saltar justo después de salir del borde todavía salta', () => {
  const W = world(); W.platforms[0].x2 = 60;
  const P = player(W, 0, 0);
  let jumped = false;
  for (let i = 0; i < 90 && !jumped; i++) {
    const offEdge = !P.ground && P.coyote > 0.03;
    const evs = PHY.stepPlayer(P, W, { right: true, jumpPressed: offEdge, jumpHeld: offEdge }, DT, []);
    if (evs.some((e) => e.type === 'jump')) jumped = true;
  }
  assert(jumped, 'el coyote time no permitió saltar tras el borde');
});
test('V65 buffer: pulsar SALTAR antes de tocar suelo salta al aterrizar', () => {
  const W = world(), P = player(W, 0, -160);
  P.ground = null; P.vy = 500;
  let jumped = false, pressed = false;
  for (let i = 0; i < 60 && !jumped; i++) {
    const near = !pressed && P.y + P.h / 2 > -46;
    if (near) pressed = true;
    const evs = PHY.stepPlayer(P, W, { jumpPressed: near, jumpHeld: pressed }, DT, []);
    if (evs.some((e) => e.type === 'jump')) jumped = true;
  }
  assert(pressed && jumped, 'el buffer no guardó el salto hasta aterrizar');
});
test('V65 salto variable: soltar SALTAR pronto salta mucho menos que sostenerlo', () => {
  const full = jumpHeight(world());
  const W = world(), P = player(W);
  let top = 0;
  run(P, W, 90, (i) => { top = Math.min(top, P.y + P.h / 2); return { jumpPressed: i === 0, jumpHeld: i < 3 }; });
  const short = -Math.min(top, P.y + P.h / 2);
  assert(short > 25 && short < full * 0.72, `salto corto ${short.toFixed(1)} vs completo ${full.toFixed(1)}`);
});
test('V65 aterrizaje: el evento land trae la velocidad real de impacto', () => {
  const W = world(), P = player(W, 0, -420);
  P.ground = null;
  let land = null;
  for (let i = 0; i < 120 && !land; i++) {
    const evs = PHY.stepPlayer(P, W, {}, DT, []);
    land = evs.find((e) => e.type === 'land') || null;
  }
  assert(land && land.impact > 650, 'impacto no registrado: ' + (land && land.impact));
  assert(P.landImpact === land.impact, 'landImpact no quedó en el jugador');
});
test('V65 derrape: girar a toda velocidad en suelo emite skid una sola vez por enfriamiento', () => {
  const W = world(), P = player(W, 0, 0);
  run(P, W, 70, () => ({ right: true }));
  assert(P.vx > 300, 'no alcanzó velocidad: ' + P.vx);
  let skids = 0;
  for (let i = 0; i < 20; i++) skids += PHY.stepPlayer(P, W, { left: true }, DT, []).filter((e) => e.type === 'skid').length;
  assert(skids === 1, 'skids emitidos: ' + skids);
});

let fail = 0;
for (const t of tests) {
  try { t.fn(); console.log('✓', t.name); }
  catch (e) { fail++; console.log('✗', t.name, '\n   ', e.message); }
}
console.log(`\n${tests.length - fail}/${tests.length} pruebas superadas`);
process.exit(fail ? 1 : 0);
