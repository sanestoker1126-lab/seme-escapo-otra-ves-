/* ¡Se me fue el camión! — calidad gráfica y Puente Grande en Chromium (V116.1.1). Tarda menos de un minuto.
   Uso:  node tests/navegador_calidad_puente.js            (necesita Playwright con Chromium; no abre ningún puerto)
   Cuida lo que se arregló en la V116.1.1:
   · el 4K de fábrica baja solo a AUTOMÁTICA si el equipo no lo sostiene, y el 4K que eligió el jugador no se toca;
   · ningún ajuste de calidad enseña un cuadro negro (niveles, La Calzada, Cross y Puente Grande);
   · Puente Grande se dibuja al tamaño real de la pantalla, ajusta su calidad para quien juega (no solo con ?qa=1) y
     obedece la opción «Calidad gráfica» del menú;
   · la esquiva y cada proyectil golpean una vez a cada enemigo, y el escudo también para los escupitajos;
   · los enemigos se ven sólidos, el golpe ilumina la figura (no un rectángulo), el fuego es fuego y las armas caben;
   · al girar el teléfono o cambiar el tamaño de la ventana, el menú no se queda sin fondo.
   La lentitud se provoca a propósito (espera activa en el dibujo), así que el resultado no depende del equipo. */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

let ok = 0, bad = 0;
function check(cond, msg) { if (cond) { ok++; console.log('✓ ' + msg); } else { bad++; console.log('✗ ' + msg); } }

async function abrir(browser, url, viewport, dsf = 1, guardado = {}) {
  const movil = dsf > 1;
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, hasTouch: movil, isMobile: movil, serviceWorkers: 'block' });
  await ctx.addInitScript((g) => { try { for (const k in g) if (localStorage.getItem(k) === null) localStorage.setItem(k, g[k]); } catch (e) { /* about:blank */ } }, guardado);
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url()), f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (u.hostname !== 'game.local' || !f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' } });
  });
  const page = await ctx.newPage();
  page.errores = []; page.on('pageerror', (e) => page.errores.push(String(e && e.message || e)));
  await page.goto('http://game.local/' + url);
  return page;
}

/* Vigila el lienzo después de cada cuadro del juego: lo que hay ahí es lo que el navegador va a enseñar. */
function vigilar({ lienzo, ms, listo }) {
  return new Promise((fin) => {
    const c = document.getElementById(lienzo), x = c.getContext('2d'), t0 = performance.now();
    let w = c.width, cuadros = 0, cambios = 0, negros = 0;
    const negro = () => {
      for (let i = 1; i < 6; i++) for (let j = 1; j < 5; j++) {
        const d = x.getImageData((c.width * i / 6) | 0, (c.height * j / 5) | 0, 1, 1).data;
        if (d[0] + d[1] + d[2] > 6) return false;
      }
      return true;
    };
    const ver = () => {
      cuadros++;
      if (c.width !== w) { cambios++; w = c.width; if (negro()) negros++; }
      if (performance.now() - t0 > ms || (listo && cambios >= listo)) return fin({ cuadros, cambios, negros, ancho: c.width });
      requestAnimationFrame(ver);
    };
    requestAnimationFrame(ver);
  });
}

const VISTAS = { 'camion-cinematic-seen': '1', 'camion-cinematic-cross-seen': '1', 'camion-cinematic-cross-flashback-seen': '1', 'camion-opt-cinematics': 'false' };
async function juego(browser, guardado, arrancar) {
  const page = await abrir(browser, 'Se_Me_Fue_El_Camion.html?qa=1', { width: 640, height: 360 }, 1, { ...VISTAS, ...guardado });
  await page.waitForFunction(() => window.CAMION_QA && window.CAMION_QA.G, null, { timeout: 30000 });
  await page.waitForTimeout(1800);   // fin de la carga inicial
  await page.evaluate((modo) => {
    // Dibujar cuesta 40 ms de más en los tres modos: equipo lento, sin importar cuál corra la prueba.
    const lento = (o) => { const d = o.draw; o.draw = (...a) => { const t = performance.now() + 40; while (performance.now() < t) { /* ocupado */ } return d.apply(o, a); }; };
    lento(CAMION_QA.R); lento(CAMION.ChaseRender); lento(CAMION.MotocrossRender);
    CAMION_QA.opt.cinematics = false; CAMION_QA.opt.freeSelect = true;
    if (modo === 'calzada') CAMION_QA.start('calzada', 0, true); else if (modo === 'cross') CAMION_QA.start('motocross', 0, true); else CAMION_QA.start(1, 0, true);
  }, arrancar);
  await page.waitForTimeout(600);
  return page;
}
const calidad = (page) => page.evaluate(() => ({ opcion: CAMION_QA.opt.quality, nivel: CAMION_QA.quality, guardada: localStorage.getItem('camion-opt-quality'),
  aviso: !!(document.getElementById('toast') && document.getElementById('toast').classList.contains('show')), jugando: !!(CAMION_QA.cross || CAMION_QA.chase || CAMION_QA.G.state === 'playing') }));

async function pruebas4K(browser) {
  let page = await juego(browser, {}, 'nivel');
  const antes = await calidad(page), v = await page.evaluate(vigilar, { lienzo: 'game', ms: 9000, listo: 2 }), d = await calidad(page);
  check(antes.opcion === '4k' && antes.guardada === null, '4K de fábrica en computadora: ' + JSON.stringify(antes));
  check(d.opcion === 'auto' && d.guardada === 'auto' && d.jugando, 'equipo lento: el 4K de fábrica pasa solo a AUTOMÁTICA y se guarda · ' + JSON.stringify(d));
  check(v.cambios >= 1 && v.negros === 0 && !d.aviso, 'ese cambio no enseña cuadro negro ni aviso sobre el juego · ' + JSON.stringify(v));
  check(page.errores.length === 0, '4K de fábrica sin errores: ' + (page.errores[0] || 'ninguno'));
  await page.context().close();
  page = await juego(browser, { 'camion-opt-quality': '4k' }, 'nivel');
  await page.waitForTimeout(6000);
  const e = await calidad(page);
  check(e.opcion === '4k' && e.nivel === 1 && e.guardada === '4k', 'el 4K que eligió el jugador se respeta aunque el equipo vaya lento · ' + JSON.stringify(e));
  await page.context().close();
}
async function pruebasNegro(browser, modo) {
  const page = await juego(browser, { 'camion-opt-quality': 'auto' }, modo);
  const v = await page.evaluate(vigilar, { lienzo: 'game', ms: 12000, listo: 2 }), d = await calidad(page);
  check(d.jugando && v.cambios >= 2 && d.nivel < 1, modo + ': la calidad automática baja con el equipo lento · ' + JSON.stringify({ ...v, nivel: d.nivel }));
  check(v.negros === 0, modo + ': ningún cuadro negro al ajustar la calidad');
  check(page.errores.length === 0, modo + ' sin errores: ' + (page.errores[0] || 'ninguno'));
  await page.context().close();
}

const abrirPuente = async (browser, consulta, viewport, dsf) => {
  const page = await abrir(browser, 'puente_grande_sobrevive.html?integrado=1' + consulta, viewport, dsf);
  await page.waitForFunction(() => typeof GAME !== 'undefined' && typeof update === 'function', null, { timeout: 30000 });
  return page;
};
async function pruebasPuente(browser) {
  const page = await abrirPuente(browser, '', { width: 1920, height: 1080 }, 1);
  const r = await page.evaluate(() => {
    const out = { lienzo: [CV.width, CV.height] };
    window.requestAnimationFrame = () => 0; Input.axis = () => [0, 0];
    const nace = (...a) => { spawnEnemy(...a); enemies[enemies.length - 1].salto = 0; };   // V116.3: puesto en el suelo, sin el salto de la barda
    const limpia = (modo) => { GAME.shopLevels = {}; GAME.mode = modo; startRun(); enemies = []; enemyShots = []; arenaProps = []; pickups = []; P.weapons = {}; GAME.hitStop = 0; };
    // Una esquiva que atraviesa a un enemigo quieto: 14 + 2 por nivel, una sola vez.
    out.esquiva = [1, 20].map((lvl) => {
      limpia('cartel'); P.lvl = lvl; P.face = 1; nace('bruto', 1, false);
      const e = enemies[0]; e.x = P.x + 45; e.y = P.y; e.spd = 0; e.hp = e.maxHp = 1e6; e.hitCd = 1e9;
      performDash(); for (let i = 0; i < 60; i++) update(1);
      return Math.round(1e6 - e.hp);
    });
    // Dos esquivas seguidas sí pegan dos veces.
    limpia('cartel'); P.lvl = 1; P.face = 1; nace('bruto', 1, false);
    { const e = enemies[0]; e.x = P.x + 45; e.y = P.y; e.spd = 0; e.hp = e.maxHp = 1e6; e.hitCd = 1e9;
      performDash(); for (let i = 0; i < 40; i++) update(1);
      P.x = e.x - 45; P.dashCd = 0; P.face = 1; performDash(); for (let i = 0; i < 40; i++) update(1);
      out.dos = Math.round(1e6 - e.hp); }
    const conEscudo = (poner) => { limpia('ash'); P.shieldT = 1200; P.iframes = 0; const hp = P.hp; poner(); update(1); return [hp - P.hp, P.shieldT > 0]; };
    out.contacto = conEscudo(() => { nace('zombi_cam', 1, false); const e = enemies[0]; e.x = P.x + 4; e.y = P.y; });
    out.escupitajo = conEscudo(() => { enemyShots.push({ x: P.x - 2, y: P.y - 22, vx: 0, vy: 0, r: 6, dmg: 8, life: 130, t: 0, color: '#84ff4d' }); });
    limpia('ash'); P.shieldT = 0; P.iframes = 0; const hp = P.hp;
    enemyShots.push({ x: P.x - 2, y: P.y - 22, vx: 0, vy: 0, r: 6, dmg: 8, life: 130, t: 0, color: '#84ff4d' }); update(1); out.sinEscudo = hp - P.hp;
    // Un disparo de nivel 5 contra cinco enemigos en fila: cuántos toca y cuántas veces al mismo.
    const d0 = damageEnemy; let golpes = null; window.damageEnemy = (e, ...a) => { if (golpes) golpes.set(e, (golpes.get(e) || 0) + 1); return d0(e, ...a); };
    out.fila = {};
    for (const arma of ['pistola', 'fuego', 'parca']) for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + 0.05, lejos = (b) => Math.abs(Math.atan2(Math.sin(Math.atan2(b.vy, b.vx) - a), Math.cos(Math.atan2(b.vy, b.vx) - a)));
      limpia('cartel'); allies = []; P.x = ARENA.w / 2; P.y = ARENA.h / 2; P.iframes = 1e9; bullets = [];
      for (let i = 0; i < 5; i++) { nace('muni', 1, false); const e = enemies[i]; e.x = P.x + Math.cos(a) * (110 + i * 75); e.y = P.y + Math.sin(a) * (110 + i * 75); e.spd = 0; e.hp = e.maxHp = 1e7; }
      const fila = enemies.slice(); fireWeapon(arma, 5); bullets = bullets.sort((p, q) => lejos(p) - lejos(q)).slice(0, 1); golpes = new Map();
      for (let q = 0; q < 300 && bullets.length; q++) { enemies = fila.slice(); update(1); }
      const v = [...golpes.values()]; golpes = null; const o = out.fila[arma] = out.fila[arma] || { max: 0, distintos: 9 };
      o.max = Math.max(o.max, ...v); o.distintos = Math.min(o.distintos, v.length);
    }
    window.damageEnemy = d0;
    // V116.3 · Nadie aparece de golpe dentro de la pantalla: o salta la barda o nace fuera de la vista.
    out.nacen = { salto: 0, fuera: 0, vista: 0 };
    for (let i = 0; i < 3000; i++) {
      limpia(i % 2 ? 'cartel' : 'ash'); const v = pgVista(); P.x = 20 + Math.random() * (ARENA.w - 40); P.y = 20 + Math.random() * (ARENA.h - 40);
      cam.x = Math.max(0, Math.min(ARENA.w - W, P.x - W / 2)); cam.y = Math.max(0, Math.min(v.max, P.y - v.sofia)); spawnEnemy(i % 3 ? 'muni' : 'bruto', 1, false);
      const e = enemies[0], x = e.x - cam.x, y = v.pie0 + (e.y - cam.y) * v.f; out.nacen[e.salto > 0 ? 'salto' : x < -20 || x > W + 20 || y - e.h > H - 1 ? 'fuera' : 'vista']++;
    }
    // En el aire ni pega ni se le pega; al caer ya cuenta.
    limpia('cartel'); allies = []; P.iframes = 0; { spawnEnemy('muni', 1, false); const e = enemies[0], hp = P.hp; e.x = P.x + 6; e.y = P.y; e.salto = PG_SALTO; e.hp = e.maxHp = 1e6; e.spd = 0;
      performMeleeAttack('punch'); performDash(); P.dashT = 0; P.iframes = 0; for (let i = 0; i < PG_SALTO - 4; i++) { P.x = e.x - 6; update(1); } out.aire = [hp - P.hp, 1e6 - e.hp, e.salto > 0];
      for (let i = 0; i < 90; i++) update(1); P.x = e.x - 20; P.meleeCd = 0; performMeleeAttack('punch'); out.suelo = [e.salto, 1e6 - e.hp > 0]; }
    out.volumen = [PG_OPTS.musica, PG_OPTS.efectos];
    return out;
  });
  check(r.lienzo[0] === 1920 && r.lienzo[1] === 1080, 'Puente Grande en Full HD se dibuja a 1920×1080, sin estirar · ' + r.lienzo.join('×'));
  check(r.esquiva[0] === 16 && r.esquiva[1] === 54, 'la esquiva golpea una vez a cada enemigo (16 en nivel 1, 54 en nivel 20) · ' + r.esquiva.join(' y '));
  check(r.dos === 32, 'dos esquivas golpean dos veces · ' + r.dos);
  check(r.contacto[0] === 0 && !r.contacto[1], 'el escudo para un golpe y se gasta · ' + r.contacto.join(', '));
  check(r.escupitajo[0] === 0 && !r.escupitajo[1], 'el escudo también para un escupitajo · ' + r.escupitajo.join(', '));
  check(r.sinEscudo === 8, 'sin escudo el escupitajo quita su vida · ' + r.sinEscudo);
  check(r.fila.pistola.max === 1 && r.fila.pistola.distintos >= 4, 'la bala que atraviesa golpea una vez a cada enemigo · ' + JSON.stringify(r.fila.pistola));
  check(r.fila.fuego.max === 1, 'la bola de fuego que atraviesa, también · ' + JSON.stringify(r.fila.fuego));
  check(r.fila.parca.max <= 2 && r.fila.parca.distintos >= 4, 'la Calavera Maldita rebota entre enemigos distintos · ' + JSON.stringify(r.fila.parca));
  check(r.nacen.vista === 0 && r.nacen.salto > 300 && r.nacen.fuera > 300, 'ningún enemigo aparece de golpe a la vista: salta la barda o entra caminando · ' + JSON.stringify(r.nacen));
  check(r.aire[0] === 0 && r.aire[1] === 0 && r.aire[2], 'mientras salta la barda ni pega ni se le pega · ' + r.aire.join(', '));
  check(r.suelo[0] === 0 && r.suelo[1], 'al tocar el suelo ya se le puede pegar · ' + r.suelo.join(', '));
  check(r.volumen[0] === 100 && r.volumen[1] === 100, 'abierto sin opciones suena a volumen normal (antes: mudo) · ' + r.volumen.join(', '));
  check(page.errores.length === 0, 'Puente Grande sin errores: ' + (page.errores[0] || 'ninguno'));
  await page.context().close();
}
/* Se dibuja la misma escena con y sin cada cosa y se comparan los puntos que cambian. */
async function pruebasDibujos(browser) {
  const page = await abrirPuente(browser, '', { width: 960, height: 540 }, 1);
  await page.waitForFunction(() => Atlas.ready, null, { timeout: 30000 });
  const r = await page.evaluate(() => {
    window.requestAnimationFrame = () => 0; Input.axis = () => [0, 0];
    const nace = (...a) => { spawnEnemy(...a); enemies[enemies.length - 1].salto = 0; };
    const out = { flash: {}, fuego: {}, soldados: 0, solidez: {} }, dibuja = Atlas.draw; let oculta = '';
    Atlas.draw = function (g, a, ...r) { if (g === 'powers' && /^fire/.test(a)) out.soldados++; return g === oculta || dibuja.call(this, g, a, ...r); };
    const monta = (modo) => { GAME.shopLevels = {}; GAME.mode = modo; startRun(); for (let i = 0; i < 40; i++) update(1);
      enemies = []; enemyShots = []; arenaProps = []; pickups = []; weaponPickups = []; gems = []; coins = []; bullets = []; pops = []; fx = []; allies = [];
      P.weapons = {}; P.iframes = 0; GAME.shake = GAME.flash = GAME.hordeMessageT = 0; };
    ashParticles.length = 0;   // la ceniza del Asilo avanza en cada dibujo: fuera, para comparar escenas iguales
    const foto = () => { GAME.tick = 300; const azar = Math.random; Math.random = () => 0.5;
      try { draw(); } finally { Math.random = azar; } return CX.getImageData(0, 0, CV.width, CV.height).data; };
    const cambia = (a, b, min = 6) => { const s = new Set(); for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > min) s.add(i); return s; };
    monta('cartel'); out.quieta = cambia(foto(), foto()).size;
    const dentro = (luz, figura) => { let n = 0; for (const i of luz) if (figura.has(i)) n++; return { fuera: +(1 - n / Math.max(1, luz.size)).toFixed(3), cubre: +(n / Math.max(1, figura.size)).toFixed(2) }; };
    const sinLuz = (f) => { const fl = Atlas.flash; Atlas.flash = () => true; try { return f(); } finally { Atlas.flash = fl; } };
    const golpe = (grupo) => { const con = foto(), sin = sinLuz(foto); oculta = grupo; const nadie = sinLuz(foto); oculta = ''; return dentro(cambia(con, sin), cambia(sin, nadie)); };
    for (const [modo, tipo] of [['cartel', 'band'], ['cartel', 'cjng'], ['cartel', 'parca'], ['cartel', 'bruto'], ['ash', 'zombi_cam']]) {
      monta(modo); const vacio = foto(); nace(tipo, 1, false); const e = enemies[0]; e.x = P.x + 130; e.y = P.y + 20; e.animT = 12; e.chargeWindup = 0;
      if (Atlas.has(e.g, 'walk')) { e.hitT = 5; out.flash[tipo] = golpe(e.g); }
      else { const sin = foto(); e.hitT = 5; out.flash[tipo] = dentro(cambia(foto(), sin), cambia(sin, vacio)); }   // figuras dibujadas con código
    }
    monta('cartel'); P.hurtT = 8; out.flash.sofia = golpe('player');
    for (const [k, b] of [['bola', { kind: 'fireball', x: 0, y: -60, vx: 4.6, vy: 0, t: 12, r: 12, dmg: 1 }], ['charco', { kind: 'zona', x: 0, y: 40, vx: 0, vy: 0, t: 40, dur: 230, rad: 67, dmg: 0 }]]) {
      monta('ash'); const sin = foto(); bullets.push({ ...b, x: P.x + 170 + b.x, y: P.y + b.y }); const con = foto(), s = cambia(con, sin, 60); let n = 0;
      for (const i of s) if (con[i] - sin[i] >= con[i + 1] - sin[i + 1] && con[i + 1] - sin[i + 1] >= con[i + 2] - sin[i + 2]) n++;
      out.fuego[k] = { puntos: s.size, calidos: +(n / Math.max(1, s.size)).toFixed(3) };
    }
    // Parte opaca de cada cuadro que usan los enemigos (las figuras huecas rondaban entre 0,1 y 0,3 de su recuadro).
    for (const g of ['rata', 'band', 'muni', 'cjng', 'parca']) for (const a of ['walk', 'hurt']) for (const f of (MAN[g].anims[a] || { frames: [] }).frames) {
      const c = document.createElement('canvas'); c.width = f[2]; c.height = f[3]; const x = c.getContext('2d'); x.drawImage(Atlas.img[MAN[g].img], ...f, 0, 0, f[2], f[3]);
      const d = x.getImageData(0, 0, f[2], f[3]).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++;
      out.solidez[g] = Math.min(out.solidez[g] ?? 1, +(n / (f[2] * f[3])).toFixed(2));
    }
    // Armas y mejoras (V116.3, en HTML): cada una con su nivel, sin llegar al reloj ni al renglón de avisos.
    const linea = () => { foto(); const a = [...document.querySelectorAll('#hud .armas span')], fin = Math.max(...a.map((e) => e.getBoundingClientRect().right)), c = document.querySelector('#hud .abajo').getBoundingClientRect(), r = document.querySelector('#hud .centro').getBoundingClientRect();
      return { t: a.map((e) => e.textContent).join(' '), n: a.length, letra: Math.min(...a.map((e) => parseFloat(getComputedStyle(e).fontSize))), libre: Math.round(Math.min(c.left, r.left) - fin) }; };
    // Al disparar, las botas quedan en el mismo renglón que de pie (antes flotaba) y la mira en diagonal no agrega un segundo brazo.
    const botas = () => { P.iframes = P.hurtT = P.meleeT = 0; P.moving = false; const con = foto(); oculta = 'player'; const giro = window.pgSofiaApunta; window.pgSofiaApunta = () => {}; const sin = foto(); oculta = ''; window.pgSofiaApunta = giro;
      let y1 = 0, n = 0; for (const i of cambia(con, sin, 40)) { y1 = Math.max(y1, Math.floor(i / 4 / CV.width)); n++; } return [Math.round(y1 / CV.height * H), n]; };
    monta('cartel'); P.shootT = 0; const pie = botas(); P.shootT = 9; P.shootAnimT = 5; P.aimA = 0; const frente = botas(); P.aimA = -0.9; const alto = botas(); P.aimA = 0.9; const bajo = botas(); P.shootT = 0;
    out.botas = { pie: pie[0], frente: frente[0], alto: alto[0], bajo: bajo[0], tamano: +(alto[1] / frente[1]).toFixed(2) };
    monta('cartel'); P.weapons = { pistola: 1 }; P.passives = {}; out.una = linea();
    for (const k in WEAPONS) P.weapons[k] = 5; for (const k in PASSIVES) P.passives[k] = 3; out.todas = linea();
    return out;
  });
  check(r.quieta === 0, 'la escena de prueba no cambia sola · ' + r.quieta);
  for (const k in r.flash) check(r.flash[k].fuera <= 0.05 && r.flash[k].cubre >= 0.8, 'el golpe ilumina la figura, no un rectángulo (' + k + ') · ' + JSON.stringify(r.flash[k]));
  for (const k in r.fuego) check(r.fuego[k].puntos > 100 && r.fuego[k].calidos >= 0.98, 'el fuego se ve como fuego (' + k + ') · ' + JSON.stringify(r.fuego[k]));
  check(r.soldados === 0, 'ningún soldado del atlas hace de fuego · ' + r.soldados);
  check(Object.values(r.solidez).every((v) => v >= 0.34), 'enemigos sólidos en cada cuadro · ' + JSON.stringify(r.solidez));
  check(['frente', 'alto', 'bajo'].every((k) => Math.abs(r.botas[k] - r.botas.pie) <= 1), 'al disparar Sofía pisa el suelo, no flota · ' + JSON.stringify(r.botas));
  check(Math.abs(r.botas.tamano - 1) < 0.12, 'en diagonal gira su brazo pintado, sin otro encima · ' + r.botas.tamano);
  check(r.una.n === 1 && r.una.t === '🔫1' && r.una.letra >= 15, 'con un arma se ve su icono y su nivel · ' + JSON.stringify(r.una));
  check(r.todas.n === 12 && r.todas.libre >= 8 && r.todas.letra >= 12, 'con todas las armas y mejoras no llegan al reloj ni al aviso · ' + JSON.stringify(r.todas));
  check(page.errores.length === 0, 'dibujos sin errores: ' + (page.errores[0] || 'ninguno'));
  await page.context().close();
}
async function pruebasPuenteCalidad(browser) {
  let page = await abrirPuente(browser, '', { width: 915, height: 412 }, 2.625);
  const tel = await page.evaluate(() => [CV.width, Math.round(innerWidth * devicePixelRatio)]);
  check(Math.abs(tel[0] - tel[1]) <= 1, 'Puente Grande en teléfono: un píxel del lienzo por píxel de la pantalla · ' + tel.join(' de '));
  await page.evaluate(() => {
    const d = window.draw; window.draw = () => { const t = performance.now() + 40; while (performance.now() < t) { /* ocupado */ } d(); };
    startRun(); P.hp = P.maxHp = 1e6;
  });
  const v = await page.evaluate(vigilar, { lienzo: 'game', ms: 12000, listo: 2 }), q = await page.evaluate(() => ADAPTIVE.quality);
  check(v.cambios >= 2 && q < 1, 'Puente Grande ajusta su calidad para quien juega (sin ?qa=1) · ' + JSON.stringify({ ...v, nivel: q }));
  check(v.negros === 0, 'Puente Grande: ningún cuadro negro al ajustar la calidad');
  await page.context().close();
  for (const [opcion, nivel] of [['rendimiento', 0.7], ['alta', 1]]) {
    page = await abrirPuente(browser, '&calidad=' + opcion, { width: 960, height: 540 }, 1);
    const e = await page.evaluate(() => ({ nivel: ADAPTIVE.quality, sola: ADAPTIVE.enabled, ancho: CV.width }));
    check(e.nivel === nivel && !e.sola && e.ancho === Math.round(960 * nivel), 'Puente Grande obedece «calidad ' + opcion + '» · ' + JSON.stringify(e));
    await page.context().close();
  }
}
async function pruebasMenu(browser) {
  const page = await abrir(browser, 'Se_Me_Fue_El_Camion.html?qa=1&manual=1', { width: 640, height: 360 }, 1, VISTAS);
  await page.waitForFunction(() => window.CAMION_QA && window.CAMION_QA.G, null, { timeout: 30000 });
  const r = await page.evaluate(() => {
    const api = CAMION.IntegratedSurvive, abrir0 = api.open, pide = () => { api.open = () => true; CAMION_QA.start('puente_grande', 0, true); api.open = abrir0; return new URLSearchParams(api.query()).get('calidad'); };
    const boton = document.querySelector('#optionsPanel [data-opt="quality"]'), out = [[CAMION_QA.opt.quality + ' de fábrica', pide()]];
    for (let i = 0; i < 4; i++) { boton.click(); out.push([CAMION_QA.opt.quality, pide()]); }
    return out;
  });
  const espera = { '4k de fábrica': 'auto', auto: 'auto', alta: 'alta', rendimiento: 'rendimiento', '4k': 'alta' };
  check(r.length === 5 && r.every(([k, v]) => espera[k] === v), 'el menú le pasa a Puente Grande la calidad elegida · ' + r.map((x) => x.join(' → ')).join(' · '));
  await page.context().close();
}
async function pruebasGiro(browser) {
  const page = await abrir(browser, 'Se_Me_Fue_El_Camion.html?qa=1', { width: 640, height: 360 }, 1, VISTAS);
  await page.waitForFunction(() => window.CAMION_QA && window.CAMION_QA.G && window.CAMION_QA.G.state === 'menu', null, { timeout: 30000 });
  const pintado = () => page.evaluate(() => {
    const t = document.createElement('canvas'); t.width = 40; t.height = 24;
    const x = t.getContext('2d'); x.drawImage(document.querySelector('canvas'), 0, 0, 40, 24);
    const d = x.getImageData(0, 0, 40, 24).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] && d[i] + d[i + 1] + d[i + 2] > 12) n++;
    return Math.round(100 * n / 960);
  });
  await page.waitForTimeout(3000);
  const antes = await pintado(), r = [];
  for (const [width, height] of [[360, 640], [640, 360], [500, 400], [640, 360], [420, 600]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(450); r.push(await pintado()); await page.waitForTimeout(450);
  }
  check(antes > 90 && r.every((v) => v > 90), 'al girar la pantalla el menú no se queda sin fondo · ' + antes + ' % → ' + r.join(', '));
  check(page.errores.length === 0, 'menú sin errores: ' + (page.errores[0] || 'ninguno'));
  await page.context().close();
}

(async () => {
  const sistema = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find(fs.existsSync);
  const browser = await chromium.launch(sistema ? { executablePath: sistema, args: ['--no-sandbox'] } : {});
  try {
    await Promise.all([pruebas4K(browser), pruebasPuente(browser).then(() => pruebasDibujos(browser)).then(() => pruebasPuenteCalidad(browser)), pruebasNegro(browser, 'nivel').then(() => pruebasMenu(browser)).then(() => pruebasGiro(browser)),
      pruebasNegro(browser, 'calzada').then(() => pruebasNegro(browser, 'cross'))]);
  } finally { await browser.close(); }
  console.log((bad ? 'FALLA' : 'BIEN') + ' · ' + ok + ' bien, ' + bad + ' mal');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('FALLA · ' + (e && e.stack || e)); process.exit(1); });
