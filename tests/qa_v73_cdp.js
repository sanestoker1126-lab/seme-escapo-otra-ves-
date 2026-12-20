/* QA V73 el tramo que se veía peor en Chromium sin Playwright ni puertos: CDP por pipe.
   Uso: node tests/qa_v73_cdp.js [carpeta-capturas]   (por defecto /tmp/qa-v73)
   Juega Metro y Barranca, captura los 14 tramos (parada media), parque/zapopan con enemigo,
   plaza/tlaquepaque, teléfono H/V metro/barranca y mide ms/cuadro de Metro y Barranca.
   Sale con código 2 si hay errores JS. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v73';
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
   '--user-data-dir=/tmp/qa-v73-perfil', '--disable-dev-shm-usage', '--mute-audio',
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
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1' });
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA && CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  await ev('CAMION_QA.opt.cinematics=false; CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true');
  await sleep(1500);
  const scene = async (name, expr, wait = 500) => {
    const r = await ev(expr);
    console.log(name, JSON.stringify(r));
    await sleep(wait);
    await shot(name + '.png');
    return r;
  };
  const start = async (tramo) => { await ev(`CAMION_QA.start(1,${tramo},true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`); await sleep(350); };
  const mid = (i) => `(()=>{const G=CAMION_QA.G,P=G.P;
    const m=G.world.midpoints.find(q=>q.scene===${i});
    if(m){P.x=m.x;P.y=m.y-P.h/2;P.vx=0;P.vy=0;P.invuln=9;}
    CAMION_QA.step(45,{});CAMION_QA.draw();return {id:G.world.scenes[${i}].id,state:G.state};})()`;
  const names=['guadalajara','gdl_noche','azoteas','centro_historico','portales','zapopan','arcadas','metro','mercado_tapatio','parque_metropolitano','tlaquepaque','anden_tren_ligero','barranca_verde','plaza_jacarandas'];
  // Jugar de verdad: Metro (correr, saltar, esperar tren) y Barranca (bajar filas).
  await start(7);
  console.log('juega-metro', JSON.stringify(await ev(`(()=>{const G=CAMION_QA.G;
    for(let i=0;i<240;i++)CAMION_QA.step(1,{right:true});
    for(let i=0;i<60;i++)CAMION_QA.step(1,{jumpPressed:i===0,right:true});
    for(let i=0;i<300;i++)CAMION_QA.step(1,{});
    CAMION_QA.draw();return {state:G.state,tramo:G.tramo,x:Math.round(G.P.x),y:Math.round(G.P.y)};})()`)));
  await start(12);
  console.log('juega-barranca', JSON.stringify(await ev(`(()=>{const G=CAMION_QA.G;
    for(let i=0;i<600;i++)CAMION_QA.step(1,{right:i%240<120,left:i%240>=120,jumpPressed:i%90===0});
    CAMION_QA.draw();return {state:G.state,tramo:G.tramo,x:Math.round(G.P.x),y:Math.round(G.P.y)};})()`)));
  // Rendimiento mismo método antes/después: ms por cuadro dibujado en parada media.
  for (const i of [7,12]) {
    await start(i);
    const perf = await ev(`(()=>{const G=CAMION_QA.G,P=G.P;
      const m=G.world.midpoints.find(q=>q.scene===${i});
      if(m){P.x=m.x;P.y=m.y-P.h/2;P.invuln=9;}
      CAMION_QA.step(30,{});CAMION_QA.draw();
      const t0=performance.now();
      for(let k=0;k<120;k++){CAMION_QA.step(1,{});CAMION_QA.draw();}
      const ms=(performance.now()-t0)/120;
      return {tramo:${i},msPorCuadro:Math.round(ms*100)/100,cuerpos:CAMION.GdlScene?CAMION.GdlScene.bodyStats():null};})()`);
    console.log('PERF', JSON.stringify(perf));
  }
  for (let i = 0; i < 14; i++) {
    await start(i);
    await scene('gdl-'+String(i).padStart(2,'0')+'-'+names[i]+'-media', mid(i), 450);
  }
  // Parque y Zapopan junto al bravo (escala), plaza y tlaquepaque (luz).
  for (const i of [9,5]) {
    await start(i);
    await scene('gdl-'+String(i).padStart(2,'0')+'-'+names[i]+'-enemigo', `(()=>{const G=CAMION_QA.G,P=G.P;
      const f=G.world.foes.filter(f=>f.scene===${i}&&!f.dead&&f.kind==='bravo'&&f.region==='main')[0]||G.world.foes.find(f=>f.scene===${i});
      if(f){P.x=f.x-150;P.y=f.y-P.h/2;P.vx=0;P.vy=0;P.invuln=9;}
      CAMION_QA.step(20,{});CAMION_QA.draw();return f?{kind:f.kind}:null;})()`, 450);
  }
  for (const [w,h,tag] of [[844,390,'tel-h'],[390,844,'tel-v']]) {
    await viewport(w,h,2);
    for (const i of [7,12]) {
      await start(i);
      await scene(tag+'-gdl-'+String(i).padStart(2,'0')+'-'+names[i], mid(i), 450);
    }
  }
  await viewport(1280,720,1);
  const real=errors.filter(e=>!/vibrate/i.test(e));
  console.log('ERRORES_JS',real.length,JSON.stringify(real.slice(0,8)));
  chrome.kill(); process.exit(real.length?2:0);
})().catch(e=>{console.error('QA FALLO',e.message);chrome.kill();process.exit(1);});
