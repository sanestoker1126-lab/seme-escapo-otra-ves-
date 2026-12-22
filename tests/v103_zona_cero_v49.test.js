'use strict';
/* V103 · Zona Cero sincronizado a la V49 standalone dentro de Se me escapó otra vez:
   V43 suelo y V44 esquinas con identidad, V45 sombras según la hora, V46 suelo
   visible en gameplay real, V47 infectados del barrio, V48 pickups del barrio y
   V49 frames propios de los 7 jefes (112 frames), sobre backgrounds V42, barrio
   vivo V41, interactivos V39, secretos/retos/medallas V40 y jefes/modos V38,
   conservando fachadas tapatías V78 selectivas con atlas POT y puente V77.
   Uso: node tests/v103_zona_cero_v49.test.js */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0, fail = 0;
function test(name, fn) { n++; try { fn(); console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ' · ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assert'); }
const z = read('zona_cero.html');

test('Zona Cero V49 dentro: jefes con frames propios (atlas embebido, 7 jefes)', () => {
  assert(z.includes("BOSS_SRC='data:image/webp"), 'sin atlas de jefes embebido');
  assert(z.includes('BOSS_INDEX') && z.includes('bossSprite'), 'jefes sin sprite propio');
  for (const b of ['El Campanero de la Catedral', 'La Patrona del Mercado', 'El Maquinista de la Calzada',
    'El Rey del Neón', 'La Guardiana de la Glorieta', 'El Alfarero del Parián', 'El Señor del Cerro de la Reina']) {
    assert(z.includes(b), 'falta jefe ' + b);
  }
});
test('V43-V48 dentro: suelo/esquinas, sombras por hora, suelo visible, distintivos', () => {
  assert(z.includes('V43 suelo con identidad') && z.includes('V44 esquinas con identidad'), 'sin suelo/esquinas V43-V44');
  assert(z.includes("'shadow45'") && z.includes('V45 sombras'), 'sin sombras por hora V45');
  assert(z.includes("'suelo46'"), 'sin suelo visible V46');
  assert(z.includes("'zona47'"), 'sin infectados del barrio V47');
  assert(z.includes("'pickup48'"), 'sin pickups del barrio V48');
});
test('conserva V38-V42: modos, interactivos, secretos, barrio vivo y backgrounds', () => {
  assert(z.includes('Supervivencia infinita') && z.includes('LEVEL_INTERACTIVE') && z.includes('trainTick'), 'perdió modos/interactivos');
  assert(z.includes('LEVEL_SECRETS') && z.includes('LEVEL_CHALLENGE') && z.includes('LEVEL_MEDAL_TIMES'), 'sin secretos/retos/medallas');
  assert(z.includes('LEVEL_LIFE') && z.includes("kind:'palomas'"), 'sin barrio vivo');
  assert(z.includes('background_07_tonala_v42.webp') && z.includes('bgCount:7'), 'sin backgrounds V42');
});
test('guardado separado migra intacto (V42→V49 no toca balance ni guardado)', () => {
  assert(z.includes("PROGRESS_KEY='sofia-zona-cero-v16-progress'") && !z.includes('camion-'), 'guardado separado');
  assert(z.includes('d.completed') && z.includes('d.bosses') && z.includes('d.secrets') && z.includes('d.medals'), 'migración incompleta');
});
test('fachadas tapatías V78 solo colonial/casa, atlas POT 16 filas y precache', () => {
  assert(z.includes('fachadas_guadalajara.webp') && z.includes('cv.height=S*4'), 'atlas2 no POT 16 filas');
  assert(z.includes('const k=id-48,t=fuente.f.width/4') && z.includes('function losaTex(id)') && !z.includes('15.-floor(id2/4.)'), 'V116.2: cada fachada 48-63 en su propia textura, sin atlas que mezcle vecinas');
  assert(z.includes("fc.kind==='colonial'||fc.kind==='casa'") && z.includes('48+((Math.abs(row*5'), 'frente no selectivo');
  const sw = read('sw.js');
  for (const f of ['menu_centro.webp', 'entrada_arcos.webp', 'desbloqueo_minerva.webp', 'fachadas_guadalajara.webp']) {
    assert(fs.existsSync(path.join(ROOT, 'assets/zona_cero/' + f)), 'falta ' + f);
    assert(sw.includes('assets/zona_cero/' + f), 'precache sin ' + f);
  }
});
test('puente V77 intacto, candado x/7 y descripción del selector con jefes propios', () => {
  assert(z.includes('.big-banner{display:none!important}'), 'banner tapa');
  assert(z.includes("parent.postMessage({type:'zona-cero:progress'") && z.includes('p.completed'), 'sin puente postMessage');
  const ui = read('js/app/ui.js'), main = read('js/app/main.js');
  assert(ui.includes('PASA LA CALZADA · ATRÁPAME'), 'candado');
  assert(ui.includes('cada jefe con sus frames propios') && ui.includes('infectados y pickups del barrio'), 'descripción selector');
  assert(main.includes('e.source !== zonaFrame.contentWindow'), 'postMessage sin verificar origen');
  assert(main.includes('min-height:44px'), 'botón volver 44px');
});
test('versión 116.2.0 consistente HTML↔sw', () => {
  assert(read('js/core/config.js').includes("version: '116.2.0'"), 'config');
  assert(read('package.json').includes('"version": "116.2.0"'), 'package');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.2.0'") && sw.includes("'zona_cero.html'"), 'sw caché/zona');
  for (const f of ['js/core/config.js', 'js/app/ui.js', 'js/app/main.js', 'js/core/progress.js', 'js/core/game.js', 'css/v65_premium.css']) {
    assert(html.includes(f + '?v=116.2.0') && sw.includes(f + '?v=116.2.0'), 'desajuste ' + f);
  }
});
console.log('\nv103_zona_cero_v49: ' + (n - fail) + '/' + n);
process.exit(fail ? 1 : 0);
