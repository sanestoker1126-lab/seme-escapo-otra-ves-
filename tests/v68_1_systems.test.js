'use strict';
/* V68.1 · Franja lateral de Guadalajara: la capa media rica existe, se dibuja en drawBand
   y la versión es consistente. Sin gameplay: solo fondo procedural de la misión Guadalajara. */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const tests = []; const test = (n, fn) => tests.push({ n, fn });
const assert = (c, m) => { if (!c) throw new Error(m); };

test('capa media midSprite con variantes por zona', () => {
  const s = read('js/app/guadalajara_scene.js');
  assert(s.includes('function midSprite(kind)'), 'midSprite');
  assert(s.includes("key.startsWith('mid:')"), 'mosaico envuelto en x');
  for (const k of ["'trees'", "'cliff'", "'columns'", "'arches'", "'awnings'", "'roofs'"])
    assert(s.includes(k), 'variante ' + k);
});
test('drawBand V71: imagen propia principal, sin papel tapiz de fachadas a todo el alto', () => {
  const s = read('js/app/guadalajara_scene.js');
  assert(s.includes('processedImage(o.image'), 'imagen propia procesada como capa principal');   // V72: la estación usa elevación lateral (own:false)
  assert(!s.includes('drawTile(ctx, midSprite('), 'la capa media ya no tapa cielo/hito');
  assert(s.includes('drawTile(ctx, groundSprite(zone.ground)'), 'suelo de zona cacheado');
  assert(s.includes('zone.night'), 'noche real por zona');
});
test('versión 98.0.0 consistente (V75)', () => {
  assert(read('js/core/config.js').includes("version: '98.0.0'"), 'config');
  assert(read('package.json').includes('"version": "98.0.0"'), 'package');
  assert(read('sw.js').includes("CACHE_PREFIX + '98.0.0'"), 'sw cache');
  const html = read('Se_Me_Fue_El_Camion.html'), sw = read('sw.js');
  for (const f of ['js/core/config.js?v=98.0.0', 'js/app/guadalajara_scene.js?v=98.0.0']) {
    assert(html.includes(f), 'html ' + f); assert(sw.includes(f), 'sw ' + f);
  }
});
let fail = 0;
for (const t of tests) { try { t.fn(); console.log('ok -', t.n); } catch (e) { fail++; console.log('FAIL -', t.n, ':', e.message); } }
console.log((tests.length - fail) + '/' + tests.length + ' v68_1_systems');
process.exit(fail ? 1 : 0);
