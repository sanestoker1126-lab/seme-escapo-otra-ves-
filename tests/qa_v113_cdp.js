/* QA V113 sincronizacion Zona Cero V52 (arena y entrada del jefe por zona) + entrada legible sin solape del boton volver: selector bloqueado/desbloqueado, entrada al iframe, arena en Centro y Tonala, telefono vertical/horizontal/giro, regreso. Uso: node tests/qa_v113_cdp.js [capturas] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v113';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = crypto.createHash('sha256').update(fs.readFileSync(policyPath)).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v113-perfil', '--disable-dev-shm-usage', '--mute-audio', '--use-angle=swiftshader',
   '--enable-unsafe-swiftshader',
   '--hatch-webgl-allowed-domains-file=' + policyPath,
   '--hatch-webgl-allowed-domains-sha256=' + policySha],
  { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] });
chrome.stdio[3].on('error', () => {}); chrome.stdio[4].on('error', () => {});
let buf = '', nextId = 1, sessionId = null; const pending = new Map(), errors = [], contexts = [];
chrome.stdio[4].on('data', (d) => { buf += d.toString(); let i;
  while ((i = buf.indexOf('\0')) >= 0) { const raw = buf.slice(0, i); buf = buf.slice(i + 1); if (!raw) continue;
    let m; try { m = JSON.parse(raw); } catch { continue; }
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === 'Runtime.executionContextCreated') contexts.push(m.params.context);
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
async function ev(expr, contextId) { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, ...(contextId ? { contextId } : {}) });
  if (r.exceptionDetails) throw new Error('evaluate: ' + JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; }
async function shot(name) { const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64')); console.log('captura', name); }
async function viewport(w, h, dsf) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dsf, mobile: dsf > 1, screenWidth: w, screenHeight: h });
  await send('Emulation.setTouchEmulationEnabled', { enabled: dsf > 1, maxTouchPoints: 5 }).catch(() => {}); await sleep(300); }
const fallos = []; let checks = 0;
function umbral(n, ok, d) { checks++; console.log((ok ? '✓ ' : '✗ ') + n + ' · ' + d); if (!ok) fallos.push(n + ': ' + d); }

(async () => {
  const t = await send('Target.createTarget', { url: 'about:blank' }, false);
  const a = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, false); sessionId = a.sessionId;
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1' });
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA&&CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  await sleep(1500);
  const EXPECT = process.env.QA_EXPECT || '113.0.0';
  const ver = await ev('CAMION.CONFIG.version');
  umbral('version ' + EXPECT, ver === EXPECT, ver);
  await ev(`localStorage.setItem('camion-zona-cero-anunciado','1'); CAMION_QA.opt.cinematics=false; CAMION_QA.G.save.cleared={}; CAMION_QA.menu(); true`);
  await sleep(800);
  const locked = await ev(`document.body.innerText.includes('PASA LA CALZADA')`);
  umbral('tarjeta Zona Cero bloqueada legible', !!locked, String(locked));
  await shot('01_selector_bloqueado_v113.png');
  await ev(`CAMION_QA.G.save.cleared={calzada:1}; CAMION_QA.menu(); true`);
  await sleep(800);
  await shot('02_selector_desbloqueado_v113.png');
  await ev(`CAMION_QA.start('zona_cero', 0, true); true`);
  for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('#zonaCeroOverlay iframe')`).catch(() => false)) break; await sleep(300); }
  let zctx = null;
  for (let i = 0; i < 90 && !zctx; i++) {
    for (const c of contexts.filter((c) => c.auxData && c.auxData.isDefault)) {
      const ok = await ev('typeof web3dGame !== "undefined" && !!(web3dGame.bossSprite && web3dGame.bossSprite.loaded)', c.id).catch(() => false);
      if (ok) { zctx = c.id; break; }
    }
    if (!zctx) await sleep(500);
  }
  const dentro = zctx ? await ev('({boss: !!web3dGame.bossSprite, loaded: web3dGame.bossSprite.loaded, frames: web3dGame.bossSprite.frames, state: web3dGame.state, arena: !!web3dGame.arena52})', zctx) : null;
  console.log('iframe', JSON.stringify(dentro));
  umbral('Zona Cero V52 carga dentro del iframe con arena del jefe', !!(dentro && dentro.boss && dentro.loaded && dentro.arena), JSON.stringify(dentro));
  await sleep(600);
  await shot('03_entrada_zona_cero_v113.png');
  const solape = await ev(`(() => { const back = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('SE ME ESCAPÓ'));
    const fr = document.querySelector('#zonaCeroOverlay iframe'); if (!back || !fr || !fr.contentDocument) return null;
    const br = back.getBoundingClientRect(), h1 = fr.contentDocument.querySelector('header h1').getBoundingClientRect();
    const smEl = fr.contentDocument.querySelector('header small'); const sm = smEl ? smEl.getBoundingClientRect() : {left:0,top:0,right:0,bottom:0};
    const ov = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return { back: [br.left, br.top, br.right, br.bottom].map(Math.round), h1: [h1.left, h1.top, h1.right, h1.bottom].map(Math.round),
      solapeTitulo: Math.round(ov(br, h1)), solapeSmall: Math.round(ov(br, sm)),
      titulo: fr.contentDocument.querySelector('header h1').textContent,
      marca: fr.contentDocument.body.innerText.includes('V52') }; })()`);
  console.log('entrada', JSON.stringify(solape));
  umbral('entrada legible: boton volver sin tapar titulo/cabecera, marca V52',
    !!(solape && solape.solapeTitulo === 0 && solape.solapeSmall === 0 && solape.marca), JSON.stringify(solape));
  for (const [lvl, nombre] of [[0, 'centro'], [6, 'tonala']]) {
    await ev(`(() => { const G = web3dGame;
      G.progress.unlocked = 7; G.showMenu(); G.setMode('campaign'); G.selectLevel(${lvl}); G.reset(); G.start();
      G.spawnClock = 1000; G.zombies.length = 0; G.pickups.length = 0; G.player.pos.x = 0; G.player.pos.z = 0; G.player.inv = 999;
      const d = G.levels[${lvl}].boss; G.spawnZombie(d.type, true, d);
      const z = G.zombies[G.zombies.length - 1]; z.pos.x = 0; z.pos.z = -9; z.emerge = 0; z.atkCool = 999;
      z.arenaZ = -9; z.arenaBorn = -10;
      document.getElementById('banner').style.display = 'none';
      document.getElementById('bigBanner').style.display = 'none'; G.render(); return true; })()`, zctx);
    await sleep(900);
    const info = await ev(`(() => { const G = web3dGame; const out = [];
      const z = G.zombies.find((z) => z.boss);
      return { draws: G.bossSprite.draws, frame: z ? G.bossSprite.frameOf(z) : null, state: G.state,
        arenaEntradas: G.arena52 ? G.arena52.draw(out) : -1,
        motivo: G.arena52 ? G.arena52.defs[G.levels[${lvl}].id].motif : null,
        toast: document.getElementById('toast').textContent,
        sofiaOn: document.getElementById('sofiaLine').classList.contains('on'),
        bigBanner: getComputedStyle(document.getElementById('bigBanner')).display }; })()`, zctx);
    console.log(nombre, JSON.stringify(info));
    umbral('arena del jefe ' + nombre + ' dibujada con su motivo, sin avisos sobre el gameplay',
      info.draws > 0 && info.frame != null && info.arenaEntradas > 10 && info.toast === '' && !info.sofiaOn && info.bigBanner === 'none',
      JSON.stringify(info));
    await shot('04_arena_' + nombre + '_v113.png');
  }
  await viewport(390, 844, 2); await sleep(700);
  await ev(`web3dGame.render(); true`, zctx);
  await shot('05_telefono_vertical_v113.png');
  const solapeFn = `(() => { const back = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('SE ME ESCAPÓ'));
    const fr = document.querySelector('#zonaCeroOverlay iframe'); const br = back.getBoundingClientRect();
    let h1 = fr.contentDocument.querySelector('header h1').getBoundingClientRect();
    if (!h1.width) h1 = fr.contentDocument.querySelector('header .buttons').getBoundingClientRect();
    return Math.round(Math.max(0, Math.min(br.right, h1.right) - Math.max(br.left, h1.left)) *
      Math.max(0, Math.min(br.bottom, h1.bottom) - Math.max(br.top, h1.top))); })()`;
  const solapeV = await ev(solapeFn);
  umbral('telefono vertical: boton volver sin tapar el titulo', solapeV === 0, 'solape=' + solapeV);
  await viewport(844, 390, 2); await sleep(700);
  await ev(`web3dGame.render(); true`, zctx);
  await shot('06_telefono_horizontal_v113.png');
  const solapeH = await ev(solapeFn);
  umbral('telefono horizontal: boton volver sin tapar el titulo', solapeH === 0, 'solape=' + solapeH);
  await viewport(390, 844, 2); await sleep(700);
  await ev(`web3dGame.render(); true`, zctx);
  await shot('07_telefono_giro_vertical_v113.png');
  await viewport(1280, 720, 1); await sleep(500);
  const antes = await ev(`JSON.stringify(CAMION_QA.G.save.cleared)`);
  await ev(`{ const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('SE ME ESCAPÓ')); b.click(); b.click(); } true`);   // V116.3: a media partida el primer toque pregunta y el segundo sale
  await sleep(900);
  const vuelto = await ev(`({ iframe: !!document.getElementById('zonaCeroOverlay'), cleared: JSON.stringify(CAMION_QA.G.save.cleared) })`);
  umbral('boton volver regresa al menu y el guardado queda intacto', !vuelto.iframe && vuelto.cleared === antes, JSON.stringify(vuelto) + ' antes=' + antes);
  await shot('08_regreso_menu_v113.png');
  umbral('0 errores JS', errors.length === 0, errors.slice(0, 5).join(' | ') || 'sin errores');
  console.log('\nQA V113: ' + (checks - fallos.length) + '/' + checks + (fallos.length ? ' FALLOS: ' + fallos.join('; ') : ''));
  chrome.kill();
  process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error(e); chrome.kill(); process.exit(1); });
