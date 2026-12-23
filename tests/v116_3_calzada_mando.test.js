/* ¡Se me fue el camión! — V116.3 · Mando de La Calzada: la palanca solo cambia de carril, ACELERAR y TURBO son botones.
   Uso:  node tests/v116_3_calzada_mando.test.js
   Carga js/core/chase.js suelto con vm (lógica pura, sin DOM). Los toques de verdad se prueban en tests/navegador_controles.js. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), lee = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const ctx = { console, Math, Date, JSON }; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(lee('js/core/chase.js'), ctx, { filename: 'js/core/chase.js' });
const { createChase, TUNE } = ctx.CAMION.Chase, DT = 1 / 60;

let ok = 0, bad = 0;
function test(name, fn) { try { fn(); ok++; console.log('✓ ' + name); } catch (e) { bad++; console.log('✗ ' + name + '\n   ' + e.message); } }
function assert(c, msg) { if (!c) throw new Error(msg); }

/** Calle vacía con la moto en el carril pedido, a la velocidad pedida. */
function calle(carril = 1, v = TUNE.coast) {
  const S = createChase({ seed: 6 }); S.newRun({});
  S.foes = []; S.projectiles = []; S.course.statics = []; S.course.triggers = []; S.course.gaps = []; if (S.course.traffic) S.course.traffic = [];
  S.P.invT = 99; S.P.lane = S.P.ly = carril; S.P.v = v; S.P.nitro = 0; S.drainEvents();
  return S;
}
/** Avanza `s` segundos con esa entrada; el flanco (jumpPressed, dashPressed…) solo va en el primer paso. */
function anda(S, s, sostenido = {}, flanco = {}) {
  const n = Math.max(1, Math.round(s / DT)), evs = [];
  for (let i = 0; i < n; i++) { S.step(DT, i ? sostenido : Object.assign({}, sostenido, flanco)); evs.push(...S.drainEvents()); S.foes.length = 0; }
  return evs;
}

test('un empujón cambia un carril, por lento que se suelte', () => {
  for (const seg of [0.05, 0.15, 0.3, 0.4]) {
    let S = calle(2); anda(S, seg, { upHeld: true }, { jumpPressed: true }); anda(S, 0.6);
    assert(S.P.lane === 1, `hacia arriba, sostenida ${seg} s: quedó en el carril ${S.P.lane}`);
    S = calle(0); anda(S, seg, { downHeld: true }, { downPressed: true }); anda(S, 0.6);
    assert(S.P.lane === 1, `hacia abajo, sostenida ${seg} s: quedó en el carril ${S.P.lane}`);
  }
});

test('sostenerla sigue al carril siguiente y nunca se sale de la calle', () => {
  const S = calle(2); anda(S, TUNE.laneRepeat + 0.1, { upHeld: true }, { jumpPressed: true });
  assert(S.P.lane === 0, 'debía ir en el carril 0 y va en el ' + S.P.lane);
  anda(S, 2, { upHeld: true }); assert(S.P.lane === 0, 'se salió: ' + S.P.lane);
  anda(S, 3, { downHeld: true }, { downPressed: true }); assert(S.P.lane === 2, 'de regreso debía llegar al 2: ' + S.P.lane);
});

test('dos empujones seguidos son dos carriles', () => {
  const S = calle(2); anda(S, 0.08, { upHeld: true }, { jumpPressed: true }); anda(S, 0.05); anda(S, 0.08, { upHeld: true }, { jumpPressed: true }); anda(S, 0.3);
  assert(S.P.lane === 0, 'quedó en el ' + S.P.lane);
});

test('un carril pedido en el aire se cumple al aterrizar', () => {
  const S = calle(1); S.P.air = true; S.P.z = 14; S.P.vz = 0; anda(S, DT, {}, { jumpPressed: true });
  assert(S.P.air && S.P.lane === 1, 'no debe cambiar de carril en pleno vuelo');
  for (let i = 0; i < 60 && S.P.air; i++) anda(S, DT); anda(S, 0.1);
  assert(!S.P.air && S.P.lane === 0, `al aterrizar debía ir en el 0 (aire ${S.P.air}, carril ${S.P.lane})`);
});

test('cambiar de carril no acelera ni frena', () => {
  const S = calle(2); anda(S, 0.3, { upHeld: true }, { jumpPressed: true });
  assert(Math.abs(S.P.v - TUNE.coast) < 12, 'velocidad ' + S.P.v);
});

test('ACELERAR llega a fondo y al soltarlo la moto baja sola a paso tranquilo', () => {
  const S = calle(1); anda(S, 3, { gasHeld: true }); assert(S.P.v > TUNE.vMax * 0.97 && S.P.v <= TUNE.vMax + 1, 'a fondo: ' + S.P.v);
  anda(S, 0.5); assert(S.P.v < TUNE.vMax - 100, 'al soltar debe sentirse enseguida: ' + S.P.v);
  anda(S, 2); assert(Math.abs(S.P.v - TUNE.coast) < 8, 'paso tranquilo: ' + S.P.v);
});

test('a paso tranquilo nadie de la calle la alcanza por detrás', () => {
  assert(TUNE.coast > 390, `los coches van a 280–390 u/s y ella a ${TUNE.coast}`);
});

test('TURBO es aparte: gasta su barra, pasa de la velocidad máxima y regresa sin tirón', () => {
  const S = calle(1, TUNE.vMax); S.P.nitro = TUNE.nitroMax; anda(S, 0.3, { gasHeld: true, dashHeld: true }, { dashPressed: true });
  assert(S.P.boostT > 0 && S.P.nitro < TUNE.nitroMax && S.P.v > TUNE.vMax, `turbo ${S.P.boostT}, barra ${S.P.nitro}, ${S.P.v} u/s`);
  let max = 0, antes = S.P.v; for (let i = 0; i < 240; i++) { anda(S, DT, { gasHeld: true }); max = Math.max(max, antes - S.P.v); antes = S.P.v; }
  assert(max < 20, 'la velocidad cayó de golpe ' + max.toFixed(0) + ' u/s en un cuadro'); assert(Math.abs(S.P.v - TUNE.vMax) < 6, 'debe volver a la máxima: ' + S.P.v);
});

test('sin latas TURBO no hace nada y avisa; con ellas basta tenerlo apretado', () => {
  const S = calle(1); S.P.nitro = 0; const evs = anda(S, 0.1, { dashHeld: true }, { dashPressed: true });
  assert(S.P.boostT <= 0 && evs.some((e) => e.type === 'noTurbo'), 'debía avisar que está vacío');
  S.P.nitro = TUNE.boostCost + 1; anda(S, 0.05, { dashHeld: true }); assert(S.P.boostT > 0, 'sostenido, prende en cuanto alcanza');
});

test('PATADA se enciende solo cuando va a pegar', () => {
  const S = calle(1); assert(!S.kickReady(), 'calle vacía');
  S.spawn && S.spawn('moto', S.P.x, 0); const f = S.foes[S.foes.length - 1]; assert(f, 'no apareció el rival');
  f.x = S.P.x; f.lane = f.ly = 0; assert(S.kickReady(), 'rival en el carril de al lado'); f.x = S.P.x + 900; assert(!S.kickReady(), 'rival lejos');
});

test('la cámara no se queda atrás: Sofía va en el mismo lugar a cualquier velocidad', () => {
  const S = calle(1); anda(S, 2); const lento = S.P.x - S.cam.x; anda(S, 4, { gasHeld: true }); const rapido = S.P.x - S.cam.x;
  assert(Math.abs(rapido - lento) < 30, `a paso tranquilo ${lento.toFixed(0)} u, a fondo ${rapido.toFixed(0)} u`);
});

test('la página trae sus cuatro botones y el mando lo dice', () => {
  const html = lee('Se_Me_Fue_El_Camion.html'), css = lee('css/v65_premium.css'), main = lee('js/app/main.js'), sw = lee('sw.js');
  const bloque = html.slice(html.indexOf('class="chaseControls"'), html.indexOf('class="crossControls"'));
  for (const k of ['gas', 'dash', 'kick', 'cats']) assert(bloque.includes(`data-key="${k}"`), 'falta el botón ' + k);
  assert(/ACELERAR/.test(bloque) && /TURBO/.test(bloque), 'rótulos ACELERAR y TURBO');
  assert(css.includes('body.chaseMode:not(.crossMode) #touch .actionCluster{display:none!important}'), 'los botones de los niveles se quitan en la Calzada');
  assert(main.includes("case 'noTurbo'") && main.includes('pintaMando()'), 'el estado de los botones se pinta en cada cuadro');
  assert(fs.existsSync(path.join(ROOT, 'assets/ui/acelerar.svg')) && sw.includes('acelerar.svg'), 'el ícono viaja en el paquete sin conexión');
});

console.log(`\n${ok}/${ok + bad} pruebas superadas`); process.exit(bad ? 1 : 0);
