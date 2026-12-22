/* ¡Se me fue el camión! — pruebas V67 «pule más aún todo» (sistemas).
   Uso: node tests/v67_systems.test.js
   Cubre: pausa sin flanco rancio en cinemática, fuentes de entrada equivalentes,
   normalización de partida importada, skid/chaseSkid sin pisarse, háptica sin
   duplicar, depósito al banco persistido en checkpoints especiales y SW por
   núcleo + resto tolerante (estos dos últimos a nivel de fuente, porque viven
   dentro de cierres con DOM; el comportamiento se verifica en QA Chromium). */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function loadCore() {
  const html = read('Se_Me_Fue_El_Camion.html');
  const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map((m) => m[1]);
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return ctx;
}
const ctx = loadCore();
const NS = ctx.CAMION;

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }

/* ---------- Importación normalizada ---------- */
test('normalizeSave: basura total → partida por defecto jugable', () => {
  for (const raw of [null, 42, 'x', [], { missions: [] }]) {
    const s = NS.Game.normalizeSave(raw);
    assert(s.missions.escuela >= 1 && s.bank === 0 && s.unlocked >= 1, 'default roto');
  }
});
test('normalizeSave: banco negativo/infinito/enorme se acota', () => {
  assert(NS.Game.normalizeSave({ bank: -50 }).bank === 0, 'negativo');
  assert(NS.Game.normalizeSave({ bank: Infinity }).bank === 0, 'infinito');
  assert(NS.Game.normalizeSave({ bank: 1e12 }).bank === 999999, 'tope');
  assert(NS.Game.normalizeSave({ bank: 123.9 }).bank === 123, 'entero');
});
test('normalizeSave: misiones imposibles se acotan a las paradas reales', () => {
  const s = NS.Game.normalizeSave({ missions: { escuela: 99, guadalajara: 99, calzada: 99, inventada: 5 } });
  assert(s.missions.escuela === 3, 'escuela ' + s.missions.escuela);
  assert(s.missions.guadalajara === 14, 'guadalajara ' + s.missions.guadalajara);
  assert(s.missions.calzada === 5, 'calzada ' + s.missions.calzada);
  assert(!('inventada' in s.missions), 'misión inventada sobrevive');
});
test('normalizeSave: mejoras sobre el máximo y rangos inválidos caen', () => {
  const CAT = NS.Upgrades.CATALOG;
  const up = {}; for (const u of CAT) up[u.id] = 99;
  const s = NS.Game.normalizeSave({ upgrades: up, ranks: { escuela: 'S', guadalajara: 'Z' } });
  for (const u of CAT) assert(s.upgrades[u.id] === u.cost.length, 'mejora ' + u.id);
  assert(s.ranks.escuela === 'S' && !('guadalajara' in s.ranks), 'rangos');
});
test('normalizeSave: save antiguo sin campos nuevos conserva lo suyo', () => {
  const s = NS.Game.normalizeSave({ unlocked: 5, bank: 40, missions: { escuela: 2 } });
  assert(s.unlocked === 5 && s.bank === 40 && s.missions.escuela === 2, 'compatibilidad');
  assert(s.stats && typeof s.stats === 'object', 'stats por defecto');
});

/* ---------- Entrada por fuentes (DOM mínimo) ---------- */
function fakeInput() {
  const listeners = {};
  const btn = (key) => ({
    dataset: { key }, _l: {},
    classList: { add() {}, remove() {} }, setAttribute() {},
    setPointerCapture() {},
    addEventListener(t, fn) { (this._l[t] = this._l[t] || []).push(fn); },
  });
  const buttons = [btn('jump'), btn('jump'), btn('left')];   // dos botones SALTAR duplicados
  const document = {
    body: { dataset: {}, classList: { contains: () => false } },
    querySelectorAll: () => buttons,
    getElementById: () => null,
  };
  const window = { addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); } };
  const c = { console, Math, Date, JSON, performance: { now: () => Date.now() }, document, window, navigator: {} };
  c.globalThis = c;
  vm.createContext(c);
  vm.runInContext(read('js/core/config.js'), c, { filename: 'config.js' });
  vm.runInContext(read('js/app/input.js'), c, { filename: 'input.js' });
  const input = c.CAMION.Input.createInput({});
  const key = (type, code) => (listeners[type] || []).forEach((fn) => fn({ code, repeat: false, preventDefault() {} }));
  const touch = (i, type, pointerId) => (buttons[i]._l[type] || []).forEach((fn) => fn({ pointerId, preventDefault() {} }));
  return { c, input, key, touch };
}
test('input: soltar ← con A pulsada no cancela izquierda', () => {
  const { input, key } = fakeInput();
  key('keydown', 'ArrowLeft'); key('keydown', 'KeyA');
  key('keyup', 'ArrowLeft');
  assert(input.snapshot().left === true, 'izquierda cancelada al soltar una fuente');
  key('keyup', 'KeyA');
  assert(input.snapshot().left === false, 'izquierda sigue tras soltar ambas');
});
test('input: tecla + botón táctil equivalentes; soltar uno mantiene', () => {
  const { input, key, touch } = fakeInput();
  key('keydown', 'Space'); touch(0, 'pointerdown', 1);
  key('keyup', 'Space');
  assert(input.snapshot().jumpHeld === true, 'salto cancelado');
  touch(0, 'pointerup', 1);
  assert(input.snapshot().jumpHeld === false, 'salto sigue');
});
test('input: dos botones con el mismo data-key no se pisan', () => {
  const { input, touch } = fakeInput();
  touch(0, 'pointerdown', 1); touch(1, 'pointerdown', 2);
  touch(0, 'pointerup', 1);
  assert(input.snapshot().jumpHeld === true, 'segundo botón cancelado por el primero');
  touch(1, 'pointerup', 2);
  assert(input.snapshot().jumpHeld === false, 'salto sigue');
});
test('input: ESC en cinemática no deja pausa rancia; fuera sí pausa', () => {
  const { c, input, key } = fakeInput();
  c.CAMION.ToxiPlayer = { active: true };
  key('keydown', 'Escape'); input.poll();
  assert(input.edge.pause === false, 'pausa rancia tras cinemática');
  c.CAMION.ToxiPlayer = { active: false };
  key('keydown', 'KeyP'); input.poll();
  assert(input.edge.pause === true, 'P no pausa fuera de cinemática');
});

/* ---------- Audio: skid y háptica ---------- */
test('audio: skid y chaseSkid coexisten (ninguno pisa al otro)', () => {
  const src = read('js/app/audio.js');
  assert((src.match(/^\s*skid:/gm) || []).length === 1, 'skid duplicado');
  assert((src.match(/^\s*chaseSkid:/gm) || []).length === 1, 'chaseSkid ausente');
  const chase = read('js/core/chase.js');
  assert(!/name: 'skid'/.test(chase), 'la Calzada sigue emitiendo skid');
  assert((chase.match(/name: 'chaseSkid'/g) || []).length >= 4, 'emisores chaseSkid');
});
test('audio: vibrate dedupe el mismo patrón en <90 ms', () => {
  let vibs = 0;
  const c = { console, Math, Date, JSON, performance: { now: () => Date.now() },
    navigator: { vibrate: () => { vibs++; }, getGamepads: () => [] },
    document: { body: { dataset: {}, classList: { contains: () => false } }, querySelectorAll: () => [], getElementById: () => null },
    window: { addEventListener() {} } };
  c.globalThis = c;
  vm.createContext(c);
  vm.runInContext(read('js/core/config.js'), c, { filename: 'config.js' });
  vm.runInContext(read('js/app/audio.js'), c, { filename: 'audio.js' });
  const audio = c.CAMION.Audio.createAudio({ vib: true });
  audio.vibrate(40); audio.vibrate(40); audio.vibrate(40);
  assert(vibs === 1, 'vibró ' + vibs + ' veces');
  audio.vibrate(60);
  assert(vibs === 2, 'patrón distinto debe vibrar');
});

/* ---------- Fuente: pausa, banco, SW, controles ---------- */
test('pausa: togglePause no reanuda desde otro panel; cinemática consume la pausa', () => {
  const main = read('js/app/main.js');
  assert(/activePanel\(\)/.test(main) && /pausePanel/.test(main), 'togglePause sin mirar panel');
  assert(/ToxiPlayer\.active/.test(main), 'main no consume pausa en cinemática');
});
test('banco: activateCheckpoint persiste tras depositar, antes de los retornos especiales', () => {
  const game = read('js/core/game.js');
  const i = game.indexOf('function activateCheckpoint');
  const seg = game.slice(i, i + 900);
  assert(seg.indexOf('bankGems(true)') < seg.indexOf('if(cp.schoolFinal)'), 'depósito tras retorno');
  assert(/if \(banked > 0\) persist\(\)/.test(seg), 'sin persist tras depósito');
});
test('SW: núcleo obligatorio + resto allSettled, y el núcleo existe en disco', () => {
  const sw = read('sw.js');
  assert(/allSettled/.test(sw), 'sin allSettled');
  const core = sw.match(/const CORE = \[([\s\S]*?)\];/);
  assert(core, 'sin lista CORE');
  const paths = [...sw.matchAll(/'((?:js|css|assets)\/[^']+\.(?:js|css|html|png|webp|webmanifest)|Se_Me_Fue_El_Camion\.html|index\.html|manifest\.webmanifest)'/g)].map((m) => m[1]);
  for (const p of new Set(paths)) assert(fs.existsSync(path.join(ROOT, p)), 'falta en disco: ' + p);
});
test('controles grande: --ctl-scale limitado por ancho/alto', () => {
  const main = read('js/app/main.js');
  assert(/ctl-scale/.test(main) && /vw \/ 430|vh \/ 360/.test(main), 'sin tope de escala');
});
test('importación: main normaliza antes de reemplazar', () => {
  const main = read('js/app/main.js');
  assert(/normalizeSave\(save\)/.test(main), 'importSave sin normalizar');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('ok -', t.name); }
  catch (e) { fail++; console.log('FAIL -', t.name, '·', e.message); }
}
console.log(`\nv67_systems: ${pass}/${tests.length}`);
process.exit(fail ? 1 : 0);
