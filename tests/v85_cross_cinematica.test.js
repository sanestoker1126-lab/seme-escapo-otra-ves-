/* V85 · Cinemática de llegada a Cross: hoja intro, fases, salto y cableado. */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗', m); } };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

ok(fs.existsSync(path.join(ROOT, 'assets/motocross/cross_intro_sheet.webp')), 'hoja intro existe');
const mr = read('js/app/motocross_render.js'), main = read('js/app/main.js'), sw = read('sw.js');
for (const n of ['llega_camina_1','llega_camina_2','se_detiene','agarra_manubrio','pasa_pierna','sentada_acomoda','lista','arranca'])
  ok(mr.includes(n), 'fase ' + n);
ok(mr.includes('cell: [448, 256], anchor: [256, 246]'), 'celda/ancla intro');
ok(mr.includes('cross_intro_sheet.webp'), 'render usa hoja intro');
ok(mr.includes('CROSS_INTRO.src, SOFIA_MOTO.src') || mr.includes('CROSS_INTRO.src'), 'intro en urls de precarga');
ok(sw.includes('assets/motocross/cross_intro_sheet.webp'), 'intro en precache SW');
ok(main.includes("CROSS_CINE_KEY = 'camion-cinematic-cross-seen'"), 'clave vista una vez');
ok(main.includes('opt.cinematics && !calm()'), 'respeta opción cinemáticas y calma');
ok(main.includes('MXR.startIntro()'), 'arranca al entrar a Cross');
ok(main.includes('MXR.skipIntro()'), 'salto cableado');
ok(main.includes("canvas.addEventListener('pointerdown'"), 'tap salta la cinemática');
ok(read('js/core/config.js').includes("version: '116.2.0'"), 'versión 116.2.0');
ok(sw.includes("CACHE_PREFIX + '116.2.0'"), 'cache SW 116.2.0');

// Lógica de fases sin DOM: cargar el render con un global mínimo.
globalThis.window = globalThis;
require(path.join(ROOT, 'js/app/motocross_render.js'));
const MXR = globalThis.CAMION.MotocrossRender;
ok(!!MXR && !!MXR.CROSS_INTRO, 'MotocrossRender expone CROSS_INTRO');
ok(MXR.CROSS_INTRO.names.length === 8 && MXR.CROSS_INTRO.durations.length === 8, '8 frames con duración');
ok(MXR.INTRO_TOTAL > 3 && MXR.INTRO_TOTAL < 5, 'cinemática corta (' + MXR.INTRO_TOTAL.toFixed(2) + ' s)');
ok(MXR.introFrameAt(0) === 0 && MXR.introFrameAt(0.5) === 1 && MXR.introFrameAt(2) === 4 && MXR.introFrameAt(MXR.INTRO_TOTAL - 0.01) === 7, 'fases por tiempo');
ok(MXR.introFrameAt(MXR.INTRO_TOTAL) === -1 && MXR.introFrameAt(-1) === -1, 'fuera de rango = gameplay');
ok(!MXR.introActive(), 'inactiva por defecto');
MXR.startIntro(); ok(MXR.introActive(), 'activa tras startIntro');
MXR.skipIntro(); ok(!MXR.introActive(), 'skipIntro la apaga al instante');

console.log(`v85_cross_cinematica: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
