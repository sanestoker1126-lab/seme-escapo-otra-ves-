'use strict';
/* V113 · Zona Cero sincronizado a la V52 standalone dentro de Se me escapó otra vez
   (Viridiana: «Continua», en cola tras V112 cinematica/Puente Grande; sincronizacion
   interna, sin publicar, sin push, sin APK): V52 arena y entrada del jefe de cada
   barrio (ovalo/medallon en el suelo, arco de entrada al sur con emblema y motivo
   del jefe -campana, banderines, senal del tren, neon, flor de glorieta, papel
   picado, cantaro-, postes laterales y anillo de zona bajo el jefe; crece en .9 s
   y se encoge al morir, solo visual) sobre piso continuo V51, vehiculos V50 y
   jefes propios V49. Entrada legible: franja superior reservada para el boton
   volver del host, que tapaba el titulo (solape medido antes 902 px2 escritorio,
   2121 vertical, 2409 horizontal; entrada lum 39,3 en la auditoria V111).
   Conserva fachadas tapatias V78 POT, puente V77, candado tras La Calzada, x/7,
   +50 por zona una sola vez, guardados separados y regla V105/V107.
   Uso: node tests/v113_zona_cero_v52.test.js */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0, fail = 0;
function test(name, fn) { n++; try { fn(); console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ' · ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assert'); }
const z = read('zona_cero.html');

test('Zona Cero V52 dentro: marca V52 y jefes propios V49 intactos', () => {
  assert(z.includes('Campaña metropolitana · V52') && z.includes('ÁREA METROPOLITANA V52'), 'sin marca V52');
  assert(z.includes("BOSS_SRC='data:image/webp") && z.includes('bossSprite'), 'perdió jefes propios');
});
test('V52 arena del jefe: defs por zona con motivo de cada barrio', () => {
  assert(z.includes('const ARENA52={') && z.includes('function drawBossArena52(out)'), 'sin arena V52');
  for (const m of ['campana', 'banderines', 'senal', 'neon', 'flor', 'papel', 'cantaro']) {
    assert(z.includes("motif:'" + m + "'"), 'arena sin motivo ' + m);
  }
  assert(z.includes('arena52:{defs:ARENA52,draw:drawBossArena52}'), 'arena no expuesta');
});
test('V52 arena en el render, crece/encoge y solo visual pegada al suelo', () => {
  assert(z.includes('drawBossArena52(scene);playerModels(scene)'), 'arena no se dibuja');
  assert(z.includes('z.arenaZ=player.pos.z-17;z.arenaBorn=time'), 'arena sin nacimiento al surgir el jefe');
  assert(z.includes("tag:'arena52'") && z.includes('techo <= .06 m'), 'arena no pegada al suelo V51');
});
test('entrada legible solo integrada: el título deja libre la esquina del botón volver (V116.3)', () => {
  // V116.3: la calle ocupa toda la pantalla y el menú es una capa encima. Ya no hace falta la franja de 56 px (le quitaba alto
  // a la calle en el teléfono acostado): se aparta solo la cabecera, y jugando el botón se guarda.
  assert(z.includes("document.documentElement.classList.add('integrada-v113')"), 'clase integrada');
  assert(z.includes('.integrada-v113 .cab{padding-left:154px}'), 'la cabecera no deja libre la esquina del botón');
  assert(z.includes(".app{position:fixed;inset:0}") && z.includes('.viewport{position:absolute;inset:0;'), 'la calle ya no ocupa toda la pantalla');
  assert(read('js/app/main.js').includes("if (d.type === 'zona-cero:estado')") && z.includes("type:'zona-cero:estado',jugando:s==='play'"), 'el botón no se guarda al jugar');
});
test('regla V107 intacta en la integrada: sin notice ni frase slim ni banner en juego', () => {
  assert(/function notice\(t\)\{if\(state==='play'\)return;/.test(z), 'notice emergente en juego');
  assert(/function sofiaSay\(ev,opts\)\{opts=opts\|\|\{\};if\(state==='play'\)return false;/.test(z), 'frase slim en juego');
  assert(z.includes('.big-banner{display:none!important}'), 'banner grande tapa');
});
test('fachadas tapatías V78 y capas verdaderas intactas tras la fusion', () => {
  assert(z.includes('fachadas_guadalajara.webp') && z.includes('cv.height=S*4'), 'atlas2 no POT 16 filas');
  assert(z.includes("if((lv.facade&&(lv.facade.kind==='colonial'||lv.facade.kind==='casa')))break;"),
    'ventanas genéricas bajo la fachada verdadera');
  assert(z.includes('V51 piso pegado y continuo') && z.includes('ZONE_FLEET'), 'perdió V50/V51');
});
test('puente, candado, x/7, +50 una vez, guardado separado y descripcion del selector', () => {
  assert(z.includes("parent.postMessage({type:'zona-cero:progress'") && z.includes('p.completed'), 'sin puente');
  assert(z.includes("PROGRESS_KEY='sofia-zona-cero-v16-progress'") && !z.includes('camion-'), 'guardado separado');
  const ui = read('js/app/ui.js'), main = read('js/app/main.js');
  assert(ui.includes('PASA LA CALZADA · ATRÁPAME'), 'candado');
  assert(ui.includes('arena de entrada de cada jefe'), 'descripción selector sin arena');
  assert(main.includes('e.source !== zonaFrame.contentWindow'), 'postMessage sin verificar origen');
  assert(main.includes('min-height:44px') && main.includes('(zones - rewarded) * 50'), 'botón volver/+50');
});
test('versión 116.2.0 consistente HTML↔sw↔config↔package', () => {
  assert(read('js/core/config.js').includes("version: '116.2.0'"), 'config');
  assert(read('js/core/config.js').includes("build: 'v116-2-0-imagen-limpia'"), 'build');
  assert(read('package.json').includes('"version": "116.2.0"'), 'package');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.2.0'") && sw.includes("'zona_cero.html'"), 'sw caché/zona');
  for (const f of ['js/core/config.js', 'js/app/ui.js', 'js/app/main.js', 'js/core/progress.js', 'js/core/game.js', 'css/v65_premium.css']) {
    assert(html.includes(f + '?v=116.2.0') && sw.includes(f + '?v=116.2.0'), 'desajuste ' + f);
  }
});
console.log('\nv113_zona_cero_v52: ' + (n - fail) + '/' + n);
process.exit(fail ? 1 : 0);
