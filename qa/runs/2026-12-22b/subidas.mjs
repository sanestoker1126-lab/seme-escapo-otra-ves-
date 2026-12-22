// ¿El cuadro donde CONECTA un golpe tarda más que los demás? Mide el tiempo del procesador (JS) por cuadro: simulación+escena
// y dibujo (envío a la gráfica), y cuántas texturas se suben en ese cuadro (textos del marcador que se rehacen).
// El rival no se defiende y se le repone la vida para que la pelea no acabe. Uso: node subidas.mjs ROOT PUERTO NIVEL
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
  await page.evaluate(() => { if (window.PGQuality) PGQuality.Governor.prototype.feed = function () { return -1; };
    const G = window.__PGGAME, fe = G.fe; Object.assign(fe.sel, { mode: 'versus', p1: 'tobi', p2: 'calavera', trajes: null, stage: 0, tag: null, track: null, mods: null }); fe._startMatch(); });
  await page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.running && G.match.phase === 'fight' && G.render; }, null, { timeout: 90000 });
  const r = await page.evaluate(() => new Promise((done) => {
    const G = window.__PGGAME, m = G.match, R = G.render, rr = G.app.renderer, gl = rr.gl, o1 = R.render.bind(R), o2 = rr.render.bind(rr), S = PGSim.step;
    const out = []; let dims = []; let cur = null, up = 0, px = 0, hit = false, hs0 = 0;
    for (const k of ['texImage2D', 'texSubImage2D']) { const f = gl[k].bind(gl); gl[k] = (...a) => { up++; const s = a[a.length - 1]; if (s && s.width) { px += s.width * s.height; dims.push(`${s.constructor.name.replace('HTML', '').replace('Element', '')} ${s.width}x${s.height}`); } else dims.push('vacía ' + a.slice(3, 5).join('x')); return f(...a); }; }
    PGSim.step = (mm, d, i) => { const t = performance.now(); const r0 = S(mm, d, i); if (cur) cur.sim += performance.now() - t; if (mm.hitstop > hs0) hit = true; hs0 = mm.hitstop; mm.fighters[1].hp = mm.fighters[1].maxHp || 1000; mm.timer = 5000; return r0; };
    R.render = (mm) => { const t = performance.now(); const x = o1(mm); if (cur) cur.scene = performance.now() - t; return x; };
    rr.render = (...a) => { const t = performance.now(); const x = o2(...a); if (cur) cur.draw += performance.now() - t; return x; };
    const t0 = performance.now(); let n = 0;
    const tick = () => { if (cur) { cur.up = up; cur.px = px; cur.hit = hit; cur.dims = dims; cur.st = m.fighters[0].move; cur.fr = m.frame; out.push(cur); } dims = []; up = px = 0; hit = false; cur = { sim: 0, scene: 0, draw: 0 };
      const f = m.fighters[0], g = m.fighters[1]; if (Math.abs(f.x - g.x) > 90) G.p1ctl.held[g.x > f.x ? 'right' : 'left'] = true; else { G.p1ctl.held.left = G.p1ctl.held.right = false; if (n++ % 9 === 0) G.p1ctl._pressed[(n / 9 | 0) % 3 === 2 ? 'kick' : 'punch'] = true; }
      if (performance.now() - t0 < 12000) requestAnimationFrame(tick); else done(out); };
    requestAnimationFrame(tick);
  }));
  const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * p))].toFixed(2) : null; };
  if (process.env.VER) r.forEach((x, i) => { if (x.up) console.log(`cuadro ${i} (paso ${x.fr}) ${x.hit ? 'GOLPE' : r[i - 1] && r[i - 1].hit ? 'tras golpe' : '·'} ${x.st || '-'}: ${x.up} subidas · ${x.dims.join(', ')} · dibujo ${x.draw.toFixed(1)} ms`); });
  const H = r.filter((x) => x.hit), N = r.filter((x) => !x.hit), sum = (x) => x.sim + x.scene + x.draw;
  // el texto se sube en el cuadro del golpe o en el siguiente (orden de dibujo): se mira la ventana de 2 cuadros
  const H2 = r.map((x, i) => (x.hit ? Math.max(sum(x), r[i + 1] ? sum(r[i + 1]) : 0) : null)).filter((x) => x != null), upH = r.map((x, i) => (x.hit ? x.up + (r[i + 1] ? r[i + 1].up : 0) : null)).filter((x) => x != null), pxH = r.map((x, i) => (x.hit ? x.px + (r[i + 1] ? r[i + 1].px : 0) : null)).filter((x) => x != null);
  console.log(JSON.stringify({ root: path.basename(ROOT), nivel: LV, cuadros: r.length, golpes: H.length, cpu_normal: { med: q(N.map(sum), .5), p95: q(N.map(sum), .95) }, cpu_golpe: { med: q(H2, .5), p95: q(H2, .95), max: q(H2, 1) }, subidas_normal: q(N.map((x) => x.up), .5), subidas_golpe: { med: q(upH, .5), max: q(upH, 1) }, kpx_golpe: { med: q(pxH, .5) / 1000, max: q(pxH, 1) / 1000 }, escena_med: q(r.map((x) => x.scene), .5), dibujo_med: q(r.map((x) => x.draw), .5), sim_med: q(r.map((x) => x.sim), .5), errores: errs.slice(0, 2) }));
} finally { if (browser) await browser.close(); server.kill(); }
