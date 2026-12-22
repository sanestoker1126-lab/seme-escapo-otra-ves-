/* V72 · Estación del tren ligero rehecha + Guadalajara coherente.
   Queja de Viridiana: el andén no tenía sentido; solo trenes de frente como Parafalls, más peligroso.
   Verifica: 4 vías frontales con tren a escala, aviso justo por dificultad, refugios, interbloqueo,
   bot que cruza leyendo semáforos, contrato sin viento, y coherencia de los 14 tramos
   (letreros por lugar, rebote con identidad, cuerpo por lugar, hito en cuadro, hora monótona). */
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
const NS = loadCore(), C = NS.CONFIG, DT = C.sim.fixedDt;
const tests = []; const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
function near(a, b, eps, msg) { if (!(Math.abs(a - b) <= eps)) throw new Error(`${msg}: esperado ${b} ±${eps}, recibido ${a}`); }
const GDL = NS.LEVELS.MISSIONS[1].levels;
const ANDEN_I = GDL.findIndex((d) => d.id === 'anden_tren_ligero');
function gdlWorld(difficulty = 'normal', seed = 7) {
  return NS.World.buildWorld({ levels: GDL, difficulty, seed, cast: true });
}
function andenGame(difficulty = 'normal', seed = 7) {
  const G = NS.Game.createGame({ save: {}, assist: { contracts: true }, difficulty });
  G.newRun({ mission: 1, seed, difficulty, startTramo: ANDEN_I }); G.drainEvents();
  const W = G.world, sc = W.scenes[ANDEN_I], S = sc.scale;
  return { G, W, sc, S, M: W.rail.byScene[ANDEN_I], X: (x) => sc.x0 + x * S, Y: (y) => sc.startY + y * S };
}

test('estación: mismo id/índice/tamaño, prebuilt, sin espejo ni piezas viejas', () => {
  const def = GDL[ANDEN_I], map = def.map;
  assert(ANDEN_I === 11, 'índice ' + ANDEN_I);
  assert(map.width === 1120 && map.height === 2048 && map.prebuilt && map.v58, 'tamaño/prebuilt');
  assert(!map.zips.length && !map.belts.length && !map.bouncers.length && !map.movers.length, 'quedan tirolesa/banda/sombrilla/móviles');
  assert(NS.LEVELS.V58_CFG.anden_tren_ligero, 'cfg V58 conservada');
  const bg = NS.LEVELS.BACKGROUNDS && JSON.stringify(NS.LEVELS.BACKGROUNDS).includes('anden_tren_ligero');
  assert(bg !== false, 'declaración background V71');
});

test('estación: 4 vías frontales alternando sentido, 2 fosos por vía, andenes-refugio', () => {
  const { M, W, sc } = andenGame();
  assert(M.trains.length === 4 && M.pits.length === 8 && M.shafts.length === 3 && M.portals.length === 8,
    `trenes ${M.trains.length} fosos ${M.pits.length} huecos ${M.shafts.length} bocas ${M.portals.length}`);
  assert(M.trains.map((h) => h.dir).join(',') === '1,-1,1,-1', 'sentidos ' + M.trains.map((h) => h.dir));
  const andenes = W.platforms.filter((p) => p.scene === ANDEN_I && p.metro === 'anden' && p.w >= 110);
  assert(andenes.length >= 5, 'andenes elegibles ' + andenes.length);
  // Caídas de la ruta obligatoria ≤ 513 u sin dash (vestíbulo→vía→andén→…→arena).
  const routeY = [150, 400, 630, 900, 1130, 1400, 1630, 1900];
  for (let i = 1; i < routeY.length; i++) assert((routeY[i] - routeY[i - 1]) * sc.scale <= 513, 'caída ' + i);
});

test('tren peligroso a escala: alto 104 u, vagón 190 u, local ≈394 u/s, exprés ≈640 u/s', () => {
  const { M } = andenGame();
  for (const h of M.trains) { near(h.height, 104, 0.01, 'alto'); near(h.car, 190, 0.01, 'vagón'); }
  near(M.trains[0].speed, 394, 2, 'local'); near(M.trains[3].speed, 640, 2, 'exprés');
  assert(M.trains[0].cars === 3 && M.trains[3].cars === 2 && M.trains[3].express, 'vagones');
  assert(M.trains[0].height / C.player.h > 1.6, 'alto vs Sofía ' + (M.trains[0].height / C.player.h));
});

test('aviso justo por dificultad: mínimo 1,60 s en difícil (exprés)', () => {
  for (const [diff, k] of [['facil', 1.35], ['normal', 1.0], ['dificil', 0.8]]) {
    const { M } = andenGame(diff);
    near(M.trains[0].warnT, 2.4 * k, 0.01, diff + ' local');
    near(M.trains[3].warnT, 2.0 * k, 0.01, diff + ' exprés');
  }
  const { M } = andenGame('dificil');
  assert(Math.min(...M.trains.map((h) => h.warnT)) >= 1.60, 'aviso mínimo difícil');
});

test('refugio alcanzable: peor distancia a foso/andén ≤ 0,74 s corriendo', () => {
  const { M, sc } = andenGame();
  let worst = 0;
  for (const h of M.trains) {
    const pits = M.pits.filter((p) => p.track === h.track);
    for (let x = sc.x0 + 30; x < sc.x0 + sc.drawW - 30; x += 10) {
      const d = Math.min(...pits.map((p) => x < p.x1 ? p.x1 - x : x > p.x2 ? x - p.x2 : 0));
      worst = Math.max(worst, d);
    }
  }
  const t = worst / C.phys.move;
  assert(t <= 0.74, `peor refugio ${worst.toFixed(0)} u = ${t.toFixed(2)} s`);
  console.log(`  peor distancia a refugio: ${worst.toFixed(0)} u (${t.toFixed(2)} s) vs aviso mínimo 1,60 s`);
});

test('interbloqueo: una vía no entra en aviso si su vecina avisa o pasa', () => {
  const { G, W, M, X, Y } = andenGame();
  for (const f of W.foes) if (f.scene === ANDEN_I) f.dead = true;
  G.P.x = X(660); G.P.y = Y(480) - G.P.h / 2; G.updateCamera(0, true);
  const [a, b] = M.trains;
  a.state = 'green'; a.t = 0; a.dur = 0.05; b.state = 'warn'; b.t = 0;
  for (let i = 0; i < 60; i++) { G.step(DT, {}); G.drainEvents(); }
  assert(a.state === 'green', 'vía 1 entró en aviso con vecina en aviso: ' + a.state);
  b.state = 'green'; b.t = 0; b.dur = 99;
  for (let i = 0; i < 30 && a.state === 'green'; i++) { G.step(DT, {}); G.drainEvents(); }
  assert(a.state === 'warn', 'vía 1 no avisó al liberarse la vecina: ' + a.state);
});

test('refugios de verdad: foso y andén no reciben golpe durante el paso', () => {
  for (const spot of [[660, 480], [210, 630]]) {
    const { G, W, M, X, Y } = andenGame();
    for (const f of W.foes) if (f.scene === ANDEN_I) f.dead = true;
    G.P.x = X(spot[0]); G.P.y = Y(spot[1]) - G.P.h / 2; G.P.shield = false; G.updateCamera(0, true);
    const h = M.trains[0]; h.state = 'warn'; h.t = h.warnT;
    let tren = 0;
    for (let i = 0; i < 60 * 8; i++) { G.step(DT, {}); for (const e of G.drainEvents()) if (e.type === 'hurt' && e.kind === 'tren') tren++; }
    assert(tren === 0, `golpe de tren en refugio ${spot}: ${tren}`);
  }
});

test('arena Paloma: exprés periódico no la mata solo y vuela sobre el tren', () => {
  const { G, W, M, X, Y } = andenGame();
  const boss = W.foes.find((f) => f.scene === ANDEN_I && f.isBoss);
  assert(boss && boss.bossName === 'PALOMA DEL ANDÉN' && boss.hp === 6, 'jefe');
  assert(M.trains[3].bossSafe, 'exprés bossSafe');
  assert(boss.y < M.trains[3].y - M.trains[3].height, 'Paloma sobre el exprés');
  for (const f of W.foes) if (f.scene === ANDEN_I && !f.isBoss) f.dead = true;
  G.P.x = X(180); G.P.y = Y(1760) - G.P.h / 2; G.updateCamera(0, true);
  const hp0 = boss.hp;
  for (let i = 0; i < 60 * 20; i++) { G.step(DT, {}); G.drainEvents(); }
  assert(boss.hp === hp0, `el exprés le quitó vida: ${hp0}→${boss.hp}`);
});

test('registro por escena: alias W.metro sigue siendo Línea 3; especial metro_l3 intacta', () => {
  const W = gdlWorld();
  assert(W.rail && W.rail.trains.length === 9, 'trenes mundo ' + (W.rail && W.rail.trains.length));
  assert(W.scenes[W.metro.scene].id === 'metro', 'alias ' + W.scenes[W.metro.scene].id);
  assert(new Set(W.rail.trains.map((h) => h.railId)).size === 9, 'ids globales únicos');
  const G = NS.Game.createGame({ save: {}, assist: { contracts: true }, difficulty: 'normal' });
  G.newRun({ mission: 'metro_l3', seed: 7, difficulty: 'normal' });
  assert(G.world.metro.trains.length === 5, 'especial 5 vías');
});

test('contrato estación: sin viento, jefe + rápido 80 s + cadena 8 conservados', () => {
  const plan = NS.Contracts.PLAN.anden_tren_ligero, reto = NS.Contracts.RETOS.anden_tren_ligero;
  assert(plan.mod === null && plan.main.type === 'jefe' && plan.bonus.type === 'rapido' && plan.bonus.t === 80, JSON.stringify(plan));
  assert(reto.type === 'cadena' && reto.n === 8, JSON.stringify(reto));
});

test('kit tapatío estación: ≥5 andenes, luces sobre andenes y disfraz por lugar', () => {
  const W = gdlWorld();
  const T = NS.GuadalajaraTapatio.build(W);
  const lights = T.lights.filter((l) => l.scene === ANDEN_I);
  assert(lights.length === 2 && lights.every((l) => l.kind === 'anden'), 'luces andén');
  const stall = T.stalls.find((s) => s.scene === ANDEN_I);
  assert(stall.label === 'CAFÉ DE ANDÉN', stall.label);
  assert(T.stalls.find((s) => s.scene === 12).label === 'MIRADOR · AGUAS', 'barranca');
  assert(T.lights.filter((l) => l.scene === 12).every((l) => l.kind === 'luciernagas'), 'luciérnagas');
  assert(T.lights.filter((l) => l.scene === 7).length === 0, 'metro sin guirnalda');
});

/* Bot que solo lee semáforos: espera en andén, se esconde en foso, cruza entre trenes. */
function botEstacion(difficulty) {
  const { G, W, M, X, Y } = andenGame(difficulty);
  const P = G.P;
  for (const f of W.foes) if (f.scene === ANDEN_I && !f.isBoss) f.dead = true;
  const boss = W.foes.find((f) => f.scene === ANDEN_I && f.isBoss);
  const legs = [
    { x: 980, y: 150 }, { x: 860, y: 400 }, { x: 160, y: 400 }, { x: 210, y: 630 },
    { x: 400, y: 630, next: 1 }, { x: 520, y: 900 }, { x: 960, y: 900 }, { x: 910, y: 1130 },
    { x: 720, y: 1130, next: 2 }, { x: 660, y: 1400 }, { x: 160, y: 1400 }, { x: 210, y: 1630 },
    { x: 400, y: 1630, next: 3 }, { x: 520, y: 1900 }];
  let leg = 0, trenCruce = 0, trenTotal = 0, t = 0, tArena = 0, jumpHold = 0;
  for (let i = 0; i < 60 * 120; i++) {
    t += DT;
    const feet = P.y + P.h / 2;
    let inp = {};
    const inPit = M.pits.some((p) => P.x > p.x1 && P.x < p.x2 && feet > p.y + 4);
    const danger = M.trains.find((h) => (h.state === 'warn' || h.state === 'pass') && Math.abs(feet - h.y) < 90);
    if (leg < legs.length) {
      const L = legs[leg], tx = X(L.x), ty = Y(L.y);
      if ((Math.abs(P.x - tx) < 30 && Math.abs(feet - ty) < 44) || feet > ty + 110) leg++;
      else {
        const wait = L.next != null ? M.trains[L.next] : null;
        if (wait && (wait.state === 'warn' || wait.state === 'pass') && Math.abs(feet - ty) < 40 && Math.abs(P.x - tx) < 110) {
          if (P.vx > 20) inp.left = true; else if (P.vx < -20) inp.right = true;
        } else if (danger && !inPit) {
          const pit = M.pits.filter((p) => p.track === danger.track)
            .sort((a, b) => Math.abs((a.x1 + a.x2) / 2 - P.x) - Math.abs((b.x1 + b.x2) / 2 - P.x))[0];
          const px = (pit.x1 + pit.x2) / 2;
          if (px < P.x - 8) inp.left = true; else if (px > P.x + 8) inp.right = true;
        } else if (inPit) {
          if (!danger) { if (tx < P.x - 6) inp.left = true; else if (tx > P.x + 6) inp.right = true; inp.jumpPressed = true; jumpHold = 12; }
        } else {
          if (tx < P.x - 10) inp.left = true; else if (tx > P.x + 10) inp.right = true;
          if (P.ground && (inp.left || inp.right)) {
            const ax = P.x + (inp.right ? 34 : -34);
            const pitAhead = M.pits.some((p) => ax > p.x1 - 6 && ax < p.x2 + 6 && Math.abs(p.y - feet) < 8);
            if (pitAhead && !danger) { inp.jumpPressed = true; jumpHold = 10; }
          }
        }
      }
      if (leg >= legs.length) tArena = t;
    } else {
      const express = M.trains[3];
      if (boss && !boss.dead) {
        if ((express.state === 'warn' || express.state === 'pass') && !inPit && Math.abs(feet - express.y) < 90) {
          const pit = M.pits.filter((p) => p.track === 3)
            .sort((a, b) => Math.abs((a.x1 + a.x2) / 2 - P.x) - Math.abs((b.x1 + b.x2) / 2 - P.x))[0];
          const px = (pit.x1 + pit.x2) / 2;
          if (px < P.x - 8) inp.left = true; else if (px > P.x + 8) inp.right = true;
        } else if (inPit) {
          if (express.state !== 'pass' && express.state !== 'warn') {
            inp.jumpPressed = true; jumpHold = 12; if (boss.x < P.x) inp.left = true; else inp.right = true;
          }
        } else if (boss.state === 'telegraph') { if (boss.x >= P.x) inp.left = true; else inp.right = true; }
        else {
          if (boss.x < P.x - 26) inp.left = true; else if (boss.x > P.x + 26) inp.right = true;
          if (Math.abs(boss.x - P.x) < 110 && boss.y < feet - 30 && P.ground) { inp.jumpPressed = true; jumpHold = 12; }
          if (!P.ground && Math.abs(boss.x - P.x) < 120 && Math.abs(boss.y - (feet - 31)) < 110) inp.kickPressed = true;
          if (P.ground && Math.abs(boss.x - P.x) < 70 && Math.abs(boss.y - (feet - 31)) < 70) inp.kickPressed = true;
        }
        if (i % 90 === 0) inp.catsPressed = true;
      } else {
        const tx = X(560);
        if (tx < P.x - 10) inp.left = true; else if (tx > P.x + 10) inp.right = true;
        if (inPit) { inp.jumpPressed = true; jumpHold = 12; }
      }
    }
    if (jumpHold > 0) { inp.jumpHeld = true; jumpHold--; }
    G.step(DT, inp);
    for (const e of G.drainEvents()) if (e.type === 'hurt' && e.kind === 'tren') { trenTotal++; if (!tArena) trenCruce++; }
    if (G.tramo !== ANDEN_I || G.state !== 'playing') break;
    if (boss && boss.dead && Math.abs(P.x - X(560)) < 40 && Math.abs((P.y + P.h / 2) - Y(1900)) < 40) break;
  }
  return { t, tArena, leg, trenCruce, trenTotal, bossDead: !!(boss && boss.dead) };
}
test('bot lee semáforos: cruza las 4 vías sin golpe de tren (3 dificultades)', () => {
  for (const diff of ['facil', 'normal', 'dificil']) {
    const r = botEstacion(diff);
    console.log(`  bot ${diff}: arena en ${r.tArena.toFixed(1)} s · total ${r.t.toFixed(1)} s · jefe ${r.bossDead ? 'vencida' : 'viva'}`);
    assert(r.leg >= 14 && r.tArena > 0, diff + ' no llegó a la arena, leg ' + r.leg);
    assert(r.trenCruce === 0, diff + ' golpe de tren en el cruce: ' + r.trenCruce);
  }
});
test('bot completo en fácil: vence a la Paloma y llega a la salida en menos de 80 s (rápido)', () => {
  const r = botEstacion('facil');
  assert(r.bossDead && r.t < 80, `t ${r.t.toFixed(1)} jefe ${r.bossDead}`);
  assert(r.trenTotal === 0, 'golpes de tren ' + r.trenTotal);
});

test('coherencia: 14 letreros únicos por lugar, sin peces ni vehículos fuera de sitio', () => {
  const mid = NS.STORY.SIGNS.midById;
  const ids = GDL.map((d) => d.id);
  assert(ids.every((id) => mid[id]), 'falta letrero');
  assert(new Set(ids.map((id) => mid[id])).size === 14, 'letreros repetidos');
  for (const id of ids) assert(!/PECES|VEHÍCULOS|TIROLESA/.test(mid[id]), id + ': ' + mid[id]);
  assert(/FOSO VERDE O ANDÉN/.test(mid.anden_tren_ligero), 'estación');
  assert(/TOLDOS/.test(mid.mercado_tapatio) && /LAGO/.test(mid.parque_metropolitano), 'mercado/parque');
});

test('coherencia: rebote con identidad por zona, misma física', () => {
  const look = NS.LEVELS.BOUNCE_LOOK;
  assert(look.barranca_verde === 'hoja' && look.parque_metropolitano === 'nenufar', 'barranca/parque');
  assert(look.tlaquepaque === 'sombrilla' && look.mercado_tapatio === 'toldo_mercado', 'tlaque/mercado');
  assert(look.plaza_jacarandas === 'fuente' && look.azoteas === 'tendedero', 'plaza/azoteas');
  const W = gdlWorld();
  for (const p of W.platforms) if (p.kind === 'bounce' && p.scene >= 0) {
    const id = W.scenes[p.scene].id;
    if (look[id]) assert(p.look === look[id], `${id} rebote ${p.look}`);
  }
});

test('coherencia: cuerpo por lugar, hito en cuadro y hora monótona', () => {
  const S = NS.GdlScene;
  assert(S.bodyStyle('parque_metropolitano') === 'parque', 'parque talud');
  assert(S.bodyStyle('mercado_tapatio') === 'mercado', 'mercado puesto');
  assert(S.bodyStyle('barranca_verde') === 'barranca', 'barranca roca');
  assert(S.bodyStyle('azoteas') === 'azotea' && S.bodyStyle('gdl_noche') === 'noche', 'azoteas/noche');
  assert(S.bodyStyle('centro_historico') !== S.bodyStyle('portales'), 'centro ≠ portales');
  for (const d of GDL) {
    const z = S.zoneInfo(d.id);
    assert(z && z.mark && z.focus >= 0 && z.focus <= 1, 'hito ' + d.id);
  }
  assert(S.landmarkAlpha <= 0.36, 'hito velado');
  const hour = GDL.map((d) => S.zoneInfo(d.id).hour);
  assert(hour.slice(5, 11).every((h) => h === 'anochecer' || h === 'tunel'), 'anochecer 5-10: ' + hour);
  assert(hour.slice(11).every((h) => h === 'noche'), 'noche 11-13: ' + hour);
  assert([0, 2, 3, 4].every((i) => hour[i] === 'dorada'), 'dorada 0-4: ' + hour);
});

test('coherencia: meta HUD del tramo y kit disfrazado en los 14', () => {
  const T = NS.GuadalajaraTapatio;
  for (const d of GDL) {
    assert(T.SCENE_GOALS[d.id] && T.SCENE_GOALS[d.id].startsWith('AHORA:'), 'meta ' + d.id);
    assert(T.KIT[d.id] && T.KIT[d.id].stall, 'kit ' + d.id);
  }
  assert(!/METRO/.test(T.SCENE_GOALS.parque_metropolitano), 'parque sin acto metro');
});

let fail = 0;
for (const { name, fn } of tests) {
  try { fn(); console.log('✓ ' + name); }
  catch (e) { fail++; console.log('✗ ' + name + '\n  ' + e.message); }
}
console.log(`\nv72_estacion_coherencia: ${tests.length - fail}/${tests.length}`);
process.exit(fail ? 1 : 0);
