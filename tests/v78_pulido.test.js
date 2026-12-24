'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0, fail = 0;
function test(name, fn) { n++; try { fn(); console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ' · ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assert'); }

test('tarjeta Zona Cero con arte de fondo como las demás', () => {
  const css = read('css/v65_premium.css');
  assert(css.includes('.mission[data-m=zona_cero]') && css.includes('fachadas') === false, 'regla tarjeta');
  assert(css.includes("data-m=zona_cero]{--cardArt:url('../assets/zona_cero/menu_centro.webp')"), 'cardArt menu_centro');
});
test('progreso Zona Cero real: terminada solo con 7/7 y meta x/7', () => {
  const ui = read('js/app/ui.js');
  assert(ui.includes("M.id === 'zona_cero' ? zonaCleared >= 7"), 'done 7/7');
  assert(ui.includes("zonaCleared + '/7 ZONAS LIBERADAS"), 'meta x/7');
  assert(ui.includes("zonaCleared + '/7 LIBERADAS'"), 'label zonas');
  assert(ui.includes('Math.min(7, zonaCleared + 1)'), 'tramos segun progreso');
});
test('iframe Zona Cero: solo su postMessage paga/cierra, carga y botón 44px', () => {
  const main = read('js/app/main.js');
  assert(main.includes('e.source !== zonaFrame.contentWindow'), 'source check');
  assert(main.includes('zonaCeroLoading'), 'indicador carga');
  assert(main.includes('min-height:44px'), 'boton volver 44px');
  assert(main.includes('data-zona-enter') && main.includes('data-zona-later'), 'desbloqueo entra o luego');
});
test('bucle principal en pausa tras el iframe y ATRÁS vuelve al menú', () => {
  const main = read('js/app/main.js');
  assert(/if \(zonaOverlay( \|\| \(document\.body\.classList\.contains\('surviveOn'\)[^{]*)?\) \{ last = now; acc = 0; root\.requestAnimationFrame\(frame\); return; \}/.test(main), 'frame pausa');   // V116.4: también detrás de Puente Grande
  assert(main.includes('if (zonaOverlay) { closeZonaCero(); return true; }'), 'androidBack zona');
});
test('frames de edificios: atlas 16 fachadas integrado en la calle', () => {
  const z = read('zona_cero.html');
  assert(z.includes('fachadas_guadalajara.webp'), 'carga atlas fachadas');
  assert(z.includes('cv.height=S*4'), 'atlas2 16 filas POT (V80)');
  assert(z.includes('const k=id-48,t=fuente.f.width/4') && z.includes('function losaTex(id)') && !z.includes('15.-floor(id2/4.)'), 'V116.2: cada fachada 48-63 en su propia textura, sin atlas que mezcle vecinas');
  assert(z.includes("'facade'") && z.includes('48+((Math.abs(row*5'), 'frentes por edificio texId 48-63');
  assert(fs.existsSync(path.join(ROOT, 'assets/zona_cero/fachadas_guadalajara.webp')), 'archivo atlas');
  const size = fs.statSync(path.join(ROOT, 'assets/zona_cero/fachadas_guadalajara.webp')).size;
  assert(size > 50000 && size < 600000, 'peso atlas ' + size);
  assert(read('sw.js').includes('assets/zona_cero/fachadas_guadalajara.webp'), 'precache');
});
test('versión 116.3.0 consistente HTML↔sw', () => {
  assert(read('js/core/config.js').includes("version: '116.3.0'"), 'config');
  assert(read('package.json').includes('"version": "116.3.0"'), 'package');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.3.0'"), 'sw cache');
  for (const f of ['js/app/main.js', 'js/app/ui.js', 'css/v65_premium.css']) {
    assert(html.includes(f + '?v=116.3.0'), 'html ' + f);
    assert(sw.includes(f + '?v=116.3.0'), 'sw ' + f);
  }
});
console.log('\nv78_pulido: ' + (n - fail) + '/' + n);
process.exit(fail ? 1 : 0);
