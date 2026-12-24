/* V96 · Patio de la secundaria vivo de noche (siguiente tramo peor tras
   re-auditar 50 capturas entrada+mitad con luminancia Rec.709 y oscuro =
   lum < 40 sobre V95: Colonias entrada y Escuela vecina entrada empatadas
   en lum, vecina con el centro jugable mas bajo y la mitad mas baja de los
   candidatos; Colonias ya tuvo V90+V95. Diagnostico por bandas y causa:
   triple velo apilado sobre la lamina pintada de dia (grado nocturno
   multiply+wash+cielo, vineta escuela 0,42 y velo inferior 0,18, los mas
   fuertes del juego) dejaba la fachada baja de la entrada casi negra.
   Causa atacada sin regenerar la escena ni romper capas: velos de escuela
   suavizados (causa compartida medida en escuela/ruinas) y luz de posada
   propia del patio (reflectores calidos + guirnalda de focos) tras la ruta,
   acotada a escuela_vecina. Geometria/enemigos/jefe/economia/guardado
   intactos; Zona Cero V42 y canon Cross intactos. */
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
  return ctx.CAMION;
}
const NS = loadCore(), C = NS.CONFIG;
const render = read('js/app/render.js');
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
const SEQ = NS.LEVELS.LEVEL_SEQUENCE;
const byId = (id) => SEQ.find((d) => d.id === id);

test('patio vivo declarado y acotado a escuela_vecina', () => {
  assert(render.includes("const PATIO_VIVO = { scene: 'escuela_vecina'"), 'config patio vivo');
  assert(render.includes('function drawPatioVivo(G, V)'), 'funcion patio vivo');
  assert(render.includes("G.world.scenes.find((s) => s.id === PATIO_VIVO.scene)"), 'acotado por id de escena');
  assert(render.includes('patioVivo: PATIO_VIVO'), 'exportado para QA');
  for (const s of ['reflectores calidos del patio', 'guirnalda de focos de la posada'])
    assert(render.includes(s), 'identidad patio: ' + s);
});

test('velos de escuela suavizados sin lavar la noche', () => {
  assert(render.includes("const NIGHT_GRADE = { mul: '#aab8e2', wash: '#0b1532', a: 0.06, sky: 0.16 }"), 'grado nocturno V96/V111');
  assert(render.includes("escuela:     { vig: '#050c18', vigA: 0.30, top: '#ffe7ad', topA: 0.09, bot: '#0a1730', botA: 0.10 }"), 'vineta escuela V96');
  assert(!render.includes('vigA: 0.42'), 'fuera la vineta 0,42, la mas fuerte del juego');
  const d = byId('escuela_vecina');
  assert(d.night === true && d.shade === 0.17, 'sigue noche: shade intacto');
});

test('calma congela el pulso, calidad baja degrada', () => {
  const fn = render.slice(render.indexOf('function drawPatioVivo'), render.indexOf('function backdropUrls'));
  assert(fn.includes('const calm = !!ropt.calm'), 'calma llega al patio');
  assert(fn.includes('const T = calm ? 0 : (G.world.t || 0)'), 'pulso congelado en calma');
  assert(fn.includes('if (qScale >= 0.62 || horno)'), 'sin guirnalda en calidad baja');
  assert(fn.includes("ctx.globalCompositeOperation = 'screen'"), 'luz tras la ruta, sin piso falso');
});

test('geometría, enemigos, jefe y economía intactos', () => {
  const d = byId('escuela_vecina');
  assert(SEQ.indexOf(d) === 2, 'tercer tramo de la secuencia');
  assert(d.boss.kind === 'chile' && d.boss.hp === 4, 'jefe intacto');
  assert(d.foeBudget === 16, 'presupuesto intacto: ' + d.foeBudget);
  assert(d.file === 'assets/scenes/school_pro/02_patio_escolar.webp', 'lamina intacta, sin regenerar');
  assert(d.map.surfaces.length > 0 && d.map.surfaces.some((s) => s.start) && d.map.surfaces.some((s) => s.exit),
    'superficies trazadas con inicio/salida: ' + d.map.surfaces.length);
});

test('versión 116.3.0 consistente y HTML<->sw sin desajustes', () => {
  assert(C.version === '116.3.0' && /v116/.test(C.build), 'config ' + C.version + ' ' + C.build);
  assert(read('package.json').includes('"version": "116.3.0"'), 'package');
  assert(read('package-lock.json').includes('"version": "116.3.0"'), 'lock');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.3.0'"), 'sw cache');
  const grab = (txt) => Object.fromEntries([...txt.matchAll(/"?(js\/[^"?]+\.js)\?v=([0-9.]+)"?/g)].map((m) => [m[1], m[2]]));
  const h = grab(html), s = grab(sw);
  for (const f of Object.keys(h)) if (s[f]) assert(h[f] === s[f], 'HTML<->sw ' + f + ' ' + h[f] + '/' + s[f]);
  assert(h['js/app/render.js'] === '116.3.0' && s['js/app/render.js'] === '116.3.0', '?v= render renovado');
  assert(read('package.json').includes('tests/v96_patio_vecina.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v96_patio_vecina: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
