/* QA V87 Cross efectos y sonido: escritorio y telefono vertical/horizontal,
   capturas acelerando/derrape/salto/aterrizaje/zanja/nitro y estado del motor
   (el audio no se oye: se verifica por grafo/estado). Uso: node tests/qa_v87_cdp.js [capturas] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v87';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = crypto.createHash('sha256').update(fs.readFileSync(policyPath)).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v87-perfil', '--disable-dev-shm-usage', '--mute-audio', '--use-angle=swiftshader',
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
const MID = (tramo) => `(() => { const G = CAMION_QA.G, W = G.world, sc = W.scenes[${tramo}];
  const cps = W.checkpoints.filter((c) => c.scene === sc.index); const mid = cps.length > 1 ? cps[1] : null;
  let x, y; if (mid) { x = mid.x; y = mid.y; } else { const s = sc.surfaces.find((s) => s.mid) || sc.surfaces[3]; x = s.midX ?? (s.x1 + s.x2) / 2; y = s.y; }
  G.P.x = x; G.P.y = y - G.P.h; G.P.vx = 0; G.P.vy = 0; if (G.run) G.run.t = Math.max(G.run.t || 0, 4);
  CAMION_QA.step(20, {}); CAMION_QA.ui.clearOverlays(); CAMION_QA.draw(); return sc.id; })()`;

(async () => {
  const t = await send('Target.createTarget', { url: 'about:blank' }, false);
  const a = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, false); sessionId = a.sessionId;
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1' });
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA&&CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  await sleep(1200);
  umbral('version 87.0.0', (await ev('CAMION.CONFIG.version')) === '87.0.0', await ev('CAMION.CONFIG.version'));
  await ev(`localStorage.setItem('camion-cinematic-cross-seen','1'); localStorage.setItem('camion-cinematic-cross-flashback-seen','1');
    localStorage.setItem('camion-zona-cero-anunciado','1'); CAMION_QA.opt.freeSelect=true; true`);
  const start = async () => { await ev(`CAMION_QA.start('motocross', 0); true`); await sleep(700); };
  const stage = `(() => { const S=CAMION_QA.cross; CAMION_QA.ui.clearOverlays();
    S.cam.x = Math.max(0, S.P.x - 330); S.cam.y = Math.max(0, S.P.y); CAMION_QA.crossDraw(); return true; })()`;
  await start();
  umbral('Cross entra sin cinematica (ya vistas)', !(await ev('CAMION.MotocrossRender.cinematicActive()')), 'gameplay');
  // Motor real en el grafo: ralentí por el loop, gas/aire/zanja alimentando el estado
  let eng = await ev(`(() => { let r; for (let i=0;i<40;i++) r = CAMION_QA.audio.crossEngine({on:true,gas:0,speed:0,grounded:true}); return r; })()`);   // rAF no avanza en headless: se alimenta el estado que daría el loop
  umbral('motor Cross corriendo al ralentí (grafo)', eng.running && eng.rpm > 900 && eng.rpm < 2600, JSON.stringify(eng));
  eng = await ev(`(() => { let r; for (let i=0;i<50;i++) r = CAMION_QA.audio.crossEngine({on:true,gas:1,speed:0.45,grounded:true}); return r; })()`);
  umbral('gas sube rpm y marcha', eng.rpm > 5000 && eng.gear >= 3, JSON.stringify(eng));
  const rpmSuelo = eng.rpm;
  eng = await ev(`(() => { let r; for (let i=0;i<50;i++) r = CAMION_QA.audio.crossEngine({on:true,gas:1,speed:0.45,grounded:false}); return r; })()`);
  umbral('en el aire se revoluciona libre', eng.rpm > rpmSuelo, eng.rpm + ' > ' + rpmSuelo);
  eng = await ev(`(() => { let r; for (let i=0;i<90;i++) r = CAMION_QA.audio.crossEngine({on:true,gas:0,speed:0,grounded:true,choke:true}); return r; })()`);
  umbral('zanja: motor ahogado y apagado', !eng.running, JSON.stringify(eng));
  // Capturas de efectos (escritorio)
  await start();
  await ev(`CAMION_QA.crossStep(170, { gasHeld: true }); CAMION_QA.crossDraw(); true`); await sleep(250);
  umbral('FX acelerando con tope de pool', await ev('CAMION_QA.cross.fx.length > 0 && CAMION_QA.cross.fx.length <= 180'), await ev('CAMION_QA.cross.fx.length'));
  await ev(stage); await shot('01_acelerando_escritorio.png');
  await ev(`(() => { const S=CAMION_QA.cross; S.P.vx=560; S.P.grounded=true; S.P.y=S.track.groundY(S.P.x);
    CAMION_QA.crossStep(16, { reverseHeld: true }); CAMION_QA.crossDraw(); return S.P.skidding; })()`); await sleep(200);
  await ev(stage); await shot('02_derrape_escritorio.png');
  await ev(`(() => { const S=CAMION_QA.cross; S.P.grounded=false; S.P.y=S.track.groundY(S.P.x)+230; S.P.vy=260; S.P.vx=620; S.P.airT=0.5;
    CAMION_QA.crossStep(10, { gasHeld: true }); CAMION_QA.crossDraw(); return true; })()`); await sleep(200);
  await ev(stage); await shot('03_salto_escritorio.png');
  await ev(`(() => { const S=CAMION_QA.cross; S.P.grounded=false; S.P.y=S.track.groundY(S.P.x)+26; S.P.vy=-760; S.P.vx=520; S.P.airT=0.7; S.P.angle=S.track.slopeAngle(S.P.x);
    CAMION_QA.crossStep(6, { gasHeld: true }); CAMION_QA.crossDraw(); return S.P.grounded; })()`); await sleep(200);
  await ev(stage); await shot('04_aterrizaje_escritorio.png');
  await ev(`(() => { const S=CAMION_QA.cross, g=S.track.gaps[0]; S.P.x=g.x1+70; S.P.y=-52; S.P.vx=320; S.P.vy=-520; S.P.grounded=false;
    CAMION_QA.crossStep(3, {}); CAMION_QA.crossDraw(); return S.fx.filter(f=>f.kind==='mud').length; })()`)
    .then((mud) => umbral('zanja: salpicadura de lodo visible', mud >= 10, 'mud=' + mud));
  await sleep(200); await ev(stage); await shot('05_caida_zanja_escritorio.png');
  await start();
  await ev(`(() => { const S=CAMION_QA.cross; S.P.vx=640; S.P.boostT=1.2; CAMION_QA.crossStep(26, { gasHeld: true }); CAMION_QA.crossDraw();
    return S.fx.some(f=>f.kind==='streak'); })()`).then((v) => umbral('nitro: estelas', v === true, 'streak'));
  await sleep(200); await ev(stage); await shot('06_nitro_escritorio.png');
  checkNoTapar('escritorio', await ev(MEASURE));
  // Teléfono vertical y horizontal
  await viewport(390, 844, 3); await start();
  await ev(`CAMION_QA.crossStep(150, { gasHeld: true }); CAMION_QA.crossDraw(); true`); await sleep(300);
  await ev(stage); await shot('07_acelerando_telefono_vertical.png');
  checkNoTapar('telefono vertical', await ev(MEASURE));
  await ev(`(() => { const S=CAMION_QA.cross, g=S.track.gaps[0]; S.P.x=g.x1+70; S.P.y=-52; S.P.vx=320; S.P.vy=-520; S.P.grounded=false;
    CAMION_QA.crossStep(3, {}); CAMION_QA.crossDraw(); return true; })()`); await sleep(200);
  await ev(stage); await shot('08_zanja_telefono_vertical.png');
  await viewport(844, 390, 3); await sleep(500);
  await ev(`CAMION_QA.crossDraw(); true`); await sleep(300);
  await shot('09_zanja_telefono_horizontal.png');
  checkNoTapar('telefono horizontal (giro sin reinicio)', await ev(MEASURE));
  umbral('giro no reinicia Cross', await ev('!!CAMION_QA.cross && CAMION_QA.cross.state === "playing"'), await ev('CAMION_QA.cross && CAMION_QA.cross.state'));
  // Pausa apaga el motor
  await ev(`CAMION_QA.togglePause(); true`); await sleep(300);
  umbral('pausa apaga el motor', !(await ev('CAMION_QA.audio.crossEngineState()')).running, 'paused');
  umbral('0 errores JS', errors.length === 0, errors.slice(0, 5).join(' | ') || 'sin errores');
  console.log('comprobaciones: ' + checks);
  console.log(fallos.length ? ('FALLOS ' + fallos.length + ':\n' + fallos.join('\n')) : 'QA V87 OK');
  chrome.kill(); process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error('QA V87 error', e); chrome.kill(); process.exit(2); });
