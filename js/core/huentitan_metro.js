/* ¡Se me fue el camión! — V60.16.0 · Barranca de Huentitán & Metro Línea 3 (Sistemas Interactivos)
 * Módulo puro (sin DOM) y determinista que enriquece los niveles de:
 *   1) BARRANCA DE HUENTITÁN (`bg === 'barranca'` / `id === 'barranca_verde'`):
 *      - Miradores de la Barranca (3 puestos panorámicos con telescopio y banderín)
 *      - Pitayas Silvestres (6 frutos luminosos del cañón: curan o dan cristales)
 *      - Tótems de Eco del Cañón (3 campanas de sendero: aturden enemigos cercanos 2.5 s)
 *      - Corrientes Térmicas Ascendentes (3 columnas de aire/hojas que impulsan al saltar)
 *      - ¡MODO ESPÍRITU DE LA BARRANCA! (9 s al llegar a 100: aura esmeralda, imán 185 u, ×2 PTS, dash 2 HP)
 *   2) METRO LÍNEA 3 · MI TREN (`bg === 'metro'` / `id === 'metro'`):
 *      - Torniquetes Mi Movilidad (5 accesos electrónicos que recargan dash aéreo)
 *      - Palancas de Señal Ferroviaria (3 semáforos: aturden enemigos 2.6 s + suman +3 s al reloj de contrarreloj)
 *      - Boletos Dorados Exprés (5 tarjetas luminosas sobre bandas/tirolesas)
 *      - Muelles de Andén (3 trampolines amarillos para alcanzar refugios y atajos)
 *      - ¡MODO TREN EXPRÉS L3! (9 s al llegar a 100: aura cian eléctrica, imán 190 u, ×2 PTS, dash 2 HP)
 */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  const SPECIAL_DURATION = 9.0;
  const STREAK_WINDOW = 5.0;

  function safePlats(W, si) {
    const sc = W.scenes[si];
    if (!sc) return [];
    const y0 = sc.startY || 0, y1 = sc.endY || (y0 + 900);
    // V64.2: ni las vías del metro (ahí pasa el tren) ni el techo del tren (solo existe mientras pasa).
    const list = W.platforms.filter((p) => p.scene === si && p.region === 'main' && !p.hazard && !p.crumble && !p.belt &&
      p.metro !== 'track' && p.metro !== 'roof' && (p.x2 - p.x1) >= 70 && p.y > y0 + 60 && p.y < y1 - 80);
    list.sort((a, b) => a.y - b.y || a.x1 - b.x1);
    return list;
  }

  /* V64.2: «recarga el dash aéreo». Antes se ponía P.airDash = true, que la física no lee (usa P.airDashes): los
     torniquetes, muelles, miradores y térmicas no recargaban nada. Ahora devuelven los dashes de un salto. */
  function refillAirDash(P) {
    const max = (NS.CONFIG && NS.CONFIG.phys && NS.CONFIG.phys.airDashes) || 1;
    P.airDashes = Math.max(P.airDashes || 0, max);
  }

  function pickAt(list, idx, fallbackX, fallbackY) {
    if (!list.length) return { x: fallbackX, y: fallbackY };
    const p = list[idx % list.length];
    return { x: Math.round((p.x1 + p.x2) * 0.5), y: p.y, plat: p };
  }

  function build(W) {
    const barranca = {
      scenes: [],
      miradores: [],
      pitayas: [],
      totems: [],
      thermals: [],
      birds: [],
      airCapsules: [],
      fauna: [],   // V116 mariposas, ardillas y ranas del lago (ambiente, no estorban)
      miradoresFound: 0,
      pitayasGot: 0,
      totemsRung: 0,
      thermalsUsed: 0,
      charge: 0,
      spiritT: 0,
      streak: 0,
      streakT: 0,
      maxStreak: 0,
      bonusPts: 0
    };
    const metro = {
      scenes: [],
      turnstiles: [],
      signals: [],
      tickets: [],
      springs: [],
      turnstilesPassed: 0,
      signalsFlipped: 0,
      ticketsGot: 0,
      springsUsed: 0,
      charge: 0,
      expressT: 0,
      streak: 0,
      streakT: 0,
      maxStreak: 0,
      bonusPts: 0
    };

    if (!W || !W.scenes) return { barranca, metro, active: false };

    W.scenes.forEach((sc, si) => {
      const isBarranca = sc.bg === 'barranca' || sc.id === 'barranca_verde';
      const isMetro = sc.bg === 'metro' || sc.id === 'metro';
      if (!isBarranca && !isMetro) return;

      const plats = safePlats(W, si);
      const x0 = sc.x0 || 0, x1 = x0 + (sc.drawW || 600);
      const y0 = sc.startY || 0, y1 = sc.endY || (y0 + 960);
      const midX = Math.round((x0 + x1) * 0.5);
      const h = y1 - y0;
      const n = Math.max(1, plats.length);

      if (isBarranca) {
        barranca.scenes.push(si);
        // 3 Miradores panorámicos repartidos arriba, medio y abajo del cañón
        [0.16, 0.48, 0.78].forEach((f, k) => {
          const pt = pickAt(plats, Math.floor(f * (n - 1)), midX + (k - 1) * 140, y0 + h * f);
          barranca.miradores.push({ id: `mir_${si}_${k}`, scene: si, x: pt.x, y: pt.y, visited: false, pulse: k * 1.4 });
        });
        // 6 Pitayas silvestres luminosas
        for (let k = 0; k < 6; k++) {
          const f = (k + 0.5) / 6;
          const pt = pickAt(plats, Math.floor(f * (n - 1)), midX + ((k % 2 ? 1 : -1) * 110), y0 + h * f);
          const offX = (k % 2 === 0 ? -24 : 24);
          barranca.pitayas.push({ id: `pit_${si}_${k}`, scene: si, x: pt.x + offX, y: pt.y - 28, got: false, phase: k * 0.9 });
        }
        // 3 Tótems de eco del cañón
        [0.28, 0.58, 0.84].forEach((f, k) => {
          const pt = pickAt(plats, Math.floor(f * (n - 1)), midX - (k - 1) * 120, y0 + h * f);
          barranca.totems.push({ id: `tot_${si}_${k}`, scene: si, x: pt.x + 28, y: pt.y, cd: 0, hitCount: 0, waveT: 0 });
        });
        // 3 Corrientes térmicas ascendentes
        [0.36, 0.64, 0.88].forEach((f, k) => {
          const pt = pickAt(plats, Math.floor(f * (n - 1)), midX + (k - 1) * 130, y0 + h * f);
          barranca.thermals.push({ id: `thm_${si}_${k}`, scene: si, x: pt.x - 26, y: pt.y, h: 115, cd: 0, phase: k * 1.7 });
        });
        // Aves ambientales planeando en la barranca (V116: bandada más nutrida)
        for (let k = 0; k < 9; k++) {
          barranca.birds.push({ scene: si, x: x0 + 50 + k * 95, y: y0 + 90 + (k % 4) * 190, vx: (k % 2 ? 1 : -1) * (26 + k * 5), phase: k * 1.1 });
        }
        // V116 · Fauna del cañón: mariposas entre las flores, ardillas en las repisas
        // y ranas en la orilla del lago. Solo ambiente: no colisionan ni dan puntos.
        for (let k = 0; k < 12; k++) {
          const pt = pickAt(plats, Math.floor(((k + 0.5) / 12) * (n - 1)), midX, y0 + h * (k + 0.5) / 12);
          barranca.fauna.push({ kind: 'mariposa', scene: si, x: pt.x + (k % 2 ? 46 : -46), y: pt.y - 54, baseX: pt.x + (k % 2 ? 46 : -46), baseY: pt.y - 54, phase: k * 1.37, hue: k % 4 });
        }
        for (let k = 0; k < 4; k++) {
          const pt = pickAt(plats, Math.floor(((k + 0.3) / 4) * (n - 1)), midX, y0 + h * (k + 0.3) / 4);
          barranca.fauna.push({ kind: 'ardilla', scene: si, x: pt.x - 30, y: pt.y, x1: pt.x - 70, x2: pt.x + 70, dir: k % 2 ? 1 : -1, phase: k * 2.1, flee: 0 });
        }
        for (let k = 0; k < 3; k++) {
          barranca.fauna.push({ kind: 'rana', scene: si, x: x0 + 70 + k * 70, y: y1 - 42, baseY: y1 - 42, phase: k * 1.9, hop: 0 });
        }
        // Cápsulas de aire ascendente
        [0.22, 0.52, 0.80].forEach((f, k) => {
          const pt = pickAt(plats, Math.floor(f * (n - 1)), midX + (k % 2 ? 90 : -90), y0 + h * f);
          barranca.airCapsules.push({ id: `air_${si}_${k}`, scene: si, x: pt.x + (k === 1 ? -40 : 40), y: pt.y - 68, cd: 0, phase: k * 1.3 });
        });
      }

      if (isMetro) {
        metro.scenes.push(si);
        // V64.2: el mapa de la Línea 3 trae sus puestos a mano (`map.metro.hm`): ya no caen sobre la caja, las púas o los
        // vagones de la vía muerta, y los muelles quedan bajo los andenes de la cochera (para escapar del tren de maniobras).
        const hand = sc.map && sc.map.metro && sc.map.metro.hm;
        if (hand) {
          const S = sc.scale || 1, X = (v) => x0 + v * S, Y = (v) => y0 + v * S;
          (hand.turnstiles || []).forEach(([x, y], k) => metro.turnstiles.push({ id: `trn_${si}_${k}`, scene: si, x: X(x), y: Y(y), passed: false, glow: 0 }));
          (hand.signals || []).forEach(([x, y], k) => metro.signals.push({ id: `sig_${si}_${k}`, scene: si, x: X(x), y: Y(y), flipped: false, cd: 0, waveT: 0 }));
          (hand.tickets || []).forEach(([x, y], k) => metro.tickets.push({ id: `tkt_${si}_${k}`, scene: si, x: X(x), y: Y(y), got: false, phase: k * 1.05 }));
          (hand.springs || []).forEach(([x, y], k) => metro.springs.push({ id: `spr_${si}_${k}`, scene: si, x: X(x), y: Y(y), cd: 0, bounceT: 0 }));
          return;
        }
        // 5 Torniquetes Mi Movilidad
        for (let k = 0; k < 5; k++) {
          const f = (k + 0.6) / 5.6;
          const pt = pickAt(plats, Math.floor(f * (n - 1)), midX + (k % 2 ? 90 : -90), y0 + h * f);
          metro.turnstiles.push({ id: `trn_${si}_${k}`, scene: si, x: pt.x, y: pt.y, passed: false, glow: 0 });
        }
        // 3 Palancas de señal ferroviaria
        [0.24, 0.54, 0.80].forEach((f, k) => {
          const pt = pickAt(plats, Math.floor(f * (n - 1)), midX - (k - 1) * 95, y0 + h * f);
          metro.signals.push({ id: `sig_${si}_${k}`, scene: si, x: pt.x + 24, y: pt.y, flipped: false, cd: 0, waveT: 0 });
        });
        // 5 Boletos dorados exprés
        for (let k = 0; k < 5; k++) {
          const f = (k + 0.4) / 5.2;
          const pt = pickAt(plats, Math.floor(f * (n - 1)), midX + (k % 2 ? -80 : 80), y0 + h * f);
          metro.tickets.push({ id: `tkt_${si}_${k}`, scene: si, x: pt.x - 20, y: pt.y - 32, got: false, phase: k * 1.05 });
        }
        // 3 Muelles de andén
        [0.34, 0.64, 0.86].forEach((f, k) => {
          const pt = pickAt(plats, Math.floor(f * (n - 1)), midX + (k - 1) * 85, y0 + h * f);
          metro.springs.push({ id: `spr_${si}_${k}`, scene: si, x: pt.x - 28, y: pt.y, cd: 0, bounceT: 0 });
        });
      }
    });

    return {
      barranca,
      metro,
      active: barranca.scenes.length > 0 || metro.scenes.length > 0
    };
  }

  function addStreak(st, pts, chargeDelta, run, P, kind, ctx) {
    st.streak = Math.min(5, st.streak + 1);
    st.streakT = STREAK_WINDOW;
    if (st.streak > st.maxStreak) st.maxStreak = st.streak;
    const isSpecial = kind === 'barranca' ? st.spiritT > 0 : st.expressT > 0;
    const mult = isSpecial ? 2 : 1;
    const gained = pts * st.streak * mult;
    st.bonusPts += gained;
    if (run) run.score += gained;
    if (!isSpecial) {
      st.charge = Math.min(100, st.charge + chargeDelta);
      if (st.charge >= 100) {
        st.charge = 0;
        if (kind === 'barranca') {
          st.spiritT = SPECIAL_DURATION;
          if (P) P.espirituBarranca = true;
          ctx.emit('sfx', { name: 'expressStart' });
          ctx.message('barrancaSpirit', '🌿 ¡ESPÍRITU DE LA BARRANCA! PUNTOS ×2 · IMÁN Y DASH POTENCIADO', 4, 2.8);
          ctx.burst(P.x, P.y - 20, '#5ef29b', 18, 200);
        } else {
          st.expressT = SPECIAL_DURATION;
          if (P) P.trenExpres = true;
          ctx.emit('sfx', { name: 'expressStart' });
          ctx.message('metroExpress', '🚇 ¡MODO TREN EXPRÉS L3! PUNTOS ×2 · IMÁN Y DASH POTENCIADO', 4, 2.8);
          ctx.burst(P.x, P.y - 20, '#4be6ff', 18, 210);
        }
      }
    }
    return gained;
  }

  function stunNearbyFoes(W, si, x, y, radius, dur, color, ctx) {
    let hit = 0;
    for (const f of W.foes) {
      if (f.dead || f.scene !== si) continue;
      if (Math.hypot(f.x - x, f.y - y) <= radius) {
        f.stunT = Math.max(f.stunT || 0, dur);
        ctx.burst(f.x, f.y - 16, color, 8, 120);
        hit++;
      }
    }
    if (W.shots && W.shots.length) {
      W.shots = W.shots.filter((sh) => Math.hypot(sh.x - x, sh.y - y) > radius);
    }
    return hit;
  }

  function step(HM, G, dt, inp, ctx) {
    if (!HM || !HM.active || !G || !G.P || !G.world || G.room) return;
    const P = G.P, W = G.world, run = G.run, si = G.tramo;
    const attack = P.kickT > 0 || P.dashT > 0 || P.drop;

    // --- 1. BARRANCA DE HUENTITÁN ---
    const B = HM.barranca;
    if (B.streakT > 0) { B.streakT = Math.max(0, B.streakT - dt); if (B.streakT <= 0) B.streak = 0; }
    if (B.spiritT > 0) {
      B.spiritT = Math.max(0, B.spiritT - dt);
      P.espirituBarranca = B.spiritT > 0;
      if (P.espirituBarranca) {
        for (const pk of W.pickups) {
          if (pk.got || pk.type !== 'gem' || pk.scene !== si) continue;
          const dx = P.x - pk.x, dy = (P.y - 20) - pk.y, d = Math.hypot(dx, dy);
          if (d > 4 && d < 185) { pk.x += (dx / d) * 320 * dt; pk.y += (dy / d) * 320 * dt; }
        }
      }
    } else P.espirituBarranca = false;

    if (B.scenes.includes(si)) {
      const sc = W.scenes[si];
      const bx0 = sc.x0 || 0, bx1 = bx0 + (sc.drawW || 800);
      // V116 · Fauna: mariposas que revolotean, ardillas que corretean y huyen de
      // Sofía sin estorbar, ranas que saltan en la orilla del lago.
      for (const f of B.fauna) {
        if (f.scene !== si) continue;
        f.phase += dt * (f.kind === 'mariposa' ? 9 : 5);
        if (f.kind === 'mariposa') {
          f.x = f.baseX + Math.sin(f.phase * 0.37) * 42;
          f.y = f.baseY + Math.sin(f.phase * 0.83) * 16;
        } else if (f.kind === 'ardilla') {
          const near = Math.abs(P.x - f.x) < 90 && Math.abs(P.y - f.y) < 60;
          f.flee = near ? 1 : Math.max(0, f.flee - dt * 0.7);
          if (near) f.dir = P.x < f.x ? 1 : -1;
          f.x += f.dir * (f.flee > 0 ? 150 : 34) * dt;
          if (f.x < f.x1) { f.x = f.x1; f.dir = 1; }
          if (f.x > f.x2) { f.x = f.x2; f.dir = -1; }
        } else if (f.kind === 'rana') {
          f.hop = Math.max(0, f.hop - dt);
          if (f.hop <= 0 && Math.sin(f.phase * 0.5) > 0.985) f.hop = 0.42;
          const k = f.hop > 0 ? Math.sin((0.42 - f.hop) / 0.42 * Math.PI) : 0;
          f.y = f.baseY - k * 26;
        }
      }
      // Aves planeando
      for (const b of B.birds) {
        if (b.scene !== si) continue;
        b.x += b.vx * dt;
        b.phase += dt * 4;
        if (b.x < bx0 - 40) b.x = bx1 + 35;
        if (b.x > bx1 + 40) b.x = bx0 - 35;
      }
      // Miradores
      for (const m of B.miradores) {
        if (m.scene !== si) continue;
        m.pulse += dt * 3;
        if (!m.visited && Math.abs(P.x - m.x) < 34 && Math.abs(P.y - m.y) < 42) {
          m.visited = true;
          B.miradoresFound++;
          refillAirDash(P);
          if (run) run.gems += 2;
          const pts = addStreak(B, 220, 28, run, P, 'barranca', ctx);
          ctx.emit('sfx', { name: 'miradorPing' });
          ctx.burst(m.x, m.y - 28, '#7ef59e', 12, 160);
          ctx.message('mirador', `🔭 MIRADOR DE HUENTITÁN · +${pts} PTS`, 2, 1.8);
        }
      }
      // Pitayas silvestres
      for (const pit of B.pitayas) {
        if (pit.scene !== si || pit.got) continue;
        pit.phase += dt * 3.2;
        if (Math.hypot(P.x - pit.x, (P.y - 22) - pit.y) < 30) {
          pit.got = true;
          B.pitayasGot++;
          if (run) {
            if (run.lives < run.maxLives) { run.lives++; ctx.message('pitayaHeal', '🌵 PITAYA SILVESTRE · +1 ♥', 2, 1.6); }
            else { run.gems += 3; }
          }
          const pts = addStreak(B, 160, 18, run, P, 'barranca', ctx);
          ctx.emit('sfx', { name: 'pitayaPop' });
          ctx.burst(pit.x, pit.y, '#ff5f87', 10, 140);
          if (!run || run.lives >= run.maxLives) ctx.message('pitaya', `🌵 PITAYA +3 ◆ · +${pts} PTS`, 1, 1.4);
        }
      }
      // Tótems de eco
      for (const t of B.totems) {
        if (t.scene !== si) continue;
        if (t.cd > 0) t.cd = Math.max(0, t.cd - dt);
        if (t.waveT > 0) t.waveT = Math.max(0, t.waveT - dt);
        if (t.cd <= 0 && attack && Math.abs(P.x - t.x) < 46 && Math.abs(P.y - t.y) < 44) {
          t.cd = 4.0;
          t.waveT = 0.7;
          if (t.hitCount === 0) B.totemsRung++;
          t.hitCount++;
          if (run) run.gems += 2;
          const nHit = stunNearbyFoes(W, si, t.x, t.y - 20, 290, 2.5, '#7ef59e', ctx);
          const pts = addStreak(B, 250, 26, run, P, 'barranca', ctx);
          ctx.emit('sfx', { name: 'canyonEcho' });
          ctx.burst(t.x, t.y - 24, '#a6ffd0', 14, 180);
          ctx.message('totem', `🔔 ECO DEL CAÑÓN${nHit ? ` (${nHit} ATURDIDOS)` : ''} · +${pts} PTS`, 2, 1.9);
        }
      }
      // Corrientes térmicas ascendentes (solo al saltar / mantener salto para no alterar rutas grabadas)
      for (const th of B.thermals) {
        if (th.scene !== si) continue;
        th.phase += dt * 4;
        if (th.cd > 0) th.cd = Math.max(0, th.cd - dt);
        if (inp && inp.jumpHeld && Math.abs(P.x - th.x) < 34 && P.y <= th.y + 8 && P.y >= th.y - th.h) {
          P.vy = Math.min(P.vy, -320);
        }
        if (th.cd <= 0 && (P.vy < 0 || (inp && inp.jumpHeld)) && Math.abs(P.x - th.x) < 30 && P.y <= th.y + 8 && P.y >= th.y - th.h) {
          th.cd = 0.45;
          B.thermalsUsed++;
          P.vy = Math.min(P.vy, -660);
          P.ground = null;
          refillAirDash(P);
          ctx.emit('sfx', { name: 'bounce' });
          ctx.burst(th.x, P.y, '#c4ff9e', 8, 130);
        }
      }
      // Cápsulas de aire ascendente
      if (B.airCapsules) {
        for (const ac of B.airCapsules) {
          if (ac.scene !== si) continue;
          ac.phase += dt * 3.5;
          if (ac.cd > 0) { ac.cd = Math.max(0, ac.cd - dt); continue; }
          if (Math.hypot(P.x - ac.x, (P.y - 20) - ac.y) < 32) {
            ac.cd = 4.5;
            P.vy = Math.min(P.vy, -560);
            P.ground = null;
            refillAirDash(P);
            const pts = addStreak(B, 140, 16, run, P, 'barranca', ctx);
            ctx.emit('sfx', { name: 'bounce' });
            ctx.burst(ac.x, ac.y, '#7ef59e', 14, 160);
            ctx.message('airCapsule', `🫧 CORRIENTE DE CAÑÓN · +${pts} PTS`, 1.4, 1.5);
          }
        }
      }
    }

    // --- 2. METRO LÍNEA 3 (MI TREN) ---
    const M = HM.metro;
    if (M.streakT > 0) { M.streakT = Math.max(0, M.streakT - dt); if (M.streakT <= 0) M.streak = 0; }
    if (M.expressT > 0) {
      M.expressT = Math.max(0, M.expressT - dt);
      P.trenExpres = M.expressT > 0;
      if (P.trenExpres) {
        for (const pk of W.pickups) {
          if (pk.got || pk.type !== 'gem' || pk.scene !== si) continue;
          const dx = P.x - pk.x, dy = (P.y - 20) - pk.y, d = Math.hypot(dx, dy);
          if (d > 4 && d < 190) { pk.x += (dx / d) * 340 * dt; pk.y += (dy / d) * 340 * dt; }
        }
      }
    } else P.trenExpres = false;

    if (M.scenes.includes(si)) {
      // Torniquetes Mi Movilidad
      for (const trn of M.turnstiles) {
        if (trn.scene !== si) continue;
        if (trn.glow > 0) trn.glow = Math.max(0, trn.glow - dt);
        if (!trn.passed && Math.abs(P.x - trn.x) < 30 && Math.abs(P.y - trn.y) < 38) {
          trn.passed = true;
          trn.glow = 1.2;
          M.turnstilesPassed++;
          refillAirDash(P);
          if (run) run.gems += 2;
          const pts = addStreak(M, 190, 22, run, P, 'metro', ctx);
          ctx.emit('sfx', { name: 'turnstileBeep' });
          ctx.burst(trn.x, trn.y - 20, '#4ef2ff', 10, 145);
          ctx.message('turnstile', `🎫 TORNIQUETE MI MOVILIDAD · +${pts} PTS`, 2, 1.5);
        }
      }
      // Palancas de señal ferroviaria
      for (const sig of M.signals) {
        if (sig.scene !== si) continue;
        if (sig.cd > 0) sig.cd = Math.max(0, sig.cd - dt);
        if (sig.waveT > 0) sig.waveT = Math.max(0, sig.waveT - dt);
        if (sig.cd <= 0 && attack && Math.abs(P.x - sig.x) < 46 && Math.abs(P.y - sig.y) < 44) {
          sig.cd = 4.2;
          sig.waveT = 0.7;
          // V64.2: el «+3 s» nunca se sumaba (leía `tLeft`, que el contrato no tiene: lleva `t` transcurrido). Ahora
          // descuenta 3 s del reloj del contrarreloj de ESTE tramo, y solo la primera vez que se activa cada señal
          // (antes, con la recarga de 4,2 s se podían sacar cristales y tiempo sin fin parada junto a la señal).
          const first = !sig.flipped;
          if (first) { sig.flipped = true; M.signalsFlipped++; }
          const c = run && run.contract;
          const plus = first && !!c && !!c.main && c.main.type === 'contrarreloj' && !c.mainDone && !c.failed && c.scene === si;
          if (plus) c.t = Math.max(0, c.t - 3);
          if (run && first) run.gems += 2;
          const nHit = stunNearbyFoes(W, si, sig.x, sig.y - 20, 300, 2.6, '#58e8ff', ctx);
          // V69: la señal en verde retrasa el tren cercano: +2 s de verde a la vía en verde más próxima.
          let greenPlus = false;
          if (W.metro) {
            const tr = W.metro.trains.filter((h) => h.scene === si && h.state === 'green')
              .sort((a, b) => Math.abs(a.y - sig.y) - Math.abs(b.y - sig.y))[0];
            if (tr && Math.abs(tr.y - sig.y) < 520) { tr.dur += 2; greenPlus = true; }
          }
          const pts = first ? addStreak(M, 260, 28, run, P, 'metro', ctx) : 0;
          ctx.emit('sfx', { name: 'signalSwitch' });
          ctx.burst(sig.x, sig.y - 26, '#7ef5ff', 14, 185);
          ctx.message('signal', `🚦 SEÑAL L3 EN VERDE${greenPlus ? ' · TREN RETRASADO +2 s' : ''}${plus ? ' (+3 s)' : ''}${nHit ? ` · ${nHit} ATURDIDOS` : ''}${pts ? ` · +${pts} PTS` : ''}`, 2, 1.9);
        }
      }
      // Boletos dorados exprés
      for (const tkt of M.tickets) {
        if (tkt.scene !== si || tkt.got) continue;
        tkt.phase += dt * 3.4;
        if (Math.hypot(P.x - tkt.x, (P.y - 22) - tkt.y) < 30) {
          tkt.got = true;
          M.ticketsGot++;
          if (run) run.gems += 2;
          const pts = addStreak(M, 160, 18, run, P, 'metro', ctx);
          ctx.emit('sfx', { name: 'gem' });
          ctx.burst(tkt.x, tkt.y, '#ffd85e', 10, 140);
          ctx.message('ticket', `💳 BOLETO EXPRÉS L3 · +${pts} PTS`, 1, 1.4);
        }
      }
      // Muelles de andén: al pisarlos (o caer encima) lanzan hacia arriba (≈ 175 u: de la cochera a sus andenes).
      // V64.2: antes comparaban el CENTRO de Sofía con el piso (|P.y − y| < 22): de pie queda a 31 u, así que nunca
      // rebotaban. Ahora cuentan los pies sobre el muelle. El impulso es fijo: desde la vía muerta no alcanza la vía 1.
      for (const spr of M.springs) {
        if (spr.scene !== si) continue;
        if (spr.cd > 0) spr.cd = Math.max(0, spr.cd - dt);
        if (spr.bounceT > 0) spr.bounceT = Math.max(0, spr.bounceT - dt);
        const foot = P.y + P.h / 2;
        if (spr.cd <= 0 && !P.dead && P.vy >= 0 && Math.abs(P.x - spr.x) < 22 && foot > spr.y - 14 && foot < spr.y + 3) {
          spr.cd = 0.45;
          spr.bounceT = 0.3;
          M.springsUsed++;
          P.vy = Math.min(P.vy, -700);
          P.noCut = true;
          P.ground = null;
          refillAirDash(P);
          ctx.emit('sfx', { name: 'bounce' });
          ctx.burst(spr.x, spr.y - 6, '#ffe066', 8, 130);
        }
      }
    }
  }

  /** V64.2 · Metro L3: saltar un tren o surfearlo también suma a la racha y carga el MODO TREN EXPRÉS. */
  function metroBonus(HM, G, pts, charge, ctx) {
    if (!HM || !HM.metro || !HM.metro.scenes.includes(G.tramo)) return 0;
    return addStreak(HM.metro, pts, charge, G.run, G.P, 'metro', ctx);
  }

  function summarize(HM, mode) {
    if (!HM) return null;
    if (mode === 'huentitan') {
      const B = HM.barranca;
      const totM = Math.max(1, B.miradores.length), totP = Math.max(1, B.pitayas.length), totT = Math.max(1, B.totems.length);
      const ratio = (B.miradoresFound / totM) * 0.4 + (B.pitayasGot / totP) * 0.35 + (B.totemsRung / totT) * 0.25;
      const rank = ratio >= 0.8 ? 'S' : ratio >= 0.55 ? 'A' : ratio >= 0.3 ? 'B' : 'C';
      const bonusBank = Math.max(4, B.miradoresFound * 3 + B.pitayasGot * 2 + B.totemsRung * 3 + (rank === 'S' ? 8 : rank === 'A' ? 5 : 2));
      return {
        mode: 'huentitan',
        miradores: B.miradoresFound, miradoresTotal: B.miradores.length,
        pitayas: B.pitayasGot, pitayasTotal: B.pitayas.length,
        totems: B.totemsRung, totemsTotal: B.totems.length,
        maxStreak: B.maxStreak, bonusPts: B.bonusPts, rank, bonusBank
      };
    }
    if (mode === 'metro_l3') {
      const M = HM.metro;
      const totTr = Math.max(1, M.turnstiles.length), totS = Math.max(1, M.signals.length), totTk = Math.max(1, M.tickets.length);
      const ratio = (M.turnstilesPassed / totTr) * 0.4 + (M.signalsFlipped / totS) * 0.3 + (M.ticketsGot / totTk) * 0.3;
      const rank = ratio >= 0.8 ? 'S' : ratio >= 0.55 ? 'A' : ratio >= 0.3 ? 'B' : 'C';
      const bonusBank = Math.max(4, M.turnstilesPassed * 2 + M.signalsFlipped * 3 + M.ticketsGot * 2 + (rank === 'S' ? 8 : rank === 'A' ? 5 : 2));
      return {
        mode: 'metro_l3',
        turnstiles: M.turnstilesPassed, turnstilesTotal: M.turnstiles.length,
        signals: M.signalsFlipped, signalsTotal: M.signals.length,
        tickets: M.ticketsGot, ticketsTotal: M.tickets.length,
        maxStreak: M.maxStreak, bonusPts: M.bonusPts, rank, bonusBank
      };
    }
    return null;
  }

  function applyVictory(save, sum) {
    if (!save || !sum) return 0;
    const key = sum.mode === 'huentitan' ? 'huentitan' : 'metroL3';
    const rec = save[key] || (save[key] = { bestRank: '', runs: 0, bestPts: 0 });
    rec.runs = (rec.runs | 0) + 1;
    if ((sum.bonusPts | 0) > (rec.bestPts | 0)) rec.bestPts = sum.bonusPts | 0;
    const order = { S: 4, A: 3, B: 2, C: 1 };
    if ((order[sum.rank] || 0) > (order[rec.bestRank] || 0)) rec.bestRank = sum.rank;
    save.bank = (save.bank | 0) + (sum.bonusBank | 0);
    return sum.bonusBank | 0;
  }

  NS.HuentitanMetro = { build, step, summarize, applyVictory, metroBonus };
})(typeof globalThis !== 'undefined' ? globalThis : window);
