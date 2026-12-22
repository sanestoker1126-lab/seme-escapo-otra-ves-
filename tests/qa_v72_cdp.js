/* QA V72 estación de frente + Guadalajara coherente en Chromium sin Playwright ni puertos: CDP por pipe.
   Uso: node tests/qa_v72_cdp.js [carpeta-capturas]   (por defecto /tmp/qa-v72)
   Captura cada mejora: arena cerrada, tablón ruinas, Guadalajara variado, segunda parada
   del Metro, paradas nuevas de Espacio y Parafalls, Calzada acto 0, Cross y Puente jugando,
   en escritorio y teléfono. Sale con código 2 si hay errores JS. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v72';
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
   '--user-data-dir=/tmp/qa-v72-perfil', '--disable-dev-shm-usage', '--mute-audio',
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
  const scene = async (name, expr, wait = 650) => {
    const r = await ev(expr);
    console.log(name, JSON.stringify(r));
    await sleep(wait);
    await shot(name + '.png');
  };
  const tp = (expr, steps = 50) => `(() => { const G=CAMION_QA.G, P=G.P; const t=${expr};
    P.x=t.x; P.y=t.y-P.h; P.vx=0; P.vy=0; CAMION_QA.step(${steps},{}); CAMION_QA.draw();
    return {state:G.state,x:Math.round(P.x),foot:Math.round(P.y+P.h),checkpoint:G.checkpoint && G.checkpoint.id}; })()`;


  const start = async (tramo) => { await ev(`CAMION_QA.start(1,${tramo},true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`); await sleep(350); };
  const tpMap = (mx, my, steps = 30) => `(() => { const G=CAMION_QA.G, P=G.P, sc=G.world.scenes[G.tramo], S=sc.scale;
    P.x=sc.x0+${mx}*S; P.y=sc.startY+${my}*S-P.h/2; P.vx=0; P.vy=0; P.invuln=9;
    CAMION_QA.step(${steps},{}); CAMION_QA.draw();
    return {tramo:G.tramo,id:sc.id,state:G.state}; })()`;

  // --- Estación: vestíbulo enseña el ciclo (Vía 1 en aviso bajo el andén seguro) ---
  await start(11);
  await scene('v72-estacion-vestibulo', `(() => { const G=CAMION_QA.G, M=G.world.rail.byScene[11];
    CAMION_QA.step(50,{right:true}); CAMION_QA.draw();
    return {vias:M.trains.map(h=>h.label+':'+h.state),hits:G.run.hits}; })()`, 600);
  // Tren de frente pasando junto al andén-refugio B
  await scene('v72-estacion-tren-de-frente', `(() => { const G=CAMION_QA.G, P=G.P, sc=G.world.scenes[11], S=sc.scale, M=G.world.rail.byScene[11];
    P.x=sc.x0+520*S; P.y=sc.startY+1400*S-P.h/2; P.vx=0; P.vy=0; P.invuln=9;
    const h=M.trains[2]; h.state='pass'; h.t=h.passT*0.30;
    CAMION_QA.step(3,{}); CAMION_QA.draw();
    return {tren:h.label,estado:h.state,frente:Math.round(h.x)}; })()`, 600);
  // Aviso + refugio: Sofía en el foso verde con la Vía 2 en ámbar
  await scene('v72-estacion-aviso-refugio', `(() => { const G=CAMION_QA.G, P=G.P, sc=G.world.scenes[11], S=sc.scale, M=G.world.rail.byScene[11];
    P.x=sc.x0+420*S; P.y=sc.startY+980*S-P.h/2; P.vx=0; P.vy=0; P.invuln=9; G.updateCamera(0,true);
    const h=M.trains[1]; h.state='warn'; h.t=h.warnT*0.62;
    CAMION_QA.step(3,{}); CAMION_QA.draw();
    return {tren:h.label,estado:h.state,aviso:h.warnT}; })()`, 600);
  // Arena: Paloma sobre el exprés
  await scene('v72-estacion-arena-paloma', `(() => { const G=CAMION_QA.G, P=G.P, sc=G.world.scenes[11], S=sc.scale, M=G.world.rail.byScene[11];
    P.x=sc.x0+180*S; P.y=sc.startY+1760*S-P.h/2; P.vx=0; P.vy=0; P.invuln=9;
    const h=M.trains[3]; h.state='pass'; h.t=h.passT*0.5;
    CAMION_QA.step(20,{}); CAMION_QA.draw();
    const boss=G.world.foes.find(f=>f.scene===11&&f.isBoss);
    return {expres:h.state,boss:boss&&boss.bossName,hp:boss&&boss.hp}; })()`, 600);
  // Jugar el cruce: correr el vestíbulo, caer a la Vía 1 y avanzar entre trenes
  await start(11);
  const play = await ev(`(() => { const G=CAMION_QA.G, P=G.P, sc=G.world.scenes[11], S=sc.scale;
    const hits0=G.run.hits;
    CAMION_QA.step(300,{right:true});
    CAMION_QA.step(240,{left:true});
    CAMION_QA.draw();
    return {pos:[Math.round((P.x-sc.x0)/S),Math.round((P.y+P.h/2-sc.startY)/S)],hits:G.run.hits-hits0,state:G.state}; })()`);
  console.log('jugar-estacion', JSON.stringify(play));
  await sleep(400); await shot('v72-estacion-jugando.png'); console.log('captura v72-estacion-jugando.png');

  // --- Guadalajara: media de cada tramo (hoja 14) ---
  const names = ['guadalajara','gdl_noche','azoteas','centro_historico','portales','zapopan','arcadas','metro','mercado_tapatio','parque_metropolitano','tlaquepaque','anden_tren_ligero','barranca_verde','plaza_jacarandas'];
  for (let i = 0; i < 14; i++) {
    await start(i);
    await scene('v72-gdl-' + String(i).padStart(2, '0') + '-' + names[i], `(() => { const G=CAMION_QA.G, P=G.P;
      const m=G.world.midpoints.find(q=>q.scene===${i});
      if (m) { P.x=m.x; P.y=m.y-P.h/2; P.vx=0; P.vy=0; P.invuln=9; }
      CAMION_QA.step(45,{}); CAMION_QA.draw();
      const sign=G.world.signs.find(s=>s.scene===${i}&&/media/.test(s.id));
      return {id:G.world.scenes[${i}].id,letrero:sign?sign.text.slice(0,60):null}; })()`, 450);
  }
  // Plaza arena con la Ruta 6 presidiendo
  await start(13);
  await scene('v72-plaza-arena-ruta6', `(() => { const G=CAMION_QA.G, P=G.P;
    const boss=G.world.foes.find(f=>f.isBoss&&f.scene===13);
    P.x=boss.x-220; P.y=boss.y-P.h/2; P.vx=0; P.vy=0; P.invuln=9;
    CAMION_QA.step(40,{}); CAMION_QA.draw();
    return {boss:boss.kind}; })()`, 600);

  // --- Teléfono horizontal y vertical en la estación ---
  await viewport(844, 390, 2);
  await start(11);
  await scene('v72-estacion-telefono-horizontal', tpMap(910, 1130, 20), 500);
  await viewport(390, 844, 2);
  await scene('v72-estacion-telefono-vertical', tpMap(910, 1130, 20), 500);
  await viewport(1280, 720, 1);

  // --- Coste de dibujo estación vs metro (proxy ops/cuadro) ---
  const perf = await ev(`(() => { const out={};
    for (const tramo of [11,7]) {
      CAMION_QA.start(1,tramo,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
      CAMION_QA.step(30,{});
      const t0=performance.now();
      for(let i=0;i<60;i++) CAMION_QA.draw();
      out[tramo]={drawMs:+((performance.now()-t0)/60).toFixed(2),
        plataformas:CAMION_QA.G.world.platforms.filter(p=>p.scene===tramo).length,
        peligros:CAMION_QA.G.world.hazards.filter(h=>h.scene===tramo).length,
        cuerpos:CAMION.GdlScene?CAMION.GdlScene.bodyStats():null};
    }
    return out; })()`);
  console.log('perf-estacion-vs-metro', JSON.stringify(perf));

  const real = errors.filter((e) => !/vibrate/i.test(e));
  console.log('ERRORES_JS', real.length, JSON.stringify(real.slice(0, 8)));
  console.log('avisos esperados', errors.length - real.length);
  chrome.kill();
  process.exit(real.length ? 2 : 0);
})().catch((e) => { console.error('QA FALLO', e.message); chrome.kill(); process.exit(1); });
