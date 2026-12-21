/* V70 · Fases de jefe que faltaban: cada kind enojado (hp<=floor(maxHp/2)) cambia de patrón con el
   mismo windup/recover y enfriamiento −15 % máx. Se verifica el patrón enojado, que ningún ataque
   sale sin su aviso completo y que el tiempo de muerte con bot (golpe cada 0.9 s) no crece.
   Uso: node tests/boss_phases.test.js */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'Se_Me_Fue_El_Camion.html'), 'utf8');
const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map(m => m[1]);
const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
const NS = ctx.CAMION, DT = 1 / 60;
const tests = []; const test = (n, fn) => tests.push({ n, fn });
function assert(c, m) { if (!c) throw new Error(m); }

/* Arena plana: jefe sobre plataforma ancha, Sofía quieta a distancia de ataque. */
function arena(kind, opts = {}) {
  const plat = { x1: -600, x2: 600, y: 1000, w: 1200, h: 12, kind: 'floor', region: 'main', scene: 0 };
  const f = NS.Enemies.create(kind, { x: 0, y: 1000, plat, isBoss: true, hp: opts.hp || 8, bossName: 'JEFE',
    rng: () => 0.5, lane: { x1: -300, x2: 300 } });
  if (kind === 'bat') { f.y = 880; f.roostY = 880; }
  if (kind === 'poseidon') { f.y = 900; f.baseY = 900; f.waterZone = { x1: -600, x2: 600, y: 700, y2: 1100, sea: true }; }
  if (kind === 'pigeon') { f.y = 800; f.baseY = 800; }
  const W = { foes: [f], shots: [], solids: [plat], platforms: [plat], t: 0 };
  const P = { x: opts.px ?? 150, y: 970, w: 30, h: 60, vx: 0, vy: 0, face: -1, dead: false, water: null,
    invT: 999, kickT: 0, dashT: 0, stompT: 0, robloxPunch: false };
  if (kind === 'poseidon') P.water = f.waterZone;
  const c = { hurtbox: () => ({ x1: P.x - 15, x2: P.x + 15, y1: P.y - 30, y2: P.y + 30 }),
    bodybox: () => ({ x1: P.x - 15, x2: P.x + 15, y1: P.y - 30, y2: P.y + 30 }),
    active: () => true, region: 'main', busy: false, jumpHeld: false, onScreen: () => true, hurt: () => {} };
  const ev = [];
  return { f, W, P, c, ev,
    step(n, each) { for (let i = 0; i < n; i++) { W.t += DT; NS.Enemies.update(W, P, DT, c, ev); if (each) each(i); } },
    enrage() { for (let i = 0; i < 40 && !f.enraged && f.hp > 1; i++) { f.hitCD = 0; NS.Enemies.hit(f, 'kick', ev, P.x, 1); }
      f.state = kind === 'bat' ? 'sleep' : (kind === 'pigeon' || kind === 'poseidon') ? 'fly' : NS.Enemies.TYPES[kind].stationary ? 'idle' : 'patrol';
      f.stateT = 0; f.cool = Math.min(f.cool || 0.3, 0.3); f.hitCD = 0; } };
}
const shots = (a) => a.ev.filter(e => e.type === 'shoot').length;
/* Proyectiles nuevos por identidad (W.shots se limpia al salir de pantalla). */
function newShots(a, seen) { const out = a.W.shots.filter(sh => !seen.has(sh)); out.forEach(sh => seen.add(sh)); return out; }

test('chile enojado: ráfaga de 2 semillas tras el mismo aviso 0.6 y cooldown 2.3', () => {
  const a = arena('chile'); a.enrage(); assert(a.f.enraged, 'debe enojarse al 50%');
  let firstShotAt = -1, secondShotAt = -1, aimStart = -1;
  for (let i = 0; i < 60 * 6 && secondShotAt < 0; i++) {
    const before = shots(a);
    a.step(1);
    if (a.f.state === 'aim' && aimStart < 0) aimStart = i;
    if (shots(a) > before) { if (firstShotAt < 0) firstShotAt = i; else secondShotAt = i; }
  }
  assert(firstShotAt > 0 && secondShotAt > firstShotAt, 'deben salir dos semillas');
  const gap = (secondShotAt - firstShotAt) * DT;
  assert(gap > 0.3 && gap < 0.55, 'segunda semilla a ~0.4 s, fue ' + gap.toFixed(2));
  assert((firstShotAt - aimStart) * DT >= 0.55, 'aviso completo antes de disparar');
});

test('poseidon enojado: ola en abanico de 2 con el mismo recover', () => {
  const a = arena('poseidon', { px: 320 }); a.enrage();
  let waveAt = -1, count = 0; const seen = new Set(); let wave = [];
  for (let i = 0; i < 60 * 8 && waveAt < 0; i++) {
    a.step(1); const fresh = newShots(a, seen);
    if (fresh.length) { waveAt = i; count = fresh.length; wave = fresh; }
  }
  assert(waveAt > 0, 'debe lanzar la ola');
  assert(count === 2, 'abanico de 2 olas, salieron ' + count);
  const angs = wave.map(s => Math.atan2(s.vy, s.vx));
  assert(Math.abs(angs[0] - angs[1]) > 0.2, 'las olas se abren ±0.18 rad');
});

test('dog/bravo enojados: doble embestida con segundo windup en dirección contraria', () => {
  for (const kind of ['dog', 'bravo']) {
    const a = arena(kind, { px: 200 }); a.enrage();
    let charges = 0, prev = '', dirs = [];
    for (let i = 0; i < 60 * 10 && charges < 2; i++) {
      a.step(1);
      if (a.f.state === 'charge' && prev !== 'charge') { charges++; dirs.push(a.f.dir); }
      prev = a.f.state;
    }
    assert(charges === 2, kind + ': dos embestidas seguidas, hubo ' + charges);
    assert(dirs[0] !== dirs[1], kind + ': la segunda va en dirección contraria');
  }
});

test('kid enojado: piedra doble 0.35 s después con el mismo throwWindup', () => {
  const a = arena('kid', { px: 260 }); a.enrage();
  let first = -1, second = -1;
  for (let i = 0; i < 60 * 8 && second < 0; i++) {
    const before = shots(a); a.step(1);
    if (shots(a) > before) { if (first < 0) first = i; else second = i; }
  }
  assert(first > 0 && second > first, 'dos piedras');
  const gap = (second - first) * DT;
  assert(gap > 0.25 && gap < 0.5, 'segunda piedra a ~0.35 s, fue ' + gap.toFixed(2));
});

test('bat enojado: doble picada (segundo alert 0.4 y swoop corto)', () => {
  const a = arena('bat', { px: 40 }); a.enrage();
  let swoops = 0, prev = '';
  for (let i = 0; i < 60 * 14 && swoops < 2; i++) {
    a.step(1);
    if ((a.f.state === 'swoop' || a.f.state === 'chase') && prev !== a.f.state && prev !== 'swoop' && prev !== 'chase') swoops++;
    prev = a.f.state;
  }
  assert(swoops >= 2, 'dos picadas, hubo ' + swoops);
});

test('pigeon enojada: doble regalito ±40 con telegraph 0.45', () => {
  const a = arena('pigeon', { px: 0 }); a.enrage();
  let drops = []; const seen = new Set();
  for (let i = 0; i < 60 * 10 && drops.length < 2; i++) {
    a.step(1); for (const sh of newShots(a, seen)) drops.push(sh.x);
  }
  assert(drops.length === 2, 'dos regalitos, hubo ' + drops.length);
  assert(Math.abs(Math.abs(drops[1] - drops[0]) - 80) <= 30, 'separados ~80u (±40): ' + drops.join(','));
});

test('rat enojada: alertMul 1.9 con pausa de alerta visible 0.3 s', () => {
  const a = arena('rat', { px: 120 }); a.enrage();
  let paused = 0;
  for (let i = 0; i < 60 * 8; i++) { a.step(1); if (a.f.alertPause > 0) paused++; }
  assert(paused >= 10, 'pausa de alerta visible (~0.3 s), frames ' + paused);
});

test('ningún ataque enojado sale sin windup: el primer disparo espera el aviso completo', () => {
  for (const kind of ['chile', 'kid', 'poseidon']) {
    const a = arena(kind, { px: kind === 'kid' ? 260 : kind === 'poseidon' ? 320 : 150 }); a.enrage();
    let t = 0, fired = -1;
    for (let i = 0; i < 60 * 8 && fired < 0; i++) {
      const before = shots(a); a.step(1); t += DT;
      if (shots(a) > before) fired = t;
    }
    assert(fired >= 0.5, kind + ': disparo demasiado pronto (' + fired.toFixed(2) + ' s)');
  }
});

test('tiempo de muerte con bot no crece: HP intacto y golpes cada 0.9 s matan igual', () => {
  for (const kind of ['chile', 'dog', 'bravo', 'kid', 'bat', 'pigeon', 'rat', 'poseidon']) {
    const a = arena(kind, { hp: 6 });
    const maxHp = a.f.maxHp; let t = 0, nextHit = 0;
    while (!a.f.dead && t < 60) {
      a.step(1); t += DT;
      if (t >= nextHit) { NS.Enemies.hit(a.f, 'kick', a.ev, a.P.x, 1); nextHit = t + 0.9; }
    }
    assert(a.f.dead, kind + ' debe morir');
    assert(a.f.maxHp === maxHp, kind + ': HP máximo intacto');
    assert(t <= maxHp * 0.9 + 1.0, kind + ': muerte en ' + t.toFixed(1) + ' s (sin alargar)');
  }
});

test('jefe no enojado y enemigo normal no usan el patrón doble', () => {
  const a = arena('chile');
  let count = 0;
  for (let i = 0; i < 60 * 3; i++) { const b = shots(a); a.step(1); if (shots(a) > b) count++; }
  assert(count <= 1, 'sin enojar, una semilla por ciclo (hubo ' + count + ' en 3 s)');
  const plat = { x1: -600, x2: 600, y: 1000, w: 1200, h: 12, kind: 'floor', region: 'main', scene: 0 };
  const normal = NS.Enemies.create('chile', { x: 0, y: 1000, plat, rng: () => 0.5 });
  NS.Enemies.hit(normal, 'kick', [], 150, 1);
  assert(!normal.enraged, 'un enemigo normal nunca se enoja');
});

let fail = 0;
for (const t of tests) { try { t.fn(); console.log('  ok  ' + t.n); } catch (e) { fail++; console.log('  FALLO  ' + t.n + ' — ' + e.message); } }
console.log(`boss_phases: ${tests.length - fail}/${tests.length}`);
process.exit(fail ? 1 : 0);
