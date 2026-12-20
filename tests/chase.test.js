/* ¡Se me fue el camión! — pruebas de La Calzada (V66): escala en metros, cadena de riesgo estilo Burnout,
   rozones de verdad, derribos con estilo, tráfico vivo determinista y choque justo.
   Uso:  node tests/chase.test.js
   Carga js/core/chase.js suelto con vm (es lógica pura sin DOM) y monta escenarios con S.spawn / S.damageFoe. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');

function loadChase() {
  const ctx = { console, Math, Date, JSON };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/core/chase.js'), 'utf8'), ctx, { filename: 'js/core/chase.js' });
  return ctx.CAMION.Chase;
}
const Chase = loadChase();
const { SCALE, KIND, TUNE } = Chase;
const DT = 1 / 60;

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(c, msg) { if (!c) throw new Error(msg); }
function near(a, b, eps, msg) { if (!(Math.abs(a - b) <= eps)) throw new Error(`${msg}: esperado ${b} ±${eps}, recibido ${a}`); }

/** Partida limpia y despejada: sin tráfico, fijos ni disparadores, para montar el escenario a mano. */
function cleanRun() {
  const S = Chase.createChase({ seed: 6 });
  S.newRun({});
  S.foes = []; S.projectiles = [];
  S.course.statics = []; S.course.triggers = []; S.course.gaps = [];
  S.P.invT = 0; S.P.nitro = 50;
  S.drainEvents();
  return S;
}
function civil(S, x, lane, v, id) {
  const f = { id: id || 'trTest', kind: 'sedan', civil: true, x, lane, ly: lane, v, vCruise: v,
    hp: 0, state: 'drive', t: 0, horned: false };
  S.foes.push(f);
  return f;
}
function stepN(S, n, inp) {
  const evs = [];
  for (let i = 0; i < n; i++) { S.step(DT, inp || {}); evs.push(...S.drainEvents()); }
  return evs;
}

/* ---------- Escala en metros ---------- */
test('escala: 38 u/m y la moto de Sofía mide 2.2 m (84 u), sentada 1.55 m', () => {
  assert(SCALE.uPerM === 38, 'uPerM');
  near(TUNE.busLen / SCALE.uPerM, 2.2, 0.03, 'busLen en metros');
  near(TUNE.busH / SCALE.uPerM, 1.55, 0.03, 'busH en metros');
  assert(TUNE.busLen === SCALE.sofia.motoLenU && TUNE.busH === SCALE.sofia.seatedHU, 'TUNE deriva de SCALE');
  near(SCALE.laneM, 3.5, 1e-9, 'carril 3.5 m');
});

test('escala: moto < coche < camión, y el camión es más alto que Sofía sentada', () => {
  assert(KIND.moto.len < KIND.sedan.len, 'moto rival más corta que un sedán');
  assert(TUNE.busLen < KIND.sedan.len, 'la moto de Sofía ya no es más larga que el coche');
  assert(KIND.sedan.len < KIND.truck.len, 'sedán más corto que el tráiler');
  assert(KIND.truck.h > TUNE.busH, 'tráiler (4 m) más alto que Sofía sentada (1.55 m)');
  near(KIND.truck.lenM, 11, 1e-9, 'tráiler 11 m');
  near(KIND.vocho.lenM, 4.0, 1e-9, 'vocho 4.0 m');
  assert(KIND.vocho.h > KIND.sedan.h, 'el vocho es más alto que el sedán (1.53 > 1.45)');
  for (const k of Object.keys(KIND)) {
    assert(KIND[k].len === SCALE.vehicles[k].lenU && KIND[k].h === SCALE.vehicles[k].hU,
      `KIND.${k} deriva de SCALE.vehicles`);
  }
  near(SCALE.cone.hM, 0.75, 1e-9, 'cono 0.75 m');
  near(SCALE.barrier.hM, 1.0, 1e-9, 'barrera 1.0 m');
});

test('escala: las velocidades quedan plausibles (crucero ≈53 km/h, nitro ≈106 km/h)', () => {
  near(SCALE.kmh(TUNE.cruise), 53, 1, 'crucero en km/h');
  near(SCALE.kmh(TUNE.vBoost), 106, 1, 'nitro en km/h');
});

/* ---------- Rozón de verdad ---------- */
test('rozón en carril vecino: suma cadena y nitro una sola vez por vehículo', () => {
  const S = cleanRun(), P = S.P;
  P.lane = 1; P.ly = 1; P.v = 700;
  civil(S, P.x + 10, 0, 300);
  const nitro0 = P.nitro;
  const evs = stepN(S, 30, { right: true });
  assert(S.stats.nearMiss === 1, `un rozón, no ${S.stats.nearMiss}`);
  assert(evs.filter((e) => e.type === 'nearMiss').length === 1, 'un evento nearMiss');
  assert(S.chain.n === 1 && S.chain.mult === 1, 'la cadena suma un eslabón');
  assert(P.nitro > nitro0, 'el rozón da nitro');
  assert(evs.some((e) => e.type === 'message' && /ROZÓN/.test(e.text)), 'mensaje ¡ROZÓN!');
});

test('rozón apretado en el mismo carril (Δly 0.5) cuenta y no choca', () => {
  const S = cleanRun(), P = S.P;
  P.lane = 1; P.ly = 1; P.v = 700;
  const f = civil(S, P.x + 10, 1, 300); f.ly = 1.5;   // civil apartado media franja en el mismo carril
  const hp0 = P.hp;
  stepN(S, 20, { right: true });
  assert(S.stats.nearMiss === 1, 'rozón apretado');
  assert(P.hp === hp0, 'sin choque a Δly 0.5');
});

test('sin rozón si va despacio o sin velocidad relativa', () => {
  const S = cleanRun(), P = S.P;
  P.lane = 1; P.ly = 1; P.v = 560;                 // crucero: no pasa de 600
  civil(S, P.x + 10, 0, 300);
  stepN(S, 20, {});
  assert(S.stats.nearMiss === 0, 'a 560 u/s no hay rozón');
  const S2 = cleanRun(), P2 = S2.P;
  P2.lane = 1; P2.ly = 1; P2.v = 800;
  civil(S2, P2.x + 10, 0, 700);                    // relativa 100 < 160 aunque Sofía va a tope
  stepN(S2, 20, { right: true });
  assert(S2.stats.nearMiss === 0, 'sin velocidad relativa no hay rozón');
});

/* ---------- Cadena / multiplicador ---------- */
function takedownMoto(S, why) {
  const f = S.spawn('moto', S.P.x + 300, 0);
  return S.damageFoe(f, 1, why || 'ram');
}

test('cadena: el multiplicador sube ×2/×3/×5 y al llegar a ×3 el nitro se llena', () => {
  const S = cleanRun();
  takedownMoto(S); assert(S.chain.mult === 1, '×1 con 1');
  takedownMoto(S); assert(S.chain.mult === 2, '×2 con 2');
  takedownMoto(S); takedownMoto(S);
  assert(S.chain.mult === 2, '×2 con 4');
  S.P.nitro = 10;
  const evs = [];
  takedownMoto(S); evs.push(...S.drainEvents());
  assert(S.chain.n === 5 && S.chain.mult === 3, '×3 con 5');
  assert(S.P.nitro === TUNE.nitroMax, '¡NITRO TOTAL! llena la barra');
  assert(evs.some((e) => e.type === 'message' && /NITRO TOTAL/.test(e.text)), 'mensaje ¡NITRO TOTAL!');
  takedownMoto(S); takedownMoto(S); takedownMoto(S);
  assert(S.chain.n === 8 && S.chain.mult === 5, '×5 con 8');
  assert(S.stats.chainBest === 8 && S.summary().chainBest === 8, 'chainBest en stats y summary');
  assert(S.summary().takedownStyles.ram === 8, 'contadores por estilo en summary');
});

test('cadena: expira a los 5.5 s (V69) sin acciones y emite chainBreak', () => {
  const S = cleanRun();
  takedownMoto(S); takedownMoto(S);
  assert(S.chain.n === 2, 'cadena viva');
  const evs = stepN(S, Math.ceil(5.6 / DT), { right: true });
  assert(S.chain.n === 0 && S.chain.mult === 1, 'cadena rota por expiración');
  assert(evs.some((e) => e.type === 'chainBreak' && e.why === 'expire' && e.n === 2), 'evento chainBreak');
  assert(S.chain.best === 2, 'best conserva el récord de la partida');
});

test('cadena: recibir un golpe la rompe', () => {
  const S = cleanRun();
  takedownMoto(S); takedownMoto(S);
  S.P.invT = 0;
  assert(S.hurt('test') === true, 'golpe aplicado');
  assert(S.chain.n === 0 && S.chain.mult === 1, 'cadena rota por golpe');
  assert(S.drainEvents().some((e) => e.type === 'chainBreak' && e.why === 'hurt'), 'evento chainBreak hurt');
});

/* ---------- Derribos con estilo ---------- */
test('derribo con patada lateral: estilo kick, cartel TAKEDOWN y cámara lenta breve', () => {
  const S = cleanRun(), P = S.P;
  P.lane = 1; P.ly = 1; P.v = 700;
  const f = S.spawn('patrol', P.x + 10, 0); f.hp = 1; f.ly = 0; f.v = P.v;
  S.step(DT, { right: true, kickPressed: true });
  assert(f.dead, 'la patrulla cae de la patada');
  assert(S.stats.takedowns === 1, 'cuenta como derribo (estrella de ≥6 intacta)');
  assert(S.stats.takedownStyles.kick === 1, 'clasificado como kick');
  assert(S.banner && S.banner.text === '¡TAKEDOWN!' && /DERRIBO LATERAL ×1/.test(S.banner.sub),
    `cartel con estilo: ${S.banner && S.banner.sub}`);
  assert(S.slowT > 0, 'cámara lenta breve tras el derribo');
  const evs = S.drainEvents();
  assert(evs.some((e) => e.type === 'takedown' && e.style === 'kick'), 'evento takedown con estilo');
});

test('estilos: boost, ram y cats se clasifican por el porqué del golpe final', () => {
  const S = cleanRun();
  takedownMoto(S, 'boost'); takedownMoto(S, 'ram'); takedownMoto(S, 'cats');
  assert(S.stats.takedownStyles.boost === 1, 'EMBESTIDA NITRO');
  assert(S.stats.takedownStyles.ram === 1, 'EMBESTIDA');
  assert(S.stats.takedownStyles.cats === 1, 'DERRIBO DE LAS GATAS');
  assert(/DERRIBO DE LAS GATAS/.test(S.banner.sub), 'el cartel muestra el último estilo');
});

/* ---------- Tráfico vivo ---------- */
test('tráfico vivo: el civil reacciona (acelera o se aparta), claxon una vez y sin salir de los carriles', () => {
  for (const id of ['tr0', 'tr1', 'tr2', 'tr3']) {
    const S = cleanRun(), P = S.P;
    P.lane = 1; P.ly = 1; P.v = 700;
    const f = civil(S, P.x + 300, 1, 300, id);
    const evs = stepN(S, 24, { right: true });   // 0.4 s acercándose por detrás en su carril
    const reacted = f.v > f.vCruise + 5 || Math.abs(f.ly - f.lane) > 0.05;
    assert(reacted, `${id} reacciona (v=${f.v.toFixed(0)}, ly=${f.ly.toFixed(2)})`);
    assert(f.ly >= -0.5 && f.ly <= 2.5, `${id} dentro de [-0.5, 2.5]`);
    assert(evs.filter((e) => e.type === 'sfx' && e.name === 'horn').length === 1, `${id} claxon una sola vez`);
  }
});

test('tráfico vivo: frena si lleva un vehículo delante en su carril y vuelve a su crucero si no', () => {
  const S = cleanRun(), P = S.P;
  P.lane = 2; P.ly = 2; P.v = 400;
  const a = civil(S, P.x + 600, 0, 500, 'trA');
  civil(S, P.x + 780, 0, 200, 'trB');            // delante, más lento, a 180 u
  stepN(S, 30, {});
  assert(a.v < 500, `frena hacia el de delante (v=${a.v.toFixed(0)})`);
  const S2 = cleanRun(), P2 = S2.P;
  P2.lane = 2; P2.ly = 2; P2.v = 400;
  const b = civil(S2, P2.x + 600, 0, 500, 'trA'); b.v = 320;   // por debajo de su crucero, vía libre
  stepN(S2, 60, {});
  assert(b.v > 420, `vuelve hacia su crucero (v=${b.v.toFixed(0)})`);
});

test('tráfico vivo: no se aparta junto a una zanja (acelera en su lugar)', () => {
  // Busca un id cuya reacción sea apartarse y comprueba que con zanja cerca no lo hace.
  let yielder = null;
  for (let i = 0; i < 40 && !yielder; i++) {
    const S = cleanRun(), P = S.P;
    P.lane = 1; P.ly = 1; P.v = 700;
    const f = civil(S, P.x + 300, 1, 300, 'tr' + i);
    stepN(S, 24, { right: true });
    if (Math.abs(f.ly - f.lane) > 0.05) yielder = 'tr' + i;
  }
  assert(yielder, 'hay civiles que se apartan');
  const S = cleanRun(), P = S.P;
  P.lane = 1; P.ly = 1; P.v = 700;
  S.course.gaps = [{ x1: P.x + 900, x2: P.x + 1200 }];
  const f = civil(S, P.x + 300, 1, 300, yielder);
  stepN(S, 24, { right: true });
  assert(Math.abs(f.ly - f.lane) < 0.05, 'con zanja cerca no se aparta');
  assert(f.v > f.vCruise + 5, 'en su lugar acelera');
});

/* ---------- Choque justo ---------- */
test('choque contra civil a más de 750 sin nitro: cámara lenta, velocidad al mínimo, 1 HP y cadena rota', () => {
  const S = cleanRun(), P = S.P;
  takedownMoto(S); takedownMoto(S);
  assert(S.chain.n === 2, 'cadena viva antes del choque');
  P.lane = 1; P.ly = 1; P.v = 800; P.invT = 0; P.boostT = 0;
  const hp0 = P.hp;
  civil(S, P.x + 60, 1, 300);
  const evs = stepN(S, 30, { right: true });
  assert(P.hp === hp0 - 1, 'cuesta exactamente 1 HP, sin castigo extra');
  assert(S.chain.n === 0, 'cadena rota');
  assert(evs.some((e) => e.type === 'message' && /¡CHOQUE!/.test(e.text)), 'mensaje ¡CHOQUE!');
  assert(evs.some((e) => e.type === 'slowmo' && e.why === 'wreck'), 'cámara lenta de choque');
  assert(P.invT > TUNE.invuln * 0.5, 'invulnerabilidad más larga que la normal');
});

/* ---------- Partida simulada con bot ---------- */
test('partida simulada con bot simple: miles de pasos sin NaN, con rozones o derribos de verdad', () => {
  const S = Chase.createChase({ seed: 6 });
  S.newRun({});
  let steps = 0;
  for (let i = 0; i < 3600 && S.state === 'playing'; i++) {
    const P = S.P, inp = { right: true };
    const danger = S.foes.some((f) => !f.dead && f.x > P.x && f.x < P.x + 520 && Math.abs(f.ly - P.ly) < 0.6);
    const stat = S.course.statics.some((s) => !s.got && (s.kind === 'barrier' || s.kind === 'cone') &&
      s.x > P.x && s.x < P.x + 420 && Math.abs(s.lane - P.ly) < 0.6);
    if ((danger || stat) && !P.air) {
      const lanes = [0, 1, 2].filter((l) => l !== P.lane &&
        !S.foes.some((f) => !f.dead && f.x > P.x - 80 && f.x < P.x + 520 && Math.abs(f.ly - l) < 0.6));
      if (lanes.length) { if (lanes[0] < P.lane) inp.jumpPressed = true; else inp.downPressed = true; }
    }
    if (S.foes.some((f) => !f.dead && !f.civil && Math.abs(f.ly - P.ly) > 0.5 &&
      Math.abs(f.ly - P.ly) < 1.6 && Math.abs(f.x - P.x) < 160)) inp.kickPressed = true;
    if (P.nitro >= 70 && P.boostT <= 0 && !danger) inp.dashPressed = true;
    S.step(DT, inp);
    S.drainEvents();
    steps++;
    for (const v of [P.x, P.v, P.ly, P.hp, P.nitro, S.stats.score, S.chain.n, S.chain.mult])
      assert(Number.isFinite(v), `sin NaN en el paso ${i}`);
  }
  assert(steps > 3000, `el bot aguanta la partida (${steps} pasos, estado ${S.state})`);
  assert(S.stats.nearMiss + S.stats.takedowns > 0,
    `rozones/derribos reales (rozones=${S.stats.nearMiss}, derribos=${S.stats.takedowns})`);
  assert(S.summary().chainBest >= 1, 'la cadena llegó a existir en partida real');
});


/* ---------- Cámara V66.1: cerca sin romper la escala ---------- */
function loadCamera() {
  const ctx = { console, Math, Date, JSON };
  ctx.globalThis = ctx; ctx.CAMION = { Chase };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/app/chase_render.js'), 'utf8'), ctx,
    { filename: 'js/app/chase_render.js' });
  return ctx.CAMION.ChaseRender.CAMERA;
}
const CAMERA = loadCamera();

test('cámara: a crucero acerca 1.6–1.9× y con nitro se abre sin volver al encuadre viejo', () => {
  const cruise = CAMERA.target({ portrait: false, v: TUNE.cruise });
  const nitro = CAMERA.target({ portrait: false, v: TUNE.vBoost, boost: true });
  const air = CAMERA.target({ portrait: false, v: TUNE.cruise, air: true });
  const slow = CAMERA.target({ portrait: false, v: TUNE.cruise, slowmo: true });
  assert(cruise.zoom >= 1.6 && cruise.zoom <= 1.9, `zoom crucero ${cruise.zoom}`);
  assert(nitro.zoom < cruise.zoom && nitro.zoom >= 1.25, `zoom nitro ${nitro.zoom} abre pero sigue cerca`);
  assert(air.zoom < cruise.zoom, 'en el aire se abre');
  assert(slow.zoom > cruise.zoom && slow.zoom <= CAMERA.max, 'en takedown se acerca con tope');
  assert(nitro.anchor < cruise.anchor && nitro.anchor >= 0.14, 'lookahead: el ancla se corre a la izquierda');
  const fijo = CAMERA.target({ portrait: false, fixed: true, v: TUNE.vBoost, boost: true });
  assert(fijo.zoom === CAMERA.fixed.landscape, 'reducir movimiento/calidad baja: zoom fijo intermedio');
  const vert = CAMERA.target({ portrait: true, v: TUNE.cruise });
  assert(vert.zoom >= 1.4 && vert.zoom <= 1.7, `zoom vertical ${vert.zoom} legible sin perder el camino`);
});

test('cámara: la moto crece 1.6–1.9× en pantalla y las proporciones moto/coche/tráiler no cambian', () => {
  // px en pantalla = largo en u × (W/1250) × zoom × escala de carril (1 = carril central aprox. 0.92)
  const px = (lenU, zoom) => lenU * (1280 / 1250) * zoom * 0.92;
  const zoom = CAMERA.target({ portrait: false, v: TUNE.cruise }).zoom;
  const motoAntes = px(TUNE.busLen, 1), motoAhora = px(TUNE.busLen, zoom);
  assert(motoAhora / motoAntes >= 1.6 && motoAhora / motoAntes <= 1.9, 'la moto crece lo pedido');
  assert(motoAhora > 120, `moto protagonista a 1280: ${Math.round(motoAhora)} px (antes ${Math.round(motoAntes)})`);
  near(px(KIND.sedan.len, zoom) / motoAhora, KIND.sedan.len / TUNE.busLen, 1e-9, 'proporción coche/moto intacta');
  near(px(KIND.truck.len, zoom) / motoAhora, KIND.truck.len / TUNE.busLen, 1e-9, 'proporción tráiler/moto intacta');
});

/* ---------- Corredor ---------- */
let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('✓ ' + t.name); }
  catch (e) { fail++; console.log('✗ ' + t.name + '\n    ' + e.message); }
}
console.log(`\n${pass}/${tests.length} pruebas superadas`);
process.exit(fail ? 1 : 0);
