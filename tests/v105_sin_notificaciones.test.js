/* V105 · Sin notificaciones que tapen el juego (Viridiana: «Vas a kitar lo
   notificaciones e indicaciones que tapan el juego»). Falla si un aviso grande
   vuelve a dibujarse sobre el gameplay. */
'use strict';
const fs = require('fs'), path = require('path');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('✓ ' + n); } else { fail++; console.log('✗ ' + n); } };
const ui = R('js/app/ui.js'), main = R('js/app/main.js'), mx = R('js/app/motocross_render.js'),
  css = R('css/release_visual.css'), zc = R('zona_cero.html'), cfg = R('js/core/config.js');
ok(/function chapter\(index, ch, total, isNew\) \{ \/\* V105/.test(ui), 'banner de tramo fuera del gameplay');
ok(/function itemCard\(item, first, count, total\) \{ toast\(/.test(ui), 'objeto como aviso slim, sin tarjeta');
ok(/function achievement\(a\) \{ if \(a\) toast\(/.test(ui), 'logro como aviso slim, sin tarjeta');
ok(/function sign\(text\) \{ toast\(text, 2, 2\.6\); \}/.test(ui), 'letrero como aviso slim, sin burbuja central');
ok(/function bossCard\(G, f\) \{ \/\* V105/.test(ui) && /function bossDown\(G, f, sub\) \{ \/\* V105/.test(ui),
  'sin tarjeta ni sello de jefe sobre la pelea');
ok(/#banner,#card,#bubble,#bossCard,#bossDown\{display:none!important\}/.test(css),
  'CSS: ningun aviso grande se dibuja aunque algo lo active');
ok(!/ui\.toast\(text, 2, 6\)/.test(main) && !/FOE_TIPS\[e\.foe\.kind\]/.test(main.split('V105: sin consejo')[0].slice(-200)),
  'sin indicacion de controles ni consejo de enemigo sobre el juego');
ok(/helpVisible = false/.test(mx) && /const src = \[\]; \/\/ V107/.test(mx), 'Cross sin ayuda ni callouts (V107)');
ok(/\.big-banner\{display:none!important\}/.test(zc), 'Zona Cero sin banner grande');
ok(/function sofiaSay\(ev,opts\)\{opts=opts\|\|\{\};if\(state==='play'\)return false;/.test(zc), 'Zona Cero sin frase slim en juego (V107)');
ok(/version: '116\.5\.0'/.test(cfg), 'version 116.5.0');
console.log(`v105_sin_notificaciones: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
