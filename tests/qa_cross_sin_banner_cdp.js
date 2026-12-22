/* QA corrección sin banner en cinemática Cross: banner de tramo y aviso
   «¡A RAMPEAR!» ocultos durante flashback V86 y llegada V85, visibles al
   entrar a gameplay y en entradas sin cinemática. Escritorio 1280x720 y
   teléfono 390x844 (recarga en ese viewport para captura real, no negra).
   Uso: node tests/qa_cross_sin_banner_cdp.js [capturas] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-cross-sin-banner';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = crypto.createHash('sha256').update(fs.readFileSync(policyPath)).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-cross-sin-banner-perfil', '--disable-dev-shm-usage', '--mute-audio', '--use-angle=swiftshader',
   '--enable-unsafe-swiftshader',
   '--hatch-webgl-allowed-domains-file=' + policyPath,
   '--hatch-webgl-allowed-domains-sha256=' + policySha],
  { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] });
chrome.stdio[3].on('error', () => {}); chrome.stdio[4].on('error', () => {});
let buf = '', nextId = 1, sessionId = null; const pending = new Map(), errors = [];
chrome.stdio[4].on('data', (d) => { buf += d.toString(); let i;
  while ((i = buf.indexOf('\0')) >= 0) { const raw = buf.slice(0, i); buf = buf.slice(i + 1); if (!raw) continue;
    let m; try { m = JSON.parse(raw); } catch { continue; }
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === 'Fetch.requestPaused') fulfill(m.params);
    else if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + (m.params.exceptionDetails.text || ''));
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
      errors.push('console: ' + m.params.args.map((a) => a.value || a.description || '').join(' ')); } });
function send(method, params = {}, session = true) { const id = nextId++; const msg = { id, method, params };
  if (session && sessionId) msg.sessionId = sessionId;
  return new Promise((res, rej) => { pending.set(id, { res, rej }); chrome.stdio[3].write(JSON.stringify(msg) + '\0'); }); }
async function fulfill(p) { try { const u = new URL(p.request.url);
    if (u.hostname !== 'game.local') { await send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }); return; }
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, ''); const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      await send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 404, body: '' }); return; }
    await send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: MIME[path.extname(file)] || 'application/octet-stream' }],
      body: fs.readFileSync(file).toString('base64') }); } catch (e) {} }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ev(expr) { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('evaluate: ' + JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; }
async function shot(name) {
  // Forzar un dibujo y esperar dos rAF: sin esto, headless a veces captura el
  // lienzo en negro (defecto de QA visto en V86, capturas duplicadas/negras).
  let data = null;
  for (let i = 0; i < 4; i++) {
    await ev(`if (window.CAMION_QA && CAMION_QA.cross) CAMION_QA.crossDraw(); true`).catch(() => {});
    await sleep(120 + i * 250);
    const r = await send('Page.captureScreenshot', { format: 'png' });
    data = Buffer.from(r.data, 'base64');
    if (data.length > 450000) break;   // lienzo en negro = PNG ligero: reintentar
    console.log('captura negra, reintento', name, data.length);
  }
  fs.writeFileSync(path.join(OUT, name), data); console.log('captura', name, data.length); }
async function viewport(w, h, dsf) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dsf, mobile: dsf > 1, screenWidth: w, screenHeight: h });
  await send('Emulation.setTouchEmulationEnabled', { enabled: dsf > 1, maxTouchPoints: 5 }).catch(() => {}); await sleep(300); }
const fallos = []; let checks = 0;
function umbral(n, ok, d) { checks++; console.log((ok ? '✓ ' : '✗ ') + n + ' · ' + d); if (!ok) fallos.push(n + ': ' + d); }
const OVERLAYS = `(() => { const vis = (id) => { const el = document.getElementById(id); if (!el) return false;
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    return !el.hidden && cs.display !== 'none' && +cs.opacity > 0.05 && r.width > 0 && r.height > 0; };
  return { banner: vis('banner'), bannerTag: document.getElementById('bannerTag').textContent,
    toast: vis('toast'), toastText: document.getElementById('toast').textContent,
    cine: CAMION.MotocrossRender.cinematicActive(), fb: CAMION.MotocrossRender.flashbackActive(),
    intro: CAMION.MotocrossRender.introActive(),
    canvas: (() => { const c = document.getElementById('game'); return [c.width, c.height]; })(),
    vw: innerWidth, vh: innerHeight }; })()`;
async function sinBanner(tag) { const m = await ev(OVERLAYS);
  umbral(tag + ': sin banner de tramo', !m.banner, JSON.stringify(m));
  umbral(tag + ': sin aviso ¡A RAMPEAR!', !(m.toast && m.toastText.includes('RAMPEAR')), m.toastText || '(sin toast)');
  return m; }
async function conBanner(tag) { let m = await ev(OVERLAYS);
  for (let i = 0; i < 10 && !m.banner; i++) { await sleep(150); m = await ev(OVERLAYS); }
  umbral(tag + ': banner visible en gameplay', m.banner && m.bannerTag.includes('TRAMO'), JSON.stringify(m));
  return m; }
const TAP = `document.getElementById('game').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); true`;
const PREP = `localStorage.removeItem('camion-cinematic-cross-seen'); localStorage.removeItem('camion-cinematic-cross-flashback-seen');
  localStorage.setItem('camion-zona-cero-anunciado','1');
  CAMION_QA.opt.cinematics=true; CAMION_QA.opt.shake='normal'; CAMION_QA.opt.freeSelect=false; true`;
async function load() {
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1' });
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA&&CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  await sleep(1200); }

(async () => {
  const t = await send('Target.createTarget', { url: 'about:blank' }, false);
  const a = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, false); sessionId = a.sessionId;
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  // ---- Escritorio 1280x720 ----
  await viewport(1280, 720, 1);
  await load();
  umbral('versión 87.0.0', (await ev('CAMION.CONFIG.version')) === '87.0.0', await ev('CAMION.CONFIG.version'));
  await ev(PREP);
  await ev(`CAMION_QA.start('motocross', 0); true`); await sleep(1200);
  let m = await sinBanner('escritorio flashback');
  umbral('escritorio: flashback activo', m.fb, 'fb=' + m.fb);
  await shot('01_flashback_sin_banner_escritorio.png');
  await ev(TAP); await sleep(350);
  m = await sinBanner('escritorio llegada (tras saltar flashback)');
  umbral('escritorio: llegada activa tras saltar flashback', m.intro && !m.fb, 'intro=' + m.intro);
  await shot('02_llegada_sin_banner_escritorio.png');
  await ev(TAP); await sleep(500);
  m = await conBanner('escritorio gameplay (tras saltar llegada)');
  umbral('escritorio: sin cinemática en gameplay', !m.cine, 'cine=' + m.cine);
  await shot('03_gameplay_banner_escritorio.png');
  for (let i = 0; i < 40; i++) { m = await ev(OVERLAYS); if (!m.banner) break; await sleep(300); }
  umbral('escritorio: banner expira solo', !m.banner, 'banner=' + m.banner);
  await ev(`CAMION_QA.crossStep(90, { gasHeld: true, right: true }); CAMION_QA.crossDraw(); true`); await sleep(300);
  await shot('04_cross_gameplay_escritorio.png');
  // Segunda entrada: ya vistas, banner inmediato como antes
  await ev(`CAMION_QA.start('motocross', 0); true`); await sleep(500);
  m = await conBanner('escritorio segunda entrada sin cinemática');
  umbral('segunda entrada: sin cinemática', !m.cine, 'cine=' + m.cine);
  // Cinemáticas desactivadas: banner inmediato como antes
  await ev(PREP); await ev(`CAMION_QA.opt.cinematics=false; CAMION_QA.start('motocross', 0); true`); await sleep(500);
  m = await conBanner('escritorio cinemáticas desactivadas');
  umbral('cinemáticas off: sin cinemática', !m.cine, 'cine=' + m.cine);
  // ---- Teléfono 390x844: recarga en ese viewport ----
  await viewport(390, 844, 2);
  await load();
  await ev(PREP);
  await ev(`CAMION_QA.start('motocross', 0); true`); await sleep(1500);
  m = await sinBanner('teléfono flashback');
  umbral('teléfono: flashback activo', m.fb, 'fb=' + m.fb);
  umbral('teléfono: viewport 390x844', m.vw === 390 && m.vh === 844, m.vw + 'x' + m.vh + ' canvas ' + m.canvas.join('x'));
  await shot('05_flashback_sin_banner_telefono.png');
  await ev(TAP); await sleep(350);
  m = await sinBanner('teléfono llegada (tras saltar flashback)');
  umbral('teléfono: llegada activa', m.intro, 'intro=' + m.intro);
  await shot('06_llegada_sin_banner_telefono.png');
  await ev(TAP); await sleep(500);
  m = await conBanner('teléfono gameplay (tras saltar llegada)');
  await shot('07_gameplay_banner_telefono.png');
  umbral('0 errores JS', errors.length === 0, errors.slice(0, 5).join(' | ') || 'sin errores');
  console.log('comprobaciones: ' + checks);
  console.log(fallos.length ? ('FALLOS ' + fallos.length + ':\n' + fallos.join('\n')) : 'QA CROSS SIN BANNER OK');
  chrome.kill(); process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error('QA error', e); chrome.kill(); process.exit(2); });
