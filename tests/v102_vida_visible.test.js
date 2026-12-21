/* V102 · «Continua mejorando cada nivel i enfócate en realizar cambios y
   mejoras reales y visibles» (Viridiana). Cada nivel/mundo del host recibe un
   prop protagonista grande, animado y con identidad del lugar, dibujado en el
   camino de producción tras plataformas/terreno/entidades (nunca sobre HUD ni
   controles): Escuela x3, Guadalajara x14, Submarino x3, Espacio, Parafalls
   x3, Huentitán, Metro L3, Calzada x5 actos, Cross x3 pistas, Puente Grande.
   Nada de solo brillo/tinte. Geometría/enemigos/economía/par/guardado intactos.
   Esta suite caza la regresión V46: detalle en código que el draw salta. */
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
  return ctx.CAMION;
}
const NS = loadCore(), C = NS.CONFIG;
const render = read('js/app/render.js'), chase = read('js/app/chase_render.js'),
  cross = read('js/app/motocross_render.js'), puente = read('puente_grande_sobrevive.html');
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }

test('prop declarado para cada escena del host (escuela/gdl/sub/espacio/parafalls/especiales)', () => {
  const m = render.match(/props: \{([\s\S]*?)\n    \}/);
  assert(m, 'tabla VIDA102.props');
  const props = Object.fromEntries([...m[1].matchAll(/(\w+): '(\w+)'/g)].map((x) => [x[1], x[2]]));
  const ids = [];
  for (const mission of NS.LEVELS.MISSIONS) for (const l of mission.levels) ids.push(l.id);
  ids.push('huentitan', 'metro_l3');
  for (const id of ids) assert(props[id], 'sin prop visible: ' + id);
  assert(Object.keys(props).length >= 26, 'props ' + Object.keys(props).length);
  assert(new Set(Object.values(props)).size >= 24, 'props casi todos distintos: ' + new Set(Object.values(props)).size);
  for (const kind of new Set(Object.values(props)))
    assert(render.includes("kind === '" + kind + "'") || render.includes("|| kind === '" + kind + "'"),
      'pintor del prop ' + kind);
});

test('el prop se dibuja en producción tras plataformas (regresión V46: nada invisible)', () => {
  assert(render.includes('drawVida102(G, V, T);   // V102'), 'llamado en draw()');
  const iCasc = render.indexOf('drawCascades(G, V, T);');
  const iVida = render.indexOf('drawVida102(G, V, T);');
  const iPlat = render.indexOf('drawPlatforms(G, V);');
  const iFoes = render.indexOf('drawFoes(G, V, T);');
  assert(iCasc < iPlat && iPlat < iVida && iVida < iFoes, 'orden: fondo < plataformas < prop < enemigos (la lamina pintada tapaba el prop si iba antes)');
  assert(render.includes("anclaje: 'superficie'") && render.includes("dibujo: 'produccion'"), 'anclaje declarado');
  assert(render.includes('w >= 120 && p.y > V.y1') && !render.includes('&& !p.hidden && p.y'), 'anclado a superficies anchas, incluidas las hidden de mundos pintados');
  assert(render.includes('vida102: VIDA102'), 'exportado para QA');
  for (const s of ['MIGUEL HIDALGO', 'TACOS', 'CATEDRAL', 'ZAPOPAN', 'TERMINAL', 'LÍNEA 3',
    'ARTESANÍAS', 'BOLETOS', 'MIRADOR', 'PLAZA · KIOSCO', 'HUENTITÁN', 'LUNA'])
    assert(render.includes(s), 'letrero visible: ' + s);
});

test('Calzada x5 actos y Cross x3 pistas con prop propio en producción', () => {
  assert(chase.includes("props: ['tejuino', 'operativo', 'grua', 'zopilotes', 'mirador_barranca']"), 'actos calzada');
  assert(chase.includes('drawVida102(S, L, T);   // V102'), 'llamado calzada en draw()');
  assert(chase.indexOf('sidewalk(S, L);') < chase.indexOf('drawVida102(S, L, T);'), 'tras banqueta, antes de calle/tráfico');
  for (const s of ['TEJUINO', 'OPERATIVO', 'OBRA', 'LOS ZOPILOTES', 'BARRANCA'])
    assert(chase.includes(s), 'letrero calzada: ' + s);
  assert(cross.includes("props: { lomas: 'grada', canon: 'arco_cascada', freestyle: 'arco_meta' }"), 'pistas cross');
  assert(cross.includes('drawVida102(S, TR, sx, sy, k, viewX1, viewX2, T);   // V102'), 'llamado cross en draw()');
  assert(cross.indexOf('drawVida102(S, TR,') < cross.indexOf('drawTerrain(S, TR,'), 'tras el terreno, nunca sobre la moto');
  assert(cross.includes('RANCHO · LOMAS') && cross.includes('FREESTYLE'), 'letreros cross');
});

test('Puente Grande: reflectores y helicóptero tras las entidades', () => {
  assert(puente.includes('const PG_VIDA102 = { reflectores: 2, helicoptero: true };'), 'declarado puente');
  assert(puente.includes('pgDrawVida102(horizon);   // V102'), 'llamado puente en drawWorld()');
  assert(puente.indexOf('pgDrawFloor(gy0);') < puente.indexOf('pgDrawVida102(horizon);'), 'sobre fondo/suelo');
  assert(puente.indexOf('pgDrawVida102(horizon);') < puente.indexOf('ADAPTIVE.quality >= 0.70) drawApocalypseWrecks(sx, sy)'), 'antes de coches/entidades');
  assert(puente.includes('get vida102(){return PG_VIDA102;}'), 'QA puente');
});

test('geometría, economía, par y canon intactos; versión 113.0.0 consistente', () => {
  assert(NS.LEVELS.MISSIONS.length === 5, '5 misiones');
  assert(NS.LEVELS.MISSIONS[1].levels.length === 14, 'Guadalajara 14 tramos');
  assert(NS.Chase.SECTIONS.length === 5, 'Calzada 5 actos');
  assert(C.version === '113.0.0' && /v113/.test(C.build), 'config ' + C.version + ' ' + C.build);
  assert(read('package.json').includes('"version": "113.0.0"'), 'package');
  assert(read('package-lock.json').includes('"version": "113.0.0"'), 'lock');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '113.0.0'"), 'sw cache');
  for (const f of ['js/app/render.js', 'js/app/chase_render.js', 'js/app/motocross_render.js'])
    assert(html.includes(f + '?v=113.0.0') && sw.includes(f + '?v=113.0.0'), 'renovado ' + f);
  const grab = (txt) => Object.fromEntries([...txt.matchAll(/"?(js\/[^"?]+\.js)\?v=([0-9.]+)"?/g)].map((m) => [m[1], m[2]]));
  const h = grab(html), s = grab(sw);
  for (const f of Object.keys(h)) if (s[f]) assert(h[f] === s[f], 'HTML<->sw ' + f + ' ' + h[f] + '/' + s[f]);
  assert(read('package.json').includes('tests/v102_vida_visible.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v102_vida_visible: ' + pass + '/' + tests.length);
process.exit(fail ? 1 : 0);
