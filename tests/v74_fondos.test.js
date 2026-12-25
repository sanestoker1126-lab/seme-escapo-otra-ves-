/* V74 · Fondos laterales nuevos en 7 tramos de Guadalajara (fuera la postal en perspectiva).
   Sustitución en la misma ruta: file:/background.src/declaración V71/cinemáticas no cambian.
   Verifica que los 7 fondos son 1600×900 (16:9), ligeros, están en el precache de sw.js,
   que el focus de cada zona queda en 0,40–0,45 (hito en la mitad superior, tercio bajo
   tranquilo) y que la versión 74.0.0 es consistente con HTML↔sw sin desajustes. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
function loadCore() {
  const html = fs.readFileSync(path.join(ROOT, 'Se_Me_Fue_El_Camion.html'), 'utf8');
  const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map((m) => m[1]);
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.globalThis = ctx; vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx.CAMION;
}
const NS = loadCore(), C = NS.CONFIG;
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const GDL = NS.LEVELS.MISSIONS[1].levels;
const byId = (id) => GDL.find((d) => d.id === id);

/* Tramo → fondo V74 (misma ruta que la postal anterior) y peso máximo razonable. */
const FONDOS = [
  ['gdl_noche', 'assets/scenes/generated/guadalajara_colonia_noche.webp'],
  ['zapopan', 'assets/scenes/generated/zapopan_basilica_noche.webp'],
  ['arcadas', 'assets/scenes/generated/terminal_guadalajara_amanecer.webp'],
  ['mercado_tapatio', 'assets/scenes/generated/mercado_tapatio_amanecer.webp'],
  ['parque_metropolitano', 'assets/scenes/generated/parque_metropolitano_atardecer.webp'],
  ['tlaquepaque', 'assets/scenes/generated/tlaquepaque_callejon.webp'],
  ['plaza_jacarandas', 'assets/scenes/generated/plaza_jacarandas_noche.webp'],
];

/* Dimensiones de un WebP (VP8X / VP8 / VP8L) sin dependencias. */
function webpSize(buf) {
  assert(buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP', 'no es WebP');
  const kind = buf.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
  if (kind === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return [1 + (b & 0x3fff), 1 + ((b >> 14) & 0x3fff)];
  }
  throw new Error('WebP desconocido: ' + kind);
}

test('fondos V74: 7 tramos, misma ruta declarada, 1600×900 y ligeros', () => {
  let total = 0;
  for (const [id, src] of FONDOS) {
    const d = byId(id);
    assert(d, 'falta tramo ' + id);
    assert(d.background.src === src, id + ' src cambió: ' + d.background.src);
    assert(d.file === src, id + ' file cambió: ' + d.file);
    const buf = fs.readFileSync(path.join(ROOT, src));
    const [w, h] = webpSize(buf);
    assert(w === 1600 && h === 900, id + ' fondo ' + w + '×' + h + ' (esperado 1600×900 lateral 16:9)');
    assert(buf.length < 130 * 1024, id + ' fondo pesa ' + buf.length + ' B');
    total += buf.length;
  }
  /* Antes: 2.814.942 B (2,68 MiB) de postales verticales. Ahora debe bajar de 0,6 MiB. */
  assert(total < 600 * 1024, 'peso total fondos V74: ' + total + ' B');
  console.log('  peso total 7 fondos V74: ' + total + ' B');
});

test('fondos V74 en el precache (SCENES de sw.js)', () => {
  const sw = read('sw.js');
  const scenes = sw.match(/const SCENES=\[(.*?)\];/)[1];
  for (const [, src] of FONDOS) assert(scenes.includes('"' + src + '"'), 'fuera de SCENES: ' + src);
  assert(/PRECACHE/.test(sw) && sw.includes('SCENES'), 'sw precachea SCENES');
});

test('focus V74: los 7 tramos entre 0,40 y 0,45; el resto no se mueve', () => {
  const s = read('js/app/guadalajara_scene.js');
  const focus = {};
  for (const m of s.matchAll(/^\s{4}(\w+):\s*\{[^}]*focus: ([\d.]+)/gm)) focus[m[1]] = parseFloat(m[2]);
  for (const [id] of FONDOS) {
    assert(focus[id] >= 0.40 && focus[id] <= 0.45, id + ' focus ' + focus[id]);
  }
  /* Metro/Estación V73/V72 y los de overlay alineado quedan como estaban. */
  assert(focus.metro === 0.45 && focus.anden_tren_ligero === 0.36, 'metro/estación intactos');   // V116: el Metro subterráneo enfoca 0,45 (antes 0,68)
  assert(focus.guadalajara === 0.42 && focus.centro_historico === 0.30 && focus.portales === 0.45, 'overlay intacto; Centro a las torres desde V109');
  assert(focus.azoteas === 0.45 && focus.barranca_verde === 0.45, 'azoteas/barranca intactos');   // V116 «Barranca viva»: 0,42 -> 0,45
});

test('versión 116.1.2 consistente y HTML↔sw sin desajustes', () => {
  assert(C.version === '116.1.2', 'config ' + C.version);
  assert(read('package.json').includes('"version": "116.1.2"'), 'package');
  assert(read('package-lock.json').includes('"version": "116.1.2"'), 'lock');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.1.2'"), 'sw cache');
  const h = Object.fromEntries([...html.matchAll(/(js\/[^"?]+|css\/[^"?]+)\?v=([^"]+)/g)].map((m) => [m[1], m[2]]));
  const code = sw.match(/const CODE=\[(.*?)\];/)[1];
  const s = Object.fromEntries([...code.matchAll(/"([^"?]+)\?v=([^"]+)"/g)].map((m) => [m[1], m[2]]));
  const bad = Object.keys(h).filter((k) => k in s && h[k] !== s[k]);
  assert(bad.length === 0, 'desajustes ?v=: ' + bad.join(','));
  assert(h['js/core/config.js'] === '116.1.2', 'config ?v=' + h['js/core/config.js']);
  assert(h['js/core/levels.js'] === '116.1.2', 'levels ?v=' + h['js/core/levels.js']);   // V116.1: levels.js cambia en la unión
  assert(h['js/app/guadalajara_scene.js'] === '116.1.2', 'gdl ?v=' + h['js/app/guadalajara_scene.js']);
});

let fail = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log('✓ ' + name); }
  catch (e) { fail++; console.log('✗ ' + name + '\n  ' + e.message); }
}
console.log(`\nv74_fondos: ${tests.length - fail}/${tests.length}`);
process.exit(fail ? 1 : 0);
