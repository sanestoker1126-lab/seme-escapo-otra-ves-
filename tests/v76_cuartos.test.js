/* V76 · Cuartos escondidos con identidad por mundo: enumera los 23 cuartos + 3 zonas secretas
   reales construyendo las 5 misiones y las especiales, y falla si un cuarto no declara
   identidad, si dos comparten plantilla (kind+layers+prop) o label, si falta piso/apoyo/
   puerta declarados, si cambian las recompensas (150 cristales, 6 objetos, 13 llaves,
   3 corazones), si una salida cae fuera de su tramo (el gameover de submarino_bosque) o si
   la versión/HTML↔sw se desajustan. La cobertura V71 sigue en backgrounds.test.js.
   Uso: node tests/v76_cuartos.test.js */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('Se_Me_Fue_El_Camion.html');
const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map(m => m[1]);
const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
const NS = ctx.CAMION;
const tests = []; const test = (n, fn) => tests.push({ n, fn });
function assert(c, m) { if (!c) throw new Error(m); }

/* Mundos reales: 5 misiones + especiales con cuarto (Huentitán, Metro L3). */
function buildAll(difficulty) {
  const out = [];
  for (const m of NS.LEVELS.MISSIONS)
    out.push({ mission: m.id, W: NS.World.buildWorld({ levels: m.levels, difficulty: difficulty || 'normal' }) });
  for (const id of ['huentitan', 'metro_l3']) {
    const m = NS.LEVELS.SPECIAL_MISSIONS[id];
    out.push({ mission: id, W: NS.World.buildWorld({ levels: m.levels, difficulty: difficulty || 'normal' }) });
  }
  return out;
}
const worlds = buildAll('normal');
const mainWorlds = worlds.slice(0, 5);
function roomsOf(list) {
  const out = [];
  for (const { mission, W } of list)
    for (const r of W.rooms) out.push({ mission, W, r, sceneId: W.scenes[r.scene].id });
  return out;
}
const all = roomsOf(mainWorlds);
const hidden = all.filter(({ r }) => !r.secret);
const secret = all.filter(({ r }) => r.secret);

test('inventario real: 23 cuartos escondidos + 3 secretas, fosa sin cuarto declarado', () => {
  assert(hidden.length === 23, 'escondidos ' + hidden.length);
  assert(secret.length === 3, 'secretas ' + secret.length);
  const porMision = {};
  for (const { mission, r } of all) if (!r.secret) porMision[mission] = (porMision[mission] || 0) + 1;
  assert(JSON.stringify(porMision) === JSON.stringify(
    { escuela: 3, guadalajara: 14, submarino: 2, espacial: 1, parafalls: 3 }),
    'por misión ' + JSON.stringify(porMision));
  assert(JSON.stringify(NS.LEVELS.ROOM_SIN_CUARTO) === JSON.stringify(['submarino_fosa']),
    'ausencia declarada de la fosa');
  assert(!hidden.some(({ sceneId }) => sceneId === 'submarino_fosa'), 'la fosa no tiene cuarto');
  assert(!NS.LEVELS.ROOM_IDENTITIES.submarino_fosa, 'la fosa no declara identidad de cuarto');
  for (const { r } of hidden) assert(r.x2 - r.x1 === 760 && r.y2 - r.y1 === 400, 'caja 760×400 en ' + r.id);
});

test('cada cuarto declara identidad única: label/kind/layers/prop/floor/support/door', () => {
  const ID = NS.LEVELS.ROOM_IDENTITIES;
  assert(Object.keys(ID).length === 26, '26 identidades declaradas, hay ' + Object.keys(ID).length);
  const labels = new Set(), kinds = new Set(), templates = new Set();
  for (const { r, sceneId } of all) {
    const key = r.secret || sceneId;
    const idn = ID[key];
    assert(idn, 'sin identidad declarada: ' + key);
    assert(r.identity === key, 'room.identity colgada en ' + key + ': ' + r.identity);
    assert(r.label === idn.label, 'room.label = identidad en ' + key);
    for (const campo of ['label', 'kind', 'prop', 'floor', 'support', 'door', 'accent', 'wall', 'deep', 'plat'])
      assert(idn[campo], key + ' sin ' + campo);
    assert(Array.isArray(idn.layers) && idn.layers.length >= 3, key + ' capas insuficientes');
    assert(!labels.has(idn.label), 'label repetido: ' + idn.label); labels.add(idn.label);
    assert(!kinds.has(idn.kind), 'kind repetido: ' + idn.kind); kinds.add(idn.kind);
    const plantilla = idn.kind + '|' + idn.layers.join(',') + '|' + idn.prop;
    assert(!templates.has(plantilla), 'plantilla repetida: ' + plantilla); templates.add(plantilla);
    assert(idn.label !== 'ALCANTARILLA' && !/ALCANTARILLA/.test(idn.label), 'label genérico en ' + key);
    assert(r.entry && r.exit, key + ' sin entrada/salida');
    assert(r.entry.doorStyle === idn.door && r.exit.doorStyle === idn.door,
      key + ' puerta declarada no colgada: ' + r.entry.doorStyle + '/' + r.exit.doorStyle);
    assert(r.entry.identity === key && r.exit.identity === key, key + ' identidad en puertas');
  }
  /* Ninguna identidad huérfana: las 26 se usan en un cuarto real. */
  const usadas = new Set(all.map(({ r, sceneId }) => r.secret || sceneId));
  for (const key of Object.keys(ID)) assert(usadas.has(key), 'identidad sin cuarto real: ' + key);
});

test('especiales heredan la identidad de su lugar (Huentitán=barranca, Metro L3=metro)', () => {
  const esp = roomsOf(worlds.slice(5));
  assert(esp.length === 2, '2 cuartos especiales, hay ' + esp.length);
  const byMission = Object.fromEntries(esp.map(({ mission, r }) => [mission, r]));
  assert(byMission.huentitan.identity === 'barranca_verde', 'huentitan hereda barranca_verde');
  assert(byMission.metro_l3.identity === 'metro', 'metro_l3 hereda metro');
  assert(byMission.huentitan.label === NS.LEVELS.ROOM_IDENTITIES.barranca_verde.label, 'label Huentitán');
  assert(byMission.metro_l3.label === NS.LEVELS.ROOM_IDENTITIES.metro.label, 'label Metro L3');
});

test('recompensas intactas: 150 cristales, 6 objetos, 13 llaves, 3 corazones', () => {
  let gems = 0, items = 0, keys = 0, hearts = 0;
  for (const { W, r } of all) {
    const pk = W.pickups.filter(p => p.region === r.id);
    gems += pk.filter(p => p.type === 'gem').length;
    items += pk.filter(p => p.type === 'item').length;
    keys += pk.filter(p => p.type === 'key').length;
    hearts += pk.filter(p => p.type === 'power' && p.power === 'heart').length;
    if (!r.secret) assert(pk.filter(p => p.type === 'gem').length === 5, '5 cristales en ' + r.identity);
  }
  assert(gems === 150, 'cristales cuartos+secretas ' + gems + ' (115+35)');
  assert(items === 6, 'objetos USB ' + items);
  /* 13 llaves reales (13/14 tramos GDL; el inventario de la auditoría las lista, su texto decía 11). */
  assert(keys === 13, 'llaves de reja ' + keys);
  assert(hearts === 3, 'corazones ' + hearts);
  const porSecreta = Object.fromEntries(secret.map(({ W, r }) =>
    [r.secret, W.pickups.filter(p => p.region === r.id && p.type === 'gem').length]));
  assert(JSON.stringify(porSecreta) === JSON.stringify({ aula_escolar: 6, santuario: 14, estacion: 15 }),
    'cristales por secreta ' + JSON.stringify(porSecreta));
});

test('geometría intacta: 4 plataformas por cuarto y salida dentro de su tramo', () => {
  for (const diff of ['facil', 'normal', 'dificil']) {
    for (const { mission, W, r, sceneId } of roomsOf(buildAll(diff).slice(0, 5))) {
      if (r.secret) continue;
      const plats = W.platforms.filter(p => p.region === r.id);
      assert(plats.length === 4, diff + ' ' + sceneId + ' plataformas ' + plats.length);
      for (const p of plats) assert(p.roomIdentity === sceneId, diff + ' ' + sceneId + ' plataforma sin identidad');
      const sc = W.scenes[r.scene];
      assert(r.exit.to.y >= sc.startY && r.exit.to.y < sc.endY,
        diff + ' ' + mission + '/' + sceneId + ' salida fuera del tramo: y=' + Math.round(r.exit.to.y) +
        ' tramo ' + Math.round(sc.startY) + '–' + Math.round(sc.endY));
      assert(r.exit.to.y - r.entry.y <= 560,
        diff + ' ' + sceneId + ' atajo demasiado largo: ' + Math.round(r.exit.to.y - r.entry.y));
    }
  }
});

test('submarino_bosque: salir del cuarto ya no reprueba el contrato (gameover V75)', () => {
  const DT = 1 / 60;
  const G = NS.Game.createGame({ save: { missions: { escuela: 9, guadalajara: 9, submarino: 9, espacial: 9, parafalls: 9 } },
    assist: { contracts: true } });
  G.newRun({ mission: 2, startTramo: 1 });
  const room = G.world.rooms.find(r => !r.secret && r.scene === 1);
  assert(room && room.identity === 'submarino_bosque', 'cuarto del bosque');
  const cruzar = (d) => {
    G.P.x = d.x; G.P.y = d.y - G.P.h / 2; G.P.vx = 0; G.P.vy = 0;
    for (let i = 0; i < 8; i++) { G.step(DT, {}); G.drainEvents(); }
    G.step(DT, { downPressed: true }); G.drainEvents();
    for (let i = 0; i < 70; i++) { G.step(DT, {}); G.drainEvents(); }
  };
  cruzar(room.entry);
  assert(G.region === room.id && G.state === 'playing', 'dentro: ' + G.region + '/' + G.state);
  cruzar(room.exit);
  assert(G.region === 'main' && G.state === 'playing',
    'fuera jugando (antes gameover por contrato): ' + G.region + '/' + G.state);
  assert(G.tramo === 1, 'sigue en el tramo del bosque, tramo=' + G.tramo);
});

test('textos: fuera «ALCANTARILLA» genérico en HUD/aviso y la grieta escolar no es escotilla', () => {
  const ui = read('js/app/ui.js'), story = read('js/core/story.js'), game = read('js/core/game.js');
  const render = read('js/app/render.js');
  assert(!ui.includes("'ALCANTARILLA'"), 'HUD sigue diciendo ALCANTARILLA');
  assert(ui.includes('G.room.label'), 'HUD lee el label de la identidad');
  assert(!story.includes('ALCANTARILLA DEL CENTRO'), 'aviso equivocado en story');
  assert(game.includes('room.label'), 'aviso de entrada con nombre propio');
  assert(!render.includes('ROOM_VARIANTS'), 'queda la plantilla de variantes V71');
  assert(!render.includes("roomSprite('gruta-marco'"), 'queda el fantasma de alcantarilla en la gruta');
  assert(render.includes('ROOM_IDENTITIES'), 'render lee la declaración de identidades');
  assert(render.includes("d.identity === 'aula_escolar'"), 'grieta escolar propia');
  assert(render.includes('drawRoomFrame') && render.includes('drawRoomPlatform'), 'piso/apoyos/plataforma por identidad');
});

test('versión 116.5.0 consistente y HTML↔sw sin desajustes', () => {
  assert(NS.CONFIG.version === '116.5.0', 'config ' + NS.CONFIG.version);
  assert(read('package.json').includes('"version": "116.5.0"'), 'package');
  assert((read('package-lock.json').match(/"version": "116\.5\.0"/g) || []).length >= 2, 'lock');
  const sw = read('sw.js');
  assert(sw.includes("CACHE_PREFIX + '116.5.0'"), 'sw cache');
  const h = Object.fromEntries([...html.matchAll(/(js\/[^"?]+|css\/[^"?]+)\?v=([^"]+)/g)].map(m => [m[1], m[2]]));
  const code = sw.match(/const CODE=\[(.*?)\];/)[1];
  const s = Object.fromEntries([...code.matchAll(/"([^"?]+)\?v=([^"]+)"/g)].map(m => [m[1], m[2]]));
  const bad = Object.keys(h).filter(k => k in s && h[k] !== s[k]);
  assert(bad.length === 0, 'desajustes ?v=: ' + bad.join(','));
  for (const f of ['js/core/levels.js', 'js/core/story.js', 'js/core/world.js'])
    assert(h[f] === '116.5.0' && s[f] === '116.5.0', '?v= de lo tocado: ' + f + ' html=' + h[f] + ' sw=' + s[f]);   // V116.1: los tres cambian en la unión
  assert(h['js/app/render.js'] === '116.5.0' && s['js/app/render.js'] === '116.5.0', '?v= render');
  for (const f of ['js/core/config.js', 'js/core/game.js', 'js/app/ui.js'])
    assert(h[f] === '116.5.0' && s[f] === '116.5.0', '?v= V77: ' + f + ' html=' + h[f] + ' sw=' + s[f]);
  /* Android deriva versionName/versionCode de config.js: 76.0.0 → 760000. */
  assert(read('android/app/build.gradle').includes('js/core/config.js'), 'Android deriva de config');
});

let fail = 0;
for (const { n, fn } of tests) {
  try { fn(); console.log('✓ ' + n); }
  catch (e) { fail++; console.log('✗ ' + n + '\n  ' + e.message); }
}
console.log(`\nv76_cuartos: ${tests.length - fail}/${tests.length}`);
process.exit(fail ? 1 : 0);
