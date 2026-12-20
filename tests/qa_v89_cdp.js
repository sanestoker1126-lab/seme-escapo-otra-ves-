/* QA V89 Espacio superficie viva y legible: entrada/mitad escritorio (misma parada
   que la auditoria V89: start(3,0)+40 pasos derecha; mitad en checkpoint medio),
   telefono vertical/horizontal y giro en la superficie. Nada tapa HUD/controles.
   Uso: node tests/qa_v89_cdp.js [capturas] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v89';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = crypto.createHash('sha256').update(fs.readFileSync(policyPath)).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v89-perfil', '--disable-dev-shm-usage', '--mute-audio', '--use-angle=swiftshader',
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
  return { vw: innerWidth, vh: innerHeight, canvasPx: (() => { const c = document.getElementById('game'); return [c.width, c.height]; })(),
    banner: R(document.getElementById('banner')), toast: R(document.getElementById('toast')),
    hudL: R(document.querySelector('#hud>.pill')), hudR: R(document.querySelector('#rightHud .pill')),
    touch: [...document.querySelectorAll('#touch button, #stickBase')].map((el) => ({ id: el.id || el.className, ...R(el) })).filter((r) => r.vis),
    state: G.state, mission: G.missionId, tramo: G.tramo,
    P: G.P ? { x: Math.round(G.P.x), y: Math.round(G.P.y) } : null, t: G.run ? +G.run.t.toFixed(2) : null,
    version: CAMION.CONFIG.version }; })()`;
const overlap = (a, b) => a && b && a.vis && b.vis && a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom;
function checkNoTapar(tag, m) {
  const asp = m.canvasPx[0] / m.canvasPx[1], vasp = m.vw / m.vh;
  umbral(tag + ': canvas con la orientacion actual', Math.abs(asp - vasp) / vasp < 0.03, m.canvasPx.join('x') + ' vs ' + m.vw + 'x' + m.vh);
  for (const [a, b] of [['banner', 'toast'], ['banner', 'hudL'], ['banner', 'hudR'], ['toast', 'hudL'], ['toast', 'hudR']])
    umbral(tag + ': ' + a + ' no tapa ' + b, !overlap(m[a], m[b]), JSON.stringify({ [a]: m[a], [b]: m[b] }));
  for (const t of m.touch) {
    umbral(tag + ': control ' + t.id + ' en pantalla', t.x >= -1 && t.y >= -1 && t.right <= m.vw + 1 && t.bottom <= m.vh + 1, JSON.stringify(t));
    umbral(tag + ': banner/toast no tapan ' + t.id, !overlap(m.banner, t) && !overlap(m.toast, t), JSON.stringify(t));
  }
}

(async () => {
  const t = await send('Target.createTarget', { url: 'about:blank' }, false);
  const a = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, false); sessionId = a.sessionId;
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1' });
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA&&CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  await sleep(1200);
  umbral('version 89.0.0', (await ev('CAMION.CONFIG.version')) === '89.0.0', await ev('CAMION.CONFIG.version'));
  await ev(`localStorage.setItem('camion-zona-cero-anunciado','1');localStorage.setItem('camion-cinematic-cross-seen','1');localStorage.setItem('camion-cinematic-cross-flashback-viridiana-seen','1'); CAMION_QA.opt.cinematics=false; CAMION_QA.opt.freeSelect=true; CAMION_QA.G.save.cleared={calzada:1}; true`);
  const MID = `(() => { const G=CAMION_QA.G,W=G.world; if(!W) return 'sin world';
    const sc=W.scenes[G.tramo]||W.scenes[0]; const cps=W.checkpoints.filter(c=>c.scene===sc.index);
    const mid=cps.length>1?cps[Math.floor(cps.length/2)]:null; let x,y;
    if(mid){x=mid.x;y=mid.y;}else{const s=sc.surfaces[Math.floor(sc.surfaces.length/2)]||sc.surfaces[0]; x=s.midX??(s.x1+s.x2)/2; y=s.y;}
    G.P.x=x;G.P.y=y-G.P.h;G.P.vx=0;G.P.vy=0; if(G.run)G.run.t=Math.max(G.run.t||0,4);
    CAMION_QA.step(15,{}); CAMION_QA.ui.clearOverlays(); CAMION_QA.draw(); return sc.id; })()`;
  const SURF = `(() => { const G=CAMION_QA.G, DL=CAMION.DepthLayers;
    return { mission: G.missionId, P: { x: Math.round(G.P.x), y: Math.round(G.P.y) },
      skyLift: DL.MOON_SKY_LIFT, surfaceY: DL.MOON_SURFACE_Y,
      beacons: G.world.platforms.filter(p=>p.region==='main'&&p.hidden&&p.kind==='floor'&&p.y<=DL.MOON_SURFACE_Y).length,
      caveBeacons: G.world.platforms.filter(p=>p.region==='main'&&p.hidden&&p.kind==='floor'&&p.y>DL.MOON_SURFACE_Y&&p.y<2600).length,
      gravity: G.world.scenes[G.tramo].gravity ?? null }; })()`;
  // Escritorio entrada: misma parada que la auditoria (antes lum 45,2 / oscuro 64 %)
  await ev(`CAMION_QA.start(3, 0, true); CAMION_QA.step(40,{right:true}); CAMION_QA.draw(); true`); await sleep(500);
  let r = await ev(SURF);
  umbral('entrada en Espacio superficie', r.mission === 'espacial' && r.P.y < r.surfaceY, JSON.stringify(r));
  umbral('balizas solo superficie (hay en superficie, zona cielo acotada)', r.beacons >= 8 && r.skyLift[1] <= 760, JSON.stringify(r));
  await shot('espacio_entrada_despues.png');
  checkNoTapar('escritorio entrada', await ev(MEASURE));
  // Mitad (cueva): no debe lavarse; solo captura + estado
  console.log('mitad', await ev(MID)); await sleep(500);
  r = await ev(SURF);
  umbral('mitad bajo la zona de cielo (sin luz nueva)', r.P.y > r.skyLift[1], JSON.stringify(r));
  await shot('espacio_mitad_despues.png');
  checkNoTapar('escritorio mitad', await ev(MEASURE));
  // Telefono vertical entrada
  await viewport(390, 844, 3);
  await ev(`CAMION_QA.start(3, 0, true); CAMION_QA.step(40,{right:true}); CAMION_QA.draw(); true`); await sleep(500);
  await shot('espacio_entrada_telefono_vertical.png');
  checkNoTapar('telefono vertical', await ev(MEASURE));
  // Giro a horizontal en plena superficie, sin reinicio
  const before = await ev(SURF);
  await viewport(844, 390, 3); await sleep(500);
  await ev(`CAMION_QA.step(10,{right:true}); CAMION_QA.draw(); true`); await sleep(300);
  r = await ev(SURF);
  umbral('giro sin reinicio en superficie', r.mission === 'espacial' && Math.abs(r.P.x - before.P.x) < 400, JSON.stringify({ before: before.P, after: r.P }));
  await shot('espacio_entrada_telefono_horizontal.png');
  checkNoTapar('telefono horizontal', await ev(MEASURE));
  umbral('0 errores JS', errors.length === 0, errors.slice(0, 5).join(' | ') || 'sin errores');
  console.log('comprobaciones: ' + checks);
  console.log(fallos.length ? ('FALLOS ' + fallos.length + ':\n' + fallos.join('\n')) : 'QA V89 OK');
  chrome.kill(); process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error('QA V89 error', e); chrome.kill(); process.exit(2); });
