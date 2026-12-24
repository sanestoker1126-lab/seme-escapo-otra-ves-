/* ¡Se me fue el camión! — el menú principal en Chromium, con toques, teclas y píxeles de verdad (V116.3).
   Uso:  node tests/navegador_menu.js [carpeta-capturas]     (necesita Playwright con Chromium; no abre ningún puerto)
   Cuida lo que se rehízo en la V116.3:
   · los once mundos, las paradas, JUGAR y las cinco opciones caben en una pantalla, sin recorrer nada, sin textos cortados y
     sin una cosa encima de otra: teléfono acostado y parado, tableta y computadora; partida nueva y partida llena;
   · cada tarjeta enseña su pintura (se mide en la imagen: antes un color liso las tapaba y no lo decía ninguna prueba);
   · las flechas y el mando llegan a todos los botones; un toque elige el mundo y otro en JUGAR lo empieza;
   · con alto contraste JUGAR lleva letra negra (antes quedaba blanca sobre un botón claro). */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(process.env.ARBOL || path.join(__dirname, '..')), CAP = process.argv[2] || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
let ok = 0, bad = 0;
function check(cond, msg) { if (cond) { ok++; console.log('✓ ' + msg); } else { bad++; console.log('✗ ' + msg); } }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function abrir(browser, w, h, movil, dsf = 1) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, hasTouch: movil, isMobile: movil, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { localStorage.setItem('camion-cinematic-seen', '1'); localStorage.setItem('camion-opt-cinematics', '0'); localStorage.setItem('camion-zona-cero-anunciado', '1'); } catch (e) { /* about:blank */ } });
  const faltan = [];
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url()), f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (u.hostname !== 'game.local' || !f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { faltan.push(u.pathname); return route.fulfill({ status: 404, body: '' }); }
    return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' } });
  });
  const page = await ctx.newPage(); page.faltan = faltan; page.errores = [];
  page.on('pageerror', (e) => page.errores.push(String(e && e.message || e)));
  await page.goto('http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1');
  await page.waitForFunction(() => window.CAMION_QA && CAMION_QA.G && CAMION_QA.G.world, null, { timeout: 60000 });
  /** Abre el menú con la partida `como`: 'nueva', 'abierta' (sin candados) o 'llena' (todo ganado, récords y aviso de logros). */
  page.menu = (como) => page.evaluate((como) => {
    const Q = CAMION_QA, S = Q.G.save, ids = [...CAMION.LEVELS.MISSIONS, ...Object.values(CAMION.LEVELS.SPECIAL_MISSIONS)].map((m) => m.id);
    S.cleared = {}; S.missions = {}; S.ranks = {}; S.bestTime = S.bestScore = S.wins = S.bank = 0; for (const it of CAMION.STORY.ITEMS) S.items[it.id] = 0;
    if (como !== 'nueva') { S.cleared.calzada = 1; S.missions.puente_grande = 1; }
    if (como === 'llena') { for (const i of ids) { S.ranks[i] = 'S'; S.cleared[i] = i === 'zona_cero' ? 7 : 1; S.missions[i] = 14; } S.bestTime = 754; S.bestScore = 128450; S.wins = 12; S.bank = 12850; for (const it of CAMION.STORY.ITEMS) S.items[it.id] = 1; }
    Q.ui.show('menu'); Q.ui.paintMenu(Q.G, Q.opt); Q.ui.menuNotice(como === 'llena' ? '🏆 14 LOGROS DESBLOQUEADOS CON TU PROGRESO' : ''); document.body.classList.remove('menuEnter');
  }, como);
  page.elige = async (m) => { await page.evaluate((m) => document.querySelector('#missions [data-m="' + m + '"]').click(), m); await espera(90); await page.evaluate(() => { document.activeElement && document.activeElement.blur(); }); };
  page.foto = async (n) => { if (CAP) { fs.mkdirSync(CAP, { recursive: true }); await page.screenshot({ path: path.join(CAP, n + '.png') }); } };
  return page;
}

/** Lo que está mal acomodado en el menú: fuera de la pantalla, cortado, encimado, en la orilla de su caja o demasiado chico para el dedo. */
const revisa = () => {
  const M = document.getElementById('menu'), malo = [], R = (e) => e.getBoundingClientRect(), txt = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g; };
  const ve = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden', nom = (e) => e.id || e.dataset.m || e.textContent.trim().slice(0, 20);
  const toca = (a, b, m) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > m && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > m;
  if (M.scrollHeight > M.clientHeight + 1) malo.push('hay que recorrer ' + (M.scrollHeight - M.clientHeight) + ' px');
  const cajas = [...M.querySelectorAll('button,.menuStat,.menuHead h1,#worldKicker,#worldTitle,#worldDesc,.worldTrack,.label,#tramoInfo,#diffHelp,#records,#menuNotice')].filter((e) => ve(e) && e.textContent.trim());
  for (const e of cajas) {
    const r = R(e); if (r.left < -.5 || r.top < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5) malo.push('fuera de la pantalla: ' + nom(e));
    if (e.tagName === 'BUTTON' && (r.width < 33 || r.height < 33)) malo.push('muy chico para el dedo: ' + nom(e) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
    if (e.id !== 'start' && !e.classList.contains('mission') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') malo.push('cortado: ' + nom(e));
  }
  for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) if (!cajas[i].contains(cajas[j]) && !cajas[j].contains(cajas[i]) && toca(R(cajas[i]), R(cajas[j]), 1)) malo.push('encimados: ' + nom(cajas[i]) + ' / ' + nom(cajas[j]));
  for (const o of M.querySelectorAll('#start,.menuFoot .opt span,.menuStat b,.menuStat small,.tramo,.chip')) { if (!ve(o)) continue; const t = txt(o).getBoundingClientRect(), c = R(o.closest('button,.menuStat')); if (t.width && (t.left < c.left + 2 || t.right > c.right - 2 || t.top < c.top || t.bottom > c.bottom)) malo.push('letra en la orilla: ' + o.textContent.trim()); }
  for (const t of M.querySelectorAll('.mission')) {
    const c = R(t), ren = []; for (const k of t.children) if (ve(k) && !k.classList.contains('mProg')) for (const r of /mName|mMeta/.test(k.className) ? txt(k).getClientRects() : [R(k)]) ren.push([k.className, r]);
    if (!ren.some((x) => x[0] === 'mMeta')) malo.push('tarjeta sin su renglón: ' + t.dataset.m);
    for (const [k, r] of ren) if (r.left < c.left || r.top < c.top - .5 || r.right > c.right - 1 || r.bottom > c.bottom + .5) malo.push('se sale de la tarjeta: ' + t.dataset.m + ' ' + k);
    const cd = t.querySelector('.mCandado'); if (cd && ve(cd)) { const q = R(cd), fs = parseFloat(getComputedStyle(cd).fontSize) || q.height; if (q.left < c.left + 2.5 || q.right > c.right - 2.5 || q.height > fs * 2.2) malo.push('candado partido o de orilla a orilla: ' + t.dataset.m); }
    for (let i = 0; i < ren.length; i++) for (let j = i + 1; j < ren.length; j++) if (ren[i][0] !== ren[j][0] && toca(ren[i][1], ren[j][1], 1)) malo.push('encimados en la tarjeta: ' + t.dataset.m + ' ' + ren[i][0] + '/' + ren[j][0]);
  }
  const cast = document.querySelector('.heroCast'); if (ve(cast)) for (const im of cast.querySelectorAll('img')) for (const q of ['#worldTitle', '#worldDesc', '#worldKicker']) for (const r of txt(M.querySelector(q)).getClientRects()) if (toca(R(im), r, 2)) malo.push('texto sobre ' + im.getAttribute('src').split('/').pop() + ': ' + q);
  return [...new Set(malo)];
};

/** Cuánto cambia la imagen (desviación de la luz) en cada recorte de una captura: una zona lisa da casi 0. */
async function detalle(page, cortes) {
  const b64 = (await page.screenshot()).toString('base64');
  return page.evaluate(async ({ b64, cortes }) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const k = im.width / innerWidth, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    return cortes.map(([l, t, w, h]) => { c.width = 48; c.height = 24; x.drawImage(im, l * k, t * k, w * k, h * k, 0, 0, 48, 24); const d = x.getImageData(0, 0, 48, 24).data, v = []; for (let i = 0; i < d.length; i += 4) v.push(.3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]); const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); });
  }, { b64, cortes });
}

const TAM = [['acostado 915×412', 915, 412, true], ['acostado 640×360', 640, 360, true], ['parado 412×915', 412, 915, true], ['parado 360×640', 360, 640, true], ['tableta 768×1024', 768, 1024, true], ['computadora 1280×720', 1280, 720, false],
  ['computadora 1920×1080', 1920, 1080, false], ['acostado 740×360', 740, 360, true], ['tableta 1024×768', 1024, 768, true], ['ventana 800×600', 800, 600, false]];
(async () => {
  const browser = await chromium.launch(); const t0 = Date.now();
  const uno = async ([n, w, h, movil]) => {
    const p = await abrir(browser, w, h, movil), sal = [];
    for (const [como, mundos] of [['nueva', ['escuela']], ['abierta', ['guadalajara', 'zona_cero', 'puente_grande', 'motocross', 'parafalls']], ['llena', ['guadalajara', 'metro_l3']]]) {
      await p.menu(como);
      for (const m of mundos) { await p.elige(m); const mal = await p.evaluate(revisa); if (mal.length) sal.push(como + '/' + m + ': ' + mal.slice(0, 4).join(' · ')); await p.foto(w + 'x' + h + '_' + como + '_' + m); }
    }
    // V116.4: partida nueva y ni un candado; el modo con candados (CONFIG.todoAbierto en false) sigue diciendo cómo se abre cada uno.
    await p.menu('nueva'); const abierto = await p.evaluate(() => { const r = { mundos: 0, paradas: 0, cerradas: [] }; for (const b of document.querySelectorAll('#missions .mission')) { b.click(); const t = [...document.querySelectorAll('#tramos .tramo')]; r.mundos++; r.paradas += t.length;
      if (b.disabled || b.classList.contains('locked') || t.some((x) => x.disabled || x.classList.contains('locked')) || document.getElementById('start').disabled) r.cerradas.push(b.dataset.m); } r.avance = document.getElementById('menuPct').textContent; return r; });
    await p.evaluate(() => { CAMION.CONFIG.todoAbierto = false; CAMION_QA.ui.paintMenu(CAMION_QA.G, CAMION_QA.opt); });
    const c = await p.evaluate(() => [...document.querySelectorAll('#missions .mission.locked')].map((b) => [b.dataset.m, b.disabled, b.innerText.replace(/\s+/g, ' '), b.getAttribute('aria-label')]));
    await p.evaluate(() => { CAMION.CONFIG.todoAbierto = true; CAMION_QA.ui.paintMenu(CAMION_QA.G, CAMION_QA.opt); });
    const letra = (await p.evaluate(() => { document.body.classList.add('bigText'); return 0; }), await p.evaluate(revisa)); await p.evaluate(() => document.body.classList.remove('bigText'));
    await p.menu('abierta'); await p.elige('escuela');
    // Sin letras ni insignias: si no, el texto blanco sobre un color liso también cuenta como «detalle».
    await p.evaluate(() => { const s = document.createElement('style'); s.id = 'sinLetras'; s.textContent = '#missions .mission>*{visibility:hidden!important}'; document.head.appendChild(s); });
    const det = await detalle(p, await p.evaluate(() => [...document.querySelectorAll('#missions .mission')].map((b) => { const r = b.getBoundingClientRect(); return [r.left + 3, r.top + 3, r.width - 6, r.height * .45]; })));
    await p.evaluate(() => document.getElementById('sinLetras').remove());
    const lisas = await p.evaluate((d) => [...document.querySelectorAll('#missions .mission')].map((b, i) => [b.dataset.m, +d[i].toFixed(1)]).filter((x) => x[1] < 7), det);
    check(!sal.length, n + ': todo cabe y nada se encima, corta ni sale' + (sal.length ? ' → ' + sal.join(' | ') : ''));
    check(!letra.length, n + ': también con letra grande' + (letra.length ? ' → ' + letra.slice(0, 4).join(' · ') : ''));
    check(abierto.mundos === 11 && abierto.paradas === 42 && !abierto.cerradas.length && /^0/.test(abierto.avance.trim()), n + ': partida nueva con todo abierto y el avance en cero ' + JSON.stringify(abierto));
    check(c.length === 2 && c.every((x) => x[1] && /PASA LA CALZADA|GANA LA PISTA 3/.test(x[2]) && /^Bloqueada: (zona cero|puente grande)/i.test(x[3])), n + ': con candados, las dos misiones cerradas dicen cómo se abren ' + JSON.stringify(c.map((x) => x[2])));
    check(!lisas.length, n + ': las 11 tarjetas enseñan su pintura (detalle mínimo ' + Math.min(...det).toFixed(1) + ')' + (lisas.length ? ' → lisas: ' + JSON.stringify(lisas) : ''));
    check(!p.errores.length && !p.faltan.some((f) => /assets\/ui|css\//.test(f)), n + ': sin errores ni pinturas que falten ' + JSON.stringify([...p.errores.slice(0, 2), ...p.faltan.filter((f) => /assets\/ui|css\//.test(f))]));
    await p.context().close();
  };
  for (let i = 0; i < TAM.length; i += 3) await Promise.all(TAM.slice(i, i + 3).map(uno));

  const flechas = async ([n, w, h, movil]) => {
    const p = await abrir(browser, w, h, movil); await p.menu('abierta'); await p.elige('guadalajara');
    const r = await p.evaluate(() => {
      const U = CAMION_QA.ui, todos = [...document.querySelectorAll('#menu button')].filter((b) => !b.disabled && b.getClientRects().length), vio = new Set(), cola = [document.getElementById('start')], nom = (b) => b.id || b.dataset.m || 'parada ' + b.textContent;
      while (cola.length) { const b = cola.pop(); if (vio.has(b)) continue; vio.add(b); for (const d of ['up', 'down', 'left', 'right']) { b.focus({ preventScroll: true }); U.padNav(d); cola.push(document.activeElement); } }
      const s = getComputedStyle(document.getElementById('btnShop')); return { total: todos.length, faltan: todos.filter((b) => !vio.has(b)).map(nom) };
    });
    check(r.total >= 30 && !r.faltan.length, n + ': las flechas y el mando llegan a los ' + r.total + ' botones' + (r.faltan.length ? ' → no llegan a ' + r.faltan.join(', ') : ''));
    await p.context().close();
  };
  await Promise.all([TAM[0], TAM[2], TAM[5]].map(flechas));

  { // toque real, pintura grande, contraste
    const p = await abrir(browser, 915, 412, true); await p.menu('abierta'); await p.elige('escuela');
    const cdp = await p.context().newCDPSession(p), toca = async (sel) => { const [x, y] = await p.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel); for (const type of ['touchStart', 'touchEnd']) { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchStart' ? [{ id: 1, x, y }] : [] }); await espera(40); } await espera(260); };
    const zona = [[560, 62, 330, 90]], a = await p.evaluate(() => getComputedStyle(document.getElementById('menu'), '::before').backgroundImage);
    await toca('#missions [data-m=submarino]'); await espera(500);
    const b = await p.evaluate(() => ({ m: document.getElementById('menu').dataset.selection, t: document.getElementById('worldTitle').textContent, img: getComputedStyle(document.getElementById('menu'), '::before').backgroundImage, op: +getComputedStyle(document.getElementById('menu'), '::before').opacity }));
    check(b.m === 'submarino' && /SUBMARINO/.test(b.t) && b.img !== a && /portadas\/submarino/.test(b.img) && b.op === 1, 'un toque elige el mundo y cambia la pintura grande ' + JSON.stringify([b.m, b.t, b.op]));
    const d = await detalle(p, zona); check(d[0] > 10, 'la pintura grande se ve (detalle ' + d[0].toFixed(1) + ')');
    const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number), lum = (c) => { const f = c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
    const razon = async () => { const [txt, fondo] = await p.evaluate(() => { const s = getComputedStyle(document.getElementById('start')), t = document.createElement('i'); t.style.color = 'var(--accent)'; document.getElementById('menu').appendChild(t); const f = getComputedStyle(t).color; t.remove(); return [s.color, f]; }); const [x, y] = [lum(rgb(txt)), lum(rgb(fondo))]; return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
    const c1 = await razon(); await p.evaluate(() => document.body.classList.add('contrast')); await espera(260); const c2 = await razon(); await p.foto('contraste'); await p.evaluate(() => document.body.classList.remove('contrast'));
    check(c1 >= 7 && c2 >= 7, 'JUGAR se lee: contraste ' + c1.toFixed(1) + ' normal y ' + c2.toFixed(1) + ' en alto contraste');
    await p.elige('escuela'); await toca('#start'); await espera(300);
    check(await p.evaluate(() => !document.getElementById('menu').getClientRects().length || getComputedStyle(document.getElementById('menu')).display === 'none' || CAMION_QA.G.state === 'play' || !document.getElementById('menu').classList.contains('show') && CAMION_QA.G.state !== 'menu'), 'JUGAR empieza el mundo elegido');
    check(!p.errores.length, 'sin errores de página ' + JSON.stringify(p.errores.slice(0, 2)));
    await p.context().close();
  }
  await browser.close();
  console.log(`\n${ok} buenas, ${bad} malas · ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
