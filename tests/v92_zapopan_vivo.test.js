/* V92 · Zapopan vivo al anochecer (siguiente peor tras re-auditar 48 capturas
   entrada+mitad con luminancia Rec.709 y oscuro = lum < 40: entrada Zapopan
   lum 62,7 / 35,6% oscuro, centro 80,2, mitad 69,3; siguiente Metro mitad 63,0).
   La Plaza de las Américas se lee como plaza de fiesta frente a la Basílica sin
   lavar el anochecer: cielo violeta-rosa, imagen propia levantada solo en este
   tramo, Basílica legible, Arcos de Zapopan, faroles con papel picado, bancas
   y suelo zapopan de cantera rosada. Geometría/enemigos/economía/guardado intactos. */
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

test('zapopan vivo declarado y acotado a zapopan', () => {
  const z = GS.zoneInfo('zapopan');
  assert(z.zapopanViva === true && z.night === true && z.hour === 'anochecer' && z.mark === 'basilica', 'zona ' + JSON.stringify(z));
  assert(GS.zoneInfo('gdl_noche').zapopanViva === false && GS.zoneInfo('plaza_jacarandas').zapopanViva === false, 'zapopan vivo solo en Zapopan');
  assert(GS.zapopanViva.markAlpha === 0.30 && GS.zapopanViva.ground === 'zapopan',
    'vivo ' + JSON.stringify(GS.zapopanViva));
  const scene = read('js/app/guadalajara_scene.js');
  for (const s of ['drawZapopanViva', 'Arcos de Zapopan', 'Papel picado de fiesta entre faroles',
    'Banca de plaza en el horizonte', 'Faroles clásicos de plaza', "ground: 'zapopan'",
    'cantera rosada de la Plaza de las Américas', 'if (zone.zapopanViva) drawZapopanViva'])
    assert(scene.includes(s), 'identidad zapopan: ' + s);
});

test('luz levantada solo en Zapopan, anochecer sin lavar', () => {
  const scene = read('js/app/guadalajara_scene.js');
  assert(scene.includes("zone.zapopanViva ? 'saturate(1.10) brightness(1.40)"), 'imagen de Zapopan levantada');
  assert(scene.includes('brightness(1.14)'), 'resto de la noche conserva su brillo V84');
  assert(scene.includes('brightness(1.72)') && scene.includes('brightness(1.62)'), 'Colonias V90 y Plaza conservan su levantamiento');
  const sky = GS.zapopanViva.sky;
  assert(lum(sky[0]) > 45 && lum(sky[0]) < 80, 'cielo alto sigue anochecer: lum ' + Math.round(lum(sky[0])));
  assert(lum(sky[3]) > 125, 'horizonte rosa legible: lum ' + Math.round(lum(sky[3])));
  const pal = scene.match(/basilica:\s+\{ base: '(#[0-9a-f]{6})'/);
  assert(pal && lum(pal[1]) > 130, 'cantera rosada basílica lum ' + (pal && Math.round(lum(pal[1]))));
});

test('calma congela pulso y papel, calidad baja degrada', () => {
  const scene = read('js/app/guadalajara_scene.js');
  const fn = scene.slice(scene.indexOf('function drawZapopanViva'), scene.indexOf('/** Fondo completo'));
  assert(fn.includes('const calm = !!o.calm'), 'calma llega a Zapopan vivo');
  assert(fn.includes('const T = calm ? 0 : (o.t || 0)'), 'pulso y papel congelados en calma');
  assert(fn.includes('if (q < 0.62) return;'), 'calidad baja sin papel picado');
  assert(read('js/app/render.js').includes('calm: !!ropt.calm'), 'render pasa calma a drawBand');
});

test('geometría, enemigos, jefe y economía intactos', () => {
  const d = byId('zapopan');
  assert(GDL.indexOf(d) === 5, 'tramo 6/14');
  assert(d.boss.kind === 'bravo' && d.boss.hp === 5, 'jefe intacto');
  assert(d.shade === 0.07 && d.foeBudget === 15 && d.obstacleBudget === 10, 'presupuestos intactos');
  assert(d.file === 'assets/scenes/generated/zapopan_basilica_noche.webp', 'fondo propio intacto');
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
  assert(read('package.json').includes('tests/v92_zapopan_vivo.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v92_zapopan_vivo: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
