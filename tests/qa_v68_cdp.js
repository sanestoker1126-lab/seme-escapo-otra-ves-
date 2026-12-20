/* QA V68 en Chromium sin Playwright ni puertos: CDP por pipe + intercepción Fetch.
   Uso: node tests/qa_v67_cdp.js [carpeta-capturas]   (por defecto /tmp/qa-v68)
   Recorre menú, escuela, Guadalajara (centro/Zapopan/Barranca), Calzada (tráiler),
   Metro L3, Cross, submarino, espacial, Parafalls, tarjeta de jefe y título de
   Puente Grande, en escritorio y teléfono. Sale con código 2 si hay errores JS. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v68';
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

  // V68: conteo de operaciones Canvas por cuadro + ms de dibujo (mismo método antes/después; sin GPU real).
  await ev(`(() => { const P=CanvasRenderingContext2D.prototype; window.__ops={}; window.__orig={};
    for (const m of ['drawImage','fillRect','createLinearGradient','createRadialGradient','fill','stroke','fillText']) {
      window.__orig[m]=P[m]; window.__ops[m]=0;
      P[m]=function(...a){ window.__ops[m]++; return window.__orig[m].apply(this,a); };
    } return true; })()`);
  const measure = async (name, drawExpr, n=24) => {
    const r = await ev(`(() => { for(let i=0;i<3;i++){ ${drawExpr}; } for(const k in window.__ops) window.__ops[k]=0; const ts=[];
      for(let i=0;i<${n};i++){ const t0=performance.now(); ${drawExpr}; ts.push(performance.now()-t0); }
      ts.sort((a,b)=>a-b); const ops={}; for(const k in window.__ops) ops[k]=Math.round(window.__ops[k]/${n}*10)/10;
      return {ops, msP50:Math.round(ts[Math.floor(ts.length/2)]*100)/100, msMax:Math.round(ts[ts.length-1]*100)/100}; })()`);
    console.log('MEDIDA', name, JSON.stringify(r)); return r;
  };

  // Menú escritorio y teléfono (JUGAR visible, tarjeta Puente con arte)
  await scene('v68-menu', `(() => { CAMION_QA.menu(); return {panel:document.body.dataset.panel}; })()`, 900);
  await viewport(390, 844, 2);
  await scene('v68-menu-telefono', `(() => { CAMION_QA.menu();
    const b=document.getElementById('start').getBoundingClientRect();
    return {startTop:Math.round(b.top),startBottom:Math.round(b.bottom),vh:innerHeight,visible:b.bottom<=innerHeight}; })()`, 700);
  await viewport(360, 640, 2);
  await scene('v68-menu-telefono-corto', `(() => { CAMION_QA.menu();
    const b=document.getElementById('start').getBoundingClientRect();
    return {startBottom:Math.round(b.bottom),vh:innerHeight,visible:b.bottom<=innerHeight}; })()`, 700);

  // Escuela escritorio + teléfono (objetivo HUD en vertical)
  await viewport(1280, 720, 1);
  await scene('v68-escuela', start(0, 0));
  await viewport(390, 844, 2);
  await scene('v68-escuela-telefono', start(0, 1));

  // Guadalajara: centro, Zapopan (noche), Barranca (roca sin ventanas)
  await viewport(1280, 720, 1);
  await scene('v68-guadalajara-centro', start(1, 3)); console.log('gdl-bodies', JSON.stringify(await ev(`(()=>{const G=CAMION_QA.G;return{stats:CAMION.GdlScene.bodyStats(),cam:G.cam,view:G.view,plats:G.world.platforms.filter(p=>p.y>G.cam.y&&p.y<G.cam.y+G.view.h&&p.x2>G.cam.x+G.view.w*0.65).map(p=>({x1:Math.round(p.x1),x2:Math.round(p.x2),y:Math.round(p.y),kind:p.kind,region:p.region,scene:p.scene,sector:p.sector,look:p.look}))};})()`))); await measure('gdl-centro','CAMION_QA.draw()');
  await scene('v68-guadalajara-zapopan', start(1, 5));
  await scene('v68-guadalajara-barranca', start(1, 12)); await measure('barranca','CAMION_QA.draw()');

  // Tarjeta de jefe compacta (no tapa a los luchadores) + toast en cola
  await scene('v68-jefe-tarjeta', `(() => { CAMION_QA.start(0, 2, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    CAMION_QA.step(120,{right:true}); CAMION_QA.draw();
    const G=CAMION_QA.G, boss=G.world.foes.find(f=>f.isBoss) || {kind:'maestro',bossName:'EL MAESTRO ENOJÓN'};
    CAMION_QA.ui.bossCard(G, boss); CAMION_QA.ui.toast('AVISO EN COLA TRAS LA TARJETA', 2, 2);
    const el=document.getElementById('bossCard'), r=el.querySelector('.bcBody').getBoundingClientRect();
    return {cardTop:Math.round(r.top),cardBottom:Math.round(r.bottom),vh:innerHeight,toastOpacity:document.getElementById('toast').style.opacity}; })()`, 350);

  // Calzada: tráiler nocturno con banner alto
  await scene('v68-calzada-trailer', `(() => { CAMION_QA.start('calzada', 4, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    for(let i=0;i<900;i++) CAMION_QA.chaseStep(1,{right:true});
    for(let j=0;j<10;j++) CAMION_QA.chaseDraw(40+j/60);
    const S=CAMION_QA.chase; return {state:S.state,boss:!!(S.boss&&!S.boss.dead),x:Math.round(S.P.x)}; })()`, 500);

  await measure('calzada','CAMION_QA.chaseDraw(44)');
  // Metro L3, Cross, submarino, espacial, Parafalls teléfono
  await scene('v68-metro-l3', start('metro_l3', 0, 240)); await measure('metro','CAMION_QA.draw()');
  await viewport(844, 390, 2);
  await scene('v68-cross', `(() => { CAMION_QA.start('motocross', 0, true);
    CAMION_QA.crossStep(240,{right:true}); CAMION_QA.crossDraw();
    return {state:CAMION_QA.cross.state,banner:!document.getElementById('banner').hidden}; })()`, 500);
  await viewport(1280, 720, 1);
  await scene('v68-submarino', start(2, 2));
  await scene('v68-espacial', start(3, 0));
  await viewport(390, 844, 2);
  await scene('v68-parafalls-telefono', `(() => { CAMION_QA.start(4, 0, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    CAMION_QA.step(160,{right:true}); CAMION_QA.draw();
    const chip=document.getElementById('builderHud'), r=chip.getBoundingClientRect(), p=document.getElementById('pause').getBoundingClientRect();
    return {state:CAMION_QA.G.state,chipRight:Math.round(r.right),vw:innerWidth,pauseVisible:p.width>0&&p.right<=innerWidth}; })()`);

  await viewport(1280, 720, 1);
  await scene('v68-parafalls', start(4, 0, 160));
  await measure('parafalls','CAMION_QA.draw()');
  await scene('v68-jefe-guardian', `(() => { CAMION_QA.start(4, 2, true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    CAMION_QA.step(240,{right:true}); CAMION_QA.draw(); const G=CAMION_QA.G;
    const boss=G.world.foes.find(f=>f.kind==='guardian_rey');
    return {state:G.state,tramo:G.tramo,boss:!!boss,hp:boss&&boss.hp}; })()`);
  await scene('v68-opciones', `(() => { CAMION_QA.menu(); CAMION_QA.ui.showOptions('menu');
    return {panel:document.body.dataset.panel, rows:document.querySelectorAll('#optionsPanel [data-opt]').length}; })()`, 600);
  await scene('v68-tienda', `(() => { CAMION_QA.ui.showShop(); const b=[...document.querySelectorAll('.shopBuy')].map(x=>x.textContent);
    return {panel:document.body.dataset.panel, botones:b}; })()`, 500);
  console.log('calidad-escritorio', JSON.stringify(await ev(`(() => { const c=document.getElementById('game');
    const antes=[c.width,c.height]; CAMION_QA.R.setQuality(0.55); const baja=[c.width,c.height];
    CAMION_QA.R.setQuality(1); return {antes,baja,despues:[c.width,c.height]}; })()`)));

  // Puente Grande: título (sin auto-iniciar gameplay) escritorio y vertical
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/puente_grande_sobrevive.html?integrado=1' });
  await sleep(1800); await shot('v68-puente-titulo.png'); console.log('puente título ok');
  await viewport(844, 390, 2);
  await send('Page.navigate', { url: 'http://game.local/puente_grande_sobrevive.html?qa=1&integrado=1&dificultad=dificil&shake=no&botones=grande&zurdos=1&texto=grande&musica=25&efectos=50&vib=0&calm=1' });
  await sleep(1600);
  console.log('puente-qa', JSON.stringify(await ev(`(() => { if(!window.PUENTE_QA || !PUENTE_QA.start) return {sinStart:true};
    const st=PUENTE_QA.start('dificil'); PUENTE_QA.step(240); return {start:st, state:PUENTE_QA.state}; })()`).catch(e=>({error:e.message}))));
  await sleep(500); await shot('v68-puente-jugando.png'); console.log('puente jugando ok');
  await viewport(390, 844, 2);
  await sleep(700); await shot('v68-puente-vertical.png'); console.log('puente vertical ok');

  const real = errors.filter((e) => !/vibrate/i.test(e));
  console.log('ERRORES_JS', real.length, JSON.stringify(real.slice(0, 8)));
  console.log('avisos esperados', errors.length - real.length);
  chrome.kill();
  process.exit(real.length ? 2 : 0);
})().catch((e) => { console.error('QA FALLO', e.message); chrome.kill(); process.exit(1); });
