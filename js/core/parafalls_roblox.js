/* ¡Se me fue el camión! — Parafalls · dinámicas y objetivos Roblox Obby (V60.8.0, sin DOM).
   Se activa únicamente en la misión Parafalls (Cascadas del Cielo) y convive con `parafalls_builds.js`:
   - Balizas Blox (3 por tramo, 9 en total): cargan energía para el Portal final y cumplen contratos.
   - Aros del Cielo (4 por tramo, 12 en total): impulsan en el aire, recargan dash y multiplican la Racha Obby.
   - Resortes Blox (2 por tramo, 6 en total): súper salto hacia islas altas, aros y balizas.
   - Cajas de Paracaídas / Airdrops (2 por tramo, 6 en total): descienden con paracaídas y se rompen con
     patada, puñetazo, dash o salto encima para dar cristales, tablones, escudo/corazón y energía Hyper.
   - Bloques Fase Obby (2 por tramo, 6 en total): plataformas neón temporizadas en rutas laterales.
   - Racha Obby (×1..×5) y MODO HYPER BLOX (al llenar 100% energía: aura dorada, +velocidad, imán y ×2 puntos). */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  const TUNE = Object.freeze({
    streakWindow: 5.5,
    maxMult: 5,
    hyperMax: 100,
    hyperDuration: 9.0,
    ringBoostVy: -310,
    padBounceVy: -740,
    airdropFallSpeed: 105,
    airdropTriggerDist: 420,
    phaseSolid: 2.8,
    phaseWarn: 0.9,
    phaseGone: 1.4,
    phaseCycle: 5.1
  });

  // Diseño de dinámicas por escena (índices sobre sc.surfaces de cada página, fuera de la ruta rápida).
  const LAYOUT = [
    { // Escena 0 · El Descenso Inicial
      beacons: [
        { plat: 3, frac: 0.56, label: 'BALIZA DE LA CUMBRE' },
        { plat: 7, frac: 0.38, label: 'BALIZA DE LA CASCADA' },
        { plat: 12, frac: 0.34, label: 'BALIZA DEL PUENTE' }
      ],
      rings: [
        { x: 215, y: 245, pts: 150 },
        { x: -230, y: 455, pts: 150 },
        { x: 235, y: 560, pts: 180 },   // V70 reubicado sobre la cadena alta opcional
        { x: -245, y: 1270, pts: 180 }
      ],
      pads: [
        { plat: 4, frac: 0.28 },
        { plat: 9, frac: 0.28 }
      ],
      airdrops: [
        { plat: 5, frac: 0.30, reward: 'shield' },
        { plat: 12, frac: 0.72, reward: 'plank' }
      ],
      phaseBlocks: [
        { x1: -200, x2: -105, y: 715, offset: 0 },
        { x1: -340, x2: -245, y: 1030, offset: 2.1 }
      ]
    },
    { // Escena 1 · Las Cascadas Medias
      beacons: [
        { plat: 3, frac: 0.36, label: 'BALIZA DEL MIRADOR' },
        { plat: 8, frac: 0.66, label: 'BALIZA COLGANTE' },
        { plat: 15, frac: 0.64, label: 'BALIZA DEL SALTO' }
      ],
      rings: [
        { x: 240, y: 1900, pts: 160 },
        { x: -235, y: 2205, pts: 170 },   // V70 reubicado sobre la cadena alta opcional
        { x: -185, y: 2585, pts: 180 },
        { x: -230, y: 2890, pts: 200 }
      ],
      pads: [
        { plat: 6, frac: 0.50 },
        { plat: 14, frac: 0.50 }
      ],
      airdrops: [
        { plat: 3, frac: 0.76, reward: 'plank' },
        { plat: 15, frac: 0.26, reward: 'heart' }
      ],
      phaseBlocks: [
        { x1: 235, x2: 330, y: 2195, offset: 0.6 },
        { x1: -325, x2: -230, y: 2835, offset: 2.6 }
      ]
    },
    { // Escena 2 · La Plataforma Final
      beacons: [
        { plat: 0, frac: 0.62, label: 'BALIZA DEL ARCO' },
        { plat: 8, frac: 0.50, label: 'BALIZA CENTRAL' },
        { plat: 10, frac: 0.24, label: 'BALIZA DEL PORTAL' }
      ],
      rings: [
        { x: -240, y: 3365, pts: 180 },
        { x: -265, y: 3740, pts: 190 },
        { x: -235, y: 4085, pts: 200 },
        { x: -215, y: 4475, pts: 240 }
      ],
      pads: [
        { plat: 5, frac: 0.50 },
        { plat: 14, frac: 0.84 }
      ],
      airdrops: [
        { plat: 0, frac: 0.24, reward: 'shield' },
        { plat: 10, frac: 0.76, reward: 'plank' }
      ],
      phaseBlocks: [
        { x1: -345, x2: -245, y: 3685, offset: 1.0 },
        { x1: -345, x2: -245, y: 3985, offset: 3.1 }
      ]
    }
  ];

  function sortPlatforms(W) {
    for (const p of W.platforms) p.sortY = p.y;
    W.platforms.sort((a, b) => a.sortY - b.sortY);
    W.platformsSorted = true;
    W._dynPlatforms = null;
    W._dynN = -1;
  }

  function create(W, saved) {
    if (!W || !W.portal || !Array.isArray(W.scenes) || W.scenes.length !== 3) return null;
    const savedBeacons = new Set(saved && Array.isArray(saved.beacons) ? saved.beacons : []);
    const savedRings = new Set(saved && Array.isArray(saved.rings) ? saved.rings : []);
    const savedAirdrops = new Set(saved && Array.isArray(saved.airdrops) ? saved.airdrops : []);
    const savedSceneBonus = new Set(saved && Array.isArray(saved.sceneBonus) ? saved.sceneBonus : []);

    const beacons = [];
    const rings = [];
    const pads = [];
    const airdrops = [];
    const phaseBlocks = [];
    const stars = [];

    for (let s = 0; s < W.scenes.length; s++) {
      const sc = W.scenes[s], cfg = LAYOUT[s];
      if (!sc || !cfg) continue;
      const surfs = sc.surfaces || [];

      cfg.beacons.forEach((b, idx) => {
        const pl = surfs[b.plat];
        if (!pl) return;
        const id = 'pf-beacon-' + s + '-' + idx;
        beacons.push({
          id, scene: s, region: 'main', label: b.label,
          x: pl.x1 + (pl.x2 - pl.x1) * b.frac, y: pl.y, plat: pl,
          lit: savedBeacons.has(id), litT: savedBeacons.has(id) ? 1 : 0, phase: idx * 1.4 + s
        });
      });

      cfg.rings.forEach((r, idx) => {
        const id = 'pf-ring-' + s + '-' + idx;
        rings.push({
          id, scene: s, region: 'main',
          x: r.x, y: r.y, r: 30, pts: r.pts,
          got: savedRings.has(id), gotT: 0, phase: idx * 0.9 + s * 1.7
        });
      });

      cfg.pads.forEach((pd, idx) => {
        const pl = surfs[pd.plat];
        if (!pl) return;
        pads.push({
          id: 'pf-pad-' + s + '-' + idx, scene: s, region: 'main',
          x: pl.x1 + (pl.x2 - pl.x1) * pd.frac, y: pl.y, w: 46, plat: pl,
          springT: 0, cd: 0
        });
      });

      cfg.airdrops.forEach((ad, idx) => {
        const pl = surfs[ad.plat];
        if (!pl) return;
        const id = 'pf-drop-' + s + '-' + idx;
        const broken = savedAirdrops.has(id);
        const landX = pl.x1 + (pl.x2 - pl.x1) * ad.frac;
        const landY = pl.y;
        airdrops.push({
          id, scene: s, region: 'main', reward: ad.reward,
          x: landX, landX, landY,
          y: broken ? landY : Math.max(sc.startY + 45, landY - 230),
          state: broken ? 'broken' : 'waiting', // waiting -> falling -> landed -> broken
          sway: idx * 2.1 + s, brokenT: 0
        });
      });

      cfg.phaseBlocks.forEach((pb, idx) => {
        const id = 'pf-phase-' + s + '-' + idx;
        if (!W.platforms.some((p) => p.id === id)) {
          const plat = {
            id, kind: 'thin', drop: true, h: 11, theme: sc.theme, scene: s, region: 'main',
            x1: pb.x1, x2: pb.x2, y: pb.y, w: pb.x2 - pb.x1, sortY: pb.y, prevY: pb.y,
            dx: 0, dy: 0, occupied: [], draw: false, hidden: false, painted: false,
            phaseBlock: true, phaseOffset: pb.offset, phaseState: 'solid', gone: false
          };
          W.platforms.push(plat);
          phaseBlocks.push(plat);
        }
      });
      [2, 9].forEach((platIdx, idx) => {
        const pl = surfs[platIdx];
        if (!pl) return;
        stars.push({
          id: 'pf-star-' + s + '-' + idx,
          scene: s, region: 'main',
          x: Math.round(pl.x1 + (pl.x2 - pl.x1) * (idx === 0 ? 0.5 : 0.7)),
          y: Math.round(pl.y - 36),
          got: false, phase: s * 2 + idx
        });
      });
    }

    if (phaseBlocks.length) sortPlatforms(W);

    const state = {
      beacons, rings, pads, airdrops, phaseBlocks, stars,
      sceneBonus: savedSceneBonus,
      streak: Math.max(0, Number(saved && saved.streak) || 0),
      bestStreak: Math.max(0, Number(saved && saved.bestStreak) || 0),
      streakT: 0,
      energy: Math.max(0, Math.min(TUNE.hyperMax, Number(saved && saved.energy) || 0)),
      hyperT: Math.max(0, Number(saved && saved.hyperT) || 0),
      hyperCount: Math.max(0, Number(saved && saved.hyperCount) || 0),
      buildsCount: Math.max(0, Number(saved && saved.buildsCount) || 0),
      punches: Math.max(0, Number(saved && saved.punches) || 0),
      glideTime: Math.max(0, Number(saved && saved.glideTime) || 0),
      glideHintT: 0,
      airChain: 0,
      callout: null,
      calloutT: 0
    };
    return state;
  }

  function multOf(state) {
    if (!state) return 1;
    const base = Math.min(TUNE.maxMult, 1 + Math.floor(state.streak / 2));
    return state.hyperT > 0 ? base * 2 : base;
  }

  function setCallout(state, text, color) {
    state.callout = { text, color: color || '#8ff7ff' };
    state.calloutT = 2.0;
  }

  function addStreakAndEnergy(state, energyGain, events) {
    state.streak++;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.streakT = TUNE.streakWindow;
    if (state.hyperT <= 0) {
      state.energy = Math.min(TUNE.hyperMax, state.energy + energyGain);
      if (state.energy >= TUNE.hyperMax) {
        state.energy = TUNE.hyperMax;
        state.hyperT = TUNE.hyperDuration;
        state.hyperCount++;
        setCallout(state, '★ MODO HYPER BLOX · ×2 PUNTOS ★', '#ffe36e');
        events.push({ type: 'hyperStart', duration: TUNE.hyperDuration });
      }
    } else {
      // En Hyper Blox cada acción refresca ligeramente el temporizador (hasta el máximo).
      state.hyperT = Math.min(TUNE.hyperDuration, state.hyperT + 0.55);
    }
  }

  function update(W, P, state, region, dt) {
    if (!state || !P) return [];
    const events = [];
    const t = W.t || 0;

    if (state.calloutT > 0) {
      state.calloutT = Math.max(0, state.calloutT - dt);
      if (state.calloutT === 0) state.callout = null;
    }
    if (state.streakT > 0) {
      state.streakT = Math.max(0, state.streakT - dt);
      if (state.streakT === 0) state.streak = 0;
    }
    if (state.hyperT > 0) {
      state.hyperT = Math.max(0, state.hyperT - dt);
      state.energy = (state.hyperT / TUNE.hyperDuration) * TUNE.hyperMax;
      if (state.hyperT === 0) {
        state.energy = 0;
        events.push({ type: 'hyperEnd' });
      }
    }
    P.hyperBlox = state.hyperT > 0;
    if (P.ground) state.airChain = 0;
    if (P.parachute) state.glideTime += dt;
    if (!P.ground && P.vy > 180 && state.glideTime < 0.35) state.glideHintT = Math.min(2.5, state.glideHintT + dt);
    else state.glideHintT = Math.max(0, state.glideHintT - dt * 2);

    // 1. Ciclo de Bloques Fase Obby (plataformas neón temporizadas).
    for (const pb of state.phaseBlocks) {
      const cyc = ((t + pb.phaseOffset) % TUNE.phaseCycle + TUNE.phaseCycle) % TUNE.phaseCycle;
      if (cyc < TUNE.phaseSolid) { pb.phaseState = 'solid'; pb.gone = false; }
      else if (cyc < TUNE.phaseSolid + TUNE.phaseWarn) { pb.phaseState = 'warn'; pb.gone = false; }
      else {
        pb.phaseState = 'gone';
        pb.gone = true;
        if (P.ground === pb) P.ground = null;
      }
    }

    if (region !== 'main' || P.dead) return events;

    const foot = P.y + P.h / 2;
    const attacking = P.kickT > 0 || P.dashT > 0;

    // 2. Balizas Blox del Portal.
    for (const b of state.beacons) {
      if (b.lit) { b.litT = Math.min(1, b.litT + dt * 2.5); continue; }
      const reachX = attacking ? 56 : 36;
      if (Math.abs(P.x - b.x) <= reachX && Math.abs(foot - b.y) <= 58) {
        b.lit = true;
        b.litT = 0.05;
        addStreakAndEnergy(state, 28, events);
        const mult = multOf(state);
        const pts = 250 * mult;
        const litInScene = state.beacons.filter((q) => q.scene === b.scene && q.lit).length;
        const totalInScene = state.beacons.filter((q) => q.scene === b.scene).length;
        const litTotal = state.beacons.filter((q) => q.lit).length;
        setCallout(state, '◈ ' + b.label + ' +' + pts, '#79ffcf');
        events.push({
          type: 'beacon', beacon: b, pts, gems: 2, mult,
          litInScene, totalInScene, litTotal, total: state.beacons.length
        });
        if (litInScene >= totalInScene && !state.sceneBonus.has(b.scene)) {
          state.sceneBonus.add(b.scene);
          const bonusPts = 400 * (state.hyperT > 0 ? 2 : 1);
          addStreakAndEnergy(state, 35, events);
          setCallout(state, '★ BALIZAS DEL TRAMO ' + (b.scene + 1) + ' COMPLETAS +' + bonusPts, '#ffe573');
          events.push({ type: 'sceneBeaconsComplete', scene: b.scene, pts: bonusPts, gems: 4 });
        }
      }
    }

    // 3. Aros del Cielo (Obby Sky Rings).
    const ringGrab = state.hyperT > 0 ? 48 : 38;
    for (const r of state.rings) {
      if (r.got) { r.gotT = Math.min(1, r.gotT + dt * 3); continue; }
      if (Math.hypot(P.x - r.x, P.y - r.y) <= r.r + ringGrab * 0.65) {
        r.got = true;
        r.gotT = 0.01;
        // Impulso aéreo + recarga de dash + reinicio de altura de caída.
        P.vy = Math.min(P.vy, TUNE.ringBoostVy);
        P.noCut = true;
        P.airDashes = (NS.CONFIG && NS.CONFIG.phys ? NS.CONFIG.phys.airDashes : 1);
        P.airTopFoot = P.y + P.h / 2;
        state.airChain = (state.airChain || 0) + 1;
        const chainBonus = state.airChain >= 2 ? 8 : 0;
        if (state.airChain >= 3) {
          if (W.foes) {
            for (const f of W.foes) {
              if (!f || f.dead || f.isBoss || f.boss || f.region !== 'main') continue;
              if (Math.hypot(f.x - P.x, f.y - P.y) < 240) f.stunT = Math.max(f.stunT || 0, 1.8);
            }
          }
          if (W.shots && W.shots.length) {
            W.shots = W.shots.filter((sh) => Math.hypot(sh.x - P.x, sh.y - P.y) >= 240);
          }
        }
        addStreakAndEnergy(state, 22 + chainBonus, events);
        const mult = multOf(state);
        const pts = r.pts * mult + (state.airChain >= 2 ? 60 * state.airChain : 0);
        setCallout(state, state.airChain >= 3 ? '⚡ ONDA DEL CIELO ×' + state.airChain + ' +' + pts : state.airChain >= 2 ? '◎ CADENA AÉREA ×' + state.airChain + ' +' + pts : '◎ ARO DEL CIELO ×' + mult + ' +' + pts, '#7ef5ff');
        events.push({
          type: 'ring', ring: r, pts, gems: 1, mult, airChain: state.airChain,
          gotTotal: state.rings.filter((q) => q.got).length, total: state.rings.length
        });
      }
    }

    // 4. Resortes Blox (Jump Pads Obby).
    for (const pd of state.pads) {
      if (pd.springT > 0) pd.springT = Math.max(0, pd.springT - dt * 3.5);
      if (pd.cd > 0) { pd.cd = Math.max(0, pd.cd - dt); continue; }
      const nearX = Math.abs(P.x - pd.x) <= pd.w * 0.55 + P.w * 0.35;
      const nearY = foot >= pd.y - 16 && foot <= pd.y + 14 && P.vy >= -40;
      if (nearX && nearY) {
        P.vy = TUNE.padBounceVy;
        P.ground = null;
        P.noCut = true;
        P.airDashes = (NS.CONFIG && NS.CONFIG.phys ? NS.CONFIG.phys.airDashes : 1);
        P.airTopFoot = pd.y;
        pd.springT = 1;
        pd.cd = 0.25;
        addStreakAndEnergy(state, 10, events);
        setCallout(state, '▲ RESORTE BLOX', '#a8ff6b');
        events.push({ type: 'springPad', pad: pd, pts: 60 * multOf(state) });
      }
    }

    // 5. Cajas de Paracaídas (Airdrops Roblox).
    for (const ad of state.airdrops) {
      if (ad.state === 'broken') { ad.brokenT = Math.min(1, ad.brokenT + dt * 3); continue; }
      if (ad.state === 'waiting') {
        if (Math.abs(P.y - ad.landY) <= TUNE.airdropTriggerDist && Math.abs(P.x - ad.landX) <= 520) {
          ad.state = 'falling';
        }
      } else if (ad.state === 'falling') {
        ad.y = Math.min(ad.landY, ad.y + TUNE.airdropFallSpeed * dt);
        ad.x = ad.landX + Math.sin(t * 2.6 + ad.sway) * 14;
        if (ad.y >= ad.landY) { ad.y = ad.landY; ad.x = ad.landX; ad.state = 'landed'; }
      }
      if (ad.state === 'falling' || ad.state === 'landed') {
        const boxCenterY = ad.y - 18;
        const stomp = !P.ground && P.vy > 40 && Math.abs(P.x - ad.x) <= 34 && Math.abs(foot - (ad.y - 32)) <= 24;
        const hit = attacking && Math.abs(P.x + (P.face || 1) * 18 - ad.x) <= 48 && Math.abs(P.y - boxCenterY) <= 44;
        const touch = Math.abs(P.x - ad.x) <= 28 && Math.abs(P.y - boxCenterY) <= 30;
        if (stomp || hit || touch) {
          ad.state = 'broken';
          ad.brokenT = 0.01;
          if (stomp) { P.vy = -380; P.noCut = true; P.airTopFoot = P.y + P.h / 2; }
          addStreakAndEnergy(state, 34, events);
          const mult = multOf(state);
          const pts = 200 * mult;
          setCallout(state, '▣ CAJA PARACAÍDAS +' + pts, '#ffb866');
          events.push({
            type: 'airdrop', airdrop: ad, pts, gems: 3, reward: ad.reward, mult,
            openedTotal: state.airdrops.filter((q) => q.state === 'broken').length, total: state.airdrops.length
          });
        }
      }
    }

    // 6. Estrellas Obby de Velocidad
    if (P.obbyStarT > 0) P.obbyStarT = Math.max(0, P.obbyStarT - dt);
    if (state.stars) {
      for (const st of state.stars) {
        st.phase += dt * 4;
        if (st.got) continue;
        if (Math.hypot(P.x - st.x, P.y - st.y) < 34) {
          st.got = true;
          P.obbyStarT = 2.6;
          addStreakAndEnergy(state, 18, events);
          const mult = multOf(state);
          const pts = 220 * mult;
          setCallout(state, '★ ESTRELLA OBBY ×' + mult + ' +' + pts, '#fde047');
          events.push({ type: 'obbyStar', star: st, pts, gems: 1, mult });
        }
      }
    }

    return events;
  }

  function onBuild(state) {
    if (!state) return [];
    const events = [];
    state.buildsCount++;
    addStreakAndEnergy(state, 32, events);
    const pts = 350 * multOf(state);
    setCallout(state, '⚒ CONSTRUCCIÓN BLOX +' + pts, '#85ffd2');
    events.push({ type: 'buildBonus', pts, gems: 3 });
    return events;
  }

  function onFoeKill(state, punch) {
    if (!state) return [];
    const events = [];
    if (punch) state.punches++;
    addStreakAndEnergy(state, punch ? 24 : 16, events);
    if (punch) setCallout(state, '★ ¡PUÑETAZO BLOX! ×' + multOf(state), '#ffd966');
    return events;
  }

  function sceneCounts(state, scene) {
    if (!state) return { beaconsLit: 0, beaconsTotal: 0, ringsGot: 0, ringsTotal: 0, dropsOpen: 0, dropsTotal: 0 };
    const sb = state.beacons.filter((b) => b.scene === scene);
    const sr = state.rings.filter((r) => r.scene === scene);
    const sd = state.airdrops.filter((d) => d.scene === scene);
    return {
      beaconsLit: sb.filter((b) => b.lit).length, beaconsTotal: sb.length,
      ringsGot: sr.filter((r) => r.got).length, ringsTotal: sr.length,
      dropsOpen: sd.filter((d) => d.state === 'broken').length, dropsTotal: sd.length
    };
  }

  function summary(state, buildState) {
    if (!state) return null;
    const beaconsLit = state.beacons.filter((b) => b.lit).length;
    const beaconsTotal = state.beacons.length;
    const ringsGot = state.rings.filter((r) => r.got).length;
    const ringsTotal = state.rings.length;
    const dropsOpen = state.airdrops.filter((d) => d.state === 'broken').length;
    const dropsTotal = state.airdrops.length;
    const buildsDone = buildState ? buildState.built.size : state.buildsCount;
    const pct = Math.round(((beaconsLit + ringsGot + dropsOpen + buildsDone) / Math.max(1, beaconsTotal + ringsTotal + dropsTotal + 3)) * 100);
    const obbyRank = pct >= 85 ? 'S' : pct >= 55 ? 'A' : pct >= 25 ? 'B' : 'C';
    const bonusBank = beaconsLit * 2 + ringsGot + dropsOpen * 2 + buildsDone * 3;
    return {
      beaconsLit, beaconsTotal, ringsGot, ringsTotal, dropsOpen, dropsTotal,
      buildsDone, bestStreak: state.bestStreak, hyperCount: state.hyperCount,
      punches: state.punches, pct, obbyRank, bonusBank
    };
  }

  function snapshot(state) {
    if (!state) return null;
    return {
      beacons: state.beacons.filter((b) => b.lit).map((b) => b.id),
      rings: state.rings.filter((r) => r.got).map((r) => r.id),
      airdrops: state.airdrops.filter((d) => d.state === 'broken').map((d) => d.id),
      sceneBonus: [...state.sceneBonus],
      streak: state.streak, bestStreak: state.bestStreak,
      energy: state.energy, hyperT: state.hyperT, hyperCount: state.hyperCount,
      buildsCount: state.buildsCount, punches: state.punches, glideTime: state.glideTime
    };
  }

  function applyVictory(save, sum) {
    if (!save || typeof save !== 'object' || !sum) return 0;
    if (!save.parafallsObby || typeof save.parafallsObby !== 'object') {
      save.parafallsObby = { bestPct: 0, bestBeacons: 0, bestRings: 0, bestDrops: 0, bestStreak: 0, bestRank: 'C' };
    }
    const o = save.parafallsObby;
    const order = { C: 1, B: 2, A: 3, S: 4 };
    o.bestPct = Math.max(o.bestPct | 0, sum.pct | 0);
    o.bestBeacons = Math.max(o.bestBeacons | 0, sum.beaconsLit | 0);
    o.bestRings = Math.max(o.bestRings | 0, sum.ringsGot | 0);
    o.bestDrops = Math.max(o.bestDrops | 0, sum.dropsOpen | 0);
    o.bestStreak = Math.max(o.bestStreak | 0, sum.bestStreak | 0);
    if ((order[sum.obbyRank] || 0) > (order[o.bestRank] || 0)) o.bestRank = sum.obbyRank;
    const bonus = sum.bonusBank | 0;
    if (bonus > 0) save.bank = (save.bank | 0) + bonus;
    return bonus;
  }

  NS.ParafallsRoblox = {
    TUNE, LAYOUT, create, update, onBuild, onFoeKill,
    multOf, sceneCounts, summary, snapshot, applyVictory
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
