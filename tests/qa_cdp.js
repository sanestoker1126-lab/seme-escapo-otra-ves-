/* QA en Chromium sin Playwright ni puertos: CDP por pipe + intercepción Fetch.
   Uso: node tests/qa_cdp.js [carpeta-capturas]   (por defecto /tmp/qa-v66) */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v66-2';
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
   '--user-data-dir=/tmp/qa-v66-perfil', '--disable-dev-shm-usage', '--mute-audio',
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
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA && CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  console.log('entorno', await ev(`({reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, shake: localStorage.getItem('camion-opt-shake'), zoom: localStorage.getItem('camion-opt-zoom')})`));
  await ev('CAMION_QA.opt.cinematics=false; CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true');
  await sleep(1500); // arte inicial

  // --- La Calzada: conducción real con tráfico ---
  let r = await ev(`(() => { CAMION_QA.start('calzada', 0, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    for (let i=0;i<720;i++){ const inp={right:true}; if(i%150===75) inp.jumpPressed=true; if(i%150===140) inp.downPressed=true;
      if(i===400) inp.dashPressed=true; CAMION_QA.chaseStep(1, inp); }
    for(let j=0;j<8;j++) CAMION_QA.chaseDraw(12+j*0.1);
    const S=CAMION_QA.chase; return {state:S.state,x:Math.round(S.P.x),v:Math.round(S.P.v),near:S.stats.nearMiss,
      chain:S.chain,score:S.stats.score,hp:S.P.hp}; })()`);
  console.log('calzada conducción', JSON.stringify(r));
  await sleep(600); await ev('CAMION_QA.chaseDraw(13); true'); await shot('v66-2-calzada.png');
  r = await ev(`(() => { const CR=CAMION.ChaseRender, S=CAMION_QA.chase;
    const L=CR.layout(S, 0.016), motoPx=CAMION.Chase.TUNE.busLen*L.k*L.laneScale(S.P.ly);
    return {zoom:+L.zoom.toFixed(2), anchor:+L.anchorFrac.toFixed(3), k:+L.k.toFixed(3),
      motoPx:Math.round(motoPx), v:Math.round(S.P.v), vistaM:Math.round((L.W/L.k)/38)}; })()`);
  console.log('cámara crucero/conducción', JSON.stringify(r));
  // --- Nitro: la cámara se abre y el ancla se corre (lookahead) ---
  r = await ev(`(() => { CAMION_QA.start('calzada', 0, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    const S=CAMION_QA.chase; S.P.nitro=100;
    CAMION_QA.chaseStep(1,{right:true,dashPressed:true});
    for(let i=0;i<70;i++) CAMION_QA.chaseStep(1,{right:true}); // el nitro dura 1,6 s: capturar dentro
    for(let j=0;j<40;j++) CAMION_QA.chaseDraw(20+j/60);
    const L=CAMION.ChaseRender.layout(S,0.016);
    return {zoom:+L.zoom.toFixed(2), anchor:+L.anchorFrac.toFixed(3), v:Math.round(S.P.v),
      motoPx:Math.round(CAMION.Chase.TUNE.busLen*L.k*L.laneScale(S.P.ly))}; })()`);
  console.log('cámara nitro', JSON.stringify(r));
  await sleep(400); await ev('CAMION_QA.chaseDraw(21); true'); await shot('v66-2-calzada-nitro.png');

  // --- Escala: moto, sedán y tráiler alineados en carriles vecinos ---
  r = await ev(`(() => { CAMION_QA.start('calzada', 0, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    const S=CAMION_QA.chase; S.P.lane=1; S.P.ly=1; S.P.v=560;
    S.foes.length=0;
    S.foes.push({id:'esc1',kind:'sedan',civil:true,x:S.P.x+330,lane:0,ly:0,v:560,vCruise:560,hp:0,state:'drive',t:0,nearDone:true,talked:true});
    S.foes.push({id:'esc2',kind:'truck',civil:false,boss:false,x:S.P.x+330,lane:2,ly:2,v:560,hp:6,maxHp:6,state:'drive',t:0,cd:99,targetLane:2});
    S.cam.x=S.P.x-150;
    for(let j=0;j<10;j++) CAMION_QA.chaseDraw(5+j*0.1);
    const L=CAMION.ChaseRender.layout(S,0.016); return {zoom:+L.zoom.toFixed(2), motoPx:Math.round(CAMION.Chase.TUNE.busLen*L.k*L.laneScale(1)), sedanPx:Math.round(CAMION.Chase.KIND.sedan.len*L.k*L.laneScale(0)), truckPx:Math.round(CAMION.Chase.KIND.truck.len*L.k*L.laneScale(2))}; })()`);
  console.log('escala', JSON.stringify(r));
  await sleep(500); await ev('CAMION_QA.chaseDraw(6); true'); await shot('v66-2-escala.png');

  // --- Takedown con patada + banner + cadena ---
  r = await ev(`(() => { const S=CAMION_QA.chase; S.foes.length=0; S.P.lane=1; S.P.ly=1; S.P.v=800; S.P.ramCD=0;
    const f=S.spawn('patrol', S.P.x+10, 2); f.hp=1; f.ly=2; f.lane=2; f.v=800;
    CAMION_QA.chaseStep(1,{right:true,kickPressed:true});
    for(let i=0;i<24;i++) CAMION_QA.chaseStep(1,{right:true}); // que pase el destello del derribo
    const t0=performance.now()/1000; for(let j=0;j<6;j++) CAMION_QA.chaseDraw(t0+0.15+j*0.08);
    return {takedowns:S.stats.takedowns,styles:S.stats.takedownStyles,chain:S.chain,banner:S.banner}; })()`);
  console.log('takedown', JSON.stringify(r));
  // El banner dura 1,6 s: se captura el lienzo en el mismo evaluate (la captura CDP tarda más que eso).
  const dataUrl = await ev(`(() => { const S=CAMION_QA.chase; const t0=performance.now()/1000;
    for(let j=0;j<6;j++) CAMION_QA.chaseDraw(t0+0.15+j*0.08);
    return document.getElementById('game').toDataURL('image/png'); })()`);
  fs.writeFileSync(path.join(OUT, 'v66-2-calzada-takedown.png'), Buffer.from(dataUrl.split(',')[1], 'base64'));
  console.log('captura v66-2-calzada-takedown.png (lienzo)');

  // --- Calzada teléfono horizontal y vertical: Sofía legible, botones sin tapar la acción ---
  await viewport(844, 390, 2);
  r = await ev(`(() => { CAMION_QA.start('calzada', 0, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    for(let i=0;i<360;i++) CAMION_QA.chaseStep(1,{right:true});
    for(let j=0;j<20;j++) CAMION_QA.chaseDraw(30+j/60);
    const S=CAMION_QA.chase, L=CAMION.ChaseRender.layout(S,0.016);
    return {zoom:+L.zoom.toFixed(2), motoPx:Math.round(CAMION.Chase.TUNE.busLen*L.k*L.laneScale(S.P.ly)), v:Math.round(S.P.v)}; })()`);
  console.log('calzada teléfono horizontal', JSON.stringify(r));
  await sleep(500); await ev('CAMION_QA.chaseDraw(31); true'); await shot('v66-2-calzada-telefono.png');
  await viewport(390, 844, 2);
  r = await ev(`(() => { CAMION_QA.start('calzada', 0, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    for(let i=0;i<360;i++) CAMION_QA.chaseStep(1,{right:true});
    for(let j=0;j<20;j++) CAMION_QA.chaseDraw(32+j/60);
    const S=CAMION_QA.chase, L=CAMION.ChaseRender.layout(S,0.016);
    return {zoom:+L.zoom.toFixed(2), motoPx:Math.round(CAMION.Chase.TUNE.busLen*L.k*L.laneScale(S.P.ly)), v:Math.round(S.P.v)}; })()`);
  console.log('calzada teléfono vertical', JSON.stringify(r));
  await sleep(500); await ev('CAMION_QA.chaseDraw(33); true'); await shot('v66-2-calzada-vertical.png');

  // --- Guadalajara V66.2: tramos clave escritorio + teléfono ---
  await viewport(1280, 720, 1);
  for (const [tramo, name] of [[1, 'v66-2-guadalajara-noche.png'], [3, 'v66-2-guadalajara-centro.png'],
                               [11, 'v66-2-guadalajara-tren.png'], [13, 'v66-2-guadalajara-plaza.png']]) {
    r = await ev(`(() => { CAMION_QA.start(1, ${tramo}, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
      CAMION_QA.step(200,{right:true}); CAMION_QA.step(40,{right:true,jump:true}); CAMION_QA.draw();
      const G=CAMION_QA.G; return {state:G.state,mission:G.missionId,scene:G.run&&G.run.sceneIdx}; })()`);
    console.log('guadalajara tramo', tramo, JSON.stringify(r));
    await sleep(700); await ev('CAMION_QA.draw(); true'); await shot(name);
  }
  await viewport(390, 844, 2);
  r = await ev(`(() => { CAMION_QA.start(1, 1, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    CAMION_QA.step(200,{right:true}); CAMION_QA.draw(); return CAMION_QA.G.state; })()`);
  console.log('guadalajara teléfono', r);
  await sleep(700); await ev('CAMION_QA.draw(); true'); await shot('v66-2-guadalajara-telefono.png');

  // --- Regresión Metro L3 teléfono ---
  r = await ev(`(() => { CAMION_QA.start('metro_l3', 0, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    CAMION_QA.step(240,{right:true}); CAMION_QA.draw(); return CAMION_QA.G.state; })()`);
  console.log('metro', r);
  await sleep(500); await ev('CAMION_QA.draw(); true'); await shot('v66-2-metro-l3.png');

  // --- Regresión Cross horizontal + banner de tramo ---
  await viewport(844, 390, 2);
  r = await ev(`(() => { CAMION_QA.start('motocross', 2, true);
    CAMION_QA.crossStep(300,{right:true}); CAMION_QA.crossDraw();
    return {state:CAMION_QA.cross.state, banner: !!document.querySelector('#banner:not([hidden])')}; })()`);
  console.log('cross', JSON.stringify(r));
  await sleep(500); await ev('CAMION_QA.crossDraw(); true'); await shot('v66-2-cross.png');

  const real = errors.filter((e) => !/vibrate/i.test(e));
  console.log('ERRORES_JS', real.length, JSON.stringify(real.slice(0, 8)));
  console.log('avisos esperados', errors.length - real.length);
  chrome.kill();
  process.exit(real.length ? 2 : 0);
})().catch((e) => { console.error('QA FALLO', e.message); chrome.kill(); process.exit(1); });
