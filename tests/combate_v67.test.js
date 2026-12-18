/* ¡Se me fue el camión! — pruebas del combate que llegó con la V67 (unificado en V68).
   Uso:  node tests/combate_v67.test.js
   Carga los módulos de js/core en el mismo orden que el HTML (sin DOM) y verifica:
   · que la patada y el dash desvían los proyectiles «sólidos» (tinta, piedras, libros…) y que el desvío daña al enemigo;
   · que las ondas y chorros (tide, grito, ola, chorro) no se desvían y siguen lastimando;
   · que golpear a un enemigo mareado cuenta como contraataque;
   · que una patada que el jefe bloquea ya no golpea a otro enemigo en el mismo cuadro (como antes de la V67). */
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
const E = NS.Enemies, PHY = NS.Physics, DT = NS.CONFIG.sim.fixedDt;

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }

const PLAT = { x1: -600, x2: 600, y: 0, prevY: 0, kind: 'floor', drop: false };
/** Escena mínima: Sofía en x = 0 (pies en y = 0) mirando a la derecha y un piso para los caminantes. */
function scene(foes = [], shots = []) {
  const W = { foes, shots, solids: [], platforms: [PLAT], hazards: [], waters: [] };
  const P = PHY.createPlayer(0, 0);
  P.ground = PLAT; P.face = 1;
  const hurts = [];
  const ctx = {
    region: 'main', busy: false, jumpHeld: false,
    active: () => true, onScreen: () => true,
    hurt: (x, y, kind) => { hurts.push(kind); return true; },
    hurtbox: () => ({ x1: P.x - P.w / 2, x2: P.x + P.w / 2, y1: P.y - P.h / 2, y2: P.y + P.h / 2 })
  };
  return { W, P, ctx, hurts, step: () => E.update(W, P, DT, ctx, []) };
}
const walker = (kind, x, o = {}) => E.create(kind, Object.assign({ x, y: 0, plat: PLAT, rng: () => 0.5 }, o));
const shot = (kind, x, y, vx) => ({ kind, x, y, vx, vy: 0, g: 0, r: 9, life: 2.4, from: 'prueba' });
const types = (ev) => ev.map((e) => e.type + (e.how ? ':' + e.how : ''));

/* ---------- Desvío de proyectiles ---------- */
test('la patada desvía la tinta hacia donde mira Sofía y no lastima', () => {
  const S = scene();
  const s = shot('ink', S.P.x + 40, S.P.y, -300);
  S.W.shots.push(s);
  S.P.kickT = 0.2;
  const ev = S.step();
  assert(s.reflected === true, 'la tinta debería quedar desviada; eventos: ' + types(ev));
  assert(s.vx >= 360, 'el proyectil desviado debería ir a la derecha a ≥ 360 u/s; vx = ' + s.vx);
  assert(ev.some((e) => e.type === 'shotDeflected' && e.how === 'kick'), 'falta el evento shotDeflected (kick): ' + types(ev));
  assert(S.hurts.length === 0, 'el desvío no debería lastimar a Sofía');
});

test('el dash desvía una piedra que la alcanza', () => {
  const S = scene();
  const s = shot('stone', S.P.x + 4, S.P.y, -260);
  S.W.shots.push(s);
  S.P.dashT = 0.15;
  const ev = S.step();
  assert(s.reflected === true && s.vx > 0, 'la piedra debería salir desviada hacia la derecha; eventos: ' + types(ev));
  assert(ev.some((e) => e.type === 'shotDeflected' && e.how === 'dash'), 'falta el evento shotDeflected (dash): ' + types(ev));
  assert(S.hurts.length === 0, 'el desvío con dash no debería lastimar');
});

for (const kind of ['tide', 'grito', 'ola', 'chorro']) {
  test(`«${kind}» no se desvía con la patada y sigue lastimando`, () => {
    const S = scene();
    const s = shot(kind, S.P.x + 4, S.P.y, -200);
    S.W.shots.push(s);
    S.P.kickT = 0.2;
    const ev = S.step();
    assert(!s.reflected, kind + ' no debería desviarse');
    assert(S.hurts.includes(kind), kind + ' debería lastimar a Sofía; eventos: ' + types(ev));
  });
}

test('un proyectil desviado daña al enemigo que alcanza', () => {
  const foe = E.create('pigeon', { x: 300, y: -40, lane: { x1: 200, x2: 400 }, rng: () => 0.5 });
  const S = scene([foe]);
  const s = shot('ink', foe.x - 14, foe.y, 420);
  s.reflected = true; s.from = 'player';
  S.W.shots.push(s);
  const ev = S.step();
  assert(foe.dead || foe.hp < foe.maxHp, 'la paloma debería recibir el golpe; eventos: ' + types(ev));
  assert(ev.some((e) => (e.type === 'foeKilled' || e.type === 'foeHit') && e.how === 'deflect'), 'falta foeHit/foeKilled con how = deflect: ' + types(ev));
  assert(S.W.shots.length === 0, 'el proyectil desviado se gasta al pegar');
});

/* ---------- Contraataque ---------- */
test('golpear a un enemigo mareado cuenta como contraataque; sin mareo, no', () => {
  const a = walker('robot', 200), b = walker('robot', 260);
  a.state = 'dizzy';
  const ev = [];
  E.hit(a, 'kick', ev, 0); E.hit(b, 'kick', ev, 0);
  const ea = ev.find((e) => e.foe === a), eb = ev.find((e) => e.foe === b);
  assert(ea && ea.counter === true, 'el golpe al robot mareado debería marcar counter: true');
  assert(eb && eb.counter === false, 'el golpe al robot sin mareo debería marcar counter: false');
});

/* ---------- Patada bloqueada ---------- */
function blockScene(o = {}) {
  const boss = walker('maestro', 40, { isBoss: true, bossName: 'PRUEBA', hp: 6 });
  boss.state = o.bossState || 'windup'; boss.stateT = 0; boss.dir = -1;   // de frente a Sofía, que está a su izquierda
  if (o.blockCD) boss.blockCD = o.blockCD;
  const rat = walker('rat', 30);
  const S = scene([boss, rat]);
  S.P.kickT = 0.2;
  return { S, boss, rat, ev: S.step() };
}
test('una patada que el jefe bloquea no golpea a otro enemigo en el mismo cuadro', () => {
  const { S, rat, ev } = blockScene();
  assert(ev.some((e) => e.type === 'bossBlock'), 'el jefe debería bloquear de frente: ' + types(ev));
  assert(S.P.kickT === 0, 'el bloqueo corta la patada');
  assert(!rat.dead && rat.hp === rat.maxHp, 'la rata no debería recibir la patada bloqueada: ' + types(ev));
});
test('sin bloqueo, la misma patada sí alcanza a los dos', () => {
  const { boss, rat, ev } = blockScene({ bossState: 'patrol' });
  assert(boss.hp < boss.maxHp, 'el jefe sin cargar debería recibir la patada: ' + types(ev));
  assert(rat.dead, 'la rata debería caer con la patada: ' + types(ev));
});
test('si el jefe aún no puede volver a bloquear, la patada sigue y alcanza a la rata', () => {
  const { S, rat, ev } = blockScene({ blockCD: 0.3 });
  assert(!ev.some((e) => e.type === 'bossBlock'), 'con blockCD > 0 no hay bloqueo nuevo');
  assert(S.P.kickT > 0, 'la patada no se corta');
  assert(rat.dead, 'la rata debería recibir la patada: ' + types(ev));
});

let ok = 0;
for (const t of tests) {
  try { t.fn(); ok++; console.log('✓ ' + t.name); }
  catch (e) { console.log('✗ ' + t.name + '\n    ' + e.message); }
}
console.log(`\n${ok}/${tests.length} pruebas superadas`);
process.exit(ok === tests.length ? 0 : 1);
