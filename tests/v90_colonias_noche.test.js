/* V90 · Colonias de noche viva (siguiente peor tras re-auditar 44 capturas con
   luminancia Rec.709 y oscuro = lum < 40: entrada gdl_noche lum 51,3 / 43,4% oscuro,
   centro 59,3; siguiente Plaza entrada 54,5). El apagón se lee como colonia habitada
   sin lavar la noche: cielo violeta, imagen propia levantada solo en este tramo,
   ventanas cálidas escasas, faroles, postes con cables, tinacos, tendedero y calle
   con reflejos. Geometría/enemigos/economía/guardado intactos. */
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

test('apagón declarado y colonia viva acotada a gdl_noche', () => {
  const z = GS.zoneInfo('gdl_noche');
  assert(z.apagon === true && z.night === true && z.hour === 'noche' && z.mark === 'colonias', 'zona ' + JSON.stringify(z));
  assert(GS.zoneInfo('plaza_jacarandas').apagon === false && GS.zoneInfo('zapopan').apagon === false, 'apagón solo en Colonias');
  assert(GS.coloniasViva.markAlpha === 0.48 && GS.coloniasViva.lampUp === 110 && GS.coloniasViva.ground === 'calle_noche',
    'viva ' + JSON.stringify(GS.coloniasViva));
  const scene = read('js/app/guadalajara_scene.js');
  for (const s of ['drawColoniasViva', 'ventanas cálidas escasas', 'Faroles de calle en el horizonte',
    'Postes de luz con cables', 'Tinaco silueta', 'tendedero de colonia', 'calle_noche',
    'reflejo de farol', 'charco con luna', "if (zone.apagon) drawColoniasViva"])
    assert(scene.includes(s), 'identidad colonia: ' + s);
});

test('luz levantada solo en el apagón, noche sin lavar', () => {
  const scene = read('js/app/guadalajara_scene.js');
  assert(scene.includes("zone.apagon ? 'saturate(1.10) brightness(1.72)"), 'imagen del apagón levantada');
  assert(scene.includes("brightness(1.14)"), 'resto de la noche conserva su brillo V84');
  assert(scene.includes("(zone.apagon || zone.plazaViva || zone.zapopanViva) ? 'rgba(255,190,130,0.09)'"), 'velo cálido acotado al apagón, la plaza V91 y Zapopan V92');
  const sky = GS.coloniasViva.sky;
  assert(lum(sky[0]) > 50 && lum(sky[0]) < 80, 'cielo alto sigue noche: lum ' + Math.round(lum(sky[0])));
  assert(lum(sky[3]) > 110, 'horizonte cálido legible: lum ' + Math.round(lum(sky[3])));
  const pal = scene.match(/noche:\s+\{ base: '(#[0-9a-f]{6})'/);
  assert(pal && lum(pal[1]) > 105, 'fachada noche cálida lum ' + (pal && Math.round(lum(pal[1]))));
  assert(scene.includes("(style==='noche'||style==='basilica')?110"), 'farol de colonia (y Zapopan V92) sin recorte en la caché');
});

test('calma congela el pulso y calidad baja degrada', () => {
  const scene = read('js/app/guadalajara_scene.js');
  assert(scene.includes('const calm = !!o.calm'), 'calma llega a la colonia viva');
  assert(scene.includes('const T = calm ? 0 : (o.t || 0)'), 'pulso congelado en calma');
  assert(scene.includes('if (q < 0.62) return;'), 'calidad baja sin postes ni faroles');
  assert(read('js/app/render.js').includes('calm: !!ropt.calm'), 'render pasa calma a drawBand');
});

test('geometría, enemigos, jefe y economía intactos', () => {
  const d = byId('gdl_noche');
  assert(GDL.indexOf(d) === 1, 'tramo 2/14');
  assert(d.boss.kind === 'bat' && d.boss.hp === 3, 'jefe intacto');
  assert(d.shade === 0.07 && d.foeBudget === 12 && d.obstacleBudget === 6, 'presupuestos intactos');
  assert(d.obstacles.includes('spark'), 'cable con corriente sigue siendo el peligro');
  assert(d.file === 'assets/scenes/generated/guadalajara_colonia_noche.webp', 'fondo propio intacto');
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
  assert(h['js/app/render.js'] === '98.0.0' && s['js/app/render.js'] === '98.0.0', '?v= render');
  assert(read('package.json').includes('tests/v90_colonias_noche.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v90_colonias_noche: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
