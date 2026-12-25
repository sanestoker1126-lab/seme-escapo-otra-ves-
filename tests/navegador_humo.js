/* ¡Se me fue el camión! — prueba de humo en Chromium (V64.2; Cross en V64.3; HUD móvil y La Calzada nueva en V64.4; versión unificada V68).
   Uso:  node tests/navegador_humo.js [adornos]  (necesita Playwright con Chromium; no abre ningún puerto)
   Con «adornos» se juega todo con Opciones → «Adornos dibujados» encendida (V116.2: de fábrica viene apagada).
   Son unos 8 min de corrido. Por partes, a lo más tres a la vez, unos 4:  node tests/navegador_humo.js parte=1a   (1a, 1b, 23, 4h, 4t o 56)
   Con ARBOL=<carpeta> revisa otra copia, por ejemplo el contenido de un APK.
   El juego se sirve desde esta carpeta con rutas de Playwright en http://game.local/ (sin servidor local) y se maneja
   con el modo QA (?qa=1&manual=1 → window.CAMION_QA: start, step, draw; en Cross: crossStep, crossDraw).
   Revisa, sin errores de JavaScript ni de consola:
   · cada tramo de las misiones 1–5 y de las misiones especiales (menos Puente Grande): 90 pasos con dibujo;
   · el Metro L3 jugado a lo bruto 60 s de juego (derecha, saltos, dash, bajar; si pierde, reintenta), dibujando;
   · toast despejado del HUD del Metro y de la caja del desafío de Cross en teléfono horizontal, y que los avisos
     flotantes de Cross ya no se dibujen sobre la pista (V107 de la línea 116: nada emergente sobre el juego);
   · cada pista de Cross 10 s con gas, rampas y trucos en un teléfono horizontal, y que su desafío lleve la cuenta;
   · cada tramo de La Calzada (persecución en moto) 10 s en horizontal y en teléfono, con la escena nueva
     (chase_scene.js), con calidad baja y sin la escena (respaldo), y la luz: de día de fábrica, y del amanecer a la noche
     con «adornos»;
   · V68: que la patada desvíe un proyectil en el juego real (combate de la V67) y que Sofía: Zona Cero, en un teléfono
     horizontal, deje casi todo el alto a la calle 3D sin que el botón de volver tape nada, y que ese botón la cierre
     (V116.1: la integración V77/V113 de la línea V116, abierta tras pasar La Calzada).
   Lo que cubre son los errores. Lo visual se revisa aparte, con capturas. */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(process.env.ARBOL || path.join(__dirname, '..')), ADORNOS = process.argv.includes('adornos');
const PARTES = ['1a', '1b', '23', '4h', '4t', '56'], PARTE = (process.argv.find((a) => a.startsWith('parte=')) || '').slice(6), toca = (...p) => !PARTE || p.includes(PARTE);
if (PARTE && !PARTES.includes(PARTE)) { console.error('no conozco la parte ' + PARTE + ' (hay ' + PARTES.join(', ') + ')'); process.exit(2); }
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.csv': 'text/csv', '.woff2': 'font/woff2' };

let ok = 0, bad = 0;
function check(cond, msg) { if (cond) { ok++; console.log('✓ ' + msg); } else { bad++; console.log('✗ ' + msg); } }

async function abrir(browser, viewport, dsf) {
  const movil = dsf > 1;
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, hasTouch: movil, isMobile: movil });
  const faltan = new Set();
  await ctx.route('http://game.local/**', (route) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname));
    if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { faltan.add(f.slice(ROOT.length)); return route.fulfill({ status: 404, body: '' }); }
    return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' } });
  });
  await ctx.route(/^(?!http:\/\/game\.local\/)/, (route) => route.abort());   // nada a internet
  const page = await ctx.newPage();
  page.errores = []; page.faltan = faltan;
  page.on('pageerror', (e) => page.errores.push(String(e && e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error') page.errores.push(m.text()); });
  await page.goto('http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1');
  await page.waitForFunction(() => window.CAMION_QA && window.CAMION_QA.G, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  if (ADORNOS) await page.evaluate(() => { if (!CAMION_QA.opt.adornos) document.querySelector('[data-opt="adornos"]').click(); });
  return page;
}
async function empezar(page, mision, tramo) {
  await page.evaluate(([m, t]) => { const Q = CAMION_QA; Q.opt.cinematics = false; Q.start(m, t, true); }, [mision, tramo]);
  await page.waitForTimeout(700);
  await page.evaluate(() => { const Q = CAMION_QA; Q.ui.show(null); Q.ui.clearOverlays(); Q.step(1); });
}

(async () => {
  const systemChromium = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(fs.existsSync);
  const browser = await chromium.launch(systemChromium ? { executablePath: systemChromium, args: ['--no-sandbox'] } : {});
  try {
    // 1) Todos los tramos, en horizontal.
    if (toca('1a', '1b')) {
    const page = await abrir(browser, { width: 1280, height: 720 }, 1);
    const plan = await page.evaluate(() => {
      const L = CAMION.LEVELS, p = [];
      L.MISSIONS.forEach((M, i) => (M.levels || []).forEach((_, t) => p.push([i, t])));
      for (const k of Object.keys(L.SPECIAL_MISSIONS || {})) if (k !== 'puente_grande') p.push([k, 0]);
      return p;
    }).then((p) => p.filter((_, i) => !PARTE || i % 2 === (PARTE === '1a' ? 0 : 1)));
    const conError = [];
    for (const [m, t] of plan) {
      const antes = page.errores.length;
      await empezar(page, m, t);
      const r = await page.evaluate(() => {
        const Q = CAMION_QA, G = Q.G;
        if (!G.world) return 'sin mundo';
        G.run.t = Math.max(G.run.t, 3);
        for (let i = 0; i < 90; i++) { Q.step(1, { right: i % 2 === 0, jumpPressed: i % 30 === 0 }); if (i % 3 === 0) Q.draw(); }
        return G.state;
      });
      if (page.errores.length > antes || r === 'sin mundo') conError.push(m + '/' + t + ': ' + (page.errores.slice(antes)[0] || r));
    }
    check(conError.length === 0, plan.length + ' tramos con 90 pasos y dibujo, sin errores' + (conError.length ? ': ' + conError.slice(0, 4).join(' | ') : ''));
    check(page.faltan.size === 0, 'ningún archivo faltante (404)' + (page.faltan.size ? ': ' + [...page.faltan].slice(0, 6).join(', ') : ''));
    await page.context().close();
    }

    // 2) Metro L3 a lo bruto en un teléfono vertical.
    if (toca('23')) {
    const tel = await abrir(browser, { width: 390, height: 844 }, 2);
    await empezar(tel, 'metro_l3', 0);
    const metroToast = await tel.evaluate(() => {
      const Q = CAMION_QA; Q.ui.toast('AVISO DE PRUEBA · METRO', 9, 10);
      const t = document.getElementById('toast').getBoundingClientRect();
      return [...document.querySelectorAll('#hud .pill, #hud #pause')].some((e) => {
        const r = e.getBoundingClientRect();
        return t.left < r.right && t.right > r.left && t.top < r.bottom && t.bottom > r.top;
      });
    });
    check(!metroToast, 'el toast del Metro deja libres las placas del HUD en vertical');
    const r = await tel.evaluate(() => {
      const Q = CAMION_QA, G = Q.G, vistos = {};
      let reintentos = 0;
      for (let f = 0; f < 3600; f++) {
        const lado = Math.floor(f / 420) % 3 === 2 ? 'left' : 'right';
        Q.step(1, { [lado]: true, jumpPressed: f % 37 === 0, jumpHeld: f % 37 < 12, dashPressed: f % 151 === 0, downPressed: f % 263 === 0 });
        for (const h of G.world.metro.trains) vistos[h.state] = 1;
        if (G.state === 'gameover' || G.state === 'over') { G.retry(); reintentos++; }
        if (f % 3 === 0) Q.draw();
      }
      return { estados: Object.keys(vistos).sort().join(','), reintentos, estado: G.state };
    });
    check(tel.errores.length === 0, 'Metro L3 jugado a lo bruto 60 s sin errores' + (tel.errores.length ? ': ' + tel.errores.slice(0, 3).join(' | ') : ''));
    check(/pass/.test(r.estados) && /warn/.test(r.estados), 'los trenes avisan y pasan mientras se juega (' + r.estados + '; reintentos ' + r.reintentos + ')');
    await tel.context().close();
    }

    // 3) Cross: cada pista con su desafío, en un teléfono horizontal (aquí el HUD va compacto).
    if (toca('23')) {
    const moto = await abrir(browser, { width: 844, height: 390 }, 2);
    const nPistas = await moto.evaluate(() => CAMION.Motocross.TRACKS.length);
    const pistas = [];
    for (let t = 0; t < nPistas; t++) {
      await moto.evaluate((i) => { const Q = CAMION_QA; Q.opt.cinematics = false; Q.start('motocross', i, true); }, t);
      await moto.waitForTimeout(700);
      if (t === 0) {
        const crossOverlay = await moto.evaluate(() => {
          const Q = CAMION_QA, canvas = document.getElementById('game'), ctx = canvas.getContext('2d');
          const fill = ctx.fillText, textY = { challenge: null, callouts: [] };
          ctx.fillText = function (text, x, y, ...rest) {
            const value = String(text);
            if (value.startsWith('DESAFÍO ·') || value.startsWith('✓ DESAFÍO')) textY.challenge = y;
            if (value.startsWith('AVISO QA')) textY.callouts.push(y);
            return fill.call(this, text, x, y, ...rest);
          };
          Q.ui.toast('AVISO DE PRUEBA · CROSS', 9, 10);
          document.getElementById('toast').style.transition = 'none';
          Q.cross.callouts.length = 0;
          for (let i = 0; i < 5; i++) Q.cross.callouts.push({ text: 'AVISO QA ' + i, color: '#fff', big: false, t: 0.2, dur: 1 });
          Q.crossDraw(); ctx.fillText = fill;
          const c = canvas.getBoundingClientRect(), r = document.getElementById('toast').getBoundingClientRect();
          const W = canvas.clientWidth, H = canvas.clientHeight, mw = Math.min(W - 28, 270);
          const tb = { left: (r.left - c.left) * W / c.width, right: (r.right - c.left) * W / c.width,
            top: (r.top - c.top) * H / c.height, bottom: (r.bottom - c.top) * H / c.height };
          const mission = { left: (W - mw) / 2, right: (W + mw) / 2, top: textY.challenge - 11, bottom: textY.challenge + 17 };
          const intersects = tb.left < mission.right && tb.right > mission.left && tb.top < mission.bottom && tb.bottom > mission.top;
          return { challenge: textY.challenge, missionClear: Number.isFinite(textY.challenge) && !intersects,
            calloutsDrawn: textY.callouts.length };
        });
        check(crossOverlay.missionClear, 'el toast no tapa la caja de desafío de Cross en horizontal');
        // V116.1: la V107 quitó los avisos flotantes (callouts) de la pista; con cinco en cola no se dibuja ninguno.
        check(crossOverlay.calloutsDrawn === 0, 'con cinco avisos de Cross en cola, ninguno se dibuja sobre la pista (V107; dibujados: ' + crossOverlay.calloutsDrawn + ')');
      }
      pistas.push(await moto.evaluate(() => {
        const Q = CAMION_QA, X = Q.cross, x0 = X.P.x;
        for (let i = 0; i < 600; i++) { Q.crossStep(1, { gas: true, jumpPressed: i % 50 === 0, kickPressed: i % 23 === 0 }); if (i % 3 === 0) Q.crossDraw(); }
        const m = X.track.mission, p = X.stats.missionProgress;
        return { id: X.track.id, desafio: m ? m.id : null, valido: !!m && m.target > 0 && m.bonus > 0 && Number.isFinite(p) && p >= 0 && p <= m.target, avance: m ? p + '/' + m.target : '-', recorrio: Math.round(X.P.x - x0) };
      }));
    }
    const malas = pistas.filter((p) => !p.valido || p.recorrio <= 0);
    check(moto.errores.length === 0 && malas.length === 0 && nPistas > 0,
      nPistas + ' pistas de Cross jugadas 10 s con su desafío (' + pistas.map((p) => p.id + ' ' + p.desafio + ' ' + p.avance).join(' · ') + ')' +
      (moto.errores.length ? ': ' + moto.errores.slice(0, 3).join(' | ') : '') + (malas.length ? ' · revisar: ' + malas.map((p) => p.id).join(', ') : ''));
    await moto.context().close();
    }

    // 4) La Calzada: los cinco tramos en horizontal y en teléfono; luego calidad baja y el dibujo de respaldo.
    for (const [vp, dsf, nombre] of [[{ width: 1280, height: 720 }, 1, 'horizontal'], [{ width: 844, height: 390 }, 2, 'teléfono']]) {
      if (!toca(dsf === 1 ? '4h' : '4t')) continue;
      const cz = await abrir(browser, vp, dsf);
      const tramos = [];
      for (let t = 0; t < 5; t++) {
        await cz.evaluate((i) => { const Q = CAMION_QA; Q.opt.cinematics = false; Q.start('calzada', i, true); }, t);
        await cz.waitForTimeout(500);
        tramos.push(await cz.evaluate((i) => {
          const Q = CAMION_QA, C = Q.chase, x0 = C.P.x;
          try { for (let f = 0; f < 600; f++) {
            Q.chaseStep(1, { right: true, jumpPressed: f % 140 === 20, downPressed: f % 140 === 90, kickPressed: f % 45 === 0, dashPressed: f % 200 === 100 });
            if (f % 3 === 0) Q.chaseDraw();
          } } catch (e) { return { t: i, estado: 'error: ' + e.message, avanzo: 0, contraste: 0, noche: -1 }; }
          // El cuadro no queda vacío: en la calle hay variación de color (líneas, vehículos, sombras). V116.2: se miran cinco
          // renglones, porque el asfalto liso puede llenar uno entero entre dos carriles (antes el ruido lo «contrastaba»).
          const cv = document.getElementById('game'), g = cv.getContext('2d'); let lo = 255, hi = 0, c = 0;
          for (const y of [0.4, 0.5, 0.6, 0.7, 0.8]) {
            const d = g.getImageData(0, Math.floor(cv.height * y), cv.width, 1).data; lo = 255; hi = 0;
            for (let j = 0; j < d.length; j += 16) { const v = (d[j] + d[j + 1] + d[j + 2]) / 3; lo = Math.min(lo, v); hi = Math.max(hi, v); }
            c = Math.max(c, hi - lo);
          }
          const Lt = CAMION.ChaseScene.light();
          return { t: i, estado: C.state, avanzo: Math.round(C.P.x - x0), contraste: Math.round(c), noche: Lt.night };
        }, t));
      }
      const malos = tramos.filter((r) => r.contraste < 25 || (r.estado === 'playing' && r.avanzo <= 0));
      check(cz.errores.length === 0 && malos.length === 0, 'La Calzada en ' + nombre + ': 5 tramos 10 s con la escena nueva (' +
        tramos.map((r) => r.t + ' ' + r.estado + ' +' + r.avanzo).join(' · ') + ')' + (cz.errores.length ? ': ' + cz.errores.slice(0, 3).join(' | ') : '') +
        (malos.length ? ' · revisar: ' + malos.map((r) => r.t + ' contraste ' + r.contraste).join(', ') : ''));
      if (dsf === 1) {
        // V116.2: de fábrica va en día claro; el paso del amanecer a la noche quedó con los adornos dibujados.
        if (!ADORNOS) check(tramos.every((r) => r.noche === 0), 'La Calzada va de día en los 5 tramos');
        else check(tramos[0].noche < 0.05 && tramos[4].noche > 0.95, 'la luz va del amanecer (noche ' + tramos[0].noche.toFixed(2) + ') a la noche del tráiler (' + tramos[4].noche.toFixed(2) + ')');
        const antes = cz.errores.length;
        // Calidad baja (la que pone el controlador en un teléfono lento) y dibujo de respaldo por si chase_scene.js no
        // cargara: en las rampas y con el tráiler.
        const resp = await cz.evaluate(() => {
          const Q = CAMION_QA, CR = CAMION.ChaseRender, SC = CAMION.ChaseScene, out = [];
          for (const t of [2, 4]) {
            try {
              Q.start('calzada', t, true);
              CR.setOptions({ fx: 0.55 });
              for (let f = 0; f < 240; f++) { Q.chaseStep(1, { right: true }); if (f % 2 === 0) Q.chaseDraw(); }
              CR.setOptions({ fx: 1 });
              CAMION.ChaseScene = undefined;
              for (let f = 0; f < 240; f++) { Q.chaseStep(1, { right: true }); if (f % 2 === 0) Q.chaseDraw(); }
              out.push(t + ' ' + Q.chase.state + (Q.chase.boss ? ' con tráiler' : ''));
            } catch (e) { out.push(t + ' error: ' + e.message); }
            finally { CAMION.ChaseScene = SC; CR.setOptions({ fx: 1 }); }
          }
          return out.join(' · ');
        });
        check(cz.errores.length === antes && !/error/.test(resp), 'La Calzada con calidad baja y sin la escena nueva (respaldo) dibuja sin errores (' + resp + ')' + (cz.errores.length > antes ? ': ' + cz.errores.slice(antes, antes + 3).join(' | ') : ''));
      }
      await cz.context().close();
    }

    // 5) Combate de la V67 (unificado en V68): la patada desvía un proyectil en el juego real y lo cobra.
    if (toca('56')) {
    const pelea = await abrir(browser, { width: 1280, height: 720 }, 1);
    await pelea.evaluate(() => { const Q = CAMION_QA; Q.opt.cinematics = false; Q.start(0, 0, true); });
    await pelea.waitForTimeout(600);
    const desvio = await pelea.evaluate(() => {
      const Q = CAMION_QA, G = Q.G, P = G.P;
      Q.ui.show(null); Q.ui.clearOverlays(); Q.step(20);
      for (const f of G.world.foes) if (Math.abs(f.x - P.x) < 700) f.dead = true;   // que solo cuente el desvío
      Q.step(2);
      const puntos = G.run.score;
      P.face = 1; P.kickT = 0.2; P.kickCD = 0.45;
      const s = { kind: 'ink', x: P.x + 40, y: P.y, vx: -300, vy: 0, g: 0, r: 9, life: 2.4, from: 'humo' };
      G.world.shots.push(s);
      Q.step(1); Q.draw();
      for (let i = 0; i < 60; i++) { Q.step(1); if (i % 6 === 0) Q.draw(); }
      return { desviada: !!s.reflected, vx: Math.round(s.vx), puntos: G.run.score - puntos };
    });
    check(desvio.desviada && desvio.vx > 0 && desvio.puntos >= 25 && pelea.errores.length === 0,
      'la patada desvía la tinta y suma puntos en el juego real (vx ' + desvio.vx + ', +' + desvio.puntos + ' pts)' +
      (pelea.errores.length ? ': ' + pelea.errores.slice(0, 3).join(' | ') : ''));
    await pelea.context().close();
    }

    // 6) Sofía: Zona Cero en un teléfono horizontal: la calle 3D usa casi todo el alto y el botón de volver no tapa nada.
    if (toca('56')) {
    const zc = await abrir(browser, { width: 915, height: 412 }, 2);
    // V116.1: Zona Cero se abre tras pasar La Calzada (V77); la partida de prueba la marca como pasada.
    await zc.evaluate(() => { const Q = CAMION_QA; Q.G.save.cleared = Object.assign({}, Q.G.save.cleared, { calzada: 1 }); Q.ui.show('menu'); Q.ui.paintMenu(Q.G, Q.opt); });
    await zc.click('[data-m="zona_cero"]');
    await zc.waitForTimeout(300);
    for (let i = 0; i < 2; i++) {
      if (await zc.evaluate(() => document.body.classList.contains('zonaCeroOn'))) break;
      const t = await zc.$('.tramo:not(.locked)'); if (!t) break; await t.click(); await zc.waitForTimeout(400);
    }
    if (!(await zc.evaluate(() => document.body.classList.contains('zonaCeroOn')))) await zc.evaluate(() => CAMION_QA.start('zona_cero'));
    const marco = await (await zc.waitForSelector('#zonaCeroOverlay iframe', { timeout: 10000 })).contentFrame();
    await marco.waitForSelector('#start', { timeout: 90000 });
    await zc.waitForTimeout(1000);
    await marco.click('#start').catch(() => {});
    await zc.waitForTimeout(1200);
    const acomodo = await zc.evaluate(() => {
      const ov = document.getElementById('zonaCeroOverlay'), ifrEl = ov.querySelector('iframe');
      const ifr = ifrEl.getBoundingClientRect(), back = ov.querySelector('button').getBoundingClientRect();
      const d = ifrEl.contentDocument;
      const vis = (el) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
      const encima = [];
      for (const el of d.querySelectorAll('.vidas, #levelHud, .h-oleada, #objectiveHud, #score, .h-bajas, #pause, .weapon')) {
        if (!vis(el)) continue;
        const r = el.getBoundingClientRect(), x1 = r.left + ifr.left, x2 = r.right + ifr.left, y1 = r.top + ifr.top, y2 = r.bottom + ifr.top;
        if (x1 < back.right - 1 && x2 > back.left + 1 && y1 < back.bottom - 1 && y2 > back.top + 1) encima.push(el.textContent.trim().slice(0, 16));
      }
      return { integrada: d.documentElement.classList.contains('integrada-v113'), alto: Math.round(d.getElementById('viewport').getBoundingClientRect().height), H: innerHeight, encima };
    });
    check(acomodo.integrada && acomodo.alto >= acomodo.H * 0.7 && acomodo.encima.length === 0,
      'Zona Cero en teléfono horizontal: vista 3D de ' + acomodo.alto + ' de ' + acomodo.H + ' px y el botón de volver no tapa nada' +
      (acomodo.encima.length ? ' (tapa: ' + acomodo.encima.join(', ') + ')' : ''));
    // V116.3: jugando el botón se guarda; en pausa regresa, y con una partida abierta pregunta antes de salir.
    check(await zc.evaluate(() => getComputedStyle(document.querySelector('#zonaCeroOverlay button')).display === 'none'), 'jugando, «← SE ME ESCAPÓ» no estorba');
    await marco.click('#pause');
    await zc.waitForTimeout(400);
    await zc.click('#zonaCeroOverlay button');
    check(await zc.evaluate(() => !!document.getElementById('zonaCeroOverlay') && /PIERDES LA PARTIDA/.test(document.querySelector('#zonaCeroOverlay button').textContent)), 'a media partida, el primer toque pregunta y no cierra');
    await zc.click('#zonaCeroOverlay button');
    await zc.waitForTimeout(600);
    const cerrado = await zc.evaluate(() => !document.getElementById('zonaCeroOverlay') && !document.body.classList.contains('zonaCeroOn') &&
      !document.getElementById('menu').hidden);
    check(cerrado, '«← SE ME ESCAPÓ» cierra Zona Cero, descarga la página 3D y vuelve al menú');
    await zc.context().close();
    }
  } finally {
    await browser.close();
  }
  console.log('\n' + ok + '/' + (ok + bad) + ' pruebas superadas');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
