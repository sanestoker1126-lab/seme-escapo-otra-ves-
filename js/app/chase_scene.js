/* ¡Se me fue el camión! — V64.4 · LA CALZADA, NUEVA GENERACIÓN: la escena de la persecución.
   - Luz según el avance: amanecer dorado → día → tarde → atardecer → noche de tormenta (las tarjetas de los tramos ya
     contaban ese día: arranque al amanecer, rampas de día y el tráiler en una tarde de tormenta).
   - Cielo: tono del panorama, sol con halo y rayos, destello de lente, nubes de tormenta y relámpagos.
   - Asfalto: textura hecha una vez (grano, manchas, parches, grietas, huellas de llantas) y su versión barrida para la
     velocidad; encima, detalles fijos al mundo: líneas gastadas, reflectantes, pasos de cebra, alcantarillas, baches,
     «MI MACRO» en el carril de arriba, flechas y derrapes viejos.
   - Primer plano: guarnición y banqueta en perspectiva (las juntas de las losetas se inclinan al avanzar) y objetos de
     cada tramo (jardineras y bancas, paradas y quioscos, la obra, la zona industrial, la noche con charcos).
   - Aire y clima: bruma entre planos, pétalos de jacaranda, lluvia con salpicaduras, gradación de color y viñeta.
   - Una pasada de luces aditivas después de la gradación (faros, calaveras, faroles, torretas, reflectantes y su reflejo
     en el piso mojado): de noche brillan en vez de apagarse con el resto. Los avisos de peligro se dibujan al final,
     sin gradación, para que se lean igual de día que de noche.
   Solo dibujo: no toca la simulación ni su determinismo. Lo caro (texturas, siluetas, halos y objetos del primer plano)
   se hace una vez y se guarda; por cuadro solo se copian imágenes y se rellenan pocas capas.
   Calidad de efectos q (la de chase_render: la misma escala 0,55–1 de la resolución adaptativa; RENDIMIENTO fija 0,7):
     · q < 0,9: sin rayos de sol ni velo de color;
     · q < 0,8: cielo teñido sin modo «color», sin fantasmas del destello de lente, lluvia y pétalos más ralos y el
       primer plano sin desenfoque;
     · q < 0,75: sin sombras de hojas, chicles en la banqueta, barrido del asfalto por la velocidad, salpicaduras ni
       reflejos de las luces en el piso mojado (chase_render quita además las sombras largas de la banqueta lejana);
     · q < 0,7: sin sombras proyectadas (quedan las de contacto) ni viñeta, y la noche oscurece todo por igual;
     · q < 0,6: sin la fila de objetos del primer plano. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  const doc = root.document;
  // Con «reducir movimiento» del sistema no hay relámpagos (destellos de pantalla completa); quedan lluvia y nubes.
  const REDUCED = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (t) => t * t * (3 - 2 * t);
  const newCanvas = (w, h) => {
    if (!doc || !doc.createElement) return null;
    const c = doc.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c.getContext && c.getContext('2d') ? c : null;
  };
  /* Azar fijo por posición (mismo resultado en cada cuadro y en cada partida). */
  const hash = (n) => { let h = (n | 0) ^ 0x9e3779b9; h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
  const hs = (i, salt) => hash(Math.imul(i | 0, 7919) + Math.imul(salt | 0, 104729) + 13) / 4294967296;
  function prng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const RGB = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const css = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a == null ? 1 : Math.round(clamp(a, 0, 1) * 1000) / 1000) + ')';
  // La resolución adaptativa mueve el dpr a cada rato: las texturas se hacen por escalones para no rehacerlas.
  const dprStep = (d) => (d <= 1.2 ? 1 : d <= 1.7 ? 1.5 : 2);
  const gradCache=new Map();
  function cachedGrad(ctx,x0,y0,x1,y1,stops){
    const q=v=>Math.round(v/4)*4, key=[q(x0),q(y0),q(x1),q(y1),stops.map(a=>a[0]+':'+a[1]).join(',')].join('|');
    let g=gradCache.get(key); if(g)return g;
    g=ctx.createLinearGradient(x0,y0,x1,y1); for(const [o,c] of stops)g.addColorStop(o,c);
    if(gradCache.size>96)gradCache.clear(); gradCache.set(key,g); return g;
  }

  /* ---------- Luz según el avance ----------
     sky*: tono del cielo del panorama (modo «color»: conserva sus nubes y su luz) · mul: multiplicación de toda la escena
     · scr: velo «screen» · sun*: sol (x en fracción del ancho; y en fracción del alto del panorama, negativo = fuera de
     cuadro) · rays/flare: rayos y destello · sh*: sombras (inclinación, largo y opacidad) · night: luces encendidas ·
     wet: piso mojado · rain, storm, petals · fog: bruma entre planos · vig: viñeta · sheen: brillo del sol en el asfalto. */
  const PRESET = (o) => { const r = {}; for (const k in o) r[k] = typeof o[k] === 'string' ? RGB(o[k]) : o[k]; return r; };
  const LIGHT = {
    dawn: PRESET({ skyTop: '#ff8a64', skyBot: '#ffd49c', skyAmt: 0.62, mul: '#ffe4c8', scr: '#ff9858', scrAmt: 0.07,
      sunX: 0.84, sunY: 0.3, sunR: 0.045, sun: '#ffd89a', sunAmt: 0.95, rays: 0.75, flare: 0.85,
      shDx: -1.45, shLen: 0.42, shA: 0.3, night: 0, wet: 0, rain: 0, storm: 0, petals: 1,
      fog: '#ffd2a8', fogAmt: 0.3, vig: 0.34, sheen: 0.55 }),
    day: PRESET({ skyTop: '#5aa8ff', skyBot: '#bfe3ff', skyAmt: 0, mul: '#fffcf6', scr: '#ffffff', scrAmt: 0,
      sunX: 0.72, sunY: -0.7, sunR: 0.045, sun: '#fff4d8', sunAmt: 0.3, rays: 0.2, flare: 0,
      shDx: 0.3, shLen: 0.26, shA: 0.34, night: 0, wet: 0, rain: 0, storm: 0, petals: 0.25,
      fog: '#dcecff', fogAmt: 0.16, vig: 0.22, sheen: 0.2 }),
    afternoon: PRESET({ skyTop: '#ffae6e', skyBot: '#ffe0ae', skyAmt: 0.32, mul: '#ffefdc', scr: '#ffb27a', scrAmt: 0.04,
      sunX: 0.15, sunY: 0.12, sunR: 0.045, sun: '#ffe2a8', sunAmt: 0.6, rays: 0.5, flare: 0.45,
      shDx: 1.05, shLen: 0.4, shA: 0.32, night: 0, wet: 0, rain: 0, storm: 0, petals: 0,
      fog: '#ffe2bc', fogAmt: 0.2, vig: 0.3, sheen: 0.38 }),
    sunset: PRESET({ skyTop: '#6a3e8e', skyBot: '#ff7a4b', skyAmt: 0.72, mul: '#ffc19a', scr: '#ff6a3d', scrAmt: 0.07,
      sunX: 0.13, sunY: 0.36, sunR: 0.07, sun: '#ff9d55', sunAmt: 1, rays: 0.9, flare: 0.9,
      shDx: 1.9, shLen: 0.62, shA: 0.32, night: 0.3, wet: 0, rain: 0, storm: 0, petals: 0,
      fog: '#ffa486', fogAmt: 0.3, vig: 0.44, sheen: 0.6 }),
    // V106: noche levantada, sin lavar. V116.1: este comentario iba a media línea y se comía «scr» y «scrAmt»; sin ellos,
    // la luz del atardecer a la noche (x 50500–54500, el tráiler) leía un color que no existe y La Calzada se trababa.
    night: PRESET({ skyTop: '#101838', skyBot: '#46538c', skyAmt: 0.8, mul: '#8b9cc9', scr: '#10183a', scrAmt: 0,
      sunX: 0.5, sunY: -1, sunR: 0.045, sun: '#ffffff', sunAmt: 0, rays: 0, flare: 0,
      shDx: 0, shLen: 0.16, shA: 0.2, night: 1, wet: 1, rain: 0.85, storm: 1, petals: 0,
      fog: '#465a92', fogAmt: 0.24, vig: 0.33, sheen: 0 })
  };
  /* Dónde cambia la luz (x de la ruta, la de la barra de progreso; en los duelos la ruta se detiene y la luz también).
     Tramos: 0 arranque · 9000 patrullas · 24000 rampas · 38500 zopilotes · 53000 tráiler (aparece en 55500). */
  const KEYS = [[0, 'dawn'], [6500, 'dawn'], [11500, 'day'], [33000, 'day'], [39000, 'afternoon'], [46000, 'sunset'], [50500, 'sunset'], [54500, 'night']];
  const FIELDS = Object.keys(LIGHT.dawn);
  function lightAt(x) {
    let i = 0;
    while (i < KEYS.length - 1 && x >= KEYS[i + 1][0]) i++;
    const a = LIGHT[KEYS[i][1]];
    if (i >= KEYS.length - 1) return Object.assign({}, a);
    const b = LIGHT[KEYS[i + 1][1]], t = smooth(clamp((x - KEYS[i][0]) / (KEYS[i + 1][0] - KEYS[i][0]), 0, 1));
    const o = {};
    for (const k of FIELDS) {
      const va = a[k], vb = b[k];
      o[k] = Array.isArray(va) ? [va[0] + (vb[0] - va[0]) * t, va[1] + (vb[1] - va[1]) * t, va[2] + (vb[2] - va[2]) * t] : va + (vb - va) * t;
    }
    return o;
  }

  let q = 1;               // calidad de efectos (0,5–1)
  let cur = lightAt(0);    // luz del cuadro
  let FORCE = null;        // solo para pruebas y capturas: fija la x de la luz
  let routeX = 0, section = 0;
  let layerM = null;       // transformación con la que se encolan luces y avisos
  function setQuality(v) { if (Number.isFinite(v)) q = clamp(v, 0.5, 1); }

  /* Tema de cada objeto del primer plano: el del tramo en que apareció por la derecha (así nada cambia de forma en
     pantalla al cruzar de tramo, ni con los saltos de la ruta en los duelos). Se olvida al reintentar. */
  const themeMemo = new Map();
  let memoS = null, memoX = 0;
  function themeFor(key) {
    let t = themeMemo.get(key);
    if (t === undefined) {
      t = section; themeMemo.set(key, t);
      if (themeMemo.size > 320) { const it = themeMemo.keys(); for (let n = 0; n < 120; n++) themeMemo.delete(it.next().value); }
    }
    return t;
  }

  /** Luz del cuadro (una vez por cuadro, antes de dibujar). */
  function frame(S, L, T) {
    routeX = S.routeX ? S.routeX() : S.P.x;
    section = clamp(S.section | 0, 0, 4);
    if (S !== memoS || S.P.x < memoX - 300) themeMemo.clear();
    memoS = S; memoX = S.P.x;
    cur = lightAt(FORCE != null ? FORCE : routeX);
    // Relámpagos con la tormenta: un destello doble cada 7 s más o menos (por reloj de animación: sin estado).
    cur.flash = 0; cur.bolt = null;
    if (cur.storm > 0.4 && !(REDUCED && REDUCED.matches)) {
      const per = 7.3, n = Math.floor(T / per), ph = T - n * per - hs(n, 3) * 2.2;
      if (ph >= 0 && ph < 0.6) {
        const f = ph < 0.08 ? 1 : ph < 0.16 ? 0.25 : ph < 0.24 ? 0.8 : Math.max(0, 0.55 - (ph - 0.24) * 1.6);
        cur.flash = f * cur.storm;
        if (ph < 0.32) cur.bolt = { x: 0.12 + hs(n, 7) * 0.76, seed: n };
      }
    }
    return cur;
  }
  const light = () => cur;
  /** Fija la transformación actual para lo que se encole después (luces y avisos se dibujan más tarde). */
  function layer(ctx) { layerM = ctx.getTransform ? ctx.getTransform() : null; }

  /* ---------- Halos (sprites de brillo hechos una vez por color) ---------- */
  const glowCache = new Map();
  function glowSprite(c) {
    const key = ((c[0] | 0) << 16) | ((c[1] | 0) << 8) | (c[2] | 0);
    let s = glowCache.get(key);
    if (s !== undefined) return s;
    s = newCanvas(64, 64);
    if (s) {
      const g = s.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, css(c, 1)); gr.addColorStop(0.2, css(c, 0.66)); gr.addColorStop(0.48, css(c, 0.24)); gr.addColorStop(1, css(c, 0));
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    }
    if (glowCache.size > 96) glowCache.clear();
    glowCache.set(key, s);
    return s;
  }
  function drawGlow(ctx, c, x, y, rx, ry) {
    const s = glowSprite(c);
    if (s && rx > 0.5 && ry > 0.5) ctx.drawImage(s, x - rx, y - ry, rx * 2, ry * 2);
  }

  /* ---------- Sombras ---------- */
  /* Silueta negra de una imagen, a media resolución y algo desenfocada (una vez por imagen). */
  const silCache = new Map();
  function silhouette(im) {
    if (!im) return null;
    let s = silCache.get(im);
    if (s !== undefined) return s;
    s = null;
    try {
      const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
      const c = w && h ? newCanvas(Math.ceil(w / 2), Math.ceil(h / 2)) : null;
      if (c) {
        const g = c.getContext('2d');
        if ('filter' in g) g.filter = 'blur(1.5px)';
        g.drawImage(im, 0, 0, c.width, c.height);
        g.filter = 'none'; g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
        s = { c, f: c.width / w };
      }
    } catch (e) { s = null; }
    silCache.set(im, s);
    return s;
  }
  /** Sombra proyectada en el piso: lo que dibuje `draw()` (en coordenadas del objeto, piso en y = 0) se voltea hacia el
      frente, se aplasta y se inclina según el sol. (gx, gy): punto de apoyo en pantalla. */
  function castShadow(ctx, gx, gy, draw, strength, lenMul) {
    const Lt = cur, a = Lt.shA * (strength == null ? 1 : strength), len = Lt.shLen * (lenMul || 1);
    if (a < 0.02 || len < 0.05 || q < 0.7) return;   // con calidad baja quedan solo las sombras de contacto
    ctx.save();
    ctx.translate(gx, gy);
    ctx.transform(1, 0, -Lt.shDx * len, -len, 0, 0);
    ctx.globalAlpha = a;
    try { draw(); } catch (e) { /* nada */ }
    ctx.restore();
  }
  /** Sombra de una imagen o de un recorte de hoja (sx, sy, sw, sh en px de la imagen) dibujada en (dx, dy, dw, dh).
      lenMul alarga la sombra (las de la banqueta lejana caen sobre toda la calle con el sol bajo). */
  function spriteShadow(ctx, im, gx, gy, sx, sy, sw, sh, dx, dy, dw, dh, flip, strength, lenMul) {
    const sil = silhouette(im);
    if (!sil) return;
    castShadow(ctx, gx, gy, () => {
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(sil.c, sx * sil.f, sy * sil.f, Math.max(1, sw * sil.f), Math.max(1, sh * sil.f), dx, dy, dw, dh);
    }, strength, lenMul);
  }
  /* Sombra de contacto suave (bajo las llantas y los objetos). */
  let contact = null;
  function contactShadow(ctx, x, y, rx, ry, a) {
    if (contact === null) {
      contact = newCanvas(96, 48);
      if (contact) {
        const g = contact.getContext('2d'), gr = g.createRadialGradient(48, 48, 0, 48, 48, 48);
        gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.setTransform(1, 0, 0, 0.5, 0, 0); g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
      }
    }
    if (!contact || rx < 0.5) return;
    const ga = ctx.globalAlpha;
    ctx.globalAlpha = ga * (a == null ? 1 : a) * (0.7 + 0.5 * cur.shA);
    ctx.drawImage(contact, x - rx, y - ry, rx * 2, ry * 2);
    ctx.globalAlpha = ga;
  }

  /* ---------- Cola de luces (se dibujan después de la gradación) ---------- */
  const LQ = [];
  const MAXL = 300;
  /** Halo: centro, radios, color [r, g, b] y fuerza. */
  function addGlow(x, y, rx, ry, c, a) { if (LQ.length < MAXL && a > 0.01) LQ.push({ t: 0, m: layerM, x, y, rx, ry, c, a }); }
  /** Haz de luz horizontal (faro): sale de (x, y) hacia dir (±1); largo y abertura en pantalla. */
  function addBeam(x, y, dir, len, spread, c, a) { if (LQ.length < MAXL && a > 0.01) LQ.push({ t: 1, m: layerM, x, y, dir, len, spread, c, a }); }
  /** Luz con su reflejo en el piso mojado (estela vertical bajo el punto de apoyo gy). */
  function addLamp(x, y, gy, r, c, a) {
    addGlow(x, y, r, r, c, a);
    const w = cur.wet;
    if (w > 0.05 && q >= 0.75) { const d = Math.max(6, gy - y); addGlow(x, gy + d * 0.5, r * 0.3, d * 0.7, c, a * 0.45 * w); }
  }
  /** Faros y calaveras de un vehículo que mira a la derecha. (fx, fy) faro y (bx, by) calavera en pantalla; gy: piso. */
  function vehicleLights(fx, fy, bx, by, gy, size, opts) {
    const o = opts || {};
    const on = Math.max(cur.night, o.always ? 0.35 : 0);
    if (on < 0.04) return;
    const head = o.head || [255, 238, 196], tail = o.tail || [255, 44, 40];
    if (!o.noHead) {
      addLamp(fx, fy, gy, size * 0.55, head, 0.95 * on);
      addBeam(fx, fy + size * 0.1, 1, size * (o.beam || 7), size * 2.4, head, 0.7 * on);
      addGlow(fx + size * 3.2, gy - size * 0.1, size * 3.4, size * 0.55, head, 0.32 * on);
    }
    if (!o.noTail) addLamp(bx, by, gy, size * 0.42, tail, 0.85 * on);
  }
  const UIQ = [];
  /** Lo que debe leerse siempre (avisos «!», carriles marcados, estrellas de aturdido): sin gradación ni bruma. */
  function addUI(fn) { if (UIQ.length < 120) UIQ.push({ m: layerM, fn }); }
  function setM(ctx, m) { if (m) ctx.setTransform(m.a, m.b, m.c, m.d, m.e, m.f); }
  function lightPass(ctx) {
    if (!LQ.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    let lastM;
    for (const l of LQ) {
      if (l.m !== lastM) { setM(ctx, l.m); lastM = l.m; }
      if (l.t === 0) { ctx.globalAlpha = Math.min(1, l.a); drawGlow(ctx, l.c, l.x, l.y, l.rx, l.ry); continue; }
      const g = ctx.createLinearGradient(l.x, 0, l.x + l.dir * l.len, 0);
      g.addColorStop(0, css(l.c, 0.5 * l.a)); g.addColorStop(0.3, css(l.c, 0.2 * l.a)); g.addColorStop(1, css(l.c, 0));
      ctx.globalAlpha = 1; ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(l.x, l.y - l.spread * 0.06); ctx.lineTo(l.x + l.dir * l.len, l.y - l.spread * 0.45);
      ctx.lineTo(l.x + l.dir * l.len, l.y + l.spread * 0.55); ctx.lineTo(l.x, l.y + l.spread * 0.08); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    LQ.length = 0;
  }
  function uiPass(ctx) {
    if (!UIQ.length) return;
    ctx.save();
    for (const u of UIQ) { setM(ctx, u.m); try { u.fn(); } catch (e) { /* nada */ } }
    ctx.restore();
    UIQ.length = 0;
  }
  function resetQueues() { LQ.length = 0; UIQ.length = 0; layerM = null; }

  /* ---------- Cielo ---------- */
  let rayFan = null;
  function rays() {
    if (rayFan !== null) return rayFan;
    rayFan = newCanvas(512, 512);
    if (rayFan) {
      const g = rayFan.getContext('2d'), R = prng(77);
      g.translate(256, 256);
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2 + R() * 0.28, w = 0.02 + R() * 0.05, len = 190 + R() * 66;
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, len);
        gr.addColorStop(0, 'rgba(255,255,255,0.6)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, len, a - w, a + w); g.closePath(); g.fill();
      }
    }
    return rayFan;
  }
  let clouds = null;
  function cloudBand() {
    if (clouds !== null) return clouds;
    clouds = newCanvas(1024, 240);
    if (clouds) {
      const g = clouds.getContext('2d'), R = prng(31);
      for (let i = 0; i < 80; i++) {
        const x = R() * 1024, y = 30 + R() * 170, r = 36 + R() * 96, d = 26 + R() * 44;
        const col = (d | 0) + ',' + ((d + 6) | 0) + ',' + ((d + 24) | 0);
        for (const ox of [0, -1024, 1024]) {
          const gr = g.createRadialGradient(x + ox, y, 0, x + ox, y, r);
          gr.addColorStop(0, 'rgba(' + col + ',0.8)'); gr.addColorStop(1, 'rgba(' + col + ',0)');
          g.fillStyle = gr; g.fillRect(x + ox - r, y - r, r * 2, r * 2);
        }
      }
    }
    return clouds;
  }
  /** Sobre el panorama (con la misma cámara que el fondo): tono del cielo, nubes de tormenta, relámpago y sol. */
  function sky(ctx, S, L, T) {
    const Lt = cur, W = L.W, far = L.far;
    ctx.save(); ctx.beginPath(); ctx.rect(-4, -L.H, W + 8, far + L.H + 2); ctx.clip();
    skyIn(ctx, S, L, T, Lt, W, far);
    ctx.restore();
  }
  function skyIn(ctx, S, L, T, Lt, W, far) {
    if (Lt.skyAmt > 0.02) {
      ctx.save();
      const fancy = q >= 0.8;
      ctx.globalCompositeOperation = fancy ? 'color' : 'source-over';
      const amt = fancy ? Lt.skyAmt : Lt.skyAmt * 0.45;
const g = cachedGrad(ctx,0,0,0,far,[[0,css(Lt.skyTop,amt)],[0.3,css(Lt.skyBot,amt*0.9)],[0.55,css(Lt.skyBot,amt*0.45)],[0.85,css(Lt.skyBot,amt*0.1)],[1,css(Lt.skyBot,0)]]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, far);
      ctx.fillStyle = css(Lt.skyTop, amt); ctx.fillRect(0, -L.H, W, L.H);
      ctx.restore();
    }
    if (Lt.storm > 0.02) {
      const cb = cloudBand();
      if (cb) {
        const h = far * 0.6, w = h * (1024 / 240), off = ((S.cam.x * L.k * 0.05 + T * 9) % w + w) % w;
        ctx.save(); ctx.globalAlpha = Math.min(1, Lt.storm);
        for (let x = -off; x < W; x += w) ctx.drawImage(cb, x, -far * 0.1, w + 1, h);
        if (Lt.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Lt.flash * 0.6; for (let x = -off; x < W; x += w) ctx.drawImage(cb, x, -far * 0.1, w + 1, h); }
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(10,14,32,' + 0.5 * Lt.storm + ')'; ctx.fillRect(0, -L.H, W, L.H);
        ctx.restore();
      }
      if (Lt.bolt && Lt.flash > 0.2) bolt(ctx, L, Lt.bolt, Lt.flash);
    }
    if (Lt.night > 0.05) {   // V106: resplandor de Guadalajara tras la barranca, sin lavar la noche
      const gg = ctx.createLinearGradient(0, far * 0.45, 0, far);
      gg.addColorStop(0, 'rgba(255,170,90,0)');
      gg.addColorStop(1, 'rgba(255,170,90,' + (0.20 * Lt.night).toFixed(3) + ')');
      ctx.fillStyle = gg; ctx.fillRect(0, far * 0.45, W, far * 0.55);
    }
    if (Lt.sunAmt > 0.02 && Lt.sunY > -0.5) {
      const x = W * Lt.sunX, y = far * Lt.sunY, r = W * Lt.sunR, a = Lt.sunAmt;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      if (Lt.rays > 0.05 && q >= 0.9) {
        const rf = rays();
        if (rf) {
          const s = W * 0.62;
          ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(T * 0.07) * 0.1 + T * 0.012);
          ctx.globalAlpha = 0.24 * Lt.rays * a; ctx.drawImage(rf, -s, -s, s * 2, s * 2);
          ctx.restore();
        }
      }
      ctx.globalAlpha = 0.5 * a; drawGlow(ctx, Lt.sun, x, y, r * 7.5, r * 5.5);
      ctx.globalAlpha = 0.8 * a; drawGlow(ctx, Lt.sun, x, y, r * 2.8, r * 2.8);
      ctx.globalAlpha = a; drawGlow(ctx, [255, 250, 236], x, y, r * 1.05, r * 1.05);
      ctx.restore();
    }
  }
  function bolt(ctx, L, b, f) {
    const R = prng(b.seed * 31 + 5), x0 = L.W * b.x, y1 = L.far * (0.42 + R() * 0.25);
    const pts = [[x0, -10]];
    for (let y = -10, x = x0; y < y1;) { y += 12 + R() * 24; x += (R() - 0.5) * 44; pts.push([x, y]); }
    const branch = [];
    const j = 2 + Math.floor(R() * Math.max(1, pts.length - 3));
    if (pts[j]) { let [x, y] = pts[j]; branch.push([x, y]); for (let n = 0; n < 4; n++) { y += 10 + R() * 16; x += 8 + R() * 22; branch.push([x, y]); } }
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const [w, a] of [[10, 0.16], [4, 0.45], [1.6, 0.95]]) {
      ctx.strokeStyle = 'rgba(205,222,255,' + a * f + ')'; ctx.lineWidth = w;
      for (const line of [pts, branch]) { if (line.length < 2) continue; ctx.beginPath(); line.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); }
    }
    ctx.restore();
  }
  /** Bruma sobre el panorama y la banqueta lejana: separa el fondo del juego (los planos se leen por distancia). */
  function haze(ctx, L) {
    const Lt = cur;
    if (Lt.fogAmt < 0.02) return;
const y0 = L.far * 0.3, g = cachedGrad(ctx,0,y0,0,L.far+2,[[0,css(Lt.fog,0)],[0.65,css(Lt.fog,Lt.fogAmt*0.5)],[1,css(Lt.fog,Lt.fogAmt)]]);
    ctx.fillStyle = g; ctx.fillRect(0, y0, L.W, L.far - y0 + 2);
  }
  /** Luz de los faroles de la banqueta lejana (desde el atardecer). (X, Y): pie del farol; k: escala; m: alto en u
      (V66: el farol creció a 190 u ≈ 5 m y la luz sigue a su cabeza, en proporción). */
  function farLamp(X, Y, k, m) {
    const on = cur.night;
    if (on < 0.05) return;
    const r = (m || 190) / 150, lx = X + 19 * r * k, ly = Y - 125 * r * k;
    addLamp(lx, ly, Y + 26 * k, 30 * r * k, [255, 200, 120], 0.8 * on);
    addGlow(lx, ly, 8 * r * k, 10 * r * k, [255, 236, 190], 0.9 * on);
    addGlow(lx + 6 * k, Y + 20 * k, 150 * r * k, 24 * k, [255, 186, 110], 0.28 * on);
  }

  /* ---------- Asfalto ---------- */
  const TILE_U = 640;   // largo de la textura en unidades del mundo
  let tile = null;
  function buildTile(L) {
    const ds = dprStep(L.dpr), ps = L.k * ds, w = Math.round(TILE_U * ps), h = Math.max(8, Math.round((L.near - L.far) * ds));
    const key = w + 'x' + h;
    if (tile && tile.key === key) return tile;
    const sharp = newCanvas(w, h);
    if (!sharp) { tile = { key, sharp: null }; return tile; }
    const g = sharp.getContext('2d'), R = prng(2024), s = ps;
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#4b4a53'); base.addColorStop(0.55, '#43424b'); base.addColorStop(1, '#3b3a43');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const wrap = (fn) => { for (const ox of [0, -w, w]) fn(ox); };
    // Manchas grandes: asfalto más viejo o más nuevo.
    for (let i = 0; i < 46; i++) {
      const x = R() * w, y = R() * h, r = (30 + R() * 120) * s, dark = R() < 0.62, a = dark ? 0.05 + R() * 0.07 : 0.02 + R() * 0.03;
      wrap((ox) => {
        g.save(); g.translate(x + ox, y); g.scale(1, 0.3);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
        gr.addColorStop(0, dark ? 'rgba(0,0,0,' + a + ')' : 'rgba(255,255,255,' + a + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
      });
    }
    // Parches de bacheo: orillas chuecas y un sello de chapopote tenue (un cuadro perfecto se lee como un botón).
    g.lineJoin = 'round';
    for (let i = 0; i < 4; i++) {
      const pw = (70 + R() * 150) * s, x = R() * w, y0 = h * (0.08 + R() * 0.6), ph = h * (0.1 + R() * 0.18), lighter = R() < 0.45;
      const jx = () => (R() - 0.5) * 9 * s, jy = () => (R() - 0.5) * 3 * s, pts = [];
      for (let j = 0; j < 4; j++) pts.push([x + pw * j / 4 + jx(), y0 + jy()]);
      for (let j = 0; j < 3; j++) pts.push([x + pw + jx(), y0 + ph * j / 3 + jy()]);
      for (let j = 4; j > 0; j--) pts.push([x + pw * j / 4 + jx(), y0 + ph + jy()]);
      for (let j = 3; j > 0; j--) pts.push([x + jx(), y0 + ph * j / 3 + jy()]);
      wrap((ox) => {
        g.beginPath(); pts.forEach((p, j) => (j ? g.lineTo(p[0] + ox, p[1]) : g.moveTo(p[0] + ox, p[1]))); g.closePath();
        g.fillStyle = lighter ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.06)'; g.fill();
        g.strokeStyle = 'rgba(14,14,18,0.2)'; g.lineWidth = Math.max(1, 2.2 * s); g.stroke();
      });
    }
    // Huellas de llantas (las dos rodadas de cada carril) y goteo de aceite al centro.
    for (let l = 0; l < 3; l++) {
      const sc = L.laneS(l), gy = (L.laneY(l) + 26 * L.k * sc - L.far) * ds;
      for (const [dy, a, th] of [[0, 0.11, 7], [-22, 0.08, 6]]) {
        for (let x = 0; x < w; x += 5) {
          g.fillStyle = 'rgba(8,8,12,' + (a * (0.55 + R() * 0.8)).toFixed(3) + ')';
          g.fillRect(x, gy + (dy - th / 2) * s * sc + (R() - 0.5) * s, 5.5, th * s * sc);
        }
      }
      for (let x = R() * 20 * s; x < w; x += (8 + R() * 36) * s) {
        g.fillStyle = 'rgba(0,0,0,' + (0.1 + R() * 0.2).toFixed(3) + ')';
        g.beginPath(); g.ellipse(x, gy - 11 * s * sc, (2 + R() * 5) * s, (0.8 + R() * 1.4) * s, 0, 0, 7); g.fill();
      }
    }
    // Grietas.
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < 9; i++) {
      let x = R() * w, y = R() * h;
      const pts = [[x, y]], lw = (0.8 + R() * 0.8) * Math.max(1, s);
      for (let n = 0; n < 6 + R() * 8; n++) { x += (10 + R() * 26) * s * (R() < 0.85 ? 1 : -1); y += (R() - 0.5) * 9 * s; pts.push([x, y]); }
      wrap((ox) => {
        g.strokeStyle = 'rgba(12,12,16,0.5)'; g.lineWidth = lw;
        g.beginPath(); pts.forEach((p, j) => (j ? g.lineTo(p[0] + ox, p[1]) : g.moveTo(p[0] + ox, p[1]))); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = lw * 0.8;
        g.beginPath(); pts.forEach((p, j) => (j ? g.lineTo(p[0] + ox, p[1] + 1) : g.moveTo(p[0] + ox, p[1] + 1))); g.stroke();
      });
    }
    // Grano: agregado claro, poros oscuros y ruido fino.
    try {
      const im = g.getImageData(0, 0, w, h), d = im.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = R();
        let n = (R() - 0.5) * 18;
        if (r < 0.012) n += 30 + R() * 42; else if (r < 0.022) n -= 28;
        d[i] = clamp(d[i] + n, 0, 255); d[i + 1] = clamp(d[i + 1] + n, 0, 255); d[i + 2] = clamp(d[i + 2] + n * 1.06, 0, 255);
      }
      g.putImageData(im, 0, 0);
    } catch (e) { /* lienzo bloqueado: queda sin grano */ }
    // Versión barrida (para la velocidad): copias corridas a lo largo. Se guardan dos mezclas fijas con la nítida
    // (30 % y 60 %): en cada cuadro se pinta una sola capa en vez de dos.
    const mixes = [sharp], blur = newCanvas(w, h);
    if (blur) {
      const b = blur.getContext('2d'), N = 9, step = 3.4 * s;
      b.globalAlpha = 1 / N;
      for (let i = 0; i < N; i++) { b.drawImage(sharp, i * step, 0); b.drawImage(sharp, i * step - w, 0); }
      for (const a of [0.3, 0.6]) {
        const m = newCanvas(w, h);
        if (!m) break;
        const mg = m.getContext('2d'); mg.drawImage(sharp, 0, 0); mg.globalAlpha = a; mg.drawImage(blur, 0, 0);
        mixes.push(m);
      }
    }
    tile = { key, sharp, mixes, pats: [], w, h, ds };
    return tile;
  }
  /** Asfalto con textura, detalles de la calle, líneas y brillo. Va debajo de las zanjas y de todo lo demás. */
  function road(ctx, S, L, T) {
    const Lt = cur, tl = buildTile(L), roadH = L.near - L.far, k = L.k;
    const v = S.P ? S.P.v : 0, blurA = q >= 0.75 ? clamp((v - 640) / 420, 0, 0.85) : 0;
    const li = Math.min(tl.mixes ? tl.mixes.length - 1 : 0, blurA < 0.15 ? 0 : blurA < 0.45 ? 1 : 2);
    let pat = tl.sharp ? tl.pats[li] : null;
    if (pat === undefined) { try { pat = ctx.createPattern(tl.mixes[li], 'repeat-x'); } catch (e) { pat = null; } tl.pats[li] = pat; }
    if (pat && pat.setTransform && root.DOMMatrix) {
      // Patrón anclado al mundo; con el origen en un pixel entero del lienzo se copia sin reescalar cuando se puede.
      const m = ctx.getTransform(), ox = L.sx(0), oy = L.far;
      const ax = m.a ? (Math.round(m.a * ox + m.e) - m.e) / m.a : ox, ay = m.d ? (Math.round(m.d * oy + m.f) - m.f) / m.d : oy;
      pat.setTransform(new root.DOMMatrix([1 / tl.ds, 0, 0, 1 / tl.ds, ax, ay]));
      ctx.fillStyle = pat; ctx.fillRect(0, ay, L.W, tl.h / tl.ds);
    } else if (tl.sharp) {
      const tw = TILE_U * k, x0 = Math.floor(L.x1 / TILE_U) * TILE_U, im = tl.mixes[li];
      for (let x = x0; x < L.x2; x += TILE_U) {
        const X = Math.floor(L.sx(x));
        if (X > L.W || X + tw < 0) continue;
        ctx.drawImage(im, X, L.far, tw + 1, roadH);
      }
    } else {
      ctx.fillStyle = '#46454e'; ctx.fillRect(0, L.far, L.W, roadH);
    }
    // Polvo de la obra sobre el asfalto (tramo de las rampas).
    const obra = smooth(clamp((routeX - 23400) / 1400, 0, 1)) * (1 - smooth(clamp((routeX - 37600) / 1400, 0, 1)));
    if (obra > 0.02) { ctx.fillStyle = 'rgba(176,150,112,' + 0.13 * obra + ')'; ctx.fillRect(0, L.far, L.W, roadH); }
    decals(ctx, S, L, T, blurA);
    // Bruma sobre la orilla lejana y oclusión junto a las dos guarniciones.
    if (Lt.fogAmt > 0.02) {
const g = cachedGrad(ctx,0,L.far,0,L.far+roadH*0.3,[[0,css(Lt.fog,Lt.fogAmt*0.7)],[1,css(Lt.fog,0)]]);
      ctx.fillStyle = g; ctx.fillRect(0, L.far, L.W, roadH * 0.3);
    }
const ao = cachedGrad(ctx,0,L.near-roadH*0.09,0,L.near,[[0,'rgba(0,0,0,0)'],[1,'rgba(0,0,0,0.22)']]);
    ctx.fillStyle = ao; ctx.fillRect(0, L.near - roadH * 0.09, L.W, roadH * 0.09);
const aoF = cachedGrad(ctx,0,L.far,0,L.far+roadH*0.05,[[0,'rgba(0,0,0,0.25)'],[1,'rgba(0,0,0,0)']]);
    ctx.fillStyle = aoF; ctx.fillRect(0, L.far, L.W, roadH * 0.05);
    // Piso mojado: más oscuro, con brillo frío del cielo.
    if (Lt.wet > 0.02) {
      ctx.fillStyle = 'rgba(6,10,24,' + 0.13 * Lt.wet + ')'; ctx.fillRect(0, L.far, L.W, roadH);
      const g = ctx.createLinearGradient(0, L.far, 0, L.near);
      g.addColorStop(0, 'rgba(130,165,230,' + 0.20 * Lt.wet + ')'); g.addColorStop(0.5, 'rgba(120,150,215,0)');
      ctx.fillStyle = g; ctx.fillRect(0, L.far, L.W, roadH);
    }
    // V106 · Noche viva: el asfalto mojado devuelve la ciudad. Estelas verticales bajo cada farol
    // (ancladas al mundo, pasan con la velocidad), charcos que reflejan el cielo y reflectores
    // de guarnición. Solo con piso mojado; de día no se dibuja nada de esto.
    if (Lt.wet > 0.05 && q >= 0.62) {
      const w = Lt.wet, SP = 620;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = Math.floor((L.x1 - SP) / SP); i <= Math.floor((L.x2 + SP) / SP); i++) {
        const X = L.sx(i * SP + 310);
        if (X < -160 || X > L.W + 160) continue;
        const neon = hs(i, 71);
        const col = neon > 0.86 ? '255,90,200' : neon > 0.74 ? '90,220,255' : '255,196,110';
        const sw2 = (26 + hs(i, 73) * 22) * k, len = roadH * (0.34 + hs(i, 75) * 0.3);
        const g2 = ctx.createLinearGradient(0, L.far, 0, L.far + len);
        g2.addColorStop(0, 'rgba(' + col + ',' + (0.52 * w).toFixed(3) + ')');
        g2.addColorStop(1, 'rgba(' + col + ',0)');
        ctx.fillStyle = g2;
        for (let j = 0; j < 3; j++) {   // estela rota por la lluvia, no un rectángulo perfecto
          const jx = X - sw2 / 2 + hs(i * 7 + j, 77) * sw2 * 0.5;
          ctx.fillRect(jx, L.far + roadH * 0.02 + j * len * 0.3, sw2 * (0.34 - j * 0.07), len * 0.24);
        }
        // Charco grande con reflejo del cielo y brillo del farol.
        const px = X + (hs(i, 79) - 0.5) * 300 * k, py = L.far + roadH * (0.3 + hs(i, 81) * 0.55);
        const prx = (70 + hs(i, 83) * 80) * k, pry = prx * 0.16;
        const pg = ctx.createRadialGradient(px, py, 2, px, py, prx);
        pg.addColorStop(0, 'rgba(165,195,255,' + (0.44 * w).toFixed(3) + ')');
        pg.addColorStop(0.7, 'rgba(90,120,200,' + (0.13 * w).toFixed(3) + ')');
        pg.addColorStop(1, 'rgba(90,120,200,0)');
        ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(px, py, prx, pry, 0, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(' + col + ',' + (0.22 * w).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(px, py, prx * 0.4, pry * 0.5, 0, 0, 7); ctx.fill();
      }
      ctx.restore();
      // Reflectores de guarnición lejana: rojo/blanco alternos, se leen a velocidad.
      const RP = 310;
      for (let i = Math.floor(L.x1 / RP); i <= Math.floor(L.x2 / RP); i++) {
        const X = L.sx(i * RP + 155), Y = L.far + roadH * 0.045;
        if (X < -20 || X > L.W + 20) continue;
        const red = (i & 1) === 0;
        ctx.fillStyle = red ? '#ff5040' : '#fff6da';
        ctx.fillRect(X - 3.4 * k, Y - 3 * k, 6.8 * k, 4.6 * k);
        addGlow(X, Y - k, 13 * k, 6 * k, red ? [255, 80, 64] : [255, 240, 200], 0.55 * w);
      }
    }
    // Reflejo del sol bajo sobre el asfalto.
    const sh = Lt.sheen * Lt.sunAmt;
    if (sh > 0.04) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, 0.2 * sh);
      drawGlow(ctx, Lt.sun, L.W * clamp(Lt.sunX, 0.05, 0.95), L.far + roadH * 0.2, L.W * 0.45, roadH * 0.28);
      ctx.restore();
    }
  }
  /** Detalles fijos al mundo: pasan con la velocidad y hacen que cada cuadra sea distinta. */
  function decals(ctx, S, L, T, blurA) {
    const Lt = cur, k = L.k, roadH = L.near - L.far, x1 = L.x1, x2 = L.x2;
    const laneG = (l) => L.laneY(l) + 26 * k * L.laneS(l);
    const paint = 'rgba(236,233,220,';
    const chip = 'rgba(64,63,72,0.5)';   // pintura caída: deja ver el asfalto a medias
    // Pasos de cebra (unos 4 m a lo largo de la calle) con su línea de alto; pintura vieja y desigual.
    const CW = 5200;
    for (let i = Math.max(1, Math.floor((x1 - 400) / CW)); i <= Math.floor(x2 / CW); i++) {
      if (hs(i, 1) > 0.6) continue;
      const x = i * CW + 1600 + hs(i, 2) * 1800, X = L.sx(x), bw = 116 * k;
      if (X > L.W + 60 || X + bw < -80 * k) continue;
      const top = L.far + roadH * 0.06, bot = L.near - roadH * 0.05, n = 11, bh = (bot - top) / (n * 2 - 1);
      for (let b = 0; b < n; b++) {
        const y = top + b * bh * 2, wr = hs(i * 31 + b, 3);
        ctx.fillStyle = paint + (0.36 + 0.2 * hs(i * 31 + b, 5)).toFixed(3) + ')'; ctx.fillRect(X, y, bw, bh);
        if (wr < 0.6) { ctx.fillStyle = chip; ctx.fillRect(X + hs(i * 31 + b, 4) * bw * 0.85, y + (wr < 0.3 ? 0 : bh * 0.4), (4 + wr * 16) * k, bh * 0.6); }
      }
      ctx.fillStyle = paint + '0.4)'; ctx.fillRect(X - 52 * k, top, 10 * k, bot - top);
    }
    // Alcantarillas.
    const MH = 900;
    for (let i = Math.floor((x1 - 100) / MH); i <= Math.floor(x2 / MH); i++) {
      if (hs(i, 11) > 0.34) continue;
      const x = i * MH + hs(i, 12) * 600, l = Math.floor(hs(i, 13) * 3), sc = L.laneS(l), X = L.sx(x), Y = laneG(l) - 9 * k * sc;
      if (X < -60 || X > L.W + 60) continue;
      const rx = 24 * k * sc, ry = 6.5 * k * sc;
      ctx.fillStyle = 'rgba(18,18,22,0.55)'; ctx.beginPath(); ctx.ellipse(X, Y + 1.2 * k, rx + 2.5 * k, ry + 1.4 * k, 0, 0, 7); ctx.fill();
      const g = ctx.createLinearGradient(0, Y - ry, 0, Y + ry);
      g.addColorStop(0, '#76777d'); g.addColorStop(1, '#3c3d43');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(X, Y, rx, ry, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(24,24,30,0.6)'; ctx.lineWidth = Math.max(1, 1.1 * k);
      for (let j = -2; j <= 2; j++) { ctx.beginPath(); ctx.moveTo(X + j * rx * 0.32, Y - ry * 0.75); ctx.lineTo(X + j * rx * 0.32, Y + ry * 0.75); ctx.stroke(); }
      if (Lt.wet > 0.1) { ctx.fillStyle = 'rgba(170,200,255,' + 0.2 * Lt.wet + ')'; ctx.beginPath(); ctx.ellipse(X - rx * 0.25, Y - ry * 0.3, rx * 0.5, ry * 0.3, 0, 0, 7); ctx.fill(); }
    }
    // Baches (más en la obra) y, de noche, llenos de agua.
    const BH = 1300;
    for (let i = Math.floor((x1 - 100) / BH); i <= Math.floor(x2 / BH); i++) {
      const x = i * BH + hs(i, 21) * 900, obra = x > 24000 && x < 38500;
      if (hs(i, 22) > (obra ? 0.5 : 0.22)) continue;
      const l = Math.floor(hs(i, 23) * 3), sc = L.laneS(l), X = L.sx(x), Y = laneG(l) - 14 * k * sc;
      if (X < -80 || X > L.W + 80) continue;
      const rx = (22 + hs(i, 24) * 22) * k * sc, ry = (5 + hs(i, 25) * 3.5) * k * sc;
      ctx.fillStyle = 'rgba(120,118,126,0.3)'; ctx.beginPath(); ctx.ellipse(X, Y - 1.2 * k, rx * 1.14, ry * 1.3, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#1a191f'; ctx.beginPath();
      for (let a = 0; a < 12; a++) { const t = a / 12 * Math.PI * 2, rr = 0.82 + hs(i * 17 + a, 26) * 0.3; const px = X + Math.cos(t) * rx * rr, py = Y + Math.sin(t) * ry * rr; a ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.closePath(); ctx.fill();
      if (Lt.wet > 0.1) {
        const g = ctx.createLinearGradient(0, Y - ry, 0, Y + ry);
        g.addColorStop(0, 'rgba(96,116,170,' + 0.75 * Lt.wet + ')'); g.addColorStop(1, 'rgba(18,24,46,' + 0.75 * Lt.wet + ')');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(X, Y + ry * 0.1, rx * 0.8, ry * 0.62, 0, 0, 7); ctx.fill();
      }
    }
    // «MI MACRO» en el carril de arriba (junto a las estaciones de los panoramas) y flechas en los otros dos.
    const TX = 3800;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 ' + Math.max(8, Math.round(34 * k)) + 'px system-ui,sans-serif';
    for (let i = Math.floor((x1 - 400) / TX); i <= Math.floor((x2 + 400) / TX); i++) {
      if (hs(i, 31) > 0.62) continue;
      const x = i * TX + hs(i, 32) * 1800, X = L.sx(x), Y = laneG(0) - 12 * k;
      if (X < -300 * k || X > L.W + 300 * k) continue;
      ctx.save(); ctx.translate(X, Y); ctx.scale(1, 0.42);
      ctx.fillStyle = paint + '0.58)'; ctx.fillText('M I   M A C R O', 0, 0);
      ctx.restore();
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const AR = 2700;
    for (let i = Math.floor((x1 - 300) / AR); i <= Math.floor(x2 / AR); i++) {
      if (hs(i, 41) > 0.38) continue;
      const x = i * AR + hs(i, 42) * 1400, l = 1 + Math.floor(hs(i, 43) * 2), sc = L.laneS(l), X = L.sx(x), Y = laneG(l) - 12 * k * sc;
      if (X < -200 || X > L.W + 200) continue;
      const len = 130 * k * sc, hh = 4.5 * k * sc;
      ctx.fillStyle = paint + '0.56)';
      ctx.beginPath(); ctx.moveTo(X, Y - hh * 0.5); ctx.lineTo(X + len * 0.72, Y - hh * 0.5); ctx.lineTo(X + len * 0.72, Y - hh * 1.5); ctx.lineTo(X + len, Y);
      ctx.lineTo(X + len * 0.72, Y + hh * 1.5); ctx.lineTo(X + len * 0.72, Y + hh * 0.5); ctx.lineTo(X, Y + hh * 0.5); ctx.closePath(); ctx.fill();
    }
    // Derrapes viejos.
    const SK = 1500;
    ctx.lineCap = 'round';
    for (let i = Math.floor((x1 - 600) / SK); i <= Math.floor(x2 / SK); i++) {
      if (hs(i, 51) > 0.3) continue;
      const x = i * SK + hs(i, 52) * 900, l = Math.floor(hs(i, 53) * 3), sc = L.laneS(l), len = 240 + hs(i, 54) * 260;
      const X = L.sx(x), Y = laneG(l) - 3 * k * sc, X2 = L.sx(x + len), bend = (hs(i, 55) - 0.5) * 26 * k;
      if (X2 < -20 || X > L.W + 20) continue;
      ctx.strokeStyle = 'rgba(10,10,13,0.24)'; ctx.lineWidth = 3.4 * k * sc;
      for (const dy of [-19, 0]) { ctx.beginPath(); ctx.moveTo(X, Y + dy * k * sc); ctx.quadraticCurveTo((X + X2) / 2, Y + dy * k * sc + bend, X2, Y + dy * k * sc + bend * 0.4); ctx.stroke(); }
    }
    ctx.lineCap = 'butt';
    // Líneas de orilla (continuas) y de carril (discontinuas, gastadas) con reflectantes.
    const edgeTop = L.far + roadH * 0.045, edgeBot = L.near - roadH * 0.04;
    ctx.fillStyle = 'rgba(242,194,48,' + (0.62 + Lt.night * 0.3).toFixed(3) + ')'; ctx.fillRect(0, edgeTop - 1.4 * k, L.W, 2.8 * k);   // V106 línea amarilla de orilla
    ctx.fillStyle = paint + (0.6 + Lt.night * 0.32).toFixed(3) + ')'; ctx.fillRect(0, edgeBot - 1.3 * k, L.W, 2.6 * k);
    const dash = 90, per = 160, tail = blurA * 34, night = Lt.night;
    for (const b of [0.35, 0.65]) {
      const y = L.far + roadH * b, th = 3.2 * k * (0.9 + 0.12 * b);
      for (let x = Math.floor(x1 / per) * per; x < x2; x += per) {
        const X = L.sx(x), n = Math.round(x / per);
        if (X > L.W + 10 || X + (dash + tail * 2.4) * k < -10) continue;
        // Cada raya con su propio desgaste: unas más blancas, otras lavadas, alguna con la pintura descarapelada.
        const wear = hs(n, b > 0.5 ? 61 : 62), fade = 0.62 + 0.38 * hs(n, b > 0.5 ? 63 : 64);
        ctx.fillStyle = paint + ((0.84 - blurA * 0.2) * fade).toFixed(3) + ')'; ctx.fillRect(X, y - th / 2, (dash + tail) * k, th);
        if (blurA > 0.05) { ctx.fillStyle = paint + 0.18 * blurA * fade + ')'; ctx.fillRect(X + (dash + tail) * k, y - th / 2, tail * 1.4 * k, th); }
        if (wear < 0.34) { ctx.fillStyle = chip; ctx.fillRect(X + (0.1 + wear * 2.2) * dash * k, y - th / 2 + (wear < 0.17 ? 0 : th * 0.45), (3 + wear * 14) * k, th * 0.55); }
        if ((n & 1) === 0) {
          const cx = X - 35 * k;
          const lit = night > 0.3, cw = (lit ? 7 : 4.5) * k, ch = (lit ? 3.2 : 2.2) * k;
          ctx.fillStyle = lit ? '#fff4c4' : 'rgba(214,210,196,0.5)'; ctx.fillRect(cx, y - ch / 2, cw, ch);
          if (night > 0.05 && cx > -20 && cx < L.W + 20) addGlow(cx + 3.5 * k, y, 10 * k, 4 * k, [255, 232, 160], 0.5 * night);
        }
      }
    }
  }

  /* ---------- Primer plano: guarnición, banqueta y objetos por tramo ---------- */
  // Profundidad de la banqueta: d = 0 en la guarnición, 1 en el borde de abajo de la pantalla. f = cuánto más grande
  // y más rápido se ve que la calle (la calle del carril de abajo es f = 1).
  // V66: f baja de 1,05+0,75·d a 1,02+0,4·d — con la escala real (38 u/m) la fila de atrás (d=0,74, f=1,32) ya no
  // compite con el carril cercano y la de enfrente (d=1,05, f=1,44) pasa un 44 % más rápido, no casi el doble.
  const depthF = (d) => 1.02 + 0.4 * d;
  const THEMES = [
    { back: ['planter', 'bench', 'bollards', 'hydrant', 'bin', 'planter'], front: ['planter', 'bollards', 'hydrant'] },   // arranque
    { back: ['busstop', 'kiosk', 'bench', 'bin', 'bollards', 'planter'], front: ['bollards', 'hydrant', 'bin'] },         // patrullas
    { back: ['barrierW', 'fence', 'drum', 'rebar', 'barrierW', 'drum'], front: ['drum', 'barrierW', 'drum'] },           // la obra
    { back: ['chain', 'cabinet', 'tires', 'oildrums', 'chain', 'tires'], front: ['tires', 'oildrums', 'cabinet'] },       // industrial
    { back: ['bench', 'bollards', 'bin', 'hydrant', 'puddle', 'puddle'], front: ['bollards', 'puddle', 'hydrant'] }     // noche
  ];
  /* V66 · Objetos a escala real (38 u/m): w/h = caja del dibujo en PAINT; m = alto real en metros; ph = alto pintado
     en esas mismas unidades. u = m·38/ph lleva el dibujo a su tamaño del mundo (antes el tambor medía 72 u y la
     barrera 64 u, y con el depthF viejo salían conos gigantes junto a Sofía). Alturas: jardinera 0,8 · banca 0,85 ·
     bolardos 0,9 · hidrante 0,75 · bote 1,0 · parada 2,6 · quiosco 2,4 · barrera de obra 1,0 · malla 1,8 · tambor
     vial 0,9 · varilla 0,6 · cerca 2,2 · gabinete 1,6 · llantas (diámetro 0,65) · tambos 0,9. */
  const PROPS = {
    planter: { w: 132, h: 84, m: 0.8, ph: 71 }, bench: { w: 128, h: 66, m: 0.85, ph: 64 }, bollards: { w: 124, h: 52, m: 0.9, ph: 46 },
    hydrant: { w: 44, h: 52, m: 0.75, ph: 50 }, bin: { w: 48, h: 74, m: 1.0, ph: 70 },
    busstop: { w: 184, h: 118, m: 2.6, ph: 115 }, kiosk: { w: 140, h: 106, m: 2.4, ph: 96 },
    barrierW: { w: 154, h: 64, m: 1.0, ph: 58 }, fence: { w: 216, h: 100, m: 1.8, ph: 97 }, drum: { w: 56, h: 72, m: 0.9, ph: 66 },
    rebar: { w: 178, h: 48, m: 0.6, ph: 40 }, chain: { w: 242, h: 114, m: 2.2, ph: 111 }, cabinet: { w: 70, h: 96, m: 1.6, ph: 90 },
    tires: { w: 70, h: 66, m: 0.58, ph: 52 }, oildrums: { w: 104, h: 72, m: 0.9, ph: 65 },
    puddle: { w: 160, h: 14, flat: true, u: 0.7 }
  };
  for (const key in PROPS) { const P = PROPS[key]; if (P.m) P.u = P.m * 38 / P.ph; }   // una vez, al cargar
  const propCache = new Map();
  function propSprite(type, variant, px, dark, blurPx) {
    const key = type + '|' + variant + '|' + Math.round(px * 40) + '|' + dark + '|' + blurPx;
    let s = propCache.get(key);
    if (s !== undefined) return s;
    const P = PROPS[type], pad = 4 + Math.ceil(blurPx * 3);
    const c = newCanvas(P.w * px + pad * 2, P.h * px + pad * 2);
    s = null;
    if (c) {
      const g = c.getContext('2d');
      if (blurPx > 0 && 'filter' in g) g.filter = 'blur(' + blurPx + 'px)';
      g.translate(pad + P.w * px / 2, pad + P.h * px);
      g.scale(px, px);
      try { PAINT[type](g, variant); } catch (e) { /* nada */ }
      g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none';
      if (dark > 0) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(12,14,22,' + dark + ')'; g.fillRect(0, 0, c.width, c.height); }
      s = { c, pad };
    }
    if (propCache.size > 200) propCache.clear();
    propCache.set(key, s);
    return s;
  }
  /* Cada objeto en unidades del mundo: piso en y = 0 y centro en x = 0. Se ven de frente y un poco desde arriba, como
     la banqueta: tapas a la vista, luz de arriba a la izquierda, un borde de luz a la derecha y la base más oscura. */
  const rrect = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
  const vgrad = (g, y0, y1, a, b) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, a); gr.addColorStop(1, b); return gr; };
  /** Aclara (t > 0) u oscurece (t < 0) un color #rrggbb. */
  const tone = (h, t) => { const c = RGB(h); return t >= 0 ? css([c[0] + (255 - c[0]) * t, c[1] + (255 - c[1]) * t, c[2] + (255 - c[2]) * t]) : css([c[0] * (1 + t), c[1] * (1 + t), c[2] * (1 + t)]); };
  /** Relleno de un cuerpo redondo: sombra, luz, color, sombra y un borde de luz rebotada. */
  const cylFill = (g, x, r, col) => {
    const gr = g.createLinearGradient(x - r, 0, x + r, 0);
    gr.addColorStop(0, tone(col, -0.5)); gr.addColorStop(0.2, tone(col, 0.22)); gr.addColorStop(0.42, col);
    gr.addColorStop(0.8, tone(col, -0.4)); gr.addColorStop(0.93, tone(col, -0.12)); gr.addColorStop(1, tone(col, -0.55));
    return gr;
  };
  const RY = 0.34;   // aplastamiento de las tapas redondas vistas desde arriba
  /** Cilindro de pie con su tapa; sin `bot`, su base toca el piso. */
  function cyl(g, x, top, r, col, cap, bot) {
    const ry = r * RY, b = bot == null ? -ry : bot;
    g.fillStyle = cylFill(g, x, r, col);
    g.beginPath(); g.moveTo(x - r, top); g.lineTo(x - r, b); g.ellipse(x, b, r, ry, 0, Math.PI, 0, true); g.lineTo(x + r, top); g.closePath(); g.fill();
    const c = cap || col, cg = g.createLinearGradient(x - r, 0, x + r, 0);
    cg.addColorStop(0, tone(c, -0.2)); cg.addColorStop(0.35, tone(c, 0.32)); cg.addColorStop(1, tone(c, -0.25));
    g.fillStyle = cg; g.beginPath(); g.ellipse(x, top, r, ry, 0, 0, 7); g.fill();
  }
  /** Franja alrededor de un cilindro, de la tapa en y0 a la de y1 (y1 más abajo). */
  function band(g, x, r, y0, y1, col) {
    const ry = r * RY;
    g.fillStyle = cylFill(g, x, r, col);
    g.beginPath(); g.ellipse(x, y0, r, ry, 0, Math.PI, 0, true); g.lineTo(x + r, y1); g.ellipse(x, y1, r, ry, 0, 0, Math.PI, false); g.closePath(); g.fill();
  }
  /** Tapa de una caja: trapecio sobre la cara de enfrente (x0..x1 en y = top) con fondo d. */
  function lid(g, x0, x1, top, d, col) {
    g.fillStyle = col; g.beginPath(); g.moveTo(x0, top); g.lineTo(x1, top); g.lineTo(x1 - d * 0.3, top - d); g.lineTo(x0 + d * 0.3, top - d); g.closePath(); g.fill();
  }
  /** Oclusión en la base: oscurece solo lo ya pintado (no el aire entre las patas). */
  function foot(g, x0, x1, h) {
    g.save(); g.globalCompositeOperation = 'source-atop';
    const gr = g.createLinearGradient(0, -h, 0, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.34)');
    g.fillStyle = gr; g.fillRect(x0, -h, x1 - x0, h); g.restore();
  }
  const PAINT = {
    planter(g, v) {
      const x0 = -62, x1 = 62, top = -36, R = prng(40 + v);
      g.fillStyle = vgrad(g, top, 0, '#d2cbbd', '#8b8478'); g.fillRect(x0, top, x1 - x0, -top);
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x0, top, x1 - x0, 1.6);
      g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(-1, top, 2.2, -top);
      for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(70,58,44,' + (0.07 + R() * 0.1).toFixed(3) + ')'; g.fillRect(x0 + 5 + R() * 112, top + 2, 2 + R() * 4, 8 + R() * 22); }
      lid(g, x0, x1, top, 9, '#e3dccf');
      lid(g, x0 + 5, x1 - 5, top - 1.5, 6.5, '#3a2a1d');
      // Matas: sombra, cuerpo y luz arriba a la izquierda, con flores encima.
      const bush = [];
      for (let i = 0; i < 9; i++) bush.push([x0 + 12 + i * 12.5 + (R() - 0.5) * 6, top - 9 - R() * 12, 9 + R() * 5]);
      for (const [x, y, r] of bush) { g.fillStyle = '#1d3b1e'; g.beginPath(); g.arc(x + 1.5, y + 2, r, 0, 7); g.fill(); }
      for (const [x, y, r] of bush) { g.fillStyle = '#2f6a2c'; g.beginPath(); g.arc(x, y, r * 0.86, 0, 7); g.fill(); }
      for (const [x, y, r] of bush) { g.fillStyle = '#5c9f46'; g.beginPath(); g.arc(x - r * 0.28, y - r * 0.34, r * 0.46, 0, 7); g.fill(); }
      for (const [x, y, r] of bush) { g.fillStyle = 'rgba(196,242,150,0.5)'; g.beginPath(); g.arc(x - r * 0.42, y - r * 0.5, r * 0.16, 0, 7); g.fill(); }
      const fl = v % 2 ? ['#b06ee0', '#8e54c8', '#e2b4ff'] : ['#ff5fa0', '#e0407e', '#ffc0da'];
      for (let i = 0; i < 30; i++) { const b = bush[i % bush.length]; g.fillStyle = fl[i % 3]; g.beginPath(); g.arc(b[0] + (R() - 0.5) * b[2] * 1.4, b[1] - R() * b[2] * 0.8, 1.8 + R() * 1.6, 0, 7); g.fill(); }
      foot(g, x0, x1, 9);
    },
    bench(g, v) {
      const wood = v % 2 ? '#9a6a3e' : '#7f5634', iron = '#26272c';
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(-56, -5, 112, 5);
      for (const x of [-50, 50]) {
        g.fillStyle = iron;
        g.beginPath(); g.moveTo(x - 8, 0); g.lineTo(x - 3, -30); g.lineTo(x + 3, -30); g.lineTo(x + 8, 0); g.lineTo(x + 4.5, 0); g.lineTo(x, -21); g.lineTo(x - 4.5, 0); g.closePath(); g.fill();
        g.fillRect(x - 2.5, -64, 4, 34);
        g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(x - 2.5, -64, 1.2, 34); g.fillRect(x - 3, -30, 1.2, 8);
      }
      for (let i = 0; i < 3; i++) {
        const y = -62 + i * 8;
        g.fillStyle = vgrad(g, y, y + 6, tone(wood, 0.14), tone(wood, -0.28)); g.fillRect(-60, y, 120, 6);
        g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(-60, y, 120, 1.1);
      }
      // Asiento visto desde arriba: tres tablas en fondo y su canto.
      for (let i = 0; i < 3; i++) { g.fillStyle = tone(wood, 0.2 - i * 0.06); g.fillRect(-60 + (2 - i), -38 + i * 3.2, 120 - (2 - i) * 2, 2.6); }
      g.fillStyle = tone(wood, -0.35); g.fillRect(-60, -28.4, 120, 3.4);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-58, -25, 116, 1.5);
    },
    bollards(g) {
      for (const x of [-46, 0, 46]) {
        cyl(g, x, -40, 7, '#4f545d');
        g.fillStyle = cylFill(g, x, 7, '#5d636c'); g.beginPath(); g.ellipse(x, -40, 7, 6, 0, Math.PI, 0); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.ellipse(x - 2.6, -42.6, 1.9, 1.4, 0, 0, 7); g.fill();
        band(g, x, 7, -35, -30, '#e8c43a');
      }
      foot(g, -56, 56, 8);
    },
    hydrant(g) {
      const ry = 13 * RY;
      g.fillStyle = tone('#7c2420', 0.25); g.beginPath(); g.ellipse(0, -12, 13, ry, 0, 0, 7); g.fill();
      cyl(g, 0, -36, 9, '#d8392e', null, -12);
      band(g, 0, 13, -12, -ry, '#7c2420');
      g.fillStyle = cylFill(g, 0, 9, '#e0463a'); g.beginPath(); g.ellipse(0, -36, 9, 8, 0, Math.PI, 0); g.fill();
      cyl(g, 0, -47, 2.8, '#8f2a22', null, -42);
      for (const s of [-1, 1]) {
        g.fillStyle = vgrad(g, -30, -22, '#ea5e50', '#9c2a22'); g.fillRect(s > 0 ? 8 : -16, -30, 8, 8);
        g.fillStyle = '#b33228'; g.beginPath(); g.ellipse(s * 16, -26, 2.3, 4.3, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(s > 0 ? 9 : -15, -29.5, 6, 1.2);
      }
      g.fillStyle = 'rgba(255,255,255,0.42)'; g.fillRect(-5.6, -38, 1.8, 24);
      foot(g, -14, 14, 6);
    },
    bin(g) {
      const x0 = -18, x1 = 18, top = -58, col = '#2f7d3e';
      g.fillStyle = '#16161a'; g.beginPath(); g.moveTo(-13, top - 5); g.quadraticCurveTo(-6, top - 15, 1, top - 7); g.quadraticCurveTo(9, top - 13, 14, top - 4); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(-9, top - 9); g.quadraticCurveTo(-6, top - 12, -3, top - 9); g.lineTo(-5, top - 8); g.closePath(); g.fill();
      g.fillStyle = cylFill(g, 0, 18, col); rrect(g, x0, top, 36, -top, 3); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.16)'; for (let x = -12; x <= 12; x += 6) g.fillRect(x, top + 9, 1.4, -top - 15);
      lid(g, x0 - 2, x1 + 2, top, 7, '#33353b');
      g.fillStyle = '#1f2024'; g.fillRect(x0 - 2, top, 40, 4);
      g.fillStyle = 'rgba(245,245,240,0.92)'; rrect(g, -11, top + 17, 22, 11, 2); g.fill();
      g.fillStyle = col; g.font = '900 8px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('GDL', 0, top + 25.5);
      foot(g, x0, x1, 9);
    },
    busstop(g, v) {
      g.fillStyle = '#2a2d34'; g.fillRect(-85, -98, 5, 98); g.fillRect(79, -98, 5, 98);
      // Vidrio con un reflejo en diagonal.
      const gl = g.createLinearGradient(-79, -92, 20, -30);
      gl.addColorStop(0, 'rgba(170,210,236,0.42)'); gl.addColorStop(0.44, 'rgba(150,190,220,0.2)'); gl.addColorStop(0.5, 'rgba(255,255,255,0.42)');
      gl.addColorStop(0.56, 'rgba(150,190,220,0.2)'); gl.addColorStop(1, 'rgba(120,160,200,0.32)');
      g.fillStyle = gl; g.fillRect(-80, -92, 100, 62);
      g.strokeStyle = 'rgba(225,240,255,0.6)'; g.lineWidth = 1.2; g.strokeRect(-80, -92, 100, 62);
      // Anuncio en caja de luz.
      g.fillStyle = '#1c1e24'; g.fillRect(22, -94, 57, 66);
      const ad = g.createLinearGradient(25, -91, 76, -31);
      ad.addColorStop(0, v % 2 ? '#7b4bd6' : '#ff8a3c'); ad.addColorStop(1, v % 2 ? '#e0407e' : '#ffd166');
      g.fillStyle = ad; g.fillRect(25, -91, 51, 60);
      g.fillStyle = 'rgba(255,255,255,0.78)'; g.beginPath(); g.arc(51, -72, 9, 0, 7); g.fill();
      g.fillStyle = 'rgba(30,20,50,0.45)'; g.beginPath(); g.moveTo(25, -40); g.quadraticCurveTo(40, -58, 55, -46); g.quadraticCurveTo(66, -54, 76, -44); g.lineTo(76, -31); g.lineTo(25, -31); g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.font = '900 9px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('GDL', 51, -35);
      // Techo: canto y cara de arriba.
      g.fillStyle = '#3a3e47'; g.fillRect(-91, -100, 182, 6);
      lid(g, -91, 91, -100, 15, '#959ba5');
      g.fillStyle = 'rgba(255,255,255,0.32)'; g.fillRect(-91, -100, 182, 1.2);
      g.fillStyle = '#e04a3a'; rrect(g, -74, -88, 40, 14, 2); g.fill();
      g.fillStyle = '#fff'; g.font = '900 8px system-ui,sans-serif'; g.fillText('PARADA', -54, -78.5);
      // Banca.
      g.fillStyle = '#7a4e2e'; g.fillRect(-66, -31, 82, 3); g.fillStyle = '#4e321e'; g.fillRect(-66, -28, 82, 3);
      g.fillStyle = '#2a2d34'; g.fillRect(-60, -25, 3, 25); g.fillRect(8, -25, 3, 25);
      foot(g, -91, 91, 6);
    },
    kiosk(g, v) {
      const top = -66, x0 = -60, x1 = 60;
      g.fillStyle = vgrad(g, top, 0, '#3d7a5e', '#1f3e31'); g.fillRect(x0, top, 120, -top);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x0 + 3, top + 3, 114, 54);
      const cols = ['#f1d27a', '#e64a5c', '#5ab0ff', '#ff9f43', '#9be15d', '#f4f1ea', '#c77dff'];
      for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) {
        const x = -56 + i * 16, y = top + 6 + r * 17;
        g.fillStyle = cols[(i + r * 3 + v) % cols.length]; g.fillRect(x, y, 13.5, 14);
        g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(x, y + 11, 13.5, 3);
        g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(x + 1.5, y + 2, 7, 1.4);
      }
      g.fillStyle = vgrad(g, top + 56, 0, '#2c5a45', '#173026'); g.fillRect(x0, top + 56, 120, 10);
      g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x0, top + 56, 120, 1.2);
      // Toldo a rayas: faldón con ondas y la cara de arriba.
      for (let i = 0; i < 8; i++) {
        const a = -68 + i * 17, b = a + 17;
        g.fillStyle = i % 2 ? '#e9e5dc' : '#d23a4c';
        g.beginPath(); g.moveTo(a * 0.93, top - 30); g.lineTo(b * 0.93, top - 30); g.lineTo(b, top - 14); g.lineTo(a, top - 14); g.closePath(); g.fill();
        g.fillStyle = i % 2 ? '#f6f3ec' : '#e8506a';
        g.beginPath(); g.moveTo(a, top - 14); g.lineTo(b, top - 14); g.lineTo(b, top - 6); g.arc(a + 8.5, top - 6, 8.5, 0, Math.PI); g.closePath(); g.fill();
      }
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(-68, top - 14, 136, 1.4);
      foot(g, x0, x1, 8);
    },
    barrierW(g, v) {
      for (let i = 0; i < 2; i++) {
        const x = -75 + i * 76, o = (i + v) % 2, col = o ? '#ecebe4' : '#ee6a1e';
        g.fillStyle = vgrad(g, -52, 0, tone(col, 0.1), tone(col, -0.38));
        g.beginPath(); g.moveTo(x + 2, 0); g.lineTo(x + 6, -18); g.lineTo(x + 12, -24); g.lineTo(x + 14, -52); g.lineTo(x + 60, -52); g.lineTo(x + 62, -24); g.lineTo(x + 68, -18); g.lineTo(x + 72, 0); g.closePath(); g.fill();
        lid(g, x + 14, x + 60, -52, 6, tone(col, 0.35));
        g.fillStyle = 'rgba(0,0,0,0.13)'; for (let j = 0; j < 3; j++) g.fillRect(x + 22 + j * 14, -46, 4, 22);
        g.fillStyle = 'rgba(255,255,255,0.26)'; for (let j = 0; j < 3; j++) g.fillRect(x + 21 + j * 14, -46, 1.2, 22);
        g.fillStyle = 'rgba(20,16,12,0.7)'; rrect(g, x + 14, -12, 14, 8, 3); g.fill(); rrect(g, x + 46, -12, 14, 8, 3); g.fill();
        g.fillStyle = 'rgba(110,80,50,0.3)'; g.fillRect(x + 2, -6, 70, 6);
      }
    },
    fence(g) {
      for (const x of [-100, 0, 100]) { g.fillStyle = vgrad(g, -10, 0, '#a49e92', '#6e695f'); g.fillRect(x - 12, -10, 24, 10); lid(g, x - 12, x + 12, -10, 5, '#c2bcb0'); }
      g.strokeStyle = 'rgba(205,210,215,0.72)'; g.lineWidth = 1;
      g.beginPath();
      for (let x = -100; x <= 100; x += 8) { g.moveTo(x, -92); g.lineTo(x, -14); }
      for (let y = -92; y <= -14; y += 10) { g.moveTo(-100, y); g.lineTo(100, y); }
      g.stroke();
      g.fillStyle = '#626770'; for (const x of [-101, -1, 99]) g.fillRect(x, -96, 3, 86);
      g.fillStyle = vgrad(g, -97, -93, '#8d949d', '#4a5058'); g.fillRect(-101, -97, 203, 4);
      g.fillStyle = '#f2c230'; g.beginPath(); g.moveTo(-64, -77); g.quadraticCurveTo(0, -73, 64, -77); g.lineTo(64, -58); g.quadraticCurveTo(0, -55, -64, -58); g.closePath(); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(-64, -61, 128, 3);
      g.fillStyle = '#1a1a1a'; g.font = '900 10px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('OBRA · NO PASAR', 0, -63);
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(-64, -76, 128, 1.2);
    },
    drum(g) {
      g.fillStyle = '#2a2a30'; g.beginPath(); g.ellipse(0, -16, 25, 25 * RY, 0, 0, 7); g.fill();
      cyl(g, 0, -60, 20, '#ff6a1f', '#ef5f16', -16);
      band(g, 0, 20, -51, -44, '#f6f5ef'); band(g, 0, 20, -36, -29, '#f6f5ef');
      band(g, 0, 25, -16, -25 * RY, '#1d1d22');
      cyl(g, 0, -66, 7, '#2a2a30', null, -60);
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(-12.5, -49, 3, 6); g.fillRect(-12.5, -34, 3, 6);
    },
    rebar(g) {
      for (const x of [-58, 48]) { g.fillStyle = vgrad(g, -14, 0, '#7a5a3a', '#4e3a26'); g.fillRect(x - 14, -14, 28, 14); lid(g, x - 14, x + 14, -14, 7, '#9c7a52'); }
      for (let i = 0; i < 10; i++) {
        const y = -17 - i * 2.4 - (i % 3) * 0.6;
        g.strokeStyle = i % 2 ? '#8a4b2a' : '#a35a30'; g.lineWidth = 2.2;
        g.beginPath(); g.moveTo(-84, y); g.lineTo(84, y + (i % 3) - 1); g.stroke();
        g.strokeStyle = 'rgba(255,200,160,0.28)'; g.lineWidth = 0.7;
        g.beginPath(); g.moveTo(-84, y - 0.7); g.lineTo(84, y + (i % 3) - 1.7); g.stroke();
      }
      g.fillStyle = '#f2c230';
      for (const y of [-19, -25, -31, -37]) { g.beginPath(); g.ellipse(-84, y, 3, 3.6, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(84, y + 1, 3, 3.6, 0, 0, 7); g.fill(); }
    },
    chain(g) {
      g.strokeStyle = 'rgba(160,168,178,0.7)'; g.lineWidth = 1;
      g.beginPath();
      for (let x = -114; x <= 114; x += 8) { g.moveTo(x, -98); g.lineTo(x + 8, -6); g.moveTo(x + 8, -98); g.lineTo(x, -6); }
      g.stroke();
      for (const x of [-116, -1, 114]) cyl(g, x, -102, 2.6, '#5a6068');
      g.fillStyle = vgrad(g, -103, -99, '#8d949d', '#4a5058'); g.fillRect(-116, -103, 232, 4);
      g.strokeStyle = '#8e939b'; g.lineWidth = 1.2;
      for (let x = -112; x < 112; x += 10) { g.beginPath(); g.arc(x + 5, -107.5, 4, 0, 7); g.stroke(); }
      g.fillStyle = '#ebe7dc'; g.fillRect(-32, -72, 64, 18);
      g.fillStyle = '#c0392b'; g.font = '900 7px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('PROHIBIDO EL PASO', 0, -60);
    },
    cabinet(g, v) {
      // Gabinete de servicio (luz o teléfono) con aviso de alto voltaje, calcomanías y una firma de Los Zopilotes.
      const x0 = -26, x1 = 26, top = -82, col = '#7c8a82', tag = v % 2 ? '#ff4fa8' : '#33d1ff';
      g.fillStyle = vgrad(g, top, 0, tone(col, 0.12), tone(col, -0.32)); g.fillRect(x0, top, 52, -top);
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x0, top, 4, -top);
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x1 - 4, top, 4, -top);
      lid(g, x0 - 3, x1 + 3, top, 8, tone(col, 0.32));
      g.fillStyle = tone(col, -0.42); g.fillRect(x0 - 3, top, 58, 3);
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1;
      g.strokeRect(x0 + 4, top + 7, 44, -top - 12); g.beginPath(); g.moveTo(0, top + 7); g.lineTo(0, -5); g.stroke();
      g.fillStyle = 'rgba(0,0,0,0.3)'; for (let i = 0; i < 4; i++) g.fillRect(x0 + 8, top + 12 + i * 4, 14, 1.6);
      g.fillStyle = '#c9ced2'; g.fillRect(-4, -44, 2, 8); g.fillRect(2, -44, 2, 8);
      g.fillStyle = '#f2c230'; g.beginPath(); g.moveTo(14, top + 11); g.lineTo(22, top + 25); g.lineTo(6, top + 25); g.closePath(); g.fill();
      g.strokeStyle = '#1a1a1a'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(15, top + 14); g.lineTo(12.5, top + 19); g.lineTo(15.5, top + 19); g.lineTo(13, top + 24); g.stroke();
      g.fillStyle = '#f4f1ea'; g.fillRect(-21, -30, 9, 6); g.fillStyle = '#e64a5c'; g.fillRect(-9, -25, 7, 7); g.fillStyle = '#5ab0ff'; g.fillRect(9, -22, 8, 5);
      g.save(); g.translate(3, -48); g.rotate(-0.12);
      g.font = '900 17px system-ui,sans-serif'; g.textAlign = 'center';
      g.shadowColor = tag; g.shadowBlur = 5;
      g.lineWidth = 3.4; g.strokeStyle = '#15151a'; g.strokeText('ZOPI', 0, 0);
      g.fillStyle = tag; g.fillText('ZOPI', 0, 0);
      g.restore();
      g.fillStyle = tag; g.globalAlpha = 0.7; g.fillRect(-11, -46, 1.3, 9); g.fillRect(8, -45, 1.3, 6); g.globalAlpha = 1;
      foot(g, x0, x1, 10);
    },
    tires(g, v) {
      const n = 3 + (v % 2), r = 30, h = 10.5, ry = r * RY;
      for (let i = 0; i < n; i++) {
        const y1 = -ry - i * h, y0 = y1 - h;
        band(g, 0, r, y0, y1, '#27282d');
        g.strokeStyle = 'rgba(0,0,0,0.38)'; g.lineWidth = 1;
        g.beginPath();
        for (let x = -r + 4; x < r - 2; x += 4.5) { const off = ry * Math.sqrt(1 - (x / r) * (x / r)); g.moveTo(x, y0 + off + 2); g.lineTo(x, y1 + off - 2); }
        g.stroke();
      }
      const yt = -ry - n * h;
      g.fillStyle = '#35363c'; g.beginPath(); g.ellipse(0, yt, r, ry, 0, 0, 7); g.fill();
      g.fillStyle = '#0c0c0f'; g.beginPath(); g.ellipse(0, yt + 0.6, r * 0.56, ry * 0.56, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 1; g.beginPath(); g.ellipse(0, yt, r - 1.5, ry - 1, 0, Math.PI, Math.PI * 2); g.stroke();
    },
    oildrums(g, v) {
      for (const [x, c] of [[-26, '#2f5590'], [26, '#9a2f20']]) {
        cyl(g, x, -58, 21, c);
        band(g, x, 21, -44, -41, tone(c, -0.28)); band(g, x, 21, -24, -21, tone(c, -0.28));
        g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1; g.beginPath(); g.ellipse(x, -58, 18.5, 18.5 * RY, 0, 0, 7); g.stroke();
        g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.ellipse(x + 8, -58.5, 3, 1.1, 0, 0, 7); g.fill();
        g.fillStyle = 'rgba(122,62,22,0.38)'; g.fillRect(x - 6 + (v * 5 % 9), -55, 3, 18); g.fillRect(x + 4, -38, 2, 12);
      }
      foot(g, -50, 50, 8);
    },
    puddle(g) {
      const gr = g.createLinearGradient(-80, 0, 80, 0);
      gr.addColorStop(0, 'rgba(40,52,84,0)'); gr.addColorStop(0.5, 'rgba(76,96,150,0.78)'); gr.addColorStop(1, 'rgba(40,52,84,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, -6, 78, 6, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(200,220,255,0.35)'; g.beginPath(); g.ellipse(-20, -7.5, 26, 1.6, 0, 0, 7); g.fill();
    }
  };
  /** Huecos del piso en pantalla: zanjas [a, b] y la barranca del final (de su orilla en adelante). */
  function holesOf(S, L) {
    const out = [];
    for (const g of S.course.gaps) {
      if (g.x2 < L.x1 || g.x1 > L.x2) continue;
      out.push([L.sx(g.x1), g.finale ? L.W + 400 : L.sx(g.x2), !!g.finale]);
    }
    return out.sort((a, b) => a[0] - b[0]);
  }
  function clipHoles(ctx, holes, top, bottom, W) {
    if (!holes.length) return;
    ctx.beginPath();
    let x = -50;
    for (const [a, b] of holes) { if (a > x) ctx.rect(x, top, a - x, bottom - top); x = Math.max(x, b); }
    if (x < W + 50) ctx.rect(x, top, W + 50 - x, bottom - top);
    ctx.clip();
  }
  /* Mancha de sombra de follaje (una vez): racimos suaves con huecos de luz entre las hojas. */
  let leafS = null;
  function leafSprite() {
    if (leafS !== null) return leafS;
    leafS = newCanvas(320, 128);
    if (leafS) {
      const g = leafS.getContext('2d'), R = prng(909);
      // Sombra un poco azulada (la ilumina el cielo): copa de orilla suave, hojas de borde definido y claros de sol.
      const blob = (x, y, r, a, hard) => {
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(8,14,34,' + a + ')'); gr.addColorStop(hard ? 0.82 : 0.55, 'rgba(8,14,34,' + a * (hard ? 0.9 : 0.55) + ')'); gr.addColorStop(1, 'rgba(8,14,34,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * 0.58, R() * 3, 0, 7); g.fill();
      };
      for (let i = 0; i < 12; i++) { const a = R() * Math.PI * 2, rr = Math.sqrt(R()); blob(160 + Math.cos(a) * rr * 96, 64 + Math.sin(a) * rr * 26, 34 + R() * 20, 0.13, false); }
      for (let i = 0; i < 150; i++) { const a = R() * Math.PI * 2, rr = Math.pow(R(), 0.7); blob(160 + Math.cos(a) * rr * 124, 64 + Math.sin(a) * rr * 44, 3 + R() * 6.5, 0.24, true); }
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 60; i++) {
        const x = 46 + R() * 228, y = 24 + R() * 80, r = 1.4 + R() * 4.2;
        g.fillStyle = 'rgba(0,0,0,' + (0.6 + R() * 0.35).toFixed(2) + ')'; g.beginPath(); g.ellipse(x, y, r, r * 0.62, 0, 0, 7); g.fill();
      }
    }
    return leafS;
  }
  /* Colores de la banqueta por tramo (arriba, abajo): el concreto con su luz hacia la guarnición y el tinte del tramo
     (polvo de la obra, hollín industrial, noche) ya mezclados, para pintarla en una sola capa. */
  const WALK = (() => {
    const top = [154, 149, 140], bot = [70, 68, 63];
    const tints = [null, null, [150, 120, 80, 0.16], [40, 40, 50, 0.18], [20, 28, 52, 0.32]];
    const mix = (c, t) => (t ? c.map((v, i) => v * (1 - t[3]) + t[i] * t[3]) : c);
    return tints.map((t) => [css(mix(top, t)), css(mix(bot, t))]);
  })();
  /** Guarnición, banqueta y la fila de objetos de atrás (antes de los vehículos: sus sombras caen sobre la banqueta). */
  function ground(ctx, S, L, T) {
    const Lt = cur, k = L.k, W = L.W, yC = L.near, yS = L.near + 15 * k, bottom = L.H + Math.max(L.H * 0.6, 240);
    const camRef = S.cam.x + 150, anchor = L.sx(camRef), band = L.H - yS, yAt = (d) => yS + band * d;
    const holes = holesOf(S, L);
    // Zanjas de la obra: siguen hacia abajo cruzando la banqueta.
    for (const [a, b, fin] of holes) {
      if (fin) continue;
      const g = ctx.createLinearGradient(0, yC, 0, L.H);
      g.addColorStop(0, '#2a1b10'); g.addColorStop(0.4, '#170f09'); g.addColorStop(1, '#070504');
      ctx.fillStyle = g; ctx.fillRect(a, yC - 1, b - a, bottom - yC);
      ctx.fillStyle = 'rgba(120,84,50,0.5)'; for (let i = 0; i < 4; i++) ctx.fillRect(a, yC + (12 + i * 22) * k, b - a, 2 * k);
    }
    ctx.save();
    clipHoles(ctx, holes, yC - 2, bottom, W);
    // Guarnición: canto claro y cara en sombra (amarilla en el centro, como en los panoramas).
    ctx.fillStyle = '#b3ad9f'; ctx.fillRect(0, yC, W, 4 * k);
    ctx.fillStyle = vgrad(ctx, yC + 4 * k, yS, '#6e6b63', '#4a4842'); ctx.fillRect(0, yC + 4 * k, W, yS - yC - 4 * k);
    if (section <= 1) { ctx.fillStyle = 'rgba(242,194,48,0.85)'; ctx.fillRect(0, yC + 4 * k, W, Math.max(1, 3 * k)); }
    // Bocas de tormenta en la guarnición: ranura oscura con barrotes y escurrimiento.
    const DR = 760, faceH = yS - yC - 6 * k;
    for (let i = Math.floor((L.x1 - 100) / DR); i <= Math.floor(L.x2 / DR); i++) {
      if (hs(i, 231) > 0.42 || faceH < 2) continue;
      const X = L.sx(i * DR + hs(i, 232) * 320), w = 54 * k;
      if (X + w < -4 || X > W + 4) continue;
      ctx.fillStyle = '#121116'; ctx.fillRect(X, yC + 5 * k, w, faceH);
      ctx.fillStyle = 'rgba(132,128,120,0.95)'; for (let b = 1; b < 7; b++) ctx.fillRect(X + b * w / 7 - 1 * k, yC + 5 * k, 2 * k, faceH);
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(X, yC + 5 * k, w, Math.max(1, 0.8 * k));
      ctx.fillStyle = 'rgba(30,26,20,0.2)'; ctx.fillRect(X + w * 0.2, yC - 3 * k, w * 0.6, 3 * k);
    }
    // Banqueta: losetas en perspectiva. Cada junta va de su punto en la guarnición (f chica) a su punto abajo (f grande):
    // al avanzar, las juntas se inclinan como un piso de verdad.
    const SW = WALK[section];
    ctx.fillStyle = vgrad(ctx, yS, L.H, SW[0], SW[1]); ctx.fillRect(0, yS, W, bottom - yS);
    const rows = [0, 0.07, 0.18, 0.34, 0.56, 0.86, 1.25];
    const slab = 120, f0 = depthF(0), f1 = depthF(1.25), y0 = yS, y1 = yAt(1.25);
    const nLo = Math.floor(Math.min(camRef - anchor / (k * f0), camRef - anchor / (k * f1)) / slab) - 1;
    const nHi = Math.ceil(Math.max(camRef + (W - anchor) / (k * f0), camRef + (W - anchor) / (k * f1)) / slab) + 1;
    const xAt = (u, d) => anchor + (u - camRef) * k * depthF(d);
    // Losetas desiguales: unas repuestas (más claras), otras manchadas o hundidas (más oscuras).
    for (let n = nLo; n < nHi; n++) {
      for (let r = 0; r < rows.length - 1; r++) {
        const v = hs(n * 13 + r, 201);
        if (v > 0.34) continue;
        const da = rows[r], db = rows[r + 1], ya = yAt(da), yb = yAt(db);
        if (ya > L.H) break;
        ctx.fillStyle = v < 0.1 ? 'rgba(255,250,236,0.07)' : 'rgba(26,22,18,' + (0.05 + v * 0.16).toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(xAt(n * slab, da), ya); ctx.lineTo(xAt(n * slab + slab, da), ya);
        ctx.lineTo(xAt(n * slab + slab, db), yb); ctx.lineTo(xAt(n * slab, db), yb); ctx.closePath(); ctx.fill();
      }
    }
    // Chicles y manchas (las banquetas de la ciudad están llenas).
    if (q >= 0.75) {
      const gs = 70, lo = Math.floor((camRef - anchor / (k * f0)) / gs) - 2, hi = Math.ceil((camRef + (W - anchor) / (k * f0)) / gs) + 2;
      for (let n = lo; n < hi; n++) {
        if (hs(n, 211) > 0.45) continue;
        const d = 0.03 + hs(n, 212) * 0.95, f = depthF(d), X = anchor + (n * gs + hs(n, 213) * gs - camRef) * k * f, Y = yAt(d);
        if (X < -10 || X > W + 10 || Y > L.H + 6) continue;
        const big = hs(n, 214) < 0.12, r = (big ? 9 + hs(n, 215) * 10 : 1.6 + hs(n, 215) * 2.2) * k * f;
        ctx.fillStyle = big ? 'rgba(40,34,28,0.13)' : 'rgba(34,30,28,0.34)';
        ctx.beginPath(); ctx.ellipse(X, Y, r, r * 0.42, 0, 0, 7); ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(34,32,30,0.4)'; ctx.lineWidth = Math.max(1, 1.1 * k);
    ctx.beginPath();
    for (const d of rows) { const y = yAt(d); ctx.moveTo(0, y); ctx.lineTo(W, y); }
    for (let n = nLo; n <= nHi; n++) {
      const xa = anchor + (n * slab - camRef) * k * f0, xb = anchor + (n * slab - camRef) * k * f1;
      ctx.moveTo(xa, y0); ctx.lineTo(xb, y1);
    }
    ctx.stroke();
    if (Lt.wet > 0.1) {
      ctx.fillStyle = 'rgba(16,24,48,' + 0.28 * Lt.wet + ')'; ctx.fillRect(0, yS, W, bottom - yS);
      ctx.fillStyle = 'rgba(160,190,240,' + 0.12 * Lt.wet + ')'; ctx.fillRect(0, yC, W, 2 * k);
    }
    // Pétalos de jacaranda en el piso (al amanecer).
    if (Lt.petals > 0.05) {
      const step = 40;
      const lo = Math.floor((camRef - anchor / (k * f0)) / step) - 2, hi = Math.ceil((camRef + (W - anchor) / (k * f0)) / step) + 2;
      for (let n = lo; n < hi; n++) {
        if (hs(n, 71) > 0.6 * Lt.petals) continue;
        const d = 0.04 + hs(n, 72) * 0.92, f = depthF(d), X = anchor + (n * step + hs(n, 75) * step - camRef) * k * f, Y = yAt(d);
        if (X < -10 || X > W + 10) continue;
        ctx.fillStyle = hs(n, 73) < 0.5 ? 'rgba(170,112,226,0.85)' : 'rgba(206,162,255,0.8)';
        ctx.beginPath(); ctx.ellipse(X, Y, 3.2 * k * f, 1.5 * k * f, hs(n, 74) * 3, 0, 7); ctx.fill();
      }
    }
    // Sombra del follaje de los árboles de este lado (fuera de cuadro): manchas suaves que se mecen. Con el sol alto
    // caen bajo las copas; con el sol bajo se van lejos (al atardecer ya no se ven).
    const leafA = Lt.shA * (1 - Lt.night) * clamp((0.62 - Lt.shLen) / 0.32, 0, 1);
    const sp = leafA > 0.04 && q >= 0.75 ? leafSprite() : null;
    if (sp) {
      const gs = 820, lo = Math.floor((camRef - anchor / (k * f1)) / gs) - 1, hi = Math.ceil((camRef + (W - anchor) / (k * f1)) / gs) + 1;
      ctx.save(); ctx.globalAlpha = Math.min(1, leafA * 1.35);
      for (let n = lo; n <= hi; n++) {
        if (hs(n, 221) > 0.62) continue;
        const u0 = n * gs + hs(n, 225) * gs * 0.5;
        // Una copa: tres o cuatro manchas encimadas a lo largo, a distinta profundidad.
        for (let j = 0, nj = 3 + (hs(n, 226) < 0.5 ? 1 : 0); j < nj; j++) {
          const m = n * 4 + j, d = 0.5 + hs(m, 222) * 0.62, f = depthF(d), u = u0 + (j - (nj - 1) / 2) * 95 + (hs(m, 223) - 0.5) * 50;
          const w = (250 + hs(m, 224) * 150) * k * f * 0.8, h = w * 0.36, sway = Math.sin(T * 0.9 + m) * 3 * k;
          const X = anchor + (u - camRef) * k * f + sway, Y = yAt(d);
          if (X + w / 2 < 0 || X - w / 2 > W) continue;
          ctx.drawImage(sp, X - w / 2, Y - h / 2, w, h);
        }
      }
      ctx.restore();
    }
    // Fila de atrás: al pie de la pantalla; lo alto se achica para no subir sobre el carril de abajo.
    propRow(ctx, S, L, { d: 0.74, step: 290, odds: 0.72, dark: 0.08, blur: 0, salt: 81, list: 'back', top: yC + 6 * k, holes });
    ctx.restore();
  }
  /** Fila de enfrente: muy cerca, desenfocada y oscura (después de los vehículos). V66: con objetos a escala real
      y el depthF nuevo, d baja de 1,32 a 1,05 — si no, la base quedaba tan abajo que un tambor de 0,9 m ni asomaba;
      ahora asoma recortado por el borde inferior, como primer plano de verdad. */
  function nearRow(ctx, S, L, T) {
    if (q < 0.6) return;
    const holes = holesOf(S, L);
    ctx.save();
    clipHoles(ctx, holes, L.near - 2, L.H + 600, L.W);
    // De noche esta fila se oscurece más (va después de la gradación del escenario): queda en silueta.
    const dark = Math.round((0.5 + 0.2 * cur.night) * 10) / 10;
    propRow(ctx, S, L, { d: 1.05, step: 900, odds: 0.5, dark, blur: q >= 0.8 ? 2.2 : 0, salt: 91, list: 'front', top: L.near + 30 * L.k, holes });
    ctx.restore();
  }
  /** Qué objeto va en la casilla i: el de su tema, y si quedó igual al de la casilla anterior, el siguiente de la lista. */
  function propType(R, i) {
    const list = THEMES[themeFor(R.salt * 100000 + i)][R.list];
    let j = Math.floor(hs(i, R.salt + 2) * list.length), type = list[j];
    if (hs(i - 1, R.salt) <= R.odds) {
      const pl = THEMES[themeFor(R.salt * 100000 + i - 1)][R.list], prev = pl[Math.floor(hs(i - 1, R.salt + 2) * pl.length)];
      for (let n = 0; n < list.length && type === prev; n++) { j = (j + 1) % list.length; type = list[j]; }
    }
    return type;
  }
  function propRow(ctx, S, L, R) {
    const Lt = cur, k = L.k, W = L.W, camRef = S.cam.x + 150, anchor = L.sx(camRef);
    const f = depthF(R.d), base = L.near + 15 * k + (L.H - L.near - 15 * k) * R.d, ds = dprStep(L.dpr);
    const lo = Math.floor((camRef - (anchor + 300) / (k * f)) / R.step) - 1, hi = Math.ceil((camRef + (W - anchor + 300) / (k * f)) / R.step) + 1;
    for (let i = lo; i <= hi; i++) {
      if (hs(i, R.salt) > R.odds) continue;
      const pxw = i * R.step + hs(i, R.salt + 1) * R.step * 0.45;
      const X = anchor + (pxw - camRef) * k * f;
      if (X < -400 || X > W + 400) continue;
      const type = propType(R, i);
      const P = PROPS[type];
      let sc = f * (P.u || 1);   // V66: tamaño real del objeto × profundidad de su fila
      if (!P.flat) sc = Math.min(sc, Math.max(0.35, (base - R.top) / (P.h * k)));
      const spr = propSprite(type, i & 3, sc * k * ds, R.dark, R.blur);
      if (!spr) continue;
      const w = spr.c.width / ds, h = spr.c.height / ds, pad = spr.pad / ds;
      const left = X - w / 2, right = X + w / 2;
      if (right < -20 || left > W + 20) continue;
      if (R.holes.some(([a, b]) => right > a - 10 && left < b + 10)) continue;
      if (!P.flat) contactShadow(ctx, X, base - 1, P.w * sc * k * 0.56, 5 * sc * k, 0.5);
      ctx.drawImage(spr.c, left, base - h + pad, w, h);
      if (type === 'puddle' && Lt.night > 0.2) addGlow(X - 10 * k * sc, base - 6 * k * sc, P.w * sc * k * 0.4, 3 * k * sc, [150, 180, 255], 0.28 * Lt.night);
    }
  }

  /* ---------- Frente: pétalos, lluvia y salpicaduras ---------- */
  function petals(ctx, S, L, T) {
    const Lt = cur;
    if (Lt.petals < 0.05) return;
    const k = L.k, W = L.W, H = L.H, cam = S.cam.x * k, n = Math.round(30 * Lt.petals * (q >= 0.8 ? 1 : 0.5));
    for (let i = 0; i < n; i++) {
      const sp = 0.8 + hs(i, 111) * 0.9, sz = (2.4 + hs(i, 112) * 3) * k * sp;
      const x = ((hs(i, 113) * (W + 80) - cam * 1.25 * sp - T * 36 * sp) % (W + 80) + (W + 80)) % (W + 80) - 40;
      const y = ((hs(i, 114) * (H + 60) + T * (24 + 28 * hs(i, 115))) % (H + 60)) - 30;
      ctx.save(); ctx.translate(x, y); ctx.rotate(T * (1.5 + hs(i, 116) * 3) + i); ctx.scale(1, 0.55 + 0.4 * Math.sin(T * 3 + i));
      ctx.fillStyle = i % 3 ? 'rgba(186,128,236,0.85)' : 'rgba(222,180,255,0.85)';
      ctx.beginPath(); ctx.ellipse(0, 0, sz, sz * 0.62, 0, 0, 7); ctx.fill(); ctx.restore();
    }
  }
  function rain(ctx, S, L, T) {
    const Lt = cur;
    if (Lt.rain < 0.05) return;
    const k = L.k, W = L.W, H = L.H, cam = S.cam.x * k;
    const n = Math.round((60 + 120 * (q >= 0.8 ? 1 : 0.35)) * Lt.rain), slant = 0.28;
    ctx.save(); ctx.lineCap = 'round';
    for (const [first, a, lw, sp] of [[0, 0.2, 1, 0.75], [1, 0.32, 1.4, 1]]) {
      ctx.strokeStyle = 'rgba(196,210,240,' + a * (0.7 + 0.3 * Lt.rain) + ')'; ctx.lineWidth = Math.max(1, lw * k);
      ctx.beginPath();
      for (let i = first; i < n; i += 2) {
        const spd = (950 + hs(i, 121) * 500) * sp, len = (16 + hs(i, 122) * 20) * k * sp;
        const y = ((hs(i, 123) * (H + 120) + T * spd) % (H + 120)) - 60;
        const x = ((hs(i, 124) * (W + 240) - T * spd * slant - cam * 1.1 * sp) % (W + 240) + (W + 240)) % (W + 240) - 120;
        ctx.moveTo(x, y); ctx.lineTo(x + len * slant, y - len);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  /** Salpicaduras de lluvia sobre el asfalto (bajo los vehículos). */
  function splashes(ctx, S, L, T) {
    const Lt = cur;
    if (Lt.rain < 0.05 || q < 0.75) return;
    const n = Math.round(34 * Lt.rain), roadH = L.near - L.far;
    ctx.save();
    ctx.strokeStyle = 'rgba(205,220,248,0.5)'; ctx.lineWidth = Math.max(1, L.k);
    for (let i = 0; i < n; i++) {
      const per = 0.42 + hs(i, 131) * 0.2, tt = T + hs(i, 132) * per, c = Math.floor(tt / per), p = (tt - c * per) / per;
      const x = hs(c * 97 + i, 133) * L.W, y = L.far + roadH * (0.06 + hs(c * 89 + i, 134) * 0.9), r = (2 + p * 9) * L.k;
      ctx.globalAlpha = 1 - p; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.3, 0, 0, 7); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- Gradación y lente ---------- */
  /* Gradación en dos pasos. De noche, una parte del oscurecimiento se aplica al escenario antes de dibujar la moto, los
     rivales y lo que se recoge (gradeEnv) y el resto a todo al final (grade): el escenario queda oscuro y lo que se juega
     se lee. De día el reparto es 0 (un solo paso): la luz cálida del amanecer tiñe todo por igual. */
  const tintable = (m) => m[0] < 252 || m[1] < 252 || m[2] < 252;
  const powC = (m, p) => m.map((v) => Math.round(255 * Math.pow(v / 255, p)));
  const envShare = () => (q >= 0.7 ? 0.5 * cur.night : 0);
  function screenFill(ctx, L, op, style) {
    ctx.save(); ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    ctx.globalCompositeOperation = op; ctx.globalAlpha = 1; ctx.fillStyle = style; ctx.fillRect(-2, -2, L.W + 4, L.H + 4);
    ctx.restore();
  }
  function gradeEnv(ctx, L) {
    const m = cur.mul, e = envShare();
    if (e > 0.01 && tintable(m)) screenFill(ctx, L, 'multiply', css(powC(m, e)));
  }
  /** Paso final: el resto del tono del tramo y la viñeta en una sola multiplicación (degradado radial: el color del
      tramo al centro y más oscuro hacia las orillas); luego el velo «screen» del amanecer y la tarde. */
  function grade(ctx, L) {
    const Lt = cur, m = powC(Lt.mul, 1 - envShare()), v = q >= 0.7 ? Lt.vig : 0, W = L.W, H = L.H;
    if (v > 0.02) {
      const g = ctx.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.32, W / 2, H * 0.5, Math.hypot(W, H) * 0.6);
      g.addColorStop(0, css(m)); g.addColorStop(0.6, css(m.map((c) => c * (1 - 0.35 * v)))); g.addColorStop(1, css(m.map((c) => c * (1 - v))));
      screenFill(ctx, L, 'multiply', g);
    } else if (tintable(m)) screenFill(ctx, L, 'multiply', css(m));
    if (Lt.scrAmt > 0.01 && q >= 0.9) screenFill(ctx, L, 'screen', css(Lt.scr, Lt.scrAmt));
  }
  /** Después de las luces: relámpago en pantalla y destello del sol (fantasmas de lente). */
  function post(ctx, S, L, T, skyOff) {
    const Lt = cur, W = L.W, H = L.H;
    if (Lt.flash > 0.01) { ctx.fillStyle = 'rgba(214,226,255,' + 0.3 * Lt.flash + ')'; ctx.fillRect(0, 0, W, H); }
    if (Lt.flare > 0.05 && Lt.sunAmt > 0.3 && Lt.sunY > -0.2) {
      const sx = W * Lt.sunX, sy = L.far * Lt.sunY + (skyOff || 0), cx = W / 2, cy = H / 2, a = Lt.flare * Lt.sunAmt;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.28 * a; drawGlow(ctx, [255, 200, 150], sx, sy, W * 0.55, Math.max(2, W * Lt.sunR * 0.18));
      if (q >= 0.8) {
        // Fantasmas sobre la línea sol → centro → reflejo (t = 0 en el sol, 1 en el centro, 2 al otro lado).
        const ghosts = [[0.55, 0.03, [255, 170, 110], 0.18], [1.0, 0.012, [150, 220, 255], 0.2], [1.35, 0.05, [255, 120, 200], 0.1], [1.75, 0.022, [180, 255, 190], 0.14]];
        for (const [t, r, c, al] of ghosts) { ctx.globalAlpha = al * a; drawGlow(ctx, c, sx + (cx - sx) * t, sy + (cy - sy) * t, W * r, W * r); }
      }
      ctx.restore();
    }
  }

  NS.ChaseScene = {
    frame, light, layer, setQuality, sky, haze, farLamp, road, ground, nearRow, splashes, petals, rain, gradeEnv, grade, post,
    lightPass, uiPass, resetQueues, addGlow, addBeam, addLamp, addUI, vehicleLights,
    castShadow, spriteShadow, silhouette, contactShadow, drawGlow,
    lightAt, KEYS, LIGHT,
    v106: { noche: 'mul #8b9cc9, vig 0.33, fog 0.24', reflejos: 'estelas de farol/neon + charcos + reflectores con wet>0.05', orilla: 'linea amarilla' },
    v110: { noche: 'mul #8b9cc9 vig 0.33 fog 0.24, estelas 0.52 charcos 0.44' },
    _force(x) { FORCE = x == null ? null : +x; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
