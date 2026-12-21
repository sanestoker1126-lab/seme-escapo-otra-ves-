/* V70 · Economía: depósito con rendimiento decreciente en los 3 depósitos (plataformas, Cross,
   Calzada): primera finalización 100 %, repetir 50 % redondeando a favor, idempotente.
   Catálogo de mejoras 3450; Guadalajara normal ~1453 cristales en ruta principal (medido).
   Uso: node tests/economy.test.js */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'Se_Me_Fue_El_Camion.html'), 'utf8');
const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map(m => m[1]);
const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
const NS = ctx.CAMION;
const tests = []; const test = (n, fn) => tests.push({ n, fn });
function assert(c, m) { if (!c) throw new Error(m); }

test('catálogo de mejoras suma 3450 (precios V68 intactos)', () => {
  const total = NS.Upgrades.CATALOG.reduce((a, u) => a + u.cost.reduce((x, y) => x + y, 0), 0);
  assert(total === 3450, 'catálogo ' + total);
});

test('Guadalajara normal: cristales de ruta principal en rango medido (sin tope duro)', () => {
  const W = NS.World.buildWorld({ levels: NS.LEVELS.MISSIONS[1].levels, difficulty: 'normal', cast: true });
  const main = W.pickups.filter(p => p.type === 'gem' && p.region === 'main').length;
  assert(main >= 1300 && main <= 1600, 'gdl main gems ' + main);
});

test('plataformas: primera pasada 100 %, repetir tramo 50 % (ceil), idempotente', () => {
  const save = NS.Game.normalizeSave({});
  const G = NS.Game.createGame({ save, difficulty: 'normal', assist: { contracts: true } });
  G.newRun({ mission: 0 });
  G.run.gems = 101;
  const first = G.bankGems ? G.bankGems(true) : null;
  assert(first != null, 'bankGems expuesto');
  assert(G.save.bank === 101, 'primera vez 100 %: banco ' + G.save.bank);
  // Repetir: nueva partida, mismo tramo, 101 cristales → 51 (ceil de 50.5).
  const G2 = NS.Game.createGame({ save: G.save, difficulty: 'normal', assist: { contracts: true } });
  G2.newRun({ mission: 0 });
  G2.run.gems = 101;
  G2.bankGems(true);
  assert(G2.save.bank === 101 + 51, 'repetición 50 % ceil: banco ' + G2.save.bank);
  // Idempotente: sin cristales nuevos no deposita otra vez.
  G2.bankGems(true);
  assert(G2.save.bank === 152, 'sin cristales nuevos no cobra: ' + G2.save.bank);
});

test('Cross: primera pista 100 % + reto misión +15 una vez; repetir 50 %', () => {
  const save = NS.Game.normalizeSave({});
  const mk = () => { const S = NS.Motocross.createMotocross({ difficulty: 'normal' }); S.newRun({ track: 0 }); return S; };
  let S = mk(); S.stats.gems = 40; S.stats.score = 0; S.stats.missionComplete = true;
  const r1 = NS.Motocross.applyVictory(save, S.stats);
  assert(r1 === 40 + 15, 'primera: 40 + reto 15 = ' + r1);
  assert(save.motocross.missionsDone.lomas === 1, 'missionsDone registrado');
  S = mk(); S.stats.gems = 41; S.stats.score = 0; S.stats.missionComplete = true;
  const r2 = NS.Motocross.applyVictory(save, S.stats);
  assert(r2 === 21, 'repetición 50 % ceil sin reto: ' + r2);
  assert(S.stats.depositReduced === true, 'marca depósito reducido');
});

test('Calzada: primera ruta 100 %, repetir 50 %; reto cadena ×5 +25 una vez y bestChain', () => {
  const save = NS.Game.normalizeSave({});
  const stats = { gems: 60, score: 0, bankedTotal: 0, chainBest: 8 };
  const d1 = NS.Chase.depositDelta(save, stats);
  assert(d1.banked === 60 + 25, 'primera: 60 + reto cadena 25 = ' + d1.banked);
  assert(save.chase.bestChain === 8 && save.chase.chainReto === 1, 'bestChain y reto registrados');
  const d1b = NS.Chase.depositDelta(save, stats);
  assert(d1b.banked === 0, 'idempotente sin cristales nuevos');
  const stats2 = { gems: 61, score: 0, bankedTotal: 0, chainBest: 9 };
  const d2 = NS.Chase.depositDelta(save, stats2);
  assert(d2.banked === 31 && d2.reduced === true, 'repetición 50 % ceil: ' + d2.banked);
  assert(save.chase.bestChain === 9, 'bestChain se actualiza');
});

test('contratos de cristales cuentan recogidas, no depositadas (intactos)', () => {
  const c = NS.Contracts.create({ levelId: 'submarino_isla', difficulty: 'normal', gemsAhead: 60, foesAhead: 5 });
  assert(c.main.type === 'cristales', 'principal de cristales');
  for (let i = 0; i < c.main.n; i++) NS.Contracts.update(c, { type: 'gem' });
  assert(c.mainDone, 'principal de cristales se cumple recogiendo');
  assert(c.reto && c.reto.type === 'cristales' && c.reto.n > c.main.n, 'reto de cristales mayor');
});

let fail = 0;
for (const t of tests) { try { t.fn(); console.log('  ok  ' + t.n); } catch (e) { fail++; console.log('  FALLO  ' + t.n + ' — ' + e.message); } }
console.log(`economy: ${tests.length - fail}/${tests.length}`);
process.exit(fail ? 1 : 0);
