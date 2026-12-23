/* QA V108 sincronizacion Zona Cero V51 (vehiculos del barrio V50 + piso continuo V51, regla V107 sin pill): selector bloqueado/desbloqueado, entrada
   al nivel integrado (iframe), jefe con frames propios en Centro y Tonala,
   telefono vertical/horizontal. Uso: node tests/qa_v103_cdp.js [capturas] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v108';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = crypto.createHash('sha256').update(fs.readFileSync(policyPath)).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v108-perfil', '--disable-dev-shm-usage', '--mute-audio', '--use-angle=swiftshader',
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
  const ver = await ev('CAMION.CONFIG.version');
  umbral('version 108.0.0', ver === '108.0.0', ver);
  // Selector con Zona Cero bloqueada (sin pasar La Calzada)
  await ev(`localStorage.setItem('camion-zona-cero-anunciado','1'); CAMION_QA.opt.cinematics=false; CAMION_QA.G.save.cleared={}; CAMION_QA.menu(); true`);
  await sleep(800);
  const locked = await ev(`document.body.innerText.includes('PASA LA CALZADA')`);
  umbral('tarjeta Zona Cero bloqueada legible', !!locked, String(locked));
  await shot('01_selector_bloqueado_v108.png');
  // Desbloquear y entrar al nivel integrado
  await ev(`CAMION_QA.G.save.cleared={calzada:1}; CAMION_QA.menu(); true`);
  await sleep(800);
  await shot('02_selector_desbloqueado_v108.png');
  await ev(`CAMION_QA.start('zona_cero', 0, true); true`);
  for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('iframe')`).catch(() => false)) break; await sleep(300); }
  let zctx = null;
  for (let i = 0; i < 90 && !zctx; i++) {
    for (const c of contexts.filter((c) => c.auxData && c.auxData.isDefault)) {
      const ok = await ev('typeof web3dGame !== "undefined" && !!(web3dGame.bossSprite && web3dGame.bossSprite.loaded)', c.id).catch(() => false);
      if (ok) { zctx = c.id; break; }
    }
    if (!zctx) await sleep(500);
  }
  const dentro = zctx ? await ev('({boss: !!web3dGame.bossSprite, loaded: web3dGame.bossSprite.loaded, frames: web3dGame.bossSprite.frames, state: web3dGame.state})', zctx) : null;
  console.log('iframe', JSON.stringify(dentro));
  umbral('Zona Cero V51 carga dentro del iframe con atlas de jefes', !!(dentro && dentro.boss && dentro.loaded), JSON.stringify(dentro));
  await shot('03_entrada_zona_cero_v108.png');
  // Jefe con arte propio en Centro y Tonala (dentro del iframe integrado)
  for (const [lvl, nombre] of [[0, 'centro'], [6, 'tonala']]) {
    await ev(`(() => { const w = window; const G = web3dGame;
      G.progress.unlocked = 7; G.showMenu(); G.setMode('campaign'); G.selectLevel(${lvl}); G.reset(); G.start();
      G.spawnClock = 1000; G.zombies.length = 0; G.pickups.length = 0; G.player.pos.x = 0; G.player.pos.z = 0; G.player.inv = 999;
      const d = G.levels[${lvl}].boss; G.spawnZombie(d.type, true, d);
      const z = G.zombies[G.zombies.length - 1]; z.pos.x = 0; z.pos.z = -5.2; z.emerge = 0; z.atkCool = 999;
      document.getElementById('banner').style.display = 'none';
      document.getElementById('bigBanner').style.display = 'none'; G.render(); return true; })()`, zctx);
    await sleep(900);
    const info = await ev(`(() => { const G = web3dGame;
      const z = G.zombies.find((z) => z.boss);
      return { draws: G.bossSprite.draws, frame: z ? G.bossSprite.frameOf(z) : null, state: G.state }; })()`, zctx);
    console.log(nombre, JSON.stringify(info));
    umbral('jefe ' + nombre + ' dibujado con frames propios', info.draws > 0 && info.frame != null, JSON.stringify(info));
    await shot('04_jefe_' + nombre + '_v108.png');
  }

  // V51/V50 dentro del iframe + regla V107 (sin pill sobre el gameplay)
  const v51 = await ev(`(() => { const G = web3dGame;
    return { titulo: document.body.innerText.includes('V51'),
      cars: G.cars.length, kinds: [...new Set(G.cars.map((c) => c.kind))],
      zonas: [...new Set(G.cars.map((c) => c.zone))],
      toast: document.getElementById('toast').textContent,
      sofiaOn: document.getElementById('sofiaLine').classList.contains('on'),
      bigBanner: getComputedStyle(document.getElementById('bigBanner')).display }; })()`, zctx);
  console.log('v51', JSON.stringify(v51));
  umbral('integrada es V51 con vehiculos del barrio (flota por zona)', !!(v51.titulo && v51.cars > 0 && v51.zonas.length >= 1), JSON.stringify(v51));
  umbral('sin pill/banner sobre el gameplay (V107)', v51.toast === '' && !v51.sofiaOn && v51.bigBanner === 'none', JSON.stringify(v51));
  // Telefono vertical y horizontal dentro del nivel
  await viewport(390, 844, 2); await sleep(700);
  await ev(`web3dGame.render(); true`, zctx);
  await shot('05_telefono_vertical_v108.png');
  await viewport(844, 390, 2); await sleep(700);
  await ev(`web3dGame.render(); true`, zctx);
  await shot('06_telefono_horizontal_v108.png');

  // Regreso al menu con el boton volver; guardado del host intacto
  await viewport(1280, 720, 1); await sleep(500);
  const antes = await ev(`JSON.stringify(CAMION_QA.G.save.cleared)`);
  await ev(`{ const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('SE ME ESCAPÓ')); b.click(); b.click(); } true`);   // V116.3: a media partida el primer toque pregunta y el segundo sale
  await sleep(900);
  const vuelto = await ev(`({ iframe: !!document.getElementById('zonaCeroOverlay'), cleared: JSON.stringify(CAMION_QA.G.save.cleared) })`);
  umbral('boton volver regresa al menu y el guardado queda intacto', !vuelto.iframe && vuelto.cleared === antes, JSON.stringify(vuelto) + ' antes=' + antes);
  await shot('07_regreso_menu_v108.png');
  umbral('0 errores JS', errors.length === 0, errors.slice(0, 5).join(' | ') || 'sin errores');
  console.log('\nQA V108: ' + (checks - fallos.length) + '/' + checks + (fallos.length ? ' FALLOS: ' + fallos.join('; ') : ''));
  chrome.kill();
  process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error(e); chrome.kill(); process.exit(1); });
