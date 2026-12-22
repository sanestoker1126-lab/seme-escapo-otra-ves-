/* ¡Se me fue el camión! — EL ESPACIO · LUNA HUECA: SISTEMA ORBITAL (V60.10.0 · lógica pura sin DOM).
   Aislado exclusivamente a la misión `espacial` (Luna Hueca); no altera la geometría de plataformas,
   ni las colisiones de otros mundos, ni el contrato principal del Emperador Marciano.

   Dinámicas espaciales:
   · Propulsor Jetpack Lunar: combustible 0..100 (recarga en suelo +85/s, +45 por aro, +35 por célula,
     infinito en MODO SUPERNOVA). Se activa en el aire manteniendo SALTAR en descenso (physics.js).
   · Células Solares (6): núcleos de plasma sobre cornisas de Luna Hueca. Cargan el Módulo de Regreso,
     recargan combustible, otorgan cristales y energía Supernova.
   · Aros de Impulso Gravitacional (8): anillos de plasma en zonas abiertas; impulsan hacia arriba,
     recargan dash aéreo + combustible, encadenan Racha Orbital (×1..×5) y cargan Supernova.
   · Antenas Satelitales (4): balizas con radar que al golpear/tocar transmiten señal a la Tierra,
     dan escudo o corazón de apoyo y recargan Supernova.
   · Meteoritos Estelares: lluvia dinámica anunciada (aviso luminoso de 1,15 s); esquívalos o
     ¡patea / usa dash para desviarlos en el aire y ganar bono de cristales, puntos y Supernova!
   · MODO SUPERNOVA (9 s al llegar a 100): aura estelar, jetpack infinito, imán de cristales,
     +20 % velocidad, ×2 puntos y golpe/dash potenciado (2 HP). */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  const SUPERNOVA_MAX = 100;
  const SUPERNOVA_DUR = 9.0;
  const STREAK_TTL = 7.2;
  const FUEL_MAX = 100;

  const CELL_NAMES = [
    'CÉLULA DEL CRÁTER',
    'NÚCLEO ORBITAL',
    'PLASMA LUNAR',
    'REACTOR DEL SILENCIO',
    'BATERÍA DE LA FOSA',
    'NÚCLEO DEL MÓDULO'
  ];

  const SAT_NAMES = [
    'ANTENA APOLO',
    'SATÉLITE GUADALAJARA',
    'BALIZA LUNAR',
    'ENLACE TIERRA'
  ];

  function isEspacialWorld(W) {
    return !!(W && W.scenes && W.scenes.length && W.scenes[0] && W.scenes[0].id === 'espacial');
  }

  function build(W) {
    if (!isEspacialWorld(W)) return null;
    const sc = W.scenes[0];
    const startPlat = W.platforms.find((p) => p.scene === 0 && p.start);
    const startX = startPlat ? (startPlat.startX ?? (startPlat.x1 + startPlat.x2) / 2) : -780;
    const startY = startPlat ? startPlat.y : 276;

    const plats = W.platforms
      .filter((p) => p.scene === 0 && p.region === 'main' && !p.drop && p.w >= 120 && p.y >= startY && p.y < sc.endY - 120)
      .sort((a, b) => a.y - b.y || a.x1 - b.x1);

    // 1) 6 Células Solares repartidas de arriba hacia abajo (la primera visible cerca del inicio)
    const cells = [];
    const totalCells = 6;
    const cellBands = [0.02, 0.19, 0.37, 0.55, 0.73, 0.90];
    const usedPlatIds = new Set();

    for (let i = 0; i < totalCells; i++) {
      const targetY = startY + (sc.endY - startY - 260) * cellBands[i];
      let best = null, bestD = Infinity;
      for (const pl of plats) {
        if (usedPlatIds.has(pl.id)) continue;
        // La primera célula va cerca del inicio para que el jugador la vea inmediatamente
        if (i === 0 && pl.start) { best = pl; bestD = 0; break; }
        const d = Math.abs(pl.y - targetY);
        if (d < bestD) { bestD = d; best = pl; }
      }
      if (!best) continue;
      usedPlatIds.add(best.id);
      const cx = best.start
        ? Math.min(best.x2 - 36, startX + 130)
        : (best.x1 + best.x2) / 2;
      cells.push({
        id: 'cell_' + (i + 1),
        index: i,
        name: CELL_NAMES[i] || ('CÉLULA ' + (i + 1)),
        x: Math.round(cx),
        y: Math.round(best.y),
        collected: false,
        pulse: i * 1.1
      });
    }

    // 2) 8 Aros de Impulso Gravitacional en zonas abiertas sobre/entre plataformas
    const boostRings = [];
    const ringBands = [0.06, 0.16, 0.28, 0.41, 0.53, 0.65, 0.78, 0.88];
    for (let i = 0; i < ringBands.length; i++) {
      const targetY = startY + (sc.endY - startY - 280) * ringBands[i];
      let best = null, bestD = Infinity;
      for (const pl of plats) {
        const d = Math.abs(pl.y - targetY);
        if (d < bestD) { bestD = d; best = pl; }
      }
      if (!best) continue;
      const side = i % 2 === 0 ? 1 : -1;
      const rawX = i === 0
        ? Math.min(sc.x0 + sc.drawW - 90, best.x2 + 65)
        : (best.x1 + best.x2) / 2 + side * Math.min(130, best.w * 0.42);
      const rx = Math.max(sc.x0 + 70, Math.min(sc.x0 + sc.drawW - 70, rawX));
      const ry = Math.max(startY - 40, best.y - 82);
      boostRings.push({
        id: 'ring_' + (i + 1),
        index: i,
        x: Math.round(rx),
        y: Math.round(ry),
        r: 29,
        used: false,
        cooldown: 0,
        phase: i * 0.85
      });
    }

    // 3) 4 Antenas Satelitales en plataformas anchas
    const satellites = [];
    const satBands = [0.24, 0.47, 0.68, 0.84];
    for (let i = 0; i < satBands.length; i++) {
      const targetY = startY + (sc.endY - startY - 280) * satBands[i];
      let best = null, bestD = Infinity;
      for (const pl of plats) {
        if (usedPlatIds.has(pl.id) || pl.w < 170) continue;
        const d = Math.abs(pl.y - targetY);
        if (d < bestD) { bestD = d; best = pl; }
      }
      if (!best) continue;
      usedPlatIds.add(best.id);
      const sx = best.x1 + best.w * (i % 2 === 0 ? 0.32 : 0.68);
      satellites.push({
        id: 'sat_' + (i + 1),
        index: i,
        name: SAT_NAMES[i] || ('ANTENA ' + (i + 1)),
        x: Math.round(sx),
        y: Math.round(best.y),
        active: false,
        pulse: i * 1.4,
        reward: i % 2 === 0 ? 'shield' : 'heart'
      });
    }

    // 4) Placas Lunares de Impulso (súper salto + combustible)
    const lunarPads = [];
    for (const band of [0.30, 0.60, 0.80]) {
      const targetY = startY + (sc.endY - startY - 280) * band;
      let best = null, bestD = Infinity;
      for (const pl of plats) {
        if (pl.w < 140) continue;
        const d = Math.abs(pl.y - targetY);
        if (d < bestD) { bestD = d; best = pl; }
      }
      if (best) {
        lunarPads.push({
          id: 'lpad_' + lunarPads.length,
          x: Math.round(best.x1 + best.w * 0.5),
          y: Math.round(best.y),
          cd: 0,
          pulse: lunarPads.length * 1.2
        });
      }
    }

    // 5) Campos de Gravedad Cero (Zero-G Gravity Wells): sustentación suave y recarga táctica
    const gravWells = [];
    for (const band of [0.14, 0.34, 0.52, 0.70, 0.86]) {
      const targetY = startY + (sc.endY - startY - 260) * band;
      let best = null, bestD = Infinity;
      for (const pl of plats) {
        const d = Math.abs(pl.y - targetY);
        if (d < bestD) { bestD = d; best = pl; }
      }
      if (!best) continue;
      const side = gravWells.length % 2 === 0 ? -1 : 1;
      const gx = Math.max(sc.x0 + 95, Math.min(sc.x0 + sc.drawW - 95, (best.x1 + best.x2) / 2 + side * Math.min(150, best.w * 0.45)));
      const gy = Math.max(startY - 30, best.y - 108);
      gravWells.push({
        id: 'gwell_' + gravWells.length,
        x: Math.round(gx),
        y: Math.round(gy),
        r: 68,
        cd: 0,
        phase: gravWells.length * 1.35
      });
    }

    return {
      cells,
      boostRings,
      satellites,
      lunarPads,
      gravWells,
      meteors: [],
      shockwaves: [],
      zapLines: [],
      meteorTimer: 5.5,
      meteorSeq: 0,
      cellsGot: 0,
      ringsHit: 0,
      satsActive: 0,
      meteorsParried: 0,
      fuel: FUEL_MAX,
      fuelMax: FUEL_MAX,
      jetpackOn: false,
      jetpackSfxCD: 0,
      streak: 0,
      maxStreak: 0,
      streakT: 0,
      droneCount: 0,
      dronePhase: 0,
      droneFireCD: 0,
      supernova: 0,
      supernovaMax: SUPERNOVA_MAX,
      supernovaT: 0,
      supernovaCount: 0,
      score: 0,
      t: 0,
      bannerMsg: '',
      bannerT: 0,
      bannerColor: '#38f2ff'
    };
  }

  function addStreak(E, n = 1) {
    E.streak = Math.min(5, (E.streak || 0) + n);
    if (E.streak > E.maxStreak) E.maxStreak = E.streak;
    E.streakT = STREAK_TTL;
    return Math.max(1, E.streak);
  }

  function addSupernova(E, amount, emit) {
    if (!E) return false;
    if (E.supernovaT > 0) {
      E.supernovaT = Math.min(SUPERNOVA_DUR + 2.5, E.supernovaT + amount * 0.03);
      return false;
    }
    E.supernova = Math.min(SUPERNOVA_MAX, (E.supernova || 0) + amount);
    if (E.supernova >= SUPERNOVA_MAX) {
      E.supernova = 0;
      E.supernovaT = SUPERNOVA_DUR;
      E.supernovaCount = (E.supernovaCount || 0) + 1;
      E.fuel = FUEL_MAX;
      E.bannerMsg = '★ MODO SUPERNOVA · JETPACK INFINITO ×2 ★';
      E.bannerT = 2.5;
      E.bannerColor = '#ffd84d';
      if (emit) emit('espacialSupernova', { count: E.supernovaCount });
      return true;
    }
    return false;
  }

  function grantPoints(G, E, basePts, extraGems = 0) {
    const mult = Math.max(1, E.streak || 1) * (E.supernovaT > 0 ? 2 : 1);
    const pts = Math.round(basePts * mult);
    E.score += pts;
    if (G && G.run) {
      G.run.score = (G.run.score || 0) + pts;
      if (extraGems > 0) G.run.gems = (G.run.gems || 0) + extraGems;
    }
    return pts;
  }

  function onFoeDefeated(G, foe, emit) {
    const E = G && G.run && G.run.espacialOrbital;
    if (!E || G.activeSecret) return;
    addStreak(E, 1);
    E.fuel = Math.min(FUEL_MAX, E.fuel + 22);
    addSupernova(E, foe && foe.boss ? 45 : 18, emit);
  }

  function isSupernova(G) {
    const E = G && G.run && G.run.espacialOrbital;
    return !!(E && E.supernovaT > 0 && !G.activeSecret);
  }

  function speedMul(G) { return isSupernova(G) ? 1.2 : 1; }
  function dashDamage(G) { return isSupernova(G) ? 2 : 1; }

  function spawnMeteor(E, P, W) {
    const sc = W.scenes[0];
    E.meteorSeq += 1;
    // Trayectoria determinista cruzando por delante del jugador (sin caer sobre el spawn)
    const dir = (E.meteorSeq % 2 === 0) ? -1 : 1;
    const offsetX = dir * (150 + ((E.meteorSeq * 67) % 120));
    const targetX = Math.max(sc.x0 + 80, Math.min(sc.x0 + sc.drawW - 80, P.x + (P.face || 1) * 90 + (dir * 55)));
    const targetY = P.y - 18;
    const startX = targetX - offsetX;
    const startY = targetY - 260;
    const dx = targetX - startX, dy = targetY - startY;
    const len = Math.hypot(dx, dy) || 1;
    const speed = 340;
    E.meteors.push({
      id: 'met_' + E.meteorSeq,
      warnT: 1.15,
      x: startX,
      y: startY,
      startX,
      startY,
      targetX,
      targetY,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed,
      r: 17,
      life: 2.3,
      parried: false,
      hitPlayer: false
    });
  }

  function step(G, dt, emit) {
    const E = G && G.run && G.run.espacialOrbital;
    if (!E || !G.P || !G.world || G.activeSecret) return;
    const P = G.P, W = G.world;
    E.t += dt;

    if (E.bannerT > 0) E.bannerT = Math.max(0, E.bannerT - dt);
    if (E.jetpackSfxCD > 0) E.jetpackSfxCD = Math.max(0, E.jetpackSfxCD - dt);
    if (E.streakT > 0) {
      E.streakT = Math.max(0, E.streakT - dt);
      if (E.streakT === 0) E.streak = 0;
    }

    // Recarga de combustible Jetpack en suelo o Supernova
    if (E.supernovaT > 0) {
      E.supernovaT = Math.max(0, E.supernovaT - dt);
      E.fuel = FUEL_MAX;
      // Imán de cristales en modo Supernova
      for (const pk of W.pickups) {
        if (pk.got || pk.type !== 'gem' || pk.region !== 'main') continue;
        const dx = P.x - pk.x, dy = P.y - pk.y;
        const d = Math.hypot(dx, dy);
        if (d > 1 && d < 190) {
          const pull = Math.min(d, 380 * dt);
          pk.x += (dx / d) * pull;
          pk.y += (dy / d) * pull;
        }
      }
    } else if (P.ground || P.climb || P.hang || P.zip) {
      E.fuel = Math.min(FUEL_MAX, E.fuel + 85 * dt);
    } else if (!P.jetpack) {
      E.fuel = Math.min(FUEL_MAX, E.fuel + 10 * dt);
    }

    E.jetpackOn = !!P.jetpack;
    if (P.jetpack && E.supernovaT <= 0) {
      E.fuel = Math.max(0, E.fuel - 44 * dt);
    }
    P.jetpackFuel = E.fuel;
    P.supernova = E.supernovaT > 0;

    if (E.jetpackOn && E.jetpackSfxCD <= 0) {
      E.jetpackSfxCD = 0.22;
      if (emit) emit('espacialJetpack', { fuel: E.fuel });
    }

    const px = P.x, py = P.y;
    const attacking = P.kickT > 0 || P.dashT > 0;

    // 1) Células Solares
    for (const cell of E.cells) {
      cell.pulse += dt * 3.1;
      if (cell.collected) continue;
      const dist = Math.hypot(px - cell.x, py - (cell.y - 26));
      if (dist < (attacking ? 66 : 44)) {
        cell.collected = true;
        E.cellsGot += 1;
        addStreak(E, 1);
        E.fuel = Math.min(FUEL_MAX, E.fuel + 35);
        const pts = grantPoints(G, E, 300, 2);
        addSupernova(E, 30, emit);
        E.bannerMsg = E.cellsGot >= E.cells.length
          ? '★ MÓDULO DE REGRESO AL 100% · +' + pts + ' ★'
          : '⚡ ' + cell.name + ' (' + E.cellsGot + '/' + E.cells.length + ') · +' + pts;
        E.bannerT = 2.0;
        E.bannerColor = '#4ef7b8';
        if (emit) emit('espacialCell', { cell, count: E.cellsGot, total: E.cells.length, pts });
      }
    }

    // 2) Aros de Impulso Gravitacional
    for (const ring of E.boostRings) {
      ring.phase += dt * 3.6;
      if (ring.cooldown > 0) ring.cooldown = Math.max(0, ring.cooldown - dt);
      const dist = Math.hypot(px - ring.x, py - ring.y);
      if (ring.cooldown <= 0 && dist < ring.r + 24) {
        ring.cooldown = 1.6;
        const first = !ring.used;
        if (first) { ring.used = true; E.ringsHit += 1; }
        addStreak(E, 1);
        if (!P.ground && (P.jetpack || P.vy < 45)) P.vy = Math.min(P.vy, -290);
        P.airTopFoot = P.y + (P.h || 62) / 2;
        P.airDashes = Math.max(P.airDashes || 0, 1);
        E.fuel = Math.min(FUEL_MAX, E.fuel + 45);
        const pts = grantPoints(G, E, first ? 150 : 50, first ? 1 : 0);
        addSupernova(E, first ? 22 : 8, emit);
        if (first) {
          E.bannerMsg = '◎ IMPULSO GRAVITACIONAL ×' + E.streak + ' · +' + pts;
          E.bannerT = 1.4;
          E.bannerColor = '#56e6ff';
        }
        if (emit) emit('espacialRing', { ring, first, streak: E.streak, pts });
      }
    }

    // 3) Antenas Satelitales
    for (const sat of E.satellites) {
      sat.pulse += dt * 2.5;
      if (sat.active) continue;
      const dist = Math.hypot(px - sat.x, py - (sat.y - 30));
      if (dist < (attacking ? 72 : 44)) {
        sat.active = true;
        E.satsActive += 1;
        addStreak(E, 1);
        E.fuel = Math.min(FUEL_MAX, E.fuel + 35);
        const pts = grantPoints(G, E, 250, 2);
        addSupernova(E, 25, emit);
        let gift = 'ESCUDO';
        if (sat.reward === 'heart' && P.hp < P.maxHp) {
          P.hp = Math.min(P.maxHp, P.hp + 1);
          gift = '+1 CORAZÓN';
        } else {
          P.shield = Math.max(P.shield || 0, 1);
          gift = 'ESCUDO ORBITAL';
        }
        E.bannerMsg = '📡 ' + sat.name + ' · ' + gift + ' · +' + pts;
        E.bannerT = 2.0;
        E.bannerColor = '#b78bff';
        if (emit) emit('espacialSat', { sat, gift, pts });
      }
    }

    // 4) Meteoritos Estelares (aviso luminoso + desvío con patada/dash/Supernova)
    // V70 momento · Emperador en fase II: los meteoritos caen más seguido (6,2→3,4 s) con el mismo aviso
    // luminoso de 1,15 s; nunca sobre la arena estrecha del jefe (guardia de distancia + fin de tramo).
    const emperor = W.foes.find((f) => f.isBoss && f.skin === 'emperador_marciano' && !f.dead);
    const emperorPhase2 = !!(emperor && emperor.enraged);
    const nearArena = emperor && Math.hypot(P.x - emperor.x, P.y - emperor.y) < 460;
    if (E.t > 5.0 && P.y > 380 && P.y < W.scenes[0].endY - 260 && E.meteors.length < 2 && !nearArena) {
      E.meteorTimer -= dt;
      if (E.meteorTimer <= 0) {
        spawnMeteor(E, P, W);
        E.meteorTimer = emperorPhase2 ? 3.4 : 6.2;
      }
    }
    let mw = 0;
    for (let i = 0; i < E.meteors.length; i++) {
      const m = E.meteors[i];
      if (m.warnT > 0) {
        m.warnT = Math.max(0, m.warnT - dt);
        E.meteors[mw++] = m;
        continue;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= dt;

      if (!m.parried && !m.hitPlayer) {
        const dist = Math.hypot(px - m.x, py - m.y);
        if ((attacking || E.supernovaT > 0) && dist < m.r + 52) {
          m.parried = true;
          m.vx = -m.vx * 1.4;
          m.vy = -Math.abs(m.vy) * 1.3;
          m.life = Math.min(m.life, 0.35);
          E.meteorsParried += 1;
          addStreak(E, 1);
          E.fuel = Math.min(FUEL_MAX, E.fuel + 40);
          P.shield = Math.max(P.shield || 0, 1);
          const pts = grantPoints(G, E, 350, 3);
          addSupernova(E, 35, emit);
          E.shockwaves = E.shockwaves || [];
          E.shockwaves.push({ x: m.x, y: m.y, r: 250, t: 0, life: 0.48, color: '#56f2ff' });
          if (W.foes) {
            for (let fi = 0; fi < W.foes.length; fi++) {
              const f = W.foes[fi];
              if (!f || f.dead || f.isBoss || f.boss || f.region !== 'main') continue;
              if (Math.hypot(f.x - m.x, f.y - m.y) <= 250) {
                f.hp = Math.max(0, (f.hp || 1) - 2);
                f.stunT = Math.max(f.stunT || 0, 1.4);
                if (f.hp <= 0) {
                  f.dead = true;
                  onFoeDefeated(G, f, emit);
                }
              }
            }
          }
          E.bannerMsg = '☄ ONDA PLASMA ×' + E.streak + ' · ESCUDO · +' + pts;
          E.bannerT = 1.8;
          E.bannerColor = '#ffbe4f';
          if (emit) emit('espacialMeteorParry', { meteor: m, pts, shockwave: true });
        }
      }
      if (m.life > 0) E.meteors[mw++] = m;
    }
    E.meteors.length = mw;

    // 5) Placas Lunares de Impulso
    if (E.lunarPads) {
      const foot = py + (P.h || 62) / 2;
      for (const lp of E.lunarPads) {
        lp.pulse += dt * 4;
        if (lp.cd > 0) { lp.cd = Math.max(0, lp.cd - dt); continue; }
        if (Math.abs(px - lp.x) <= 28 && foot >= lp.y - 14 && foot <= lp.y + 12 && P.vy >= -30) {
          lp.cd = 0.5;
          P.vy = -610;
          P.ground = null;
          P.airDashes = Math.max(P.airDashes || 0, 1);
          E.fuel = Math.min(FUEL_MAX, E.fuel + 30);
          addStreak(E, 1);
          const pts = grantPoints(G, E, 120, 1);
          addSupernova(E, 16, emit);
          E.bannerMsg = '🛸 PLACA GRAVITACIONAL · +' + pts;
          E.bannerT = 1.25;
          E.bannerColor = '#7ef5ff';
          if (emit) emit('espacialPad', { pad: lp, pts });
        }
      }
    }

    // 6) Campos de Gravedad Cero (Zero-G Gravity Wells + Warp Slingshot al usar dash/Supernova)
    if (E.gravWells) {
      for (let i = 0; i < E.gravWells.length; i++) {
        const w = E.gravWells[i];
        w.phase += dt * 2.6;
        if (w.cd > 0) w.cd = Math.max(0, w.cd - dt);
        const d = Math.hypot(px - w.x, py - w.y);
        if (d < w.r) {
          if (!P.ground && P.vy > -260) P.vy -= 520 * dt;
          E.fuel = Math.min(FUEL_MAX, E.fuel + 48 * dt);
          if (w.cd <= 0) {
            w.cd = 2.6;
            const warpBurst = P.dashT > 0 || E.supernovaT > 0;
            P.airDashes = Math.max(P.airDashes || 0, warpBurst ? 2 : 1);
            E.fuel = Math.min(FUEL_MAX, E.fuel + (warpBurst ? 36 : 22));
            if (warpBurst) {
              P.vy = Math.min(P.vy, -440);
              E.shockwaves = E.shockwaves || [];
              E.shockwaves.push({ x: px, y: py, r: 195, t: 0, life: 0.42, color: '#7be3ff' });
              if (W.shots && W.shots.length) W.shots = W.shots.filter((sh) => Math.hypot(sh.x - px, sh.y - py) >= 195);
            }
            addStreak(E, 1);
            const pts = grantPoints(G, E, warpBurst ? 180 : 100, 1);
            addSupernova(E, warpBurst ? 20 : 14, emit);
            E.bannerMsg = (warpBurst ? '⚡ IMPULSO WARP ×' : '🌀 POZO GRAVEDAD CERO ×') + E.streak + ' · +' + pts;
            E.bannerT = 1.25;
            E.bannerColor = '#7be3ff';
            if (emit) emit('espacialWell', { well: w, warpBurst, streak: E.streak, pts });
          }
        }
      }
    }

    // 7) Drones Orbitales de Defensa (escalan con la Racha Orbital y disparan rayos sincronizados)
    const wantDrones = E.supernovaT > 0 ? 3 : E.streak >= 4 ? 2 : E.streak >= 2 ? 1 : 0;
    E.droneCount = wantDrones;
    E.dronePhase = (E.dronePhase || 0) + dt * 3.1;
    E.droneFireCD = Math.max(0, (E.droneFireCD || 0) - dt);
    if (wantDrones > 0 && E.droneFireCD <= 0 && W.foes) {
      const targets = [];
      for (let fi = 0; fi < W.foes.length; fi++) {
        const f = W.foes[fi];
        if (!f || f.dead || f.isBoss || f.boss || f.region !== 'main') continue;
        const d = Math.hypot(f.x - px, f.y - py);
        if (d < 195) targets.push({ foe: f, d });
      }
      targets.sort((a, b) => a.d - b.d);
      const maxShots = Math.min(targets.length, wantDrones >= 2 ? 2 : 1);
      if (maxShots > 0) {
        E.droneFireCD = E.supernovaT > 0 ? 0.55 : 0.92;
        E.zapLines = E.zapLines || [];
        for (let si = 0; si < maxShots; si++) {
          const bestF = targets[si].foe;
          const ang = E.dronePhase + (si * Math.PI * 2) / wantDrones;
          const dx = Math.cos(ang) * 32, dy = Math.sin(ang) * 20 - 8;
          E.zapLines.push({ x1: px + dx, y1: py + dy, x2: bestF.x, y2: bestF.y - 18, t: 0, life: 0.24 });
          bestF.hp = Math.max(0, (bestF.hp || 1) - 1);
          bestF.stunT = Math.max(bestF.stunT || 0, 0.75);
          E.fuel = Math.min(FUEL_MAX, E.fuel + 8);
          addSupernova(E, 8, emit);
          if (bestF.hp <= 0) {
            bestF.dead = true;
            onFoeDefeated(G, bestF, emit);
          }
          if (emit) emit('espacialDroneZap', { foe: bestF, drones: wantDrones });
        }
      }
    }

    // Compactación en sitio de ondas de choque y rayos de drones
    if (E.shockwaves && E.shockwaves.length) {
      let sw = 0;
      for (let i = 0; i < E.shockwaves.length; i++) {
        const s = E.shockwaves[i];
        s.t += dt;
        if (s.t < s.life) E.shockwaves[sw++] = s;
      }
      E.shockwaves.length = sw;
    }
    if (E.zapLines && E.zapLines.length) {
      let zw = 0;
      for (let i = 0; i < E.zapLines.length; i++) {
        const z = E.zapLines[i];
        z.t += dt;
        if (z.t < z.life) E.zapLines[zw++] = z;
      }
      E.zapLines.length = zw;
    }

    P.jetpackFuel = E.fuel;
    P.supernova = E.supernovaT > 0;
  }

  function summary(E) {
    if (!E) return null;
    const totalCells = E.cells.length || 1;
    const totalRings = E.boostRings.length || 1;
    const totalSats = E.satellites.length || 1;
    const cellPct = E.cellsGot / totalCells;
    const ringPct = E.ringsHit / totalRings;
    const satPct = E.satsActive / totalSats;
    const meteorBonus = Math.min(1, E.meteorsParried / 2) * 0.12;
    const pct = Math.min(100, Math.round((cellPct * 0.45 + ringPct * 0.25 + satPct * 0.18 + meteorBonus) * 100));
    const rank = pct >= 85 ? 'S' : pct >= 60 ? 'A' : pct >= 35 ? 'B' : 'C';
    const bonusBank = E.cellsGot * 2 + E.ringsHit + E.satsActive * 2 + E.meteorsParried * 3 + (rank === 'S' ? 12 : rank === 'A' ? 6 : 0);
    return {
      pct,
      rank,
      cellsGot: E.cellsGot,
      cellsTotal: E.cells.length,
      ringsHit: E.ringsHit,
      ringsTotal: E.boostRings.length,
      satsActive: E.satsActive,
      satsTotal: E.satellites.length,
      meteorsParried: E.meteorsParried,
      maxStreak: E.maxStreak,
      supernovaCount: E.supernovaCount,
      score: E.score,
      bonusBank
    };
  }

  function applyVictory(save, sum) {
    if (!save || !sum) return 0;
    if (!save.espacialOrbital || typeof save.espacialOrbital !== 'object') {
      save.espacialOrbital = { bestPct: 0, bestCells: 0, bestRings: 0, bestSats: 0, bestMeteors: 0, bestStreak: 0, bestRank: 'C' };
    }
    const o = save.espacialOrbital;
    const rankOrd = { C: 0, B: 1, A: 2, S: 3 };
    if (sum.pct > (o.bestPct || 0)) o.bestPct = sum.pct;
    if (sum.cellsGot > (o.bestCells || 0)) o.bestCells = sum.cellsGot;
    if (sum.ringsHit > (o.bestRings || 0)) o.bestRings = sum.ringsHit;
    if (sum.satsActive > (o.bestSats || 0)) o.bestSats = sum.satsActive;
    if (sum.meteorsParried > (o.bestMeteors || 0)) o.bestMeteors = sum.meteorsParried;
    if (sum.maxStreak > (o.bestStreak || 0)) o.bestStreak = sum.maxStreak;
    if ((rankOrd[sum.rank] || 0) > (rankOrd[o.bestRank] || 0)) o.bestRank = sum.rank;
    const bonus = sum.bonusBank | 0;
    if (bonus > 0) save.bank = (save.bank | 0) + bonus;
    return bonus;
  }

  NS.EspacialOrbital = {
    build,
    step,
    onFoeDefeated,
    isSupernova,
    speedMul,
    dashDamage,
    summary,
    applyVictory,
    isEspacialWorld
  };
})(typeof window !== 'undefined' ? window : globalThis);
