/* V104 · «Solucionalo» (Viridiana): el límite honesto de la V101 era que el
   multifamiliar de 5 pisos se comprimía dentro del cuerpo de la plataforma.
   Solución: escala real del juego (38 u = 1 m, Sofía 62 u = 1,63 m) con el
   edificio como capa verdadera de fondo a altura completa detrás del plano de
   juego: la plataforma es su azotea y baja 5 pisos de 2,9 m (110,2 u c/u,
   alto 14,5 m = 551 u) hasta el portal de 2,15 m (81,7 u). Plataformas y
   cuerpos de abajo se dibujan delante; nada genérico debajo (V100). */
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
const NS = loadCore(), C = NS.CONFIG, GS = NS.GdlScene, mf = GS.multifamiliar;
const scene = read('js/app/guadalajara_scene.js');
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 0.2 : t);

test('escala real declarada: 38 u/m, piso 2,9 m, puerta 2,15 m, alto 14,5 m', () => {
  const e = mf.escala;
  assert(e && e.uPerM === 38, '38 u/m');
  assert(e.pisos === 5 && near(e.pisoM, 2.9) && near(e.pisoU, 2.9 * 38), 'piso 2,9 m = 110,2 u');
  assert(near(e.puertaM, 2.15) && near(e.puertaU, 2.15 * 38), 'puerta 2,15 m = 81,7 u');
  assert(near(e.altoM, 14.5) && near(e.altoU, 5 * 2.9 * 38, 1), 'alto 14,5 m = 551 u');
  assert(e.sofiaU === C.player.h && near(e.sofiaU / e.uPerM, 1.63, 0.02),
    'Sofía ' + e.sofiaU + ' u = 1,63 m, puerta más alta que Sofía');
  assert(e.puertaU > e.sofiaU && e.pisoU > e.puertaU, 'puerta < piso y Sofía < puerta');
});

test('layout: portal de 2,15 m y escalera central/exterior en los 7 tramos', () => {
  assert(mf.zonas.join(',') === 'guadalajara,gdl_noche,azoteas,zapopan,arcadas,tlaquepaque,plaza_jacarandas',
    'zonas ' + mf.zonas);
  const esc = new Set();
  for (const style of ['cantera', 'noche', 'azotea', 'basilica', 'terminal', 'color', 'plaza'])
    for (let seed = 1; seed < 200; seed++) {
      const l = mf.layout(420, style, seed); esc.add(l.escalera);
      assert(near(l.puerta.h, 81.7) && l.puerta.w >= 55, 'portal real ' + JSON.stringify(l.puerta));
      assert(l.puerta.x >= 0 && l.puerta.x + l.puerta.w <= 420, 'portal dentro del frente');
      assert(near(l.altoU, 551, 1) && near(l.pisoU, 110.2), 'alto/piso reales');
      assert(l.stairW >= 76 && l.stairW <= 96, 'cubo ~2,4 m: ' + l.stairW);
    }
  assert(esc.has('central') && esc.has('exterior'), 'ambas escaleras: ' + [...esc]);
});

test('ya no se comprime: altura completa detrás del plano de juego', () => {
  assert(scene.includes('const depth = MULTI_SCALE.altoU'), 'alto fijo real, no depth de la plataforma');
  assert(!scene.includes('floorH = Math.max(20, (depth - roofH) / 5)'), 'fuera la compresión V101');
  assert(scene.includes('const multi = !!MULTI_STYLE[style] && bw >= MULTI_SCALE.anchoMinU;'),
    'multifamiliar por frente real, sin exigir depth');
  assert(scene.includes('h=(multi?MULTI_SCALE.altoU+34:354)+up'), 'cache a altura completa');
  assert(scene.includes('MULTI_SCALE.altoU + 24'), 'sin pop-in al salir la azotea por arriba');
  assert(scene.includes('if (!multi && !MULTI_STYLE[style] && style !== \'barranca\''),
    'sin ventanas genéricas prendidas en residencial (V100)');
  assert(scene.includes('portal de 2,15 m: más alto que Sofía'), 'portal real en código');
  assert(scene.includes('ventana de 1,2 × 1,4 m'), 'ventana real en código');
});

test('geometría, apagón/noche y canon intactos', () => {
  const GDL = NS.LEVELS.MISSIONS[1].levels;
  for (const id of mf.zonas) {
    const d = GDL.find((x) => x.id === id);
    assert(d && d.map.surfaces.length > 0 && d.boss && d.foeBudget > 0, id + ' intacto');
  }
  assert(GS.zoneInfo('gdl_noche').apagon === true, 'Colonias sigue apagón');
  assert(GS.zoneInfo('plaza_jacarandas').night === true, 'Plaza sigue noche');
  assert(GS.landmarkAlpha === 0, 'sin hito fantasma V100');
  assert(C.player.h === 62, 'Sofía intacta 62 u');
});

test('versión 113.0.0 consistente y HTML<->sw sin desajustes', () => {
  assert(C.version === '113.0.0' && /v113/.test(C.build), 'config ' + C.version + ' ' + C.build);
  assert(read('package.json').includes('"version": "113.0.0"'), 'package');
  assert(read('package-lock.json').includes('"version": "113.0.0"'), 'lock');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '113.0.0'"), 'sw cache');
  assert(html.includes('js/app/guadalajara_scene.js?v=113.0.0')
    && sw.includes('js/app/guadalajara_scene.js?v=113.0.0'), 'guadalajara_scene renovada');
  const grab = (txt) => Object.fromEntries([...txt.matchAll(/"?(js\/[^"?]+\.js)\?v=([0-9.]+)"?/g)].map((m) => [m[1], m[2]]));
  const h = grab(html), s = grab(sw);
  for (const f of Object.keys(h)) if (s[f]) assert(h[f] === s[f], 'HTML<->sw ' + f + ' ' + h[f] + '/' + s[f]);
  assert(read('package.json').includes('tests/v104_escala_real.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v104_escala_real: ' + pass + '/' + tests.length);
process.exit(fail ? 1 : 0);
