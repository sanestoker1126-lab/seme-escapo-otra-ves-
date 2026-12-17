import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadCore() {
  const html = fs.readFileSync(path.join(ROOT, 'Se_Me_Fue_El_Camion.html'), 'utf8');
  const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map((m) => m[1]);
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of files) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  return ctx.CAMION;
}

const NS = loadCore();
const DT = NS.CONFIG.sim.fixedDt;
const missionIndex = (id) => NS.LEVELS.MISSIONS.findIndex((m) => m.id === id);

test('Nivel 1 (Escuela): primer columpio y bajada suave sin vidrio', () => {
  const G = NS.Game.createGame({});
  G.newRun({ mission: missionIndex('escuela'), seed: 7 });
  const W = G.world;
  const P = G.P;

  const rope = W.ropes[0];
  assert.ok(rope, 'Debe existir el primer columpio');
  assert.equal(rope.look, 'columpio');

  const dropPlat = W.platforms.find((p) => p.drop && p.descentCue);
  assert.ok(dropPlat, 'Debe existir la cornisa de bajada marcada después de la barda');

  // Coloca a Sofía sobre la repisa derecha del columpio y presiona abajo para bajar al patio
  P.x = (dropPlat.x1 + dropPlat.x2) / 2;
  P.y = dropPlat.y - P.h / 2;
  P.vx = 0;
  P.vy = 0;
  P.ground = dropPlat;

  let touchedFloor = false;
  for (let i = 0; i < 120; i++) {
    G.step(DT, { downPressed: i === 2, downHeld: i >= 2 && i < 14 });
    G.drainEvents();
    assert.equal(P.dead, false, 'Sofía no debe morir al bajar del primer columpio');
    if (P.ground && P.ground !== dropPlat && P.ground.y > dropPlat.y + 40) {
      touchedFloor = true;
      break;
    }
  }
  assert.ok(touchedFloor, 'Sofía debe descender limpiamente al patio inferior sin tocar vidrios');

  // Engancharse y soltarse del primer columpio hacia la derecha conserva impulso
  const r2 = NS.Physics.createPlayer(rope.ax + 10, rope.ay + rope.len * 0.85);
  r2.vy = 10;
  for (let i = 0; i < 20; i++) {
    NS.Physics.stepPlayer(r2, W, { right: true }, DT, []);
    if (r2.rope) break;
  }
  assert.ok(r2.rope, 'Sofía debe poder sujetarse al primer columpio');
  for (let i = 0; i < 35; i++) {
    NS.Physics.stepPlayer(r2, W, { right: true, jumpPressed: i === 25 }, DT, []);
    if (!r2.rope) break;
  }
  assert.equal(r2.rope, null, 'Sofía debe soltar el columpio al saltar');
  assert.ok(r2.vx > 180, 'Al soltarse hacia adelante debe conservar impulso suficiente: vx=' + r2.vx);
});

test('La Calzada: cámara lenta al derribar enemigo y succión de rebufo', () => {
  const S = NS.Chase.createChase({ save: { missions: { calzada: 9 } } });
  S.newRun({ seed: 7 });
  const P = S.P;
  S.foes.length = 0;

  // 1) Succión de rebufo detrás de un enemigo en el mismo carril
  S.foes.push({ id: 901, kind: 'moto', x: P.x + 190, lane: 1, ly: 1, targetLane: 1, v: P.v, hp: 1, maxHp: 1, state: 'approach', cd: 9, t: 0 });
  const nitroBefore = P.nitro;
  S.step(DT, { right: true });
  assert.equal(P.drafting, true, 'Debe activarse el rebufo detrás de un vehículo en el mismo carril');
  assert.ok(P.nitro > nitroBefore, 'El rebufo debe recargar nitro gradualmente');

  // 2) Derribo por patada lateral -> slowmo + shock particle + evento takedown
  const enemy = { id: 902, kind: 'moto', x: P.x + 10, lane: 2, ly: 2, targetLane: 2, v: P.v, hp: 1, maxHp: 1, state: 'approach', cd: 9, t: 0 };
  S.foes.push(enemy);
  S.step(DT, { kickPressed: true });
  const evs = S.drainEvents();
  assert.ok(enemy.dead, 'La patada lateral debe derribar a la moto de 1 HP');
  assert.ok(S.slowT > 0.3, 'El derribo debe activar cámara lenta: slowT=' + S.slowT);
  assert.ok(S.fx.some((f) => f.kind === 'shock'), 'El derribo debe generar una onda de choque');
  assert.ok(evs.some((e) => e.type === 'takedown'), 'Debe emitir el evento takedown');

  // La cámara lenta reduce el timeScale por debajo de 1
  S.step(0.05, {});
  assert.ok(S.timeScale < 0.9, 'timeScale debe desacelerar durante la cámara lenta: ' + S.timeScale);
});

test('El Espacio: pozos de gravedad cero, parries con onda de plasma y drones de defensa', () => {
  const G = NS.Game.createGame({ save: { missions: { espacial: 9 } } });
  G.newRun({ mission: missionIndex('espacial'), seed: 7 });
  const E = G.run.espacialOrbital;
  assert.ok(E && E.gravWells.length >= 3, 'El nivel espacial debe incluir campos de gravedad cero');

  // 1) Pozo de gravedad cero: recarga combustible, dash aéreo y sustenta hacia arriba
  const gw = E.gravWells[0];
  E.fuel = 20;
  G.P.x = gw.x;
  G.P.y = gw.y;
  G.P.vy = 180;
  G.P.ground = null;
  G.P.airDashes = 0;
  G.step(DT, {});
  G.drainEvents();
  assert.ok(E.fuel > 20, 'El pozo de gravedad cero debe recargar el combustible del jetpack');
  assert.ok(G.P.airDashes >= 1, 'El pozo de gravedad cero debe restaurar dash aéreo');

  // 2) Desvío de meteorito -> onda de plasma que daña enemigos cercanos y otorga escudo
  const foeNear = G.world.foes.find((f) => f && !f.dead && !f.isBoss && !f.boss && f.region === 'main' && !f.plat);
  const foeTarget = foeNear || G.world.foes.find((f) => f && !f.dead && !f.isBoss && !f.boss && f.region === 'main');
  assert.ok(foeTarget, 'Debe existir al menos un enemigo espacial normal');
  foeTarget.hp = 2;
  G.P.x = foeTarget.x - 100;
  G.P.y = foeTarget.y;
  G.P.vx = 0; G.P.vy = 0; G.P.ground = null;
  G.P.shield = 0;
  G.P.kickT = 0.2;
  E.meteors.push({ id: 'm-test', x: G.P.x + 10, y: G.P.y, vx: -120, vy: 80, r: 22, warnT: 0, life: 4, parried: false, hitPlayer: false });
  G.step(DT, {});
  const evs = G.drainEvents();
  assert.ok(E.meteorsParried >= 1, 'Debe registrar el meteorito desviado');
  assert.ok(E.shockwaves.length >= 1, 'El desvío debe crear una onda de plasma');
  assert.ok(G.P.shield >= 1, 'El desvío debe otorgar escudo orbital');
  assert.ok(foeTarget.dead || foeTarget.hp === 0, 'La onda de plasma debe dañar enemigos dentro del radio de 250 u');
  assert.ok(evs.some((e) => e.type === 'sfx' && e.name === 'meteorParry'), 'Debe emitir sonido meteorParry');

  // 3) Drones orbitales en racha >= 2 disparan rayos a enemigos cercanos
  const foeZap = G.world.foes.find((f) => f && !f.dead && !f.isBoss && !f.boss && f.region === 'main');
  if (foeZap) {
    foeZap.hp = 2;
    G.P.x = foeZap.x - 120;
    G.P.y = foeZap.y;
    G.P.vx = 0; G.P.vy = 0; G.P.ground = null;
    E.streak = 3;
    E.streakT = 5;
    E.droneFireCD = 0;
    G.step(DT, {});
    G.drainEvents();
    assert.ok(E.droneCount >= 1, 'En racha >= 2 deben activarse drones orbitales');
    assert.ok(E.zapLines.length >= 1, 'El dron orbital debe disparar un rayo al enemigo cercano');
  }
});

test('Submarino, Parafalls y Guadalajara mantienen sus nuevas mecánicas y contratos', () => {
  // Submarino: pulso sonar al atacar atrae gemas y emite subSonar
  const Gsub = NS.Game.createGame({ save: { missions: { submarino: 9 } } });
  Gsub.newRun({ mission: missionIndex('submarino'), seed: 7 });
  const M = Gsub.run.submarinoAbisal;
  const gem = Gsub.world.pickups.find((pk) => !pk.got && pk.type === 'gem' && pk.region === 'main');
  assert.ok(gem);
  gem.x = Gsub.P.x + 100;
  gem.y = Gsub.P.y;
  Gsub.P.kickT = 0.2;
  Gsub.step(DT, {});
  const subEvs = Gsub.drainEvents();
  assert.ok(M.sonarWaves.length >= 1, 'El sonar submarino debe crear una onda');
  assert.ok(gem.x < Gsub.P.x + 100, 'El pulso sonar debe atraer cristales cercanos');
  assert.ok(subEvs.some((e) => e.type === 'subSonar'), 'Debe emitir subSonar');

  // Parafalls: cadena aérea en aros celestes
  const Gpf = NS.Game.createGame({ save: { missions: { parafalls: 9 } } });
  Gpf.newRun({ mission: missionIndex('parafalls'), seed: 7 });
  const PF = Gpf.run.parafallsRoblox;
  assert.ok(PF && PF.rings.length >= 2);
  Gpf.P.ground = null;
  Gpf.P.x = PF.rings[0].x;
  Gpf.P.y = PF.rings[0].y;
  Gpf.step(DT, {});
  Gpf.P.ground = null;
  Gpf.P.x = PF.rings[1].x;
  Gpf.P.y = PF.rings[1].y;
  Gpf.step(DT, {});
  assert.ok(PF.airChain >= 2, 'Pasar aros en el aire debe acumular cadena aérea: ' + PF.airChain);

  // Guadalajara: resumen y aturdimiento de racha 5
  const Ggdl = NS.Game.createGame({ save: { missions: { guadalajara: 9 } } });
  Ggdl.newRun({ mission: missionIndex('guadalajara'), seed: 7 });
  const T = Ggdl.run.guadalajaraTapatio;
  const gFoe = Ggdl.world.foes.find((f) => f && !f.dead && f.region === 'main');
  T.streak = 4;
  T.streakT = 5;
  const stall = T.stalls[0];
  Ggdl.P.x = stall.x;
  Ggdl.P.y = stall.y - 24;
  if (gFoe) { gFoe.x = Ggdl.P.x + 60; gFoe.y = Ggdl.P.y; }
  Ggdl.step(DT, {});
  assert.equal(T.streak, 5);
  if (gFoe) assert.ok((gFoe.stunT || 0) > 1.0, 'Racha 5 en Guadalajara debe aturdir enemigos cercanos');
  const sum = NS.GuadalajaraTapatio.summary(T);
  assert.equal(typeof sum.pct, 'number');
  assert.ok(['C', 'B', 'A', 'S'].includes(sum.rank));
});

test('NextGenFX: estela de siluetas al saltar y reinicio de reloj entre niveles', () => {
  const mkCanvas = () => ({
    width: 0,
    height: 0,
    getContext() {
      return {
        clearRect() {},
        drawImage() {},
        fillRect() {},
        createRadialGradient() { return { addColorStop() {} }; },
        set globalCompositeOperation(_) {},
        set fillStyle(_) {}
      };
    }
  });
  const ctx = {
    console,
    Math,
    Date,
    Map,
    Set,
    WeakMap,
    WeakSet,
    document: { createElement: () => mkCanvas() },
    matchMedia: () => ({ matches: false }),
    CAMION: { CONFIG: NS.CONFIG }
  };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/app/fx_nextgen.js'), 'utf8'), ctx, { filename: 'js/app/fx_nextgen.js' });
  const FX = ctx.CAMION.NextGenFX;
  assert.ok(FX && typeof FX.recordGhost === 'function');

  // Simular una partida avanzada (t = 42s) y luego reiniciar a otro mundo (t = 0.05s)
  const wOld = { t: 42 };
  const fakeImg = { width: 128, height: 128 };
  const G = {
    world: wOld,
    P: { x: 100, y: 200, vx: 200, vy: -350, face: 1, state: 'jump', ground: null, water: null, rope: null, zip: null, dead: false, dashT: 0 }
  };
  FX.recordGhost(G, { im: fakeImg, sx: 0, sy: 0, sw: 64, sh: 64, ax: 32, ay: 64, x: 100, y: 200, rot: 0, sxScale: 1, syScale: 1 });

  const wNew = { t: 0.05 };
  G.world = wNew;
  let drawCalls = 0;
  const mockCtx = {
    save() {},
    restore() {},
    beginPath() {},
    arc() {},
    fill() {},
    translate() {},
    rotate() {},
    scale() {},
    drawImage() { drawCalls++; },
    set globalCompositeOperation(_) {},
    set globalAlpha(_) {},
    set fillStyle(_) {}
  };
  for (let i = 0; i < 4; i++) {
    wNew.t = 0.05 + i * 0.04;
    G.P.x = 120 + i * 16;
    G.P.y = 220 - i * 18;
    G.P.vy = -320 + i * 70;
    FX.recordGhost(G, { im: fakeImg, sx: 0, sy: 0, sw: 64, sh: 64, ax: 32, ay: 64, x: G.P.x, y: G.P.y, rot: 0, sxScale: 0.5, syScale: 0.5 });
  }
  FX.drawGhosts(mockCtx, G, 1);
  assert.ok(drawCalls >= 3, 'Debe dibujar siluetas/estelas de sprite durante el salto tras reiniciar de nivel: drawCalls=' + drawCalls);
});
