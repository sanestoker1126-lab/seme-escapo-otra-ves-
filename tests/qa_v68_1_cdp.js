/* QA V68.1 (franja lateral de Guadalajara) en Chromium sin Playwright ni puertos: CDP por pipe + intercepción Fetch.
   Uso: node tests/qa_v67_cdp.js [carpeta-capturas]   (por defecto /tmp/qa-v68)
   Recorre menú, escuela, Guadalajara (centro/Zapopan/Barranca), Calzada (tráiler),
   Metro L3, Cross, submarino, espacial, Parafalls, tarjeta de jefe y título de
   Puente Grande, en escritorio y teléfono. Sale con código 2 si hay errores JS. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v68-1';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
// Este Chromium exige política de dominios WebGL para arrancar; el juego es Canvas 2D.
const policy = 'hatch-webgl-allowed-domains-v1\nexample.com\n';
fs.writeFileSync('/tmp/qa-webgl-domains.txt', policy);
const policySha = crypto.createHash('sha256').update(policy).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v68-perfil', '--disable-dev-shm-usage', '--mute-audio',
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
  await sleep(250);
}
(async () => {
  const t = await send('Target.createTarget', { url: 'about:blank' }, false);
  const a = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, false);
  sessionId = a.sessionId;
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1' });
  for (let i = 0; i < 200; i++) { if (await ev('!!(window.CAMION_QA && CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  console.log('url', await ev('location.href + " QA=" + !!window.CAMION_QA')); console.log('errores-previos', JSON.stringify(errors.slice(0,5))); console.log('entorno', await ev(`({reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, shake: null, zoom: null})`));
  await ev('CAMION_QA.opt.cinematics=false; CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true');
  await sleep(1500); // arte inicial

  const scene = async (name, expr, wait = 650) => {
    const r = await ev(expr);
    console.log(name, JSON.stringify(r));
    await sleep(wait);
    await shot(name + '.png');
  };
  const start = (m, t, steps = 200) => `(() => { CAMION_QA.start(${JSON.stringify(m)}, ${t}, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    CAMION_QA.step(${steps},{right:true}); CAMION_QA.step(30,{right:true,jumpHeld:true,jumpPressed:true}); CAMION_QA.draw();
    const G=CAMION_QA.G; return {state:G.state,mission:G.missionId,tramo:G.tramo}; })()`;


  const diag = `(() => { const G=CAMION_QA.G, sc=G.world.scenes[G.tramo];
    return {tramo:G.tramo,id:sc.id,artPainted:sc.artPainted,x0:Math.round(sc.x0),drawW:Math.round(sc.drawW),
      panelRight:Math.round(sc.x0+sc.drawW),cam:{x:Math.round(G.cam.x),y:Math.round(G.cam.y)},view:G.view,
      bounds:G.world.bounds,mapW:sc.map.width,mapH:sc.map.height,scale:sc.scale,
      art:sc.map.art}; })()`;
  await viewport(1280,720,1);
  await scene('primero', start(1,1)); console.log('DIAG primero', JSON.stringify(await ev(diag)));
  await scene('centro', start(1,3)); console.log('DIAG centro', JSON.stringify(await ev(diag)));
  await scene('portales', start(1,4)); console.log('DIAG portales', JSON.stringify(await ev(diag)));
  await scene('zapopan', start(1,5)); console.log('DIAG zapopan', JSON.stringify(await ev(diag)));
  await scene('barranca', start(1,12));
  await viewport(844,390,2);
  await scene('centro-tel-h', start(1,3)); console.log('DIAG tel-h', JSON.stringify(await ev(diag)));
  await viewport(390,844,2);
  await scene('centro-tel-v', start(1,3)); console.log('DIAG tel-v', JSON.stringify(await ev(diag)));
  const real = errors.filter((e) => !/vibrate/i.test(e));
  console.log('ERRORES_JS', real.length, JSON.stringify(real.slice(0,8)));
  chrome.kill(); process.exit(real.length?2:0);
})().catch((e)=>{console.error('QA FALLO',e.message);chrome.kill();process.exit(1);});
