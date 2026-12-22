// Reto Bluetooth entre la 10.ª entrega y el código REAL de la 9.ª (no una imitación): dos pestañas del mismo Chromium, cada
// una con su versión, conectadas por el transporte de prueba del propio juego (?net=test). En las dos direcciones, con Sofi
// herida a 45 % de vida y los dos de cerca (mismo paso en los dos), pegándose. Lo importante: que no se desincronicen y que las dos usen las reglas de antes.
// Uso: node qa/runs/2026-12-22b/reto_versiones.mjs CARPETA_VIEJA   (p. ej. git worktree add ../v9 9c31a81)
import { spawn } from 'node:child_process'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const NEW = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), OLD = path.resolve(process.argv[2] || '.'), PORT = 8849, BASE = `http://127.0.0.1:${PORT}`;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]), m = /^\/(nueva|vieja)\/(.*)$/.exec(u), root = m && (m[1] === 'nueva' ? NEW : OLD), f = root && path.normalize(path.join(root, m[2])); if (!f || !f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(PORT, '127.0.0.1');
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + m); if (!c) fails++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch();
try {
  for (const [host, guest] of [['nueva', 'vieja'], ['vieja', 'nueva']]) {
    console.log(`=== anfitrión ${host} · invitado ${guest} ===`); const errs = [], ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: 'block' });
    const open = async (v) => { const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(v + ': ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/GL Driver/.test(m.text())) errs.push(v + ': ' + m.text()); });
      await p.goto(`${BASE}/${v}/game.html?net=test`, { waitUntil: 'load', timeout: 60000 }); await p.waitForFunction(() => window.__READY === true, null, { timeout: 60000 });
      await p.evaluate(() => { PGStore.set('gameSpeed', '80'); window.__desync = []; PGNet.on('desync', (d) => window.__desync.push(d.frame)); const S = PGSim.step; PGSim.step = function (m, d, i) { if (m.phase === 'fight' && !window.__hecho) { window.__hecho = m.frame; m.fighters[1].hp = Math.floor(m.fighters[1].maxHp * 0.45); m.fighters[0].x = 440; m.fighters[1].x = 495; } const r = S.call(this, m, d, i); if (m.fighters[1].transformed && !window.__tr) window.__tr = m.frame; return r; }; window.__PGGAME.fe.netMenu(); }); return p; };
    const A = await open(host), B = await open(guest);
    await A.click('#n-host'); await wait(300); await B.click('#n-scan'); await B.waitForSelector('.pg-netdev button', { timeout: 10000 }); await B.click('.pg-netdev button');
    for (const p of [A, B]) await p.waitForFunction(() => window.__PGGAME.fe._scene === 'netlobby', null, { timeout: 15000 }); await wait(400);
    await B.click('.pg-cell[data-id="sofi"]'); await wait(200); const N = host === 'nueva' ? A : B, note = await N.evaluate(() => { const n = document.querySelector('.pg-netnotice'); return n && !n.hidden ? n.textContent : ''; });
    ok(/versión anterior/.test(note), `la sala del teléfono con la versión nueva lo avisa: «${note}»`);
    await A.click('#s-go'); await B.click('#s-go'); for (const p of [A, B]) await p.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.mode === 'net' && G.match.phase === 'fight'; }, null, { timeout: 60000 });
    // los dos pegan de verdad durante la pelea (las entradas viajan por la red de prueba)
    for (let i = 0; i < 9; i++) { for (const p of [A, B]) await p.evaluate((i) => { const c = window.__PGGAME.p1ctl; c.held.right = i % 3 === 0; c.held.left = false; c._pressed[['punch', 'kick', 'punch'][i % 3]] = true; }, i); await wait(550); }
    const st = (p) => p.evaluate(() => { const G = window.__PGGAME, m = G.match, s = PGNet.stats(); return { frame: m.frame, tr: window.__tr || 0, hecho: window.__hecho, humanos: m.human || null, hp: m.fighters.map((f) => f.hp), desync: window.__desync.slice(), sp: G.speed, st: s }; });
    const [a, b] = await Promise.all([st(A), st(B)]);
    ok(!a.desync.length && !b.desync.length && a.frame > 150 && b.frame > 150 && (a.hp[0] < 300 || a.hp[1] < 135), `sin desincronización (${a.desync.length + b.desync.length} avisos) tras ${a.frame} / ${b.frame} pasos (vida ${a.hp} / ${b.hp})`);
    ok(a.hecho > 0 && a.hecho === b.hecho && !a.tr && !b.tr && !a.humanos && !b.humanos, 'reglas de la 9.ª en los dos: Sofi no se transforma sola y los golpes salen con preparación');
    ok(a.sp === b.sp, `misma velocidad en los dos (${a.sp * 100} %)`); ok(!errs.length, `sin errores de consola${errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''}`); await ctx.close();
  }
} catch (e) { ok(false, 'excepción: ' + (e && e.stack || e)); } finally { await browser.close(); srv.close(); }
console.log(fails ? `\n${fails} FALLA(S)` : '\nTODO OK'); process.exit(fails ? 1 : 0);
