/* Sofía: Zona Cero en teléfono: ningún botón táctil se monta sobre el marcador (HUD), sobre otro botón ni sale de la calle.
   Uso:  node tests/navegador_zona_cero_hud.js [carpeta de capturas]     (Playwright con Chromium; no abre puertos)
   Abre el juego, entra a Zona Cero por su iframe y mide las cajas reales en varios teléfonos, con el marcador normal,
   con los textos más largos que puede traer y con la barra del jefe. ZC_HTML=/ruta usa otro zona_cero.html (comparar). */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), OUT = process.argv[2];
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const PANTALLAS = [[568, 320], [640, 300], [740, 304], [844, 330], [640, 360], [667, 375], [740, 360], [800, 360], [844, 390], [899, 412], [915, 356], [915, 412], [932, 430], [360, 560], [360, 640], [390, 844], [412, 915]];
let ok = 0, bad = 0;
const check = (c, m) => { c ? ok++ : bad++; console.log((c ? '✓ ' : '✗ ') + m); };

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    await ctx.route('**/*', (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== 'game.local') return route.abort();
      const rel = decodeURIComponent(u.pathname);
      const f = rel === '/zona_cero.html' && process.env.ZC_HTML ? process.env.ZC_HTML : path.join(ROOT, rel);
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' } });
    });
    const page = await ctx.newPage(), errores = [];
    page.on('pageerror', (e) => errores.push(String(e.message || e)));
    await page.goto('http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1');
    await page.waitForFunction(() => window.CAMION_QA && CAMION_QA.G, null, { timeout: 30000 });
    await page.evaluate(() => { CAMION_QA.opt.cinematics = false; CAMION_QA.G.save.cleared = { calzada: 1 }; CAMION_QA.start('zona_cero', 0, true); });
    const zc = await (await page.waitForSelector('#zonaCeroOverlay iframe')).contentFrame();
    await zc.waitForFunction(() => typeof web3dGame !== 'undefined' && document.getElementById('start'), null, { timeout: 40000 });
    await zc.evaluate(() => { web3dGame.start(); document.getElementById('banner').style.display = 'none'; });
    await zc.waitForTimeout(600);
    await zc.evaluate(() => { document.getElementById('pause').click(); document.getElementById('banner').style.display = 'none'; document.getElementById('sofiaLine').style.display = 'none'; });
    for (const [w, h] of PANTALLAS) {
      await page.setViewportSize({ width: w, height: h });
      await zc.waitForTimeout(150);
      const r = await zc.evaluate(() => {
        const $ = (i) => document.getElementById(i), caja = (e) => e.getBoundingClientRect();
        const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        // Los textos más largos que arma hud() en la campaña y sus modos extra (portal, contrarreloj, recargando, marcando al jefe).
        const jefeLargo = web3dGame.levels.map((l) => l.boss.name).sort((a, b) => b.length - a.length)[0];
        const largo = { hp: '♥♥♥ 3/3', kills: '188', score: '128450', hits: 'x5', upgradeHud: '4 · ESCOPETA', levelHud: '⏱️ 2 · SAN JUAN DE DIOS', waveHud: '4/4',
          objectiveHud: 'Limpia 4 oleadas, vence al jefe y llega al portal · quedan 29', ammo: '↻ 88% 6/30', markHud: '⏳ 8s', timerLabel: '⏱️ RELOJ', timer: '12:45' };
        const antes = {}, boss = $('eliteHud'), nombreAntes = $('eliteName').textContent;
        const medir = () => {
          const v = caja($('viewport')), bad = []; let total = 0;
          const bot = ['crouchBtn', 'markBtn', 'jumpBtn', 'dodgeBtn', 'melee', 'fire', 'stick'].map((i) => [i, caja($(i))]);
          const hud = [...document.querySelectorAll('.hud .badge')].filter((b) => caja(b).width).map((b) => [b.textContent.trim(), caja(b)]);
          if (boss.classList.contains('on')) hud.push(['BARRA JEFE', caja(boss)]);
          for (const [n, b] of bot) {
            for (const [t, c] of hud) { const a = area(b, c); if (a > 0.5) { total += a; bad.push(n + '×' + t + '=' + Math.round(a)); } }
            for (const [m, c] of bot) if (m > n && area(b, c) > 0.5) bad.push(n + '×' + m);
            if (b.top < v.top - 0.5 || b.bottom > v.bottom + 0.5 || b.left < v.left - 0.5 || b.right > v.right + 0.5) bad.push(n + ' fuera');
            const c = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2);
            if (!c || !$(n).contains(c)) bad.push(n + ' no recibe el toque');
            if (b.width < 40 || b.height < 40) bad.push(n + ' chico ' + Math.round(b.width) + '×' + Math.round(b.height));
          }
          if (hud.length > 1 && boss.classList.contains('on')) for (const [t, c] of hud.slice(0, -1)) if (area(c, caja(boss)) > 0.5) bad.push('jefe×' + t);
          return { total: Math.round(total), bad, hudAbajo: Math.round(Math.max(...hud.map((x) => x[1].bottom)) - v.top), botArriba: Math.round(Math.min(...bot.map((x) => x[1].top)) - v.top), alto: Math.round(v.height) };
        };
        const normal = medir();
        for (const k in largo) { antes[k] = $(k).textContent; $(k).textContent = largo[k]; }
        const max = medir();
        $('markHud').textContent = '🎯 ' + jefeLargo + ' 6s'; $('eliteName').textContent = '⚠ 🔥 ENFURECIDO · ' + jefeLargo.toUpperCase(); boss.classList.add('on', 'boss');
        const jefe = medir();
        return { normal, largo: max, jefe, antes, nombreAntes };
      });
      if (OUT) await page.screenshot({ path: path.join(OUT, w + 'x' + h + '.png') });
      await zc.evaluate((r) => {
        document.getElementById('eliteHud').classList.remove('on', 'boss'); document.getElementById('eliteName').textContent = r.nombreAntes;
        for (const k in r.antes) document.getElementById(k).textContent = r.antes[k];
      }, r);
      for (const k of ['normal', 'largo', 'jefe']) check(!r[k].bad.length, w + '×' + h + ' ' + k + ' · calle ' + r[k].alto + ', marcador hasta ' + r[k].hudAbajo + ', botones desde ' + r[k].botArriba + (r[k].bad.length ? ' · ' + r[k].bad.join(', ') : ''));
    }
    // Jefe de verdad: la barra la enciende el juego, no la prueba.
    await page.setViewportSize({ width: 640, height: 360 });
    const real = await zc.evaluate(async () => {
      const G = web3dGame, espera = (ms) => new Promise((r) => setTimeout(r, ms));
      G.reset(); G.start(); G.spawnClock = 1000; G.zombies.length = 0; G.player.inv = 999;
      const d = G.levels[0].boss; G.spawnZombie(d.type, true, d); const z = G.zombies[G.zombies.length - 1];
      z.pos.x = 0; z.pos.z = G.player.pos.z - 8; z.emerge = 0; z.atkCool = 999; z.enraged = true;
      await espera(500);
      const b = document.getElementById('eliteHud'), c = b.getBoundingClientRect(), n = document.getElementById('eliteName').textContent;
      const toca = ['crouchBtn', 'markBtn', 'jumpBtn', 'dodgeBtn', 'melee', 'fire', 'stick'].filter((i) => { const r = document.getElementById(i).getBoundingClientRect();
        return Math.min(r.right, c.right) - Math.max(r.left, c.left) > 0.5 && Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top) > 0.5; });
      return { visible: b.classList.contains('on') && b.classList.contains('boss') && c.width > 150, n, toca };
    });
    if (OUT) await page.screenshot({ path: path.join(OUT, 'jefe_real_640x360.png') });
    check(real.visible && real.n.startsWith('⚠ 🔥 ENFURECIDO · ') && !real.toca.length, 'jefe real en 640×360: ' + real.n + (real.toca.length ? ' · toca ' + real.toca : ''));
    check(!errores.length, 'sin errores de JavaScript' + (errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''));
  } finally { await browser.close(); }
  console.log('\n' + ok + '/' + (ok + bad) + ' comprobaciones superadas');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
