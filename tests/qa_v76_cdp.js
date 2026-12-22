/* QA V76 cuartos escondidos con identidad por mundo, en Chromium sin Playwright ni puertos: CDP por pipe.
   Uso: node tests/qa_v76_cdp.js [carpeta-capturas]   (por defecto /tmp/qa-v76)
   Entra y sale por la mecánica real de puerta (teletransporte solo-QA hasta la puerta + BAJAR)
   en los 23 cuartos escondidos + 3 zonas secretas, captura dentro (y entradas representativas),
   mide luminancia/% oscuro del lienzo y ms/cuadro en un cuarto rehecho (mercado) y la gruta
   (mismo método antes/después), juega a mano un cuarto GDL, la gruta y el santuario, y repite
   muestra en teléfono horizontal/vertical. Sale con código 2 si hay errores JS o fallan umbrales. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v76';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policy = 'hatch-webgl-allowed-domains-v1\nexample.com\n';
fs.writeFileSync('/tmp/qa-webgl-domains.txt', policy);
const policySha = crypto.createHash('sha256').update(policy).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v76-perfil', '--disable-dev-shm-usage', '--mute-audio',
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
const METRICS = `(() => {
  const cv = document.getElementById('game');
  const cx = cv.getContext('2d');
  const img = cx.getImageData(0, 0, cv.width, cv.height).data;
  let lum = 0, dark = 0, black = 0, n = 0;
  for (let y = 0; y < cv.height; y += 2) for (let x = 0; x < cv.width; x += 2) {
    const i = (y * cv.width + x) * 4, r = img[i], g = img[i + 1], b = img[i + 2];
    const l = r * .2126 + g * .7152 + b * .0722;
    lum += l; n++; if (l < 40) dark++; if (r < 8 && g < 8 && b < 8) black++;
  }
  return { lum: Math.round(lum / n * 10) / 10, oscuroPct: Math.round(dark / n * 1000) / 10,
    negroPct: Math.round(black / n * 1000) / 10, lienzo: cv.width + 'x' + cv.height };
})()`;
const fallos = [];
function umbral(nombre, ok, detalle) {
  console.log((ok ? '✓ ' : '✗ ') + nombre + ' · ' + detalle);
  if (!ok) fallos.push(nombre + ': ' + detalle);
}
/* Cuartos: misión, tramo, secreto|null, nombre de captura, entrada representativa. */
const CUARTOS = [
  [0, 0, null, 'escuela-archivo', 1], [0, 1, null, 'escuela-laboratorio', 0], [0, 2, null, 'escuela-almacen', 0],
  [0, 0, 'aula_escolar', 'secreta-aula', 1],
  [1, 0, null, 'gdl-guadalajara', 1], [1, 1, null, 'gdl-noche', 0], [1, 2, null, 'gdl-azoteas', 1],
  [1, 3, null, 'gdl-centro', 0], [1, 4, null, 'gdl-portales', 0], [1, 5, null, 'gdl-zapopan', 0],
  [1, 6, null, 'gdl-arcadas', 0], [1, 7, null, 'gdl-metro', 1], [1, 8, null, 'gdl-mercado', 1],
  [1, 9, null, 'gdl-parque', 0], [1, 10, null, 'gdl-tlaquepaque', 1], [1, 11, null, 'gdl-anden', 0],
  [1, 12, null, 'gdl-barranca', 1], [1, 13, null, 'gdl-plaza', 0],
  [2, 0, null, 'submarino-isla', 1], [2, 1, null, 'submarino-bosque', 0],
  [2, 0, 'santuario', 'secreta-santuario', 1],
  [3, 0, null, 'espacial-camara', 1], [3, 0, 'estacion', 'secreta-estacion', 1],
  [4, 0, null, 'parafalls1-gruta', 1], [4, 1, null, 'parafalls2-gruta', 0], [4, 2, null, 'parafalls3-gruta', 0]
];
(async () => {
  const t = await send('Target.createTarget', { url: 'about:blank' }, false);
  const a = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, false);
  sessionId = a.sessionId;
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1' });
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA && CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  await ev('CAMION_QA.opt.cinematics=false; CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true');
  await sleep(1500);

  const start = async (mission, tramo) => {
    await ev(`CAMION_QA.start(${JSON.stringify(mission)},${tramo},true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
    await sleep(350);
  };
  /* Teletransporte solo-QA hasta la puerta y BAJAR real; devuelve estado tras la transición. */
  const puerta = (secret, tramo, cual) => `(() => {
    const G = CAMION_QA.G, P = G.P;
    const room = G.world.rooms.find(r => r.scene === ${tramo} && (${secret ? `r.secret === '${secret}'` : '!r.secret'}));
    if (!room) return { error: 'sin cuarto' };
    const d = room.${cual};
    P.x = d.x; P.y = d.y - P.h / 2; P.vx = 0; P.vy = 0; P.invuln = 9;
    if (d.plat) P.ground = d.plat;
    CAMION_QA.step(8, {}); CAMION_QA.draw();
    return { room: room.id, label: room.label || null, identity: room.identity || null,
      sceneId: G.world.scenes[room.scene].id, door: d.kind, doorStyle: d.doorStyle || null,
      region: G.region, state: G.state, hud: document.getElementById('hudTramo').textContent };
  })()`;
  const cruzar = `(() => {
    CAMION_QA.step(1, { downPressed: true });
    CAMION_QA.step(70, {}); CAMION_QA.draw();
    const G = CAMION_QA.G;
    return { region: G.region, room: G.room ? G.room.id : null, state: G.state,
      hud: document.getElementById('hudTramo').textContent,
      objetivo: document.getElementById('objective').textContent,
      toast: document.getElementById('toast').textContent,
      x: Math.round(G.P.x), y: Math.round(G.P.y) };
  })()`;

  const resultados = [];
  const PERF_ONLY = process.env.QA_PERF_ONLY === '1';
  for (const [mission, tramo, secret, name, entrada] of (PERF_ONLY ? [] : CUARTOS)) {
    await start(mission, tramo);
    const info = await ev(puerta(secret, tramo, 'entry'));
    if (entrada) { await sleep(250); await shot('v76-' + name + '-entrada.png'); }
    const dentro = await ev(cruzar);
    await sleep(350);
    const metrics = await ev(METRICS);
    await shot('v76-' + name + '.png');
    let centro = null;
    if (secret) {
      centro = await ev(`(() => { const G = CAMION_QA.G, P = G.P, r = G.room;
        P.x = (r.x1 + r.x2) / 2; P.y = r.y2 - P.h / 2 - 4; P.vx = 0; P.vy = 0; P.invuln = 9;
        CAMION_QA.step(30, {}); CAMION_QA.draw();
        return { region: G.region, state: G.state }; })()`);
      await sleep(300);
      centro.metrics = await ev(METRICS);
      await shot('v76-' + name + '-centro.png');
    }
    await ev(puerta(secret, tramo, 'exit'));
    const fuera = await ev(cruzar);
    console.log(name, JSON.stringify({ info, dentro, metrics, centro, fuera }));
    resultados.push({ name, mission, tramo, secret, info, dentro, metrics, centro, fuera });
    umbral(name + ' entra/sale jugando', dentro.region !== 'main' && dentro.state === 'playing' &&
      fuera.region === 'main' && fuera.state === 'playing',
      'dentro ' + dentro.region + '/' + dentro.state + ' fuera ' + fuera.region + '/' + fuera.state);
    umbral(name + ' HUD con nombre propio', !!info.label && dentro.hud === info.label && dentro.hud !== 'ALCANTARILLA',
      'hud=' + dentro.hud + ' label=' + info.label);
    umbral(name + ' aviso con nombre propio', !!info.label && dentro.toast.includes(info.label),
      'toast=' + dentro.toast);
    const lumMin = secret === 'aula_escolar' ? 85 : secret ? 52 : name.startsWith('escuela') ? 68 : name.startsWith('parafalls') ? 62 : 58;
    umbral(name + ' luminancia ≥' + lumMin, metrics.lum >= lumMin, 'lum=' + metrics.lum + ' oscuro=' + metrics.oscuroPct + '%');
  }
  fs.writeFileSync(path.join(OUT, 'resultados_v76.json'), JSON.stringify(resultados, null, 1));

  /* Rendimiento mismo método antes/después: 5×180 cuadros step+draw dentro del cuarto,
     mínimo y mediana (la máquina de QA varía; el mínimo es el indicador estable). */
  for (const [mission, tramo, name] of [[1, 8, 'mercado'], [4, 0, 'gruta']]) {
    await start(mission, tramo);
    await ev(puerta(null, tramo, 'entry'));
    await ev(cruzar);
    const perf = await ev(`(() => {
      for (let k = 0; k < 60; k++) { CAMION_QA.step(1, {}); CAMION_QA.draw(); }
      const runs = [];
      for (let r = 0; r < 5; r++) {
        const t0 = performance.now();
        for (let k = 0; k < 180; k++) { CAMION_QA.step(1, {}); CAMION_QA.draw(); }
        runs.push((performance.now() - t0) / 180);
      }
      runs.sort((a, b) => a - b);
      const r2 = (v) => Math.round(v * 100) / 100;
      return { minMs: r2(runs[0]), msPorCuadro: r2(runs[2]), runs: runs.map(r2) };
    })()`);
    console.log('PERF', name, JSON.stringify(perf));
  }

  if (!PERF_ONLY) {
  /* Jugar a mano: correr/saltar dentro del cuarto del mercado, la gruta y nadar el santuario. */
  for (const [mission, tramo, secret, name] of [[1, 8, null, 'mercado'], [4, 0, null, 'gruta'], [2, 0, 'santuario', 'santuario']]) {
    await start(mission, tramo);
    await ev(puerta(secret, tramo, 'entry'));
    await ev(cruzar);
    const jugado = await ev(`(() => { const G = CAMION_QA.G; G.P.invuln = 99;
      const x0 = G.P.x;
      for (let k = 0; k < 420; k++) CAMION_QA.step(1, { right: k % 200 < 150, left: k % 200 >= 150,
        jumpPressed: k % 80 === 0, jumpHeld: k % 80 < 16, downPressed: k === 210 });
      CAMION_QA.draw();
      return { state: G.state, region: G.region, dx: Math.round(G.P.x - x0), x: Math.round(G.P.x), y: Math.round(G.P.y) }; })()`);
    console.log('JUEGA', name, JSON.stringify(jugado));
    umbral('juega ' + name, jugado.state === 'playing', JSON.stringify(jugado));
    await sleep(250); await shot('v76-juega-' + name + '.png');
  }

  /* Teléfono horizontal y vertical: salida legible tras los botones. */
  for (const [w, h, tag] of [[844, 390, 'tel-h'], [390, 844, 'tel-v']]) {
    await viewport(w, h, 2);
    for (const [mission, tramo, secret, name] of [[1, 8, null, 'gdl-mercado'], [4, 0, null, 'parafalls1-gruta'],
      [0, 0, null, 'escuela-archivo'], [2, 0, 'santuario', 'secreta-santuario'], [3, 0, 'estacion', 'secreta-estacion']]) {
      if (tag === 'tel-v' && !['gdl-mercado', 'parafalls1-gruta'].includes(name)) continue;
      await start(mission, tramo);
      await ev(puerta(secret, tramo, 'entry'));
      const dentro = await ev(cruzar);
      /* Junto a la salida: es donde los botones táctiles tapaban el letrero. */
      await ev(`(() => { const G = CAMION_QA.G, P = G.P, d = G.room.exit;
        P.x = d.x - 90; P.y = d.y - P.h / 2; P.vx = 0; P.vy = 0; P.invuln = 9;
        CAMION_QA.step(20, {}); CAMION_QA.draw(); return true; })()`);
      await sleep(300);
      console.log(tag, name, JSON.stringify(dentro), JSON.stringify(await ev(METRICS)));
      await shot('v76-' + tag + '-' + name + '-salida.png');
    }
  }
  }
  await viewport(1280, 720, 1);
  const real = errors.filter(e => !/vibrate/i.test(e));
  console.log('ERRORES_JS', real.length, JSON.stringify(real.slice(0, 8)));
  console.log('FALLOS', fallos.length, JSON.stringify(fallos.slice(0, 20)));
  chrome.kill(); process.exit(real.length || fallos.length ? 2 : 0);
})().catch(e => { console.error('QA FALLO', e.message); chrome.kill(); process.exit(1); });
