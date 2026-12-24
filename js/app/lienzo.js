/* ============================================================================
   SE ME FUE EL CAMIÓN · js/app/lienzo.js · V116.4
   Quién dibuja el lienzo del juego, y dibujos ya hechos a la medida.

   Por qué existe. En un teléfono Android de verdad, la V116.3 iba lenta y a saltos, y al brincar salían cuadritos negros
   y de colores encima del juego. Medidos sobre las capturas: bloques de 4 × 4 px del lienzo, siempre en las mismas filas
   y columnas de cada grupo de 16 × 16, y nunca sobre los botones (que son HTML). Así guarda la imagen comprimida la
   gráfica de un teléfono: todo apunta a que se estropea cuando el lienzo se guarda y se vuelve a leer a medio cuadro.
   Lo que obligaba a eso eran las imágenes que se reescalaban en cada cuadro (la estela azul del brinco, las luces, los
   fondos de la ciudad): 7 pasadas por cuadro contra 4 de la V67.

   Qué hace:
   1. En Android el lienzo lo dibuja el PROCESADOR (`willReadFrequently`): la gráfica solo recibe la imagen terminada y
      la pone en pantalla; no hay nada que guardar y releer a medio cuadro. En lo demás sigue la gráfica. Se puede
      elegir en Opciones → «Dibujo del juego», o con ?dibujo=procesador | grafica.
   2. COPIAS: una imagen que siempre sale al mismo tamaño se guarda UNA vez ya reducida, con más cuidado que antes, y
      desde ahí se pone tal cual.
   3. MAPAS: descomprimir una pintura grande tarda, y el navegador lo hacía justo en el cuadro en que se dibujaba por
      primera vez: el juego se quedaba congelado (80 a 100 ms por lámina en una computadora; `decode()` no lo evita). Ahora
      se descomprimen aparte, y la imagen no cuenta como lista hasta que ya está.
   4. LOSETAS: los fondos (una pintura más grande que la pantalla, o todo lo que está pegado al mundo) se guardan ya
      terminados —con su velo, su noche, sus orillas— en pedazos, y en cada cuadro solo se copian los que se ven. Al
      caminar se prepara un pedazo por cuadro, antes de que asome.
   ============================================================================ */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  const doc = root.document, C2 = root.CanvasRenderingContext2D, HC = root.HTMLCanvasElement;
  const nav = root.navigator || {};

  /* ---------- 1 · Quién dibuja ---------- */
  const MODOS = ['auto', 'procesador', 'grafica'], CLAVE = 'camion-opt-dibujo';
  function pedido() {
    try {
      const q = /[?&]dibujo=(procesador|grafica)/.exec((root.location && root.location.search) || '');
      if (q) return q[1];
      const g = root.localStorage && root.localStorage.getItem(CLAVE);
      if (MODOS.includes(g)) return g;
    } catch (e) { /* sin almacenamiento: automático */ }
    return 'auto';
  }
  const ANDROID = /Android/i.test(nav.userAgent || '');
  const PEDIDO = pedido(), PROCESADOR = PEDIDO === 'procesador' || (PEDIDO === 'auto' && ANDROID);

  /* Todos los lienzos del juego tienen que vivir del mismo lado: si uno auxiliar viviera en la gráfica, ponerlo sobre el
     principal obligaría a traerlo de regreso en cada cuadro. Por eso se decide aquí, en un solo lugar y antes de que se
     cree el primero, y no en cada uno de los cincuenta sitios que crean lienzos. */
  if (PROCESADOR && HC && !HC.prototype.getContext.camion) {
    const nativo = HC.prototype.getContext;
    const nuevo = function (tipo, o) { return tipo === '2d' ? nativo.call(this, tipo, Object.assign({ willReadFrequently: true }, o)) : nativo.apply(this, arguments); };
    nuevo.camion = true;
    HC.prototype.getContext = nuevo;
  }

  /* ---------- 2 · Imágenes ya descomprimidas ---------- */
  const conMapa = typeof root.createImageBitmap === 'function' && typeof root.fetch === 'function' && !/^file:/.test((root.location && root.location.protocol) || '');
  let hora = 1, pesoMapas = 0;   // `hora`: el cuadro en curso, para saber qué imagen lleva más tiempo sin usarse
  const mapas = new Set(), TOPE_MAPAS = ((nav.deviceMemory || 4) > 4 ? 200 : 110) * 1048576;
  if (C2 && conMapa && !C2.prototype.drawImage.camion) {
    const nativo = C2.prototype.drawImage;
    const con = function (im) { if (im && im.mapa) { im.mapaUso = hora; arguments[0] = im.mapa; } return nativo.apply(this, arguments); };
    con.camion = true;
    C2.prototype.drawImage = con;
  }
  /** ¿Viene sin transparencia? Lo dice el encabezado del archivo. Entonces sus copias se ponen de corrido, sin mezclar con lo
      de abajo (tres veces más barato). */
  async function sinAlfa(b) {
    const d = new Uint8Array(await b.slice(0, 32).arrayBuffer()), t = (i) => String.fromCharCode(d[i], d[i + 1], d[i + 2], d[i + 3]);
    if (d[0] === 0xff && d[1] === 0xd8) return true;   // JPEG
    if (t(0) !== 'RIFF' || t(8) !== 'WEBP') return false;
    const k = t(12);
    return k === 'VP8 ' || (k === 'VP8X' && !(d[20] & 16)) || (k === 'VP8L' && !(d[24] & 16));
  }
  /** Descomprime fuera del hilo del juego una imagen ya cargada (las chicas no lo necesitan). Cumple cuando se puede dibujar. */
  async function mapea(im, src) {
    const px = im.naturalWidth * im.naturalHeight;
    if (!conMapa || px < 120000 || px > 3e7) { im.espera = false; return; }
    setTimeout(() => { im.espera = false; }, 4000);   // si algo se atora, se dibuja como siempre
    try {
      const r = await root.fetch(src, { cache: 'force-cache' });
      if (r.ok) {
        const b = await r.blob(), m = await root.createImageBitmap(b);
        im.opaca = await sinAlfa(b); im.mapa = m; im.mapaUso = hora; mapas.add(im); pesoMapas += px * 4;
      }
    } catch (e) { /* sin mapa se dibuja como siempre */ }
    im.espera = false;
    if (pesoMapas > TOPE_MAPAS) for (const v of [...mapas].sort((a, b) => a.mapaUso - b.mapaUso)) { if (pesoMapas <= TOPE_MAPAS * 0.8 || v.mapaUso > hora - 240) break; suelta(v); }
  }
  /** La imagen ya no se va a usar: devuelve su memoria. */
  function suelta(im) {
    if (!im || !im.mapa) return;
    const m = im.mapa; im.mapa = null; mapas.delete(im); pesoMapas -= m.width * m.height * 4; m.close();
  }

  const dibuja = C2 && C2.prototype.drawImage;
  const TOPE = ((nav.deviceMemory || 4) > 4 ? 96 : 56) * 1048576;   // memoria máxima entre copias y losetas
  let bytes = 0, cuadro = 1, gasto = 0;
  const cuenta = { copias: 0, losetas: 0, directas: 0, fuera: 0 };
  const lienzo = (w, h) => { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };
  const anchoDe = (im) => im.naturalWidth || im.videoWidth || im.width || 0, altoDe = (im) => im.naturalHeight || im.videoHeight || im.height || 0;
  /** Marca un lienzo que ya no va a cambiar: de él también se pueden guardar copias. */
  function fija(c) { if (c) c.fija = true; return c; }
  const Imagen = root.HTMLImageElement || function () {};
  const esFija = (im) => im.fija === true || im instanceof Imagen;

  /** Reduce a mitades exactas y al final ajusta: sin dientes ni puntos sueltos aunque se achique mucho. */
  function reduce(im, sx, sy, sw, sh, w, h, esp) {
    let src = im, x = sx, y = sy, aw = sw, ah = sh;
    while (aw >= 2 * w && ah >= 2 * h && aw > 2 && ah > 2) {
      const nw = Math.max(1, Math.round(aw / 2)), nh = Math.max(1, Math.round(ah / 2)), m = lienzo(nw, nh), k = m.getContext('2d');
      k.imageSmoothingEnabled = true; k.imageSmoothingQuality = 'low';
      dibuja.call(k, src, x, y, aw, ah, 0, 0, nw, nh);
      src = m; x = 0; y = 0; aw = nw; ah = nh;
    }
    const c = lienzo(w, h), k = c.getContext('2d', { alpha: im.opaca !== true });
    k.imageSmoothingEnabled = true; k.imageSmoothingQuality = aw > w * 1.02 ? 'medium' : 'high';
    if (esp) { k.translate(w, 0); k.scale(-1, 1); }
    dibuja.call(k, src, x, y, aw, ah, 0, 0, w, h);
    return fija(c);
  }

  /* ---------- 3 · Copias a la medida ----------
     Cada imagen lleva su lista de medidas (casi siempre una o dos). Una medida se guarda cuando ya salió en varios cuadros:
     algo que late, crece o se aplasta cambia de tamaño a cada rato y no conviene guardarlo; ése sale de la mitad, el
     cuarto… más cercano, que se guarda una sola vez. */
  const NUEVAS_POR_CUADRO = 7e5, REPITE = 5;   // px que se reducen como mucho en un cuadro (lo demás se dibuja directo y espera); cuadros con la misma medida para guardarla
  const listas = new Set();
  function entrada(im, sx, sy, sw, sh, w, h, esp = false) {   // esp: volteada, como en un espejo
    let l = im.lzCopias;
    if (!l) { l = im.lzCopias = []; listas.add(im); }
    for (let i = 0; i < l.length; i++) {
      const e = l[i];
      if (e.w === w && e.h === h && e.sx === sx && e.sy === sy && e.sw === sw && e.sh === sh && e.esp === esp) {
        if (i > 3) { l[i] = l[i >> 1]; l[i >> 1] = e; }   // las más pedidas, adelante
        return e;
      }
    }
    if (l.length > 260) for (const e of l.splice(130)) if (e.c) bytes -= e.w * e.h * 4;   // sin descontarlas, la cuenta crecía sola hasta el tope y se tiraba todo en cada cuadro
    const e = { sx, sy, sw, sh, w, h, esp, c: null, uso: 0, veces: 0 };
    l.push(e);
    return e;
  }
  function copia(e, im, veces) {
    if (e.c) { e.uso = cuadro; return e.c; }
    if (e.uso !== cuadro) { e.uso = cuadro; e.veces++; }
    if (e.veces < veces) return null;
    const cuesta = e.sw * e.sh + e.w * e.h;
    if (gasto > 0 && gasto + cuesta > NUEVAS_POR_CUADRO) return null;
    gasto += cuesta;
    e.c = reduce(im, e.sx, e.sy, e.sw, e.sh, e.w, e.h, e.esp); bytes += e.w * e.h * 4; cuenta.copias++;
    return e.c;
  }
  /** Si se pasa de memoria, suelta lo que lleva más tiempo sin salir en pantalla. */
  function limpia() {
    if (bytes <= TOPE) return;
    const v = [];
    for (const im of listas) for (const e of im.lzCopias) if (e.c && e.uso < cuadro - 2) v.push([e.uso, e.w * e.h * 4, e, null, 0]);
    for (const c of capas.values()) for (const [k, t] of c.mapa) if (t.uso < cuadro - 2) v.push([t.uso, c.peso, t, c, k]);
    v.sort((a, b) => a[0] - b[0]);
    for (const [, b, e, c, k] of v) {
      if (bytes <= TOPE * 0.75) break;
      if (c) { c.mapa.delete(k); guarda(c, e.c); } else e.c = null;
      bytes -= b; cuenta.fuera++;
    }
  }

  /** Con el suavizado sencillo: el mediano y el alto obligan a rehacer las reducciones de la imagen en cada cuadro. */
  function suave(x, im, sx, sy, sw, sh, dx, dy, dw, dh) {
    const q = x.imageSmoothingQuality;
    if (q === 'low') { dibuja.call(x, im, sx, sy, sw, sh, dx, dy, dw, dh); return; }
    x.imageSmoothingQuality = 'low';
    dibuja.call(x, im, sx, sy, sw, sh, dx, dy, dw, dh);
    x.imageSmoothingQuality = q;
  }
  const GRANDE = 60000;   // px: de aquí para arriba se pone por losetas, en píxeles enteros
  /** El drawImage del lienzo del juego. */
  function rapido(im, a, b, c, d, e, f, g, h) {
    const iw = anchoDe(im), ih = altoDe(im), n = arguments.length;
    let sx = 0, sy = 0, sw = iw, sh = ih, dx = a, dy = b, dw = iw, dh = ih;
    if (n >= 9) { sx = a; sy = b; sw = c; sh = d; dx = e; dy = f; dw = g; dh = h; } else if (n >= 5) { dw = c; dh = d; }
    if (!(iw > 0 && sw > 0 && sh > 0) || !dw || !dh) return dibuja.apply(this, arguments);
    if (!esFija(im) || !this.imageSmoothingEnabled) { cuenta.directas++; suave(this, im, sx, sy, sw, sh, dx, dy, dw, dh); return undefined; }
    const m = this.getTransform(), ma = m.a, mb = m.b, mc = m.c, md = m.d, kx = mb ? Math.hypot(ma, mb) : Math.abs(ma), ky = mc ? Math.hypot(mc, md) : Math.abs(md);
    const W = Math.abs(dw) * kx, H = Math.abs(dh) * ky;
    if (W < 0.4 || H < 0.4) return undefined;
    if (PROCESADOR && W * H >= GRANDE && W < 8192 && H < 8192) {   // grande: por tiras si ya salió tres veces a esta medida; si va cambiando, directo
      if (!mb && !mc && dw > 0 && dh > 0 && ma > 0 && md > 0) {
        const w = Math.round(W), hh = Math.round(H), en = entrada(im, sx, sy, sw, sh, w, hh);
        if (en.uso !== cuadro) { en.uso = cuadro; en.veces++; }
        if (en.veces > 2) { imagen(this, im, sx, sy, sw, sh, Math.round(ma * dx + m.e), Math.round(md * dy + m.f), w, hh); return undefined; }
      }
      cuenta.directas++; suave(this, im, sx, sy, sw, sh, dx, dy, dw, dh); return undefined;
    }
    const ex = W / sw, ey = H / sh, recta = PROCESADOR && !mb && !mc && md * dh > 0;   // recta: sin girar; se puede poner en píxeles enteros
    if (W * H > 1.2e6 || (!recta && ex > 0.96 && ex < 1.6 && ey > 0.96 && ey < 1.6)) { cuenta.directas++; suave(this, im, sx, sy, sw, sh, dx, dy, dw, dh); return undefined; }
    const w = Math.max(1, Math.round(W)), hh = Math.max(1, Math.round(H)), en = entrada(im, sx, sy, sw, sh, w, hh, recta && ma * dw < 0), q = copia(en, im, REPITE);
    if (q) {
      if (!recta) { suave(this, q, 0, 0, w, hh, dx, dy, dw, dh); return undefined; }
      // En píxeles enteros se copia tal cual (a medio píxel hay que mezclar vecinos: hasta siete veces más caro). Va
      // centrada de lado y apoyada abajo, para que los pies no se despeguen del piso.
      const X = Math.round(ma * (dx + dw / 2) + m.e - w / 2), Y = Math.round(md * (dy + dh) + m.f) - hh;
      this.setTransform(1, 0, 0, 1, 0, 0); dibuja.call(this, q, X, Y); this.setTransform(m);
      return undefined;
    }
    if (ex < 0.5 && ey < 0.5) {   // medida que va cambiando: la mitad, el cuarto… más cercano
      let p = 2; while (ex * p * 2 <= 1 && ey * p * 2 <= 1) p *= 2;
      const mw = Math.max(1, Math.round(sw / p)), mh = Math.max(1, Math.round(sh / p)), q2 = copia(entrada(im, sx, sy, sw, sh, mw, mh), im, 1);
      if (q2) { suave(this, q2, 0, 0, mw, mh, dx, dy, dw, dh); return undefined; }
    }
    cuenta.directas++;
    suave(this, im, sx, sy, sw, sh, dx, dy, dw, dh);
    return undefined;
  }
  /** Un resplandor o un punto (imagen entera), a una medida par y en píxeles enteros: sale siempre de una copia. */
  function sello(x, im, dx, dy, dw, dh, alfa) {
    const m = x.getTransform(), W = dw * Math.hypot(m.a, m.b), H = dh * Math.hypot(m.c, m.d), a0 = x.globalAlpha;
    if (!(W >= 0.5 && H >= 0.5)) return;
    const w = Math.max(2, 2 * Math.round(W / 2)), h = Math.max(2, 2 * Math.round(H / 2)), q = W * H < 4e5 && copia(entrada(im, 0, 0, anchoDe(im), altoDe(im), w, h), im, 1);
    x.globalAlpha = alfa;
    if (q) {
      const cx = dx + dw / 2, cy = dy + dh / 2, X = Math.round(m.a * cx + m.c * cy + m.e - w / 2), Y = Math.round(m.b * cx + m.d * cy + m.f - h / 2);
      x.setTransform(1, 0, 0, 1, 0, 0); dibuja.call(x, q, X, Y); x.setTransform(m);
    } else suave(x, im, 0, 0, anchoDe(im), altoDe(im), dx, dy, dw, dh);
    x.globalAlpha = a0;
  }
  /** Un lienzo ya hecho a su medida, con su esquina en (dx, dy) del mundo: se pone tal cual, en píxeles enteros. */
  function clava(x, c, dx, dy, alfa = 1) {
    const m = x.getTransform(), a0 = x.globalAlpha;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = alfa;
    dibuja.call(x, c, Math.round(m.a * dx + m.e), Math.round(m.d * dy + m.f));
    x.globalAlpha = a0; x.setTransform(m);
  }
  /** Parte un lienzo ya pintado en los pedazos que de verdad tienen dibujo, para no copiar lo vacío en cada cuadro (una
      cuerda en diagonal ocupa un rectángulo enorme casi todo vacío). Devuelve [{ c, x, y, w, h }]. */
  function recorta(c, ancho = 128) {
    const w = c.width, h = c.height, d = new Uint32Array(c.getContext('2d').getImageData(0, 0, w, h).data.buffer), out = [], n = Math.max(1, Math.round(w / ancho));
    for (let s = 0; s < n; s++) {
      const a = Math.round(s * w / n), b = Math.round((s + 1) * w / n);
      let ini = -1, nada = 0;
      const cierra = (fin) => {
        let x0 = b, x1 = a, llena = true;
        for (let j = ini; j < fin; j++) for (let i = a, k = j * w + a; i < b; i++, k++) {
          if (d[k]) { if (i < x0) x0 = i; if (i >= x1) x1 = i + 1; }
        }
        for (let j = ini; llena && j < fin; j++) for (let k = j * w + x0, f = j * w + x1; k < f; k++) if (d[k] >>> 24 !== 255) { llena = false; break; }
        const q = lienzo(x1 - x0, fin - ini);
        dibuja.call(q.getContext('2d', { alpha: !llena }), c, x0, ini, x1 - x0, fin - ini, 0, 0, x1 - x0, fin - ini);   // sin nada translúcido se copia de corrido
        out.push({ c: q, x: x0, y: ini, w: x1 - x0, h: fin - ini }); ini = -1;
      };
      for (let j = 0; j < h; j++) {
        let hay = false;
        for (let k = j * w + a, f = j * w + b; k < f; k++) if (d[k]) { hay = true; break; }
        if (hay) { if (ini < 0) ini = j; nada = 0; } else if (ini >= 0 && ++nada > 10) { cierra(j - nada + 1); nada = 0; }
      }
      if (ini >= 0) cierra(h - nada);
    }
    return out;
  }
  /** Prepara el contexto del juego: desde aquí sus drawImage usan las copias. */
  function prepara(x) { if (x && dibuja && !x.lzListo) { x.lzListo = true; x.drawImage = rapido; } return x; }

  /* ---------- 4 · Losetas ---------- */
  const capas = new Map(), sueltas = new Map();
  function guarda(c, cv) { const k = c.tw + 'x' + c.th + (c.opaca ? 'o' : ''), l = sueltas.get(k); if (!l) sueltas.set(k, [cv]); else if (l.length < 6) l.push(cv); }
  /** Una capa de losetas de tw × th px. `clave` incluye todo lo que cambia su dibujo (pintura, tamaño, velo). */
  function capa(clave, tw = 256, th = 256, opaca = true) {
    let c = capas.get(clave);
    if (!c) { c = { clave, tw, th, opaca, peso: tw * th * 4, mapa: new Map(), ox: NaN, oy: NaN, uso: 0 }; capas.set(clave, c); if (capas.size > 40) olvida(); }
    c.uso = cuadro;
    return c;
  }
  function olvida() { for (const [k, c] of capas) if (c.uso < cuadro - 900) { for (const t of c.mapa.values()) bytes -= c.peso; c.mapa.clear(); capas.delete(k); } }
  const llave = (i, j) => (j + 4096) * 8192 + (i + 4096);
  function hazLoseta(c, i, j, pinta, t) {
    if (!t) {
      const l = sueltas.get(c.tw + 'x' + c.th + (c.opaca ? 'o' : '')), cv = (l && l.pop()) || lienzo(c.tw, c.th);
      t = { c: cv, x: cv.getContext('2d', { alpha: !c.opaca }), uso: cuadro, lista: false };
      c.mapa.set(llave(i, j), t); bytes += c.peso;
    }
    const x = t.x;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    if (c.opaca) { x.fillStyle = '#101725'; x.fillRect(0, 0, c.tw, c.th); } else x.clearRect(0, 0, c.tw, c.th);
    x.save();
    t.lista = pinta(x, i * c.tw, j * c.th, c.tw, c.th) !== false;
    x.restore();
    gasto += c.tw * c.th * 2; cuenta.losetas++;
    return t;
  }
  /** Pone lo visible de una capa. (ox, oy): dónde cae su origen, en px enteros del lienzo; (x0, y0)–(x1, y1): el pedazo
      del lienzo que hay que cubrir. `pinta(ctx, X, Y, w, h)` dibuja una loseta (desde (X, Y) de la capa) y devuelve false
      si le faltó una imagen: esa loseta se rehace en el cuadro siguiente. */
  function pon(x, c, ox, oy, x0, y0, x1, y1, pinta, alfa = 1) {
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(x.canvas.width, x1); y1 = Math.min(x.canvas.height, y1);
    if (x1 <= x0 || y1 <= y0) return;
    const { tw, th, mapa } = c, i0 = Math.floor((x0 - ox) / tw), i1 = Math.floor((x1 - 1 - ox) / tw), j0 = Math.floor((y0 - oy) / th), j1 = Math.floor((y1 - 1 - oy) / th);
    const m = x.getTransform(), a0 = x.globalAlpha;
    x.setTransform(1, 0, 0, 1, 0, 0); if (alfa !== 1) x.globalAlpha = a0 * alfa;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      let t = mapa.get(llave(i, j));
      if (!t && c.dentro && !c.dentro(i * tw, j * th, tw, th)) continue;
      if (!t || !t.lista) t = hazLoseta(c, i, j, pinta, t);
      t.uso = cuadro;
      const X = ox + i * tw, Y = oy + j * th, a = X > x0 ? X : x0, b = Y > y0 ? Y : y0, p = (X + tw < x1 ? X + tw : x1) - a, q = (Y + th < y1 ? Y + th : y1) - b;
      dibuja.call(x, t.c, a - X, b - Y, p, q, a, b, p, q);
    }
    if (alfa !== 1) x.globalAlpha = a0;
    x.setTransform(m);
    // Hacia donde se va moviendo: una loseta por cuadro, antes de que asome, y solo si en este cuadro no se hizo otra.
    if (gasto === 0 && alfa === 1 && c.visto !== cuadro) {
      const vx = ox - c.ox, vy = oy - c.oy;
      if (vx || vy) {
        const ii = vx < 0 ? i1 + 1 : vx > 0 ? i0 - 1 : null, jj = vy < 0 ? j1 + 1 : vy > 0 ? j0 - 1 : null;
        busca: for (let paso = 0; paso < 2; paso++) {
          if (paso === (Math.abs(vy) > Math.abs(vx) ? 1 : 0)) { if (ii != null) for (let j = j0; j <= j1; j++) if (falta(c, ii, j)) { hazLoseta(c, ii, j, pinta, null); break busca; } }
          else if (jj != null) for (let i = i0; i <= i1; i++) if (falta(c, i, jj)) { hazLoseta(c, i, jj, pinta, null); break busca; }
        }
      }
    }
    c.visto = cuadro; c.ox = ox; c.oy = oy;
  }
  /** Igual que `pon`, con la capa vista a otra escala: un mundo que se aleja un momento (la moto en el aire) sale de las
      mismas losetas, estiradas. Las orillas caen en píxeles enteros para que no se note la unión. */
  function ponA(x, c, ox, oy, s, x0, y0, x1, y1, pinta) {
    if (Math.abs(s - 1) < 1e-4) { pon(x, c, Math.round(ox), Math.round(oy), x0, y0, x1, y1, pinta); return; }
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(x.canvas.width, x1); y1 = Math.min(x.canvas.height, y1);
    if (x1 <= x0 || y1 <= y0) return;
    const { tw, th, mapa } = c, w = tw * s, h = th * s, i0 = Math.floor((x0 - ox) / w), i1 = Math.floor((x1 - 1 - ox) / w), j0 = Math.floor((y0 - oy) / h), j1 = Math.floor((y1 - 1 - oy) / h);
    const m = x.getTransform(), q = x.imageSmoothingQuality;
    x.setTransform(1, 0, 0, 1, 0, 0); x.imageSmoothingQuality = 'low';
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      let t = mapa.get(llave(i, j));
      if (!t && c.dentro && !c.dentro(i * tw, j * th, tw, th)) continue;
      if (!t || !t.lista) t = hazLoseta(c, i, j, pinta, t);
      t.uso = cuadro;
      const X = Math.round(ox + i * w), Y = Math.round(oy + j * h);
      dibuja.call(x, t.c, 0, 0, tw, th, X, Y, Math.round(ox + (i + 1) * w) - X, Math.round(oy + (j + 1) * h) - Y);
    }
    x.imageSmoothingQuality = q; x.setTransform(m);
    c.visto = cuadro; c.ox = NaN; c.oy = NaN;
  }
  /** ¿Vale la pena preparar esa loseta? `c.dentro(X, Y, w, h)` dice si ahí hay algo que pintar. */
  const falta = (c, i, j) => !c.mapa.has(llave(i, j)) && (!c.dentro || c.dentro(i * c.tw, j * c.th, c.tw, c.th));

  /** Una imagen grande, llevada a W × H px y puesta en (X, Y): se guarda por tiras y solo lo que se ve.
      `r`: recorte en px del lienzo; `velo`: [color, opacidad] que se deja ya puesto encima; `revela(ctx, W, H)`: cómo se
      pinta entera, si no es solo dibujarla; `espejo`: true o 1 de lado, 2 de cabeza, 3 los dos. Devuelve false si no se
      pudo (entonces se dibuja directo). */
  let serie = 0;
  function tiras(im, sx, sy, sw, sh, W, H, velo, revela, espejo) {
    const id = im.lzId || (im.lzId = ++serie);
    const c = capa(id + '|' + sx + '|' + sy + '|' + sw + '|' + sh + '|' + W + '|' + H + (velo ? '|' + velo[0] + velo[1].toFixed(3) : '') + (revela ? '|r' : '') + (espejo ? '|e' + +espejo : ''), Math.ceil(W / Math.ceil(W / 1700)), 128, im.opaca === true || !!revela);
    if (!c.pinta) {
      c.dentro = (a, b, w, h) => a < W && b < H && a + w > 0 && b + h > 0;
      c.pinta = (k, a, b, w, h) => {
        k.translate(-a, -b);
        if (espejo) { const de = espejo & 1, ca = espejo & 2; k.save(); k.translate(de ? W : 0, ca ? H : 0); k.scale(de ? -1 : 1, ca ? -1 : 1); }
        if (revela) revela(k, W, H); else dibuja.call(k, im, sx, sy, sw, sh, 0, 0, W, H);
        if (espejo) k.restore();
        if (velo && velo[1] > 0) { k.globalAlpha = velo[1]; k.fillStyle = velo[0]; k.fillRect(a, b, w, h); }
      };
    }
    return c;
  }
  function imagen(x, im, sx, sy, sw, sh, X, Y, W, H, r, velo, alfa, revela, espejo) {
    if (W < 1 || H < 1) return true;
    const c = tiras(im, sx, sy, sw, sh, W, H, velo, revela, espejo);
    pon(x, c, X, Y, r ? Math.max(r.x0, X) : X, r ? Math.max(r.y0, Y) : Y, r ? Math.min(r.x1, X + W) : X + W, r ? Math.min(r.y1, Y + H) : Y + H, c.pinta, alfa == null ? 1 : alfa);
    return true;
  }

  /** Un degradado vertical de un solo color, por franjas de opacidad pareja: con 8 bits por color un degradado de 0 a a0 solo
      tiene a0 × 255 tonos, así que se ve igual y cuesta la quinta parte. (x0, y0)–(x1, y1) en px del lienzo. */
  function franjas(x, color, a0, a1, x0, y0, x1, y1) {
    const n = Math.max(1, Math.min(Math.round(y1 - y0), Math.ceil(Math.abs(a1 - a0) * 255))), H = x.canvas.height, m = x.getTransform(), g = x.globalAlpha;
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = color;
    for (let i = 0, a = Math.round(y0); i < n; i++) {
      const b = Math.round(y0 + (y1 - y0) * (i + 1) / n), al = a0 + (a1 - a0) * (i + 0.5) / n;
      if (b > 0 && a < H && b > a && al > 0.002) { x.globalAlpha = g * al; x.fillRect(x0, a, x1 - x0, b - a); }
      a = b;
    }
    x.globalAlpha = g; x.setTransform(m);
  }

  /** Renglones de color liso (opacos), de arriba abajo desde y0: `col` es [[r, g, b], …], uno por px. Los iguales van juntos. */
  function renglones(x, col, x0, y0, x1) {
    const m = x.getTransform(), H = x.canvas.height, n = col.length;
    x.setTransform(1, 0, 0, 1, 0, 0);
    for (let a = 0; a < n;) {
      const c = col[a]; let b = a + 1;
      while (b < n && col[b][0] === c[0] && col[b][1] === c[1] && col[b][2] === c[2]) b++;
      if (y0 + b > 0 && y0 + a < H) { x.fillStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; x.fillRect(x0, y0 + a, x1 - x0, b - a); }
      a = b;
    }
    x.setTransform(m);
  }

  /* ---------- 5 · Resolución y ritmo cuando dibuja el procesador ----------
     Los usan el juego principal (main.js, render.js) y Puente Grande. Cada cambio de resolución obliga a rehacer los fondos
     guardados: no puede subir y bajar de a poquito como con la gráfica. Hay cuatro medidas (NIVELES). Se empieza en la última
     que aguantó este teléfono; baja si va lento más de un segundo seguido, y sube solo si al hilo le sobra la mitad del
     tiempo durante un buen rato, sin volver en esta sesión a una que ya no aguantó. */
  const NIVELES = [1, 0.83, 0.68, 0.55];
  /** Puntos del lienzo por punto de la pantalla, a calidad completa: cada píxel cuesta. 1,3 Mpx (0,9 con poca memoria); en un
      teléfono de 919 × 432 son 1654 × 778, más nítido que los 1112 × 523 a los que caía la V116.3. MÁXIMA y 4K piden más. */
  function densidad(vw, vh, calidad) {
    const extra = calidad === '4k' ? 1.5 : calidad === 'alta' ? 1.2 : 1, pixels = ((nav.deviceMemory || 4) > 4 ? 1300000 : 900000) * extra;
    return Math.min(root.devicePixelRatio || 1, 1.8 * Math.sqrt(extra), Math.sqrt(pixels / (vw * vh)));
  }
  /** `clave`: dónde se guarda la medida que aguantó; `otra`: de dónde se toma la primera vez. */
  function ritmo(clave, otra) {
    let nivel = 1, techo = 0, lento = 0, holgado = 0, ocupado = 0, mitad = false, espera60 = 12000, volvio = 0, quieto = 0, inicio = 0;
    try { for (const k of [otra, clave]) { const g = k ? root.localStorage.getItem(k) : null; if (g !== null && NIVELES[+g]) nivel = +g; } } catch (e) { /* sin almacenamiento */ }
    // Cuánto trabaja de verdad el hilo en cada cuadro: este mensaje llega cuando el navegador ya terminó de pintarlo.
    const canal = typeof root.MessageChannel === 'function' ? new root.MessageChannel() : null;
    if (canal) canal.port1.onmessage = () => { ocupado += (Math.min(100, root.performance.now() - inicio) - ocupado) * 0.05; };
    return {
      get calidad() { return NIVELES[nivel]; }, get nivel() { return nivel; }, get mitad() { return mitad; }, get ocupado() { return ocupado; }, set ocupado(v) { ocupado = v; },
      /** Al llegar un cuadro, `ms` después del anterior: false si toca saltárselo. En una pantalla de 120 Hz el navegador pide 120
          por segundo; la simulación es de 60, y dibujar el doble solo calienta el teléfono y deja la mitad del tiempo a cada uno.
          Los límites caen lejos de los múltiplos de 8,3, 11,1 y 16,7 ms: justo en uno, el reloj lo pasaría a veces sí y a veces no. */
      empieza(ms) { if (ms > 0 && ms < (mitad ? 21 : 10)) return false; if (canal) { inicio = root.performance.now(); canal.port2.postMessage(0); } return true; },
      /** Cada cuadro de una partida: lo que tardó, su promedio y la hora. Devuelve la calidad nueva, '30' o '60' si cambió el
          ritmo, o null si todo sigue igual. `cargando`: al entrar a un tramo no se juzga. */
      mide(ms, ema, ahora, cargando) {
        if (cargando || ms > 200) { lento = holgado = 0; return null; }
        if (mitad) {   // dibujando un cuadro sí y uno no: regresa a 60 cuando al hilo le sobra tiempo de verdad
          holgado = !(ocupado > 0) || ocupado > 14 ? 0 : ocupado < 12 ? holgado + ms : holgado;
          if (holgado <= espera60) return null;
          mitad = false; volvio = ahora; lento = holgado = 0; quieto = ahora + 1500; return '60';
        }
        const ultimo = nivel === NIVELES.length - 1;
        if (ema > (ultimo ? 21 : 19.6)) { lento += ms; holgado = 0; }   // 21: uno de cada cuatro cuadros llega tarde
        else if (ema < 17.8 && ocupado > 0 && ocupado < 8) { holgado += ms; lento = 0; }
        else { lento = ultimo ? Math.max(0, lento - ms) : 0; holgado = 0; }   // en la última, los ratos malos se van sumando: ir y venir entre 40 y 55 también cansa
        if (ahora < quieto) return null;
        /* Ni en la medida más ligera alcanza para 60: mejor 30 parejos que brincar entre 30 y 50, que es lo que se siente
           trabado. Si al volver a 60 no aguanta ni 20 s, la siguiente vez espera el doble antes de intentarlo. */
        if (ultimo && lento > 2000) {
          mitad = true; if (volvio && ahora - volvio < 20000) espera60 = Math.min(120000, espera60 * 2);
          lento = holgado = 0; return '30';
        }
        let n = nivel;
        if (lento > 1200) { n = Math.min(NIVELES.length - 1, nivel + (ema > 28 ? 2 : 1)); if (n !== nivel) techo = Math.max(techo, nivel + 1); }
        else if (holgado > 15000 && nivel > techo) n = nivel - 1;
        if (n === nivel) return null;
        nivel = n; lento = holgado = 0; quieto = ahora + 3500;
        try { root.localStorage.setItem(clave, String(n)); } catch (e) { /* sin almacenamiento */ }
        return NIVELES[n];
      }
    };
  }

  /** Al empezar cada cuadro: abre el presupuesto de dibujos nuevos. */
  function nuevoCuadro() { hora = ++cuadro; gasto = 0; if (bytes > TOPE) limpia(); }
  function vacia() { for (const im of listas) im.lzCopias = null; listas.clear(); capas.clear(); sueltas.clear(); bytes = 0; }

  NS.Lienzo = {
    MODOS, CLAVE, pedido: PEDIDO, procesador: PROCESADOR, android: ANDROID,
    mapea, suelta, conMapa,
    prepara, nuevoCuadro, fija, vacia, sello, clava, recorta, capa, pon, ponA, tiras, imagen, franjas, renglones, dibuja, NIVELES, densidad, ritmo,
    medidas: () => Object.assign({ mb: Math.round(bytes / 104857.6) / 10, mapas: mapas.size, mapasMB: Math.round(pesoMapas / 1048576), capas: capas.size, modo: PROCESADOR ? 'procesador' : 'grafica' }, cuenta)
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
