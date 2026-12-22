/* QA V104 multifamiliares tapatio 5 pisos: tramos con edificios de luces (Guadalajara, Colonias, Azoteas, Zapopan, Arcadas, Tlaquepaque, Plaza) + controles Mercado/Barranca sin ventanas; entrada escritorio, mitad Colonias/Plaza, telefono Colonias vertical/horizontal con giro. Uso: node tests/qa_v104_cdp.js [capturas] [antes|despues] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v104';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = crypto.createHash('sha256').update(fs.readFileSync(policyPath)).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v104-perfil-' + Date.now(), '--disable-dev-shm-usage', '--mute-audio', '--use-angle=swiftshader',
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
  const suf = process.argv[3] || 'despues';
  const t = await send('Target.createTarget', { url: 'about:blank' }, false);
  const a = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, false); sessionId = a.sessionId;
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1' });
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA&&CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  await sleep(1500);
  const ver = await ev('CAMION.CONFIG.version');
  umbral('version presente', /^10[0-9]\.0\.0$/.test(ver), ver);
  await ev(`localStorage.setItem('camion-zona-cero-anunciado','1');localStorage.setItem('camion-cinematic-cross-seen','1');localStorage.setItem('camion-cinematic-cross-flashback-viridiana-seen','1'); CAMION_QA.opt.cinematics=false; CAMION_QA.opt.freeSelect=true; CAMION_QA.G.save.cleared={calzada:1}; true`);
  if (suf !== 'antes') {
    const mf = await ev(`CAMION.GdlScene.multifamiliar`);
    umbral('multifamiliar declarado 5 pisos', mf && mf.pisos === 5 && mf.escaleras.join(',') === 'central,exterior' && mf.colores >= 3, JSON.stringify(mf));
    const esc = await ev(`CAMION.GdlScene.multifamiliar.escala`);
    console.log('escala', JSON.stringify(esc));
    umbral('escala real: 38 u/m, piso 2,9 m, puerta 2,15 m, alto 14,5 m',
      esc && esc.uPerM === 38 && Math.abs(esc.pisoU - 110.2) < 0.2 && Math.abs(esc.puertaU - 81.7) < 0.2
      && Math.abs(esc.altoU - 551) < 1 && esc.pisos === 5 && Math.abs(esc.sofiaU / esc.uPerM - 1.63) < 0.02, JSON.stringify(esc));
    const estilos = await ev(`['guadalajara','gdl_noche','azoteas','zapopan','arcadas','tlaquepaque','plaza_jacarandas','mercado_tapatio','barranca_verde','centro_historico','portales'].map(id=>id+':'+CAMION.GdlScene.bodyStyle(id)).join(' ')`);
    console.log('estilos', estilos);
    umbral('residenciales a multifamiliar, hitos y sin-ventanas intactos',
      mf.zonas.join(',') === 'guadalajara,gdl_noche,azoteas,zapopan,arcadas,tlaquepaque,plaza_jacarandas'
      && /mercado_tapatio:mercado/.test(estilos) && /barranca_verde:barranca/.test(estilos)
      && /centro_historico:catedral/.test(estilos) && /portales:portales/.test(estilos), estilos + ' ' + mf.zonas);
  }
  const MID = `(() => { const G=CAMION_QA.G,W=G.world; if(!W) return 'sin world';
    const sc=W.scenes[G.tramo]||W.scenes[0]; const cps=W.checkpoints.filter(c=>c.scene===sc.index);
    const mid=cps.length>1?cps[Math.floor(cps.length/2)]:null; let x,y;
    if(mid){x=mid.x;y=mid.y;}else{const s=sc.surfaces[Math.floor(sc.surfaces.length/2)]||sc.surfaces[0]; x=s.midX??(s.x1+s.x2)/2; y=s.y;}
    G.P.x=x;G.P.y=y-G.P.h;G.P.vx=0;G.P.vy=0; if(G.run)G.run.t=Math.max(G.run.t||0,4);
    CAMION_QA.step(15,{}); CAMION_QA.ui.clearOverlays(); CAMION_QA.draw(); return sc.id; })()`;
  const zonas = process.argv[4]==='puerta' ? [] : [[0,'guadalajara'],[1,'colonias'],[2,'azoteas'],[5,'zapopan'],[6,'arcadas'],[8,'mercado'],[10,'tlaquepaque'],[12,'barranca'],[13,'plaza']];
  for (const [tr, nombre] of zonas) {
    await ev(`CAMION_QA.start(1, ${tr}, true); CAMION_QA.step(40,{right:true}); CAMION_QA.ui.clearOverlays(); CAMION_QA.draw(); true`);
    await sleep(450);
    const sc = await ev(`CAMION_QA.G.world.scenes[CAMION_QA.G.tramo].id`);
    console.log(nombre, 'tramo', tr, sc);
    await shot(nombre + '_entrada_' + suf + '.png');
    checkNoTapar(nombre + ' escritorio', await ev(MEASURE));
    if (nombre === 'colonias' || nombre === 'plaza') {
      console.log(nombre, 'mitad', await ev(MID)); await sleep(450);
      await shot(nombre + '_mitad_' + suf + '.png');
      checkNoTapar(nombre + ' mitad', await ev(MEASURE));
    }
  }

  // Sofía junto a la puerta de planta baja: busca en los 7 tramos un portal no tapado
  // por cuerpos de plataformas de delante y posa sus pies en la base del portal.
  if (suf !== 'antes') { await ev(`CAMION_QA.start(1, 1, true); CAMION_QA.step(10,{}); true`); await sleep(400);
  const puerta = await ev(`(() => { const G=CAMION_QA.G,W=G.world,mf=CAMION.GdlScene.multifamiliar;
    const EST={guadalajara:'cantera',gdl_noche:'noche',azoteas:'azotea',zapopan:'basilica',arcadas:'terminal',tlaquepaque:'color',plaza_jacarandas:'plaza'};
    let best=null;
    for (const sc of W.scenes) { if (!EST[sc.id]) continue;
    for (const p of W.platforms) { if (p.scene!==sc.index||p.region!=='main'||p.hidden||p.metro) continue;
      const w=p.x2-p.x1; if (w<208) continue;
      const inset=Math.min(9,w*0.06), bx=p.x1+inset, bw=w-inset*2, by=p.y+10;
      const seed=Math.round(p.x1*0.37+p.y*0.91+sc.index*131);
      const lay=mf.layout(bw,EST[sc.id],seed), base=by+mf.escala.altoU, doorCx=bx+lay.puerta.x+lay.puerta.w/2;
      const tapada=W.platforms.some(q=>q!==p&&q.region==='main'&&!q.hidden&&q.y<base&&q.y+320>base-82&&(q.x2-q.x1)>=400&&q.x1<doorCx+45&&q.x2>doorCx-45);
      if (!tapada && base<sc.endY-20 && doorCx>420 && (!best || bw>best.bw)) best={base,doorCx,doorW:lay.puerta.w,doorH:lay.puerta.h,surfY:base,roofY:p.y,bw:Math.round(bw),escalera:lay.escalera,zona:sc.id};
    } }
    if (!best) return null;
    window.__puerta104=best; return best; })()`);
  if (puerta) { const TR={guadalajara:0,gdl_noche:1,azoteas:2,zapopan:5,arcadas:6,tlaquepaque:10,plaza_jacarandas:13};
    await ev(`CAMION_QA.start(1, ${TR[puerta.zona]||1}, true); CAMION_QA.step(10,{}); true`); await sleep(400);
    await ev(`(() => { const G=CAMION_QA.G,best=window.__puerta104;
    G.P.x=best.doorCx+best.doorW/2+14-G.P.w/2; G.P.y=best.surfY-G.P.h; G.P.vx=0; G.P.vy=0; G.P.face=-1; G.P.ground=null;
    if (G.cam && G.view) { G.cam.x=best.doorCx-G.view.w/2; G.cam.y=best.base-G.view.h+280; }
    if (G.run) G.run.t=Math.max(G.run.t||0,4);
    G.pause(); for (const q of G.world.platforms) q.__h=q.hidden, q.hidden=true;   // solo para la foto de escala: portal sin cuerpos delante
    CAMION_QA.ui.clearOverlays(); CAMION_QA.draw();
    for (const q of G.world.platforms) q.hidden=q.__h;
    return true; })()`); }
  if (puerta) { puerta.sofiaH=62; puerta.piesY=Math.round(puerta.base); }
  console.log('puerta', JSON.stringify(puerta));
  umbral('Sofia junto a la puerta: puerta 81,7 u vs Sofia 62 u', !!puerta && Math.abs(puerta.doorH-81.7)<0.2 && puerta.sofiaH===62, JSON.stringify(puerta));
  await shot('sofia_junto_puerta_' + suf + '.png');
  checkNoTapar('sofia junto puerta', await ev(MEASURE)); }
  await viewport(390, 844, 3);
  await ev(`CAMION_QA.start(1, 1, true); CAMION_QA.step(40,{right:true}); CAMION_QA.ui.clearOverlays(); CAMION_QA.draw(); true`); await sleep(500);
  await shot('colonias_telefono_vertical_' + suf + '.png');
  checkNoTapar('colonias telefono vertical', await ev(MEASURE));
  await viewport(844, 390, 3); await sleep(500);
  await ev(`CAMION_QA.step(10,{right:true}); CAMION_QA.draw(); true`); await sleep(300);
  umbral('giro sin reinicio en Colonias', (await ev('CAMION_QA.G.tramo')) === 1, await ev('CAMION_QA.G.tramo'));
  await shot('colonias_telefono_horizontal_' + suf + '.png');
  checkNoTapar('colonias telefono horizontal', await ev(MEASURE));
  umbral('0 errores JS', errors.length === 0, errors.slice(0, 5).join(' | ') || 'sin errores');
  console.log('comprobaciones: ' + checks);
  console.log(fallos.length ? ('FALLOS ' + fallos.length + ':\n' + fallos.join('\n')) : 'QA V104 OK');
  chrome.kill(); process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error('QA V104 error', e); chrome.kill(); process.exit(2); });
