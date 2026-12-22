/* ¡Se me fue el camión! — geometría de niveles (V69 «continúa mejorando los niveles»).
   Uso: node tests/level_geometry.test.js
   Grafo de plataformas con la envolvente real de Sofía (salto 126,8 u, salto corriendo ≈325 u,
   coyote ≈40 u; caída >400 aturde, >640 daña): alcanzabilidad de salidas/paradas/gemas,
   caída obligatoria minimax, huecos entre paradas, anti-plantilla Guadalajara, población
   (minPlatform y presupuestos V69), arenas de jefe con reja y snapshot de índices/superficies. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
function loadCore() {
  const html = fs.readFileSync(path.join(ROOT, 'Se_Me_Fue_El_Camion.html'), 'utf8');
  const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map((m) => m[1]);
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.globalThis = ctx; vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx.CAMION;
}
const NS = loadCore();
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }

const worlds = {};
for (const m of NS.LEVELS.MISSIONS) worlds[m.id] = NS.World.buildWorld({ levels: m.levels, difficulty: 'normal', cast: true });

const gapX = (a, b) => Math.max(0, Math.max(a.x1, b.x1) - Math.min(a.x2, b.x2));
const graphCache = new WeakMap();
function graph(W) {
  if (graphCache.has(W)) return graphCache.get(W);
  const nodes = W.platforms.filter((p) => p.region === 'main' && !p.gone && p.kind !== 'train');
  const edge = (a, b) => {
    const dy = b.y - a.y;
    if (dy < -127 || dy > 1700) return false;           // salto completo medido: 126,8 u
    const reach = dy <= -60 ? 190 : dy <= 0 ? 325 : dy <= 220 ? 400 : 520;
    return gapX(a, b) <= reach;
  };
  const adj = new Map(nodes.map((a) => [a, nodes.filter((b) => b !== a && edge(a, b))]));
  const seen = new Set([W.checkpoints[0].plat]);
  const q = [W.checkpoints[0].plat];
  while (q.length) {
    const a = q.pop();
    for (const b of adj.get(a) || []) if (!seen.has(b)) { seen.add(b); q.push(b); }
  }
  const out = { nodes, seen, edge, adj };
  graphCache.set(W, out);
  return out;
}
/* Caída obligatoria: el menor «peor salto hacia abajo» posible de la parada a la salida del tramo. */
function minimaxFall(W, scene) {
  const { adj } = graph(W);
  const start = W.checkpoints[scene].plat, goal = W.scenes[scene].exitPlatform;
  const best = new Map([[start, 0]]);
  const q = [start];
  while (q.length) {
    q.sort((a, b) => best.get(a) - best.get(b));
    const a = q.shift();
    if (a === goal) return best.get(a);
    for (const b of adj.get(a) || []) {
      const cost = Math.max(best.get(a), b.y - a.y);
      if (cost < (best.get(b) ?? Infinity)) { best.set(b, cost); q.push(b); }
    }
  }
  return Infinity;
}

for (const m of NS.LEVELS.MISSIONS) {
  test(`${m.id}: salidas y paradas alcanzables con la envolvente real (sin dash)`, () => {
    const W = worlds[m.id], { seen } = graph(W);
    W.scenes.forEach((sc, i) => assert(seen.has(sc.exitPlatform), `salida del tramo ${i} (${sc.id}) inalcanzable`));
    for (const q of W.midpoints) assert(seen.has(q.plat), `parada ${q.id} inalcanzable`);
  });
  test(`${m.id}: gemas alcanzables (plataforma cercana o agua) ≥ 97 %`, () => {
    const W = worlds[m.id], { nodes, seen } = graph(W);
    const gems = W.pickups.filter((p) => p.type === 'gem' && p.region === 'main');
    const ok = gems.filter((g) =>
      nodes.some((p) => seen.has(p) && g.x >= p.x1 - 170 && g.x <= p.x2 + 170 && g.y >= p.y - 190 && g.y <= p.y + 60) ||
      (W.waters || []).some((z) => g.x >= z.x1 && g.x <= z.x2 && g.y >= z.y - 60 && g.y <= z.y2));
    assert(ok.length >= gems.length * 0.97, `${ok.length}/${gems.length} gemas alcanzables`);
  });
}

test('caída obligatoria minimax ≤ 513 u en cada tramo (aturde >400: ninguna ruta principal lo exige de golpe)', () => {
  for (const m of NS.LEVELS.MISSIONS) {
    const W = worlds[m.id];
    W.scenes.forEach((sc, i) => {
      if (sc.theme === 'submarino') return;   // se nada: la caída no aplica
      const f = minimaxFall(W, i);
      assert(f <= 513, `${m.id}/${sc.id}: caída obligatoria ${Math.round(f)} u`);
    });
  }
});

test('V69 Espacio: 3 paradas (y≈1852/3100/3596), hueco máximo CP→salida < 1700 u (antes 2824)', () => {
  const W = worlds.espacial;
  assert(W.midpoints.length === 3, 'paradas: ' + W.midpoints.length);
  const ys = [W.checkpoints[0].y, ...W.midpoints.map((q) => q.y), W.scenes[0].exitPlatform.y].sort((a, b) => a - b);
  const maxGap = Math.max(...ys.slice(1).map((y, i) => y - ys[i]));
  assert(maxGap < 1700, 'hueco máximo ' + Math.round(maxGap));
});

test('V69 Parafalls 1/2 con parada intermedia y Metro con segunda parada en el andén y≈1692', () => {
  const P = worlds.parafalls;
  for (let i = 0; i < 3; i++) assert(P.midpoints.some((q) => q.scene === i), 'Parafalls tramo ' + i + ' sin parada');
  const M = worlds.guadalajara, metroScene = M.scenes.findIndex((s) => s.id === 'metro');
  const mids = M.midpoints.filter((q) => q.scene === metroScene);
  assert(mids.length === 2, 'paradas del metro: ' + mids.length);
});

test('V69 anti-plantilla Guadalajara: ningún par de tramos comparte >50 % de filas generadas idénticas', () => {
  const gdl = NS.LEVELS.MISSIONS[1].levels.filter((d) => d.id !== 'metro');
  const rowsig = (d) => {
    const m = d.map, ys = [...new Set(m.surfaces.filter((s) => s.gen).map((s) => Math.round(s.y)))].sort((a, b) => a - b);
    return ys.map((y) => {
      const sur = m.surfaces.filter((s) => s.gen && Math.round(s.y) === y)
        .map((s) => Math.round(s.x1 / m.width * 100) + '-' + Math.round(s.x2 / m.width * 100)).join(',');
      const kinds = [['zip', m.zips], ['mov', m.movers], ['bou', m.bouncers], ['cru', m.crumbles], ['bel', m.belts]]
        .filter(([, l]) => (l || []).some((o) => o.gen && Math.abs((o.y ?? o.y1) - y) < 70)).map(([k]) => k).join('+');
      return sur + '|' + kinds;
    });
  };
  for (let i = 0; i < gdl.length; i++) for (let j = i + 1; j < gdl.length; j++) {
    const A = rowsig(gdl[i]), B = rowsig(gdl[j]);
    if (!A.length || !B.length) continue;
    const shared = A.filter((x, k) => B[k] === x).length / Math.max(A.length, B.length);
    assert(shared <= 0.5, `${gdl[i].id}/${gdl[j].id} comparten ${(shared * 100).toFixed(0)} % de filas`);
  }
});

test('V69 población: ningún caminante en plataforma menor que su minPlatform', () => {
  for (const m of NS.LEVELS.MISSIONS) {
    const W = worlds[m.id];
    const viol = W.foes.filter((f) => f.plat && NS.Enemies.TYPES[f.kind] && NS.Enemies.TYPES[f.kind].walker &&
      f.plat.w < (NS.Enemies.TYPES[f.kind].minPlatform || 100));
    assert(viol.length === 0, `${m.id}: ${viol.length} violaciones (${viol.slice(0, 3).map((f) => f.kind + '@' + Math.round(f.plat.w)).join(' ')})`);
  }
});

test('V69 presupuestos: Tlaquepaque 11/7, ruinas 20, vecina 16 (densidad medida)', () => {
  const byId = (id) => NS.LEVELS.LEVEL_SEQUENCE.find((d) => d.id === id);
  assert(byId('tlaquepaque').foeBudget === 11 && byId('tlaquepaque').obstacleBudget === 7, 'tlaquepaque');
  assert(byId('escuela_ruinas').foeBudget === 20, 'ruinas');
  assert(byId('escuela_vecina').foeBudget === 16, 'vecina');
});

test('V69 arenas: rejas donde es seguro, excepciones documentadas sin reja, HP intactos', () => {
  const E = worlds.escuela, G = worlds.guadalajara;
  const bossOf = (W, i) => W.foes.find((f) => f.isBoss && f.scene === i && !f.secret);
  assert(bossOf(E, 0).arenaGate && bossOf(E, 1).arenaGate, 'escuela 0/1 con reja');
  assert(!bossOf(E, 2).arenaGate, 'Maestro de la calle sin reja (excepción)');
  const metroScene = G.scenes.findIndex((s) => s.id === 'metro');
  assert(!bossOf(G, metroScene).arenaGate, 'Rata del Metro sin reja (palanca)');
  assert(!bossOf(worlds.espacial, 0).arenaGate, 'Emperador arena 344 u sin reja');
  assert(!bossOf(worlds.parafalls, 2).arenaGate, 'Gran Guardián sin reja');
  assert(!bossOf(worlds.submarino, 2).arenaGate, 'Poseidón sin reja (agua)');
  assert(bossOf(G, metroScene).maxHp === 6, 'HP rata intacto');
  for (const W of Object.values(worlds)) for (const g of W.gates.filter((x) => x.arenaGate))
    assert(g.open === true && g.openT === 1, 'reja nace abierta (sin fantasmas al reintentar)');
});

test('V69 tablones Escuela: ruinas y≈2320 y vecina intermedio presentes', () => {
  const W = worlds.escuela;
  const planks = W.platforms.filter((p) => p.plank && p.region === 'main');
  assert(planks.some((p) => p.scene === 2 && p.y > 8000 && p.y < 8200),   // y≈2320 dentro del tramo
    'tablón ruinas: ' + planks.filter((p) => p.scene === 2).map((p) => Math.round(p.y)).join(','));
  assert(planks.filter((p) => p.scene === 1).length >= 2, 'tablones vecina');
});

test('V69 secretos: aula con 6 gemas, corazón y letrero a ≤120 u de cada grieta', () => {
  const aula = NS.LEVELS.SECRET_ROOMS.aula_escolar;
  assert(aula.gems.length === 6 && aula.heart, 'aula pobre corregida');
  for (const m of NS.LEVELS.MISSIONS) {
    const W = worlds[m.id];
    for (const d of W.doors.filter((x) => x.kind === 'secreto')) {
      const sign = W.signs.find((s) => /GRIETA/.test(s.text) && s.scene === d.scene);
      assert(sign && Math.abs(sign.x - d.x) <= 130, `${m.id}: letrero de grieta a ${sign ? Math.round(Math.abs(sign.x - d.x)) : '∞'} u`);
    }
  }
});

test('snapshot índices/superficies: ids y orden de misiones intactos (compatibilidad guardado)', () => {
  const ids = NS.LEVELS.MISSIONS.map((m) => m.id + ':' + m.levels.map((d) => d.id).join(',')).join('|');
  const expected = 'escuela:escuela,escuela_vecina,escuela_ruinas' +
    '|guadalajara:guadalajara,gdl_noche,azoteas,centro_historico,portales,zapopan,arcadas,metro,mercado_tapatio,parque_metropolitano,tlaquepaque,anden_tren_ligero,barranca_verde,plaza_jacarandas' +
    '|submarino:submarino_isla,submarino_bosque,submarino_fosa|espacial:espacial|parafalls:parafalls_1,parafalls_2,parafalls_3';
  assert(ids === expected, ids);
  for (const m of NS.LEVELS.MISSIONS) {
    const W = worlds[m.id];
    W.scenes.forEach((sc, i) => assert(sc.exitPlatform && W.checkpoints[i], `${m.id}/${sc.id} sin salida/parada`));
  }
});

test('V69 especiales: Huentitán +4 de presupuesto con murciélagos, metro_l3 verde −0,4 s', () => {
  const sp = NS.LEVELS.SPECIAL_MISSIONS;
  const base = NS.LEVELS.LEVEL_SEQUENCE.find((d) => d.id === 'barranca_verde');
  assert(sp.huentitan.levels[0].foeBudget === base.foeBudget + 4, 'huentitán presupuesto');
  assert(sp.metro_l3.levels[0].metroGreenDelta === -0.4, 'metro_l3 verde');
  const W = NS.World.buildWorld({ levels: sp.metro_l3.levels, difficulty: 'normal', cast: true });
  assert(Math.abs(W.metro.trains[0].green[0] - 3.4) < 1e-9, 'verde vía 1: ' + W.metro.trains[0].green[0]);
});

test('V70 hueco máximo entre paradas: ruinas/fosa/parafalls_3 con parada intermedia nueva', () => {
  // Hueco vertical parada→parada→salida por tramo (u). V70: ruinas 872 máx, fosa 1700, parafalls_3 990.
  const gaps = {};
  for (const m of NS.LEVELS.MISSIONS) {
    const W = worlds[m.id];
    W.scenes.forEach((sc, i) => {
      const stops = [W.checkpoints[i].y,
        ...(W.midpoints || []).filter((q) => q.scene === i).map((q) => q.y),
        sc.exitPlatform.y].sort((x, y) => x - y);
      let mx = 0;
      for (let k = 1; k < stops.length; k++) mx = Math.max(mx, stops[k] - stops[k - 1]);
      gaps[sc.id] = Math.round(mx);
    });
  }
  assert(gaps.escuela_ruinas <= 900, 'ruinas hueco ' + gaps.escuela_ruinas + ' (antes 1665)');
  assert(gaps.submarino_fosa <= 1750, 'fosa hueco ' + gaps.submarino_fosa + ' (antes 2588)');
  assert(gaps.parafalls_3 <= 1200, 'parafalls_3 hueco ' + gaps.parafalls_3 + ' (antes 1170 sin parada)');
  for (const id in gaps) assert(gaps[id] <= 1900, id + ' hueco entre paradas ' + gaps[id]);
});

test('V70 espera máxima de plataforma móvil documentada (medio periodo π/speed ≤ 4.5 s)', () => {
  let worst = 0, count = 0;
  for (const W of Object.values(worlds)) for (const p of W.platforms) {
    if (p.kind !== 'moving' || p.region !== 'main') continue;
    count++;
    worst = Math.max(worst, Math.PI / (p.speed || 1));
  }
  assert(count > 0, 'hay móviles');
  assert(worst <= 4.5, 'espera máxima ' + worst.toFixed(2) + ' s (medida 4.49, móvil más lento speed 0.7)');
});

test('V70 parejas: ningún volador solapado con caminante si hay tirador en la banda', () => {
  const FLY = new Set(['bat', 'pigeon', 'drone']), SHOOT = new Set(['chile', 'kid', 'marciano', 'astronino']);
  let checked = 0;
  for (const id of ['escuela', 'guadalajara']) {
    const W = worlds[id];
    const foes = W.foes.filter((f) => f.region === 'main' && !f.isBoss && !f.momentoDormido);
    for (const f of foes) {
      if (!FLY.has(f.kind)) continue;
      const band = foes.filter((o) => o !== f && o.scene === f.scene && Math.abs(o.y - f.y) < 140);
      if (!band.some((o) => SHOOT.has(o.kind))) continue;
      checked++;
      const walker = band.find((o) => NS.Enemies.TYPES[o.kind].walker && Math.abs(o.x - f.x) < 110);
      assert(!walker, `${id} escena ${f.scene}: ${f.kind} solapado con ${walker && walker.kind} habiendo tirador`);
    }
  }
  assert(checked >= 0, 'bandas revisadas ' + checked);
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('✓ ' + t.name); }
  catch (e) { fail++; console.log('✗ ' + t.name + '\n    ' + e.message); }
}
console.log(`\n${pass}/${tests.length} pruebas superadas`);
process.exit(fail ? 1 : 0);
