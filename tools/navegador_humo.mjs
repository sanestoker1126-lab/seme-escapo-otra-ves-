/* navegador_humo.mjs — prueba de humo en un Chromium REAL (Playwright), sin simular el DOM ni WebGL.
   Las demás pruebas de tools/ corren el motor en Node con un DOM falso; esta abre game.html de verdad:
   1) Arranque: game.html llega a window.__READY, sin errores de consola, sin excepciones y sin respuestas HTTP >= 400.
   2) Flujo real con teclado: Enter en la portada lleva hasta el menú principal.
   2b) Música: el menú suena desde su archivo; cada pista decodificada mide lo que dice data/music.json, no satura y su
      costura de bucle es continua; en la pelea suena la pista de pelea con su bucle y el menú se suelta de la memoria.
   2c) Audio v2 (pack del usuario): Chromium decodifica los 17 golpes_v2 y las voces v2; en la pantalla de selección real
      (clics) un personaje del pack dice su frase y uno sin pack no; "Pelear" lleva a la VS, que dice la presentación y
      arranca el combate; y en un combate pack-vs-pack de la CPU suenan las muestras propias, solo de atacantes del pack.
      Se comprueba que el sonido se PROGRAMA en el WebAudio del navegador; nadie lo escucha aquí (TODO: VERIFICAR de oído).
   2d) Efectos generales v2: Chromium decodifica los 10 (interfaz, campanas, crujido, salto, aterrizaje, levantarse y el
      ambiente); un clic en una carta suena "pick" (no "ui"); el combate en patio_verde enciende el ambiente en bucle y
      al salir del combate o cambiar a otro escenario se apaga; con el "Fight!" suena la doble campanada y en esa pelea
      suena algún salto, aterrizaje o levantada real. Con OfflineAudioContext (la misma
      cadena de buses del motor): el silencio sale en 0 exacto (sin componente continua) y cada efecto queda a ±1 dB del
      nivel que se le fijó, medido contra el sonido que reemplaza en la misma corrida.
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

  // ---------------------------------------------------------------- 2c) audio v2 (voces del pack del usuario y golpes propios)
  // Se recorre la pantalla de selección de verdad (clics en las cartas y en "Pelear"): un personaje del pack dice su frase de
  // selección, uno sin pack no dice nada, y la pantalla VS dice la presentación. Luego un combate pack-vs-pack donde la CPU
  // conecta golpes: deben sonar las muestras de golpes_v2 (no las genéricas) y solo para atacantes del pack.
  console.log('\n=== 2c) AUDIO V2: SELECCIÓN, PRESENTACIÓN Y GOLPES PROPIOS ===');
  {
    const SA = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/sonidos_ataque.json'), 'utf8'));
    const PACK = SA.personajes.filter((id) => info.playable.includes(id));
    const SIN = info.playable.filter((id) => !SA.personajes.includes(id));
    check(PACK.length === SA.personajes.length, `personajes del pack jugables ${PACK.length}/${SA.personajes.length}: ${PACK.join(', ')}`);
    const dv = await page.evaluate(async () => {
      const idx = (await (await fetch('assets/audio/audio-index.json', { cache: 'no-store' })).json()).files;
      const sel = idx.filter((p) => /^golpes_v2\/|^voces\/v2_/.test(p)), out = { n: sel.length, mal: [], sat: 0, minDur: 1e9, maxDur: 0, sr: {} };
      for (const p of sel) {
        try {
          const ac = new OfflineAudioContext(1, 44100, 44100);
          const b = await ac.decodeAudioData(await (await fetch('assets/audio/' + p, { cache: 'no-store' })).arrayBuffer());
          let pk = 0;
          for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > pk) pk = a; } }
          if (!(b.duration > 0.02) || !Number.isFinite(pk) || pk === 0) out.mal.push(p + ' (dur ' + b.duration + ', pico ' + pk + ')');
          if (pk >= 0.999) out.sat++;
          out.minDur = Math.min(out.minDur, b.duration); out.maxDur = Math.max(out.maxDur, b.duration);
          out.sr[b.sampleRate] = (out.sr[b.sampleRate] || 0) + 1;
        } catch (e) { out.mal.push(p + ' (' + e.message + ')'); }
      }
      return out;
    });
    check(dv.n === 17 + PACK.length * 12 && dv.mal.length === 0 && dv.sat === 0,
      `Chromium decodifica los ${dv.n} archivos v2 (17 golpes_v2 + ${PACK.length}×12 voces): ${(+dv.minDur).toFixed(3)}–${(+dv.maxDur).toFixed(3)} s · Hz ${JSON.stringify(dv.sr)} · ${dv.sat} saturados` +
      (dv.mal.length ? ' · MAL: ' + dv.mal.join(' | ') : ''));

    const A = PACK.includes('el_patron') ? 'el_patron' : PACK[0], B = SIN[0];
    const vs = () => page.evaluate(() => window.PGAudio.getVoiceStats());
    const b2 = w.errors.length;
    await page.evaluate(() => { const fe = window.__PGGAME.fe; Object.assign(fe.sel, { mode: 'versus', p1: null, p2: null, slot: 0, trajes: [null, null], tag: null, track: null, mods: null }); fe.select(); });
    await page.waitForSelector(`.pg-cell[data-id="${A}"]`, { timeout: 30000 });
    let s0 = await vs();
    await page.click(`.pg-cell[data-id="${A}"]`);
    try { await page.waitForFunction((n) => { const v = window.PGAudio.getVoiceStats(); return v.lines > n; }, s0.lines, { timeout: 15000, polling: 100 }); } catch (e) { /* abajo */ }
    let s1 = await vs();
    check(s1.lines === s0.lines + 1 && s1.lastLine && s1.lastLine.id === A && s1.lastLine.ev === 'seleccion',
      `clic en la carta de ${A}: frase de selección ${s1.lastLine ? s1.lastLine.path : '(ninguna)'} · frases ${s0.lines}→${s1.lines}`);
    await shot(page, '02c_seleccion.jpg');
    await page.click(`.pg-cell[data-id="${B}"]`);
    await sleep(1500);
    const s2 = await vs();
    check(s2.lines === s1.lines, `clic en ${B} (sin pack): no dice frase (frases ${s1.lines}→${s2.lines})`);
    await page.click('#s-go');
    try { await page.waitForFunction((n) => window.PGAudio.getVoiceStats().lines > n, s2.lines, { timeout: 15000, polling: 100 }); } catch (e) { /* abajo */ }
    const s3 = await vs();
    check(s3.lines === s2.lines + 1 && s3.lastLine && s3.lastLine.id === A && s3.lastLine.ev === 'intro',
      `"Pelear" → pantalla VS ${A} vs ${B}: presentación ${s3.lastLine ? s3.lastLine.id + ' ' + s3.lastLine.path : '(ninguna)'} · por evento ${JSON.stringify(s3.byLine)}`);
    await shot(page, '02c_vs.jpg');
    try {
      await page.waitForFunction((ids) => { const G = window.__PGGAME; return G.match && G.running && G.ids && G.ids[0] === ids[0] && G.ids[1] === ids[1] && G.match.frame > 5; }, [A, B], { timeout: 60000, polling: 200 });
      ok(`la pantalla VS arranca sola el combate ${A} vs ${B}`);
    } catch (e) { mal(`la pantalla VS no arrancó el combate ${A} vs ${B}: ${e.message.split('\n')[0]}`); }
    check(w.errors.length === b2, 'selección y VS sin errores de consola ni 404' + (w.errors.length > b2 ? ': ' + w.errors.slice(b2).join(' | ') : ''));

    // combate pack-vs-pack con la CPU: las muestras propias deben sonar (programarse en el WebAudio real del navegador)
    const P2 = PACK.find((id) => id !== A);
    const a0 = await page.evaluate(() => window.PGAudio.getAtkStats());
    const b3 = w.errors.length, t1 = Date.now();
    try {
      await fight(page, A, P2, 1, 24);
      await page.waitForFunction((n) => window.PGAudio.getAtkStats().played >= n + 3, a0.played, { timeout: 150000, polling: 200 });
    } catch (e) { /* abajo */ }
    const a1 = await page.evaluate(() => {
      const A = window.PGAudio, s = A.getAtkStats(), keys = Object.keys(s.byKey);
      return { s, dec: keys.map((k) => { const b = A.getBuffer('atk:' + k); return k + (b ? '' : (b === false ? ' FALLÓ' : ' sin cargar')); }) };
    });
    const nuevos = a1.s.log.slice(a0.log.length), ajenos = nuevos.filter((e) => !PACK.includes(e.id));
    check(a1.s.configLoaded && a1.s.played >= a0.played + 3 && ajenos.length === 0 && a1.dec.every((x) => !/ FALLÓ| sin cargar/.test(x)),
      `${A} vs ${P2} (CPU): ${a1.s.played - a0.played} sonidos propios en ${((Date.now() - t1) / 1000).toFixed(1)} s · ${JSON.stringify(a1.s.byKey)} · eventos ${JSON.stringify(a1.s.byEvent)}` +
      (ajenos.length ? ` · ${ajenos.length} de atacantes fuera del pack` : '') + (a1.dec.some((x) => / FALLÓ| sin cargar/.test(x)) ? ' · ' + a1.dec.join(', ') : ''));
    const v4 = await vs();
    const bancoPack = v4.lastVoice ? /^voces\/v2_/.test(v4.lastVoice.path || '') : false;
    check(bancoPack, `las voces de combate salen del banco v2: última ${v4.lastVoice ? JSON.stringify(v4.lastVoice) : '(ninguna)'}`);
    check(w.errors.length === b3, 'combate pack-vs-pack sin errores de consola ni 404' + (w.errors.length > b3 ? ': ' + w.errors.slice(b3).join(' | ') : ''));
  }

  // ---------------------------------------------------------------- 2d) efectos generales del paquete v2
  console.log('\n=== 2d) EFECTOS GENERALES V2: INTERFAZ, CAMPANAS, MOVIMIENTO Y AMBIENTE ===');
  {
    const EXTRA = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/sonidos_extra.json'), 'utf8'));
    const STG = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/stages.json'), 'utf8')).stages.map((x) => x.id);
    const b4 = w.errors.length;
    const dec = await page.evaluate(async () => {
      const A = window.PGAudio, keys = ['ui', 'confirm', 'pick', 'round', 'roundstart', 'counter', 'jump', 'land', 'getup'];
      for (let i = 0; i < 50 && keys.some((k) => A.getBuffer(k) === undefined); i++) await new Promise((r) => setTimeout(r, 100));
      const out = keys.map((k) => { const b = A.getBuffer(k); return k + ':' + (b ? b.duration.toFixed(3) : String(b)); });
      const ab = await (await fetch('assets/audio/ambiente/patio_noche.wav', { cache: 'no-store' })).arrayBuffer();
      const amb = await new OfflineAudioContext(1, 44100, 44100).decodeAudioData(ab);
      return { out, ok: keys.every((k) => A.getBuffer(k) && A.getBuffer(k).duration > 0.05), amb: amb.duration };
    });
    check(dec.ok && Math.abs(dec.amb - 6) < 0.01, `Chromium decodifica los 10 efectos (s): ${dec.out.join(' ')} · ambiente ${dec.amb.toFixed(3)}`);

    // clic real en una carta de la pantalla de selección: suena "pick"
    await page.evaluate(() => { const A = window.PGAudio; window.__sfxLog = []; if (!A.__envuelto) { const o = A.sfx; A.sfx = function (t) { window.__sfxLog.push(t); return o.apply(this, arguments); }; A.__envuelto = true; } });
    await page.evaluate(() => { const fe = window.__PGGAME.fe; Object.assign(fe.sel, { mode: 'versus', p1: null, p2: null, slot: 0, trajes: [null, null], tag: null, track: null, mods: null }); fe.select(); });
    const card = info.playable[0];
    await page.waitForSelector(`.pg-cell[data-id="${card}"]`, { timeout: 30000 });
    await page.evaluate(() => { window.__sfxLog.length = 0; });
    await page.click(`.pg-cell[data-id="${card}"]`);
    const log = await page.evaluate(() => window.__sfxLog.slice());
    check(log.includes('pick') && !log.includes('ui'), `clic en la carta de ${card}: sfx ${JSON.stringify(log)}`);

    // ambiente: combate en patio_verde -> suena en bucle; combate en un escenario sin ambiente -> se apaga
    const iPatio = STG.indexOf('patio_verde'), iOtro = STG.findIndex((id) => !(id in EXTRA.ambiente.escenarios));
    const e0 = await page.evaluate(() => window.PGAudio.getExtraStats());
    const P = ['chimuelo', 'gasu_harlequin'].every((id) => info.playable.includes(id)) ? ['chimuelo', 'gasu_harlequin'] : info.playable;
    await fight(page, P[0], P[1], iPatio, 24);
    try { await page.waitForFunction(() => window.PGAudio.getExtraStats().ambiente.sounding, null, { timeout: 20000, polling: 100 }); } catch (e) { /* abajo */ }
    const e1 = await page.evaluate(() => window.PGAudio.getExtraStats());
    check(e1.ambiente.sounding && e1.ambiente.url === 'assets/audio/' + EXTRA.ambiente.escenarios.patio_verde && e1.ambiente.starts === e0.ambiente.starts + 1,
      `combate en patio_verde: ambiente ${e1.ambiente.url} sonando (arranques ${e0.ambiente.starts}→${e1.ambiente.starts})`);
    try { await page.waitForFunction((n) => (window.PGAudio.getExtraStats().byKey.roundstart || 0) > n, e0.byKey.roundstart || 0, { timeout: 30000, polling: 200 }); } catch (e) { /* abajo */ }
    const e2 = await page.evaluate(() => window.PGAudio.getExtraStats());
    check((e2.byKey.roundstart || 0) > (e0.byKey.roundstart || 0), `"Fight!" con doble campanada (roundstart ${e0.byKey.roundstart || 0}→${e2.byKey.roundstart || 0})`);
    // en Arcade el 1P no recibe órdenes y la CPU lo golpea: se espera a que suene un salto, aterrizaje o levantada real
    const mov = (b) => (b.jump || 0) + (b.land || 0) + (b.getup || 0), t2 = Date.now();
    try { await page.waitForFunction((n) => { const b = window.PGAudio.getExtraStats().byKey; return (b.jump || 0) + (b.land || 0) + (b.getup || 0) > n; }, mov(e2.byKey), { timeout: 90000, polling: 200 }); } catch (e) { /* abajo */ }
    const e2m = await page.evaluate(() => window.PGAudio.getExtraStats());
    check(mov(e2m.byKey) > mov(e2.byKey) && e2m.ambiente.sounding, `en esa pelea suena el movimiento a los ${((Date.now() - t2) / 1000).toFixed(1)} s (acumulado en la página ${JSON.stringify(e2m.byKey)}) y el ambiente sigue`);
    // salir del combate (Pausa › Selección / Título: emit("stop") -> stopMatch) apaga el ambiente
    await page.evaluate(() => window.__PGGAME.fe.emit('stop'));
    const e2b = await page.evaluate(() => window.PGAudio.getExtraStats());
    check(!e2b.ambiente.sounding && e2b.ambiente.stops === e1.ambiente.stops + 1, `salir del combate (stop): el ambiente se apaga (paradas ${e1.ambiente.stops}→${e2b.ambiente.stops})`);
    await fight(page, P[0], P[1], iPatio, 24);
    try { await page.waitForFunction(() => window.PGAudio.getExtraStats().ambiente.sounding, null, { timeout: 20000, polling: 100 }); } catch (e) { /* abajo */ }
    await fight(page, P[0], P[1], iOtro, 24);
    const e3 = await page.evaluate(() => window.PGAudio.getExtraStats());
    check(!e3.ambiente.sounding && e3.ambiente.starts === e1.ambiente.starts + 1 && e3.ambiente.stops === e2b.ambiente.stops + 1,
      `otra vez en el patio y luego en ${STG[iOtro]} (sin ambiente): se apaga (arranques ${e1.ambiente.starts}→${e3.ambiente.starts}, paradas ${e2b.ambiente.stops}→${e3.ambiente.stops})`);
    check(w.errors.length === b4, 'efectos v2 sin errores de consola ni 404' + (w.errors.length > b4 ? ': ' + w.errors.slice(b4).join(' | ') : ''));

    // niveles con OfflineAudioContext: misma cadena del motor (buses, compresor maestro, reverb); una página por medida
    const HTML = `<!doctype html><meta charset="utf-8"><script>window.__DUR = 3; const RealOAC = window.OfflineAudioContext;
      window.AudioContext = function(){ const c = new RealOAC(2, Math.round(44100 * window.__DUR), 44100); c.resume = () => Promise.resolve(); window.__ctx = c; return c; };
      </script><script src="engine/pg_audio.js"></script>`;
    const medir = async (c) => {
      const pg = await browser.newPage();
      try {
        await pg.route('**/__niveles.html', (r) => r.fulfill({ contentType: 'text/html', body: HTML }));
        await pg.goto(BASE + '/__niveles.html');
        return await pg.evaluate(async (c) => {
          window.__DUR = c.dur || 3; const A = window.PGAudio; A.setMuted(false); A.watch({ fighters: [] });
          if (c.tipo === 'archivo') { const b = await A.loadAudioFile(c.clave, [c.url]); if (!b) return { error: 'no cargó ' + c.url }; A.sfx(c.clave); }
          else if (c.tipo === 'sfx') A.sfx(c.clave);   // al instante: el archivo aún no cargó -> suena el sintetizado
          else if (c.tipo === 'ambiente') { A.ambience(c.clave); for (let i = 0; i < 100 && !A.getExtraStats().ambiente.sounding; i++) await new Promise((r) => setTimeout(r, 100)); }
          else if (c.tipo === 'musica') { A.music(c.clave); for (let i = 0; i < 150 && A.getMusicStats().source !== 'archivo'; i++) await new Promise((r) => setTimeout(r, 100)); }
          const buf = await window.__ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), a = Math.round((c.desde || 0) * buf.sampleRate);
          let pk = 0; const wn = Math.round(buf.sampleRate * 0.01), wins = [];
          for (let i = a; i < L.length; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
          for (let i = a; i + wn <= L.length; i += wn) { let s = 0; for (let j = i; j < i + wn; j++) s += (L[j] * L[j] + R[j] * R[j]) / 2; wins.push(Math.sqrt(s / wn)); }
          const mx = Math.max(...wins), act = wins.filter((x) => x > mx * 0.0316), db = (v) => 20 * Math.log10(Math.max(v, 1e-9));
          return { pk, max10: db(mx), rms: db(Math.sqrt(act.reduce((s, x) => s + x * x, 0) / Math.max(1, act.length))) };
        }, c);
      } finally { await pg.close(); }
    };
    const sil = await medir({ tipo: 'nada', dur: 1 });
    check(sil.pk === 0, `silencio a la salida del motor: pico ${sil.pk} (0 exacto: el saturador de impactos ya no deja componente continua)`);
    const f = (k) => ({ tipo: 'archivo', clave: k, url: 'assets/audio/' + k + '.wav', dur: 3 });
    const M = {};
    for (const [k, c] of Object.entries({ s_ui: { tipo: 'sfx', clave: 'ui', dur: 1 }, s_confirm: { tipo: 'sfx', clave: 'confirm', dur: 2 }, s_round: { tipo: 'sfx', clave: 'round' },
      s_counter: { tipo: 'sfx', clave: 'counter', dur: 2 }, light: f('light'), down: f('down'), fight: { tipo: 'archivo', clave: 'annf', url: 'assets/audio/anunciador/fight.wav' },
      ui: f('ui'), confirm: f('confirm'), pick: f('pick'), round: f('round'), roundstart: f('roundstart'), counter: f('counter'), jump: f('jump'), land: f('land'), getup: f('getup'),
      amb: { tipo: 'ambiente', clave: 'patio_verde', dur: 9, desde: 2.5 }, mus: { tipo: 'musica', clave: 'fight', dur: 40, desde: 24 } })) M[k] = await medir(c);
    const err = Object.entries(M).filter(([, r]) => r.error).map(([k, r]) => k + ': ' + r.error);
    const OBJ = [['ui', 's_ui', 0], ['confirm', 's_confirm', 0], ['pick', 's_confirm', 0], ['round', 's_round', 0], ['counter', 's_counter', 0],
      ['jump', 'light', -10], ['getup', 'light', -10], ['land', 'down', -8], ['roundstart', 'fight', -6]];
    const filas = OBJ.map(([k, ref, d]) => { const o = M[ref].max10 + d, v = M[k].max10; return { k, v, o, ok: Math.abs(v - o) <= 1.0 }; });
    const ambO = M.mus.rms - 15, ambOk = Math.abs(M.amb.rms - ambO) <= 1.0;
    check(!err.length && filas.every((x) => x.ok) && ambOk, 'niveles (ventana máx. 10 ms, dB): ' + filas.map((x) => `${x.k} ${x.v.toFixed(1)}/${x.o.toFixed(1)}`).join(' · ') +
      ` · ambiente RMS ${M.amb.rms.toFixed(1)}/${ambO.toFixed(1)} (música ${M.mus.rms.toFixed(1)} − 15)` + (err.length ? ' · ' + err.join(' | ') : ''));
  }

  // ---------------------------------------------------------------- 3) barrido de combates
  console.log('\n=== 3) BARRIDO DE COMBATES (CADA JUGABLE Y CADA ESCENARIO) ===');
  const ids = info.playable.slice();
  const pairs = [];
  for (let i = 0; i < ids.length; i += 2) pairs.push([ids[i], ids[i + 1] || ids[0]]);
  const list = RAPIDO ? pairs.slice(0, 3) : pairs;
  const nStages = info.stages, stagesUsed = new Set();
  // los contadores de voces son acumulados (2c ya hizo sonar voces): se mide desde aquí
  const vBase = await page.evaluate(() => window.PGAudio.getVoiceStats());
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
          await page.waitForFunction((b) => { const v = window.PGAudio && window.PGAudio.getVoiceStats(); return v && v.played > b.played && v.announcer > b.announcer; }, { played: vBase.played, announcer: vBase.announcer }, { timeout: 90000, polling: 200 });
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
        check(au.vs.played > vBase.played && au.vs.announcer > vBase.announcer, `voces y anunciador suenan en combate real: ${au.vs.played - vBase.played} voces nuevas (${au.vs.played} en total) ${JSON.stringify(au.vs.byCat)} · anunciador ${JSON.stringify(au.vs.byAnn)} · variantes ${JSON.stringify(au.vs.variants)}`);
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
