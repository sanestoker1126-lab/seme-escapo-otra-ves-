/* V70 · Capa reto ◆ por tramo: registro save.retos, recompensa única de 8 (192 máx),
   guardado viejo compatible, import/export conserva retos, práctica no cobra,
   reto de tiempo solo desde el inicio y tipo distinto al opcional ★.
   Uso: node tests/retos.test.js */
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
const CTS = NS.Contracts;

test('tabla RETOS: 24 tramos, tipo distinto al opcional ★, recompensa total 192', () => {
  const ids = Object.keys(CTS.RETOS);
  assert(ids.length === 24, '24 retos, hay ' + ids.length);
  assert(ids.length * CTS.RETO_REWARD === 192, '192 cristales máx');
  for (const id of ids) {
    assert(CTS.PLAN[id], id + ' existe en PLAN');
    assert(CTS.RETOS[id].type !== CTS.PLAN[id].bonus.type, id + ': reto distinto al opcional');
  }
});

test('reto se cumple por evento (cadena vía combo) y finish lo cierra', () => {
  const c = CTS.create({ levelId: 'escuela_ruinas', difficulty: 'normal', foesAhead: 10, gemsAhead: 40 });
  assert(c.reto && c.reto.type === 'cadena', 'ruinas reto cadena');
  const out = CTS.update(c, { type: 'combo', n: 8 });
  assert(out.includes('reto') && c.retoDone, 'combo 8 cumple el reto');
  CTS.finish(c);
  assert(c.retoDone, 'finish conserva el reto cumplido');
});

test('reto rapido solo desde el inicio del tramo (justicia)', () => {
  const fromStart = CTS.create({ levelId: 'escuela_vecina', difficulty: 'normal', startFrac: 0, foesAhead: 10, gemsAhead: 40 });
  assert(fromStart.reto && fromStart.reto.type === 'rapido', 'desde inicio sí hay reto de tiempo');
  const fromMid = CTS.create({ levelId: 'escuela_vecina', difficulty: 'normal', startFrac: 0.5, foesAhead: 10, gemsAhead: 40 });
  assert(!fromMid.reto, 'desde parada intermedia no se ofrece reto de tiempo');
});

test('reto escala con recursos: cristales no pide más de lo que hay', () => {
  const c = CTS.create({ levelId: 'submarino_fosa', difficulty: 'normal', gemsAhead: 10, foesAhead: 5 });
  assert(c.reto && c.reto.n <= 8, 'reto cristales escalado a ' + (c.reto && c.reto.n));
});

test('normalizeSave: save viejo sin retos carga; retos/deposited se sanean con lista blanca', () => {
  const old = NS.Game.normalizeSave({ bank: 120 });
  assert(old.bank === 120, 'save viejo intacto');
  assert(old.retos && Object.keys(old.retos).length === 0, 'retos vacío por defecto');
  assert(old.deposited && Object.keys(old.deposited).length === 0, 'deposited vacío por defecto');
  const dirty = NS.Game.normalizeSave({ retos: { escuela: 1, inventado: 1, guadalajara: 'x' },
    deposited: { escuela: 1, 'cross:lomas': 1, 'BAD KEY!': 1 },
    motocross: { missionsDone: { lomas: 1, nope: 1 } }, chase: { bestChain: 7, chainReto: 1 } });
  assert(dirty.retos.escuela === 1 && !dirty.retos.inventado && dirty.retos.guadalajara === 1, 'retos saneados (lista blanca, valor→1)');
  assert(dirty.deposited.escuela === 1 && dirty.deposited['cross:lomas'] === 1 && !dirty.deposited['BAD KEY!'], 'deposited saneado');
  assert(dirty.motocross.missionsDone.lomas === 1 && !dirty.motocross.missionsDone.nope, 'missionsDone saneado');
  assert(dirty.chase.bestChain === 7 && dirty.chase.chainReto === 1, 'chase bestChain/chainReto');
});

test('import/export (JSON + normalizeSave) conserva retos', () => {
  const save = NS.Game.normalizeSave({ retos: { escuela: 1, parafalls_1: 1 }, deposited: { escuela: 1 } });
  const round = NS.Game.normalizeSave(JSON.parse(JSON.stringify(save)));
  assert(round.retos.escuela === 1 && round.retos.parafalls_1 === 1 && round.deposited.escuela === 1, 'round-trip conserva');
});

test('recompensa única e idempotente en partida real (escuela, reto intacto)', () => {
  const G = NS.Game.createGame({ save: NS.Game.normalizeSave({}), difficulty: 'normal', assist: { contracts: true } });
  G.newRun({ mission: 0 });
  const bank0 = G.save.bank;
  // Simula cumplir el reto del tramo actual y registrar dos veces.
  const c = G.run.contract;
  assert(c && c.reto, 'el tramo 1 tiene reto');
  c.retoDone = true;
  G.recordContract(c); G.recordContract(c);
  assert(G.save.retos[c.levelId] === 1, 'reto registrado');
  assert(G.save.bank === bank0 + 8, 'solo +8 una vez (banco ' + G.save.bank + ')');
  // Segunda partida: repetir no paga.
  const G2 = NS.Game.createGame({ save: G.save, difficulty: 'normal', assist: { contracts: true } });
  G2.newRun({ mission: 0 });
  const c2 = G2.run.contract; c2.retoDone = true;
  G2.recordContract(c2);
  assert(G2.save.bank === bank0 + 8, 'repetir el reto no paga de nuevo');
});

test('práctica: el reto se anuncia pero no cobra ni registra', () => {
  const G = NS.Game.createGame({ save: NS.Game.normalizeSave({}), difficulty: 'normal', assist: { contracts: true } });
  G.newRun({ mission: 0, practice: true });
  const c = G.run.contract; c.retoDone = true;
  const bank0 = G.save.bank;
  G.recordContract(c);
  assert(G.save.bank === bank0, 'práctica no paga');
  assert(!G.save.retos[c.levelId], 'práctica no registra');
});

test('planText muestra el reto ◆ junto al opcional ★', () => {
  const t = CTS.planText('escuela');
  assert(t && t.reto && t.reto.length > 3, 'planText.reto: ' + JSON.stringify(t));
});

let fail = 0;
for (const t of tests) { try { t.fn(); console.log('  ok  ' + t.n); } catch (e) { fail++; console.log('  FALLO  ' + t.n + ' — ' + e.message); } }
console.log(`retos: ${tests.length - fail}/${tests.length}`);
process.exit(fail ? 1 : 0);
