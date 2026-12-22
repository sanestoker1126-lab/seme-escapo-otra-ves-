/* V99 · «Pule más aún todo»: auditoría completa de 63 capturas frescas
   (entrada+mitad de las 5 misiones, especiales, Calzada, Cross x3, Puente
   Grande y menú) con luminancia Rec.709 y oscuro = lum < 40 sobre V98.
   Lo más débil por dimensión: menú lum 51,6 (62,7 % oscuro), título Puente
   Grande 56,6, Cross freestyle entrada 66,9 (centro 73,0, lo peor de
   gameplay: masa de tierra oscura), Colonias entrada 68,6, Barranca entrada
   68,9 y Mercado entrada 70,9 (centro 81,2). Mejoras acotadas por dimensión
   sin lavar ninguna hora: tierra freestyle iluminada por reflectores,
   Colonias/Mercado/Barranca con fachada e hito más legibles, menú levantado.
   Geometría/enemigos/jefes/economía/par/guardado intactos; Zona Cero V42 y
   canon Cross intactos. */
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
  vm.runInContext(read('js/app/motocross_render.js'), ctx, { filename: 'motocross_render.js' });
  return ctx.CAMION;
}
const NS = loadCore(), C = NS.CONFIG, GS = NS.GdlScene;
const scene = read('js/app/guadalajara_scene.js');
const cross = read('js/app/motocross_render.js');
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
const lum = (hex) => { const n = parseInt(hex.slice(1), 16);
  return 0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255); };

test('Cross freestyle: parque nocturno iluminado, tierra legible sin lavar la noche', () => {
  const pal = NS.MotocrossRender.PALETTES.twilight;
  assert(pal.floodlights === true, 'freestyle sigue nocturno con reflectores');
  assert(pal.dirtTop === '#e0955c' && pal.dirtMid === '#9a4e28' && pal.dirtDeep === '#47220f',
    'tierra V99 ' + JSON.stringify(pal));
  assert(lum(pal.dirtDeep) < 45, 'fondo de tierra sigue en sombra lum ' + Math.round(lum(pal.dirtDeep)));
  assert(pal.tint === 'rgba(26,34,78,0.45)', 'velo nocturno reducido, no lavado');
  assert(cross.includes('Charcos de luz de los reflectores'), 'charcos de luz declarados');
  assert(cross.includes('pal.floodlights && fxQual >= 0.62'), 'calidad baja los omite');
  // Hermanas Cross intactas.
  assert(NS.MotocrossRender.PALETTES.afternoon.dirtTop === '#eba45b', 'lomas intacta');
  assert(NS.MotocrossRender.PALETTES.sunset.dirtTop === '#e88b4e', 'cañón intacto');
});

test('Colonias/Mercado/Barranca: fachada e hito legibles, horas intactas', () => {
  assert(GS.coloniasViva.markAlpha === 0 && GS.coloniasViva.groundFade === 0.30
    && GS.coloniasViva.cuerpo === '#a8899c', 'colonias V99 ' + JSON.stringify(GS.coloniasViva));
  const z = GS.zoneInfo('gdl_noche');
  assert(z.night === true && z.apagon === true && z.hour === 'noche', 'sigue apagón de noche');
  assert(scene.includes("kind === 'calle_noche' ? 'rgba(10,8,18,0.30)'"), 'fade colonias');
  const mer = scene.match(/mercado:\s+\{ base: '(#[0-9a-f]{6})', dark: '(#[0-9a-f]{6})'/);
  assert(mer && mer[1] === '#c48f70' && lum(mer[2]) < lum(mer[1]) - 20, 'puesto de mercado legible');
  assert(scene.includes("mercado: '#5f4a40'"), 'suelo mercado');
  const bar = scene.match(/barranca: \{ base: '(#[0-9a-f]{6})', dark: '(#[0-9a-f]{6})'/);
  assert(bar && bar[1] === '#6e5a44' && lum(bar[2]) < lum(bar[1]) - 15, 'pared de barranca legible V111');
  // Hermanas vivas intactas.
  assert(GS.plazaViva.markAlpha === 0 && GS.plazaViva.groundFade === 0.24, 'plaza intacta');
  assert(scene.includes("kind === 'zapopan' ? 'rgba(10,8,18,0.30)'"), 'zapopan intacto');
});

test('menú legible sin perder identidad', () => {
  const css = read('css/release_visual.css');
  assert(css.includes('linear-gradient(145deg,#1e3349,#152539 54%,#142335)'), 'panel menú levantado');
  assert(css.includes('#09142208 4%,#09142226 38%,#091422e0 100%'), 'tarjetas de mundo legibles');
});

test('geometría, enemigos, jefes, economía y par intactos', () => {
  const GDL = NS.LEVELS.MISSIONS[1].levels;
  const byId = (id) => GDL.find((d) => d.id === id);
  for (const id of ['gdl_noche', 'mercado_tapatio', 'barranca_verde']) {
    const d = byId(id);
    assert(d && d.map.surfaces.length > 0 && d.boss && d.foeBudget > 0, id + ' intacto');
  }
  const tracks = NS.Motocross && NS.Motocross.TRACKS;
  if (tracks) assert(tracks.map((t) => t.parTime).join(',') === '11,14,16', 'par Cross intacto');
});

test('versión 116.1.0 consistente y HTML<->sw sin desajustes', () => {
  assert(C.version === '116.1.0' && /v116/.test(C.build), 'config ' + C.version + ' ' + C.build);
  assert(read('package.json').includes('"version": "116.1.0"'), 'package');
  assert(read('package-lock.json').includes('"version": "116.1.0"'), 'lock');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.1.0'"), 'sw cache');
  const grab = (txt) => Object.fromEntries([...txt.matchAll(/"?(js\/[^"?]+\.js)\?v=([0-9.]+)"?/g)].map((m) => [m[1], m[2]]));
  const h = grab(html), s = grab(sw);
  for (const f of Object.keys(h)) if (s[f]) assert(h[f] === s[f], 'HTML<->sw ' + f + ' ' + h[f] + '/' + s[f]);
  assert(read('package.json').includes('tests/v99_pulido_total.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v99_pulido_total: ' + pass + '/' + tests.length);
process.exit(fail ? 1 : 0);
