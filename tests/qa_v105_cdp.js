/* QA V105 sin notificaciones que tapen el juego. Uso: node tests/qa_v99_cdp.js [capturas] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v105';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = crypto.createHash('sha256').update(fs.readFileSync(policyPath)).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v105-perfil', '--disable-dev-shm-usage', '--mute-audio', '--use-angle=swiftshader',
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
async function shot(name) { const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64')); console.log('captura', name); }
async function viewport(w, h, dsf) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dsf, mobile: dsf > 1, screenWidth: w, screenHeight: h });
  await send('Emulation.setTouchEmulationEnabled', { enabled: dsf > 1, maxTouchPoints: 5 }).catch(() => {}); await sleep(300); }
const fallos = []; let checks = 0;
function umbral(n, ok, d) { checks++; console.log((ok ? '✓ ' : '✗ ') + n + ' · ' + d); if (!ok) fallos.push(n + ': ' + d); }
const MEASURE = `(() => { const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      right: Math.round(r.right), bottom: Math.round(r.bottom),
      vis: !el.hidden && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 && r.width > 0 }; };
  const G = CAMION_QA.G;
  return { vw: innerWidth, vh: innerHeight,
    banner: R(document.getElementById('banner')), toast: R(document.getElementById('toast')),
    card: R(document.getElementById('card')), bubble: R(document.getElementById('bubble')),
    bossCard: R(document.getElementById('bossCard')), bossDown: R(document.getElementById('bossDown')),
    hudL: R(document.querySelector('#hud>.pill')), hudR: R(document.querySelector('#rightHud .pill')),
    touch: [...document.querySelectorAll('#touch button, #stickBase')].map((el) => ({ id: el.id || el.className, ...R(el) })).filter((r) => r.vis),
    state: G.state, version: CAMION.CONFIG.version }; })()`;
const overlap = (a, b) => a && b && a.vis && b.vis && a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom;
function checkSinTapar(tag, m) {
  for (const id of ['banner', 'card', 'bubble', 'bossCard', 'bossDown'])
    umbral(tag + ': ' + id + ' no se muestra sobre el juego', !m[id] || !m[id].vis, JSON.stringify(m[id]));
  umbral(tag + ': aviso slim en franja superior segura', !m.toast.vis || (m.toast.bottom <= m.vh * 0.40 && m.toast.h <= 64),
    JSON.stringify(m.toast) + ' vh=' + m.vh);
  umbral(tag + ': aviso no tapa HUD', !overlap(m.toast, m.hudL) && !overlap(m.toast, m.hudR), JSON.stringify(m.toast));
  for (const t of m.touch)
    umbral(tag + ': aviso no tapa control ' + t.id, !overlap(m.toast, t), JSON.stringify(t));
}
const FIRE = `(() => { const ui = CAMION_QA.ui;
  ui.chapter(2, { title: 'TRAMO DE PRUEBA', line: 'Linea del banner que tapaba', driver: 'Driver' }, 9, true);
  ui.itemCard({ name: 'OBJETO PRUEBA', text: 'Texto de tarjeta' }, true, 1, 6);
  ui.achievement({ icon: 'TROFEO', name: 'LOGRO PRUEBA', text: 'Texto logro' });
  ui.sign('LETRERO: indicacion que tapaba el centro');
  ui.toast('AVISO DE PRUEBA', 3, 3);
  const foe = CAMION_QA.G.world.foes.find(f => f.isBoss) || CAMION_QA.G.world.foes[0];
  if (foe) { foe.bossName = foe.bossName || 'JEFE PRUEBA'; ui.bossCard(CAMION_QA.G, foe); ui.bossDown(CAMION_QA.G, foe, 'sub'); }
  return true; })()`;

(async () => {
  const t = await send('Target.createTarget', { url: 'about:blank' }, false);
  const a = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, false); sessionId = a.sessionId;
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1' });
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA&&CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  await sleep(1500);
  umbral('version 105.0.0', (await ev('CAMION.CONFIG.version')) === '105.0.0', await ev('CAMION.CONFIG.version'));
  await ev(`localStorage.setItem('camion-zona-cero-anunciado','1');localStorage.setItem('camion-cinematic-cross-seen','1');localStorage.setItem('camion-cinematic-cross-flashback-viridiana-seen','1'); CAMION_QA.opt.cinematics=false; CAMION_QA.opt.freeSelect=true; CAMION_QA.G.save.cleared={calzada:1}; true`);
  await ev(`CAMION_QA.start(1, 0, true); CAMION_QA.step(30,{right:true}); CAMION_QA.draw(); true`); await sleep(400);
  await ev(FIRE); await sleep(500);
  await shot('avisos_escritorio.png');
  checkSinTapar('escritorio apilados', await ev(MEASURE));
  await viewport(390, 844, 3); await sleep(400);
  await ev(`CAMION_QA.step(20,{right:true}); CAMION_QA.draw(); true`); await sleep(300);
  await shot('avisos_telefono_vertical.png');
  checkSinTapar('telefono vertical', await ev(MEASURE));
  await viewport(844, 390, 3); await sleep(500);
  await ev(FIRE); await sleep(400);
  await shot('avisos_telefono_horizontal.png');
  checkSinTapar('telefono horizontal tras giro', await ev(MEASURE));
  umbral('sigue jugando tras giro', (await ev('CAMION_QA.G.state')) === 'playing', await ev('CAMION_QA.G.state'));
  await viewport(844, 390, 3);
  await ev(`CAMION_QA.start('motocross', 2); true`); await sleep(700);
  await ev(`CAMION_QA.crossStep(240,{gas:true}); CAMION_QA.crossDraw(); true`); await sleep(300);
  const lay = await ev(`(() => { const L = CAMION.MotocrossRender.layout(CAMION_QA.cross, innerWidth, innerHeight); return { callouts: L.callouts.length, help: !!(L.help && L.help.visible) }; })()`).catch(() => null);
  umbral('cross sin ayuda y <=1 callout', !!lay && !lay.help && lay.callouts <= 1, JSON.stringify(lay));
  await shot('cross_sin_avisos.png');
  checkSinTapar('cross horizontal', await ev(MEASURE));
  umbral('0 errores JS', errors.length === 0, errors.slice(0, 5).join(' | ') || 'sin errores');
  console.log('comprobaciones: ' + checks);
  console.log(fallos.length ? ('FALLOS ' + fallos.length + ':\n' + fallos.join('\n')) : 'QA V105 OK');
  chrome.kill(); process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error('QA V105 error', e); chrome.kill(); process.exit(2); });
