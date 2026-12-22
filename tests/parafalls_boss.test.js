/* ¡Se me fue el camión! — pruebas del jefe final de Cascadas del Cielo (V63.7).
   Uso:  node tests/parafalls_boss.test.js
   Carga js/core en el orden del HTML (sin DOM) y verifica:
   · que el Gran Guardián custodia la repisa del portal, con su contrato «jefe» y una parada en la arena;
   · que el portal no se cruza con el jefe vivo (ni con los contratos apagados) y sí después de vencerlo;
   · que cada ataque tiene su aviso (embestida, bloque, olas) y que las olas no salen de la repisa;
   · que el bloque apunta a donde estaba Sofía (no a una distancia fija);
   · que la corriente regresa a Sofía por la orilla lejana al jefe y con invulnerabilidad;
   · que una pelea simulada (un bot sencillo que esquiva y contraataca) vence al jefe sin errores ni NaN. */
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
const DT = 1 / 60;
const MISSION = NS.LEVELS.MISSIONS.findIndex((m) => m.id === 'parafalls');

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }

function arena(o = {}) {
  const G = NS.Game.createGame({ save: { missions: { parafalls: 9 } }, assist: { contracts: o.contracts !== false }, difficulty: o.difficulty || 'normal' });
  // V70: Parafalls 3 tiene parada previa (P03_11) además de la de la arena; el bot de la pelea sale de la arena.
  G.newRun({ mission: MISSION, startTramo: 2, startMid: o.mid !== false, startMidId: 't2:parada-media-2', seed: o.seed || 7, difficulty: o.difficulty || 'normal' });
  G.drainEvents();
  const boss = G.world.foes.find((f) => f.isBoss && !f.secret);
  return { G, W: G.world, P: G.P, boss };
}

test('el Gran Guardián custodia la repisa del portal (contrato «jefe», parada en la arena)', () => {
  assert(MISSION >= 0, 'no existe la misión parafalls');
  const { G, W, boss } = arena();
  assert(boss && boss.kind === 'guardian_rey', 'no hay jefe guardian_rey: ' + (boss && boss.kind));
  assert(boss.bossName === 'EL GRAN GUARDIÁN DE LA CASCADA', 'nombre: ' + boss.bossName);
  assert(boss.hp === 10 && boss.maxHp === 10, 'vida: ' + boss.hp);
  assert(boss.scene === 2 && boss.plat === W.portal.plat, 'no está en la repisa del portal');
  assert(G.run.contracts[2] && G.run.contracts[2].main.type === 'jefe', 'contrato: ' + JSON.stringify(G.run.contracts[2] && G.run.contracts[2].main));
  const mps = W.midpoints.filter((m) => m.scene === 2);
  const mp = mps.find((m) => m.plat === W.portal.plat);
  assert(mp, 'la parada de la arena no existe');
  assert(mps.length >= 2 && mps.some((m) => m.y < mp.y - 200), 'V70: falta la parada previa de Parafalls 3');
  assert(Math.abs(mp.x - boss.x) > 250, 'la parada queda demasiado cerca del jefe: ' + Math.abs(mp.x - boss.x));
  // Los tramos anteriores siguen sin jefe (el jefe es solo el final).
  assert(!W.foes.some((f) => f.isBoss && f.scene < 2), 'hay jefes en los tramos 1 y 2');
});

for (const contracts of [true, false]) {
  test(`con contratos ${contracts ? 'encendidos' : 'apagados'}, el portal no se cruza con el jefe vivo y sí tras vencerlo`, () => {
    const { G, W, P, boss } = arena({ contracts });
    boss.x = boss.minX; boss.frozen = true;   // lejos del portal
    const put = () => { P.x = W.portal.x; P.y = W.portal.plat.y - P.h / 2; P.vx = P.vy = 0; P.ground = W.portal.plat; P.invuln = 9; };
    let locked = false;
    for (let i = 0; i < 90; i++) {
      put(); boss.x = boss.minX; boss.state = 'dizzy'; boss.stateT = 0;
      G.step(DT, {});
      for (const e of G.drainEvents()) if (e.type === 'message' && /CUSTODIA EL PORTAL/.test(e.text || '')) locked = true;
      assert(G.state === 'playing', 'cruzó el portal con el jefe vivo: ' + G.state);
    }
    assert(locked, 'no avisó que el jefe custodia el portal');
    const ev = [];
    while (!boss.dead) { boss.hitCD = 0; NS.Enemies.hit(boss, 'kick', ev, boss.x - 20); }
    assert(ev.some((e) => e.type === 'bossPhase'), 'no entró en fase II');
    // El evento real pasa por game.js (contrato «jefe» cumplido).
    for (const e of ev) if (e.type === 'foeKilled') G.run.contracts[2] && NS.Contracts.update(G.run.contracts[2], { type: 'kill', boss: true });
    for (let i = 0; i < 120 && G.state === 'playing'; i++) { put(); G.step(DT, {}); G.drainEvents(); }
    assert(G.state === 'won' || G.state === 'victory', 'no terminó la misión tras vencer al jefe: ' + G.state);
  });
}

test('cada ataque tiene aviso y las olas no salen de la repisa', () => {
  const { G, W, P, boss } = arena({ seed: 11 });
  const pl = boss.plat, T = NS.Enemies.TYPES.guardian_rey;
  let prev = boss.state, prevT = 0, kinds = {}, enragedAt = -1;
  for (let i = 0; i < 60 * 90; i++) {
    // Sofía quieta a distintas distancias del jefe, invulnerable (solo se observa la conducta).
    const want = [70, 220, 360][Math.floor(i / 400) % 3];
    P.x = Math.max(pl.x1 + 20, Math.min(pl.x2 - 20, boss.x + (boss.x < (pl.x1 + pl.x2) / 2 ? want : -want)));
    P.y = pl.y - P.h / 2; P.vx = P.vy = 0; P.ground = pl; P.invuln = 9;
    if (i === 60 * 30) { const ev = []; boss.hp = 6; boss.hitCD = 0; NS.Enemies.hit(boss, 'kick', ev, boss.x); enragedAt = i; }
    const before = W.shots.length;
    G.step(DT, {}); G.drainEvents();
    for (const s of W.shots.slice(before)) {
      if (s.from !== boss.id) continue;
      kinds[s.kind] = (kinds[s.kind] || 0) + 1;
      // El disparo sale al terminar su aviso (aim o slam) con el tiempo completo.
      const need = s.kind === 'bloque' ? T.throwWindup * boss.reaction : T.slamWindup * boss.reaction;
      assert((s.kind === 'bloque' && prev === 'aim') || (s.kind === 'ola' && prev === 'slam'), `${s.kind} sin aviso (estado previo ${prev})`);
      assert(prevT + DT >= need - 1e-6, `${s.kind} con aviso corto: ${prevT.toFixed(2)} < ${need.toFixed(2)}`);
    }
    if (boss.state === 'charge' && prev !== 'charge') assert(prev === 'windup' && prevT + DT >= T.windup * boss.reaction - 1e-6, 'embistió sin aviso completo');
    for (const s of W.shots) if (s.kind === 'ola') assert(s.x >= pl.x1 - 1 && s.x <= pl.x2 + 1, 'una ola salió de la repisa: ' + s.x);
    for (const k of ['x', 'y']) assert(Number.isFinite(boss[k]) && Number.isFinite(P[k]), 'NaN en ' + k);
    assert(boss.x >= pl.x1 && boss.x <= pl.x2, 'el jefe salió de su repisa');
    prev = boss.state; prevT = boss.stateT;
  }
  assert(enragedAt > 0 && boss.enraged, 'no se enojó');
  assert(kinds.bloque >= 3, 'casi no lanzó bloques: ' + JSON.stringify(kinds));
  assert(kinds.ola >= 2, 'no mandó olas en la fase II: ' + JSON.stringify(kinds));
});

test('enojado, al recibir golpes seguidos responde con olas (no solo vuelve a embestir)', () => {
  const { G, W, P, boss } = arena();
  const pl = boss.plat, ev = [];
  boss.hp = 5; boss.enraged = true; boss.slamCD = 0;
  P.x = boss.x - 60; P.y = pl.y - P.h / 2; P.ground = pl; P.invuln = 9;
  boss.hitCD = 0; NS.Enemies.hit(boss, 'kick', ev, P.x);
  assert(boss.state === 'recoil', 'no retrocedió: ' + boss.state);
  const seen = new Set();
  for (let i = 0; i < 90; i++) { P.invuln = 9; G.step(DT, {}); G.drainEvents(); seen.add(boss.state); }
  assert(seen.has('slam'), 'tras el golpe no llegó a las olas: ' + [...seen].join(','));
  assert(boss.slamCD > 0, 'no reinició la espera de las olas');
  // La siguiente vez (con la espera corriendo) vuelve a embestir: no encadena olas.
  boss.state = 'patrol'; boss.hitCD = 0; NS.Enemies.hit(boss, 'kick', ev, P.x);
  const seen2 = new Set();
  for (let i = 0; i < 40; i++) { P.invuln = 9; G.step(DT, {}); G.drainEvents(); seen2.add(boss.state); }
  assert(!seen2.has('slam') && seen2.has('windup'), 'encadenó olas: ' + [...seen2].join(','));
});

test('el bloque de agua cae cerca de donde estaba Sofía al soltarlo (cerca y lejos)', () => {
  for (const dist of [170, 300, 420]) {
    const { G, W, P, boss } = arena();
    const pl = boss.plat;
    boss.x = pl.x1 + 30; boss.dir = 1; boss.state = 'aim'; boss.stateT = 0; boss.cool = 9;
    const px = Math.min(pl.x2 - 10, boss.x + dist);
    let landed = null;
    for (let i = 0; i < 200 && landed === null; i++) {
      P.x = px; P.y = pl.y - P.h / 2; P.vx = P.vy = 0; P.ground = pl; P.invuln = 9;
      const b = W.shots.find((s) => s.kind === 'bloque');
      G.step(DT, {}); G.drainEvents();
      if (b && !W.shots.includes(b)) landed = b.x;
      if (boss.state !== 'aim' && boss.state !== 'patrol') boss.state = 'patrol';
      boss.cool = 9;
    }
    assert(landed !== null, 'el bloque no cayó (distancia ' + dist + ')');
    assert(Math.abs(landed - px) < 45, `a ${dist} u cayó a ${Math.abs(landed - px).toFixed(0)} u de Sofía`);
  }
});

test('la corriente regresa a Sofía por la orilla lejana al jefe y con invulnerabilidad', () => {
  for (const side of ['izq', 'der']) {
    const { G, W, P, boss } = arena();
    const pl = W.portal.plat;
    boss.x = side === 'izq' ? boss.minX : boss.maxX;
    // Cae de verdad desde el borde de la repisa hasta la corriente de abajo.
    P.x = pl.x1 - 60; P.y = pl.y + 30; P.vx = P.vy = 0; P.ground = null; P.invuln = 0;
    let back = false;
    for (let i = 0; i < 400 && !back; i++) {
      boss.x = side === 'izq' ? boss.minX : boss.maxX; boss.state = 'dizzy'; boss.stateT = 0;
      P.x = pl.x1 - 60; P.invuln = 0;
      G.step(DT, {}); G.drainEvents();
      back = P.ground === pl;
    }
    assert(back, 'no regresó a la repisa');
    const far = side === 'izq' ? P.x > (pl.x1 + pl.x2) / 2 : P.x < (pl.x1 + pl.x2) / 2;
    assert(far, `regresó del lado del jefe (${side}): ${P.x.toFixed(0)} con el jefe en ${boss.x.toFixed(0)}`);
    assert(P.invuln > 0.9, 'sin invulnerabilidad: ' + P.invuln);
  }
});

/** Bot sencillo: esquiva el bloque tras el aviso, salta la embestida y las olas, y patea cuando el jefe se marea. */
function botFight(difficulty, seed) {
  const { G, W, P, boss: b } = arena({ difficulty, seed });
  let dodge = null, waves = 0;
  for (let i = 0; i < 60 * 160; i++) {
    const inp = {}, dx = b.x - P.x, adx = Math.abs(dx), on = !!P.ground;
    const wave = W.shots.find((s) => s.kind === 'ola' && Math.sign(s.vx) === Math.sign(P.x - s.x) && Math.abs(s.x - P.x) < 70);
    const block = W.shots.find((s) => s.kind === 'bloque');
    if (!b.dead) {
      if (b.state === 'dizzy') { if (adx > 40) inp[dx > 0 ? 'right' : 'left'] = true; else inp.kickPressed = i % 6 === 0; }
      else if (b.state === 'charge' && adx < 120 && Math.sign(-dx) === b.dir) { inp.jumpPressed = on; inp.jumpHeld = true; inp[dx > 0 ? 'right' : 'left'] = true; }
      else if (b.state === 'windup' && adx < 90) inp[dx > 0 ? 'left' : 'right'] = true;
      else if (b.state === 'windup') { /* espera el arranque */ }
      else if (wave) { inp.jumpPressed = on; inp.jumpHeld = true; }
      else if ((b.state === 'aim' && b.stateT > 0.3) || block) {
        if (!dodge) { const away = dx > 0 ? 'left' : 'right', room = away === 'left' ? P.x - b.plat.x1 : b.plat.x2 - P.x; dodge = room > 90 ? away : (dx > 0 ? 'right' : 'left'); }
        inp[dodge] = true;
      } else if (adx < 170) inp[dx > 0 ? 'left' : 'right'] = true;
      else if (adx > 260) inp[dx > 0 ? 'right' : 'left'] = true;
    } else if (Math.abs(P.x - W.portal.x) > 8) inp[P.x < W.portal.x ? 'right' : 'left'] = true;
    if (b.state !== 'aim' && !block) dodge = null;
    const before = W.shots.length;
    G.step(DT, inp); G.drainEvents();
    waves += W.shots.slice(before).filter((s) => s.kind === 'ola').length;
    for (const k of ['x', 'y', 'vx', 'vy']) assert(Number.isFinite(P[k]), `${k} no es finito en el paso ${i}`);
    assert(Number.isFinite(b.x) && Number.isFinite(b.y), 'el jefe tiene NaN');
    if (G.state !== 'playing') break;
  }
  return { G, b, waves };
}
for (const [difficulty, seed] of [['normal', 7], ['dificil', 7], ['dificil', 11]]) {
  test(`pelea simulada (${difficulty}, semilla ${seed}): el bot vence al jefe y cruza el portal`, () => {
    const { G, b, waves } = botFight(difficulty, seed);
    // La fase II se ve en una pelea real (antes, el contraataque encadenado no dejaba salir nunca las olas).
    assert(waves >= 2, 'la pelea no mostró las olas de la fase II: ' + waves);
    assert(b.dead, `el jefe sigue vivo (${b.hp}/${b.maxHp}); estado ${G.state}`);
    assert(G.state === 'won' || G.state === 'victory', 'no cruzó el portal tras vencerlo: ' + G.state);
  });
}

let fail = 0;
for (const t of tests) {
  try { t.fn(); console.log('✓', t.name); }
  catch (e) { fail++; console.log('✗', t.name, '\n   ', e.message); }
}
console.log(`\n${tests.length - fail}/${tests.length} pruebas superadas`);
process.exit(fail ? 1 : 0);
