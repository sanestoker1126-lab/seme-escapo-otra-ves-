/* V112 · Continuacion de la cinematica y pulido del ultimo nivel (Viridiana:
   «continua la cinematica i pule mas el ultimo nivel», en cola tras V111).
   La cinematica de Puente Grande continuaba solo hasta pg_cierre; ahora sigue
   con pg_panel (seis llaves en el panel maestro) y pg_amanecer (la familia
   frente al muro), canon Estoker/Viridiana intacto y frames reales. Puente
   Grande: muro beige con franjas e indicacion grande tapando el juego; ahora
   mural de agave y sol, alambre, garitas, charcos con reflejo, amanecer por
   progreso y sin indicacion sobre el gameplay. Falla si algo regresa. */
'use strict';
const fs = require('fs'), path = require('path');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('✓ ' + n); } else { fail++; console.log('✗ ' + n); } };
const toxi = R('js/core/toxifamilia.js'), main = R('js/app/main.js'),
  puente = R('puente_grande_sobrevive.html'), cfg = R('js/core/config.js'),
  html = R('Se_Me_Fue_El_Camion.html'), sw = R('sw.js');
ok(/id: 'pg_panel'/.test(toxi) && /SEIS LLAVES, UNA PUERTA/.test(toxi)
  && /id: 'pg_amanecer'/.test(toxi) && /LA CALLE VUELVE A SER NUESTRA/.test(toxi),
  'continuacion cinematica: panel maestro y amanecer tras pg_cierre');
ok(/ids: \['pg_cierre', 'pg_panel', 'pg_amanecer'\]/.test(main),
  'al ganar Puente Grande se reproduce la continuacion completa');
ok(/El amor de mi vida y mi princesa/.test(toxi) && /Perdí el camión, papá/.test(toxi),
  'canon intacto: Estoker papa de Sofia, Viridiana el amor de su vida');
ok(/V112 · Pulido del ultimo nivel/.test(puente) && /pgDrawVida112\(horizon, progress\)/.test(puente)
  && /mural grande: sol pintado/.test(puente) && /alambre de puas sobre el muro/.test(puente),
  'muro vivo: mural agave-sol, alambre y garitas (no banda beige)');
ok(/amanecer que crece con el progreso/.test(puente) && /charcos de la calle reflejando/.test(puente),
  'charcos con reflejo y amanecer por progreso sin lavar la noche');
ok(!/¡A RANGO DE PATADA! PULSA PATADA O PUÑO/.test(puente),
  'sin indicacion grande tapando el juego (V105/V107)');
ok(/version: '113\.0\.0'/.test(cfg) && /v113-0-0-zona-cero-v52/.test(cfg), 'version 113.0.0');
ok(['js/core/toxifamilia.js', 'js/app/main.js', 'js/core/config.js']
  .every((f) => html.includes(f + '?v=113.0.0') && sw.includes(f + '?v=113.0.0')),
  'archivos tocados renovados HTML<->sw');
ok(sw.includes("CACHE_PREFIX + '113.0.0'"), 'sw cache 113.0.0');
console.log(`v112_cinematica_puente: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
