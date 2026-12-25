/* V116.1.2 · Que una sincronización de Zona Cero no borre el acomodo del marcador ni los arreglos de imagen. Las cajas de verdad se miden
   en tests/navegador_zona_cero_hud.js (Chromium); aquí solo se cuida que las piezas sigan en su sitio. */
'use strict';
const fs = require('fs'), path = require('path');
const z = fs.readFileSync(path.join(__dirname, '..', 'zona_cero.html'), 'utf8');
let ok = 0, bad = 0;
const check = (c, m) => { c ? ok++ : bad++; console.log((c ? '✓ ' : '✗ ') + m); };
const hud = z.slice(z.indexOf('<div class="hud">'), z.indexOf('<div class="toast"'));
check((z.match(/id="eliteHud"/g) || []).length === 1 && hud.includes('id="eliteHud"'), 'la barra del jefe vive dentro del marcador');
check((hud.match(/<div/g) || []).length === (hud.match(/<\/div>/g) || []).length, 'el marcador cierra todas sus cajas');
check(z.includes('.hud .elite-hud{position:static'), 'la barra sigue el flujo del marcador');
check(z.includes("grid-template-areas:'crouch mark melee fire' 'jump dodge melee fire'"), 'con poca altura los botones van en dos renglones');
check(z.lastIndexOf('.hud .elite-hud{position:static') > z.lastIndexOf('.elite-hud{top:'), 'las reglas nuevas van después de las de V52');
/* Estática: precisión, pow() con base negativa y profundidad (se ve en teléfonos; en Chromium sin GPU no) */
const lee = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), main = lee('js/app/main.js'), pg = lee('puente_grande_sobrevive.html');
check(z.includes("const vs='precision highp float;") && /varying HP vec3 worldPos;varying HP vec2 vUv/.test(z), 'posiciones y texturas de Zona Cero en highp');
check(!/pow\(1\.-/.test(z), 'ningún pow() del sombreador con base que pueda salir negativa');
check(/let depth24=true;const NEAR=2;/.test(z) && z.includes('ww/hh,NEAR,170') && z.includes('gl.DEPTH_STENCIL:gl.DEPTH_COMPONENT16'), 'profundidad de 24 bits, con respaldo de 16');
/* Memoria de video perdida: los tres lienzos se recuperan */
check(z.includes("'webglcontextlost'") && z.includes("'webglcontextrestored'") && main.includes("'contextrestored'") && pg.includes("'contextrestored'"), 'los tres modos se recuperan si se pierde la memoria de video');
console.log('\n' + ok + '/' + (ok + bad) + ' pruebas superadas');
process.exit(bad ? 1 : 0);
