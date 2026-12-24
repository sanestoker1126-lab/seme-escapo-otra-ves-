'use strict';
/* V116.3 · Mando de Puente Grande: la palanca que nace bajo el pulgar, los botones que perdonan y las órdenes que esperan.
   Se prueba js/app/puente_mando.js con una ventana de mentira; los toques de verdad están en tests/navegador_controles.js. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const lee = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ctx = { console, Math, performance: { now: () => 0 } }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(lee('js/app/puente_mando.js'), ctx, { filename: 'puente_mando.js' });
const M = ctx.CAMION.PuenteMando;
/* Los arreglos que salen de vm tienen otro prototipo: se comparan por su contenido. */
const igual = (a, b, m) => assert.equal(JSON.stringify(a), JSON.stringify(b), m);
const cerca = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);

const W = 915, H = 412;
const nodo = (x, y, d) => { const c = new Set(), s = {}; return { clases: c, style: { setProperty: (k, v) => { s[k] = v; } }, firstElementChild: { style: {} },
  classList: { add: (k) => c.add(k), remove: (k) => c.delete(k), toggle: (k, v) => (v ? c.add(k) : c.delete(k)) }, getBoundingClientRect: () => ({ left: x - d / 2, top: y - d / 2, width: d, height: d }) }; };
function arma(mas = {}) {
  const oye = {}, hechas = [], menus = [], usos = [], z = !!mas.zurdo, X = (x) => (z ? W - x : x);
  const s = { t: 1000, jugando: true, puede: true, teclas: {}, zurdo: z, pads: [], hechas, menus, usos };
  const ventana = { innerWidth: W, innerHeight: H, addEventListener: (n, f) => { oye[n] = f; }, requestAnimationFrame: (f) => f(), navigator: { getGamepads: () => s.pads } };
  const el = { golpe: nodo(X(849), 350, 94), esquiva: nodo(X(747), 360, 80), patada: nodo(X(777), 273, 68), pausa: nodo(X(883), 34, 44) };
  s.el = el; s.palanca = nodo(0, 0, 0);
  s.m = M.crear({ ventana, palanca: s.palanca, pausa: el.pausa, botones: ['golpe', 'patada', 'esquiva'].map((id) => ({ id, el: el[id] })), jugando: () => s.jugando, puedeNacer: () => s.puede,
    zurdo: () => s.zurdo, escala: () => 1, teclas: () => s.teclas, ahora: () => s.t, despierta() {}, usa: (q) => usos.push(q), menu: (q) => menus.push(q),
    accion: (id, dir) => { if (id !== 'pausa' && !s.puede) return false; hechas.push([id, dir]); return true; } });
  const manda = (tipo, id, x, y, mas2) => oye[tipo](Object.assign({ type: tipo, pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: y, target: {}, preventDefault() {} }, mas2));
  s.baja = (id, x, y, q) => manda('pointerdown', id, x, y, q); s.mueve = (id, x, y) => manda('pointermove', id, x, y); s.sube = (id, x, y) => manda('pointerup', id, x, y); s.blur = () => oye.blur();
  return s;
}

test('eje: zona muerta chica, media palanca ya es toda la velocidad y la dirección no se tuerce', () => {
  igual(M.eje(0, 0, 52), [0, 0]); igual(M.eje(52 * 0.13, 0, 52), [0, 0]);
  const [a] = M.eje(52 * 0.16, 0, 52); assert.ok(a >= 0.28 && a < 0.4, 'arranca suave, pero se nota: ' + a);
  cerca(M.eje(26, 0, 52)[0], 1); cerca(M.eje(500, 0, 52)[0], 1);
  for (let g = 0; g < 360; g += 15) { const r = g * Math.PI / 180, [x, y] = M.eje(Math.cos(r) * 40, Math.sin(r) * 40, 52); cerca(Math.atan2(y, x), Math.atan2(Math.sin(r), Math.cos(r)), 1e-9); }
});
test('sigue: la palanca acompaña al dedo y dar la vuelta cuesta lo mismo se haya ido a donde se haya ido', () => {
  igual(M.sigue(100, 100, 140, 100, 52), [100, 100]);
  let [bx, by] = M.sigue(100, 100, 400, 100, 52); cerca(bx, 400 - 52 * 0.9); cerca(by, 100);
  [bx] = M.sigue(bx, by, 340, 100, 52); assert.ok(M.eje(340 - bx, 0, 52)[0] < -0.2, 'con 60 px de regreso ya va al otro lado');
});
test('cercano: perdona un toque en el hueco y entrega el botón más próximo', () => {
  const b = [{ id: 'a', x: 100, y: 100, r: 40 }, { id: 'b', x: 200, y: 100, r: 40 }];
  assert.equal(M.cercano(b, 146, 100, 20).id, 'a'); assert.equal(M.cercano(b, 154, 100, 20).id, 'b'); assert.equal(M.cercano(b, 100, 170, 20), null);
});
test('la palanca nace donde cae el pulgar, en cualquier lado, y el de moverse manda', () => {
  const s = arma(); s.baja(1, 300, 200); assert.equal(s.m.palanca.on, true); igual([s.m.palanca.bx, s.m.palanca.by], [300, 200]);
  s.mueve(1, 300, 240); cerca(s.m.direccion()[1], 1); s.sube(1, 300, 240); igual(s.m.direccion(), [0, 0]); assert.equal(s.palanca.clases.has('viva'), false);
  s.baja(2, 560, 180); s.mueve(2, 590, 180); cerca(s.m.direccion()[0], 1);     // con la derecha también, si no hay otra
  s.baja(3, 200, 250); s.mueve(3, 170, 250); cerca(s.m.direccion()[0], -1);     // al llegar el pulgar izquierdo, manda él
  s.mueve(2, 660, 180); cerca(s.m.direccion()[0], -1); s.sube(2, 660, 180); assert.equal(s.m.palanca.on, true);
});
test('los dos pulgares a la vez: moverse no suelta el golpe ni al revés', () => {
  const s = arma(); s.baja(1, 150, 300); s.mueve(1, 190, 300); s.baja(2, 849, 350); igual(s.hechas, [['golpe', null]]); assert.equal(s.m.sostiene('golpe'), true); cerca(s.m.direccion()[0], 1);
  s.sube(1, 190, 300); assert.equal(s.m.sostiene('golpe'), true); s.sube(2, 849, 350); assert.equal(s.m.sostiene('golpe'), false); assert.equal(s.el.golpe.clases.size, 0);
});
test('rodar el pulgar de GOLPE a ESQUIVA esquiva y no suelta el golpe; dos dedos no se estorban', () => {
  const s = arma(); s.baja(2, 849, 350); s.mueve(2, 800, 356); s.mueve(2, 750, 360); igual(s.hechas.map((h) => h[0]), ['golpe', 'esquiva']); assert.equal(s.m.sostiene('golpe'), true);
  s.baja(3, 777, 273); s.sube(2, 750, 360); assert.equal(s.el.patada.clases.has('pressed'), true); assert.equal(s.m.sostiene('patada'), true); s.sube(3, 777, 273); assert.equal(s.m.sostiene('patada'), false);
});
test('deslizar el otro pulgar en un hueco esquiva hacia ese lado; tocar sin deslizar o deslizar lento, no', () => {
  const s = arma(); s.baja(1, 150, 300); s.baja(2, 560, 200); s.t += 90; s.mueve(2, 560, 160); assert.equal(s.hechas.length, 1); assert.equal(s.hechas[0][0], 'esquiva'); cerca(s.hechas[0][1][1], -1);
  s.mueve(2, 560, 90); assert.equal(s.hechas.length, 1, 'un desliz, una esquiva'); s.sube(2, 560, 90);
  s.baja(2, 560, 200); s.sube(2, 562, 201); s.baja(2, 560, 200); s.t += 600; s.mueve(2, 620, 200); assert.equal(s.hechas.length, 1);
});
test('lo que se aprieta antes de tiempo sale en cuanto se puede; lo viejo se olvida', () => {
  const s = arma(); s.puede = false; s.baja(2, 747, 360); assert.equal(s.hechas.length, 0); s.t += 120; s.m.cuadro(s.t); s.puede = true; s.t += 16; s.m.cuadro(s.t); igual(s.hechas, [['esquiva', null]]);
  s.m.cuadro(s.t + 1); assert.equal(s.hechas.length, 1); s.puede = false; s.m.pide('patada'); s.t += M.ANTES + 5; s.m.cuadro(s.t); s.puede = true; s.m.cuadro(s.t + 16); assert.equal(s.hechas.length, 1);
});
test('PAUSA funciona con el otro dedo en la palanca, al soltar y solo si no se salió del botón', () => {
  const s = arma(); s.baja(1, 150, 300); s.baja(2, 883, 30); assert.equal(s.hechas.length, 0); s.sube(2, 883, 34); igual(s.hechas, [['pausa', undefined]]);
  s.baja(2, 883, 30); s.sube(2, 780, 120); assert.equal(s.hechas.length, 1);
});
test('fuera del juego los botones de pelea no hacen nada y al perder el foco se suelta todo', () => {
  const s = arma(); s.baja(2, 849, 350); s.blur(); assert.equal(s.m.sostiene('golpe'), false); assert.equal(s.m.palanca.on, false);
  s.jugando = false; s.puede = false; s.hechas.length = 0; s.baja(2, 849, 350); assert.equal(s.hechas.length, 0); assert.equal(s.m.palanca.on, false);
});
test('hacia dónde iba: soltar la palanca para tocar ESQUIVA no pierde el rumbo, pero solo un momento', () => {
  const s = arma(); s.baja(1, 150, 300); s.mueve(1, 150, 260); s.m.direccion(); s.sube(1, 150, 260); s.t += 300; const r = s.m.reciente(); cerca(r[1], -1); s.t += 400; assert.equal(s.m.reciente(), null);
});
test('teclado: diagonal con la misma velocidad y golpe sostenido', () => {
  const s = arma(); s.teclas = { w: true, d: true, j: true }; const [x, y] = s.m.direccion(); cerca(Math.hypot(x, y), 1); assert.ok(x > 0 && y < 0); assert.equal(s.m.sostiene('golpe'), true); assert.equal(s.m.sostiene('patada'), false);
});
test('modo zurdo: la palanca descansa del otro lado y su mitad es la derecha', () => {
  const s = arma({ zurdo: true }); s.m.mide(); assert.match(s.palanca.style.transform, /^translate3d\(845\.0px/);
  s.baja(1, 300, 200); s.baja(2, 700, 250); s.mueve(2, 740, 250); cerca(s.m.direccion()[0], 1);
});
test('mando de consola: palanca, A sostenido, B esquiva, START pausa y menús con repetición', () => {
  const s = arma(), g = { connected: true, axes: [0.1, 0.12], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; s.pads = [g];
  const pon = (i, v) => { g.buttons[i].pressed = v; }, tic = (ms = 16) => { s.t += ms; s.m.cuadro(s.t); };
  tic(); igual(s.m.direccion(), [0, 0], 'un mando gastado no la mueve'); assert.equal(s.usos.includes('mando'), false);
  g.axes = [0.8, 0]; tic(); cerca(s.m.direccion()[0], 1); assert.ok(s.usos.includes('mando')); g.axes = [0, 0];
  pon(0, true); tic(); tic(); igual(s.hechas.map((h) => h[0]), ['golpe']); assert.equal(s.m.sostiene('golpe'), true); pon(0, false); pon(1, true); tic(); pon(1, false); pon(9, true); tic(); pon(9, false); tic();
  igual(s.hechas.map((h) => h[0]), ['golpe', 'esquiva', 'pausa']); s.jugando = false;
  g.axes = [0, 1]; tic(); igual(s.menus, ['abajo']); tic(200); assert.equal(s.menus.length, 1); tic(250); assert.equal(s.menus.length, 2); g.axes = [0, 0]; tic(); pon(0, true); tic(); pon(0, false); pon(1, true); tic(); igual(s.menus.slice(2), ['aceptar', 'atras']);
  s.pads = []; tic(); assert.equal(s.m.sostiene('golpe'), false);
});

test('la página carga el mando antes del juego y los paneles después, y todo queda sin conexión', () => {
  const html = lee('puente_grande_sobrevive.html'), sw = lee('sw.js').replace(/"/g, "'");
  const a = html.indexOf('js/app/puente_mando.js?v='), b = html.indexOf('const Input = {'), c = html.indexOf('js/app/puente_ui.js?v='); assert.ok(a > 0 && a < b && b < c);
  for (const f of html.match(/(?:js|css)\/[\w/.]+\?v=[\d.]+/g)) assert.ok(sw.includes("'" + f + "'"), f + ' falta en sw.js');
  for (const f of ['golpe', 'kick', 'dash', 'sierra', 'boom']) { assert.ok(fs.existsSync(path.join(__dirname, '../assets/ui', f + '.svg'))); assert.ok(sw.includes(`'assets/ui/${f}.svg'`), f); }
  assert.ok(sw.includes("'assets/puente_grande/player/aliados.webp'"));
});
test('Puente Grande ya no se pierde sin preguntar ni echa al menú al morir', () => {
  const ui = lee('js/app/puente_ui.js'), puente = lee('js/app/puente_grande_bridge.js'), main = lee('js/app/main.js'), html = lee('puente_grande_sobrevive.html');
  assert.match(ui, /segundoToque\(b, '¿SALIR Y PERDER LA PARTIDA\?'/); assert.match(html, /'puente_grande_gameover', \{ sigue: true/); assert.match(html, /'puente_grande_ready', \{ salida: true \}/);
  assert.match(puente, /if \(!data\.sigue\) \{/); assert.match(puente, /muestraVolver\(!data\.salida\)/); assert.match(main, /IntegratedSurvive\.back\(\)/);
  assert.match(lee('js/app/input.js'), /classList\.contains\('surviveOn'\)/, 'el mando no aprieta el menú escondido');
});
