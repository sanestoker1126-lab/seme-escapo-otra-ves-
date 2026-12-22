/* QA V88 Cross reaparicion automatica en pista al caer a la zanja: escritorio y
   telefono vertical/horizontal (con giro en plena secuencia), capturas caida/
   reaparicion/rodando y motor que se ahoga y rearranca (audio no audible: grafo).
   Uso: node tests/qa_v88_cdp.js [capturas] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v88';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = crypto.createHash('sha256').update(fs.readFileSync(policyPath)).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v88-perfil', '--disable-dev-shm-usage', '--mute-audio', '--use-angle=swiftshader',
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
  umbral('version 88.0.0', (await ev('CAMION.CONFIG.version')) === '88.0.0', await ev('CAMION.CONFIG.version'));
  await ev(`localStorage.setItem('camion-cinematic-cross-seen','1'); localStorage.setItem('camion-cinematic-cross-flashback-seen','1');
    localStorage.setItem('camion-zona-cero-anunciado','1'); CAMION_QA.opt.freeSelect=true; true`);
  const start = async (track) => { await ev(`CAMION_QA.start('motocross', ${track || 0}); true`); await sleep(700); };
  const FALL = `(() => { const S=CAMION_QA.cross, g=S.track.gaps[0], P=S.P;
    P.x=g.x1-34; P.y=S.track.groundY(P.x); P.vx=130; P.vy=0; P.grounded=true; P.angle=S.track.slopeAngle(P.x); P.crashT=0;
    let n=0; while (n<240 && !S.ditch) { CAMION_QA.crossStep(1, {}); n++; }
    CAMION_QA.ui.clearOverlays(); CAMION_QA.crossDraw();
    return { ditch: !!S.ditch, respawnX: g.respawnX, runup: g.runup, mud: S.fx.filter(f=>f.kind==='mud').length }; })()`;
  const TO_RESPAWN = `(() => { const S=CAMION_QA.cross; let n=0;
    while (n<240 && S.ditch) { CAMION_QA.crossStep(1, {}); n++; }
    CAMION_QA.crossDraw();
    return { steps: n, x: Math.round(S.P.x), grounded: S.P.grounded, vx: Math.round(S.P.vx),
      callout: S.callouts.map(c=>c.text), crashes: S.stats.crashes, lives: S.P.lives }; })()`;
  // Escritorio: caida -> polvo -> reaparicion -> rodando y limpia la zanja con solo gas
  await start(0);
  umbral('Cross entra sin cinematica (ya vistas)', !(await ev('CAMION.MotocrossRender.cinematicActive()')), 'gameplay');
  let r = await ev(FALL);
  umbral('caida a la zanja entra a la secuencia con lodo', r.ditch && r.mud >= 8, JSON.stringify(r));
  await sleep(100); await shot('01_caida_zanja_escritorio.png');
  await ev(`CAMION_QA.crossStep(24, {}); CAMION_QA.crossDraw(); true`);
  await shot('02_polvo_zanja_escritorio.png');
  r = await ev(TO_RESPAWN);
  umbral('reaparece sola en el punto seguro rodando', r.crashes === 1 && r.x === 3960 && r.grounded && r.vx === 300, JSON.stringify(r));
  umbral('aviso de vuelta a la pista', r.callout.includes('¡DE VUELTA A LA PISTA!'), JSON.stringify(r.callout));
  await ev(`CAMION_QA.crossStep(8, { gasHeld: true }); CAMION_QA.crossDraw(); true`);
  await shot('03_reaparicion_pista_escritorio.png');
  await ev(`CAMION_QA.crossStep(70, { gasHeld: true }); CAMION_QA.crossDraw(); true`); await sleep(200);
  await shot('04_rodando_otra_vez_escritorio.png');
  r = await ev(`(() => { const S=CAMION_QA.cross, g=S.track.gaps[0]; let n=0;
    while (n<600 && !(S.P.x>g.x2+60 && S.P.grounded)) { CAMION_QA.crossStep(1, { gasHeld: true }); n++; }
    return { x: Math.round(S.P.x), crashes: S.stats.crashes }; })()`);
  umbral('solo gas limpia la zanja tras reaparecer (sin bucle)', r.crashes === 1 && r.x > 4980, JSON.stringify(r));
  checkNoTapar('escritorio', await ev(MEASURE));
  // Motor: ahogado en la zanja, rearranca al reaparecer (grafo, no audible)
  let eng = await ev(`(() => { let r; for (let i=0;i<40;i++) r = CAMION_QA.audio.crossEngine({on:true,gas:1,speed:0.5,grounded:true}); return r; })()`);
  eng = await ev(`(() => { let r; for (let i=0;i<90;i++) r = CAMION_QA.audio.crossEngine({on:true,gas:0,speed:0,grounded:true,choke:true}); return r; })()`);
  umbral('motor ahogado y apagado en la zanja', !eng.running, JSON.stringify(eng));
  eng = await ev(`(() => { let r; for (let i=0;i<40;i++) r = CAMION_QA.audio.crossEngine({on:true,gas:1,speed:0.47,grounded:true,choke:false}); return r; })()`);
  umbral('motor rearranca al reaparecer', eng.running && eng.rpm > 2500, JSON.stringify(eng));
  // Telefono vertical: caida y reaparicion con aviso sin tapar
  await viewport(390, 844, 3); await start(1);
  r = await ev(FALL); await sleep(200); await shot('05_caida_zanja_telefono_vertical.png');
  r = await ev(TO_RESPAWN);
  umbral('vertical: reaparece en pista', r.grounded && r.crashes === 1, JSON.stringify(r));
  const lay = await ev(`(() => { const S=CAMION_QA.cross, L=CAMION.MotocrossRender.layout(S, 390, 844);
    const c=L.callouts.find(x=>x.text==='¡DE VUELTA A LA PISTA!');
    return { callout: c ? { bottom: Math.round(c.bottom), y: Math.round(c.y) } : null,
      controlsTop: Math.round(L.controlsTop), bikeY: Math.round(L.bike.y), bikeX: Math.round(L.bike.x) }; })()`);
  umbral('vertical: aviso sobre controles y moto encuadrada',
    !!lay.callout && lay.callout.bottom < lay.controlsTop && lay.bikeX/390 > 0.24 && lay.bikeX/390 < 0.45, JSON.stringify(lay));
  await sleep(200); await shot('06_reaparicion_telefono_vertical.png');
  checkNoTapar('telefono vertical', await ev(MEASURE));
  // Giro en plena secuencia: cae en vertical, gira a horizontal, reaparece encuadrada
  await start(2);
  r = await ev(FALL);
  await ev(`CAMION_QA.crossStep(18, {}); true`);
  await viewport(844, 390, 3); await sleep(500);
  r = await ev(TO_RESPAWN);
  umbral('giro durante la secuencia: reaparece en horizontal', r.grounded && r.crashes === 1, JSON.stringify(r));
  await sleep(200); await shot('07_reaparicion_telefono_horizontal.png');
  checkNoTapar('telefono horizontal', await ev(MEASURE));
  await ev(`CAMION_QA.crossStep(80, { gasHeld: true }); CAMION_QA.crossDraw(); true`); await sleep(200);
  await shot('08_rodando_telefono_horizontal.png');
  umbral('0 errores JS', errors.length === 0, errors.slice(0, 5).join(' | ') || 'sin errores');
  console.log('comprobaciones: ' + checks);
  console.log(fallos.length ? ('FALLOS ' + fallos.length + ':\n' + fallos.join('\n')) : 'QA V88 OK');
  chrome.kill(); process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error('QA V88 error', e); chrome.kill(); process.exit(2); });
