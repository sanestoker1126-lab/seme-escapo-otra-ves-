// Reto Bluetooth entre la 11.ª entrega y el código REAL de la 10.ª (no una imitación): dos pestañas del mismo Chromium, cada una con su
// versión, unidas por el transporte de prueba del propio juego (?net=test). Con golpes distintos la pelea se rompería: debe avisarse en los
// DOS teléfonos (el viejo también) y no empezar, aunque el viejo toque ¡Listo!. En las dos direcciones, y sin errores de consola.
// Uso: node qa/runs/2026-12-22c/reto_versiones.mjs CARPETA_VIEJA   (p. ej. git worktree add ../v10 fcfb558)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const NEW = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), OLD = path.resolve(process.argv[2] || '.'), PORT = 8851, BASE = `http://127.0.0.1:${PORT}`;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.svg': 'image/svg+xml', '.webmanifest': 'application/json' };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]), m = /^\/(nueva|vieja)\/(.*)$/.exec(u), root = m && (m[1] === 'nueva' ? NEW : OLD), f = root && path.normalize(path.join(root, m[2])); if (!f || !f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(PORT);
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + m); if (!c) fails++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch();
try {
  for (const [host, guest] of [['nueva', 'vieja'], ['vieja', 'nueva']]) {
    console.log(`=== anfitrión ${host} · invitado ${guest} ===`); const errs = [], ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' });
    const open = async (v) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(v + ': ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/GL Driver/.test(m.text())) errs.push(v + ': ' + m.text()); });
      await p.goto(`${BASE}/${v}/game.html?net=test`, { waitUntil: 'load', timeout: 60000 }); await p.waitForFunction(() => window.__READY === true, null, { timeout: 60000 }); await p.evaluate(() => window.__PGGAME.fe.netMenu()); return p; };
    const [A, B] = [await open(host), await open(guest)], nueva = host === 'nueva' ? A : B, vieja = host === 'nueva' ? B : A;
    await A.click('#n-host'); await wait(300); await B.click('#n-scan'); await B.waitForSelector('.pg-netdev button', { timeout: 10000 }); await B.click('.pg-netdev button');
    for (const p of [A, B]) await p.waitForFunction(() => window.__PGGAME.fe._scene === 'netlobby', null, { timeout: 15000 }); await wait(500);
    const nota = (p) => p.evaluate(() => { const n = document.querySelector('.pg-netnotice'); return n && !n.hidden ? n.textContent : ''; }), nn = await nota(nueva), nv = await nota(vieja);
    ok(/\(3; la tuya: 4\)/.test(nn) && /no puede empezar/.test(nn), `teléfono nuevo: «${nn}»`); ok(/\(4; la tuya: 3\)/.test(nv), `teléfono con la 10.ª: «${nv}»`);
    ok(await nueva.evaluate(() => document.querySelector('#s-go').disabled), 'en el nuevo, ¡Listo! está desactivado');
    await vieja.click('#s-go'); await nueva.evaluate(() => document.querySelector('#s-go').click()); await wait(1200);
    const sc = await Promise.all([A, B].map((p) => p.evaluate(() => { const G = window.__PGGAME; return G.fe._scene + (G.running && G.match ? ' (peleando)' : ''); }))); ok(sc.every((x) => x === 'netlobby'), `aunque el viejo toque ¡Listo!, no empieza (${sc.join(' / ')})`);
    ok(!errs.length, `sin errores de consola${errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''}`); await ctx.close();
  }
} catch (e) { ok(false, 'excepción: ' + (e && e.stack || e)); } finally { await browser.close(); srv.close(); }
console.log(fails ? `\n${fails} FALLA(S)` : '\nTODO OK'); process.exit(fails ? 1 : 0);
