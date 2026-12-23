// TODAS LAS PANTALLAS EN TODOS LOS TAMAÑOS (2026-12-22c), en Chromium real y con pantalla táctil simulada.
// Nace de un defecto que ninguna prueba veía: con el teléfono acostado (740 a 915 px de ancho) el botón «Pelear» quedaba FUERA de la
// pantalla en Arcade, Entrenamiento y Equipos, y esos modos no se podían empezar con el dedo.
// 1) En cada pantalla y tamaño: ningún letrero encimado con otro; ningún botón fuera, cortado ni tapado (el que está en una lista que se desliza tiene que poder
//    traerse deslizando; un contenedor que NO se desliza con el dedo no cuenta); el botón principal, a la vista sin deslizar; ningún
//    letrero de botón cortado; ningún bloque de texto importante fuera de la pantalla.
// 2) Con el dedo de verdad (tap): Arcade, Entrenamiento y Equipos EMPIEZAN la pelea tocando «Pelear» a 844×390 y a 740×360.
// 3) Comandos enseña los botones que se tienen delante (pantalla clásica o tipo arcade, o teclado) y lo que dice del botón Especial
//    solo es lo que contesta el simulador, para los 41 luchadores.
// 4) Ganado un combate de la campaña, el botón marcado es «Siguiente combate».
// Uso: node tools/pantallas_navegador.mjs [--raiz CARPETA] [--capturas DIR]   (código 2 = NO EJECUTADA: falta Playwright o servidor)
import { spawn } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch (e) { console.log('NO EJECUTADA: falta Playwright (' + e.message.split('\n')[0] + ')'); process.exit(2); }
const args = process.argv.slice(2), arg = (k) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ROOT = arg('raiz') ? path.resolve(arg('raiz')) : HERE, PORT = 8844, BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = arg('capturas') ? path.resolve(HERE, arg('capturas')) : null; if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + m); if (!c) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() { for (let i = 0; i < 100; i++) { if (await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false)))) return true; await wait(200); } return false; }

const SIZES = [[640, 360], [740, 360], [844, 390], [915, 412], [1280, 720], [390, 844]];
const ST = [{ damage: 512, maxCombo: 7, specials: 5, throws: 2 }, { damage: 388, maxCombo: 4, specials: 3, throws: 0 }];
const RIV = ['cartel', 'gordo', 'wasita', 'mateo', 'nadia', 'morado', 'garravas'];
// cada pantalla se abre con las mismas funciones que usa el juego (nombres largos a propósito: Luisito Market, El Gordo Chanclas)
const SCREENS = {
  'Menú': `fe._started=true; fe.title()`,
  'Arcade': `fe.sel.mode='arcade'; fe.sel.p1='personaje_complementario'; fe.select()`,
  'Versus': `fe.sel.mode='versus'; fe.sel.p1='cartel'; fe.sel.p2='cadena'; fe.select()`,
  'Entrenamiento': `fe.sel.mode='training'; fe.sel.p1='sofi'; fe.sel.p2='tobi'; fe.select()`,
  'Arcade por equipos': `fe.sel.mode='arcade'; fe.arcadeTeamSelect()`,
  'Equipos': `fe.sel.mode='team'; fe.sel.team1=['sofi','cadena','cartel']; fe.sel.team2=['tobi','gordo','wasita']; fe.teamSelect()`,
  'Torneo': `fe._tourFmt=0; fe.tournamentSetup()`,
  'Torneo por equipos': `fe._tourFmt=1; fe.tournamentSetup()`,
  'Reto Bluetooth': `fe.netMenu()`,
  'Opciones: audio': `fe.options(function(){},'audio')`,
  'Opciones: partida': `fe.options(function(){},'match')`,
  'Opciones: controles': `fe.options(function(){},'controls')`,
  'Opciones: pantalla': `fe.options(function(){},'screen')`,
  'Opciones: teclas': `fe.options(function(){},'keys')`,
  'Comandos': `fe.commands('sofi',function(){})`,
  'Resultado de Versus': `fe.sel.mode='versus'; fe.results({winner:1,wins:[1,2],names:['Tobi','El Gordo Chanclas'],ids:['tobi','cadena'],stats:ST,modeName:'Versus'})`,
  'Resultado de Equipos': `fe.results({winner:1,wins:[1,2],names:['a','b'],ids:['tobi','cartel'],stats:ST,modeName:'Equipos',teams:[{ids:['tobi','sofi','mateo'],status:['out','out','out']},{ids:['cartel','gordo','wasita'],status:['out','on','on']}]})`,
  'Resultado de campaña': `fe.results({winner:0,wins:[2,0],names:['Tobi','Luisito Market'],ids:['tobi','cartel'],stats:ST,modeName:'Arcade',campaign:{index:2,total:6,status:'next',complete:false}})`,
  'Campaña completa': `fe.results({winner:0,wins:[2,0],names:['Tobi','Don Garravas'],ids:['tobi','garravas'],stats:ST,modeName:'Arcade',campaign:{index:5,total:6,status:'done',complete:true}})`,
  'Escalera del torneo': `fe.tournamentLadder({yourId:'sofi',idx:2,opponents:RIV,difficulties:[1,1,2,2,2,3,3]})`,
  'Campeón': `fe.tournamentChampion({yourId:'sofi',length:7})`,
  'Eliminado': `fe.tournamentGameOver({byId:'cartel',idx:3,length:7})`,
  'Final de la campaña': `fe.campaignEnding({yourId:'tobi',length:6})`,
  'Créditos': `fe._credits({yourId:'tobi',length:6})`,
};
// se ejecuta en la página: qué botones no se pueden tocar
function revisa() {
  const W = innerWidth, H = innerHeight, out = [], name = (e) => (e.textContent || e.getAttribute('aria-label') || e.id || '').trim().replace(/\s+/g, ' ').slice(0, 22);
  // contenedor que el DEDO puede deslizar en ese eje (overflow auto/scroll y con contenido de sobra)
  const slider = (e, ax) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p)[ax === 'x' ? 'overflowX' : 'overflowY']; if (/auto|scroll/.test(o) && (ax === 'x' ? p.scrollWidth > p.clientWidth + 1 : p.scrollHeight > p.clientHeight + 1)) return p; } return null; };
  const box = (e) => e.getBoundingClientRect(), inside = (c) => c.left >= -1 && c.top >= -1 && c.right <= W + 1 && c.bottom <= H + 1;
  const top = (e) => { const c = box(e), p = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); return !!p && (p === e || e.contains(p)); };
  for (const e of document.querySelectorAll('#ui button, #ui input, #ui [role=button]')) {
    let c = box(e); if (!c.width || !c.height || getComputedStyle(e).visibility === 'hidden' || e.closest('.pg-cells')) continue;
    if (e.tagName === 'BUTTON' && !e.querySelector('canvas,svg')) { const r = document.createRange(); r.selectNodeContents(e); const tr = r.getBoundingClientRect(); if (tr.width > c.width + 1 || tr.height > c.height + 1) out.push(name(e) + ' con el letrero CORTADO'); }
    if (!(inside(c) && top(e))) {
      const y = slider(e, 'y'), x = slider(e, 'x'), y0 = y && y.scrollTop, x0 = x && x.scrollLeft;
      if (y) y.scrollTop += c.top + c.height / 2 - (box(y).top + y.clientHeight / 2); if (x) x.scrollLeft += c.left + c.width / 2 - (box(x).left + x.clientWidth / 2);
      c = box(e); const bien = inside(c) && top(e); if (y) y.scrollTop = y0; if (x) x.scrollLeft = x0;
      if (!bien) { const q = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); out.push(name(e) + (inside(c) ? ' TAPADO por ' + (q ? q.className || q.tagName : '?') : ' FUERA de la pantalla')); }
      else if (e.classList.contains('prim')) out.push(name(e) + ' (principal) solo aparece deslizando');
    }
  }
  for (const s of ['.pg-ending-copy', '.pg-credit-list', '.pg-ending-credit', '.pg-res-body', '.pg-stat']) for (const e of document.querySelectorAll('#ui ' + s)) { const c = box(e); if (c.height && !inside(c) && !slider(e, 'y')) out.push('texto ' + s + ' fuera de la pantalla'); }
  if (document.scrollingElement.scrollWidth > W + 1) out.push('la página se desborda de lado');
  // LETREROS ENCIMADOS: dos textos de elementos distintos en el mismo sitio, o un botón encima de un texto que no es suyo
  { const T = [], w = document.createTreeWalker(document.querySelector('#ui'), NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const n = w.currentNode, t = n.data.trim().replace(/\s+/g, ' '); if (t.length < 2) continue; const e = n.parentElement, cs = getComputedStyle(e); if (cs.visibility === 'hidden') continue;
      let L0 = 0, T0 = 0, R0 = W, B0 = H, op = 1; for (let p = e; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p); op *= +o.opacity; if (o.overflowX !== 'visible' || o.overflowY !== 'visible') { const c = box(p); L0 = Math.max(L0, c.left); R0 = Math.min(R0, c.right); T0 = Math.max(T0, c.top); B0 = Math.min(B0, c.bottom); } }
      if (op < 0.08) continue; const r = document.createRange(); r.selectNodeContents(n);
      for (const c of r.getClientRects()) { const m = c.height * 0.2, q = { e, t, l: Math.max(L0, c.left), r: Math.min(R0, c.right), a: Math.max(T0, c.top + m), b: Math.min(B0, c.bottom - m), h: c.height - 2 * m }; if (q.r - q.l > 4 && q.b - q.a > q.h * 0.6) T.push(q); } }   // m: la caja de la fuente es más alta que la letra
    const dicho = new Set(), choca = (x, y) => Math.min(x.r, y.r) - Math.max(x.l, y.l) > 3 && Math.min(x.b, y.b) - Math.max(x.a, y.a) > 0.15 * Math.min(x.h, y.h);
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const x = T[i], y = T[j]; if (x.e === y.e || x.e.contains(y.e) || y.e.contains(x.e) || !choca(x, y)) continue; const k = `«${x.t.slice(0, 20)}» ENCIMADO con «${y.t.slice(0, 20)}»`; if (!dicho.has(k)) { dicho.add(k); out.push(k); } }
    for (const e of document.querySelectorAll('#ui button')) { const c = box(e), q = { l: c.left, r: c.right, a: c.top, b: c.bottom, h: c.height }; if (!c.width) continue; for (const x of T) { if (e.contains(x.e) || !choca(x, q)) continue; const m = document.elementFromPoint((Math.max(x.l, q.l) + Math.min(x.r, q.r)) / 2, (Math.max(x.a, q.a) + Math.min(x.b, q.b)) / 2);
      if (m && (m === e || e.contains(m))) { const k = `«${x.t.slice(0, 20)}» TAPADO por el botón ${name(e)}`; if (!dicho.has(k)) { dicho.add(k); out.push(k); } } } } }
  return out;
}

const srv = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
let b = null;
try {
  if (!await up()) { console.log('NO EJECUTADA: el servidor no respondió'); process.exitCode = 2; }
  else {
    try { b = await chromium.launch(); } catch (e) { console.log('NO EJECUTADA: no abre Chromium (' + e.message.split('\n')[0] + ')'); process.exitCode = 2; }
    if (b) {
      const errors = [], open = async (touch, opts) => {
        const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch });
        await ctx.addInitScript((o) => { if (!localStorage.getItem('pg_combate_opts_v1')) localStorage.setItem('pg_combate_opts_v1', JSON.stringify(Object.assign({ gfxV: 2, gfx: 'ahorro', roundsToWin: 1 }, o))); }, opts || {});
        const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push('excepción: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/GL Driver Message/.test(m.text())) errors.push('consola: ' + m.text()); });
        await page.goto(BASE + '/game.html'); await page.waitForFunction(() => window.__READY === true, null, { timeout: 60000 }); return page; };
      const show = (page, code) => page.evaluate(([code, ST, RIV]) => { const fe = window.__PGGAME.fe; new Function('fe', 'ST', 'RIV', code)(fe, ST, RIV); }, [code, ST, RIV]);

      // ---------- 1) todas las pantallas en todos los tamaños
      const run = async (sizes) => { const page = await open(true), res = [];
        for (const [W, H] of sizes) { await page.setViewportSize({ width: W, height: H }); await wait(120); const bad = [];
          for (const [n, code] of Object.entries(SCREENS)) { await show(page, code); await wait(n === 'Comandos' ? 420 : 230); for (const x of await page.evaluate(revisa)) bad.push(n + ': ' + x);
            if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${W}x${H}_${n.normalize('NFD').replace(/[^\w ]/g, '').replace(/ /g, '_')}.png`) }); }
          res.push([W, H, bad]); }
        await page.context().close(); return res; };
      const parts = await Promise.all([run(SIZES.slice(0, 3)), run(SIZES.slice(3))]);
      for (const [W, H, bad] of parts.flat()) ok(!bad.length, `${W}×${H}: ${Object.keys(SCREENS).length} pantallas sin botones fuera, cortados ni tapados y sin letreros encimados${bad.length ? ' → ' + (process.env.TODO ? bad : bad.slice(0, 6)).join(' · ') + (bad.length > 6 ? ` · y ${bad.length - 6} más` : '') : ''}`);

      // ---------- 2) empezar cada modo con el dedo
      const page = await open(true);
      for (const [W, H] of [[844, 390], [740, 360]]) { await page.setViewportSize({ width: W, height: H });
        for (const n of ['Arcade', 'Entrenamiento', 'Equipos']) { await show(page, SCREENS[n]); await wait(350);
          const c = await page.evaluate(() => { const e = document.querySelector('#s-go,#t-go'), r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }), dentro = c.x > 0 && c.x < W && c.y > 0 && c.y < H;
          if (dentro) await page.touchscreen.tap(c.x, c.y);
          const fue = dentro && await page.waitForFunction(() => { const G = window.__PGGAME; return !['select', 'teamSelect'].includes(G.fe._scene) || !!G.match; }, null, { timeout: 3000 }).then(() => true, () => false);
          ok(fue, `${n} a ${W}×${H}: tocar «Pelear» empieza (botón en ${Math.round(c.x)},${Math.round(c.y)})`);
          await page.evaluate(() => { const G = window.__PGGAME; G.fe.emit('stop'); G.fe.title(); }); await wait(120); } }

      // ---------- 4) campaña ganada: lo marcado es avanzar
      await show(page, SCREENS['Resultado de campaña']); await wait(150);
      ok(await page.evaluate(() => { const f = document.querySelector('.pg-focus'); return !!f && f.id === 'r-next' && f.classList.contains('prim'); }), 'combate de campaña ganado: queda marcado «Siguiente combate»');
      await show(page, SCREENS['Campaña completa']); await wait(150);
      ok(await page.evaluate(() => { const f = document.querySelector('.pg-focus'); return !!f && f.id === 'r-ending'; }), 'campaña completa: queda marcado «Ver final»');

      // ---------- 3) Comandos: los botones de quien juega, y la verdad sobre el botón Especial
      const texto = () => page.evaluate(() => document.querySelector('.pg-cmd').innerText.replace(/\s+/g, ' '));
      await show(page, SCREENS['Comandos']); await wait(400); let t = await texto();
      ok(/ESP/.test(t) && /SÚP/.test(t) && /GUARD/.test(t) && /ROD/.test(t) && !/\bAD\b/.test(t), 'Comandos en el teléfono: P, K, ESP, SÚP, GUARD, ROD (no las teclas)');
      await page.evaluate(() => { PGStore.set('touchLayout', 'arcade'); }); await show(page, SCREENS['Comandos']); await wait(300); t = await texto();
      ok(/C Especial/.test(t) && /D Súper/.test(t) && !/ESP/.test(t), 'con los botones tipo arcade dice A, B, C y D');
      await page.evaluate(() => { PGStore.set('touchLayout', 'classic'); });
      const mal = await page.evaluate(async () => {
        const G = window.__PGGAME, fe = G.fe, S = window.PGSim, out = []; let n = 0, lejos = 0;
        for (const ch of fe._playable()) { fe.commands(ch.id, function () {}); await new Promise((r) => setTimeout(r, 25)); const def = await PGFrontend.loadDef(ch); await new Promise((r) => setTimeout(r, 5));
          const filas = [...document.querySelectorAll('#c-list .pg-cmd-row')].map((e) => e.innerText.replace(/\s+/g, ' '));
          // qué saldría de verdad: una pelea con 1 carga y el botón Especial, de cerca y de lejos
          const real = (d) => { const m = S.createMatch(7, G.cfgBase, { human: [true, false] }); m.phase = 'fight'; const a = m.fighters[0], b = m.fighters[1]; a.meter = G.cfgBase.meter.cost.special; a.x = 300; b.x = 300 + d; const N = { x: 0 };
            for (let i = 0; i < 60; i++) { S.step(m, [def, def], [{ x: 0, specialPress: i === 0 }, N]); if (a.state === 'SPECIAL') return PGFrontend.moveLabel(a.move, def.moves[a.move]); } return null; };
          for (const [d, tag] of [[60, 'de cerca'], [460, 'de lejos']]) { const r = real(d); if (!r) continue; n++; if (d > 100) lejos++; const f = filas.find((x) => / solo /.test(x) && (x.includes(tag) || x.includes('a cualquier distancia'))); if (!f || !f.toLowerCase().includes(r.toLowerCase())) out.push(ch.name + ' ' + tag + ': sale «' + r + '» y dice «' + (f || 'nada') + '»'); } }
        return { out, n, lejos }; });
      ok(!mal.out.length && mal.n >= 70, `el botón Especial solo, de cerca y de lejos: la lista dice lo que sale de verdad (${mal.n} casos, ${mal.lejos} de lejos)${mal.out.length ? ' → ' + mal.out.slice(0, 4).join(' · ') + ` (${mal.out.length})` : ''}`);
      await show(page, SCREENS['Comandos']); await wait(300);
      const y = await page.evaluate(() => { const L = document.querySelector('#c-list'), a = L.scrollTop; window.__PGGAME.fe.navFocus('down'); return L.scrollTop - a; });
      ok(y > 0, 'con flechas o cruceta la lista de comandos también baja');
      const falso = await page.evaluate(async () => { const out = []; for (const ch of window.__PGGAME.fe._playable()) { const d = await PGFrontend.loadDef(ch); for (const [id, m] of Object.entries(d.moves)) if (m.special && !m.spawns && /proyectil/i.test(PGFrontend.moveLabel(id, m))) out.push(ch.name + ': ' + id); } return out; });
      ok(!falso.length, 'ningún especial que no lanza nada se llama «Proyectil»' + (falso.length ? ' → ' + falso.join(' · ') : ''));
      await page.context().close();
      const pc = await open(false); await pc.setViewportSize({ width: 1280, height: 720 }); await pc.evaluate(() => { const fe = window.__PGGAME.fe; fe._started = true; fe.commands('sofi', function () {}); }); await wait(400);
      const tp = await pc.evaluate(() => document.querySelector('.pg-cmd').innerText.replace(/\s+/g, ' ')); ok(/AD Mover/.test(tp) && /J Puño/.test(tp) && !/GUARD/.test(tp), 'sin pantalla táctil, Comandos enseña las teclas');
      await pc.context().close();
      ok(!errors.length, 'sin errores de consola' + (errors.length ? ' → ' + errors.slice(0, 3).join(' | ') : ''));
      console.log(fails ? `\nRESULTADO: ${fails} FALLAS` : '\nRESULTADO: TODO OK'); process.exitCode = fails ? 1 : 0;
    }
  }
} catch (e) { console.log('FALLA excepción en la prueba: ' + (e && e.stack || e)); process.exitCode = 1; }
finally { if (b) await b.close(); srv.kill(); }
