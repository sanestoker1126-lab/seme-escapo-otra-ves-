// Mide el RETRASO del golpe: desde que se aprieta la tecla (hora del evento keydown) hasta que el cuadro con el luchador
// atacando YA está dibujado por la gráfica (readPixels obliga a terminar ESE dibujo, no el de la escena anterior). Teléfono simulado 873×393 a densidad
// 2.75, Tobi contra La Tapia, sin controles táctiles. OJO: Chromium sin tarjeta gráfica dibuja con el PROCESADOR; sirve
// para comparar versiones entre sí, NO dice cuántos milisegundos tendrá un teléfono.
// Uso: node latencia.mjs ROOT PUERTO NIVEL(auto|alta|media|ahorro|-) VELOCIDAD(80|100) [repeticiones]
import { spawn } from 'node:child_process'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(process.argv[2]), PORT = +process.argv[3], LV = process.argv[4], SP = process.argv[5] || '80', N = +(process.argv[6] || 20), BASE = `http://127.0.0.1:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() { for (let i = 0; i < 100; i++) { const ok = await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false))); if (ok) return true; await wait(200); } return false; }
const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : NaN; };
const p90 = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(b.length * 0.9))] : NaN; };
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
let browser;
try {
  if (!(await up())) throw new Error('servidor');
  browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 873, height: 393 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true });
  await ctx.addInitScript(([lv, sp]) => { const k = 'pg_combate_opts_v1', o = JSON.parse(localStorage.getItem(k) || '{}'); o.touchPad = 'off'; o.gameSpeed = sp; if (lv !== '-') { o.gfx = lv; o.gfxV = 2; } localStorage.setItem(k, JSON.stringify(o)); }, [LV, SP]);
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 }); await page.waitForFunction(() => window.__READY === true, null, { timeout: 90000 });
  await page.evaluate((lv) => { if (window.PGQuality && lv !== 'auto') PGQuality.Governor.prototype.feed = function () { return -1; };   // nivel fijo
    const G = window.__PGGAME, fe = G.fe; Object.assign(fe.sel, { mode: 'versus', p1: 'tobi', p2: 'calavera', trajes: null, stage: 0, tag: null, track: null, mods: null }); fe._startMatch(); }, LV);
  await page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.running && G.match.phase === 'fight' && G.render; }, null, { timeout: 90000 });
  await page.evaluate(() => {
    const G = window.__PGGAME, R = G.render, orig = R.render.bind(R), rr = G.app.renderer, draw = rr.render.bind(rr), gl = rr.gl; window.__lat = []; window.__press = null; window.__fi = []; let last = 0, armed = false;
    window.addEventListener('keydown', (e) => { if (String(e.key).toLowerCase() === 'j' && !e.repeat) window.__press = e.timeStamp; }, true);
    // escena lista con el ataque -> el siguiente dibujo del escenario es el que lo enseña (en la 9a salía un cuadro después)
    R.render = function (m) { const t0 = performance.now(); if (last) window.__fi.push(t0 - last); last = t0; const r = orig(m); if (window.__press != null && m.fighters[0].state === 'ATTACK') armed = true; return r; };
    rr.render = function (...a) { const r = draw(...a), main = a[0] && (a[0].container === G.app.stage || a[0] === G.app.stage);
      if (main && armed) { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); window.__lat.push(performance.now() - window.__press); window.__press = null; armed = false; } return r; };
  });
  for (let i = 0; i < N; i++) {
    await page.waitForFunction(() => { const G = window.__PGGAME, f = G.match.fighters[0]; return f.state !== 'ATTACK' && !G.match.hitstop && (window.__press == null); }, null, { timeout: 20000 });
    await wait(180 + Math.random() * 120);
    const n0 = await page.evaluate(() => window.__lat.length);
    await page.keyboard.press('j', { delay: 40 });
    await page.waitForFunction((n) => window.__lat.length > n, n0, { timeout: 5000 }).catch(() => {});
  }
  const r = await page.evaluate(() => ({ lat: window.__lat, fi: window.__fi, res: window.__PGGAME.app.renderer.resolution, rim: !!(window.__PGGAME.render && window.__PGGAME.render._rimOn), sp: window.__PGGAME.speed }));
  const lat = r.lat.filter((x) => x > 0 && x < 2000);
  console.log(JSON.stringify({ nivel: LV, velocidad: r.sp, res: r.res, luz: r.rim, golpes: lat.length, retraso_mediana_ms: +med(lat).toFixed(1), retraso_p90_ms: +p90(lat).toFixed(1), cuadro_mediana_ms: +med(r.fi).toFixed(1), errores: errs.length }));
} finally { if (browser) await browser.close(); server.kill(); }
