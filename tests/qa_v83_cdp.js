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
   '--user-data-dir=/tmp/qa-v83-notapa-perfil', '--disable-dev-shm-usage', '--mute-audio', '--use-angle=swiftshader',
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
  await sleep(300);
}
const fallos = [];
function umbral(n, ok, d) { console.log((ok ? '✓ ' : '✗ ') + n + ' · ' + d); if (!ok) fallos.push(n + ': ' + d); }

const MEASURE = `(() => {
  const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      right: Math.round(r.right), bottom: Math.round(r.bottom),
      vis: !el.hidden && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 && r.width > 0 }; };
  const touch = [...document.querySelectorAll('#touch button, #stickBase')]
    .map((el) => ({ id: el.id || el.getAttribute('aria-label') || el.className, ...R(el) })).filter((r) => r.vis);
  const cross = window.CAMION_QA && CAMION_QA.cross;
  const lay = (window.CAMION && CAMION.MotocrossRender && CAMION.MotocrossRender.layout && cross)
    ? CAMION.MotocrossRender.layout(cross) : null;
  return { vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio,
    canvas: R(document.getElementById('game')),
    canvasPx: (() => { const c = document.getElementById('game'); return [c.width, c.height]; })(),
    banner: R(document.getElementById('banner')), toast: R(document.getElementById('toast')),
    bubble: R(document.getElementById('bubble')), card: R(document.getElementById('card')),
    hudL: R(document.querySelector('#hud>.pill')), hudR: R(document.querySelector('#rightHud .pill')),
    pause: R(document.getElementById('pause')), touch,
    cross: cross ? { state: cross.state, x: Math.round(cross.P.x), y: Math.round(cross.P.y),
      vx: Math.round(cross.P.vx), t: +cross.stats.t.toFixed(2), track: cross.trackIndex,
      callouts: cross.callouts.length } : null,
    layout: lay };
})()`;
const overlap = (a, b) => a && b && a.vis && b.vis && a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom;
function checkNoTapar(tag, m, opts = {}) {
  const asp = m.canvasPx[0] / m.canvasPx[1], vasp = m.vw / m.vh;
  umbral(tag + ': canvas con la orientación actual (sin corte al girar)', Math.abs(asp - vasp) / vasp < 0.03,
    'canvasPx=' + m.canvasPx.join('x') + ' viewport=' + m.vw + 'x' + m.vh);
  const pairs = [['banner', 'toast'], ['banner', 'hudL'], ['banner', 'hudR'], ['toast', 'hudL'], ['toast', 'hudR'],
    ['banner', 'pause'], ['toast', 'pause']];
  for (const [a, b] of pairs) umbral(tag + ': ' + a + ' no tapa ' + b, !overlap(m[a], m[b]),
    JSON.stringify({ [a]: m[a], [b]: m[b] }));
  for (const t of m.touch) {
    umbral(tag + ': control ' + t.id + ' dentro de pantalla',
      t.x >= -1 && t.y >= -1 && t.right <= m.vw + 1 && t.bottom <= m.vh + 1, JSON.stringify(t) + ' vw=' + m.vw + ' vh=' + m.vh);
    if (!opts.sinBanner) umbral(tag + ': banner no tapa control ' + t.id, !overlap(m.banner, t), JSON.stringify({ banner: m.banner, t }));
    umbral(tag + ': toast no tapa control ' + t.id, !overlap(m.toast, t), JSON.stringify({ toast: m.toast, t }));
  }
  if (m.layout) {
    const L = m.layout;
    umbral(tag + ': vista Cross >= 780u de pista', L.viewWorldW >= 780, 'viewWorldW=' + Math.round(L.viewWorldW) + ' k=' + L.k.toFixed(2));
    umbral(tag + ': moto fuera de la franja de controles', L.bike.y < L.controlsTop - 6,
      'bikeY=' + Math.round(L.bike.y) + ' controlsTop=' + Math.round(L.controlsTop));
    umbral(tag + ': siguiente salto visible con margen', L.nextAheadPx >= 120,
      'nextAheadPx=' + Math.round(L.nextAheadPx) + ' bikeX=' + Math.round(L.bike.x) + '/' + L.W);
    for (const c of L.callouts) umbral(tag + ': callout sobre controles', c.y < L.controlsTop - 4, JSON.stringify(c));
    if (L.mission) umbral(tag + ': desafío no tapa controles', L.mission.bottom < L.controlsTop, JSON.stringify(L.mission));
  } else umbral(tag + ': layout Cross expuesto', false, 'sin MotocrossRender.layout');
}

(async () => {
  const t = await send('Target.createTarget', { url: 'about:blank' }, false);
  const a = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, false);
  sessionId = a.sessionId;
  for (const d of ['Page', 'Runtime', 'Network']) await send(d + '.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await viewport(1280, 720, 1);
  await send('Page.navigate', { url: 'http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1' });
  for (let i = 0; i < 100; i++) { if (await ev('!!(window.CAMION_QA&&CAMION_QA.G)').catch(() => false)) break; await sleep(200); }
  await sleep(1200);
  await ev(`localStorage.setItem('camion-zona-cero-anunciado','1'); CAMION_QA.opt.cinematics=false; CAMION_QA.opt.freeSelect=true; CAMION_QA.G.save.cleared={calzada:1}; true`);

  // --- Selector en vertical: JUGAR no tapa la descripción (Zona Cero) y Puente bloqueado legible
  await viewport(390, 844, 3);
  await ev(`CAMION_QA.menu(); document.querySelector('[data-m="zona_cero"]').click(); true`);
  await sleep(700);
  let menu = await ev(`(() => { const R=(s)=>{const el=document.querySelector(s);if(!el)return null;const r=el.getBoundingClientRect();return{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),right:Math.round(r.right),bottom:Math.round(r.bottom),vis:r.width>0&&getComputedStyle(el).visibility!=='hidden'}};
    const menu=document.getElementById('menu');
    return { vw:innerWidth, vh:innerHeight, start:R('#start'), info:R('#tramoInfo'), hero:R('.worldHero'),
      desc:R('#worldDesc'), foot:R('.menuFoot'), menuScroll:menu.scrollHeight, menuClient:menu.clientHeight,
      puente:(()=>{const b=document.querySelector('[data-m="puente_grande"]');return b?{text:b.textContent.trim().slice(0,80),disabled:b.disabled}:null})() }; })()`);
  console.log('menu vertical', JSON.stringify(menu));
  umbral('selector vertical: JUGAR dentro de pantalla', menu.start && menu.start.bottom <= menu.vh + 1 && menu.start.y >= 0, JSON.stringify(menu.start));
  umbral('selector vertical: JUGAR no tapa descripción', !overlap({ ...menu.start, vis: true }, { ...menu.info, vis: true }) &&
    !overlap({ ...menu.start, vis: true }, { ...menu.desc, vis: true }), JSON.stringify({ start: menu.start, info: menu.info, desc: menu.desc }));
  await shot('00_selector_zona_cero_vertical.png');
  await ev(`document.querySelector('[data-m="puente_grande"]').click(); true`);
  await sleep(320);
  await shot('00_selector_puente_vertical.png');

  // --- Tarjeta de desbloqueo Zona Cero en horizontal: botones alcanzables
  await viewport(844, 390, 3);
  await ev(`localStorage.removeItem('camion-zona-cero-anunciado'); CAMION_QA.menu(); true`);
  await sleep(500);
  const unlock = await ev(`(() => { const card = document.getElementById('zonaUnlockCard');
    const btns = card ? [...card.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect();
      return { t: b.textContent.trim(), y: Math.round(r.y), bottom: Math.round(r.bottom) }; }) : [];
    return { existe: !!card, btns, vh: innerHeight }; })()`);
  console.log('desbloqueo horizontal', JSON.stringify(unlock));
  umbral('desbloqueo horizontal: botones dentro de pantalla',
    unlock.existe && unlock.btns.length === 2 && unlock.btns.every((b) => b.y >= 0 && b.bottom <= unlock.vh + 1),
    JSON.stringify(unlock));
  await shot('00_desbloqueo_horizontal.png');
  await ev(`localStorage.setItem('camion-zona-cero-anunciado','1');
    const l = document.querySelector('[data-zona-later]'); if (l) l.click(); true`);

  // --- 3 pistas: salida en vertical y horizontal (banner + toast + desafío + controles)
  for (let track = 0; track < 3; track++) {
    for (const [tag, w, h, dsf] of [['vertical', 390, 844, 3], ['horizontal', 844, 390, 3]]) {
      await viewport(w, h, dsf);
      await ev(`CAMION_QA.start('motocross', ${track}, true); CAMION_QA.crossStep(70, { gasHeld: true, right: true }); CAMION_QA.crossDraw(); true`);
      await sleep(320);
      const m = await ev(MEASURE);
      console.log('cross pista', track + 1, tag, JSON.stringify({ vw: m.vw, vh: m.vh, dpr: m.dpr, canvasPx: m.canvasPx, banner: m.banner, toast: m.toast, layout: m.layout && { W: m.layout.W, H: m.layout.H, k: +m.layout.k.toFixed(2), viewWorldW: Math.round(m.layout.viewWorldW), bike: m.layout.bike, controlsTop: Math.round(m.layout.controlsTop) } }));
      checkNoTapar('pista' + (track + 1) + ' ' + tag + ' salida', m);
      await shot('0' + (track + 1) + '_pista' + (track + 1) + '_' + tag + '_salida.png');
    }
  }

  // --- Peor caso: combo en el aire + 5 callouts + toast largo, vertical y horizontal
  for (const [tag, w, h, dsf] of [['vertical', 390, 844, 3], ['horizontal', 844, 390, 3], ['escritorio', 1280, 720, 1]]) {
    await viewport(w, h, dsf);
    await ev(`(() => { CAMION_QA.start('motocross', 1, true);
      CAMION_QA.crossStep(240, { gasHeld: true, right: true });
      const c = CAMION_QA.cross; c.P.grounded=false; c.P.y = c.track.groundY(c.P.x) + 190; c.P.airPts = 640; c.P.airMult = 3;
      c.P.airTricks = ['backflip','superman','whip'];
      for (const s of ['¡ATERRIZAJE PERFECTO! +1280','CHECKPOINT 2','¡IMPULSO TURBO!','CABALLITO +45','¡DESAFÍO COMPLETADO! +800']) c.pushCallout(s, '#ffe588', true);
      CAMION_QA.ui.toast('AVISO LARGO DE PRUEBA QUE NO DEBE TAPAR LA MOTO NI LOS CONTROLES NI EL DESAFÍO', 3, 6);
      CAMION_QA.crossDraw(); return true; })()`);
    await sleep(350);
    const m = await ev(MEASURE);
    console.log('peor caso', tag, JSON.stringify({ banner: m.banner, toast: m.toast, callouts: m.cross && m.cross.callouts, layout: m.layout }));
    checkNoTapar('peor caso ' + tag, m, { sinBanner: true });
    await shot('05_peor_caso_' + tag + '.png');
  }

  // --- Giro a mitad de partida: vertical -> horizontal -> vertical, sin reinicio
  await viewport(390, 844, 3);
  await ev(`CAMION_QA.start('motocross', 0, true); CAMION_QA.crossStep(200, { gasHeld: true, right: true }); CAMION_QA.crossDraw(); true`);
  await sleep(400);
  const antes = await ev(MEASURE);
  await shot('06_giro_antes_vertical.png');
  await viewport(844, 390, 3);
  await ev(`window.dispatchEvent(new Event('orientationchange')); CAMION_QA.crossStep(2, { gasHeld: true, right: true }); CAMION_QA.crossDraw(); true`);
  await sleep(320);
  const girado = await ev(MEASURE);
  await shot('06_giro_horizontal.png');
  await viewport(390, 844, 3);
  await ev(`window.dispatchEvent(new Event('orientationchange')); CAMION_QA.crossStep(2, { gasHeld: true, right: true }); CAMION_QA.crossDraw(); true`);
  await sleep(320);
  const vuelta = await ev(MEASURE);
  await shot('06_giro_vuelta_vertical.png');
  console.log('giro', JSON.stringify({ antes: antes.cross, girado: girado.cross, vuelta: vuelta.cross }));
  umbral('giro: la partida sigue (sin reinicio)', girado.cross.state === 'playing' && girado.cross.x >= antes.cross.x &&
    vuelta.cross.x >= girado.cross.x && vuelta.cross.t >= antes.cross.t,
    JSON.stringify({ antes: antes.cross, girado: girado.cross, vuelta: vuelta.cross }));
  checkNoTapar('giro horizontal', girado, { sinBanner: true });
  checkNoTapar('giro vuelta vertical', vuelta, { sinBanner: true });

  // --- Caída y meta/resultados en horizontal
  await viewport(844, 390, 3);
  await ev(`CAMION_QA.start('motocross', 2, true); CAMION_QA.crossStep(160, { gasHeld: true, right: true });
    CAMION_QA.cross.triggerCrash('flip'); CAMION_QA.crossStep(3, {}); CAMION_QA.crossDraw(); true`);
  await sleep(400);
  await shot('07_caida_horizontal.png');
  await ev(`(() => { const c = CAMION_QA.cross; for (let i = 0; i < 400 && (c.state !== 'playing' || c.P.crashT > 0); i++) CAMION_QA.crossStep(1, {});
    c.P.x = c.track.length - 30; c.P.y = c.track.groundY(c.P.x); c.P.vx = 500; c.P.vy = 0; c.P.grounded = true; c.P.angle = c.track.slopeAngle(c.P.x); c.P.angVel = 0;
    CAMION_QA.crossStep(30, { gasHeld: true, right: true }); return c.state; })()`);
  await sleep(700);
  const res = await ev(`(() => { const p=document.querySelector('.panel:not([hidden])'); const r=p&&p.getBoundingClientRect();
    return { panel: p && p.id, crossState: CAMION_QA.cross && CAMION_QA.cross.state, crossX: CAMION_QA.cross && Math.round(CAMION_QA.cross.P.x), rect: r && {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),bottom:Math.round(r.bottom)}, vh: innerHeight }; })()`);
  console.log('resultados', JSON.stringify(res));
  umbral('resultados Cross visibles dentro de pantalla', !!res.rect && res.rect.bottom <= res.vh + 2, JSON.stringify(res));
  await shot('07_meta_resultados_horizontal.png');

  // --- Plataformas: banner de entrada en vertical no tapa HUD ni controles
  await viewport(390, 844, 3);
  await ev(`CAMION_QA.start(0, 0, true); CAMION_QA.step(50, { right: true }); CAMION_QA.draw(); true`);
  await sleep(320);
  const plat = await ev(MEASURE);
  console.log('plataformas vertical', JSON.stringify({ banner: plat.banner, toast: plat.toast, hudL: plat.hudL, hudR: plat.hudR }));
  for (const [a, b] of [['banner', 'hudL'], ['banner', 'hudR'], ['banner', 'toast'], ['toast', 'hudL'], ['toast', 'hudR']])
    umbral('plataformas vertical: ' + a + ' no tapa ' + b, !overlap(plat[a], plat[b]), JSON.stringify({ [a]: plat[a], [b]: plat[b] }));
  for (const t of plat.touch) umbral('plataformas vertical: banner no tapa control ' + t.id, !overlap(plat.banner, t), JSON.stringify(t));
  await shot('08_plataformas_vertical_salida.png');

  // --- Pausa en horizontal corta
  await viewport(740, 360, 2);
  await ev(`CAMION_QA.start('motocross', 0, true); CAMION_QA.crossStep(120, { gasHeld: true, right: true }); CAMION_QA.togglePause(); true`);
  await sleep(320);
  const pausa = await ev(`(() => { const p=document.getElementById('pausePanel'); const r=p.getBoundingClientRect();
    return { hidden: p.hidden, rect:{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),bottom:Math.round(r.bottom),right:Math.round(r.right)}, vw:innerWidth, vh:innerHeight }; })()`);
  console.log('pausa', JSON.stringify(pausa));
  umbral('pausa horizontal corta dentro de pantalla', !pausa.hidden && pausa.rect.bottom <= pausa.vh + 2 && pausa.rect.right <= pausa.vw + 2, JSON.stringify(pausa));
  await shot('09_pausa_horizontal.png');

  umbral('0 errores JS', errors.length === 0, errors.slice(0, 5).join(' | ') || 'sin errores');
  console.log(fallos.length ? ('FALLOS ' + fallos.length + ':\n' + fallos.join('\n')) : 'QA V83 OK');
  chrome.kill();
  process.exit(fallos.length ? 1 : 0);
})().catch((e) => { console.error('QA V83 error', e); chrome.kill(); process.exit(2); });
