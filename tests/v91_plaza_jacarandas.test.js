/* V91 · Plaza de las Jacarandas viva de noche (siguiente peor tras re-auditar 48
   capturas entrada+mitad con luminancia Rec.709 y oscuro = lum < 40: entrada plaza
   lum 56,0 / 42,4% oscuro, mitad 59,8 / 35,5%; siguiente Zapopan entrada 62,7).
   La plaza final se lee como plaza tapatía habitada sin lavar la noche: cielo
   violeta, imagen propia levantada solo en este tramo, Rotonda/Degollado legibles,
   faroles con guirnalda de focos, bancas, pétalos cayendo y suelo plaza_noche.
   Geometría/enemigos/economía/guardado intactos. */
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
const NS = loadCore(), C = NS.CONFIG, GS = NS.GdlScene;
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
const lum = (hex) => { const n = parseInt(hex.slice(1), 16);
  return 0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255); };
const GDL = NS.LEVELS.MISSIONS[1].levels;
const byId = (id) => GDL.find((d) => d.id === id);

test('plaza viva declarada y acotada a plaza_jacarandas', () => {
  const z = GS.zoneInfo('plaza_jacarandas');
  assert(z.plazaViva === true && z.night === true && z.hour === 'noche' && z.mark === 'plaza', 'zona ' + JSON.stringify(z));
  assert(GS.zoneInfo('gdl_noche').plazaViva === false && GS.zoneInfo('zapopan').plazaViva === false, 'plaza viva solo en Plaza');
  assert(GS.plazaViva.markAlpha === 0.52 && GS.plazaViva.ground === 'plaza_noche',
    'viva ' + JSON.stringify(GS.plazaViva));
  const scene = read('js/app/guadalajara_scene.js');
  for (const s of ['drawPlazaViva', 'Faroles clásicos de plaza', 'Guirnalda de focos entre faroles',
    'Banca de plaza en el horizonte', 'Pétalos de jacaranda cayendo', 'plaza_noche',
    'alfombra de pétalos de jacaranda', "if (zone.plazaViva) drawPlazaViva"])
    assert(scene.includes(s), 'identidad plaza: ' + s);
});

test('luz levantada solo en la plaza, noche sin lavar', () => {
  const scene = read('js/app/guadalajara_scene.js');
  assert(scene.includes("zone.plazaViva ? 'saturate(1.12) brightness(1.62)"), 'imagen de la plaza levantada');
  assert(scene.includes("brightness(1.14)"), 'resto de la noche conserva su brillo V84');
  assert(scene.includes("brightness(1.72)"), 'apagón Colonias conserva su levantamiento V90');
  const sky = GS.plazaViva.sky;
  assert(lum(sky[0]) > 45 && lum(sky[0]) < 80, 'cielo alto sigue noche: lum ' + Math.round(lum(sky[0])));
  assert(lum(sky[3]) > 105, 'horizonte cálido legible: lum ' + Math.round(lum(sky[3])));
  const pal = scene.match(/plaza:\s+\{ base: '(#[0-9a-f]{6})'/);
  assert(pal && lum(pal[1]) > 120, 'cantera lila plaza lum ' + (pal && Math.round(lum(pal[1]))));
});

test('calma congela pulso y pétalos, calidad baja degrada', () => {
  const scene = read('js/app/guadalajara_scene.js');
  const fn = scene.slice(scene.indexOf('function drawPlazaViva'), scene.indexOf('/** Fondo completo'));
  assert(fn.includes('const calm = !!o.calm'), 'calma llega a la plaza viva');
  assert(fn.includes('const T = calm ? 0 : (o.t || 0)'), 'pulso y pétalos congelados en calma');
  assert(fn.includes('if (q < 0.62) return;'), 'calidad baja sin guirnalda');
  assert(read('js/app/render.js').includes('calm: !!ropt.calm'), 'render pasa calma a drawBand');
});

test('geometría, enemigos, jefe y economía intactos', () => {
  const d = byId('plaza_jacarandas');
  assert(GDL.indexOf(d) === 13 && d.final === true, 'tramo final 14/14');
  assert(d.boss.kind === 'bravo' && d.boss.hp === 7, 'jefe intacto');
  assert(d.shade === 0.07 && d.foeBudget === 19 && d.obstacleBudget === 13, 'presupuestos intactos');
  assert(d.file === 'assets/scenes/generated/plaza_jacarandas_noche.webp', 'fondo propio intacto');
  assert(d.map.surfaces.length > 0 && d.map.surfaces.some((s) => s.start) && d.map.surfaces.some((s) => s.exit),
    'superficies trazadas con inicio/salida: ' + d.map.surfaces.length);
});

test('versión 98.0.0 consistente y HTML<->sw sin desajustes', () => {
  assert(C.version === '98.0.0' && /v98/.test(C.build), 'config ' + C.version + ' ' + C.build);
  assert(read('package.json').includes('"version": "98.0.0"'), 'package');
  assert(read('package-lock.json').includes('"version": "98.0.0"'), 'lock');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '98.0.0'"), 'sw cache');
  const grab = (txt) => Object.fromEntries([...txt.matchAll(/"?(js\/[^"?]+\.js)\?v=([0-9.]+)"?/g)].map((m) => [m[1], m[2]]));
  const h = grab(html), s = grab(sw);
  for (const f of Object.keys(h)) if (s[f]) assert(h[f] === s[f], 'HTML<->sw ' + f + ' ' + h[f] + '/' + s[f]);
  assert(h['js/app/guadalajara_scene.js'] === '98.0.0' && s['js/app/guadalajara_scene.js'] === '98.0.0', '?v= guadalajara_scene renovado');
  assert(read('package.json').includes('tests/v91_plaza_jacarandas.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v91_plaza_jacarandas: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
