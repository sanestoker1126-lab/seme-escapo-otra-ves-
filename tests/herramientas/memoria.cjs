/* Cuánta memoria pide cada nivel y cuánto tarda en abrir el juego. Se abre un Chromium nuevo por medida y se suma lo que ocupan todos sus
   procesos (memoria proporcional, PSS), menos lo que ocupa una página vacía. No es la cifra de un teléfono: sirve para comparar versiones.
     node tests/herramientas/memoria.cjs [--viejo=<carpeta>] [--nuevo=<carpeta>] [--tel=medio|baja] [0:0,1:9,calzada:2,puente]
     node tests/herramientas/memoria.cjs --viejo=<carpeta> abrir      (solo el tiempo de abrir, con el hilo frenado; nada más corriendo) */
'use strict';
const fs = require('fs'); const { abrir, chromium, lugar, argumentos, TELEFONOS } = require('./telefono.cjs');
const { o, resto } = argumentos(process.argv.slice(2), ['viejo', 'nuevo', 'tel']), tel = o.tel || 'baja';
const versiones = [...(o.viejo ? [['antes', o.viejo]] : []), ['ahora', o.nuevo || '']], espera = (ms) => new Promise((r) => setTimeout(r, ms));
/** Memoria (MB) de un proceso y toda su descendencia. */
function memoria(pid) {
  const hijos = {}; for (const d of fs.readdirSync('/proc')) if (/^\d+$/.test(d)) try { const s = fs.readFileSync(`/proc/${d}/stat`, 'utf8'), pp = s.slice(s.lastIndexOf(')') + 2).split(' ')[1]; (hijos[pp] = hijos[pp] || []).push(d); } catch (e) { /* ya terminó */ }
  let kb = 0; const cola = [String(pid)]; while (cola.length) { const p = cola.pop(); cola.push(...(hijos[p] || [])); try { kb += +/^Pss:\s+(\d+)/m.exec(fs.readFileSync(`/proc/${p}/smaps_rollup`, 'utf8'))[1]; } catch (e) { /* sin permiso o terminó */ } }
  return kb / 1024;
}
async function conNavegador(f) { const srv = await chromium.launchServer(), b = await chromium.connect(srv.wsEndpoint()); try { return await f(b, srv.process().pid); } finally { await b.close(); await srv.close(); } }
const vacia = () => conNavegador(async (b, pid) => { const p = await (await b.newContext()).newPage(); await p.setContent('<p>nada'); await espera(700); return memoria(pid); });
const nivel = (L, arbol) => conNavegador(async (b, pid) => {
  const p = await abrir(b, arbol, { tel, query: L.puente ? '?qa=1' : '?qa=1', pagina: L.puente ? 'puente_grande_sobrevive.html' : undefined });
  await p.evaluate((L) => { if (L.puente) { if (L.asilo) GAME.mode = 'ash'; startRun(); if (L.asilo) GAME.mode = 'ash'; PUENTE_QA.god(true); PUENTE_QA.setKeys({ ArrowRight: 1 }); return; }
    const Q = CAMION_QA; Q.opt.cinematics = false; Q.start(L.m, L.t, true); Q.ui.show(null); if (Q.G) Q.G.godMode = true; }, L);
  if (!L.puente) await p.keyboard.down('ArrowRight'); let tope = 0; for (let i = 0; i < 8; i++) { await espera(600); tope = Math.max(tope, memoria(pid)); } return tope; });
const abre = (arbol) => conNavegador(async (b) => {   // hasta que la portada deja empezar
  const c = await b.newContext(), v = await c.newPage(), cdp = await c.newCDPSession(v); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await c.close();
  const t0 = Date.now(), p = await abrir(b, arbol, { tel, query: '', listo: () => { const e = document.getElementById('titleStart'); return e && !e.disabled; }, frenoAlAbrir: TELEFONOS[tel].freno }); void p; return (Date.now() - t0) / 1000; });
(async () => {
  if (resto[0] === 'abrir') { const r = {}; for (let i = 0; i < 3; i++) for (const [v, a] of versiones) (r[v] = r[v] || []).push(await abre(a)); for (const v in r) console.log(v.padEnd(6), 'abre en', r[v].map((x) => x.toFixed(1)).join(' · '), 's'); return; }
  const base = await vacia(), lista = (resto[0] || '0:0,1:0,1:9,2:1,3:0,4:0,calzada:2,motocross:1,puente,asilo').split(',').map(lugar), sale = {}, cola = lista.flatMap((L) => versiones.map(([v, a]) => [L, v, a]));
  await Promise.all([0, 1, 2].map(async () => { while (cola.length) { const [L, v, a] = cola.shift(); (sale[L.nombre] = sale[L.nombre] || {})[v] = await nivel(L, a) - base; } }));
  console.log('MB sobre una página vacía (' + base.toFixed(0) + ' MB)'); for (const L of lista) console.log(L.nombre.padEnd(12), versiones.map(([v]) => v + ' ' + sale[L.nombre][v].toFixed(0).padStart(5)).join('   '));
})();
