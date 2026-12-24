'use strict';
/* V116.4 · js/app/lienzo.js por dentro, sin navegador: quién dibuja, a qué resolución, a qué ritmo, y que las copias y las
   losetas no dejen huecos ni pierdan la cuenta de su memoria.   node --test tests/v116_4_dibujo.test.js */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const CODIGO = fs.readFileSync(path.join(__dirname, '../js/app/lienzo.js'), 'utf8');
const UA = { android: 'Mozilla/5.0 (Linux; Android 14; Teléfono) AppleWebKit/537.36 Chrome/130 Mobile', compu: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130', iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' };

function abre({ ua = UA.android, guardado = {}, consulta = '', ram = 8, dpr = 2.5 } = {}) {
  class Ctx {
    constructor(c, o) { this.canvas = c; this.o = o || {}; this.m = [1, 0, 0, 1, 0, 0]; this.globalAlpha = 1; this.globalCompositeOperation = 'source-over'; this.imageSmoothingEnabled = true; this.imageSmoothingQuality = 'low'; this.puestas = []; }
    drawImage(...a) { this.puestas.push({ a, m: this.m.slice(), alfa: this.globalAlpha }); }
    getTransform() { const [a, b, c, d, e, f] = this.m; return { a, b, c, d, e, f }; }
    setTransform(a, ...r) { this.m = typeof a === 'object' ? [a.a, a.b, a.c, a.d, a.e, a.f] : [a, ...r]; }
    translate(x, y) { this.m[4] += this.m[0] * x; this.m[5] += this.m[3] * y; }
    scale(x, y) { this.m[0] *= x; this.m[3] *= y; }
    save() {} restore() {} fillRect() {} clearRect() {}
  }
  class Lienzo { constructor() { this.width = 300; this.height = 150; } getContext(t, o) { return this.x || (this.x = new Ctx(this, o)); } }
  class Foto { constructor(w, h) { this.naturalWidth = w; this.naturalHeight = h; } }
  const caja = { navigator: { userAgent: ua, deviceMemory: ram }, location: { search: consulta, protocol: 'https:' }, performance: { now: () => caja.ahora }, devicePixelRatio: dpr, ahora: 0,
    localStorage: { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } },
    document: { createElement: () => new Lienzo() }, CanvasRenderingContext2D: Ctx, HTMLCanvasElement: Lienzo, HTMLImageElement: Foto, setTimeout, console };
  vm.runInNewContext(CODIGO, caja);
  return { LZ: caja.CAMION.Lienzo, caja, guardado, Lienzo, Foto };
}

test('en Android dibuja el procesador, en lo demás la gráfica, y la opción manda sobre los dos', () => {
  assert.equal(abre().LZ.procesador, true); assert.equal(abre({ ua: UA.compu }).LZ.procesador, false); assert.equal(abre({ ua: UA.iphone }).LZ.procesador, false);
  assert.equal(abre({ guardado: { 'camion-opt-dibujo': 'grafica' } }).LZ.procesador, false);
  assert.equal(abre({ ua: UA.compu, guardado: { 'camion-opt-dibujo': 'procesador' } }).LZ.procesador, true);
  assert.equal(abre({ guardado: { 'camion-opt-dibujo': 'cualquier cosa' } }).LZ.procesador, true, 'un valor raro es automático');
  assert.equal(abre({ guardado: { 'camion-opt-dibujo': 'grafica' }, consulta: '?dibujo=procesador' }).LZ.procesador, true);
  // Todos los lienzos de la página van del mismo lado; si uno quedara en la gráfica, habría que traerlo de regreso en cada cuadro.
  assert.equal(new (abre().Lienzo)().getContext('2d').o.willReadFrequently, true); assert.equal(new (abre({ ua: UA.compu }).Lienzo)().getContext('2d').o.willReadFrequently, undefined);
});

test('la resolución respeta el teléfono: más nítida que antes, menos con poca memoria, nunca más que la pantalla', () => {
  const ancho = (d, w = 919) => Math.round(w * d), { LZ } = abre();
  assert.equal(ancho(LZ.densidad(919, 432, 'auto')), 1654); assert.ok(919 * 432 * LZ.densidad(919, 432, 'auto') ** 2 <= 1.31e6);
  assert.ok(abre({ ram: 3 }).LZ.densidad(919, 432, 'auto') < LZ.densidad(919, 432, 'auto'));
  assert.ok(LZ.densidad(919, 432, '4k') > LZ.densidad(919, 432, 'alta') && LZ.densidad(919, 432, 'alta') > LZ.densidad(919, 432, 'auto'));
  assert.equal(abre({ dpr: 1 }).LZ.densidad(919, 432, '4k'), 1);
  assert.ok(LZ.NIVELES.every((v, i, l) => !i || v < l[i - 1]) && LZ.NIVELES[0] === 1);
});

/* Una partida de mentiras: cada cuadro tarda `ms()` y tiene ocupado al hilo `ocupado`. Devuelve los cambios que pidió. */
function juega(R, segundos, ms, ocupado, reloj = { t: 0, ema: 16.667 }) {
  const cambios = [], fin = reloj.t + segundos * 1000;
  while (reloj.t < fin) {
    const m = ms(reloj); reloj.t += m; reloj.ema += (m - reloj.ema) * 0.08; R.ocupado = ocupado;
    const c = R.mide(m, reloj.ema, reloj.t, false); if (c !== null) cambios.push(c);
  }
  return cambios;
}

test('empieza en la medida que aguantó este teléfono y Puente Grande aprende de la del juego', () => {
  assert.equal(abre().LZ.ritmo('n').calidad, 0.83); assert.equal(abre({ guardado: { n: '3' } }).LZ.ritmo('n').calidad, 0.55); assert.equal(abre({ guardado: { n: 'x' } }).LZ.ritmo('n').calidad, 0.83);
  assert.equal(abre({ guardado: { otra: '2' } }).LZ.ritmo('n', 'otra').calidad, 0.68); assert.equal(abre({ guardado: { otra: '2', n: '0' } }).LZ.ritmo('n', 'otra').calidad, 1);
});

test('va lento: baja de medida, lo recuerda, y en la última se queda tan fluido como pueda', () => {
  const { LZ, guardado } = abre(), R = LZ.ritmo('n'), reloj = { t: 0, ema: 16.667 };
  assert.deepEqual(juega(R, 60, () => 31, 30, reloj), [0.55], 'tan lento baja dos de una vez, y no vuelve a cambiar'); assert.equal(guardado.n, '3');
  assert.deepEqual(juega(LZ.ritmo('otro'), 60, () => 24, 22), [0.68, 0.55], 'a 41 por segundo baja de una en una y ahí se queda');
  let j = 0; const carga = abre({ guardado: { n: '1' } }).LZ.ritmo('n'); assert.deepEqual(juega(carga, 30, () => (j++ % 200 === 0 ? 240 : 16.7), 12), [], 'una carga no es lentitud');
  j = 0; assert.deepEqual(juega(abre().LZ.ritmo('n'), 60, () => (j++ % 12 === 0 ? 33.3 : 16.7), 15), [], 'un tropiezo suelto tampoco');
});

test('en una pantalla de 120 Hz se dibujan 60, en una de 90 las 90, y si va lento no se pierde ningún cuadro más', () => {
  const pantalla = (hz, trabajo) => {   // el navegador pide un cuadro por refresco; si el hilo sigue ocupado, lo entrega al desocuparse con la hora del último refresco
    const { LZ, caja } = abre(), R = LZ.ritmo('n'), v = 1000 / hz; let libre = 0, ultimo = 0, n = 0, h = 0;
    for (;;) { caja.ahora = Math.max(h, libre); if (caja.ahora >= 10000) return n / 10;
      if (R.empieza(h - ultimo)) { n++; ultimo = h; libre = caja.ahora + trabajo; }
      h = Math.max(h + v, Math.floor(libre / v) * v); }
  };
  for (const [hz, bien] of [[60, 60], [90, 90], [120, 60]]) { const f = pantalla(hz, 5); assert.ok(Math.abs(f - bien) < 1, `${hz} Hz sobrado: ${f}`); }   // a 90, saltar uno de cada dos daría 45
  for (const hz of [60, 90, 120]) for (const ms of [20, 25, 32, 40]) { const f = pantalla(hz, ms); assert.ok(f > 0.96 * 1000 / ms, `${hz} Hz con ${ms} ms de trabajo: ${f} por segundo`); }
});

test('sobra tiempo: sube, pero no vuelve en esta sesión a la medida que ya no aguantó', () => {
  const { LZ } = abre(), R = LZ.ritmo('n'), reloj = { t: 0, ema: 16.667 }; assert.deepEqual(juega(R, 20, () => 16.7, 5, reloj), [1]);
  const S = LZ.ritmo('m'), r2 = { t: 0, ema: 16.667 }; assert.deepEqual(juega(S, 3, () => 22, 20, r2), [0.68]); assert.deepEqual(juega(S, 90, () => 16.7, 4, r2), [], 'la de .83 ya no aguantó');
  assert.equal(R.mide(40, 40, 1e6, true), null, 'entrando a un tramo no se juzga');
});

test('las copias cuentan bien su memoria aunque pasen cientos de medidas distintas', () => {
  const { LZ, Lienzo, Foto } = abre(), c = new Lienzo(); c.width = 910; c.height = 428; const x = LZ.prepara(c.getContext('2d')), im = new Foto(400, 400);
  for (let w = 20; w < 200; w++) for (const h of [w, w + 1, w + 2]) for (let k = 0; k < 6; k++) { LZ.nuevoCuadro(); x.drawImage(im, 5, 5, w, h); }
  const real = im.lzCopias.reduce((s, e) => s + (e.c ? e.w * e.h * 4 : 0), 0) / 1048576;
  assert.ok(im.lzCopias.length <= 262, 'la lista no crece sin fin'); assert.ok(LZ.medidas().copias > 400); assert.ok(Math.abs(LZ.medidas().mb - real) < 0.11, `cuenta ${LZ.medidas().mb} MB y son ${real.toFixed(2)}`);
  LZ.vacia(); assert.equal(LZ.medidas().mb, 0); assert.equal(im.lzCopias, null);
});

test('una imagen que siempre sale igual se reduce una vez y luego se pone tal cual, en píxeles enteros', () => {
  const { LZ, Lienzo, Foto } = abre(), c = new Lienzo(); c.width = 910; c.height = 428; const x = LZ.prepara(c.getContext('2d')), im = new Foto(300, 300);
  for (let k = 0; k < 8; k++) { LZ.nuevoCuadro(); x.puestas.length = 0; x.drawImage(im, 10.4, 20.7, 60, 60); }
  assert.equal(x.puestas.length, 1); const p = x.puestas[0]; assert.notEqual(p.a[0], im, 'sale de la copia'); assert.equal(p.a.length, 3); assert.ok(Number.isInteger(p.a[1]) && Number.isInteger(p.a[2])); assert.deepEqual(p.m, [1, 0, 0, 1, 0, 0]);
  assert.equal(LZ.medidas().copias, 2, 'la de paso, mientras se ve que la medida se repite, y la buena');
});

test('las losetas cubren todo sin huecos ni encimarse, se pintan una vez y se rehacen si les faltó una imagen', () => {
  const { LZ, Lienzo } = abre(), c = new Lienzo(); c.width = 910; c.height = 428; const x = c.getContext('2d'), capa = LZ.capa('piso', 256, 256); let pintadas = 0, falta = true;
  const pinta = () => { pintadas++; return !falta; };
  const cubre = (ox, oy, x0, y0, x1, y1) => {
    LZ.nuevoCuadro(); x.puestas.length = 0; LZ.pon(x, LZ.capa('piso', 256, 256), ox, oy, x0, y0, x1, y1, pinta); let area = 0; const R = x.puestas.map((p) => p.a.slice(5));
    for (const [a, b, w, h] of R) { assert.ok([a, b, w, h].every(Number.isInteger) && a >= x0 && b >= y0 && a + w <= x1 && b + h <= y1); area += w * h; }
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const [a, b, w, h] = R[i], [d, e, u, v] = R[j]; assert.ok(a + w <= d || d + u <= a || b + h <= e || e + v <= b, 'dos losetas encimadas'); }
    assert.equal(area, (x1 - x0) * (y1 - y0), 'quedó un hueco');
  };
  cubre(0, 0, 0, 0, 910, 428); const n = pintadas; assert.equal(n, 8); cubre(0, 0, 0, 0, 910, 428); assert.equal(pintadas, 2 * n, 'sin su imagen se rehace');
  falta = false; cubre(0, 0, 0, 0, 910, 428); pintadas = 0; for (let k = 0; k < 20; k++) cubre(0, 0, 0, 0, 910, 428); assert.equal(pintadas, 0, 'quieto no se pinta nada');
  for (let k = 1; k <= 600; k++) { const antes = pintadas; cubre(-k * 3, Math.round(Math.sin(k / 40) * 90), 0, 60, 910, 428); assert.ok(pintadas - antes <= 2, 'caminando se prepara a lo más un pedazo antes de que asome'); }
  assert.ok(capa.mapa.size > 8);
  // Con la vista alejada (la moto en el aire) salen los mismos pedazos, estirados: tampoco hay huecos y también se adelantan.
  let primero = 0; for (let k = 0; k < 500; k++) { const antes = pintadas; LZ.nuevoCuadro(); x.puestas.length = 0; LZ.ponA(x, LZ.capa('piso', 256, 256), -2000 - k * 5, 0, 0.8, 0, 0, 910, 428, pinta);
    if (!k) primero = pintadas - antes; else assert.ok(pintadas - antes <= 1, 'de uno en uno'); const R = x.puestas.map((p) => p.a.slice(5)).filter((r) => r[1] === 0).sort((p, q) => p[0] - q[0]);
    assert.ok(R[0][0] <= 0 && R[R.length - 1][0] + R[R.length - 1][2] >= 910); for (let i = 1; i < R.length; i++) assert.equal(R[i][0], R[i - 1][0] + R[i - 1][2]); }
  assert.ok(primero >= 1);
});

test('el juego y Puente Grande comparten las reglas, y el principal descansa mientras Puente Grande está abierto', () => {
  const lee = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), main = lee('js/app/main.js'), puente = lee('puente_grande_sobrevive.html'), render = lee('js/app/render.js');
  assert.match(main, /NS\.Lienzo\.ritmo\('camion-nivel-dibujo'\)/); assert.match(puente, /LZ\.ritmo\('camion-nivel-puente', 'camion-nivel-dibujo'\)/); assert.match(render, /LZ\.densidad\(vw, vh, ropt\.quality\)/); assert.match(puente, /LZ\.densidad\(cssW, cssH, PG_OPTS\.calidad\)/);
  assert.match(main, /if \(zonaOverlay \|\| \(document\.body\.classList\.contains\('surviveOn'\) && !\(NS\.ToxiPlayer && NS\.ToxiPlayer\.active\)\)\) \{ last = now; acc = 0;/);
  assert.equal((main.match(/R\.libera\(\);/g) || []).length, 2, 'al abrir Zona Cero y al abrir Puente Grande');
  assert.match(lee('js/app/ui.js') + lee('Se_Me_Fue_El_Camion.html') + main, /camion-opt-dibujo|data-opt="dibujo"/);
});
