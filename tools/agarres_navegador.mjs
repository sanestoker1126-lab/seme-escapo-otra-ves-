// Prueba en Chromium REAL de los agarres y los golpes de peso (2026-12-24b, 13.ª entrega): lo que en Node no se puede ver.
// 1) Los 41 agarran y son agarrados: a media llave se dibujan los dos (con su textura, dentro de la pantalla) y al soltar nadie queda girado.
// 2) Teléfono simulado, con el dedo: LLAVE agarra, ← + LLAVE hace el otro agarre, LLAVE zafa, de lejos sale el puño, y machacar P suelta la ráfaga.
// 3) Los 8 botones caben y no se tocan en 4 pantallas, a tamaño normal y al máximo, para diestro y zurdo.
// 4) La pantalla Comandos del teléfono enseña LLAVE. 5) Consola limpia.
// Chromium sin pantalla dibuja con el procesador: se prueba que FUNCIONA, no la fluidez de un teléfono.
// Uso: node tools/agarres_navegador.mjs [--capturas DIR]   (código 2 = NO EJECUTADA: falta Playwright o servidor)
import { spawn } from 'node:child_process'; import path from 'node:path'; import http from 'node:http'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { console.log('NO EJECUTADA: falta Playwright (' + e.message.split('\n')[0] + ')'); process.exit(2); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = 8847, BASE = `http://127.0.0.1:${PORT}`, args = process.argv.slice(2), ci = args.indexOf('--capturas'), SHOTS = ci >= 0 ? path.resolve(ROOT, args[ci + 1]) : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + m); if (!c) fails++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const play = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/roster.json'), 'utf8')).characters.filter((c) => c.status === 'playable').map((c) => c.id);
const srv = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' }); let up = false;
for (let i = 0; i < 100 && !up; i++) { up = await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false))); if (!up) await wait(100); }
if (!up) { srv.kill(); console.log('NO EJECUTADA: el servidor no arrancó'); process.exit(2); }
const errors = []; let browser;
async function open({ w = 854, h = 480, pad = 'on', extra = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.addInitScript((o) => localStorage.setItem('pg_combate_opts_v1', JSON.stringify(o)), { gfxV: 2, gfx: 'media', touchPad: pad, ...extra });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push('excepción: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/GL Driver Message/.test(m.text())) errors.push('consola: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  await page.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 }); await page.waitForFunction(() => window.__READY === true, null, { timeout: 90000 }); return page; }
// pelea en pausa, ya en «fight», con los dos a `d` px; mode 'versus' = nadie maneja a 2P
async function fight(page, p1, p2, d = 60) {
  await page.evaluate(([p1, p2]) => { const G = window.__PGGAME; G.__m0 = G.match; Object.assign(G.fe.sel, { mode: 'versus', p1, p2, trajes: null, stage: 1, tag: null, track: null, mods: null }); G.fe._startMatch(); }, [p1, p2]);
  await page.waitForFunction((p1) => { const G = window.__PGGAME; return G.match && G.match !== G.__m0 && G.running && G.render && G.render.chars && G.render.chars[0] && G.defs && G.defs[0] && G.defs[0].id === p1; }, p1, { timeout: 60000 });
  await page.evaluate((d) => { const G = window.__PGGAME, m = G.match, no = { x: 0, up: false, down: false }; G.paused = true; for (let i = 0; i < 600 && m.phase !== 'fight'; i++) { if (m.phase === 'intro') m.phaseT = Math.min(m.phaseT, 2); PGSim.step(m, G.defs, [no, no]); }
    const [a, b] = m.fighters; a.x = 400; b.x = 400 + d; }, d); }
const frame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
// cada luchador agarra al siguiente de la lista: así todos salen una vez en cada papel
async function agarran(page, list) { const bad = [];
  for (const [a, b] of list) { await fight(page, a, b);
    for (const mv of ['throw', 'throw2']) {
      const r = await page.evaluate(async (mv) => { const G = window.__PGGAME, m = G.match, [f, o] = m.fighters, no = { x: 0, up: false, down: false }, raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        for (let i = 0; i < 300 && !(f.state === 'IDLE' && o.state === 'IDLE' && f.grounded && o.grounded); i++) PGSim.step(m, G.defs, [no, no]); f.x = 400; o.x = 460; f.facing = 1; o.facing = -1; f.hp = o.hp = 300; o.invuln = 0;
        PGSim.step(m, G.defs, [Object.assign({ block: true }, no, mv === 'throw' ? { punchPress: true } : { kickPress: true }), no]); if (!(o.grabbedBy >= 0)) return { no: o.state };
        // hasta que el rival va cargado (girado y lejos del piso) o, si esa llave no lo levanta, a mitad
        let n = 0, alto = 0; while (n < 200 && o.grabbedBy >= 0) { PGSim.step(m, G.defs, [no, no]); n++; if (Math.abs(o.rot || 0) > 50 && o.y < 440) { alto = 1; break; } if (n > 40 && !alto) break; }
        await raf(); const ve = [0, 1].map((k) => { const s = G.render.sprites[k], b = s && s.texture && s.texture !== PIXI.Texture.EMPTY && s.getBounds(); return b ? [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height), s.visible !== false ? 1 : 0] : null; });
        const est = o.grabbedBy >= 0; for (let i = 0; i < 400 && o.grabbedBy >= 0; i++) PGSim.step(m, G.defs, [no, no]); return { ve, est, alto, rot: o.rot || 0, piv: o.piv || 0, hp: o.hp }; }, mv);
      if (r.no || !r.est || !r.ve || r.ve.some((v) => !v || !v[4] || v[2] < 20 || v[3] < 20 || v[0] + v[2] < 10 || v[0] > 844 || v[1] + v[3] < 10 || v[1] > 470) || r.rot || r.piv || !(r.hp < 300)) bad.push(`${a}.${mv} a ${b} ${JSON.stringify(r)}`); } }
  return bad; }
try {
  browser = await chromium.launch(); const t0 = Date.now(), pages = await Promise.all([open({ pad: 'off' }), open({ pad: 'off' }), open({ pad: 'off' })]);
  console.log('=== 1) LOS 41 AGARRAN Y SON AGARRADOS ==='); const par = play.map((id, i) => [id, play[(i + 1) % play.length]]), tr = Math.ceil(par.length / 3);
  const bad = (await Promise.all([0, 1, 2].map((k) => agarran(pages[k], par.slice(k * tr, (k + 1) * tr))))).flat();
  ok(play.length === 41 && !bad.length, `${play.length} luchadores, dos agarres cada uno, todos en los dos papeles: se dibujan los dos a media llave y nadie queda girado (${((Date.now() - t0) / 1000).toFixed(0)} s)${bad.length ? ' → ' + bad.length + ': ' + bad.slice(0, 4).join(' | ') : ''}`);
  await Promise.all(pages.map((p) => p.context().close()));

  console.log('\n=== 2) CON EL DEDO EN EL TELÉFONO ==='); const page = await open(), cdp = await page.context().newCDPSession(page);
  const centro = async (act) => { const b = await page.locator(`.pg-btn[data-act="${act}"]`).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const toca = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const go = (v) => page.evaluate((v) => { window.__PGGAME.paused = !v; }, v), espera = (fn, ms = 8000) => page.waitForFunction(fn, null, { timeout: ms, polling: 15 }).then(() => true, () => false);
  const mira = () => page.evaluate(() => { const G = window.__PGGAME, m = G.match; window.__vio = []; clearInterval(window.__viT); window.__viT = setInterval(() => { for (const f of m.fighters) { const k = f.side + ':' + f.state + ':' + (f.move || ''); if (!window.__vio.includes(k)) window.__vio.push(k); } }, 5); }), vio = () => page.evaluate(() => window.__vio);
  await fight(page, 'tobi', 'calavera', 60); const L = await centro('llave'); const T = await page.evaluate(() => { const M = window.__PGGAME.defs[0].moves; return [M.throw.guion, M.throw2.guion]; });
  const guion = () => page.evaluate(() => { const t = window.__PGGAME.match.fighters[0]._throw; return t && t.def ? t.def.guion : null; });
  await go(true); await page.touchscreen.tap(L.x, L.y); let si = await espera(() => window.__PGGAME.match.fighters[1].grabbedBy >= 0); const g1 = await guion(); if (SHOTS) { await wait(260); await page.screenshot({ path: path.join(SHOTS, 'agarre_telefono.jpg'), type: 'jpeg', quality: 72 }); }
  ok(si && g1 === T[0], `un toque en LLAVE agarra (${g1})`);
  await fight(page, 'tobi', 'calavera', 58); const z = await page.locator('.pg-stickzone').boundingBox(), P0 = { x: z.x + 90, y: z.y + z.height - 90, id: 1 }; await go(true);
  await toca('touchStart', [P0]); await toca('touchMove', [{ ...P0, x: P0.x - 45 }]); await toca('touchStart', [{ ...P0, x: P0.x - 45 }, { ...L, id: 2 }]); si = await espera(() => window.__PGGAME.match.fighters[1].grabbedBy >= 0); const g2 = await guion(); await toca('touchEnd', []); ok(si && g2 === T[1] && g2 !== g1, `con la palanca atrás, LLAVE hace el otro agarre (${g2})`);
  await fight(page, 'tobi', 'calavera', 320); await mira(); await go(true); await page.touchscreen.tap(L.x, L.y); si = await espera(() => window.__vio.some((k) => /^0:ATTACK/.test(k))); ok(si && !(await vio()).some((k) => /THROW/.test(k)), 'de lejos, LLAVE da el puño de siempre');
  // zafarse: 2P agarra y el dedo toca LLAVE dentro de la ventana (la pelea se avanza a mano: el reloj de una computadora cargada no sirve para medir 7 cuadros)
  await fight(page, 'tobi', 'calavera', 60); const zaf = await page.evaluate(() => { const G = window.__PGGAME, m = G.match, no = { x: 0, up: false, down: false }; PGSim.step(m, G.defs, [no, Object.assign({ block: true, punchPress: true }, no)]); return m.fighters[0].grabbedBy; }); await go(false); await page.touchscreen.tap(L.x, L.y);
  const tec = await page.evaluate(() => { const G = window.__PGGAME, m = G.match, s = G.p1ctl.snapshot(); PGSim.step(m, G.defs, [s, { x: 0, up: false, down: false }]); return [m.fighters[0].state, m.fighters[1].state, !!s.block, !!s.punchPress]; }); ok(zaf === 1 && tec[2] && tec[3] && tec[0] === 'TECH' && tec[1] === 'TECH', `si te agarran, LLAVE te zafa, aunque el toque dure menos de un cuadro (${tec.slice(0, 2).join(' y ')})`);
  const Pp = await centro('punch'); await fight(page, 'tobi', 'calavera', 60); await mira(); await page.evaluate(() => { window.__PGGAME.match.fighters[1].hp = 300; }); await go(true); const cu0 = await page.evaluate(() => window.__PGGAME.match.frame), tm = Date.now(); let n = 0, raf = false; while (n < 16 && !raf) { await toca('touchStart', [{ ...Pp, id: 3 }]); await wait(70); await toca('touchEnd', []); n++; raf = await page.evaluate(() => window.__vio.includes('0:SPECIAL:rafaga_punos') || window.__vio.includes('0:ATTACK:rafaga_punos')); await wait(Math.max(0, n * 180 - (Date.now() - tm))); }
  const pas = await page.evaluate(() => window.__PGGAME.match.frame) - cu0; ok(raf, `machacando P con el dedo sale la ráfaga (toque ${n}, uno cada ${(pas / n).toFixed(1)} cuadros de juego)`); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'rafaga_telefono.jpg'), type: 'jpeg', quality: 72 }); await go(false);

  console.log('\n=== 3) LOS BOTONES CABEN Y NO SE TOCAN ==='); const mal = []; let cu = 0;
  const casos = []; for (const [w, h] of [[844, 390], [640, 360], [390, 844], [360, 640]]) for (const e of [1, 1.4]) for (const zurdo of [false, true]) casos.push([w, h, e, zurdo]);
  const una = async ([w, h, e, zurdo]) => { const p = await open({ w, h, extra: { touchScale: e, touchLefty: zurdo } }); await fight(p, 'tobi', 'calavera', 200); await frame(p); const C = await p.evaluate(() => [...document.querySelectorAll('#pad .pg-btn, .pgtouch .pg-stick-base')].map((x) => { const r = x.getBoundingClientRect(); return [x.dataset.act || 'palanca', r.left + r.width / 2, r.top + r.height / 2, r.width / 2]; })); const quien = `${w}x${h}${e > 1 ? ' grande' : ''}${zurdo ? ' zurdo' : ''}`;
    if (C.length !== 9) mal.push(`${quien}: ${C.length} controles`); for (let i = 0; i < C.length; i++) { const [a, x, y, r] = C[i]; cu++; if (x - r < -1 || y - r < -1 || x + r > w + 1 || y + r > h + 1) mal.push(`${quien}: ${a} fuera`); for (let j = 0; j < i; j++) { const [c, x2, y2, r2] = C[j]; if (Math.hypot(x - x2, y - y2) < r + r2 - 1) mal.push(`${quien}: ${a} encima de ${c}`); } } await p.context().close(); };
  for (let i = 0; i < casos.length; i += 4) await Promise.all(casos.slice(i, i + 4).map(una)); ok(cu === casos.length * 9 && !mal.length, `8 botones y la palanca en ${casos.length} casos: dentro de la pantalla y sin encimarse${mal.length ? ' → ' + mal.slice(0, 6).join(' | ') : ''}`);

  console.log('\n=== 4) COMANDOS EN EL TELÉFONO ==='); await page.evaluate(() => { const G = window.__PGGAME; G.paused = true; G.fe.commands('tobi', () => {}); }); await page.waitForFunction(() => document.querySelectorAll('#c-list .pg-cmd-row').length > 20, null, { timeout: 20000 });
  const F = await page.evaluate(() => { const M = window.__PGGAME.defs[0].moves, R = [...document.querySelectorAll('#c-list .pg-cmd-row')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()); return { t: R.find((r) => r.startsWith(M.throw.name)), t2: R.find((r) => r.startsWith(M.throw2.name)), sys: /LLAVE/.test(document.querySelector('#c-list').parentNode.parentNode.textContent) }; });
  ok(F.t && /LLAVE/.test(F.t) && F.t2 && /←.*LLAVE/.test(F.t2) && F.sys, `enseña LLAVE y ← + LLAVE con su daño (${F.t} · ${F.t2})`);
  console.log('\n=== 5) CONSOLA ==='); ok(!errors.length, `sin errores de consola, excepciones ni archivos faltantes${errors.length ? ': ' + [...new Set(errors)].slice(0, 4).join(' | ') : ''}`);
} catch (e) { ok(false, 'la prueba se cortó: ' + e.message.split('\n')[0]); } finally { if (browser) await browser.close(); srv.kill(); }
console.log(fails ? `\nPROBLEMAS: ${fails}` : '\nTODO OK — agarres y golpes de peso en Chromium'); process.exit(fails ? 1 : 0);
