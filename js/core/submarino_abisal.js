/* ¡Se me fue el camión! — MISIÓN 3 · EL SUBMARINO: AVENTURA ABISAL INTERACTIVA (V60.13.0 · lógica pura sin DOM).
   Aislado exclusivamente a `missionId === 'submarino'` (La Isla, La Ciudad Hundida y El Abismo).
   No modifica plataformas, colisiones ni velocidades base de la campaña grabada.

   Dinámicas marinas:
   · Perlas Abisales (9 totales, 3 por tramo): ostras gigantes luminosas (+300 PTS × racha, +2 cristales, +28 Marea).
   · Aros de Corriente Turbo (9 totales, 3 por tramo): aros de burbujas que recargan dash, encadenan Racha Marina
     (×1..×5), otorgan +180 PTS × racha, +1 cristal y +22 carga Marea.
   · Cofres del Tesoro Hundido (6 totales, 2 por tramo): al patearlos/dash revelan +1 ♥ (o +4 cristales),
     +260 PTS × racha y +26 carga Marea.
   · Caracolas Sónicas (6 totales, 2 por tramo): al golpearlas lanzan ondas submarinas que aturden 2,5 s
     a enemigos marinos cercanos (+250 PTS × racha, +2 cristales, +25 carga Marea).
   · ¡MODO MAREA DE POSEIDÓN! (9 s al llegar a 100): aura oceánica dorada/turquesa, imán de cristales (190 u),
     puntuación ×2 y dash potenciado (2 HP). */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  const MAREA_MAX = 100;
  const MAREA_DUR = 9.0;
  const STREAK_TTL = 7.5;

  function isSubmarinoWorld(W) {
    return !!(W && W.scenes && W.scenes.length >= 3 && W.scenes[0] && W.scenes[0].id === 'submarino_isla');
  }

  function build(W) {
    if (!isSubmarinoWorld(W)) return null;

    const pearls = [];
    const rings = [];
    const chests = [];
    const conches = [];
    const vents = [];
    const jellyfish = [];

    for (let sc = 0; sc < W.scenes.length; sc++) {
      const scene = W.scenes[sc];
      const plats = W.platforms
        .filter((p) => p.scene === sc && p.region === 'main' && !p.drop && p.w >= 70 && p.y >= scene.startY + 60 && p.y <= scene.endY - 120)
        .sort((a, b) => a.y - b.y || a.x1 - b.x1);

      const pickPlat = (frac, used) => {
        const targetY = scene.startY + (scene.endY - scene.startY) * frac;
        let best = null, bestD = Infinity;
        for (const pl of plats) {
          if (used && used.has(pl.id)) continue;
          const d = Math.abs(pl.y - targetY);
          if (d < bestD) { bestD = d; best = pl; }
        }
        return best || plats[0] || { x1: scene.x0 + 240, x2: scene.x0 + scene.drawW - 240, y: targetY, w: 220 };
      };

      const used = new Set();

      // 1) 3 Perlas Abisales por tramo (la primera visible al arrancar La Isla)
      const pearlFracs = sc === 0 ? [0.24, 0.56, 0.84] : [0.20, 0.52, 0.82];
      for (let i = 0; i < pearlFracs.length; i++) {
        const pl = pickPlat(pearlFracs[i], used);
        if (pl.id) used.add(pl.id);
        const px = sc === 0 && i === 0
          ? Math.max(pl.x1 + 36, Math.min(pl.x2 - 36, -465 + 140))
          : pl.x1 + pl.w * (i % 2 === 0 ? 0.62 : 0.38);
        pearls.push({
          id: 'pearl_' + sc + '_' + i,
          scene: sc,
          x: Math.round(px),
          y: Math.round(pl.y),
          got: false,
          phase: (sc * 3 + i) * 1.1
        });
      }

      // 2) 3 Aros de Corriente Turbo por tramo
      const ringFracs = sc === 0 ? [0.27, 0.62, 0.88] : [0.28, 0.58, 0.86];
      for (let i = 0; i < ringFracs.length; i++) {
        const ry = sc === 0 && i === 0
          ? 365
          : Math.round(scene.startY + (scene.endY - scene.startY) * ringFracs[i]);
        const rx = sc === 0 && i === 0
          ? -465 + 245
          : Math.round(scene.x0 + scene.drawW * (i === 0 ? 0.32 : i === 1 ? 0.68 : 0.5));
        rings.push({
          id: 'sring_' + sc + '_' + i,
          scene: sc,
          x: rx,
          y: ry,
          r: 28,
          used: false,
          cd: 0,
          phase: (sc * 3 + i) * 0.9
        });
      }

      // 3) 2 Cofres del Tesoro Hundido por tramo
      const chestFracs = sc === 0 ? [0.25, 0.72] : [0.36, 0.74];
      for (let i = 0; i < chestFracs.length; i++) {
        const pl = pickPlat(chestFracs[i]);
        const cx = sc === 0 && i === 0
          ? Math.max(pl.x1 + 34, Math.min(pl.x2 - 34, -465 - 105))
          : pl.x1 + pl.w * (i === 0 ? 0.25 : 0.75);
        chests.push({
          id: 'chest_' + sc + '_' + i,
          scene: sc,
          x: Math.round(cx),
          y: Math.round(pl.y),
          opened: false,
          openAnim: 0
        });
      }

      // 4) 2 Caracolas Sónicas por tramo
      const conchFracs = [0.44, 0.78];
      for (let i = 0; i < conchFracs.length; i++) {
        const pl = pickPlat(conchFracs[i]);
        conches.push({
          id: 'conch_' + sc + '_' + i,
          scene: sc,
          x: Math.round(pl.x1 + pl.w * (i === 0 ? 0.78 : 0.22)),
          y: Math.round(pl.y),
          blown: false,
          waveT: 0,
          waveR: 0
        });
      }

      // 5) Columnas de burbujas / corales bioluminiscentes (en tramos sumergidos 1 y 2)
      if (sc >= 1) {
        for (let k = 0; k < 4; k++) {
          vents.push({
            scene: sc,
            x: Math.round(scene.x0 + 180 + k * ((scene.drawW - 360) / 3)),
            y: Math.round(scene.startY + (scene.endY - scene.startY) * (0.25 + k * 0.2)),
            h: 220 + (k % 2) * 80,
            col: k % 2 === 0 ? '#22d3ee' : '#34d399',
            phase: sc * 4 + k * 1.3
          });
        }
      }
      // 6) Medusas Bioluminiscentes flotantes (impulso suave + Marea)
      for (let j = 0; j < 3; j++) {
        const f = 0.22 + j * 0.28;
        jellyfish.push({
          id: 'jelly_' + sc + '_' + j,
          scene: sc,
          x: Math.round(scene.x0 + scene.drawW * (j === 1 ? 0.65 : j === 0 ? 0.34 : 0.48)),
          baseY: Math.round(scene.startY + (scene.endY - scene.startY) * f),
          y: Math.round(scene.startY + (scene.endY - scene.startY) * f),
          cd: 0,
          phase: sc * 2.1 + j * 1.6
        });
      }
    }

    return {
      pearls,
      rings,
      chests,
      conches,
      vents,
      jellyfish,
      bubbles: [],
      sonarWaves: [],
      sonarCD: 0,
      pearlsGot: 0,
      ringsHit: 0,
      chestsOpened: 0,
      conchesBlown: 0,
      jellyBounces: 0,
      streak: 0,
      maxStreak: 0,
      streakT: 0,
      marea: 0,
      mareaMax: MAREA_MAX,
      mareaT: 0,
      mareaCount: 0,
      score: 0,
      t: 0,
      callout: '',
      calloutT: 0,
      calloutColor: '#56f0ff'
    };
  }

  function addStreak(M, n = 1) {
    M.streak = Math.min(5, (M.streak || 0) + n);
    if (M.streak > M.maxStreak) M.maxStreak = M.streak;
    M.streakT = STREAK_TTL;
    return Math.max(1, M.streak);
  }

  function spawnBubbles(M, x, y, count = 14, col = '#67e8f9') {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count;
      const spd = 45 + (i % 4) * 32;
      M.bubbles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 65,
        r: 3 + (i % 3) * 2,
        col,
        life: 0.9 + (i % 4) * 0.2
      });
    }
    if (M.bubbles.length > 80) M.bubbles.splice(0, M.bubbles.length - 80);
  }

  function addMarea(M, amount, x, y, emit) {
    if (!M) return false;
    if (M.mareaT > 0) {
      M.mareaT = Math.min(MAREA_DUR + 2.5, M.mareaT + amount * 0.03);
      return false;
    }
    M.marea = Math.min(MAREA_MAX, (M.marea || 0) + amount);
    if (M.marea >= MAREA_MAX) {
      M.marea = 0;
      M.mareaT = MAREA_DUR;
      M.mareaCount += 1;
      M.callout = '🔱 ★ ¡MAREA DE POSEIDÓN! IMÁN + GOLPE ×2 ★';
      M.calloutT = 2.5;
      M.calloutColor = '#ffd84d';
      spawnBubbles(M, x, y, 22, '#ffd84d');
      if (emit) emit('subMarea', { count: M.mareaCount });
      return true;
    }
    return false;
  }

  function grantPoints(G, M, basePts, extraGems = 0) {
    const mult = Math.max(1, M.streak || 1) * (M.mareaT > 0 ? 2 : 1);
    const pts = Math.round(basePts * mult);
    M.score += pts;
    if (G && G.run) {
      G.run.score = (G.run.score || 0) + pts;
      if (extraGems > 0) G.run.gems = (G.run.gems || 0) + extraGems;
    }
    return pts;
  }

  function onFoeDefeated(G, foe, emit) {
    const M = G && G.run && G.run.submarinoAbisal;
    if (!M || G.room) return;
    addStreak(M, 1);
    addMarea(M, foe && foe.isBoss ? 50 : 18, foe ? foe.x : G.P.x, foe ? foe.y : G.P.y, emit);
  }

  function step(G, dt, emit) {
    const M = G && G.run && G.run.submarinoAbisal;
    if (!M || !G.P || !G.world || G.room) return;
    const P = G.P, W = G.world;
    M.t += dt;

    if (M.calloutT > 0) M.calloutT = Math.max(0, M.calloutT - dt);
    if (M.streakT > 0) {
      M.streakT = Math.max(0, M.streakT - dt);
      if (M.streakT === 0) M.streak = 0;
    }

    // Modo ¡MAREA DE POSEIDÓN!
    if (M.mareaT > 0) {
      M.mareaT = Math.max(0, M.mareaT - dt);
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
    }

    let bw = 0;
    for (let i = 0; i < M.bubbles.length; i++) {
      const b = M.bubbles[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy -= 45 * dt; b.life -= dt;
      if (b.life > 0) M.bubbles[bw++] = b;
    }
    M.bubbles.length = bw;

    if (M.sonarCD > 0) M.sonarCD = Math.max(0, M.sonarCD - dt);
    const px = P.x, py = P.y;
    const attacking = P.kickT > 0 || P.dashT > 0;

    // Pulso Sonar Bioluminiscente al atacar bajo el agua: atrae cristales, aturde amenazas cercanas y disipa tinta
    if (attacking && M.sonarCD <= 0) {
      M.sonarCD = 1.4;
      M.sonarWaves = M.sonarWaves || [];
      M.sonarWaves.push({ x: px, y: py, r: 16, maxR: 210, t: 0, life: 0.65 });
      P.airDashes = Math.max(P.airDashes || 0, 1);
      for (let i = 0; i < W.pickups.length; i++) {
        const pk = W.pickups[i];
        if (pk.got || pk.type !== 'gem' || pk.region !== 'main') continue;
        const dx = px - pk.x, dy = py - pk.y, d = Math.hypot(dx, dy);
        if (d > 2 && d < 145) {
          pk.x += (dx / d) * Math.min(d, 56);
          pk.y += (dy / d) * Math.min(d, 56);
        }
      }
      if (W.foes) {
        for (let i = 0; i < W.foes.length; i++) {
          const f = W.foes[i];
          if (!f || f.dead || f.isBoss || f.boss || f.region !== 'main') continue;
          if (Math.hypot(f.x - px, f.y - py) < 140) f.stunT = Math.max(f.stunT || 0, 1.2);
        }
      }
      if (W.shots && W.shots.length) {
        W.shots = W.shots.filter((sh) => Math.hypot(sh.x - px, sh.y - py) >= 165);
      }
      if (emit) emit('subSonar', { x: px, y: py });
    }
    if (M.sonarWaves && M.sonarWaves.length) {
      let sw = 0;
      for (let i = 0; i < M.sonarWaves.length; i++) {
        const w = M.sonarWaves[i];
        w.t += dt;
        w.r = 16 + (w.maxR - 16) * (w.t / w.life);
        if (w.t < w.life) M.sonarWaves[sw++] = w;
      }
      M.sonarWaves.length = sw;
    }

    // 1) Perlas Abisales
    for (const pr of M.pearls) {
      pr.phase += dt * 3;
      if (pr.got) continue;
      const dist = Math.hypot(px - pr.x, py - (pr.y - 16));
      if (dist < (attacking ? 66 : 42)) {
        pr.got = true;
        M.pearlsGot += 1;
        addStreak(M, 1);
        P.airDashes = Math.max(P.airDashes || 0, 1);
        const pts = grantPoints(G, M, 300, 2);
        spawnBubbles(M, pr.x, pr.y - 16, 14, '#e0f2fe');
        addMarea(M, 28, pr.x, pr.y - 16, emit);
        M.callout = '🦪 PERLA ABISAL (' + M.pearlsGot + '/' + M.pearls.length + ') · +' + pts;
        M.calloutT = 1.8;
        M.calloutColor = '#bae6fd';
        if (emit) emit('subPearl', { pearl: pr, pts });
      }
    }

    // 2) Aros de Corriente Turbo
    if (M.ringComboT > 0) M.ringComboT = Math.max(0, M.ringComboT - dt);
    else M.ringCombo = 0;
    for (const r of M.rings) {
      r.phase += dt * 3.4;
      if (r.cd > 0) r.cd = Math.max(0, r.cd - dt);
      const dist = Math.hypot(px - r.x, py - r.y);
      if (r.cd <= 0 && dist < r.r + 22) {
        r.cd = 1.6;
        const first = !r.used;
        if (first) { r.used = true; M.ringsHit += 1; }
        addStreak(M, 1);
        M.ringCombo = (M.ringCombo || 0) + 1;
        M.ringComboT = 5.0;
        const turboSurge = M.ringCombo >= 2;
        if (turboSurge) {
          P.shield = true;
          P.airDashes = Math.max(P.airDashes || 0, 2);
        } else {
          P.airDashes = Math.max(P.airDashes || 0, 1);
        }
        const pts = grantPoints(G, M, first ? (turboSurge ? 260 : 180) : 60, first ? 1 : 0);
        spawnBubbles(M, r.x, r.y, turboSurge ? 18 : 12, '#38bdf8');
        addMarea(M, first ? (turboSurge ? 28 : 22) : 8, r.x, r.y, emit);
        if (first) {
          M.callout = turboSurge ? '🔱 TURBO ABISAL + ESCUDO ×' + M.streak + ' · +' + pts : '🫧 CORRIENTE TURBO ×' + M.streak + ' · +' + pts;
          M.calloutT = 1.5;
          M.calloutColor = '#38bdf8';
        }
        if (emit) emit('subRing', { ring: r, first, turboSurge, pts });
      }
    }

    // 3) Cofres del Tesoro Hundido
    for (const ch of M.chests) {
      if (ch.opened) { ch.openAnim = Math.min(1, ch.openAnim + dt * 5); continue; }
      const dist = Math.hypot(px - ch.x, py - (ch.y - 16));
      if (attacking && dist < 68) {
        ch.opened = true;
        M.chestsOpened += 1;
        addStreak(M, 1);
        const pts = grantPoints(G, M, 260, 2);
        spawnBubbles(M, ch.x, ch.y - 18, 16, '#ffd84d');
        let gift = '+4 CRISTALES';
        if (P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + 1); gift = '+1 ♥ TESORO'; }
        else if (G && G.run) G.run.gems = (G.run.gems || 0) + 2;
        addMarea(M, 26, ch.x, ch.y - 18, emit);
        M.callout = '💰 COFRE HUNDIDO · ' + gift + ' · +' + pts;
        M.calloutT = 1.8;
        M.calloutColor = '#fde047';
        if (emit) emit('subChest', { chest: ch, gift, pts });
      }
    }

    // 4) Caracolas Sónicas (aturden enemigos marinos cercanos)
    for (const cn of M.conches) {
      if (cn.waveT > 0) { cn.waveT = Math.max(0, cn.waveT - dt); cn.waveR += 280 * dt; }
      if (cn.blown) continue;
      const dist = Math.hypot(px - cn.x, py - (cn.y - 16));
      if (attacking && dist < 70) {
        cn.blown = true;
        cn.waveT = 1.2;
        cn.waveR = 16;
        M.conchesBlown += 1;
        addStreak(M, 1);
        let stunned = 0;
        for (const f of W.foes) {
          if (f.dead || f.scene !== cn.scene || f.region !== 'main') continue;
          if (Math.hypot(f.x - cn.x, f.y - cn.y) < 420) {
            f.stunT = Math.max(f.stunT || 0, 2.5);
            stunned += 1;
          }
        }
        const pts = grantPoints(G, M, 250, 2);
        spawnBubbles(M, cn.x, cn.y - 16, 14, '#f472b6');
        addMarea(M, 25, cn.x, cn.y - 16, emit);
        M.callout = stunned > 0
          ? '🐚 ¡CARACOLA SÓNICA! ' + stunned + ' ATURDIDO' + (stunned > 1 ? 'S' : '') + ' · +' + pts
          : '🐚 ¡ECO DEL ABISMO! · +' + pts;
        M.calloutT = 1.8;
        M.calloutColor = '#f472b6';
        if (emit) emit('subConch', { conch: cn, stunned, pts });
      }
    }

    // 5) Medusas Bioluminiscentes (rebote flotante + recarga de dash + Marea)
    if (M.jellyfish) {
      for (const jf of M.jellyfish) {
        jf.phase += dt * 2.4;
        jf.y = jf.baseY + Math.sin(jf.phase) * 18;
        if (jf.cd > 0) jf.cd = Math.max(0, jf.cd - dt);
        if (jf.cd <= 0 && jf.scene === G.tramo && Math.hypot(px - jf.x, py - jf.y) < 36) {
          jf.cd = 1.15;
          M.jellyBounces = (M.jellyBounces || 0) + 1;
          P.vy = Math.min(P.vy, -470);
          P.ground = null;
          P.airDashes = Math.max(P.airDashes || 0, 1);
          addStreak(M, 1);
          const pts = grantPoints(G, M, 140, 1);
          spawnBubbles(M, jf.x, jf.y, 10, '#f472b6');
          addMarea(M, 15, jf.x, jf.y, emit);
          M.callout = '🎐 MEDUSA BIOLUMINISCENTE · +' + pts;
          M.calloutT = 1.25;
          M.calloutColor = '#f472b6';
          if (emit) emit('subJelly', { jellyfish: jf, pts });
        }
      }
    }

    P.mareaPoseidon = M.mareaT > 0;
  }

  function summary(M) {
    if (!M) return null;
    const pPct = M.pearlsGot / (M.pearls.length || 1);
    const rPct = M.ringsHit / (M.rings.length || 1);
    const cPct = M.chestsOpened / (M.chests.length || 1);
    const cnPct = M.conchesBlown / (M.conches.length || 1);
    const pct = Math.min(100, Math.round((pPct * 0.36 + rPct * 0.26 + cPct * 0.22 + cnPct * 0.16) * 100));
    const rank = pct >= 80 ? 'S' : pct >= 55 ? 'A' : pct >= 30 ? 'B' : 'C';
    const bonusBank = M.pearlsGot * 2 + M.ringsHit + M.chestsOpened * 2 + M.conchesBlown * 2 + (rank === 'S' ? 12 : rank === 'A' ? 6 : 0);
    return {
      pct,
      rank,
      pearlsGot: M.pearlsGot,
      pearlsTotal: M.pearls.length,
      ringsHit: M.ringsHit,
      ringsTotal: M.rings.length,
      chestsOpened: M.chestsOpened,
      chestsTotal: M.chests.length,
      conchesBlown: M.conchesBlown,
      conchesTotal: M.conches.length,
      maxStreak: M.maxStreak,
      mareaCount: M.mareaCount,
      score: M.score,
      bonusBank
    };
  }

  function applyVictory(save, sum) {
    if (!save || !sum) return 0;
    if (!save.submarinoAbisal || typeof save.submarinoAbisal !== 'object') {
      save.submarinoAbisal = { bestPct: 0, bestPearls: 0, bestRings: 0, bestChests: 0, bestConches: 0, bestStreak: 0, bestRank: 'C' };
    }
    const o = save.submarinoAbisal;
    const rankOrd = { C: 0, B: 1, A: 2, S: 3 };
    if (sum.pct > (o.bestPct || 0)) o.bestPct = sum.pct;
    if (sum.pearlsGot > (o.bestPearls || 0)) o.bestPearls = sum.pearlsGot;
    if (sum.ringsHit > (o.bestRings || 0)) o.bestRings = sum.ringsHit;
    if (sum.chestsOpened > (o.bestChests || 0)) o.bestChests = sum.chestsOpened;
    if (sum.conchesBlown > (o.bestConches || 0)) o.bestConches = sum.conchesBlown;
    if (sum.maxStreak > (o.bestStreak || 0)) o.bestStreak = sum.maxStreak;
    if ((rankOrd[sum.rank] || 0) > (rankOrd[o.bestRank] || 0)) o.bestRank = sum.rank;
    const bonus = sum.bonusBank | 0;
    if (bonus > 0) save.bank = (save.bank | 0) + bonus;
    return bonus;
  }

  NS.SubmarinoAbisal = {
    build,
    step,
    onFoeDefeated,
    summary,
    applyVictory,
    isSubmarinoWorld
  };
})(typeof window !== 'undefined' ? window : globalThis);
