// ¿Qué estado de la pelea está en la PANTALLA? Cuenta, por cuadro del navegador, el orden entre "el juego avanza y acomoda la
// escena" (G.render.render) y "la gráfica dibuja" (app.renderer.render), y cuántos cuadros tarde sale cada golpe dibujado.
// Uso: node orden.mjs ROOT PUERTO NIVEL
import { spawn } from 'node:child_process'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(process.argv[2]), PORT = +process.argv[3], LV = process.argv[4] || '-', BASE = `http://127.0.0.1:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() { for (let i = 0; i < 100; i++) { const ok = await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false))); if (ok) return true; await wait(200); } return false; }
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
let browser;
try {
  if (!(await up())) throw new Error('servidor');
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 873, height: 393 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true });
  await ctx.addInitScript((lv) => { const k = 'pg_combate_opts_v1', o = JSON.parse(localStorage.getItem(k) || '{}'); o.touchPad = 'off'; if (lv !== '-') { o.gfx = lv; o.gfxV = 2; } localStorage.setItem(k, JSON.stringify(o)); }, LV);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 }); await page.waitForFunction(() => window.__READY === true, null, { timeout: 90000 });
  await page.evaluate(() => { const G = window.__PGGAME, fe = G.fe; Object.assign(fe.sel, { mode: 'versus', p1: 'tobi', p2: 'calavera', trajes: null, stage: 0, tag: null, track: null, mods: null }); fe._startMatch(); });
  await page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.running && G.match.phase === 'fight' && G.render; }, null, { timeout: 90000 });
  const r = await page.evaluate(() => new Promise((done) => {
    const G = window.__PGGAME, R = G.render, rr = G.app.renderer, o1 = R.render.bind(R), o2 = rr.render.bind(rr); const seq = []; let frame = 0; const t0 = performance.now();
    const tick = () => { frame++; if (performance.now() - t0 < 3000) requestAnimationFrame(tick); else { R.render = o1; rr.render = o2; done(seq); } }; requestAnimationFrame(tick);
    R.render = (m) => { seq.push(['escena', frame]); return o1(m); };
    rr.render = (...a) => { if (a[0] && (a[0].container === G.app.stage || a[0] === G.app.stage)) seq.push(['dibujo', frame]); return o2(...a); };
  }));
  // pares consecutivos: tras acomodar la escena, ¿el dibujo llega en el MISMO cuadro del navegador o en el siguiente?
  let same = 0, next = 0, others = 0;
  for (let i = 0; i < r.length - 1; i++) if (r[i][0] === 'escena') { const j = r.slice(i + 1, i + 4).find((e) => e[0] === 'dibujo'); if (!j) { others++; continue; } if (j[1] === r[i][1]) same++; else if (j[1] === r[i][1] + 1) next++; else others++; }
  console.log(JSON.stringify({ root: path.basename(ROOT), nivel: LV, primeros: r.slice(0, 8).map((e) => e[0] + '@' + e[1]).join(' '), escena_y_dibujo_mismo_cuadro: same, dibujo_un_cuadro_tarde: next, otros: others, errores: errs.length }));
} finally { if (browser) await browser.close(); server.kill(); }
