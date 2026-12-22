// Prueba en Chromium REAL de la "Calidad gráfica" (2026-12-22, 9.ª entrega): lo que en Node no se puede ver.
// 1) Alta en un teléfono simulado (873×393, densidad 2.75): lienzo ×2 (1746×786 píxeles, 873×393 en CSS), luz de
//    escenario COMPILADA y encendida, silueta visible, sin errores de consola ni aviso de sombreador.
// 2) El sombreador ilumina SOLO el borde que da a la lámpara (cuadrado sintético: luz por la izquierda y por arriba).
// 3) Sobre el luchador real la luz cambia poco (diferencia media con y sin luz, medida en píxeles).
// 4) Ahorro: ×1, sin luz, sin silueta, red de seguridad apagada.
// 5) Red de seguridad con un teléfono lento SIMULADO (tiempos de cuadro inyectados: 22/40/45/60 cuadros/s por escalón):
//    baja sola hasta ×1 sin luz y lo guarda; la siguiente pelea y el juego reabierto arrancan ya en ×1 («recordado»);
//    tocar «Alta» en Opciones › Pantalla lo olvida y la siguiente pelea vuelve a ×2.
// Chromium sin pantalla dibuja con el procesador (SwiftShader): aquí se prueba que FUNCIONA, no cuántos cuadros dará un
// teléfono. Uso: node tools/acabado_navegador.mjs [--capturas DIR]   (código 2 = NO EJECUTADA: falta Playwright o servidor)
import { spawn } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { console.log('NO EJECUTADA: falta Playwright (' + e.message.split('\n')[0] + ')'); process.exit(2); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = 8841, BASE = `http://127.0.0.1:${PORT}`;
const args = process.argv.slice(2), ci = args.indexOf('--capturas'), SHOTS = ci >= 0 ? path.resolve(ROOT, args[ci + 1]) : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + m); if (!c) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() {
  for (let i = 0; i < 100; i++) {
    const ok = await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false)));
    if (ok) return true; await wait(200);
  }
  return false;
}
// errores de la página; los "GL Driver Message" (avisos de rendimiento del driver de Chromium) se cuentan aparte, como en navegador_humo
function watch(page) {
  const w = { errors: [], glWarn: 0, rimWarn: [] };
  page.on('console', (m) => { const t = m.text();
    if (/GL Driver Message/.test(t)) { w.glWarn++; return; }
    if (/Luz de escenario apagada/.test(t)) w.rimWarn.push(t);
    if (m.type() === 'error') w.errors.push('consola: ' + t); });
  page.on('pageerror', (e) => w.errors.push('excepción: ' + e.message));
  page.on('response', (r) => { if (r.status() >= 400) w.errors.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  return w;
}
const PHONE = { viewport: { width: 873, height: 393 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true };
async function phone(browser, gfx) {
  const ctx = await browser.newContext(PHONE);
  await ctx.addInitScript((gfx) => { const k = 'pg_combate_opts_v1', o = JSON.parse(localStorage.getItem(k) || '{}'); o.gfx = gfx; o.gfxV = 2; o.touchPad = 'off'; localStorage.setItem(k, JSON.stringify(o)); }, gfx);
  const page = await ctx.newPage(), w = watch(page);
  return { ctx, page, w };
}
async function boot(page) { await page.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 }); await page.waitForFunction(() => window.__READY === true, null, { timeout: 90000 }); }
// pelea Tobi contra La Tapia en Puente Grande. red: "fija" (la red no cambia nada: Chromium sin GPU va lento y bajaría sola),
// "lenta" (tiempos de cuadro de un teléfono débil por escalón) o "real"
async function fight(page, red) {
  await page.evaluate((red) => {
    const P = PGQuality.Governor.prototype; if (!P.__f0) P.__f0 = P.feed;
    P.feed = red === 'fija' ? function () { return -1; } : red === 'lenta' ? function () { return P.__f0.call(this, 1000 / [22, 40, 45, 60][this.idx]); } : P.__f0;
    const G = window.__PGGAME, fe = G.fe;
    Object.assign(fe.sel, { mode: 'versus', p1: 'tobi', p2: 'calavera', trajes: null, stage: 0, tag: null, track: null, mods: null }); fe._startMatch();
  }, red);
  await page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.running && G.match.phase === 'fight' && G.render; }, null, { timeout: 90000 });
  await page.evaluate(() => { const G = window.__PGGAME; clearInterval(window.__hp); window.__hp = setInterval(() => { if (G.match) for (const f of G.match.fighters) f.hp = f.maxHp; }, 150); });
}
const state = (page) => page.evaluate(() => { const G = window.__PGGAME, r = G.app.renderer, c = G.app.canvas || r.canvas, R = G.render;
  return { res: r.resolution, cw: c.width, ch: c.height, css: [c.style.width, c.style.height].join(' × '), rim: R._rimOn, filt: R.sprites.map((s) => (s.filters || []).length),
           sil: R.silSh.map((s) => s.visible), st: PGQuality.state, mem: localStorage.getItem(PGQuality.KEY), d: PGQuality.describe() }; });

const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
let browser;
try {
  if (!(await up())) { console.log('NO EJECUTADA: no arrancó server.mjs'); process.exit(2); }
  browser = await chromium.launch();

  console.log('=== 1) ALTA en teléfono simulado (873×393, densidad 2.75) ===');
  { const { ctx, page, w } = await phone(browser, 'alta'); await boot(page); await fight(page, 'fija'); await wait(1500);
    const s = await state(page);
    ok(s.res === 2 && s.cw === 1746 && s.ch === 786 && s.css === '873px × 393px', `lienzo ×${s.res}: ${s.cw}×${s.ch} píxeles para ${s.css} CSS (antes 873×393 estirado 2.75 veces)`);
    ok(s.rim === true && s.filt.join(',') === '1,1' && !w.rimWarn.length, `luz de escenario compilada y encendida en los dos luchadores${w.rimWarn.length ? ': ' + w.rimWarn[0] : ''}`);
    ok(s.sil.every(Boolean), 'sombra de silueta visible bajo los dos');
    ok(s.st && s.st.level === 'alta' && s.st.res === 2 && s.st.rim === true && s.st.from === 'nuevo', `diagnóstico: ${s.d}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'calidad_alta.jpg'), type: 'jpeg', quality: 82 });

    console.log('\n=== 2) SOMBREADOR: solo se enciende el borde que da a la lámpara (cuadrado sintético) ===');
    const syn = await page.evaluate(() => {
      const G = window.__PGGAME, r = G.app.renderer, F = G.render._rimF[0];
      const R = Object.create(PGRender.prototype); R.app = G.app; R._qC = PGQuality.conf(G.cfgBase); R._rimF = null;
      R.sprites = [new PIXI.Sprite(PIXI.Texture.WHITE), new PIXI.Sprite(PIXI.Texture.WHITE)];
      const on = R.setRim(true), out = { on };
      for (const [name, dx, dy] of [['izquierda', -4, 0], ['arriba', 0, -4]]) {
        const f = R._rimF[0], u = f.resources.rimU.uniforms, box = new PIXI.Container(), bg = new PIXI.Sprite(PIXI.Texture.WHITE), sq = R.sprites[0];
        bg.tint = 0x000000; bg.width = 64; bg.height = 64; box.addChild(bg); sq.tint = 0x808080; sq.width = 32; sq.height = 32; sq.x = 16; sq.y = 16; box.addChild(sq);
        u.uDir[0] = dx; u.uDir[1] = dy; u.uRimK = 0.8; u.uRimCol[0] = 1; u.uRimCol[1] = 0; u.uRimCol[2] = 0; u.uTopK = 0; u.uFall = 0; u.uAmb[0] = u.uAmb[1] = u.uAmb[2] = 1; f.padding = 12;
        const rt = PIXI.RenderTexture.create({ width: 64, height: 64, resolution: 1 });
        r.render({ container: box, target: rt, clear: true });
        const px = r.extract.pixels({ target: rt }), W = px.width, d = px.pixels, at = (x, y) => { const i = (y * W + x) * 4; return d[i]; };
        out[name] = { izq: at(17, 32), der: at(46, 32), arr: at(32, 17), aba: at(32, 46), centro: at(32, 32) };
        box.removeChild(sq); rt.destroy(true);
      }
      void F; return out;
    });
    const L = syn.izquierda, T = syn.arriba;
    ok(syn.on && L && L.izq > L.centro + 60 && Math.abs(L.der - L.centro) <= 3 && Math.abs(L.arr - L.centro) <= 3 && Math.abs(L.aba - L.centro) <= 3,
      `luz por la izquierda: rojo borde izq ${L && L.izq} · centro ${L && L.centro} · der ${L && L.der} · arriba ${L && L.arr} · abajo ${L && L.aba}`);
    ok(T && T.arr > T.centro + 60 && Math.abs(T.aba - T.centro) <= 3 && Math.abs(T.izq - T.centro) <= 3 && Math.abs(T.der - T.centro) <= 3,
      `luz por arriba: rojo borde arriba ${T && T.arr} · centro ${T && T.centro} · abajo ${T && T.aba} · izq ${T && T.izq} · der ${T && T.der}`);

    console.log('\n=== 3) Sobre el luchador real la luz cambia poco ===');
    const dif = await page.evaluate(() => {
      const G = window.__PGGAME, r = G.app.renderer, R = G.render, sp = R.sprites[0];
      // la escena entera en una textura del tamaño exacto del lienzo: las coordenadas CSS × resolución son los píxeles
      const rt = PIXI.RenderTexture.create({ width: r.width, height: r.height, resolution: r.resolution });
      const grab = () => { r.render({ container: G.app.stage, target: rt, clear: true }); return r.extract.pixels({ target: rt }); };
      const A = grab(); R.setRim(false); const B = grab(); R.setRim(true); rt.destroy(true);
      const b = sp.getBounds(), k = A.width / r.width;
      const W = A.width, x0 = Math.max(0, Math.floor(b.x * k)), y0 = Math.max(0, Math.floor(b.y * k)), x1 = Math.min(W, Math.ceil((b.x + b.width) * k)), y1 = Math.min(A.height, Math.ceil((b.y + b.height) * k));
      let n = 0, s = 0, mx = 0, ch = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4; let dd = 0;
        for (let c = 0; c < 3; c++) { const v = Math.abs(A.pixels[i + c] - B.pixels[i + c]); dd = Math.max(dd, v); s += v; }
        n++; if (dd > mx) mx = dd; if (dd > 24) ch++; }
      return { n, media: s / Math.max(1, n * 3), max: mx, notorios: ch / Math.max(1, n), caja: [x0, y0, x1 - x0, y1 - y0], k, W: A.width };
    });
    ok(dif.n > 1000 && dif.media > 0.2 && dif.media < 10 && dif.notorios < 0.2,
      `luchador 1 (${dif.caja[2]}×${dif.caja[3]} px de ${dif.W} de ancho, ×${dif.k}): diferencia media ${dif.media.toFixed(2)}/255, máxima ${dif.max}, píxeles con cambio notorio (>24) ${(dif.notorios * 100).toFixed(1)} %`);
    ok(!w.errors.length, `sin errores en la página (avisos de rendimiento del driver GL aparte: ${w.glWarn})${w.errors.length ? ': ' + w.errors.slice(0, 3).join(' | ') : ''}`);
    await ctx.close(); }

  console.log('\n=== 4) AHORRO ===');
  { const { ctx, page, w } = await phone(browser, 'ahorro'); await boot(page); await fight(page, 'real'); await wait(1500);
    const s = await state(page);
    ok(s.res === 1 && s.cw === 873 && s.ch === 393 && s.rim === false && s.filt.join(',') === '0,0' && s.sil.every((v) => !v) && s.st.mode === 'off',
      `×${s.res} (${s.cw}×${s.ch}), sin luz, sin silueta, red ${s.st && s.st.mode}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'calidad_ahorro.jpg'), type: 'jpeg', quality: 82 });
    ok(!w.errors.length, `sin errores${w.errors.length ? ': ' + w.errors.slice(0, 3).join(' | ') : ''}`);
    await ctx.close(); }

  console.log('\n=== 5) RED DE SEGURIDAD con un teléfono lento simulado, MEMORIA y OPCIÓN ===');
  { const { ctx, page, w } = await phone(browser, 'alta'); await boot(page); await fight(page, 'lenta');
    const t0 = Date.now();
    await page.waitForFunction(() => PGQuality.state && PGQuality.state.mode === 'off', null, { timeout: 150000 }).catch(() => {});
    const s = await state(page), secs = ((Date.now() - t0) / 1000).toFixed(0), mem = JSON.parse(s.mem || '{}');
    const log = ((s.st && s.st.log) || []).map((x) => x.a + ' ' + x.idx).join(' → ');
    ok(s.res === 1 && s.rim === false && s.filt.join(',') === '0,0' && log === 'prueba 1 → ayudó 1 → prueba 2 → ayudó 2 → prueba 3 → se queda 3',
      `baja sola en ${secs} s: ${log} · ahora ×${s.res}, luz ${s.rim ? 'sí' : 'no'}`);
    ok(mem.step === 3 && mem.mode === 'watch' && mem.level === 'alta' && mem.dpr === 2.75, `lo guarda en el teléfono: ${s.mem}`);
    await fight(page, 'fija'); await wait(800);
    let s2 = await state(page);
    ok(s2.res === 1 && s2.rim === false && s2.st.from === 'nuevo', `siguiente pelea de la sesión: ×${s2.res}, luz ${s2.rim ? 'sí' : 'no'} desde el inicio`);
    await boot(page); await fight(page, 'fija'); await wait(800);
    s2 = await state(page);
    ok(s2.res === 1 && s2.rim === false && s2.st.from === 'recordado', `juego reabierto: arranca ya en ×${s2.res}, luz ${s2.rim ? 'sí' : 'no'} (${s2.st.from})`);
    await page.evaluate(() => window.__PGGAME.fe.options(() => {}, 'screen')); await wait(400);
    const row = page.locator('.pg-opt', { hasText: 'Calidad gráfica' });
    const labels = await row.locator('.pg-seg button').allTextContents(), on = await row.locator('.pg-seg button.on').allTextContents(), help = (await row.textContent()) || '';
    ok(labels.join('|') === 'Automática|Alta|Media|Ahorro' && on.join('|') === 'Alta' && /los golpes tardan más en verse/.test(help), `Opciones › Pantalla › Calidad gráfica: ${labels.join(' / ')}; marcado ${on.join(',')}`);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'opcion_calidad.jpg'), type: 'jpeg', quality: 82 });
    await row.locator('.pg-seg button', { hasText: 'Alta' }).click(); await wait(200);
    const memAfter = await page.evaluate(() => localStorage.getItem(PGQuality.KEY));
    await fight(page, 'fija'); await wait(800);
    const s3 = await state(page);
    ok(memAfter === null && s3.res === 2 && s3.rim === true && s3.st.from === 'nuevo', `tocar «Alta» otra vez lo olvida (guardado: ${memAfter === null ? 'borrado' : 'sigue'}): la siguiente pelea va a ×${s3.res}, luz ${s3.rim ? 'sí' : 'no'} (${s3.st.from})`);
    ok(!w.errors.length, `sin errores en toda la secuencia${w.errors.length ? ': ' + w.errors.slice(0, 3).join(' | ') : ''}`);
    await ctx.close(); }
} catch (e) {
  ok(false, 'la prueba se interrumpió: ' + (e && e.message ? e.message.split('\n')[0] : e));
} finally { if (browser) await browser.close(); server.kill(); }
console.log(fails ? `\n${fails} FALLA(S)` : '\nTODO OK — calidad gráfica en Chromium real: nitidez, luz de escenario, Ahorro, red de seguridad con memoria y opción');
process.exit(fails ? 1 : 0);
