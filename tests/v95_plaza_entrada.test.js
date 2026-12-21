/* V95 · Plaza de las Jacarandas entrada viva (siguiente tramo peor tras
   re-auditar 50 capturas entrada+mitad con luminancia Rec.709 y oscuro =
   lum < 40 sobre V94: entrada Plaza lum 65,2 / 31,5 % oscuro, centro 82,3,
   lo peor; mitad 75,2. Diagnóstico por bandas: el pie (14 % inferior) lum
   34,6 con 69 % oscuro —la franja de suelo iba a alfa 0,34 en la entrada—,
   la losa superior grisácea, la banda de copas oscura y el hito tapado.
   Causa atacada sin repetir la V91: suelo vivo presente desde la entrada en
   Colonias/Plaza/Zapopan (causa compartida, acotada), copas con filo de luz,
   guirnalda alta y bajo cornisa, faroles más altos, cantera cálida y
   Rotonda/Degollado 0,44. Geometría/enemigos/jefe/economía/guardado intactos. */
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

test('plaza entrada viva declarada y acotada a plaza_jacarandas', () => {
  const z = GS.zoneInfo('plaza_jacarandas');
  assert(z.plazaViva === true && z.night === true && z.hour === 'noche' && z.mark === 'plaza', 'zona ' + JSON.stringify(z));
  assert(GS.zoneInfo('gdl_noche').plazaViva === false && GS.zoneInfo('zapopan').plazaViva === false, 'plaza viva solo en Plaza');
  assert(GS.plazaViva.markAlpha === 0 && GS.plazaViva.ground === 'plaza_noche', 'hito menos tapado ' + JSON.stringify(GS.plazaViva));
  const scene = read('js/app/guadalajara_scene.js');
  for (const s of ['Copas de jacaranda con filo de luz', 'Guirnalda alta de la plaza',
    'Guirnalda de focos bajo la cornisa', 'farol mas alto: la guirnalda se ve en la entrada',
    'reflejo de farol en el adoquin de la plaza', 'fachada de plaza iluminada'])
    assert(scene.includes(s), 'identidad plaza entrada: ' + s);
});

test('pie legible sin piso falso y noche sin lavar', () => {
  assert(lum(GS.plazaViva.pie) > 105 && lum(GS.plazaViva.pie) < 135, 'adoquín lila lum ' + Math.round(lum(GS.plazaViva.pie)));
  assert(lum(GS.plazaViva.cuerpo) > 135 && lum(GS.plazaViva.cuerpo) < 165, 'cantera cálida lum ' + Math.round(lum(GS.plazaViva.cuerpo)));
  const sky = GS.plazaViva.sky;
  assert(lum(sky[0]) < 70, 'cielo sigue noche: lum ' + Math.round(lum(sky[0])));
  const scene = read('js/app/guadalajara_scene.js');
  assert(scene.includes('const viva = zone.apagon || zone.plazaViva || zone.zapopanViva;'), 'causa compartida acotada a zonas vivas');
  assert(scene.includes('alpha * (viva ? 0.80 + prog * 0.16 : 0.34 + prog * 0.40)'), 'suelo vivo desde la entrada, resto intacto');
  assert(scene.includes("kind === 'calle_noche' ? 'rgba(10,8,18,0.30)'"), 'pie de Colonias entra suave');
  assert(scene.includes("zone.plazaViva ? 'saturate(1.12) brightness(1.62)"), 'imagen propia levantada V98 sin lavar la noche');
});

test('calma congela pulso, calidad baja degrada', () => {
  const scene = read('js/app/guadalajara_scene.js');
  const fn = scene.slice(scene.indexOf('function drawPlazaViva'), scene.indexOf('/** Fondo completo'));
  assert(fn.includes('const calm = !!o.calm'), 'calma llega a la plaza viva');
  assert(fn.includes('const T = calm ? 0 : (o.t || 0)'), 'pulso congelado en calma');
  assert((fn.match(/q >= 0\.62/g) || []).length >= 3, 'calidad baja sin copas/guirnalda alta/pétalos');
  assert(scene.includes('bw > 260 && depth > 80 && q >= 0.72'), 'guirnalda de cornisa solo con calidad');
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

test('versión 113.0.0 consistente y HTML<->sw sin desajustes', () => {
  assert(C.version === '113.0.0' && /v113/.test(C.build), 'config ' + C.version + ' ' + C.build);
  assert(read('package.json').includes('"version": "113.0.0"'), 'package');
  assert(read('package-lock.json').includes('"version": "113.0.0"'), 'lock');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '113.0.0'"), 'sw cache');
  const grab = (txt) => Object.fromEntries([...txt.matchAll(/"?(js\/[^"?]+\.js)\?v=([0-9.]+)"?/g)].map((m) => [m[1], m[2]]));
  const h = grab(html), s = grab(sw);
  for (const f of Object.keys(h)) if (s[f]) assert(h[f] === s[f], 'HTML<->sw ' + f + ' ' + h[f] + '/' + s[f]);
  assert(h['js/app/guadalajara_scene.js'] === '113.0.0' && s['js/app/guadalajara_scene.js'] === '113.0.0', '?v= guadalajara_scene renovado');
  assert(read('package.json').includes('tests/v95_plaza_entrada.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v95_plaza_entrada: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
