/* V101 · «Pon edificios reales de los que hay en las pequeñas ciudades de
   Guadalajara, de 5 pisos, con escaleras por en medio o por afuera» (Viridiana).
   Donde el cuerpo de plataforma era una losa genérica con ventanas prendidas
   (Guadalajara, Colonias, Azoteas, Zapopan, Arcadas, Tlaquepaque, Plaza) ahora
   va el multifamiliar verdadero de colonia tapatía: 5 pisos, cubo de escalera
   central abierto con descansos o escalera exterior en zigzag, balcones con
   barandal/macetas/tendederos, tinacos en azotea, portal con reja, locales en
   planta baja, colores de colonia. Procedural cacheado en el cuerpo; lo
   genérico no se dibuja debajo (V100). Centro histórico/Portales quedan hitos
   de cantera con arcos; mercado/parque/barranca/metro no tenían edificios con
   luces y no se tocan. Geometría/enemigos/economía/guardado/canon intactos. */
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
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }

test('multifamiliar declarado: 5 pisos, escalera central y exterior, colores de colonia', () => {
  const mf = GS.multifamiliar;
  assert(mf && mf.pisos === 5, '5 pisos');
  assert(mf.escaleras.join(',') === 'central,exterior', 'escaleras ' + mf.escaleras);
  assert(mf.colores >= 3, 'colores ' + mf.colores);
  assert(mf.zonas.join(',') === 'guadalajara,gdl_noche,azoteas,zapopan,arcadas,tlaquepaque,plaza_jacarandas',
    'zonas ' + mf.zonas);
  // Ambas escaleras y varios colores salen de verdad según la semilla.
  const esc = new Set(), col = new Set();
  for (let seed = 1; seed < 400; seed++) {
    const v = mf.variant('noche', seed); esc.add(v.escalera); col.add(v.color);
    const d = mf.variant('cantera', seed); esc.add(d.escalera); col.add(d.color);
  }
  assert(esc.has('central') && esc.has('exterior'), 'ambas escaleras en semillas: ' + [...esc]);
  assert(col.size >= 4, 'variedad de color en semillas: ' + col.size);
});

test('fachada completa en código: cubo, descansos, balcones, tinacos, portal, locales', () => {
  for (const s of ['function paintMultifamiliar', 'for (let j = 0; j < 5; j++)',
    'Cubo de escalera de este piso', 'descanso', 'balconyAt', 'tendedero del balcón',
    'tinacos', 'portal de entrada con reja', 'Local en planta baja', 'medidores',
    "apagon ? 0.30", 'sigue apagón'])
    assert(scene.includes(s), 'pieza multifamiliar: ' + s);
});

test('lo genérico con luces ya no se dibuja en residencial (ni debajo, V100)', () => {
  assert(scene.includes('const multi = !!MULTI_STYLE[style] && bw >= MULTI_SCALE.anchoMinU;'),
    'rama multifamiliar acotada a cuerpos de edificio');
  assert(scene.includes('if (multi) { paintMultifamiliar(ctx, bx, by, bw, style, seed, q);'),
    'el multifamiliar ES la capa del cuerpo');
  assert(scene.includes('if (!multi && !MULTI_STYLE[style] && style !== \'barranca\''),
    'ventanas genéricas fuera en residencial');
  assert(scene.includes('if (!multi && !MULTI_STYLE[style] && (style === \'cantera\' || style === \'color\')'),
    'balcón corrido genérico fuera en residencial');
  // Hitos y tramos sin edificios con luces intactos.
  assert(GS.bodyStyle('centro_historico') === 'catedral', 'centro hito intacto');
  assert(GS.bodyStyle('portales') === 'portales', 'portales hito intacto');
  assert(GS.bodyStyle('mercado_tapatio') === 'mercado', 'mercado puesto intacto');
  assert(GS.bodyStyle('parque_metropolitano') === 'parque', 'parque talud intacto');
  assert(GS.bodyStyle('barranca_verde') === 'barranca', 'barranca roca intacta');
  assert(GS.bodyStyle('metro') === 'metro', 'metro estación intacto');
});

test('geometría, apagón/noche y canon intactos', () => {
  const GDL = NS.LEVELS.MISSIONS[1].levels;
  for (const id of GS.multifamiliar.zonas) {
    const d = GDL.find((x) => x.id === id);
    assert(d && d.map.surfaces.length > 0 && d.boss && d.foeBudget > 0, id + ' intacto');
  }
  assert(GS.zoneInfo('gdl_noche').apagon === true, 'Colonias sigue apagón');
  assert(GS.zoneInfo('plaza_jacarandas').night === true, 'Plaza sigue noche');
  assert(GS.landmarkAlpha === 0, 'sin hito fantasma V100');
});

test('versión 116.4.0 consistente y HTML<->sw sin desajustes', () => {
  assert(C.version === '116.4.0' && /v116/.test(C.build), 'config ' + C.version + ' ' + C.build);
  assert(read('package.json').includes('"version": "116.4.0"'), 'package');
  assert(read('package-lock.json').includes('"version": "116.4.0"'), 'lock');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.4.0'"), 'sw cache');
  assert(html.includes('js/app/guadalajara_scene.js?v=116.4.0')
    && sw.includes('js/app/guadalajara_scene.js?v=116.4.0'), 'guadalajara_scene renovada');
  const grab = (txt) => Object.fromEntries([...txt.matchAll(/"?(js\/[^"?]+\.js)\?v=([0-9.]+)"?/g)].map((m) => [m[1], m[2]]));
  const h = grab(html), s = grab(sw);
  for (const f of Object.keys(h)) if (s[f]) assert(h[f] === s[f], 'HTML<->sw ' + f + ' ' + h[f] + '/' + s[f]);
  assert(read('package.json').includes('tests/v101_multifamiliares.test.js'), 'suite en test:node');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('  ok  ' + t.name); }
  catch (e) { fail++; console.log('  FALLO  ' + t.name + ' · ' + e.message); }
}
console.log('v101_multifamiliares: ' + pass + '/' + tests.length);
process.exit(fail ? 1 : 0);
