/* V89 · Espacio superficie viva y legible (siguiente peor tras re-auditar 44 capturas:
   entrada Espacio lum central 45,2 con 64 % casi negro; su mitad/cueva 92 ya leía bien).
   Contratos: luz solo en zona de cielo/superficie, balizas solo en plataformas trazadas
   de superficie, geometría/gravedad/jefe intactos y versión consistente. */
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
  vm.runInContext(read('js/app/depth_layers.js'), ctx, { filename: 'depth_layers.js' });
  return ctx.CAMION;
}
const NS = loadCore(), C = NS.CONFIG, DL = NS.DepthLayers;
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }

test('zona de cielo acotada: nebulosa/Tierra solo superficie, cueva sin luz nueva', () => {
  assert(DL.MOON_SKY_LIFT[1] <= 760 && DL.MOON_SKY_LIFT[0] < 0, 'lift ' + DL.MOON_SKY_LIFT);
  assert(DL.MOON_SURFACE_Y === 1650, 'superficie hasta ' + DL.MOON_SURFACE_Y);
  const src = read('js/app/depth_layers.js');
  for (const s of ['moonNebula', 'moonEarth', 'Tierra naciente', 'Resplandor de horizonte',
    "globalCompositeOperation = 'lighten'", 'destination-in'])
    assert(src.includes(s), 'identidad cielo: ' + s);
  assert(/fade\.addColorStop\(0\.68/.test(src), 'fundido de alfa antes de la cueva');
});

test('balizas de pista solo en plataformas trazadas de superficie (dibujo real)', () => {
  const rects = [];
  const grad = { addColorStop() {} };
  const c = { save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, arc() {}, fill() {},
    stroke() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, closePath() {}, translate() {},
    scale() {}, rotate() {}, setLineDash() {}, drawImage() {},
    createLinearGradient: () => grad, createRadialGradient: () => grad,
    fillRect(x, y, w, h) { rects.push({ x, y, w, h }); } };
  const plat = (x1, x2, y) => ({ region: 'main', hidden: true, kind: 'floor', x1, x2, y });
  const G = { tramo: 0, room: null, cam: { x: -700, y: -100 }, view: { w: 1500, h: 1400 },
    world: { scenes: [{ theme: 'espacial' }], bounds: { x1: -1200, x2: 3200 },
      platforms: [plat(-600, 0, 336), plat(200, 1600, 1033), plat(-600, 600, 3000)] } };
  DL.draw(c, G, { x1: -740, x2: 1900, y1: -160, y2: 1300 }, 1, 'back', { q: 1 });
  assert(rects.some((r) => Math.abs(r.y - 334.8) < 0.01 && r.h === 2.6), 'filo pisable cubierta estación');
  assert(rects.some((r) => Math.abs(r.y - 1031.8) < 0.01), 'filo plataforma de aterrizaje');
  assert(!rects.some((r) => Math.abs(r.y - 2998.8) < 0.01), 'sin balizas/filo en la cueva');
  // Vista profunda (cueva/ciudad): nada de superficie se dibuja.
  rects.length = 0;
  G.cam.y = 2600;
  DL.draw(c, G, { x1: -740, x2: 1900, y1: 2540, y2: 3900 }, 1, 'back', { q: 1 });
  assert(!rects.some((r) => r.h === 2.6), 'sin filo de superficie en lo profundo');
  const src = read('js/app/depth_layers.js');
  for (const s of ['moonBeacon', 'huellas de rover', 'cristales con brillo', 'Polvo lunar a la deriva',
    'calm ? 0.75', 'q < 0.78 ? 96 : 64'])
    assert(src.includes(s), 'identidad superficie: ' + s);
});

test('geometría, gravedad, jefe y economía intactos', () => {
  const d = NS.LEVELS.MISSIONS[3].levels[0];
  assert(d.id === 'espacial' && d.gravity === 0.72, 'gravedad 0,72');
  assert(d.boss.name === 'EMPERADOR MARCIANO' && d.boss.hp === 8, 'jefe intacto');
  assert(d.shade === 0.08 && d.wash === 0x0b0a28, 'shade/wash sin tocar');
  const s = d.map.surfaces;
  assert(s.length === 56, 'superficies trazadas ' + s.length);
  assert(s[0].y === 336 && s[0].start === true, 'cubierta estación y=336');
  assert(s[s.length - 1].exit === true, 'salida intacta');
  const render = read('js/app/render.js');
  assert(/espacial:\s+\{ vig: '#04030d', vigA: 0\.38/.test(render), 'viñeta espacial suave (velo apilado)');
  assert(render.includes('calm: !!ropt.calm'), 'calma llega a las balizas');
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
  assert(h['js/app/depth_layers.js'] === '116.4.0' && s['js/app/depth_layers.js'] === '116.4.0', '?v= depth_layers renovado');
  assert(h['js/app/render.js'] === '116.4.0' && s['js/app/render.js'] === '116.4.0', '?v= render');
  assert(read('package.json').includes('tests/v89_espacio_superficie.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v89_espacio_superficie: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
