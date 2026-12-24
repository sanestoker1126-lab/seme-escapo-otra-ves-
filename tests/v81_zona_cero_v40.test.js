'use strict';
/* V81 · Zona Cero sincronizado a la V40 standalone dentro de Se me escapó otra vez:
   interactivo por nivel + fondos de Viridiana (V39), 21 secretos, reto y medallas
   por nivel (V40), conservando jefes/modos V38, fachadas tapatías V78 selectivas
   con atlas POT y puente V77. Uso: node tests/v81_zona_cero_v40.test.js */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0, fail = 0;
function test(name, fn) { n++; try { fn(); console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ' · ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assert'); }
const z = read('zona_cero.html');

test('Zona Cero V40+ dentro (hoy V42): título, interactivo por nivel y fondos de Viridiana (V42)', () => {
  assert(/<title>Calle infectada · Sofía, Zona cero — Área Metropolitana V(40|41|42)<\/title>/.test(z), 'sin título V40+');
  assert(z.includes('LEVEL_INTERACTIVE'), 'sin tabla de interactivos');
  for (const kind of ["kind:'campana'", "kind:'tren'", "kind:'neon'", "kind:'fuente'", "kind:'cantaro'", "kind:'horno'"]) {
    assert(z.includes(kind), 'sin interactivo ' + kind);
  }
  assert(z.includes('trainTick') && z.includes('Que el tren barra 5 infectados'), 'sin tren ligero Calzada');
  for (const bg of ['background_01_centro_v42.webp', 'background_03_calzada_v42.webp', 'background_07_tonala_v42.webp']) {
    assert(z.includes(bg), 'sin fondo ' + bg);
  }
  assert(z.includes('BG_IMAGES') && z.includes('data:image/webp;base64'), 'fondos no embebidos');
  assert(z.includes('El Campanero de la Catedral') && z.includes('Supervivencia infinita'), 'perdió jefes/modos V38');
});
test('secretos, retos y medallas V40 con guardado que migra intacto', () => {
  assert(z.includes('LEVEL_SECRETS') && z.includes('Medalla de la Rotonda') && z.includes('Piedra del Cerro de la Reina'), 'sin secretos');
  assert(z.includes('LEVEL_CHALLENGE') && z.includes('Toca la campana 3 veces') && z.includes('Rompe 6 cántaros sorpresa'), 'sin retos');
  assert(z.includes('LEVEL_MEDAL_TIMES') && z.includes('🥇 Oro') && z.includes('medalCalc'), 'sin medallas');
  assert(z.includes('secrets:[[0,0,0]') && z.includes('challenges:[false') && z.includes('medals:[0,0,0'), 'defaults secretos/retos/medallas');
  assert(z.includes('d.completed') && z.includes('d.bosses') && z.includes('d.secrets') && z.includes('d.challenges') && z.includes('d.medals'), 'migración incompleta');
  assert(z.includes("PROGRESS_KEY='sofia-zona-cero-v16-progress'") && !z.includes('camion-'), 'guardado separado');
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
test('puente V77 intacto y descripción del selector con interactivos/secretos/medallas', () => {
  assert(z.includes('.big-banner{display:none!important}'), 'banner tapa');
  assert(z.includes("parent.postMessage({type:'zona-cero:progress'") && z.includes('p.completed'), 'sin puente postMessage');
  const ui = read('js/app/ui.js'), main = read('js/app/main.js');
  assert(ui.includes('PASA LA CALZADA · ATRÁPAME'), 'candado');
  assert(ui.includes('su interactivo') && ui.includes('21 secretos tapatíos') && ui.includes('medallas de bronce, plata y oro'), 'descripción selector');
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
console.log('\nv81_zona_cero_v40: ' + (n - fail) + '/' + n);
process.exit(fail ? 1 : 0);
