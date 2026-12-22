// Prueba en Chromium REAL de la RESPUESTA DE LOS GOLPES (2026-12-22b, 10.ª entrega): lo que en Node no se puede ver.
// 1) Cada cuadro enseña el estado de ESE cuadro (antes salía el anterior: el reloj de Pixi dibujaba antes que el juego).
// 2) Precalentado: el primer puño, la primera patada y el primer especial no suben ninguna hoja a la memoria de video.
// 3) Calidad Automática en una pelea de verdad: arranca en ×1, prueba en la presentación y pelea sin tocar el lienzo.
// 4) Medidor de respuesta: sale con números, no estorba y se quita al salir.
// 5) Opciones › Pantalla y › Partida: los controles nuevos existen y guardan.
// 6) Cinco peleas seguidas con luchadores distintos: la memoria de video no se acumula (lo fijado sí se suelta).
// 7) Equipos: al entrar el relevo se suben sus hojas y se sueltan las del que salió.
// Chromium sin pantalla dibuja con el procesador: aquí se prueba que FUNCIONA, no cuántos ms tardará un teléfono.
// Uso: node tools/respuesta_navegador.mjs [--capturas DIR]   (código 2 = NO EJECUTADA: falta Playwright o servidor)
import { spawn } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { console.log('NO EJECUTADA: falta Playwright (' + e.message.split('\n')[0] + ')'); process.exit(2); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = 8843, BASE = `http://127.0.0.1:${PORT}`;
const args = process.argv.slice(2), ci = args.indexOf('--capturas'), SHOTS = ci >= 0 ? path.resolve(ROOT, args[ci + 1]) : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + m); if (!c) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() { for (let i = 0; i < 100; i++) { const y = await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false))); if (y) return true; await wait(200); } return false; }
function watch(page) { const w = []; page.on('console', (m) => { if (m.type() === 'error' && !/GL Driver Message/.test(m.text())) w.push('consola: ' + m.text()); }); page.on('pageerror', (e) => w.push('excepción: ' + e.message));
  page.on('response', (r) => { if (r.status() >= 400) w.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, '')); }); return w; }
async function open(browser, opts, vp) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 640, height: 300 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true }, vp || {}));
  await ctx.addInitScript((opts) => { const k = 'pg_combate_opts_v1'; if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(Object.assign({ gfxV: 2, touchPad: 'off' }, opts)));
    // cuenta la memoria de video de las hojas (texImage2D con imagen) por textura viva
    const live = window.__tex = new Map(), P = WebGL2RenderingContext.prototype, bind = P.bindTexture, img = P.texImage2D, sub = P.texSubImage2D, del = P.deleteTexture; let cur = null; window.__ups = [];
    P.bindTexture = function (t, x) { cur = x; return bind.call(this, t, x); };
    const note = (a) => { const s = a[a.length - 1], w = s && (s.width || s.videoWidth), h = s && (s.height || s.videoHeight); if (w && h && cur) { live.set(cur, w * h / 1e6); window.__ups.push([w, h, s.constructor.name, s]); } };
    P.texImage2D = function (...a) { note(a); return img.apply(this, a); }; P.texSubImage2D = function (...a) { note(a); return sub.apply(this, a); };
    P.deleteTexture = function (x) { live.delete(x); return del.call(this, x); };
    window.__mpx = () => [...live.values()].reduce((s, v) => s + v, 0); }, opts || {});
  const page = await ctx.newPage(), w = watch(page); await page.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 }); await page.waitForFunction(() => window.__READY === true, null, { timeout: 90000 });
  return { ctx, page, w };
}
const start = (page, sel) => page.evaluate((sel) => { const G = window.__PGGAME; Object.assign(G.fe.sel, { mode: 'versus', p1: 'tobi', p2: 'calavera', trajes: null, stage: 0, tag: null, track: null, mods: null }, sel || {}); G.fe._startMatch(); }, sel);
const fighting = (page) => page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.running && G.render && G.match.phase === 'fight'; }, null, { timeout: 60000 });
// saltar la presentación (como tocar la pantalla) para no esperarla
const skip = (page) => page.evaluate(() => { const G = window.__PGGAME, id = setInterval(() => { if (!G.match || G.match.phase === 'fight') return clearInterval(id); if (G.match.phase === 'intro' && G.match.phaseT > 5) G.match.phaseT = 5; }, 50); });

const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
let browser;
try {
  if (!(await up())) { console.log('NO EJECUTADA: no arrancó server.mjs'); process.exit(2); }
  browser = await chromium.launch();
  { const { ctx, page, w } = await open(browser, { meter: true });
    console.log('=== 3) CALIDAD AUTOMÁTICA EN UNA PELEA ===');
    await start(page); await page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.running && G.render; }, null, { timeout: 60000 });
    const q = await page.evaluate(() => new Promise((done) => { const G = window.__PGGAME, r = G.app.renderer, seen = []; const t0 = performance.now(), tick = () => { const s = G.match.phase + ' ×' + r.resolution; if (seen[seen.length - 1] !== s) seen.push(s);
      if (G.match.phase === 'fight' || performance.now() - t0 > 15000) return done({ seen, S: { idx: G.qSess.idx, ceil: G.qSess.ceil }, lad: G.qLad, d: PGQuality.describe(), warm: G.warm }); requestAnimationFrame(tick); }; tick(); }));
    ok(q.seen[0] === 'intro ×1' && q.seen.some((s) => /^intro ×(1\.95|2\.6)$/.test(s)), `arranca en ×1 y prueba en la presentación: ${q.seen.join(' → ')}`);
    ok(q.seen[q.seen.length - 1] === 'fight ×' + q.lad[q.S.idx].res, `la pelea empieza en el escalón comprobado: ${q.d}`);

    console.log('\n=== 1) CADA CUADRO ENSEÑA SU PROPIO ESTADO ===');
    const o = await page.evaluate(() => new Promise((done) => { const G = window.__PGGAME, R = G.render, rr = G.app.renderer, o1 = R.render, o2 = rr.render, seq = []; let f = 0; const t0 = performance.now();
      R.render = function (m) { seq.push('e' + f); return o1.call(this, m); }; rr.render = function (...a) { if (a[0] && (a[0] === G.app.stage || a[0].container === G.app.stage)) seq.push('d' + f); return o2.apply(this, a); };
      const tick = () => { f++; if (performance.now() - t0 < 1500) requestAnimationFrame(tick); else { delete R.render; delete rr.render; done(seq); } }; requestAnimationFrame(tick); }));
    let same = 0, bad = 0; for (let i = 0; i < o.length; i++) if (o[i][0] === 'e') { if (o[i + 1] === 'd' + o[i].slice(1)) same++; else if (i < o.length - 1) bad++; }
    ok(same > 20 && bad === 0 && o.filter((x) => x[0] === 'd').length <= same + 1, `escena y dibujo en el mismo cuadro: ${same} de ${same + bad} (antes 0)`);

    console.log('\n=== 2) PRECALENTADO ===');
    ok(q.warm && q.warm.n > 5 && q.warm.skipped === 0, `antes de pelear se subieron ${q.warm.n} hojas (${q.warm.mpx.toFixed(1)} Mpx)`);
    const ups = await page.evaluate(() => new Promise(async (done) => { const G = window.__PGGAME, m = G.match, f = m.fighters, out = {}; const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), parts = new Set(Object.values(PGFx.textures()).map((t) => t.source.resource)), big = () => window.__ups.filter((u) => u[2] === 'ImageBitmap' || u[2] === 'HTMLImageElement' || parts.has(u[3])).length;
      const hp = setInterval(() => { f[1].hp = f[1].maxHp; f[0].hp = f[0].maxHp; f[0].meter = 300; m.timer = 5000; }, 30);
      for (const [k, act] of [['puño', 'punch'], ['patada', 'kick'], ['especial', 'special'], ['súper', 'super']]) { f[0].x = 440; f[1].x = 495; await sleep(60); const n0 = big(), h0 = f[1].hp; let hit = false; G.p1ctl._pressed[act] = true; const t0 = performance.now();
        while (performance.now() - t0 < 2600) { await sleep(16); if (f[1].state === 'HITSTUN' || f[1].state === 'LAUNCHED' || f[1].hp < h0) hit = true; if (hit && f[0].state === 'IDLE' && f[1].state === 'IDLE') break; } out[k] = [big() - n0, hit]; }
      clearInterval(hp); done(out); }));
    ok(Object.values(ups).every((u) => u[0] === 0), 'primer golpe de cada tipo, hojas y texturas de partículas subidas en plena pelea: ' + Object.entries(ups).map(([k, u]) => `${k} ${u[0]}${u[1] ? '' : ' (no conectó)'}`).join(' · '));
    ok(ups['puño'][1] && ups.patada[1], 'el puño y la patada sí conectaron (la prueba mide lo que dice)');

    console.log('\n=== 4) MEDIDOR DE RESPUESTA ===');
    for (let i = 0; i < 6; i++) { await page.keyboard.press('j', { delay: 30 }); await wait(520); } await wait(500);
    const mt = await page.evaluate(() => { const e = document.getElementById('pg-meter'), b = e && e.getBoundingClientRect(); return e && { t: e.textContent, pe: getComputedStyle(e).pointerEvents, top: b.top, bottom: b.bottom, h: innerHeight, n: window.__PGGAME.meter.hits.length }; });
    ok(mt && /^\d+ cuadros\/s · nitidez ×[\d.]+ · golpe \d+ ms$/.test(mt.t) && mt.n >= 3, `«${mt && mt.t}» (${mt && mt.n} golpes medidos)`);
    ok(mt && mt.pe === 'none' && mt.top > mt.h * 0.8 && mt.bottom <= mt.h, 'abajo, dentro de la pantalla y sin recibir toques');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'medidor.jpg'), type: 'jpeg', quality: 85 });
    await page.evaluate(() => window.__PGGAME.fe.emit ? 0 : 0); await page.keyboard.press('Escape'); await wait(300);
    const paused = await page.evaluate(() => window.__PGGAME.paused); ok(paused, 'la pausa sigue funcionando');

    console.log('\n=== 5) OPCIONES ===');
    const opt = await page.evaluate(async () => { const G = window.__PGGAME, fe = G.fe, out = {}, find = (t) => [...document.querySelectorAll('.pg-opt')].find((r) => r.textContent.startsWith(t)), sleep = () => new Promise((r) => setTimeout(r, 60));
      fe.options(null, 'screen'); await sleep(); const q = find('Calidad gráfica'), m = find('Medidor de respuesta'); out.q = q && [...q.querySelectorAll('button')].map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')); out.m = !!(m && m.querySelector('[role=switch]'));
      q.querySelectorAll('button')[1].click(); out.gfx = PGStore.get('gfx'); q.querySelectorAll('button')[0].click(); out.gfx2 = PGStore.get('gfx'); m.querySelector('button').click(); out.meter = PGStore.get('meter');
      fe.options(null, 'match'); await sleep(); const r = find('Respuesta de tus golpes'); out.r = r && [...r.querySelectorAll('button')].map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')); r.querySelectorAll('button')[1].click(); out.hr = PGStore.get('hitResponse'); r.querySelectorAll('button')[0].click(); out.hr2 = PGStore.get('hitResponse'); return out; });
    ok(opt.q && opt.q.join(' ') === 'Automática* Alta Media Ahorro' && opt.gfx === 'alta' && opt.gfx2 === 'auto', `Calidad gráfica: ${opt.q && opt.q.join(' · ')}; guarda lo elegido`);
    ok(opt.r && opt.r.join(' ') === 'Rápida* Con preparación' && opt.hr === 'slow' && opt.hr2 === 'fast', `Respuesta de tus golpes: ${opt.r && opt.r.join(' · ')}; guarda lo elegido`);
    ok(opt.m && opt.meter === false, 'Medidor de respuesta: interruptor que se apaga');
    await page.evaluate(() => window.__PGGAME.fe.emit ? window.__PGGAME.fe.emit('stop') : 0); await wait(100);
    const gone = await page.evaluate(() => ({ el: !!document.getElementById('pg-meter'), m: !!window.__PGGAME.match })); ok(!gone.el && !gone.m, 'al salir de la pelea el medidor se quita');
    ok(!w.length, `sin errores en la página${w.length ? ': ' + w.slice(0, 3).join(' | ') : ''}`); await ctx.close(); }

  console.log('\n=== 6) MEMORIA DE VIDEO EN PELEAS SEGUIDAS ===');
  { const { ctx, page, w } = await open(browser, { gfx: 'ahorro' }); const rows = [];
    for (const [a, b] of [['wasirris', 'valentina_niebla'], ['tobi', 'calavera'], ['diego_cancha', 'sofi'], ['mateo', 'toker'], ['tobi', 'calavera']]) { await start(page, { p1: a, p2: b }); await page.waitForFunction((id) => { const G = window.__PGGAME; return G.match && G.running && G.render && G.ids[0] === id; }, a, { timeout: 60000 }); await wait(700);
      rows.push(await page.evaluate(([a, b]) => { const G = window.__PGGAME; return { a, b, live: window.__mpx(), warm: G.warm.mpx, skip: G.warm.skipped, imgs: PGLoader.cachedCount() }; }, [a, b])); }
    for (const r of rows) console.log(`     ${r.a} vs ${r.b}: ${r.live.toFixed(1)} Mpx vivos en la gráfica (precalentados ${r.warm.toFixed(1)}, ${r.skip} sin lugar) · ${r.imgs} imágenes`);
    const x = rows[1], y = rows[4]; ok(Math.abs(x.live - y.live) < 1 && y.live < rows[0].live, `la misma pelea ocupa lo mismo la 2.ª y la 5.ª vez (${x.live.toFixed(1)} y ${y.live.toFixed(1)} Mpx): lo de las otras se soltó`);
    ok(rows.every((r) => r.warm <= 16 + 1e-9), 'nunca se precalienta más del tope (16 Mpx)');
    ok(!w.length, `sin errores${w.length ? ': ' + w.slice(0, 3).join(' | ') : ''}`);

    console.log('\n=== 7) RELEVO DE EQUIPO ===');
    await start(page, { mode: 'team', team1: ['tobi', 'mateo', 'sofi'], team2: ['calavera', 'toker', 'diego_cancha'], teamVs: true }); await page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.running && G.render && G.mode === 'team'; }, null, { timeout: 60000 });
    await skip(page); await fighting(page);
    const t = await page.evaluate(() => new Promise((done) => { const G = window.__PGGAME, pin = (ch) => [...new Set(Object.values(ch.clips).map((l) => l[0] && l[0].source).filter(Boolean))], old = pin(G.render.chars[1]), before = old.filter((s) => !s.autoGarbageCollect).length; G.match.fighters[1].hp = 1; G.match.fighters[1].x = G.match.fighters[0].x + 50; const t0 = performance.now();
      const id = setInterval(() => { if (G.match.fighters[1].hp > 0 && !G.teamCur[1]) G.p1ctl._pressed.punch = true; if (G.teamCur[1] === 1 || performance.now() - t0 > 12000) { clearInterval(id); setTimeout(() => { const neu = pin(G.render.chars[1]); done({ cur: G.teamCur[1], id: G.ids[1], before, oldPinned: old.filter((s) => !s.autoGarbageCollect).length, neu: neu.length, neuPinned: neu.filter((s) => !s.autoGarbageCollect).length }); }, 100); } }, 60); }));
    ok(t.cur === 1 && t.neuPinned === t.neu && t.before > 0 && t.oldPinned === 0, `entró ${t.id}: sus ${t.neu} hojas ya están arriba y las ${t.before} del que salió se soltaron`);
    const v = await page.evaluate(() => { const G = window.__PGGAME, pin = (ch) => [...new Set(Object.values(ch.clips).map((l) => l[0] && l[0].source).filter(Boolean))], old = pin(G.render.chars[1]); G.fe.hide(); G.fe.emit('rematch'); const neu = pin(G.render.chars[1]);
      return { id: G.ids[1], neu: neu.length, up: neu.filter((s) => !s.autoGarbageCollect).length, old: old.filter((s) => !s.autoGarbageCollect).length }; });
    ok(v.id === 'calavera' && v.up === v.neu && v.old === 0, `revancha: vuelve ${v.id} con sus ${v.up} de ${v.neu} hojas arriba y las del relevo se sueltan (${v.old} fijas)`);
    ok(!w.length, `sin errores${w.length ? ': ' + w.slice(0, 3).join(' | ') : ''}`); await ctx.close(); }
} catch (e) { console.log('FALLA excepción de la prueba: ' + (e && e.stack || e)); fails++; }
finally { if (browser) await browser.close(); server.kill(); }
console.log(fails ? `\n${fails} FALLA(S)` : '\nTODO OK'); process.exit(fails ? 1 : 0);
