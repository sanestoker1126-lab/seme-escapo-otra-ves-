// Comprueba en Chromium real la opción Opciones › Pantalla › "Resplandores": se ve, de fábrica marca "Bajos", guarda
// full/low/min y la partida siguiente la usa (G.render.glowK, partículas y pantalla). Sin errores de consola.
// Uso: node opcion_resplandores.mjs <raíz del juego> <carpeta de salida> [puerto]
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3]), PORT = +(process.argv[4] || 8793), BASE = `http://127.0.0.1:${PORT}`;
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
  const stored0 = await page.evaluate(() => window.PGStore.get('glow'));
  ok(stored0 === 'low', `PGStore de fábrica: glow = ${JSON.stringify(stored0)}`);
  // pantalla de Opciones › Pantalla
  await page.evaluate(() => window.__PGGAME.fe.options(() => {}, 'screen'));
  await wait(400);
  const row = page.locator('.pg-opt', { hasText: 'Resplandores' });
  ok(await row.count() === 1, 'la fila "Resplandores" aparece en Opciones › Pantalla');
  const labels = await row.locator('.pg-seg button').allTextContents();
  const on = await row.locator('.pg-seg button.on').allTextContents();
  ok(labels.join('|') === 'Normales|Bajos|Mínimos' && on.join('|') === 'Bajos', `botones ${labels.join(' / ')}; marcado: ${on.join(',')}`);
  await page.screenshot({ path: path.join(OUT, 'opcion_resplandores.png') });
  const startMatch = async () => {
    await page.evaluate(() => { const fe = window.__PGGAME.fe; Object.assign(fe.sel, { mode: 'versus', p1: 'tobi', p2: 'calavera', trajes: null, stage: null, tag: null, track: null, mods: null }); fe._startMatch(); });
    await page.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.running && G.render; }, null, { timeout: 90000 });
    return page.evaluate(() => { const R = window.__PGGAME.render; return { k: R.glowK, part: R.fxPart && R.fxPart.glowK, scr: R.fxScreen && R.fxScreen.glowK }; });
  };
  const exp = { Normales: ['full', 1], Bajos: ['low', 0.6], Mínimos: ['min', 0.3] };
  for (const name of ['Mínimos', 'Normales', 'Bajos']){
    await page.evaluate(() => window.__PGGAME.fe.options(() => {}, 'screen'));
    await wait(250);
    await page.locator('.pg-opt', { hasText: 'Resplandores' }).locator('.pg-seg button', { hasText: name }).click();
    const st = await page.evaluate(() => window.PGStore.get('glow'));
    const r = await startMatch();
    ok(st === exp[name][0] && r.k === exp[name][1] && r.part === exp[name][1] && r.scr === exp[name][1],
      `${name}: guarda "${st}" y la partida usa glowK ${r.k} (partículas ${r.part}, pantalla ${r.scr})`);
    await wait(1500);
  }
  ok(errs.length === 0, 'sin errores de consola ni excepciones' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { console.log('FALLA ' + e.message); fails++; }
finally { if (browser) await browser.close(); server.kill(); }
console.log(fails ? `FALLÓ (${fails})` : 'TODO OK');
process.exit(fails ? 1 : 0);
