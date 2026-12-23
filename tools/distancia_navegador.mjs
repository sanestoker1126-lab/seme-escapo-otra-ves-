// Prueba en Chromium REAL de los ataques a distancia (2026-12-22c, 11.ª entrega): lo que en Node no se puede ver.
// 1) Todo luchador con proyectil lo lanza con el botón Especial y se VE con su dibujo (la misma escena con y sin él: píxeles de
//    pantalla que cambian; en su caja); ninguno es solo la mancha de luz. También los 3 trajes que traen su propia bola.
// 2) Teléfono simulado, con el dedo en los botones: sin carga ESP está apagado y sale el letrero; con una carga, tocar ESP lanza de
//    verdad; con la barra llena los botones dicen «oculto» y lo sueltan.
// 3) La pantalla Comandos de Sofi enseña sus ataques del Modo Vestía con daño y sin nombres repetidos.
// 4) Consola limpia. Chromium sin pantalla dibuja con el procesador: se prueba que FUNCIONA, no la fluidez de un teléfono.
// Uso: node tools/distancia_navegador.mjs [--capturas DIR]   (código 2 = NO EJECUTADA: falta Playwright o servidor)
import { spawn } from 'node:child_process'; import path from 'node:path'; import http from 'node:http'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { console.log('NO EJECUTADA: falta Playwright (' + e.message.split('\n')[0] + ')'); process.exit(2); }
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = 8843, BASE = `http://127.0.0.1:${PORT}`, args = process.argv.slice(2), ci = args.indexOf('--capturas'), SHOTS = ci >= 0 ? path.resolve(ROOT, args[ci + 1]) : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + m); if (!c) fails++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')), roster = J('data/roster.json').characters.filter((c) => c.status === 'playable');
const lanza = roster.filter((c) => { const d = J(c.dir + c.char); return (d.inputs.specials || []).some((s) => (d.moves[s.move] || {}).spawns); }).map((c) => c.id);
const srv = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' }); let up = false;
for (let i = 0; i < 100 && !up; i++) { up = await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false))); if (!up) await wait(100); }
if (!up) { srv.kill(); console.log('NO EJECUTADA: el servidor no arrancó'); process.exit(2); }
const errors = []; let browser;
async function open(pad) {
  const ctx = await browser.newContext({ viewport: { width: 854, height: 480 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.addInitScript((pad) => localStorage.setItem('pg_combate_opts_v1', JSON.stringify({ gfxV: 2, gfx: 'media', touchPad: pad })), pad);
  const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push('excepción: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/GL Driver Message/.test(m.text())) errors.push('consola: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  await page.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 }); await page.waitForFunction(() => window.__READY === true, null, { timeout: 90000 }); return page; }
// pelea en pausa, ya en «fight», con los dos a `d` px y `met` puntos de barra
async function fight(page, { p1, traje = null, d = 400, met = 100, tr = false }) {
  await page.evaluate(({ p1, traje }) => { const G = window.__PGGAME; G.__m0 = G.match; Object.assign(G.fe.sel, { mode: 'versus', p1, p2: 'tobi', trajes: traje ? [traje, null] : null, stage: 1, tag: null, track: null, mods: null }); G.fe._startMatch(); }, { p1, traje });
  await page.waitForFunction((p1) => { const G = window.__PGGAME; return G.match && G.match !== G.__m0 && G.running && G.render && G.render.chars && G.render.chars[0] && G.defs && G.defs[0] && G.defs[0].id === p1; }, p1, { timeout: 60000 });
  await page.evaluate(({ d, met, tr }) => { const G = window.__PGGAME, m = G.match, no = { x: 0, up: false, down: false }; G.paused = true; for (let i = 0; i < 600 && m.phase !== 'fight'; i++) { if (m.phase === 'intro') m.phaseT = Math.min(m.phaseT, 2); PGSim.step(m, G.defs, [no, no]); }
    const [a, b] = m.fighters; a.x = 200; b.x = 200 + d; a.meter = met; if (tr) a.transformed = true; }, { d, met, tr }); }
const frame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
async function bolas(page, list) { const bad = [];
  for (const it of list) { await fight(page, it);
    const r = await page.evaluate(async () => { const G = window.__PGGAME, m = G.match, no = { x: 0, up: false, down: false }; let n = 0; while (n < 60 && !m.projectiles.length) PGSim.step(m, G.defs, [n++ ? no : Object.assign({}, no, { specialPress: true }), no]); if (!m.projectiles.length) return { sin: true };
      for (let i = 0; i < 5; i++) PGSim.step(m, G.defs, [no, no]); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const p = m.projectiles[0], sp = (G.render._sp.proj || []).filter((s) => s.visible), gl = (G.render._sp.g_proj || []).filter((s) => s.visible); if (!p || !sp.length) return { arte: 0, mancha: gl.length };
      // la misma escena con la bola y sin ella, en el mismo instante: píxeles de pantalla que cambian de verdad
      const s = sp[0], b = s.getBounds(), R = G.render.app.renderer, fr = new PIXI.Rectangle(b.x, b.y, b.width, b.height), foto = () => { const q = R.extract.pixels({ target: G.render.app.stage, frame: fr, resolution: 1 }); return q.pixels || q; };
      const A = foto(); s.renderable = false; const B = foto(); s.renderable = true; let op = 0; for (let i = 0; i < A.length; i += 4) if (Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])) > 24) op++;
      return { arte: op, mancha: gl.length, w: Math.round(Math.abs(s.width)), h: Math.round(s.height), dx: Math.round(Math.abs(s.x - p.x)), h0: p.h0 }; });
    if (r.sin || !(r.arte > 60) || r.mancha || r.dx > 2 || !(r.h > 8 && r.w > 8)) bad.push(`${it.p1}${it.traje ? '/' + it.traje : ''} ${JSON.stringify(r)}`);
    if (SHOTS && ['sofi', 'personaje_08', 'semillas', 'diego_cancha', 'calavera', 'don_garras'].includes(it.p1) && !it.traje) await page.screenshot({ path: path.join(SHOTS, `bola_${it.p1}.jpg`), type: 'jpeg', quality: 70 }); }
  return bad; }
try {
  browser = await chromium.launch(); const t0 = Date.now(), pages = await Promise.all([open('off'), open('off'), open('on')]);
  console.log('=== 1) CADA BOLA SE VE CON SU DIBUJO ===');
  const trajes = [['chimuelo', 'oscuro'], ['gasu_harlequin', 'oscuro'], ['luchador_v2', 'oscuro']].map(([p1]) => ({ p1, traje: ((roster.find((c) => c.id === p1).trajes || [])[0] || {}).id })), all = lanza.map((p1) => ({ p1 })).concat(trajes), half = Math.ceil(all.length / 2);
  const bad = (await Promise.all([bolas(pages[0], all.slice(0, half)), bolas(pages[1], all.slice(half))])).flat();
  ok(lanza.length >= 30 && trajes.every((t) => t.traje) && !bad.length, `${lanza.length} luchadores y ${trajes.length} trajes lanzan con el botón Especial y su bola se dibuja (${((Date.now() - t0) / 1000).toFixed(0)} s)${bad.length ? ' → ' + bad.slice(0, 5).join(' | ') : ''}`);

  console.log('\n=== 2) TOCANDO LOS BOTONES EN PANTALLA ==='); const page = pages[2];
  const pad = () => page.evaluate(() => Object.fromEntries(['special', 'super', 'max'].map((k) => { const e = document.querySelector(`.pg-btn[data-act="${k}"]`), s = getComputedStyle(e); return [k, { c: ['sin', 'con', 'ocu'].filter((x) => e.classList.contains(x)).join('+'), op: +s.opacity, t: (e.querySelector('small') || {}).textContent }]; })));
  const tap = async (act) => { const b = await page.locator(`.pg-btn[data-act="${act}"]`).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
  const go = () => page.evaluate(() => { window.__PGGAME.paused = false; });
  await fight(page, { p1: 'sofi', met: 0 }); await frame(page); let s = await pad(); ok(s.special.c === 'sin' && s.super.c === 'sin' && s.special.op < 0.75, `sin carga: ESP y SÚP apagados (opacidad ${s.special.op})`);
  await go(); await tap('special'); const nt = await page.waitForFunction(() => { const m = window.__PGGAME.match; return m.notice.kind === 'nocharge' && m.fighters[0].state !== 'SPECIAL'; }, null, { timeout: 5000 }).then(() => true, () => false); await frame(page); ok(nt, 'tocar ESP sin carga: sale el letrero «Sin carga: conecta golpes» y no gasta nada'); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'sin_carga.jpg'), type: 'jpeg', quality: 75 });
  await fight(page, { p1: 'sofi', met: 100 }); await frame(page); s = await pad(); ok(s.special.c === 'con' && s.super.c === 'sin', 'con una carga: ESP encendido, SÚP todavía no');
  await go(); await tap('special'); const shot = await page.waitForFunction(() => { const m = window.__PGGAME.match; return m.projectiles.some((p) => p.owner === 0) && m.fighters[0].meter < 100; }, null, { timeout: 8000 }).then(() => true, () => false); ok(shot, 'tocar ESP con una carga: la estrella sale de verdad'); await frame(page); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'con_carga.jpg'), type: 'jpeg', quality: 75 });
  await fight(page, { p1: 'sofi', met: 300 }); await frame(page); s = await pad(); ok(s.special.c === 'con' && s.super.c === 'con' && s.special.t !== 'oculto', 'barra llena en su forma normal: no prometen un oculto que no tiene');
  await fight(page, { p1: 'sofi', met: 300, d: 120, tr: true }); await frame(page); s = await pad(); ok(s.special.c === 'con+ocu' && s.super.c === 'con+ocu' && s.special.t === 'oculto', `barra llena en Modo Vestía: ESP y SÚP dorados y dicen «${s.special.t}»`); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'barra_llena.jpg'), type: 'jpeg', quality: 75 });
  await go(); await tap('super'); const oc = await page.waitForFunction(() => { const G = window.__PGGAME, f = G.match.fighters[0], mv = f.move && G.defs[0].moves[f.move]; return !!(mv && mv.hidden) && f.meter < 100; }, null, { timeout: 8000 }).then(() => true, () => false); ok(oc, 'tocar SÚP con la barra llena: sale el oculto y gasta las 3 cargas');

  console.log('\n=== 3) PANTALLA COMANDOS DE SOFI ===');
  await page.evaluate(() => { const G = window.__PGGAME; G.paused = true; G.fe.commands('sofi', () => {}); }); await page.waitForFunction(() => document.querySelectorAll('#c-list .pg-cmd-row').length > 20, null, { timeout: 20000 });
  const rows = await page.evaluate(() => { const O = []; let g = ''; for (const e of document.querySelectorAll('#c-list .pg-cmd-row')) { if (e.classList.contains('grp')) g = e.textContent.trim(); else { const b = e.querySelector('b,strong') || e.firstElementChild; O.push([g, (b ? b.firstChild.textContent : e.textContent).trim(), e.textContent.replace(/\s+/g, ' ').trim()]); } } return O; });
  // el grupo «Botón Especial, sin comando» repite a propósito el nombre de lo que sale con el botón solo: se cuenta aparte
  const boton = (r) => /Botón Especial/.test(r[0]), VT = rows.filter((r) => /Modo Vest/.test(r[0])), V = VT.filter((r) => !boton(r)), B = VT.filter(boton), rep = V.map((r) => r[1]).filter((n, i, a) => a.indexOf(n) !== i);
  ok(V.length >= 8 && !rep.length && B.length >= 1, `${V.length} ataques del Modo Vestía en su propio grupo, sin nombres repetidos${rep.length ? ': ' + rep.join(', ') : ''}; y qué sale con el botón Especial solo (${B.map((r) => r[1]).join(', ')})`);
  ok(V.filter((r) => /proyectil/.test(r[2])).length >= 3 && V.every((r) => /\d+$/.test(r[2])), 'marca cuáles son proyectil y todos traen su daño'); if (SHOTS) { await page.evaluate(() => { const g = [...document.querySelectorAll('#c-list .grp')].find((e) => /Vest/.test(e.textContent)); if (g) g.scrollIntoView({ block: 'start' }); }); await wait(150); await page.screenshot({ path: path.join(SHOTS, 'comandos_sofi.jpg'), type: 'jpeg', quality: 80 }); }
  console.log('\n=== 4) CONSOLA ==='); ok(!errors.length, `sin errores de consola, excepciones ni archivos faltantes${errors.length ? ': ' + [...new Set(errors)].slice(0, 4).join(' | ') : ''}`);
} catch (e) { ok(false, 'la prueba se cortó: ' + e.message.split('\n')[0]); } finally { if (browser) await browser.close(); srv.kill(); }
console.log(fails ? `\nPROBLEMAS: ${fails}` : '\nTODO OK — ataques a distancia en Chromium'); process.exit(fails ? 1 : 0);
