/* ¡Se me fue el camión! — controles táctiles en Chromium, con toques de verdad (V116.3). Tarda menos de un minuto.
   Uso:  node tests/navegador_controles.js [carpeta-capturas]     (necesita Playwright con Chromium; no abre ningún puerto)
   Cuida lo que se arregló en la V116.3:
   · la palanca responde en toda su mitad de la pantalla, sigue al dedo y al soltar vuelve a su lugar;
   · un toque en el hueco entre dos botones cuenta para el más cercano;
   · deslizar el pulgar aprieta el botón siguiente, menos BAJAR y GATAS; en Cross no suelta el acelerador;
   · en reposo nada se movió de lugar, con un panel abierto no pasa nada y el modo zurdo funciona en espejo;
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
  const manda = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...puntos].map(([id, p]) => ({ id, x: p[0], y: p[1], radiusX: 6, radiusY: 6, force: 1 })) });
  page.baja = async (id, x, y) => { puntos.set(id, [x, y]); await manda('touchStart'); };
  page.mueve = async (id, x, y, pasos = 4) => { const [x0, y0] = puntos.get(id); for (let i = 1; i <= pasos; i++) { puntos.set(id, [x0 + (x - x0) * i / pasos, y0 + (y - y0) * i / pasos]); await manda('touchMove'); } await espera(50); };   // el navegador junta los movimientos y los entrega en el cuadro siguiente
  page.sube = async (id) => { puntos.delete(id); await manda('touchEnd'); };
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

(async () => {
  const browser = await chromium.launch();
  const W = 915, H = 412;
  const nivel = async (extra) => { const p = await abrir(browser, 'Se_Me_Fue_El_Camion.html?qa=1', { width: W, height: H }, Object.assign({}, VISTAS, extra)); await empezar(p, 1, 0); return p; };

  /* --- Niveles: palanca --- */
  const p = await nivel({ 'camion-opt-relaxed': '1' });
  const casa = await caja(p, '#stickBase'), px = () => p.evaluate(() => CAMION_QA.G.P.x);
  const vx = () => p.evaluate(() => CAMION_QA.G.P.vx);
  check(casa.x < 90 && casa.y > H - 90, 'en reposo la palanca está en su esquina de siempre');
  await firme(p); await p.baja(1, 285, 265); let b = await caja(p, '#stickBase');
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

  /* --- Zurdo --- */
  const z = await nivel({ 'camion-opt-lefty': '1' }), cz = await caja(z, '#stickBase'); await firme(z);
  await z.baja(1, 640, 265); b = await caja(z, '#stickBase'); await z.mueve(1, 600, 265); await espera(300);
  check(cz.x > W - 90 && Math.hypot(b.x - 640, b.y - 265) < 4 && await z.evaluate(() => CAMION_QA.G.P.vx) < -20, 'zurdo: lo mismo, en espejo'); await z.sube(1); await z.context().close();

  /* --- Cross --- */
  const c = await abrir(browser, 'Se_Me_Fue_El_Camion.html?qa=1', { width: W, height: H }, VISTAS); await empezar(c, 'motocross', 0);
  const g = await caja(c, '.crossMain .gas'), n = await caja(c, '.crossMain .dash');
  const sostiene = () => c.evaluate(() => ({ gas: CAMION_QA.input.held.gas, dash: CAMION_QA.input.held.dash }));
  await c.baja(3, g.x, g.y); const s1 = await sostiene(); await c.mueve(3, n.x, n.y, 5); const s2 = await sostiene(); await c.mueve(3, g.x, g.y, 5); const s3 = await sostiene(); await c.sube(3); const s4 = await sostiene();
  check(s1.gas && !s1.dash, 'Cross: ACELERAR responde'); check(s2.gas && s2.dash, 'Cross: pasar a NITRO no suelta el acelerador');
  check(s3.gas && !s3.dash, 'Cross: de regreso, sigue acelerando'); check(!s4.gas && !s4.dash, 'Cross: al levantar el dedo se suelta todo');
  await foto(c, 'cross'); check(c.errores.length === 0, 'sin errores en el Cross ' + c.errores.slice(0, 2)); await c.context().close();

  /* --- Zona Cero --- */
  const q = await abrir(browser, 'zona_cero.html', { width: W, height: H }, {});
  await q.waitForFunction(() => { const s = document.getElementById('start'); return s && !s.disabled; }, null, { timeout: 60000 }); await espera(1200);
  await q.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => /EMPEZAR|JUGAR|INICIAR/i.test(e.textContent) && e.offsetParent); (x || document.getElementById('start')).click(); }); await espera(1500);
  const qc = await caja(q, '#stick'); await q.baja(1, 250, 250); let qb = await caja(q, '#stick'); await q.mueve(1, 290, 250); const eng = await q.evaluate(() => document.getElementById('stick').classList.contains('engaged')); await espera(200); await foto(q, 'zona_cero'); await q.sube(1); await espera(60); const qd = await caja(q, '#stick');
  check(Math.hypot(qb.x - 250, qb.y - 250) < 4 && eng, 'Zona Cero: la palanca va al dedo'); check(Math.hypot(qd.x - qc.x, qd.y - qc.y) < 1, 'Zona Cero: y regresa a su lugar');
  check(q.errores.length === 0, 'sin errores en Zona Cero ' + q.errores.slice(0, 2));
  await browser.close();
  console.log(`\n${ok} bien, ${bad} mal`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
