/* V84 · Siguiente tramo peor: Plaza de las Jacarandas (final de Guadalajara) rehecha
   + causa compartida de noche oscura (Colonias, Zapopan, Escuela).
   Re-auditoria V83 (70 capturas, luminancia zona jugable): Plaza mitad 53,9 con 37,4%
   de pixeles oscuros y sin jacarandas visibles; Colonias 57,5; Escuela 58,3-64,0.
   Verifica luz declarada, identidad, apoyos, escala y version consistente. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
function loadCore() {
  const html = read('Se_Me_Fue_El_Camion.html');
  const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map((m) => m[1]);
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.globalThis = ctx; vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  vm.runInContext(read('js/app/guadalajara_scene.js'), ctx, { filename: 'guadalajara_scene.js' });
  return ctx.CAMION;
}
const NS = loadCore(), C = NS.CONFIG;
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
const lum = (hex) => { const n = parseInt(hex.slice(1), 16);
  return 0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255); };
const GDL = NS.LEVELS.MISSIONS[1].levels;
const byId = (id) => GDL.find((d) => d.id === id);

test('plaza: mismo id/indice/jefe/contrato, identidad jacaranda declarada', () => {
  const d = byId('plaza_jacarandas');
  assert(GDL.indexOf(d) === 13 && d.final === true, 'es el tramo final 14/14');
  assert(d.boss.kind === 'bravo' && d.boss.hp === 7, 'jefe intacto');
  assert(NS.GdlScene.bodyStyle('plaza_jacarandas') === 'plaza', 'cuerpo plaza');
  assert(NS.GdlScene.plazaTrees === true, 'jacarandas en jardinera');
  const scene = read('js/app/guadalajara_scene.js');
  for (const s of ['copa de jacaranda en flor', 'petalos caidos', 'banca de plaza', 'faroles calidos'])
    assert(scene.includes(s), 'identidad plaza: ' + s);
});

test('luz de noche legible: paletas plaza/noche/basilica y cielo sobre el umbral', () => {
  const scene = read('js/app/guadalajara_scene.js');
  const pal = (name) => { const m = scene.match(new RegExp(name + ":\\s+\\{ base: '(#[0-9a-f]{6})'")); return m && m[1]; };
  assert(lum(pal('plaza')) > 105, 'base plaza lum ' + Math.round(lum(pal('plaza'))) + ' (antes #5a4a66 ~76)');
  assert(lum(pal('noche')) > 95, 'base noche lum ' + Math.round(lum(pal('noche'))) + ' (antes #4a4258 ~68)');
  assert(lum(pal('basilica')) > 115, 'base basilica lum ' + Math.round(lum(pal('basilica'))));
  assert(NS.GdlScene.bodyAlphaNight >= 0.9, 'cuerpos de noche casi opacos: ' + NS.GdlScene.bodyAlphaNight);
  assert(scene.includes("brightness(1.22)"), 'imagen propia de noche sin oscurecido apilado');
  assert(!scene.includes("brightness(0.97)"), 'fuera el brillo 0,97 de noche');
});

test('apoyos: el cuerpo de la plaza llega a la plataforma de abajo', () => {
  const plats = [
    { region: 'main', kind: 'floor', x1: 0, x2: 600, y: 0 },
    { region: 'main', kind: 'floor', x1: 40, x2: 560, y: 180 },
    { region: 'main', kind: 'floor', x1: 0, x2: 600, y: 360 }];
  const G = { world: { platforms: plats } };
  const d0 = NS.GdlScene.bodyDepth(G, plats[0]);
  assert(d0.reaches && d0.depth === 176, 'llega al apoyo: ' + JSON.stringify(d0));
  const d2 = NS.GdlScene.bodyDepth(G, plats[2]);
  assert(!d2.reaches && d2.depth <= 190, 'sin apoyo en 300u: remate acotado');
});

test('escala: enemigos de plaza/colonias bajo Sofia (jefe puede crecer)', () => {
  const T = NS.Enemies && NS.Enemies.TYPES;
  if (T) for (const k of ['rat', 'dog', 'bat', 'pigeon', 'kid', 'chile'])
    assert(T[k].h * (T[k].hitKH || T[k].hitK || 1) <= 62, k + ' visual <= Sofia 62u');
  else { const e = read('js/core/enemies.js'); assert(e.includes('V73 visual'), 'escala V73 declarada'); }
});

test('escuela: grado nocturno ligero, velo sin apilar y filo pisable', () => {
  const r = read('js/app/render.js');
  assert(r.includes("mul: '#aab8e2'") && r.includes('a: 0.06') && r.includes('sky: 0.16'), 'grado V84 suavizado en V96 y V111');
  assert(!r.includes("mul: '#7482ba'"), 'fuera el grado triple oscuro');
  assert(r.includes("sc.theme === 'escuela' ? Math.min(0.12"), 'velo escuela acotado');
  assert(r.includes('Filo claro pisable en la Escuela'), 'filo escuela');
  assert(r.includes("'#bfe8d8'"), 'filo segmentado de tablon (se atraviesa con BAJAR)');
});

test('version 116.2.0 consistente y HTML<->sw sin desajustes', () => {
  assert(C.version === '116.2.0' && /v116/.test(C.build), 'config ' + C.version + ' ' + C.build);
  assert(read('package.json').includes('"version": "116.2.0"'), 'package');
  assert(read('package-lock.json').includes('"version": "116.2.0"'), 'lock');
  const html = read('Se_Me_Fue_El_Camion.html'), sw = read('sw.js');
  assert(sw.includes("CACHE_PREFIX + '116.2.0'"), 'sw cache');
  for (const f of ['js/core/config.js', 'js/app/render.js', 'js/app/guadalajara_scene.js']) {
    assert(html.includes(f + '?v=116.2.0'), 'html ' + f);
    assert(sw.includes(f + '?v=116.2.0'), 'sw ' + f);
  }
  const hv = {}; for (const m of html.matchAll(/(js\/[a-z_/]+\.js|css\/[a-z0-9_]+\.css)\?v=([0-9.]+)/g)) hv[m[1]] = m[2];
  const sv = {}; for (const m of sw.matchAll(/(js\/[a-z_/]+\.js|css\/[a-z0-9_]+\.css)\?v=([0-9.]+)/g)) sv[m[1]] = m[2];
  for (const f of Object.keys(hv)) if (sv[f]) assert(hv[f] === sv[f], 'desajuste ' + f + ' html=' + hv[f] + ' sw=' + sv[f]);
});

let fail = 0;
for (const t of tests) { try { t.fn(); console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); } }
console.log('v84_plaza_noche: ' + (tests.length - fail) + '/' + tests.length);
process.exit(fail ? 1 : 0);
