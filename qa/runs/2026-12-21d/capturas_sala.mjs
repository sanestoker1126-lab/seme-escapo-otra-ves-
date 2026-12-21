// Capturas para revisar a ojo: la sala del Reto Bluetooth con el aviso (invitado sin «Velocidad del combate») y la ayuda
// nueva de Opciones › Partida › Velocidad del combate. Uso: [VW=780 VH=360 SUF=_telefono] node capturas_sala.mjs <raíz> <carpeta> [puerto]
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(process.argv[2]), OUT = path.resolve(process.argv[3]), PORT = +(process.argv[4] || 8799), BASE = `http://127.0.0.1:${PORT}`;
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() { for (let i = 0; i < 100; i++) { const ok = await new Promise((r) => http.get(BASE + '/game.html', (s) => { s.resume(); r(s.statusCode === 200); }).on('error', () => r(false))); if (ok) return true; await wait(200); } return false; }
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
let browser; const errs = [];
try {
  if (!(await up())) throw new Error('server.mjs no respondió');
  browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: +(process.env.VW||960), height: +(process.env.VH||540) }, deviceScaleFactor: 2 });
  const open = async () => { const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/GL Driver/.test(m.text())) errs.push(m.text()); });
    await p.goto(BASE + '/game.html?net=test', { waitUntil: 'load', timeout: 90000 }); await p.waitForFunction(() => window.__READY === true, null, { timeout: 90000 }); return p; };
  const A = await open(), B = await open();
  await B.evaluate(() => { const s = window.PGNet.send; window.PGNet.send = (o) => { if (o && 'sp' in o){ o = Object.assign({}, o); delete o.sp; } return s(o); }; });
  for (const p of [A, B]) await p.evaluate(() => window.__PGGAME.fe.netMenu());
  await A.click('#n-host'); await wait(300); await B.click('#n-scan'); await B.waitForSelector('.pg-netdev button'); await B.click('.pg-netdev button');
  await A.waitForFunction(() => window.__PGGAME.fe._scene === 'netlobby'); await wait(1500);
  await A.screenshot({ path: path.join(OUT, 'sala_aviso_100' + (process.env.SUF||'') + '.jpg'), type: 'jpeg', quality: 82 });
  await A.evaluate(() => window.PGNet._native('line', JSON.stringify({ t: 'hello', v: 2 }))); await wait(400);
  await A.screenshot({ path: path.join(OUT, 'sala_aviso_version' + (process.env.SUF||'') + '.jpg'), type: 'jpeg', quality: 82 });
  const C = await ctx.newPage(); await C.goto(BASE + '/game.html', { waitUntil: 'load', timeout: 90000 }); await C.waitForFunction(() => window.__READY === true, null, { timeout: 90000 });
  await C.evaluate(() => window.__PGGAME.fe.options(() => {}, 'match')); await wait(400);
  const t = await C.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => /Velocidad del combate/.test(e.textContent) && e.children.length < 3); if (el) el.scrollIntoView({ block: 'center' }); return !!el; });
  await wait(300); await C.screenshot({ path: path.join(OUT, 'opcion_velocidad_ayuda' + (process.env.SUF||'') + '.jpg'), type: 'jpeg', quality: 82 });
  console.log('capturas listas; opción encontrada: ' + t + '; errores de consola: ' + errs.length + (errs.length ? ' · ' + errs.join(' | ') : ''));
} finally { if (browser) await browser.close(); server.kill(); }
