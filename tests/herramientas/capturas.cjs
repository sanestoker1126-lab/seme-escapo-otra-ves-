/* Todos los niveles como se ven en un teléfono, en hojas para revisarlos con los ojos. Con --viejo, cada captura sale en par: arriba antes, abajo ahora,
   en el mismo instante de juego.
     node tests/herramientas/capturas.cjs <carpeta de salida> [--viejo=<carpeta>] [--nuevo=<carpeta>] [--tel=medio|baja] [todo | 0:0,1:9,calzada:2,puente]
   De cada lugar salen tres momentos: la entrada, a medio nivel, y brincando cerca del final (en Puente Grande: al empezar, al minuto 5 y al 12). Los
   cuartos secretos no salen.
   Deja un PNG a tamaño real por captura y las hojas hoja_1.jpg, hoja_2.jpg… Con «todo» tarda alrededor de un minuto por versión.
   Zona Cero va aparte: node tests/navegador_zona_cero.js <carpeta>. */
'use strict';
const fs = require('fs'), path = require('path');
const { abrir, chromium, TODOS, lugar, argumentos } = require('./telefono.cjs');
const { o, resto } = argumentos(process.argv.slice(2), ['viejo', 'nuevo', 'tel']), SAL = resto[0] && path.resolve(resto[0]);
if (!SAL) { console.error('falta la carpeta de salida'); process.exit(2); }
const lista = (!resto[1] || resto[1] === 'todo' ? TODOS : resto[1].split(',')).map(lugar), tel = o.tel || 'medio';
const versiones = [...(o.viejo ? [['antes', o.viejo]] : []), ['ahora', o.nuevo || '']], MOMENTOS = [0, 1, 2], archivo = (L, k, v) => `${L.nombre.replace(':', '_')}_${k}_${v}.png`;

/* Pasos fijos y azar fijo: las dos versiones llegan al mismo instante. */
async function toma(p, L, k) {
  return p.evaluate(async ({ L, k }) => {
    const espera = (ms) => new Promise((r) => setTimeout(r, ms)); let a = 7; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    if (L.puente) { if (L.asilo) GAME.mode = 'ash'; startRun(); if (L.asilo) GAME.mode = 'ash'; PUENTE_QA.god(true); GAME.time = [0, 5, 12][k] * 3600; PUENTE_QA.setKeys({ ArrowRight: 1 });
      for (let i = 0; i < 500; i++) { update(1); if (GAME.state === 'LEVELUP') PUENTE_QA.pick(0); if (GAME.state === 'SHOP') PUENTE_QA.continueShop(); } PUENTE_QA.setKeys({}); for (let i = 0; i < 6; i++) { draw(); await espera(60); } return GAME.state; }
    const Q = CAMION_QA; Q.opt.cinematics = false; Q.menu(); Q.start(L.m, L.t, true);   // por el menú, como jugando: si algo del nivel anterior se queda en pantalla, aquí se ve
    Q.ui.show(null); if (Q.ui.clearOverlays) Q.ui.clearOverlays();
    if (L.m === 'calzada') { for (let i = 0; i < [60, 900, 1800][k]; i++) Q.chaseStep(1, { right: true, jumpPressed: i % 140 === 20, downPressed: i % 140 === 90, kickPressed: i % 45 === 0 }); for (let i = 0; i < 12; i++) { Q.chaseDraw(); await espera(60); } return Q.chase.state; }
    if (L.m === 'motocross') { for (let i = 0; i < [60, 500, 1100][k]; i++) Q.crossStep(1, { gas: true, jumpPressed: i % 50 === 0 }); for (let i = 0; i < 12; i++) { Q.crossDraw(); await espera(60); } return Q.cross.state || 'cross'; }
    const G = Q.G; G.godMode = true; Q.step(200, {});
    if (k) { const P = G.P, S = G.world.scenes[G.tramo] || G.world.scenes[0], y = S.startY + (S.endY - S.startY) * [0, .5, .85][k];
      const q = G.world.platforms.filter((q) => (q.scene === undefined || q.scene === G.tramo) && q.x2 - q.x1 > 60 && !q.dx && !q.dy && Math.abs(q.x1 + q.x2) < S.drawW + 400).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
      if (q) { P.x = (q.x1 + q.x2) / 2; P.y = q.y - 40; P.vx = P.vy = 0; Q.step(80, {}); } if (k === 2) { Q.step(1, { jumpPressed: true, jumpHeld: true, right: true }); Q.step(12, { jumpHeld: true, right: true }); } }
    for (let i = 0; i < 14; i++) { Q.draw(); await espera(60); } return G.state;
  }, { L, k });
}
async function hojas(b) {
  const porHoja = o.viejo ? 3 : 6, W = 640, salen = [];
  for (let h = 0; h * porHoja < lista.length; h++) {
    const c = await b.newContext({ viewport: { width: 3 * W + 32, height: 900 } }); await c.route('**/*', (r) => { const f = path.join(SAL, path.basename(decodeURIComponent(new URL(r.request().url()).pathname))); return fs.existsSync(f) && f.endsWith('.png') ? r.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(f) }) : r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' }); });
    const p = await c.newPage(); await p.goto('https://hojas.local/');
    await p.setContent('<base href="https://hojas.local/"><body style="margin:8px;background:#222;color:#fff;font:15px sans-serif">' + lista.slice(h * porHoja, (h + 1) * porHoja).map((L) => `<div style="margin:6px 0 2px">${L.nombre}</div><div style="display:flex;gap:8px">` +
      MOMENTOS.map((k) => '<div>' + versiones.map(([v]) => `<img src="${archivo(L, k, v)}" width="${W}" style="display:block;margin-bottom:3px">`).join('') + '</div>').join('') + '</div>').join(''), { waitUntil: 'load' });
    const f = path.join(SAL, `hoja_${h + 1}.jpg`); await p.screenshot({ path: f, fullPage: true, type: 'jpeg', quality: 88 }); salen.push(f); await c.close();
  }
  return salen;
}
(async () => {
  fs.mkdirSync(SAL, { recursive: true }); const b = await chromium.launch(), cola = lista.flatMap((L) => versiones.map((v) => [L, v])), mal = [];
  await Promise.all([0, 1, 2].map(async () => { const abiertas = {};
    while (cola.length) { const [L, [v, arb]] = cola.shift(), clave = v + (L.puente ? L.nombre : '');
      try { const p = abiertas[clave] = abiertas[clave] || await abrir(b, arb, { tel, query: '?qa=1&manual=1', pagina: L.puente ? 'puente_grande_sobrevive.html' : undefined });
        for (const k of MOMENTOS) { p.errores.length = 0; const r = await toma(p, L, k); await p.screenshot({ path: path.join(SAL, archivo(L, k, v)) }); if (p.errores.length) mal.push(`${L.nombre} ${k} ${v}: ${p.errores[0]}`); if (!r) mal.push(`${L.nombre} ${k} ${v}: sin estado`); }
      } catch (e) { mal.push(`${L.nombre} ${v}: ${String(e).slice(0, 160)}`); } }
    for (const p of Object.values(abiertas)) { if (p.faltan.size) mal.push('faltan archivos: ' + [...p.faltan].slice(0, 5).join(', ')); await p.context().close(); } }));
  const h = await hojas(b); await b.close(); console.log(h.join('\n')); console.log(mal.length ? 'PROBLEMAS:\n' + [...new Set(mal)].join('\n') : lista.length + ' lugares sin errores'); process.exit(mal.length ? 1 : 0);
})();
