/* ¡Se me fue el camión! — audio (V50).
   La música/ambientes usan archivos locales con fallback WebAudio para móviles que bloqueen audio.
   V50: volumen de música y efectos ajustable, la vibración ya no depende de tener los efectos encendidos,
   y pausar ya no reinicia la canción desde el principio. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  function createAudio(opt) {
    let AC = null, timer = null, step = 0, tramo = 0, inRoom = false, playing = false, lastOtherCatAt = -Infinity;
    const lastBossCueAt = Object.create(null);
    const fades = new Set();
    let musicEl = null, ambienceEl = null, theme = 'escuela', musicK = 1, sfxK = 1;
    const MUSIC_VOL = 0.16; // banda sonora de fondo, bajita: deja oír los SFX del juego
    const AMB_VOL = 0.10;
    const AUDIO = {
      music: 'assets/audio/cancion_fondo_v40.mp3',
      // V58.3 · Banda sonora del mundo marino: «Chinos de Seda» (aportada por el autor), solo del minuto 1:30 al 3:00,
      // procesada antes para que quede de fondo: sin graves bajo 45 Hz ni agudos sobre 7 kHz, compresión suave,
      // −23 LUFS (≈ 3 dB por debajo de cancion_fondo_v40) y entrada/salida suaves para el bucle.
      mar: 'assets/audio/mar_chinos_de_seda_fondo_v58_3.mp3',
      school: 'assets/audio/ambiente_escuela_v24.mp3',
      // V59.2.0: bucle nuevo, sin los cláxones agudos del original (2,5 s de ruido a −12 dBFS cada 12 s, más fuerte que la
      // música) y sin el chasquido de su unión; solo el rumor de la calle con un coche que pasa, a −24 LUFS.
      city: 'assets/audio/ambiente_calles_guadalajara_v59_2.mp3',
      luna: 'assets/audio/luna_maullido_v24.mp3',
      morita: 'assets/audio/morita_maullido_v24.mp3',
      lunaPurr: 'assets/audio/luna_ronroneo_v31.mp3',
      moritaPurr: 'assets/audio/morita_ronroneo_v31.mp3',
      lunaAlert: 'assets/audio/luna_alerta_v31.mp3',
      moritaAlert: 'assets/audio/morita_alerta_v31.mp3',
      motor: 'assets/audio/motor_camion_guadalajara_v25.mp3',
      otroGato: 'assets/audio/sofia_otro_gato_usuario_v38.mp3',
      bossIntro: 'assets/audio/boss_intro_v37.mp3',
      bossWindup: 'assets/audio/boss_windup_v37.mp3',
      bossHit: 'assets/audio/boss_hit_v37.mp3',
      bossDefeat: 'assets/audio/boss_defeat_v37.mp3'
    };
    const ROOTS = [110, 98, 123, 131, 104, 147];
    /* V59.2.0 · Sonoridad medida de cada archivo: [LUFS integrados, pico verdadero en dBFS] (ffmpeg ebur128). Cada sonido
       se tocaba con un volumen fijo, como si todos los archivos sonaran igual, y no: las alertas de las gatas quedaban
       ~30 dB más fuertes que la entrada del jefe, y el ambiente de la escuela 32 dB más bajo que el de la calle (no se oía).
       Ahora cada archivo se lleva a una referencia de su clase (ambientes −24 LUFS, efectos −16 LUFS) y el volumen de cada
       llamada queda como la intención relativa; el pico nunca pasa de −1 dBFS. La música no se toca: la del mar va 3 dB
       abajo de la principal a propósito (V58.3). */
    const LOUD = {
      [AUDIO.school]: [-44.5, -28.9], [AUDIO.city]: [-24.4, -6.1],
      [AUDIO.luna]: [-7.5, 1.1], [AUDIO.morita]: [-7.4, 0.1], [AUDIO.lunaPurr]: [-35.2, -11.8], [AUDIO.moritaPurr]: [-33.0, -18.3],
      [AUDIO.lunaAlert]: [-4.1, 0.1], [AUDIO.moritaAlert]: [-6.0, 0.0], [AUDIO.motor]: [-16.9, -1.1], [AUDIO.otroGato]: [-15.9, -2.8],
      [AUDIO.bossIntro]: [-35.5, -19.2], [AUDIO.bossWindup]: [-10.4, 0.1], [AUDIO.bossHit]: [-14.8, -0.2], [AUDIO.bossDefeat]: [-5.9, 0.6]
    };
    const REF_AMB = -24, REF_SFX = -16;
    /** Ganancia para tocar `src` con el volumen `vol`: compensa su sonoridad hacia `ref` y limita su pico a −1 dBFS. */
    function leveled(src, vol, ref) {
      const m = LOUD[src];
      if (!m) return vol;
      return Math.min(vol * Math.pow(10, (ref - m[0]) / 20), Math.pow(10, (-1 - m[1]) / 20));
    }
    /** Volumen de una pista en bucle (música o ambiente) con el volumen de música del jugador. */
    function trackVol(src) { return (src === AUDIO.music || src === AUDIO.mar ? MUSIC_VOL : leveled(src, AMB_VOL, REF_AMB)) * musicK * (ducked ? 0.38 : 1); }
    /* V59.2.0 · Las pistas y los efectos grabados pasan por Web Audio, cada uno con su ganancia. En iPhone y iPad el
       volumen de un <audio> no se puede cambiar desde la página (siempre suena al 100 %): la música se oía ~16 dB más
       fuerte de lo previsto, tapaba los efectos, y la opción «Volumen de música» no hacía nada. Si Web Audio no está, se
       usa el volumen del elemento como antes (hasta 1). */
    /* V63 · Bus maestro profesional. Todo el audio pasa por:
         efectos → [seco + reverberación de la sala del mundo] ┐
         música, ambientes y motor (secos) ───────────────────┴→ pasabajos «bajo el agua» → compresor/limitador → salida
       La reverberación es una respuesta de impulso sintetizada (ruido con caída exponencial), así que no hay archivos
       nuevos. El compresor evita que varios efectos a la vez saturen (antes se sumaban sin control y podían recortar). */
    const ROOM_VERB = { escuela: 0.17, guadalajara: 0.07, submarino: 0.24, espacial: 0.2, metro: 0.3, huentitan: 0.12, cascadas: 0.13, parafalls: 0.13, calzada: 0.05, cross: 0.04, menu: 0.06 };
    let bus = null, busFailed = false, underwater = false, ducked = false;
    function impulse(sec, decay) {
      const n = Math.max(1, Math.floor(AC.sampleRate * sec)), b = AC.createBuffer(2, n, AC.sampleRate);
      for (let c = 0; c < 2; c++) {
        const ch = b.getChannelData(c);
        for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < AC.sampleRate * 0.012 ? i / (AC.sampleRate * 0.012) : 1);
      }
      return b;
    }
    function buildBus() {
      if (bus || busFailed || !AC) return bus;
      try {
        const sfxIn = AC.createGain(), dryIn = AC.createGain(), wet = AC.createGain(), conv = AC.createConvolver(), lp = AC.createBiquadFilter(), comp = AC.createDynamicsCompressor();
        conv.buffer = impulse(1.8, 2.8);
        lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = 0.8;
        comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
        wet.gain.value = verbFor(theme);
        sfxIn.connect(lp); sfxIn.connect(conv); conv.connect(wet); wet.connect(lp);
        dryIn.connect(lp); lp.connect(comp); comp.connect(AC.destination);
        bus = { sfxIn, dryIn, wet, lp, comp };
      } catch (_) { busFailed = true; bus = null; }
      return bus;
    }
    const verbFor = (th) => (ROOM_VERB[th] != null ? ROOM_VERB[th] : 0.08) + (inRoom ? 0.06 : 0) + (underwater ? 0.1 : 0);
    /** Destino de los efectos (con reverberación) y de lo seco (música, ambientes, motor). */
    const sfxOut = () => (buildBus() ? bus.sfxIn : AC.destination);
    const dryOut = () => (buildBus() ? bus.dryIn : AC.destination);
    function retuneBus() {
      if (!bus || !AC) return;
      const t = AC.currentTime;
      try {
        bus.wet.gain.setTargetAtTime(verbFor(theme), t, 0.25);
        const cutoff = underwater ? 820 : ducked ? 4200 : 20000;
        bus.lp.frequency.setTargetAtTime(cutoff, t, underwater ? 0.06 : 0.14);
      } catch (_) { /* parámetros no disponibles */ }
    }
    /** V63: sumergida, todo se oye apagado (pasabajos) y con más eco; al salir vuelve la claridad. */
    function setUnderwater(on) { on = !!on; if (on === underwater) return; underwater = on; retuneBus(); }
    function setDuck(on) {
      on = !!on; if (on === ducked) return;
      ducked = on; retuneBus();
      if (musicEl && !fades.size) setVol(musicEl, trackVol(musicEl._src));
      if (ambienceEl && !fades.size) setVol(ambienceEl, trackVol(ambienceEl._src));
    }
    function wire(a, v) {
      if (AC && !a._wired) {
        a._wired = true;
        try {
          const node = AC.createMediaElementSource(a), g = AC.createGain();
          node.connect(g); g.connect(a.loop ? dryOut() : sfxOut()); a._node = node; a._g = g; a.volume = 1;
        } catch (_) { a._g = null; }
      }
      setVol(a, v);
    }
    function setVol(a, v) {
      if (!a) return;
      if (a._g) { try { a._g.gain.value = Math.max(0, v); return; } catch (_) { /* sigue con el volumen del elemento */ } }
      a.volume = Math.max(0, Math.min(1, v));
    }
    const getVol = (a) => (a ? (a._g ? a._g.gain.value : a.volume) : 0);
    function unwire(a) { if (a && a._g) { try { a._node.disconnect(); a._g.disconnect(); } catch (_) { /* ya desconectado */ } a._g = null; } }

    function ensure() {
      try {
        if (!AC) { const C = root.AudioContext || root.webkitAudioContext; if (C) AC = new C(); }
        if (AC && AC.state === 'suspended') AC.resume();
      } catch (_) { AC = null; }
      return AC;
    }
    function tone(f, d, type = 'square', vol = 0.06, slide = 0, when = 0) {
      if (!AC) return;
      try {
        const t = AC.currentTime + when, o = AC.createOscillator(), g = AC.createGain();
        f *= pitchK; slide *= pitchK;   // V63.1: variación de tono del efecto en curso (ver sfx)
        o.type = type; o.frequency.setValueAtTime(f, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
        g.gain.setValueAtTime(Math.max(0.0002, vol * sfxK), t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(sfxOut()); o.start(t); o.stop(t + d + 0.02);
      } catch (_) { /* audio no disponible */ }
    }
    // V52 · Ruido filtrado (agua): un búfer de ruido blanco por un pasabanda que barre de f0 a f1.
    let noiseBuf = null;
    function ensureNoiseBuf() {
      if (!noiseBuf) {
        noiseBuf = AC.createBuffer(1, Math.floor(AC.sampleRate * 0.8), AC.sampleRate);
        const ch = noiseBuf.getChannelData(0);
        for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      }
      return noiseBuf;
    }
    function noise(d, vol = 0.06, f0 = 1200, f1 = 400, when = 0, q = 1.2) {
      if (!AC) return;
      try {
        ensureNoiseBuf();
        const t = AC.currentTime + when, src = AC.createBufferSource(), bp = AC.createBiquadFilter(), g = AC.createGain();
        f0 *= pitchK; f1 *= pitchK;
        src.buffer = noiseBuf; bp.type = 'bandpass'; bp.Q.value = q;
        bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + d);
        g.gain.setValueAtTime(Math.max(0.0002, vol * sfxK), t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        src.connect(bp); bp.connect(g); g.connect(sfxOut()); src.start(t); src.stop(t + d + 0.02);
      } catch (_) { /* audio no disponible */ }
    }
    let lastVibAt = -1e9, lastVibKey = '';
    function vibrate(ms) {
      if (!opt.vib) return;
      // V67: dedupe temporal — el mismo patrón en <90 ms (p. ej. sfx hurt + llamada directa) vibra una vez.
      const key = Array.isArray(ms) ? ms.join(',') : String(ms), now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if (key === lastVibKey && now - lastVibAt < 90) return;
      lastVibKey = key; lastVibAt = now;
      if (navigator.vibrate) try { navigator.vibrate(ms); } catch (_) {}
      padRumble(ms);
    }
    /* V63 · Vibración del mando (Gamepad API «dual-rumble»): misma intención que la del teléfono, escalada por duración. */
    function padRumble(ms) {
      try {
        const list = navigator.getGamepads ? navigator.getGamepads() : null;
        if (!list) return;
        const d = Array.isArray(ms) ? ms.reduce((a, b, i) => a + (i % 2 ? 0 : b), 0) : +ms || 0;
        if (d <= 0) return;
        for (const gp of list) {
          const va = gp && gp.vibrationActuator;
          if (va && va.playEffect) {
            const k = Math.min(1, d / 60);
            va.playEffect('dual-rumble', { startDelay: 0, duration: Math.min(450, Math.round(d * 1.6)), strongMagnitude: 0.25 + 0.6 * k, weakMagnitude: 0.35 + 0.4 * k }).catch(() => {});
            break;
          }
        }
      } catch (_) { /* el mando no vibra */ }
    }
    const VIB = { hurt: 40, hard: 60, suspBottom: 50, clank: 25, bossHit: 30, crumble: 15, splashBig: 25, explosionBig: 60, landing: 30, crash: 30, land: 12, perfectLand: 18, skid: 8, chaseSkid: 8, takedown: 45, nearMiss: 10, chain: 14, crossDitch: [55, 35, 75], crossLandHard: 34, crossLandSoft: 10, crossSkid: 8, crossRecover: 16, crossFinish: [20, 30, 40] };   // V65: háptica breve de aterrizaje/derrape · V66: derribo y racha de la Calzada

    function localAudio(src, loop = false, volume = 0.18) {
      try {
        const a = new Audio(src); a.preload = 'auto'; a.loop = loop; a._src = src;
        wire(a, volume);
        return a;
      } catch (_) { return null; }
    }
    function playLocal(src, volume = 0.55) {
      try {
        if (!AC) ensure();
        const a = localAudio(src, false, leveled(src, volume, REF_SFX) * sfxK); if (!a) return false;
        if (a._g) a.addEventListener('ended', () => unwire(a), { once: true });   // libera sus nodos al terminar
        const p = a.play(); if (p && p.catch) p.catch(() => {}); return true;
      } catch (_) { return false; }
    }
    function fadeElement(a, from, to, duration, done) {
      if (!a) return;
      setVol(a, from);
      const started = Date.now();
      const id = setInterval(() => {
        const p = Math.min(1, (Date.now() - started) / duration);
        setVol(a, from + (to - from) * p);
        if (p >= 1) { clearInterval(id); fades.delete(id); if (done) done(); }
      }, 40);
      fades.add(id);
    }
    // V50: el ambiente depende del tema del tramo (antes, del índice: al agregar niveles se desfasaba).
    // V58.3: en el mar no suena el ambiente de calle (tráfico bajo el agua); solo su banda sonora de fondo.
    // V60.14: cada mundo tiene su propia atmósfera y banda sonora (espacial, parafalls, cross y calzada usan temas musicales propios).
    const SYNTH_THEMES = new Set(['espacial', 'parafalls', 'cross', 'calzada', 'huentitan', 'metro']);
    function chooseAmbience() {
      if (theme === 'submarino' || theme === 'menu' || theme === 'espacial' || theme === 'parafalls' || theme === 'cross' || theme === 'huentitan' || theme === 'metro') return null;
      return theme === 'escuela' ? AUDIO.school : AUDIO.city;
    }
    function chooseMusic() {
      if (SYNTH_THEMES.has(theme)) return null;
      return theme === 'submarino' ? AUDIO.mar : AUDIO.music;
    }
    const leaving = new Set();   // pistas que se están desvaneciendo: se pausan también si el juego se detiene a la mitad
    /** Cambia una pista en bucle por otra con un fundido corto; null la apaga. Devuelve la pista que queda. */
    function swapTrack(cur, src) {
      if (cur && src && cur.src.endsWith(src)) { if (AC && !cur._wired) wire(cur, getVol(cur)); return cur; }
      if (!cur && !src) return null;
      const vol = src ? trackVol(src) : 0;
      const next = src ? localAudio(src, true, cur ? 0 : vol) : null;
      if (cur) {
        if (next) { const p = next.play(); if (p && p.catch) p.catch(() => {}); fadeElement(next, 0, vol, 420); }
        leaving.add(cur);
        fadeElement(cur, getVol(cur), 0, 420, () => { cur.pause(); unwire(cur); leaving.delete(cur); });
      }
      return next;
    }
    function syncTracks() {
      if (!opt.music || !playing) return;
      musicEl = swapTrack(musicEl, chooseMusic());
      ambienceEl = swapTrack(ambienceEl, chooseAmbience());
      for (const a of [musicEl, ambienceEl]) {
        if (!a) continue;
        if (!fades.size) setVol(a, trackVol(a._src));
        const p = a.play(); if (p && p.catch) p.catch(() => {});
      }
      resetMusicTimer();
    }

    const SFX = {
      jump: () => { tone(290, 0.13, 'triangle', 0.055, 310); tone(580, 0.09, 'sine', 0.03, 420, 0.015); noise(0.06, 0.018, 1200, 2400); },
      land: () => { tone(115, 0.1, 'sine', 0.08, -55); tone(190, 0.06, 'triangle', 0.035, -70); noise(0.065, 0.026, 650, 220); },
      skid: () => noise(0.16, 0.05, 1400, 500),   // V65: freno con polvo al girar a toda velocidad
      dash: () => { noise(0.16, 0.05, 800, 2800); tone(460, 0.14, 'triangle', 0.045, -240); tone(920, 0.09, 'sine', 0.025, 320); },
      kick: () => { noise(0.08, 0.045, 1600, 420); tone(175, 0.085, 'triangle', 0.065, -75); tone(520, 0.09, 'sawtooth', 0.03, -120, 0.02); },
      drop: () => tone(240, 0.1, 'triangle', 0.05, -120),
      bounce: () => { tone(220, 0.12, 'triangle', 0.07, 440); tone(660, 0.1, 'sine', 0.038, 120, 0.05); },
      gem: () => { tone(880, 0.07, 'triangle', 0.045); tone(1320, 0.09, 'sine', 0.04, 0, 0.055); },
      hurt: () => { tone(220, 0.28, 'sawtooth', 0.065, -150); tone(110, 0.22, 'sine', 0.06, -55); },
      crumble: () => { tone(150, 0.12, 'triangle', 0.05, -60); tone(95, 0.18, 'sawtooth', 0.03, -30, 0.05); },
      power: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.15, 'triangle', 0.05, 30, i * 0.055)); tone(262, 0.25, 'sine', 0.04); },
      stomp: () => { tone(95, 0.11, 'sine', 0.09, -45); tone(240, 0.08, 'triangle', 0.055, -90); noise(0.07, 0.035, 1400, 320); },
      shoot: () => tone(340, 0.12, 'sawtooth', 0.035, -200),
      perfect: () => { tone(660, 0.08, 'triangle', 0.06); tone(990, 0.14, 'triangle', 0.06, 0, 0.07); },
      hard: () => { tone(70, 0.25, 'sawtooth', 0.09, -30); noise(0.18, 0.07, 500, 110); },
      alert: () => tone(980, 0.06, 'triangle', 0.035, 200),
      potShake: () => tone(160, 0.2, 'triangle', 0.04, 30),
      potBreak: () => { tone(140, 0.12, 'sawtooth', 0.05, -60); tone(90, 0.16, 'triangle', 0.05, 0, 0.04); },
      spark: () => tone(1800, 0.05, 'sawtooth', 0.02, -900),
      clank: () => { tone(160, 0.1, 'square', 0.07); tone(120, 0.14, 'square', 0.05, 0, 0.05); },
      key: () => { [784, 988, 1175].forEach((f, i) => tone(f, 0.12, 'triangle', 0.06, 0, i * 0.07)); },
      gate: () => { tone(200, 0.2, 'sawtooth', 0.04, 120); tone(400, 0.2, 'triangle', 0.05, 0, 0.15); },
      item: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.16, 'triangle', 0.06, 0, i * 0.08)); },
      door: () => tone(180, 0.3, 'triangle', 0.05, -90),
      checkpoint: () => { tone(659, 0.12, 'triangle', 0.048); tone(988, 0.18, 'sine', 0.045, 0, 0.07); tone(1319, 0.22, 'triangle', 0.032, 0, 0.14); },
      chapter: () => { tone(392, 0.18, 'triangle', 0.05); tone(523, 0.24, 'triangle', 0.05, 0, 0.14); },
      honk: () => { tone(330, 0.32, 'square', 0.05); tone(415, 0.32, 'square', 0.04); },
      // V66 · Claxon corto (toque breve de coche, sin archivo): dos tonos como el honk pero de 0,16 s.
      horn: () => { tone(392, 0.16, 'square', 0.045); tone(494, 0.16, 'square', 0.036); noise(0.05, 0.012, 2400, 1200); },
      // V66 · Racha de la Calzada: pasar rozando (silbido que sube), cadena que crece y cadena que se corta.
      nearMiss: () => { noise(0.22, 0.055, 700, 2800); tone(880, 0.12, 'triangle', 0.03, 320, 0.03); },
      chain: () => { tone(784, 0.09, 'triangle', 0.045); tone(1175, 0.13, 'triangle', 0.045, 0, 0.06); },
      chainBreak: () => { tone(587, 0.14, 'triangle', 0.035, -220); noise(0.12, 0.025, 1600, 500); },
      // V66 · Derribo: golpe seco con metal (el letrero de derribo; el evento takedown sigue con otroGato).
      takedown: () => { noise(0.2, 0.09, 1100, 160); tone(98, 0.22, 'square', 0.06, -40); tone(523, 0.1, 'triangle', 0.03, 180, 0.05); },
      win: () => { [523, 659, 784, 1047].forEach((f, i) => { tone(f, 0.28, 'triangle', 0.055, 0, i * 0.11); tone(f * 0.5, 0.28, 'sine', 0.035, 0, i * 0.11); }); tone(1568, 0.42, 'sine', 0.04, 0, 0.44); },
      lose: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.28, 'triangle', 0.07, 0, i * 0.18)); },
      bossIntro: () => { tone(78, 0.32, 'sawtooth', 0.06, -24); tone(660, 0.14, 'triangle', 0.025, 240, 0.12); },
      bossWindup: () => { tone(170, 0.18, 'sawtooth', 0.035, 240); tone(520, 0.1, 'triangle', 0.025, 0, 0.1); },
      bossHit: () => { tone(130, 0.12, 'square', 0.05, -70); tone(420, 0.06, 'triangle', 0.025, -100, 0.03); },
      bossDefeat: () => { [392, 523, 784].forEach((f, i) => tone(f, 0.18, 'triangle', 0.04, 0, i * 0.12)); },
      ui: () => { tone(659, 0.06, 'sine', 0.045, 110); tone(988, 0.09, 'triangle', 0.032, 0, 0.025); },
      uiNav: () => { tone(520, 0.032, 'sine', 0.022, 60); tone(1040, 0.024, 'triangle', 0.012); },
      uiBack: () => { tone(622, 0.055, 'triangle', 0.035, -140); tone(440, 0.08, 'sine', 0.03, -80, 0.03); },
      uiUnlock: () => { [587, 740, 880, 1175].forEach((f, i) => tone(f, 0.14, 'triangle', 0.045, 40, i * 0.045)); },
      foeHit: () => { tone(120, 0.09, 'triangle', 0.075, -55); tone(380, 0.06, 'square', 0.03, -180); noise(0.06, 0.038, 1600, 420); },
      parry: () => { noise(0.11, 0.06, 2200, 750); tone(587, 0.08, 'triangle', 0.06, 293); tone(1175, 0.14, 'sine', 0.055, 190, 0.035); },
      bossPhase: () => { tone(82, 0.42, 'sawtooth', 0.08, -22); tone(220, 0.28, 'triangle', 0.055, 220, 0.04); noise(0.28, 0.08, 1200, 260); },
      combo: () => { tone(784, 0.07, 'triangle', 0.045, 90); tone(1175, 0.11, 'sine', 0.04, 140, 0.055); },
      pauseOpen: () => { tone(523, 0.055, 'sine', 0.032, -80); tone(392, 0.08, 'triangle', 0.025, -40, 0.035); },
      pauseClose: () => { tone(440, 0.055, 'sine', 0.03, 120); tone(659, 0.08, 'triangle', 0.028, 80, 0.035); },
      // V52 · Agua.
      splash: () => { noise(0.32, 0.09, 1800, 380); tone(420, 0.08, 'sine', 0.03, -200, 0.02); },
      // V64 · Golpe de bajo de las tarjetas de jefe y del «¡VENCIDO!» (grave + polvo de ruido).
      epicBoom: () => { tone(62, 0.55, 'sine', 0.13, -30); tone(124, 0.22, 'triangle', 0.05, -60); noise(0.4, 0.07, 700, 110); },
      splashBig: () => { noise(0.5, 0.13, 1400, 220); noise(0.3, 0.06, 3000, 900, 0.06); tone(160, 0.18, 'sine', 0.05, -80); },
      swim: () => { noise(0.16, 0.05, 900, 500); tone(300, 0.06, 'sine', 0.02, 160, 0.02); },
      wade: () => noise(0.12, 0.045, 2400, 900),
      drip: () => { tone(1300, 0.05, 'sine', 0.03, 400); tone(900, 0.06, 'sine', 0.025, 300, 0.07); },
      // V58 · Tirolesa (enganche metálico y zumbido del cable) y orden a las gatitas.
      zip: () => { tone(1200, 0.05, 'square', 0.03, -300); noise(0.35, 0.035, 2600, 1800, 0.04); },
      zipOff: () => tone(520, 0.08, 'triangle', 0.04, -180),
      cats: () => { tone(740, 0.08, 'triangle', 0.05, 220); tone(988, 0.12, 'triangle', 0.04, 0, 0.07); },
      // V58.3 · Corriente marina (rumor grave de agua) y asteroide (silbido de aviso; golpe y polvo al caer).
      current: () => { noise(0.9, 0.07, 380, 160, 0, 0.8); noise(0.6, 0.035, 900, 300, 0.15); },
      meteorWarn: () => { tone(1400, 0.5, 'sine', 0.025, -900); tone(700, 0.08, 'square', 0.02, 0, 0.02); },
      meteorImpact: () => { noise(0.45, 0.12, 900, 120); tone(90, 0.3, 'sawtooth', 0.06, -40); },
      metroWarn: () => { tone(880, 0.16, 'triangle', 0.05); tone(660, 0.22, 'triangle', 0.045, 0, 0.22); tone(880, 0.16, 'triangle', 0.045, 0, 0.48); tone(140, 0.32, 'sawtooth', 0.03, -25, 0.62); },
      metroPass: () => { noise(0.85, 0.17, 560, 95); tone(96, 0.48, 'sawtooth', 0.05, -24); tone(186, 0.28, 'triangle', 0.035, -18, 0.05); },
      // V64.2 · Metro L3 · Hora pico: el exprés pasa silbando (efecto Doppler), «¡por un pelo!» sobre el techo de un tren,
      // surfear el techo (traqueteo que sube) y la campanita de las puertas del vagón estacionado (y su silbido al cerrar).
      trenExpress: () => { noise(0.62, 0.19, 1500, 140); tone(660, 0.44, 'sawtooth', 0.03, -300, 0.05); tone(78, 0.5, 'sawtooth', 0.05, -22); },
      trenHorn: () => { tone(311, 0.34, 'sawtooth', 0.045); tone(370, 0.34, 'sawtooth', 0.04); tone(311, 0.5, 'sawtooth', 0.05, 0, 0.42); tone(370, 0.5, 'sawtooth', 0.045, 0, 0.42); noise(0.3, 0.03, 900, 300, 0.42); },   // V72 bocina de dos tonos
      trenNear: () => { noise(0.22, 0.07, 600, 2600); tone(784, 0.08, 'triangle', 0.05); tone(1175, 0.13, 'triangle', 0.05, 0, 0.07); },
      trenSurf: () => { for (let i = 0; i < 3; i++) tone(150 + i * 40, 0.05, 'square', 0.03, 0, i * 0.08); tone(440, 0.22, 'triangle', 0.045, 440, 0.2); },
      trenDoor: () => { tone(988, 0.2, 'sine', 0.05); tone(784, 0.3, 'sine', 0.05, 0, 0.22); noise(0.35, 0.035, 3000, 1800, 0.58, 0.7); },
      // V116 · Sonidos del Metro subterráneo (síntesis, no grabación): freno metálico,
      // aviso de andén y ambiente de túnel con goteo.
      metroBrake: () => { tone(2350, 0.7, 'sine', 0.022, -900); tone(1180, 0.6, 'triangle', 0.03, -420, 0.08); noise(0.8, 0.05, 700, 160, 0.05); },
      metroChime: () => { tone(784, 0.24, 'sine', 0.05); tone(587, 0.34, 'sine', 0.05, 0, 0.26); tone(784, 0.24, 'sine', 0.04, 0, 0.68); },
      metroAmbience: () => { noise(1.6, 0.028, 240, 90); tone(58, 1.4, 'sine', 0.035); tone(1560, 0.09, 'sine', 0.02, -500, 0.7); tone(1320, 0.08, 'sine', 0.016, -420, 1.25); },
      barrancaBird: () => { tone(2400, 0.09, 'sine', 0.028, 700); tone(2900, 0.08, 'sine', 0.024, 500, 0.14); tone(2200, 0.12, 'sine', 0.02, -600, 0.3); },
      // V58.9 · La Calzada: sirena, derrape, choques, explosiones, nitro y rampas.
      siren: () => { for (let i = 0; i < 3; i++) { tone(760, 0.22, 'sawtooth', 0.025, 260, i * 0.44); tone(1020, 0.22, 'sawtooth', 0.025, -260, i * 0.44 + 0.22); } },
      chaseSkid: () => noise(0.18, 0.035, 3200, 1400),   // V67: antes pisaba el skid de plataformas (misma clave)
      crash: () => { noise(0.3, 0.12, 1600, 200); tone(110, 0.18, 'square', 0.06, -50); },
      explosion: () => { noise(0.6, 0.16, 900, 80); tone(70, 0.4, 'sawtooth', 0.07, -30); },
      explosionBig: () => { noise(1.1, 0.2, 700, 50); noise(0.6, 0.1, 2400, 300, 0.1); tone(55, 0.8, 'sawtooth', 0.08, -25); },
      nitro: () => { noise(0.7, 0.07, 600, 2600); tone(220, 0.5, 'sawtooth', 0.04, 440); },
      ramp: () => { tone(300, 0.25, 'triangle', 0.05, 380); noise(0.25, 0.05, 1200, 2400); },
      // V62.2 · Cross: respuesta del acelerador y despegue sobre terracería.
      crossThrottle: () => { noise(0.12, 0.035, 420, 150); tone(92, 0.11, 'sawtooth', 0.035, 42); },
      crossJump: () => { noise(0.18, 0.045, 820, 2100); tone(180, 0.18, 'triangle', 0.045, 260); },
      // V63.2 · Suspensión: la moto se asienta tras el rebote leve, y la horquilla hace tope en una caída fuerte.
      crossSettle: () => { noise(0.1, 0.04, 360, 140); tone(96, 0.08, 'triangle', 0.035, -18); },
      suspBottom: () => { tone(58, 0.2, 'square', 0.07, -22); noise(0.14, 0.07, 260, 90); tone(430, 0.05, 'triangle', 0.03, -220, 0.02); },
      landing: () => { noise(0.25, 0.12, 500, 120); tone(80, 0.2, 'square', 0.06, -30); },
      // V60.7 · Pista de Cross (terracería): trucos, giros, aterrizaje limpio y caídas en tierra.
      trick: () => { tone(587, 0.08, 'triangle', 0.055, 240); tone(880, 0.11, 'square', 0.035, 180, 0.06); },
      flip: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.1, 'triangle', 0.055, 0, i * 0.045)); },
      perfectLand: () => { noise(0.18, 0.08, 700, 220); tone(660, 0.09, 'triangle', 0.06); tone(990, 0.15, 'triangle', 0.06, 0, 0.06); },
      crashDirt: () => { noise(0.45, 0.14, 900, 140); tone(120, 0.24, 'sawtooth', 0.07, -65); },
      wheelie: () => tone(210, 0.11, 'sawtooth', 0.03, 95),
      // V87 · Eventos de la moto Cross (síntesis, sin samples): arranque con motor de arranque y encendido,
      // derrape en tierra, despegue, aterrizaje suave/fuerte, meta, zanja y recuperación.
      crossStart: () => { for (let i = 0; i < 3; i++) tone(72 + i * 14, 0.09, 'square', 0.045, 26, i * 0.11); tone(96, 0.3, 'sawtooth', 0.075, 150, 0.34); tone(58, 0.34, 'triangle', 0.06, 60, 0.34); noise(0.3, 0.05, 700, 240, 0.34); },
      crossSkid: () => { noise(0.34, 0.075, 1500, 420); noise(0.22, 0.04, 2600, 900, 0.05); tone(140, 0.16, 'triangle', 0.025, -50); },
      crossTakeoff: () => { noise(0.28, 0.06, 650, 2300); tone(190, 0.22, 'sawtooth', 0.04, 330); },
      crossLandSoft: () => { noise(0.16, 0.07, 620, 190); tone(96, 0.13, 'triangle', 0.05, -34); },
      crossLandHard: () => { noise(0.34, 0.14, 780, 110); tone(64, 0.3, 'square', 0.085, -26); tone(210, 0.09, 'triangle', 0.04, -120, 0.03); },
      crossFinish: () => { [659, 784, 988, 1319].forEach((f, i) => tone(f, 0.22, 'triangle', 0.06, 0, i * 0.11)); noise(0.5, 0.05, 900, 2600, 0.05); },
      // La zanja: golpe sordo, tierra/lodo salpicando y el motor ahogándose (el continuo lo apaga crossEngine).
      crossDitch: () => { tone(52, 0.5, 'sine', 0.16, -22); noise(0.65, 0.16, 950, 120); noise(0.45, 0.1, 2400, 500, 0.07); tone(150, 0.4, 'sawtooth', 0.06, -105, 0.05); tone(88, 0.5, 'sawtooth', 0.045, -52, 0.22); noise(0.5, 0.06, 500, 140, 0.3); },
      crossRecover: () => { noise(0.25, 0.06, 800, 300); tone(84, 0.12, 'square', 0.04, 30); tone(112, 0.3, 'sawtooth', 0.06, 130, 0.14); noise(0.28, 0.045, 650, 220, 0.14); },
      crossGear: () => { noise(0.06, 0.035, 1800, 700); tone(240, 0.07, 'square', 0.025, -90); },
      crossBackfire: () => { for (let i = 0; i < 3; i++) { noise(0.09, 0.09 - i * 0.02, 1100 - i * 220, 220, i * 0.13); tone(82, 0.09, 'square', 0.05, -30, i * 0.13); } },
      // V60.8 · Parafalls Roblox Obby: paracaídas, aros del cielo, balizas, resortes, cajas, puñetazo y Hyper Blox.
      parachute: () => { noise(0.24, 0.065, 1600, 520); tone(380, 0.12, 'sine', 0.035, 180, 0.03); },
      skyRing: () => { tone(740, 0.08, 'triangle', 0.055, 180); tone(1110, 0.12, 'triangle', 0.05, 120, 0.05); },
      beacon: () => { [440, 587, 880, 1175].forEach((f, i) => tone(f, 0.14, 'triangle', 0.055, 0, i * 0.055)); },
      springPad: () => { tone(240, 0.16, 'triangle', 0.07, 540); tone(540, 0.12, 'square', 0.035, 240, 0.05); },
      airdrop: () => { noise(0.16, 0.09, 1200, 280); [523, 784, 1047].forEach((f, i) => tone(f, 0.1, 'square', 0.04, 0, i * 0.05)); },
      hyperBlox: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.16, 'triangle', 0.06, 80, i * 0.055)); },
      bloxPunch: () => { noise(0.14, 0.1, 900, 180); tone(190, 0.11, 'sawtooth', 0.065, -90); tone(620, 0.09, 'triangle', 0.045, 220, 0.03); },
      // V60.10 · El Espacio · Luna Hueca: propulsor jetpack, células solares, aros gravitacionales, satélites, meteoritos y Supernova.
      jetpackPulse: () => { noise(0.16, 0.055, 1900, 420); tone(260, 0.11, 'sawtooth', 0.028, 120); },
      spaceCell: () => { [587, 784, 1175].forEach((f, i) => tone(f, 0.12, 'triangle', 0.055, 60, i * 0.05)); },
      spaceRing: () => { tone(660, 0.09, 'sine', 0.055, 260); tone(990, 0.12, 'triangle', 0.048, 220, 0.045); },
      spaceSat: () => { [494, 659, 988, 1319].forEach((f, i) => tone(f, 0.11, 'sine', 0.048, 0, i * 0.055)); },
      meteorParry: () => { noise(0.15, 0.095, 1100, 220); tone(220, 0.1, 'sawtooth', 0.06, 360); tone(880, 0.13, 'triangle', 0.055, 180, 0.04); },
      supernovaOn: () => { [440, 554, 659, 880, 1109, 1319].forEach((f, i) => tone(f, 0.18, 'triangle', 0.058, 90, i * 0.05)); },
      // V60.11 · La Escuela · Posada Escolar: piñatas, casilleros, timbres, pelotas y Hora del Recreo.
      pinataHit: () => { noise(0.09, 0.08, 1400, 300); tone(320, 0.08, 'triangle', 0.055, 120); },
      pinataBreak: () => { noise(0.18, 0.11, 1800, 350); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'triangle', 0.055, 40, i * 0.04)); },
      lockerOpen: () => { noise(0.11, 0.09, 950, 200); tone(180, 0.09, 'square', 0.045, 90); tone(460, 0.08, 'triangle', 0.04, 120, 0.04); },
      schoolBell: () => { for (let i = 0; i < 6; i++) tone(i % 2 === 0 ? 1180 : 1420, 0.055, 'square', 0.04, 0, i * 0.055); },
      ballKick: () => { tone(165, 0.11, 'sine', 0.085, -85); noise(0.07, 0.05, 700, 160); },
      recreoStart: () => { [587, 740, 880, 1175, 1480].forEach((f, i) => tone(f, 0.15, 'triangle', 0.06, 60, i * 0.055)); },
      // V60.12 · Guadalajara · Vida Tapatía: tejuino, mariachi, parada Ruta 6, huacal y Fiesta Tapatía.
      tejuinoSip: () => { tone(440, 0.09, 'sine', 0.055, 220); tone(660, 0.11, 'triangle', 0.05, 160, 0.06); },
      mariachiFanfare: () => { [523, 659, 784, 784, 1047].forEach((f, i) => tone(f, i === 4 ? 0.22 : 0.09, 'sawtooth', 0.045, 0, i * 0.075)); },
      rutaStop: () => { tone(587, 0.08, 'triangle', 0.055, 0); tone(880, 0.11, 'triangle', 0.05, 0, 0.065); },
      crateBurst: () => { noise(0.14, 0.095, 1100, 240); tone(210, 0.1, 'square', 0.045, -70); },
      fiestaStart: () => { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.16, 'triangle', 0.058, 70, i * 0.05)); },
      // V60.13 · El Submarino · Aventura Abisal: perla, aro de burbujas, cofre, caracola y Marea de Poseidón.
      pearlGet: () => { [659, 880, 1319].forEach((f, i) => tone(f, 0.12, 'sine', 0.055, 60, i * 0.05)); },
      bubbleRing: () => { tone(420, 0.09, 'sine', 0.055, 320); tone(760, 0.1, 'sine', 0.045, 240, 0.045); },
      chestOpen: () => { noise(0.12, 0.08, 1000, 260); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.11, 'triangle', 0.05, 0, i * 0.045)); },
      conchWave: () => { tone(260, 0.28, 'sine', 0.065, 140); tone(390, 0.24, 'triangle', 0.045, 90, 0.06); },
      mareaStart: () => { [392, 494, 587, 784, 988, 1175].forEach((f, i) => tone(f, 0.16, 'sine', 0.058, 80, i * 0.05)); },
      // V60.16 · Barranca de Huentitán y Metro Línea 3: mirador, pitaya, eco del cañón, torniquete, señal y modo especial.
      miradorPing: () => { [587, 880, 1175].forEach((f, i) => tone(f, 0.13, 'triangle', 0.055, 40, i * 0.05)); },
      pitayaPop: () => { tone(520, 0.08, 'sine', 0.055, 260); tone(880, 0.09, 'triangle', 0.045, 140, 0.045); },
      canyonEcho: () => { [330, 494, 659].forEach((f, i) => tone(f, 0.24, 'triangle', 0.055 - i * 0.012, 60, i * 0.08)); },
      turnstileBeep: () => { tone(980, 0.06, 'square', 0.042); tone(1480, 0.09, 'triangle', 0.045, 0, 0.055); },
      signalSwitch: () => { tone(240, 0.1, 'sawtooth', 0.045, 180); tone(740, 0.15, 'square', 0.04, 220, 0.06); },
      expressStart: () => { [440, 554, 659, 880, 1109, 1319].forEach((f, i) => tone(f, 0.15, 'triangle', 0.058, 90, i * 0.045)); },
      // Motocross rivales/aros, Escuela clases/química
      overtake: () => { tone(520, 0.08, 'sawtooth', 0.05, 340); tone(880, 0.12, 'triangle', 0.055, 220, 0.04); },
      stuntGate: () => { [660, 880, 1320].forEach((f, i) => tone(f, 0.11, 'triangle', 0.055, 80, i * 0.04)); },
      schoolChalk: () => { noise(0.06, 0.045, 2600, 900); [587, 784, 988].forEach((f, i) => tone(f, 0.1, 'triangle', 0.05, 30, i * 0.045)); },
      schoolLab: () => { noise(0.14, 0.075, 1800, 420); tone(380, 0.14, 'sine', 0.06, 480); tone(760, 0.16, 'triangle', 0.05, 320, 0.05); }
    };
    const FILE_SFX = {
      luna: [AUDIO.luna, 0.56], morita: [AUDIO.morita, 0.56],
      lunaPurr: [AUDIO.lunaPurr, 0.28], moritaPurr: [AUDIO.moritaPurr, 0.30],
      lunaAlert: [AUDIO.lunaAlert, 0.62], moritaAlert: [AUDIO.moritaAlert, 0.64],
      motor: [AUDIO.motor, 0.72], otroGato: [AUDIO.otroGato, 0.92],
      bossIntro: [AUDIO.bossIntro, 0.68], bossWindup: [AUDIO.bossWindup, 0.62],
      bossHit: [AUDIO.bossHit, 0.72], bossDefeat: [AUDIO.bossDefeat, 0.72]
    };
    /* V63.1 · Efectos más vivos:
       · variación de tono (±3,5 %) en los efectos que se repiten mucho, para que no suenen a máquina;
       · cristales seguidos (menos de 0,7 s entre uno y otro) suben por la escala mayor, como una melodía;
       · pasos («step:<material>») muy suaves según la superficie, con pie izquierdo y derecho alternados. */
    let pitchK = 1, gemRun = 0, lastGemAt = -1e9, stepFoot = 0;
    const HUMANIZE = new Set(['jump', 'land', 'kick', 'stomp', 'foeHit', 'parry', 'dash', 'drop', 'bounce', 'swim', 'wade', 'shoot', 'crumble', 'clank']);
    const GEM_SCALE = [0, 2, 4, 5, 7, 9, 11, 12];
    const STEP = {
      concrete: () => noise(0.05, 0.02, 1900, 800, 0, 1.4),
      stone: () => noise(0.055, 0.021, 1500, 620, 0, 1.3),
      tile: () => { noise(0.035, 0.017, 3300, 1600, 0, 1.6); tone(2100, 0.02, 'sine', 0.004, -400); },
      wood: () => { tone(150, 0.05, 'triangle', 0.016, -40); noise(0.04, 0.012, 900, 420, 0, 1.2); },
      metal: () => { noise(0.04, 0.014, 4200, 2600, 0, 2.4); tone(620, 0.035, 'square', 0.0045, -120); },
      sand: () => noise(0.085, 0.02, 720, 300, 0, 0.7),
      cloth: () => noise(0.06, 0.014, 520, 260, 0, 0.8)
    };
    // V66 · Segundo argumento opcional: multiplicador de tono (la racha de la Calzada suena más aguda
    // cuanto más crece). Las llamadas de siempre, con un solo argumento, no cambian.
    function sfx(name, pitch) {
      if (VIB[name]) vibrate(VIB[name]);
      if (!opt.sfx) return;
      if (name.charCodeAt(0) === 115 && name.startsWith('step:')) {   // 's'
        if (opt.steps === false) return;
        if (!AC) ensure();
        const fn = STEP[name.slice(5)];
        if (!fn) return;
        stepFoot ^= 1;
        pitchK = (stepFoot ? 1.03 : 0.97) * (1 + (Math.random() - 0.5) * 0.05);
        try { fn(); } finally { pitchK = 1; }
        return;
      }
      if (name === 'otroGato') {
        const now = Date.now();
        if (now - lastOtherCatAt < 7000) return;
        lastOtherCatAt = now;
      }
      if (FILE_SFX[name]) { playLocal(FILE_SFX[name][0], FILE_SFX[name][1]); return; }
      if (!AC) ensure();
      const f = SFX[name]; if (!f) return;
      if (name === 'gem') {
        const now = Date.now();
        gemRun = now - lastGemAt < 700 ? Math.min(GEM_SCALE.length - 1, gemRun + 1) : 0;
        lastGemAt = now;
        pitchK = Math.pow(2, GEM_SCALE[gemRun] / 12);
      } else if (typeof pitch === 'number' && pitch > 0) pitchK = Math.max(0.7, Math.min(1.8, pitch));
      else if (HUMANIZE.has(name)) pitchK = 1 + (Math.random() - 0.5) * 0.07;
      try { f(); } finally { pitchK = 1; }
    }

    function bossCue(kind, phase, scene = 0) {
      if (!opt.sfx) return;
      const effect = { intro: 'bossIntro', windup: 'bossWindup', hit: 'bossHit', defeat: 'bossDefeat' }[phase];
      if (!effect) return;
      const cooldown = phase === 'windup' ? 850 : phase === 'hit' ? 210 : 0;
      const now = Date.now();
      if (phase === 'windup' && now - (lastBossCueAt.intro || 0) < 1350) return;
      if (cooldown && now - (lastBossCueAt[phase] || 0) < cooldown) return;
      lastBossCueAt[phase] = now;
      sfx(effect);
      if (!AC) ensure();
      if (!AC) return;
      const profiles = {
        dog: [104, 'sawtooth'], bravo: [76, 'sawtooth'], kid: [245, 'triangle'],
        chile: [430, 'sawtooth'], bat: [515, 'triangle'], pigeon: [640, 'triangle'], rat: [735, 'square'],
        maestro: [92, 'sawtooth'], pulpo_abismo: [128, 'square'], marciano: [372, 'square'],   // V58.7
        guardian_rey: [164, 'triangle']   // V63.7
      };
      const p = profiles[kind] || [220, 'triangle'];
      const semitone = ((Math.abs(Number(scene) || 0) % 5) - 2) / 12;
      const f = p[0] * Math.pow(2, semitone), type = p[1];
      if (phase === 'intro') { tone(f * 0.72, 0.16, type, 0.018, -f * 0.12); tone(f * 1.42, 0.12, 'triangle', 0.022, f * 0.16, 0.13); }
      else if (phase === 'windup') { tone(f, 0.13, type, 0.018, f * 0.65); tone(f * 1.35, 0.09, 'triangle', 0.018, 0, 0.11); }
      else if (phase === 'hit') tone(f * 1.65, 0.065, type, 0.018, -f * 0.7);
      else { [1.25, 1.55, 2.05].forEach((m, i) => tone(f * m, 0.12, 'triangle', 0.016, 0, i * 0.085)); }
    }

    /* V60.14 · Banda sonora dinámica por mundo (Web Audio multi-voz: bajo, armonía, melodía y percusión).
       Escala con `musicK` (volumen de música del jugador) y se sincroniza al BPM de cada mundo:
         · espacial  → Synthwave Cósmico (118 BPM, Am–F–C–G)
         · parafalls → Chiptune Pop Brillante Roblox Obby (134 BPM, C–G–Am–F)
         · cross     → Rock Freestyle Moto (144 BPM, Em–G–A–B)
         · calzada   → Acción Urbana Nocturna (140 BPM, Dm–Bb–C–A)
       Además, `setFever(on)` añade chispas armónicas en modos especiales (Recreo, Fiesta, Marea, Supernova, Hyper Blox). */
    let feverOn = false, intensity = 0;
    /** V63 · Intensidad de la banda sintetizada: 0 normal, 2 jefe a la vista (más percusión, bajo en octavas, filtro abierto). */
    function setIntensity(n) { intensity = Math.max(0, Math.min(2, n | 0)); }
    function musicTone(f, d, type = 'triangle', vol = 0.04, slide = 0, when = 0, cutoff = 0) {
      if (!AC || !musicK) return;
      try {
        const t = AC.currentTime + when, o = AC.createOscillator(), g = AC.createGain();
        o.type = type; o.frequency.setValueAtTime(f, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
        g.gain.setValueAtTime(Math.max(0.0002, vol * musicK), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        if (cutoff > 0) {
          const lp = AC.createBiquadFilter();
          lp.type = 'lowpass'; lp.frequency.setValueAtTime(cutoff, t);
          o.connect(lp); lp.connect(g);
        } else o.connect(g);
        g.connect(dryOut()); o.start(t); o.stop(t + d + 0.02);
      } catch (_) {}
    }
    function musicDrum(kind, vol = 0.035) {
      if (!AC || !musicK) return;
      if (kind === 'kick') musicTone(135, 0.11, 'sine', vol * 1.4, -95);
      else if (kind === 'snare') {
        try {
          if (!noiseBuf) {
            noiseBuf = AC.createBuffer(1, Math.floor(AC.sampleRate * 0.8), AC.sampleRate);
            const ch = noiseBuf.getChannelData(0);
            for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
          }
          const t = AC.currentTime, src = AC.createBufferSource(), hp = AC.createBiquadFilter(), g = AC.createGain();
          src.buffer = noiseBuf; hp.type = 'highpass'; hp.frequency.setValueAtTime(1400, t);
          g.gain.setValueAtTime(Math.max(0.0002, vol * musicK), t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
          src.connect(hp); hp.connect(g); g.connect(dryOut()); src.start(t); src.stop(t + 0.1);
        } catch (_) {}
      } else if (kind === 'hat') {
        musicTone(6800, 0.03, 'square', vol * 0.28, -2200);
      }
    }
    const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const TRACKS = {
      espacial: {
        name: 'LUNA HUECA · SYNTHWAVE', stepMs: 254,
        bass: [45, 45, 57, 45, 41, 41, 53, 41, 48, 48, 60, 48, 43, 43, 55, 43],
        lead: [69, 0, 72, 76, 74, 72, 69, 0, 65, 0, 69, 72, 76, 0, 74, 0, 72, 0, 76, 79, 81, 79, 76, 0, 74, 72, 71, 67, 69, 0, 0, 0],
        pad:  [57, 53, 60, 55],
        leadType: 'triangle', bassType: 'sawtooth', cutoff: 1400
      },
      parafalls: {
        name: 'CASCADAS DEL CIELO · OBBY POP', stepMs: 224,
        bass: [48, 60, 48, 60, 43, 55, 43, 55, 45, 57, 45, 57, 41, 53, 43, 55],
        lead: [72, 76, 79, 84, 0, 79, 76, 72, 74, 79, 83, 79, 0, 74, 71, 74, 76, 72, 69, 72, 76, 79, 76, 0, 77, 76, 74, 72, 74, 76, 79, 0],
        pad:  [60, 67, 69, 65],
        leadType: 'square', bassType: 'triangle', cutoff: 2600
      },
      cross: {
        name: 'PISTA DE CROSS · FREESTYLE ROCK', stepMs: 208,
        bass: [40, 40, 40, 47, 43, 43, 43, 50, 45, 45, 45, 52, 47, 47, 50, 47],
        lead: [64, 0, 67, 64, 71, 0, 69, 67, 64, 67, 71, 74, 76, 0, 74, 71, 69, 0, 71, 69, 76, 0, 74, 71, 71, 74, 76, 79, 76, 0, 0, 0],
        pad:  [52, 55, 57, 59],
        leadType: 'sawtooth', bassType: 'sawtooth', cutoff: 1900
      },
      calzada: {
        name: 'LA CALZADA · PERSECUCIÓN NOCTURNA', stepMs: 214,
        bass: [38, 50, 38, 50, 34, 46, 34, 46, 36, 48, 36, 48, 33, 45, 37, 49],
        lead: [62, 65, 69, 0, 70, 69, 65, 62, 65, 69, 72, 0, 74, 72, 69, 65, 67, 70, 74, 0, 76, 74, 72, 69, 69, 72, 73, 76, 74, 0, 0, 0],
        pad:  [50, 46, 48, 45],
        leadType: 'sawtooth', bassType: 'square', cutoff: 1700
      },
      huentitan: {
        name: 'BARRANCA DE HUENTITÁN · AVENTURA', stepMs: 218,
        bass: [43, 55, 43, 50, 39, 51, 39, 46, 41, 53, 41, 48, 38, 50, 42, 50],
        lead: [67, 70, 74, 0, 79, 77, 74, 70, 72, 74, 75, 0, 79, 75, 74, 70, 69, 72, 77, 0, 81, 79, 77, 74, 74, 77, 78, 81, 79, 0, 0, 0],
        pad:  [55, 51, 53, 50],
        leadType: 'triangle', bassType: 'triangle', cutoff: 2100
      },
      metro: {
        name: 'METRO LÍNEA 3 · EXPRÉS NOCTURNO', stepMs: 198,
        bass: [36, 48, 36, 48, 44, 56, 44, 56, 46, 58, 46, 58, 43, 55, 47, 55],
        lead: [72, 0, 75, 72, 79, 0, 77, 75, 72, 75, 79, 82, 84, 0, 82, 79, 75, 0, 77, 75, 82, 0, 79, 77, 79, 82, 83, 86, 84, 0, 0, 0],
        pad:  [48, 56, 58, 55],
        leadType: 'square', bassType: 'sawtooth', cutoff: 2300
      }
    };
    function resetMusicTimer() {
      if (timer) { clearInterval(timer); timer = null; }
      if (!playing) return;
      const tr = TRACKS[theme];
      const ms = tr ? tr.stepMs : 230;
      timer = setInterval(musicTick, ms);
    }
    function musicTick() {
      if (!opt.music || !AC || !playing) return;
      const n = step++;
      // Capa festiva sutil encima de MP3 cuando un modo especial (Recreo/Fiesta/Marea) está activo
      if (musicEl && !musicEl.paused) {
        if (feverOn && n % 2 === 0) {
          const arp = [72, 76, 79, 84, 79, 76];
          musicTone(midiHz(arp[(n >> 1) % arp.length]), 0.11, 'triangle', 0.018);
        }
        return;
      }
      const tr = TRACKS[theme];
      if (tr) {
        const bNote = tr.bass[n % tr.bass.length];
        const lNote = tr.lead[n % tr.lead.length];
        const pNote = tr.pad[Math.floor((n % 16) / 4) % tr.pad.length];
        const roomMul = inRoom ? 0.5 : 1;
        const hot = intensity >= 2, cut = tr.cutoff + (hot ? 650 : 0);
        // Bajo (con un jefe, octava arriba en los contratiempos: empuja sin cambiar la armonía)
        if (bNote) musicTone(midiHz(bNote) * roomMul, 0.21, tr.bassType, 0.048, 0, 0, cut);
        if (hot && bNote && n % 2 === 1) musicTone(midiHz(bNote + 12) * roomMul, 0.1, tr.bassType, 0.022, 0, 0, cut);
        // Acorde/pad cada compás de 4 pasos
        if (n % 4 === 0 && pNote) {
          musicTone(midiHz(pNote) * roomMul, 0.52, 'triangle', 0.024, 0, 0, 1200);
          musicTone(midiHz(pNote + 7) * roomMul, 0.52, 'sine', 0.018, 0, 0, 1400);
        }
        // Melodía principal
        if (lNote) {
          const leadF = midiHz(lNote + (feverOn ? 12 : 0)) * roomMul;
          musicTone(leadF, 0.19, tr.leadType, inRoom ? 0.02 : 0.032, 0, 0, cut + 700);
        }
        // Percusión
        if (!inRoom) {
          if (n % 4 === 0 || (theme === 'cross' && n % 8 === 6)) musicDrum('kick', 0.04);
          if (n % 4 === 2) musicDrum('snare', 0.026);
          if (hot && n % 8 === 7) musicDrum('snare', 0.014);           // redoble suave antes del compás
          if (n % 2 === 1 || feverOn || hot) musicDrum('hat', hot && n % 2 === 0 ? 0.011 : 0.018);
        }
        return;
      }
      // Respaldo melódico si el navegador bloqueó el MP3
      const r = ROOTS[tramo % ROOTS.length] * (inRoom ? 0.5 : 1), sc = [0, 3, 5, 7, 10, 12];
      if (n % 4 === 0) musicTone(r, 0.4, 'triangle', 0.05);
      if (n % 2 === 0) musicTone(r * 2 * Math.pow(2, sc[(n * 3 + Math.floor(n / 8)) % 6] / 12), 0.18, inRoom ? 'triangle' : 'square', inRoom ? 0.025 : 0.018);
      if (n % 8 === 6) musicTone(r * 4, 0.1, 'square', 0.012);
    }
    function start() { if (!opt.music) return; ensure(); playing = true; syncTracks(); }
    function halt(rewind) {
      playing = false; crossEngineOff();
      if (timer) { clearInterval(timer); timer = null; }
      for (const id of fades) clearInterval(id);
      fades.clear();
      for (const a of [musicEl, ambienceEl]) if (a) { try { a.pause(); if (rewind) a.currentTime = 0; } catch (_) {} }
      for (const a of leaving) { try { a.pause(); } catch (_) {} }
      leaving.clear();
    }
    const stop = () => halt(true);          // fin de partida / menú: la próxima vez empieza desde el inicio
    const pause = () => halt(false);        // pausa: se retoma donde iba
    const resume = () => start();
    function setTramo(i, room, th) { tramo = i; inRoom = !!room; if (th) theme = th; retuneBus(); if (playing) syncTracks(); }
    function setFever(on) { feverOn = !!on; }
    function trackInfo() { const tr = TRACKS[theme]; return { theme, synth: !!tr, name: tr ? tr.name : (theme === 'submarino' ? 'CHINOS DE SEDA · MAR' : 'TEMA PRINCIPAL · GUADALAJARA'), fever: feverOn }; }
    function setVolumes(m, s) {
      musicK = Math.max(0, Math.min(1, m)); sfxK = Math.max(0, Math.min(1, s));
      if (musicEl && !fades.size) setVol(musicEl, trackVol(musicEl._src));
      if (ambienceEl && !fades.size) setVol(ambienceEl, trackVol(ambienceEl._src));
    }
    function suspend() { pause(); engine(false); crossEngineOff(); try { if (AC && AC.state === 'running') AC.suspend(); } catch (_) {} }

    /* V58.8.30 · Motor de la moto (La Calzada): sonido continuo sintetizado cuyo tono sigue la velocidad. Diente de sierra
       y cuadrada (a una quinta) por un pasabajos, con un pulso de cilindros; con nitro sube el tono y se abre el filtro.
       Respeta EFECTOS y su volumen; main.js lo apaga al pausar, perder, ganar, salir o al entrar una cinemática. */
    let eng = null;
    function engine(on, speed = 0, boost = false) {
      if (!on || !opt.sfx) { engineOff(); return; }
      if (!AC) ensure();
      if (!AC) return;
      try {
        if (!eng) {
          const g = AC.createGain(), lp = AC.createBiquadFilter(), trem = AC.createGain(), lfoG = AC.createGain();
          const o1 = AC.createOscillator(), o2 = AC.createOscillator(), lfo = AC.createOscillator();
          g.gain.value = 0.0001; lp.type = 'lowpass'; lp.Q.value = 2.2; trem.gain.value = 0.72; lfoG.gain.value = 0.28;
          o1.type = 'sawtooth'; o2.type = 'square'; lfo.type = 'sine';
          lfo.connect(lfoG); lfoG.connect(trem.gain);
          o1.connect(lp); o2.connect(lp); lp.connect(trem); trem.connect(g); g.connect(dryOut());
          o1.start(); o2.start(); lfo.start();
          // V66 · Viento: ruido en bucle por un pasabanda; casi inaudible despacio, crece con la
          // velocidad y se abre con el nitro. Sin archivos, con el mismo búfer de los demás efectos.
          const wind = AC.createBufferSource(), bp = AC.createBiquadFilter(), wg = AC.createGain();
          wind.buffer = ensureNoiseBuf(); wind.loop = true;
          bp.type = 'bandpass'; bp.Q.value = 0.7; bp.frequency.value = 600; wg.gain.value = 0.0001;
          wind.connect(bp); bp.connect(wg); wg.connect(dryOut()); wind.start();
          eng = { g, lp, o1, o2, lfo, wind, bp, wg };
        }
        const t = AC.currentTime, s = Math.max(0, Math.min(1.3, speed)), f = 40 + s * 72 + (boost ? 24 : 0);
        eng.o1.frequency.setTargetAtTime(f, t, 0.09);
        eng.o2.frequency.setTargetAtTime(f * 1.5, t, 0.09);
        eng.lfo.frequency.setTargetAtTime(f / 4, t, 0.09);
        eng.lp.frequency.setTargetAtTime(360 + s * 950 + (boost ? 800 : 0), t, 0.1);
        eng.g.gain.setTargetAtTime(Math.max(0.0001, (0.02 + s * 0.022 + (boost ? 0.012 : 0)) * sfxK), t, 0.12);
        if (eng.wg) {
          const w = Math.max(0, s - 0.35);
          eng.bp.frequency.setTargetAtTime(500 + s * 900 + (boost ? 550 : 0), t, 0.12);
          eng.wg.gain.setTargetAtTime(Math.max(0.0001, (w * w * 0.055 + (boost ? 0.02 : 0)) * sfxK), t, 0.14);
        }
      } catch (_) { eng = null; }
    }
    function engineOff() {
      if (!eng) return;
      const e = eng; eng = null;
      try {
        e.g.gain.setTargetAtTime(0.0001, AC.currentTime, 0.07);
        if (e.wg) e.wg.gain.setTargetAtTime(0.0001, AC.currentTime, 0.07);
        setTimeout(() => { try { e.o1.stop(); e.o2.stop(); e.lfo.stop(); if (e.wind) e.wind.stop(); e.g.disconnect(); if (e.wg) e.wg.disconnect(); } catch (_) {} }, 450);
      } catch (_) { /* audio no disponible */ }
    }


    /* V87 · Motor de motocross procedural (Cross), sin samples ni archivos: monocilíndrico sintetizado.
       Fundamental diente de sierra a rpm/60 + armónico cuadrado + subgrave, AM a la frecuencia de
       explosión (rpm/120, el «pum-pum» del ralentí), ruido de escape por pasabanda que se abre con
       el gas y viento de salto. Las rpm salen de la física: gas, velocidad (marchas 1-5 con cambio
       audible), carga en rampa (rpm contenidas, escape más ronco), en el aire se revoluciona libre,
       al soltar gas a altas rpm petardea, con nitro empuja extra y en la zanja se ahoga y se apaga.
       Un solo grafo reutilizado; se apaga limpio al salir/pausar/ocultar. Es síntesis afinada a oído
       de motocross, no una grabación exacta. Respeta EFECTOS (opt.sfx) y su volumen guardado. */
    let cx = null, cxChokedLatch = false;   // tras ahogarse no se recrea hasta salir de la zanja
    const CX_GEARS = [0, 0.17, 0.33, 0.51, 0.71, 1.31];   // límites de velocidad normalizada por marcha
    function crossGearFor(sp) { let g = 1; while (g < 5 && sp >= CX_GEARS[g]) g++; return g; }
    function buildCrossEngine() {
      const g = AC.createGain(), lp = AC.createBiquadFilter(), trem = AC.createGain(), lfoG = AC.createGain();
      const o1 = AC.createOscillator(), o2 = AC.createOscillator(), sub = AC.createOscillator(), lfo = AC.createOscillator();
      g.gain.value = 0.0001; lp.type = 'lowpass'; lp.Q.value = 2.6; trem.gain.value = 0.74; lfoG.gain.value = 0.26;
      o1.type = 'sawtooth'; o2.type = 'square'; sub.type = 'sine'; lfo.type = 'sine';
      const g2 = AC.createGain(); g2.gain.value = 0.34;
      const gs = AC.createGain(); gs.gain.value = 0.85;
      lfo.connect(lfoG); lfoG.connect(trem.gain);
      o1.connect(lp); o2.connect(g2); g2.connect(lp); sub.connect(gs); gs.connect(lp);
      lp.connect(trem); trem.connect(g); g.connect(dryOut());
      o1.start(); o2.start(); sub.start(); lfo.start();
      const ex = AC.createBufferSource(), bp = AC.createBiquadFilter(), eg = AC.createGain();
      ex.buffer = ensureNoiseBuf(); ex.loop = true; bp.type = 'bandpass'; bp.Q.value = 0.9; bp.frequency.value = 700; eg.gain.value = 0.0001;
      ex.connect(bp); bp.connect(eg); eg.connect(dryOut()); ex.start();
      const wind = AC.createBufferSource(), wbp = AC.createBiquadFilter(), wg = AC.createGain();
      wind.buffer = ensureNoiseBuf(); wind.loop = true; wbp.type = 'bandpass'; wbp.Q.value = 0.6; wbp.frequency.value = 800; wg.gain.value = 0.0001;
      wind.connect(wbp); wbp.connect(wg); wg.connect(dryOut()); wind.start();
      return { g, lp, o1, o2, sub, lfo, lfoG, trem, ex, bp, eg, wind, wbp, wg,
        rpm: 1500, gear: 1, load: 0, gas: 0, prevGas: 0, shifts: 0, backfires: 0, choked: false,
        shiftDip: 0, backfireCD: 0, gain: 0, freq: 25, nodes: 13 };
    }
    function crossEngine(st) {
      if (!st || !st.on || !opt.sfx) { crossEngineOff(); cxChokedLatch = false; return crossEngineState(); }
      if (st.choke && cxChokedLatch) return crossEngineState();
      if (!st.choke) cxChokedLatch = false;
      if (!AC) ensure();
      if (!AC) return crossEngineState();
      try {
        if (!cx) cx = buildCrossEngine();
        const gas = Math.max(0, Math.min(1, st.gas || 0));
        const sp = Math.max(0, Math.min(1.3, st.speed || 0));
        const air = !st.grounded, slope = Math.max(-1, Math.min(1, st.slope || 0));
        const gear = crossGearFor(sp);
        const lo = CX_GEARS[gear - 1], hi = CX_GEARS[gear];
        const frac = Math.max(0, Math.min(1, (sp - lo) / Math.max(0.01, hi - lo)));
        // Carga: subiendo rampa o en lodo el motor trabaja; en el aire, sin carga.
        const load = air ? 0 : Math.max(0, Math.min(1, slope * 0.85 + (st.mud ? 0.35 : 0) + (st.skid ? 0.25 : 0)));
        let target;
        if (st.choke) { target = 0; cx.choked = true; }
        else if (gas > 0.03) {
          target = air
            ? 2600 + gas * 6900                                   // en el aire se revoluciona libre
            : 2100 + frac * 6600 + gas * 800 - load * 1500;       // en suelo manda la marcha y la carga
          if (st.boost) target += 750;                            // nitro: empuje extra
        } else target = 1500 + frac * 3200;                       // ralentí / freno motor
        target = Math.max(0, Math.min(10200, target));
        const k = st.choke ? 0.16 : air ? 0.30 : 0.17;
        cx.rpm += (target - cx.rpm) * k;
        if (st.choke && cx.rpm < 420) { crossEngineOff(); cxChokedLatch = true; return crossEngineState(); }   // ahogado: se apaga
        if (gear !== cx.gear && !st.choke && sp > 0.05) {
          cx.shifts++; cx.shiftDip = 1; cx.rpm *= gear > cx.gear ? 0.72 : 1.18;          // cambio audible
          if (opt.sfx) { try { SFX.crossGear(); } catch (_) {} }
        }
        cx.gear = gear; cx.load = load;
        cx.backfireCD = Math.max(0, cx.backfireCD - 1);
        if (cx.prevGas > 0.65 && gas < 0.15 && cx.rpm > 5400 && cx.backfireCD <= 0 && !st.choke) {
          cx.backfires++; cx.backfireCD = 50;                     // petardeo al soltar el gas
          if (opt.sfx) { try { SFX.crossBackfire(); } catch (_) {} }
        }
        cx.prevGas = gas; cx.gas = gas;
        cx.shiftDip = Math.max(0, cx.shiftDip - 0.14);
        const t = AC.currentTime, f = Math.max(14, cx.rpm / 60);
        cx.freq = f;
        cx.o1.frequency.setTargetAtTime(f, t, 0.045);
        cx.o2.frequency.setTargetAtTime(f * 2.02, t, 0.045);
        cx.sub.frequency.setTargetAtTime(f * 0.5, t, 0.045);
        cx.lfo.frequency.setTargetAtTime(Math.max(6, cx.rpm / 120), t, 0.05);
        cx.lfoG.gain.setTargetAtTime(cx.rpm < 2600 ? 0.34 : 0.16, t, 0.08);   // pum-pum marcado al ralentí
        cx.lp.frequency.setTargetAtTime(320 + gas * 2100 + cx.rpm * 0.16 - load * 420 + (st.boost ? 700 : 0), t, 0.06);
        cx.bp.frequency.setTargetAtTime(420 + cx.rpm * 0.19 + gas * 500, t, 0.06);
        const duck = st.duck ? 0.22 : 1;                          // cinemática V85: bajo, sin tapar diálogo
        const gain = Math.max(0.0001, (0.030 + gas * 0.052 + load * 0.020 + (st.boost ? 0.016 : 0)) * (1 - cx.shiftDip * 0.45) * duck * sfxK);
        cx.gain = gain;
        cx.g.gain.setTargetAtTime(gain, t, 0.07);
        cx.eg.gain.setTargetAtTime(Math.max(0.0001, (0.006 + gas * 0.030 + load * 0.012) * duck * sfxK), t, 0.07);
        const windK = Math.max(0, sp - 0.30) + (air ? 0.22 : 0);
        cx.wbp.frequency.setTargetAtTime(650 + sp * 1050 + (air ? 350 : 0), t, 0.1);
        cx.wg.gain.setTargetAtTime(Math.max(0.0001, windK * windK * 0.05 * duck * sfxK), t, 0.1);
      } catch (_) { cx = null; }
      return crossEngineState();
    }
    function crossEngineOff() {
      if (!cx) return;
      const e = cx; cx = null;
      try {
        const t = AC ? AC.currentTime : 0;
        e.g.gain.setTargetAtTime(0.0001, t, 0.06); e.eg.gain.setTargetAtTime(0.0001, t, 0.06); e.wg.gain.setTargetAtTime(0.0001, t, 0.06);
        setTimeout(() => { try { e.o1.stop(); e.o2.stop(); e.sub.stop(); e.lfo.stop(); e.ex.stop(); e.wind.stop(); e.g.disconnect(); e.eg.disconnect(); e.wg.disconnect(); } catch (_) {} }, 420);
      } catch (_) { /* audio no disponible */ }
    }
    /** Estado del motor Cross para QA/pruebas (el audio no se oye en QA: se verifica por grafo/estado). */
    function crossEngineState() {
      return cx ? { running: true, rpm: Math.round(cx.rpm), gear: cx.gear, load: +cx.load.toFixed(2), gas: cx.gas,
        freq: Math.round(cx.freq), gain: +cx.gain.toFixed(4), shifts: cx.shifts, backfires: cx.backfires,
        choked: cx.choked, nodes: cx.nodes, sfxK }
        : { running: false, rpm: 0, gear: 0, load: 0, gas: 0, freq: 0, gain: 0, shifts: 0, backfires: 0, choked: false, nodes: 0, sfxK };
    }

    /** Para QA: cómo suena cada pista ahora (ganancia, si pasa por Web Audio y el volumen del elemento). */
    const levels = () => Object.fromEntries([['music', musicEl], ['ambience', ambienceEl]].map(([k, a]) => [k, a ? { src: a._src, gain: getVol(a), wired: !!a._g, volume: a.volume } : null]));
    const busInfo = () => (bus ? { reverb: +bus.wet.gain.value.toFixed(3), lowpass: Math.round(bus.lp.frequency.value), underwater, compressor: true } : { failed: busFailed });
    return { ensure, sfx, crossEngine, crossEngineOff, crossEngineState, bossCue, start, stop, pause, resume, setTramo, setFever, trackInfo, setVolumes, vibrate, suspend, engine, levels, leveled, setUnderwater, setDuck, setIntensity, busInfo, get context() { return AC; }, assets: AUDIO, LOUD };
  }

  NS.Audio = { createAudio };
})(typeof globalThis !== 'undefined' ? globalThis : window);
