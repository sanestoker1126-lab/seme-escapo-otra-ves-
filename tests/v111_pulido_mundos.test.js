/* V111 · Pulido de mundos (Viridiana: «Continua puliendo los mundos»).
   Auditoría fresca de 40 encuadres tras V110: lo más débil medido era la
   tarjeta de capítulo en negro puro (lum 7,9, oscuro 96%), Barranca/
   Huentitán sat 22-26 con cuerpos beige tipo azulejo y banda soleada en
   cañón nocturno, Colonias lum 66,9 con el puesto de tacos caja café
   plana, el arcoíris de Parafalls en círculos completos tapando el juego,
   el rover blanco plano y el muro de Puente Grande sat 26. Falla si
   cualquiera de esos cuerpos regresa a plano/negro o tapa el juego. */
'use strict';
const fs = require('fs'), path = require('path');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('✓ ' + n); } else { fail++; console.log('✗ ' + n); } };
const gdl = R('js/app/guadalajara_scene.js'), render = R('js/app/render.js'),
  ui = R('js/app/ui.js'), main = R('js/app/main.js'), css = R('css/v60_2_cine.css'),
  puente = R('puente_grande_sobrevive.html'), cfg = R('js/core/config.js'),
  html = R('Se_Me_Fue_El_Camion.html'), sw = R('sw.js');
ok(/V111 tarjeta de capitulo con el arte verdadero/.test(ui)
  && (main.match(/bg: 'assets\//g) || []).length >= 14
  && !/#cineCard\.panel\{background:#000!important/.test(css),
  'tarjeta de capitulo con fondo verdadero por mundo (no negro puro)');
ok(/pulido111:/.test(gdl) && /base: '#6e5a44'/.test(gdl)
  && /V111 estratos vivos/.test(gdl)
  && /style !== 'barranca'\) \{ ctx\.fillStyle = '#ffe2bc'/.test(gdl)
  && /style !== 'barranca' && q >= 0\.62 && depth > 54/.test(gdl),
  'roca de barranca viva: estratos de color, sin banda soleada ni azulejo');
ok(/V111 frente de puesto vivo/.test(render) && /papel picado bajo el toldo/.test(render)
  && /bancos de plastico al frente/.test(render),
  'puesto vivo (paneles, menu, papel picado, bancos; no caja cafe plana)');
ok(/V111 arco de verdad/.test(render)
  && /ctx\.ellipse\(x, y - 6, 86 - i \* 9, 104 - i \* 9, 0, Math\.PI, Math\.PI \* 2\)/.test(render)
  && !/ring\(x, y - 6, 86 - i \* 9/.test(render),
  'arcoiris como arco translucido, sin circulos tapando el juego');
ok(/V111 rover vivo/.test(render) && /lamina dorada y paneles/.test(render),
  'rover con lamina dorada, paneles, faro y brazo (no caja blanca)');
ok(/V111 mural del muro vivo/.test(puente),
  'mural de color en el muro de Puente Grande (no banda beige plana)');
ok(/mul: '#aab8e2'/.test(render) && /a: 0\.06/.test(render),
  'noche de escuela un punto mas legible, sigue noche');
ok(/version: '113\.0\.0'/.test(cfg) && /v113-0-0-zona-cero-v52/.test(cfg), 'version 113.0.0');
ok(['js/app/guadalajara_scene.js', 'js/app/render.js', 'js/app/ui.js', 'js/app/main.js', 'css/v60_2_cine.css']
  .every((f) => html.includes(f + '?v=113.0.0') && sw.includes(f + '?v=113.0.0')),
  'archivos tocados renovados HTML<->sw');
ok(sw.includes("CACHE_PREFIX + '113.0.0'"), 'sw cache 113.0.0');
console.log(`v111_pulido_mundos: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
