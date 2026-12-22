/* V70 · Cross: tabla medida con bot (gas / gas+nitro / gas+nitro+trucos, con control de inclinación
   en el aire) y pares nuevos 11/14/16 (antes 14/17/20, holgados). Misiones por pista y reto +15.
   Medido 2026-12-15: gas 11.05/13.60/16.02 · nitro 8.83/10.97/14.32 · trucos 8.70/10.97/14.32.
   V116.1 · Esta tabla mide la moto (física y trucos) SIN los 3 rivales de la V64.5/V68: su succión y sus rebases
   cambian el ritmo, y el bot, que hace el truco sin calcular cuándo aterriza, cae distinto en cada pista (con
   rivales: pista 1 trucos +1,22 s por una caída; pista 2 trucos −2,09 s porque el bot de nitro cae a la zanja).
   La carrera real, con rivales, se comprueba aparte: los 3 bots ganan el 1.er lugar y bajan el par.
   Uso: node tests/cross_tricks.test.js */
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
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

function bot(track, mode, conRivales) {
  const S = NS.Motocross.createMotocross({ difficulty: 'normal' });
  S.newRun({ track }); S.drainEvents();
  if (!conRivales && S.rivals) S.rivals.length = 0;   // V116.1: la tabla V70 mide la moto sola
  let trickCD = 0, crashes = 0;
  for (let i = 0; i < 90 * 60 && S.state === 'playing'; i++) {
    const P = S.P, inp = { gasHeld: true };
    if (mode !== 'gas' && P.grounded && P.nitro >= 40) inp.dashPressed = true;
    if (!P.grounded) {
      const target = Math.atan(S.track.slopeAt(P.x + 120));
      const err = wrap(target - P.angle);
      inp.leanAxis = Math.max(-1, Math.min(1, err * 2.2 - P.angVel * 0.35));
      if (mode === 'tricks' && P.airT > 0.2 && trickCD <= 0 && Math.abs(err) < 0.5) { inp.kickPressed = true; trickCD = 45; }
    }
    trickCD--; S.step(DT, inp);
    for (const e of S.drainEvents()) if (e.type === 'crash') crashes++;
  }
  const sum = S.summary();
  return { t: S.stats.t, state: S.state, score: sum.score, tricks: sum.tricks, place: S.stats.place,
    mission: sum.missionComplete, crashes, par: NS.Motocross.TRACKS[track].parTime };
}
const TABLE = [0, 1, 2].map(t => ({ gas: bot(t, 'gas'), nitro: bot(t, 'nitro'), tricks: bot(t, 'tricks') }));
const RACE = [0, 1, 2].map(t => ({ gas: bot(t, 'gas', true), nitro: bot(t, 'nitro', true), tricks: bot(t, 'tricks', true) }));

test('pares V70 son 11/14/16', () => {
  assert(NS.Motocross.TRACKS.map(t => t.parTime).join('/') === '11/14/16',
    NS.Motocross.TRACKS.map(t => t.parTime).join('/'));
});

test('solo gas: termina las 3 pistas cerca del par (sin regalarlo)', () => {
  TABLE.forEach((r, i) => {
    assert(r.gas.state === 'won', 'pista ' + i + ' gas termina');
    assert(r.gas.t <= r.gas.par + 0.6, 'pista ' + i + ' gas ' + r.gas.t.toFixed(2) + ' vs par ' + r.gas.par);
  });
});

test('gas+nitro: bate el par en las 3 pistas', () => {
  TABLE.forEach((r, i) => {
    assert(r.nitro.state === 'won', 'pista ' + i + ' nitro termina');
    assert(r.nitro.t < r.nitro.par, 'pista ' + i + ' nitro ' + r.nitro.t.toFixed(2) + ' < par ' + r.nitro.par);
    assert(r.nitro.t < r.gas.t, 'pista ' + i + ' nitro más rápido que gas');
  });
});

test('gas+nitro+trucos: trucos suman puntos sin perder tiempo', () => {
  TABLE.forEach((r, i) => {
    assert(r.tricks.state === 'won', 'pista ' + i + ' trucos termina');
    assert(r.tricks.tricks >= 5, 'pista ' + i + ' trucos ' + r.tricks.tricks);
    assert(r.tricks.score > r.nitro.score, 'pista ' + i + ' trucos puntúan más');
    assert(r.tricks.t <= r.nitro.t + 0.3, 'pista ' + i + ' trucos no frenan');
  });
});

test('con los 3 rivales (V64.5/V68): cada bot gana el 1.er lugar y baja el par', () => {
  assert(RACE.length === 3 && NS.Motocross.createMotocross({ difficulty: 'normal' }), 'carrera');
  RACE.forEach((r, i) => {
    for (const m of ['gas', 'nitro', 'tricks']) {
      assert(r[m].state === 'won', 'pista ' + i + ' ' + m + ' termina');
      assert(r[m].place === 1, 'pista ' + i + ' ' + m + ' lugar ' + r[m].place);
      assert(r[m].t <= r[m].par + (m === 'gas' ? 0.6 : 0), 'pista ' + i + ' ' + m + ' ' + r[m].t.toFixed(2) + ' vs par ' + r[m].par);
    }
    assert(r.tricks.score > r.nitro.score || r.tricks.tricks >= 5, 'pista ' + i + ' trucos puntúan');
  });
});

test('misiones de pista: el bot cumple la de Lomas; reto +15 una sola vez', () => {
  assert(TABLE[0].nitro.mission, 'misión Lomas (cristales) cumplida con nitro');
  const save = NS.Game.normalizeSave({});
  const stats = { track: 0, trackId: 'lomas', gems: 10, score: 0, missionComplete: true, rank: 'B' };
  assert(NS.Motocross.applyVictory(save, stats) === 25, '10 + reto 15');
  const stats2 = { track: 0, trackId: 'lomas', gems: 10, score: 0, missionComplete: true, rank: 'B' };
  assert(NS.Motocross.applyVictory(save, stats2) === 5, 'repetición 50 % sin reto');
});

console.log('  tabla Cross (s): ' + TABLE.map((r, i) =>
  `pista${i} gas ${r.gas.t.toFixed(2)} nitro ${r.nitro.t.toFixed(2)} trucos ${r.tricks.t.toFixed(2)} par ${r.gas.par}`).join(' · '));
console.log('  con rivales (s): ' + RACE.map((r, i) =>
  `pista${i} gas ${r.gas.t.toFixed(2)}/${r.gas.place}.º nitro ${r.nitro.t.toFixed(2)}/${r.nitro.place}.º trucos ${r.tricks.t.toFixed(2)}/${r.tricks.place}.º`).join(' · '));
let fail = 0;
for (const t of tests) { try { t.fn(); console.log('  ok  ' + t.n); } catch (e) { fail++; console.log('  FALLO  ' + t.n + ' — ' + e.message); } }
console.log(`cross_tricks: ${tests.length - fail}/${tests.length}`);
process.exit(fail ? 1 : 0);
