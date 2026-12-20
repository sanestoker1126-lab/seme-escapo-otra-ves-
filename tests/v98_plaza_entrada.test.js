/* V98 · Plaza entrada viva (siguiente tramo peor tras re-auditar 52 capturas
   entrada+mitad con luminancia Rec.709 y oscuro = lum < 40 sobre V97: entrada
   plaza_jacarandas lum 67,7 / 28,9 % oscuro, centro 85,4 —lo peor de gameplay,
   confirmado el candidato de la V97—; luego Colonias entrada 69,1 y Barranca
   entrada 69,9. La Plaza ya tuvo V84/V91/V95, así que se atacó la causa medida
   restante sin repetir: bandas 10–20 % lum 66,0, 30–50 % 72–75 y 80–90 % 70,2
   eran la masa de la imagen propia y del cuerpo plaza sin luz propia, el hito
   Rotonda/Degollado a 0,44, el fade del suelo plaza_noche compartido en 0,30 y
   las ramas de primer plano oscureciendo las esquinas. Imagen levantada solo
   aquí, fachada de plaza iluminada, fuente con chorro entre faroles más
   seguidos, suelo con fade propio, hito 0,52, todo acotado a plaza_jacarandas
   sin lavar la noche. Geometría/enemigos/jefe/economía/guardado intactos;
   Zona Cero V42 y canon Cross intactos. */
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
const scene = read('js/app/guadalajara_scene.js');
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
const lum = (hex) => { const n = parseInt(hex.slice(1), 16);
  return 0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255); };
const GDL = NS.LEVELS.MISSIONS[1].levels;
const byId = (id) => GDL.find((d) => d.id === id);

test('causa restante atacada y acotada a plaza_jacarandas', () => {
  const z = GS.zoneInfo('plaza_jacarandas');
  assert(z.plazaViva === true && z.night === true && z.hour === 'noche' && z.mark === 'plaza', 'sigue plaza de noche');
  assert(GS.plazaViva.markAlpha === 0.52 && GS.plazaViva.groundFade === 0.24
    && GS.plazaViva.cuerpo === '#b294bc' && GS.plazaViva.pie === '#94748c',
    'viva V98 ' + JSON.stringify(GS.plazaViva));
  for (const s of ['Fuente de la plaza entre faroles', 'faroles más seguidos: la plaza final se lee habitada',
    "kind === 'plaza_noche' ? 'rgba(10,8,18,0.24)'",
    "(sc.id === 'gdl_noche' || sc.id === 'plaza_jacarandas') ? 0.34",
    "o.sc.id === 'plaza_jacarandas' ? 0.52"])
    assert(scene.includes(s), 'identidad V98: ' + s);
  // Hermanas vivas intactas: su fade y su hito no se tocaron.
  assert(scene.includes("kind === 'zapopan' ? 'rgba(10,8,18,0.30)'")
    && scene.includes("kind === 'calle_noche' ? 'rgba(10,8,18,0.34)'"), 'fades Zapopan/Colonias intactos');
  assert(scene.includes("o.sc.id === 'gdl_noche' ? 0.48") && scene.includes("o.sc.id === 'zapopan' ? 0.30"),
    'hitos Colonias/Zapopan intactos');
});

test('fachada de plaza iluminada sin lavar la noche', () => {
  const pal = scene.match(/plaza:\s+\{ base: '(#[0-9a-f]{6})', dark: '(#[0-9a-f]{6})'/);
  assert(pal && lum(pal[1]) > 140 && lum(pal[1]) < 165, 'base plaza cálida lum ' + (pal && Math.round(lum(pal[1]))));
  assert(pal && lum(pal[2]) < lum(pal[1]) - 25, 'dark sigue en sombra lum ' + (pal && Math.round(lum(pal[2]))));
  assert(scene.includes("zone.plazaViva ? 'saturate(1.12) brightness(1.62)"), 'imagen de la plaza levantada solo aquí');
  assert(scene.includes('brightness(1.14)'), 'resto de la noche conserva su brillo');
  const sky = GS.plazaViva.sky;
  assert(lum(sky[0]) > 45 && lum(sky[0]) < 70, 'cielo alto sigue noche: lum ' + Math.round(lum(sky[0])));
  const d = byId('plaza_jacarandas');
  assert(d.shade === 0.07, 'shade intacto: no se lavó la noche');
});

test('calma congela el chorro, calidad baja degrada', () => {
  const fn = scene.slice(scene.indexOf('function drawPlazaViva'), scene.indexOf('function drawZapopanViva'));
  assert(fn.includes('const calm = !!o.calm'), 'calma llega a la plaza viva');
  assert(fn.includes('const T = calm ? 0 : (o.t || 0)'), 'pulso/titileo congelados en calma');
  assert(fn.includes('chorro = calm ? 1'), 'chorro de la fuente congelado en calma');
  assert((fn.match(/q >= 0\.72/g) || []).length >= 2, 'calidad baja sin fuente ni banca');
  assert(fn.includes('if (q < 0.62) return;'), 'calidad baja sin guirnalda');
  assert(read('js/app/render.js').includes('calm: !!ropt.calm'), 'render pasa calma a drawBand');
});

test('geometría, enemigos, jefe y economía intactos', () => {
  const d = byId('plaza_jacarandas');
  assert(GDL.indexOf(d) === 13 && d.final === true, 'tramo final 14/14');
  assert(d.boss.kind === 'bravo' && d.boss.hp === 7, 'jefe intacto');
  assert(d.foeBudget === 19 && d.obstacleBudget === 13, 'presupuestos intactos');
  assert(d.file === 'assets/scenes/generated/plaza_jacarandas_noche.webp', 'fondo propio intacto, sin regenerar');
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
  assert(read('package.json').includes('tests/v98_plaza_entrada.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v98_plaza_entrada: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
