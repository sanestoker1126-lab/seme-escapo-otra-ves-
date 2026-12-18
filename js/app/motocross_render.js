/* ¡Se me fue el camión! — dibujo de la MISIÓN ESPECIAL · PISTA DE CROSS (terracería y trucos).
   Vista lateral 2D sobre el mismo <canvas> del juego: cielo y panorama pintado de terracería en Jalisco,
   montañas de tierra continuas con estratos y huellas, rampas, zanjas, banderines, cristales en arco,
   Sofía en la moto azul con Luna y Morita, efectos de polvo/nitro/trucos y HUD de combo sobre el lienzo. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  const TAU = Math.PI * 2;

  const MOTO_CROSS = Object.freeze({
    src: 'assets/motocross/moto_cross_sheet.webp',
    cell: [256, 200],
    anchor: [128, 190],
    frames: [[0, 0], [256, 0], [512, 0], [768, 0]],
    ride: 0, wheelie: 1, air: 2, crash: 3
  });
  const RIVAL_CROSS = Object.freeze({
    duenoPerro: 'assets/motocross/rivals/dueno_perro_cross_atlas.webp',
    maestro: 'assets/motocross/rivals/maestro_cross_atlas.webp',
    senoraCuchara: 'assets/motocross/rivals/senora_cuchara_cross_atlas.webp'
  });
  const RIVAL_CROSS_FRAMES = Object.freeze({
    cell: [256, 200], anchor: [128, 195],
    frames: [[0, 0], [256, 0], [512, 0], [768, 0]],
    ride: 0, wheelie: 1, air: 2, crash: 3
  });
  const SOFIA_MOTO = Object.freeze({
    src: 'assets/calzada/moto/sofia_moto_azul.webp',
    cell: [205, 151],
    anchor: [120, 143],
    frames: [
      [0,0],[205,0],[410,0],[615,0],[820,0],[1025,0],[1230,0],
      [0,151],[205,151],[410,151],[615,151],[820,151],[1025,151],[1230,151],
      [0,302],[205,302],[410,302],[615,302],[820,302],[1025,302],[1230,302]
    ],
    ride: [1, 2, 3, 4], fast: [7, 5], boost: [8, 9], wheelie: [13, 14], air: 6, hurt: 19, crash: 20
  });
  const BACKDROP = 'assets/motocross/pista_cross.webp';
  const LUNA = 'assets/companions/luna.png';
  const MORITA = 'assets/companions/morita.png';
  const urls = () => [BACKDROP, MOTO_CROSS.src, SOFIA_MOTO.src, LUNA, MORITA, ...Object.values(RIVAL_CROSS)];

  const PALETTES = {
    afternoon: {
      sky: ['#2e5c94', '#729bc4', '#f4b572', '#ffd898'],
      sun: '#fff4c4', sunGlow: 'rgba(255,220,140,0.45)',
      farHill: '#54687d', midHill: '#7a5a44', nearHill: '#9e6238',
      dirtTop: '#eba45b', dirtMid: '#b55c2a', dirtDeep: '#5c2b14', dirtEdge: '#ffd294',
      tint: 'rgba(255,190,115,0.12)', floodlights: false
    },
    sunset: {
      sky: ['#241942', '#7a335c', '#db664b', '#ffb86c'],
      sun: '#ffd88a', sunGlow: 'rgba(255,140,85,0.48)',
      farHill: '#4c324f', midHill: '#6e3a38', nearHill: '#8a462b',
      dirtTop: '#e88b4e', dirtMid: '#9e4422', dirtDeep: '#4a1e10', dirtEdge: '#ffc288',
      tint: 'rgba(215,82,58,0.16)', floodlights: false
    },
    twilight: {
      sky: ['#0b1029', '#1b2452', '#39326b', '#754673'],
      sun: '#ffe8b6', sunGlow: 'rgba(180,155,255,0.3)',
      farHill: '#1d2244', midHill: '#2d2846', nearHill: '#4b3332',
      dirtTop: '#d48752', dirtMid: '#854022', dirtDeep: '#36190f', dirtEdge: '#f8be86',
      tint: 'rgba(26,34,78,0.34)', floodlights: true
    }
  };

  let canvas = null, ctx = null, shakeMul = 1, fxQual = 1;
  const imgCache = new Map();
  const GRAD_CACHE = { ctx: null, skyKey: '', sky: null, sunKey: '', sun: null, floodKey: '', flood: null, gap: null, dirtKey: '', dirt: null };
  function syncGradCtx() {
    if (GRAD_CACHE.ctx !== ctx) {
      GRAD_CACHE.ctx = ctx;
      GRAD_CACHE.skyKey = ''; GRAD_CACHE.sky = null;
      GRAD_CACHE.sunKey = ''; GRAD_CACHE.sun = null;
      GRAD_CACHE.floodKey = ''; GRAD_CACHE.flood = null;
      GRAD_CACHE.gap = null;
      GRAD_CACHE.dirtKey = ''; GRAD_CACHE.dirt = null;
    }
  }

  function getImg(src) {
    if (NS.Render && NS.Render.image) return NS.Render.image(src);
    if (imgCache.has(src)) return imgCache.get(src);
    if (typeof Image === 'undefined') return null;
    const im = new Image(); im.src = src; imgCache.set(src, im); return im;
  }
  const imgOk = (im) => !!(im && im.complete && im.naturalWidth > 0);

  function init(c) { canvas = c; ctx = c ? c.getContext('2d') : null; }
  function setOptions(o = {}) {
    if (o.shake != null) shakeMul = o.shake;
    if (o.fx != null) fxQual = o.fx;
  }

  function rr(x, y, w, h, r, fill, stroke, lw = 1.5) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  }

  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function drawSkyAndBackdrop(S, W, H, pal, T, baseGroundScreenY, k) {
    syncGradCtx();
    // Degradado base del cielo en caché.
    const skyKey = pal.sky[0] + '|' + H;
    if (GRAD_CACHE.skyKey !== skyKey || !GRAD_CACHE.sky) {
      GRAD_CACHE.skyKey = skyKey;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, pal.sky[0]); g.addColorStop(0.38, pal.sky[1]);
      g.addColorStop(0.72, pal.sky[2]); g.addColorStop(1, pal.sky[3]);
      GRAD_CACHE.sky = g;
    }
    ctx.fillStyle = GRAD_CACHE.sky; ctx.fillRect(0, 0, W, H);

    // Panorama pintado de terracería con mosaico espejo alternado (sin costuras verticales ni hueco superior).
    const bg = getImg(BACKDROP);
    const hasBg = imgOk(bg);
    if (hasBg) {
      const drawH = H * 1.08;
      const drawW = drawH * (bg.naturalWidth / bg.naturalHeight);
      const rawScroll = S.cam.x * 0.14;
      const startTile = Math.floor(rawScroll / drawW);
      const startX = -((rawScroll % drawW + drawW) % drawW);
      const yShift = Math.max(-H * 0.06, Math.min(H * 0.02, -S.cam.y * 0.04));
      ctx.save();
      ctx.globalAlpha = pal.floodlights ? 0.62 : 0.88;
      for (let i = 0, x = startX; x < W + drawW; i++, x += drawW) {
        const mirror = (((startTile + i) % 2) + 2) % 2 === 1;
        if (mirror) {
          ctx.save();
          ctx.translate(x + drawW, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(bg, -0.5, yShift, drawW + 1.5, drawH);
          ctx.restore();
        } else {
          ctx.drawImage(bg, x - 0.5, yShift, drawW + 1.5, drawH);
        }
      }
      ctx.fillStyle = pal.tint; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    } else {
      // Respaldo procedural: sol / luna y siluetas de la Sierra.
      const sx = W * 0.72, sy = H * 0.24;
      const sunKey = pal.sun + '|' + W + '|' + H;
      if (GRAD_CACHE.sunKey !== sunKey || !GRAD_CACHE.sun) {
        GRAD_CACHE.sunKey = sunKey;
        const rg = ctx.createRadialGradient(sx, sy, 8, sx, sy, Math.min(W, H) * 0.34);
        rg.addColorStop(0, pal.sun); rg.addColorStop(0.35, pal.sunGlow); rg.addColorStop(1, 'rgba(255,220,140,0)');
        GRAD_CACHE.sun = rg;
      }
      ctx.fillStyle = GRAD_CACHE.sun; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = pal.sun; ctx.beginPath(); ctx.arc(sx, sy, Math.min(W, H) * 0.06, 0, TAU); ctx.fill();
    }

    // Estrellas en Pista 3 (Volcán del Freestyle).
    if (pal.floodlights) {
      ctx.fillStyle = 'rgba(255,250,230,0.75)';
      for (let i = 0; i < 34; i++) {
        const sx = (hash(i * 3.1) * W), sy = hash(i * 7.3) * H * 0.34;
        const tw = 0.5 + 0.5 * Math.sin(T * 2.5 + i);
        ctx.globalAlpha = 0.35 + 0.55 * tw;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    // Relieve de paralaje anclado al nivel del terreno (nunca flota desconectado en saltos altos).
    const drawRidge = (par, baseY, amp, freq, col, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, H + 40);
      const off = S.cam.x * par;
      for (let x = 0; x <= W + 24; x += 24) {
        const wx = x + off;
        const y = baseY - Math.abs(Math.sin(wx * freq) * amp) - Math.sin(wx * freq * 2.3 + 1.4) * amp * 0.35;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H + 40); ctx.closePath(); ctx.fill();
      ctx.restore();
    };
    if (!hasBg) {
      drawRidge(0.18, Math.min(H * 0.86, baseGroundScreenY - 38 * k), H * 0.13, 0.0024, pal.farHill, 0.92);
      drawRidge(0.34, Math.min(H * 0.92, baseGroundScreenY - 12 * k), H * 0.08, 0.0041, pal.midHill, 0.95);
    } else {
      // Lomas bajas de terracería en segundo plano fundidas suavemente detrás de la pista.
      drawRidge(0.32, Math.min(H * 0.96, baseGroundScreenY + 12 * k), 52 * k, 0.0036, pal.midHill, 0.42);
    }
  }

  function drawTrackDecor(S, TR, pal, sx, sy, k, viewX1, viewX2, T) {
    // Postes de madera, banderines de motocross, agaves y reflectores a lo largo del terreno.
    const step = 280;
    const first = Math.max(0, Math.floor(viewX1 / step) * step);
    for (let wx = first; wx <= viewX2 + step; wx += step) {
      if (wx > TR.length + 300 || TR.gapAt(wx)) continue;
      const gy = TR.groundY(wx);
      const x = sx(wx), y = sy(gy);
      const r = hash(wx * 0.013);
      // Banderín de carrera cada dos postes.
      if (Math.round(wx / step) % 2 === 0) {
        const ph = 42 * k;
        ctx.strokeStyle = '#5c3b22'; ctx.lineWidth = Math.max(1.5, 3 * k);
        ctx.beginPath(); ctx.moveTo(x, y + 3 * k); ctx.lineTo(x, y - ph); ctx.stroke();
        const wave = Math.sin(T * 6 + wx * 0.02) * 4 * k;
        ctx.fillStyle = r < 0.33 ? '#ffcf48' : r < 0.66 ? '#ff7c3a' : '#f4f8ff';
        ctx.beginPath();
        ctx.moveTo(x, y - ph); ctx.lineTo(x + 22 * k, y - ph + 6 * k + wave); ctx.lineTo(x, y - ph + 14 * k);
        ctx.closePath(); ctx.fill();
      } else if (r > 0.35) {
        // Agave azul de Jalisco junto a la pista.
        ctx.fillStyle = pal.floodlights ? '#32636b' : '#3d7d82';
        for (let b = -2; b <= 2; b++) {
          ctx.beginPath();
          ctx.moveTo(x, y + 2 * k);
          ctx.lineTo(x + b * 9 * k, y - (20 - Math.abs(b) * 3) * k);
          ctx.lineTo(x + b * 4 * k + 3 * k, y + 2 * k);
          ctx.closePath(); ctx.fill();
        }
      }
      if (pal.floodlights && Math.round(wx / step) % 4 === 0) {
        // Torre de reflector de estadio nocturno (gradiente unitario en caché).
        const th = 165 * k;
        ctx.strokeStyle = '#475270'; ctx.lineWidth = Math.max(2, 4 * k);
        ctx.beginPath(); ctx.moveTo(x, y + 4 * k); ctx.lineTo(x, y - th); ctx.stroke();
        rr(x - 16 * k, y - th - 10 * k, 32 * k, 12 * k, 3 * k, '#29324a', '#a8c2e8', 1);
        const fKey = k.toFixed(2);
        if (GRAD_CACHE.floodKey !== fKey || !GRAD_CACHE.flood) {
          GRAD_CACHE.floodKey = fKey;
          const lg = ctx.createRadialGradient(0, 0, 2, 0, 65 * k, 125 * k);
          lg.addColorStop(0, 'rgba(255,244,195,0.42)'); lg.addColorStop(1, 'rgba(255,244,195,0)');
          GRAD_CACHE.flood = lg;
        }
        ctx.save();
        ctx.translate(x, y - th);
        ctx.fillStyle = GRAD_CACHE.flood;
        ctx.beginPath(); ctx.moveTo(-14 * k, 0); ctx.lineTo(-110 * k, th + 20 * k); ctx.lineTo(110 * k, th + 20 * k); ctx.lineTo(14 * k, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    // Carteles de aviso antes de cada montaña grande, rampa o zanja.
    for (const f of TR.features) {
      if (f.kind !== 'ramp' && f.kind !== 'mega') continue;
      const signX = f.x - f.w * 0.42;
      if (signX < viewX1 - 80 || signX > viewX2 + 80 || TR.gapAt(signX)) continue;
      const x = sx(signX), y = sy(TR.groundY(signX));
      ctx.strokeStyle = '#4f331c'; ctx.lineWidth = Math.max(2, 3.2 * k);
      ctx.beginPath(); ctx.moveTo(x, y + 2 * k); ctx.lineTo(x, y - 48 * k); ctx.stroke();
      rr(x - 28 * k, y - 70 * k, 56 * k, 24 * k, 4 * k, f.kind === 'mega' ? '#d94826' : '#f2a829', '#fff2c2', 1.6);
      ctx.fillStyle = '#fff9e6'; ctx.font = '900 ' + Math.max(8, Math.round(10 * k)) + 'px system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(f.kind === 'mega' ? '▲ MEGA' : '▲ RAMPA', x, y - 55 * k);
    }

    // Puntos de control (checkpoints).
    for (const cp of TR.checkpoints) {
      if (cp.x < viewX1 - 80 || cp.x > viewX2 + 80) continue;
      const x = sx(cp.x), y = sy(TR.groundY(cp.x));
      const h = 88 * k;
      ctx.strokeStyle = cp.done ? '#7ff5a2' : '#f2ede4'; ctx.lineWidth = Math.max(2, 4 * k);
      ctx.beginPath(); ctx.moveTo(x, y + 2 * k); ctx.lineTo(x, y - h); ctx.stroke();
      rr(x, y - h, 52 * k, 22 * k, 4 * k, cp.done ? '#1e7844' : '#2a3748', cp.done ? '#9effbc' : '#ffd573', 1.5);
      ctx.fillStyle = '#fff'; ctx.font = '800 ' + Math.max(8, Math.round(9.5 * k)) + 'px system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cp.done ? '✓ CP ' + cp.index : 'CP ' + cp.index, x + 26 * k, y - h + 14 * k);
    }

    // Arco de META al final de la pista.
    if (TR.length >= viewX1 - 120 && TR.length <= viewX2 + 120) {
      const x = sx(TR.length), y = sy(TR.groundY(TR.length));
      const ah = 155 * k;
      ctx.fillStyle = '#332419';
      ctx.fillRect(x - 10 * k, y - ah, 10 * k, ah + 8 * k);
      ctx.fillRect(x + 26 * k, y - ah, 10 * k, ah + 8 * k);
      rr(x - 24 * k, y - ah - 28 * k, 74 * k, 32 * k, 6 * k, '#161b26', '#ffd966', 2.2);
      // Cuadros ajedrezados arriba del cartel.
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#181c24';
        ctx.fillRect(x - 20 * k + i * 8.2 * k, y - ah - 25 * k, 8.2 * k, 7 * k);
      }
      ctx.fillStyle = '#ffe580'; ctx.font = '900 ' + Math.max(10, Math.round(13 * k)) + 'px system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★ META ★', x + 13 * k, y - ah - 5 * k);
    }
  }

  function drawTerrain(S, TR, pal, W, H, sx, sy, k, viewX1, viewX2, T) {
    const step = 12;
    const xStart = Math.floor(viewX1 / step) * step - step;
    const xEnd = viewX2 + step * 2;

    // 1. Zanjas / barrancos (fondo rocoso oscuro antes de la tierra).
    if (!GRAD_CACHE.gap) {
      const dg = ctx.createLinearGradient(0, 0, 0, 180);
      dg.addColorStop(0, '#2a1812'); dg.addColorStop(1, '#090606');
      GRAD_CACHE.gap = dg;
    }
    for (const g of TR.gaps) {
      if (g.x2 < xStart || g.x1 > xEnd) continue;
      const gx1 = sx(g.x1), gx2 = sx(g.x2), topY = sy(Math.max(TR.groundY(g.x1 - 24), TR.groundY(g.x2 + 24)));
      const gh = Math.max(20, H - topY + 20);
      ctx.save();
      ctx.translate(0, topY);
      ctx.scale(1, gh / 180);
      ctx.fillStyle = GRAD_CACHE.gap; ctx.fillRect(gx1 - 6 * k, 0, gx2 - gx1 + 12 * k, 180);
      ctx.restore();
      // Postes de precaución en ambos bordes de la zanja.
      for (const edgeX of [g.x1 - 12, g.x2 + 12]) {
        const px = sx(edgeX), py = sy(TR.groundY(edgeX));
        rr(px - 4 * k, py - 26 * k, 8 * k, 28 * k, 2 * k, '#ff5c40', '#fff4d4', 1);
      }
    }

    // 2. Cuerpo esculpido de las montañas de tierra (polígono continuo con estratos).
    ctx.beginPath();
    let started = false;
    const pts = [];
    for (let wx = xStart; wx <= xEnd; wx += step) {
      const gy = TR.groundY(wx);
      const x = sx(wx), y = sy(gy);
      pts.push([wx, x, y, gy]);
      if (!started) { ctx.moveTo(x, H + 40); ctx.lineTo(x, y); started = true; }
      else ctx.lineTo(x, y);
    }
    if (pts.length) {
      ctx.lineTo(pts[pts.length - 1][1], H + 40);
      ctx.closePath();
      const dKey = pal.dirtTop + '|' + H;
      if (GRAD_CACHE.dirtKey !== dKey || !GRAD_CACHE.dirt) {
        GRAD_CACHE.dirtKey = dKey;
        const fill = ctx.createLinearGradient(0, H * 0.25, 0, H);
        fill.addColorStop(0, pal.dirtTop);
        fill.addColorStop(0.26, pal.dirtMid);
        fill.addColorStop(1, pal.dirtDeep);
        GRAD_CACHE.dirt = fill;
      }
      ctx.fillStyle = GRAD_CACHE.dirt; ctx.fill();

      // Estratos de tierra compactada y piedritas dentro de las montañas.
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(42,18,8,0.22)';
      ctx.lineWidth = Math.max(2, 5 * k);
      for (let band = 1; band <= 4; band++) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const [wx, x, y] = pts[i];
          const by = y + band * 38 * k + Math.sin(wx * 0.015 + band) * 8 * k;
          if (i === 0) ctx.moveTo(x, by); else ctx.lineTo(x, by);
        }
        ctx.stroke();
      }
      // Piedras y texturas deterministas dentro del talud.
      const rStep = 64;
      for (let wx = Math.floor(xStart / rStep) * rStep; wx <= xEnd; wx += rStep) {
        if (TR.gapAt(wx)) continue;
        const r1 = hash(wx * 0.07), r2 = hash(wx * 0.13);
        const rx = sx(wx + (r1 - 0.5) * 32), ry = sy(TR.groundY(wx)) + (20 + r2 * 95) * k;
        ctx.fillStyle = r1 > 0.5 ? 'rgba(255,210,160,0.16)' : 'rgba(30,12,4,0.26)';
        ctx.beginPath(); ctx.ellipse(rx, ry, (5 + r1 * 8) * k, (3 + r2 * 4) * k, r1, 0, TAU); ctx.fill();
      }
      ctx.restore();

      // Capa superior soleada de terracería (marca con total nitidez dónde pisa la llanta).
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = pal.dirtEdge; ctx.lineWidth = Math.max(3, 7 * k);
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const [wx, x, y] = pts[i];
        if (TR.gapAt(wx)) continue;
        const prevGap = i > 0 && TR.gapAt(pts[i - 1][0]);
        if (i === 0 || prevGap) ctx.moveTo(x, y + 1.5 * k); else ctx.lineTo(x, y + 1.5 * k);
      }
      ctx.stroke();

      // Huella oscura de rodadura sobre la cresta de tierra.
      ctx.strokeStyle = 'rgba(72,34,14,0.55)'; ctx.lineWidth = Math.max(1.5, 2.5 * k);
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const [wx, x, y] = pts[i];
        if (TR.gapAt(wx)) continue;
        const prevGap = i > 0 && TR.gapAt(pts[i - 1][0]);
        if (i === 0 || prevGap) ctx.moveTo(x, y + 6 * k); else ctx.lineTo(x, y + 6 * k);
      }
      ctx.stroke();
    }

    // 3. Charcos de lodo en terracería.
    for (const m of TR.mud) {
      if (m.x2 < viewX1 || m.x1 > viewX2) continue;
      ctx.strokeStyle = '#472a16'; ctx.lineWidth = Math.max(5, 11 * k); ctx.lineCap = 'round';
      ctx.beginPath();
      for (let wx = m.x1; wx <= m.x2; wx += 14) {
        const x = sx(wx), y = sy(TR.groundY(wx)) + 2 * k;
        if (wx === m.x1) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(145,105,70,0.45)'; ctx.lineWidth = Math.max(2, 3 * k);
      ctx.stroke();
    }

    // 4. Bandas turbo (boost pads) con flechas animadas sobre la tierra.
    for (const bx of TR.boostPads) {
      if (bx < viewX1 - 80 || bx > viewX2 + 80) continue;
      const x = sx(bx), y = sy(TR.groundY(bx)), ang = TR.slopeAngle(bx);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(ang);
      rr(-32 * k, -4 * k, 64 * k, 9 * k, 3 * k, '#291a10', '#ffd052', 1.4);
      const ph = (T * 5) % 1;
      for (let i = -1; i <= 1; i++) {
        const cx = (i * 18 + ph * 10 - 5) * k;
        ctx.fillStyle = i === 1 ? '#fff7b8' : '#ffae38';
        ctx.beginPath(); ctx.moveTo(cx - 5 * k, -3 * k); ctx.lineTo(cx + 4 * k, 0.5 * k); ctx.lineTo(cx - 5 * k, 4 * k); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawPickups(S, TR, sx, sy, k, viewX1, viewX2, T) {
    for (const pk of TR.pickups) {
      if (pk.got || pk.x < viewX1 - 40 || pk.x > viewX2 + 40) continue;
      const x = sx(pk.x), y = sy(pk.y + Math.sin(T * 4.5 + pk.id) * 6);
      if (pk.kind === 'gem') {
        const r = 11 * k;
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = 'rgba(120,245,255,0.28)';
        ctx.beginPath(); ctx.arc(0, 0, r * 1.5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#7bf5ff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.2, 1.8 * k);
        ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.78, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.78, 0); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.restore();
      } else if (pk.kind === 'nitro') {
        const r = 13 * k;
        ctx.save(); ctx.translate(x, y);
        ctx.fillStyle = 'rgba(255,175,65,0.32)'; ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, TAU); ctx.fill();
        rr(-9 * k, -13 * k, 18 * k, 26 * k, 5 * k, '#ff7a29', '#fff0b3', 1.8);
        ctx.fillStyle = '#fff9d6'; ctx.font = '900 ' + Math.max(9, Math.round(12 * k)) + 'px system-ui,sans-serif';
        ctx.textAlign = 'center'; ctx.fillText('✦', 0, 4 * k);
        ctx.restore();
      }
    }
  }

  function drawGatesAndObstacles(S, TR, sx, sy, k, viewX1, viewX2, T) {
    // Aros de acrobacia aéreos
    for (const g of (TR.gates || [])) {
      if (g.x < viewX1 - 80 || g.x > viewX2 + 80) continue;
      const x = sx(g.x), y = sy(g.y);
      const rx = 14 * k, ry = g.r * k;
      ctx.save();
      ctx.translate(x, y);
      if (g.hit) ctx.globalAlpha = 0.28;
      ctx.strokeStyle = g.hit ? '#7dffb3' : (Math.floor(T * 8) % 2 ? '#ffe066' : '#58f2b0');
      ctx.lineWidth = Math.max(3, 5.5 * k);
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, 2 * k);
      ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.72, ry * 0.85, 0, 0, TAU); ctx.stroke();
      if (!g.hit) {
        ctx.fillStyle = '#fff5b8'; ctx.font = '900 ' + Math.max(8, Math.round(9.5 * k)) + 'px system-ui,sans-serif';
        ctx.textAlign = 'center'; ctx.fillText('★ ARO', 0, -ry - 6 * k);
      }
      ctx.restore();
    }
    // Pacas de paja y barriles rompibles
    for (const ob of (TR.obstacles || [])) {
      if (ob.hit || ob.x < viewX1 - 60 || ob.x > viewX2 + 60) continue;
      const x = sx(ob.x), y = sy(ob.y);
      ctx.save();
      ctx.translate(x, y);
      if (ob.kind === 'hay') {
        rr(-18 * k, -26 * k, 36 * k, 26 * k, 4 * k, '#e8b948', '#8f5f1e', 1.6);
        ctx.strokeStyle = '#9c6822'; ctx.lineWidth = 1.6 * k;
        ctx.beginPath(); ctx.moveTo(-16 * k, -17 * k); ctx.lineTo(16 * k, -17 * k);
        ctx.moveTo(-16 * k, -9 * k); ctx.lineTo(16 * k, -9 * k); ctx.stroke();
      } else {
        rr(-13 * k, -30 * k, 26 * k, 30 * k, 3 * k, '#b5462b', '#4d1b0f', 1.6);
        ctx.fillStyle = '#ffd24d'; ctx.fillRect(-12 * k, -18 * k, 24 * k, 5 * k);
      }
      ctx.restore();
    }
  }

  function drawRivals(S, TR, sx, sy, k, viewX1, viewX2, T) {
    for (const r of (S.rivals || [])) {
      if (r.x < viewX1 - 120 || r.x > viewX2 + 120) continue;
      const bx = sx(r.x), by = sy(r.y);
      const groundAt = TR.gapAt(r.x) ? -200 : TR.groundY(r.x);
      const alt = Math.max(0, r.y - groundAt);
      if (!TR.gapAt(r.x) && alt < 300) {
        const shScale = Math.max(0.3, 1 - alt / 350);
        ctx.fillStyle = 'rgba(18,10,5,' + (0.35 * shScale).toFixed(2) + ')';
        ctx.beginPath(); ctx.ellipse(bx, sy(groundAt) + 2 * k, 40 * k * shScale, 6 * k * shScale, 0, 0, TAU); ctx.fill();
      }
      const rivalSprite = RIVAL_CROSS[r.sprite];
      const rivalIm = rivalSprite ? getImg(rivalSprite) : null;
      const hasRivalSprite = imgOk(rivalIm);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(r.angle || 0);
      if (hasRivalSprite) {
        let fi = RIVAL_CROSS_FRAMES.ride;
        if (r.crashT > 0) fi = RIVAL_CROSS_FRAMES.crash;
        else if (r.air) fi = r.vy > 25 ? RIVAL_CROSS_FRAMES.wheelie : RIVAL_CROSS_FRAMES.air;
        else if ((r.angle || 0) < -0.28) fi = RIVAL_CROSS_FRAMES.wheelie;
        const [fx, fy] = RIVAL_CROSS_FRAMES.frames[fi];
        const [cw, ch] = RIVAL_CROSS_FRAMES.cell, [ax, ay] = RIVAL_CROSS_FRAMES.anchor;
        const sc = 0.42 * k;
        ctx.drawImage(rivalIm, fx, fy, cw, ch, -ax * sc, -ay * sc, cw * sc, ch * sc);
      } else {
        // Respaldo vectorial mientras cargan los atlas o si un recurso falta.
        for (const wx of [-24 * k, 24 * k]) {
          ctx.fillStyle = '#181c22'; ctx.beginPath(); ctx.arc(wx, -12 * k, 12.5 * k, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#9aa8ba'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.arc(wx, -12 * k, 6.5 * k, 0, TAU); ctx.stroke();
        }
        rr(-26 * k, -31 * k, 50 * k, 12 * k, 5 * k, r.bike, '#fff4d4', 1.3);
        ctx.fillStyle = '#202632'; ctx.fillRect(-6 * k, -23 * k, 18 * k, 8 * k);
        ctx.fillStyle = r.jersey;
        ctx.beginPath(); ctx.ellipse(-4 * k, -42 * k, 11 * k, 13 * k, 0.25, 0, TAU); ctx.fill();
        ctx.fillStyle = r.helmet;
        ctx.beginPath(); ctx.arc(4 * k, -55 * k, 8.5 * k, 0, TAU); ctx.fill();
        ctx.fillStyle = '#101520'; ctx.fillRect(6 * k, -58 * k, 6 * k, 4.5 * k);
      }
      ctx.restore();
      // Etiqueta de dorsal rival
      const badgeTop = by - (hasRivalSprite ? 102 : 78) * k;
      rr(bx - 18 * k, badgeTop, 36 * k, 15 * k, 3 * k, 'rgba(12,18,30,0.84)', r.bike, 1);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 ' + Math.max(8, Math.round(9 * k)) + 'px system-ui,sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('#' + r.num, bx, badgeTop + 11 * k);
    }
    ctx.textAlign = 'left';
  }

  function drawBike(S, TR, sx, sy, k, T) {
    const P = S.P;
    const bx = sx(P.x), by = sy(P.y);
    const groundAt = TR.gapAt(P.x) ? -200 : TR.groundY(P.x);
    const alt = Math.max(0, P.y - groundAt);

    // Sombra suave sobre la tierra (indica qué tan alto vuela Sofía).
    if (!TR.gapAt(P.x) && alt < 380) {
      const shScale = Math.max(0.28, 1 - alt / 420);
      ctx.save();
      ctx.translate(sx(P.x), sy(groundAt) + 2 * k);
      ctx.rotate(TR.slopeAngle(P.x));
      ctx.fillStyle = 'rgba(18,10,5,' + (0.42 * shScale).toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(0, 0, 52 * k * shScale, 8 * k * shScale, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // Arco de ayuda de inclinación cuando gira mucho en el aire (muestra la zona verde de aterrizaje limpio).
    if (!P.grounded && alt > 48 && Math.abs(P.angle) > 0.45 && P.crashT <= 0) {
      const landAng = TR.gapAt(P.x) ? 0 : TR.slopeAngle(P.x);
      ctx.save();
      ctx.translate(bx, by - 28 * k);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 3 * k;
      ctx.beginPath(); ctx.arc(0, 0, 54 * k, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(130,255,165,0.68)'; ctx.lineWidth = 4 * k;
      ctx.beginPath(); ctx.arc(0, 0, 54 * k, landAng - 0.55 - Math.PI / 2, landAng + 0.55 - Math.PI / 2); ctx.stroke();
      const tipX = Math.sin(P.angle) * 54 * k, tipY = -Math.cos(P.angle) * 54 * k;
      ctx.fillStyle = '#ffe566'; ctx.beginPath(); ctx.arc(tipX, tipY, 4.5 * k, 0, TAU); ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(P.angle);
    // V63.2 · Horquilla: la compresión (P.suspX, u) aplasta la moto desde el punto de contacto (las llantas no se
    // hunden en la tierra) y el rebote la estira. Se aplica en el marco de la moto para que siga la pendiente.
    const sX = typeof P.suspX === 'number' ? Math.max(-7, Math.min(20, P.suspX)) : P.susp * 10;
    if (sX) ctx.scale(1 + sX * 0.003, 1 - sX * 0.0075);

    // Transformación acrobática para LÁTIGO (tailwhip) o efecto visual de trucos en el aire.
    const trickFrac = P.trickT > 0 && P.trickDur > 0 ? Math.sin((P.trickT / P.trickDur) * Math.PI) : 0;
    if (P.trick === 'whip') {
      ctx.scale(1 - 0.34 * trickFrac, 1 + 0.08 * trickFrac);
    }

    // Aura de trucos acrobáticos y calor dorado por encadenar 2+ trucos o Súper Combo Triple en el aire.
    if (!P.grounded && ((P.airTricks && P.airTricks.length >= 2) || (P.airMult || 1) >= 3)) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const superCombo = (P.airMult || 1) >= 3 || (P.airTricks && P.airTricks.length >= 3);
      const pulse = 0.55 + 0.35 * Math.sin(T * 14);
      ctx.strokeStyle = superCombo ? 'rgba(255,196,60,' + pulse.toFixed(2) + ')' : 'rgba(255,232,120,' + (pulse * 0.65).toFixed(2) + ')';
      ctx.lineWidth = (superCombo ? 4.2 : 2.5) * k;
      ctx.beginPath(); ctx.ellipse(0, -28 * k, 52 * k, 32 * k, 0, 0, TAU); ctx.stroke();
      if (superCombo) {
        ctx.strokeStyle = 'rgba(110,242,255,' + (pulse * 0.72).toFixed(2) + ')';
        ctx.lineWidth = 2.2 * k;
        ctx.beginPath(); ctx.ellipse(0, -28 * k, 62 * k, 38 * k, 0, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }
    if (P.trick && trickFrac > 0.05) {
      ctx.save();
      const col = P.trick === 'superman' ? 'rgba(90,235,255,' : P.trick === 'nohander' ? 'rgba(255,222,110,' : P.trick === 'whip' ? 'rgba(255,148,70,' : 'rgba(175,255,115,';
      ctx.strokeStyle = col + (0.7 * trickFrac).toFixed(2) + ')';
      ctx.lineWidth = 3.5 * k;
      ctx.beginPath(); ctx.arc(0, -34 * k, (44 + 14 * trickFrac) * k, 0, TAU); ctx.stroke();
      if (P.trick === 'superman') {
        for (let i = 0; i < 4; i++) {
          ctx.strokeStyle = 'rgba(120,245,255,' + (0.55 * trickFrac).toFixed(2) + ')';
          ctx.beginPath(); ctx.moveTo(-25 * k, (-45 + i * 11) * k); ctx.lineTo((-72 - i * 8) * k, (-43 + i * 11) * k); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Llama de nitro detrás del escape.
    if (P.boostT > 0 && P.crashT <= 0) {
      const fl = (32 + Math.sin(T * 55) * 10) * k;
      const fg = ctx.createLinearGradient(-46 * k, -16 * k, -46 * k - fl, -16 * k);
      fg.addColorStop(0, '#fff7bd'); fg.addColorStop(0.45, '#ff882e'); fg.addColorStop(1, 'rgba(255,70,20,0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.moveTo(-42 * k, -23 * k); ctx.lineTo(-42 * k - fl, -16 * k); ctx.lineTo(-42 * k, -9 * k); ctx.closePath(); ctx.fill();
    }

    // Sprite principal de Sofía en la moto de cross (con respaldo a la moto azul si aún carga).
    const crossIm = getImg(MOTO_CROSS.src);
    const im = getImg(SOFIA_MOTO.src);
    if (imgOk(crossIm)) {
      let fi = MOTO_CROSS.ride;
      if (P.crashT > 0) fi = MOTO_CROSS.crash;
      else if (P.wheelieT > 0.04) fi = MOTO_CROSS.wheelie;
      else if (!P.grounded) fi = P.angle < -0.35 ? MOTO_CROSS.wheelie : MOTO_CROSS.air;
      else if (P.boostT > 0 && Math.floor(T * 10) % 2 === 1) fi = MOTO_CROSS.air;
      const [fx, fy] = MOTO_CROSS.frames[fi];
      const [cw, ch] = MOTO_CROSS.cell, [ax, ay] = MOTO_CROSS.anchor;
      const sc = 0.56 * k;
      const vib = P.grounded && P.vx > 80 ? Math.sin(T * 36) * 1.1 * k : 0;
      ctx.drawImage(crossIm, fx, fy, cw, ch, -ax * sc, -ay * sc + vib, cw * sc, ch * sc);

      // Luna y Morita animadas en la parte trasera de la moto de cross.
      const hop = P.trick === 'nohander' ? -18 * trickFrac * k : Math.abs(Math.sin(T * 9)) * 2.5 * k;
      const luna = getImg(LUNA), morita = getImg(MORITA);
      if (imgOk(luna)) ctx.drawImage(luna, -60 * k, -58 * k - hop, 24 * k, 24 * k);
      if (imgOk(morita)) ctx.drawImage(morita, -44 * k, -55 * k - hop * 0.85, 22 * k, 22 * k);
    } else if (imgOk(im)) {
      let fi = SOFIA_MOTO.ride[Math.floor(T * 10) % SOFIA_MOTO.ride.length];
      if (P.crashT > 0) fi = SOFIA_MOTO.crash;
      else if (P.boostT > 0) fi = SOFIA_MOTO.boost[Math.floor(T * 16) % SOFIA_MOTO.boost.length];
      else if (P.wheelieT > 0.05) fi = SOFIA_MOTO.wheelie[Math.floor(T * 8) % SOFIA_MOTO.wheelie.length];
      else if (!P.grounded) fi = P.angle < -0.25 ? SOFIA_MOTO.wheelie[0] : SOFIA_MOTO.air;
      else if (P.vx > 420) fi = SOFIA_MOTO.fast[Math.floor(T * 12) % SOFIA_MOTO.fast.length];

      const [fx, fy] = SOFIA_MOTO.frames[fi];
      const [cw, ch] = SOFIA_MOTO.cell, [ax, ay] = SOFIA_MOTO.anchor;
      const sc = 0.64 * k;
      ctx.drawImage(im, fx, fy, cw, ch, -ax * sc, -ay * sc, cw * sc, ch * sc);

      const hop = P.trick === 'nohander' ? -18 * trickFrac * k : Math.abs(Math.sin(T * 9)) * 2.5 * k;
      const luna = getImg(LUNA), morita = getImg(MORITA);
      if (imgOk(luna)) ctx.drawImage(luna, -56 * k, -52 * k - hop, 24 * k, 24 * k);
      if (imgOk(morita)) ctx.drawImage(morita, -40 * k, -49 * k - hop * 0.85, 22 * k, 22 * k);
    } else {
      // Respaldo vectorial limpio si la imagen aún carga.
      ctx.fillStyle = '#1d2733';
      ctx.beginPath(); ctx.arc(-28 * k, -14 * k, 15 * k, 0, TAU); ctx.arc(28 * k, -14 * k, 15 * k, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffd56b'; ctx.lineWidth = 2.5 * k;
      ctx.beginPath(); ctx.arc(-28 * k, -14 * k, 8 * k, 0, TAU); ctx.arc(28 * k, -14 * k, 8 * k, 0, TAU); ctx.stroke();
      rr(-32 * k, -38 * k, 64 * k, 16 * k, 6 * k, '#2259b8', '#9bd2ff', 1.5);
      ctx.fillStyle = '#e8385b'; ctx.beginPath(); ctx.arc(-6 * k, -52 * k, 12 * k, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffdcb8'; ctx.beginPath(); ctx.arc(-2 * k, -66 * k, 8 * k, 0, TAU); ctx.fill();
    }

    // Estrellitas sobre la cabeza si hubo caída.
    if (P.crashT > 0) {
      for (let i = 0; i < 3; i++) {
        const a = T * 7 + i * (TAU / 3);
        ctx.fillStyle = '#ffe566';
        ctx.beginPath(); ctx.arc(Math.cos(a) * 18 * k, -66 * k + Math.sin(a) * 6 * k, 3.5 * k, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawFx(S, sx, sy, k) {
    for (const f of S.fx) {
      const a = Math.max(0, Math.min(1, f.life / f.maxLife));
      ctx.globalAlpha = f.kind === 'cloud' ? a * 0.48 : f.kind === 'dust' ? a * 0.78 : a;
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(sx(f.x), sy(f.y), f.r * k, 0, TAU); ctx.fill();
      if (f.kind === 'cloud') {
        // Segunda mancha suave para dar volumen a la nube sin imágenes externas.
        ctx.globalAlpha = a * 0.22;
        ctx.beginPath(); ctx.arc(sx(f.x + 7), sy(f.y - 3), f.r * 1.45 * k, 0, TAU); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(S, W, H, T) {
    const P = S.P, TR = S.track, st = S.stats;
    const compact = W < 620 || H < 440;
    const pad = compact ? 10 : 16;
    const fDisplay = "'Outfit', 'Avenir Next', system-ui, sans-serif";
    const fMono = "'JetBrains Mono', 'Cascadia Mono', ui-monospace, monospace";
    // El toast es DOM y el HUD de Cross es Canvas: convertir sus límites al espacio lógico
    // del render permite evitar colisiones en teléfonos y WebView sin depender de píxeles físicos.
    const toast = typeof document !== 'undefined' ? document.getElementById('toast') : null;
    let toastBox = null;
    if (toast && parseFloat(getComputedStyle(toast).opacity || '0') > 0.05 && canvas && canvas.getBoundingClientRect) {
      const tr = toast.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
      if (tr.width && tr.height && cr.width && cr.height) toastBox = {
        left: (tr.left - cr.left) * W / cr.width, right: (tr.right - cr.left) * W / cr.width,
        top: (tr.top - cr.top) * H / cr.height, bottom: (tr.bottom - cr.top) * H / cr.height
      };
    }

    // Panel superior izquierdo: pista, barra de recorrido, tiempo y cascos/vidas.
    const lw = compact ? Math.min(210, W * 0.48) : 262;
    const lh = compact ? 64 : 74;
    rr(pad, pad, lw, lh, 9, 'rgba(10,17,32,0.88)', 'rgba(255,194,102,0.52)', 1.2);
    ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(pad + 10, pad + 0.5, lw - 20, 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffcb6b'; ctx.font = '900 ' + (compact ? 9 : 10) + 'px ' + fDisplay;
    ctx.fillText('PISTA ' + (TR.index + 1) + '/' + S.TRACKS.length + ' · CROSS', pad + 11, pad + 15);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 ' + (compact ? 11 : 13) + 'px ' + fDisplay;
    ctx.fillText(TR.title, pad + 11, pad + (compact ? 29 : 32));
    // Barra de progreso hasta la META.
    const bx = pad + 11, by = pad + (compact ? 36 : 40), bw = lw - 22;
    rr(bx, by, bw, 6, 3, 'rgba(255,255,255,0.14)');
    const prog = Math.max(0, Math.min(1, P.x / TR.length));
    rr(bx, by, Math.max(6, bw * prog), 6, 3, '#ffbe4f');
    // Cascos/vidas y cronómetro.
    let hearts = '';
    for (let i = 0; i < P.maxLives; i++) hearts += (i < P.lives ? '♥' : '♡') + (i < P.maxLives - 1 ? ' ' : '');
    const mm = Math.floor(st.t / 60), ss = String(Math.floor(st.t % 60)).padStart(2, '0');
    ctx.fillStyle = '#ff8c9e'; ctx.font = '800 ' + (compact ? 11 : 13) + 'px ' + fDisplay;
    ctx.fillText(hearts, pad + 11, pad + lh - 9);
    const place = st.place || 1;
    ctx.textAlign = 'right';
    ctx.fillStyle = place === 1 ? '#ffe066' : '#9fe8ff';
    ctx.font = '900 ' + (compact ? 10 : 11) + 'px ' + fDisplay;
    ctx.fillText(place + '.º/4 · ' + mm + ':' + ss, pad + lw - 11, pad + lh - 9);

    // Panel superior derecho (a la izquierda del botón #pause): puntos, cristales, nitro y velocidad.
    const pauseReserve = 58;
    const rw = compact ? Math.min(170, W * 0.42) : 216;
    const rh = compact ? 64 : 74;
    const rx = W - pad - pauseReserve - rw;
    let hudBottom = pad + lh;
    if (rx > pad + lw + 6) {
      rr(rx, pad, rw, rh, 9, 'rgba(10,17,32,0.88)', 'rgba(125,235,255,0.48)', 1.2);
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(rx + 10, pad + 0.5, rw - 20, 1);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffe58a'; ctx.font = '900 ' + (compact ? 12 : 14) + 'px ' + fMono;
      ctx.fillText(String(st.score) + ' PTS', rx + 11, pad + (compact ? 19 : 22));
      ctx.textAlign = 'right';
      ctx.fillStyle = '#8ef5ff'; ctx.font = '900 ' + (compact ? 11 : 13) + 'px ' + fMono;
      ctx.fillText('◆ ' + st.gems, rx + rw - 11, pad + (compact ? 19 : 22));
      // Barra de NITRO.
      const nbx = rx + 11, nby = pad + (compact ? 28 : 32), nbw = rw - 22;
      rr(nbx, nby, nbw, 9, 3, 'rgba(255,255,255,0.14)');
      const nf = Math.max(0, Math.min(1, P.nitro / S.TUNE.nitroMax));
      rr(nbx, nby, Math.max(0, nbw * nf), 9, 3, P.boostT > 0 ? '#fff08a' : nf >= 0.3 ? '#45d4ff' : '#6c7c8f');
      if (nf > 0.08) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(nbx + 1, nby + 1, Math.max(2, nbw * nf - 2), 1.5); }
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffd59a'; ctx.font = '800 9px ' + fDisplay;
      ctx.fillText(P.boostT > 0 ? '✦ NITRO ACTIVO' : '✦ NITRO', rx + 11, pad + rh - 9);
      ctx.textAlign = 'right'; ctx.fillStyle = '#cfe4f7'; ctx.font = '800 ' + (compact ? 10 : 11) + 'px ' + fMono;
      ctx.fillText(Math.round(Math.abs(P.vx) * 0.16) + ' km/h', rx + rw - 11, pad + rh - 9);
    } else {
      // V62.1 · En vertical no caben dos paneles: el segundo pasa a una tira bajo el primero.
      const ry = pad + lh + 6, rh2 = 44;
      rr(pad, ry, lw, rh2, 8, 'rgba(10,17,32,0.88)', 'rgba(125,235,255,0.48)', 1.2);
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(pad + 10, ry + 0.5, lw - 20, 1);
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffe58a'; ctx.font = '900 12px ' + fMono;
      ctx.fillText(String(st.score) + ' PTS', pad + 10, ry + 17);
      ctx.textAlign = 'right'; ctx.fillStyle = '#8ef5ff'; ctx.font = '900 11px ' + fMono;
      ctx.fillText('◆ ' + st.gems, pad + lw - 10, ry + 17);
      const nbx = pad + 10, nby = ry + 23, nbw = lw - 20;
      rr(nbx, nby, nbw, 8, 3, 'rgba(255,255,255,0.14)');
      const nf2 = Math.max(0, Math.min(1, P.nitro / S.TUNE.nitroMax));
      rr(nbx, nby, Math.max(0, nbw * nf2), 8, 3, P.boostT > 0 ? '#fff08a' : nf2 >= 0.3 ? '#45d4ff' : '#6c7c8f');
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffd59a'; ctx.font = '800 8px ' + fDisplay;
      ctx.fillText(P.boostT > 0 ? '✦ NITRO ACTIVO' : '✦ NITRO', pad + 10, ry + rh2 - 4);
      ctx.textAlign = 'right'; ctx.fillStyle = '#cfe4f7'; ctx.font = '800 9px ' + fMono;
      ctx.fillText(Math.round(Math.abs(P.vx) * 0.16) + ' km/h', pad + lw - 10, ry + rh2 - 4);
      hudBottom = ry + rh2;
    }

    // Desafío de pista: cada recorrido tiene una meta opcional con recompensa propia.
    if (TR.mission) {
      const m = TR.mission;
      const progress = Math.min(m.target, S.stats.missionProgress | 0);
      const mw = Math.min(W - 28, compact ? 270 : 360);
      let my = hudBottom + (compact ? 8 : 12);
      const missionLeft = W / 2 - mw / 2, missionRight = W / 2 + mw / 2;
      if (toastBox && toastBox.left < missionRight && toastBox.right > missionLeft && toastBox.top < my + 28 && toastBox.bottom > my) {
        my = toastBox.bottom + 8;
      }
      rr(missionLeft, my, mw, 28, 9, 'rgba(17,28,42,0.88)', S.stats.missionComplete ? '#a9ff8e' : '#ffcb6b', 1.4);
      const mLeft = S.stats.missionComplete ? '✓ DESAFÍO COMPLETADO' : 'DESAFÍO · ' + m.label;
      const mRight = progress + '/' + m.target + ' · +' + m.bonus + ' PTS';
      // V64.3: con la fuente del teléfono (cambia según la marca) el renglón puede no caber; se achica en vez de encimarse.
      let mfs = compact ? 8 : 9;
      ctx.font = '900 ' + mfs + 'px system-ui,sans-serif';
      while (mfs > 6 && ctx.measureText(mLeft).width + ctx.measureText(mRight).width + 10 > mw - 18) {
        mfs -= 0.5; ctx.font = '900 ' + mfs + 'px system-ui,sans-serif';
      }
      ctx.textAlign = 'left'; ctx.fillStyle = S.stats.missionComplete ? '#a9ff8e' : '#ffe2a0';
      ctx.fillText(mLeft, missionLeft + 9, my + 11);
      ctx.textAlign = 'right'; ctx.fillStyle = '#e9f5ff';
      ctx.fillText(mRight, missionRight - 9, my + 11);
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(missionLeft + 9, my + 18, mw - 18, 4);
      ctx.fillStyle = S.stats.missionComplete ? '#a9ff8e' : '#ffb24c';
      ctx.fillRect(missionLeft + 9, my + 18, (mw - 18) * (progress / m.target), 4);
      hudBottom = my + 28;   // V64.3: el letrero de combo en el aire va debajo (antes lo tapaba)
    }

    // Banner de combo activo mientras Sofía está en el aire con trucos acumulados.
    let calloutSafeFloor = hudBottom + 18;
    if (!P.grounded && P.airPts > 0) {
      const cy = hudBottom + (compact ? 18 : 26);
      const label = P.airTricks.slice(-3).map((id) => ({ backflip: 'BACKFLIP', frontflip: 'FRONTFLIP', superman: 'SUPERMAN', nohander: 'SIN MANOS', whip: 'LÁTIGO', star: 'ESTRELLA' }[id] || id.toUpperCase())).join(' + ');
      const total = Math.round(P.airPts * P.airMult);
      const cw = Math.min(W - 32, Math.max(200, label.length * 9 + 110));
      rr(W / 2 - cw / 2, cy - 16, cw, 34, 10, 'rgba(22,16,38,0.88)', '#ffd84d', 2);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe985'; ctx.font = '900 ' + (compact ? 11 : 13) + 'px system-ui,sans-serif';
      ctx.fillText(label + '  ·  ' + total + ' ×' + P.airMult, W / 2, cy + 5);
      calloutSafeFloor = Math.max(calloutSafeFloor, cy + 34);
    }

    // Avisos flotantes (trucos, aterrizajes perfectos, checkpoints).
    const calloutCount = S.callouts.length;
    const stackTop = H * 0.32 - Math.max(0, calloutCount - 1) * 26 - 34;
    const moveCallouts = calloutCount > 0 && stackTop < calloutSafeFloor;
    const stackGap = calloutCount > 1
      ? Math.max(14, Math.min(26, (H * 0.72 - calloutSafeFloor) / (calloutCount - 1))) : 26;
    const stackBase = moveCallouts ? Math.min(H * 0.72, calloutSafeFloor + (calloutCount - 1) * stackGap + 14) : 0;
    for (let i = 0; i < calloutCount; i++) {
      const c = S.callouts[i];
      const frac = c.t / c.dur;
      const alpha = frac < 0.15 ? frac / 0.15 : frac > 0.7 ? (1 - frac) / 0.3 : 1;
      const cy = moveCallouts ? stackBase - i * stackGap - frac * 12 : H * 0.32 - i * 26 - frac * 34;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.textAlign = 'center';
      ctx.font = '900 ' + (c.big ? (compact ? 16 : 22) : (compact ? 12 : 15)) + 'px system-ui,sans-serif';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(12,16,28,0.85)';
      ctx.strokeText(c.text, W / 2, cy);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, W / 2, cy);
      ctx.restore();
    }

    // Ayuda breve de controles al inicio de la pista (se apaga sola).
    if (st.t < 6.5 && S.state === 'playing' && W > H * 1.05) {   // V62.1: en vertical la ayuda quedaría bajo los botones
      const a = st.t > 5 ? (6.5 - st.t) / 1.5 : 0.92;
      ctx.save(); ctx.globalAlpha = Math.max(0, a);
      const tw = Math.min(W - 24, 560);
      rr(W / 2 - tw / 2, H - (compact ? 38 : 44), tw, 26, 8, 'rgba(12,18,30,0.78)', 'rgba(255,212,120,0.4)', 1);
      ctx.textAlign = 'center'; ctx.fillStyle = '#f5ecd4'; ctx.font = '800 ' + (compact ? 9 : 11) + 'px system-ui,sans-serif';
      ctx.fillText('⚡ GAS · ↺ REVERSA · ↑ RAMPA · ✦ NITRO · ←→ INCLINA · TRUCOS EN EL AIRE', W / 2, H - (compact ? 22 : 27));
      ctx.restore();
    }
    ctx.textAlign = 'left';
  }

  function draw(S, T) {
    if (!ctx || !canvas || !S || !S.track || !S.P) return;
    const W = canvas.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const H = canvas.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 720);
    const dpr = canvas.width / Math.max(1, W);
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = fxQual >= 0.85 ? 'high' : 'medium';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const TR = S.track, P = S.P;
    const pal = PALETTES[TR.sky] || PALETTES.afternoon;

    // Zoom dinámico suave: se aleja ligeramente en vuelos muy altos para ver la montaña de aterrizaje.
    const baseK = Math.min(W / 860, H / 470);
    const alt = Math.max(0, P.y - Math.max(0, TR.groundY(P.x)));
    const airZoom = 1 - Math.min(0.30, alt / 1050);
    const k = Math.max(0.45, Math.min(1.45, baseK * airZoom));

    const shake = S.shakeT > 0 && shakeMul > 0 ? Math.min(1, S.shakeT * 3.5) * 9 * shakeMul : 0;
    const shX = shake ? Math.sin(T * 67) * shake : 0;
    const shY = shake ? Math.cos(T * 53) * shake : 0;

    const camX = S.cam.x, camY = S.cam.y;
    const groundBaseY = H * 0.70 + shY;
    const sx = (wx) => (wx - camX) * k + shX;
    const sy = (wy) => groundBaseY - (wy - camY) * k;
    const viewX1 = camX - 120 / k, viewX2 = camX + (W + 140) / k;

    drawSkyAndBackdrop(S, W, H, pal, T, sy(0), k);
    drawTrackDecor(S, TR, pal, sx, sy, k, viewX1, viewX2, T);
    drawTerrain(S, TR, pal, W, H, sx, sy, k, viewX1, viewX2, T);
    drawPickups(S, TR, sx, sy, k, viewX1, viewX2, T);
    drawGatesAndObstacles(S, TR, sx, sy, k, viewX1, viewX2, T);
    drawRivals(S, TR, sx, sy, k, viewX1, viewX2, T);
    drawFx(S, sx, sy, k);
    drawBike(S, TR, sx, sy, k, T);
    if ((P.draftT || 0) > 0.05) {
      ctx.save();
      ctx.strokeStyle = 'rgba(130,245,255,' + (0.45 * P.draftT).toFixed(2) + ')';
      ctx.lineWidth = Math.max(1.5, 2.2 * k);
      for (let i = 0; i < 4; i++) {
        const dy = (-12 - i * 14) * k;
        const dx = ((T * 360 + i * 28) % 90) * k;
        ctx.beginPath(); ctx.moveTo(sx(P.x) + (42 - dx * 0.4) * k, sy(P.y) + dy); ctx.lineTo(sx(P.x) - (25 + dx * 0.5) * k, sy(P.y) + dy); ctx.stroke();
      }
      ctx.restore();
    }
    if (NS.NextGenFX && NS.NextGenFX.drawCrossPost) NS.NextGenFX.drawCrossPost(ctx, S, W, H, pal, T, fxQual);

    // Líneas cinéticas periféricas a máxima velocidad o con Nitro
    if (Math.abs(P.vx || 0) > 640 || P.boostT > 0 || P.nitroT > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = P.boostT > 0 ? 'rgba(128,242,255,0.28)' : 'rgba(255,228,162,0.18)';
      ctx.lineWidth = Math.max(1.4, 1.8 * k);
      for (let i = 0; i < 6; i++) {
        const y0 = H * (0.14 + i * 0.13);
        const x0 = W - (((T * 780 + i * 173) % (W * 0.45)));
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 - (46 + (i % 3) * 22) * k, y0);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Destello de impacto.
    if (S.flashT > 0) {
      ctx.fillStyle = 'rgba(255,110,80,' + (S.flashT * 1.4).toFixed(2) + ')';
      ctx.fillRect(0, 0, W, H);
    }

    // Franjas cinematográficas y halo táctico durante cámara lenta.
    if (S.slowT > 0.04) {
      const slow = Math.min(1, S.slowT * 3.5);
      const bh = Math.min(H * 0.08, 36 * Math.min(1, S.slowT * 4));
      ctx.fillStyle = 'rgba(6,8,16,0.82)';
      ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh);
      ctx.fillStyle = 'rgba(64,148,225,' + (0.1 * slow).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(128,242,255,' + (0.34 * slow).toFixed(3) + ')';
      ctx.lineWidth = 2.4 * k;
      ctx.beginPath();
      ctx.ellipse(sx(P.x), sy(P.y) - 24 * k, 74 * k * (1.12 - 0.12 * slow), 44 * k, P.angle || 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    drawHud(S, W, H, T);
    ctx.restore();
  }

  NS.MotocrossRender = { init, setOptions, draw, urls, PALETTES };
})(typeof globalThis !== 'undefined' ? globalThis : window);
