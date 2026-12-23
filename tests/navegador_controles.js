/* ¡Se me fue el camión! — controles táctiles en Chromium, con toques de verdad (V116.3). Tarda menos de un minuto.
   Uso:  node tests/navegador_controles.js [carpeta-capturas]     (necesita Playwright con Chromium; no abre ningún puerto)
   Cuida lo que se arregló en la V116.3:
   · la palanca responde en toda su mitad de la pantalla, sigue al dedo y al soltar vuelve a su lugar;
   · un toque en el hueco entre dos botones cuenta para el más cercano;
   · deslizar el pulgar aprieta el botón siguiente, menos BAJAR y GATAS; en Cross no suelta el acelerador;
   · en reposo nada se movió de lugar, con un panel abierto no pasa nada y el modo zurdo funciona en espejo;
   · en la Calzada la palanca solo cambia de carril (un empujón, un carril, aunque sea lento), ACELERAR acelera y TURBO
     es otro botón; con teclado y con mando pasa lo mismo;
   · en Puente Grande la palanca nace bajo el pulgar en cualquier lado, GOLPE sostenido sigue pegando, se esquiva deslizando,
     lo apretado antes de tiempo sale, y ni la tienda ni el final se tragan un toque que venía de la pelea;
   · Zona Cero hace lo mismo con su palanca. */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(process.env.ARBOL || path.join(__dirname, '..')), CAP = process.argv[2] || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let ok = 0, bad = 0;
function check(cond, msg) { if (cond) { ok++; console.log('✓ ' + msg); } else { bad++; console.log('✗ ' + msg); } }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function abrir(browser, url, viewport, guardado = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await ctx.addInitScript((g) => { try { for (const k in g) if (localStorage.getItem(k) === null) localStorage.setItem(k, g[k]); } catch (e) { /* about:blank */ } }, guardado);
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url()), f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (u.hostname !== 'game.local' || !f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' } });
  });
  const page = await ctx.newPage();
  page.errores = []; page.on('pageerror', (e) => page.errores.push(String(e && e.message || e)));
  await page.goto('http://game.local/' + url);
  const cdp = await ctx.newCDPSession(page), puntos = new Map();
  const manda = (type, lista = [...puntos]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: lista.map(([id, p]) => ({ id, x: p[0], y: p[1], radiusX: 6, radiusY: 6, force: 1 })) });
  page.baja = async (id, x, y) => { puntos.set(id, [x, y]); await manda('touchStart'); };
  page.mueve = async (id, x, y, pasos = 4) => { const [x0, y0] = puntos.get(id); for (let i = 1; i <= pasos; i++) { puntos.set(id, [x0 + (x - x0) * i / pasos, y0 + (y - y0) * i / pasos]); await manda('touchMove'); } await espera(50); };   // el navegador junta los movimientos y los entrega en el cuadro siguiente
  page.sube = async (id) => { const p = puntos.get(id); puntos.delete(id); await manda('touchEnd', [[id, p]]); };      // en touchEnd va el dedo que se levanta, no los que quedan
  return page;
}
const VISTAS = { 'camion-cinematic-seen': '1', 'camion-cinematic-marino-seen': '1', 'camion-cinematic-guadalajara-seen': '1', 'camion-cinematic-espacio-seen': '1',
  'camion-cinematic-parafalls-seen': '1', 'camion-cinematic-cross-seen': '1', 'camion-cinematic-cross-flashback-seen': '1', 'camion-opt-cinematics': '0' };
const caja = (page, sel) => page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; }, sel);
const apretados = (page) => page.evaluate(() => [...document.querySelectorAll('[data-key].pressed')].filter((b) => b.offsetParent).map((b) => b.dataset.key));
const foto = async (page, n) => { if (CAP) { fs.mkdirSync(CAP, { recursive: true }); await page.screenshot({ path: path.join(CAP, n + '.png') }); } };

async function empezar(page, modo, tramo) {
  await page.waitForFunction(() => window.CAMION_QA && CAMION_QA.G && CAMION_QA.G.world, null, { timeout: 60000 });
  await page.evaluate(({ modo, tramo }) => { const Q = CAMION_QA; Q.start(modo, tramo, true); Q.ui.show(null); if (Q.ui.clearOverlays) Q.ui.clearOverlays(); }, { modo, tramo });
  await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 20000 });
  await espera(500);
}
/* Antes de cada bloque Sofía vuelve a un piso firme y ancho, sin enemigos: se prueban los controles, no la suerte. */
async function firme(page) {
  await page.evaluate(() => { const G = CAMION_QA.G, P = G.P, W = G.world; G.godMode = true; W.foes.length = 0; W._bosses = null;
    if (!window.__casa) window.__casa = [P.x + 90, P.y]; P.x = window.__casa[0]; P.y = window.__casa[1]; P.vx = P.vy = 0; });
  await espera(120);
}

/* Espera a que se cumpla algo dentro de la página (sin tarjeta de video el juego corre más lento que el reloj). */
const hasta = async (page, fn, arg, ms = 7000) => { try { await page.waitForFunction(fn, arg, { timeout: ms, polling: 30 }); return true; } catch (e) { return false; } };

(async () => {
  const browser = await chromium.launch();
  const W = 915, H = 412;
  const nivel = async (extra) => { const p = await abrir(browser, 'Se_Me_Fue_El_Camion.html?qa=1', { width: W, height: H }, Object.assign({}, VISTAS, extra)); await empezar(p, 1, 0); return p; };

  async function niveles() {
  /* --- Niveles: palanca --- */
  let b;
  const p = await nivel({ 'camion-opt-relaxed': '1' });
  const casa = await caja(p, '#stickBase'), px = () => p.evaluate(() => CAMION_QA.G.P.x);
  const vx = () => p.evaluate(() => CAMION_QA.G.P.vx);
  check(casa.x < 90 && casa.y > H - 90, 'en reposo la palanca está en su esquina de siempre');
  await firme(p); await p.baja(1, 285, 265); b = await caja(p, '#stickBase');
  check(Math.hypot(b.x - 285, b.y - 265) < 4, 'al tocar lejos del círculo, la palanca va a donde cayó el dedo');
  const x0 = await px(); await p.mueve(1, 330, 265); await espera(420); await foto(p, 'palanca_flotante');
  check(await px() > x0 + 25, 'desde ahí mueve a Sofía a la derecha');
  await p.mueve(1, 395, 262); b = await caja(p, '#stickBase');
  check(b.x > 310 && Math.abs(395 - b.x) < b.r * 1.3, 'si el dedo se pasa del borde, la palanca lo sigue');
  await p.mueve(1, 395 - casa.r * 1.9, 262); await espera(380);
  check(await vx() < -20, 'y con menos de una palanca de recorrido ya da la vuelta');
  await p.mueve(1, 700, 262, 6); b = await caja(p, '#stickBase');
  check(b.x <= W * 0.46 + 1, 'nunca se va al lado de los botones');
  await firme(p); await p.sube(1); await espera(60); b = await caja(p, '#stickBase');
  check(Math.hypot(b.x - casa.x, b.y - casa.y) < 1, 'al soltar vuelve a su lugar');
  await espera(350); check(Math.abs(await vx()) < 40, 'y Sofía se detiene');
  await firme(p); await p.baja(1, casa.x + casa.r * 0.7, casa.y); await espera(300); b = await caja(p, '#stickBase');
  check(Math.hypot(b.x - casa.x, b.y - casa.y) < 1 && await vx() > 20, 'tocar el círculo donde está funciona como siempre'); await p.sube(1); await espera(250);
  await p.baja(1, 120, 60); b = await caja(p, '#stickBase'); check(Math.hypot(b.x - casa.x, b.y - casa.y) < 1, 'arriba, sobre los marcadores, no aparece la palanca'); await p.sube(1);

  /* --- Niveles: botones --- */
  const J = await caja(p, '.actionCluster .jump'), K = await caja(p, '.actionCluster .kick'), D = await caja(p, '.actionCluster .dash'), B = await caja(p, '.actionCluster .down'), C = await caja(p, '.actionCluster .cats');
  const hueco = (a, b, px) => { const d = Math.hypot(b.x - a.x, b.y - a.y); return [a.x + (b.x - a.x) * (a.r + px) / d, a.y + (b.y - a.y) * (a.r + px) / d]; };
  await firme(p); await p.baja(2, ...hueco(J, K, 1.5)); const h1 = (await apretados(p)).join(); await p.sube(2); await p.baja(2, ...hueco(K, J, 1.5)); const h2 = (await apretados(p)).join(); await p.sube(2);
  check(h1 === 'jump' && h2 === 'kick', 'un toque en el hueco entre SALTAR y PATEAR cuenta para el más cercano');
  await p.baja(2, J.x, J.y - J.r - 18); check((await apretados(p)).join() === 'jump', 'y apenas afuera de SALTAR también cuenta'); await p.sube(2);
  await p.baja(2, J.x - 120, 200); check((await apretados(p)).length === 0, 'un toque lejos de los botones no aprieta nada'); await p.sube(2);
  check((await apretados(p)).length === 0, 'y se suelta al levantar el dedo'); await espera(500);
  await firme(p); await p.baja(2, D.x, D.y); await p.mueve(2, K.x, K.y, 3); await p.mueve(2, J.x, J.y, 5);
  check((await apretados(p)).join() === 'jump', 'deslizar de DASH a SALTAR aprieta SALTAR y suelta lo demás'); await p.sube(2); await espera(300);
  await firme(p); await p.baja(2, J.x, J.y); await p.mueve(2, B.x, B.y, 5); const a1 = await apretados(p); await p.mueve(2, C.x, C.y, 5); const a2 = await apretados(p); await p.sube(2);
  check(!a1.includes('down') && !a2.includes('cats'), 'rozar BAJAR o GATAS al deslizar no los aprieta'); await espera(200);
  await firme(p); await p.baja(2, B.x, B.y); check((await apretados(p)).join() === 'down', 'BAJAR sigue respondiendo al toque directo'); await p.sube(2);
  await firme(p); await p.baja(1, 285, 265); await p.mueve(1, 330, 265); await p.baja(2, J.x, J.y); await espera(80);
  check((await apretados(p)).join() === 'jump' && await vx() > 5, 'los dos pulgares a la vez'); await p.sube(2); await p.sube(1);
  await p.evaluate(() => CAMION_QA.togglePause()); await espera(200); await p.baja(1, 285, 265); b = await caja(p, '#stickBase');
  check(Math.hypot(b.x - casa.x, b.y - casa.y) < 1 || b.r === 0, 'en pausa la palanca no aparece'); await p.sube(1);
  check(p.errores.length === 0, 'sin errores en los niveles ' + p.errores.slice(0, 2)); await p.context().close();

  }
  async function zurdo() {
  /* --- Zurdo --- */
  const z = await nivel({ 'camion-opt-lefty': '1' }), cz = await caja(z, '#stickBase'); await firme(z);
  await z.baja(1, 640, 265); const b = await caja(z, '#stickBase'); await z.mueve(1, 600, 265); await espera(300);
  check(cz.x > W - 90 && Math.hypot(b.x - 640, b.y - 265) < 4 && await z.evaluate(() => CAMION_QA.G.P.vx) < -20, 'zurdo: lo mismo, en espejo'); await z.sube(1); await z.context().close();

  }
  async function cross() {
  /* --- Cross --- */
  const c = await abrir(browser, 'Se_Me_Fue_El_Camion.html?qa=1', { width: W, height: H }, VISTAS); await empezar(c, 'motocross', 0);
  const g = await caja(c, '.crossMain .gas'), n = await caja(c, '.crossMain .dash');
  const sostiene = () => c.evaluate(() => ({ gas: CAMION_QA.input.held.gas, dash: CAMION_QA.input.held.dash }));
  await c.baja(3, g.x, g.y); const s1 = await sostiene(); await c.mueve(3, n.x, n.y, 5); const s2 = await sostiene(); await c.mueve(3, g.x, g.y, 5); const s3 = await sostiene(); await c.sube(3); const s4 = await sostiene();
  check(s1.gas && !s1.dash, 'Cross: ACELERAR responde'); check(s2.gas && s2.dash, 'Cross: pasar a NITRO no suelta el acelerador');
  check(s3.gas && !s3.dash, 'Cross: de regreso, sigue acelerando'); check(!s4.gas && !s4.dash, 'Cross: al levantar el dedo se suelta todo');
  await foto(c, 'cross'); check(c.errores.length === 0, 'sin errores en el Cross ' + c.errores.slice(0, 2)); await c.context().close();

  }
  async function calzada() {
  /* --- La Calzada: palanca solo de carriles, ACELERAR y TURBO --- */
  const k = await abrir(browser, 'Se_Me_Fue_El_Camion.html?qa=1', { width: W, height: H }, Object.assign({ 'camion-cinematic-calzada-seen': '1' }, VISTAS)); await empezar(k, 'calzada', 0);
  const calle = (l, nitro = 0) => k.evaluate(({ l, nitro }) => { const S = CAMION_QA.chase, P = S.P;      // calle vacía: se prueba el mando, no la suerte con el tráfico
    for (const a of [S.foes, S.projectiles, S.course.statics, S.course.triggers, S.course.gaps, S.course.traffic]) if (a) a.length = 0;
    P.lane = P.ly = l; P.hp = P.maxHp; P.nitro = nitro; P.boostT = 0; P.invT = 99; P.air = false; P.z = 0; P.v = 430; }, { l, nitro });
  const moto = () => k.evaluate(() => { const P = CAMION_QA.chase.P, h = CAMION_QA.input.held; return { l: P.lane, v: P.v, turbo: P.boostT > 0, gas: h.gas, dash: h.dash }; });
  const clases = (q) => k.evaluate((q) => document.querySelector(q).className, q);
  const riel = await k.evaluate(() => { const r = document.querySelector('#stickBase').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; });
  const A = await caja(k, '.chaseControls .gas'), T = await caja(k, '.chaseControls .dash'), PA = await caja(k, '.chaseControls .kick');
  check(riel.h > riel.w * 1.4 && riel.x < W * 0.2 && A.x > W * 0.75, 'Calzada: riel vertical a la izquierda, ACELERAR a la derecha');
  check(!(await k.evaluate(() => [...document.querySelectorAll('.actionCluster .ctl')].some((b) => b.offsetParent))), 'Calzada: los botones de los niveles no aparecen');
  // Sostener 0,45 s sí cruza otro carril: si la máquina va cargada y el dedo de la prueba se tardó de más, ese intento no cuenta.
  const empuja = async (l, dir, ms, pasos) => { for (let v = 0; ; v++) { await calle(l); const t = Date.now(); await k.baja(1, riel.x, riel.y);
    for (let i = 1; i <= pasos; i++) { await k.mueve(1, riel.x, riel.y + dir * riel.h * 0.34 * i / pasos, 1); await espera(Math.max(0, ms / pasos - 50)); }
    await k.sube(1); const tardo = Date.now() - t; await espera(120); if (tardo < 440 || v > 5) return (await moto()).l; } };
  for (const [n, ms, pasos] of [['rápido', 50, 1], ['lento', 330, 6]]) { const a = await empuja(2, -1, ms, pasos), b2 = await empuja(0, 1, ms, pasos); check(a === 1 && b2 === 1, `Calzada: un empujón ${n} cambia un solo carril, para arriba y para abajo (${2 - a} y ${b2})`); }
  await calle(1); await k.baja(1, riel.x, riel.y); await k.mueve(1, riel.x + 80, riel.y); await espera(300); let m = await moto();
  check(m.l === 1 && m.v < 470 && !m.gas, 'Calzada: mover la palanca a los lados no hace nada'); await k.sube(1);
  await calle(2); await k.baja(1, riel.x, riel.y); await k.mueve(1, riel.x, riel.y - riel.h * 0.34, 2);
  check(await hasta(k, () => CAMION_QA.chase.P.lane === 0), 'Calzada: sostenerla cruza hasta el otro lado'); await k.sube(1);
  await calle(1); await k.baja(1, riel.x, riel.y - riel.h * 0.36); check(await hasta(k, () => CAMION_QA.chase.P.lane === 0, null, 1500), 'Calzada: tocar la flecha de arriba cambia de carril sin deslizar'); await k.sube(1);
  await calle(1); await k.baja(1, 260, 260); await k.mueve(1, 260, 290, 2); await espera(60); await k.sube(1); await espera(60); const r2 = await caja(k, '#stickBase');
  check((await moto()).l === 2 && Math.abs(r2.x - riel.x) < 1, 'Calzada: sirve en todo su lado de la pantalla y el riel no se mueve');

  await calle(1); check(/pista/.test(await clases('.chaseControls .gas')), 'Calzada: ACELERAR late hasta que se usa');
  await k.baja(3, A.x, A.y); check(await hasta(k, () => CAMION_QA.chase.P.v > 780), 'Calzada: sostener ACELERAR llega a fondo'); await foto(k, 'calzada');
  m = await moto(); const l0 = m.l; await k.baja(1, riel.x, riel.y); await k.mueve(1, riel.x, riel.y + riel.h * 0.34, 2); await k.sube(1); await hasta(k, () => CAMION_QA.chase.P.lane === 2, null, 1500); m = await moto();
  check(m.l === 2 && m.gas, `Calzada: los dos pulgares a la vez, carril y acelerador (carril ${l0} → ${m.l}, gas ${m.gas})`); await k.sube(3);
  check(await hasta(k, () => { const v = CAMION_QA.chase.P.v; return v < 440 && v > 400; }), 'Calzada: al soltarlo baja sola a paso tranquilo'); check(!/pista/.test(await clases('.chaseControls .gas')), 'Calzada: y ya no late');
  await calle(1); await k.baja(3, W * 0.7, H * 0.5); check((await moto()).gas, 'Calzada: tocar un hueco del lado derecho también acelera'); await k.sube(3); check(!(await moto()).gas, 'Calzada: y se suelta al levantar el dedo');
  await calle(1, 0); await espera(80); check(!/ready/.test(await clases('.chaseControls .dash')), 'Calzada: sin latas, TURBO se ve apagado');
  await k.baja(3, T.x, T.y); await espera(120); check(!(await moto()).turbo, 'y no hace nada'); await k.sube(3);
  await calle(1, 100); await espera(80); check(/ready/.test(await clases('.chaseControls .dash')) && await k.evaluate(() => +document.querySelector('.chaseControls .dash').style.getPropertyValue('--n') === 1), 'Calzada: con latas se enciende y el aro marca lleno');
  await k.baja(3, A.x, A.y); await k.mueve(3, T.x, T.y, 4); await espera(80); m = await moto(); check(m.turbo && m.gas && m.dash, 'Calzada: deslizar de ACELERAR a TURBO lo prende sin soltar el acelerador');
  const lejos = [T.x, T.y - T.r - 40]; await k.mueve(3, ...lejos, 4); m = await moto(); check(m.gas && !m.dash, 'Calzada: salirse de TURBO lo suelta y sigue acelerando'); await k.sube(3); m = await moto(); check(!m.gas && !m.dash, 'Calzada: al levantar el dedo se suelta todo');
  await calle(1); await k.baja(3, PA.x, PA.y); check((await apretados(k)).join() === 'kick', 'Calzada: PATADA responde sola'); await k.sube(3);

  // Teclado: flechas y W/S para el carril, → acelera, ← frena, Shift es turbo.
  await calle(2); await k.keyboard.press('ArrowUp', { delay: 90 }); await espera(80); check((await moto()).l === 1, 'Calzada, teclado: ↑ sube un carril');
  await k.keyboard.down('ArrowRight'); check(await hasta(k, () => CAMION_QA.chase.P.v > 780), 'Calzada, teclado: → acelera'); check((await moto()).l === 1, 'y no cambia de carril'); await k.keyboard.up('ArrowRight');
  await calle(1, 100); await k.keyboard.press('ShiftLeft', { delay: 60 }); check(await hasta(k, () => CAMION_QA.chase.P.boostT > 0, null, 1500), 'Calzada, teclado: Shift es TURBO');
  // Mando: la palanca solo cambia de carril, RT o A aceleran, B es turbo.
  await k.evaluate(() => { const g = window.__g = { connected: true, index: 0, id: 'prueba', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [g]; });
  const boton = (i, v) => k.evaluate(({ i, v }) => { __g.buttons[i].value = v; __g.buttons[i].pressed = v > 0.5; }, { i, v }), palanca = (x, y) => k.evaluate(({ x, y }) => { __g.axes[0] = x; __g.axes[1] = y; }, { x, y });
  await calle(0); for (const y of [0.2, 0.4, 0.55, 0.8, 1]) { await palanca(0, y); await espera(30); } await palanca(0, 0); await espera(100); check((await moto()).l === 1, 'Calzada, mando: bajar la palanca cambia un solo carril');
  await palanca(1, 0); await espera(250); m = await moto(); check(m.l === 1 && m.v < 470, `Calzada, mando: a los lados no hace nada (carril ${m.l}, ${Math.round(m.v)} u/s)`); await palanca(0, 0);
  await boton(7, 1); check(await hasta(k, () => CAMION_QA.chase.P.v > 780), 'Calzada, mando: RT acelera'); await boton(7, 0); await calle(1, 100); await boton(1, 1); check(await hasta(k, () => CAMION_QA.chase.P.boostT > 0, null, 1500), 'Calzada, mando: B es TURBO'); await boton(1, 0);
  check(k.errores.length === 0, 'sin errores en la Calzada ' + k.errores.slice(0, 2)); await k.context().close();
  const kz = await abrir(browser, 'Se_Me_Fue_El_Camion.html?qa=1', { width: 412, height: 915 }, Object.assign({ 'camion-cinematic-calzada-seen': '1', 'camion-opt-lefty': '1' }, VISTAS)); await empezar(kz, 'calzada', 0);
  const zr = await caja(kz, '#stickBase'), za = await caja(kz, '.chaseControls .gas'); check(zr.x > 412 * 0.7 && za.x < 412 * 0.4, 'Calzada: zurdo y parado, en espejo');
  await kz.baja(3, za.x, za.y); check(await kz.evaluate(() => CAMION_QA.input.held.gas), 'Calzada: y ACELERAR responde ahí'); await kz.sube(3); await foto(kz, 'calzada_zurdo'); await kz.context().close();
  }
  async function zona() {
  /* --- Zona Cero --- */
  const q = await abrir(browser, 'zona_cero.html', { width: W, height: H }, {});
  await q.waitForFunction(() => { const s = document.getElementById('start'); return s && !s.disabled; }, null, { timeout: 60000 }); await espera(1200);
  await q.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => /EMPEZAR|JUGAR|INICIAR/i.test(e.textContent) && e.offsetParent); (x || document.getElementById('start')).click(); }); await espera(1500);
  const qc = await caja(q, '#stick'); await q.baja(1, 250, 250); let qb = await caja(q, '#stick'); await q.mueve(1, 290, 250); const eng = await q.evaluate(() => document.getElementById('stick').classList.contains('engaged')); await espera(200); await foto(q, 'zona_cero'); await q.sube(1); await espera(60); const qd = await caja(q, '#stick');
  check(Math.hypot(qb.x - 250, qb.y - 250) < 4 && eng, 'Zona Cero: la palanca va al dedo'); check(Math.hypot(qd.x - qc.x, qd.y - qc.y) < 1, 'Zona Cero: y regresa a su lugar');
  check(q.errores.length === 0, 'sin errores en Zona Cero ' + q.errores.slice(0, 2)); await q.context().close();
  }
  async function puente() {
  /* --- Puente Grande --- */
  const g = await abrir(browser, 'puente_grande_sobrevive.html?qa=1', { width: W, height: H }, {});
  await g.waitForFunction(() => window.PUENTE_QA && PG_UI && Atlas.ready, null, { timeout: 60000 });
  const boton = async (h, i = 0) => { const c = await g.evaluate(({ h, i }) => { const b = document.querySelectorAll(`#panel [data-h="${h}"]`)[i]; if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, { h, i }); return c; };
  const toca = async (id, x, y) => { await g.baja(id, x, y); await espera(30); await g.sube(id); await espera(60); }, elige = async (h, i) => { const c = await boton(h, i); if (c) await toca(9, ...c); return !!c; };
  const est = () => g.evaluate(() => ({ e: GAME.state, x: P.x, y: P.y, eje: MANDO.direccion(), on: MANDO.palanca.on, bx: MANDO.palanca.bx, by: MANDO.palanca.by, golpes: window.__n || 0, dash: P.dashId, dx: P.dashX, dy: P.dashY, vista: +getComputedStyle(document.getElementById('palanca')).opacity }));
  const limpia = () => g.evaluate(() => { PUENTE_QA.god(true); enemies.length = 0; enemyShots.length = 0; arenaProps.length = 0; GAME.spawnT = -1e9; P.x = ARENA.w / 2; P.y = ARENA.h / 2; P.dashCd = 0; P.meleeCd = 0; });
  check(await elige('jugar') && (await est()).e === 'PLAY', 'Puente Grande: JUGAR con el dedo'); await limpia(); await espera(260); let e = await est(); check(!e.on && e.vista < 0.5, 'Puente Grande: en reposo la palanca apenas se asoma');
  await g.evaluate(() => { const f = performMeleeAttack; window.__n = 0; performMeleeAttack = (k) => { const v = f(k); if (v) window.__n++; return v; }; });
  await g.baja(1, 330, 210); e = await est(); check(e.on && Math.hypot(e.bx - 330, e.by - 210) < 3, 'Puente Grande: la palanca nace donde cae el pulgar'); const x0 = e.x; await g.mueve(1, 362, 210); await espera(350); e = await est(); check(e.eje[0] > 0.95 && e.x > x0 + 25, 'Puente Grande: con media palanca ya corre a fondo');
  await g.mueve(1, 470, 200); await g.mueve(1, 410, 200, 2); e = await est(); check(e.eje[0] < -0.5, 'Puente Grande: la palanca sigue al dedo y da la vuelta enseguida');
  const Go = await caja(g, '#btn-punch'), Pa = await caja(g, '#btn-kick'), Es = await caja(g, '#btn-dash'), Pz = await caja(g, '#btn-pausa');
  check([Go, Pa, Es].every((b) => b.r * 2 >= 64) && Pz.r * 2 >= 44 && Math.hypot(Go.x - Pa.x, Go.y - Pa.y) - Go.r - Pa.r > 4 && Math.hypot(Go.x - Es.x, Go.y - Es.y) - Go.r - Es.r > 4, 'Puente Grande: botones grandes y sin encimarse');
  await limpia(); await g.evaluate(() => { const c = PUENTE_QA.spawn('cjng', 40); const m = enemies[enemies.length - 1]; m.x = P.x + 40; m.y = P.y; m.hp = m.maxHp = 1e6; m.spd = 0; m.kbx = 0; }); await g.mueve(1, 410, 200, 1); await g.sube(1); await g.evaluate(() => { window.__n = 0; });
  await g.baja(1, 200, 300); await g.baja(2, Go.x + 6, Go.y); const pego = await hasta(g, () => window.__n >= 3 && MANDO.palanca.on, null, 9000); check(pego, 'Puente Grande: GOLPE sostenido sigue pegando y la palanca no se suelta'); await foto(g, 'puente_grande');
  await limpia(); let d0 = (await est()).dash; await g.mueve(2, Es.x, Es.y, 6); check(await hasta(g, (n) => P.dashId > n, d0, 1500), 'Puente Grande: rodar el pulgar de GOLPE a ESQUIVA esquiva'); await g.sube(2);
  await limpia(); await espera(250); d0 = (await est()).dash; await g.baja(2, 560, 170); await g.mueve(2, 560, 118, 2); check(await hasta(g, (n) => P.dashId > n && P.dashY < -0.95, d0, 1500), 'Puente Grande: deslizar el pulgar libre hacia arriba esquiva hacia arriba, derecho'); await g.sube(2);
  await limpia(); d0 = (await est()).dash; await g.evaluate(() => { P.dashCd = 5; }); await toca(2, Es.x, Es.y); check(await hasta(g, (n) => P.dashId > n, d0, 1500), 'Puente Grande: ESQUIVA apretada un instante antes también sale');
  await toca(2, Pz.x, Pz.y); e = await est(); check(e.e === 'PAUSE' && !e.on, 'Puente Grande: PAUSA responde con el otro pulgar en la palanca'); await g.sube(1); check(await boton('seguir') && await elige('salir') && (await est()).e === 'PAUSE', 'Puente Grande: SALIR en pausa pregunta antes'); await foto(g, 'puente_pausa');
  await elige('seguir'); check((await est()).e === 'PLAY', 'Puente Grande: SEGUIR reanuda'); check(await g.evaluate(() => PG_ATRAS() && GAME.state === 'PAUSE' && PG_ATRAS() && GAME.state === 'PLAY'), 'Puente Grande: ATRÁS del teléfono pausa y reanuda');
  await limpia(); await g.evaluate(() => PUENTE_QA.levelup()); for (let i = 0; i < 2; i++) await toca(2, Pa.x, Pa.y); check((await est()).e === 'LEVELUP', 'Puente Grande: venir apretando PATADA no escoge carta'); await espera(500); await toca(2, W / 2, 24); check((await est()).e === 'LEVELUP', 'Puente Grande: tocar fuera de las cartas tampoco'); await foto(g, 'puente_nivel');
  await elige('carta', 1); check((await est()).e === 'PLAY', 'Puente Grande: tocar la carta la escoge');
  await limpia(); await g.evaluate(() => { GAME.coins = 60; GAME.state = 'SHOP'; }); await espera(620); await elige('compra', 0); const compra = await g.evaluate(() => [GAME.coins, GAME.shopLevels.damage]); check(compra[0] < 60 && compra[1] >= 1, 'Puente Grande: la tienda cobra y entrega (' + compra + ')'); await foto(g, 'puente_tienda'); await elige('seguir'); check((await est()).e === 'PLAY', 'Puente Grande: SEGUIR cierra la tienda');
  await g.evaluate(() => PUENTE_QA.finish(false)); await espera(120); await elige('otra'); check((await est()).e === 'OVER', 'Puente Grande: el final no se brinca con el toque de la pelea'); await espera(850); await foto(g, 'puente_final'); await elige('otra'); check((await est()).e === 'PLAY', 'Puente Grande: OTRA VEZ empieza de inmediato');
  await g.evaluate(() => { window.__p = { connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.__p]; }); await limpia(); await g.evaluate(() => { __p.axes[1] = -0.9; }); await espera(200); const yo = (await est()).y; await espera(250); check((await est()).y < yo - 8 && await g.evaluate(() => document.body.classList.contains('con-mando') && getComputedStyle(document.getElementById('combat-controls')).display === 'none'), 'Puente Grande: con mando se mueve y los botones de pantalla se esconden');
  await g.evaluate(() => { __p.axes[1] = 0; __p.buttons[9].pressed = true; }); check(await hasta(g, () => GAME.state === 'PAUSE', null, 1500), 'Puente Grande: START pausa'); await g.evaluate(() => { __p.buttons[9].pressed = false; }); await espera(150); await g.evaluate(() => { __p.buttons[0].pressed = true; }); check(await hasta(g, () => GAME.state === 'PLAY', null, 1500), 'Puente Grande: A en SEGUIR reanuda');
  check(g.errores.length === 0, 'sin errores en Puente Grande ' + g.errores.slice(0, 2)); await g.context().close();
  const gz = await abrir(browser, 'puente_grande_sobrevive.html?qa=1&zurdos=1', { width: 844, height: 390 }, {}); await gz.waitForFunction(() => window.PUENTE_QA && PG_UI, null, { timeout: 60000 }); await gz.evaluate(() => { startRun(); PUENTE_QA.god(true); }); await espera(200);
  const zg = await caja(gz, '#btn-punch'); await gz.baja(1, 700, 300); await gz.mueve(1, 670, 300); check(zg.x < 120 && await gz.evaluate(() => MANDO.direccion()[0] < -0.9 && PG_UI.cajas().W > 0), 'Puente Grande, zurdo: en espejo'); await foto(gz, 'puente_zurdo'); await gz.context().close();
  /* Dentro del juego: VOLVER no estorba, perder enseña el resultado y salir vuelve al menú. */
  const j = await abrir(browser, 'Se_Me_Fue_El_Camion.html?qa=1', { width: W, height: H }, VISTAS); await j.waitForFunction(() => window.CAMION_QA && CAMION_QA.G && CAMION_QA.G.world && CAMION.IntegratedSurvive, null, { timeout: 60000 });
  await j.evaluate(() => CAMION_QA.start('puente_grande')); const dentro = () => j.frames().find((x) => /puente_grande/.test(x.url())); const cargo = await hasta(j, () => document.body.classList.contains('surviveOn') && document.getElementById('surviveBack').hidden, null, 30000); check(cargo, 'Puente Grande dentro del juego: carga y VOLVER ya no tapa la vida');
  const f = dentro(); await f.waitForFunction(() => PG_UI && GAME.state === 'TITLE'); await f.evaluate(() => { startRun(); endRun(false); }); await espera(300); check(await j.evaluate(() => !document.getElementById('survivePanel').hidden) && await f.evaluate(() => GAME.state === 'OVER' && !document.getElementById('panel').hidden), 'Puente Grande dentro del juego: al perder se ve el resultado, no se cierra');
  await espera(800); await foto(j, 'puente_dentro'); await f.evaluate(() => document.querySelector('#panel [data-h="salir"]').click()); check(await hasta(j, () => document.getElementById('survivePanel').hidden && !document.body.classList.contains('surviveOn'), null, 4000), 'Puente Grande dentro del juego: SALIR A MISIONES vuelve al menú');
  check(j.errores.length === 0, 'sin errores al abrir y cerrar Puente Grande ' + j.errores.slice(0, 2)); await j.context().close();
  }
  await Promise.all([niveles().then(zurdo).then(cross), calzada().then(zona), puente()]);      // tres filas a la vez
  await browser.close();
  console.log(`\n${ok} bien, ${bad} mal`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
