/* QA V69 «continúa mejorando los niveles» en Chromium sin Playwright ni puertos: CDP por pipe.
   Uso: node tests/qa_v69_cdp.js [carpeta-capturas]   (por defecto /tmp/qa-v69)
   Captura cada mejora: arena cerrada, tablón ruinas, Guadalajara variado, segunda parada
   del Metro, paradas nuevas de Espacio y Parafalls, Calzada acto 0, Cross y Puente jugando,
   en escritorio y teléfono. Sale con código 2 si hay errores JS. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v69';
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
   '--user-data-dir=/tmp/qa-v69-perfil', '--disable-dev-shm-usage', '--mute-audio',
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

  const scene = async (name, expr, wait = 650) => {
    const r = await ev(expr);
    console.log(name, JSON.stringify(r));
    await sleep(wait);
    await shot(name + '.png');
  };
  const start = (m, t, steps = 200) => `(() => { CAMION_QA.start(${JSON.stringify(m)}, ${t}, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    CAMION_QA.step(${steps},{right:true}); CAMION_QA.step(30,{right:true,jumpHeld:true,jumpPressed:true}); CAMION_QA.draw();
    const G=CAMION_QA.G; return {state:G.state,mission:G.missionId,tramo:G.tramo}; })()`;


  const tp = (expr) => `(() => { const G=CAMION_QA.G, P=G.P; const t=${expr};
    P.x=t.x; P.y=t.y-P.h; P.vx=0; P.vy=0; CAMION_QA.step(50,{}); CAMION_QA.draw();
    return {state:G.state,x:Math.round(P.x),foot:Math.round(P.y+P.h),checkpoint:G.checkpoint && G.checkpoint.id}; })()`;

  await scene('v69-menu', `(() => { CAMION_QA.menu(); return {panel:document.body.dataset.panel}; })()`, 900);
  await viewport(390, 844, 2);
  await scene('v69-menu-telefono', `(() => { CAMION_QA.menu();
    const b=document.getElementById('start').getBoundingClientRect();
    return {startBottom:Math.round(b.bottom),vh:innerHeight,visible:b.bottom<=innerHeight}; })()`, 700);
  await viewport(1280, 720, 1);

  // Escuela: arena del jefe cerrada con rejas (V69) + tablón de ruinas
  await scene('v69-escuela-arena-cerrada', `(() => { CAMION_QA.start(0,0,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    const G=CAMION_QA.G, arena=G.world.scenes[0].bossArena, boss=G.world.foes.find(f=>f.isBoss&&f.scene===0), P=G.P;
    P.x=(boss.arenaGate.x1+boss.arenaGate.x2)/2; P.y=arena.y-P.h; P.vx=0; P.vy=0;
    CAMION_QA.step(45,{left:true}); CAMION_QA.draw();
    const gates=G.world.gates.filter(g=>g.arenaGate);
    return {state:G.state,arenaY:Math.round(arena.y),gates:gates.map(g=>({open:g.open,openT:+g.openT.toFixed(2)}))}; })()`, 500);
  await ev(`CAMION_QA.start(0,2,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v69-escuela-ruinas-tablon', tp(`(()=>{const p=CAMION_QA.G.world.platforms.find(p=>p.plank&&p.scene===2&&p.y>8000&&p.y<8200);return{x:(p.x1+p.x2)/2,y:p.y};})()`), 500);

  // Guadalajara tramo variado + Metro segunda parada
  await scene('v69-guadalajara-variado', start(1, 3, 260), 500);
  await ev(`CAMION_QA.start(1,7,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v69-metro-segunda-parada', tp(`(()=>{const ms=CAMION_QA.G.world.midpoints.filter(q=>q.scene===7);const m=ms[1];return{x:m.x,y:m.y};})()`), 500);

  // Espacio parada nueva y≈1852 + Parafalls parada nueva + submarino
  await ev(`CAMION_QA.start(3,0,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v69-espacial-parada-nueva', tp(`(()=>{const m=CAMION_QA.G.world.midpoints[0];return{x:m.x,y:m.y};})()`), 500);
  await ev(`CAMION_QA.start(4,0,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v69-parafalls-parada-nueva', tp(`(()=>{const m=CAMION_QA.G.world.midpoints[0];return{x:m.x,y:m.y};})()`), 500);
  await scene('v69-submarino', start(2, 1, 200), 500);

  // Calzada acto 0 (civiles nuevos + rampa práctica) escritorio y teléfono
  await scene('v69-calzada-acto0', `(() => { CAMION_QA.start('calzada',0,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    for(let i=0;i<380;i++) CAMION_QA.chaseStep(1,{right:true});
    CAMION_QA.chaseDraw();
    const S=CAMION_QA.chase; return {state:S.state,x:Math.round(S.P.x),score:Math.round(S.stats.score),chain:S.stats.chain}; })()`, 500);
  await viewport(844, 390, 2);
  await scene('v69-calzada-telefono', `(() => { CAMION_QA.chaseDraw(); return {state:CAMION_QA.chase.state}; })()`, 400);

  // Cross pista 1
  await scene('v69-cross', `(() => { CAMION_QA.start('motocross',0,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    CAMION_QA.crossStep(300,{right:true}); CAMION_QA.crossDraw();
    const C=CAMION_QA.cross; return {state:C.state,par:C.track.parTime,t:+C.t.toFixed(2)}; })()`, 500);

  // Puente Grande jugando (oleadas suavizadas, cola de niveles)
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/puente_grande_sobrevive.html?qa=1&integrado=1' });
  await sleep(1800);
  console.log('puente-qa', JSON.stringify(await ev(`(() => { if(!window.PUENTE_QA || !PUENTE_QA.start) return {sinStart:true};
    const st=PUENTE_QA.start('normal'); PUENTE_QA.step(600); return {start:st, state:PUENTE_QA.state}; })()`).catch(e=>({error:e.message}))));
  await sleep(500); await shot('v69-puente-jugando.png'); console.log('puente jugando ok');
  await viewport(390, 844, 2);
  await sleep(700); await shot('v69-puente-vertical.png'); console.log('puente vertical ok');

  const real = errors.filter((e) => !/vibrate/i.test(e));
  console.log('ERRORES_JS', real.length, JSON.stringify(real.slice(0, 8)));
  console.log('avisos esperados', errors.length - real.length);
  chrome.kill();
  process.exit(real.length ? 2 : 0);
})().catch((e) => { console.error('QA FALLO', e.message); chrome.kill(); process.exit(1); });
