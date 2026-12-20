/* navegador_humo.mjs — prueba de humo en un Chromium REAL (Playwright), sin simular el DOM ni WebGL.
   Las demás pruebas de tools/ corren el motor en Node con un DOM falso; esta abre game.html de verdad:
   1) Arranque: game.html llega a window.__READY, sin errores de consola, sin excepciones y sin respuestas HTTP >= 400.
   2) Flujo real con teclado: Enter en la portada lleva hasta el menú principal.
   2b) Música: el menú suena desde su archivo; cada pista decodificada mide lo que dice data/music.json, no satura y su
      costura de bucle es continua; en la pelea suena la pista de pelea con su bucle y el menú se suelta de la memoria.
   3) Barrido de combates: cada luchador jugable entra a un combate (como 1P o CPU) y cada escenario se usa al menos una
      vez; la simulación avanza, la vida es numérica y los luchadores cargados son los pedidos. En el primero se espera a
      que la CPU conecte un golpe real (vida que baja). Es una prueba de CARGA y arranque: las peleas completas de los 41
      (CPU vs CPU, determinismo) las cubre tools/audit.mjs en Node.
   4) Teléfono emulado (táctil, horizontal): aparecen los controles táctiles y pulsar Puño llega al controlador de 1P.
   Lo que NO prueba: un Android físico, el WebView del APK, el Reto Bluetooth ni el rendimiento real (en un contenedor
   Chromium suele usar WebGL por software: los tiempos medidos aquí no dicen nada de un teléfono).

   Uso:  node tools/navegador_humo.mjs [--rapido] [--capturas DIR] [--puerto N]
   Requiere Playwright con Chromium (no es dependencia del juego). PG_CHROMIUM=/ruta/a/chromium usa ese binario.
   Código de salida: 0 TODO OK · 1 algún fallo · 2 no se pudo ejecutar (falta Playwright o Chromium). */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const RAPIDO = args.includes('--rapido');
const SHOTS = opt('--capturas');
const PORT = Number(opt('--puerto') || process.env.PG_PORT || (8800 + Math.floor(Math.random() * 150)));
const BASE = `http://127.0.0.1:${PORT}`;

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
catch { console.log('NO EJECUTADA: falta el paquete "playwright" (npm i -D playwright, o define NODE_PATH).'); process.exit(2); }

let fallos = 0;
const ok = (m) => console.log('OK    ' + m);
const mal = (m) => { fallos++; console.log('FALLO ' + m); };
const check = (c, m) => (c ? ok(m) : mal(m));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitServer() {
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(BASE + '/game.html', { method: 'HEAD' }); if (r.ok) return true; } catch {}
    await sleep(100);
  }
  return false;
}

// errores de la página: consola (error), excepciones no atrapadas y respuestas HTTP >= 400.
// Los "GL Driver Message" (p. ej. "GPU stall due to ReadPixels") son avisos de RENDIMIENTO del driver GL de Chromium, no
// errores; el motor no llama readPixels/getImageData. Su origen exacto no está confirmado: se cuentan aparte.
function watch(page) {
  const w = { errors: [], glWarn: 0 };
  page.on('console', (m) => {
    const t = m.text();
    if (/GL Driver Message/.test(t)) { w.glWarn++; return; }
    if (m.type() === 'error') w.errors.push('consola: ' + t);
  });
  page.on('pageerror', (e) => w.errors.push('excepción: ' + e.message));
  page.on('response', (r) => { if (r.status() >= 400) w.errors.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  page.on('requestfailed', (r) => { const f = r.failure(); if (!/ERR_ABORTED/.test((f && f.errorText) || '')) w.errors.push('red: ' + r.url().replace(BASE, '') + ' ' + (f && f.errorText)); });
  return w;
}

async function boot(page) {
  const t0 = Date.now();
  await page.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__READY === true, null, { timeout: 90000 });
  return Date.now() - t0;
}

// Arranca un combate por el mismo camino que el botón "¡A pelear!" de la pantalla VS (PGFrontend._startMatch).
async function fight(page, p1, p2, stage, minFrames) {
  await page.evaluate(({ p1, p2, stage }) => {
    const fe = window.__PGGAME.fe;
    Object.assign(fe.sel, { mode: 'arcade', p1, p2, trajes: null, stage, tag: null, track: null, mods: null });
    fe._startMatch();
  }, { p1, p2, stage });
  await page.waitForFunction((n) => { const G = window.__PGGAME; return G.match && G.running && G.match.frame >= n; }, minFrames, { timeout: 90000 });
  return page.evaluate(() => {
    const G = window.__PGGAME, M = G.match;
    return { ids: G.ids.slice(), frame: M.frame, phase: M.phase, hp: M.fighters.map((f) => f.hp) };
  });
}

let server, browser;
try {
  server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  if (!(await waitServer())) { console.log('NO EJECUTADA: server.mjs no respondió en ' + BASE); process.exit(2); }
  try { browser = await chromium.launch(process.env.PG_CHROMIUM ? { executablePath: process.env.PG_CHROMIUM } : {}); }
  catch (e) { console.log('NO EJECUTADA: no se pudo abrir Chromium: ' + e.message.split('\n')[0]); process.exit(2); }
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name), type: 'jpeg', quality: 72 }); };

  // ---------------------------------------------------------------- 1) arranque
  console.log('=== 1) ARRANQUE DE game.html EN CHROMIUM REAL ===');
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const w = watch(page);
  const ms = await boot(page);
  const info = await page.evaluate(() => {
    const G = window.__PGGAME, c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    return {
      scene: G.fe._scene,
      playable: G.roster.characters.filter((c) => c.status === 'playable').map((c) => c.id),
      stages: G.stages.stages.length,
      gl: gl ? (gl.getParameter(gl.VERSION) + ' · textura máx ' + gl.getParameter(gl.MAX_TEXTURE_SIZE)) : 'sin WebGL'
    };
  });
  ok(`__READY en ${ms} ms · escena "${info.scene}" · ${info.playable.length} jugables · ${info.stages} escenarios · ${info.gl}`);
  check(w.errors.length === 0, 'arranque sin errores de consola, excepciones ni 404' + (w.errors.length ? ': ' + w.errors.join(' | ') : ''));
  await shot(page, '01_portada.jpg');

  // ---------------------------------------------------------------- 2) flujo real con teclado
  console.log('\n=== 2) FLUJO REAL CON TECLADO (PORTADA -> MENÚ) ===');
  const seen = [];
  for (let i = 0; i < 4 && seen[seen.length - 1] !== 'menu'; i++) {
    await page.keyboard.press('Enter'); await sleep(900);
    seen.push(await page.evaluate(() => window.__PGGAME.fe._scene));
  }
  check(seen.includes('menu'), 'Enter lleva al menú principal: ' + seen.join(' > '));
  await shot(page, '02_menu.jpg');

  // MÚSICA REAL: el menú suena desde su archivo (no el sintetizador) y cada pista decodificada por Chromium mide lo que dice
  // data/music.json, no satura y su costura de bucle es continua (los 100 ms antes de loopEnd ≈ los 100 ms antes de loopStart).
  console.log('\n=== 2b) MÚSICA DESDE ARCHIVO ===');
  try {
    await page.waitForFunction(() => { const m = window.PGAudio && window.PGAudio.getMusicStats(); return m && m.track === 'menu' && m.source === 'archivo'; }, null, { timeout: 60000, polling: 200 });
  } catch (e) { /* se informa abajo con los números reales */ }
  const ms0 = await page.evaluate(() => window.PGAudio.getMusicStats());
  check(ms0.track === 'menu' && ms0.source === 'archivo' && ms0.duration > 30 && ms0.cached.join() === 'menu',
    `menú: suena "${ms0.source}" · ${(+ms0.duration).toFixed(2)} s · bucle ${ms0.loopStart === null ? 'archivo completo' : ms0.loopStart + '→' + ms0.loopEnd} · en memoria [${ms0.cached}]`);
  const mus = await page.evaluate(async () => {
    const cfg = (await (await fetch('data/music.json', { cache: 'no-store' })).json()).tracks, out = {};
    for (const k of Object.keys(cfg)) {
      const t = cfg[k], ac = new OfflineAudioContext(2, 44100, 44100);
      const b = await ac.decodeAudioData(await (await fetch('assets/audio/' + t.file, { cache: 'no-store' })).arrayBuffer());
      const r = { len: b.length, sr: b.sampleRate, ch: b.numberOfChannels, esperado: Math.round(t.duracion * 44100), pico: 0, sat: 0, costura: null };
      for (let c = 0; c < b.numberOfChannels; c++) {
        const d = b.getChannelData(c);
        for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > r.pico) r.pico = a; if (a >= 0.999) r.sat++; }
      }
      if (typeof t.loopStart === 'number') {
        const L = Math.round(t.loopEnd * 44100), S = Math.round(t.loopStart * 44100), n = 4410;
        let e = 0, s = 0;
        for (let c = 0; c < b.numberOfChannels; c++) {
          const d = b.getChannelData(c);
          for (let i = 0; i < n; i++) { const x = d[L - n + i], y = d[S - n + i]; e += (x - y) * (x - y); s += y * y; }
        }
        r.costura = 10 * Math.log10(e / Math.max(s, 1e-12));
      }
      out[k] = r;
    }
    return out;
  });
  for (const [k, r] of Object.entries(mus)) {
    const fino = Math.abs(r.len - r.esperado) <= 2 && r.sr === 44100 && r.ch === 2 && r.sat === 0 && (r.costura === null || r.costura < -20);
    check(fino, `${k}: ${r.len} muestras (esperadas ${r.esperado}) · ${r.ch}c/${r.sr} Hz · pico ${(20 * Math.log10(r.pico)).toFixed(2)} dBFS · ${r.sat} muestras ≥0.999` +
      (r.costura === null ? ' · sin bucle' : ` · costura del bucle ${r.costura.toFixed(1)} dB`));
  }
  check(w.errors.length === 0, 'música sin errores de consola ni 404' + (w.errors.length ? ': ' + w.errors.join(' | ') : ''));

  // ---------------------------------------------------------------- 3) barrido de combates
  console.log('\n=== 3) BARRIDO DE COMBATES (CADA JUGABLE Y CADA ESCENARIO) ===');
  const ids = info.playable.slice();
  const pairs = [];
  for (let i = 0; i < ids.length; i += 2) pairs.push([ids[i], ids[i + 1] || ids[0]]);
  const list = RAPIDO ? pairs.slice(0, 3) : pairs;
  const nStages = info.stages, stagesUsed = new Set();
  let n = 0;
  for (const [a, b] of list) {
    const stage = n % nStages; stagesUsed.add(stage);
    const before = w.errors.length, t0 = Date.now();
    try {
      const r = await fight(page, a, b, stage, 24);
      const good = r.ids[0] === a && r.ids[1] === b && r.hp.every(Number.isFinite) && w.errors.length === before;
      check(good, `${a} vs ${b} · escenario ${stage} · cuadro ${r.frame} (${r.phase}) · vida ${r.hp.join('/')} · ${((Date.now() - t0) / 1000).toFixed(1)} s` +
        (w.errors.length > before ? ' · ' + w.errors.slice(before).join(' | ') : ''));
      if (n === 0) {
        // en el primer combate se espera a que la CPU conecte un golpe de verdad (vida que baja, FX y sonido en WebGL real)
        const t1 = Date.now(), b4 = w.errors.length;
        try {
          await page.waitForFunction(() => { const M = window.__PGGAME.match; return M && M.fighters.some((f) => f.hp < 300); }, null, { timeout: 150000, polling: 100 });
          const h = await page.evaluate(() => { const M = window.__PGGAME.match; return { frame: M.frame, hp: M.fighters.map((f) => f.hp) }; });
          check(w.errors.length === b4, `golpe conectado en WebGL real: vida ${h.hp.join('/')} en el cuadro ${h.frame} (${((Date.now() - t1) / 1000).toFixed(1)} s)` +
            (w.errors.length > b4 ? ' · ' + w.errors.slice(b4).join(' | ') : ''));
        } catch (e) { mal('ningún golpe conectó en 150 s: ' + e.message.split('\n')[0]); }
        await shot(page, '03_combate.jpg');
        // AUDIO REAL: Chromium decodifica las muestras (WAV de golpes/anunciador, MP3 de voces) y la capa de voces suena
        try {
          await page.waitForFunction(() => { const v = window.PGAudio && window.PGAudio.getVoiceStats(); return v && v.played > 0 && v.announcer > 0; }, null, { timeout: 90000, polling: 200 });
        } catch (e) { /* se informa abajo con los números reales */ }
        const au = await page.evaluate(async () => {
          const A = window.PGAudio, G = window.__PGGAME;
          const V = await (await fetch('data/voices.json', { cache: 'no-store' })).json();
          const info = (k) => { const b = A.getBuffer(k); return b ? (b.duration.toFixed(3) + ' s/' + b.numberOfChannels + 'c/' + b.sampleRate + ' Hz') : (b === false ? 'FALLÓ' : 'sin cargar'); };
          const bank = (id) => (V.characters[id] || V.default).bank;
          const p0 = V.banks[bank(G.ids[0])].atk[0], p1 = V.banks[bank(G.ids[1])].dolor[0];
          return { vs: A.getVoiceStats(), light: info('light'), heavy5: info('heavy#5'), fight: info('ann:fight'), round1: info('ann:round1'),
            v0: p0 + ' ' + info('vox:' + p0), v1: p1 + ' ' + info('vox:' + p1) };
        });
        const dec = [au.light, au.heavy5, au.fight, au.round1, au.v0, au.v1];
        check(dec.every((x) => / s\/\dc\//.test(x)), 'Chromium decodifica golpes (WAV), anunciador (WAV) y voces (MP3): ' + dec.join(' · '));
        check(au.vs.played > 0 && au.vs.announcer > 0, `voces y anunciador suenan en combate real: ${au.vs.played} voces ${JSON.stringify(au.vs.byCat)} · anunciador ${JSON.stringify(au.vs.byAnn)} · variantes ${JSON.stringify(au.vs.variants)}`);
        try { await page.waitForFunction(() => window.PGAudio.getMusicStats().source === 'archivo', null, { timeout: 30000, polling: 200 }); } catch (e) { /* abajo */ }
        const mf = await page.evaluate(() => window.PGAudio.getMusicStats());
        check(mf.track === 'fight' && mf.source === 'archivo' && typeof mf.loopStart === 'number' && mf.loopEnd > mf.loopStart && mf.cached.join() === 'fight',
          `música de pelea desde archivo con bucle ${mf.loopStart}→${(+mf.loopEnd).toFixed(3)} s · en memoria [${mf.cached}] (el menú se soltó: ${mf.evicted} pista(s) liberada(s))`);
      }
    } catch (e) { mal(`${a} vs ${b} · escenario ${stage}: ${e.message.split('\n')[0]}`); }
    n++;
  }
  // en el barrido corto no se recorren todos los escenarios
  if (!RAPIDO) check(stagesUsed.size === nStages, `escenarios usados ${stagesUsed.size}/${nStages}`);
  const covered = new Set(list.flat());
  if (!RAPIDO) check(covered.size === ids.length, `luchadores jugables cubiertos ${covered.size}/${ids.length}`);
  await page.evaluate(() => window.__PGGAME.fe.emit('stop'));
  await page.close();

  // ---------------------------------------------------------------- 4) teléfono emulado
  console.log('\n=== 4) TELÉFONO EMULADO (TÁCTIL, HORIZONTAL) ===');
  const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const mp = await ctx.newPage();
  const mw = watch(mp);
  await boot(mp);
  await fight(mp, ids[0], ids[1], 0, 10);
  const pad = await mp.evaluate(() => {
    const root = document.getElementById('pad');
    const btn = root && root.querySelector('.pg-btn[data-act="punch"]');
    const r = btn && btn.getBoundingClientRect();
    return { visible: !!(root && !root.classList.contains('hidden') && btn && r.width > 0), x: r ? r.x + r.width / 2 : 0, y: r ? r.y + r.height / 2 : 0,
      n: root ? root.querySelectorAll('.pg-btn').length : 0 };
  });
  check(pad.visible, `controles táctiles visibles en combate (${pad.n} botones)`);
  if (pad.visible) {
    // el botón responde a pointerdown/touchstart: se mantiene pulsado y se lee el controlador de 1P
    await mp.evaluate(() => { window.__pgHeld = []; const G = window.__PGGAME; const t = setInterval(() => { if (G.p1ctl) window.__pgHeld.push(!!G.p1ctl.held.punch); }, 10); setTimeout(() => clearInterval(t), 600); });
    const cdp = await ctx.newCDPSession(mp);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pad.x, y: pad.y }] });
    await sleep(250);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(450);
    const held = await mp.evaluate(() => window.__pgHeld);
    check(held.includes(true) && held[held.length - 1] === false, 'tocar Puño llega al controlador de 1P y se suelta al levantar el dedo');
  }
  await shot(mp, '04_telefono.jpg');
  check(mw.errors.length === 0, 'teléfono emulado sin errores de consola, excepciones ni 404' + (mw.errors.length ? ': ' + mw.errors.join(' | ') : ''));
  await ctx.close();

  console.log(`\nINFO  avisos de rendimiento "GL Driver Message" del driver GL de Chromium (no son errores; origen sin confirmar): ${w.glWarn + mw.glWarn}`);
  console.log(fallos ? `\n${fallos} FALLO(S)` : '\nTODO OK — el juego arranca y pelea en Chromium real');
} catch (e) {
  mal('error inesperado: ' + (e && e.stack || e));
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) server.kill();
}
process.exit(fallos ? 1 : 0);
