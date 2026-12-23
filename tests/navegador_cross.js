/* ¡Se me fue el camión! — la pista de Cross en Chromium: marcador, botones de trucos y fondos (V116.3).
   Uso:  node tests/navegador_cross.js [carpeta-capturas]     (necesita Playwright con Chromium; no abre ningún puerto)
   Cuida lo que se corrigió en la V116.3:
   · en teléfono parado la barra de avance cruzaba el renglón de la pista y la barra de nitro, y en pantalla grande cortaba las
     letras del título: ningún letrero del marcador se toca con otro, con una barra ni con la orilla de su caja;
   · «SUPERMAN» iba de orilla a orilla de su botón y «SIN MANOS» tocaba abajo;
   · las tres pistas enseñan su propia pintura (se compara la imagen, no el nombre del archivo). */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(process.env.ARBOL || path.join(__dirname, '..')), CAP = process.argv[2] || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
let ok = 0, bad = 0;
function check(cond, msg) { if (cond) { ok++; console.log('✓ ' + msg); } else { bad++; console.log('✗ ' + msg); } }

async function abrir(browser, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: w < 1100, serviceWorkers: 'block' });
  await ctx.addInitScript(() => { try { for (const [k, v] of [['camion-cinematic-seen', '1'], ['camion-opt-cinematics', '0'], ['camion-zona-cero-anunciado', '1']]) localStorage.setItem(k, v); } catch (_) {} });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url()), f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (u.hostname !== 'game.local' || !f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' } });
  });
  const page = await ctx.newPage(); page.errores = [];
  page.on('pageerror', (e) => page.errores.push(String(e && e.message || e)));
  await page.goto('http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1');
  await page.waitForFunction(() => window.CAMION_QA && CAMION_QA.G && CAMION_QA.G.world, null, { timeout: 60000 });
  return page;
}

/** Entra a la pista `t`, avanza un poco y espera a que su pintura y la tierra estén cargadas. */
const entra = (t) => new Promise((sale) => {
  const Q = CAMION_QA; Q.opt.cinematics = false; Q.start('motocross', t, true); Q.ui.show(null); Q.ui.clearOverlays && Q.ui.clearOverlays();
  document.body.classList.add('playing');
  let n = 0; const da = () => { Q.crossStep(20, { gasHeld: true }); Q.crossDraw(); const S = Q.cross; ++n < 14 ? setTimeout(da, 45) : sale(!!S); }; da();
});

/** Dibuja un cuadro anotando cada texto y cada barra del marcador, y dice qué se toca con qué. */
const marcador = () => {
  const Q = CAMION_QA, R = CAMION.MotocrossRender, S = Q.cross, W = innerWidth, H = innerHeight, c = document.getElementById('game').getContext('2d');
  const L = R.layout(S, W, H), cajas = [L.hudL, L.hudR, L.mission].filter(Boolean), dib = [], orig = {}; let pts = [];
  const K = c.canvas.width / W, a = (x, y) => { const m = c.getTransform(); return [(m.a * x + m.e) / K, (m.d * y + m.f) / K]; };
  const pon = (n, f) => { orig[n] = c[n]; c[n] = function (...v) { f(...v); return orig[n].apply(c, v); }; };
  pon('fillText', (t, x, y) => {
    const w = c.measureText(t).width, px = parseFloat(c.font.match(/([\d.]+)px/)[1]) * (c.getTransform().a / K), [X, Y] = a(x, y), an = w * c.getTransform().a / K;
    const iz = c.textAlign === 'right' ? X - an : c.textAlign === 'center' ? X - an / 2 : X; dib.push({ t: String(t), l: iz, r: iz + an, o: Y - px * .37, b: Y + px * .37 });
  });
  pon('beginPath', () => { pts = []; }); pon('arcTo', (x1, y1, x2, y2) => { pts.push(a(x1, y1), a(x2, y2)); });
  pon('fillRect', (x, y, w, h) => { const [p, q] = a(x, y), [u, v] = a(x + w, y + h); if (u - p < 4 && v - q < 20) dib.push({ t: '|marca|', l: p, r: u, o: q, b: v, barra: 1 }); });
  // los rótulos del mundo (rivales, aros) van detrás: se cuenta desde que se pinta la primera caja del marcador
  pon('fill', () => { if (pts.length >= 8) { const X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]), l = Math.min(...X), r = Math.max(...X), o = Math.min(...Y), b = Math.max(...Y); if (Math.abs(l - L.hudL.x) < 2 && Math.abs(r - L.hudL.right) < 2 && Math.abs(o - L.hudL.y) < 2) dib.length = 0; if (b - o < 12 && r - l > 30) dib.push({ t: '|barra|', l, r, o, b, barra: 1 }); } });
  Q.crossDraw(); for (const n in orig) delete c[n];
  const malo = [], en = (d) => cajas.find((k) => (d.l + d.r) / 2 > k.x && (d.l + d.r) / 2 < k.right && (d.o + d.b) / 2 > k.y && (d.o + d.b) / 2 < k.bottom), T = dib.filter(en);
  for (const d of T) { const k = en(d); if (!d.barra && (d.l < k.x + 3 || d.r > k.right - 3 || d.o < k.y + 2 || d.b > k.bottom - 2)) malo.push('en la orilla: ' + d.t); }
  for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const p = T[i], q = T[j]; if (p.barra && q.barra) continue;
    if (Math.min(p.r, q.r) - Math.max(p.l, q.l) > .5 && Math.min(p.b, q.b) - Math.max(p.o, q.o) > .5) malo.push('encimados: ' + p.t + ' / ' + q.t); }
  return { malo: [...new Set(malo)], n: T.filter((d) => !d.barra).length };
};
const botones = () => [...document.querySelectorAll('#touch .crossBtn')].filter((b) => b.getClientRects().length).map((b) => { const c = b.getBoundingClientRect(), g = document.createRange(); let l = 99, d = 99;
  for (const s of b.querySelectorAll('small')) { g.selectNodeContents(s); for (const r of g.getClientRects()) { l = Math.min(l, r.left - c.left, c.right - r.right); d = Math.min(d, c.bottom - r.bottom); } } return { t: b.textContent.trim(), l, d, w: c.width, h: c.height }; });
/** Color medio del cielo en doce cuadros (la pintura detrás de todo). */
const cielo = () => { const c = document.getElementById('game'), W = c.width, H = c.height, s = document.createElement('canvas'); s.width = 4; s.height = 3; s.getContext('2d').drawImage(c, W * .3, H * .22, W * .4, H * .2, 0, 0, 4, 3); return [...s.getContext('2d').getImageData(0, 0, 4, 3).data]; };

(async () => {
  const browser = await chromium.launch();
  try {
    await Promise.all([[915, 412], [640, 360], [412, 915], [360, 640], [768, 1024], [1280, 720]].map(async ([w, h]) => {
      const p = await abrir(browser, w, h), nom = w + '×' + h, cielos = [];
      for (const t of [0, 1, 2]) {
        check(await p.evaluate(entra, t), nom + ' pista ' + (t + 1) + ': abre');
        const m = await p.evaluate(marcador);
        check(m.n >= 7 && !m.malo.length, nom + ' pista ' + (t + 1) + ': marcador sin nada encimado (' + m.n + ' letreros)' + (m.malo.length ? ' → ' + m.malo.slice(0, 4).join('; ') : ''));
        cielos.push(await p.evaluate(cielo));
        if (CAP) { fs.mkdirSync(CAP, { recursive: true }); await p.screenshot({ path: path.join(CAP, 'cross' + (t + 1) + '_' + w + 'x' + h + '.png') }); }
      }
      const dif = (a, b) => a.reduce((s, v, i) => s + (i % 4 < 3 ? Math.abs(v - b[i]) : 0), 0) / 36, d = [dif(cielos[0], cielos[1]), dif(cielos[0], cielos[2]), dif(cielos[1], cielos[2])];
      check(Math.min(...d) > 14, nom + ': las tres pistas se ven distintas (diferencia ' + d.map((v) => v.toFixed(0)).join(', ') + ')');
      const B = await p.evaluate(botones), mal = B.filter((b) => b.l < 2.5 || b.d < 2 || b.h < 40 || b.w < 44);
      check(B.length >= 7 && !mal.length, nom + ': letras con aire y botones para el dedo (' + B.length + ')' + (mal.length ? ' → ' + mal.map((b) => b.t + ' ' + b.l.toFixed(1) + '/' + b.d.toFixed(1) + ' ' + b.w.toFixed(0) + '×' + b.h.toFixed(0)).join('; ') : ''));
      check(!p.errores.length, nom + ': sin errores' + (p.errores[0] ? ' → ' + p.errores[0] : ''));
      await p.context().close();
    }));
  } finally { await browser.close(); }
  console.log('\nCROSS: ' + ok + ' bien, ' + bad + ' mal'); process.exit(bad ? 1 : 0);
})();
