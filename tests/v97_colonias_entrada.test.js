/* V97 · Colonias entrada viva (siguiente tramo peor tras re-auditar 52 capturas
   entrada+mitad con luminancia Rec.709 y oscuro = lum < 40 sobre V96: entrada
   gdl_noche lum 66,0 / 29,5 % oscuro, centro 81,6 —lo peor de gameplay; la
   captura Cross "mitad" cayó en el panel de meta y se excluyó—; luego Plaza
   entrada 67,7 y Barranca entrada 69,9. Colonias ya tuvo V90 (colonia viva) y
   el suelo vivo de V95, así que se atacó la causa medida restante sin repetir:
   la masa del cuerpo noche (base lum 113) ocupaba las bandas 10-30 % y 80-90 %,
   el fade del suelo calle_noche seguía en 0,55 (el más fuerte de las zonas
   vivas; Plaza/Zapopan 0,30 desde V95), la banda alta no tenía luz propia y las
   ramas de primer plano oscurecían las esquinas. Fachada de colonia cálida,
   focos de posada entre postes, faroles/ventanas más presentes, suelo con
   reflejos y fade suave, hito 0,48, todo acotado a gdl_noche sin lavar el
   apagón. Geometría/enemigos/jefe/economía/guardado intactos; Zona Cero V42 y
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

test('causa restante atacada y acotada a gdl_noche', () => {
  const z = GS.zoneInfo('gdl_noche');
  assert(z.apagon === true && z.night === true && z.hour === 'noche', 'sigue apagón de noche');
  assert(GS.coloniasViva.markAlpha === 0.48 && GS.coloniasViva.groundFade === 0.34
    && GS.coloniasViva.cuerpo === '#9d7f92', 'viva V97 ' + JSON.stringify(GS.coloniasViva));
  for (const s of ['Focos de la posada entre postes', 'luz de farol subiendo por la fachada de la colonia',
    "kind === 'calle_noche' ? 'rgba(10,8,18,0.34)'", "(sc.id === 'gdl_noche' || sc.id === 'plaza_jacarandas') ? 0.34",
    "o.sc.id === 'gdl_noche' ? 0.48"])
    assert(scene.includes(s), 'identidad V97: ' + s);
  assert(!scene.includes("kind === 'calle_noche' ? 'rgba(10,8,18,0.55)'"), 'fuera el fade 0,55, el más fuerte de las vivas');
  // Hermanas vivas intactas: su fade y su hito no se tocaron.
  assert(scene.includes("kind === 'zapopan' ? 'rgba(10,8,18,0.30)'"), 'fade Zapopan intacto (Plaza con fade propio V98)');
  assert(scene.includes("o.sc.id === 'plaza_jacarandas' ? 0.52") && scene.includes("o.sc.id === 'zapopan' ? 0.30"),
    'hito Plaza V98 y Zapopan intacto');
});

test('fachada cálida legible sin lavar el apagón', () => {
  const pal = scene.match(/noche:\s+\{ base: '(#[0-9a-f]{6})', dark: '(#[0-9a-f]{6})'/);
  assert(pal && lum(pal[1]) > 125 && lum(pal[1]) < 150, 'base noche cálida lum ' + (pal && Math.round(lum(pal[1]))));
  assert(pal && lum(pal[2]) < lum(pal[1]) - 30, 'dark sigue en sombra lum ' + (pal && Math.round(lum(pal[2]))));
  assert(scene.includes("zone.apagon ? 'saturate(1.10) brightness(1.72)"), 'imagen del apagón levantada solo aquí');
  assert(scene.includes('brightness(1.14)'), 'resto de la noche conserva su brillo');
  const sky = GS.coloniasViva.sky;
  assert(lum(sky[0]) > 50 && lum(sky[0]) < 80, 'cielo alto sigue noche: lum ' + Math.round(lum(sky[0])));
  const d = byId('gdl_noche');
  assert(d.shade === 0.07, 'shade intacto: no se lavó la noche');
});

test('calma congela el titileo, calidad baja degrada', () => {
  const fn = scene.slice(scene.indexOf('function drawColoniasViva'), scene.indexOf('function drawPlazaViva'));
  assert(fn.includes('const calm = !!o.calm'), 'calma llega a la colonia viva');
  assert(fn.includes('const T = calm ? 0 : (o.t || 0)'), 'pulso/titileo congelados en calma');
  assert(fn.includes('if (q < 0.62) return;'), 'calidad baja sin postes/focos/faroles');
  assert(fn.includes('Focos de la posada entre postes'), 'focos tras la guarda de calidad');
  assert(read('js/app/render.js').includes('calm: !!ropt.calm'), 'render pasa calma a drawBand');
});

test('geometría, enemigos, jefe y economía intactos', () => {
  const d = byId('gdl_noche');
  assert(GDL.indexOf(d) === 1, 'tramo 2/14');
  assert(d.boss.kind === 'bat' && d.boss.hp === 3, 'jefe intacto');
  assert(d.foeBudget === 12 && d.obstacleBudget === 6, 'presupuestos intactos');
  assert(d.obstacles.includes('spark'), 'cable con corriente sigue siendo el peligro');
  assert(d.file === 'assets/scenes/generated/guadalajara_colonia_noche.webp', 'fondo propio intacto, sin regenerar');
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
  assert(read('package.json').includes('tests/v97_colonias_entrada.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v97_colonias_entrada: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
