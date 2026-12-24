'use strict';
/* V94 · Zona Cero sincronizado a la V42 standalone dentro de Se me escapó otra vez:
   backgrounds nuevos autorizados por Viridiana en las 7 zonas (sustituyen los V39)
   sobre barrio vivo V41, interactivos V39 y secretos/retos/medallas V40,
   conservando jefes/modos V38, fachadas tapatías V78 selectivas con atlas POT
   y puente V77. Uso: node tests/v94_zona_cero_v42.test.js */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0, fail = 0;
function test(name, fn) { n++; try { fn(); console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ' · ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assert'); }
const z = read('zona_cero.html');

test('Zona Cero V42 dentro: título y backgrounds nuevos de las 7 zonas', () => {
  assert(z.includes('<title>Calle infectada · Sofía, Zona cero — Área Metropolitana V42</title>'), 'sin título V42');
  for (const bg of ['background_01_centro_v42.webp', 'background_02_mercado_v42.webp', 'background_03_calzada_v42.webp',
    'background_04_juarez_v42.webp', 'background_05_minerva_v42.webp', 'background_06_tlaquepaque_v42.webp',
    'background_07_tonala_v42.webp']) {
    assert(z.includes(bg), 'sin fondo nuevo ' + bg);
  }
  assert(!z.includes('_v39.webp'), 'quedan fondos V39');
  assert(z.includes("backgrounds:'fondos nuevos autorizados 7 zonas V42 WebP 1280x720'") && z.includes('bgCount:7'), 'artInfo sin backgrounds V42');
  assert(z.includes('BG_IMAGES') && z.includes('data:image/webp;base64'), 'fondos no embebidos');
});
test('conserva V38-V41: jefes, modos, interactivos, secretos, retos, medallas y barrio vivo', () => {
  assert(z.includes('El Campanero de la Catedral') && z.includes('El Señor del Cerro de la Reina') && z.includes('Supervivencia infinita'), 'perdió jefes/modos V38');
  assert(z.includes('LEVEL_INTERACTIVE') && z.includes('trainTick') && z.includes('Que el tren barra 5 infectados'), 'sin interactivos/tren');
  assert(z.includes('LEVEL_SECRETS') && z.includes('LEVEL_CHALLENGE') && z.includes('LEVEL_MEDAL_TIMES') && z.includes('medalCalc'), 'sin secretos/retos/medallas');
  assert(z.includes('LEVEL_LIFE') && z.includes('drawLife') && z.includes("kind:'palomas'") && z.includes("kind:'papel'"), 'sin barrio vivo');
});
test('guardado separado migra intacto V41→V42 (backgrounds no tocan balance ni guardado)', () => {
  assert(z.includes("PROGRESS_KEY='sofia-zona-cero-v16-progress'") && !z.includes('camion-'), 'guardado separado');
  assert(z.includes('d.completed') && z.includes('d.bosses') && z.includes('d.secrets') && z.includes('d.challenges') && z.includes('d.medals'), 'migración incompleta');
});
test('fachadas tapatías V78 solo colonial/casa, atlas POT 16 filas y fondos del anfitrión', () => {
  assert(z.includes('fachadas_guadalajara.webp') && z.includes('cv.height=S*4'), 'atlas2 no POT 16 filas');
  assert(z.includes('const k=id-48,t=fuente.f.width/4') && z.includes('function losaTex(id)') && !z.includes('15.-floor(id2/4.)'), 'V116.2: cada fachada 48-63 en su propia textura, sin atlas que mezcle vecinas');
  assert(z.includes("fc.kind==='colonial'||fc.kind==='casa'") && z.includes('48+((Math.abs(row*5'), 'frente no selectivo');
  const sw = read('sw.js'), main = read('js/app/main.js'), css = read('css/v65_premium.css');
  for (const f of ['menu_centro.webp', 'entrada_arcos.webp', 'desbloqueo_minerva.webp', 'fachadas_guadalajara.webp']) {
    assert(fs.existsSync(path.join(ROOT, 'assets/zona_cero/' + f)), 'falta ' + f);
    assert(sw.includes('assets/zona_cero/' + f), 'precache sin ' + f);
  }
  assert(css.includes('menu_centro.webp') && main.includes('entrada_arcos.webp') && main.includes('desbloqueo_minerva.webp'), 'fondos menu/entrada/desbloqueo');
});
test('puente V77 intacto, candado y descripción del selector con backgrounds nuevos', () => {
  assert(z.includes('.big-banner{display:none!important}'), 'banner tapa');
  assert(z.includes("parent.postMessage({type:'zona-cero:progress'") && z.includes('p.completed'), 'sin puente postMessage');
  const ui = read('js/app/ui.js'), main = read('js/app/main.js');
  assert(ui.includes('PASA LA CALZADA · ATRÁPAME'), 'candado');
  assert(ui.includes('el barrio vivo en cada zona') && ui.includes('los backgrounds nuevos de cada zona'), 'descripción selector');
  assert(main.includes('e.source !== zonaFrame.contentWindow'), 'postMessage sin verificar origen');
  assert(main.includes('min-height:44px'), 'botón volver 44px');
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
console.log('\nv94_zona_cero_v42: ' + (n - fail) + '/' + n);
process.exit(fail ? 1 : 0);
