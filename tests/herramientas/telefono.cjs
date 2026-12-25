/* Abre el juego de cualquier copia del proyecto como lo abriría un teléfono Android. Lo usan velocidad.cjs y capturas.cjs.
   No abre puertos ni sale a internet: los archivos se sirven con rutas de Playwright. */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const RAIZ = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
/* `medio`: la pantalla de las capturas en que salían los cuadritos (diciembre de 2026). `baja`: 1600 × 720 y 2 GB, lo típico de gama baja.
   `freno`: cuántas veces más lento va el hilo del juego. No imita a un teléfono en particular: sirve para comparar una versión con otra. */
const TELEFONOS = { medio: { viewport: { width: 919, height: 432 }, dsf: 2.5, mem: 8, freno: 3 }, baja: { viewport: { width: 800, height: 360 }, dsf: 2, mem: 2, freno: 6 } };

async function abrir(browser, arbol, { tel = 'medio', query = '?qa=1', pagina = 'Se_Me_Fue_El_Camion.html', guardado = {}, listo = null, frenoAlAbrir = 0 } = {}) {
  const T = TELEFONOS[tel]; if (!T) throw new Error('teléfono desconocido: ' + tel + ' (hay ' + Object.keys(TELEFONOS).join(', ') + ')');
  const R = path.resolve(arbol || RAIZ); if (!fs.existsSync(path.join(R, pagina))) throw new Error('ahí no está el juego: ' + R);
  const ctx = await browser.newContext({ viewport: T.viewport, deviceScaleFactor: T.dsf, hasTouch: true, isMobile: true, serviceWorkers: 'block',
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Telefono; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/' + browser.version().split('.')[0] + '.0.0.0 Mobile Safari/537.36' });
  const faltan = new Set();
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url()); if (u.protocol === 'data:' || u.protocol === 'blob:') return route.continue();
    const f = path.join(R, decodeURIComponent(u.pathname));
    if (u.host !== 'juego.local' || !f.startsWith(R + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { faltan.add(u.host === 'juego.local' ? u.pathname : u.href.slice(0, 90)); return route.fulfill({ status: 404, body: '' }); }
    return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' } });
  });
  await ctx.addInitScript(({ mem, g }) => { Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => mem, configurable: true }); try { for (const k in g) localStorage.setItem(k, g[k]); } catch (e) { /* about:blank */ } }, { mem: T.mem, g: guardado });
  const page = await ctx.newPage(); page.errores = []; page.faltan = faltan;
  page.on('pageerror', (e) => page.errores.push(String(e && e.message || e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') page.errores.push(m.text().slice(0, 200)); });
  const cdp = await ctx.newCDPSession(page); page.frena = (n) => cdp.send('Emulation.setCPUThrottlingRate', { rate: n });
  if (frenoAlAbrir) await page.frena(frenoAlAbrir);
  await page.goto('https://juego.local/' + pagina + query);
  if (listo) { await page.waitForFunction(listo, null, { timeout: 90000 }); return page; }
  if (/puente_grande/.test(pagina)) await page.waitForFunction(() => window.PUENTE_QA && Atlas.ready, null, { timeout: 60000 });
  else await page.waitForFunction(() => window.CAMION_QA && CAMION_QA.G, null, { timeout: 60000 });
  return page;
}
/* Un lugar se escribe misión:tramo (0:0, 1:9, calzada:2, motocross:1, metro_l3:0, huentitan:0), «puente» o «asilo». */
const lugar = (s) => { const [m, t = '0'] = s.split(':'); return { m: /^\d+$/.test(m) ? +m : m, t: +t, puente: m === 'puente' || m === 'asilo', asilo: m === 'asilo', nombre: s }; };
const TODOS = ['0:0', '0:1', '0:2', ...Array.from({ length: 14 }, (_, i) => '1:' + i), '2:0', '2:1', '2:2', '3:0', '4:0', '4:1', '4:2', 'calzada:0', 'calzada:1', 'calzada:2', 'calzada:3', 'calzada:4',
  'motocross:0', 'motocross:1', 'motocross:2', 'huentitan:0', 'metro_l3:0', 'puente', 'asilo'];
/* --clave=valor y lo demás, en orden. */
function argumentos(argv, claves) { const o = {}, resto = []; for (const a of argv) { const m = /^--([a-z]+)=(.*)$/.exec(a); if (!m) { resto.push(a); continue; } if (!claves.includes(m[1])) throw new Error('no conozco --' + m[1] + ' (hay ' + claves.join(', ') + ')'); o[m[1]] = m[2]; } return { o, resto }; }
module.exports = { abrir, chromium, RAIZ, TELEFONOS, TODOS, lugar, argumentos };
