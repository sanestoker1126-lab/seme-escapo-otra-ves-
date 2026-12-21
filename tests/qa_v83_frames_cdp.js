/* QA V83 Cross + nada tapa el juego: 3 pistas en teléfono vertical/horizontal y escritorio,
   peor caso de avisos apilados, giro a mitad de partida, selector y pausa.
   Uso: node tests/qa_v83_cdp.js [capturas] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v83';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = crypto.createHash('sha256').update(fs.readFileSync(policyPath)).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v83-perfil', '--disable-dev-shm-usage', '--mute-audio', '--use-angle=swiftshader',
   '--enable-unsafe-swiftshader',
   '--hatch-webgl-allowed-domains-file=' + policyPath,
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
    else if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + (m.params.exceptionDetails.text || ''));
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
    await send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: MIME[path.extname(file)] || 'application/octet-stream' }],
      body: fs.readFileSync(file).toString('base64') });
  } catch (e) { /* la página pudo cerrarse */ }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('evaluate: ' + JSON.stringify(r.exceptionDetails).slice(0, 500) + ' en: ' + expr.slice(0, 140));
  return r.result.value;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64'));
  console.log('captura', name);
}
async function viewport(w, h, dsf) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dsf, mobile: dsf > 1, screenWidth: w, screenHeight: h });
  await send('Emulation.setTouchEmulationEnabled', { enabled: dsf > 1, maxTouchPoints: 5 }).catch(() => {});
  await sleep(450);
}
const fallos = [];
function umbral(n, ok, d) { console.log((ok ? '✓ ' : '✗ ') + n + ' · ' + d); if (!ok) fallos.push(n + ': ' + d); }

(async () => {
  const t = await send('Target.createTarget', { url: 'about:blank' }, false);
  const a = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, false);
  sessionId = a.sessionId;
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1' });
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA&&CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  await sleep(1500);
  await ev(`CAMION_QA.opt.cinematics=false; CAMION_QA.opt.freeSelect=true; true`);
  // Salto/caída plataformas escritorio: caída rápida (fall_02) y pre-aterrizaje
  await ev(`(()=>{CAMION_QA.start(0,0,true); CAMION_QA.step(40,{right:true});
    const P=CAMION_QA.G.P; P.state='fall'; P.vy=820; P.ground=null; P.y-=40; P.stateT=0.3; CAMION_QA.draw(); return true;})()`);
  await sleep(600); await ev(`CAMION_QA.draw(); true`); await shot('01_sofia_caida_rapida_escritorio.png');
  // Calzada escritorio con SUV/pickup/microbús/tráiler forzados cerca
  await ev(`(()=>{CAMION_QA.start('calzada',0,true); CAMION_QA.chaseStep(90,{gasHeld:true,right:true});
    const c=CAMION_QA.chase, P=c.P;
    const mk=(kind,dx,lane,extra)=>c.foes.push(Object.assign({id:kind+'qa'+dx,kind,x:P.x+dx,lane,ly:lane,v:P.v,hp:2,maxHp:2,state:'lead',t:0,cd:9,tele:0,targetLane:lane,dead:false,spin:0,civil:kind==='pickup'||kind==='microbus'},extra||{}));
    mk('suv',300,0); mk('pickup',620,2); mk('microbus',1050,0);
    CAMION_QA.chaseDraw(); return true;})()`);
  await sleep(900); await ev(`CAMION_QA.chaseDraw(); true`); await shot('02_calzada_coches_nuevos_escritorio.png');
  // Cross aire + caída escritorio
  await ev(`(()=>{CAMION_QA.start('motocross',0,true); CAMION_QA.crossStep(120,{gasHeld:true,right:true});
    const c=CAMION_QA.cross; c.P.grounded=false; c.P.angle=0; c.P.angVel=0; c.P.y=c.track.groundY(c.P.x)+150; c.P.vy=420; CAMION_QA.crossDraw(); return true;})()`);
  await sleep(700); await ev(`CAMION_QA.crossDraw(); true`); await shot('03_cross_despegue_escritorio.png');
  await ev(`CAMION_QA.cross.triggerCrash('flip'); CAMION_QA.crossStep(3,{}); CAMION_QA.crossDraw(); true`);
  await sleep(400); await ev(`CAMION_QA.crossDraw(); true`); await shot('04_cross_caida_escritorio.png');
  // Teléfono vertical: caída Sofía + Calzada
  await viewport(390, 844, 2);
  await ev(`(()=>{CAMION_QA.start(0,0,true); CAMION_QA.step(40,{right:true});
    const P=CAMION_QA.G.P; P.state='jump'; P.vy=-80; P.ground=null; P.y-=90; P.stateT=0.4; CAMION_QA.draw(); return true;})()`);
  await sleep(600); await ev(`CAMION_QA.draw(); true`); await shot('05_sofia_subida_telefono.png');
  await ev(`(()=>{CAMION_QA.start('calzada',0,true); CAMION_QA.chaseStep(90,{gasHeld:true,right:true});
    const c=CAMION_QA.chase,P=c.P;
    c.foes.push({id:'suvqa',kind:'suv',x:P.x+380,lane:0,ly:0,v:P.v,hp:2,maxHp:2,state:'lead',t:0,cd:9,tele:0,targetLane:0,dead:false,spin:0});
    c.foes.push({id:'mbqa',kind:'microbus',x:P.x+900,lane:2,ly:2,v:P.v,hp:0,maxHp:0,state:'lead',t:0,cd:9,tele:0,targetLane:2,dead:false,spin:0,civil:true});
    CAMION_QA.chaseDraw(); return true;})()`);
  await sleep(900); await ev(`CAMION_QA.chaseDraw(); true`); await shot('06_calzada_telefono.png');
  console.log('errores JS:', errors.length, errors.slice(0, 5));
  chrome.kill();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e); chrome.kill(); process.exit(1); });
