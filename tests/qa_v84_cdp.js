/* QA V84 Plaza de las Jacarandas + noche legible: escritorio y telefono
   vertical/horizontal, entrada, mitad, peor caso de avisos, pausa y giro a
   mitad de partida sin reinicio. Uso: node tests/qa_v84_cdp.js [capturas] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v84';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = crypto.createHash('sha256').update(fs.readFileSync(policyPath)).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v84-perfil', '--disable-dev-shm-usage', '--mute-audio', '--use-angle=swiftshader',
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
const MID = (tramo) => `(() => { const G = CAMION_QA.G, W = G.world, sc = W.scenes[${tramo}];
  const cps = W.checkpoints.filter((c) => c.scene === sc.index); const mid = cps.length > 1 ? cps[1] : null;
  let x, y; if (mid) { x = mid.x; y = mid.y; } else { const s = sc.surfaces.find((s) => s.mid) || sc.surfaces[3]; x = s.midX ?? (s.x1 + s.x2) / 2; y = s.y; }
  G.P.x = x; G.P.y = y - G.P.h; G.P.vx = 0; G.P.vy = 0; if (G.run) G.run.t = Math.max(G.run.t || 0, 4);
  CAMION_QA.step(20, {}); CAMION_QA.ui.clearOverlays(); CAMION_QA.draw(); return sc.id; })()`;

(async () => {
  const t = await send('Target.createTarget', { url: 'about:blank' }, false);
  const a = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, false); sessionId = a.sessionId;
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1' });
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA&&CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  await sleep(1500);
  await ev(`localStorage.setItem('camion-zona-cero-anunciado','1'); CAMION_QA.opt.cinematics=false; CAMION_QA.opt.freeSelect=true; CAMION_QA.G.save.cleared={calzada:1}; true`);
  umbral('version en juego 84.0.0', (await ev('CAMION.CONFIG.version')) === '84.0.0', await ev('CAMION.CONFIG.version + " " + CAMION.CONFIG.build'));

  // Plaza escritorio: entrada (banner) y mitad jugada
  await ev(`CAMION_QA.start(1, 13, true); CAMION_QA.step(60, { right: true }); CAMION_QA.draw(); true`); await sleep(450);
  let m = await ev(MEASURE); console.log('plaza entrada escritorio', JSON.stringify(m));
  umbral('plaza entrada: tramo final', m.mission === 'guadalajara' && m.tramo === 13, m.mission + '/' + m.tramo);
  checkNoTapar('plaza entrada escritorio', m); await shot('01_plaza_entrada_escritorio.png');
  await ev(MID(13)); await sleep(450); await shot('02_plaza_mitad_escritorio.png');
  await ev(`CAMION_QA.step(240, { right: true, jumpPressed: false }); CAMION_QA.draw(); true`); await sleep(350);
  await shot('03_plaza_jugada_escritorio.png');

  // Plaza telefono vertical/horizontal: entrada + mitad + peor caso de avisos
  for (const [tag, w, h] of [['vertical', 390, 844], ['horizontal', 844, 390]]) {
    await viewport(w, h, 3);
    await ev(`CAMION_QA.start(1, 13, true); CAMION_QA.step(60, { right: true }); CAMION_QA.draw(); true`); await sleep(450);
    m = await ev(MEASURE); checkNoTapar('plaza entrada ' + tag, m); await shot('04_plaza_entrada_' + tag + '.png');
    await ev(MID(13)); await sleep(450); await shot('05_plaza_mitad_' + tag + '.png');
    await ev(`CAMION_QA.ui.toast('AVISO LARGO DE PRUEBA QUE NO DEBE TAPAR EL OBJETIVO NI LOS CONTROLES NI EL DESAFIO', 3, 6);
      CAMION_QA.step(10, { right: true }); CAMION_QA.draw(); true`); await sleep(400);
    m = await ev(MEASURE); checkNoTapar('plaza avisos ' + tag, m); await shot('06_plaza_avisos_' + tag + '.png');
  }

  // Giro a mitad de partida en la plaza: vertical -> horizontal -> vertical
  await viewport(390, 844, 3);
  await ev(`CAMION_QA.start(1, 13, true); CAMION_QA.step(200, { right: true }); CAMION_QA.draw(); true`); await sleep(450);
  const antes = await ev(MEASURE); await shot('07_giro_antes_vertical.png');
  await viewport(844, 390, 3);
  await ev(`window.dispatchEvent(new Event('orientationchange')); CAMION_QA.step(30, { right: true }); CAMION_QA.draw(); true`); await sleep(450);
  const girado = await ev(MEASURE); await shot('08_giro_horizontal.png');
  await viewport(390, 844, 3);
  await ev(`window.dispatchEvent(new Event('orientationchange')); CAMION_QA.step(30, { right: true }); CAMION_QA.draw(); true`); await sleep(450);
  const vuelta = await ev(MEASURE); await shot('09_giro_vuelta_vertical.png');
  console.log('giro plaza', JSON.stringify({ antes: antes.P, girado: girado.P, vuelta: vuelta.P, t: [antes.t, girado.t, vuelta.t] }));
  umbral('giro plaza: la partida sigue sin reinicio', girado.state === 'playing' && vuelta.state === 'playing' &&
    girado.t >= antes.t && vuelta.t >= girado.t && girado.tramo === 13 && vuelta.tramo === 13,
    JSON.stringify({ antes: antes.t, girado: girado.t, vuelta: vuelta.t }));
  checkNoTapar('giro horizontal', girado); checkNoTapar('giro vuelta vertical', vuelta);

  // Pausa en horizontal corta
  await viewport(740, 360, 2);
  await ev(`CAMION_QA.start(1, 13, true); CAMION_QA.step(120, { right: true }); CAMION_QA.togglePause(); true`); await sleep(450);
  const pausa = await ev(`(() => { const p = document.getElementById('pausePanel'); const r = p.getBoundingClientRect();
    return { hidden: p.hidden, rect: { x: Math.round(r.x), y: Math.round(r.y), right: Math.round(r.right), bottom: Math.round(r.bottom) }, vw: innerWidth, vh: innerHeight }; })()`);
  umbral('pausa plaza horizontal corta en pantalla', !pausa.hidden && pausa.rect.bottom <= pausa.vh + 2 && pausa.rect.right <= pausa.vw + 2, JSON.stringify(pausa));
  await shot('10_pausa_horizontal.png');
  await ev(`CAMION_QA.togglePause(); true`);

  // Escuela (causa compartida): mitad en telefono vertical/horizontal
  for (const [tag, w, h] of [['vertical', 390, 844], ['horizontal', 844, 390]]) {
    await viewport(w, h, 3);
    await ev(`CAMION_QA.start(0, 0, true); CAMION_QA.step(200, {}); CAMION_QA.draw(); true`); await sleep(450);
    m = await ev(MEASURE); checkNoTapar('escuela entrada ' + tag, m); await shot('11_escuela_entrada_' + tag + '.png');
    await ev(MID(0)); await sleep(450); await shot('12_escuela_mitad_' + tag + '.png');
  }
  // Colonias mitad escritorio (causa compartida)
  await viewport(1280, 720, 1);
  await ev(`CAMION_QA.start(1, 1, true); CAMION_QA.step(200, {}); CAMION_QA.draw(); true`); await sleep(450);
  await ev(MID(1)); await sleep(450); await shot('13_colonias_mitad_escritorio.png');

  // Cuartos escondidos (auditoria): escuela y plaza por la puerta real
  await viewport(1280, 720, 1);
  for (const [mission, tramo, name] of [[0, 0, '16_cuarto_escuela.png'], [1, 13, '17_cuarto_plaza.png']]) {
    await ev(`CAMION_QA.start(${mission}, ${tramo}, true); CAMION_QA.step(60, {}); true`); await sleep(500);
    const info = await ev(`(() => { const G = CAMION_QA.G, P = G.P;
      const room = G.world.rooms.find((r) => r.scene === ${tramo} && !r.secret);
      if (!room) return { error: 'sin cuarto' };
      const d = room.entry; P.x = d.x; P.y = d.y - P.h / 2; P.vx = 0; P.vy = 0; P.invuln = 9;
      if (d.plat) P.ground = d.plat;
      CAMION_QA.step(8, {}); CAMION_QA.draw();
      return { label: room.label || null, identity: room.identity || null }; })()`);
    await ev(`CAMION_QA.step(1, { downPressed: true }); CAMION_QA.step(70, {}); CAMION_QA.draw(); true`); await sleep(500);
    const dentro = await ev(`(() => ({ region: CAMION_QA.G.region, state: CAMION_QA.G.state,
      hud: document.getElementById('hudTramo').textContent }))()`);
    console.log('cuarto', name, JSON.stringify({ info, dentro }));
    umbral('cuarto ' + name + ' entra jugando con nombre', dentro.region !== 'main' && dentro.state === 'playing' && !!info.label,
      JSON.stringify({ info, dentro }));
    await shot(name);
  }

  // Selector: Zona Cero sin JUGAR sobre descripcion, Puente bloqueado legible (V83 sigue cerrado)
  await viewport(390, 844, 3);
  await ev(`CAMION_QA.menu(); document.querySelector('[data-m="zona_cero"]').click(); true`); await sleep(800);
  const menu = await ev(`(() => { const R = (s) => { const el = document.querySelector(s); if (!el) return null;
      const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), right: Math.round(r.right), bottom: Math.round(r.bottom), vis: r.width > 0 }; };
    return { start: R('#start'), info: R('#tramoInfo'), desc: R('#worldDesc'), vh: innerHeight }; })()`);
  umbral('selector vertical: JUGAR no tapa descripcion Zona Cero',
    menu.start && menu.start.bottom <= menu.vh + 1 && !overlap({ ...menu.start, vis: true }, { ...menu.desc, vis: true }) &&
    !overlap({ ...menu.start, vis: true }, { ...menu.info, vis: true }), JSON.stringify(menu));
  await shot('14_selector_zona_cero_vertical.png');
  await ev(`document.querySelector('[data-m="puente_grande"]').click(); true`); await sleep(500);
  await shot('15_selector_puente_vertical.png');

  umbral('0 errores JS', errors.length === 0, errors.slice(0, 5).join(' | ') || 'sin errores');
  console.log('comprobaciones: ' + checks);
  console.log(fallos.length ? ('FALLOS ' + fallos.length + ':\n' + fallos.join('\n')) : 'QA V84 OK');
  chrome.kill(); process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error('QA V84 error', e); chrome.kill(); process.exit(2); });
