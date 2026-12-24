/* ¡Se me fue el camión! — el menú de Sofía: Zona Cero en Chromium, dentro del juego real y con toques de verdad (V116.3).
   Uso:  node tests/navegador_zona_cero.js [carpeta-capturas]     (necesita Playwright con Chromium; no abre ningún puerto)
   Cuida lo que se rehízo en la V116.3:
   · todo cabe en una pantalla y sin recorrer nada: las siete zonas, los cinco modos y ENTRAR, en seis tamaños, sin textos
     cortados ni cosas encimadas entre sí o con el botón de volver;
   · tocar otra zona la elige, tocar la elegida entra y deslizar cambia; las siete están abiertas (V116.4) y, si se piden los
     candados de la historia, la cerrada dice qué falta;
   · jugando no hay nada del menú ni el botón de volver encima; en pausa, reiniciar o salir piden un segundo toque;
   · el botón ATRÁS del teléfono, el teclado y el mando hacen lo mismo que los dedos;
   · «Solo a golpes»: el botón grande golpea;
   · con el menú quieto la calle no se dibuja detrás. */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(process.env.ARBOL || path.join(__dirname, '..')), CAP = process.argv[2] || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let ok = 0, bad = 0;
function check(cond, msg) { if (cond) { ok++; console.log('✓ ' + msg); } else { bad++; console.log('✗ ' + msg); } }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const AVANCE = JSON.stringify({ unlocked: 5, completed: [true, true, true, true, false, false, false], best: [4350, 5120, 6480, 7010, 0, 0, 0], bosses: [true, true, true, true, false, false, false],
  secrets: [[true, true, true], [true, false, true], [false, true, false], [false, false, false], [true, false, false], [false, false, false], [false, false, false]],
  challenges: [true, true, false, true, false, false, false], medals: [3, 2, 1, 0, 0, 0, 0],
  modes: { survival: { bestTime: 312, bestWave: 9, bestScore: 15400 }, timeattack: { best: [31, 0, 58, 0, 0, 0, 0], bestScore: 5100 }, melee: { bestScore: 3900, bestKills: 41, bestTime: 88 } } });

async function abrir(browser, w, h, movil, avance = AVANCE, candados = false) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: movil, isMobile: movil, serviceWorkers: 'block' });
  await ctx.addInitScript((g) => { try { for (const k in g) if (localStorage.getItem(k) === null) localStorage.setItem(k, g[k]); } catch (e) { /* about:blank */ } },
    { 'camion-cinematic-seen': '1', 'camion-opt-cinematics': '0', 'camion-zona-cero-anunciado': '1', 'sofia-zona-cero-v16-progress': avance });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url()), f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (u.hostname !== 'game.local' || !f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' } });
  });
  const page = await ctx.newPage();
  page.errores = []; page.on('pageerror', (e) => page.errores.push(String(e && e.message || e)));
  await page.goto('http://game.local/Se_Me_Fue_El_Camion.html?qa=1');
  await page.waitForFunction(() => window.CAMION_QA && CAMION_QA.G && CAMION_QA.G.world, null, { timeout: 60000 });
  page.entra = async () => {
    await page.evaluate(() => { const Q = CAMION_QA; Q.G.save.cleared = Object.assign({}, Q.G.save.cleared, { calzada: 1 }); Q.ui.show('menu'); Q.start('zona_cero'); });
    const m = await (await page.waitForSelector('#zonaCeroOverlay iframe', { timeout: 20000 })).contentFrame();
    await m.waitForFunction(() => window.web3dGame && document.querySelectorAll('.zona canvas').length === 7, null, { timeout: 60000 });
    await espera(700); page.m = m; return m;
  };
  if (candados) await page.evaluate(() => { CAMION.CONFIG.todoAbierto = false; });
  await page.entra();
  if (movil) {
    const cdp = await ctx.newCDPSession(page);
    const manda = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [{ id: 1, x, y, radiusX: 6, radiusY: 6, force: 1 }] });
    page.dedo = async (x, y, x2 = x, y2 = y, pasos = 1) => { await manda('touchStart', x, y); for (let i = 1; i <= pasos; i++) { if (x2 !== x || y2 !== y) await manda('touchMove', x + (x2 - x) * i / pasos, y + (y2 - y) * i / pasos); await espera(16); } await manda('touchEnd', x2, y2); await espera(120); };
    page.toca = async (sel, dentro = true) => { const p = await (dentro ? page.m : page).evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel); await page.dedo(p[0], p[1]); };
  }
  page.est = () => page.m.evaluate(() => { const g = web3dGame; return { state: g.state, zona: g.levelIndex, modo: g.mode, tiempo: document.getElementById('timer').textContent, desc: document.getElementById('desc').textContent, titulo: document.getElementById('title').textContent }; });
  page.vuelve = () => page.evaluate(() => { const b = document.querySelector('#zonaCeroOverlay > button'); return b ? { ve: getComputedStyle(b).display !== 'none', txt: b.textContent, r: (({ left, top, right, bottom }) => [left, top, right, bottom])(b.getBoundingClientRect()) } : null; });
  page.foto = async (n) => { if (CAP) { fs.mkdirSync(CAP, { recursive: true }); await page.screenshot({ path: path.join(CAP, n + '.png') }); } };
  return page;
}
const hasta = async (page, fn, arg, ms = 6000) => { try { await page.m.waitForFunction(fn, arg, { timeout: ms, polling: 40 }); return true; } catch (e) { return false; } };

/* Textos cortados, cosas fuera de la pantalla, encimadas o bajo el botón de volver. `vuelve` = caja del botón del juego. */
const revisa = (vuelve) => {
  const malo = [], W = innerWidth, H = innerHeight, raiz = document.querySelector('.hoja.abre') || (document.getElementById('banner').classList.contains('off') ? document.getElementById('viewport') : document.getElementById('panel')), hoja = raiz.classList.contains('hoja');
  const ve = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false; } const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const nom = (e) => (e.id ? '#' + e.id : e.tagName) + '«' + e.textContent.trim().slice(0, 24) + '»';
  for (const e of raiz.querySelectorAll('*')) {
    if (/^(CANVAS|IMG|use|path)$/.test(e.tagName) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !ve(e)) continue;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e), b = e.closest('button,li');
    if (r.left < -1 || r.right > W + 1 || (!hoja && (r.top < -1 || r.bottom > H + 1))) malo.push('fuera ' + nom(e));
    if (e.scrollWidth > e.clientWidth + 1 && s.overflow !== 'visible') malo.push('cortado ' + nom(e));
    if (b && b !== e) { const q = b.getBoundingClientRect(); if (r.right > q.right + 1 || r.left < q.left - 1 || r.bottom > q.bottom + 1.5 || r.top < q.top - 1.5) malo.push('sale de su caja ' + nom(e)); }
  }
  const cajas = [...raiz.querySelectorAll('button,h1,h2,p,small,.datos li,.cifras div,.medalla,.avance,.vidas,#levelHud,.h-oleada,#objectiveHud,#score,.h-bajas,.elite-hud.on,.stick')].filter(ve);
  for (let i = 0; i < cajas.length; i++) {
    const a = cajas[i], p = a.getBoundingClientRect();
    if (vuelve && p.left < vuelve[2] && p.right > vuelve[0] && p.top < vuelve[3] && p.bottom > vuelve[1]) malo.push('bajo el botón de volver ' + nom(a));
    for (let j = i + 1; j < cajas.length; j++) { const b = cajas[j]; if (a.contains(b) || b.contains(a)) continue; const q = b.getBoundingClientRect(); if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2) malo.push('encimado ' + nom(a) + ' × ' + nom(b)); }
  }
  if (!hoja && raiz.scrollHeight > raiz.clientHeight + 1) malo.push('hay que recorrer ' + (raiz.scrollHeight - raiz.clientHeight) + ' px');
  return malo.slice(0, 6);
};
const limpio = async (page, que) => { const v = await page.vuelve(), malo = await page.m.evaluate(revisa, v && v.ve ? v.r : null); check(malo.length === 0, que + (malo.length ? ' · ' + malo.join(' | ') : '')); };

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

  /* --- 1) Con los dedos, teléfono acostado --- */
  async function dedos() {
    const p = await abrir(browser, 915, 412, true); let e = await p.est();
    check(e.state === 'menu' && e.zona === 4, 'abre en la zona más lejana que ya tienes (' + e.titulo + ')');
    await p.toca('.zona[data-zona="1"]'); e = await p.est(); check(e.zona === 1 && e.state === 'menu' && /San Juan/.test(e.titulo), 'tocar otra zona la elige sin entrar');
    await p.toca('.zona[data-zona="6"]'); e = await p.est(); check(e.zona === 6 && /Tonalá/.test(e.titulo) && !await p.m.evaluate(() => document.querySelectorAll('.zona.cerrada').length), 'V116.4: las siete zonas están abiertas, la última también (' + e.titulo + ')');
    await p.toca('.zona[data-zona="1"]'); e = await p.est(); check(e.zona === 1, 'y se regresa a la que se quiera');
    await p.dedo(600, 150, 420, 156, 6); e = await p.est(); check(e.zona === 2, 'deslizar a la izquierda pasa a la zona siguiente');
    await p.dedo(420, 150, 600, 146, 6); e = await p.est(); check(e.zona === 1, 'y a la derecha, a la anterior');
    for (const [i, k, t] of [[2, 'free', /Modo libre/], [3, 'survival', /Supervivencia/], [4, 'timeattack', /San Juan/], [5, 'melee', /San Juan/], [1, 'campaign', /San Juan/]]) { await p.toca('.modo:nth-child(' + i + ')'); e = await p.est(); if (e.modo !== k || !t.test(e.titulo)) { check(false, 'modo ' + k + ' → ' + JSON.stringify(e)); } }
    check(e.modo === 'campaign' && e.zona === 1, 'los cinco modos se cambian con un toque y la zona elegida se conserva');
    let v = await p.vuelve(); check(v.ve && v.r[3] - v.r[1] >= 44, 'en el menú se ve «← SE ME ESCAPÓ», de 44 px o más');
    await p.toca('#btnAjustes'); await espera(400); v = await p.vuelve(); const aj = await p.m.evaluate(() => ({ abre: document.getElementById('hojaAjustes').classList.contains('abre'), x: Math.round(document.getElementById('panel').getBoundingClientRect().left), capa: document.getElementById('banner').scrollLeft, cierra: document.querySelector('#hojaAjustes .cierra').getBoundingClientRect().right }));
    check(aj.abre && aj.x === 0 && aj.capa === 0 && aj.cierra <= 915, 'los ajustes entran por un lado sin arrastrar el menú'); check(!v.ve, 'con la hoja abierta el botón de volver no la tapa');
    const antes = await p.m.evaluate(() => document.getElementById('hapticsToggle').textContent); await p.toca('#hapticsToggle'); const luego = await p.m.evaluate(() => document.getElementById('hapticsToggle').textContent); await p.toca('#hapticsToggle');
    check(/VibraciónSí/.test(antes) && /VibraciónNo/.test(luego), 'cada ajuste dice cómo está y cambia al tocarlo');
    const vol = await p.m.evaluate(() => { const r = document.getElementById('musicVol').getBoundingClientRect(); return [r.left, r.top + r.height / 2, r.width]; }); await p.dedo(vol[0] + vol[2] * 0.7, vol[1], vol[0] + vol[2] * 0.25, vol[1], 6);
    const mv = await p.m.evaluate(() => +document.getElementById('musicVol').value); check(mv > 15 && mv < 36, 'el volumen se arrastra con el dedo (' + mv + ')');
    await p.dedo(120, 300); await espera(300); check(await p.m.evaluate(() => !document.querySelector('.hoja.abre')), 'tocar fuera cierra la hoja');
    await p.toca('#btnAyuda'); await espera(400); const y0 = await p.m.evaluate(() => document.getElementById('hojaAyuda').scrollTop); await p.dedo(650, 330, 650, 120, 10); await espera(300); const y1 = await p.m.evaluate(() => document.getElementById('hojaAyuda').scrollTop);
    check(y0 === 0 && y1 > 60, 'la ayuda se recorre con el dedo (' + Math.round(y1) + ' px)'); await p.toca('#hojaAyuda .cierra'); await espera(300);
    // Entrar, jugar y pausar.
    await p.toca('.zona[data-zona="1"]'); await hasta(p, () => web3dGame.state === 'play'); await espera(500); e = await p.est(); v = await p.vuelve();
    check(e.state === 'play', 'tocar la zona ya elegida entra'); check(!v.ve, 'jugando, «← SE ME ESCAPÓ» no está encima de la calle');
    check(await hasta(p, () => getComputedStyle(document.getElementById('banner')).visibility === 'hidden' && !document.querySelector('#sofiaLine.on') && getComputedStyle(document.getElementById('bigBanner')).display === 'none'), 'y no queda nada del menú, ni frases ni letreros, tapando el juego');
    await limpio(p, 'marcadores y mando sin encimarse ni cortarse'); await p.foto('juego');
    await p.m.evaluate(() => { for (let i = 0; i < 130; i++) { web3dGame.zombies.length = 0; web3dGame.update(0.05); } });   // seis segundos de calle, sin infectados
    await p.toca('#pause'); await espera(400); e = await p.est(); v = await p.vuelve(); check(e.state === 'pause' && v.ve, 'la pausa se abre y vuelve el botón de salir'); await limpio(p, 'pausa sin encimarse'); await p.foto('pausa');
    const t0 = e.tiempo; await p.toca('#restart'); e = await p.est(); const seg = await p.m.evaluate(() => document.getElementById('restart').textContent); check(e.state === 'pause' && e.tiempo === t0 && /Seguro/.test(seg), 'reiniciar pregunta primero: «' + seg + '»');
    await espera(2900); check(await p.m.evaluate(() => /Reiniciar/.test(document.getElementById('restart').textContent)), 'y si no se contesta, se le olvida');
    await p.toca('#zonaCeroOverlay > button', false); v = await p.vuelve(); check(v && /PIERDES LA PARTIDA/.test(v.txt) && v.r[2] < 915, 'salir a media partida también pregunta: «' + (v && v.txt) + '»');
    await espera(2800); await p.toca('#start'); await espera(200); e = await p.est(); check(e.state === 'play', 'CONTINUAR regresa a la calle');
    // Botón ATRÁS del teléfono.
    const atras = () => p.m.evaluate(() => ZC_ATRAS()); check(await atras() === true && (await p.est()).state === 'pause', 'ATRÁS pausa'); check(await atras() === true && (await p.est()).state === 'play', 'ATRÁS otra vez, sigue');
    await p.toca('#pause'); await espera(300); await p.toca('#menuBtn'); await p.toca('#menuBtn'); await espera(300); e = await p.est(); check(e.state === 'menu', '«Zonas» con segundo toque lleva a las zonas'); check(await atras() === false, 'ATRÁS en el menú de Zona Cero deja salir al juego principal');
    // Con el menú quieto no se dibuja la calle (primero termina los tres cuadros que le tocan).
    await espera(1500);
    const dibujos = await p.m.evaluate(() => new Promise((r) => { const c = document.getElementById('game').getContext('webgl2') || document.getElementById('game').getContext('webgl'), P = Object.getPrototypeOf(c), o = P.clear; let n = 0; P.clear = function (...a) { n++; return o.apply(this, a); }; setTimeout(() => { P.clear = o; r(n); }, 1200); }));
    check(dibujos === 0, 'con el menú quieto la calle no se dibuja detrás (' + dibujos + ' dibujos en 1.2 s)');
    // Solo a golpes: el botón grande golpea.
    await p.toca('.modo:nth-child(5)'); await p.toca('#start'); await hasta(p, () => web3dGame.state === 'play'); await hasta(p, () => web3dGame.zombies.length > 0, null, 9000);
    const f = await p.m.evaluate(() => { const g = web3dGame, z = g.zombies[0]; g.player.hp; z.pos.x = g.player.pos.x + 1.6; z.pos.z = g.player.pos.z; z.hp = z.maxHp = 60; const r = document.getElementById('fire').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, txt: document.getElementById('fireKnob').textContent, hp: z.hp }; });
    await p.dedo(f.x, f.y); await espera(400); const hp = await p.m.evaluate(() => Math.min(...web3dGame.zombies.map((z) => z.hp === undefined ? 60 : z.hp))); check(/GOLPE/.test(f.txt) && hp < 60, '«Solo a golpes»: el botón grande dice GOLPE y pega (vida del infectado 60 → ' + Math.round(hp) + ')');
    await p.toca('#pause'); await espera(300); await p.toca('#zonaCeroOverlay > button', false); await p.toca('#zonaCeroOverlay > button', false); await espera(500);
    check(await p.evaluate(() => !document.getElementById('zonaCeroOverlay') && !document.getElementById('menu').hidden && !document.body.classList.contains('zonaCeroMenu')), 'con el segundo toque sale y vuelve el menú del juego');
    check(p.errores.length === 0, 'sin errores ' + p.errores.slice(0, 2)); await p.context().close();
  }

  /* --- 1b) Con CONFIG.todoAbierto en false vuelven los candados de la historia --- */
  async function candados() {
    const p = await abrir(browser, 915, 412, true, AVANCE, true); let e = await p.est();
    check(/[?&]candados=1/.test(await p.m.evaluate(() => location.search)) && await p.m.evaluate(() => document.querySelectorAll('.zona.cerrada').length) === 2, 'con candados: cinco zonas abiertas y dos cerradas');
    await p.toca('.zona[data-zona="6"]'); const z = (await p.est()).zona; e = await p.est(); check(z === 4 && /se abre al liberar San Pedro Tlaquepaque/.test(e.desc), 'la zona cerrada no se elige y dice qué falta: «' + e.desc + '»');
    check(p.errores.length === 0, 'sin errores ' + p.errores.slice(0, 2)); await p.context().close();
  }

  /* --- 2) Teclado y mando, en computadora --- */
  async function teclas() {
    const p = await abrir(browser, 1280, 720, false); let e; const k = async (c, ms = 130) => { await p.keyboard.press(c); await espera(ms); };
    await p.m.evaluate(() => document.body.focus()); await p.m.click('.marca h1').catch(() => {}); await limpio(p, 'menú en 1280 × 720'); await p.foto('menu_1280');
    await k('ArrowLeft'); await k('ArrowLeft'); e = await p.est(); check(e.zona === 2, 'las flechas cambian de zona (' + e.titulo + ')');
    await k('ArrowDown'); await k('ArrowUp'); const foco = await p.m.evaluate(() => { const a = document.activeElement; return a.matches('#panel button') ? getComputedStyle(a).outlineStyle + ' ' + (a.id || a.className) : ''; }); check(/^solid /.test(foco), 'el botón elegido con las flechas se ve marcado (' + foco + ')');
    await p.m.evaluate(() => document.activeElement.blur()); await k('Enter', 500); e = await p.est(); check(e.state === 'play', 'Enter entra'); await k('Escape', 300); e = await p.est(); check(e.state === 'pause', 'Esc pausa'); await k('Escape', 300); e = await p.est(); check(e.state === 'play', 'Esc continúa');
    await k('KeyP', 300); await k('Enter', 300); e = await p.est(); check(e.state === 'play', 'P pausa y Enter continúa, una sola vez');
    // Mando: se simula el que entrega el navegador.
    await p.m.evaluate(() => { window.__pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.__pad]; });
    const cuadros = () => p.m.evaluate(() => new Promise((r) => { let n = 0; const f = () => (++n > 3 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }));   // el mando se lee una vez por cuadro
    const boton = async (i) => { for (const on of [true, false]) { await p.m.evaluate(([n, a]) => { __pad.buttons[n] = { pressed: a, value: +a }; }, [i, on]); await cuadros(); } };
    await cuadros(); await boton(9); e = await p.est(); check(e.state === 'pause', 'mando: START pausa'); await boton(9); e = await p.est(); check(e.state === 'play', 'mando: START continúa');
    await boton(9); await boton(0); const salto = await p.m.evaluate(() => web3dGame.jumpState.air); e = await p.est(); check(e.state === 'play' && !salto, 'mando: A en CONTINUAR sigue, sin que Sofía salte por el mismo botón');
    await boton(9); await boton(1); e = await p.est(); check(e.state === 'play', 'mando: B también regresa');
    await p.m.evaluate(() => web3dGame.finish(false)); await espera(400); e = await p.est(); check(e.state === 'over', 'derrota'); await boton(1); e = await p.est(); check(e.state === 'menu', 'mando: B en los resultados lleva a las zonas');
    await boton(5); e = await p.est(); check(e.modo === 'free', 'mando: RB cambia de modo'); await boton(4); await boton(14); e = await p.est(); check(e.modo === 'campaign' && e.zona < 2, 'mando: LB regresa y la cruceta cambia de zona (' + e.titulo + ')'); await boton(0); e = await p.est(); check(e.state === 'play', 'mando: A entra');
    check(p.errores.length === 0, 'sin errores ' + p.errores.slice(0, 2)); await p.context().close();
  }

  /* --- 3) Acomodo en otros tamaños, con todo el avance puesto (el menú más cargado) --- */
  const acomodo = (w, h, movil) => async () => {
    const p = await abrir(browser, w, h, movil), n = w + ' × ' + h; await limpio(p, n + ': menú'); await p.foto('menu_' + w + 'x' + h);
    const c = await p.m.evaluate(() => { const r = document.getElementById('start').getBoundingClientRect(), z = [...document.querySelectorAll('.zona,.modo,.redondo,#start')].map((b) => b.getBoundingClientRect()); return { zonas: document.querySelectorAll('.zona').length, modos: document.querySelectorAll('.modo').length, abajo: Math.round(r.bottom), chico: Math.round(Math.min(...z.map((q) => Math.min(q.width, q.height)))) }; });
    check(c.zonas === 7 && c.modos === 5 && c.abajo <= h && c.chico >= 40, n + ': 7 zonas, 5 modos y ENTRAR a la vista; el botón más chico mide ' + c.chico + ' px');
    await p.m.evaluate(() => { web3dGame.setMode('campaign'); web3dGame.selectLevel(2); }); await espera(300); await limpio(p, n + ': la zona de nombre más largo');
    await p.m.evaluate(() => { web3dGame.setMode('campaign'); web3dGame.selectLevel(1); document.getElementById('start').click(); }); await espera(700); await limpio(p, n + ': jugando');
    await p.m.evaluate(() => web3dGame.completeLevel()); await espera(900); await limpio(p, n + ': zona liberada'); await p.foto('gana_' + w + 'x' + h);
    // La cámara tarda cerca de un segundo en acomodarse (más, dibujando sin tarjeta gráfica): se mide cuando lleva 0,7 s quieta.
    await hasta(p, () => { const c = web3dGame.camera, a = [c.eye.x, c.eye.y, c.eye.z, c.look.z], m = window.__cam, t = performance.now();
      if (!m || a.some((v, i) => Math.abs(v - m.a[i]) > 0.004)) { window.__cam = { a, t }; return false; } return t - m.t > 700; }, null, 12000);
    const s = await p.m.evaluate(() => { const c = web3dGame.camera, q = web3dGame.player.pos, f = document.getElementById('ficha').getBoundingClientRect(), W = innerWidth, H = innerHeight, resta = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
      const m = resta(c.look, c.eye), l = Math.hypot(...m), fy = m[1] / l, fz = m[2] / l, v = resta({ x: q.x, y: 1, z: q.z }, c.eye), fondo = v[1] * fy + v[2] * fz, t = Math.tan(Math.PI / 6);   // Sofía proyectada como la pinta la calle
      return { x: (1 + v[0] / (fondo * t * W / H)) / 2 * W, y: (1 - (v[2] * fy - v[1] * fz) / (fondo * t)) / 2 * H, izq: f.left, arriba: f.top }; });
    check(w > h ? s.x > 0 && s.x < s.izq : s.y > 60 && s.y < s.arriba, n + ': al ganar, los números no tapan a Sofía (' + Math.round(s.x) + ',' + Math.round(s.y) + ')');
    check(p.errores.length === 0, n + ': sin errores ' + p.errores.slice(0, 2)); await p.context().close();
  };
  const tareas = [dedos, candados, teclas, acomodo(412, 915, true), acomodo(360, 640, true), acomodo(640, 360, true), acomodo(844, 390, true), acomodo(1920, 1080, false)];
  await Promise.all([0, 1, 2].map(async () => { while (tareas.length) { const t = tareas.shift(); try { await t(); } catch (e) { check(false, 'se detuvo: ' + String(e && e.message || e).split('\n')[0]); } } }));
  await browser.close();
  console.log('\n' + ok + '/' + (ok + bad) + ' pruebas superadas');
  process.exit(bad ? 1 : 0);
})();
