/* V100 · «Quita las antiguas capas que quedaron por debajo, solo deja los
   verdaderos» (Viridiana). Auditoría del orden de dibujo de todos los
   niveles/modos sobre V99 (63 capturas antes, mismo método Rec.709).
   Retiradas: viñeta CSS duplicada sobre todo el juego; en Guadalajara el
   cielo/sol/luna/estrellas pintados debajo de la imagen propia que los
   tapaba, el velo interior duplicado y el hito procedural fantasma sobre
   la foto verdadera; atmósfera V56 (velo+motivos) sobre el fondo; capa de
   ambiente en mosaico sobre las láminas pintadas; fachada terminal vieja
   sobre la Plaza; en Cross el cielo bajo el panorama y el relieve viejo
   sobre panorama+motivo; código muerto drawBuildingFacade/drawNeighborhood.
   Respaldos condicionados se quedan: cielo/hito/relieve solo si falta la
   imagen verdadera. Geometría/enemigos/economía/guardado/canon intactos. */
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
const scene = read('js/app/guadalajara_scene.js');
const render = read('js/app/render.js');
const cross = read('js/app/motocross_render.js');
const css = read('css/game.css');
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }

test('Guadalajara: sin cielo/sol/luna bajo la imagen, sin velo duplicado ni hito fantasma', () => {
  assert(scene.includes('if (!own && !zone.tunnel)'), 'cielo viejo solo como respaldo sin imagen');
  assert(!scene.includes("o.sc.id === 'gdl_noche' ? 0.54"), 'fuera hito fantasma Colonias');
  assert(!scene.includes("o.sc.id === 'plaza_jacarandas' ? 0.52"), 'fuera hito fantasma Plaza');
  assert(!scene.includes('Velo de contraste suave tras la ruta'), 'fuera velo interior duplicado');
  assert(GS.landmarkAlpha === 0 && GS.coloniasViva.markAlpha === 0
    && GS.plazaViva.markAlpha === 0 && GS.zapopanViva.markAlpha === 0, 'hitos fantasma declarados en 0');
  // El respaldo completo sigue existiendo si la imagen falta.
  assert(scene.includes('Respaldo procedural completo'), 'respaldo sin imagen intacto');
  assert(scene.includes('markSprite(zone.mark)'), 'hito solo en respaldo');
  // Capas verdaderas intactas: imagen propia, suelo vivo, cuerpos, zonas vivas.
  for (const s of ['Imagen propia a cobertura total', 'drawColoniasViva', 'drawPlazaViva',
    'drawZapopanViva', 'drawMetroTunnel', 'groundSprite(zone.ground)', 'drawPlatformBodies'])
    assert(scene.includes(s), 'capa verdadera intacta: ' + s);
});

test('render: sin atmósfera V56, sin ambiente en mosaico, sin fachada terminal ni código muerto', () => {
  assert(!render.includes('function drawBuildingFacade(sc'), 'fuera drawBuildingFacade muerta');
  assert(!render.includes('function drawNeighborhood(G'), 'fuera drawNeighborhood muerta');
  assert(!render.includes('function ambientSprite'), 'fuera ambiente en mosaico sobre la lámina');
  assert(!render.includes('Velo muy tenue, sin oscurecer siluetas'), 'fuera velo/motivos V56');
  assert(render.includes('queda solo la placa del tramo'), 'placa del tramo se queda');
  assert(!render.includes('Terminal: fachada, banqueta'), 'fuera fachada terminal sobre la Plaza');
  assert(render.includes('PLAZA DE LAS JACARANDAS'), 'rótulo y calle verdaderos intactos');
  // Verdaderas intactas: láminas, bandas, grado nocturno, patio vivo, grado cine.
  for (const s of ['function drawDepthArt', 'function drawSceneBands', 'function gradeNight',
    'function drawPatioVivo', 'function drawCinemaGrade', 'function drawPlatforms'])
    assert(render.includes(s), 'capa verdadera intacta: ' + s);
});

test('Cross y CSS: sin cielo bajo el panorama, sin relieve viejo, sin viñeta duplicada', () => {
  assert(cross.includes('if (!imgOk(bg0))'), 'cielo Cross solo como respaldo');
  assert(cross.includes('ctx.globalAlpha = 1;   // V100: panorama verdadero opaco'), 'panorama opaco');
  assert(!cross.includes('drawRidge(0.32'), 'fuera relieve viejo sobre el panorama');
  assert(cross.includes('drawRidge(0.14'), 'relieves de respaldo intactos');
  assert(cross.includes('motifSprite(motif)'), 'motivo verdadero de cada pista intacto');
  assert(!css.includes('#wrap:after'), 'fuera viñeta CSS duplicada');
  assert(scene.includes("fade.addColorStop(1, 'rgba(10,8,18,0)')"), 'fundido del suelo vivo, no banda sólida');
  assert(!scene.includes('function cloudSprite') && !scene.includes('function midSprite'), 'fuera sprites muertos GDL');
  assert(render.includes('return ropt.contrast ? a * 0.55 : a;'), 'contraste reduce el velo (estaba en comentario)');
});

test('geometría, enemigos, economía, par y canon intactos', () => {
  const GDL = NS.LEVELS.MISSIONS[1].levels;
  for (const id of ['gdl_noche', 'plaza_jacarandas', 'zapopan', 'metro']) {
    const d = GDL.find((x) => x.id === id);
    assert(d && d.map.surfaces.length > 0 && d.boss && d.foeBudget > 0, id + ' intacto');
  }
  assert(GS.zoneInfo('gdl_noche').apagon === true, 'Colonias sigue apagón');
  assert(GS.zoneInfo('plaza_jacarandas').night === true, 'Plaza sigue noche');
});

test('versión 116.4.0 consistente y HTML<->sw sin desajustes', () => {
  assert(C.version === '116.4.0' && /v116/.test(C.build), 'config ' + C.version + ' ' + C.build);
  assert(read('package.json').includes('"version": "116.4.0"'), 'package');
  assert(read('package-lock.json').includes('"version": "116.4.0"'), 'lock');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.4.0'"), 'sw cache');
  const grab = (txt) => Object.fromEntries([...txt.matchAll(/"?(js\/[^"?]+\.js)\?v=([0-9.]+)"?/g)].map((m) => [m[1], m[2]]));
  const h = grab(html), s = grab(sw);
  for (const f of Object.keys(h)) if (s[f]) assert(h[f] === s[f], 'HTML<->sw ' + f + ' ' + h[f] + '/' + s[f]);
  assert(read('package.json').includes('tests/v100_capas_verdaderas.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v100_capas_verdaderas: ' + pass + '/' + tests.length);
process.exit(fail ? 1 : 0);
