// Medición (evidencia de la 9.ª entrega): cuadros por segundo de una pelea con entradas fijas en cada nivel de
// "Calidad gráfica", con la red de seguridad APAGADA (nivel fijo) y después ENCENDIDA (qué decide sola).
// OJO: Chromium sin pantalla dibuja con el PROCESADOR (sin GPU real). Sirve para comparar niveles entre sí, NO para saber
// cuántos cuadros dará un teléfono: un teléfono dibuja con su GPU. Uso: node qa/runs/2026-12-22/medir_calidad.mjs
import { spawn } from 'node:child_process'; import path from 'node:path'; import http from 'node:http'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { console.log('NO EJECUTADA: falta Playwright'); process.exit(2); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), PORT = 8830, BASE = `http://127.0.0.1:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() { for (let i = 0; i < 100; i++) { const ok = await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false))); if (ok) return true; await wait(200); } return false; }
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
const CASES = [['alta', false], ['alta sin luz', false], ['media', false], ['ahorro', false], ['alta + red de seguridad', true]];
let browser;
try {
  if (!(await up())) { console.log('NO EJECUTADA: no arrancó server.mjs'); process.exit(2); }
  browser = await chromium.launch();
  for (const [name, gov] of CASES) {
    const lv = name.split(' ')[0];
    const ctx = await browser.newContext({ viewport: { width: 873, height: 393 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true });
    await ctx.addInitScript((lv) => { const k = 'pg_combate_opts_v1'; const o = JSON.parse(localStorage.getItem(k) || '{}'); o.gfx = lv; o.touchPad = 'off'; o.gameSpeed = '100'; localStorage.setItem(k, JSON.stringify(o)); }, lv);
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 }); await page.waitForFunction(() => window.__READY === true, null, { timeout: 90000 });
    await page.evaluate(([gov, name]) => {
      if (!gov) PGQuality.Governor.prototype.feed = function(){ return -1; };
      if (name === 'alta sin luz') PGRender.prototype.setRim = function(){ this._rimOn = false; return false; };
      const G = window.__PGGAME, fe = G.fe; Object.assign(fe.sel, { mode: 'versus', p1: 'tobi', p2: 'calavera', trajes: null, stage: 0, tag: null, track: null, mods: null }); fe._startMatch(); }, [gov, name]);
    await page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.match.phase === 'fight'; }, null, { timeout: 90000 });
    // entradas FIJAS: los dos caminan uno hacia el otro y pegan cada 20 cuadros (misma escena en cada nivel)
    await page.evaluate(() => { const G = window.__PGGAME; let n = 0;
      const mk = (dir) => ({ held: {}, snapshot: () => { n++; const p = (n % 40) === 0; return { x: dir, down: false, up: false, block: false, upPress: false, punchPress: p, kickPress: (n % 40) === 20, specialPress: false, superPress: false }; } });
      G.p1ctl = mk(1); G.p2ctl = mk(-1);
      // (solo en esta medición) la vida vuelve al máximo cada cuadro: nadie cae y la escena dura lo mismo en cada nivel
      window.__fr = 0; window.__t0 = 0; const tick = (t) => { if (!window.__t0) window.__t0 = t; window.__fr++; window.__t1 = t;
        if (G.match) for (const f of G.match.fighters) f.hp = f.maxHp; if (window.__fr < 100000) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    const SECS = gov ? 40 : 8; await wait(SECS * 1000);
    const r = await page.evaluate(() => { const G = window.__PGGAME, Q = G.qGov;
      return { fps: +(1000 * (window.__fr - 1) / Math.max(1, window.__t1 - window.__t0)).toFixed(1), res: G.app.renderer.resolution, rim: G.render._rimOn,
               gov: Q ? Q.mode : null, log: Q ? Q.log : [], dbgGL: (() => { try { const gl = G.app.renderer.gl, e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; } catch (x) { return '?'; } })() }; });
    console.log(`${name.padEnd(24)} ${String(r.fps).padStart(5)} cuadros/s · lienzo @${r.res} · luz ${r.rim ? 'sí' : 'no'} · red ${r.gov}${r.log.length ? ' · ' + r.log.map((x) => `${x.a} ${x.idx} (${x.fps})`).join(' → ') : ''} · errores ${errs.length}${errs.length ? ': ' + errs.join(' | ').slice(0, 200) : ''}`);
    if (name === 'alta') console.log('  gráfica: ' + r.dbgGL);
    await ctx.close();
  }
} finally { if (browser) await browser.close(); server.kill(); }
