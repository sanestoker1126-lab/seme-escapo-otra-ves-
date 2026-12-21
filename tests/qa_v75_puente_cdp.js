/* QA V75 Puente Grande en Chromium sin Playwright ni puertos: CDP por pipe.
   Uso: node tests/qa_v75_puente_cdp.js [carpeta-capturas]   (por defecto /tmp/qa-v75)
   Juega Puente Grande (menú, gameplay movido, tienda, aviso de jefe, teléfono H/V e
   integrado en el juego principal), mide luminancia/% negro puro/columnas negras sobre
   el lienzo, escala enemigo/Sofía, solapes HUD↔VOLVER y ms/cuadro (mismo método
   antes/después). Sale con código 2 si hay errores JS o si fallan los umbrales V75
   (menú ≥45, gameplay ≥55, negro puro <0,5 %, sin columnas negras, escala 0,7–1,3). */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v75';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policy = 'hatch-webgl-allowed-domains-v1\nexample.com\n';
fs.writeFileSync('/tmp/qa-webgl-domains.txt', policy);
const policySha = crypto.createHash('sha256').update(policy).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v75-perfil', '--disable-dev-shm-usage', '--mute-audio',
   '--hatch-webgl-allowed-domains-file=/tmp/qa-webgl-domains.txt',
   '--hatch-webgl-allowed-domains-sha256=' + policySha],
  { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] });
chrome.stdio[3].on('error', () => {}); chrome.stdio[4].on('error', () => {});
let buf = '', nextId = 1; const pending = new Map(); const errors = [];
chrome.stdio[4].on('data', (d) => {
  buf += d.toString();
  let i; while ((i = buf.indexOf('\0')) >= 0) {
    const raw = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!raw) continue;
    let m; try { m = JSON.parse(raw); } catch { continue; }
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === 'Fetch.requestPaused') fulfill(m.params);
    else if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + (m.params.exceptionDetails.text || '') + ' ' + ((m.params.exceptionDetails.exception || {}).description || ''));
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
      errors.push('console: ' + m.params.args.map((a) => a.value || a.description || '').join(' '));
  }
});
let sessionId = null;
function send(method, params = {}, session = true) {
  const id = nextId++;
  const msg = { id, method, params };
  if (session && sessionId) msg.sessionId = sessionId;
  return new Promise((res, rej) => { pending.set(id, { res, rej }); chrome.stdio[3].write(JSON.stringify(msg) + '\0'); });
}
async function fulfill(p) {
  try {
    const u = new URL(p.request.url);
    if (u.hostname !== 'game.local') { await send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }); return; }
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      await send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 404, body: '' }); return;
    }
    const body = fs.readFileSync(file).toString('base64');
    await send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: MIME[path.extname(file)] || 'application/octet-stream' }], body });
  } catch (e) { /* la página pudo cerrarse */ }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('evaluate: ' + JSON.stringify(r.exceptionDetails).slice(0, 600) + ' en: ' + expr.slice(0, 160));
  return r.result.value;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64'));
  console.log('captura', name);
}
async function viewport(w, h, dsf) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dsf, mobile: dsf > 1 });
  await sleep(300);
}
/* Métricas sobre el lienzo de Puente (muestreo cada 2 px): luminancia media,
   % oscuro (<40), % negro puro (<8) y columnas de la mitad inferior >70 % negras. */
const METRICS = `(() => {
  const cv = document.getElementById('game');
  const cx = cv.getContext('2d');
  const img = cx.getImageData(0, 0, cv.width, cv.height).data;
  let lum = 0, dark = 0, black = 0, n = 0;
  const colBlack = new Float64Array(cv.width), colN = new Float64Array(cv.width);
  for (let y = 0; y < cv.height; y += 2) for (let x = 0; x < cv.width; x += 2) {
    const i = (y * cv.width + x) * 4, r = img[i], g = img[i + 1], b = img[i + 2];
    const l = r * .2126 + g * .7152 + b * .0722;
    lum += l; n++; if (l < 40) dark++; if (r < 8 && g < 8 && b < 8) black++;
    if (y >= cv.height / 2) { colN[x]++; if (r < 8 && g < 8 && b < 8) colBlack[x]++; }
  }
  let blackCols = 0, worstRun = 0, run = 0;
  for (let x = 0; x < cv.width; x += 2) {
    const isBlack = colN[x] && colBlack[x] / colN[x] > .7;
    if (isBlack) { blackCols++; run++; worstRun = Math.max(worstRun, run); } else run = 0;
  }
  return { lum: Math.round(lum / n * 10) / 10, oscuroPct: Math.round(dark / n * 1000) / 10,
    negroPct: Math.round(black / n * 1000) / 10, columnasNegras: blackCols,
    rachaColumnasNegras: worstRun, lienzo: cv.width + 'x' + cv.height };
})()`;
const fallos = [];
function umbral(nombre, ok, detalle) {
  console.log((ok ? '✓ ' : '✗ ') + nombre + ' · ' + detalle);
  if (!ok) fallos.push(nombre + ': ' + detalle);
}
(async () => {
  const t = await send('Target.createTarget', { url: 'about:blank' }, false);
  const a = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, false);
  sessionId = a.sessionId;
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });

  /* ── Escritorio: menú ── */
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/puente_grande_sobrevive.html?qa=1' });
  for (let i = 0; i < 50; i++) { if (await ev('!!window.PUENTE_QA').catch(() => false)) break; await sleep(200); }
  await sleep(2800); /* atlas cargados */
  await ev('PUENTE_QA.state.state');
  const menuM = await ev(METRICS);
  console.log('MENU', JSON.stringify(menuM), JSON.stringify(await ev('PUENTE_QA.state')));
  await shot('v75-menu.png');
  umbral('menú luminancia ≥45', menuM.lum >= 45, 'lum=' + menuM.lum + ' oscuro=' + menuM.oscuroPct + '%');

  /* ── Gameplay: jugar moviéndose (semilla fija, god solo-QA para no morir midiendo) ── */
  await ev(`PUENTE_QA.seed(75); PUENTE_QA.start('normal'); PUENTE_QA.god(true); PUENTE_QA.setKeys({d:true}); true`);
  const jugar = async (frames) => ev(`(() => {
    let left = ${frames};
    while (left > 0) {
      const st = PUENTE_QA.state.state;
      if (st === 'LEVELUP') { PUENTE_QA.pick(0); continue; }
      if (st === 'SHOP') { PUENTE_QA.continueShop(); continue; }
      if (st !== 'PLAY') break;
      const chunk = Math.min(60, left); PUENTE_QA.step(chunk); left -= chunk;
    }
    return PUENTE_QA.state;
  })()`);
  console.log('juega 7s', JSON.stringify(await jugar(420)));
  await ev('PUENTE_QA.setKeys({a:true}); true');
  console.log('juega +8s', JSON.stringify(await jugar(480)));
  const gameM = await ev(METRICS);
  console.log('GAMEPLAY', JSON.stringify(gameM));
  await shot('v75-gameplay.png');
  umbral('gameplay luminancia ≥55', gameM.lum >= 55, 'lum=' + gameM.lum + ' oscuro=' + gameM.oscuroPct + '%');
  umbral('gameplay negro puro <0,5%', gameM.negroPct < 0.5, 'negro=' + gameM.negroPct + '%');
  umbral('sin columnas negras', gameM.rachaColumnasNegras === 0, 'columnas=' + gameM.columnasNegras + ' racha=' + gameM.rachaColumnasNegras);

  /* Escala enemigo común / Sofía (helper V75; antes se estima de ETYPES si no existe). */
  const escala = await ev(`(PUENTE_QA.escala ? PUENTE_QA.escala() : null)`);
  console.log('ESCALA', JSON.stringify(escala));
  if (escala) {
    const comunes = Object.entries(escala.enemigos).filter(([k]) => !escala.jefes.includes(k));
    const malos = comunes.filter(([, r]) => r < 0.7 || r > 1.3);
    umbral('escala enemigo común 0,7–1,3× Sofía', malos.length === 0,
      'Sofía=' + escala.sofia + 'px ' + comunes.map(([k, r]) => k + '=' + r).join(' '));
  }

  /* Rendimiento mismo método: 240 cuadros step(1)+draw con la horda en pantalla. */
  const perf = await ev(`(() => {
    const antes = PUENTE_QA.state;
    const t0 = performance.now();
    for (let k = 0; k < 240; k++) {
      const st = PUENTE_QA.state.state;
      if (st === 'LEVELUP') { PUENTE_QA.pick(0); continue; }
      if (st === 'SHOP') { PUENTE_QA.continueShop(); continue; }
      PUENTE_QA.step(1);
    }
    return { msPorCuadro: Math.round((performance.now() - t0) / 240 * 100) / 100,
      enemigos: antes.enemies, estado: PUENTE_QA.state.state, oleada: PUENTE_QA.state.wave };
  })()`);
  console.log('PERF', JSON.stringify(perf));

  /* Tienda + aviso de jefe (helpers V75 si existen; si no, jugar hasta la oleada 2). */
  if (await ev('!!PUENTE_QA.warp')) {
    await ev('PUENTE_QA.warp(61); true'); await sleep(200);
    console.log('tienda', JSON.stringify(await ev('PUENTE_QA.state')));
    await shot('v75-tienda.png');
    await ev(`PUENTE_QA.continueShop(); PUENTE_QA.warp(232);
      for (let k = 0; k < 40; k++) { const st = PUENTE_QA.state.state;
        if (st === 'SHOP') PUENTE_QA.continueShop(); else if (st === 'LEVELUP') PUENTE_QA.pick(0); else PUENTE_QA.step(1); } true`); await sleep(200);
    console.log('aviso jefe', JSON.stringify(await ev('PUENTE_QA.state')));
    await shot('v75-aviso-jefe.png');
    await ev(`PUENTE_QA.warp(241);
      for (let k = 0; k < 90; k++) { const st = PUENTE_QA.state.state;
        if (st === 'SHOP') PUENTE_QA.continueShop(); else if (st === 'LEVELUP') PUENTE_QA.pick(0); else PUENTE_QA.step(1); } true`); await sleep(200);
    await shot('v75-jefe.png');
    const bossM = await ev(METRICS);
    console.log('JEFE', JSON.stringify(bossM));
    umbral('jefe sin columnas negras', bossM.rachaColumnasNegras === 0 && bossM.negroPct < 0.5,
      'negro=' + bossM.negroPct + '% racha=' + bossM.rachaColumnasNegras);
  }

  /* Extremos de cámara, Verdugo, subida de nivel, derrota y ranking. */
  if (await ev('!!PUENTE_QA.setPos')) {
    for (const [nombre, x, y] of [['cam-izquierda', 70, 70], ['cam-puerta', 1600, 280], ['cam-derecha', 3130, 500]]) {
      await ev(`PUENTE_QA.setPos(${x},${y}); PUENTE_QA.step(20); true`); await sleep(150);
      const m = await ev(METRICS);
      console.log(nombre.toUpperCase(), JSON.stringify(m));
      umbral(nombre + ' sin barras negras', m.rachaColumnasNegras === 0 && m.negroPct < 0.5 && m.lum >= 55,
        'lum=' + m.lum + ' negro=' + m.negroPct + '% racha=' + m.rachaColumnasNegras);
      await shot('v75-' + nombre + '.png');
    }
    await ev(`PUENTE_QA.setPos(1600,300); PUENTE_QA.spawn('verdugo');
      for (let k = 0; k < 300; k++) { const st = PUENTE_QA.state.state;
        if (st === 'LEVELUP') PUENTE_QA.pick(0); else if (st === 'SHOP') PUENTE_QA.continueShop(); else PUENTE_QA.step(1); } true`);
    await sleep(250);
    await shot('v75-verdugo.png');
    await ev('PUENTE_QA.levelup(); true'); await sleep(450);
    await shot('v75-nivel.png');
    await ev('PUENTE_QA.pick(0); PUENTE_QA.finish(false); true'); await sleep(200);
    await shot('v75-derrota.png');
    await ev('PUENTE_QA.title(true); true'); await sleep(200);
    await shot('v75-ranking.png');
    await ev('PUENTE_QA.title(false); true');
  }

  /* ── Teléfono horizontal y vertical ── */
  for (const [w, h, tag] of [[844, 390, 'tel-h'], [390, 844, 'tel-v']]) {
    await viewport(w, h, 2);
    await send('Page.navigate', { url: 'http://game.local/puente_grande_sobrevive.html?qa=1' });
    for (let i = 0; i < 50; i++) { if (await ev('!!window.PUENTE_QA').catch(() => false)) break; await sleep(200); }
    await sleep(2200);
    await shot('v75-' + tag + '-menu.png');
    const m = await ev(METRICS);
    console.log(tag.toUpperCase() + ' MENU', JSON.stringify(m));
    if (tag === 'tel-h') {
      await ev(`PUENTE_QA.seed(75); PUENTE_QA.start('normal'); PUENTE_QA.god(true); PUENTE_QA.setKeys({d:true}); true`);
      await jugar(420);
      await shot('v75-tel-h-gameplay.png');
      const gm = await ev(METRICS);
      console.log('TEL-H GAMEPLAY', JSON.stringify(gm));
      umbral('teléfono H sin columnas negras', gm.rachaColumnasNegras === 0 && gm.negroPct < 0.5,
        'negro=' + gm.negroPct + '% racha=' + gm.rachaColumnasNegras + ' lum=' + gm.lum);
      if (await ev('!!PUENTE_QA.warp')) {
        await ev('PUENTE_QA.warp(61); true'); await sleep(250);
        await shot('v75-tel-h-tienda.png');
        console.log('TEL-H TIENDA', JSON.stringify(await ev('PUENTE_QA.state.state')));
      }
    }
  }

  /* ── Integrado en el juego principal: VOLVER no tapa el HUD ── */
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1' });
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA && CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  await ev(`CAMION_QA.opt.cinematics = false; CAMION.IntegratedSurvive.skipArrival = true;
    CAMION.IntegratedSurvive.open();
    /* Mismo iframe y mismo botón VOLVER; ?qa=1 solo para poder leer hudBoxes/estado. */
    document.getElementById('surviveFrame').src = 'puente_grande_sobrevive.html?qa=1&integrado=1'; true`);
  await sleep(3500);
  const integrado = await ev(`(() => {
    const back = document.getElementById('surviveBack').getBoundingClientRect();
    const frame = document.getElementById('surviveFrame');
    const fr = frame.getBoundingClientRect();
    const doc = frame.contentDocument, win = frame.contentWindow;
    const cv = doc.getElementById('game').getBoundingClientRect();
    const qa = win.PUENTE_QA;
    return { back: { x: back.x, y: back.y, w: back.width, h: back.height },
      frame: { x: fr.x, y: fr.y, w: fr.width, h: fr.height },
      canvas: { x: cv.x, y: cv.y, w: cv.width, h: cv.height },
      hud: qa && qa.hudBoxes ? qa.hudBoxes() : null,
      estado: qa ? qa.state.state : null };
  })()`);
  console.log('INTEGRADO menú', JSON.stringify(integrado));
  await shot('v75-integrado-menu.png');
  /* Arrancar la partida dentro del iframe y comprobar el solape en gameplay. */
  await ev(`document.getElementById('surviveFrame').contentWindow.PUENTE_QA.start('normal'); true`).catch(() => {});
  await sleep(1200);
  const integradoJuego = await ev(`(() => {
    const back = document.getElementById('surviveBack').getBoundingClientRect();
    const frame = document.getElementById('surviveFrame');
    const doc = frame.contentDocument, win = frame.contentWindow;
    const cv = doc.getElementById('game').getBoundingClientRect();
    const qa = win.PUENTE_QA;
    return { back: { x: back.x, y: back.y, w: back.width, h: back.height },
      canvas: { x: cv.x, y: cv.y, w: cv.width, h: cv.height },
      hud: qa && qa.hudBoxes ? qa.hudBoxes() : null,
      estado: qa ? qa.state.state : null };
  })()`);
  console.log('INTEGRADO juego', JSON.stringify(integradoJuego));
  await shot('v75-integrado-gameplay.png');
  if (integradoJuego.hud) {
    const { back, canvas, hud } = integradoJuego;
    const sx = canvas.w / hud.W, sy = canvas.h / hud.H;
    const solapes = Object.entries(hud.cajas).filter(([, b]) => {
      const x = canvas.x + b.x * sx, y = canvas.y + b.y * sy, w = b.w * sx, h = b.h * sy;
      return x < back.x + back.w && x + w > back.x && y < back.y + back.h && y + h > back.y;
    }).map(([k]) => k);
    umbral('HUD sin solape con VOLVER (integrado)', solapes.length === 0,
      'solapan: ' + (solapes.join(',') || 'ninguna') + ' · VOLVER ' + Math.round(back.w) + '×' + Math.round(back.h) + ' en ' + Math.round(back.x) + ',' + Math.round(back.y));
  }

  /* Contrato postMessage victoria/derrota a través del puente integrado real. */
  if (await ev(`!!document.getElementById('surviveFrame').contentWindow.PUENTE_QA.finish`)) {
    const contrato = await ev(`new Promise((res) => {
      const vistos = [];
      const onMsg = (e) => { if (e.data && /^puente_grande_/.test(e.data.type || '')) vistos.push(e.data.type); };
      window.addEventListener('message', onMsg);
      document.getElementById('surviveFrame').contentWindow.PUENTE_QA.finish(false);
      setTimeout(() => { window.removeEventListener('message', onMsg); res(vistos); }, 600);
    })`);
    console.log('CONTRATO', JSON.stringify(contrato));
    umbral('contrato derrota postMessage', contrato.includes('puente_grande_gameover'), contrato.join(','));
    /* Reabrir y cerrar con victoria: el otro sentido del contrato. */
    await ev(`CAMION.IntegratedSurvive.open();
      document.getElementById('surviveFrame').src = 'puente_grande_sobrevive.html?qa=1&integrado=1'; true`);
    await sleep(3000);
    const contratoV = await ev(`new Promise((res) => {
      const vistos = [];
      const onMsg = (e) => { if (e.data && /^puente_grande_/.test(e.data.type || '')) vistos.push(e.data.type); };
      window.addEventListener('message', onMsg);
      const qa = document.getElementById('surviveFrame').contentWindow.PUENTE_QA;
      qa.start('normal'); qa.finish(true);
      setTimeout(() => { window.removeEventListener('message', onMsg); res(vistos); }, 600);
    })`);
    console.log('CONTRATO VICTORIA', JSON.stringify(contratoV));
    umbral('contrato victoria postMessage', contratoV.includes('puente_grande_victory'), contratoV.join(','));
  }

  const real = errors.filter((e) => !/vibrate/i.test(e));
  console.log('ERRORES_JS', real.length, JSON.stringify(real.slice(0, 8)));
  console.log('FALLOS_UMBRAL', fallos.length, JSON.stringify(fallos));
  chrome.kill(); process.exit(real.length || fallos.length ? 2 : 0);
})().catch((e) => { console.error('QA FALLO', e.message); chrome.kill(); process.exit(1); });
