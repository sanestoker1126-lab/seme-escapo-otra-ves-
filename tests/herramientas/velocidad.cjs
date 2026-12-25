/* Cuántos cuadros por segundo da el juego de verdad (su propio bucle, corriendo y brincando), con el hilo frenado como en un teléfono.
     node tests/herramientas/velocidad.cjs [--viejo=<carpeta>] [--nuevo=<carpeta>] [--tel=medio|baja] [--freno=3] [--seg=9] [0:0,1:0,calzada:1,puente]
   Con --viejo alterna las dos versiones en la misma corrida: es la única comparación que vale, porque el contenedor cambia de velocidad de una
   hora a otra. Para sacar una versión anterior:  mkdir /tmp/vieja && git archive 102d57a | tar -x -C /tmp/vieja
   Son unos 25 s por lugar y versión. No correr nada más a la vez, ni dos de éstas juntas. Zona Cero es 3D: sin tarjeta gráfica no se puede medir aquí. */
'use strict';
const { abrir, chromium, TELEFONOS, lugar, argumentos } = require('./telefono.cjs');
const { o, resto } = argumentos(process.argv.slice(2), ['viejo', 'nuevo', 'tel', 'freno', 'seg']);
const tel = o.tel || 'medio', freno = +(o.freno || TELEFONOS[tel].freno), seg = +(o.seg || 9), lista = (resto[0] || '0:0,1:0,calzada:1,puente').split(',').map(lugar);
const versiones = [...(o.viejo ? [['vieja', o.viejo]] : []), ['nueva', o.nuevo || '']];

const resume = (D) => { const d = D.slice(1).map((v, i) => v - D[i]).sort((a, b) => a - b), n = d.length, q = (k) => n ? +d[Math.floor((n - 1) * k)].toFixed(1) : 0; return { fps: n ? +(1000 * n / d.reduce((a, v) => a + v, 0)).toFixed(1) : 0, p50: q(.5), p90: q(.9), p99: q(.99), trabones: d.filter((v) => v > 50).length }; };
async function mide(browser, arbol, L) {
  const p = await abrir(browser, arbol, { tel, pagina: L.puente ? 'puente_grande_sobrevive.html' : undefined });
  try {
    if (L.puente) await p.evaluate((asilo) => { if (asilo) GAME.mode = 'ash'; PUENTE_QA.seed(5); startRun(); if (asilo) GAME.mode = 'ash'; PUENTE_QA.god(true); setInterval(() => { if (GAME.state === 'LEVELUP') PUENTE_QA.pick(0); }, 120); }, L.asilo);
    else await p.evaluate(({ m, t }) => { const Q = CAMION_QA; Q.opt.cinematics = false; Q.G.godMode = true; Q.start(m, t, true); }, L);
    await p.waitForTimeout(1500); await p.frena(freno);
    let k = 0; const T = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
    const juega = async (ms) => { const fin = Date.now() + ms; if (!L.puente) await p.keyboard.down('ArrowRight');
      while (Date.now() < fin) if (L.puente) { const t = T[k++ % 4]; await p.keyboard.down(t); await p.waitForTimeout(900); await p.keyboard.up(t); } else { await p.keyboard.down('Space'); await p.waitForTimeout(240); await p.keyboard.up('Space'); await p.waitForTimeout(450); } };
    await juega(8000);   // para que elija su nitidez; se mide después
    // Cuadros DIBUJADOS, no los del navegador: se cuentan las llamadas al dibujo del juego.
    await p.evaluate((puente) => { window.__D = []; if (puente) { const f = window.draw; window.draw = function () { __D.push(performance.now()); return f.apply(this, arguments); }; return; }
      for (const r of [CAMION.Render, CAMION.ChaseRender, CAMION.MotocrossRender]) { const f = r && r.draw; if (f) r.draw = function () { __D.push(performance.now()); return f.apply(this, arguments); }; } }, L.puente);
    await juega(1000 * seg);
    const r = await p.evaluate(() => { const g = document.querySelector('canvas#game') || (typeof CV !== 'undefined' ? CV : null), Z = window.CAMION && CAMION.Lienzo; return { D: __D, lienzo: g ? g.width + '×' + g.height : '', memoriaMB: window.performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0, dibujo: Z ? Z.medidas() : null }; });
    return Object.assign(resume(r.D.slice(3)), { lienzo: r.lienzo, jsMB: r.memoriaMB, copiasMB: r.dibujo ? Math.round(r.dibujo.mb + (r.dibujo.mapasMB || 0)) : null, errores: p.errores.length });
  } finally { await p.context().close(); }
}
(async () => {
  const b = await chromium.launch(), filas = []; console.log(`teléfono ${tel}, freno ${freno}, ${seg} s`);
  for (const L of lista) for (const [n, arb] of versiones) { let r; try { r = await mide(b, arb, L); } catch (e) { r = { error: String(e).slice(0, 160) }; } filas.push(r); console.log(L.nombre.padEnd(12), n, JSON.stringify(r)); }
  await b.close(); process.exit(filas.some((r) => r.error || r.errores) ? 1 : 0);
})();
