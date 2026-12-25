/* El juego como corre dentro de la app de Android, pero en Chromium:
   - se sirve la carpeta www del APK en https://appassets.androidplatform.net/ con las reglas de ServidorJuego.java
     (ruta exacta, 404 si no está, tipos de Rutas.java, tramos Range → 206); lo demás no carga (la app no pide internet);
   - window.CamionAndroid existe en todas las páginas y marcos (addJavascriptInterface los cubre todos) y anota lo que recibe;
   - ATRÁS ejecuta exactamente la expresión JS_ATRAS de MainActivity.java.
   Lo usan atras.cjs y encima.cjs. <carpeta> puede ser el contenido de un APK (revisa_apk.py) o una copia del proyecto. */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const HOST = 'appassets.androidplatform.net', ORIGEN = 'https://' + HOST + '/';
const JS_ATRAS = '(function(){try{return !!(window.CAMION_ANDROID_BACK&&window.CAMION_ANDROID_BACK());}catch(e){return false;}})()';
const MIME = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json',
  png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', mp3: 'audio/mpeg', ogg: 'audio/ogg', csv: 'text/csv', txt: 'text/plain' };
const TEXTO = (m) => m.startsWith('text/') || ['application/json', 'application/manifest+json', 'image/svg+xml'].includes(m);

async function abrirApp(browser, WWW, { viewport = { width: 915, height: 412 }, dsf = 2.625, query = '', inicio = 'Se_Me_Fue_El_Camion.html', estado } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, hasTouch: true, isMobile: true, storageState: estado,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/' + browser.version().split('.')[0] + '.0.0.0 Mobile Safari/537.36' });
  const red = { faltan: new Set(), fuera: new Set(), servidos: new Set(), tramos: 0 };
  await ctx.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === 'data:' || u.protocol === 'blob:') return route.continue();
    if (u.host !== HOST) { red.fuera.add(u.href.slice(0, 160)); return route.abort('internetdisconnected'); }
    let p = decodeURIComponent(u.pathname);
    p = p === '/' ? 'Se_Me_Fue_El_Camion.html' : p.slice(1);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(WWW, p);
    if (p.split('/').some((s) => !s || s === '.' || s === '..') || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { red.faltan.add(p); return route.fulfill({ status: 404, contentType: 'text/plain', body: '' }); }
    red.servidos.add(p);
    const mime = MIME[path.extname(p).slice(1).toLowerCase()] || 'application/octet-stream';
    const cuerpo = fs.readFileSync(f), h = { 'content-type': TEXTO(mime) ? mime + '; charset=utf-8' : mime, 'access-control-allow-origin': '*' };
    const r = /^bytes=(\d*)-(\d*)$/.exec((route.request().headers().range || '').trim());
    if (r && (r[1] || r[2])) {
      const n = cuerpo.length, a = r[1] ? +r[1] : Math.max(0, n - +r[2]), b = r[1] && r[2] ? Math.min(+r[2], n - 1) : n - 1;
      if (a < n && b >= a) { red.tramos++; return route.fulfill({ status: 206, headers: Object.assign(h, { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${n}`, 'content-length': String(b - a + 1) }), body: cuerpo.subarray(a, b + 1) }); }
    }
    return route.fulfill({ status: 200, headers: h, body: cuerpo });
  });
  await ctx.addInitScript(() => {
    const raiz = window.top === window;
    window.CamionAndroid = {
      guardarPartida(nombre, json) { (window.__guardado = window.__guardado || []).push([String(nombre), String(json)]); },
      bordes(on) { if (raiz) (window.__bordes = window.__bordes || []).push(!!on); }
    };
  });
  const page = await ctx.newPage();
  page.red = red; page.errores = []; page.dialogos = []; page.responder = true;
  page.on('pageerror', (e) => page.errores.push(String(e && e.message || e).slice(0, 240)));
  page.on('console', (m) => { if (m.type() === 'error') page.errores.push(m.text().slice(0, 240)); });
  page.on('dialog', async (d) => { page.dialogos.push(d.type() + ': ' + d.message()); try { await (page.responder ? d.accept() : d.dismiss()); } catch (_) { /* ya cerrado */ } });
  page.on('crash', () => page.errores.push('la página se cayó'));
  await page.goto(ORIGEN + inicio + query);
  page.atras = async (espera = 350) => { const r = await page.evaluate(JS_ATRAS); await page.waitForTimeout(espera); return r; };
  page.estado = () => page.evaluate(() => ({ panel: document.body.dataset.panel || '', clase: document.body.className, borde: (window.__bordes || []).slice(-1)[0],
    zona: !!document.getElementById('zonaCeroOverlay'), tarjeta: !!document.getElementById('zonaUnlockCard') }));
  return page;
}
module.exports = { abrirApp, chromium, ORIGEN, JS_ATRAS };
