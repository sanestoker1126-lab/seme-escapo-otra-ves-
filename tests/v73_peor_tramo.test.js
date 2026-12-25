/* V73 · El tramo que se veía peor: Metro rehecho lateral + Barranca estructural + raíz.
   Auditoría V72: Metro peor visible (luminancia 39,5, túnel en perspectiva = piso falso),
   Barranca peor estructural (paridad de piezas: 0 lianas, 0 crumble; cuerpos flotantes),
   escala enemiga gigante y cuerpos a alfa 0,45 sin apoyo en 12/14 tramos.
   Verifica piezas, escala, cuerpos que llegan, cauce, Metro sin perspectiva, hora y
   que contratos/retos/presupuestos/backgrounds quedan como en V72. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
function loadCore() {
  const html = fs.readFileSync(path.join(ROOT, 'Se_Me_Fue_El_Camion.html'), 'utf8');
  const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map((m) => m[1]);
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.globalThis = ctx; vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/app/guadalajara_scene.js'), 'utf8'), ctx, { filename: 'guadalajara_scene.js' });
  return ctx.CAMION;
}
const NS = loadCore(), C = NS.CONFIG;
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
const GDL = NS.LEVELS.MISSIONS[1].levels;
const byId = (id) => GDL.find((d) => d.id === id);
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('paridad: barranca con lianas y crumble reales, mercado con vehículos y tirolesas', () => {
  const b = byId('barranca_verde').map, m = byId('mercado_tapatio').map;
  assert(b.zips.length >= 1 && b.zips.every((z) => z.look === 'liana'), 'lianas barranca: ' + b.zips.length);
  assert(b.crumbles.length >= 4, 'crumble barranca: ' + b.crumbles.length);
  assert(b.bouncers.some((q) => q.look === 'hoja' || !q.look), 'rebote hoja');
  assert(m.movers.some((q) => q.look === 'carrito'), 'vehículos mercado: ' + m.movers.length);
  assert(m.zips.length >= 1, 'tirolesas mercado: ' + m.zips.length);
  assert(m.crumbles.length >= 4 && m.bouncers.length >= 2, 'mercado completo');
  for (const id of ['barranca_verde', 'mercado_tapatio']) {
    const cfg = NS.LEVELS.V58_CFG[id];
    const gcd = (a, b2) => (b2 ? gcd(b2, a % b2) : a);
    assert(gcd(cfg.pieceStep, cfg.pieces.length) === 1, id + ' paso coprimo');
  }
});

test('barranca: cauce somero jugable + hoja, arena seca, mismo id/índice/tamaño/jefe', () => {
  const d = byId('barranca_verde'), m = d.map;
  assert(GDL.indexOf(d) === 12 && d.storyIndex === 15 && m.width === 820 && m.height === 1920, 'identidad barranca');
  assert(d.boss.kind === 'bat' && d.boss.hp === 4 && d.foeBudget === 17, 'jefe/presupuesto');
  /* V116 «Barranca viva» agrega un lago somero a media altura (fondo barranca_bosque_lago_v116.webp); el cauce
     del fondo es el mismo. Todo el agua se sigue vadeando. */
  const rio = m.water.filter((w) => w.kind === 'rio');
  assert(rio.length === 1 && rio[0].depth < C.water.shallowDepth, 'cauce somero (se vadea)');
  assert(m.water.length <= 2 && m.water.every((w) => w.depth < C.water.shallowDepth), 'agua vadeable (cauce + lago V116)');
  const exit = m.surfaces.find((s) => s.exit);
  assert(Math.abs(rio[0].y + rio[0].depth - exit.y) <= 2, 'cauce sobre el estrato bajo');
  assert(rio[0].x2 < exit.x2 * 0.55, 'la arena del jefe queda seca sobre su repisa');
  assert(m.bouncers.some((q) => q.look === 'hoja' && q.y < exit.y && q.y > exit.y - 90), 'hoja sobre el cauce');
});

test('metro: sin imagen en perspectiva, declaración intacta, trenes y tiempos como V72', () => {
  const d = byId('metro'), S = NS.GdlScene, zi = S.zoneInfo('metro');
  /* V116 «Metro subterráneo»: el túnel pasa a tener arte propio (antes elevación lateral procedural). */
  assert(zi.tunnel && zi.own === true && zi.metroSubterraneo === true, 'túnel subterráneo con arte propio (V116)');
  assert(d.background.src === 'assets/scenes/generated/metro_subterraneo_v116.webp' && fs.existsSync(path.join(ROOT, d.background.src)),
    'background V116 presente');
  assert(GDL.indexOf(d) === 7 && d.map.width === 1200 && d.map.height === 1848 && d.map.prebuilt, 'identidad metro');
  const tracks = d.map.metro.tracks;
  assert(tracks.length === 5, '4 vías + cochera');
  assert(tracks.slice(0, 4).every((t) => t.warn >= 1.8 && t.pits.length === 2), 'aviso ≥1,8 s y 2 fosos por vía');
  const scene = read('js/app/guadalajara_scene.js');
  assert(!/perspectiva que compitan|drawMetroTunnel[\s\S]{0,200}diagonal/.test(scene), 'sin diagonales-piso');
  assert(scene.includes('elevación LATERAL'), 'declaración lateral en código');
  // Especial Metro L3 intacta en lógica: mismo mapa y verde −0,4 declarado.
  const esp = NS.LEVELS.SPECIAL_MISSIONS.metro_l3.levels[0];
  assert(esp.map === d.map && esp.metroGreenDelta === -0.4, 'especial metro_l3 intacta');
});

test('escala visual: bravo/perro/niño/rata contra Sofía (62 u), cajas físicas intactas', () => {
  const render = read('js/app/render.js');
  const sc = (kind) => Number(render.match(new RegExp(kind + ': \\{ sc: ([0-9.]+)'))[1]);
  // Cuerpos medidos en auditoría a la escala vieja: bravo 100×82 (dog 0,52×1,3), perro 77×63,
  // niño 49×63 (0,46), rata 62 de largo (0,5). Se reescala por la razón de escalas.
  const bravo = 100 * (sc('dog') * 1.18) / (0.52 * 1.3), bravoH = 82 * (sc('dog') * 1.18) / (0.52 * 1.3);
  const dog = 77 * sc('dog') / 0.52, kidH = 63 * sc('kid') / 0.46, rat = 62 * sc('rat') / 0.5;
  assert(bravo < 80 && bravoH < 62, `bravo ${bravo.toFixed(0)}×${bravoH.toFixed(0)}`);
  assert(dog < 66, 'perro ' + dog.toFixed(0));
  assert(kidH < C.player.h, 'niño más bajo que Sofía: ' + kidH.toFixed(0));
  assert(rat < 42, 'rata ' + rat.toFixed(0));
  const T = NS.Enemies.TYPES;
  assert(T.bravo.w === 52 && T.bravo.h === 34 && T.dog.w === 40 && T.rat.w === 30 && T.kid.h === 48, 'cajas físicas intactas');
  // Hitbox acorde al cuerpo visible nuevo (±25 %).
  const hit = (k) => [T[k].w * T[k].hitKW, T[k].h * T[k].hitKH];
  assert(Math.abs(hit('bravo')[0] - bravo) / bravo < 0.25, 'hitbox bravo');
  assert(Math.abs(hit('rat')[0] - rat) / rat < 0.25, 'hitbox rata');
  assert(Math.abs(hit('kid')[1] - kidH) / kidH < 0.25, 'hitbox niño');
  // Jefes procedurales crecen en dibujo.
  assert(/f\.kind === 'bat'\) \{\s*\n\s*const bs = f\.isBoss \? 1\.55/.test(render), 'jefe murciélago ×1,55');
  assert(render.includes("f.kind === 'pigeon') {\n        const bs = f.isBoss ? 1.5"), 'jefe paloma ×1,5');
  assert(render.includes("f.kind === 'chile') {\n        const bs = f.isBoss ? 1.5"), 'jefe chile ×1,5');
});

test('cuerpos: alfa mayor y la mayoría llega a su apoyo (barranca incluida)', () => {
  const S = NS.GdlScene;
  assert(S.bodyAlpha >= 0.6, 'alfa cuerpos ' + S.bodyAlpha);
  assert(S.landmarkAlpha <= 0.2, 'hito reducido ' + S.landmarkAlpha);
  const W = NS.World.buildWorld({ levels: GDL, difficulty: 'normal', seed: 7, cast: true });
  for (const idx of [12, 9, 5, 8]) {
    const plats = W.platforms.filter((p) => p.scene === idx && p.region === 'main' && !p.metro && !p.hidden &&
      p.kind !== 'moving' && p.kind !== 'bounce' && p.kind !== 'pigeon' && p.kind !== 'belt' && p.kind !== 'crumble' && p.kind !== 'stair');
    const reach = plats.filter((p) => S.bodyDepth({ world: W }, p).reaches).length;
    console.log(`  cuerpos tramo ${idx} (${GDL[idx].id}): ${reach}/${plats.length} llegan al apoyo`);
    assert(plats.length > 0 && reach / plats.length >= 0.75, `apoyos tramo ${idx}: ${reach}/${plats.length}`);
  }
});

test('hora coherente con excepción declarada de apagón en el tramo 1', () => {
  const S = NS.GdlScene, hour = GDL.map((d) => S.zoneInfo(d.id).hour);
  assert(hour[0] === 'dorada' && [2, 3, 4].every((i) => hour[i] === 'dorada'), 'dorada 0,2-4: ' + hour);
  assert(S.zoneInfo('gdl_noche').apagon === true && hour[1] === 'noche', 'apagón declarado tramo 1');
  assert(hour.slice(5, 11).every((h) => h === 'anochecer' || h === 'tunel'), 'anochecer/túnel 5-10: ' + hour);
  assert(hour.slice(11).every((h) => h === 'noche'), 'noche 11-13: ' + hour);
});

test('kit: guirnaldas ancladas a plataformas y barranca disfrazada (mismos ids)', () => {
  const W = NS.World.buildWorld({ levels: GDL, difficulty: 'normal', seed: 7, cast: true });
  const T = NS.GuadalajaraTapatio.build(W);
  assert(T, 'kit construido');
  for (const lg of T.lights.filter((l) => l.kind === 'guirnalda')) {
    assert(lg.platY && lg.y < lg.platY, 'guirnalda anclada');
    const pl = W.platforms.find((p) => p.scene === lg.scene && Math.abs(p.y - lg.platY) < 1 && p.x1 <= lg.x1 + 20 && p.x2 >= lg.x2 - 20);
    assert(pl, 'plataforma real bajo la guirnalda escena ' + lg.scene);
  }
  const b = (arr) => arr.find((q) => q.scene === 12);
  assert(b(T.stalls).look === 'mirador' && b(T.mariachis).look === 'totem' &&
    b(T.stops).look === 'senal-sendero' && b(T.crates).look === 'tronco' && b(T.awnings).look === 'hoja', 'disfraz barranca');
  assert(b(T.stalls).id === 'stall_12' && b(T.mariachis).id === 'mar_12', 'ids conservados');
  assert(T.lights.filter((l) => l.scene === 7).length === 0, 'metro sin guirnalda');
});

/* V116.1: el snapshot toma los dos fondos nuevos de la V116 (Metro subterráneo y Barranca con lago); lo demás es el de la V72. */
test('snapshot V72: contratos, retos, presupuestos, jefes y backgrounds intactos', () => {
  const EXPECTED = [["guadalajara",1,9,3,"kid",4,"assets/scenes/guadalajara_pro_v2/bg_guadalajara_pro_v2.webp",1600,900,"jefe:","rapido:90"],["gdl_noche",3,12,4,"bat",3,"assets/scenes/generated/guadalajara_colonia_noche.webp",1200,2048,"objeto:","cadena:8"],["azoteas",4,12,4,"chile",5,"assets/scenes/generated/azoteas_colonia.webp",1120,2048,"objeto:","rapido:170"],["centro_historico",6,14,4,"pigeon",4,"assets/scenes/guadalajara_pro_v2/bg_centro_historico_pro_v2.webp",1256,2048,"caceria:6","intacto:"],["portales",7,14,4,"kid",5,"assets/scenes/guadalajara_pro_v2/bg_portales_pro_v2.webp",1256,2048,"contrarreloj:55","cadena:8"],["zapopan",8,15,6,"bravo",5,"assets/scenes/generated/zapopan_basilica_noche.webp",1200,2048,"jefe:","rapido:170"],["arcadas",9,15,6,"rat",5,"assets/scenes/generated/terminal_guadalajara_amanecer.webp",1256,2048,"caceria:8","cadena:8"],["metro",10,8,5,"rat",6,"assets/scenes/generated/metro_subterraneo_v116.webp",1200,1848,"contrarreloj:75","intacto:"],["mercado_tapatio",11,15,6,"dog",5,"assets/scenes/generated/mercado_tapatio_amanecer.webp",1256,2048,"cristales:40","rapido:170"],["parque_metropolitano",12,17,7,"bravo",6,"assets/scenes/generated/parque_metropolitano_atardecer.webp",1120,2048,"caceria:8","cadena:8"],["tlaquepaque",13,11,7,"bat",4,"assets/scenes/generated/tlaquepaque_callejon.webp",1600,900,"contrarreloj:40","rapido:75"],["anden_tren_ligero",14,12,4,"pigeon",6,"assets/scenes/generated/anden_tren_ligero_guadalajara.webp",1120,2048,"jefe:","cadena:8"],["barranca_verde",15,17,6,"bat",4,"assets/scenes/generated/barranca_bosque_lago_v116.webp",820,1920,"jefe:","cadena:8"],["plaza_jacarandas",16,19,7,"bravo",7,"assets/scenes/generated/plaza_jacarandas_noche.webp",1280,2048,"jefe:","rapido:180"]];
  const got = GDL.map((d) => [d.id, d.storyIndex, d.foeBudget, d.sideFoes, d.boss.kind, d.boss.hp, d.background.src, d.map.width, d.map.height,
    NS.Contracts.PLAN[d.id].main.type + ':' + (NS.Contracts.PLAN[d.id].main.n || NS.Contracts.PLAN[d.id].main.t || ''),
    NS.Contracts.RETOS[d.id].type + ':' + (NS.Contracts.RETOS[d.id].n || NS.Contracts.RETOS[d.id].t || '')]);
  assert(JSON.stringify(got) === JSON.stringify(EXPECTED), 'snapshot difiere:\n' + JSON.stringify(got));
});

test('versión 116.1.2 consistente y HTML↔sw sin desajustes (V75)', () => {
  assert(C.version === '116.1.2', 'config ' + C.version);
  assert(read('package.json').includes('"version": "116.1.2"'), 'package');
  assert(read('package-lock.json').includes('"version": "116.1.2"'), 'lock');
  const sw = read('sw.js'), html = read('Se_Me_Fue_El_Camion.html');
  assert(sw.includes("CACHE_PREFIX + '116.1.2'"), 'sw cache');
  const h = Object.fromEntries([...html.matchAll(/(js\/[^"?]+|css\/[^"?]+)\?v=([^"]+)/g)].map((m) => [m[1], m[2]]));
  const code = sw.match(/const CODE=\[(.*?)\];/)[1];
  const s = Object.fromEntries([...code.matchAll(/"([^"?]+)\?v=([^"]+)"/g)].map((m) => [m[1], m[2]]));
  const bad = Object.keys(h).filter((k) => k in s && h[k] !== s[k]);
  assert(bad.length === 0, 'desajustes ?v=: ' + bad.join(','));
  /* V75 toca config y levels; guadalajara_scene conserva su ?v= de V74. */
  assert(h['js/core/config.js'] === '116.1.2', 'config ?v=' + h['js/core/config.js']);
  assert(h['js/core/levels.js'] === '116.1.2', 'levels ?v=' + h['js/core/levels.js']);   // V116.1: levels.js cambia en la unión
  assert(h['js/app/guadalajara_scene.js'] === '116.1.2', 'gdl ?v=' + h['js/app/guadalajara_scene.js']);
});

let fail = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log('✓ ' + name); }
  catch (e) { fail++; console.log('✗ ' + name + '\n  ' + e.message); }
}
console.log(`\nv73_peor_tramo: ${tests.length - fail}/${tests.length}`);
process.exit(fail ? 1 : 0);
