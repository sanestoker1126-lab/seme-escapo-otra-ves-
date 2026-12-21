// Mide en Chromium real la "Velocidad del combate": pasos de simulación por segundo REAL con 80 % (de fábrica), 90 % y
// 100 %; que la opción aparece en Opciones › Partida; y que en una cadena de golpes conectados NO sale el número de golpes
// encima del rival (sí el contador del costado). Sin errores de consola.
// Uso: node velocidad_navegador.mjs <raíz del juego> <carpeta de salida> [puerto]
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3]), PORT = +(process.argv[4] || 8794), BASE = `http://127.0.0.1:${PORT}`;
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() { for (let i = 0; i < 100; i++) { const ok = await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false))); if (ok) return true; await wait(150); } return false; }
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
let browser, fails = 0; const errs = [];
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + m); if (!c) fails++; };
try {
  if (!(await up())) throw new Error('server.mjs no respondió');
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('console', (m) => { if (m.type() === 'error' && !/GL Driver/.test(m.text())) errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__READY === true, null, { timeout: 90000 });
  ok(await page.evaluate(() => window.PGStore.get('gameSpeed')) === '80', 'PGStore de fábrica: gameSpeed = "80"');
  // opción en Opciones › Partida
  await page.evaluate(() => window.__PGGAME.fe.options(() => {}, 'match')); await wait(300);
  const row = page.locator('.pg-opt', { hasText: 'Velocidad del combate' });
  const labels = await row.locator('.pg-seg button').allTextContents(), on = await row.locator('.pg-seg button.on').allTextContents();
  ok(labels.join('|') === '100 %|90 %|80 %' && on.join('|') === '80 %', `Opciones › Partida › Velocidad del combate: ${labels.join(' / ')}; marcado ${on.join(',')}`);
  await page.screenshot({ path: path.join(OUT, 'opcion_velocidad.png') });
  const start = async () => {
    await page.evaluate(() => { const fe = window.__PGGAME.fe; Object.assign(fe.sel, { mode: 'versus', p1: 'tobi', p2: 'calavera', trajes: null, stage: null, tag: null, track: null, mods: null }); fe._startMatch(); });
    await page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.running && G.match.phase === 'fight'; }, null, { timeout: 90000 });
    await page.evaluate(() => { const G = window.__PGGAME, B = () => ({ x: 0, down: false, up: false, block: false, upPress: false, punchPress: false, kickPress: false, specialPress: false, superPress: false });
      window.__q = []; G.p1ctl = { held: {}, snapshot: () => Object.assign(B(), window.__q.shift() || {}) }; G.p2ctl = { held: {}, snapshot: () => B() }; window.__B = B; });
  };
  // pasos por segundo real: cuadros de simulación avanzados en ~4 s de reloj real (dos ventanas)
  const rate = () => page.evaluate(async () => { const G = window.__PGGAME, r = [];
    for (let k = 0; k < 2; k++){ const f0 = G.match.frame, t0 = performance.now(); await new Promise(res => setTimeout(res, 2000)); r.push((G.match.frame - f0) / ((performance.now() - t0) / 1000)); }
    return { r, speed: G.speed, stepMs: G.stepMs }; });
  const res = {};
  const hayOpcion = labels.length > 0;   // en una versión sin la opción (control) se salta la medición
  if (hayOpcion) for (const [val, lab, exp] of [['80', '80 %', 48], ['90', '90 %', 54], ['100', '100 %', 60]]){
    await page.evaluate(() => window.__PGGAME.fe.options(() => {}, 'match')); await wait(250);
    await page.locator('.pg-opt', { hasText: 'Velocidad del combate' }).locator('.pg-seg button', { hasText: lab }).click();
    const st = await page.evaluate(() => window.PGStore.get('gameSpeed'));
    await start();
    const R = await rate(); res[val] = R;
    const avg = (R.r[0] + R.r[1]) / 2;
    ok(st === val && Math.abs(avg - exp) / exp < 0.06 && Math.abs(R.speed - exp / 60) < 1e-9,
      `${lab}: guarda "${st}", G.speed ${R.speed}, paso ${R.stepMs.toFixed(2)} ms → ${R.r.map(x => x.toFixed(1)).join(' / ')} pasos por segundo real (esperado ${exp} ±6 %)`);
  }
  const ratio = hayOpcion ? ((res['80'].r[0] + res['80'].r[1]) / (res['100'].r[0] + res['100'].r[1])) : NaN;
  ok(Math.abs(ratio - 0.8) < 0.04, `80 % contra 100 % medidos en la misma corrida: ×${ratio.toFixed(3)} (esperado 0.8)`);
  // de vuelta a 80 % y una cadena de golpes: sin número encima del rival
  if (hayOpcion){ await page.evaluate(() => window.__PGGAME.fe.options(() => {}, 'match')); await wait(250);
    await page.locator('.pg-opt', { hasText: 'Velocidad del combate' }).locator('.pg-seg button', { hasText: '80 %' }).click(); }
  await start();
  await page.evaluate(() => { const M = window.__PGGAME.match, [f, o] = M.fighters; f.x = 440; o.x = 500; f.hp = f.maxHp; o.hp = o.maxHp; });
  // ruta real de tools/tobi_combo_test.mjs: Puño y, al hacer contacto, Patada (2 golpes). Se repite 4 veces.
  await page.evaluate(() => { const G = window.__PGGAME, B = window.__B; let fase = 0, n = 0, espera = 0;
    G.p1ctl = { held: {}, snapshot(){ const M = G.match, [f, o] = M.fighters, i = B();
      if (fase === 0){ if (espera > 0){ espera--; return i; } if (f.state === 'IDLE' && o.state === 'IDLE'){ f.x = 440; o.x = 500; o.hp = o.maxHp; fase = 1; i.punchPress = true; } return i; }
      if (fase === 1){ if (f.move === 'punch' && f.contact){ i.kickPress = true; fase = 2; } return i; }
      if (f.state === 'IDLE' && o.state === 'IDLE'){ fase = 0; espera = 30; n++; if (n >= 4) fase = 9; }
      return i; } }; });
  let maxCnt = 0, maxCombo = 0, shot = false, hits = 0;
  for (let j = 0; j < 120; j++){
    const s = await page.evaluate(() => { const G = window.__PGGAME, R = G.render, M = G.match;
      return { cnt: R.countLayer.children.filter(b => b.visible).length, combo: Math.max(...M.fighters.map(f => f.comboCount || 0)),
               side: !!(R._comboShow && Math.max(...R._comboShow) > 0), hitFx: (M.fx || []).filter(x => x.t === 'hit' && x.combo).length }; });
    maxCnt = Math.max(maxCnt, s.cnt); maxCombo = Math.max(maxCombo, s.combo); hits += s.hitFx;
    if (!shot && s.combo >= 2 && s.side){ await page.screenshot({ path: path.join(OUT, 'combo_sin_numero.png') }); shot = true; }
    await wait(50);
  }
  ok(hits > 0 && maxCombo >= 2, `golpes conectados (la vida del rival se restablece en cada intento), eventos de golpe con conteo vistos ${hits}, combo máximo ${maxCombo}`);
  ok(maxCnt === 0, `ningún número de golpes encima del rival (máximo visible: ${maxCnt}; antes salía uno por golpe conectado)`);
  ok(shot, 'el contador del costado sí aparece (captura combo_sin_numero.png)');
  ok(errs.length === 0, 'sin errores de consola ni excepciones' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { console.log('FALLA ' + e.message); fails++; }
finally { if (browser) await browser.close(); server.kill(); }
console.log(fails ? `FALLÓ (${fails})` : 'TODO OK');
process.exit(fails ? 1 : 0);
