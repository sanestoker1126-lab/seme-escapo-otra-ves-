/* ¡Se me fue el camión! — V60.3 · Capas de profundidad (parallax) dibujadas con el código, sin imágenes nuevas.
   Cada capa tiene su factor f: f < 1 queda lejos (se mueve menos que el mundo), f > 1 queda cerca (más que el mundo).
   Los elementos salen de una retícula con azar fijo por celda (siempre los mismos en el mismo lugar), así no hay que
   guardar estado y cuesta lo mismo en cualquier punto del mapa.
   - Luna: planetas lejanos que se «ponen» tras el horizonte al bajar, cinturón de asteroides lejano, asteroides
     medios que giran y rocas grandes y desenfocadas en primer plano.
   - Mar: rayos de luz desde la superficie, bancos de peces lejanos, corrientes marinas (cintas que fluyen) y
     corrientes cercanas tenues.
   - Cascadas del Cielo: bruma que corre y pájaros lejanos; bruma y gotas desenfocadas en primer plano.
   - Escuela y Guadalajara: pájaros lejanos; hojas (escuela) o flores de jacaranda (Guadalajara) en primer plano.
   El primer plano se apaga cerca del centro de la pantalla: nunca tapa a Sofía ni a lo que pasa junto a ella.
   «Reducir movimiento» del sistema detiene la deriva (el parallax de la cámara se queda). */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  const TAU = Math.PI * 2;
  const REDUCED = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const hasDoc = typeof document !== 'undefined' && typeof document.createElement === 'function';

  // ---------- azar fijo ----------
  function hash(i, j, s) {
    let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul((s | 0) + 1, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  const rnd = (i, j, s) => { let k = 0; return () => hash(i, j, s * 97 + (k++)); };
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

  // ---------- sprites (se pintan una vez) ----------
  const sprites = new Map();
  function sprite(key, w, h, paint) {
    if (sprites.has(key)) return sprites.get(key);
    let c = null;
    if (hasDoc) {
      c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
      const x = c.getContext('2d');
      if (x) paint(x, c.width, c.height); else c = null;
    }
    if (c) c.fija = true;   // V116.4
    sprites.set(key, c);
    return c;
  }
  function rockPath(x, cx, cy, r, R) {
    x.beginPath();
    const n = 11;
    for (let k = 0; k < n; k++) {
      const a = k / n * TAU, rr = r * (0.72 + 0.28 * R());
      if (k) x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else x.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    x.closePath();
  }
  // Asteroide: roca de 11 lados con luz de arriba a la izquierda y cráteres. tone: 'near' oscuro, 'mid', 'far' azulado.
  const ROCK = { far: ['#8a93ab', '#3b4258', '#2a3042'], mid: ['#a2958a', '#4a403a', '#2b2420'], near: ['#3b3542', '#17141c', '#0b0a0f'] };
  function asteroid(v, tone, res) {
    return sprite('rock:' + tone + v + ':' + res, res, res, (x, w) => {
      const R = rnd(v, 7, tone.length), r = w * 0.44, cx = w / 2, cy = w / 2, C = ROCK[tone];
      rockPath(x, cx, cy, r, R);
      const g = x.createRadialGradient(cx - r * 0.45, cy - r * 0.5, r * 0.1, cx, cy, r * 1.1);
      g.addColorStop(0, C[0]); g.addColorStop(0.65, C[1]); g.addColorStop(1, C[2]);
      x.fillStyle = g; x.fill();
      x.save(); x.clip();
      for (let k = 0; k < 5; k++) {
        const a = R() * TAU, d = R() * r * 0.6, cr = r * (0.1 + R() * 0.16);
        const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
        x.fillStyle = 'rgba(0,0,0,0.28)'; x.beginPath(); x.arc(px, py, cr, 0, TAU); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.10)'; x.beginPath(); x.arc(px - cr * 0.25, py - cr * 0.25, cr * 0.7, Math.PI, Math.PI * 1.5); x.lineTo(px, py); x.fill();
      }
      x.restore();
      if (tone !== 'near') { x.lineWidth = Math.max(1, w / 48); x.strokeStyle = 'rgba(0,0,0,0.35)'; rockPath(x, cx, cy, r, rnd(v, 7, tone.length)); x.stroke(); }
    });
  }
  // Desenfoque barato y portátil: el sprite se pinta chico, con margen transparente (si no, al ampliarlo se ve la
  // orilla cuadrada) y se amplía con suavizado. SOFT_PAD: parte del lado que ocupa la figura.
  const SOFT_PAD = 0.6;
  function soft(key, res, src) {
    return sprite('soft:' + key, res, res, (x, w) => {
      if (!src) return;
      const m = w * (1 - SOFT_PAD) / 2; x.imageSmoothingEnabled = true; x.drawImage(src, m, m, w - 2 * m, w - 2 * m);
    });
  }
  function glowDot(key, rgb, res) {
    return sprite('dot:' + key, res, res, (x, w) => {
      const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.45, `rgba(${rgb},0.45)`); g.addColorStop(1, `rgba(${rgb},0)`);
      x.fillStyle = g; x.fillRect(0, 0, w, w);
    });
  }
  // Planetas: bandas, sombra del lado de la noche, borde de atmósfera y, si tiene, anillo (mitad de atrás y de adelante).
  const PLANETS = {
    hielo: { res: 220, r: 0.3, bands: ['#8fb3c4', '#6d94a8', '#a9c6d2', '#5f8599'], glow: '130,190,225', ring: { tilt: -0.32, rx: 1.75, ry: 0.36, color: '200,230,245' } },
    rojo: { res: 120, r: 0.42, bands: ['#b8694a', '#9a4f36', '#c9845c', '#84402d'], glow: '230,140,100', ring: null, moon: true }
  };
  function planet(kind) {
    const P = PLANETS[kind];
    return sprite('planet:' + kind, P.res, P.res, (x, w) => {
      const cx = w / 2, cy = w / 2, r = w * P.r;
      const ring = (front) => {
        if (!P.ring) return;
        x.save(); x.translate(cx, cy); x.rotate(P.ring.tilt);
        x.beginPath();
        if (front) x.ellipse(0, 0, r * P.ring.rx, r * P.ring.ry, 0, 0, Math.PI); else x.ellipse(0, 0, r * P.ring.rx, r * P.ring.ry, 0, Math.PI, TAU);
        x.lineWidth = r * 0.16; x.strokeStyle = `rgba(${P.ring.color},0.55)`; x.stroke();
        x.lineWidth = r * 0.05; x.strokeStyle = `rgba(${P.ring.color},0.85)`; x.stroke();
        x.restore();
      };
      ring(false);
      const halo = x.createRadialGradient(cx, cy, r * 0.9, cx, cy, r * 1.35);
      halo.addColorStop(0, `rgba(${P.glow},0.35)`); halo.addColorStop(1, `rgba(${P.glow},0)`);
      x.fillStyle = halo; x.beginPath(); x.arc(cx, cy, r * 1.35, 0, TAU); x.fill();
      x.save(); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.clip();
      x.fillStyle = P.bands[0]; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      const R = rnd(kind.length, 3, 5);
      for (let y = -r; y < r; y += r * (0.09 + R() * 0.12)) {
        x.fillStyle = P.bands[1 + Math.floor(R() * 3)]; x.globalAlpha = 0.55 + R() * 0.4;
        x.beginPath(); x.moveTo(cx - r, cy + y);
        for (let k = 0; k <= 12; k++) x.lineTo(cx - r + k * r / 6, cy + y + Math.sin(k * 1.3 + y) * r * 0.03);
        x.lineTo(cx + r, cy + y + r * 0.08); x.lineTo(cx - r, cy + y + r * 0.08); x.fill();
      }
      x.globalAlpha = 1;
      const night = x.createRadialGradient(cx - r * 0.45, cy - r * 0.45, r * 0.2, cx - r * 0.1, cy - r * 0.1, r * 1.45);
      night.addColorStop(0, 'rgba(255,255,255,0.10)'); night.addColorStop(0.55, 'rgba(0,0,0,0)'); night.addColorStop(1, 'rgba(3,5,18,0.88)');
      x.fillStyle = night; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      x.restore();
      x.lineWidth = Math.max(1, r * 0.04); x.strokeStyle = `rgba(${P.glow},0.45)`;
      x.beginPath(); x.arc(cx, cy, r, Math.PI * 0.85, Math.PI * 1.6); x.stroke();
      ring(true);
      if (P.moon) {
        const mx = cx + r * 1.0, my = cy - r * 0.85, mr = r * 0.16;
        const mg = x.createRadialGradient(mx - mr * 0.4, my - mr * 0.4, 0, mx, my, mr);
        mg.addColorStop(0, '#e6e2dc'); mg.addColorStop(1, '#5d5a63');
        x.fillStyle = mg; x.beginPath(); x.arc(mx, my, mr, 0, TAU); x.fill();
      }
    });
  }
  function fish(light) {
    return sprite('fish' + (light ? 'L' : 'D'), 40, 20, (x) => {
      x.fillStyle = light ? '#8fd3ea' : '#06203f';
      x.beginPath(); x.ellipse(16, 10, 13, 5.5, 0, 0, TAU); x.fill();
      x.beginPath(); x.moveTo(27, 10); x.lineTo(38, 3); x.lineTo(35, 10); x.lineTo(38, 17); x.closePath(); x.fill();
    });
  }
  function leaf(kind) {
    return sprite('leaf:' + kind, 48, 48, (x, w) => {
      x.translate(w / 2, w / 2);
      if (kind === 'petalo') {
        for (let k = 0; k < 5; k++) {
          x.save(); x.rotate(k / 5 * TAU);
          const g = x.createLinearGradient(0, 0, 0, -18); g.addColorStop(0, '#6f4bb8'); g.addColorStop(1, '#b79cf0');
          x.fillStyle = g; x.beginPath(); x.ellipse(0, -9, 6, 10, 0, 0, TAU); x.fill(); x.restore();
        }
        x.fillStyle = '#f2e7ff'; x.beginPath(); x.arc(0, 0, 3, 0, TAU); x.fill();
      } else {
        const g = x.createLinearGradient(-18, 0, 18, 0); g.addColorStop(0, kind === 'seca' ? '#a5762d' : '#3f8a3a'); g.addColorStop(1, kind === 'seca' ? '#e0b35a' : '#8fd06a');
        x.fillStyle = g; x.beginPath(); x.moveTo(-20, 0); x.quadraticCurveTo(0, -14, 20, 0); x.quadraticCurveTo(0, 14, -20, 0); x.fill();
        x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(-18, 0); x.lineTo(18, 0); x.stroke();
      }
    });
  }

  // ---------- retícula con parallax ----------
  // Punto de capa L → mundo: L + C·(1 − f) + deriva, con C el centro de la cámara (el parallax gira alrededor de él).
  function layer(G, V, f, cell, seed, dx, dy, pad, fn) {
    const v = G.view, Cx = G.cam.x + v.w / 2, Cy = G.cam.y + v.h / 2;
    const ox = Cx * (1 - f) + dx, oy = Cy * (1 - f) + dy;
    const cw = cell[0], ch = cell[1];
    const i1 = Math.floor((V.x1 - ox - pad) / cw), i2 = Math.floor((V.x2 - ox + pad) / cw);
    const j1 = Math.floor((V.y1 - oy - pad) / ch), j2 = Math.floor((V.y2 - oy + pad) / ch);
    if ((i2 - i1 + 1) * (j2 - j1 + 1) > 400) return;   // vista rara (zoom muy lejos): no gastar
    for (let j = j1; j <= j2; j++) for (let i = i1; i <= i2; i++) fn(i, j, ox + i * cw, oy + j * ch, rnd(i, j, seed));
  }
  // Primer plano: transparente cerca del centro de la pantalla (donde juega Sofía), visible hacia los bordes.
  function edgeAlpha(G, x, y) {
    const v = G.view, sx = (x - G.cam.x) / v.w - 0.5, sy = (y - G.cam.y) / v.h - 0.5;
    return smooth(0.2, 0.5, Math.hypot(sx * 1.25, sy));
  }
  function drawRot(c, im, x, y, s, a, alpha) {
    if (!im || alpha <= 0.01) return;
    c.globalAlpha = alpha;
    if (!a) { c.drawImage(im, x - s / 2, y - s / 2, s, s); return; }
    c.save(); c.translate(x, y); c.rotate(a); c.drawImage(im, -s / 2, -s / 2, s, s); c.restore();
  }

  // ---------- arte pintado (V60.4.0, del Drive «Seme») ----------
  // Se pide al cargador del juego; mientras no está listo (o en las pruebas, sin él) queda lo dibujado con código.
  function art(src) {
    const R = NS.Render;
    if (!R || !R.image || !R.ready) return null;
    const im = R.image(src);
    return R.ready(im) ? im : null;
  }
  /* Cielo de la Luna (paquete V58.7, recortado y limpio): [x, y, w, h] en la hoja; meteoritos con su dirección de vuelo
     [dx, dy] medida de la estela a la roca. Los meteoritos 01 y 06 no entran: su estela no deja claro hacia dónde van. */
  const MOON_ART = {
    src: 'assets/parallax/espacial/depth_v6/cielo_luna.webp',
    planets: { hielo: [2, 2, 340, 179], rojo: [346, 2, 128, 122] },
    meteors: [[2, 185, 110, 60, -0.99, 0.14], [116, 185, 110, 83, -1, -0.03], [230, 185, 110, 62, -1, -0.1],
      [344, 185, 110, 67, -0.98, -0.18], [2, 272, 110, 56, -0.97, -0.23], [116, 272, 110, 86, 1, -0.1]]
  };

  // ---------- Luna ----------
  const MOON_SKY = [420, 620];   // y del mundo: el cielo pintado termina con las montañas (fila ~360 de la lámina 1)
  const skyMask = (y) => 1 - smooth(MOON_SKY[0], MOON_SKY[1], y);
  /* V89 · Superficie viva y legible. La entrada era lo peor del juego (lum central 45,2, 64 % casi negro):
     cielo pintado casi negro y mitad derecha postal muerta. La luz nueva vive SOLO en la zona de cielo/
     superficie: nebulosa cacheada en «lighten» (rellena lo oscuro, no lava lo pintado claro) con fundido
     de alfa entre y 430 y 750 del mundo, Tierra naciente a la derecha y resplandor de horizonte. La cueva
     (y > 750, ya legible) no recibe nada. MOON_SURFACE_Y: última plataforma trazada de superficie
     (arte y 748 × 2,1 ≈ 1571); las balizas de pista solo existen hasta ahí. */
  const MOON_SURFACE_Y = 1650, MOON_SKY_LIFT = [-260, 760];   // [y0, y1] del mundo que cubre la nebulosa
  function nebulaSprite() {
    return sprite('moonNebula', 1024, 640, (x, w, h) => {
      const R = rnd(89, 4, 7);
      // Base violeta/teal con luminancia ~95–125: en «lighten» levanta el cielo negro sin tocar la estación.
      const g = x.createLinearGradient(0, 0, w * 0.35, h);
      g.addColorStop(0, '#36365f'); g.addColorStop(0.42, '#2d4468'); g.addColorStop(0.72, '#392f5e'); g.addColorStop(1, '#243856');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      const blob = (cx, cy, r, rgb, a) => {
        const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r);
        rg.addColorStop(0, `rgba(${rgb},${a})`); rg.addColorStop(1, `rgba(${rgb},0)`);
        x.fillStyle = rg; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
      };
      for (let k = 0; k < 46; k++)   // nubes de nebulosa violeta, teal y rosa suave
        blob(R() * w, R() * h * 0.92, 60 + R() * 190, ['150,120,230', '80,200,210', '230,140,190', '110,150,240'][k % 4], 0.08 + R() * 0.12);
      // Vía láctea diagonal: banda clara con polvo de estrellas (identidad en la mitad muerta).
      x.save(); x.translate(w * 0.52, h * 0.4); x.rotate(-0.42);
      const mw = x.createLinearGradient(0, -h * 0.34, 0, h * 0.34);
      mw.addColorStop(0, 'rgba(210,220,255,0)'); mw.addColorStop(0.5, 'rgba(215,225,255,0.22)'); mw.addColorStop(1, 'rgba(210,220,255,0)');
      x.fillStyle = mw; x.fillRect(-w * 0.75, -h * 0.34, w * 1.5, h * 0.68);
      for (let k = 0; k < 420; k++) {
        const bx = (R() - 0.5) * w * 1.4, by = (R() + R() - 1) * h * 0.3;
        x.globalAlpha = 0.25 + R() * 0.65; x.fillStyle = k % 7 ? '#eef2ff' : '#ffe9c4';
        x.beginPath(); x.arc(bx, by, 0.7 + R() * 1.7, 0, TAU); x.fill();
      }
      x.restore(); x.globalAlpha = 1;
      for (let k = 0; k < 260; k++) {   // estrellas de campo, algunas con destello
        const sx = R() * w, sy = R() * h * 0.96, r = 0.7 + R() * 1.9;
        x.globalAlpha = 0.35 + R() * 0.6; x.fillStyle = k % 9 ? '#f2f5ff' : '#c9f2ff';
        x.beginPath(); x.arc(sx, sy, r, 0, TAU); x.fill();
        if (r > 2.35) { x.globalAlpha *= 0.45; x.fillRect(sx - r * 2.6, sy - 0.6, r * 5.2, 1.2); x.fillRect(sx - 0.6, sy - r * 2.6, 1.2, r * 5.2); }
      }
      x.globalAlpha = 1;
      // Fundido inferior: alfa plena hasta el 68 % (y mundo ≈430) y cero al final (y ≈760): la cueva no se lava.
      x.globalCompositeOperation = 'destination-in';
      const fade = x.createLinearGradient(0, 0, 0, h);
      fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.68, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = fade; x.fillRect(0, 0, w, h);
      x.globalCompositeOperation = 'source-over';
    });
  }
  function earthSprite() {
    return sprite('moonEarth', 256, 256, (x, w) => {
      const cx = w / 2, cy = w / 2, r = w * 0.36, R = rnd(89, 9, 3);
      const halo = x.createRadialGradient(cx, cy, r * 0.92, cx, cy, r * 1.38);
      halo.addColorStop(0, 'rgba(110,190,255,0.5)'); halo.addColorStop(1, 'rgba(110,190,255,0)');
      x.fillStyle = halo; x.beginPath(); x.arc(cx, cy, r * 1.38, 0, TAU); x.fill();
      x.save(); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.clip();
      const sea = x.createRadialGradient(cx - r * 0.45, cy - r * 0.5, r * 0.1, cx, cy, r * 1.15);
      sea.addColorStop(0, '#7ec8f2'); sea.addColorStop(0.55, '#2e7fc4'); sea.addColorStop(1, '#173f7d');
      x.fillStyle = sea; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      for (let k = 0; k < 9; k++) {   // continentes verdes/ocre
        x.fillStyle = k % 3 ? 'rgba(84,168,96,0.92)' : 'rgba(196,168,104,0.92)';
        const bx = cx + (R() - 0.5) * r * 1.5, by = cy + (R() - 0.5) * r * 1.5;
        for (let m = 0; m < 5; m++) { x.beginPath(); x.ellipse(bx + (R() - 0.5) * r * 0.5, by + (R() - 0.5) * r * 0.4, r * (0.1 + R() * 0.2), r * (0.07 + R() * 0.14), R() * TAU, 0, TAU); x.fill(); }
      }
      x.fillStyle = 'rgba(255,255,255,0.85)';
      x.beginPath(); x.ellipse(cx, cy - r * 0.88, r * 0.52, r * 0.2, 0, 0, TAU); x.fill();   // casquete
      for (let k = 0; k < 16; k++) {   // nubes en remolino
        x.globalAlpha = 0.28 + R() * 0.4;
        x.beginPath(); x.ellipse(cx + (R() - 0.5) * r * 1.7, cy + (R() - 0.5) * r * 1.7, r * (0.16 + R() * 0.3), r * (0.05 + R() * 0.08), (R() - 0.5) * 0.9, 0, TAU); x.fill();
      }
      x.globalAlpha = 1;
      const night = x.createRadialGradient(cx - r * 0.5, cy - r * 0.5, r * 0.25, cx + r * 0.15, cy + r * 0.15, r * 1.5);
      night.addColorStop(0, 'rgba(255,255,255,0.12)'); night.addColorStop(0.6, 'rgba(0,0,0,0)'); night.addColorStop(1, 'rgba(4,8,30,0.72)');
      x.fillStyle = night; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      x.restore();
      x.lineWidth = Math.max(1.4, r * 0.045); x.strokeStyle = 'rgba(160,220,255,0.75)';
      x.beginPath(); x.arc(cx, cy, r, Math.PI * 0.8, Math.PI * 1.65); x.stroke();   // limbo de atmósfera
    });
  }
  /* Balizas de pista + filo pisable en las plataformas trazadas de la superficie (solo y ≤ MOON_SURFACE_Y,
     detrás de personajes: etapa back). Pulso suave en onda que recorre la plataforma; con calma o
     «reducir movimiento» el pulso se congela (T llega en 0 o calm) y quedan encendidas fijas. */
  function moonSurface(c, G, V, T, q, calm, velo) {
    if (V.y1 > MOON_SURFACE_Y + 40) return;
    const plats = (G.world.platforms || []).filter((p) => p.region === 'main' && p.hidden && p.kind === 'floor'
      && p.y <= MOON_SURFACE_Y && p.y > V.y1 - 30 && p.y < V.y2 + 30 && p.x2 > V.x1 && p.x1 < V.x2);
    if (!plats.length) return;
    const dot = glowDot('moonBeacon', '140,240,255', 32), step = q < 0.78 ? 96 : 64;
    c.save();
    for (const p of plats) {
      const x1 = Math.max(p.x1, V.x1), x2 = Math.min(p.x2, V.x2);
      c.globalAlpha = velo ? 0.85 : 0.34; c.fillStyle = '#d9fbff'; c.fillRect(x1, p.y - 1.2, x2 - x1, 2.6);   // filo pisable
      if (!velo) continue;   // V116.2: sin postes, balizas ni parpadeos encima de la estación pintada
      c.globalAlpha = 0.4; c.fillStyle = '#5ec8d8'; c.fillRect(x1, p.y + 1.6, x2 - x1, 2);
      for (let bx = p.x1 + 26; bx < p.x2 - 10; bx += step) {
        if (bx < V.x1 - 20 || bx > V.x2 + 20) continue;
        const pulse = calm ? 0.75 : 0.55 + 0.4 * Math.sin(T * 2.2 - bx * 0.018);
        if (dot && q >= 0.7) { c.globalAlpha = 0.5 * pulse; const s = 26 + 10 * pulse; c.drawImage(dot, bx - s / 2, p.y - 6 - s / 2, s, s); }
        c.globalAlpha = Math.min(1, pulse + 0.25); c.fillStyle = '#bffbff';
        c.beginPath(); c.arc(bx, p.y - 6, 3.1, 0, TAU); c.fill();
        c.globalAlpha = 0.8; c.fillStyle = '#2a3a52'; c.fillRect(bx - 1.6, p.y - 5, 3.2, 5);   // poste corto
      }
      // Balizas de esquina (antena/estación): poste más alto con parpadeo rojo en los extremos de la repisa.
      for (const ex of [p.x1 + 8, p.x2 - 8]) {
        if (ex < V.x1 - 20 || ex > V.x2 + 20 || p.x2 - p.x1 < 180) continue;
        const blink = calm ? 0.8 : (Math.sin(T * 2.6 + ex * 0.05) > 0.25 ? 1 : 0.22);
        c.globalAlpha = 0.85; c.fillStyle = '#39465e'; c.fillRect(ex - 1.4, p.y - 30, 2.8, 30);
        if (dot && q >= 0.7) { c.globalAlpha = 0.45 * blink; c.drawImage(dot, ex - 17, p.y - 50, 34, 34); }
        c.globalAlpha = blink; c.fillStyle = '#ff5a4e';
        c.beginPath(); c.arc(ex, p.y - 33, 3.6, 0, TAU); c.fill();
      }
    }
    // Identidad en la plataforma de aterrizaje (la ancha de superficie): huellas de rover, bandera y cristales.
    const pad = plats.filter((p) => p.x2 - p.x1 > 800).sort((a, b) => (b.x2 - b.x1) - (a.x2 - a.x1))[0];
    if (velo && pad && q >= 0.62) {
      c.strokeStyle = 'rgba(210,220,240,0.5)'; c.lineWidth = 2.4; c.setLineDash([9, 8]);
      for (const dy of [14, 26]) { c.beginPath(); c.moveTo(pad.x1 + 90, pad.y + dy); c.quadraticCurveTo((pad.x1 + pad.x2) / 2, pad.y + dy + 16, pad.x2 - 120, pad.y + dy - 4); c.stroke(); }
      c.setLineDash([]);
      const fx = pad.x1 + (pad.x2 - pad.x1) * 0.34, wave = calm ? 0 : Math.sin(T * 3.1) * 3;
      c.globalAlpha = 0.95; c.fillStyle = '#c8d2e2'; c.fillRect(fx - 1.6, pad.y - 74, 3.2, 74);
      c.fillStyle = '#2e9e6b'; c.beginPath();
      c.moveTo(fx + 1.6, pad.y - 74); c.quadraticCurveTo(fx + 26, pad.y - 70 + wave, fx + 48, pad.y - 62 + wave);
      c.quadraticCurveTo(fx + 26, pad.y - 54 + wave, fx + 1.6, pad.y - 48); c.closePath(); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(fx + 17, pad.y - 61 + wave * 0.5, 6.5, 0, TAU); c.fill();
      for (let k = 0; k < 5; k++) {   // cristales con brillo en el suelo lunar
        const cxp = pad.x1 + 60 + hash(k, 89, 5) * (pad.x2 - pad.x1 - 120), chh = 16 + hash(k, 89, 6) * 26;
        const tw = calm ? 0.7 : 0.55 + 0.35 * Math.sin(T * 1.8 + k * 1.9);
        c.globalAlpha = 0.85; c.fillStyle = k % 2 ? '#8a6ae0' : '#5ec8d8';
        c.beginPath(); c.moveTo(cxp - 7, pad.y + 2); c.lineTo(cxp, pad.y - chh); c.lineTo(cxp + 7, pad.y + 2); c.closePath(); c.fill();
        if (dot && q >= 0.7) { c.globalAlpha = 0.4 * tw; c.drawImage(dot, cxp - 20, pad.y - chh - 14, 40, 40); }
      }
    }
    // Polvo lunar a la deriva sobre la superficie (pool por retícula, sin estado; q baja lo apaga).
    if (velo && q >= 0.7 && !calm) {
      const dust = glowDot('moonDust', '215,225,245', 32);
      if (dust) layer(G, V, 0.86, [300, 240], 89, T * 14, T * 2, 30, (i, j, x0, y0, R) => {
        if (R() > 0.6) return;
        const x = x0 + R() * 300, y = y0 + R() * 240;
        if (y > MOON_SURFACE_Y || y < 240) return;
        const s = 7 + R() * 13;
        c.globalAlpha = 0.16 + 0.14 * R(); c.drawImage(dust, x - s / 2, y - s / 2, s, s);
      });
    }
    c.restore(); c.globalAlpha = 1;
  }
  /* V116.2 · `velo` (Opciones → Adornos dibujados): la nebulosa, el resplandor de horizonte y la Tierra dibujados con
     código aclaraban todo el cielo pintado y le quitaban el negro y las estrellas. De fábrica se ve la lámina limpia. */
  function moonBack(c, G, V, T, q, calm, velo) {
    const top = Math.max(V.y1, G.world.bounds.y1 - 400);
    if (velo && top <= MOON_SKY_LIFT[1]) {
      c.save(); c.beginPath(); c.rect(V.x1, top, V.x2 - V.x1, MOON_SKY_LIFT[1] - top); c.clip();
      c.globalCompositeOperation = 'lighten';
      // V89: nebulosa + vía láctea con parallax lejano (f 0,08), mosaico espejo sin costura visible.
      const neb = nebulaSprite(), v0 = G.view, Cx0 = G.cam.x + v0.w / 2;
      if (neb) {
        const nw = Math.max(1500, v0.w * 1.25), nh = MOON_SKY_LIFT[1] - MOON_SKY_LIFT[0];
        const ox = Cx0 * (1 - 0.08) - nw / 2;
        const i1 = Math.floor((V.x1 - ox) / nw), i2 = Math.floor((V.x2 - ox) / nw);
        c.globalAlpha = 0.82;
        for (let i = i1; i <= i2; i++) {
          const dx = ox + i * nw;
          if (i % 2) { c.save(); c.translate(dx + nw, 0); c.scale(-1, 1); c.drawImage(neb, 0, MOON_SKY_LIFT[0], nw, nh); c.restore(); }
          else c.drawImage(neb, dx, MOON_SKY_LIFT[0], nw, nh);
        }
      }
      // Resplandor de horizonte lunar: halo teal/violeta pegado a la franja donde el cielo se pone.
      const hg = c.createLinearGradient(0, 300, 0, MOON_SKY_LIFT[1]);
      hg.addColorStop(0, 'rgba(90,200,215,0)'); hg.addColorStop(0.62, 'rgba(110,190,225,0.22)'); hg.addColorStop(1, 'rgba(150,130,235,0)');
      c.globalAlpha = 1; c.fillStyle = hg; c.fillRect(V.x1, 300, V.x2 - V.x1, MOON_SKY_LIFT[1] - 300);
      c.restore();
    }
    if (top > MOON_SKY[1]) { moonSurface(c, G, V, T, q, calm, velo); return; }
    c.save(); c.beginPath(); c.rect(V.x1, top, V.x2 - V.x1, MOON_SKY[1] - top); c.clip();
    // «Aclarar»: cada píxel se queda con el más claro. Sobre el cielo oscuro se ven; sobre las montañas, el satélite o
    // la estación (más claros) desaparecen: quedan detrás de lo pintado sin necesitar una máscara del horizonte.
    c.globalCompositeOperation = 'lighten';
    // Planetas muy lejanos: casi quietos en la pantalla mientras la Luna pintada pasa; al bajar se ocultan tras el horizonte.
    const v = G.view, Cx = G.cam.x + v.w / 2, Cy = G.cam.y + v.h / 2;
    // Pantalla = centro + (L − C·f): con f tan chico apenas se mueven. Su «y» del mundo crece al bajar la cámara y los
    // lleva a la franja donde se apagan (las montañas): se ponen tras el horizonte.
    // Además se apagan cuando la cámara baja (centro de 260 a 480 u): para entonces ya están en lo alto de la pantalla.
    const camFade = 1 - smooth(260, 480, Cy), sky = art(MOON_ART.src);
    for (const [kind, lx, ly, size, f] of [['hielo', 0.28, -0.3, 120, 0.035], ['rojo', -0.36, -0.12, 52, 0.06]]) {
      const x = Cx + lx * v.w - Cx * f, y = Cy + ly * v.h - (Cy - 300) * f;
      const a = camFade * skyMask(y + size * 0.4) * 0.9;
      if (a <= 0.01) continue;
      c.globalAlpha = a;
      if (sky) {
        // Pintados: el planeta con anillo (ancho como el dibujado, anillo incluido) y el rojo (solo el cuerpo).
        const b = MOON_ART.planets[kind], w = kind === 'hielo' ? size * 1.25 : size * 0.9, h = w * b[3] / b[2];
        c.drawImage(sky, b[0], b[1], b[2], b[3], x - w / 2, y - h / 2, w, h);
      } else { const im = planet(kind); if (im) c.drawImage(im, x - size / 2, y - size / 2, size, size); }
    }
    // V89: Tierra naciente a la derecha (llena la mitad muerta con identidad; se pone al bajar, como los planetas).
    if (velo) {
      const ex = Cx + 0.38 * v.w - Cx * 0.05, ey = Cy + 0.02 * v.h - (Cy - 300) * 0.05, es = 152;
      const ea = camFade * (1 - smooth(520, 800, ey)) * 0.95, earth = earthSprite();
      if (earth && ea > 0.01) { c.globalAlpha = ea; c.drawImage(earth, ex - es / 2, ey - es / 2, es, es); }
    }
    // Cinturón lejano: piedras chicas en una franja diagonal que deriva despacio.
    const drift = T * 7;
    layer(G, V, 0.16, [120, 90], 11, drift, 0, 20, (i, j, x0, y0, R) => {
      const n = q < 0.75 ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const x = x0 + R() * 120, y = y0 + R() * 90;
        const band = Math.abs(((y - x * 0.18) % 520 + 520) % 520 - 260) / 260;   // 0 en el centro del cinturón
        if (R() > 1.05 - band * 0.95 || band > 0.55) continue;
        const s = 3 + R() * 6, a = skyMask(y) * (0.45 + 0.4 * R());
        drawRot(c, asteroid(Math.floor(R() * 6), 'far', 32), x, y, s, R() * TAU, a);
      }
    });
    // Meteoritos pintados que cruzan despacio en la dirección de su estela; aparecen y se apagan (no saltan de un lado a otro).
    if (sky) layer(G, V, 0.42, [420, 320], 12, 0, 0, 160, (i, j, x0, y0, R) => {
      if (R() > 0.45) return;
      const m = MOON_ART.meteors[Math.floor(R() * MOON_ART.meteors.length)], P = 10 + R() * 8;
      const p = ((T / P + R()) % 1 + 1) % 1, run = 240 * (p - 0.5);
      const x = x0 + R() * 420 + m[4] * run, y = y0 + R() * 320 + m[5] * run, w = 34 + R() * 30, h = w * m[3] / m[2];
      const a = Math.pow(Math.sin(Math.PI * p), 0.7) * skyMask(y) * 0.95;
      if (a <= 0.01 || x - w / 2 > V.x2 || x + w / 2 < V.x1 || y - h / 2 > V.y2 || y + h / 2 < V.y1) return;
      c.globalAlpha = a; c.drawImage(sky, m[0], m[1], m[2], m[3], x - w / 2, y - h / 2, w, h);
    });
    // Asteroides medios que giran (lo dibujado con código, mientras la hoja pintada no está lista).
    else layer(G, V, 0.42, [300, 240], 12, T * 12, T * 2, 40, (i, j, x0, y0, R) => {
      if (R() > 0.5) return;
      const x = x0 + R() * 300, y = y0 + R() * 240 + Math.sin(T * 0.4 + i) * 6, s = 12 + R() * 22;
      drawRot(c, asteroid(Math.floor(R() * 6), 'mid', 64), x, y, s, T * (R() - 0.5) * 0.8 + R() * TAU, skyMask(y) * 0.92);
    });
    c.restore(); c.globalAlpha = 1;
    moonSurface(c, G, V, T, q, calm, velo);
  }
  function moonFront(c, G, V, T, q) {
    if (q < 0.7) return;
    layer(G, V, 1.5, [640, 480], 13, T * -16, T * 4, 160, (i, j, x0, y0, R) => {
      if (R() > 0.5) return;
      const x = x0 + R() * 640, y = y0 + R() * 480, s = (50 + R() * 70) / SOFT_PAD;
      const a = edgeAlpha(G, x, y) * 0.75;
      if (a < 0.02) return;
      const v = Math.floor(R() * 6), im = soft('rock' + v, 24, asteroid(v, 'near', 64));
      drawRot(c, im, x, y, s, T * (R() - 0.5) * 0.3 + R() * TAU, a);
    });
    c.globalAlpha = 1;
  }

  // ---------- Mar ----------
  function seaZones(G, V) {
    const out = [];
    for (const z of G.world.waters || []) if (z.sea && !z.painted && z.x2 > V.x1 && z.x1 < V.x2 && z.y2 > V.y1 && z.y < V.y2) out.push(z);
    return out;
  }
  function clipZones(c, zs, V) {
    c.beginPath();
    for (const z of zs) { const x1 = Math.max(z.x1, V.x1), y1 = Math.max(z.y, V.y1); c.rect(x1, y1, Math.min(z.x2, V.x2) - x1, Math.min(z.y2, V.y2) - y1); }
    c.clip();
  }
  /* V60.4.0 · Arte pintado del mar (paquete V58.7 del Drive): corrientes turquesa (columnas, con las puntas desvanecidas
     para encimarlas sin cortes) y ballenas y un leviatán amable que nadan lejos. Se ven poco arriba, donde el fondo
     pintado ya es rico, y más en lo hondo (el abismo es un azul liso). */
  const SEA_ART = {
    currents: 'assets/parallax/marino/depth_v5/corrientes.webp',
    fauna: 'assets/parallax/marino/depth_v5/fauna.webp',
    // [x, y, w, h] en la hoja, largo en el mundo y velocidad (u/s, todas miran y nadan a la derecha)
    swimmers: [[2, 2, 420, 206, 520, 16], [426, 2, 200, 107, 230, 24], [2, 212, 380, 218, 470, 20]]
  };
  function seaPainted(c, G, V, T, q, surf) {
    // Las corrientes llenan mucha pantalla (~1–1,7 ms por cuadro en Chromium de escritorio): solo con calidad alta;
    // si el equipo va lento, el juego baja la calidad y se omiten.
    const cur = q >= 0.9 ? art(SEA_ART.currents) : null, fau = art(SEA_ART.fauna);
    if (cur) {
      // Columnas de 640 × 1536 u; el alto de la celda (1260) hace que las puntas desvanecidas se encimen.
      layer(G, V, 0.18, [980, 1260], 31, 0, 0, 1536, (i, j, x0, y0, R) => {
        if (R() > 0.7) return;
        const x = x0 + R() * 340, y = y0 - 138, sway = Math.sin(T * 0.3 + i * 1.7) * 18;
        if (y > V.y2 || y + 1536 < V.y1 || x + sway > V.x2 || x + sway + 640 < V.x1) return;
        const a = 0.27 * smooth(surf + 1200, surf + 2600, y + 768);   // V116.3: a la mitad; eran cintas moradas que tapaban la pintura
        if (a <= 0.01) return;
        c.globalAlpha = a; c.drawImage(cur, x + sway, y, 640, 1536);
      });
    }
    if (fau) {
      layer(G, V, 0.3, [1200, 800], 32, 0, 0, 600, (i, j, x0, y0, R) => {
        if (R() > 0.55) return;
        const m = SEA_ART.swimmers[Math.floor(R() * 3)], P = 40 + R() * 30;
        const p = ((T / P + R()) % 1 + 1) % 1, w = m[4] * (0.8 + R() * 0.4), h = w * m[3] / m[2];
        const x = x0 + R() * 700 + m[5] * P * (p - 0.5), y = y0 + R() * 560 + Math.sin(T * 0.5 + i) * 10;
        const a = Math.pow(Math.sin(Math.PI * p), 0.6) * (0.18 + 0.3 * smooth(surf + 300, surf + 2400, y));
        if (y < surf + 220 || a <= 0.01) return;   // no asoman pegadas a la superficie
        if (x - w / 2 > V.x2 || x + w / 2 < V.x1 || y - h / 2 > V.y2 || y + h / 2 < V.y1) return;
        c.globalAlpha = a; c.drawImage(fau, m[0], m[1], m[2], m[3], x - w / 2, y - h / 2, w, h);
      });
    }
    c.globalAlpha = 1;
  }
  function seaBack(c, G, V, T, q) {
    const zs = seaZones(G, V);
    if (!zs.length) return;
    const surf = Math.min(...zs.map((z) => z.y));
    c.save(); clipZones(c, zs, V);
    seaPainted(c, G, V, T, q, surf);
    // Rayos de luz desde la superficie: se apagan con la profundidad (nada a 1600 u bajo el agua).
    const deep = clamp01((V.y1 - surf) / 1600);
    if (deep < 1) {
      const prev = c.globalCompositeOperation; c.globalCompositeOperation = 'lighter';
      const ox = (G.cam.x + G.view.w / 2) * 0.7, i1 = Math.floor((V.x1 - ox - 900) / 260), i2 = Math.floor((V.x2 - ox + 200) / 260);
      for (let i = i1; i <= i2; i++) {
        const R = rnd(i, 0, 21);
        if (R() > 0.62 || (q < 0.65 && (i & 1))) continue;   // V116.4: con el procesador, la mitad de los rayos
        const x0 = ox + i * 260, x = x0 + R() * 260, w = 40 + R() * 90, len = 900 + R() * 700, lean = 0.28 + R() * 0.12;
        const sway = Math.sin(T * (0.25 + R() * 0.2) + i) * 26, a = (0.06 + R() * 0.07) * (1 - deep);
        const g = c.createLinearGradient(0, surf, 0, surf + len);
        g.addColorStop(0, `rgba(190,240,255,${a})`); g.addColorStop(1, 'rgba(190,240,255,0)');
        c.fillStyle = g; c.globalAlpha = 1;
        c.beginPath(); c.moveTo(x + sway, surf); c.lineTo(x + w + sway, surf);
        c.lineTo(x + w + len * lean, surf + len); c.lineTo(x + len * lean - w * 0.6, surf + len); c.closePath(); c.fill();
      }
      c.globalCompositeOperation = prev;
    }
    // Bancos de peces lejanos (siluetas azul oscuro que nadan despacio).
    // Cerca de la superficie, siluetas oscuras contra el agua clara; en lo hondo, claras (el fondo es azul marino).
    const fsh = fish(false), fshL = fish(true);
    if (fsh) layer(G, V, 0.36, [1100, 760], 22, 0, 0, 120, (i, j, x0, y0, R) => {
      if (R() > 0.45) return;
      const dir = R() < 0.5 ? -1 : 1, sp = 18 + R() * 16, n = 6 + Math.floor(R() * 8);
      const span = 1100, run = ((T * sp * dir + R() * span) % span + span) % span;   // nada dentro de su celda
      const bx = x0 + run, by = y0 + 120 + R() * 500, fade = Math.sin(Math.PI * run / span);
      if (by < surf + 160) return;
      const deepF = by - surf > 1500, im = deepF ? fshL : fsh;
      c.save(); c.globalAlpha = (deepF ? 0.3 : 0.42) * fade;
      for (let k = 0; k < n; k++) {
        const fx = bx - dir * (k % 4) * 26 - dir * R() * 18, fy = by + (Math.floor(k / 4) - 1) * 16 + Math.sin(T * 2 + k) * 4 + R() * 10;
        const s = 0.55 + R() * 0.35;
        c.save(); c.translate(fx, fy); c.scale(-dir * s, s); c.drawImage(im, -20, -10, 40, 20); c.restore();
      }
      c.restore();
    });
    // Corrientes marinas: cintas que fluyen, en sentido alterno por franja. Lejanas (f 0.55) y medias (f 0.8).
    for (const [f, seed, gap, w, a, keep] of [[0.55, 23, 300, 1.6, 0.34, 0.9], [0.8, 24, 420, 2.4, 0.46, 0.7]]) current(c, G, V, T, f, seed, gap, w, a, surf, q, keep);
    c.restore(); c.globalAlpha = 1;
  }
  /* Corriente marina: una banda ancha y tenue (el agua que se mueve), tres hebras de rayas que viajan en el sentido del
     flujo y motas brillantes arrastradas por ella. Cada franja de la capa va en sentido contrario a la vecina. */
  function current(c, G, V, T, f, seed, gap, lw, alpha, surf, q, keep = 0.7) {
    const v = G.view, Cx = G.cam.x + v.w / 2, Cy = G.cam.y + v.h / 2;
    const ox = Cx * (1 - f), oy = Cy * (1 - f);
    const j1 = Math.floor((V.y1 - oy) / gap) - 1, j2 = Math.floor((V.y2 - oy) / gap) + 1;
    const step = q < 0.75 ? 48 : 28, dot = glowDot('flow', '215,250,255', 32);
    for (let j = j1; j <= j2; j++) {
      const R = rnd(j, 0, seed);
      if (R() > keep) continue;
      const by = oy + j * gap + R() * gap * 0.4, dir = (j & 1) ? 1 : -1, ph = R() * TAU, amp = 18 + R() * 26;
      const k1 = 1 / (240 + R() * 160), k2 = 1 / (90 + R() * 60), sp = (55 + 50 * f) * (0.8 + R() * 0.4);
      if (by < surf + 120 || by < V.y1 - 120 || by > V.y2 + 120) continue;
      const yAt = (x) => by + Math.sin((x - ox) * k1 + ph + T * 0.15) * amp + Math.sin((x - ox) * k2 + ph * 2) * amp * 0.3;
      const path = (dy) => {
        c.beginPath();
        for (let x = V.x1 - step; x <= V.x2 + step; x += step) { const y = yAt(x) + dy; if (x === V.x1 - step) c.moveTo(x, y); else c.lineTo(x, y); }
      };
      path(0);
      // Cuerpo de bordes suaves: tres trazos encimados, del más ancho y tenue al más angosto.
      c.strokeStyle = '#6fd0ee'; c.setLineDash([]); c.lineCap = 'round';
      for (const [wk, ak] of q < 0.65 ? [[17, 0.17]] : [[26, 0.07], [17, 0.08], [9, 0.1]]) { c.globalAlpha = alpha * ak; c.lineWidth = lw * wk; c.stroke(); }
      c.strokeStyle = '#d6f8ff'; c.lineWidth = lw;
      for (let s = -1; s <= 1; s++) {
        if (q < 0.65 && s) continue;   // V116.4: una hebra por cinta en vez de tres
        if (s) path(s * lw * 8);
        c.globalAlpha = alpha * (s ? 0.45 : 0.75); c.setLineDash([70 + R() * 70, 60 + R() * 90]);
        c.lineDashOffset = -dir * T * sp - R() * 400; c.stroke();
      }
      c.setLineDash([]);
      if (dot && q >= 0.7) {
        const span = 260;
        for (let x0 = Math.floor((V.x1 - ox) / span) * span + ox; x0 < V.x2 + span; x0 += span) {
          const r2 = rnd(Math.round((x0 - ox) / span), j, seed + 5);
          const x = x0 + (((dir * T * sp * 1.15 + r2() * span) % span) + span) % span, y = yAt(x) + (r2() - 0.5) * lw * 18, sz = 5 + r2() * 7;
          c.globalAlpha = alpha * (0.7 + 0.3 * Math.sin(T * 3 + x0)); c.drawImage(dot, x - sz / 2, y - sz / 2, sz, sz);
        }
      }
    }
    c.setLineDash([]); c.lineDashOffset = 0; c.lineCap = 'butt';
  }
  function seaFront(c, G, V, T, q) {
    if (q < 0.7) return;
    const zs = seaZones(G, V);
    if (!zs.length) return;
    c.save(); clipZones(c, zs, V);
    // Corrientes cercanas: pocas rayas largas y tenues, más rápidas que el mundo.
    current(c, G, V, T, 1.3, 31, 700, 3, 0.2, -Infinity, q);
    // Nieve marina grande y desenfocada.
    const dot = glowDot('sea', '200,240,255', 32);
    layer(G, V, 1.4, [260, 220], 32, T * 6, T * -9, 30, (i, j, x0, y0, R) => {
      if (R() > 0.55) return;
      const x = x0 + R() * 260 + Math.sin(T * 0.7 + i) * 10, y = y0 + R() * 220, s = 10 + R() * 18;
      drawRot(c, dot, x, y, s, 0, edgeAlpha(G, x, y) * 0.35);
    });
    c.restore(); c.globalAlpha = 1;
  }

  // ---------- Cielo (cascadas, escuela, Guadalajara): pájaros y bruma ----------
  function birds(c, G, V, T, f, color, zoneY2) {
    layer(G, V, f, [900, 520], 41, 0, 0, 60, (i, j, x0, y0, R) => {
      if (R() > 0.35) return;
      const dir = R() < 0.5 ? -1 : 1, sp = 30 + R() * 25, span = 900, run = ((T * sp * dir + R() * span) % span + span) % span;
      const n = 3 + Math.floor(R() * 4), fade = Math.sin(Math.PI * run / span);
      const bx = x0 + run, by = y0 + R() * 520;
      if (zoneY2 != null && by > zoneY2) return;
      c.globalAlpha = 0.55 * fade; c.strokeStyle = color; c.lineWidth = 2; c.beginPath();
      for (let k = 0; k < n; k++) {
        const x = bx - dir * k * 22, y = by + (k % 2) * 10 + k * 5, flap = Math.sin(T * 9 + k * 1.3 + i) * 4, s = 7;
        c.moveTo(x - s, y - flap); c.quadraticCurveTo(x - s * 0.4, y - 3, x, y); c.quadraticCurveTo(x + s * 0.4, y - 3, x + s, y - flap);
      }
      c.stroke();
    });
    c.globalAlpha = 1;
  }
  const PARAFALLS_CLOUDS = {
    back: 'assets/scenes/waterfalls/parafalls_v2/depth/clouds_back.webp',
    front: 'assets/scenes/waterfalls/parafalls_v2/depth/clouds_front.webp'
  };
  function parafallsCloudsBack(c, G, V, T) {
    const im = art(PARAFALLS_CLOUDS.back);
    if (!im) { mistBack(c, G, V, T); return; }
    // Bancos de nubes pintadas detrás de las plataformas con deriva horizontal suave.
    layer(G, V, 0.28, [840, 420], 53, T * 16, 0, 320, (i, j, x0, y0, R) => {
      if (R() > 0.72) return;
      const w = 520 + R() * 260, h = w * (im.naturalHeight / Math.max(1, im.naturalWidth));
      const x = x0 + R() * 480, y = y0 + R() * 260;
      c.globalAlpha = 0.42 + R() * 0.22;
      c.drawImage(im, x - w / 2, y - h / 2, w, h);
    });
    c.globalAlpha = 1;
  }
  /* V116.3 · Nubes que se asoman por las orillas. Las de antes cruzaban toda la pantalla y tapaban los pisos: en las
     Cascadas las plataformas están pintadas en la lámina, así que ni una nube «de atrás» puede quedar detrás de ellas.
     Ahora entran solo por los lados (el centro queda limpio) y son más chicas y tenues. */
  function parafallsOrillas(c, G, V, T) {
    const im = art(PARAFALLS_CLOUDS.front), v = G.view, fin = G.world.portal ? G.world.scenes[G.world.scenes.length - 1].endY : 0;
    const aire = fin ? 1 - smooth(fin - 460, fin - 160, V.y2) : 1;   // en el portal y su poza no flotan nubes: ensuciaban el agua
    if (im && aire > 0.02) layer(G, V, 1.24, [620, 400], 54, T * 14, 0, 240, (i, j, x0, y0, R) => {
      if (R() > 0.6) return;
      const w = 250 + R() * 170, h = w * (im.naturalHeight / Math.max(1, im.naturalWidth));
      const x = x0 + R() * 360, y = y0 + R() * 240, a = aire * smooth(0.4, 0.56, Math.abs((x - G.cam.x) / v.w - 0.5)) * (0.4 + R() * 0.2);
      if (a <= 0.02) return;
      c.globalAlpha = a; c.drawImage(im, x - w / 2, y - h / 2, w, h);
    });
    c.globalAlpha = 1;
    mistFront(c, G, V, T);
  }
  function parafallsCloudsFront(c, G, V, T) {
    const im = art(PARAFALLS_CLOUDS.front);
    if (!im) { mistFront(c, G, V, T); return; }
    // Nubes en primer plano con parallax que pasan suavemente por delante de las plataformas
    // y se aclaran justo alrededor de Sofía para nunca taparla.
    const P = G.P;
    layer(G, V, 1.24, [760, 460], 54, T * 26, 0, 340, (i, j, x0, y0, R) => {
      if (R() > 0.68) return;
      const w = 480 + R() * 260, h = w * (im.naturalHeight / Math.max(1, im.naturalWidth));
      const x = x0 + R() * 420, y = y0 + R() * 280;
      const distP = P ? Math.hypot(x - P.x, y - P.y) : 999;
      const clearPlayer = smooth(75, 220, distP);
      const a = (0.34 + 0.36 * clearPlayer) * (0.72 + R() * 0.24);
      if (a <= 0.03) return;
      c.globalAlpha = a;
      c.drawImage(im, x - w / 2, y - h / 2, w, h);
    });
    // Bruma ligera complementaria en los bordes.
    mistFront(c, G, V, T);
    c.globalAlpha = 1;
  }
  function mistBack(c, G, V, T) {
    const dot = glowDot('mist', '255,255,255', 64);
    layer(G, V, 0.35, [520, 300], 51, T * 14, 0, 220, (i, j, x0, y0, R) => {
      if (R() > 0.45) return;
      const x = x0 + R() * 520, y = y0 + R() * 300, w = 260 + R() * 260, h = 50 + R() * 50;
      if (!dot) return;
      c.globalAlpha = 0.09 + R() * 0.07; c.drawImage(dot, x - w / 2, y - h / 2, w, h);
    });
    c.globalAlpha = 1;
  }
  function mistFront(c, G, V, T) {
    const dot = glowDot('mist', '255,255,255', 64), drop = glowDot('drop', '220,245,255', 32);
    layer(G, V, 1.35, [700, 520], 52, T * 22, 0, 200, (i, j, x0, y0, R) => {
      if (R() > 0.5) return;
      const x = x0 + R() * 700, y = y0 + R() * 520, w = 280 + R() * 220, a = edgeAlpha(G, x, y);
      if (dot && a > 0.02) { c.globalAlpha = 0.2 * a; c.drawImage(dot, x - w / 2, y - w * 0.18, w, w * 0.36); }
      for (let k = 0; k < 3; k++) {
        const dx = x + (R() - 0.5) * 400, dy = y + (R() - 0.5) * 300 + ((T * 120 + R() * 600) % 600) - 300, s = 6 + R() * 9;
        drawRot(c, drop, dx, dy, s, 0, edgeAlpha(G, dx, dy) * 0.5);
      }
    });
    c.globalAlpha = 1;
  }
  function leavesFront(c, G, V, T, kind, alt, rio) {
    /* V72 · Barranca frontal como Parafalls: hojas y chorro de corriente pasan por delante y se
       aclaran junto a Sofía (nunca la tapan); el río se siente sin añadir daño nuevo. */
    const P = G.P;
    layer(G, V, 1.3, [620, 520], 61, T * 26, T * 34, 60, (i, j, x0, y0, R) => {
      if (R() > 0.55) return;
      const x = x0 + R() * 620 + Math.sin(T * 1.3 + i * 3) * 30, y = y0 + R() * 520, s = 22 + R() * 18;
      const distP = P ? Math.hypot(x - P.x, y - P.y) : 999;
      const clear = smooth(80, 230, distP);
      const im = leaf(alt && R() < 0.4 ? alt : kind);
      drawRot(c, im, x, y, s, T * (R() - 0.5) * 3 + R() * TAU, edgeAlpha(G, x, y) * 0.9 * (0.15 + 0.85 * clear));
      if (rio && R() < 0.5) {   // hilo de corriente (V116.2: solo donde hay río; en la escuela y la ciudad salían rayas de agua en el aire)
        c.globalAlpha = 0.35 * clear * edgeAlpha(G, x, y);
        c.strokeStyle = '#bff0e8'; c.lineWidth = 2; c.beginPath();
        c.moveTo(x - 30, y + 26); c.quadraticCurveTo(x, y + 18 + Math.sin(T * 4 + i) * 4, x + 34, y + 28); c.stroke();
        c.globalAlpha = 1;
      }
    });
    c.globalAlpha = 1;
  }

  // ---------- entrada ----------
  /** stage: 'back' (sobre el fondo pintado, detrás de plataformas y personajes) o 'front' (delante de todo el mundo).
      o.q: calidad de dibujo (0.55–1); o.off: capas apagadas. */
  function draw(c, G, V, T, stage, o) {
    if (!c || !G || !G.world || G.room || (o && o.off)) return;
    const sc = G.world.scenes && G.world.scenes[G.tramo];
    if (!sc) return;
    const q = (o && o.q) || 1, t = REDUCED && REDUCED.matches ? 0 : T;
    const th = sc.theme || '', B = G.world.bounds;
    const sid = sc.id || (sc.def && sc.def.id) || '';
    const sbg = sc.bg || (sc.def && sc.def.bg) || '';
    const limpio = !!(o && o.adornos === false);   // V116.3: sin adornos dibujados, nada borroso ni plano encima de lo pintado
    // V116.3: en las Cascadas la lámina sigue en espejo a los lados; recortar aquí al ancho del mundo dejaba un rectángulo de nubes.
    const l = th.startsWith('cascadas') ? V.x1 : Math.max(V.x1, B.x1), r = th.startsWith('cascadas') ? V.x2 : Math.min(V.x2, B.x2);
    c.save();
    c.beginPath(); c.rect(l, V.y1, r - l, V.y2 - V.y1); c.clip();
    try {
      if (th === 'espacial') { if (stage === 'back') moonBack(c, G, V, t, q, !!(o && o.calm) || t !== T, !limpio); else if (!limpio) moonFront(c, G, V, t, q); }   // V116.3: las rocas desenfocadas de adelante se leían como manchas negras
      else if (th === 'submarino') { if (stage === 'back') seaBack(c, G, V, t, q); else seaFront(c, G, V, t, q); }
      else if (th.startsWith('cascadas')) {
        if (stage === 'back') { if (!limpio) parafallsCloudsBack(c, G, V, t); birds(c, G, V, t, 0.3, 'rgba(30,45,60,1)', null); }
        else if (q >= 0.7) (limpio ? parafallsOrillas : parafallsCloudsFront)(c, G, V, t);
      } else if (sid === 'barranca_verde' || sbg === 'barranca') {
        if (stage === 'back') { mistBack(c, G, V, t); birds(c, G, V, t, 0.3, 'rgba(28,52,36,1)', null); }
        else if (q >= 0.7) leavesFront(c, G, V, t, 'hoja', 'seca', true);
      } else if (sid === 'metro' || sbg === 'metro') {
        if (stage === 'front' && q >= 0.7) {
          const dust = glowDot('metroDust', '170,228,236', 32);
          layer(G, V, 1.28, [340, 260], 71, t * 18, t * -6, 40, (i, j, x0, y0, R) => {
            if (R() > 0.45) return;
            const x = x0 + R() * 340, y = y0 + R() * 260, s = 8 + R() * 14;
            drawRot(c, dust, x, y, s, 0, edgeAlpha(G, x, y) * 0.28);
          });
        }
      } else if (th === 'escuela') {
        if (stage === 'back') birds(c, G, V, t, 0.32, 'rgba(25,30,40,1)', null);
        else if (q >= 0.7) leavesFront(c, G, V, t, 'hoja', 'seca');
      } else if (th === 'guadalajara' || th === 'azoteas' || th === 'centro_historico' || th === 'portales') {
        if (stage === 'back') birds(c, G, V, t, 0.32, 'rgba(40,30,55,1)', null);
        else if (q >= 0.7) leavesFront(c, G, V, t, 'petalo', null);
      }
    } finally { c.restore(); c.globalAlpha = 1; }
  }
  NS.DepthLayers = { draw, hash, edgeAlpha, _sprites: sprites, MOON_SKY, MOON_SURFACE_Y, MOON_SKY_LIFT };
})(typeof globalThis !== 'undefined' ? globalThis : window);
