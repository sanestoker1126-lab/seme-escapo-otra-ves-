'use strict';
/* V80 · Zona Cero sincronizado a la V38 standalone dentro de Se me escapó otra vez:
   estructura/fachadas por nivel (V35-V37), jefes y modos extra (V38), fachadas
   tapatías V78 solo donde encajan (colonial/casa) con atlas POT, puente V77.
   Uso: node tests/v80_zona_cero_v38.test.js */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0, fail = 0;
function test(name, fn) { n++; try { fn(); console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ' · ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assert'); }
const z = read('zona_cero.html');

test('Zona Cero V38+ dentro (hoy V42): título, jefes por zona y modos extra', () => {
  assert(/<title>Calle infectada · Sofía, Zona cero — Área Metropolitana V(38|39|40|41|42)<\/title>/.test(z), 'sin título V38+');
  for (const boss of ['El Campanero de la Catedral', 'La Patrona del Mercado', 'El Maquinista de la Calzada',
    'El Rey del Neón', 'La Guardiana de la Glorieta', 'El Alfarero del Parián', 'El Señor del Cerro de la Reina']) {
    assert(z.includes(boss), 'sin jefe ' + boss);
  }
  assert(z.includes('EXTRA_MODES') && z.includes('Supervivencia infinita') && z.includes('Contrarreloj') && z.includes('Solo a golpes'), 'sin modos extra');
  assert(z.includes("progress.bosses") && z.includes('progress.modes.survival') && z.includes('progress.modes.timeattack') && z.includes('progress.modes.melee'), 'registro jefes/récords');
});
test('estructura y fachadas por nivel V35-V37 dentro', () => {
  assert(z.includes('LEVEL_STRUCTURE') && z.includes('LEVEL_FACADE') && z.includes('LEVEL_IDENTITY'), 'sin tablas por nivel');
  assert(z.includes('glorietaCenterNear') && z.includes("kind:'andador'") || z.includes('andador'), 'sin estructura propia');
  for (const kind of ["kind:'colonial'", "kind:'nave'", "kind:'avenida'", "kind:'hotel'", "kind:'glorieta'", "kind:'casa'", "kind:'taller'"]) {
    assert(z.includes(kind), 'sin fachada ' + kind);
  }
});
test('fachadas tapatías V78 solo colonial/casa, atlas POT 16 filas', () => {
  assert(z.includes('fachadas_guadalajara.webp'), 'carga atlas fachadas');
  assert(z.includes('cv.height=S*4'), 'atlas2 no POT 16 filas');
  assert(z.includes('const k=id-48,t=fuente.f.width/4') && z.includes('function losaTex(id)') && !z.includes('15.-floor(id2/4.)'), 'V116.2: cada fachada 48-63 en su propia textura, sin atlas que mezcle vecinas');
  assert(z.includes("fc.kind==='colonial'||fc.kind==='casa'"), 'frente no selectivo');
  assert(z.includes('48+((Math.abs(row*5'), 'frentes texId 48-63');
  assert(fs.existsSync(path.join(ROOT, 'assets/zona_cero/fachadas_guadalajara.webp')), 'archivo atlas');
  assert(read('sw.js').includes('assets/zona_cero/fachadas_guadalajara.webp'), 'precache');
});
test('puente V77 intacto: banner pequeño, postMessage, guardado separado y migración', () => {
  assert(z.includes('.big-banner{display:none!important}'), 'banner tapa');
  assert(z.includes("parent.postMessage({type:'zona-cero:progress'"), 'sin puente postMessage');
  assert(z.includes("PROGRESS_KEY='sofia-zona-cero-v16-progress'") && z.includes('p.completed'), 'guardado/progreso');
  assert(z.includes('defaultProgress()') && z.includes('bosses:[false,false,false,false,false,false,false]'), 'migración jefes');
  assert(!z.includes('camion-'), 'toca claves del camión');
  const ui = read('js/app/ui.js'), main = read('js/app/main.js');
  assert(ui.includes('PASA LA CALZADA · ATRÁPAME') && ui.includes('cada una con su jefe'), 'candado/descripción');
  assert(main.includes('e.source !== zonaFrame.contentWindow'), 'postMessage sin verificar origen');
});
test('versión 116.4.0 consistente HTML↔sw', () => {
  assert(read('js/core/config.js').includes("version: '116.4.0'"), 'config');
  assert(read('package.json').includes('"version": "116.4.0"'), 'package');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.4.0'") && sw.includes("'zona_cero.html'"), 'sw caché/zona');
  for (const f of ['js/core/config.js', 'js/app/ui.js', 'js/app/main.js', 'js/core/progress.js', 'js/core/game.js', 'css/v65_premium.css']) {
    assert(html.includes(f + '?v=116.4.0') && sw.includes(f + '?v=116.4.0'), 'desajuste ' + f);
  }
});
console.log('\nv80_zona_cero_v38: ' + (n - fail) + '/' + n);
process.exit(fail ? 1 : 0);
