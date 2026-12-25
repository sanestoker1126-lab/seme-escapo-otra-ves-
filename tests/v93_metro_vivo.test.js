/* V93 · Metro vivo Línea 3 de Guadalajara (siguiente peor tras re-auditar 48
   capturas entrada+mitad con luminancia Rec.709 y oscuro = lum < 40: mitad
   Metro lum 63,0 / 28,2 % oscuro, centro 76,1; entrada 66,2).
   La estación se lee como Metro de Guadalajara iluminado, no túnel genérico:
   azulejo claro, franja magenta/dorada de la línea, letrero y mapa de línea
   entre columnas, carteles abstractos tapatíos sin texto inventado, banda
   táctil, foso-refugio legible y filo pisable claro. Geometría/enemigos/
   economía/guardado intactos. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
function loadCore() {
  const html = read('Se_Me_Fue_El_Camion.html');
  const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map((m) => m[1]);
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.globalThis = ctx; vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  vm.runInContext(read('js/app/guadalajara_scene.js'), ctx, { filename: 'guadalajara_scene.js' });
  return ctx.CAMION;
}
const NS = loadCore(), C = NS.CONFIG, GS = NS.GdlScene;
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
const lum = (hex) => { const n = parseInt(hex.slice(1), 16);
  return 0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255); };
const GDL = NS.LEVELS.MISSIONS[1].levels;
const byId = (id) => GDL.find((d) => d.id === id);

test('metro vivo declarado y acotado al metro', () => {
  const z = GS.zoneInfo('metro');
  // V116 «Metro subterráneo»: el túnel tiene arte propio (own) además de la estación viva.
  assert(z.metroVivo === true && z.tunnel === true && z.hour === 'tunel' && z.own === true && z.metroSubterraneo === true, 'zona ' + JSON.stringify(z));
  assert(GS.zoneInfo('zapopan').metroVivo === false && GS.zoneInfo('anden_tren_ligero').metroVivo === false,
    'metro vivo solo en el Metro');
  assert(GS.metroVivo.wall === '#5f8794' && GS.metroVivo.franja === '#a02c5c', 'vivo ' + JSON.stringify(GS.metroVivo));
  const scene = read('js/app/guadalajara_scene.js');
  for (const s of ['ESTACIÓN VIVA LÍNEA 3 DE GUADALAJARA', 'metroMapSprite', 'metroPosterSprite',
    'Mapa de línea L3', 'Banda táctil amarilla', 'drawMetroTunnel(ctx, o, clip, top, vw, vh, alpha, q, hasOwn)',   // V116: + hasOwn (túnel con arte propio)
    'tira de mapa de línea en el cuerpo'])
    assert(scene.includes(s), 'identidad metro: ' + s);
});

test('estación iluminada sin lavar el túnel ni inventar texto', () => {
  const sky = GS.metroVivo.sky;
  assert(lum(sky[0]) > 80 && lum(sky[0]) < 115, 'bóveda sigue túnel: lum ' + Math.round(lum(sky[0])));
  assert(lum(GS.metroVivo.wall) > 120, 'azulejo claro lum ' + Math.round(lum(GS.metroVivo.wall)));
  const scene = read('js/app/guadalajara_scene.js');
  const poster = scene.slice(scene.indexOf('function metroPosterSprite'), scene.indexOf('/* V73 · METRO'));
  assert(!poster.includes('fillText'), 'cartel sin texto legible inventado');
  const render = read('js/app/render.js');
  assert(render.includes("'#173a30'") && !render.includes("fillRect(pit.x1, pit.y, w, d, '#0a1410')"),
    'foso-refugio legible, no hueco negro');
  assert(render.includes("'#071216'"), 'boca de túnel oscura legible (peligro)');
  const pal = scene.match(/metro:\s+\{ base: '(#[0-9a-f]{6})'/);
  assert(pal && lum(pal[1]) > 140, 'cuerpo azulejo claro lum ' + (pal && Math.round(lum(pal[1]))));
  assert(scene.includes("style==='metro'"), 'cuerpo de estación casi opaco');
});

test('calma congela pulso, calidad baja degrada', () => {
  const scene = read('js/app/guadalajara_scene.js');
  const fn = scene.slice(scene.indexOf('function drawMetroTunnel'), scene.indexOf('/* V90 · COLONIA'));
  assert(fn.includes('const calm = !!o.calm'), 'calma llega al Metro vivo');
  assert(fn.includes('const T = calm ? 0 : (o.t || 0)'), 'pulso congelado en calma');
  assert(fn.includes('q >= 0.62') && fn.includes('q >= 0.72'), 'calidad baja sin mapa/cartel/banda táctil');
  assert(read('js/app/render.js').includes('calm: !!ropt.calm'), 'render pasa calma a drawBand');
});

test('geometría, enemigos, jefe y economía intactos', () => {
  const d = byId('metro');
  assert(GDL.indexOf(d) === 7, 'tramo 8/14');
  assert(d.boss.kind === 'rat' && d.boss.hp === 6, 'jefe intacto');
  assert(d.shade === 0.04 && d.foeBudget === 8 && d.obstacleBudget === 2, 'presupuestos intactos');
  assert(d.file === 'assets/scenes/generated/metro_subterraneo_v116.webp' && d.skin === 'scaffold', 'fondo/piel intactos (fondo V116)');
  assert(d.map.surfaces.length > 0 && d.map.surfaces.some((s) => s.start) && d.map.surfaces.some((s) => s.exit),
    'superficies trazadas con inicio/salida: ' + d.map.surfaces.length);
});

test('versión 116.1.2 consistente y HTML<->sw sin desajustes', () => {
  assert(C.version === '116.1.2' && /v116/.test(C.build), 'config ' + C.version + ' ' + C.build);
  assert(read('package.json').includes('"version": "116.1.2"'), 'package');
  assert(read('package-lock.json').includes('"version": "116.1.2"'), 'lock');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.1.2'"), 'sw cache');
  const grab = (txt) => Object.fromEntries([...txt.matchAll(/"?(js\/[^"?]+\.js)\?v=([0-9.]+)"?/g)].map((m) => [m[1], m[2]]));
  const h = grab(html), s = grab(sw);
  for (const f of Object.keys(h)) if (s[f]) assert(h[f] === s[f], 'HTML<->sw ' + f + ' ' + h[f] + '/' + s[f]);
  assert(h['js/app/guadalajara_scene.js'] === '116.1.2' && s['js/app/guadalajara_scene.js'] === '116.1.2', '?v= guadalajara_scene renovado');
  assert(h['js/app/render.js'] === '116.1.2' && s['js/app/render.js'] === '116.1.2', '?v= render renovado');
  assert(read('package.json').includes('tests/v93_metro_vivo.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v93_metro_vivo: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
