/* ATRÁS y gesto del borde en cada pantalla, con el juego servido como en la app.
   Uso: node android/herramientas/atras.cjs <carpeta> <menus | niveles | historia | puente | zona>   (zona, sin nada más corriendo) */
'use strict';
const { abrirApp, chromium } = require('./app.cjs');
const WWW = require('path').resolve(process.argv[2]), PARTE = process.argv[3];
const VERSION = /version:\s*'([\d.]+)'/.exec(require('fs').readFileSync(require('path').join(WWW, 'js/core/config.js'), 'utf8'))[1];
let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else bad++; console.log((c ? '✓ ' : '✗ ') + m); };
const espera = (p, fn, arg, ms = 20000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);

(async () => {
  const browser = await chromium.launch();
  const nueva = async (opc) => {
    const p = await abrirApp(browser, WWW, Object.assign({ query: '?qa=1' }, opc));
    await espera(p, () => window.CAMION_QA && CAMION_QA.G && document.body.dataset.panel !== undefined);
    return p;
  };
  const fin = async (p, que) => {
    check(p.errores.length === 0, que + ': sin errores de JavaScript ni de consola' + (p.errores.length ? ' → ' + [...new Set(p.errores)].slice(0, 3).join(' | ') : ''));
    check(p.red.faltan.size === 0 && p.red.fuera.size === 0, que + ': no pide archivos que falten en la app ni nada de internet' +
      (p.red.faltan.size ? ' → faltan ' + [...p.red.faltan].slice(0, 8).join(', ') : '') + (p.red.fuera.size ? ' → fuera ' + [...p.red.fuera].slice(0, 4).join(', ') : ''));
    await p.context().close();
  };
  try {
    if (PARTE === 'menus') {
      // La portada solo sale sin ?qa=1: aquí se abre como en la app, sin parámetros.
      const t = await abrirApp(browser, WWW, {});
      await espera(t, () => document.body.dataset.panel === 'title' && !document.getElementById('titleStart').disabled, null, 40000);
      let e = await t.estado();
      check(e.panel === 'title' && await t.atras() === false, 'portada: ATRÁS minimiza la app (panel ' + e.panel + ')');
      const ver = await t.evaluate(() => document.getElementById('titleVersion').textContent);
      check(ver.includes('V' + VERSION + ' '), 'la portada dice la versión: ' + ver.trim());
      check(await t.evaluate(() => !navigator.serviceWorker || !navigator.serviceWorker.controller), 'en la app no se instala el service worker');
      await t.tap('#titleStart', { force: true });   // el botón late: nunca está «quieto»
      await espera(t, () => document.body.dataset.panel !== 'title');
      e = await t.estado();
      check(e.panel === 'menu' && await t.atras() === false && (await t.estado()).panel === 'menu', 'menú: ATRÁS minimiza la app');
      for (const [boton, panel] of [['#btnOptions', 'optionsPanel'], ['#btnHowto', 'guide'], ['#btnShop', 'shopPanel'], ['#btnProgress', 'progressPanel']]) {
        await t.tap(boton); await t.waitForTimeout(350);
        const a = (await t.estado()).panel, r = await t.atras(), b = (await t.estado()).panel;
        check(a === panel && r === true && b === 'menu', boton + ' abre ' + a + '; ATRÁS lo cierra y queda en ' + b);
      }
      // Exportar: en la app no hay descarga; el juego le pasa el archivo a Android.
      await t.tap('#btnOptions'); await t.waitForTimeout(300);
      const id = await t.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /EXPORTAR/i.test(x.textContent)); if (!b) return null; b.click(); return b.id || b.textContent.trim(); });
      await t.waitForTimeout(300);
      const g = await t.evaluate(() => (window.__guardado || [])[0] || null);
      check(!!g && /\.json$/.test(g[0]) && JSON.parse(g[1]).partida, 'exportar (' + id + ') entrega a Android «' + (g && g[0]) + '»');
      await t.atras();
      await fin(t, 'menús');
    }
    if (PARTE === 'niveles') {
      const p = await nueva();
      const plan = await p.evaluate(() => { const L = CAMION.LEVELS; return L.MISSIONS.map((_, i) => i).concat(Object.keys(L.SPECIAL_MISSIONS || {}).filter((k) => k !== 'puente_grande')).concat(['calzada', 'motocross']); });
      const vistos = [];
      for (const m of [...new Set(plan)]) {
        await p.evaluate((x) => { const Q = CAMION_QA; Q.opt.cinematics = false; Q.start(x, 0, true); }, m);
        const jugando = await espera(p, () => !document.body.dataset.panel && document.body.classList.contains('playing'), null, 25000);
        await p.waitForTimeout(500);
        const a = await p.estado(), r1 = await p.atras(), b = await p.estado(), r2 = await p.atras(), c = await p.estado();
        const bien = jugando && a.borde === true && r1 === true && b.panel === 'pausePanel' && b.borde === false && r2 === true && c.panel === '' && c.borde === true;
        vistos.push((bien ? '' : 'MAL ') + m + (bien ? '' : ' ' + JSON.stringify([jugando, a, r1, b, r2, c])));
        await p.evaluate(() => CAMION_QA.menu()); await p.waitForTimeout(250);
      }
      check(vistos.length === 9 && !vistos.some((v) => v.startsWith('MAL')), vistos.length + ' mundos: ATRÁS pausa y vuelve a la partida; el borde solo se protege jugando → ' + vistos.join(', '));
      await fin(p, 'niveles');
    }
    const marcoDe = async (p, sel) => (await p.waitForSelector(sel, { state: 'attached', timeout: 20000 })).contentFrame();
    const esperaF = (f, fn, ms = 40000) => f.waitForFunction(fn, null, { timeout: ms }).then(() => true, () => false);
    if (PARTE === 'puente') {
      const p = await nueva(); let e, r;
      // Llegada (cinemática), título, partida, pausa, seguir y la pregunta antes de salir.
      await p.evaluate(() => { const Q = CAMION_QA; Q.opt.cinematics = true; Q.start('puente_grande', 0, false); });
      const cine = await espera(p, () => CAMION.ToxiPlayer && CAMION.ToxiPlayer.active, null, 8000);
      if (cine) { r = await p.atras(900); check(r === true && await p.evaluate(() => !CAMION.ToxiPlayer.active), 'Puente Grande: ATRÁS salta la cinemática de llegada'); }
      else check(false, 'Puente Grande: no apareció la cinemática de llegada');
      let pg = await marcoDe(p, '#surviveFrame');
      check(await esperaF(pg, () => typeof GAME !== 'undefined' && GAME.state === 'TITLE' && typeof PG_ATRAS === 'function'), 'Puente Grande: sale su título');
      e = await p.estado(); check(/surviveOn/.test(e.clase) && e.borde === true, 'Puente Grande abierto y con el borde protegido');
      r = await p.atras(900); e = await p.estado();
      check(r === true && !/surviveOn/.test(e.clase) && e.panel === 'menu' && e.borde === false, 'Puente Grande: en su título, donde no hay nada que perder, ATRÁS vuelve al menú (' + e.panel + ')');
      await p.evaluate(() => { CAMION_QA.opt.cinematics = false; CAMION_QA.start('puente_grande', 0, true); });
      pg = await marcoDe(p, '#surviveFrame');
      await esperaF(pg, () => typeof GAME !== 'undefined' && GAME.state === 'TITLE' && !!document.querySelector('[data-foco]'));
      await p.waitForTimeout(700);
      await pg.tap('[data-foco]');
      check(await esperaF(pg, () => GAME.state === 'PLAY'), 'Puente Grande: JUGAR empieza la partida');
      r = await p.atras(500); e = await p.estado();
      check(r === true && /surviveOn/.test(e.clase) && await pg.evaluate(() => GAME.state) === 'PAUSE', 'Puente Grande: a media partida ATRÁS pone pausa, no la cierra');
      r = await p.atras(500);
      check(r === true && await pg.evaluate(() => GAME.state) === 'PLAY', 'Puente Grande: otra vez ATRÁS sigue la partida');
      await p.atras(700);
      const salir = await pg.$('[data-h="salir"]');
      check(!!salir, 'Puente Grande: la pausa trae SALIR');
      if (salir) {
        const antes = (await salir.innerText()).trim(); await salir.tap(); await p.waitForTimeout(500);
        const s2 = await pg.$('[data-h="salir"]'), luego = s2 ? (await s2.innerText()).trim() : '';
        e = await p.estado(); check(/surviveOn/.test(e.clase) && luego !== antes, 'Puente Grande: el primer toque en SALIR pregunta («' + antes.replace(/\s+/g, ' ') + '» → «' + luego.replace(/\s+/g, ' ') + '»)');
        await s2.tap(); await p.waitForTimeout(1000); e = await p.estado();
        check(!/surviveOn/.test(e.clase) && e.panel === 'menu' && e.borde === false, 'Puente Grande: el segundo vuelve al menú');
      }
      check(await p.atras() === false, 'y ATRÁS en el menú minimiza la app');
      await fin(p, 'Puente Grande');
    }
    if (PARTE === 'zona') {
      const p = await nueva(); let e, r;
      await p.evaluate(() => { const Q = CAMION_QA; Q.G.save.cleared = Object.assign({}, Q.G.save.cleared, { calzada: 1 }); Q.menu(); });
      await p.waitForTimeout(700); e = await p.estado();
      if (e.tarjeta) { r = await p.atras(); check(r === true && !(await p.estado()).tarjeta, 'la tarjeta «Zona Cero desbloqueada» se cierra con ATRÁS'); }
      else check(false, 'no apareció la tarjeta de Zona Cero');
      await p.evaluate(() => CAMION_QA.start('zona_cero'));
      let zc = await marcoDe(p, '#zonaCeroOverlay iframe');
      await zc.waitForSelector('#start', { timeout: 60000 }); await esperaF(zc, () => typeof ZC_ATRAS === 'function' && window.web3dGame && web3dGame.state === 'menu', 25000);
      await p.waitForTimeout(600); e = await p.estado(); check(e.zona && e.borde === false, 'Zona Cero: en su menú el gesto del borde sí funciona');
      r = await p.atras(900); e = await p.estado();
      check(r === true && !e.zona && e.panel === 'menu', 'Zona Cero: desde su menú ATRÁS vuelve al juego');
      await p.evaluate(() => CAMION_QA.start('zona_cero')); zc = await marcoDe(p, '#zonaCeroOverlay iframe');
      await zc.waitForSelector('#start', { timeout: 60000 }); await esperaF(zc, () => typeof ZC_ATRAS === 'function' && window.web3dGame && web3dGame.state === 'menu', 25000); await p.waitForTimeout(500);
      await zc.tap('#start'); check(await esperaF(zc, () => web3dGame.state === 'play', 25000), 'Zona Cero: ENTRAR empieza la zona');
      await p.waitForTimeout(700); e = await p.estado(); check(e.zona && e.borde === true, 'Zona Cero: jugando, el borde queda protegido');
      r = await p.atras(700); e = await p.estado(); check(r === true && e.zona && e.borde === false && await zc.evaluate(() => web3dGame.state) === 'pause', 'Zona Cero: a media partida ATRÁS pone pausa');
      r = await p.atras(700); check(r === true && await zc.evaluate(() => web3dGame.state) === 'play', 'Zona Cero: otra vez ATRÁS sigue la partida');
      await zc.evaluate(() => { for (let i = 0; i < 130; i++) { web3dGame.zombies.length = 0; web3dGame.update(0.05); } });   // con menos de 5 s jugados no pregunta: no hay nada que perder
      await p.atras(700); await zc.tap('#menuBtn'); await p.waitForTimeout(400);
      check(await zc.evaluate(() => web3dGame.state) === 'pause', 'Zona Cero: el primer toque en «Zonas» pregunta y no tira la partida');
      await zc.tap('#menuBtn'); await p.waitForTimeout(600); check(await zc.evaluate(() => web3dGame.state) === 'menu', 'Zona Cero: el segundo lleva a las zonas');
      r = await p.atras(900); e = await p.estado(); check(r === true && !e.zona && e.panel === 'menu' && e.borde === false, 'Zona Cero: ya en sus zonas, ATRÁS vuelve al menú');
      check(await p.atras() === false, 'y otra vez ATRÁS en el menú minimiza la app');
      await fin(p, 'Zona Cero');
    }
    if (PARTE === 'historia') {
      const p = await nueva(); let r;
      // Cinemáticas de la historia, de jefe, tarjeta de episodio y créditos.
      for (const [nombre, abre, panel] of [
        ['película (cinemática)', () => CAMION_QA.ui.showCinematic(() => CAMION_QA.menu()), 'cinematic'],
        ['introducción', () => CAMION_QA.ui.showIntro(() => CAMION_QA.menu()), 'intro'],
        ['créditos', () => CAMION_QA.ui.showCredits(), 'credits']]) {
        try { await p.evaluate(abre); } catch (x) { check(false, nombre + ': ' + String(x.message).slice(0, 120)); continue; }
        await p.waitForTimeout(300);
        const a = (await p.estado()).panel; r = await p.atras(500); const b = (await p.estado()).panel;
        check(a === panel && r === true && b !== panel, nombre + ': ATRÁS la salta (' + a + ' → ' + (b || 'jugando') + ')');
      }
      await fin(p, 'historia');
    }
  } finally { await browser.close(); }
  console.log(PARTE + ': ' + ok + ' bien, ' + bad + ' mal');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(PARTE, e); process.exit(2); });
