'use strict';
/* V79 · Zona Cero sincronizado a la V34 standalone dentro de Se me escapó otra vez,
   conservando las 16 fachadas tapatías de V78 y el puente/banner de V77.
   Uso: node tests/v79_zona_cero_v34.test.js */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0, fail = 0;
function test(name, fn) { n++; try { fn(); console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ' · ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assert'); }
const z = read('zona_cero.html');

test('Zona Cero V34 dentro: patrullas/autos/calle, 228 frames Sofía, FUEGO twin-stick', () => {
  assert(z.includes('V34'), 'sin marca V34');
  assert(z.includes("VEH_NAMES=['patrulla'") && z.includes('patrulla_pickup'), 'sin frames de patrullas V34');
  assert(z.includes('streetDecals') && z.includes('get frames(){return 228}'), 'sin calle V34 / 228 frames');
  assert(z.includes('Mantén y arrastra para apuntar y disparar'), 'sin botón FUEGO twin-stick V32');
  assert(z.includes('aimCandidate'), 'sin puntería por peligro V32');
});
test('fachadas tapatías V78 conservadas sobre la V34 (atlas2 16 filas POT (V80), texId 48-63)', () => {
  assert(z.includes('fachadas_guadalajara.webp'), 'carga atlas fachadas');
  assert(z.includes('cv.height=S*4'), 'atlas2 16 filas POT (V80)');
  assert(z.includes('const k=id-48,t=fuente.f.width/4') && z.includes('function losaTex(id)') && !z.includes('15.-floor(id2/4.)'), 'V116.2: cada fachada 48-63 en su propia textura, sin atlas que mezcle vecinas');
  assert(z.includes('48+((Math.abs(row*5') && z.includes("'facade'"), 'frentes por segmento texId 48-63');
  assert(fs.existsSync(path.join(ROOT, 'assets/zona_cero/fachadas_guadalajara.webp')), 'archivo atlas');
  assert(read('sw.js').includes('assets/zona_cero/fachadas_guadalajara.webp'), 'precache');
});
test('puente V77 intacto: banner pequeño, postMessage y guardado separado', () => {
  assert(z.includes('.big-banner{display:none!important}'), 'banner tapa');
  assert(z.includes("parent.postMessage({type:'zona-cero:progress'"), 'sin puente postMessage');
  assert(z.includes('sofia-zona-cero-v16-progress') && z.includes('p.completed'), 'guardado/progreso');
  assert(!z.includes('camion-'), 'toca claves del camión');
});
test('versión 116.3.0 consistente HTML↔sw', () => {
  assert(read('js/core/config.js').includes("version: '116.3.0'"), 'config');
  assert(read('package.json').includes('"version": "116.3.0"'), 'package');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.3.0'") && sw.includes("'zona_cero.html'"), 'sw caché/zona');
  for (const f of ['js/core/config.js', 'js/app/ui.js', 'js/app/main.js', 'js/core/progress.js', 'js/core/game.js', 'css/v65_premium.css']) {
    assert(html.includes(f + '?v=116.3.0') && sw.includes(f + '?v=116.3.0'), 'desajuste ' + f);
  }
});
console.log('\nv79_zona_cero_v34: ' + (n - fail) + '/' + n);
process.exit(fail ? 1 : 0);
