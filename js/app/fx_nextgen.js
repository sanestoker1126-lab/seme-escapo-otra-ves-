/* ¡Se me fue el camión! — Motor gráfico de nueva generación (4K UHD · HDR Bloom · Luz volumétrica · Efectos de combate).
   Capa puramente visual sobre el <canvas> 2D: no modifica la simulación física ni rompe el determinismo. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  const TAU = Math.PI * 2;
  const REDUCED = typeof root.matchMedia === 'function' ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;

  const opts = {
    bloom: true,
    volumetrics: true,
    adornos: false,
    quality: 'auto',
    calm: false   // V116.1: la opción «tranquilo» del juego (antes solo se leía prefers-reduced-motion)
  };
  function setOptions(o) {
    if (!o) return;
    if (o.bloom != null) opts.bloom = !!o.bloom;
    if (o.volumetrics != null) opts.volumetrics = !!o.volumetrics;
    if (o.adornos != null) opts.adornos = !!o.adornos;
    if (o.quality != null) opts.quality = o.quality;
    if (o.calm != null) opts.calm = !!o.calm;
  }

  /* ---------- Paletas atmosféricas y de iluminación por bioma ---------- */
  const BIOMES = {
    escuela:     { ray: 'rgba(255, 224, 152, 0.085)', ray2: 'rgba(130, 198, 255, 0.045)', mote: '#ffe8a8', gem: '#d9ff65', angle: 0.24, mist: 'rgba(255, 218, 148, 0.05)' },
    guadalajara: { ray: 'rgba(255, 198, 120, 0.095)', ray2: 'rgba(255, 124, 154, 0.05)', mote: '#ffd796', gem: '#ffe169', angle: 0.28, mist: 'rgba(255, 175, 110, 0.055)' },
    submarino:   { ray: 'rgba(120, 240, 255, 0.09)', ray2: 'rgba(46, 178, 228, 0.055)', mote: '#92f4ff', gem: '#7ef9ff', angle: 0.17, mist: 'rgba(26, 142, 185, 0.06)' },
    espacial:    { ray: 'rgba(182, 172, 255, 0.075)', ray2: 'rgba(98, 220, 255, 0.045)', mote: '#d2c9ff', gem: '#c4b5fd', angle: -0.22, mist: 'rgba(110, 96, 220, 0.05)' },
    parafalls:   { ray: 'rgba(176, 255, 226, 0.09)', ray2: 'rgba(255, 240, 168, 0.05)', mote: '#c6ffea', gem: '#7dffcd', angle: 0.21, mist: 'rgba(120, 242, 208, 0.05)' },
    huentitan:   { ray: 'rgba(220, 255, 158, 0.09)', ray2: 'rgba(255, 214, 130, 0.045)', mote: '#e4ffad', gem: '#c8ff6b', angle: 0.25, mist: 'rgba(155, 216, 112, 0.05)' },
    metro_l3:    { ray: 'rgba(255, 210, 128, 0.085)', ray2: 'rgba(96, 196, 255, 0.05)', mote: '#ffd98a', gem: '#ffe07d', angle: 0.14, mist: 'rgba(255, 178, 86, 0.045)' }
  };

  const BOSS_GLOW = {
    dog: '#ff984f', kid: '#ff6868', chile: '#ff593f', bat: '#b48cff', pigeon: '#63d9ed',
    bravo: '#ff625b', rat: '#d9ff65', piranha: '#76ffca', shark: '#6cefff', drone: '#b69bff',
    pulpo: '#d58bff', poseidon: '#7ff0ff', maestro: '#ffd34a', pulpo_abismo: '#ff7ad9',
    marciano: '#b6ff5a', guardian_rey: '#7fe6ff'
  };

  // V116.3 · Haz de luz: se pinta una vez (64 × 96) con la orilla en campana y se estira. `a` es su intensidad máxima.
  const hazCv = new Map();
  function hazSprite(arriba, bruma) {
    const key = arriba + '|' + bruma;
    if (hazCv.has(key)) return hazCv.get(key);
    if (typeof document === 'undefined') return null;
    const num = (c) => (c.match(/[\d.]+/g) || []).map(Number), A = num(arriba), B = num(bruma), W = 64, H = 96, a = Math.max(A[3], B[3]);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d'), im = x.createImageData(W, H);
    for (let j = 0; j < H; j++) {
      const v = (j + 0.5) / H, q = Math.min(1, v / 0.6), z = v < 0.6 ? 1 : (1 - v) / 0.4, medio = (0.36 + 0.64 * v) * W / 2;
      for (let i = 0; i < W; i++) {
        const u = Math.abs(i + 0.5 - W / 2) / medio, e = u >= 1 ? 0 : Math.pow(1 - u * u, 2), k = (j * W + i) * 4;
        for (let c = 0; c < 3; c++) im.data[k + c] = A[c] + (B[c] - A[c]) * q;
        im.data[k + 3] = 255 * (A[3] + (B[3] - A[3]) * q) / a * e * z;
      }
    }
    x.putImageData(im, 0, 0);
    cv.fija = true;   // V116.4
    const r = { cv, a }; hazCv.set(key, r);
    return r;
  }
  const glowSprites = new Map();
  function glowStamp(color) {
    if (glowSprites.has(color)) return glowSprites.get(color);
    if (typeof document === 'undefined') return null;
    const s = document.createElement('canvas');
    s.width = 64; s.height = 64;
    const x = s.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, color);
    g.addColorStop(0.35, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    if (glowSprites.size > 48) glowSprites.delete(glowSprites.keys().next().value);
    s.fija = true;   // V116.4
    glowSprites.set(color, s);
    return s;
  }

  function glowDot(c, x, y, r, color, alpha) {
    if (r <= 0.5 || alpha <= 0.005) return;
    const sp = glowStamp(color);
    if (!sp) return;
    c.globalAlpha = Math.min(1, alpha);
    c.drawImage(sp, x - r, y - r, r * 2, r * 2);
  }

  /* ---------- Estelas de silueta de sprite (Dash / Supernova / Propulsor / HyperBlox) ---------- */
  const ghosts = [];
  let ghostWorld = null, ghostClock = 0;
  let stampC = null, stampCtx = null;

  function ensureStamp(w, h) {
    if (!stampC) {
      stampC = document.createElement('canvas');
      stampCtx = stampC.getContext('2d', { alpha: true });
    }
    const nw = Math.max(64, Math.min(512, Math.ceil(w)));
    const nh = Math.max(64, Math.min(512, Math.ceil(h)));
    if (stampC.width < nw || stampC.height < nh) {
      stampC.width = Math.max(stampC.width, nw);
      stampC.height = Math.max(stampC.height, nh);
    }
  }

  function recordGhost(G, pose) {
    if (REDUCED && REDUCED.matches) return;
    if (ghostWorld !== G.world) { ghostWorld = G.world; ghosts.length = 0; ghostClock = -9; }
    const P = G.P;
    if (!P || P.dead) return;
    const jumping = !P.ground && !P.water && !P.rope && !P.zip &&
      (P.state === 'jump' || P.vy < -55 || Math.hypot(P.vx, P.vy) > 280);
    const active = P.dashT > 0 || P.supernova || P.hyperBlox || P.recreo || P.fiestaTapatia || P.mareaPoseidon ||
      (P.jetpack && Math.abs(P.vy) > 110) || jumping || Math.hypot(P.vx, P.vy) > 520;
    const t = G.world ? G.world.t : 0;
    const step = P.dashT > 0 ? 0.022 : jumping ? 0.036 : 0.032;
    if (active && t - ghostClock >= step) {
      ghostClock = t;
      const life = jumping && P.dashT <= 0 ? 0.26 : 0.24;
      ghosts.push({
        x: pose ? pose.x : P.x,
        y: pose ? pose.y : P.y,
        face: P.face || 1,
        life,
        max: life,
        tint: P.supernova ? '#ffe266' : P.hyperBlox ? '#ffd35a' : P.fiestaTapatia ? '#d29bff' : P.recreo ? '#ff6fb5' : P.mareaPoseidon ? '#5be2ff' : P.dashT > 0 ? '#4ce7ee' : '#6ee7ff',
        pose: pose || null
      });
      if (ghosts.length > 9) ghosts.shift();
    }
  }

  function drawGhosts(ctx, G, qScale) {
    if (!ghosts.length || qScale < 0.62 || (REDUCED && REDUCED.matches)) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const g of ghosts) {
      const k = Math.max(0, g.life / g.max);
      const a = k * 0.46;
      const p = g.pose;
      if (p && p.im && p.sw > 0 && p.sh > 0 && typeof document !== 'undefined') {
        const dw = Math.min(256, Math.max(16, Math.round(p.sw)));
        const dh = Math.min(256, Math.max(16, Math.round(p.sh)));
        ensureStamp(dw, dh);
        if (stampCtx) {
          stampCtx.clearRect(0, 0, dw, dh);
          stampCtx.globalCompositeOperation = 'source-over';
          stampCtx.drawImage(p.im, p.sx, p.sy, p.sw, p.sh, 0, 0, dw, dh);
          stampCtx.globalCompositeOperation = 'source-in';
          stampCtx.fillStyle = g.tint;
          stampCtx.fillRect(0, 0, dw, dh);
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(p.x, p.y);
          if (p.rot) ctx.rotate(p.rot);
          const stretch = 1 + (1 - k) * 0.06;
          ctx.scale(p.sxScale * stretch, p.syScale);
          ctx.drawImage(stampC, 0, 0, dw, dh, -p.ax, -p.ay, p.sw, p.sh);
          ctx.restore();
          continue;
        }
      }
      glowDot(ctx, g.x, g.y - 6, 20 + (1 - k) * 14, g.tint, a * 0.8);
    }
    ctx.restore();
  }

  /* ---------- Chispas direccionales, popups flotantes y ondas de impacto ---------- */
  const popups = [];
  const ripples = [];
  const sparks = [];
  const obs = {
    world: null, gems: 0, score: 0, combo: 0,
    deadFoes: new WeakSet(), foeHp: new WeakMap(),
    hurtT: 0, kickT: 0, landStart: -9,
    lastT: -1, dashCD: 0, catCD: 0,
    wasGround: true, wasWater: false, lastVy: 0
  };

  function emitPopup(x, y, text, color = '#ffe46e', size = 13) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !text) return;
    let py = y;
    for (let i = 0; i < 4; i++) {
      if (!popups.some((p) => p.life > 0.35 && Math.abs(p.x - x) < 110 && Math.abs(p.y - py) < 20)) break;
      py -= 22;
    }
    popups.push({ x, y: py, text, color, size, life: 0.95, max: 0.95, vy: -52 });
    while (popups.length > 18) popups.shift();
  }

  function emitRipple(x, y, r0 = 10, r1 = 68, color = '#7ef5ff', w = 2.8) {
    if ((REDUCED && REDUCED.matches) || !Number.isFinite(x) || !Number.isFinite(y)) return;
    ripples.push({ x, y, r0, r1, color, life: 0.34, max: 0.34, w });
    while (ripples.length > 14) ripples.shift();
  }

  function emitBurst(x, y, count = 10, color = '#7ef5ff', speed = 220) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    spawnSparks(x, y, count, color, speed, TAU, 0);
  }

  function spawnSparks(x, y, count, color, speed, spreadAng, baseAng) {
    if (REDUCED && REDUCED.matches) return;
    for (let i = 0; i < count; i++) {
      const a = baseAng + ((i / Math.max(1, count - 1)) - 0.5) * spreadAng + Math.sin(i * 7.3 + x) * 0.24;
      const sp = speed * (0.65 + ((i * 37) % 10) / 16);
      sparks.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 28,
        color,
        len: 7 + (i % 3) * 3.5,
        life: 0.24 + (i % 3) * 0.05,
        max: 0.34
      });
    }
    while (sparks.length > 48) sparks.shift();
  }

  function observeWorld(G, dt) {
    if (!G || !G.world || !G.run || !G.P) return;
    const T = G.world.t || 0;
    if (obs.world !== G.world || T < obs.lastT - 0.5) {
      obs.world = G.world;
      obs.gems = G.run.gems || 0;
      obs.score = G.run.score || 0;
      obs.combo = G.run.combo || 0;
      obs.deadFoes = new WeakSet();
      obs.foeHp = new WeakMap();
      obs.hurtT = G.P.hurtT || 0;
      obs.kickT = G.P.kickT || 0;
      obs.landStart = -9;
      obs.lastT = T;
      obs.dashCD = G.P.dashCD || 0;
      obs.catCD = G.companions ? G.companions.cmdCD || 0 : 0;
      obs.wasGround = !!G.P.ground;
      obs.wasWater = !!G.P.water;
      obs.lastVy = G.P.vy || 0;
      popups.length = 0;
      ripples.length = 0;
      sparks.length = 0;
      for (const f of G.world.foes || []) {
        if (f.dead) obs.deadFoes.add(f);
        obs.foeHp.set(f, f.hp);
      }
    }
    if (obs.lastT >= 0 && T > obs.lastT) {
      dt = Math.min(0.05, Math.max(0.001, T - obs.lastT));
    }
    obs.lastT = T;
    const r = G.run, P = G.P;
    // Pulso visual diegético al recargar Dash y Gatas
    const dcd = P.dashCD || 0;
    if (obs.dashCD > 0.04 && dcd <= 0 && !P.dead) {
      emitRipple(P.x, P.y - 4, 6, 30, '#6ff7ff', 1.8);
      spawnSparks(P.x, P.y - 6, 4, '#9ff9ff', 110, TAU, 0);
    }
    obs.dashCD = dcd;
    const ccd = G.companions ? G.companions.cmdCD || 0 : 0;
    if (obs.catCD > 0.04 && ccd <= 0 && !P.dead) {
      emitRipple(P.x, P.y - 8, 8, 36, '#93ffd0', 1.8);
    }
    obs.catCD = ccd;
    const dg = (r.gems || 0) - obs.gems;
    if (dg > 0 && dg <= 50) {
      popups.push({
        x: P.x + ((popups.length % 3) - 1) * 14, y: P.y - P.h * 0.65,
        text: '+' + dg + ' ◆', color: '#e6ff82', size: 11, life: 0.75, max: 0.75, vy: -42
      });
      spawnSparks(P.x, P.y - P.h * 0.4, 5, '#e8ff85', 135, TAU, 0);
    }
    obs.gems = r.gems || 0;

    if ((r.combo || 0) > obs.combo && r.combo >= 3) {
      const m = typeof G.mult === 'function' ? G.mult() : 1;
      const col = r.combo >= 6 ? '#ffd866' : '#7ef5ff';
      popups.push({
        x: P.x, y: P.y - P.h * 0.95,
        text: 'COMBO ×' + m + '!', color: col, size: 13, life: 0.95, max: 0.95, vy: -52
      });
      ripples.push({ x: P.x, y: P.y, r0: 10, r1: 62, color: col, life: 0.36, max: 0.36, w: 2.6 });
    }
    obs.combo = r.combo || 0;

    // Aterrizaje y entrada al agua con impacto táctil escalado a la velocidad de caída
    if (!obs.wasGround && P.ground && !P.water && obs.lastVy > 320) {
      const heavy = obs.lastVy > 520 || P.stunT > 0;
      emitRipple(P.x, P.y + (P.h || 42) * 0.48, 8, heavy ? 68 : 42, heavy ? '#ffe29c' : '#cde6ff', heavy ? 2.5 : 1.7);
      spawnSparks(P.x, P.y + (P.h || 42) * 0.46, heavy ? 8 : 5, heavy ? '#ffe9ad' : '#dceeff', heavy ? 175 : 115, Math.PI * 0.85, -Math.PI * 0.5);
    } else if (!obs.wasWater && P.water && obs.lastVy > 220) {
      emitRipple(P.x, P.y, 10, 58, '#8ef5ff', 2.4);
      spawnSparks(P.x, P.y - 4, 7, '#a8f8ff', 150, Math.PI * 0.9, -Math.PI * 0.5);
    } else if (P.state === 'land' && P.ground && !P.water) {
      const start = T - (P.stateT || 0);
      if (Math.abs(start - obs.landStart) > 0.08) {
        obs.landStart = start;
        const hard = P.stunT > 0;
        if (hard) {
          ripples.push({ x: P.x, y: P.y + P.h * 0.48, r0: 8, r1: 64, color: '#ffe29c', life: 0.32, max: 0.32, w: 2.4 });
          spawnSparks(P.x, P.y + P.h * 0.45, 8, '#ffe9ad', 165, Math.PI * 0.85, -Math.PI * 0.5);
        } else {
          spawnSparks(P.x, P.y + P.h * 0.45, 4, '#d8ecff', 95, Math.PI * 0.72, -Math.PI * 0.5);
        }
      }
    }
    obs.wasGround = !!P.ground;
    obs.wasWater = !!P.water;
    obs.lastVy = P.vy || 0;

    // Chispas de patada / puñetazo Blox
    if ((P.kickT || 0) > 0.16 && obs.kickT <= 0.16) {
      const dir = P.face >= 0 ? 0 : Math.PI;
      spawnSparks(P.x + (P.face || 1) * 28, P.y - 6, 6, P.robloxPunch ? '#7ef5ff' : '#ffe27a', 210, 1.15, dir);
    }
    obs.kickT = P.kickT || 0;

    // Enemigos golpeados o derrotados en pantalla
    for (const f of G.world.foes || []) {
      if (f.region && G.region && f.region !== G.region) continue;
      const prevHp = obs.foeHp.get(f);
      if (prevHp != null && f.hp < prevHp && !f.dead) {
        const col = f.isBoss ? (BOSS_GLOW[f.kind] || '#ffd35a') : '#ffe27a';
        ripples.push({ x: f.x, y: f.y - (f.h || 30) * 0.45, r0: 8, r1: f.isBoss ? 86 : 48, color: col, life: 0.28, max: 0.28, w: f.isBoss ? 3.2 : 2.2 });
        spawnSparks(f.x, f.y - (f.h || 30) * 0.45, f.isBoss ? 12 : 7, col, f.isBoss ? 260 : 195, TAU, 0);
      }
      obs.foeHp.set(f, f.hp);

      if (f.dead && !obs.deadFoes.has(f)) {
        obs.deadFoes.add(f);
        const col = f.isBoss ? (BOSS_GLOW[f.kind] || '#ffd35a') : '#fff3b0';
        ripples.push({
          x: f.x, y: f.y - (f.h || 32) * 0.4,
          r0: 12, r1: f.isBoss ? 150 : 72,
          color: col,
          life: f.isBoss ? 0.58 : 0.34, max: f.isBoss ? 0.58 : 0.34, w: f.isBoss ? 4.2 : 2.5
        });
        spawnSparks(f.x, f.y - (f.h || 32) * 0.45, f.isBoss ? 18 : 9, col, f.isBoss ? 320 : 210, TAU, 0);
        popups.push({
          x: f.x, y: f.y - (f.h || 32) * 0.85,
          text: f.isBoss ? '¡DERROTADO!' : '+100',
          color: f.isBoss ? '#ffd866' : '#ffffff',
          size: f.isBoss ? 16 : 11, life: f.isBoss ? 1.25 : 0.8, max: f.isBoss ? 1.25 : 0.8, vy: -48
        });
      }
    }

    if ((P.hurtT || 0) > 0.35 && obs.hurtT <= 0.1) {
      ripples.push({ x: P.x, y: P.y, r0: 14, r1: 86, color: '#ff5268', life: 0.36, max: 0.36, w: 3.2 });
      spawnSparks(P.x, P.y, 10, '#ff687c', 220, TAU, 0);
    }
    obs.hurtT = P.hurtT || 0;
    obs.score = r.score || 0;

    let pw = 0;
    for (let i = 0; i < popups.length; i++) {
      const p = popups[i];
      p.life -= dt; p.y += p.vy * dt; p.vy *= Math.exp(-dt * 2.4);
      if (p.life > 0) popups[pw++] = p;
    }
    popups.length = pw;
    let rw = 0;
    for (let i = 0; i < ripples.length; i++) {
      const rp = ripples[i];
      rp.life -= dt;
      if (rp.life > 0) ripples[rw++] = rp;
    }
    ripples.length = rw;
    const spDrag = Math.exp(-dt * 3.5);
    let sw = 0;
    for (let i = 0; i < sparks.length; i++) {
      const sp = sparks[i];
      sp.life -= dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 320 * dt;
      sp.vx *= spDrag;
      if (sp.life > 0) sparks[sw++] = sp;
    }
    sparks.length = sw;
    let gw = 0;
    for (let i = 0; i < ghosts.length; i++) {
      const g = ghosts[i];
      g.life -= dt;
      if (g.life > 0) ghosts[gw++] = g;
    }
    ghosts.length = gw;
    if (popups.length > 18) popups.splice(0, popups.length - 18);
    if (ripples.length > 14) ripples.splice(0, ripples.length - 14);
  }

  const _fxGrads = { ctx: null, caustics: new Map(), dangerKey: '', danger: null, chaseCone: [null, null], chaseRayKey: '', chaseRay: null, crossNitroKey: '', crossNitro: null };
  function syncFxGradCtx(ctx) {
    if (_fxGrads.ctx !== ctx) {
      _fxGrads.ctx = ctx;
      _fxGrads.caustics.clear();
      _fxGrads.dangerKey = ''; _fxGrads.danger = null;
      _fxGrads.chaseCone[0] = null; _fxGrads.chaseCone[1] = null;
      _fxGrads.chaseRayKey = ''; _fxGrads.chaseRay = null;
      _fxGrads.crossNitroKey = ''; _fxGrads.crossNitro = null;
    }
  }

  /* ---------- Causticas animadas en agua (en coordenadas de mundo) ---------- */
  function drawWaterCaustics(ctx, G, V, T, qScale) {
    if (!opts.volumetrics || qScale < 0.72) return;
    const waters = G.world && G.world.waters;
    if (!waters || !waters.length) return;
    syncFxGradCtx(ctx);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const z of waters) {
      if (z.x2 < V.x1 || z.x1 > V.x2 || z.y2 < V.y1 || z.y > V.y2) continue;
      const x1 = Math.max(z.x1, V.x1), x2 = Math.min(z.x2, V.x2);
      const w = x2 - x1;
      if (w < 16) continue;
      const step = 36;
      const start = Math.floor(x1 / step) * step;
      ctx.strokeStyle = 'rgba(205, 252, 255, 0.36)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let x = start; x < x2; x += step) {
        const wave = Math.sin(T * 2.8 + x * 0.045) * 2.2;
        const len = 10 + Math.sin(T * 2.1 + x * 0.09) * 6;
        if (len > 4) {
          ctx.moveTo(x, z.y + wave);
          ctx.lineTo(Math.min(x2, x + len), z.y + wave * 0.6);
        }
      }
      ctx.stroke();

      const h = Math.min(180, z.y2 - z.y);
      if (h > 24) {
        const hKey = Math.round(h / 8) * 8;
        let gr = _fxGrads.caustics.get(hKey);
        if (!gr) {
          gr = ctx.createLinearGradient(0, 0, 26, hKey);
          gr.addColorStop(0, 'rgba(130, 248, 255, 0.14)');
          gr.addColorStop(1, 'rgba(130, 248, 255, 0)');
          _fxGrads.caustics.set(hKey, gr);
        }
        ctx.fillStyle = gr;
        const beams = Math.min(7, Math.ceil(w / 140));
        for (let i = 0; i < beams; i++) {
          const bx = x1 + ((i + 0.5) / beams) * w + Math.sin(T * 0.9 + i * 2.1) * 22;
          const bw = 18 + (i % 3) * 10;
          ctx.save();
          ctx.translate(bx, z.y);
          ctx.beginPath();
          ctx.moveTo(-bw * 0.4, 0);
          ctx.lineTo(bw * 0.4, 0);
          ctx.lineTo(bw * 1.15 + 24, h);
          ctx.lineTo(-bw * 0.5 + 24, h);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  /* ---------- Popups, ondas, chispas y aura de combo en el mundo ---------- */
  function drawWorldOverlay(ctx, G, V, T, qScale) {
    observeWorld(G, 1 / 60);
    const P = G && G.P;
    // Aura de racha/combo activa + destellos de escudo alrededor de Sofía
    if (P && !P.dead && qScale >= 0.72) {
      if (G.run && (G.run.combo || 0) >= 3) {
        const tier = G.run.combo >= 6 ? '#ffd866' : '#6beeff';
        const pulse = 0.5 + 0.5 * Math.sin(T * 7.5);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.18 + pulse * 0.12;
        ctx.strokeStyle = tier;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(P.x, P.y + 4, 24 + pulse * 4, 30 + pulse * 4, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      if (P.shield) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 3; i++) {
          const ang = T * 3.4 + i * (TAU / 3);
          const sx = P.x + Math.cos(ang) * 26;
          const sy = P.y - 2 + Math.sin(ang) * 32;
          glowDot(ctx, sx, sy, 8, '#7cf4ff', 0.48);
        }
        ctx.restore();
      }
      if (P.supernova || P.hyperBlox || P.recreo || P.fiestaTapatia || P.mareaPoseidon) {
        const fCol = P.supernova ? '#ffe266' : P.hyperBlox ? '#ffb84d' : P.fiestaTapatia ? '#d29bff' : P.recreo ? '#ff7ac4' : '#63f2ff';
        const fPulse = 0.5 + 0.5 * Math.sin(T * 9.5);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = fCol;
        ctx.globalAlpha = 0.24 + fPulse * 0.16;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(P.x, P.y + 2, 28 + fPulse * 5, 34 + fPulse * 5, 0, 0, TAU);
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const ang = -T * 4.8 + i * (TAU / 4);
          glowDot(ctx, P.x + Math.cos(ang) * 30, P.y + Math.sin(ang) * 34, 7.5, fCol, 0.55);
        }
        ctx.restore();
      }
      // Arco diegético de recarga del Dash junto a Sofía (sutil, sin ruido visual)
      if ((P.dashCD || 0) > 0 && P.dashCD <= 0.65 && !(REDUCED && REDUCED.matches)) {
        const pct = Math.max(0, Math.min(1, 1 - P.dashCD / 0.6));
        const ax = P.x - (P.face || 1) * 20, ay = P.y - 16;
        ctx.save();
        ctx.strokeStyle = 'rgba(8, 16, 30, 0.65)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(ax, ay, 6.2, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = '#6ff7ff';
        ctx.lineCap = 'round';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(ax, ay, 6.2, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * pct);
        ctx.stroke();
        ctx.restore();
      }
    }
    // Estelas luminosas de proyectiles activos, telegraphs de enemigos/jefes y aura de furia
    if (qScale >= 0.68 && G.world) {
      const shots = G.world.shots || [];
      if (shots.length) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const sh of shots) {
          if (sh.x < V.x1 - 40 || sh.x > V.x2 + 40 || sh.y < V.y1 - 40 || sh.y > V.y2 + 40) continue;
          const col = sh.reflected ? '#7ef5ff' : sh.kind === 'tide' ? '#8ef5ff' : sh.skin === 'robot_centinela' ? '#ff4a5a' : sh.skin === 'emperador_marciano' ? '#ff62eb' : sh.kind === 'plasma' ? '#c89eff' : '#ffb85a';
          const vx = sh.vx || 0, vy = sh.vy || 0;
          const spd = Math.hypot(vx, vy) || 1;
          const trail = sh.reflected ? 28 : 18;
          const tx = sh.x - (vx / spd) * trail, ty = sh.y - (vy / spd) * trail;
          ctx.strokeStyle = col;
          ctx.globalAlpha = sh.reflected ? 0.72 : 0.45;
          ctx.lineWidth = sh.reflected ? 4.4 : 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(sh.x, sh.y);
          ctx.stroke();
          glowDot(ctx, sh.x, sh.y, sh.reflected ? 17 : 12, col, sh.reflected ? 0.56 : 0.36);
          if (sh.reflected) {
            ctx.strokeStyle = '#ffe46e';
            ctx.globalAlpha = 0.85;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(sh.x, sh.y, (sh.r || 6) + 5, 0, TAU);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      for (const f of G.world.foes || []) {
        if (f.dead || (f.region && G.region && f.region !== G.region) || f.x < V.x1 - 90 || f.x > V.x2 + 90 || f.y < V.y1 - 90 || f.y > V.y2 + 90) continue;
        const fw = f.w || 42, fh = f.h || 42;
        if (f.isBoss && f.enraged) {
          const pulse = 0.5 + 0.5 * Math.sin(T * 8.5);
          const col = BOSS_GLOW[f.kind] || '#ffd35a';
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.2 + pulse * 0.16;
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(f.x, f.y - fh * 0.45, fw * (0.72 + pulse * 0.08), fh * (0.64 + pulse * 0.08), 0, 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
        // Señales claras de combate next-gen: carga direccional, disparo, onda de suelo y ventana de contraataque
        if (f.state === 'windup') {
          const dir = f.dir || 1, prog = Math.min(1, (f.stateT || 0) / 0.42);
          const blink = 0.55 + 0.45 * Math.sin(T * 24);
          const cy = f.y - fh * 0.48;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = prog > 0.65 ? '#ff596b' : '#ffc857';
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (let i = 0; i < 2; i++) {
            const cx = f.x + dir * (fw * 0.52 + 12 + i * 11 + (T * 36) % 10);
            ctx.globalAlpha = (0.45 + prog * 0.45) * blink * (1 - i * 0.28);
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(cx - dir * 6, cy - 6);
            ctx.lineTo(cx, cy);
            ctx.lineTo(cx - dir * 6, cy + 6);
            ctx.stroke();
          }
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(f.x, f.y - 2, fw * 0.55, Math.PI, Math.PI + Math.PI * prog);
          ctx.stroke();
          ctx.restore();
        } else if (f.state === 'aim' && f.kind !== 'poseidon') {
          const tx = f.targetX != null ? f.targetX : f.x + (f.dir || 1) * 140;
          const ty = f.targetY != null ? f.targetY : f.y - fh * 0.45;
          const cy = f.y - fh * 0.48;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = '#ff8c66';
          ctx.globalAlpha = 0.42 + 0.25 * Math.sin(T * 18);
          ctx.lineWidth = 1.6;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(f.x, cy);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.setLineDash([]);
          glowDot(ctx, f.x + (f.dir || 1) * (fw * 0.35), cy, 11, '#ffb866', 0.55);
          ctx.restore();
        } else if (f.state === 'slam' || f.state === 'shout') {
          const wave = (T * 3.2) % 1;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = f.kind === 'maestro' ? '#ffe27a' : '#7fe6ff';
          ctx.globalAlpha = (1 - wave) * 0.75;
          ctx.lineWidth = 2.4;
          for (const d of [-1, 1]) {
            const wx = f.x + d * (18 + wave * 38);
            ctx.beginPath();
            ctx.arc(wx, f.y - 6, 12, d > 0 ? -0.9 : Math.PI - 0.9, d > 0 ? 0.9 : Math.PI + 0.9);
            ctx.stroke();
          }
          ctx.restore();
        } else if (f.state === 'dizzy') {
          const hy = f.y - fh - 10;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = '#ffe46e';
          ctx.globalAlpha = 0.75;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(f.x, hy, 14, 5, 0, 0, TAU);
          ctx.stroke();
          for (let i = 0; i < 2; i++) {
            const a = T * 6.5 + i * Math.PI;
            glowDot(ctx, f.x + Math.cos(a) * 14, hy + Math.sin(a) * 5, 5, '#7ef5ff', 0.85);
          }
          ctx.restore();
        }
      }
    }
    // Atmósfera viva por bioma (burbujas abisales en Submarino y brisa ascendente en Cascadas)
    if (qScale >= 0.72 && !(REDUCED && REDUCED.matches) && G.world && G.world.waters && G.world.waters.length) {
      const scTheme = G.world.scenes && G.world.scenes[G.tramo] ? G.world.scenes[G.tramo].theme : G.missionId;
      if (scTheme === 'submarino' || scTheme === 'parafalls') {
        const isSea = scTheme === 'submarino';
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = isSea ? '#9ff6ff' : '#d6fff0';
        ctx.lineWidth = 1.1;
        let drawn = 0;
        for (const z of G.world.waters) {
          if (z.x2 < V.x1 || z.x1 > V.x2 || z.y2 < V.y1 || z.y > V.y2) continue;
          const span = Math.max(40, Math.min(V.x2, z.x2) - Math.max(V.x1, z.x1));
          const xStart = Math.max(V.x1, z.x1);
          const h = Math.max(24, Math.min(260, z.y2 - z.y));
          const count = isSea ? 4 : 3;
          for (let i = 0; i < count && drawn < 16; i++, drawn++) {
            const p = ((T * (isSea ? 0.24 : 0.42) + i * 0.31) % 1);
            const bx = xStart + ((i + 0.5) / count) * span + Math.sin(T * 2.3 + i * 1.9) * 10;
            const by = isSea ? (z.y + h * (1 - p)) : (z.y - p * 34);
            const r = isSea ? (1.8 + (i % 3) * 0.9) : (1.4 + (1 - p) * 1.4);
            ctx.globalAlpha = (isSea ? 0.32 : 0.38) * Math.sin(p * Math.PI);
            ctx.beginPath();
            ctx.arc(bx, by, r, 0, TAU);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }
    // Ondas expansivas
    if (ripples.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const rp of ripples) {
        if (rp.x < V.x1 - 150 || rp.x > V.x2 + 150 || rp.y < V.y1 - 150 || rp.y > V.y2 + 150) continue;
        const p = 1 - Math.max(0, rp.life / rp.max);
        const rad = rp.r0 + (rp.r1 - rp.r0) * (1 - Math.pow(1 - p, 2));
        ctx.globalAlpha = (1 - p) * 0.76;
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = Math.max(1, rp.w * (1 - p * 0.6));
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rad, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Chispas direccionales de combate y recolección
    if (sparks.length && qScale >= 0.68) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const sp of sparks) {
        if (sp.x < V.x1 - 60 || sp.x > V.x2 + 60 || sp.y < V.y1 - 60 || sp.y > V.y2 + 60) continue;
        const k = Math.max(0, sp.life / sp.max);
        const ang = Math.atan2(sp.vy, sp.vx);
        const len = sp.len * (0.4 + k * 0.8);
        ctx.save();
        ctx.globalAlpha = Math.min(1, k * 1.15);
        ctx.translate(sp.x, sp.y);
        ctx.rotate(ang);
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.moveTo(len, 0);
        ctx.lineTo(0, 1.8);
        ctx.lineTo(-len * 0.45, 0);
        ctx.lineTo(0, -1.8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    // Popups flotantes de puntuación / cristales / combos
    if (popups.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(8, 12, 24, 0.85)';
      let lastSize = -1;
      for (const p of popups) {
        if (p.x < V.x1 - 80 || p.x > V.x2 + 80 || p.y < V.y1 - 80 || p.y > V.y2 + 80) continue;
        const k = Math.max(0, p.life / p.max);
        const a = k < 0.25 ? k / 0.25 : 1;
        ctx.globalAlpha = a;
        if (p.size !== lastSize) {
          lastSize = p.size;
          ctx.font = '900 ' + p.size + 'px system-ui, -apple-system, Segoe UI, sans-serif';
        }
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
      }
      ctx.restore();
    }
  }

  /* ---------- Luz volumétrica en espacio de pantalla + Bloom HDR + FX de velocidad ---------- */
  function drawScreenPost(ctx, G, V, T, WM, cw, ch, dpr, qScale) {
    if (!G || !G.world || !G.P) return;
    const calm = !!opts.calm || !!(REDUCED && REDUCED.matches);
    const bio = BIOMES[G.missionId] || BIOMES.escuela;
    const scTheme = G.world.scenes && G.world.scenes[G.tramo] ? G.world.scenes[G.tramo].theme : G.missionId;
    const activeBio = BIOMES[scTheme] || bio;
    const P = G.P;
    const k = Math.hypot(WM.a, WM.b) || 1;

    syncFxGradCtx(ctx);
    // 1) Rayos volumétricos y motas atmosféricas
    if (opts.volumetrics && qScale >= 0.68 && !G.room) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      const rayCount = qScale >= 0.9 ? 4 : 2;
      const swayBase = calm ? 0 : Math.sin(T * 0.24) * cw * 0.035;
      const camX = G.cam ? G.cam.x : 0, camY = G.cam ? G.cam.y : 0;
      const skew = ch * activeBio.angle, alto = ch * 0.92;
      /* V116.3 · Los haces eran paralelogramos de orilla dura y se leían como bandas sobre un vidrio; además, al dar la
         vuelta la fase, saltaban de una orilla a la otra. Ahora son un haz de orilla suave que se apaga antes de cruzar. */
      for (let i = 0; i < rayCount; i++) {
        const phase = ((i * 0.27 + 0.08 + camX * 0.00018) % 1 + 1) % 1, fin = Math.min(1, Math.min(phase, 1 - phase) / 0.14);
        const haz = hazSprite(i % 2 ? activeBio.ray2 : activeBio.ray, activeBio.mist);
        if (!haz || fin <= 0.01) continue;
        const x0 = cw * (phase * 1.24 - 0.12) + swayBase * (i % 2 ? 1 : -0.7), ancho = cw * (0.04 + (i % 2) * 0.028) * 3.4;
        ctx.globalAlpha = haz.a * fin;
        ctx.setTransform(1, 0, skew / alto, 1, x0, 0);
        ctx.drawImage(haz.cv, -ancho / 2, -20, ancho, alto + 20);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // Motas de polvo / polen / estrellas / chispas según bioma (parallax suave)
      if (!calm && qScale >= 0.78) {
        const motes = qScale >= 0.98 ? 12 : 8;   // V116.3: 22 puntos claros a la vez ensuciaban el cuadro
        const isSpace = scTheme === 'espacial';
        const isMetro = scTheme === 'metro_l3';
        ctx.fillStyle = activeBio.mote;
        for (let i = 0; i < motes; i++) {
          const sx = (((i * 197.3 + T * (isSpace ? 26 : 14 + (i % 4) * 5) - camX * (isSpace ? 0.16 : 0.32)) % cw) + cw) % cw;
          const sy = (((i * 113.7 + T * (isSpace ? 4 : 8 + (i % 3) * 4) - camY * (isSpace ? 0.14 : 0.26) + Math.sin(T * 1.4 + i) * (isSpace ? 6 : 18)) % ch) + ch) % ch;
          const pulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(T * (isSpace ? 3.6 : isMetro ? 4.4 : 2.2) + i * 1.7));
          ctx.globalAlpha = pulse * (isSpace ? 0.68 : 0.55);
          {   // V116.3: sin las crucecitas de la misión Espacial, que caían sobre las rocas
            const rad = (1.1 + (i % 3) * 0.65) * Math.min(2.2, dpr * 0.75);
            ctx.beginPath();
            ctx.arc(sx, sy, rad, 0, TAU);
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    // 2) Resplandor (bloom) de Sofía, cristales, poderes, proyectiles, jefes y puntos de control
    /* V116.1.1 · Cada luz se suma directo en su sitio. Antes todas se pintaban en un lienzo a 1/4 de resolución, se
       suavizaban y ese lienzo se sumaba a la pantalla ENTERA: por 10–30 luces pequeñas se mezclaban 8,3 millones de
       píxeles en 4K (1 millón en teléfono), casi todos vacíos; era el efecto más caro del juego. Las luces ya son
       degradados suaves, así que el suavizado no añadía nada. `1.85 - 0.6 * a` da la intensidad que salía de aquella
       mezcla (el suavizado al 85 % encima del original). */
    if (opts.bloom && qScale >= 0.72) {
      const mix = opts.quality === '4k' ? 0.62 : 0.52;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'medium';
      const light = (wx, wy, r, color, a) => glowDot(ctx, WM.a * wx + WM.c * wy + WM.e, WM.b * wx + WM.d * wy + WM.f, r * k, color, a * mix * (1.85 - 0.6 * a));

      // Jugadora (aura activa / jetpack / linterna)
      const pRad = (P.supernova || P.hyperBlox || P.fiestaTapatia || P.mareaPoseidon) ? 74 : (P.dashT > 0 || P.jetpack) ? 58 : 34;
      const pCol = P.supernova ? '#ffe266' : P.hyperBlox ? '#ffd35a' : P.fiestaTapatia ? '#d29bff' : P.mareaPoseidon ? '#5be2ff' : (P.dashT > 0 || P.jetpack) ? '#63f2ff' : '#ffd89a';
      light(P.x, P.y - 4, pRad, pCol, (P.dashT > 0 || P.supernova || P.hyperBlox || P.jetpack) ? 0.52 : 0.16);

      // Cristales, poderes, llaves e ítems visibles (máx. 28 para mantener 60fps sólidos en 4K)
      let litCount = 0;
      for (const pk of G.world.pickups || []) {
        if (pk.got || pk.x < V.x1 - 30 || pk.x > V.x2 + 30 || pk.y < V.y1 - 30 || pk.y > V.y2 + 30) continue;
        if (litCount++ >= 28) break;
        const col = pk.type === 'gem' ? activeBio.gem
          : pk.type === 'key' || pk.type === 'item' ? '#ffe066'
          : pk.power === 'shield' ? '#6befff'
          : pk.power === 'magnet' ? '#ff82e2' : '#ff7b89';
        light(pk.x, pk.y, pk.type === 'item' ? 48 : pk.type === 'gem' ? 28 : 38, col, pk.type === 'gem' ? 0.34 : 0.46);
      }

      // Proyectiles brillantes
      for (const sh of G.world.shots || []) {
        if (sh.x < V.x1 - 30 || sh.x > V.x2 + 30 || sh.y < V.y1 - 30 || sh.y > V.y2 + 30) continue;
        const col = sh.reflected ? '#7ef5ff' : sh.kind === 'tide' ? '#8ef5ff' : sh.skin === 'robot_centinela' ? '#ff4a5a' : sh.skin === 'emperador_marciano' ? '#ff62eb' : sh.kind === 'plasma' ? '#c89eff' : '#ffb85a';
        light(sh.x, sh.y, sh.reflected ? 40 : 32, col, sh.reflected ? 0.62 : 0.48);
      }

      // Jefes activos
      for (const f of G.world.foes || []) {
        if (f.dead || !f.isBoss || (f.region && G.region && f.region !== G.region) || f.x < V.x1 - 80 || f.x > V.x2 + 80 || f.y < V.y1 - 80 || f.y > V.y2 + 80) continue;
        const rage = f.enraged || f.state === 'windup' || f.state === 'aim';
        light(f.x, f.y - (f.h || 40) * 0.45, (f.w || 54) * 1.45, BOSS_GLOW[f.kind] || '#ffd35a', rage ? 0.55 : 0.32);
      }

      // Checkpoints y portales
      for (const cp of G.world.checkpoints || []) {
        if (cp.x < V.x1 - 40 || cp.x > V.x2 + 40 || cp.y < V.y1 - 40 || cp.y > V.y2 + 40) continue;
        light(cp.x, cp.y - 22, 42, cp.on ? '#7effb2' : '#ffd86b', cp.on ? 0.4 : 0.2);
      }
      ctx.restore();
    }

    // 3) Líneas de velocidad + Viñeta de peligro con 1 vida
    /* V116.1 · En dash y a gran velocidad las líneas son las de la V65 (drawPremiumAmbient en render.js: bordes,
       hacia atrás del movimiento). Estas radiales se dibujaban encima a la vez; ahora quedan solo con la Supernova. */
    if (!calm) {
      if (P.supernova) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = 'lighter';
        const intensity = 0.32;
        ctx.strokeStyle = 'rgba(255, 224, 112, ' + intensity + ')';
        ctx.lineWidth = Math.max(1.5, dpr * 1.4);
        const cx = cw * 0.5, cy = ch * 0.5, R = Math.hypot(cw, ch) * 0.55;
        ctx.beginPath();
        for (let i = 0; i < 18; i++) {
          const ang = (i / 18) * TAU + (Math.floor(T * 18) % 5) * 0.13;
          const r0 = R * (0.64 + (i % 3) * 0.08);
          const r1 = R * 1.05;
          ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
          ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        }
        ctx.stroke();
        ctx.restore();
      }
      if (G.run && G.run.lives === 1 && !P.dead && G.state === 'playing') {
        const beat = 0.5 + 0.5 * Math.sin(T * 5.2);
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const dKey = cw + '|' + ch;
        if (_fxGrads.dangerKey !== dKey || !_fxGrads.danger) {
          _fxGrads.dangerKey = dKey;
          const gr = ctx.createRadialGradient(cw * 0.5, ch * 0.5, Math.min(cw, ch) * 0.32, cw * 0.5, ch * 0.5, Math.hypot(cw, ch) * 0.56);
          gr.addColorStop(0, 'rgba(255, 40, 64, 0)');
          gr.addColorStop(1, 'rgba(220, 22, 48, 0.28)');
          _fxGrads.danger = gr;
        }
        ctx.globalAlpha = 0.5 + beat * 0.5;
        const LZ = NS.Lienzo && NS.Lienzo.procesador ? NS.Lienzo : null;
        if (LZ) {   // V116.4: un degradado a pantalla completa por cuadro costaba más que el fondo; se pinta una vez y solo se copia donde tiñe
          if (!_fxGrads.peligro || _fxGrads.peligro.clave !== dKey) {
            const c = root.document.createElement('canvas'); c.width = cw; c.height = ch;
            const x = c.getContext('2d'); x.fillStyle = _fxGrads.danger; x.fillRect(0, 0, cw, ch);
            _fxGrads.peligro = { clave: dKey, l: LZ.recorta(c) };
          }
          for (const q of _fxGrads.peligro.l) LZ.dibuja.call(ctx, q.c, q.x, q.y);
        } else {
          ctx.fillStyle = _fxGrads.danger;
          ctx.fillRect(0, 0, cw, ch);
        }
        ctx.restore();
      }
    }
  }

  /* ---------- Post-proceso cinematográfico 4K para La Calzada (Chase) ---------- */
  function drawChasePost(ctx, S, L, T, fxQ) {
    if (!opts.volumetrics && !opts.bloom) return;
    if (fxQ < 0.6) return;
    syncFxGradCtx(ctx);
    const calm = !!opts.calm || !!(REDUCED && REDUCED.matches);
    const P = S.P;
    ctx.save();
    // Reflejos especulares del asfalto bajo los vehículos + cono de faro de la moto de Sofía
    if (opts.bloom) {
      ctx.globalCompositeOperation = 'lighter';
      const px = L.sx(P.x), py = L.laneY(P.ly) + 18 * L.k * L.laneS(P.ly) - (P.z || 0) * L.k * 0.55;
      // Cono de faro delantero sobre la calzada (gradiente en espacio unitario)
      const bIdx = P.boostT > 0 ? 1 : 0;
      if (!_fxGrads.chaseCone[bIdx]) {
        const cg = ctx.createLinearGradient(0, 0, 300, 0), tono = bIdx ? 'rgba(130, 240, 255, ' : 'rgba(255, 242, 185, ';
        for (const [o, a] of [[0, 0.13], [0.35, 0.06], [1, 0]]) cg.addColorStop(o, tono + a + ')');
        _fxGrads.chaseCone[bIdx] = cg;
      }
      // V116.2 · El haz nace en el faro de la moto (antes empezaba separado de ella) y abre con tres conos encimados: la
      // orilla se ve suave en vez de un trapecio gris. De día apenas se nota; de noche ya lo pone vehicleLights.
      const u = NS.Chase ? NS.Chase.TUNE.busLen / 145 : 0.54, night = NS.ChaseScene ? NS.ChaseScene.light().night : 0;
      ctx.save();
      ctx.translate(px, py + 8 * L.k * L.laneS(P.ly));
      ctx.scale(L.k * L.laneS(P.ly), L.k * L.laneS(P.ly));
      ctx.translate(43 * u, -65 * u);
      ctx.globalAlpha = 1 - 0.5 * Math.min(1, night);
      ctx.fillStyle = _fxGrads.chaseCone[bIdx];
      for (const e of [1, 0.68, 0.38]) {
        ctx.beginPath(); ctx.moveTo(0, -2.5); ctx.lineTo(300, -30 * e + 4); ctx.lineTo(300, 44 * e + 4); ctx.lineTo(0, 2.5); ctx.closePath(); ctx.fill();
      }
      ctx.restore();

      // Halo de escape con Nitro y destellos especulares en el asfalto
      if (P.boostT > 0) {
        glowDot(ctx, px - 58 * L.k, py - 24 * L.k, 86 * L.k, '#5be7ff', 0.52);
        glowDot(ctx, px + 36 * L.k, py - 18 * L.k, 28 * L.k, '#fff4c2', 0.42);
      }
      if (!calm && (P.v > 760 || P.boostT > 0)) {
        const spAlpha = P.boostT > 0 ? 0.24 : 0.12;
        ctx.strokeStyle = P.boostT > 0 ? 'rgba(130, 242, 255, ' + spAlpha + ')' : 'rgba(255, 224, 152, ' + spAlpha + ')';
        ctx.lineWidth = Math.max(1.5, 2 * L.k);
        for (let i = 0; i < 4; i++) {
          const sx0 = px - (42 + i * 38) * L.k - ((T * 420 + i * 67) % (120 * L.k));
          const sy0 = py + (i % 2 ? 4 : -4) * L.k;
          ctx.beginPath();
          ctx.moveTo(sx0, sy0);
          ctx.lineTo(sx0 - 52 * L.k, sy0);
          ctx.stroke();
        }
      }
    }
    // Rayos de sol urbanos en la parte superior del horizonte
    if (opts.volumetrics && !calm) {
      ctx.globalCompositeOperation = 'lighter';
      const crKey = L.H + '|' + L.far;
      if (_fxGrads.chaseRayKey !== crKey || !_fxGrads.chaseRay) {
        _fxGrads.chaseRayKey = crKey;
        const gr = ctx.createLinearGradient(0, 0, L.H * 0.25, L.far * 1.15);
        gr.addColorStop(0, 'rgba(255, 224, 155, 0.08)');
        gr.addColorStop(1, 'rgba(255, 224, 155, 0)');
        _fxGrads.chaseRay = gr;
      }
      ctx.fillStyle = _fxGrads.chaseRay;
      for (let i = 0; i < 3; i++) {
        const x0 = L.W * (0.2 + i * 0.32) + Math.sin(T * 0.35 + i) * 28;
        ctx.save();
        ctx.translate(x0, 0);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(L.W * 0.08, 0);
        ctx.lineTo(L.H * 0.35, L.far * 1.15);
        ctx.lineTo(L.H * 0.14, L.far * 1.15);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /* ---------- Post-proceso cinematográfico 4K para Pista de Cross ---------- */
  function drawCrossPost(ctx, S, W, H, pal, T, fxQual) {
    if ((!opts.volumetrics && !opts.bloom) || fxQual < 0.6) return;
    syncFxGradCtx(ctx);
    const calm = !!opts.calm || !!(REDUCED && REDUCED.matches);
    const P = S.P;
    ctx.save();
    // Rayos dorados y motas de polvo de la sierra jalisciense
    if (opts.volumetrics) {
      ctx.globalCompositeOperation = 'lighter';
      /* V116.3 · Mismo haz de orilla suave que en la ciudad: aquí también eran bandas de orilla dura sobre el cielo. De noche no
         hay (la luz sale de los reflectores del parque y del volcán, no del cielo). */
      const haz = pal.floodlights ? null : hazSprite('rgba(255, 222, 154, 0.10)', 'rgba(255, 190, 120, 0.05)');
      if (haz) {
        ctx.globalAlpha = haz.a;
        const alto = H * 0.8, ancho = W * 0.20;
        for (let i = 0; i < 3; i++) {
          ctx.save();
          ctx.transform(1, 0, 0.36, 1, W * (0.16 + i * 0.27) + (calm ? 0 : Math.sin(T * 0.28 + i) * 22), 0);
          ctx.drawImage(haz.cv, -ancho / 2, -20, ancho, alto + 20);
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      }
      /* V116.3 · Catorce puntos crema pegados al vidrio: sobre el cielo pintado se leían como mugre en la pantalla. Quedan
         con «Adornos dibujados»; el polvo de verdad lo levantan las llantas. */
      if (opts.adornos && !calm && fxQual >= 0.78) {
        const camX = S.cam ? S.cam.x : 0;
        ctx.fillStyle = pal.floodlights ? '#b9ccff' : '#ffe3a3';
        for (let i = 0; i < 14; i++) {
          const mx = (((i * 211.7 + T * 18 - camX * 0.22) % W) + W) % W;
          const my = (((i * 97.3 + Math.sin(T * 1.5 + i) * 14) % (H * 0.75)) + H * 0.75) % (H * 0.75);
          ctx.globalAlpha = 0.2 + 0.3 * (0.5 + 0.5 * Math.sin(T * 2.1 + i));
          ctx.beginPath();
          ctx.arc(mx, my, 1.3 + (i % 3) * 0.5, 0, TAU);
          ctx.fill();
        }
      }
    }
    // Halo de nitro en aire o suelo + contraste sutil en bordes
    if (opts.bloom && P && (P.nitroT > 0 || P.boostT > 0)) {
      ctx.globalCompositeOperation = 'lighter';
      const xnKey = W + '|' + H;
      if (_fxGrads.crossNitroKey !== xnKey || !_fxGrads.crossNitro) {
        _fxGrads.crossNitroKey = xnKey;
        const gr = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.25, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.56);
        gr.addColorStop(0, 'rgba(92, 232, 255, 0)');
        gr.addColorStop(1, 'rgba(92, 232, 255, 0.16)');
        _fxGrads.crossNitro = gr;
      }
      ctx.fillStyle = _fxGrads.crossNitro;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  NS.NextGenFX = {
    setOptions,
    recordGhost,
    drawGhosts,
    drawWaterCaustics,
    drawWorldOverlay,
    drawScreenPost,
    drawChasePost,
    drawCrossPost,
    emitPopup,
    emitRipple,
    emitBurst
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
