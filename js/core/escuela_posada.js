/* ¡Se me fue el camión! — MISIÓN 1 · LA ESCUELA: POSADA ESCOLAR INTERACTIVA (V60.11.0 · lógica pura sin DOM).
   Aislado exclusivamente a `missionId === 'escuela'` (Primaria Miguel Hidalgo, tramos 0, 1 y 2).
   No modifica plataformas, colisiones ni velocidades base de la campaña grabada.

   Dinámicas escolares:
   · Piñatas de la Posada (9 totales, 3 por tramo): estrellas mexicanas de 7 picos colgando de cuerdas.
     Golpéalas (patada, dash o salto): al 2.º golpe (o 1.º con dash/Recreo) explotan en dulces, confeti,
     +3 cristales, +300 PTS × racha, +28 carga RECREO y escudo/corazón de apoyo.
   · Casilleros Escolares (9 totales, 3 por tramo): patea o haz dash junto a ellos para abrirlos de golpe,
     liberar cuadernos, +2 cristales, +200 PTS × racha, +20 carga RECREO y lonche sorpresa.
   · Timbres Escolares (6 totales, 2 por tramo): al tocarlos o patearlos suenan ¡RING-RING!, aturden por 2,4 s
     a enemigos cercanos, otorgan +250 PTS × racha y +25 carga RECREO.
   · Pelotas Escolares (6 totales, 2 por tramo): al patearlas o hacer dash salen disparadas rebotando y
     golpean enemigos a distancia (+220 PTS × racha, +2 cristales, +22 carga RECREO).
   · Colchonetas de Educación Física (6 totales, 2 por tramo): si Sofía salta sobre ellas manteniendo SALTAR,
     impulsan hacia arriba (vy = -660) para alcanzar piñatas altas y atajos.
   · MODO HORA DEL RECREO (9 s al llegar a 100): lluvia de confeti, aura festiva, imán de cristales (180 u),
     puntuación ×2 y golpes/dash potenciados (2 HP). */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  const RECREO_MAX = 100;
  const RECREO_DUR = 9.0;
  const STREAK_TTL = 7.5;

  const PINATA_PALETTES = [
    ['#ff3d7f', '#ffd84d', '#35e0ff'],
    ['#ff7a29', '#52f29c', '#b76bff'],
    ['#ffe047', '#ff476f', '#4be3ff']
  ];

  const SUBJECTS = [
    { subject: 'ESPAÑOL', prompt: 'A · E · I · O · U', bg: '#184e35' },
    { subject: 'MATEMÁTICAS', prompt: '7 × 8 = 56', bg: '#1a4759' },
    { subject: 'CIENCIAS', prompt: 'H₂O + O₂', bg: '#224b3a' },
    { subject: 'HISTORIA', prompt: '1810 · MÉX', bg: '#4b3324' },
    { subject: 'MÚSICA', prompt: 'DO · MI · SOL', bg: '#372b59' },
    { subject: 'GEOGRAFÍA', prompt: 'JALISCO · GDL', bg: '#1b4749' }
  ];

  function calcGrade(S) {
    const done = (S.classesDone | 0) * 2 + (S.assignmentsGot | 0) + (S.labsDone | 0) * 2;
    const total = Math.max(1, (S.boards.length * 2) + S.desks.length + (S.labs.length * 2));
    const r = done / total;
    if (r >= 0.85) return '10 HONOR';
    if (r >= 0.65) return 'A+';
    if (r >= 0.42) return 'A';
    if (r >= 0.20) return 'B+';
    return 'B';
  }

  function isEscuelaWorld(W) {
    return !!(W && W.schoolMission && W.scenes && W.scenes.length >= 3);
  }

  function build(W) {
    if (!isEscuelaWorld(W)) return null;

    const pinatas = [];
    const lockers = [];
    const bells = [];
    const balls = [];
    const mats = [];
    const garlands = [];
    const planes = [];
    const boards = [];
    const desks = [];
    const labs = [];

    for (let sc = 0; sc < W.scenes.length; sc++) {
      const scene = W.scenes[sc];
      const plats = W.platforms
        .filter((p) => p.scene === sc && p.region === 'main' && !p.drop && p.w >= 110 && p.y >= scene.startY + 80 && p.y <= scene.endY - 140)
        .sort((a, b) => a.y - b.y || a.x1 - b.x1);
      if (!plats.length) continue;

      const pickPlat = (frac, used) => {
        const targetY = scene.startY + (scene.endY - scene.startY) * frac;
        let best = null, bestD = Infinity;
        for (const pl of plats) {
          if (used && used.has(pl.id)) continue;
          const d = Math.abs(pl.y - targetY);
          if (d < bestD) { bestD = d; best = pl; }
        }
        return best || plats[0];
      };

      const usedLocker = new Set();

      // 1) 3 Piñatas de la Posada por tramo (la primera visible al arrancar el tramo 1)
      const pinataFracs = sc === 0 ? [0.06, 0.42, 0.76] : [0.18, 0.50, 0.80];
      for (let i = 0; i < pinataFracs.length; i++) {
        const pl = pickPlat(pinataFracs[i]);
        const cx = sc === 0 && i === 0
          ? Math.max(pl.x1 + 52, Math.min(pl.x2 - 52, -104 + 145))
          : pl.x1 + pl.w * (i % 2 === 0 ? 0.62 : 0.38);
        pinatas.push({
          id: 'pin_' + sc + '_' + i,
          scene: sc,
          x: Math.round(cx),
          y: Math.round(pl.y - 78),
          anchorY: Math.round(pl.y - 165),
          hp: 2,
          maxHp: 2,
          broken: false,
          swing: 0,
          swingV: 0,
          hitCD: 0,
          palette: PINATA_PALETTES[(sc + i) % PINATA_PALETTES.length],
          reward: i === 2 ? 'heart' : 'shield',
          phase: (sc * 3 + i) * 0.9
        });
      }

      // 2) 3 Casilleros Escolares por tramo
      const lockerFracs = sc === 0 ? [0.07, 0.35, 0.68] : [0.24, 0.56, 0.84];
      for (let i = 0; i < lockerFracs.length; i++) {
        const pl = pickPlat(lockerFracs[i], usedLocker);
        usedLocker.add(pl.id);
        const lx = sc === 0 && i === 0
          ? Math.max(pl.x1 + 36, Math.min(pl.x2 - 36, -104 - 115))
          : pl.x1 + pl.w * (i % 2 === 0 ? 0.24 : 0.76);
        lockers.push({
          id: 'loc_' + sc + '_' + i,
          scene: sc,
          x: Math.round(lx),
          y: Math.round(pl.y),
          opened: false,
          openAnim: 0,
          color: ['#2d7dd2', '#2ca58d', '#d95d39'][(sc + i) % 3],
          reward: i === 1 ? 'heart' : 'gems'
        });
      }

      // 3) 2 Timbres Escolares por tramo
      const bellFracs = [0.28, 0.64];
      for (let i = 0; i < bellFracs.length; i++) {
        const pl = pickPlat(bellFracs[i]);
        const bx = pl.x1 + pl.w * (i === 0 ? 0.78 : 0.22);
        bells.push({
          id: 'bell_' + sc + '_' + i,
          scene: sc,
          x: Math.round(bx),
          y: Math.round(pl.y - 54),
          rung: false,
          ringT: 0,
          waveR: 0
        });
      }

      // 4) 2 Pelotas Escolares (fútbol / básquet) por tramo
      const ballFracs = sc === 0 ? [0.08, 0.52] : [0.32, 0.72];
      for (let i = 0; i < ballFracs.length; i++) {
        const pl = pickPlat(ballFracs[i]);
        const bx = sc === 0 && i === 0
          ? Math.max(pl.x1 + 40, Math.min(pl.x2 - 40, -104 + 78))
          : pl.x1 + pl.w * (i === 0 ? 0.35 : 0.65);
        balls.push({
          id: 'ball_' + sc + '_' + i,
          scene: sc,
          kind: (sc + i) % 2 === 0 ? 'soccer' : 'basket',
          x: Math.round(bx),
          y: Math.round(pl.y - 12),
          baseX: Math.round(bx),
          baseY: Math.round(pl.y - 12),
          vx: 0,
          vy: 0,
          rot: 0,
          active: false,
          life: 0,
          hits: 0,
          kicked: false
        });
      }

      // 5) 2 Colchonetas de Educación Física por tramo (rebote al mantener salto)
      const matFracs = [0.46, 0.82];
      for (let i = 0; i < matFracs.length; i++) {
        const pl = pickPlat(matFracs[i]);
        const mx = pl.x1 + pl.w * (i === 0 ? 0.18 : 0.82);
        mats.push({
          id: 'mat_' + sc + '_' + i,
          scene: sc,
          x: Math.round(mx),
          y: Math.round(pl.y),
          w: 62,
          squish: 0,
          cd: 0
        });
      }

      // 6) Guirnaldas decorativas de Papel Picado de la Posada (4 por tramo)
      for (let i = 0; i < 4; i++) {
        const gy = Math.round(scene.startY + 130 + i * ((scene.endY - scene.startY - 260) / 3.6));
        const x1 = Math.round(scene.x0 + 90 + (i % 2) * 140);
        const x2 = Math.round(scene.x0 + scene.drawW - 90 - ((i + 1) % 2) * 140);
        garlands.push({ scene: sc, x1, x2, y: gy, sag: 34 + (i % 2) * 12, seed: sc * 10 + i });
      }

      // 7) Aviones de papel ambientales (2 por tramo)
      for (let i = 0; i < 2; i++) {
        planes.push({
          scene: sc,
          dir: i % 2 === 0 ? 1 : -1,
          x: scene.x0 + scene.drawW * (i === 0 ? 0.2 : 0.8),
          y: scene.startY + 260 + i * 980,
          baseY: scene.startY + 260 + i * 980,
          speed: 72 + i * 18,
          phase: sc * 2 + i * 3.1
        });
      }

      // 8) Pizarrones de Materia (2 por tramo: clases interactivas con boleta escolar)
      const boardFracs = sc === 0 ? [0.16, 0.56] : [0.22, 0.62];
      for (let i = 0; i < boardFracs.length; i++) {
        const pl = pickPlat(boardFracs[i]);
        const spec = SUBJECTS[(sc * 2 + i) % SUBJECTS.length];
        const bx = pl.x1 + pl.w * (i === 0 ? 0.52 : 0.48);
        boards.push({
          id: 'brd_' + sc + '_' + i,
          scene: sc,
          x: Math.round(bx),
          y: Math.round(pl.y - 46),
          subject: spec.subject,
          prompt: spec.prompt,
          bg: spec.bg,
          solved: false,
          anim: 0
        });
      }

      // 9) Pupitres con Tareas / Exámenes A+ (3 por tramo)
      const deskFracs = sc === 0 ? [0.11, 0.39, 0.72] : [0.14, 0.44, 0.76];
      for (let i = 0; i < deskFracs.length; i++) {
        const pl = pickPlat(deskFracs[i]);
        const dx = pl.x1 + pl.w * (i === 0 ? 0.28 : i === 1 ? 0.68 : 0.44);
        desks.push({
          id: 'dsk_' + sc + '_' + i,
          scene: sc,
          x: Math.round(dx),
          y: Math.round(pl.y),
          done: false
        });
      }

      // 10) Mesas de Laboratorio / Química (1 por tramo: reacción protectora y aturdimiento)
      const labPl = pickPlat(0.68);
      labs.push({
        id: 'lab_' + sc,
        scene: sc,
        x: Math.round(labPl.x1 + labPl.w * 0.52),
        y: Math.round(labPl.y),
        used: false,
        waveR: 0,
        waveT: 0
      });
    }

    return {
      pinatas,
      lockers,
      bells,
      balls,
      mats,
      garlands,
      planes,
      boards,
      desks,
      labs,
      confetti: [],
      pinatasBroken: 0,
      lockersOpened: 0,
      bellsRung: 0,
      ballGoals: 0,
      classesDone: 0,
      assignmentsGot: 0,
      labsDone: 0,
      honorScenes: [],
      gradeLabel: 'B',
      streak: 0,
      maxStreak: 0,
      streakT: 0,
      recreo: 0,
      recreoMax: RECREO_MAX,
      recreoT: 0,
      recreoCount: 0,
      score: 0,
      t: 0,
      callout: '',
      calloutT: 0,
      calloutColor: '#ffd84d'
    };
  }

  function addStreak(S, n = 1) {
    S.streak = Math.min(5, (S.streak || 0) + n);
    if (S.streak > S.maxStreak) S.maxStreak = S.streak;
    S.streakT = STREAK_TTL;
    return Math.max(1, S.streak);
  }

  function spawnConfetti(S, x, y, count = 18) {
    const colors = ['#ff3d7f', '#ffd84d', '#35e0ff', '#52f29c', '#ff7a29', '#b76bff'];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (i % 3) * 0.2;
      const spd = 70 + (i % 5) * 42;
      S.confetti.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 90,
        rot: i * 0.7,
        vr: (i % 2 === 0 ? 1 : -1) * 7,
        col: colors[i % colors.length],
        life: 0.95 + (i % 4) * 0.22
      });
    }
    if (S.confetti.length > 90) S.confetti.splice(0, S.confetti.length - 90);
  }

  function addRecreo(S, amount, x, y, emit) {
    if (!S) return false;
    if (S.recreoT > 0) {
      S.recreoT = Math.min(RECREO_DUR + 2.5, S.recreoT + amount * 0.03);
      return false;
    }
    S.recreo = Math.min(RECREO_MAX, (S.recreo || 0) + amount);
    if (S.recreo >= RECREO_MAX) {
      S.recreo = 0;
      S.recreoT = RECREO_DUR;
      S.recreoCount += 1;
      S.callout = '🔔 ★ ¡HORA DEL RECREO! IMÁN + GOLPE ×2 ★';
      S.calloutT = 2.6;
      S.calloutColor = '#ffd84d';
      spawnConfetti(S, x, y, 26);
      if (emit) emit('escuelaRecreo', { count: S.recreoCount });
      return true;
    }
    return false;
  }

  function grantPoints(G, S, basePts, extraGems = 0) {
    const mult = Math.max(1, S.streak || 1) * (S.recreoT > 0 ? 2 : 1);
    const pts = Math.round(basePts * mult);
    S.score += pts;
    if (G && G.run) {
      G.run.score = (G.run.score || 0) + pts;
      if (extraGems > 0) G.run.gems = (G.run.gems || 0) + extraGems;
    }
    return pts;
  }

  function onFoeDefeated(G, foe, emit) {
    const S = G && G.run && G.run.escuelaPosada;
    if (!S || G.room) return;
    addStreak(S, 1);
    addRecreo(S, foe && foe.isBoss ? 45 : 16, foe ? foe.x : G.P.x, foe ? foe.y : G.P.y, emit);
  }

  function step(G, dt, inp, emit) {
    const S = G && G.run && G.run.escuelaPosada;
    if (!S || !G.P || !G.world || G.room) return;
    const P = G.P, W = G.world;
    S.t += dt;

    if (S.calloutT > 0) S.calloutT = Math.max(0, S.calloutT - dt);
    if (S.streakT > 0) {
      S.streakT = Math.max(0, S.streakT - dt);
      if (S.streakT === 0) S.streak = 0;
    }

    // Modo ¡HORA DEL RECREO!
    if (S.recreoT > 0) {
      S.recreoT = Math.max(0, S.recreoT - dt);
      for (const pk of W.pickups) {
        if (pk.got || pk.type !== 'gem' || pk.region !== 'main') continue;
        const dx = P.x - pk.x, dy = P.y - pk.y;
        const d = Math.hypot(dx, dy);
        if (d > 1 && d < 180) {
          const pull = Math.min(d, 360 * dt);
          pk.x += (dx / d) * pull;
          pk.y += (dy / d) * pull;
        }
      }
    }

    // Confeti animado (compactación in-place sin crear basura por fotograma)
    let cwIdx = 0;
    for (let i = 0; i < S.confetti.length; i++) {
      const cf = S.confetti[i];
      cf.x += cf.vx * dt;
      cf.y += cf.vy * dt;
      cf.vy += 320 * dt;
      cf.vx *= Math.pow(0.25, dt);
      cf.rot += cf.vr * dt;
      cf.life -= dt;
      if (cf.life > 0) S.confetti[cwIdx++] = cf;
    }
    S.confetti.length = cwIdx;

    // Aviones de papel ambientales
    for (const pl of S.planes) {
      const sc = W.scenes[pl.scene];
      if (!sc) continue;
      pl.x += pl.dir * pl.speed * dt;
      pl.y = pl.baseY + Math.sin(S.t * 1.9 + pl.phase) * 28;
      if (pl.dir > 0 && pl.x > sc.x0 + sc.drawW + 80) pl.x = sc.x0 - 80;
      else if (pl.dir < 0 && pl.x < sc.x0 - 80) pl.x = sc.x0 + sc.drawW + 80;
    }

    const px = P.x, py = P.y;
    const attacking = P.kickT > 0 || P.dashT > 0;
    const powerHit = P.dashT > 0 || S.recreoT > 0;

    // 1) Piñatas de la Posada
    for (const pin of S.pinatas) {
      pin.phase += dt * 2.2;
      if (pin.hitCD > 0) pin.hitCD = Math.max(0, pin.hitCD - dt);
      // Física suave de péndulo
      pin.swingV += (-pin.swing * 18 - pin.swingV * 3.2) * dt;
      pin.swing += pin.swingV * dt;
      if (pin.broken) continue;

      const curX = pin.x + Math.sin(pin.swing) * 42;
      const dist = Math.hypot(px - curX, py - pin.y);
      const canHit = (attacking && dist < 74) || (!P.ground && dist < 44);
      if (canHit && pin.hitCD <= 0) {
        pin.hitCD = 0.28;
        const dmg = powerHit ? 2 : 1;
        pin.hp = Math.max(0, pin.hp - dmg);
        pin.swingV = (P.face || 1) * 6.5;
        if (pin.hp <= 0) {
          pin.broken = true;
          S.pinatasBroken += 1;
          addStreak(S, 1);
          const pts = grantPoints(G, S, 300, 3);
          spawnConfetti(S, curX, pin.y, 24);
          let gift = '+3 CRISTALES';
          if (pin.reward === 'heart' && P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + 1); gift = '+1 ♥ DULCES'; }
          else if (!P.shield) { P.shield = true; gift = 'ESCUDO POSADA'; }
          addRecreo(S, 28, curX, pin.y, emit);
          S.callout = '🪅 ¡PIÑATA ROTA! ' + gift + ' · +' + pts;
          S.calloutT = 1.9;
          S.calloutColor = '#ff6fb7';
          if (emit) emit('escuelaPinataBreak', { pinata: pin, x: curX, y: pin.y, pts, gift });
        } else {
          spawnConfetti(S, curX, pin.y, 8);
          if (emit) emit('escuelaPinataHit', { pinata: pin, x: curX, y: pin.y });
        }
      }
    }

    // 2) Casilleros Escolares
    for (const loc of S.lockers) {
      if (loc.opened) {
        loc.openAnim = Math.min(1, loc.openAnim + dt * 5);
        continue;
      }
      const dist = Math.hypot(px - loc.x, py - (loc.y - 28));
      if (attacking && dist < 68) {
        loc.opened = true;
        S.lockersOpened += 1;
        addStreak(S, 1);
        const pts = grantPoints(G, S, 200, 2);
        spawnConfetti(S, loc.x, loc.y - 30, 12);
        let gift = '+2 CRISTALES';
        if (loc.reward === 'heart' && P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + 1); gift = 'LONCHE +1 ♥'; }
        addRecreo(S, 20, loc.x, loc.y - 28, emit);
        S.callout = '🗄 CASILLERO ABIERTO · ' + gift + ' · +' + pts;
        S.calloutT = 1.6;
        S.calloutColor = '#6be6ff';
        if (emit) emit('escuelaLocker', { locker: loc, pts, gift });
      }
    }

    // 3) Timbres Escolares (aturden enemigos cercanos)
    for (const bell of S.bells) {
      if (bell.ringT > 0) {
        bell.ringT = Math.max(0, bell.ringT - dt);
        bell.waveR += 260 * dt;
      }
      if (bell.rung) continue;
      const dist = Math.hypot(px - bell.x, py - bell.y);
      if (dist < (attacking ? 72 : 40)) {
        bell.rung = true;
        bell.ringT = 1.1;
        bell.waveR = 14;
        S.bellsRung += 1;
        addStreak(S, 1);
        let stunned = 0;
        for (const f of W.foes) {
          if (f.dead || f.scene !== bell.scene || f.region !== 'main') continue;
          if (Math.hypot(f.x - bell.x, f.y - bell.y) < 380) {
            f.stunT = Math.max(f.stunT || 0, 2.4);
            stunned += 1;
          }
        }
        const pts = grantPoints(G, S, 250, 2);
        addRecreo(S, 25, bell.x, bell.y, emit);
        S.callout = stunned > 0
          ? '🔔 ¡RING! ' + stunned + ' ENEMIGO' + (stunned > 1 ? 'S' : '') + ' ATURDIDO' + (stunned > 1 ? 'S' : '') + ' · +' + pts
          : '🔔 ¡TIMBRE ESCOLAR! · +' + pts;
        S.calloutT = 1.8;
        S.calloutColor = '#ffe052';
        if (emit) emit('escuelaBell', { bell, stunned, pts });
      }
    }

    // 4) Pelotas Escolares pateables (derriban enemigos a distancia)
    for (const b of S.balls) {
      if (!b.active) {
        const dist = Math.hypot(px - b.x, py - b.y);
        if (attacking && dist < 64) {
          b.active = true;
          b.kicked = true;
          b.life = 3.2;
          b.vx = (P.face || 1) * 440;
          b.vy = -175;
          if (emit) emit('escuelaBallKick', { ball: b });
        }
      } else {
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vy += 680 * dt;
        b.rot += (b.vx / 14) * dt;
        // Rebote simple contra plataformas del tramo
        for (const pl of W.platforms) {
          if (pl.scene !== b.scene || pl.region !== 'main') continue;
          if (b.vy > 0 && b.x >= pl.x1 && b.x <= pl.x2 && b.y + 12 >= pl.y && b.y - 12 <= pl.y + 18) {
            b.y = pl.y - 12;
            b.vy = -Math.max(140, Math.abs(b.vy) * 0.62);
          }
        }
        // Impacto contra enemigos
        for (const f of W.foes) {
          if (f.dead || f.scene !== b.scene || f.region !== 'main' || (f.hurtT || 0) > 0) continue;
          if (Math.hypot(f.x - b.x, f.y - b.y) < 36) {
            f.hp = Math.max(0, (f.hp || 1) - 1);
            f.hurtT = 0.35;
            f.stunT = Math.max(f.stunT || 0, 1.0);
            if (f.hp <= 0) {
              f.dead = true;
              f.deadT = 0.01;
              if (G.run) G.run.kills = (G.run.kills || 0) + 1;
            }
            b.hits += 1;
            // Multi-ricochet inteligente hacia otro enemigo cercano en el mismo tramo
            let nextFoe = null, nextD = 240;
            for (const f2 of W.foes) {
              if (f2 === f || f2.dead || f2.scene !== b.scene || f2.region !== 'main') continue;
              const d2 = Math.hypot(f2.x - b.x, f2.y - b.y);
              if (d2 < nextD) { nextD = d2; nextFoe = f2; }
            }
            if (nextFoe && b.hits < 3) {
              const ang = Math.atan2(nextFoe.y - 14 - b.y, nextFoe.x - b.x);
              b.vx = Math.cos(ang) * 430;
              b.vy = Math.sin(ang) * 320 - 120;
            } else {
              b.vx = -b.vx * 0.55;
              b.vy = -210;
            }
            S.ballGoals += 1;
            addStreak(S, 1);
            const pts = grantPoints(G, S, 220 + (b.hits > 1 ? 110 : 0), 2);
            addRecreo(S, 22, f.x, f.y, emit);
            S.callout = b.hits > 1 ? '⚽ ¡DOBLE REBOTE ×' + b.hits + '! +' + pts : '⚽ ¡GOLAZO ESCOLAR! ×' + S.streak + ' · +' + pts;
            S.calloutT = 1.6;
            S.calloutColor = '#6effa8';
            if (emit) emit('escuelaBallHit', { ball: b, foe: f, pts });
            break;
          }
        }
        if (b.life <= 0) {
          b.active = false;
          b.x = b.baseX;
          b.y = b.baseY;
          b.vx = b.vy = 0;
        }
      }
    }

    // 5) Colchonetas de Educación Física (rebote solo al mantener SALTAR en caída para no alterar rutas fijas)
    for (const mat of S.mats) {
      if (mat.squish > 0) mat.squish = Math.max(0, mat.squish - dt * 4);
      if (mat.cd > 0) mat.cd = Math.max(0, mat.cd - dt);
      const foot = P.y + (P.h || 62) / 2;
      if (mat.cd <= 0 && inp && (inp.jumpHeld || inp.jumpPressed) && Math.abs(P.x - mat.x) < mat.w * 0.55 && Math.abs(foot - mat.y) < 18 && P.vy >= -40) {
        mat.cd = 0.45;
        mat.squish = 1;
        P.ground = null;
        P.vy = -660;
        P.airTopFoot = foot;
        P.airDashes = Math.max(P.airDashes || 0, 1);
        const pts = grantPoints(G, S, 100, 0);
        if (emit) emit('escuelaMatBounce', { mat, pts });
      }
    }

    // 6) Pizarrones de Materia (completar clases para subir la Boleta Escolar)
    for (const brd of (S.boards || [])) {
      if (brd.solved) { brd.anim = Math.min(1, brd.anim + dt * 4); continue; }
      const dist = Math.hypot(px - brd.x, py - brd.y);
      if (dist < (attacking ? 72 : 46)) {
        brd.solved = true;
        S.classesDone += 1;
        addStreak(S, 1);
        P.airDashes = Math.max(P.airDashes || 0, 1);
        const pts = grantPoints(G, S, 320, 2);
        spawnConfetti(S, brd.x, brd.y - 16, 16);
        addRecreo(S, 26, brd.x, brd.y, emit);
        S.gradeLabel = calcGrade(S);
        S.callout = '📚 ' + brd.subject + ' COMPLETADA · NOTA ' + S.gradeLabel + ' · +' + pts;
        S.calloutT = 1.9;
        S.calloutColor = '#86efac';
        if (emit) emit('escuelaBoard', { board: brd, pts, grade: S.gradeLabel });
      }
    }

    // 7) Pupitres con Tareas / Exámenes A+
    for (const dsk of (S.desks || [])) {
      if (dsk.done) continue;
      const dist = Math.hypot(px - dsk.x, py - (dsk.y - 20));
      if (dist < (attacking ? 64 : 40)) {
        dsk.done = true;
        S.assignmentsGot += 1;
        addStreak(S, 1);
        const pts = grantPoints(G, S, 180, 1);
        spawnConfetti(S, dsk.x, dsk.y - 22, 10);
        addRecreo(S, 16, dsk.x, dsk.y - 20, emit);
        S.gradeLabel = calcGrade(S);
        S.callout = '📝 TAREA A+ ENTREGADA · +' + pts;
        S.calloutT = 1.4;
        S.calloutColor = '#fde047';
        if (emit) emit('escuelaDesk', { desk: dsk, pts });
      }
    }

    // 8) Mesas de Laboratorio / Química (reacción efervescente: escudo + aturde enemigos cercanos)
    for (const lab of (S.labs || [])) {
      if (lab.waveT > 0) { lab.waveT = Math.max(0, lab.waveT - dt); lab.waveR += 320 * dt; }
      if (lab.used) continue;
      const dist = Math.hypot(px - lab.x, py - (lab.y - 22));
      if (dist < (attacking ? 68 : 42)) {
        lab.used = true;
        lab.waveT = 1.1;
        lab.waveR = 16;
        S.labsDone += 1;
        addStreak(S, 1);
        P.shield = true;
        let stunned = 0;
        for (const f of W.foes) {
          if (f.dead || f.scene !== lab.scene || f.region !== 'main') continue;
          if (Math.hypot(f.x - lab.x, f.y - lab.y) < 440) {
            f.stunT = Math.max(f.stunT || 0, 3.0);
            stunned += 1;
          }
        }
        const pts = grantPoints(G, S, 280, 2);
        spawnConfetti(S, lab.x, lab.y - 26, 18);
        addRecreo(S, 24, lab.x, lab.y - 24, emit);
        S.gradeLabel = calcGrade(S);
        S.callout = '🧪 ¡REACCIÓN QUÍMICA! ESCUDO' + (stunned > 0 ? ' + ' + stunned + ' ATURDIDOS' : '') + ' · +' + pts;
        S.calloutT = 1.8;
        S.calloutColor = '#5eead4';
        if (emit) emit('escuelaLab', { lab, stunned, pts });
      }
    }

    // Cuadro de Honor por tramo: completar los pizarrones y el laboratorio de un piso otorga bono especial
    const scNow = Number.isFinite(G.tramo) ? G.tramo : 0;
    if (S.honorScenes && !S.honorScenes.includes(scNow)) {
      const scBoards = (S.boards || []).filter((b) => b.scene === scNow);
      const scLabs = (S.labs || []).filter((l) => l.scene === scNow);
      if (scBoards.length > 0 && scBoards.every((b) => b.solved) && scLabs.every((l) => l.used)) {
        S.honorScenes.push(scNow);
        const hPts = grantPoints(G, S, 450, 4);
        P.shield = true;
        spawnConfetti(S, px, py - 24, 28);
        addRecreo(S, 32, px, py - 20, emit);
        S.callout = '🏅 ¡CUADRO DE HONOR PISO ' + (scNow + 1) + '! ESCUDO +4◆ · +' + hPts;
        S.calloutT = 2.4;
        S.calloutColor = '#fde047';
        if (emit) emit('escuelaLab', { lab: scLabs[0] || { x: px, y: py }, stunned: 0, pts: hPts });
      }
    }

    P.recreo = S.recreoT > 0;
  }

  function summary(S) {
    if (!S) return null;
    const pPct = S.pinatasBroken / (S.pinatas.length || 1);
    const lPct = S.lockersOpened / (S.lockers.length || 1);
    const bPct = S.bellsRung / (S.bells.length || 1);
    const cPct = (S.classesDone | 0) / ((S.boards && S.boards.length) || 1);
    const dPct = (S.assignmentsGot | 0) / ((S.desks && S.desks.length) || 1);
    const qPct = (S.labsDone | 0) / ((S.labs && S.labs.length) || 1);
    const gBonus = Math.min(1, S.ballGoals / 2) * 0.08;
    const pct = Math.min(100, Math.round((pPct * 0.28 + lPct * 0.16 + bPct * 0.12 + cPct * 0.22 + dPct * 0.10 + qPct * 0.08 + gBonus) * 100));
    const rank = pct >= 85 ? 'S' : pct >= 60 ? 'A' : pct >= 35 ? 'B' : 'C';
    const bonusBank = S.pinatasBroken * 2 + S.lockersOpened + S.bellsRung * 2 + S.ballGoals * 2 + (S.classesDone | 0) * 2 + (S.assignmentsGot | 0) + (S.labsDone | 0) * 2 + (rank === 'S' ? 12 : rank === 'A' ? 6 : 0);
    return {
      pct,
      rank,
      pinatasBroken: S.pinatasBroken,
      pinatasTotal: S.pinatas.length,
      lockersOpened: S.lockersOpened,
      lockersTotal: S.lockers.length,
      bellsRung: S.bellsRung,
      bellsTotal: S.bells.length,
      ballGoals: S.ballGoals,
      classesDone: S.classesDone | 0,
      classesTotal: (S.boards && S.boards.length) || 0,
      assignmentsGot: S.assignmentsGot | 0,
      assignmentsTotal: (S.desks && S.desks.length) || 0,
      labsDone: S.labsDone | 0,
      labsTotal: (S.labs && S.labs.length) || 0,
      gradeLabel: S.gradeLabel || calcGrade(S),
      maxStreak: S.maxStreak,
      recreoCount: S.recreoCount,
      score: S.score,
      bonusBank
    };
  }

  function applyVictory(save, sum) {
    if (!save || !sum) return 0;
    if (!save.escuelaPosada || typeof save.escuelaPosada !== 'object') {
      save.escuelaPosada = { bestPct: 0, bestPinatas: 0, bestLockers: 0, bestBells: 0, bestGoals: 0, bestClasses: 0, bestGrade: 'B', bestStreak: 0, bestRank: 'C' };
    }
    const o = save.escuelaPosada;
    const rankOrd = { C: 0, B: 1, A: 2, S: 3 };
    if (sum.pct > (o.bestPct || 0)) o.bestPct = sum.pct;
    if (sum.pinatasBroken > (o.bestPinatas || 0)) o.bestPinatas = sum.pinatasBroken;
    if (sum.lockersOpened > (o.bestLockers || 0)) o.bestLockers = sum.lockersOpened;
    if (sum.bellsRung > (o.bestBells || 0)) o.bestBells = sum.bellsRung;
    if (sum.ballGoals > (o.bestGoals || 0)) o.bestGoals = sum.ballGoals;
    if ((sum.classesDone | 0) > (o.bestClasses || 0)) o.bestClasses = sum.classesDone | 0;
    if (sum.gradeLabel) o.bestGrade = sum.gradeLabel;
    if (sum.maxStreak > (o.bestStreak || 0)) o.bestStreak = sum.maxStreak;
    if ((rankOrd[sum.rank] || 0) > (rankOrd[o.bestRank] || 0)) o.bestRank = sum.rank;
    const bonus = sum.bonusBank | 0;
    if (bonus > 0) save.bank = (save.bank | 0) + bonus;
    return bonus;
  }

  NS.EscuelaPosada = {
    build,
    step,
    onFoeDefeated,
    summary,
    applyVictory,
    isEscuelaWorld
  };
})(typeof window !== 'undefined' ? window : globalThis);
