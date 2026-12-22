// Evidencia de la 9.ª entrega: captura la MISMA escena (Tobi contra La Tapia, Puente Grande, teléfono 873×393 a densidad
// 2.75, 2.5 s después del «Fight!») con el juego de ROOT. Con la 8.ª entrega (commit 5f33293) da el «antes»; con esta, el
// «ahora» en Calidad Alta (si existe PGQuality, la red se fija para que no baje en Chromium sin GPU).
// Uso: node qa/runs/2026-12-22/antes_despues.mjs ROOT salida.png PUERTO ; luego componer_antes_despues.py antes.png ahora.png DIR
import { spawn } from 'node:child_process'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3]), PORT = +process.argv[4], BASE = `http://127.0.0.1:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() { for (let i = 0; i < 100; i++) { const ok = await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false))); if (ok) return true; await wait(200); } return false; }
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
let browser;
try {
  if (!(await up())) throw new Error('servidor');
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 873, height: 393 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { const k = 'pg_combate_opts_v1', o = JSON.parse(localStorage.getItem(k) || '{}'); o.touchPad = 'off'; o.gfx = 'alta'; localStorage.setItem(k, JSON.stringify(o)); });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 }); await page.waitForFunction(() => window.__READY === true, null, { timeout: 90000 });
  await page.evaluate(() => { if (window.PGQuality) PGQuality.Governor.prototype.feed = function () { return -1; };
    const G = window.__PGGAME, fe = G.fe; Object.assign(fe.sel, { mode: 'versus', p1: 'tobi', p2: 'calavera', trajes: null, stage: 0, tag: null, track: null, mods: null }); fe._startMatch(); });
  await page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.running && G.match.phase === 'fight'; }, null, { timeout: 90000 });
  await wait(2500);
  const info = await page.evaluate(() => { const G = window.__PGGAME, r = G.app.renderer; return { res: r.resolution, w: (G.app.canvas || r.canvas).width, rim: G.render && G.render._rimOn }; });
  await page.screenshot({ path: OUT });
  console.log(JSON.stringify(info), 'errores', errs.length);
} finally { if (browser) await browser.close(); server.kill(); }
