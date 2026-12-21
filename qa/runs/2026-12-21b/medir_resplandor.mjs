// Mide cuánto tapan la pantalla los RESPLANDORES (auras, destellos, partículas aditivas) en Chromium real.
// Uso: node medir_resplandor.mjs <raíz del juego> <carpeta de salida> [puerto]
// Mismo guion de botones en las dos versiones (antes/después): Tobi contra La Tapia (calavera), P2 quieto.
//  · max      : MAX (Puño+Especial) con 1 carga
//  · especial : ↓↘→ + Puño con 1 carga
//  · super    : ↓↘→↓↘→ + Puño con 2 cargas
//  · oculto   : en MAX con la barra llena, ↓↘→↓↘→ + Patada (sale en las dos versiones)
// Por escenario guarda capturas en momentos fijos del movimiento (cuadro del move) y una de referencia SIN efecto
// (mismas posiciones, en guardia). Las métricas se calculan aparte (analizar_resplandor.py).
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3]), PORT = +(process.argv[4] || 8791), BASE = `http://127.0.0.1:${PORT}`;
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() { for (let i = 0; i < 100; i++) { const ok = await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false))); if (ok) return true; await wait(150); } return false; }
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
let browser; const errs = [];
try {
  if (!(await up())) throw new Error('server.mjs no respondió');
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('console', (m) => { if (m.type() === 'error' && !/GL Driver/.test(m.text())) errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__READY === true, null, { timeout: 90000 });
  // guion de botones: G.p1ctl / G.p2ctl reemplazados por colas (el bucle real del juego sigue corriendo a 60 Hz)
  await page.evaluate(() => {
    const G = window.__PGGAME, fe = G.fe;
    Object.assign(fe.sel, { mode: 'versus', p1: 'tobi', p2: 'calavera', trajes: null, stage: null, tag: null, track: null, mods: null });
    fe._startMatch();
    window.__q = []; window.__hold = null;
    const B = () => ({ x: 0, down: false, up: false, block: false, upPress: false, punchPress: false, kickPress: false, specialPress: false, superPress: false });
    window.__mk = B;
  });
  await page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.running && G.match.phase === 'fight'; }, null, { timeout: 90000 });
  await page.evaluate(() => {
    const G = window.__PGGAME, B = window.__mk;
    const ctl = { held: {}, snapshot() { const n = window.__q.shift(); return Object.assign(B(), n || window.__hold || {}); } };
    G.p1ctl = ctl; G.p2ctl = { held: {}, snapshot: () => B() };
  });
  const F = 'window.__PGGAME.match.fighters';
  // deja a los dos quietos, en el centro, a 120 px, vida llena, sin MAX; barra según el escenario
  async function reset(meter, max) {
    await page.evaluate(({ meter, max }) => { const M = window.__PGGAME.match, [f, o] = M.fighters; window.__q.length = 0; window.__hold = null;
      M.timer = 99 * 60; f.hp = f.maxHp; o.hp = o.maxHp; f.x = 420; o.x = 540; f.state = o.state = 'IDLE'; f.move = o.move = null; f.vx = o.vx = 0;
      f.maxMode = max ? 1 : 0; f.maxT = max ? 900 : 0; f.meter = meter; M.projectiles.length = 0; }, { meter, max });
    await wait(900);   // que se apaguen los efectos anteriores
    await page.evaluate(({ meter, max }) => { const [f] = window.__PGGAME.match.fighters; f.meter = meter; f.maxMode = max ? 1 : 0; f.maxT = max ? 900 : 0; }, { meter, max });
  }
  const shot = async (name) => { await page.screenshot({ path: path.join(OUT, name + '.png') }); };
  const QCF = [{ down: true }, { down: true, x: 1 }, { x: 1 }], QCF2 = [...QCF, ...QCF];
  const sc = [
    { id: 'max', meter: 100, max: false, seq: [{ punchPress: true, specialPress: true }], at: [{ st: 'MAXACT', k: [2, 8, 14] }] },
    { id: 'especial', meter: 100, max: false, seq: [...QCF.slice(0, 2), { x: 1, punchPress: true }], move: 'fireball', k: [4, 10, 18] },
    { id: 'super', meter: 200, max: false, seq: [...QCF2.slice(0, 5), { x: 1, punchPress: true }], move: 'super', k: [2, 12, 26, 40] },
    { id: 'oculto', meter: 300, max: true, seq: [...QCF2.slice(0, 5), { x: 1, kickPress: true }], move: 'dm_oculto', k: [2, 12, 26, 40, 60] }
  ];
  const res = {};
  for (const s of sc) {
    await reset(s.meter, s.max);
    // referencia: mismas posiciones, sin efecto del movimiento (con el aura de MAX si el escenario la tiene)
    await shot(`${s.id}_ref`);
    await page.evaluate((seq) => { window.__q.push(...seq.map((x) => (x.x ? Object.assign({}, x, { x: x.x * window.__PGGAME.match.fighters[0].facing }) : x))); }, s.seq);
    const got = [];
    for (const k of (s.k || s.at[0].k)) {
      try {
        if (s.move) await page.waitForFunction(({ mv, k }) => { const f = window.__PGGAME.match.fighters[0]; return f.move === mv && (f.moveFrame | 0) >= k || (f.move === mv && f.clipTime >= k); }, { mv: s.move, k }, { timeout: 8000, polling: 'raf' });
        else await page.waitForFunction(({ st, k }) => { const f = window.__PGGAME.match.fighters[0]; return (f.state === st && f.stateFrame >= k) || (f.maxMode && f.state !== st && k > 0); }, { st: s.at[0].st, k }, { timeout: 8000, polling: 'raf' });
        const info = await page.evaluate(() => { const f = window.__PGGAME.match.fighters[0], M = window.__PGGAME.match; return { move: f.move, state: f.state, mf: f.moveFrame | 0, ct: f.clipTime, frame: M.frame, flash: M.hitFlash }; });
        await shot(`${s.id}_k${k}`); got.push({ k, ...info });
      } catch (e) { got.push({ k, error: e.message.split('\n')[0] }); }
    }
    res[s.id] = got;
  }
  fs.writeFileSync(path.join(OUT, 'capturas.json'), JSON.stringify({ root: ROOT, res, errores: errs }, null, 1));
  console.log(JSON.stringify(res)); console.log('errores de consola:', errs.length ? errs.join(' | ') : 'ninguno');
} finally { if (browser) await browser.close(); server.kill(); }
