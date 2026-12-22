/* Corrección V86/V87 · Nada tapa la cinemática Cross: el banner de tramo
   («TRAMO 1/3 · ¡NIVEL NUEVO!») y el aviso «¡A RAMPEAR!» esperan mientras el
   flashback de Papito (V86) o la llegada de Sofía (V85) estén activos, y
   salen al entrar a gameplay. Entradas sin cinemática intactas. */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗', m); } };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const main = read('js/app/main.js'), sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');

// Cableado del diferido en main.js
ok(main.includes('let crossCinePending = [];'), 'cola de avisos diferidos existe');
ok(main.includes("if ((e.type === 'chapter' || e.type === 'message') && crossCineActive()) { crossCinePending.push(e); continue; }"),
  'banner de tramo y aviso se difieren durante cualquier fase de cinemática');
ok(main.includes('flushCrossCinePending();   // al acabar/saltar la última fase'), 'la cola se suelta en el bucle al terminar la cinemática');
ok(main.includes('if (!crossCinePending.length || crossCineActive()) return;'),
  'saltar el flashback a la llegada NO suelta el banner (sigue habiendo fase activa)');
ok((main.match(/crossCinePending = \[\];/g) || []).length >= 4, 'cola limpia al entrar, salir y reintentar Cross');
// Sin cinemática no cambia nada: el diferido exige cinemática activa
ok(main.includes("const crossCineActive = () => !!(MXR && MXR.cinematicActive && MXR.cinematicActive());"),
  'sin cinemática activa no se difiere nada (segunda entrada / cinemáticas off / calma intactas)');
// Sin bump de versión; caché renovada para que el cambio llegue
ok(read('js/core/config.js').includes("version: '116.2.0'"), 'versión 116.2.0 (corrección incluida en el bump V88)');
ok(sw.includes("CACHE_PREFIX + '116.2.0'"), 'CACHE del SW 116.2.0 incluye la corrección');
ok(html.includes('js/app/main.js?v=116.2.0') && sw.includes('"js/app/main.js?v=116.2.0"'), 'main.js renovado HTML↔sw');

// Lógica de fases: diferir en flashback, seguir difiriendo en llegada, soltar en gameplay
globalThis.window = globalThis;
require(path.join(ROOT, 'js/app/motocross_render.js'));
const MXR = globalThis.CAMION.MotocrossRender;
const defer = () => MXR.cinematicActive();   // mismo predicado que usa main.js
ok(!defer(), 'entrada sin cinemática: banner inmediato como antes');
MXR.startFlashback(true);
ok(MXR.flashbackActive() && defer(), 'flashback activo: banner y ¡A RAMPEAR! ocultos');
MXR.skipCinematic();
ok(MXR.introActive() && defer(), 'saltar flashback pasa a llegada y el banner sigue oculto');
MXR.skipCinematic();
ok(!defer(), 'saltar llegada entra a gameplay y el banner puede salir');
MXR.startIntro();
ok(MXR.introActive() && defer(), 'solo llegada (flashback ya visto): banner oculto');
MXR.skipIntro();
ok(!defer(), 'fin de llegada: gameplay sin diferido');
MXR.startFlashback(false); MXR.skipCinematic();
ok(!defer(), 'flashback solo salta directo a gameplay');

console.log(`cross_sin_banner_cinematica: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
