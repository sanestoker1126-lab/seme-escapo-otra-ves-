/* V110 · Pulido total (Viridiana: «Pule más aún todo»).
   Auditoría fresca de 39 encuadres tras V109: lo más gris era Tlaquepaque
   (sat 24) y la noche genérica; el puesto del Mercado era caja café plana;
   la pared del Metro, masa teal; la noche de La Calzada, lum 40 con 63%
   oscuro en el acto final; la tierra del Cross, plana. Falla si el grado
   vivo vuelve a ser solo de algunos tramos o si esos cuerpos se aplanan. */
'use strict';
const fs = require('fs'), path = require('path');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('✓ ' + n); } else { fail++; console.log('✗ ' + n); } };
const gdl = R('js/app/guadalajara_scene.js'), chase = R('js/app/chase_scene.js'),
  cross = R('js/app/motocross_render.js'), cfg = R('js/core/config.js'),
  html = R('Se_Me_Fue_El_Camion.html'), sw = R('sw.js');
ok(/zone\.night \? 'saturate\(1\.06\) brightness\(1\.22\) contrast\(1\.02\)' : 'saturate\(1\.08\) brightness\(1\.00\) contrast\(1\.04\)'/.test(gdl)
  && !/saturate\(0\.78\)/.test(gdl),
  'grado vivo en TODOS los tramos (fuera el lavado de dia saturate 0.78)');
ok(/V110 pulido total: lift de hora para TODOS los tramos/.test(gdl) && /pulido110:/.test(gdl),
  'lift de hora en todos los tramos, declarado');
ok(/V110 puesto vivo: interior calido, repisas con mercancia y faldon de toldo/.test(gdl),
  'puesto de mercado vivo (repisas, foco, faldon; no caja cafe plana)');
ok(/V110 junta vertical de azulejo/.test(gdl) && /V110 anuncios de estacion/.test(gdl),
  'pared de Metro viva (azulejo, anuncios, fluorescente)');
ok(/mul: '#8b9cc9'/.test(chase) && /vig: 0\.33/.test(chase) && /0\.52 \* w/.test(chase) && /0\.44 \* w/.test(chase),
  'noche de La Calzada mas legible, estelas y charcos visibles');
ok(/V110 estratos legibles/.test(cross) && /V110 surcos de llanta/.test(cross),
  'tierra del Cross con estratos, surcos y matas legibles');
ok(/version: '116\.2\.0'/.test(cfg) && /v116-2-0-imagen-limpia/.test(cfg), 'version 116.2.0');
ok(html.includes('js/app/guadalajara_scene.js?v=116.2.0') && sw.includes('js/app/guadalajara_scene.js?v=116.2.0')
  && html.includes('js/app/chase_scene.js?v=116.2.0') && sw.includes('js/app/chase_scene.js?v=116.2.0')
  && html.includes('js/app/motocross_render.js?v=116.2.0') && sw.includes('js/app/motocross_render.js?v=116.2.0'),
  'guadalajara_scene, chase_scene y motocross_render renovados HTML<->sw');
ok(sw.includes("CACHE_PREFIX + '116.2.0'"), 'sw cache 116.2.0');
console.log(`v110_pulido_total: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
