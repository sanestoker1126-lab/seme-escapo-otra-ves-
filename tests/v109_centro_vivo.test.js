/* V109 · Centro Histórico vivo (Viridiana: «Sigue con el siguiente tramo peor»).
   Auditoría fresca de 37 encuadres tras V107/V108: Centro lo peor de día
   (lum 127, sat 66, masa verde-agua pálida, campana gigante repetida).
   Causa aislada: el multifamiliar de Azoteas (551 u) invadía el tramo y
   tapaba el panel verdadero de la Catedral. Falla si un cuerpo vuelve a
   cruzar al tramo siguiente o si el Centro vuelve a lavarse. */
'use strict';
const fs = require('fs'), path = require('path');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('✓ ' + n); } else { fail++; console.log('✗ ' + n); } };
const gdl = R('js/app/guadalajara_scene.js'), ren = R('js/app/render.js'),
  cfg = R('js/core/config.js'), html = R('Se_Me_Fue_El_Camion.html'), sw = R('sw.js');
ok(/V109 · Solo capas verdaderas entre tramos/.test(gdl) && /sc\.endY/.test(gdl) && /ctx\.clip\(\)/.test(gdl),
  'todo cuerpo termina en el fin de su tramo (no invade el siguiente)');
ok(/centroViva: 1/.test(gdl) && /focus: 0\.30/.test(gdl),
  'Centro vivo declarado con foco en las torres de la Catedral');
ok(/zone\.centroViva \? 'saturate\(1\.12\) brightness\(1\.01\) contrast\(1\.06\)'/.test(gdl),
  'panel del Centro procesado vivo (sin el lavado de día saturate 0.78)');
ok(/V109 Centro vivo: cielo dorado, cantera rosa y plaza cálida/.test(gdl),
  'lift dorado/cantera rosa horneado en el panel');
ok(/catedral: \{ base: '#b07a52'/.test(gdl) && /style==='catedral'\?0\.56/.test(gdl),
  'cantera rosa viva y cuerpo de catedral ligero (manda el panel)');
ok(/Espadaña de cantera rosa con campana de bronce/.test(ren) && /palomas de la plaza en la cornisa/.test(ren),
  'espadaña de bronce con palomas en vez del trapecio amarillo');
ok(/kind === 'campana' \? 205 : 118/.test(ren), 'la espadaña no se repite pegada');
ok(/version: '116\.3\.0'/.test(cfg) && /v116-3-0-mandos-nuevos/.test(cfg), 'version 116.3.0');
ok(html.includes('js/app/guadalajara_scene.js?v=116.3.0') && sw.includes('js/app/guadalajara_scene.js?v=116.3.0')
  && html.includes('js/app/render.js?v=116.3.0') && sw.includes('js/app/render.js?v=116.3.0'),
  'guadalajara_scene y render renovados HTML<->sw');
ok(sw.includes("CACHE_PREFIX + '116.3.0'"), 'sw cache 116.3.0');
console.log(`v109_centro_vivo: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
