/* QA V112 continuacion cinematica Puente Grande + pulido ultimo nivel. Uso: node tests/qa_v112_cdp.js [capturas] [antes|despues] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v112';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = crypto.createHash('sha256').update(fs.readFileSync(policyPath)).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v112-perfil', '--disable-dev-shm-usage', '--mute-audio', '--use-angle=swiftshader',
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
  await sleep(900);
  console.log('version', await ev('CAMION.CONFIG.version'));
  const ids = await ev(`CAMION.TOXIFAMILIA.PUENTE_GRANDE.map(s=>s.id)`);
  console.log('escenas puente', ids);
  umbral('continuacion cinematica presente', ids.includes('pg_panel') && ids.includes('pg_amanecer'), JSON.stringify(ids));
  // Cinematica completa de cierre+continuacion, avanzando con SIGUIENTE
  await ev(`window.__cineDone=null; CAMION.ToxiPlayer.play({set:'puente_grande', ids:['pg_cierre','pg_panel','pg_amanecer'], finishLabel:'VOLVER A MISIONES', onDone:(f)=>{window.__cineDone=f;}}); true`);
  await sleep(1600); await shot('cine_pg_cierre_' + suf + '.png');
  for (let i=0;i<14;i++){ const done=await ev('window.__cineDone'); if(done!==null) break;
    await ev(`(()=>{const b=document.querySelector('.toxi-next'); if(b) b.click(); return !!b;})()`); await sleep(900);
    if(i===3) await shot('cine_pg_panel_' + suf + '.png');
    if(i===8) await shot('cine_pg_amanecer_' + suf + '.png');
  }
  umbral('cinematica completa termina', (await ev('window.__cineDone'))===true, String(await ev('window.__cineDone')));
  // Salto instantaneo
  await ev(`window.__cineDone=null; CAMION.ToxiPlayer.play({set:'puente_grande', ids:['pg_panel','pg_amanecer'], onDone:(f)=>{window.__cineDone=f;}}); true`);
  await sleep(700);
  await ev(`document.querySelector('.toxi-skip').click(); true`); await sleep(400);
  umbral('cinematica saltable', (await ev('window.__cineDone'))===false, String(await ev('window.__cineDone')));
  // Puente Grande titulo + gameplay escritorio
  await send('Page.navigate', { url: 'http://game.local/puente_grande_sobrevive.html?qa=1' });
  for (let i = 0; i < 60; i++) { if (await ev('!!window.PUENTE_QA').catch(() => false)) break; await sleep(200); }
  await sleep(1400); await shot('puente_titulo_' + suf + '.png');
  const vida = await ev(`window.PUENTE_QA && PUENTE_QA.vida112`).catch(()=>null);
  console.log('vida112', JSON.stringify(vida));
  umbral('pulido puente v112 declarado', !!(vida && vida.mural && vida.amanecer), JSON.stringify(vida));
  await ev(`PUENTE_QA.seed(112); PUENTE_QA.start('normal'); PUENTE_QA.god(true); PUENTE_QA.setKeys({d:true}); true`);
  await ev(`(() => { let left=420; while(left>0){ const st=PUENTE_QA.state.state; if(st==='LEVELUP'){PUENTE_QA.pick(0);continue;} if(st==='SHOP'){PUENTE_QA.continueShop();continue;} if(st!=='PLAY')break; const c=Math.min(60,left); PUENTE_QA.step(c); left-=c; } return PUENTE_QA.state; })()`);
  await sleep(400); await shot('puente_grande_' + suf + '.png');
  // Telefono vertical + giro
  await viewport(390, 844, 3); await sleep(600);
  await ev(`PUENTE_QA.step(30); true`); await sleep(300);
  await shot('puente_telefono_vertical_' + suf + '.png');
  await viewport(844, 390, 3); await sleep(600);
  await ev(`PUENTE_QA.step(30); true`); await sleep(300);
  await shot('puente_telefono_horizontal_' + suf + '.png');
  umbral('0 errores JS', errors.length === 0, errors.slice(0, 5).join(' | ') || 'sin errores');
  console.log('comprobaciones: ' + checks);
  console.log(fallos.length ? ('FALLOS ' + fallos.length + ':\n' + fallos.join('\n')) : 'QA V112 OK');
  chrome.kill(); process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error('QA V112 error', e); chrome.kill(); process.exit(2); });
