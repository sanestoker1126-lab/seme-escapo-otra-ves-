/* V107 · Sin pill slim (Viridiana: «Quita tambien la pill slim de arriba»).
   Falla si cualquier aviso emergente vuelve a mostrarse sobre el gameplay. */
'use strict';
const fs = require('fs'), path = require('path');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('✓ ' + n); } else { fail++; console.log('✗ ' + n); } };
const ui = R('js/app/ui.js'), mx = R('js/app/motocross_render.js'),
  css1 = R('css/release_visual.css'), css2 = R('css/v65_premium.css'),
  zc = R('zona_cero.html'), cfg = R('js/core/config.js');
ok(/function toast\(text, priority = 1, dur = 2\.4\) \{\n\s+\/\/ V107/.test(ui) &&
   /if \(document\.body\.classList\.contains\('playing'\)\) return;/.test(ui),
  'toast nunca sale sobre el gameplay (solo menus/pausa)');
ok(/body\.playing #toast\{display:none!important\}/.test(css1) &&
   /body\.playing #toast\{display:none!important\}/.test(css2),
  'CSS: pill apagada en juego aunque algo la active');
ok(/const comboVisible = false; \/\/ V107/.test(mx), 'Cross sin pill de combo sobre la pista');
ok(/const src = \[\]; \/\/ V107/.test(mx) && /helpVisible = false/.test(mx),
  'Cross sin callouts ni ayuda sobre la pista');
ok(/function notice\(t\)\{if\(state==='play'\)return;/.test(zc),
  'Zona Cero sin notice emergente en juego');
ok(/function sofiaSay\(ev,opts\)\{opts=opts\|\|\{\};if\(state==='play'\)return false;/.test(zc),
  'Zona Cero sin frase slim de Sofia en juego');
ok(/#banner,#card,#bubble,#bossCard,#bossDown\{display:none!important\}/.test(css1) &&
   /\.big-banner\{display:none!important\}/.test(zc),
  'avisos grandes de la V105 siguen fuera');
ok(/version: '116\.1\.2'/.test(cfg), 'version 116.1.2');
console.log(`v107_sin_pill_slim: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
