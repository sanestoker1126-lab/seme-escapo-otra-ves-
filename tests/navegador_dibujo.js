/* ¡Se me fue el camión! — quién dibuja y que se vea igual, en Chromium (V116.4.0). Tarda alrededor de un minuto.
   Uso:  node tests/navegador_dibujo.js            (necesita Playwright con Chromium; no abre ningún puerto)
   En un teléfono Android el lienzo lo dibuja el procesador (js/app/lienzo.js): la gráfica del teléfono dejaba cuadritos negros
   y de colores al guardar y releer la imagen a medio cuadro. Cuida que:
   · en Android dibuje el procesador en el juego y en Puente Grande, en lo demás la gráfica, y que la opción mande;
   · lo que sale sea lo mismo por los dos caminos: ni huecos entre pedazos, ni rayas, ni cosas corridas de lugar;
   · con Puente Grande abierto el juego principal descanse y suelte su memoria;
   · caminando, las cuentas de memoria no crezcan sin fin. */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Telefono) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
let ok = 0, bad = 0;
function check(cond, msg) { if (cond) { ok++; console.log('✓ ' + msg); } else { bad++; console.log('✗ ' + msg); } }

async function abrir(browser, url, { ua, guardado = {}, dsf = 1, viewport = { width: 919, height: 432 } } = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport, deviceScaleFactor: dsf, hasTouch: true, isMobile: dsf > 1, serviceWorkers: 'block' }, ua ? { userAgent: ua } : {}));
  await ctx.addInitScript((g) => { Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 8, configurable: true }); try { for (const k in g) if (localStorage.getItem(k) === null) localStorage.setItem(k, g[k]); } catch (e) { /* about:blank */ } },
    Object.assign({ 'camion-opt-cinematics': 'false', 'camion-puente-grande-arrival': '1' }, guardado));
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url()), f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (u.hostname !== 'game.local' || !f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' } });
  });
  const page = await ctx.newPage(); page.errores = []; page.on('pageerror', (e) => page.errores.push(String(e && e.message || e)));
  await page.goto('https://game.local/' + url); return page;
}
const JUEGO = 'Se_Me_Fue_El_Camion.html?qa=1&manual=1', PUENTE = 'puente_grande_sobrevive.html?qa=1';
const juegoListo = (p) => p.waitForFunction(() => window.CAMION_QA && window.CAMION_QA.G, null, { timeout: 60000 });
const puenteListo = (p) => p.waitForFunction(() => window.PUENTE_QA && Atlas.ready, null, { timeout: 60000 });

/* Compara dos cuadros del mismo tamaño sin contar la luz pareja: la calidad máxima de la gráfica lleva encima un velo y brillos
   grandes que el camino ligero no pinta. Por cuadritos de 16 × 16 se quita el tono medio de cada uno, y queda la forma:
   `forma`, cuánto cambian los detalles (0 a 255); `huecos`, cuadritos que salieron negros o de otro color; `raya`, el renglón o la
   columna que más se aparta de sus vecinos con el procesador y no con la gráfica (una unión mal cerrada entre dos pedazos). */
function compara(a, b) {
  if (a.w !== b.w || a.h !== b.h) return { forma: 999, huecos: 999, raya: 999 };
  const W = a.w, H = a.h, A = Buffer.from(a.px, 'base64'), B = Buffer.from(b.px, 'base64'), N = 16; let s = 0, huecos = 0;
  for (let by = 0; by + N <= H; by += N) for (let bx = 0; bx + N <= W; bx += N) {
    const m = [0, 0, 0]; for (let y = by; y < by + N; y++) for (let x = bx; x < bx + N; x++) for (let c = 0, i = (y * W + x) * 3; c < 3; c++) m[c] += A[i + c] - B[i + c];
    for (let c = 0; c < 3; c++) m[c] /= N * N; if (Math.abs(m[0]) + Math.abs(m[1]) + Math.abs(m[2]) > 260) huecos++;
    for (let y = by; y < by + N; y++) for (let x = bx; x < bx + N; x++) for (let c = 0, i = (y * W + x) * 3; c < 3; c++) s += Math.abs(A[i + c] - B[i + c] - m[c]);
  }
  // Solo cuenta donde los dos vecinos se parecen entre sí, y si eso pasa en la quinta parte del renglón: ahí una raya se ve; en el
  // filo de un piso o en un barandal el cambio es del dibujo, que con el procesador sale más nítido.
  const lineas = (P, n, m, salto, paso) => { const v = new Float64Array(n); for (let i = 2; i < n - 2; i++) { let t = 0, k = 0; for (let j = 0; j < m; j++) { const o = (i * salto + j * paso) * 3, u = o - 2 * salto * 3, d = o + 2 * salto * 3; let igual = 0, e = 0;
    for (let c = 0; c < 3; c++) { igual += Math.abs(P[u + c] - P[d + c]); e += Math.abs(P[o + c] - (P[u + c] + P[d + c]) / 2); } if (igual < 18) { t += e / 3; k++; } } v[i] = k > m / 5 ? t / k : 0; } return v; };
  const mas = (n, m, salto, paso) => { const x = lineas(A, n, m, salto, paso), y = lineas(B, n, m, salto, paso); let r = 0; for (let i = 2; i < n - 2; i++) r = Math.max(r, y[i] - Math.max(x[i - 1], x[i], x[i + 1])); return r; };
  return { forma: s / (W * H * 3), huecos, raya: Math.max(mas(H, W, W, 1), mas(W, H, 1, W)) };
}
const dice = (d) => `(detalle ${d.forma.toFixed(1)} de 255, ${d.huecos} huecos, rayas ${d.raya.toFixed(1)})`;
const cuadro = `(id) => { const c = document.getElementById(id), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(c.width * c.height * 3); for (let i = 0, j = 0; i < d.length; i += 4) { o[j++] = d[i]; o[j++] = d[i + 1]; o[j++] = d[i + 2]; } let t = ''; for (let i = 0; i < o.length; i += 32768) t += String.fromCharCode.apply(null, o.subarray(i, i + 32768)); return { w: c.width, h: c.height, px: btoa(t) }; }`;

(async () => {
  const browser = await chromium.launch();
  /* ---------- quién dibuja ---------- */
  await Promise.all([['Android', ANDROID, {}, true], ['una computadora', null, {}, false], ['Android con la opción en gráfica', ANDROID, { 'camion-opt-dibujo': 'grafica' }, false], ['una computadora con la opción en procesador', null, { 'camion-opt-dibujo': 'procesador' }, true]].map(async ([n, ua, guardado, espera]) => {
    const j = await abrir(browser, JUEGO, { ua, guardado, dsf: 2.5 }); await juegoListo(j);
    const a = await j.evaluate(() => [CAMION.Lienzo.procesador, !!document.getElementById('game').getContext('2d').getContextAttributes().willReadFrequently]); await j.context().close();
    const p = await abrir(browser, PUENTE, { ua, guardado, dsf: 2.5 }); await puenteListo(p);
    const b = await p.evaluate(() => [PG_PROC, !!CV.getContext('2d').getContextAttributes().willReadFrequently, !!PG_RITMO]); await p.context().close();
    check(a.concat(b).every((v) => v === espera), `en ${n} dibuja ${espera ? 'el procesador' : 'la gráfica'}, en el juego y en Puente Grande`);
  }));

  /* ---------- la opción del menú ---------- */
  { const p = await abrir(browser, JUEGO, { ua: ANDROID, dsf: 2.5 }); await juegoListo(p);
    const r = await p.evaluate(() => { const b = document.querySelector('[data-opt="dibujo"]'), v = [localStorage.getItem('camion-opt-dibujo'), b && b.textContent]; if (b) b.click(); return [...v, localStorage.getItem('camion-opt-dibujo'), b && b.textContent]; });
    check(!!r[1] && r[1] !== r[3] && ['procesador', 'grafica'].includes(r[2]), `Opciones trae «Dibujo del juego» y lo recuerda (${r[1] && r[1].trim()} → ${r[3] && r[3].trim()})`); await p.context().close(); }

  /* ---------- el juego, igual por los dos caminos ---------- */
  { const lista = [[0, 0], [1, 0], [1, 2], [1, 7], [1, 12], [2, 1], [3, 0], [4, 0]], fotos = {}, errores = [];
    await Promise.all(['grafica', 'procesador'].map(async (quien) => { const p = await abrir(browser, JUEGO + '&dibujo=' + quien); await juegoListo(p); fotos[quien] = [];
      for (const [m, t] of lista) fotos[quien].push(await p.evaluate(async ({ m, t, f }) => { const Q = CAMION_QA; Q.opt.cinematics = false; Q.start(m, t, true); Q.ui.show(null); Q.R.setQuality(1); Q.step(90, {}); for (let i = 0; i < 18; i++) { Q.draw(); await new Promise((r) => setTimeout(r, 60)); } Q.draw(); return eval(f)('game'); }, { m, t, f: cuadro }));
      errores.push(...p.errores); await p.context().close(); }));
    lista.forEach(([m, t], i) => { const d = compara(fotos.grafica[i], fotos.procesador[i]); check(d.forma < 8 && d.huecos < 3 && d.raya < 12, `misión ${m}, tramo ${t}: sale lo mismo con el procesador ${dice(d)}`); });
    check(!errores.length, 'sin errores en los dos caminos' + (errores.length ? ': ' + errores[0] : '')); }

  /* ---------- Puente Grande, igual por los dos caminos ---------- */
  { const lugares = [['cartel', 480, 120], ['cartel', 1400, 300], ['cartel', 2700, 480], ['cartel', 3140, 60], ['ash', 700, 200], ['ash', 1700, 500]], fotos = {}, errores = [];
    await Promise.all(['grafica', 'procesador'].map(async (quien) => { const p = await abrir(browser, PUENTE + '&dibujo=' + quien, { viewport: { width: 960, height: 451 } }); await puenteListo(p); fotos[quien] = [];
      for (const [modo, x, y] of lugares) fotos[quien].push(await p.evaluate(async ({ modo, x, y, f }) => { window.requestAnimationFrame = () => 0; ADAPTIVE.enabled = false; ADAPTIVE.quality = 1; resize(); GAME.mode = modo; PUENTE_QA.seed(5); startRun(); GAME.mode = modo; PUENTE_QA.god(true);
        P.x = x; P.y = y; for (let i = 0; i < 200; i++) { P.x = x; P.y = y; update(1); if (GAME.state !== 'PLAY') GAME.state = 'PLAY'; } GAME.shake = 0; GAME.flash = 0; fx.length = 0; pops.length = 0; for (let i = 0; i < 7; i++) { draw(); await new Promise((r) => setTimeout(r, 20)); } return eval(f)('game'); }, { modo, x, y, f: cuadro }));
      errores.push(...p.errores); await p.context().close(); }));
    lugares.forEach(([modo, x], i) => { const d = compara(fotos.grafica[i], fotos.procesador[i]); check(d.forma < 3 && d.huecos < 1 && d.raya < 10, `Puente Grande, ${modo === 'ash' ? 'Asilo' : 'calle'} en ${x}: sale lo mismo con el procesador ${dice(d)}`); });
    check(!errores.length, 'Puente Grande sin errores en los dos caminos' + (errores.length ? ': ' + errores[0] : '')); }

  /* ---------- memoria caminando, y descanso del juego principal ---------- */
  { const p = await abrir(browser, 'Se_Me_Fue_El_Camion.html?qa=1', { ua: ANDROID, dsf: 2.5 }); await juegoListo(p);
    await p.evaluate(() => { const R = CAMION.Render, d = R.draw; window.dibujos = 0; R.draw = function () { window.dibujos++; return d.apply(this, arguments); }; CAMION_QA.start(1, 0, true); });
    await p.keyboard.down('ArrowRight'); for (let i = 0; i < 7; i++) { await p.keyboard.down('Space'); await p.waitForTimeout(250); await p.keyboard.up('Space'); await p.waitForTimeout(450); } await p.keyboard.up('ArrowRight');
    const m = await p.evaluate(() => ({ L: CAMION.Lienzo.medidas(), n: window.dibujos, c: CAMION_QA.R.metrics() })); check(m.n > 60 && m.L.mb > 1 && m.L.mb < 96 && m.L.mapasMB <= 210, `corriendo de verdad: ${m.n} cuadros a ${m.c.width}×${m.c.height}, ${m.L.mb} MB de copias y ${m.L.mapasMB} de pinturas`);
    await p.evaluate(() => { CAMION_QA.menu(); CAMION_QA.start('puente_grande', 0, true); }); await p.waitForTimeout(2500);
    const a = await p.evaluate(() => ({ L: CAMION.Lienzo.medidas(), n: window.dibujos })); await p.waitForTimeout(1500); const n = await p.evaluate(() => window.dibujos), f = p.frames().find((x) => /puente_grande/.test(x.url()));
    check(n === a.n && a.L.mb === 0 && a.L.mapasMB < m.L.mapasMB, `con Puente Grande abierto el juego principal no dibuja y soltó su memoria (${m.L.mb + m.L.mapasMB | 0} → ${a.L.mb + a.L.mapasMB | 0} MB)`);
    check(!!f && await f.evaluate(() => PG_PROC && CV.width > 300), 'y Puente Grande también lo dibuja el procesador');
    await p.evaluate(() => { CAMION.IntegratedSurvive.close(); CAMION_QA.start(1, 1, true); }); await p.waitForTimeout(2200); const v = await p.evaluate(() => ({ s: CAMION_QA.G.state, n: window.dibujos, mb: CAMION.Lienzo.medidas().mb }));
    check(v.s === 'playing' && v.n > n + 30 && v.mb > 0, 'al volver, la ciudad corre otra vez'); check(!p.errores.length, 'sin errores al ir y volver' + (p.errores.length ? ': ' + p.errores[0] : '')); await p.context().close(); }

  await browser.close(); console.log(`navegador_dibujo: ${ok} bien, ${bad} mal`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
