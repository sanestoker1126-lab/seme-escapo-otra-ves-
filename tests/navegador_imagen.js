/* Memoria de video perdida, en Chromium (V116.1.2). Menos de un minuto.
   Uso:  node tests/navegador_imagen.js [carpeta de capturas]        (Playwright; no abre puertos)
   · Zona Cero: se le quita el contexto WebGL de verdad (WEBGL_lose_context) a media partida y debe volver a dibujar.
   · Niveles y Puente Grande: Chromium no deja quitar un contexto 2D a mano; se disparan los eventos que manda el navegador. */
'use strict';
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), OUT = process.argv[2];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png' };
if (OUT) fs.mkdirSync(OUT, { recursive: true });
let ok = 0, bad = 0;
const check = (c, m) => { c ? ok++ : bad++; console.log((c ? '✓ ' : '✗ ') + m); };
async function abrir(browser, url) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url()), f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (u.hostname !== 'game.local') return r.abort();
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' } });
  });
  const page = await ctx.newPage(); page.errores = [];
  page.on('pageerror', (e) => page.errores.push(String(e.message || e)));
  await page.goto('http://game.local/' + url);
  return page;
}
const listaZona = (p) => p.waitForFunction(() => typeof web3dGame !== 'undefined' && web3dGame.state === 'menu', null, { timeout: 40000 });
const colores = (p) => p.evaluate(() => { web3dGame.render(); const c = document.getElementById('game'), t = document.createElement('canvas'); t.width = 60; t.height = 30;
  const x = t.getContext('2d'); x.drawImage(c, 0, 0, 60, 30); const d = x.getImageData(0, 0, 60, 30).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); return s.size; });
const listo = (p) => p.waitForFunction(() => window.CAMION_QA && CAMION_QA.G && CAMION_QA.G.state === 'menu', null, { timeout: 30000 });

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    await Promise.all([(async () => {
      const p = await abrir(browser, 'zona_cero.html'); await listaZona(p);
      await p.evaluate(() => { document.getElementById('start').click(); }); await p.waitForTimeout(500);
      const antes = await colores(p);
      const r = await p.evaluate(async () => { const e = document.getElementById('game').getContext('webgl').getExtension('WEBGL_lose_context'); window.__e = e; window.__vieja = 1; e.loseContext(); await new Promise((r) => setTimeout(r, 400));
        return { state: web3dGame.state, aviso: document.getElementById('title').textContent, visible: !document.getElementById('banner').classList.contains('off') }; });
      check(r.state === 'pause' && r.visible && /Recuperando/.test(r.aviso), 'Zona Cero: al perder la imagen se pausa y avisa · ' + JSON.stringify(r));
      await p.evaluate(() => { window.__e.restoreContext(); });
      await p.waitForFunction(() => !window.__vieja, null, { timeout: 15000 }); await listaZona(p); await p.waitForTimeout(800);
      const despues = await colores(p);
      check(antes > 20 && despues > 20, 'Zona Cero: vuelve a dibujar (colores ' + antes + ' → ' + despues + ')');
      check(!p.errores.length, 'Zona Cero sin errores ' + p.errores.slice(0, 2).join(' | '));
    })(), (async () => {
      const p = await abrir(browser, 'Se_Me_Fue_El_Camion.html?qa=1'); await listo(p);
      await p.evaluate(() => { localStorage.setItem('camion-opt-quality', '4k'); CAMION_QA.opt.quality = '4k'; CAMION_QA.opt.cinematics = false; CAMION_QA.start(1, 0, true); window.__vieja = 1; });
      await p.waitForTimeout(700);
      const st = await p.evaluate(() => { document.getElementById('game').dispatchEvent(new Event('contextlost', { cancelable: true })); return CAMION_QA.G.state; });
      check(st === 'paused', 'niveles: al perder la imagen queda en pausa · ' + st);
      const guardado = await p.evaluate(() => { const k = Object.keys(localStorage).sort().join(); document.getElementById('game').dispatchEvent(new Event('contextrestored')); return k; });
      await p.waitForFunction(() => !window.__vieja, null, { timeout: 15000 }); await listo(p);
      const q = await p.evaluate(() => ({ q: CAMION_QA.opt.quality, k: Object.keys(localStorage).sort().join() }));
      check(q.q === 'auto', 'niveles: se abre de nuevo en el menú y deja el 4K · ' + q.q);
      check(guardado.split(',').every((k) => q.k.split(',').includes(k)), 'niveles: lo guardado sigue ahí');
      await p.evaluate(() => { window.__vieja = 2; document.getElementById('game').dispatchEvent(new Event('contextrestored')); }); await p.waitForTimeout(1500);
      check(await p.evaluate(() => window.__vieja === 2), 'niveles: una segunda pérdida enseguida no la deja recargando sin parar');
      check(!p.errores.length, 'niveles sin errores ' + p.errores.slice(0, 2).join(' | '));
    })(), (async () => {
      const p = await abrir(browser, 'puente_grande_sobrevive.html?integrado=1');
      await p.waitForFunction(() => typeof GAME !== 'undefined' && typeof update === 'function' && Atlas.ready, null, { timeout: 30000 });
      const r = await p.evaluate(async () => { startRun(); await new Promise((r) => setTimeout(r, 600)); const t0 = PG_TILES, n = GAME.tick;
        CV.dispatchEvent(new Event('contextlost')); const s = GAME.state; CV.dispatchEvent(new Event('contextrestored')); GAME.state = 'PLAY'; await new Promise((r) => setTimeout(r, 500));
        return { s, nuevos: !!t0 && !!PG_TILES && PG_TILES !== t0, sigue: GAME.tick > n }; });
      check(r.s === 'PAUSE' && r.nuevos && r.sigue, 'Puente Grande: pausa, rehace sus dibujos y la partida sigue · ' + JSON.stringify(r));
      check(!p.errores.length, 'Puente Grande sin errores ' + p.errores.slice(0, 2).join(' | '));
    })()]);
  } finally { await browser.close(); }
  console.log('\n' + ok + '/' + (ok + bad) + ' comprobaciones superadas'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
