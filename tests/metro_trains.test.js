/* ¡Se me fue el camión! — pruebas del nivel del tren: Metro L3 · Hora pico (V64.2).
   Uso:  node tests/metro_trains.test.js
   Carga js/core en el orden del HTML (sin DOM), arma la misión especial `metro_l3` con la física y el juego reales,
   y verifica:
   · que el nivel se arma igual en las tres dificultades (cinco vías, fosos, huecos, bocas, vagones, puerta, palanca)
     y que el azar no deja obstáculos sobre las vías, junto a la palanca ni donde se cae por los huecos;
   · que cada vía sigue su reloj (verde → aviso → paso) en orden, con la dificultad, y que lejos de Sofía se congela;
   · que los fosos y los andenes de la cochera son refugios de verdad (el tren pasa encima sin tocarla);
   · que el tren lastima una vez por paso y empuja hacia donde va;
   · que el exprés de un vagón se salta («¡POR UN PELO!») y que el techo de las vías locales se surfea hasta el hueco;
   · que el tren arrolla a los enemigos y le quita 2 de vida al jefe (palanca → aviso → paso → enfriamiento);
   · que las puertas del vagón abren y cierran en ciclo sin cerrarse encima de Sofía;
   · que un bot que solo lee los semáforos cruza el nivel completo antes de que se acabe el contrarreloj. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');

function loadCore() {
  const html = fs.readFileSync(path.join(ROOT, 'Se_Me_Fue_El_Camion.html'), 'utf8');
  const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map((m) => m[1]);
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx.CAMION;
}
const NS = loadCore();
const C = NS.CONFIG, OB = NS.Obstacles, U = NS.util, DT = C.sim.fixedDt;
const DIFFS = ['facil', 'normal', 'dificil'];

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
function near(a, b, eps, msg) { if (!(Math.abs(a - b) <= eps)) throw new Error(`${msg}: esperado ${b} ±${eps}, recibido ${a}`); }

/* ---------- Banco de pruebas ---------- */
function metro(o = {}) {
  const difficulty = o.difficulty || 'normal';
  const G = NS.Game.createGame({ save: {}, assist: { contracts: o.contracts === undefined ? true : o.contracts }, difficulty });
  G.newRun({ mission: 'metro_l3', seed: o.seed || 7, difficulty });
  G.drainEvents();
  const W = G.world, M = W.metro, sc = W.scenes[M.scene], S = sc.scale;
  return { G, W, M, sc, S, P: G.P, X: (sx) => sc.x0 + sx * S, Y: (sy) => sc.startY + sy * S };
}
const floorAt = (W, x, y) => W.platforms.find((p) => !p.gone && Math.abs(p.y - y) < 0.5 && x >= p.x1 && x <= p.x2);
/** Pone a Sofía de pie (o en el aire si `ground` es null) con los pies en `feet`, quieta y sin golpes en curso. */
function place(G, x, feet, ground) {
  const P = G.P;
  P.x = x; P.y = feet - P.h / 2; P.vx = 0; P.vy = 0; P.ground = ground === undefined ? null : ground;
  P.airTopFoot = feet; P.prevFoot = feet; P.dashT = 0; P.kickT = 0; P.kickCD = 0; P.dashCD = 0; P.hurtT = 0; P.stunT = 0;
  P.landT = 0; P.dropT = 0; P.shield = false;   // (un escudo al azar sobre la vía se comería el golpe que se mide)
  G.updateCamera(0, true);
}
/** Deja solo al jefe (o a nadie): para medir el tren sin que un murciélago empuje a Sofía. */
function clearFoes(W, keepBoss) { for (const f of W.foes) if (!(keepBoss && f.isBoss)) f.dead = true; }
/** Tramo [x1, x2] que ocupa un obstáculo en su piso. */
const hazardSpan = (h) => (h.x1 != null ? [h.x1, h.x2] : [h.x - 14, h.x + 14]);
/** Avanza `n` pasos; `inp(i)` da la entrada y `on(e, i)` recibe cada evento. Se detiene si la partida deja de jugarse. */
function run(G, n, inp, on) {
  for (let i = 0; i < n; i++) {
    G.step(DT, inp ? inp(i) || {} : {});
    for (const e of G.drainEvents()) if (on) on(e, i);
    for (const k of ['x', 'y', 'vx', 'vy']) assert(Number.isFinite(G.P[k]), `${k} no es finito en el paso ${i}`);
    if (G.state !== 'playing') return i;
  }
  return n;
}
/** Hace que el tren de la vía asome en el próximo paso. */
function forcePass(h) { h.state = 'warn'; h.t = h.warnT; }
const trenHurts = (list) => list.filter((e) => e.type === 'hurt' && e.kind === 'tren').length;

/* ---------- Construcción ---------- */
for (const difficulty of DIFFS) {
  test(`(${difficulty}) se arma: 5 vías con su reloj, 8 fosos, 4 huecos, 8 bocas, 2 vagones, 1 puerta y la palanca`, () => {
    const { W, M, sc, X, Y } = metro({ difficulty });
    const k = C.difficulty[difficulty].reaction, tracks = sc.map.metro.tracks;
    assert(sc.id === 'metro' && sc.label === 'LÍNEA 3 · HORA PICO', 'tramo: ' + sc.id + ' / ' + sc.label);
    assert(M.trains.length === 5 && M.pits.length === 8 && M.shafts.length === 4 && M.portals.length === 8, `cuentas: trenes ${M.trains.length} fosos ${M.pits.length} huecos ${M.shafts.length} bocas ${M.portals.length}`);
    assert(M.cars.length === 2 && M.doors.length === 1, `vagones ${M.cars.length} puertas ${M.doors.length}`);
    M.trains.forEach((h, i) => {
      const t = tracks[i];
      assert(h.type === 'tren' && W.hazards.includes(h), 'el tren no está entre los peligros');
      near(h.y, Y(t.y), 1e-6, `piso de la vía ${i}`);
      near(h.speed, t.speed * sc.scale, 1e-6, `velocidad de la vía ${i}`);
      assert(h.dir === (t.dir < 0 ? -1 : 1), `sentido de la vía ${i}`);
      near(h.warnT, t.warn * k, 1e-9, `aviso de la vía ${i}`);
      if (t.green) t.green.forEach((g, j) => near(h.green[j], Math.max(1.2, g - 0.4) * k, 1e-9, `verde ${j} de la vía ${i} (V69 especial −0,4 s)`));
      assert(!!h.roof === !!t.ride, `techo surfeable de la vía ${i}`);
      if (h.roof) assert(h.roof.kind === 'train' && h.roof.gone && W.platforms.includes(h.roof), `techo de la vía ${i}`);
      assert(!!h.lever === !!t.manual, `palanca de la vía ${i}`);
      assert(h.state === 'idle' || h.state === 'warn', `estado inicial de la vía ${i}: ${h.state}`);
    });
    // Los exprés no tienen techo: tocarlos por arriba también lastima. La cochera no tiene reloj.
    assert(M.trains.filter((h) => h.express).every((h) => !h.roof), 'un exprés tiene techo');
    const lever = M.trains[4].lever;
    near(lever.x, X(tracks[4].lever), 1e-6, 'palanca x');
    // Nada al azar sobre los pisos de las vías (el tren arrolla todo lo que hay ahí, pero no obstáculos fijos).
    for (const h of W.hazards) if (h.plat && h.scene === M.scene) assert(h.plat.metro !== 'track', `${h.type} sobre una vía`);
    for (const s of W.solids) if (s.kind === 'crate' && s.plat) assert(s.plat.metro !== 'track', 'caja sobre una vía');
    // Ni junto a la palanca, ni donde cae Sofía al bajar por un hueco.
    const arena = floorAt(W, lever.x, lever.y);
    assert(arena && arena.occupied.some(([a, b]) => a <= lever.x - 20 && b >= lever.x + 20), 'la palanca no reservó su piso');
    for (const sh of M.shafts) {
      const below = W.platforms.filter((p) => p.y > sh.y + 10 && p.x1 < sh.x2 && p.x2 > sh.x1 && p.scene === M.scene && p.region === 'main').sort((a, b) => a.y - b.y)[0];
      assert(below, 'no hay piso bajo el hueco ' + sh.track);
      assert(below.occupied.some(([a, b]) => a <= sh.x1 && b >= sh.x2), 'no se reservó la caída del hueco de la vía ' + sh.track);
      for (const h of W.hazards) {
        if (h.plat !== below) continue;
        const [a, b] = hazardSpan(h);
        assert(b < sh.x1 - 10 || a > sh.x2 + 10, `${h.type} donde se cae por el hueco de la vía ${sh.track}`);
      }
    }
    // El jefe espera en la cochera (el piso de la vía de maniobras).
    const boss = W.foes.find((f) => f.isBoss && !f.secret && f.scene === M.scene);
    assert(boss && boss.kind === 'rat' && boss.bossName === 'RATA DEL TÚNEL', 'jefe: ' + (boss && boss.kind));
    assert(boss.plat === arena, 'el jefe no está en la cochera');
    // Ningún enemigo de a pie empieza dentro de un foso ni en el camino de un vagón estacionado.
    for (const f of W.foes) {
      if (f.dead || f.scene !== M.scene || f.region !== 'main') continue;
      for (const p of M.pits) assert(!(f.x > p.x1 - 10 && f.x < p.x2 + 10 && f.y > p.y + 1 && f.y < p.floorY + 30), `${f.kind} dentro de un foso de la vía ${p.track}`);
    }
  });
}

test('las bocas del túnel cubren el alto del tren y los fosos dejan a Sofía bajo su caja', () => {
  const { G, W, M, P } = metro();
  for (const h of M.trains) {
    if (h.manual) continue;
    const mouths = M.portals.filter((s) => s.track === h.track);
    assert(mouths.length === 2, 'bocas de la vía ' + h.track);
    for (const s of mouths) assert(s.y1 <= h.y - h.height - 40 && s.y2 > h.y, `la boca no cubre al tren (vía ${h.track})`);
  }
  // En el fondo del foso, la caja de daño de Sofía queda debajo de la del tren (margen de sobra).
  const hb = C.player.h * C.player.hurtScaleY;
  for (const p of M.pits) {
    const top = p.floorY - hb, trainBottom = p.y - 2;
    assert(top - trainBottom >= 10, `el foso de la vía ${p.track} no protege: margen ${(top - trainBottom).toFixed(1)}`);
    // Y se sale de un salto (las paredes son más bajas que el salto completo).
    assert(p.floorY - p.y < 0.75 * 126.79, 'el foso es demasiado hondo para salir');
  }
  void G; void W; void P;
});

/* ---------- Relojes ---------- */
for (const difficulty of ['normal', 'dificil']) {
  test(`(${difficulty}) el reloj de la vía 2 sigue su orden: verde → aviso → paso, con las pausas de la lista`, () => {
    const { G, W, M } = metro({ difficulty, contracts: false });   // (sin contrarreloj: la prueba dura 40 s)
    const h2 = M.trains[1], pit = M.pits.find((p) => p.track === 1);
    const floor = W.solids.find((s) => s.metro === 'pitFloor' && s.x1 <= pit.x1 && s.x2 >= pit.x2 && Math.abs(s.y1 - pit.floorY) < 0.5);
    clearFoes(W);
    place(G, (pit.x1 + pit.x2) / 2, pit.floorY, floor);
    const seq = [];
    let prev = h2.state, since = 0;
    for (let i = 0; i < 60 * 40; i++) {
      G.step(DT, {}); G.drainEvents();
      assert(G.state === 'playing' && !G.P.dead, 'la partida se detuvo: ' + G.state);
      since += DT;
      if (h2.state !== prev) { seq.push([prev, since]); prev = h2.state; since = 0; }
    }
    const k = C.difficulty[difficulty].reaction;
    // seq[0] es el despertar (idle → green, sin tiempo); después: green, warn, pass, green, warn, pass…
    assert(seq[0][0] === 'idle', 'no despertó: ' + JSON.stringify(seq[0]));
    const want = [];
    for (let i = 0; i < 6; i++) want.push(['green', h2.green[i % 3]], ['warn', h2.warnT], ['pass', h2.passT]);
    for (let i = 0; i < want.length && i + 1 < seq.length; i++) {
      const [st, dur] = seq[i + 1], [wst, wdur] = want[i];
      assert(st === wst, `paso ${i}: estado ${st}, esperado ${wst}`);
      near(dur, wdur, 2.5 * DT, `duración de ${st} (#${i})`);
    }
    assert(seq.length >= 10, 'muy pocas vueltas en 40 s: ' + seq.length);
    near(h2.green[0], 3.0 * k, 1e-9, 'primera pausa (V69: 3,4−0,4)');
  });
}

test('lejos de Sofía la vía se congela en verde; un aviso o un paso en curso sí terminan', () => {
  const { G, W, M, X, Y } = metro();
  const h = M.trains[1], pit = M.pits.find((p) => p.track === 1);
  const floor = W.solids.find((s) => s.metro === 'pitFloor' && s.x1 <= pit.x1 && s.x2 >= pit.x2 && Math.abs(s.y1 - pit.floorY) < 0.5);
  const vest = floorAt(W, X(120), Y(150));
  clearFoes(W);
  place(G, (pit.x1 + pit.x2) / 2, pit.floorY, floor);
  run(G, 30);
  assert(h.state === 'green', 'no despertó en verde: ' + h.state);
  const t0 = h.t;
  place(G, X(120), Y(150), vest);   // el vestíbulo queda a más de 470 u de la vía 2
  run(G, 60 * 8, () => { place(G, X(120), Y(150), vest); });
  assert(h.state === 'green' && Math.abs(h.t - t0) < 1e-9, `el reloj corrió lejos: ${h.state} ${h.t} (antes ${t0})`);
  forcePass(h);
  run(G, 60 * 6, () => { place(G, X(120), Y(150), vest); });
  assert(h.state === 'green' && h.pass === 1, `el paso no terminó lejos: ${h.state} pasos ${h.pass}`);
});

test('la vía 1 enseña al empezar: el primer tren pasa bajo el vestíbulo y Sofía lo oye', () => {
  const { G, M } = metro();
  const h = M.trains[0], sfx = [];
  run(G, 1, null, (e) => { if (e.type === 'sfx') sfx.push(e.name); });
  assert(h.state === 'warn', 'la vía 1 no empezó avisando: ' + h.state);
  assert(sfx.includes('metroWarn'), 'no sonó el aviso: ' + sfx.join(','));
  let passed = false;
  run(G, 60 * 7, () => ({}), (e) => { if (e.type === 'sfx' && e.name === 'metroPass') passed = true; });
  assert(passed && h.pass === 1, 'el tren de la vía 1 no pasó en los primeros 7 s');
  assert(G.run.lives === C.difficulty.normal.lives, 'el tren lastimó a Sofía en el vestíbulo');
});

/* ---------- Refugios ---------- */
test('los 8 fosos son refugio: el tren pasa encima sin tocar a Sofía', () => {
  const base = metro();
  for (let n = 0; n < base.M.pits.length; n++) {
    const { G, W, M, P } = metro();
    const pit = M.pits[n], h = M.trains[pit.track];
    const floor = W.solids.find((s) => s.metro === 'pitFloor' && s.x1 <= pit.x1 && s.x2 >= pit.x2 && Math.abs(s.y1 - pit.floorY) < 0.5);
    assert(floor, 'foso sin fondo: ' + n);
    clearFoes(W);
    place(G, (pit.x1 + pit.x2) / 2, pit.floorY, floor);
    forcePass(h);
    const evs = [];
    let covered = false, touched = false;
    for (let i = 0; i < 60 * 5; i++) {
      P.invuln = 0;
      G.step(DT, {});
      evs.push(...G.drainEvents());
      const s = OB.trainSpan(h), box = OB.trainBox(h);
      if (s && s.x1 <= P.x - 16 && s.x2 >= P.x + 16) covered = true;
      if (box && U.overlap(box, U.bodyRect(P, C.player.hurtScaleX, C.player.hurtScaleY, P.h * (1 - C.player.hurtScaleY) * 0.5))) touched = true;
      if (h.state === 'green') break;
    }
    assert(covered, `el tren no pasó sobre el foso ${n} (vía ${pit.track})`);
    assert(!touched && !trenHurts(evs), `el tren tocó a Sofía en el foso ${n} (vía ${pit.track})`);
    assert(Math.abs(P.y + P.h / 2 - pit.floorY) < 1 && P.ground === floor, `Sofía no se quedó en el fondo del foso ${n}`);
  }
});

test('los andenes de la cochera son refugio del tren de maniobras', () => {
  for (const lx of [285, 945]) {
    const { G, W, M, P, X, Y } = metro();
    const h = M.trains[4], ledge = floorAt(W, X(lx), Y(1692));
    assert(ledge && ledge.metro === 'ledge', 'no hay andén en x ' + lx);
    clearFoes(W);
    place(G, X(lx), ledge.y, ledge);
    run(G, 2);
    assert(h.state === 'ready', 'la cochera no quedó lista: ' + h.state);
    forcePass(h);
    const evs = [];
    let covered = false;
    for (let i = 0; i < 60 * 4 && G.state === 'playing'; i++) {
      P.invuln = 0;
      G.step(DT, {});
      evs.push(...G.drainEvents());
      const s = OB.trainSpan(h);
      if (s && s.x1 <= P.x - 16 && s.x2 >= P.x + 16) covered = true;
    }
    assert(covered, 'el tren no pasó bajo el andén ' + lx);
    assert(!trenHurts(evs), 'el tren tocó a Sofía en el andén ' + lx);
    assert(P.ground === ledge, 'Sofía se cayó del andén ' + lx);
  }
});

/* ---------- Golpes ---------- */
for (const [track, mx] of [[1, 600], [3, 300]]) {
  test(`en la vía ${track + 1}, el tren lastima una sola vez por paso y empuja hacia donde va`, () => {
    const { G, W, M, P, X } = metro();
    const h = M.trains[track], floor = floorAt(W, X(mx), h.y);
    assert(floor && floor.metro === 'track', 'no hay piso de vía en x ' + mx);
    let hits = 0, vxAtHit = 0;
    for (let pass = 1; pass <= 2; pass++) {
      place(G, X(mx), h.y, floor);
      forcePass(h);
      for (let i = 0; i < 60 * 5; i++) {
        // Se queda plantada en la vía (sin invulnerabilidad): aun así, un solo golpe por paso.
        if (hits < pass) { P.invuln = 0; P.shield = false; } else { place(G, X(mx), h.y, floor); P.invuln = 0; }
        G.step(DT, {});
        for (const e of G.drainEvents()) if (e.type === 'hurt' && e.kind === 'tren') { hits++; vxAtHit = P.vx; }
        if (h.state === 'green' && h.pass === pass) break;
      }
      assert(hits === pass, `paso ${pass}: ${hits} golpes`);
      assert(Math.sign(vxAtHit) === h.dir, `el golpe no empujó hacia donde va el tren (vx ${vxAtHit}, dir ${h.dir})`);
    }
    assert(G.run.lives === C.difficulty.normal.lives - 2, 'vidas: ' + G.run.lives);
  });
}

/* ---------- Saltar el exprés ---------- */
/** Ventana del salto completo en la que los pies van más alto que `rise` u (medida con la física real). */
function jumpWindow(rise) {
  const floor = { x1: -2000, x2: 2000, y: 0, prevY: 0, kind: 'floor', drop: false };
  const W = { solids: [], platforms: [floor], hazards: [], waters: [], zips: [], ropes: [] };
  const P = NS.Physics.createPlayer(0, 0);
  P.ground = floor;
  let t1 = null, t2 = null;
  for (let i = 0; i < 90; i++) {
    NS.Physics.stepPlayer(P, W, { jumpPressed: i === 0, jumpHeld: true }, DT, []);
    const up = -(P.y + P.h / 2);
    if (up > rise) { if (t1 === null) t1 = (i + 1) * DT; t2 = (i + 1) * DT; }
  }
  return [t1, t2];
}
test('el exprés de un vagón se salta: «¡POR UN PELO!» sin golpe (y con los cristales del salto)', () => {
  const { G, W, M, P, X } = metro();
  const h = M.trains[2], floor = floorAt(W, X(630), h.y);
  assert(h.express && h.cars === 1 && floor, 'vía 3');
  const top = h.height - OB.TREN.inset;   // los pies deben ir más arriba que esto sobre el piso
  const [t1, t2] = jumpWindow(top + 1);
  const expo = (h.length + 2 * (11.5 - OB.TREN.inset)) / h.speed;   // cuánto tiempo pasa el tren bajo Sofía
  assert(t2 - t1 > expo + 4 * DT, `el exprés de un vagón no se puede saltar: ventana ${(t2 - t1).toFixed(3)} s, paso ${expo.toFixed(3)} s`);
  place(G, X(630), h.y, floor);
  forcePass(h);
  const lead = (t1 + t2) / 2 - expo / 2;   // saltar cuando falte esto para que la trompa llegue a Sofía
  let jumped = false, sfxNear = false, hurts = 0;
  const gems0 = G.run.gems;
  for (let i = 0; i < 60 * 4; i++) {
    let inp = {};
    if (!jumped && h.state === 'pass') {
      const toHead = (P.x - 11.5 + OB.TREN.inset - h.x) * h.dir / h.speed;
      if (toHead <= lead) { inp = { jumpPressed: true, jumpHeld: true }; jumped = true; }
    } else if (jumped) inp = { jumpHeld: true };
    G.step(DT, inp);
    for (const e of G.drainEvents()) {
      if (e.type === 'sfx' && e.name === 'trenNear') sfxNear = true;
      if (e.type === 'hurt' && e.kind === 'tren') hurts++;
    }
    if (h.state === 'green') break;
  }
  assert(jumped, 'nunca saltó');
  assert(!hurts, 'el exprés la alcanzó');
  assert(sfxNear, 'no hubo «¡por un pelo!»');
  assert(G.run.gems > gems0, 'el salto sobre el exprés no recogió cristales');
});

/* ---------- Surf ---------- */
test('vía 2: Sofía cae sobre el techo, surfea (+cristales), la boca la frena y baja por el hueco a la vía 3', () => {
  const { G, W, M, P, X, Y } = metro();
  const h = M.trains[1], roof = h.roof, shaft = M.shafts.find((s) => s.track === 1);
  forcePass(h);
  // Espera a que el tren cubra x 600 (map) y la deja caer encima desde 24 u.
  let placed = false, surfed = false, hurts = 0, onRoof = 0, pinned = false, maxX = -Infinity;
  const gemLine = W.pickups.filter((p) => p.type === 'gem' && Math.abs(p.y - Y(870)) < 1);
  assert(gemLine.length === 3, 'línea de cristales del surf: ' + gemLine.length);
  let landed = null;
  for (let i = 0; i < 60 * 8; i++) {
    if (!placed && h.state === 'pass') {
      const s = OB.trainSpan(h);
      if (s && s.x1 < X(560) && s.x2 > X(640)) { place(G, X(600), roof.y - 24, null); placed = true; }
    }
    G.step(DT, {});
    for (const e of G.drainEvents()) {
      if (e.type === 'sfx' && e.name === 'trenSurf') surfed = true;
      if (e.type === 'hurt') hurts++;
    }
    if (!placed) { P.invuln = 9; continue; }
    if (P.ground === roof) { onRoof++; maxX = Math.max(maxX, P.x); }
    const mouth = M.portals.find((s) => s.track === 1 && s.side > 0);
    if (P.ground === roof && P.x + P.w / 2 >= mouth.x1 - 2) pinned = true;
    if (P.ground && P.ground !== roof && P.ground.y > h.y + 10) { landed = P.ground; break; }
  }
  assert(placed && surfed, 'no surfeó (colocada ' + placed + ')');
  assert(onRoof > 30, 'apenas estuvo en el techo: ' + onRoof + ' pasos');
  assert(pinned, 'la boca del túnel no la frenó');
  assert(!hurts, 'algo la lastimó mientras surfeaba');
  assert(landed && landed.metro === 'track' && landed.track === 2, 'no bajó a la vía 3: ' + (landed && landed.id));
  assert(P.x > shaft.x1 && P.x < shaft.x2 + 40, 'no bajó por el hueco: x ' + P.x.toFixed(1));
  assert(gemLine.filter((g) => g.got).length >= 2, 'el surf no recogió la línea de cristales');
});

/* ---------- Arrollados ---------- */
test('el tren arrolla a un enemigo que anda por la vía (a la vista)', () => {
  const { G, W, M, P } = metro();
  const f = W.foes.find((q) => !q.dead && !q.isBoss && q.plat && q.plat.metro === 'track' && !M.trains[q.plat.track].manual && q.kind === 'rat');
  assert(f, 'no hay ratas en las vías');
  const h = M.trains[f.plat.track], pit = M.pits.filter((p) => p.track === f.plat.track).sort((a, b) => Math.abs((a.x1 + a.x2) / 2 - f.x) - Math.abs((b.x1 + b.x2) / 2 - f.x))[0];
  const floor = W.solids.find((s) => s.metro === 'pitFloor' && s.x1 <= pit.x1 && s.x2 >= pit.x2 && Math.abs(s.y1 - pit.floorY) < 0.5);
  place(G, (pit.x1 + pit.x2) / 2, pit.floorY, floor);
  forcePass(h);
  let killed = false, msg = false;
  run(G, 60 * 5, () => ({}), (e) => {
    if (e.type === 'foeKilled' && e.foe === f && e.how === 'tren') killed = true;
    if (e.type === 'message' && e.key === 'trenKill') msg = true;
  });
  assert(f.dead && killed, 'la rata sigue viva');
  assert(msg, 'no avisó «¡ARROLLADO POR EL TREN!»');
  void P;
});

test('cochera: palanca (patada) → aviso → el tren le quita 2 ♥ al jefe → enfriamiento → lista otra vez', () => {
  const { G, W, M, P, X, Y } = metro();
  const h = M.trains[4], lever = h.lever, arena = floorAt(W, lever.x, lever.y), ledge = floorAt(W, X(945), Y(1692));
  const boss = W.foes.find((f) => f.isBoss && f.scene === M.scene);
  clearFoes(W, true);
  boss.frozen = true;
  place(G, lever.x - 30, arena.y, arena);
  run(G, 2, () => { P.invuln = 9; });
  assert(h.state === 'ready', 'la palanca no quedó lista: ' + h.state);
  // Patear lejos de la palanca no hace nada.
  place(G, lever.x - 160, arena.y, arena);
  run(G, 20, (i) => ({ kickPressed: i === 0 }), null);
  assert(h.state === 'ready', 'una patada lejos llamó al tren');
  place(G, lever.x - 30, arena.y, arena);
  P.face = 1;
  let called = false;
  run(G, 20, (i) => { P.invuln = 9; return { kickPressed: i === 0 }; }, (e) => { if (e.type === 'message' && e.key === 'trenCall') called = true; });
  assert(called && (h.state === 'warn' || h.state === 'pass'), 'la patada no llamó al tren: ' + h.state);
  // Sofía sube al andén; el jefe se queda en la vía.
  place(G, X(945), ledge.y, ledge);
  boss.x = X(600) - 40; boss.frozen = true;
  const hp0 = boss.hp;
  let arrollada = false, hurts = 0;
  run(G, 60 * 6, () => { boss.x = X(600) - 40; return {}; }, (e) => {
    if (e.type === 'message' && e.key === 'trenBoss') arrollada = true;
    if (e.type === 'hurt' && e.kind === 'tren') hurts++;
  });
  assert(boss.hp === hp0 - 2 && arrollada, `el tren no le quitó 2 ♥ al jefe (${hp0} → ${boss.hp})`);
  assert(!hurts, 'el tren lastimó a Sofía en el andén');
  // V70 momento: al entrar en fase II (6→4 ♥) la Rata llama UNA vez al tren de maniobras con el aviso
  // de palanca existente; después de ese segundo paso la vía enfría y vuelve a estar lista, sin tercer tren.
  let secondWarn = h.state === 'warn' || h.state === 'pass';
  for (let i = 0; i < 60 * 14 && h.state !== 'ready'; i++) {
    run(G, 1, () => { P.invuln = 9; boss.x = X(600) - 40; });
    if (h.state === 'warn' || h.state === 'pass') secondWarn = true;
  }
  assert(secondWarn, 'la fase II de la Rata no llamó al tren de maniobras');
  assert(h.state === 'ready', 'no volvió a estar lista: ' + h.state);
  run(G, 60 * 3, () => { P.invuln = 9; });
  assert(h.state === 'ready', 'llamó un tercer tren sin palanca: ' + h.state);
});

/* ---------- Puertas ---------- */
test('las puertas del vagón abren y cierran en ciclo y nunca se cierran encima de Sofía', () => {
  const { G, W, M, P, X, Y } = metro();
  const d = M.doors[0], [L] = d.solids, siding = floorAt(W, X(1100), Y(660));
  place(G, X(1100), siding.y, siding);
  const log = [];
  let prev = d.open, since = 0;
  for (let i = 0; i < 60 * 12; i++) {
    G.step(DT, {}); G.drainEvents();
    since += DT;
    if (d.open !== prev) { log.push([prev ? 'abierta' : 'cerrada', since]); prev = d.open; since = 0; }
    assert(d.solids.every((s) => s.open === d.open), 'las hojas no siguen a la puerta');
  }
  // La primera apertura empezó a la mitad (fase); las siguientes duran lo que dice TREN.
  for (const [st, dur] of log.slice(1)) near(dur, st === 'abierta' ? OB.TREN.doorOpen : OB.TREN.doorShut, 2.5 * DT, 'puerta ' + st);
  assert(log.length >= 4, 'pocas vueltas de la puerta: ' + log.length);
  // Sofía parada en la puerta abierta: no se cierra hasta que se quita.
  while (!d.open) { G.step(DT, {}); G.drainEvents(); }
  const floor = floorAt(W, (L.x1 + L.x2) / 2, d.y);
  for (let i = 0; i < 60 * 6; i++) {
    place(G, (L.x1 + L.x2) / 2, floor.y, floor);
    G.step(DT, {}); G.drainEvents();
    assert(d.open && !L.open === false, 'la puerta se cerró encima de Sofía');
  }
  place(G, X(1100), siding.y, siding);
  let closed = false;
  for (let i = 0; i < 30 && !closed; i++) { G.step(DT, {}); G.drainEvents(); closed = !d.open; }
  assert(closed, 'al quitarse Sofía la puerta no se cerró');
});

/* ---------- Bono de las señales (HM) ---------- */
test('las señales L3 suman +3 s al contrarreloj solo la primera vez (sin cristales infinitos)', () => {
  const { G, W } = metro();
  const HM = G.run.huentitanMetro, sig = HM && HM.metro.signals[0];
  assert(sig, 'no hay señales L3');
  const c = G.run.contract;
  assert(c && c.main.type === 'contrarreloj', 'contrato: ' + (c && c.main.type));
  const plat = W.platforms.filter((p) => Math.abs(p.y - sig.y) < 0.5 && sig.x >= p.x1 && sig.x <= p.x2)[0];
  const kick = () => {
    place(G, sig.x - 10, sig.y, plat);
    G.P.y = sig.y - 20;   // la señal se activa con el cuerpo a menos de 44 u (como en el juego)
    run(G, 8, (i) => { G.P.invuln = 9; return { kickPressed: i === 0 }; }, null);
  };
  run(G, 60 * 5, () => { G.P.invuln = 9; });
  const t0 = c.t, gems0 = G.run.gems;
  kick();
  assert(sig.flipped, 'la señal no se activó');
  assert(c.t < t0, `no sumó tiempo (${t0} → ${c.t})`);
  near(t0 + 8 * DT - c.t, 3, 0.05, 'segundos sumados');
  const gems1 = G.run.gems;
  assert(gems1 >= gems0 + 2, 'no dio cristales la primera vez');
  sig.cd = 0;
  const t1 = c.t;
  kick();
  assert(c.t > t1, 'volvió a sumar tiempo');
  assert(G.run.gems === gems1, 'volvió a dar cristales');
});

/* ---------- Bot: cruza el nivel leyendo solo los relojes de las vías ---------- */
const trainBoxAt = (h, x) => {
  const a = h.dir > 0 ? x - h.length : x, b = a + h.length, x1 = Math.max(a, h.x1), x2 = Math.min(b, h.x2);
  return x2 > x1 ? { x1: x1 + OB.TREN.inset, x2: x2 - OB.TREN.inset } : null;
};
/** Cajas futuras del tren (una por paso), suponiendo que la vía sigue despierta: lo que «lee» una persona en el semáforo. */
function futureBoxes(h, T) {
  const s = { state: h.state, t: h.t, dur: h.dur, gi: h.gi, x: h.x }, out = [];
  for (let i = 0, n = Math.ceil(T / DT); i < n; i++) {
    if (h.manual) { if (s.state === 'pass') s.x += h.dir * h.speed * DT; out.push(s.state === 'pass' ? trainBoxAt(h, s.x) : null); continue; }
    if (s.state === 'idle') { s.t = 0; if (h.first === 'warn') s.state = 'warn'; else { s.state = 'green'; s.dur = h.green[s.gi++ % h.green.length]; } }
    else {
      s.t += DT;
      if (s.state === 'green') { if (s.t >= s.dur) { s.state = 'warn'; s.t = 0; } }
      else if (s.state === 'warn') { if (s.t >= h.warnT) { s.state = 'pass'; s.t = 0; s.x = h.dir > 0 ? h.x1 : h.x2; } }
      else if (s.state === 'pass') { s.x += h.dir * h.speed * DT; if (s.t >= h.passT) { s.t = 0; s.x = null; s.state = 'green'; s.dur = h.green[s.gi++ % h.green.length]; } }
    }
    out.push(s.state === 'pass' ? trainBoxAt(h, s.x) : null);
  }
  return out;
}
/** ¿Ir de xa a xb (a v u/s, saliendo dentro de t0 s) y seguir expuesta `tail` s al llegar sin que el tren la toque? */
function clearPath(h, xa, xb, v, tail, t0 = 0, margin = 28) {
  const run = Math.abs(xb - xa) / v, T = t0 + run + tail, boxes = futureBoxes(h, T + DT);
  for (let i = 0; i < boxes.length; i++) {
    const t = i * DT, b = boxes[i];
    if (!b || t > T) continue;
    const x = run < 1e-6 ? xb : xa + (xb - xa) * Math.min(1, Math.max(0, t - t0) / run);
    if (x + 11.5 + margin > b.x1 && x - 11.5 - margin < b.x2) return false;
  }
  return true;
}
/** Juega la misión: en cada vía va de foso en foso (o al hueco) solo si el reloj le da tiempo; brinca huecos, paredes y
    púas, patea lo que se le acerca y al final baja a la calle y sube al camión. `clean`: sin enemigos ni obstáculos al azar. */
function botRun(difficulty, seed, o = {}) {
  const { G, W, M, sc, S, P, X, Y } = metro({ difficulty, seed });
  if (o.clean) {
    clearFoes(W);
    W.hazards = W.hazards.filter((h) => h.type === 'tren' || !h.plat || h.plat.metro);   // quedan los puestos a mano
  }
  const T = M.trains, V = 320, fallT = 0.55;
  const feet = () => P.y + P.h / 2, gy = (g) => (g.y != null ? g.y : g.y1), pc = (p) => (p.x1 + p.x2) / 2;
  const trenHits = [], hurts = [];
  let hold = 0, airDir = 0, airGoal = null;
  function holeBeyond(g, dir) {
    const edge = dir > 0 ? g.x2 : g.x1;
    const next = W.platforms.filter((p) => !p.gone && Math.abs(p.y - g.y) < 0.5 && p !== g && (dir > 0 ? p.x1 >= edge - 1 : p.x2 <= edge + 1))
      .sort((a, b) => (dir > 0 ? a.x1 - b.x1 : b.x2 - a.x2))[0];
    if (!next) return { a: dir > 0 ? edge : -Infinity, b: dir > 0 ? Infinity : edge };
    return dir > 0 ? { a: edge, b: next.x1 } : { a: next.x2, b: edge };
  }
  const hop = (inp, frames) => { if (hold <= 0 && P.ground) { inp.jumpPressed = true; inp.jumpHeld = true; hold = frames; } };
  function walkTo(inp, x, tol = 6) {
    const dx = x - P.x;
    if (hold > 0) { inp.jumpHeld = true; hold--; }
    if (Math.abs(dx) < tol) { airDir = 0; return true; }
    const dir = Math.sign(dx);
    inp[dir > 0 ? 'right' : 'left'] = true;
    airDir = dir; airGoal = x;
    const g = P.ground;
    if (!g) return false;
    if (g.y != null && g.y1 === undefined) {
      const edge = dir > 0 ? g.x2 : g.x1, toEdge = (edge - P.x) * dir;
      if (toEdge < 30 && toEdge > -4) {
        const hole = holeBeyond(g, dir), w = hole.b - hole.a;
        if (!(x > hole.a - 4 && x < hole.b + 4) && Number.isFinite(w)) hop(inp, w > 70 ? 14 : 8);   // saltito justo
      }
    }
    for (const s of W.solids) {
      if (s.broken || s.open || s.kind === 'wall' || s.kind === 'street') continue;
      if (s.y2 < feet() - 2 || s.y1 > feet() - 4 || s.y1 < feet() - 120) continue;
      const d = dir > 0 ? s.x1 - (P.x + 16) : (P.x - 16) - s.x2;
      if (d > -2 && d < 30) hop(inp, 40);
    }
    for (const h of W.hazards) {
      if ((h.type !== 'spikes' && h.type !== 'spark') || h.plat !== g) continue;
      const d = dir > 0 ? h.x1 - P.x : P.x - h.x2;
      if (d > 0 && d < 44) hop(inp, 16);
    }
    return false;
  }
  function fight(inp, range) {
    let best = null, bd = Infinity;
    for (const f of W.foes) {
      if (f.dead || f.region !== 'main') continue;
      const b = NS.Enemies.hitBox(f), cy = (b.y1 + b.y2) / 2, dx = f.x - P.x;
      if (Math.abs(dx) < range && cy > P.y - 60 && cy < P.y + 34 && Math.abs(dx) < bd) { bd = Math.abs(dx); best = f; }
    }
    if (!best) return false;
    const dir = Math.sign(best.x - P.x) || P.face;
    if (dir !== P.face) { delete inp.left; delete inp.right; inp[dir > 0 ? 'right' : 'left'] = true; return true; }
    if (bd < 72 && P.kickCD <= 0) inp.kickPressed = true;
    return bd < 72;
  }
  const route = [
    { k: 0, goal: () => pc(M.shafts[0]) + 20, dir: 1, below: null },
    { k: 1, goal: () => pc(M.shafts[1]) + 20, dir: 1, below: { k: 2, land: X(1120), refuge: () => pc(M.pits.find((p) => p.track === 2 && p.x1 > X(600))) } },
    { k: 2, goal: () => pc(M.shafts[2]) - 10, dir: -1, below: { k: 3, land: X(84), refuge: () => pc(M.pits.find((p) => p.track === 3 && p.x2 < X(600))) } },
    { k: 3, goal: () => pc(M.shafts[3]), dir: 1, below: null }
  ];
  function onTrack(inp, r) {
    const h = T[r.k], pits = M.pits.filter((p) => p.track === r.k), goal = r.goal();
    const inPit = pits.find((p) => P.x > p.x1 && P.x < p.x2 && feet() > p.y + 30);
    const ahead = pits.filter((p) => (pc(p) - P.x) * r.dir > 30 && (goal - pc(p)) * r.dir > 0).sort((a, b) => (pc(b) - pc(a)) * r.dir);
    const t0 = inPit ? 0.35 : 0;
    for (const gx of [goal, ...ahead.map(pc)]) {
      const toShaft = gx === goal;
      let ok = clearPath(h, P.x, gx, V, toShaft ? 0.3 : 0.45, t0);
      if (ok && toShaft && r.below) ok = clearPath(T[r.below.k], r.below.land, r.below.refuge(), V, 0.45, t0 + Math.abs(gx - P.x) / V + fallT);
      if (ok) { if (inPit && P.ground && Math.abs(P.vx) < 5) hop(inp, 30); walkTo(inp, gx, 4); return; }
    }
    if (inPit) { fight(inp, 90); return; }
    const nearest = pits.slice().sort((a, b) => Math.abs(pc(a) - P.x) - Math.abs(pc(b) - P.x))[0];
    walkTo(inp, pc(nearest), 4);
  }
  function decide(inp) {
    const f = feet(), g = P.ground;
    if (!g) {
      if (hold > 0) { inp.jumpHeld = true; hold--; }
      if (airDir && airGoal !== null && (airGoal - P.x) * airDir > 4) inp[airDir > 0 ? 'right' : 'left'] = true;
      return;
    }
    const gY = gy(g);
    for (const r of route) {
      const h = T[r.k];
      if ((g.metro === 'track' && g.track === r.k) || (g.metro === 'pitFloor' && Math.abs(gY - (h.y + 80 * S)) < 2)) return onTrack(inp, r);
    }
    if (Math.abs(gY - Y(150)) < 2) {
      if (P.x < X(535)) return void walkTo(inp, X(540));
      if (clearPath(T[0], X(600), route[0].goal(), V, 0.3, 0.5)) return void walkTo(inp, X(1100));
      return void fight(inp, 90);
    }
    if (f < Y(800) && f > Y(500)) { if (!fight(inp, 80)) walkTo(inp, X(60)); return; }
    if (Math.abs(gY - Y(820)) < 2) {
      if (P.x < X(770)) { if (!fight(inp, 80)) walkTo(inp, X(780)); return; }
      const r = route[1];
      if (clearPath(T[1], X(860), r.goal(), V, 0.3, 0.45) && clearPath(T[2], r.below.land, r.below.refuge(), V, 0.45, 0.45 + (r.goal() - X(860)) / V + fallT)) return void walkTo(inp, X(1100));
      return void fight(inp, 90);
    }
    if (f > Y(1600) && f < W.bounds.worldEnd + 1) {
      const onArena = Math.abs(gY - Y(1814)) < 2 && g.x2 <= X(1041);
      if (!fight(inp, 70)) walkTo(inp, onArena ? X(1100) : g.x2 > X(1200) ? g.x1 - 40 : g.x2 + 40, 4);
      return;
    }
    if (g === W.street || f > W.bounds.worldEnd) { if (!fight(inp, 70)) walkTo(inp, (W.goal.x1 + W.goal.x2) / 2, 10); return; }
    walkTo(inp, X(600));
  }
  for (let i = 0; i < 60 * 150 && G.state === 'playing'; i++) {
    const inp = {};
    decide(inp);
    G.step(DT, inp);
    for (const e of G.drainEvents()) if (e.type === 'hurt') { hurts.push(e.kind); if (e.kind === 'tren') trenHits.push(G.run.t.toFixed(2)); }
    for (const k of ['x', 'y', 'vx', 'vy']) assert(Number.isFinite(P[k]), `${k} no es finito (bot, paso ${i})`);
  }
  return { state: G.state, t: G.run.t, limit: G.run.contracts[M.scene] ? G.run.contracts[M.scene].main.t : null, trenHits, hurts };
}
for (const difficulty of DIFFS) {
  test(`(${difficulty}) un bot que solo lee los semáforos cruza la estación y sube al camión con tiempo de sobra (y el tren nunca lo toca)`, () => {
    const times = [];
    for (const seed of [3, 7, 42]) {
      const r = botRun(difficulty, seed, { clean: true });
      assert(r.state === 'victory' || r.state === 'won', `semilla ${seed}: ${r.state} a los ${r.t.toFixed(1)} s (golpes ${r.hurts.join(',') || '—'})`);
      assert(!r.trenHits.length, `semilla ${seed}: el tren lo alcanzó (${r.trenHits.join(', ')} s)`);
      // El contrarreloj deja a una persona casi el doble de lo que tarda quien lee los relojes a la perfección.
      assert(r.limit && r.t <= 0.62 * r.limit, `semilla ${seed}: ${r.t.toFixed(1)} s de ${r.limit} s: el contrarreloj queda justo`);
      times.push(r.t.toFixed(1));
    }
    console.log(`     (${difficulty}: ${times.join(' / ')} s)`);
  });
}
test('(normal) con enemigos y obstáculos al azar, el bot también llega al camión sin que el tren lo toque', () => {
  const r = botRun('normal', 7);
  assert(r.state === 'victory' || r.state === 'won', `${r.state} a los ${r.t.toFixed(1)} s (golpes ${r.hurts.join(',') || '—'})`);
  assert(!r.trenHits.length, 'el tren lo alcanzó: ' + r.trenHits.join(', '));
});

let fail = 0;
for (const t of tests) {
  try { t.fn(); console.log('✓', t.name); }
  catch (e) { fail++; console.log('✗', t.name, '\n   ', e.message); }
}
console.log(`\n${tests.length - fail}/${tests.length} pruebas superadas`);
process.exit(fail ? 1 : 0);
