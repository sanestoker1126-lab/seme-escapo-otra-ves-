/* ¡Se me fue el camión! — MISIÓN 2 · GUADALAJARA: VIDA TAPATÍA INTERACTIVA (V60.12.0 · lógica pura sin DOM).
   Aislado exclusivamente a `missionId === 'guadalajara'` (14 tramos tapatíos).
   No modifica plataformas, colisiones ni velocidades base de la campaña grabada.

   Dinámicas tapatías:
   · Carritos de Tejuino y Tortas Ahogadas (14 totales, 1 por tramo): recuperan +1 ♥ (o Escudo Tapatío),
     +250 PTS × racha, +2 cristales y +28 carga ¡FIESTA TAPATÍA!.
   · Bocinas de Mariachi (14 totales, 1 por tramo): tocan fanfarria de trompetas, lanzan notas doradas y
     aturden por 2,6 s a los enemigos cercanos (+280 PTS × racha, +2 cristales, +30 carga Fiesta).
   · Paradas Exprés Ruta 6 (14 totales, 1 por tramo): registran el paso del camión, recargan dash aéreo,
     +180 PTS × racha, +1 cristal y +20 carga Fiesta.
   · Huacales de Naranjas (14 totales, 1 por tramo): al patearlos/dash estallan en frutas que golpean
     enemigos cercanos (+200 PTS × racha, +2 cristales, +22 carga Fiesta).
   · Toldos Tapatíos (14 totales, 1 por tramo): al saltar manteniendo SALTAR rebotan hacia arriba (vy = -670).
   · ¡MODO FIESTA TAPATÍA! (9 s al llegar a 100): lluvia de pétalos de jacaranda y chispas doradas,
     aura violeta/dorada, imán de cristales (185 u), puntuación ×2 y dash potenciado (2 HP). */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  const FIESTA_MAX = 100;
  const FIESTA_DUR = 9.0;
  const STREAK_TTL = 7.5;
  /* V66 · Cinco actos sobre las escenas reales de la misión (0–13): antes apuntaban a 0/4/8/12/16 y el
     Acto V nunca ocurría (routeComplete era imposible). Ahora: I salida (0 guadalajara), II portales
     (4 portales), III metro (7 metro), IV fiesta (10 tlaquepaque) y V última parada (13 plaza).
     `goal` es el objetivo corto que muestra el HUD de actos. */
  const ROUTE_BEATS = [
    { at: 0, title: 'ACTO I · LA SALIDA', goal: 'SIGUE LAS PARADAS AZULES', text: 'La Ruta 6 se está yendo. Activa la primera señal y consigue que el camión vuelva a verte.' },
    { at: 4, title: 'ACTO II · EL CENTRO SE CIERRA', goal: 'CRUZA LOS PORTALES', text: 'Los Zopilotes bloquearon los portales. Usa el mariachi y los huacales para abrir el corredor.' },
    { at: 7, title: 'ACTO III · LA RUTA FANTASMA', goal: 'BAJA AL METRO · LÍNEA 3', text: 'El camión cambió de recorrido y la ruta baja al metro. Sigue las paradas azules: cada registro revela el siguiente atajo.' },
    { at: 10, title: 'ACTO IV · FIESTA DE EMERGENCIA', goal: 'LLENA LA FIESTA TAPATÍA', text: 'Tlaquepaque, el andén y la barranca son la última oportunidad. Llena la Fiesta Tapatía para cruzar la ciudad a toda velocidad.' },
    { at: 13, title: 'ACTO V · ÚLTIMA PARADA', goal: 'ALCANZA LA RUTA 6', text: 'La Plaza de las Jacarandas está delante. Derrota al guardián y alcanza la Ruta 6 antes del cierre.' }
  ];

  /* V72 · Kit disfrazado por lugar (mismos ids y recompensas): el puesto, el toldo y las luces
     se llaman y se visten como el sitio — en la barranca no hay guirnalda urbana, hay luciérnagas;
     en la estación las luces cuelgan sobre los andenes, nunca sobre las vías. */
  const KIT = {
    guadalajara: { stall: 'TEJUINO', stripe: '#e11d48', awning: '#ec4899' },
    gdl_noche: { stall: 'TACOS DE NOCHE', stripe: '#7c3aed', awning: '#5a6aa8' },
    azoteas: { stall: 'AGUAS FRESCAS', stripe: '#0891b2', awning: '#f59e0b' },
    centro_historico: { stall: 'TORTAS AHOGADAS', stripe: '#dc2626', awning: '#c96a72' },
    portales: { stall: 'ELOTES', stripe: '#16a34a', awning: '#06b6d4' },
    zapopan: { stall: 'BIRRIA', stripe: '#b45309', awning: '#8a5aa8' },
    arcadas: { stall: 'LONCHES', stripe: '#ea580c', awning: '#f59e0b' },
    metro: { stall: 'DULCES L3', stripe: '#a8325a', awning: '#06b6d4' },
    mercado_tapatio: { stall: 'TORTAS AHOGADAS', stripe: '#dc2626', awning: '#e08a72' },
    parque_metropolitano: { stall: 'COCOS Y AGUAS', stripe: '#16a34a', awning: '#22c55e' },
    tlaquepaque: { stall: 'TEJUINO', stripe: '#db2777', awning: '#ec4899' },
    anden_tren_ligero: { stall: 'CAFÉ DE ANDÉN', stripe: '#a8325a', awning: '#e8b84e' },
    barranca_verde: { stall: 'MIRADOR · AGUAS', stripe: '#2c7a52', awning: '#4c8a4c' },
    plaza_jacarandas: { stall: 'TEJUINO', stripe: '#7c3aed', awning: '#a855f7' }
  };
  /* V72 · Meta corta del tramo actual para el HUD (jerarquía: misión del contrato arriba;
     aquí solo «ahora» del lugar, sin el objetivo de un acto viejo). */
  const SCENE_GOALS = {
    guadalajara: 'AHORA: LOS ARCOS → COLONIAS', gdl_noche: 'AHORA: COLONIAS → AZOTEAS',
    azoteas: 'AHORA: AZOTEAS → CENTRO', centro_historico: 'AHORA: CATEDRAL → PORTALES',
    portales: 'AHORA: PORTALES → ZAPOPAN', zapopan: 'AHORA: BASÍLICA → ARCADAS',
    arcadas: 'AHORA: TERMINAL → LÍNEA 3', metro: 'AHORA: LÍNEA 3 → MERCADO',
    mercado_tapatio: 'AHORA: MERCADO → PARQUE', parque_metropolitano: 'AHORA: PARQUE → TLAQUEPAQUE',
    tlaquepaque: 'AHORA: TLAQUEPAQUE → ESTACIÓN', anden_tren_ligero: 'AHORA: VÍAS DE FRENTE → BARRANCA',
    barranca_verde: 'AHORA: BARRANCA → PLAZA', plaza_jacarandas: 'AHORA: PLAZA · ALCANZA LA RUTA 6'
  };
  const STALL_TYPES = [
    { label: 'TEJUINO', stripe: '#e11d48', accent: '#fde047' },
    { label: 'TORTAS AHOGADAS', stripe: '#dc2626', accent: '#fb923c' },
    { label: 'ELOTES', stripe: '#16a34a', accent: '#facc15' }
  ];

  function isGuadalajaraWorld(W) {
    return !!(W && W.scenes && W.scenes.length >= 10 && W.scenes[0] && W.scenes[0].id === 'guadalajara');
  }

  function build(W) {
    if (!isGuadalajaraWorld(W)) return null;

    const stalls = [];
    const mariachis = [];
    const stops = [];
    const crates = [];
    const awnings = [];
    const lights = [];

    for (let sc = 0; sc < W.scenes.length; sc++) {
      const scene = W.scenes[sc];
      const plats = W.platforms
        .filter((p) => p.scene === sc && p.region === 'main' && !p.drop && p.w >= 110 && p.y >= scene.startY + 40 && p.y <= scene.endY - 90 &&
          p.metro !== 'track' && p.metro !== 'roof')   // V64.2: nada de puestos ni toldos sobre las vías del metro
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

      const used = new Set();

      // 1) Carrito de Tejuino / Tortas Ahogadas (el primero visible al iniciar Tramo 1)
      const pStall = pickPlat(sc === 0 ? 0.10 : 0.22, used);
      used.add(pStall.id);
      const stInfo = KIT[scene.id] || STALL_TYPES[sc % STALL_TYPES.length];   // V72 disfraz por lugar
      const sx = sc === 0
        ? Math.max(pStall.x1 + 44, Math.min(pStall.x2 - 44, 230 - 110))
        : pStall.x1 + pStall.w * (sc % 2 === 0 ? 0.35 : 0.65);
      stalls.push({
        id: 'stall_' + sc,
        look: scene.id === 'barranca_verde' ? 'mirador' : scene.id === 'metro' ? 'kiosco-l3' : 'carrito',   // V73 disfraz real
        scene: sc,
        x: Math.round(sx),
        y: Math.round(pStall.y),
        label: stInfo.label || stInfo.stall,
        stripe: stInfo.stripe,
        accent: stInfo.accent || '#fde047',
        used: false,
        steamPhase: sc * 1.1
      });

      // 2) Bocina de Mariachi
      const pMar = pickPlat(sc === 0 ? 0.38 : 0.48, used);
      used.add(pMar.id);
      mariachis.push({
        id: 'mar_' + sc,
        look: scene.id === 'barranca_verde' ? 'totem' : 'bocina',
        scene: sc,
        x: Math.round(pMar.x1 + pMar.w * (sc % 2 === 0 ? 0.72 : 0.28)),
        y: Math.round(pMar.y),
        played: false,
        waveT: 0,
        waveR: 0
      });

      // 3) Parada Exprés Ruta 6
      const pStop = pickPlat(sc === 0 ? 0.14 : 0.66, used);
      used.add(pStop.id);
      const stopX = sc === 0
        ? Math.max(pStop.x1 + 36, Math.min(pStop.x2 - 36, 230 + 115))
        : pStop.x1 + pStop.w * 0.5;
      stops.push({
        id: 'stop_' + sc,
        look: scene.id === 'barranca_verde' ? 'senal-sendero' : scene.id === 'metro' ? 'senal-l3' : 'parada-r6',
        scene: sc,
        x: Math.round(stopX),
        y: Math.round(pStop.y),
        checked: false,
        pulse: sc * 0.8
      });

      // 4) Huacal de Naranjas
      const pCrate = pickPlat(sc === 0 ? 0.58 : 0.34, used);
      used.add(pCrate.id);
      crates.push({
        id: 'crate_' + sc,
        look: scene.id === 'barranca_verde' ? 'tronco' : 'huacal',
        scene: sc,
        x: Math.round(pCrate.x1 + pCrate.w * (sc % 2 === 0 ? 0.26 : 0.74)),
        y: Math.round(pCrate.y),
        smashed: false
      });

      // 5) Toldo Tapatío saltarín
      const pAwn = pickPlat(sc === 0 ? 0.76 : 0.80, used);
      awnings.push({
        id: 'awn_' + sc,
        look: scene.id === 'barranca_verde' ? 'hoja' : 'toldo',
        scene: sc,
        x: Math.round(pAwn.x1 + pAwn.w * (sc % 2 === 0 ? 0.8 : 0.2)),
        y: Math.round(pAwn.y),
        w: 66,
        color: (KIT[scene.id] && KIT[scene.id].awning) || ['#ec4899', '#8b5cf6', '#f59e0b', '#06b6d4'][sc % 4],
        squish: 0,
        cd: 0
      });

      // 6) Luces del lugar (2 por tramo, excepto Metro subterráneo): guirnalda urbana, sombrillas
      // en Tlaquepaque/centro/mercado, luciérnagas en la barranca y focos sobre los andenes.
      if (scene.id === 'anden_tren_ligero') {
        const andenes = plats.filter((pl) => pl.metro === 'anden' && pl.w >= 200).slice(0, 2);
        andenes.forEach((pl, k) => lights.push({
          scene: sc, x1: Math.round(pl.x1 + 24), x2: Math.round(pl.x2 - 24), y: Math.round(pl.y - 52),
          sag: 16, umbrellas: false, kind: 'anden', seed: sc * 5 + k
        }));
      } else if (scene.id !== 'metro') {
        // V73: guirnaldas ANCLADAS a plataformas reales del tramo (antes cruzaban todo el
        // ancho a una altura arbitraria, colgando de la nada sobre el vacío).
        for (let k = 0; k < 2; k++) {
          const pl = pickPlat(k === 0 ? 0.30 : 0.72, null);
          if (!pl || pl.w < 140) continue;
          lights.push({
            scene: sc,
            x1: Math.round(pl.x1 + 18),
            x2: Math.round(pl.x2 - 18),
            y: Math.round(pl.y - 84),
            platY: Math.round(pl.y),
            sag: 18 + (k % 2) * 8,
            umbrellas: scene.id === 'tlaquepaque' || scene.id === 'centro_historico' || scene.id === 'mercado_tapatio',
            kind: scene.id === 'barranca_verde' ? 'luciernagas' : 'guirnalda',
            seed: sc * 5 + k
          });
        }
      }
    }

    return {
      stalls,
      mariachis,
      stops,
      crates,
      awnings,
      lights,
      notes: [],
      petals: [],
      stallsGot: 0,
      mariachisPlayed: 0,
      stopsChecked: 0,
      cratesSmashed: 0,
      streak: 0,
      maxStreak: 0,
      streakT: 0,
      fiesta: 0,
      fiestaMax: FIESTA_MAX,
      fiestaT: 0,
      fiestaCount: 0,
      score: 0,
      t: 0,
      callout: '',
      calloutT: 0,
      calloutColor: '#facc15',
      routeBeats: ROUTE_BEATS.map(() => false),
      routeBeat: -1,
      lastScene: -1,
      routeGoal: 'SIGUE LAS PARADAS AZULES'
    };
  }

  function addStreak(T, n = 1, foes = null, px = 0, py = 0) {
    const prev = T.streak || 0;
    T.streak = Math.min(5, prev + n);
    if (T.streak > T.maxStreak) T.maxStreak = T.streak;
    T.streakT = STREAK_TTL;
    if (T.streak === 5 && prev < 5 && foes) {
      for (let i = 0; i < foes.length; i++) {
        const f = foes[i];
        if (f && !f.dead && f.region === 'main' && Math.hypot(f.x - px, f.y - py) < 250) {
          f.stunT = Math.max(f.stunT || 0, 1.8);
        }
      }
      spawnPetals(T, px, py - 18, 16);
    }
    return Math.max(1, T.streak);
  }

  function spawnPetals(T, x, y, count = 16) {
    const cols = ['#c084fc', '#a855f7', '#ffd84d', '#fb7185', '#38bdf8'];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (i % 3) * 0.22;
      const spd = 65 + (i % 5) * 38;
      T.petals.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 85,
        rot: i * 0.6,
        vr: (i % 2 === 0 ? 1 : -1) * 6,
        col: cols[i % cols.length],
        life: 0.95 + (i % 4) * 0.2
      });
    }
    if (T.petals.length > 90) T.petals.splice(0, T.petals.length - 90);
  }

  function spawnNotes(T, x, y) {
    const syms = ['♪', '♫', '🎺'];
    for (let i = 0; i < 6; i++) {
      T.notes.push({
        x: x + (i - 2.5) * 14,
        y: y - 20,
        vx: (i - 2.5) * 28,
        vy: -75 - (i % 3) * 24,
        sym: syms[i % syms.length],
        life: 1.2
      });
    }
    if (T.notes.length > 30) T.notes.splice(0, T.notes.length - 30);
  }

  function addFiesta(T, amount, x, y, emit) {
    if (!T) return false;
    if (T.fiestaT > 0) {
      T.fiestaT = Math.min(FIESTA_DUR + 2.5, T.fiestaT + amount * 0.03);
      return false;
    }
    T.fiesta = Math.min(FIESTA_MAX, (T.fiesta || 0) + amount);
    if (T.fiesta >= FIESTA_MAX) {
      T.fiesta = 0;
      T.fiestaT = FIESTA_DUR;
      T.fiestaCount += 1;
      T.callout = '🎺 ★ ¡FIESTA TAPATÍA! IMÁN + GOLPE ×2 ★';
      T.calloutT = 2.5;
      T.calloutColor = '#ffd84d';
      spawnPetals(T, x, y, 26);
      if (emit) emit('gdlFiesta', { count: T.fiestaCount });
      return true;
    }
    return false;
  }

  function grantPoints(G, T, basePts, extraGems = 0) {
    const mult = Math.max(1, T.streak || 1) * (T.fiestaT > 0 ? 2 : 1);
    const pts = Math.round(basePts * mult);
    T.score += pts;
    if (G && G.run) {
      G.run.score = (G.run.score || 0) + pts;
      if (extraGems > 0) G.run.gems = (G.run.gems || 0) + extraGems;
    }
    return pts;
  }

  function onFoeDefeated(G, foe, emit) {
    const T = G && G.run && G.run.guadalajaraTapatio;
    if (!T || G.room) return;
    addStreak(T, 1, G.world && G.world.foes, foe ? foe.x : G.P.x, foe ? foe.y : G.P.y);
    addFiesta(T, foe && foe.isBoss ? 45 : 15, foe ? foe.x : G.P.x, foe ? foe.y : G.P.y, emit);
  }

  function step(G, dt, inp, emit) {
    const T = G && G.run && G.run.guadalajaraTapatio;
    if (!T || !G.P || !G.world || G.room) return;
    const P = G.P, W = G.world;
    T.t += dt;

    // Cinco actos convierten el recorrido largo en una persecución con propósito.
    const scene = Number.isFinite(G.tramo) ? G.tramo : 0;
    if (scene !== T.lastScene) {
      T.lastScene = scene;
      const beat = ROUTE_BEATS.reduce((best, item, i) => item.at <= scene ? i : best, -1);
      if (beat >= 0 && !T.routeBeats[beat]) {
        // Marca también los actos anteriores: entrar a un tramo avanzado (checkpoint/reintento) no debe
        // dejar routeComplete imposible; el aviso es solo del acto actual.
        for (let i = 0; i <= beat; i++) T.routeBeats[i] = true;
        T.routeBeat = beat;
        T.routeGoal = SCENE_GOALS[(W.scenes[scene] || {}).id] || ROUTE_BEATS[beat].goal;   // V72 meta del lugar
        if (scene === ROUTE_BEATS[beat].at) {   // V72: el banner del acto solo en su tramo (no «metro» en el parque)
          T.callout = ROUTE_BEATS[beat].title;
          T.calloutT = 3.8;
          T.calloutColor = '#facc15';
          if (emit) emit('gdlBeat', { beat, chapter: ROUTE_BEATS[beat], scene });
        }
      } else if (beat >= 0) {
        T.routeBeat = Math.max(T.routeBeat, beat);
        T.routeGoal = SCENE_GOALS[(W.scenes[scene] || {}).id] || ROUTE_BEATS[T.routeBeat].goal;
      }
    }

    if (T.calloutT > 0) T.calloutT = Math.max(0, T.calloutT - dt);
    if (T.streakT > 0) {
      T.streakT = Math.max(0, T.streakT - dt);
      if (T.streakT === 0) T.streak = 0;
    }

    // Modo ¡FIESTA TAPATÍA!
    if (T.fiestaT > 0) {
      T.fiestaT = Math.max(0, T.fiestaT - dt);
      for (const pk of W.pickups) {
        if (pk.got || pk.type !== 'gem' || pk.region !== 'main') continue;
        const dx = P.x - pk.x, dy = P.y - pk.y;
        const d = Math.hypot(dx, dy);
        if (d > 1 && d < 185) {
          const pull = Math.min(d, 370 * dt);
          pk.x += (dx / d) * pull;
          pk.y += (dy / d) * pull;
        }
      }
    }

    // Pétalos y notas musicales (compactación sin asignar nuevos arreglos)
    let pw = 0;
    for (let i = 0; i < T.petals.length; i++) {
      const pt = T.petals[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 260 * dt; pt.rot += pt.vr * dt; pt.life -= dt;
      if (pt.life > 0) T.petals[pw++] = pt;
    }
    T.petals.length = pw;
    let nw = 0;
    for (let i = 0; i < T.notes.length; i++) {
      const n = T.notes[i];
      n.x += n.vx * dt; n.y += n.vy * dt; n.life -= dt;
      if (n.life > 0) T.notes[nw++] = n;
    }
    T.notes.length = nw;

    const px = P.x, py = P.y;
    const attacking = P.kickT > 0 || P.dashT > 0;

    // 1) Carritos de Tejuino / Tortas Ahogadas
    for (const st of T.stalls) {
      st.steamPhase += dt * 2.8;
      if (st.used) continue;
      const dist = Math.hypot(px - st.x, py - (st.y - 26));
      if (dist < (attacking ? 68 : 42)) {
        st.used = true;
        T.stallsGot += 1;
        addStreak(T, 1, W.foes, px, py);
        const pts = grantPoints(G, T, 250, 2);
        spawnPetals(T, st.x, st.y - 28, 12);
        let gift = '+4 CRISTALES';
        if (P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + 1); gift = '+1 ♥ BIEN FRÍO'; }
        else if (G && G.run) G.run.gems = (G.run.gems || 0) + 2;
        addFiesta(T, 28, st.x, st.y - 28, emit);
        T.callout = '🥤 ' + st.label + ' · ' + gift + ' · +' + pts;
        T.calloutT = 1.8;
        T.calloutColor = '#fbbf24';
        if (emit) emit('gdlStall', { stall: st, gift, pts });
      }
    }

    // 2) Bocinas de Mariachi
    for (const m of T.mariachis) {
      if (m.waveT > 0) { m.waveT = Math.max(0, m.waveT - dt); m.waveR += 270 * dt; }
      if (m.played) continue;
      const dist = Math.hypot(px - m.x, py - (m.y - 24));
      if (attacking && dist < 72) {
        m.played = true;
        m.waveT = 1.2;
        m.waveR = 16;
        T.mariachisPlayed += 1;
        addStreak(T, 1, W.foes, px, py);
        let stunned = 0;
        for (const f of W.foes) {
          if (f.dead || f.scene !== m.scene || f.region !== 'main') continue;
          if (Math.hypot(f.x - m.x, f.y - m.y) < 420) {
            f.stunT = Math.max(f.stunT || 0, 2.6);
            stunned += 1;
          }
        }
        let shotsCleared = 0;
        if (W.shots && W.shots.length) {
          W.shots = W.shots.filter((sh) => {
            if (Math.hypot(sh.x - m.x, sh.y - (m.y - 20)) < 420) { shotsCleared++; return false; }
            return true;
          });
        }
        const pts = grantPoints(G, T, 280 + shotsCleared * 45, 2);
        spawnNotes(T, m.x, m.y - 20);
        addFiesta(T, 30, m.x, m.y - 24, emit);
        T.callout = stunned > 0
          ? '🎺 ¡SON DE MARIACHI! ' + stunned + ' ATURDIDO' + (stunned > 1 ? 'S' : '') + ' · +' + pts
          : '🎺 ¡VIVA GUADALAJARA! · +' + pts;
        T.calloutT = 1.9;
        T.calloutColor = '#fde047';
        if (emit) emit('gdlMariachi', { mariachi: m, stunned, shotsCleared, pts });
      }
    }

    // 3) Paradas Exprés Ruta 6
    for (const s of T.stops) {
      s.pulse += dt * 3;
      if (s.checked) continue;
      const dist = Math.hypot(px - s.x, py - (s.y - 28));
      if (dist < 44) {
        s.checked = true;
        T.stopsChecked += 1;
        addStreak(T, 1, W.foes, px, py);
        P.airDashes = Math.max(P.airDashes || 0, 1);
        const pts = grantPoints(G, T, 180, 1);
        addFiesta(T, 20, s.x, s.y - 28, emit);
        T.callout = '🚏 PARADA RUTA 6 (' + T.stopsChecked + '/' + T.stops.length + ') · +' + pts;
        T.calloutT = 1.5;
        T.calloutColor = '#38bdf8';
        if (emit) emit('gdlStop', { stop: s, pts });
      }
    }

    // 4) Huacales de Naranjas (estallan al patear/dash y golpean enemigos cercanos)
    for (const cr of T.crates) {
      if (cr.smashed) continue;
      const dist = Math.hypot(px - cr.x, py - (cr.y - 16));
      if (attacking && dist < 66) {
        cr.smashed = true;
        T.cratesSmashed += 1;
        addStreak(T, 1, W.foes, px, py);
        let hits = 0;
        const dmg = T.fiestaT > 0 ? 2 : 1;
        for (const f of W.foes) {
          if (f.dead || f.scene !== cr.scene || f.region !== 'main') continue;
          if (Math.hypot(f.x - cr.x, f.y - cr.y) < 185) {
            f.hp = Math.max(0, (f.hp || 1) - dmg);
            f.hurtT = 0.35;
            f.stunT = Math.max(f.stunT || 0, 1.3);
            if (f.hp <= 0) { f.dead = true; f.deadT = 0.01; if (G.run) G.run.kills = (G.run.kills || 0) + 1; }
            hits += 1;
          }
        }
        if (W.shots && W.shots.length) {
          W.shots = W.shots.filter((sh) => Math.hypot(sh.x - cr.x, sh.y - cr.y) >= 185);
        }
        const pts = grantPoints(G, T, 200 + hits * 80, 2);
        spawnPetals(T, cr.x, cr.y - 14, 14);
        addFiesta(T, 22, cr.x, cr.y - 16, emit);
        T.callout = hits > 0 ? '🍊 ¡LLUVIA DE NARANJAS! ×' + hits + ' · +' + pts : '🍊 HUACAL DEL MERCADO · +' + pts;
        T.calloutT = 1.6;
        T.calloutColor = '#fb923c';
        if (emit) emit('gdlCrate', { crate: cr, hits, pts });
      }
    }

    // 5) Toldos Tapatíos (rebote al caer manteniendo SALTAR para no alterar saltos de ruta fija)
    for (const aw of T.awnings) {
      if (aw.squish > 0) aw.squish = Math.max(0, aw.squish - dt * 4);
      if (aw.cd > 0) aw.cd = Math.max(0, aw.cd - dt);
      const foot = P.y + (P.h || 62) / 2;
      if (aw.cd <= 0 && !P.ground && inp && inp.jumpHeld && Math.abs(P.x - aw.x) < aw.w * 0.55 && Math.abs(foot - aw.y) < 20 && P.vy > 40) {
        aw.cd = 0.45;
        aw.squish = 1;
        P.ground = null;
        P.vy = -670;
        P.airTopFoot = foot;
        P.airDashes = Math.max(P.airDashes || 0, 1);
        const pts = grantPoints(G, T, 100, 0);
        if (emit) emit('gdlAwningBounce', { awning: aw, pts });
      }
    }

    P.fiestaTapatia = T.fiestaT > 0;
  }

  function summary(T) {
    if (!T) return null;
    const sPct = T.stallsGot / (T.stalls.length || 1);
    const mPct = T.mariachisPlayed / (T.mariachis.length || 1);
    const stPct = T.stopsChecked / (T.stops.length || 1);
    const cPct = T.cratesSmashed / (T.crates.length || 1);
    const pct = Math.min(100, Math.round((sPct * 0.30 + mPct * 0.30 + stPct * 0.22 + cPct * 0.18) * 100));
    const rank = pct >= 75 ? 'S' : pct >= 50 ? 'A' : pct >= 25 ? 'B' : 'C';
    const acts = (T.routeBeats || []).filter(Boolean).length;
    const routeComplete = acts >= ROUTE_BEATS.length;
    const bonusBank = T.stallsGot * 2 + T.mariachisPlayed * 2 + T.stopsChecked + T.cratesSmashed + (routeComplete ? 10 : 0) + (rank === 'S' ? 14 : rank === 'A' ? 8 : 0);
    return {
      pct,
      rank,
      stallsGot: T.stallsGot,
      stallsTotal: T.stalls.length,
      mariachisPlayed: T.mariachisPlayed,
      mariachisTotal: T.mariachis.length,
      stopsChecked: T.stopsChecked,
      stopsTotal: T.stops.length,
      cratesSmashed: T.cratesSmashed,
      cratesTotal: T.crates.length,
      maxStreak: T.maxStreak,
      fiestaCount: T.fiestaCount,
      acts,
      actsTotal: ROUTE_BEATS.length,
      routeComplete,
      score: T.score,
      bonusBank
    };
  }

  function applyVictory(save, sum) {
    if (!save || !sum) return 0;
    if (!save.guadalajaraTapatio || typeof save.guadalajaraTapatio !== 'object') {
      save.guadalajaraTapatio = { bestPct: 0, bestStalls: 0, bestMariachis: 0, bestStops: 0, bestCrates: 0, bestStreak: 0, bestRank: 'C' };
    }
    const o = save.guadalajaraTapatio;
    const rankOrd = { C: 0, B: 1, A: 2, S: 3 };
    if (sum.pct > (o.bestPct || 0)) o.bestPct = sum.pct;
    if (sum.stallsGot > (o.bestStalls || 0)) o.bestStalls = sum.stallsGot;
    if (sum.mariachisPlayed > (o.bestMariachis || 0)) o.bestMariachis = sum.mariachisPlayed;
    if (sum.stopsChecked > (o.bestStops || 0)) o.bestStops = sum.stopsChecked;
    if (sum.cratesSmashed > (o.bestCrates || 0)) o.bestCrates = sum.cratesSmashed;
    if (sum.maxStreak > (o.bestStreak || 0)) o.bestStreak = sum.maxStreak;
    if ((rankOrd[sum.rank] || 0) > (rankOrd[o.bestRank] || 0)) o.bestRank = sum.rank;
    const bonus = sum.bonusBank | 0;
    if (bonus > 0) save.bank = (save.bank | 0) + bonus;
    return bonus;
  }

  NS.GuadalajaraTapatio = {
    ROUTE_BEATS, KIT, SCENE_GOALS,
    build,
    step,
    onFoeDefeated,
    summary,
    applyVictory,
    isGuadalajaraWorld
  };
})(typeof window !== 'undefined' ? window : globalThis);
