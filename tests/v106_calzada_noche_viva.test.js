/* V106 · Calzada noche viva (Viridiana: «Continua»). Auditoria fresca de los
   37 encuadres: el acto final del trailer era el peor medido (lum 31, 43%
   oscuro, asfalto negro vacio). Falla si la noche vuelve a aplastarse o si
   los reflejos mojados desaparecen. */
'use strict';
const fs = require('fs'), path = require('path');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('✓ ' + n); } else { fail++; console.log('✗ ' + n); } };
const sc = R('js/app/chase_scene.js'), cfg = R('js/core/config.js'),
  html = R('Se_Me_Fue_El_Camion.html'), sw = R('sw.js');
ok(/mul: '#8b9cc9'/.test(sc) && /vig: 0\.33/.test(sc) && /fogAmt: 0\.24/.test(sc),   // V110 noche aun mas legible
  'noche levantada sin lavar (mul/vineta/bruma)');
ok(/V106 · Noche viva/.test(sc) && /estela rota por la lluvia/.test(sc),
  'estelas de farol/neon en asfalto mojado');
ok(/Charco grande con reflejo del cielo/.test(sc), 'charcos con reflejo del cielo');
ok(/Reflectores de guarnición lejana/.test(sc), 'reflectores rojo/blanco de guarnicion');
ok(/amarilla de orilla/.test(sc), 'linea amarilla de orilla lejana');
ok(/resplandor de Guadalajara tras la barranca/.test(sc), 'resplandor de ciudad en el horizonte');
ok(/Lt\.wet > 0\.05/.test(sc), 'reflejos solo con piso mojado (dia intacto)');
ok(/version: '116\.3\.0'/.test(cfg) && /v116-3-0-mandos-nuevos/.test(cfg), 'version 116.3.0');
ok(html.includes('js/app/chase_scene.js?v=116.3.0') && sw.includes('js/app/chase_scene.js?v=116.3.0'),
  'chase_scene renovado HTML<->sw');
ok(sw.includes("CACHE_PREFIX + '116.3.0'"), 'sw cache 116.3.0');
console.log(`v106_calzada_noche_viva: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
