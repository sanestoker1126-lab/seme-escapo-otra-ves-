/* ¡Se me fue el camión! — actualización y juego sin conexión en Chromium (V116.1.1). Tarda cerca de un minuto.
   Uso:  node tests/navegador_actualizacion.js [carpeta de una versión anterior]      (necesita Playwright con Chromium)
   Cuida que quien ya tenía el juego reciba TODO lo nuevo: el servidor de INICIAR_JUEGO no manda Cache-Control y el
   navegador puede guardar por días la copia vieja de una imagen. Pasos:
   1. instala una versión anterior (la carpeta dada o, sin ella, este mismo juego con un dibujo y una versión cambiados);
   2. el servidor pasa a esta versión y la página se vuelve a abrir;
   3. compara, byte por byte, cada archivo guardado contra el de esta carpeta;
   4. apaga el servidor y abre el juego y Puente Grande sin conexión.
   Abre un puerto libre solo en 127.0.0.1. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), ANTES = process.argv[2] ? path.resolve(process.argv[2]) : null;
const DIBUJO = 'assets/puente_grande/enemies/atlas_enem2.webp';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let ok = 0, bad = 0, nueva = false;
function check(cond, msg) { if (cond) { ok++; console.log('✓ ' + msg); } else { bad++; console.log('✗ ' + msg); } }

function leer(raiz, rel) {
  const f = path.join(raiz, rel);
  return f.startsWith(raiz + path.sep) && fs.existsSync(f) && !fs.statSync(f).isDirectory() ? fs.readFileSync(f) : null;
}
const actual = (rel) => leer(ROOT, rel);
function anterior(rel) {
  if (ANTES) return leer(ANTES, rel);
  const b = actual(rel);
  if (b && rel === 'sw.js') return Buffer.from(b.toString('utf8').replace(/(const CACHE = CACHE_PREFIX \+ ')[^']+'/, "$1anterior'"));
  if (b && rel === DIBUJO) return Buffer.concat([b, Buffer.from('viejo')]);
  return b;
}
const VIEJA = new Date(Date.now() - 40 * 864e5).toUTCString(), HOY = new Date().toUTCString();
const servidor = http.createServer((pide, da) => {   // como «python -m http.server»: Last-Modified y sin Cache-Control
  const rel = decodeURIComponent(pide.url.split('?')[0]).slice(1) || 'index.html', a = anterior(rel), b = nueva ? actual(rel) : a;
  if (!b) return da.writeHead(404).end();
  const fecha = nueva && !(a && a.equals(b)) ? HOY : VIEJA;
  if (pide.headers['if-modified-since'] === fecha) return da.writeHead(304, { 'last-modified': fecha }).end();
  da.writeHead(200, { 'content-type': MIME[path.extname(rel).toLowerCase()] || 'application/octet-stream', 'last-modified': fecha }).end(b);
});

/* Espera a que quede una sola caché del juego, distinta de `previa`, con su instalación terminada. */
async function instalada(page, previa) {
  const fin = Date.now() + 240000;
  while (Date.now() < fin) {
    const r = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      return { claves: (await caches.keys()).filter((k) => k.startsWith('camion-web:')), lista: !!(reg && reg.active && reg.active.state === 'activated' && !reg.installing && !reg.waiting) };
    }).catch(() => null);   // la página puede estar recargándose
    if (r && r.lista && r.claves.length === 1 && r.claves[0] !== previa) return r.claves[0];
    await page.waitForTimeout(500);
  }
  throw new Error('la caché no terminó de instalarse');
}
const huellas = (page, clave) => page.evaluate(async (k) => {
  const c = await caches.open(k), out = [];
  for (const q of await c.keys()) {
    const h = await crypto.subtle.digest('SHA-256', await (await c.match(q)).arrayBuffer());
    out.push([new URL(q.url).pathname.slice(1), [...new Uint8Array(h)].map((v) => v.toString(16).padStart(2, '0')).join('')]);
  }
  return out;
}, clave);
const sha = (b) => b && crypto.createHash('sha256').update(b).digest('hex');

(async () => {
  await new Promise((listo) => servidor.listen(0, '127.0.0.1', listo));
  const base = 'http://127.0.0.1:' + servidor.address().port + '/', juego = base + 'Se_Me_Fue_El_Camion.html';
  const sistema = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(fs.existsSync);
  // Perfil en disco, como el de una persona: en uno temporal la caché HTTP es chica, tira la imagen vieja y el error no se ve.
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'camion-actualiza-'));
  const ctx = await chromium.launchPersistentContext(perfil, { viewport: { width: 640, height: 360 },
    ...(sistema ? { executablePath: sistema } : {}), args: ['--disk-cache-size=1073741824', ...(sistema ? ['--no-sandbox'] : [])] });
  try {
    const page = await ctx.newPage(), errores = [];
    page.on('pageerror', (e) => errores.push(String(e && e.message || e)));
    await page.goto(juego);
    const antes = await instalada(page, null), viejos = new Map(await huellas(page, antes));
    check(viejos.size > 300 && (!viejos.has(DIBUJO) || viejos.get(DIBUJO) === sha(anterior(DIBUJO))), 'versión anterior instalada · ' + antes.split('|').pop() + ' · ' + viejos.size + ' archivos');

    nueva = true;
    await page.goto(juego);
    const ahora = await instalada(page, antes), guardados = await huellas(page, ahora);
    const distintos = guardados.filter(([rel, h]) => h !== sha(actual(rel || 'index.html'))).map(([rel]) => rel);
    check(guardados.length > 300 && distintos.length === 0, 'al actualizar, lo guardado es idéntico a esta versión · ' + ahora.split('|').pop() + ' · ' +
      guardados.length + ' archivos, ' + distintos.length + ' distintos' + (distintos.length ? ': ' + distintos.slice(0, 5).join(', ') : ''));

    await new Promise((listo) => { servidor.close(listo); servidor.closeAllConnections(); });
    await page.goto(juego);
    const v = await page.waitForFunction(() => window.CAMION && CAMION.CONFIG && CAMION.CONFIG.version, null, { timeout: 30000 }).then((h) => h.jsonValue());
    check(v === require('../package.json').version, 'sin conexión abre el juego · versión ' + v);
    await page.goto(base + 'puente_grande_sobrevive.html?integrado=1');
    const pg = await page.waitForFunction(() => typeof Atlas !== 'undefined' && Atlas.has('band', 'walk') && Atlas.has('player', 'walk') && GAME.state, null, { timeout: 60000 }).then((h) => h.jsonValue());
    check(!!pg, 'sin conexión abre Puente Grande con sus dibujos · ' + pg);
    check(errores.length === 0, 'sin errores: ' + (errores[0] || 'ninguno'));
  } finally { await ctx.close(); servidor.close(); fs.rmSync(perfil, { recursive: true, force: true }); }
  console.log((bad ? 'FALLA' : 'BIEN') + ' · ' + ok + ' bien, ' + bad + ' mal');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('FALLA · ' + (e && e.stack || e)); process.exit(1); });
