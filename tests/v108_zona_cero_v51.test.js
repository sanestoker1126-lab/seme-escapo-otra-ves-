'use strict';
/* V108 · Zona Cero sincronizado a la V51 standalone dentro de Se me escapó otra vez
   (sincronización interna, patrón ya aceptado; sin publicar, sin push, sin APK):
   V50 vehículos del barrio (flota por zona sobre los 18 frames V34 + distintivo
   del barrio en cada vehículo, carrito de alfarería en el andador de Tlaquepaque)
   y V51 piso continuo (detalle plano visible hasta 36 m en toda calidad, losas
   de exactamente 18.0 m sin traslape coplanar, sombras continuas, decals sobre
   el detalle del suelo), sobre jefes propios V49, identidad V43-V48, backgrounds
   V42, barrio vivo V41, interactivos V39, secretos/retos/medallas V40 y
   jefes/modos V38, conservando fachadas tapatías V78 selectivas con atlas POT,
   puente V77 y la regla V105/V107: ningún aviso/pill tapando el gameplay.
   Uso: node tests/v108_zona_cero_v51.test.js */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0, fail = 0;
function test(name, fn) { n++; try { fn(); console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ' · ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assert'); }
const z = read('zona_cero.html');

test('Zona Cero dentro: título/menú V52 (sync V113) y jefes propios V49 intactos', () => {
  assert(z.includes('Campaña metropolitana · V52') && z.includes('ÁREA METROPOLITANA V52'), 'sin marca V52');
  assert(z.includes("BOSS_SRC='data:image/webp") && z.includes('bossSprite'), 'perdió jefes propios');
});
test('V50 vehículos del barrio: flota por zona y distintivo en cada vehículo', () => {
  assert(z.includes('ZONE_FLEET') && z.includes('carKindFor') && z.includes('AUTO50'), 'sin flota/distintivo V50');
  for (const k of ['centro', 'mercado', 'calzada', 'juarez', 'minerva', 'tonala']) {
    assert(new RegExp(k + ':\\[\\[').test(z), 'flota sin ' + k);
  }
  assert(z.includes("'auto50'"), 'vehículos sin distintivo del barrio');
});
test('V51 piso continuo: detalle plano a 36 m y losas exactas de 18.0 m', () => {
  assert(z.includes('V51 piso pegado y continuo'), 'sin piso continuo V51');
  assert(z.includes("(e.tag==='suelo46'||e.tag==='shadow45')&&dz<-36"), 'detalle plano se corta en la vista');
  assert(z.includes('18.0,zoneLook().walk') && !z.includes('18.03'), 'losas con traslape coplanar');
});
test('regla V107 intacta en la integrada: sin notice ni frase slim en juego', () => {
  assert(/function notice\(t\)\{if\(state==='play'\)return;/.test(z), 'notice emergente en juego');
  assert(/function sofiaSay\(ev,opts\)\{opts=opts\|\|\{\};if\(state==='play'\)return false;/.test(z), 'frase slim en juego');
  assert(z.includes('.big-banner{display:none!important}'), 'banner grande tapa');
});
test('fachadas tapatías V78 y capas verdaderas: frente selectivo, sin ventanas genéricas debajo', () => {
  assert(z.includes('fachadas_guadalajara.webp') && z.includes('cv.height=S*4'), 'atlas2 no POT 16 filas');
  assert(z.includes("fc.kind==='colonial'||fc.kind==='casa'"), 'frente no selectivo');
  assert(z.includes("if((lv.facade&&(lv.facade.kind==='colonial'||lv.facade.kind==='casa')))break;"),
    'ventanas genéricas bajo la fachada verdadera');
});
test('puente, candado, x/7, guardado separado y descripción del selector', () => {
  assert(z.includes("parent.postMessage({type:'zona-cero:progress'") && z.includes('p.completed'), 'sin puente');
  assert(z.includes("PROGRESS_KEY='sofia-zona-cero-v16-progress'") && !z.includes('camion-'), 'guardado separado');
  const ui = read('js/app/ui.js'), main = read('js/app/main.js');
  assert(ui.includes('PASA LA CALZADA · ATRÁPAME'), 'candado');
  assert(ui.includes('vehículos de cada barrio') && ui.includes('piso continuo'), 'descripción selector');
  assert(main.includes('e.source !== zonaFrame.contentWindow'), 'postMessage sin verificar origen');
  assert(main.includes('min-height:44px'), 'botón volver 44px');
});
test('versión 116.1.1 consistente HTML↔sw↔config↔package', () => {
  assert(read('js/core/config.js').includes("version: '116.1.1'"), 'config');
  assert(read('package.json').includes('"version": "116.1.1"'), 'package');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.1.1'") && sw.includes("'zona_cero.html'"), 'sw caché/zona');
  for (const f of ['js/core/config.js', 'js/app/ui.js', 'js/app/main.js', 'js/core/progress.js', 'js/core/game.js', 'css/v65_premium.css']) {
    assert(html.includes(f + '?v=116.1.1') && sw.includes(f + '?v=116.1.1'), 'desajuste ' + f);
  }
});
console.log('\nv108_zona_cero_v51: ' + (n - fail) + '/' + n);
process.exit(fail ? 1 : 0);
