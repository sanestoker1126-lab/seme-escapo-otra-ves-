/* V75 · Puente Grande al nivel de referencia: teselado dentro del frame del atlas
   (raíz de las barras negras), escala enemigo/Sofía 0,7–1,3 con hitboxes intactas,
   HUD sin solape con «VOLVER A MISIONES», reglas y contrato postMessage intactos,
   declaración de fondo verdadera, precache de sus atlas y versión 76.0.0.
   Las métricas visuales (luminancia, negro puro, columnas) las mide en Chromium
   tests/qa_v75_puente_cdp.js; aquí va lo comprobable sin navegador. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const puente = read('puente_grande_sobrevive.html'), ui = read('js/app/puente_ui.js'), css = read('css/puente_grande.css');   // V116.3: marcadores y paneles son HTML
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }

test('teselado dentro del frame: fuera el recorte que pintaba barras negras', () => {
  /* Antes: cropFrac hasta 0,48 + ancho 0,78 = 1,26 del frame asfalto; a la
     derecha del frame el atlas es negro puro (100 %) y salían las barras. */
  assert(!puente.includes('const cropFrac'), 'queda el recorte variable fuera del frame');
  assert(!puente.includes("['far', 0.05"), 'quedan las capas far/mid/street apiladas');
  assert(puente.includes('pgMakeTiles') && puente.includes('tiles.asfalto'), 'mosaico de asfalto cacheado');
  assert(puente.includes('pgDrawBackdrop') && puente.includes('pgDrawGate'), 'muro y puerta dibujados');
  assert(puente.includes('PG_GATE_X = 1600'), 'puerta-objetivo en el centro de la arena');
});

test('la fuente del lienzo se aplica de verdad (título ya no diminuto)', () => {
  assert(puente.includes("_fontDesc.set.call(CX,_font)"), 'el setter de CX.font no aplica al lienzo');
  assert(/<h1>\$\{ash\(\) \? 'ASILO SOMBIS' : 'PUENTE GRANDE'\}/.test(ui) && /\.titulo h1\{[^}]*font-size:min\(4\.4em,7vw\)/.test(css), 'título grande en el menú');
});

test('escala: enemigo común 0,7–1,3× Sofía (72), hitboxes de siempre', () => {
  const bloque = puente.match(/const ETYPES = \{([\s\S]*?)\n\};/)[1];
  const tipos = {};
  for (const m of bloque.matchAll(/(\w+):\s*\{[^}]*h: (\d+), r: (\d+)[^}]*\}/g))
    tipos[m[1]] = { h: +m[2], r: +m[3], boss: /boss: true/.test(m[0]) };
  /* V116.1: 15 de la calle + 9 del Asilo Sombis (modo de la V68, tecla M en el título). */
  const ASILO = ['zombi_cam', 'zombi_corr', 'zombi_escup', 'zombi_enfermero', 'zombi_abom', 'el_carnicero', 'madre_asilo', 'el_nigromante', 'rey_ceniza'];
  assert(Object.keys(tipos).length === 15 + ASILO.length && ASILO.every((k) => tipos[k]), 'tipos leídos: ' + Object.keys(tipos).length);
  for (const [k, t] of Object.entries(tipos)) {
    const ratio = t.h * (t.boss ? 1.15 : 1) / 72;
    if (!t.boss) assert(ratio >= 0.7 && ratio <= 1.3, k + ' escala ' + ratio.toFixed(2));
    else assert(ratio > 1.3, k + ' jefe debe crecer: ' + ratio.toFixed(2));
  }
  /* Radios de contacto originales (la geometría no se tocó). */
  const rOriginal = { rata: 10, band: 16, muni: 16, cjng: 17, mach: 16, fed: 17, biker: 17,
    diablo_e: 18, cerdo_e: 18, dron: 13, bruto: 23, cerdo: 33, parca: 36, diablo: 39, verdugo: 44 };
  /* Asilo: 0,3 × su altura de la V68 (54/52/56/62/78 y jefes 114/124/134/150): el dibujo crece, el contacto no. */
  Object.assign(rOriginal, { zombi_cam: 16, zombi_corr: 16, zombi_escup: 17, zombi_enfermero: 19, zombi_abom: 23,
    el_carnicero: 34, madre_asilo: 37, el_nigromante: 40, rey_ceniza: 45 });
  for (const [k, r] of Object.entries(rOriginal)) assert(tipos[k].r === r, k + ' r=' + tipos[k].r + ' (era ' + r + ')');
  assert(puente.includes('r: d.r || d.h * 0.3'), 'spawn usa el radio declarado');
});

test('HUD sin solape con VOLVER en escritorio y teléfono horizontal', () => {
  /* V116.3: la página avisa que trae sus propias salidas y VOLVER se esconde; los rectángulos de verdad se miden en
     Chromium (qa_v75_puente_cdp.js y navegador_controles.js). */
  assert(puente.includes("pgAvisa('puente_grande_ready', { salida: true })"), 'la página avisa que trae salida propia');
  assert(read('js/app/puente_grande_bridge.js').includes('muestraVolver(!data.salida)'), 'y VOLVER se esconde');
  for (const h of ["boton('salir', '← MISIONES'", "'SALIR A MISIONES' : 'SALIR'", "boton('salir', 'SALIR A MISIONES')"]) assert(ui.includes(h), 'falta la salida: ' + h);
  assert(!(puente + ui).includes("'???'"), 'quedan los ??? de aliados');
  assert(ui.includes('ALIADOS: ') && puente.includes('LA PUERTA SE ABRE EN'), 'aliados y objetivo con nombre');
});

test('reglas intactas: 15 min, oleadas, jefes, tienda, guardado y contrato', () => {
  assert(puente.includes('GAME.time >= 15 * 60 * 60'), 'victoria a los 15 minutos');
  /* V116.1: la calle (WAVES/BOSSES) y el Asilo (WAVES_ASH/BOSSES_ASH) se leen por separado. */
  const bloque = (nombre) => (puente.match(new RegExp('const ' + nombre + ' = \\[([\\s\\S]*?)\\n\\];')) || [, ''])[1];
  const tiempos = (b) => [...b.matchAll(/\{ t: (\d+), +types:/g)].map((m) => +m[1]);
  const jefes = (b) => [...b.matchAll(/\{ t: (\d+), kind: '(\w+)'/g)].map((m) => m[2] + '@' + m[1]);
  const waves = tiempos(bloque('WAVES'));
  assert(JSON.stringify(waves) === JSON.stringify([0, 60, 120, 200, 300, 420, 540, 660, 780]),
    'oleadas cambiadas: ' + waves.join(','));
  const bosses = jefes(bloque('BOSSES'));
  assert(JSON.stringify(bosses) === JSON.stringify(['cerdo@240', 'parca@480', 'diablo@720', 'verdugo@840']),
    'jefes cambiados: ' + bosses.join(','));
  assert(JSON.stringify(tiempos(bloque('WAVES_ASH'))) === JSON.stringify(waves), 'el Asilo usa los mismos tiempos de oleada');
  assert(JSON.stringify(jefes(bloque('BOSSES_ASH'))) === JSON.stringify(['el_carnicero@240', 'madre_asilo@480', 'el_nigromante@720', 'rey_ceniza@840']),
    'jefes del Asilo: ' + jefes(bloque('BOSSES_ASH')).join(','));
  assert(puente.includes("const activeWaves = () => GAME.mode === 'ash' ? WAVES_ASH : WAVES;") &&
    puente.includes("const activeBosses = () => GAME.mode === 'ash' ? BOSSES_ASH : BOSSES;"), 'oleadas y jefes según el modo');
  assert(puente.includes("const SAVE_KEY = 'pg_sobrevive_save_v1'"), 'clave de guardado intacta');
  for (const tipo of ['puente_grande_ready', 'puente_grande_close', 'puente_grande_victory', 'puente_grande_gameover'])
    assert((puente + ui).includes(tipo), 'contrato sin ' + tipo);
  const bridge = read('js/app/puente_grande_bridge.js');
  for (const tipo of ['puente_grande_ready', 'puente_grande_close', 'puente_grande_victory', 'puente_grande_gameover'])
    assert(bridge.includes(tipo), 'puente principal sin ' + tipo);
  for (const opt of ['dificultad', 'shake', 'botones', 'zurdos', 'texto', 'musica', 'efectos', 'vib', 'calm', 'contraste', 'integrado'])
    assert(puente.includes(opt), 'opción heredada perdida: ' + opt);
});

test('avisos justos: horda/jefe 10 s antes y embestida telegrafiada', () => {
  assert(puente.includes('BUSCA ESPACIO') && puente.includes('left <= 600'), 'aviso de jefe anticipado');
  assert(puente.includes('HORDA ') && puente.includes('LUEGO TIENDA'), 'aviso de horda anticipado');
  assert(puente.includes('e.chargeCd <= 30'), 'telégrafo de embestida del Verdugo');
});

test('declaración de fondo verdadera y atlas en el precache', () => {
  const html = read('Se_Me_Fue_El_Camion.html');
  const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map((m) => m[1]);
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.globalThis = ctx; vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  const bg = ctx.CAMION.LEVELS.SPECIAL_MISSIONS.puente_grande.levels[0].background;
  assert(bg.layers.includes('muro-puerta') && bg.layers.includes('asfalto'), 'capas: ' + bg.layers.join(','));
  /* V116.3: lo declarado es lo que se mueve el cielo con su cerro; el muro va pegado a la banqueta (con 0.55 patinaba detrás de la gente). */
  assert(puente.includes('pgVuelta(cam.x * ' + String(bg.parallax).replace(/^0/, '') + ' + 60'), 'paralaje del cielo declarado: ' + bg.parallax);
  assert(/const pgGateScreenX = \(\) => PG_GATE_X - cam\.x;|function pgGateScreenX\(\) \{ return PG_GATE_X - cam\.x; \}/.test(puente), 'el portón se mueve igual que la calle');
  assert(fs.existsSync(path.join(ROOT, bg.src || '')), 'fondo declarado que no existe: ' + bg.src);
  const sw = read('sw.js');
  for (const a of ['atlas_parallax_calle', 'atlas_enem2', 'atlas_powers', 'atlas_player',
    'atlas_city2', 'atlas_props2', 'atlas_road'])
    assert(sw.includes('assets/puente_grande/') && sw.includes(a + '.webp'), 'fuera del precache: ' + a);
  assert(sw.includes('...PUENTE_ART'), 'PUENTE_ART no entra en PRECACHE');
  const penal = eval(sw.match(/\[[^[\]]*\]\.map\(\(n\) => `assets\/puente_grande\/penal\/\$\{n\}\.webp`\)/)[0]);
  for (const f of penal) assert(fs.existsSync(path.join(ROOT, f)) && read('puente_grande_sobrevive.html').includes(f.split('/').pop()), 'pieza del penal: ' + f);
  assert(penal.length === 6, 'piezas del penal: ' + penal.length);
});

test('versión 116.5.0 consistente y HTML↔sw sin desajustes', () => {
  assert(read('js/core/config.js').includes("version: '116.5.0'"), 'config');
  assert(read('package.json').includes('"version": "116.5.0"'), 'package');
  assert((read('package-lock.json').match(/"version": "116\.5\.0"/g) || []).length >= 2, 'lock');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.5.0'"), 'sw cache');
  const h = Object.fromEntries([...html.matchAll(/(js\/[^"?]+|css\/[^"?]+)\?v=([^"]+)/g)].map((m) => [m[1], m[2]]));
  const code = sw.match(/const CODE=\[(.*?)\];/)[1];
  const s = Object.fromEntries([...code.matchAll(/"([^"?]+)\?v=([^"]+)"/g)].map((m) => [m[1], m[2]]));
  const bad = Object.keys(h).filter((k) => k in s && h[k] !== s[k]);
  assert(bad.length === 0, 'desajustes ?v=: ' + bad.join(','));
  assert(h['js/core/config.js'] === '116.5.0' && h['js/core/levels.js'] === '116.5.0', '?v= de lo tocado');   // V116.1: levels.js cambia en la unión
  /* Android deriva versionName/versionCode de config.js: 76.0.0 → 760000. */
  assert(read('android/app/build.gradle').includes('js/core/config.js'), 'Android deriva de config');
});

let fail = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log('✓ ' + name); }
  catch (e) { fail++; console.log('✗ ' + name + '\n  ' + e.message); }
}
console.log(`\nv75_puente: ${tests.length - fail}/${tests.length}`);
process.exit(fail ? 1 : 0);
