// Mide en Chromium real el "tirón" al caminar con Velocidad del combate 80 %: cuánto avanza el luchador DIBUJADO en cada
// cuadro de pantalla (lo que ve el jugador). Sin suavizado, a 48 pasos/s en 60 Hz, ~1 de cada 5 cuadros repite posición.
// A/B en la misma partida: G.smooth=false (como la 7.ª entrega) contra G.smooth=true (8.ª). También: a 100 % el suavizado
// queda apagado (nada cambia) y el reloj del dibujo (timeK) = velocidad. Sin errores de consola.
// Uso: node suavizado_navegador.mjs <raíz del juego> <carpeta de salida> [puerto]
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3]), PORT = +(process.argv[4] || 8796), BASE = `http://127.0.0.1:${PORT}`;
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() { for (let i = 0; i < 100; i++) { const ok = await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false))); if (ok) return true; await wait(200); } return false; }
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
let browser, fails = 0; const errs = [], out = [];
const log = (s) => { console.log(s); out.push(s); };
const ok = (c, m) => { log((c ? 'OK   ' : 'FALLA') + ' ' + m); if (!c) fails++; };
try {
  if (!(await up())) throw new Error('server.mjs no respondió');
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('console', (m) => { if (m.type() === 'error' && !/GL Driver/.test(m.text())) errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__READY === true, null, { timeout: 90000 });
  const start = async (speed) => {
    await page.evaluate((sp) => { window.PGStore.set('gameSpeed', sp); const G = window.__PGGAME, fe = G.fe;
      if (G.running && G.fe && G.fe.quit) {}
      Object.assign(fe.sel, { mode: 'versus', p1: 'tobi', p2: 'calavera', trajes: null, stage: null, tag: null, track: null, mods: null }); fe._startMatch(); }, speed);
    await page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.match.phase === 'fight'; }, null, { timeout: 60000 });
    return page.evaluate(() => { const G = window.__PGGAME; return { speed: G.speed, smooth: G.smooth, timeK: G.render.timeK, stepMs: G.stepMs }; });
  };
  // camina a la derecha 1.6 s y guarda la x DIBUJADA de J1 en cada cuadro de pantalla (después de cada render)
  const walk = (smooth) => page.evaluate(async (sm) => {
    const G = window.__PGGAME, M = G.match, [f, o] = M.fighters;
    const B = () => ({ x: 0, down: false, up: false, block: false, upPress: false, punchPress: false, kickPress: false, specialPress: false, superPress: false });
    f.x = 220; o.x = 1000; f.hp = f.maxHp; o.hp = o.maxHp; M.timer = 99 * 60;
    G.p2ctl = { held: {}, snapshot: () => B() }; G.p1ctl = { held: {}, snapshot: () => B() };
    G.smooth = sm; const ren = G.render, orig = ren.render, xs = [], ts = [], simx = [];
    await new Promise((r) => setTimeout(r, 400));
    G.p1ctl = { held: {}, snapshot: () => Object.assign(B(), { x: 1 }) };
    await new Promise((r) => setTimeout(r, 250));   // ya caminando
    // la x que LEE la simulación (dentro del paso, fuera del dibujo): si no se restaurara, quedarían valores intermedios
    G.p1ctl = { held: {}, snapshot: () => { simx.push(G.match.fighters[0].x); return Object.assign(B(), { x: 1 }); } };
    ren.render = function (m) { orig.call(this, m); xs.push(this.sprites[0].x); ts.push(G.last); };   // G.last = hora del cuadro (rAF)
    await new Promise((r) => setTimeout(r, 1600));
    ren.render = orig; G.p1ctl = { held: {}, snapshot: () => B() };
    const dx = xs.slice(1).map((x, i) => x - xs[i]), pos = dx.filter((d) => d > 0.01);
    const mean = dx.reduce((a, b) => a + b, 0) / dx.length, sd = Math.sqrt(dx.reduce((a, b) => a + (b - mean) ** 2, 0) / dx.length);
    // velocidad DIBUJADA por cuadro = avance / tiempo real del cuadro (el navegador sin pantalla no pinta a 60 Hz parejos)
    const v = dx.map((d, i) => d / Math.max(1, ts[i + 1] - ts[i])), vm = v.reduce((a, b) => a + b, 0) / v.length,
      vsd = Math.sqrt(v.reduce((a, b) => a + (b - vm) ** 2, 0) / v.length);
    const fdt = ts.slice(1).map((t, i) => t - ts[i]);
    const sd2 = simx.slice(1).map((x, i) => x - simx[i]).filter((d) => d > 1e-9), simSteps = new Set(sd2.map((d) => d.toFixed(9)));
    return { frames: xs.length, zeros: dx.length - pos.length, zeroFrac: (dx.length - pos.length) / dx.length, mean, cv: sd / mean, vcv: vsd / vm, vmean: vm * 1000,
      fdtMin: Math.min(...fdt), fdtMax: Math.max(...fdt), simN: sd2.length, simSteps: [...simSteps],
      minDx: Math.min(...dx), maxDx: Math.max(...dx) };
  }, smooth);

  const s80 = await start('80');
  ok(s80.speed === 0.8 && s80.smooth === true && s80.timeK === 0.8, `80 %: G.speed=${s80.speed}, suavizado=${s80.smooth}, reloj del dibujo timeK=${s80.timeK}`);
  const A = await walk(false), Bm = await walk(true), A2 = await walk(false), B2 = await walk(true);
  const fmt = (r) => `${r.frames} cuadros · quietos ${r.zeros} (${(r.zeroFrac * 100).toFixed(1)} %) · avance medio ${r.mean.toFixed(2)} px · variación del avance ${(r.cv * 100).toFixed(1)} % · velocidad ${r.vmean.toFixed(1)} px/s (variación ${(r.vcv * 100).toFixed(1)} %) · avance min ${r.minDx.toFixed(2)} máx ${r.maxDx.toFixed(2)} · cuadro ${r.fdtMin.toFixed(1)}–${r.fdtMax.toFixed(1)} ms`;
  log('  sin suavizado (como 7.ª entrega): ' + fmt(A)); log('  con suavizado (8.ª entrega):      ' + fmt(Bm));
  log('  repetición sin:  ' + fmt(A2)); log('  repetición con:  ' + fmt(B2));
  ok(A.zeroFrac > 0.1 && A2.zeroFrac > 0.1, `sin suavizado se reproduce el tirón: ${(A.zeroFrac * 100).toFixed(1)} % / ${(A2.zeroFrac * 100).toFixed(1)} % de cuadros sin avanzar (esperado ~20 %)`);
  ok(Bm.simN > 50 && Bm.simSteps.length === 1 && B2.simSteps.length === 1 && A.simSteps.length === 1 && Bm.simSteps[0] === A.simSteps[0],
    `la simulación nunca ve una posición mezclada: en ${Bm.simN} pasos avanza siempre ${Bm.simSteps.join(", ")} px (igual que sin suavizado)`);
  ok(Bm.zeroFrac < 0.03 && B2.zeroFrac < 0.03, `con suavizado casi ningún cuadro se queda quieto: ${(Bm.zeroFrac * 100).toFixed(1)} % / ${(B2.zeroFrac * 100).toFixed(1)} %`);
  ok(Bm.vcv < A.vcv / 2 && B2.vcv < A2.vcv / 2, `velocidad dibujada pareja (avance ÷ tiempo del cuadro): variación ${(A.vcv * 100).toFixed(0)} % / ${(A2.vcv * 100).toFixed(0)} % → ${(Bm.vcv * 100).toFixed(0)} % / ${(B2.vcv * 100).toFixed(0)} %`);
  ok(Math.abs(Bm.vmean - A.vmean) / A.vmean < 0.03 && Math.abs(B2.vmean - A2.vmean) / A2.vmean < 0.03,
    `misma velocidad de caminar dibujada sin/con suavizado (${A.vmean.toFixed(1)} / ${Bm.vmean.toFixed(1)} px/s; 2.24 px por paso × 48 pasos/s = 107.5): no adelanta ni frena`);

  // SALTO: J1 salta una y otra vez; cuadros en el aire en que la y DIBUJADA no cambia (el tirón vertical)
  const jump = (smooth) => page.evaluate(async (sm) => {
    const G = window.__PGGAME, M = G.match, [f, o] = M.fighters;
    const B = () => ({ x: 0, down: false, up: false, block: false, upPress: false, punchPress: false, kickPress: false, specialPress: false, superPress: false });
    f.x = 300; o.x = 1000; f.hp = f.maxHp; o.hp = o.maxHp; M.timer = 99 * 60; G.p2ctl = { held: {}, snapshot: () => B() };
    G.smooth = sm; const ren = G.render, orig = ren.render, ys = [];
    G.p1ctl = { held: {}, snapshot: () => Object.assign(B(), { up: true, upPress: true }) };
    ren.render = function (m) { orig.call(this, m); ys.push([this.sprites[0].y, m.fighters[0].grounded ? 1 : 0]); };
    await new Promise((r) => setTimeout(r, 2500));
    ren.render = orig; G.p1ctl = { held: {}, snapshot: () => B() };
    let air = 0, still = 0; for (let i = 1; i < ys.length; i++){ if (ys[i][1] || ys[i - 1][1]) continue; air++; if (Math.abs(ys[i][0] - ys[i - 1][0]) < 0.01) still++; }
    return { air, still, frac: air ? still / air : 1 };
  }, smooth);
  const J0 = await jump(false), J1 = await jump(true);
  log(`  salto sin suavizado: ${J0.still} de ${J0.air} cuadros en el aire sin moverse (${(J0.frac * 100).toFixed(1)} %)`);
  log(`  salto con suavizado: ${J1.still} de ${J1.air} cuadros en el aire sin moverse (${(J1.frac * 100).toFixed(1)} %)`);
  ok(J0.air > 30 && J1.air > 30 && J0.frac > 0.1 && J1.frac < 0.03, `salto: cuadros congelados en el aire ${(J0.frac * 100).toFixed(1)} % → ${(J1.frac * 100).toFixed(1)} %`);

  const s100 = await start('100');
  ok(s100.speed === 1 && s100.smooth === false && s100.timeK === 1, `100 %: suavizado apagado (${s100.smooth}) y timeK=${s100.timeK}: el dibujo es el de siempre`);
  const C = await walk(false);
  log('  100 % (referencia, sin suavizado): ' + fmt(C));
  const ratio = ((Bm.vmean + B2.vmean) / 2) / C.vmean;
  ok(Math.abs(ratio - 0.8) < 0.03, `velocidad dibujada 80 % ÷ 100 % = ${ratio.toFixed(3)} (esperado 0.800): el suavizado no cambia el ritmo`);
  ok(errs.length === 0, `consola limpia (${errs.length} errores)` + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { ok(false, 'excepción: ' + (e && e.stack || e)); }
finally { if (browser) await browser.close(); server.kill(); }
log(fails ? `FALLÓ (${fails})` : 'TODO OK — suavizado a 80 % medido en Chromium');
fs.writeFileSync(path.join(OUT, 'suavizado_navegador.txt'), out.join('\n') + '\n');
process.exit(fails ? 1 : 0);
