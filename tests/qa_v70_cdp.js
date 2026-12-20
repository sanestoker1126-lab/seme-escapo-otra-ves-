/* QA V70 «sigue mejorando los niveles» en Chromium sin Playwright ni puertos: CDP por pipe.
   Uso: node tests/qa_v69_cdp.js [carpeta-capturas]   (por defecto /tmp/qa-v70)
   Captura cada mejora: arena cerrada, tablón ruinas, Guadalajara variado, segunda parada
   del Metro, paradas nuevas de Espacio y Parafalls, Calzada acto 0, Cross y Puente jugando,
   en escritorio y teléfono. Sale con código 2 si hay errores JS. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v70';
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
   '--user-data-dir=/tmp/qa-v70-perfil', '--disable-dev-shm-usage', '--mute-audio',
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

  // Menú con detalle de tramo: reto ◆ junto a ✓/★
  await scene('v70-menu-reto', `(() => { CAMION_QA.menu();
    const G=CAMION_QA.G; G.save.retos={escuela:1}; G.save.contracts={escuela:{main:true,bonus:true}};
    CAMION_QA.ui.paintMenu(G, CAMION_QA.opt);
    const txt=document.body.innerText;
    return {panel:document.body.dataset.panel, reto:txt.includes('RETO'), rombo:txt.includes('◆')}; })()`, 900);
  await viewport(390, 844, 2);
  await scene('v70-menu-telefono', `(() => { CAMION_QA.menu();
    const b=document.getElementById('start').getBoundingClientRect();
    return {startBottom:Math.round(b.bottom),vh:innerHeight,visible:b.bottom<=innerHeight}; })()`, 700);
  await viewport(1280, 720, 1);

  // Escuela vecina: timbre de salida + murciélagos dormidos que despiertan en la parada intermedia
  await ev(`CAMION_QA.start(0,1,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v70-escuela-vecina-timbre', `(() => { const G=CAMION_QA.G, P=G.P;
    const m=G.world.midpoints.find(q=>q.scene===1);
    const bats=G.world.foes.filter(f=>f.momentoDormido);
    P.x=m.x; P.y=m.y-P.h; P.vx=0; P.vy=0;
    CAMION_QA.step(70,{}); CAMION_QA.draw();
    return {mid:m.id, bats:bats.map(b=>b.state), timbre:!!G.run.timbreDone,
      toast:document.getElementById('toast') ? document.getElementById('toast').textContent : ''}; })()`, 500);

  // Escuela ruinas: parada intermedia nueva (hueco 1665→872)
  await ev(`CAMION_QA.start(0,2,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v70-escuela-ruinas-parada', tp(`(()=>{const m=CAMION_QA.G.world.midpoints.find(q=>q.scene===2);return{x:m.x,y:m.y};})()`), 500);

  // Plaza Jacarandas: murciélagos dormidos + fase II del Guardián (doble embestida)
  await ev(`CAMION_QA.start(1,13,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v70-plaza-fase-jefe', `(() => { const G=CAMION_QA.G, P=G.P, EN=CAMION.Enemies;
    const boss=G.world.foes.find(f=>f.isBoss&&f.scene===13);
    const bats=G.world.foes.filter(f=>f.momentoDormido);
    P.x=boss.x-160; P.y=boss.y-P.h; P.vx=0; P.vy=0;
    CAMION_QA.step(30,{});
    boss.hp=Math.floor(boss.maxHp/2)+1;
    for(let i=0;i<240&&!boss.enraged;i++){P.x=boss.x-46;P.y=boss.y-P.h;boss.hitCD=0;CAMION_QA.step(6,{kickPressed:true,right:true});}
    CAMION_QA.step(50,{}); CAMION_QA.draw();
    return {boss:boss.kind,enraged:boss.enraged,hp:boss.hp+'/'+boss.maxHp,bats:bats.map(b=>b.state),
      toast:document.getElementById('toast') ? document.getElementById('toast').textContent : ''}; })()`, 600);

  // Metro: Rata fase II llama el tren de maniobras
  await ev(`CAMION_QA.start(1,7,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v70-metro-rata-tren', `(() => { const G=CAMION_QA.G, P=G.P, EN=CAMION.Enemies;
    const boss=G.world.foes.find(f=>f.isBoss&&f.scene===7);
    P.x=boss.x-140; P.y=boss.y-P.h; P.vx=0; P.vy=0;
    CAMION_QA.step(30,{});
    boss.hp=Math.floor(boss.maxHp/2)+1;
    for(let i=0;i<240&&!boss.enraged;i++){P.x=boss.x-46;P.y=boss.y-P.h;boss.hitCD=0;CAMION_QA.step(6,{kickPressed:true,right:true});}
    CAMION_QA.step(90,{}); CAMION_QA.draw();
    const manual=G.world.metro.trains.find(t=>t.manual);
    return {boss:boss.kind,enraged:boss.enraged,tren:manual&&manual.state,
      toast:document.getElementById('toast') ? document.getElementById('toast').textContent : ''}; })()`, 600);

  // Submarino fosa: parada intermedia nueva; bosque: corriente a favor
  await ev(`CAMION_QA.start(2,2,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v70-submarino-fosa-parada', tp(`(()=>{const ms=CAMION_QA.G.world.midpoints.filter(q=>q.scene===2);const m=ms[ms.length-1];return{x:m.x,y:m.y};})()`, 80), 500);
  await ev(`CAMION_QA.start(2,1,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v70-submarino-bosque-corriente', `(() => { const G=CAMION_QA.G;
    const cs=(G.world.hazards||[]).filter(c=>c.type==='current'&&c.scene===1);
    const last=cs[cs.length-1];
    CAMION_QA.step(120,{right:true}); CAMION_QA.draw();
    return {franjas:cs.length,ultima:last&&{dir:last.dir,speed:last.speed}}; })()`, 500);

  // Espacial: Emperador fase II (meteoritos más seguidos)
  await ev(`CAMION_QA.start(3,0,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v70-espacial-emperador-fase', `(() => { const G=CAMION_QA.G, P=G.P, EN=CAMION.Enemies;
    const boss=G.world.foes.find(f=>f.isBoss);
    P.x=boss.x-220; P.y=boss.y; P.vx=0; P.vy=0;
    CAMION_QA.step(30,{});
    boss.hp=Math.floor(boss.maxHp/2)+1;
    for(let i=0;i<240&&!boss.enraged;i++){P.x=boss.x-46;P.y=boss.y-P.h;boss.hitCD=0;CAMION_QA.step(6,{kickPressed:true,right:true});}
    CAMION_QA.step(240,{}); CAMION_QA.draw();
    return {boss:boss.kind,skin:boss.skin,enraged:boss.enraged,
      toast:document.getElementById('toast') ? document.getElementById('toast').textContent : ''}; })()`, 600);

  // Parafalls: cadena alta opcional + parada parafalls_3
  await ev(`CAMION_QA.start(4,0,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v70-parafalls-cadena-alta', `(() => { const G=CAMION_QA.G, P=G.P;
    const chain=G.world.platforms.filter(p=>p.kind==='crumble'&&p.scene===0&&p.y<G.world.scenes[0].startY+1100);
    const t=chain[1]||chain[0];
    if(t){P.x=(t.x1+t.x2)/2;P.y=t.y-P.h;P.vx=0;P.vy=0;}
    CAMION_QA.step(40,{}); CAMION_QA.draw();
    return {tejas:chain.length,y:t&&Math.round(t.y)}; })()`, 500);
  await ev(`CAMION_QA.start(4,2,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays(); true`);
  await scene('v70-parafalls3-parada', tp(`(()=>{const ms=CAMION_QA.G.world.midpoints.filter(q=>q.scene===2);const m=ms[ms.length-1];return{x:m.x,y:m.y};})()`), 500);

  // Cross par nuevo + Calzada
  await scene('v70-cross-par', `(() => { CAMION_QA.start('motocross',0,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    CAMION_QA.crossStep(300,{right:true}); CAMION_QA.crossDraw();
    const C=CAMION_QA.cross; return {state:C.state,par:C.track.parTime}; })()`, 500);
  await scene('v70-calzada', `(() => { CAMION_QA.start('calzada',0,true); CAMION_QA.ui.show(null); CAMION_QA.ui.clearOverlays();
    for(let i=0;i<380;i++) CAMION_QA.chaseStep(1,{right:true});
    CAMION_QA.chaseDraw();
    const S=CAMION_QA.chase; return {state:S.state,chain:S.stats.chain,bestChain:S.stats.chainBest}; })()`, 500);
  await viewport(844, 390, 2);
  await scene('v70-calzada-telefono', `(() => { CAMION_QA.chaseDraw(); return {state:CAMION_QA.chase.state}; })()`, 400);
  await viewport(1280, 720, 1);

  // Puente Grande hasta oleada 7+: cola de niveles sin elecciones perdidas y tienda al instante
  await send('Page.navigate', { url: 'http://game.local/puente_grande_sobrevive.html?qa=1&integrado=1' });
  await sleep(1800);
  const puente = await ev(`(() => {
    if (!window.PUENTE_QA || !PUENTE_QA.start) return { sinQA: true };
    PUENTE_QA.seed(7);
    PUENTE_QA.start('normal');
    PUENTE_QA.god(true);
    let picks = 0, shops = 0, maxPending = 0, guard = 0;
    const dirs = [{w:true},{d:true},{s:true},{a:true}];
    while (guard++ < 900) {
      const st = PUENTE_QA.state;
      maxPending = Math.max(maxPending, st.pendingLevels);
      if (st.wave >= 8) break;
      if (st.state === 'LEVELUP') { PUENTE_QA.pick(picks % Math.max(1, st.choices.length)); picks++; continue; }
      if (st.state === 'SHOP') { shops++; PUENTE_QA.continueShop(); continue; }
      if (st.state === 'OVER' || st.state === 'WIN') break;
      PUENTE_QA.setKeys(dirs[(guard >> 2) % 4]);
      PUENTE_QA.step(600);
    }
    const st = PUENTE_QA.state;
    return { wave: st.wave, time: Math.round(st.time), lvl: st.lvl, picks, shops, maxPending,
      pendingLevels: st.pendingLevels, enemies: st.enemies, state: st.state, kills: st.kills };
  })()`).catch(e => ({ error: e.message }));
  console.log('puente-oleada7', JSON.stringify(puente));
  await sleep(500); await shot('v70-puente-oleada7.png'); console.log('captura v70-puente-oleada7.png');
  await viewport(390, 844, 2);
  await sleep(700); await shot('v70-puente-telefono.png'); console.log('captura v70-puente-telefono.png');

  const real = errors.filter((e) => !/vibrate/i.test(e));
  console.log('ERRORES_JS', real.length, JSON.stringify(real.slice(0, 8)));
  console.log('avisos esperados', errors.length - real.length);
  chrome.kill();
  process.exit(real.length ? 2 : 0);
})().catch((e) => { console.error('QA FALLO', e.message); chrome.kill(); process.exit(1); });
