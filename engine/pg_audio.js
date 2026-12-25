/* pg_audio.js — Motor de audio cinematográfico y realista sin dependencias (WebAudio).
   - Banda sonora realista con compresor maestro, reverb estéreo de sala/catedral (ConvolverNode), guitarra
     acústica/requinto tapatío, bajo profundo, batería realista, cuerdas orquestales, metales dramáticos y
     guitarra eléctrica con distorsión de tubo (cero pitidos 8-bit tipo Tetris).
   - Sonido angelical con formantes vocales reales ("Aaaah") + arpa cristalina y reverb de catedral al activar
     Especiales (`special_angelic`), Súpers (`super`) y Arcanos Ocultos (`angelic`).
   - Capa dual: si existen archivos de audio en assets/audio/ los usa; si no, corre el motor realista en tiempo real.
   - Golpes con muestra: varias variantes por clave (light.wav, light_2.wav...) que se alternan; el sintetizador queda
     DEBAJO como capa de color (config audio.synthUnderSample) para conservar los matices de energía/cuchilla/súper.
   - Voces de personaje y anunciador estilo KOF (data/voices.json + assets/audio/voces|anunciador): PGAudio.watch()
     observa el combate en cada paso (solo LEE match/defs) y dispara gritos de ataque, especial, súper, dolor y K.O.;
     con bancos de FRASES (paquete Audio v2 del usuario) también derrota, victoria y burla (activación MAX), y
     PGAudio.voiceLine() dice la frase de selección y la de presentación (pantalla VS) fuera del combate.
   - Sonidos de ataque por personaje (data/sonidos_ataque.json + assets/audio/golpes_v2): golpe según el movimiento
     (codazo, rodillazo, patada o golpe ligero/medio/fuerte), guardia, agarre, proyectil, especial, súper, K.O. y
     silbido del golpe al aire, solo para los personajes que lista ese archivo; los demás suenan como antes.
   - Música desde archivo con puntos de bucle (data/music.json), carga bajo demanda de una sola pista y fundido al
     cambiar; pedir la pista que ya suena no la reinicia.
   - Efectos generales del paquete Audio v2 (data/sonidos_extra.json): salto, aterrizaje y levantarse para todo el
     reparto (sin vibración), doble campanada con el "Fight!" y ambiente en bucle por escenario (PGAudio.ambience).
   - No toca la simulación ni el RNG; 100 % presentación. */
(function (global) {
  "use strict";

  var ctx = null, master = null, masterComp = null, musicBus = null, musicWarm = null, sfxBus = null;
  var impactBus = null, impactDrive = null, impactComp = null;
  var reverbNode = null, reverbWet = null, angelicBus = null;
  var state = { ready:false, muted:false, vol:0.8, musicVol:0.55, track:null, raf:0, step:0, nextT:0, stepDur:0.12 };
  var NOISE = null;        // 1.5 s de ruido blanco compartido
  var DIST_CURVE = null;   // curva de saturación cálida tipo tubo para guitarra eléctrica
  var IMPACT_CURVE = null; // saturación suave para contundencia en ráfagas sin distorsión sucia
  var LOOKAHEAD = 0.18;    // s de música agendada por adelantado en el reloj de audio

  // --- Seguimiento de secuencias activas (100% presentación, jamás toca PGSim ni PGRng) ---
  var seenFx = (typeof WeakSet === "function") ? new WeakSet() : null;
  var seqTrack = [
    { move: null, hits: 0, blocks: 0, frame: -999, projActive: false },
    { move: null, hits: 0, blocks: 0, frame: -999, projActive: false }
  ];
  var hitVarIdx = 0;
  var MICRO_VAR = [0.975, 1.018, 0.992, 1.028, 0.984, 1.012];
  var impactStats = {
    total: 0, flurryHits: 0, finishers: 0, blocks: 0, clashes: 0,
    rekkaHits: 0, superActivations: 0, superImpacts: 0, hiddenImpacts: 0, lastMeta: null
  };

  // --- Capa de archivos reales con fallback ---
  var bufferCache = {};
  var loadPromises = {};
  var audioIndexPromise = null;
  var musicSource = null;
  var audioConfig = null, sfxVoices = [];
  var variantCache = {};   // clave -> [AudioBuffer...] (k.wav, k_2.wav, ...): se alternan para que el mismo golpe no suene idéntico
  var sampleVarIdx = 0;
  var voiceBus = null;     // voces de personaje + anunciador (sin la saturación del bus de impactos)

  var SFX_KEYS = [
    "light", "heavy", "head", "block", "energy", "super", "boss", "ko",
    "round", "time", "perfect", "dizzy", "counter", "crush", "down", "tech",
    "ui", "confirm", "cancel", "angelic", "special_angelic", "rekka",
    "pick", "jump", "land", "getup", "roundstart"
  ];
  // Efectos SIN sonido sintetizado propio (paquete Audio v2): si su archivo falta o aún carga suena el respaldo que se
  // indica aquí, o nada (null). Sin esta tabla caerían en el ruido genérico de synthSfx().
  var SYNTH_FALLBACK = { pick: "ui", jump: null, land: null, getup: null, roundstart: null };
  var MUSIC_KEYS = ["menu", "fight", "boss"];

  function buildReverbIR(ac) {
    var dur = 2.1, len = Math.floor(ac.sampleRate * dur);
    var buf = ac.createBuffer(2, len, ac.sampleRate);
    var seed = 0x51A7F00D;
    function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return ((seed >>> 0) / 4294967296) * 2 - 1; }
    for (var ch = 0; ch < 2; ch++) {
      var data = buf.getChannelData(ch);
      var lp = 0;
      for (var i = 0; i < len; i++) {
        var t = i / len;
        var env = Math.pow(1 - t, 2.75) * (i < 600 ? i / 600 : 1);
        lp = lp * 0.72 + rnd() * 0.28;   // cola cálida de piedra/catedral sin siseo metálico
        data[i] = lp * env * 0.85;
      }
    }
    return buf;
  }

  // Curva de longitud IMPAR y simétrica: la entrada 0 cae justo en curve[128] = tanh(0) = 0. Con 256 puntos (x de -1 a
  // +0.992) el silencio salía como -0.006 y el saturador de impactos, siempre conectado, dejaba una componente continua
  // de -41.5 dB en la salida aunque no sonara nada (medido con OfflineAudioContext: -0.0084 constante; ahora 0).
  function buildDistCurve(amount) {
    var n = 257, curve = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * amount);
    }
    return curve;
  }

  function ensure() {
    if (ctx) return ctx;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();

    // Cadena de masterización: Compresor maestro -> Volumen maestro -> Salida
    master = ctx.createGain();
    master.gain.value = state.muted ? 0 : state.vol;
    master.connect(ctx.destination);

    masterComp = ctx.createDynamicsCompressor();
    masterComp.threshold.value = -14;
    masterComp.knee.value = 18;
    masterComp.ratio.value = 4;
    masterComp.attack.value = 0.005;
    masterComp.release.value = 0.18;
    masterComp.connect(master);

    // Reverb espacial estéreo (patio del penal / catedral)
    reverbNode = ctx.createConvolver();
    reverbNode.buffer = buildReverbIR(ctx);
    reverbWet = ctx.createGain();
    reverbWet.gain.value = 0.42;
    reverbNode.connect(reverbWet);
    reverbWet.connect(masterComp);

    // Bus de música con calidez analógica + envío al reverb
    musicBus = ctx.createGain();
    musicBus.gain.value = state.musicVol;
    musicWarm = ctx.createBiquadFilter();
    musicWarm.type = "lowpass";
    musicWarm.frequency.value = 7800;
    musicBus.connect(musicWarm);
    musicWarm.connect(masterComp);
    var mRev = ctx.createGain();
    mRev.gain.value = 0.30;
    musicWarm.connect(mRev);
    mRev.connect(reverbNode);

    // Bus de SFX + bus de impactos contundentes (saturación cálida + compresor rápido anti-barro) + bus angelical
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 1.0;
    sfxBus.connect(masterComp);

    IMPACT_CURVE = buildDistCurve(1.55);
    impactBus = ctx.createGain();
    impactBus.gain.value = 1.04;
    if (typeof ctx.createWaveShaper === "function" && typeof ctx.createDynamicsCompressor === "function") {
      impactDrive = ctx.createWaveShaper();
      impactDrive.curve = IMPACT_CURVE;
      impactDrive.oversample = "2x";
      impactComp = ctx.createDynamicsCompressor();
      impactComp.threshold.value = -10;
      impactComp.knee.value = 10;
      impactComp.ratio.value = 5;
      impactComp.attack.value = 0.002;
      impactComp.release.value = 0.085;
      impactBus.connect(impactDrive);
      impactDrive.connect(impactComp);
      impactComp.connect(sfxBus);
    } else {
      impactBus.connect(sfxBus);
    }

    angelicBus = ctx.createGain();
    angelicBus.gain.value = 1.0;
    angelicBus.connect(sfxBus);
    var aRev = ctx.createGain();
    aRev.gain.value = 0.78;
    angelicBus.connect(aRev);
    aRev.connect(reverbNode);

    // Bus de voces/anunciador: limpio (sin la saturación de impactos) y con un poco de sala
    voiceBus = ctx.createGain();
    voiceBus.gain.value = 1.0;
    voiceBus.connect(sfxBus);
    var vRev = ctx.createGain();
    vRev.gain.value = 0.10;
    voiceBus.connect(vRev);
    vRev.connect(reverbNode);

    configureSfxVoices();

    // Buffer de ruido blanco (1.5 s) + curva de distorsión cálida
    var n = Math.floor(ctx.sampleRate * 1.5);
    NOISE = ctx.createBuffer(1, n, ctx.sampleRate);
    var d = NOISE.getChannelData(0);
    var seed = 0x2545F491;
    for (var i = 0; i < n; i++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      d[i] = ((seed >>> 0) / 4294967296) * 2 - 1;
    }
    DIST_CURVE = buildDistCurve(3.6);
    state.ready = true;
    probeAudioFiles();
    return ctx;
  }
  function now() { return ctx ? ctx.currentTime : 0; }

  function configureSfxVoices() {
    var count = Number(audioConfig && audioConfig.sfxVoiceCount);
    if (!Number.isFinite(count) || count < 0) count = 0;
    count = Math.floor(count);
    while (sfxVoices.length < count) {
      var gain = ctx.createGain(); gain.connect(sfxBus);
      sfxVoices.push({ gain: gain, source: null, busy: false });
    }
  }

  function loadAudioIndex() {
    if (!audioIndexPromise) audioIndexPromise = fetch("assets/audio/audio-index.json", { cache: "no-store" }).then(function (resp) {
      if (!resp.ok) throw new Error("No se pudo leer assets/audio/audio-index.json");
      return resp.json();
    }).then(function (index) {
      var files = {}; (index.files || []).forEach(function (path) { files[path] = true; }); return files;
    }).catch(function (e) { state.lastError = "audio-index: " + String(e); return {}; });
    return audioIndexPromise;
  }

  async function loadAudioFile(key, urlCandidates) {
    if (bufferCache[key] !== undefined) return bufferCache[key];
    if (loadPromises[key]) return loadPromises[key];
    if (!ctx) return null;
    loadPromises[key] = (async function () {
      var available = await loadAudioIndex();
      for (var i = 0; i < urlCandidates.length; i++) {
        var url = urlCandidates[i];
        var relativePath = url.replace(/^assets\/audio\//, "");
        if (!available[relativePath]) continue;
        try {
          var resp = await fetch(url);
          if (resp.ok) {
            var ab = await resp.arrayBuffer();
            var audioBuf = await ctx.decodeAudioData(ab);
            bufferCache[key] = audioBuf;
            return audioBuf;
          }
        } catch (e) {}
      }
      bufferCache[key] = false;
      return null;
    })();
    return loadPromises[key];
  }

  function probeAudioFiles() {
    if (!ctx) return;
    SFX_KEYS.forEach(function (k) {
      loadAudioFile(k, ["assets/audio/" + k + ".wav", "assets/audio/" + k + ".ogg", "assets/audio/" + k + ".mp3"]);
    });
    // la música NO se precarga: startMusic carga solo la pista que se pide (ver evictMusic)
    probeVariants();
    loadVoiceConfig().then(function (cfg) { if (cfg) preloadAnnouncer(cfg); });
    loadAtkConfig();
    loadExtraConfig();
  }

  // Variantes numeradas de cada efecto (light_2.wav, light_3.wav...): solo las que lista audio-index.json.
  function probeVariants() {
    loadAudioIndex().then(function (files) {
      Object.keys(files).sort().forEach(function (path) {
        var mm = /^([a-z_]+)_(\d+)\.(wav|ogg|mp3)$/.exec(path);
        if (!mm || SFX_KEYS.indexOf(mm[1]) < 0) return;
        var key = mm[1], n = Number(mm[2]);
        loadAudioFile(key + "#" + n, ["assets/audio/" + path]).then(function (buf) {
          if (!buf) return;
          var list = variantCache[key] || (variantCache[key] = []);
          list.push({ n: n, buf: buf });
          list.sort(function (a, b) { return a.n - b.n; });
        });
      });
    });
  }

  // Buffer a tocar para una clave: alterna entre el archivo base y sus variantes ya cargadas.
  function pickBuffer(key) {
    var base = bufferCache[key];
    var vars = variantCache[key];
    if (!base) return base;
    if (!vars || !vars.length) return base;
    var i = (sampleVarIdx++) % (vars.length + 1);
    return i === 0 ? base : vars[i - 1].buf;
  }

  function playBuffer(buf, bus, loop) {
    if (!ctx || !buf) return null;
    var target = bus || sfxBus;
    if (target === sfxBus && !loop && sfxVoices.length) {
      var voice = null;
      for (var i = 0; i < sfxVoices.length; i++) { if (!sfxVoices[i].busy) { voice = sfxVoices[i]; break; } }
      if (voice) {
        var pooled = ctx.createBufferSource(); pooled.buffer = buf; pooled.loop = false; pooled.connect(voice.gain);
        voice.source = pooled; voice.busy = true;
        pooled.onended = function () { if (voice.source === pooled) { voice.source = null; voice.busy = false; } };
        pooled.start(now());
        return pooled;
      }
    }
    var src = ctx.createBufferSource();
    src.buffer = buf; src.loop = !!loop; src.connect(target); src.start(now());
    return src;
  }

  function routeImpact(pan) {
    var baseBus = impactBus || sfxBus;
    if (!ctx || !baseBus) return baseBus;
    var p = Number(pan) || 0;
    if (Math.abs(p) > 0.02 && typeof ctx.createStereoPanner === "function") {
      var sp = ctx.createStereoPanner();
      sp.pan.value = Math.max(-0.45, Math.min(0.45, p));
      sp.connect(baseBus);
      return sp;
    }
    return baseBus;
  }

  function playBufferDynamic(buf, rate, gainVal, pan) {
    if (!ctx || !buf) return null;
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = false;
    if (src.playbackRate && rate) src.playbackRate.value = Math.max(0.75, Math.min(1.45, rate));
    var g = ctx.createGain();
    g.gain.value = Math.max(0.15, Math.min(1.35, gainVal || 1.0));
    src.connect(g);
    g.connect(routeImpact(pan));
    src.start(now());
    return src;
  }

  // =========================================================================
  // PRIMITIVAS E INSTRUMENTOS REALISTAS (WebAudio de estudio, cero 8-bit)
  // =========================================================================

  function tone(freq, dur, type, gain, bus, slideTo, at) {
    if (!ctx) return;
    var t0 = at || now();
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain || 0.25, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(bus || sfxBus); o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function noiseFlt(dur, filterType, freq, q, gain, bus, at) {
    if (!ctx || !NOISE) return;
    var t0 = at || now();
    var s = ctx.createBufferSource(); s.buffer = NOISE;
    var f = ctx.createBiquadFilter(); f.type = filterType || "lowpass"; f.frequency.setValueAtTime(freq || 1200, t0);
    if (q) f.Q.value = q;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain || 0.3, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(bus || sfxBus);
    var off = ((t0 * 5.73) % 1) * Math.max(0, 1.4 - dur);
    s.start(t0, off, dur + 0.01); s.stop(t0 + dur + 0.03);
  }

  // --- Batería realista ---
  function playKick(t, vel, bus) {
    var b = bus || musicBus, v = (vel != null ? vel : 1);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(145, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.055);
    o.frequency.exponentialRampToValueAtTime(36, t + 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.55 * v, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g); g.connect(b); o.start(t); o.stop(t + 0.30);
    // golpe seco del parche (beater click)
    noiseFlt(0.018, "bandpass", 1900, 1.4, 0.16 * v, b, t);
  }

  function playSnare(t, vel, bus) {
    var b = bus || musicBus, v = (vel != null ? vel : 1);
    // cuerpo de caja de madera
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(210, t);
    o.frequency.exponentialRampToValueAtTime(125, t + 0.085);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.24 * v, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    o.connect(g); g.connect(b); o.start(t); o.stop(t + 0.13);
    // bordona metálica + envío a reverb
    noiseFlt(0.19, "bandpass", 2100, 0.9, 0.26 * v, b, t);
    noiseFlt(0.14, "highpass", 4200, 0.7, 0.14 * v, b, t);
  }

  function playHat(t, open, vel, bus) {
    var b = bus || musicBus, v = (vel != null ? vel : 1), dur = open ? 0.24 : 0.045;
    noiseFlt(dur, "highpass", 7800, 0.8, (open ? 0.10 : 0.075) * v, b, t);
    noiseFlt(dur * 0.7, "bandpass", 10800, 2.8, 0.05 * v, b, t);
  }

  function playCrash(t, vel, bus) {
    var b = bus || musicBus, v = (vel != null ? vel : 1);
    noiseFlt(1.25, "highpass", 4600, 0.6, 0.14 * v, b, t);
    noiseFlt(0.95, "bandpass", 7800, 1.8, 0.09 * v, b, t);
  }

  // --- Guitarra acústica / requinto tapatío realista (cuerda pulsada con caja resonante) ---
  function playNylonGuitar(freq, dur, vel, t) {
    var v = (vel != null ? vel : 1);
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = "triangle"; o2.type = "sawtooth";
    o1.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq * 1.0015, t);
    var mix1 = ctx.createGain(), mix2 = ctx.createGain();
    mix1.gain.value = 0.72; mix2.gain.value = 0.28;
    var flt = ctx.createBiquadFilter();
    flt.type = "lowpass";
    flt.Q.value = 1.6;
    flt.frequency.setValueAtTime(Math.min(6200, freq * 6.5), t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.55), t + Math.min(dur, 0.26));
    var body = ctx.createBiquadFilter();
    body.type = "peaking"; body.frequency.value = 240; body.gain.value = 4.5; body.Q.value = 1.2;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.20 * v, t + 0.007);
    g.gain.exponentialRampToValueAtTime(0.075 * v, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(mix1); o2.connect(mix2); mix1.connect(flt); mix2.connect(flt);
    flt.connect(body); body.connect(g); g.connect(musicBus);
    o1.start(t); o2.start(t); o1.stop(t + dur + 0.04); o2.stop(t + dur + 0.04);
    // pequeño chasquido de uña sobre la cuerda
    noiseFlt(0.012, "bandpass", 2800, 2.2, 0.035 * v, musicBus, t);
  }

  // --- Bajo eléctrico / contrabajo cinematográfico ---
  function playSubBass(freq, dur, vel, t) {
    var v = (vel != null ? vel : 1);
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = "sawtooth"; o2.type = "sine";
    o1.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq * 0.5, t);
    var flt = ctx.createBiquadFilter();
    flt.type = "lowpass"; flt.Q.value = 1.4;
    flt.frequency.setValueAtTime(760, t);
    flt.frequency.exponentialRampToValueAtTime(190, t + Math.min(dur, 0.22));
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.28 * v, t + 0.009);
    g.gain.exponentialRampToValueAtTime(0.16 * v, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    var s2 = ctx.createGain(); s2.gain.value = 0.55;
    o1.connect(flt); flt.connect(g);
    o2.connect(s2); s2.connect(g);
    g.connect(musicBus);
    o1.start(t); o2.start(t); o1.stop(t + dur + 0.03); o2.stop(t + dur + 0.03);
  }

  // --- Guitarra eléctrica distorsionada (Power Chords KOF / Rock Industrial) ---
  function playDistGuitar(freq, dur, vel, t, palmMute) {
    var v = (vel != null ? vel : 1);
    var notes = [freq, freq * 1.4983];   // tónica + quinta justa
    var shaper = ctx.createWaveShaper();
    shaper.curve = DIST_CURVE; shaper.oversample = "2x";
    var hpf = ctx.createBiquadFilter(); hpf.type = "highpass"; hpf.frequency.value = 135;
    var cab = ctx.createBiquadFilter(); cab.type = "lowpass"; cab.Q.value = 1.5;
    cab.frequency.setValueAtTime(palmMute ? 1150 : 2550, t);
    if (palmMute) cab.frequency.exponentialRampToValueAtTime(480, t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.13 * v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(palmMute ? 0.0001 : 0.08 * v, t + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    shaper.connect(hpf); hpf.connect(cab); cab.connect(g); g.connect(musicBus);
    notes.forEach(function (fr) {
      [-5, 5].forEach(function (det) {
        var o = ctx.createOscillator(); o.type = "sawtooth";
        o.frequency.setValueAtTime(fr, t);
        if (o.detune) o.detune.setValueAtTime(det, t);
        o.connect(shaper); o.start(t); o.stop(t + dur + 0.03);
      });
    });
  }

  // --- Cuerdas orquestales oscuras (Strings Pad cinematográfico) ---
  function playStrings(freqs, dur, vel, t) {
    var v = (vel != null ? vel : 1);
    var flt = ctx.createBiquadFilter(); flt.type = "lowpass";
    flt.frequency.setValueAtTime(950, t);
    flt.frequency.linearRampToValueAtTime(1900, t + dur * 0.45);
    flt.frequency.linearRampToValueAtTime(1100, t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.085 * v, t + Math.min(0.32, dur * 0.28));
    g.gain.setValueAtTime(0.08 * v, t + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    flt.connect(g); g.connect(musicBus);
    freqs.forEach(function (fr) {
      [-6, 6].forEach(function (det) {
        var o = ctx.createOscillator(); o.type = "sawtooth";
        o.frequency.setValueAtTime(fr, t);
        if (o.detune) o.detune.setValueAtTime(det, t);
        o.connect(flt); o.start(t); o.stop(t + dur + 0.05);
      });
    });
  }

  // --- Metales cinematográficos (Horns / Trombones épicos) ---
  function playBrass(freqs, dur, vel, t) {
    var v = (vel != null ? vel : 1);
    var flt = ctx.createBiquadFilter(); flt.type = "lowpass"; flt.Q.value = 1.9;
    flt.frequency.setValueAtTime(280, t);
    flt.frequency.exponentialRampToValueAtTime(1750, t + 0.14);
    flt.frequency.exponentialRampToValueAtTime(720, t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11 * v, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    flt.connect(g); g.connect(musicBus);
    freqs.forEach(function (fr) {
      [-4, 4].forEach(function (det) {
        var o = ctx.createOscillator(); o.type = "sawtooth";
        o.frequency.setValueAtTime(fr, t);
        if (o.detune) o.detune.setValueAtTime(det, t);
        o.connect(flt); o.start(t); o.stop(t + dur + 0.04);
      });
    });
  }

  // =========================================================================
  // CORO ANGELICAL REALISTA CON FORMANTES VOCALES + ARPA DE CATEDRAL
  // mode: "special" (al activar Especial) · "super" (Súper) · "hidden" (Arcano Oculto)
  // =========================================================================
  function playAngelic(mode) {
    if (!ctx) return;
    var t0 = now();
    var isHid = mode === "hidden", isSup = mode === "super";
    var dur = isHid ? 2.25 : isSup ? 1.55 : 0.95;
    var atk = isHid ? 0.24 : isSup ? 0.16 : 0.09;
    var chord = isHid
      ? [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 987.77, 1174.66]  // C Maj9 sinfónico
      : isSup
        ? [293.66, 440.00, 587.33, 739.99, 880.00, 1174.66]                // D Maj9 radiante
        : [392.00, 493.88, 587.33, 783.99, 987.77];                        // G Maj7 celestial ágil

    // 1. Voces corales con formantes vocálicos humanos reales ("Aaaah" F1=720Hz, F2=1220Hz, F3=2650Hz)
    var vocalSum = ctx.createGain();
    vocalSum.gain.value = isHid ? 0.52 : isSup ? 0.42 : 0.34;
    var formants = [[720, 4.2, 0.75], [1220, 5.5, 0.65], [2650, 6.2, 0.40]];
    var fNodes = formants.map(function (fm) {
      var bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = fm[0]; bp.Q.value = fm[1];
      var fg = ctx.createGain(); fg.gain.value = fm[2];
      bp.connect(fg); fg.connect(vocalSum);
      return bp;
    });
    vocalSum.connect(angelicBus);

    chord.forEach(function (fr, idx) {
      var startAt = t0 + idx * (isHid ? 0.016 : 0.01);
      [-5.5, 5.5].forEach(function (det) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sawtooth";
        o.frequency.setValueAtTime(fr, startAt);
        if (o.detune) o.detune.setValueAtTime(det, startAt);
        var pk = (idx < 2 ? 0.14 : 0.105);
        g.gain.setValueAtTime(0.0001, startAt);
        g.gain.linearRampToValueAtTime(pk, startAt + atk);
        g.gain.exponentialRampToValueAtTime(pk * 0.55, startAt + dur * 0.52);
        g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
        o.connect(g);
        fNodes.forEach(function (bp) { g.connect(bp); });
        o.start(startAt); o.stop(startAt + dur + 0.05);
      });
    });

    // 2. Arpegio cristalino de arpa celestial ascendente con cola de reverb
    var harp = isHid
      ? [1046.50, 1318.51, 1567.98, 1975.53, 2349.32, 2637.02, 3135.96]
      : isSup
        ? [1174.66, 1479.98, 1760.00, 2217.46, 2637.02]
        : [1174.66, 1567.98, 1975.53, 2349.32];
    harp.forEach(function (bf, i) {
      var bt = t0 + 0.015 + i * (isHid ? 0.048 : 0.036);
      tone(bf, isHid ? 1.05 : 0.62, "sine", isHid ? 0.09 : 0.068, angelicBus, 0, bt);
      tone(bf * 2, isHid ? 0.45 : 0.28, "sine", isHid ? 0.032 : 0.022, angelicBus, 0, bt);
    });

    // 3. Halo etéreo de aire luminoso
    noiseFlt(isHid ? 1.45 : 0.65, "bandpass", 2900, 3.0, isHid ? 0.11 : 0.055, angelicBus, t0);
  }

  // =========================================================================
  // SFX REALISTAS DE COMBATE E INTERFAZ (cero pitidos square 8-bit)
  // =========================================================================
  function synthSfx(type) {
    var t = now();
    switch (type) {
      case "light":
        noiseFlt(0.055, "bandpass", 2400, 1.2, 0.34, sfxBus, t);
        tone(175, 0.055, "triangle", 0.24, sfxBus, 82, t);
        break;
      case "heavy":
        noiseFlt(0.14, "lowpass", 1100, 0.9, 0.56, sfxBus, t);
        noiseFlt(0.08, "bandpass", 2600, 1.4, 0.28, sfxBus, t);
        tone(135, 0.17, "sine", 0.45, sfxBus, 44, t);
        break;
      case "head":
        noiseFlt(0.11, "bandpass", 1900, 1.1, 0.48, sfxBus, t);
        tone(220, 0.11, "triangle", 0.32, sfxBus, 78, t);
        break;
      case "block":
        noiseFlt(0.06, "bandpass", 3400, 2.2, 0.28, sfxBus, t);
        tone(920, 0.055, "triangle", 0.14, sfxBus, 520, t);
        break;
      case "energy":
        noiseFlt(0.16, "bandpass", 1600, 1.6, 0.22, angelicBus, t);
        tone(520, 0.22, "sawtooth", 0.11, angelicBus, 180, t);
        tone(1046.5, 0.22, "sine", 0.08, angelicBus, 784, t);
        break;
      case "special_angelic":
        playAngelic("special");
        break;
      case "rekka":
        noiseFlt(0.09, "bandpass", 2400, 1.5, 0.32, sfxBus, t);
        tone(783.99, 0.26, "sine", 0.095, angelicBus, 0, t);
        tone(1174.66, 0.34, "sine", 0.085, angelicBus, 0, t + 0.032);
        tone(1567.98, 0.42, "sine", 0.065, angelicBus, 0, t + 0.065);
        break;
      case "angelic":
        playAngelic("hidden");
        break;
      case "vestia":   // Modo Vestía: rugido grave de bestia + metales oscuros + chispazo de garras
        playKick(t, 1.35, sfxBus);
        noiseFlt(0.9, "lowpass", 380, 0.9, 0.5, sfxBus, t);
        tone(73.42, 0.95, "sawtooth", 0.16, sfxBus, 46, t);
        tone(110, 0.8, "sawtooth", 0.1, sfxBus, 69, t + 0.04);
        playBrass([73.42, 103.83, 146.83], 0.7, 1.0, t + 0.05);
        noiseFlt(0.22, "bandpass", 3200, 1.8, 0.3, sfxBus, t + 0.18);
        break;
      case "super":
        playKick(t, 1.2, sfxBus);
        playBrass([146.83, 220, 293.66], 0.55, 0.85, t);
        playAngelic("super");
        break;
      case "boss":
        playKick(t, 1.3, sfxBus);
        playBrass([73.42, 110, 146.83, 220], 0.85, 1.15, t);
        noiseFlt(0.55, "lowpass", 420, 0.8, 0.34, sfxBus, t);
        break;
      case "ko":
        playKick(t, 1.4, sfxBus);
        noiseFlt(0.55, "lowpass", 650, 0.7, 0.52, sfxBus, t);
        tone(110, 0.65, "sine", 0.42, sfxBus, 34, t);
        playCrash(t, 0.9, sfxBus);
        break;
      case "round":
        tone(440, 0.24, "triangle", 0.18, angelicBus, 0, t);
        tone(659.25, 0.32, "triangle", 0.18, angelicBus, 0, t + 0.11);
        break;
      case "time":
        playBrass([196, 233.08], 0.38, 0.8, t);
        playBrass([174.61, 207.65], 0.52, 0.85, t + 0.34);
        break;
      case "perfect":
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
          tone(f, 0.45, "sine", 0.13, angelicBus, 0, t + 0.22 + i * 0.09);
        });
        break;
      case "dizzy":
        tone(1320, 0.11, "sine", 0.08, angelicBus, 1040, t);
        tone(1180, 0.11, "sine", 0.08, angelicBus, 920, t + 0.11);
        tone(1040, 0.15, "sine", 0.08, angelicBus, 820, t + 0.22);
        break;
      case "counter":
        noiseFlt(0.08, "highpass", 3500, 1.0, 0.32, sfxBus, t);
        tone(987.77, 0.12, "triangle", 0.18, angelicBus, 1479.98, t);
        break;
      case "crush":
        noiseFlt(0.28, "bandpass", 2800, 1.1, 0.52, sfxBus, t);
        tone(160, 0.32, "sine", 0.38, sfxBus, 48, t);
        tone(1760, 0.22, "sine", 0.12, angelicBus, 880, t + 0.02);
        break;
      case "down":
        playKick(t, 1.1, sfxBus);
        noiseFlt(0.16, "lowpass", 360, 0.8, 0.38, sfxBus, t);
        break;
      case "tech":
        noiseFlt(0.07, "highpass", 3200, 1.2, 0.20, sfxBus, t);
        tone(587.33, 0.09, "sine", 0.14, angelicBus, 880, t);
        break;
      case "ui":
        tone(680, 0.045, "sine", 0.09, sfxBus, 820, t);
        noiseFlt(0.015, "bandpass", 3200, 2.0, 0.04, sfxBus, t);
        break;
      case "confirm":
        tone(523.25, 0.09, "triangle", 0.12, angelicBus, 0, t);
        tone(783.99, 0.16, "sine", 0.13, angelicBus, 0, t + 0.055);
        break;
      case "cancel":
        tone(340, 0.10, "triangle", 0.11, sfxBus, 210, t);
        break;
      default:
        noiseFlt(0.06, "lowpass", 1800, 1.0, 0.22, sfxBus, t);
    }
  }

  // =========================================================================
  // MOTOR DINÁMICO DE IMPACTOS PARA SECUENCIAS ACTIVAS (Ráfagas, Rekkas, Súpers, Ocultos y Combos)
  // =========================================================================
  function clampVal(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function classifyFlavor(mv, fx, att, attDef, proj) {
    if (fx && fx.kind === "clash") return "clash";
    if (mv && mv.flavor) return mv.flavor;           // lo dice el propio golpe (2026-12-22c: una garra que vuela suena a garra, no a energía)
    var anim = (fx && fx.anim) ? String(fx.anim) : ((mv && mv.hitAnim) ? String(mv.hitAnim) : "");
    var name = (mv && mv.name) ? String(mv.name) : "";
    var clip = (mv && mv.clip) ? String(mv.clip) : "";
    if (proj || (mv && mv.spawns) || (fx && fx.kind === "energy") ||
        /fire|beam|bolt|plasma|elec|ray|aura|wave|orb|magic|energ|fogon|llama|chisp/i.test(anim) ||
        /bola|fuego|rayo|onda|energ|fogon|llama|chisp|relamp|laser|plasma|canon|cañon/i.test(name)) {
      return "energy";
    }
    if ((att && att.transformed) ||
        /slash|cut|blade|claw|garra|navaja|cuchill|tijer|espada|filo/i.test(anim) ||
        /tijer|cuchill|navaja|filo|corte|tajo|garra|zarpa|machete|hoja|espada|punta/i.test(name) ||
        /slash|cut|tijer|cuchill|claw|garra/i.test(clip)) {
      return "blade";
    }
    if ((mv && (mv.type === "throw" || mv.type === "command_grab" || mv.hardKnockdown || (mv.damage && mv.damage >= 28))) ||
        /caden|chancl|bomba|martill|mazo|placaj|embest|tackle|llave|azot|quebrad|plancha|pison|golpe.*pesad/i.test(name)) {
      return "heavy";
    }
    return "strike";
  }

  function inferAttackerSide(match, fx) {
    if (fx && (fx.side === 0 || fx.side === 1)) return fx.side;
    if (!match || !match.fighters) return 0;
    var f0 = match.fighters[0], f1 = match.fighters[1];
    if (f1 && (f1.state === "BLOCKSTUN" || f1.state === "HITSTUN" || f1.state === "LAUNCHED" || f1.state === "GUARD_CRUSH" || f1.state === "KO") &&
        !(f0 && (f0.state === "BLOCKSTUN" || f0.state === "HITSTUN"))) return 0;
    if (f0 && (f0.state === "BLOCKSTUN" || f0.state === "HITSTUN" || f0.state === "LAUNCHED" || f0.state === "GUARD_CRUSH" || f0.state === "KO") &&
        !(f1 && (f1.state === "BLOCKSTUN" || f1.state === "HITSTUN"))) return 1;
    var a0 = f0 && (f0.state === "SPECIAL" || f0.state === "SUPER" || f0.state === "ATTACK" || f0.state === "AIR_ATTACK");
    var a1 = f1 && (f1.state === "SPECIAL" || f1.state === "SUPER" || f1.state === "ATTACK" || f1.state === "AIR_ATTACK");
    if (a0 && !a1) return 0;
    if (a1 && !a0) return 1;
    return 0;
  }

  function findFreshProjectile(match, side) {
    if (!match || !match.projectiles) return null;
    for (var i = 0; i < match.projectiles.length; i++) {
      var p = match.projectiles[i];
      if (p && p.owner === side && p.cool > 0 && p.cool === p.hitEvery) return p;
    }
    return null;
  }

  function buildHitMeta(kind, fx, match, defs, hasCounter, advanceTracker) {
    var side = inferAttackerSide(match, fx);
    var att = match && match.fighters ? match.fighters[side] : null;
    var def = match && match.fighters ? match.fighters[1 - side] : null;
    var attDef = (defs && defs[side]) ? defs[side] : null;
    var proj = findFreshProjectile(match, side);
    var moveName = (att && att.move) ? att.move : (proj && proj.src ? proj.src : "");
    var mv = (attDef && attDef.moves && moveName) ? attDef.moves[moveName] : null;
    if (!mv && proj && proj.src && attDef && attDef.moves) mv = attDef.moves[proj.src] || null;
    var fl = (mv && global.PGSim && typeof global.PGSim.flurryOf === "function")
      ? global.PGSim.flurryOf(mv, match && match.cfg, attDef)
      : null;

    var tr = seqTrack[side] || seqTrack[0];
    var frame = (match && typeof match.frame === "number") ? match.frame : 0;
    var isBlock = (kind === "block");
    var isClash = !!(fx && fx.kind === "clash");
    var trackKey = moveName || (proj ? ("proj:" + (proj.src || "energy")) : kind);
    var sameSeq = (tr.move === trackKey && (frame - tr.frame) <= 55 && frame >= tr.frame);
    var seqHitIdx = sameSeq ? (isBlock ? tr.blocks : tr.hits) : 0;

    var meleeFlurry = !!(fl && !fl.noMelee && mv && mv.frames && fl.hits > 1);
    var projFlurryActive = !!(proj && proj.flurry && proj.flurry.hits > 1);
    var projFlurryFinish = !!(!proj && tr.projActive && (frame - tr.frame) <= 22 && !meleeFlurry);
    var isFlurry = meleeFlurry || projFlurryActive || projFlurryFinish;

    var totalHits = meleeFlurry ? fl.hits
      : projFlurryActive ? proj.flurry.hits
      : (projFlurryFinish ? Math.max(2, seqHitIdx + 1) : (mv && mv.multiHit ? 2 : 1));

    var pulseIdx = seqHitIdx;
    if (meleeFlurry && att && typeof att._hitIdx === "number" && att._hitIdx >= 0) {
      pulseIdx = clampVal(att._hitIdx, 0, totalHits - 1);
    } else if (projFlurryActive) {
      pulseIdx = clampVal(proj.flurry.hits - 1 - proj.hits, 0, proj.flurry.hits - 1);
    }

    var isSuper = (kind === "super") || !!(mv && mv.super);
    var isHidden = !!(mv && mv.hidden);
    var seqStage = (mv && mv.seqStage) ? Number(mv.seqStage) : 0;
    var isLauncher = !!(fx && fx.kind === "launch") || !!(def && def.state === "LAUNCHED");
    var isFinal = false;
    if (meleeFlurry) {
      isFinal = (pulseIdx >= totalHits - 1) || !!(fx && fx.heavy) ||
        !!(def && (def.state === "LAUNCHED" || def.state === "KO" || def.state === "GUARD_CRUSH"));
    } else if (projFlurryActive) {
      isFinal = (proj.hits <= 0);
    } else if (projFlurryFinish) {
      isFinal = true;
    } else {
      isFinal = (seqStage >= 3) || !!(fx && fx.heavy) || isLauncher ||
        !!(mv && (mv.launcher || mv.knockdown || mv.hardKnockdown));
    }

    var combo = (fx && fx.combo) ? fx.combo : ((att && att.comboCount) ? att.comboCount : (seqHitIdx + 1));
    var arenaW = (global.PGSim && global.PGSim.ARENA && global.PGSim.ARENA.W) ? global.PGSim.ARENA.W : 960;
    var pan = (fx && typeof fx.x === "number")
      ? clampVal(((fx.x - arenaW * 0.5) / (arenaW * 0.5)) * 0.42, -0.42, 0.42)
      : 0;

    if (advanceTracker) {
      if (!sameSeq) { tr.move = trackKey; tr.hits = 0; tr.blocks = 0; }
      if (isBlock) tr.blocks++; else tr.hits++;
      tr.frame = frame;
      tr.projActive = !!(proj && proj.flurry && proj.hits > 0);
    }

    return {
      kind: kind,
      side: side,
      charId: (attDef && attDef.id) ? attDef.id : "",
      moveName: moveName,
      flavor: classifyFlavor(mv, fx, att, attDef, proj || projFlurryFinish),
      isFlurry: isFlurry,
      isFinal: isFinal,
      pulseIdx: pulseIdx,
      totalHits: totalHits,
      combo: combo,
      seqStage: seqStage,
      isSuper: isSuper,
      isHidden: isHidden,
      isMax: !!(att && att.maxMode),
      isVestia: !!(att && att.transformed),
      isBlock: isBlock,
      isClash: isClash,
      isCounter: !!(hasCounter && !isBlock),
      isLauncher: isLauncher,
      heavy: !!(fx && fx.heavy) || kind === "heavy" || kind === "crush",
      dmg: (fx && fx.dmg) ? fx.dmg : ((mv && mv.damage) ? mv.damage : 0),
      fxKind: (fx && fx.kind) ? (fx.kind === "grab" && fx.piso === 0 ? "agarrado" : String(fx.kind)) : "",   // golpe dentro del agarre ≠ azotón
      moveLabel: (mv && mv.name) ? String(mv.name) : "",
      isSpecialMove: !!(mv && mv.special),
      pan: pan
    };
  }

  function playRekkaCue(stage) {
    if (!ensure() || state.muted) return;
    if (ctx.state === "suspended") ctx.resume();
    var t = now();
    var st = stage >= 3 ? 3 : 2;
    var baseF = st >= 3 ? 987.77 : 783.99;
    noiseFlt(st >= 3 ? 0.11 : 0.085, "bandpass", st >= 3 ? 3000 : 2400, 1.5, st >= 3 ? 0.36 : 0.30, sfxBus, t);
    tone(baseF, 0.24, "sine", 0.10, angelicBus, 0, t);
    tone(baseF * 1.498, 0.30, "sine", 0.095, angelicBus, 0, t + 0.028);
    tone(baseF * 2.0, st >= 3 ? 0.44 : 0.34, "sine", st >= 3 ? 0.085 : 0.065, angelicBus, 0, t + 0.056);
    if (st >= 3) {
      tone(baseF * 2.5, 0.48, "triangle", 0.055, angelicBus, 0, t + 0.082);
    }
  }

  function getAngelicBus() { return angelicBus; }

  function synthImpact(kind, meta, layerGain) {
    var m = meta || {};
    var t = now();
    var outBus = routeImpact(m.pan || 0);
    var angelicBus = getAngelicBus();   // local: en modo capa apunta a un atenuador hacia el bus angelical
    // Capa bajo una muestra real: el mismo diseño de síntesis, atenuado, para dar color (energía, cuchilla, súper...)
    if (typeof layerGain === "number" && layerGain < 1) {
      var lgI = ctx.createGain(); lgI.gain.value = Math.max(0, layerGain); lgI.connect(outBus); outBus = lgI;
      var lgA = ctx.createGain(); lgA.gain.value = Math.max(0, layerGain); lgA.connect(getAngelicBus()); angelicBus = lgA;
    }
    var micro = MICRO_VAR[hitVarIdx++ % MICRO_VAR.length];
    var step = m.isBlock
      ? clampVal(m.pulseIdx || 0, 0, 8)
      : (m.isFlurry ? clampVal(m.pulseIdx || 0, 0, 10) : clampVal((m.combo || 1) - 1, 0, 10));
    var semi = (m.isFlurry ? Math.min(9.5, step * 1.15) : Math.min(7.5, step * 0.85))
      + (m.seqStage >= 3 ? 3.5 : m.seqStage === 2 ? 1.8 : 0);
    var pitchMul = Math.pow(2, semi / 12) * micro;
    var flavor = m.flavor || "strike";

    // 1) CHOQUE DE PROYECTILES
    if (m.isClash) {
      noiseFlt(0.085, "highpass", 3600, 1.1, 0.30, outBus, t);
      tone(1280 * micro, 0.11, "triangle", 0.16, angelicBus, 860, t);
      tone(1940 * micro, 0.09, "sine", 0.12, angelicBus, 1480, t);
      tone(185, 0.075, "sine", 0.28, outBus, 74, t);
      return;
    }

    // 2) BLOQUEO DINÁMICO EN SECUENCIAS Y RÁFAGAS
    if (m.isBlock || kind === "block") {
      var blkMid = !!(m.isFlurry && !m.isFinal);
      var blkHeavy = !!(m.isFinal || m.isSuper || m.isHidden || m.heavy);
      var blkDur = blkMid ? 0.044 : (blkHeavy ? 0.092 : 0.060);
      var blkFreq = clampVal(2900 * pitchMul, 2200, 6200);
      noiseFlt(blkDur, "bandpass", blkFreq, blkMid ? 2.4 : 2.0, blkHeavy ? 0.36 : 0.28, outBus, t);
      tone(clampVal(860 * pitchMul, 680, 1850), blkDur * 0.92, "triangle", blkHeavy ? 0.19 : 0.15, outBus, clampVal(460 * pitchMul, 340, 980), t);
      tone(blkHeavy ? 148 : 162, blkMid ? 0.048 : (blkHeavy ? 0.105 : 0.065), "sine", blkHeavy ? 0.34 : 0.22, outBus, blkHeavy ? 52 : 76, t);
      if (blkHeavy) {
        tone(clampVal(1280 * pitchMul, 980, 2400), 0.10, "sine", 0.075, angelicBus, clampVal(880 * pitchMul, 640, 1760), t);
      }
      return;
    }

    // 3) GUARDIA ROTA (CRUSH)
    if (kind === "crush") {
      noiseFlt(0.28, "bandpass", 2800, 1.1, 0.56, outBus, t);
      tone(165, 0.32, "sine", 0.48, outBus, 44, t);
      tone(1760, 0.24, "sine", 0.14, angelicBus, 880, t + 0.018);
      noiseFlt(0.14, "highpass", 4200, 0.9, 0.22, outBus, t);
      return;
    }

    // 4) PULSOS INTERMEDIOS DE RÁFAGA (Especial, Súper, Oculto MAX, Proyectil multigolpe)
    //    Ultra-contundentes, secos y nítidos (55-95 ms) para que 4-8 golpes rápidos NO embarren la mezcla.
    if (m.isFlurry && !m.isFinal) {
      var boost = Math.min(0.14, step * 0.02);
      var snapFreq = clampVal(2150 * pitchMul, 1650, 5600);
      var bodyStart = clampVal((m.isSuper || m.isHidden ? 174 : 162) * (0.94 + Math.min(0.24, step * 0.032)), 135, 232);
      // Capa 1: chasquido de impacto inmediato
      noiseFlt(0.038, "bandpass", snapFreq, 1.45, 0.36 + boost, outBus, t);
      tone(clampVal(320 * pitchMul, 240, 740), 0.032, "triangle", 0.24 + boost * 0.4, outBus, clampVal(115 * pitchMul, 85, 240), t);
      // Capa 2: golpe al pecho compacto (sub controlado)
      tone(bodyStart, 0.072, "sine", (m.isSuper || m.isHidden ? 0.45 : 0.39) + boost * 0.45, outBus, 52, t);
      // Capa 3: firma de Súper / Oculto MAX (sin disparar coro de 1.55 s en cada golpe)
      if (m.isHidden) {
        tone(clampVal(880 * pitchMul, 880, 2349), 0.13, "sine", 0.088, angelicBus, 0, t);
        noiseFlt(0.052, "highpass", 4200, 1.0, 0.17, outBus, t);
      } else if (m.isSuper) {
        tone(clampVal(225 * pitchMul, 180, 460), 0.065, "sawtooth", 0.11, outBus, 92, t);
        noiseFlt(0.052, "bandpass", clampVal(3300 * pitchMul, 2600, 5800), 1.3, 0.22, outBus, t);
      }
      // Capa 4: color acústico del ataque / personaje
      if (flavor === "blade") {
        tone(clampVal(1520 * pitchMul, 1200, 3400), 0.068, "triangle", 0.095, outBus, clampVal(1180 * pitchMul, 900, 2600), t);
        noiseFlt(0.042, "highpass", 4800, 1.1, 0.17, outBus, t);
      } else if (flavor === "energy") {
        tone(clampVal(560 * pitchMul, 420, 1200), 0.078, "sawtooth", 0.095, outBus, 195, t);
        tone(clampVal(1120 * pitchMul, 900, 2400), 0.075, "sine", 0.072, angelicBus, clampVal(840 * pitchMul, 650, 1800), t);
      } else if (flavor === "heavy") {
        tone(128, 0.084, "sine", 0.32, outBus, 44, t);
        noiseFlt(0.058, "bandpass", 920, 1.1, 0.28, outBus, t);
      }
      if (m.isVestia) {
        tone(102, 0.075, "sawtooth", 0.12, outBus, 52, t);
        noiseFlt(0.032, "highpass", 5200, 1.2, 0.14, outBus, t + 0.016);
      }
      if (m.isCounter) {
        noiseFlt(0.06, "highpass", 3800, 1.0, 0.22, outBus, t);
        tone(1046.5, 0.10, "triangle", 0.13, angelicBus, 1567.98, t);
      }
      return;
    }

    // 5) REMATE FINAL / SÚPER FINAL / OCULTO FINAL / HEAVY / LAUNCHER / REKKA ETAPA 3
    var isBigFinisher = !!(m.isFinal || m.isSuper || m.isHidden || m.isLauncher || m.heavy || kind === "heavy" || m.seqStage >= 3);
    if (isBigFinisher) {
      var supScale = m.isHidden ? 1.24 : (m.isSuper ? 1.15 : (m.isFlurry || m.seqStage >= 3 ? 1.08 : 1.0));
      var subDur = m.isHidden ? 0.27 : (m.isSuper ? 0.24 : 0.19);
      // Capa 1: caída sub-grave cinematográfica (golpe que retumba)
      tone(m.isHidden ? 168 : (m.isSuper ? 156 : 144), subDur, "sine", Math.min(0.64, 0.48 * supScale), outBus, 34, t);
      // Capa 2: cuerpo crudo de impacto + chasquido cortante
      noiseFlt(m.isSuper || m.isHidden ? 0.19 : 0.14, "lowpass", 1250, 0.9, Math.min(0.60, 0.50 * supScale), outBus, t);
      noiseFlt(0.085, "bandpass", clampVal(2650 * Math.min(1.35, pitchMul), 2200, 4800), 1.35, Math.min(0.42, 0.34 * supScale), outBus, t);
      tone(clampVal(385 * Math.min(1.25, pitchMul), 300, 560), 0.048, "triangle", 0.28, outBus, 96, t);

      // Capa 3: sello épico de remate
      if (m.isHidden) {
        var hChord = [523.25, 783.99, 1046.50, 1567.98];
        for (var hi = 0; hi < hChord.length; hi++) {
          tone(hChord[hi], 0.40, hi < 2 ? "triangle" : "sine", 0.085, angelicBus, 0, t + hi * 0.012);
        }
        noiseFlt(0.28, "highpass", 3600, 0.8, 0.18, angelicBus, t);
      } else if (m.isSuper) {
        tone(146.83, 0.24, "sawtooth", 0.12, outBus, 110, t);
        tone(220.00, 0.24, "triangle", 0.11, outBus, 164.81, t);
        tone(293.66, 0.28, "sine", 0.10, angelicBus, 0, t);
        noiseFlt(0.20, "highpass", 3400, 0.9, 0.16, angelicBus, t);
      } else if (m.isFlurry || m.seqStage >= 3 || m.isLauncher) {
        tone(m.seqStage >= 3 ? 783.99 : 260, 0.16, "triangle", 0.15, angelicBus, m.seqStage >= 3 ? 1174.66 : 92, t);
      }

      // Capa 4: color del ataque / personaje en el remate
      if (flavor === "blade") {
        tone(1760 * micro, 0.16, "triangle", 0.12, angelicBus, 1174, t);
        noiseFlt(0.11, "highpass", 4400, 0.9, 0.24, outBus, t);
      } else if (flavor === "energy") {
        tone(620 * micro, 0.22, "sawtooth", 0.14, angelicBus, 140, t);
        tone(1318.5 * micro, 0.26, "sine", 0.10, angelicBus, 659.25, t);
      } else if (flavor === "heavy") {
        tone(96, 0.26, "sine", 0.36, outBus, 28, t);
        noiseFlt(0.18, "lowpass", 620, 0.8, 0.38, outBus, t);
      }
      if (m.isVestia) {
        tone(86, 0.20, "sawtooth", 0.15, outBus, 40, t);
        noiseFlt(0.08, "highpass", 4800, 1.0, 0.22, outBus, t + 0.022);
      }
      if (m.isCounter) {
        noiseFlt(0.075, "highpass", 3800, 1.0, 0.26, outBus, t);
        tone(1046.5, 0.13, "triangle", 0.15, angelicBus, 1567.98, t);
      }
      return;
    }

    // 6) GOLPES NORMALES, CABEZA Y CADENAS DE COMBO PROGRESIVO (hits 1-3 peso firme; 4+ más ágil y eléctrico)
    var fastCombo = (m.combo || 1) >= 4;
    var isHead = (kind === "head");
    var durN = fastCombo ? (isHead ? 0.082 : 0.052) : (isHead ? 0.11 : 0.064);
    var freqN = clampVal((isHead ? 2050 : 2350) * pitchMul, 1650, 5200);
    var gainN = (isHead ? 0.48 : 0.36) + (fastCombo ? 0.06 : Math.min(0.05, step * 0.015));
    noiseFlt(durN, "bandpass", freqN, fastCombo ? 1.45 : 1.2, gainN, outBus, t);
    tone(clampVal((isHead ? 225 : 180) * pitchMul, 145, 340), durN, "triangle", isHead ? 0.34 : 0.27, outBus, clampVal((isHead ? 78 : 72) * micro, 56, 110), t);
    tone(fastCombo ? 158 : 138, fastCombo ? 0.065 : 0.082, "sine", fastCombo ? 0.34 : 0.26, outBus, 54, t);
    if (fastCombo) {
      tone(clampVal(420 * pitchMul, 340, 960), 0.042, "sine", 0.12, outBus, clampVal(190 * pitchMul, 140, 420), t);
    }
    if (m.seqStage === 2) {
      noiseFlt(0.045, "bandpass", 3100, 1.5, 0.22, outBus, t + 0.02);
      tone(880, 0.12, "sine", 0.075, angelicBus, 1174.66, t);
    }
    if (flavor === "blade") {
      tone(clampVal(1480 * pitchMul, 1150, 3100), 0.06, "triangle", 0.085, outBus, clampVal(1080 * pitchMul, 850, 2200), t);
      noiseFlt(0.036, "highpass", 4600, 1.1, 0.14, outBus, t);
    } else if (flavor === "energy") {
      tone(clampVal(520 * pitchMul, 400, 1080), 0.08, "sawtooth", 0.085, outBus, 185, t);
    } else if (flavor === "heavy") {
      tone(122, 0.09, "sine", 0.28, outBus, 46, t);
    }
    if (m.isVestia) {
      tone(98, 0.07, "sawtooth", 0.10, outBus, 50, t);
    }
    if (m.isCounter) {
      noiseFlt(0.07, "highpass", 3600, 1.0, 0.24, outBus, t);
      tone(987.77, 0.12, "triangle", 0.15, angelicBus, 1479.98, t);
    }
  }

  function haptic(type) {
    var B = global.AndroidBridge; if (!B || typeof B.playHaptic !== "function") return;
    if (global.PGStore && global.PGStore.get("vibrate") === false) return;
    try { B.playHaptic(type); }
    catch (e) { if (!haptic.warned) { haptic.warned = true; state.lastError = "haptic: " + String(e); } }
  }

  function hapticForImpact(kind, meta) {
    var m = meta || {};
    if (m.isClash) return "block";
    if (m.isBlock || kind === "block") return (m.isFinal && (m.isSuper || m.isHidden || m.heavy)) ? "light" : "block";
    if (kind === "crush") return "crush";
    if (m.isFlurry && !m.isFinal) return "light";
    if (m.isHidden || (m.isSuper && m.isFinal)) return "super";
    if (m.isFinal || m.isLauncher || m.heavy || kind === "heavy" || m.seqStage >= 3) return "heavy";
    if (m.isCounter) return "counter";
    return kind === "head" ? "head" : "light";
  }

  function impact(kind, meta) {
    var m = meta || { kind: kind };
    impactStats.total++;
    if (m.isClash) impactStats.clashes++;
    else if (m.isBlock || kind === "block") impactStats.blocks++;
    else {
      if (m.isFlurry) impactStats.flurryHits++;
      if (m.isFinal) impactStats.finishers++;
      if (m.seqStage >= 2) impactStats.rekkaHits++;
      if (m.isHidden) impactStats.hiddenImpacts++;
      else if (m.isSuper) impactStats.superImpacts++;
    }
    impactStats.lastMeta = m;

    haptic(hapticForImpact(kind, m));
    if (!ensure() || state.muted) return;
    if (ctx.state === "suspended") ctx.resume();

    // sonido propio del atacante (data/sonidos_ataque.json); si aún no carga, suena el golpe genérico de siempre
    var ak = atkSampleFor(kind, m);
    if (ak && playAtk(ak, m, kind)) return;

    var buf = pickBuffer(kind);
    if (buf) {
      var step = m.isFlurry ? clampVal(m.pulseIdx || 0, 0, 8) : clampVal((m.combo || 1) - 1, 0, 8);
      var rate = Math.pow(2, (step * 0.55) / 12) * (m.isFinal ? 0.94 : 1.0);
      var gv = m.isFinal ? 1.15 : (m.isFlurry ? 0.92 : 1.0);
      playBufferDynamic(buf, rate, gv, m.pan || 0);
      // el sintetizador queda debajo como color (0 = solo la muestra); por omisión 0.35
      var under = Number(audioConfig && audioConfig.synthUnderSample);
      if (!Number.isFinite(under)) under = 0.35;
      if (under > 0) synthImpact(kind, m, Math.min(1, under));
      return;
    }
    if (buf === undefined) {
      loadAudioFile(kind, ["assets/audio/" + kind + ".wav", "assets/audio/" + kind + ".ogg", "assets/audio/" + kind + ".mp3"]);
    }
    synthImpact(kind, m);
  }

  function sfx(type) {
    haptic(type);
    if (!ensure() || state.muted) return;
    if (ctx.state === "suspended") ctx.resume();
    var buf = pickBuffer(type);
    if (buf) { playBuffer(buf, sfxBus, false); return; }
    if (buf === undefined) {
      loadAudioFile(type, ["assets/audio/" + type + ".wav", "assets/audio/" + type + ".ogg", "assets/audio/" + type + ".mp3"]);
    }
    if (Object.prototype.hasOwnProperty.call(SYNTH_FALLBACK, type)) { if (SYNTH_FALLBACK[type]) synthSfx(SYNTH_FALLBACK[type]); }
    else synthSfx(type);
  }
  // Igual que sfx() pero sin vibración: para los sonidos de movimiento, que se repiten mucho.
  function sfxQuiet(type) {
    if (!ensure() || state.muted) return false;
    var buf = pickBuffer(type);
    if (buf) { playBuffer(buf, sfxBus, false); extraStats.played++; extraStats.byKey[type] = (extraStats.byKey[type] || 0) + 1; return true; }
    if (buf === undefined) loadAudioFile(type, ["assets/audio/" + type + ".wav"]);
    extraStats.missed++;
    return false;
  }

  function consumeFx(pool, predicate) {
    for (var i = 0; i < pool.length; i++) {
      if (pool[i] && predicate(pool[i])) {
        var found = pool[i];
        pool[i] = null;
        return found;
      }
    }
    return null;
  }

  function dispatchEvents(list, match, defs) {
    if (!list || !list.length) return;
    if (!match || !match.fx) {
      for (var j = 0; j < list.length; j++) sfx(list[j].t);
      return;
    }

    // Recolectar FX nuevos de este frame sin mutar `match` ni `match.fx`
    var newHits = [];
    var newSeqFlashes = [];
    for (var fi = 0; fi < match.fx.length; fi++) {
      var fx = match.fx[fi];
      if (!fx) continue;
      if (seenFx) {
        if (seenFx.has(fx)) continue;
        seenFx.add(fx);
      }
      if (fx.t === "hit" && fx.kind !== "fizzle") newHits.push(fx);
      else if (fx.t === "proc" && fx.kind === "seq_flash") newSeqFlashes.push(fx);
    }

    var hasCounter = false;
    for (var ci = 0; ci < list.length; ci++) {
      if (list[ci] && list[ci].t === "counter") { hasCounter = true; break; }
    }

    for (var i = 0; i < list.length; i++) {
      var ev = list[i];
      if (!ev || !ev.t) continue;
      var t = ev.t;

      if (t === "rekka") {
        var sf = newSeqFlashes.length ? newSeqFlashes.shift() : null;
        playRekkaCue(sf && sf.stage ? sf.stage : 2);
        continue;
      }

      if (t === "block") {
        var bFx = consumeFx(newHits, function (x) { return x.kind === "block" || x.kind === "clash"; });
        impact("block", buildHitMeta("block", bFx, match, defs, false, true));
        continue;
      }

      if (t === "crush") {
        var cFx = consumeFx(newHits, function (x) { return x.kind === "heavy"; });
        impact("crush", buildHitMeta("crush", cFx, match, defs, false, true));
        continue;
      }

      if (t === "super") {
        // Distinción clave: si en este frame hay una chispa `hit` de tipo `super`, es un IMPACTO dentro
        // de la secuencia activa del súper/oculto (sonido percusivo dinámico); si no, es ACTIVACIÓN (fanfarria + coro).
        var sFx = consumeFx(newHits, function (x) { return x.kind === "super"; });
        if (sFx) {
          impact("super", buildHitMeta("super", sFx, match, defs, hasCounter, true));
        } else {
          impactStats.superActivations++;
          // activación de un súper (no la del Modo MAX): el atacante con sonido propio usa el suyo
          var ss = freshStateSide(match, "SUPER");
          if (ss >= 0 && playAtkEvent("super", ss, match, defs)) haptic("super");
          else sfx("super");
        }
        continue;
      }

      if (t === "light" || t === "heavy" || t === "head") {
        var hFx = consumeFx(newHits, function (x) { return x.kind !== "block" && x.kind !== "clash"; });
        var hMeta = buildHitMeta(t, hFx, match, defs, hasCounter, true);
        // agarre que EMPIEZA: el simulador avisa con un "heavy" sin chispa y el atacante recién entró en THROW
        if (!hFx && t === "heavy") {
          var gs = freshStateSide(match, "THROW");
          if (gs >= 0) { hMeta.grabStart = true; hMeta.side = gs; hMeta.charId = (defs && defs[gs] && defs[gs].id) || ""; }
        }
        impact(t, hMeta);
        continue;
      }

      // lanzamiento de proyectil y arranque de especial: el atacante con sonido propio usa el suyo
      if (t === "energy") {
        var ps = newestProjectileOwner(match);
        if (ps >= 0 && playAtkEvent("proyectil", ps, match, defs)) { haptic(t); continue; }
      }
      if (t === "special_angelic") {
        var sps = freshStateSide(match, "SPECIAL");
        if (sps >= 0 && playAtkEvent("especial", sps, match, defs)) { haptic(t); continue; }
      }

      // ANUNCIADOR (si data/voices.json y sus archivos están): "Fight!" reemplaza la campanita de inicio;
      // "K.O."/"Double K.O." va sobre el golpe de K.O.; "Time over" reemplaza los metales del tiempo agotado.
      // con el "Fight!" suena además la doble campanada de inicio (roundstart.wav), si data/sonidos_extra.json lo permite
      if (t === "round" && annBuffer("fight")) {
        haptic("round"); playAnnouncer("fight", 0);
        if (extraOn("inicioRonda")) sfxQuiet("roundstart");
        continue;
      }
      if (t === "ko") {
        if (match.roundWinner >= 0 && playAtkEvent("ko", match.roundWinner, match, defs)) haptic("ko");
        else sfx("ko");
        playAnnouncer(match.roundEnd === "double" ? "dblko" : "ko", 0.12);
        continue;
      }
      if (t === "time" && annBuffer("timeover")) { haptic("time"); playAnnouncer("timeover", 0); continue; }

      sfx(t);
    }
  }

  // =========================================================================
  // SONIDOS DE ATAQUE POR PERSONAJE — 100 % presentación
  // data/sonidos_ataque.json dice QUÉ personajes tienen sonidos propios y cuál usa cada golpe/evento; los archivos están
  // en assets/audio/<dir>/<nombre>.wav (los genera tools/build_audio.py, sección sfx_v2 de la receta). Si el archivo
  // aún no está cargado suena lo de siempre (muestra genérica o sintetizador): nunca se queda mudo.
  // =========================================================================
  var atkCfg = null, atkCfgPromise = null, atkRules = [], atkAireRe = null;
  var atkStats = { played: 0, byKey: {}, byEvent: {}, log: [] };
  function loadAtkConfig() {
    if (!atkCfgPromise) atkCfgPromise = fetch("data/sonidos_ataque.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("No se pudo leer data/sonidos_ataque.json"); return r.json(); })
      .then(function (j) {
        atkCfg = j || null;
        atkRules = (j && j.porNombre || []).map(function (x) { return { re: new RegExp(x.re, "i"), usa: x.usa }; });
        atkAireRe = (j && j.aire && j.aire.re) ? new RegExp(j.aire.re, "i") : null;
        return atkCfg;
      })
      .catch(function (e) { state.lastError = "sonidos_ataque: " + String(e); atkCfg = null; return null; });
    return atkCfgPromise;
  }
  function atkOn(id) { return !!(atkCfg && atkCfg.enabled !== false && id && atkCfg.personajes && atkCfg.personajes.indexOf(id) >= 0); }
  function atkKey(name) { return "atk:" + name; }
  function atkUrl(name) { return "assets/audio/" + ((atkCfg && atkCfg.dir) || "golpes_v2") + "/" + name + ".wav"; }
  function atkNames() {
    var c = atkCfg || {}, seen = {}, out = [];
    function add(n) { if (typeof n === "string" && n && !seen[n]) { seen[n] = 1; out.push(n); } }
    (c.golpe || []).forEach(function (g) { add(g.usa); });
    (c.porNombre || []).forEach(function (g) { add(g.usa); });
    Object.keys(c.eventos || {}).forEach(function (k) { add(c.eventos[k]); });
    if (c.aire) { add(c.aire.puno); add(c.aire.patada); }
    return out;
  }
  function preloadAtk(id) { if (!atkOn(id) || !ctx) return; atkNames().forEach(function (n) { loadAudioFile(atkKey(n), [atkUrl(n)]); }); }
  function panOf(f) {
    var arenaW = (global.PGSim && global.PGSim.ARENA && global.PGSim.ARENA.W) ? global.PGSim.ARENA.W : 960;
    return (f && typeof f.x === "number") ? clampVal(((f.x - arenaW * 0.5) / (arenaW * 0.5)) * 0.42, -0.42, 0.42) : 0;
  }
  // lado cuyo luchador ACABA de entrar en un estado (stateFrame 0-2); -1 si ninguno o si los dos (no se adivina)
  function freshStateSide(match, st) {
    var hit = -1;
    for (var s = 0; s < 2; s++) {
      var f = match && match.fighters && match.fighters[s];
      if (f && f.state === st && typeof f.stateFrame === "number" && f.stateFrame <= 2) { if (hit >= 0) return -1; hit = s; }
    }
    return hit;
  }
  function newestProjectileOwner(match) {
    var P = match && match.projectiles; if (!P || !P.length) return -1;
    var p = P[P.length - 1]; return (p && (p.owner === 0 || p.owner === 1)) ? p.owner : -1;
  }
  // nombre de la muestra para un golpe (o null = sonido genérico). Orden: guardia, lanzamiento de agarre, arranque de
  // agarre, remate de súper, regla por nombre del movimiento, escalón por daño (un escalón más en remates y súpers).
  function atkSampleFor(kind, m) {
    if (!atkCfg || !m || !atkOn(m.charId)) return null;
    var ev = atkCfg.eventos || {};
    if (m.isClash || kind === "crush") return null;
    if (m.isBlock || kind === "block") return ((m.dmg || 0) >= 20 || m.isSpecialMove || m.isSuper) ? (ev.bloqueoFuerte || ev.bloqueo || null) : (ev.bloqueo || null);
    if (m.grabStart) return ev.agarre || null;
    if (m.fxKind === "grab") return ev.lanzamiento || null;
    if ((m.isSuper || m.isHidden) && m.isFinal && ev.superFinal) return ev.superFinal;
    var txt = (m.moveName || "") + " " + (m.moveLabel || "");
    for (var i = 0; i < atkRules.length; i++) if (atkRules[i].re.test(txt)) return atkRules[i].usa;
    var tiers = atkCfg.golpe || [], d = m.dmg || 0, idx = -1;
    for (var j = 0; j < tiers.length; j++) if (d >= (tiers[j].min || 0)) { idx = j; break; }
    if (idx < 0) return null;
    if ((m.isFinal || m.isSuper || m.isHidden) && idx > 0) idx--;
    return tiers[idx].usa || null;
  }
  function playAtkBuffer(name, rate, gainMul, pan, label, id) {
    var buf = bufferCache[atkKey(name)];
    if (!buf) { if (buf === undefined && ctx) loadAudioFile(atkKey(name), [atkUrl(name)]); return false; }
    playBufferDynamic(buf, rate, (Number(atkCfg.gain) || 1) * gainMul, pan);
    atkStats.played++; atkStats.byKey[name] = (atkStats.byKey[name] || 0) + 1; atkStats.byEvent[label] = (atkStats.byEvent[label] || 0) + 1;
    atkStats.log.push({ k: name, ev: label, id: id || "", t: now() }); if (atkStats.log.length > 4000) atkStats.log.shift();
    return true;
  }
  // golpe con la muestra del atacante: misma subida de tono por combo y realce del remate que el golpe genérico
  function playAtk(name, m, kind) {
    var step = m.isFlurry ? clampVal(m.pulseIdx || 0, 0, 8) : clampVal((m.combo || 1) - 1, 0, 8);
    var rate = Math.pow(2, (step * 0.55) / 12) * (m.isFinal ? 0.94 : 1.0);
    var gv = m.isFinal ? 1.15 : (m.isFlurry ? 0.92 : 1.0);
    if (!playAtkBuffer(name, rate, gv, m.pan || 0, m.isBlock || kind === "block" ? "guardia" : (m.grabStart ? "agarre" : "golpe"), m.charId)) return false;
    var under = Number(atkCfg.capaSintetizador);
    if (Number.isFinite(under) && under > 0) synthImpact(kind, m, Math.min(1, under));
    return true;
  }
  // evento sin chispa (proyectil, especial, súper, K.O.): true si sonó (o si está silenciado) la muestra del personaje
  function playAtkEvent(evName, side, match, defs) {
    var id = defs && defs[side] && defs[side].id;
    if (!atkOn(id)) return false;
    var name = atkCfg.eventos && atkCfg.eventos[evName]; if (!name) return false;
    if (!ensure() || state.muted) return true;
    if (ctx.state === "suspended") ctx.resume();
    return playAtkBuffer(name, 1, 1, panOf(match && match.fighters && match.fighters[side]), evName, id);
  }
  // silbido del golpe normal al aire (suena al salir el golpe, conecte o no, como en KOF)
  function playAtkAire(side, f, moveKey, mv, id) {
    var a = atkCfg && atkCfg.aire; if (!a || !atkOn(id) || !ensure() || state.muted) return false;
    var kick = atkAireRe ? atkAireRe.test(String(moveKey || "") + " " + ((mv && mv.name) || "")) : false;
    var name = kick ? a.patada : a.puno; if (!name) return false;
    return playAtkBuffer(name, 1, Number(a.gain) || 1, panOf(f), "aire", id);
  }

  // =========================================================================
  // BANDA SONORA CINEMATOGRÁFICA DE 64 PASOS (Menú Noir · Combate Rock · Jefe)
  // =========================================================================

  // 1) MENÚ: "Noche en Puente Grande" — Thriller oscuro Jalisco Noir (Re menor · 88 BPM)
  var MENU_CHORDS = [
    { bass: 73.42, pad: [146.83, 220.00, 261.63, 329.63], arp: [293.66, 349.23, 440.00, 523.25, 440.00, 349.23, 329.63, 293.66] }, // Dm9
    { bass: 58.27, pad: [116.54, 174.61, 220.00, 293.66], arp: [233.08, 293.66, 349.23, 440.00, 349.23, 293.66, 261.63, 233.08] }, // BbMaj7
    { bass: 49.00, pad: [146.83, 196.00, 233.08, 349.23], arp: [196.00, 233.08, 293.66, 392.00, 349.23, 293.66, 233.08, 220.00] }, // Gm9
    { bass: 55.00, pad: [138.59, 164.81, 220.00, 293.66], arp: [220.00, 277.18, 329.63, 440.00, 392.00, 329.63, 277.18, 220.00] }  // A7
  ];

  // 2) COMBATE: "Asfalto y Plomo" — Rock Urbano / KOF Moderno (Mi menor · 126 BPM)
  var FIGHT_BARS = [
    { bass: 82.41, gtr: 164.81, pad: [164.81, 246.94, 329.63], lead: [329.63, 0, 392.00, 440.00, 0, 493.88, 440.00, 392.00] }, // Em
    { bass: 65.41, gtr: 130.81, pad: [130.81, 196.00, 261.63], lead: [392.00, 0, 329.63, 293.66, 0, 329.63, 392.00, 440.00] }, // C
    { bass: 73.42, gtr: 146.83, pad: [146.83, 220.00, 293.66], lead: [440.00, 0, 493.88, 587.33, 0, 493.88, 440.00, 392.00] }, // D
    { bass: 61.74, gtr: 123.47, pad: [123.47, 185.00, 246.94], lead: [493.88, 440.00, 392.00, 369.99, 0, 329.63, 293.66, 246.94] } // Bm
  ];

  // 3) JEFE FINAL: "Sentencia de Garravas" — Metal Orquestal Épico (Do Frigio · 138 BPM)
  var BOSS_BARS = [
    { bass: 65.41, gtr: 130.81, brass: [130.81, 196.00, 261.63, 311.13], riff: [130.81, 130.81, 155.56, 130.81, 138.59, 130.81, 196.00, 155.56] }, // Cm
    { bass: 69.30, gtr: 138.59, brass: [138.59, 207.65, 277.18, 329.63], riff: [138.59, 138.59, 164.81, 138.59, 174.61, 155.56, 138.59, 130.81] }, // Db
    { bass: 87.31, gtr: 174.61, brass: [174.61, 207.65, 261.63, 349.23], riff: [174.61, 174.61, 207.65, 174.61, 196.00, 174.61, 155.56, 138.59] }, // Fm
    { bass: 98.00, gtr: 98.00,  brass: [98.00, 146.83, 196.00, 246.94],  riff: [98.00,  98.00,  116.54, 123.47, 146.83, 123.47, 116.54, 98.00] }   // G7
  ];

  function playStep(track, step, t) {
    var bar = Math.floor(step / 16) % 4;
    var s = step % 16;
    var phrase = Math.floor(step / 64) % 2;

    if (track === "menu") {
      var mc = MENU_CHORDS[bar];
      // Cuerdas orquestales oscuras al inicio de cada compás
      if (s === 0) playStrings(mc.pad, 2.75, 0.95, t);
      if (s === 0 && bar === 3) playBrass([110, 164.81, 220], 1.8, 0.55, t);
      // Bajo cinematográfico profundo
      if (s === 0) playSubBass(mc.bass, 1.35, 0.85, t);
      if (s === 10) playSubBass(mc.bass * 1.5, 0.55, 0.52, t);
      // Requinto / Guitarra acústica tapatía (patrón expresivo de 8 corcheas)
      if (s % 2 === 0) {
        var note = mc.arp[(s / 2) % 8];
        var vel = (s === 0 || s === 6) ? 0.95 : 0.68;
        playNylonGuitar(note, 0.65, vel, t);
        if (phrase === 1 && (s === 0 || s === 8)) playNylonGuitar(note * 2, 0.52, 0.34, t + 0.02);
      }
      // Percusión sutil de thriller cinematográfico
      if (s === 0 || s === 10) playKick(t, 0.52);
      if (s === 8) noiseFlt(0.07, "bandpass", 1400, 2.2, 0.09, musicBus, t); // rimshot suave
      if (s % 4 === 2) playHat(t, false, 0.35);

    } else if (track === "fight") {
      var fb = FIGHT_BARS[bar];
      // Batería urbana/rock contundente
      if (s === 0 || s === 6 || s === 10 || (bar === 3 && s === 14)) playKick(t, s === 0 ? 1.05 : 0.86);
      if (s === 4 || s === 12) playSnare(t, 0.92);
      if (bar === 3 && (s === 13 || s === 15)) playSnare(t, 0.45);
      if (s === 0 && bar === 0) playCrash(t, 0.72);
      if (s % 2 === 0) playHat(t, s === 14, s % 4 === 0 ? 0.78 : 0.52);
      // Bajo eléctrico con groove
      if (s === 0 || s === 3 || s === 6 || s === 8 || s === 10 || s === 14) {
        var bf = (s === 14) ? fb.bass * 1.122 : fb.bass;
        playSubBass(bf, 0.24, s === 0 ? 0.95 : 0.72, t);
      }
      // Guitarra eléctrica distorsionada (power chords + palm mutes)
      if (s === 0 || s === 6 || s === 10) playDistGuitar(fb.gtr, 0.36, 0.88, t, false);
      else if (s === 2 || s === 3 || s === 8 || s === 14) playDistGuitar(fb.gtr, 0.14, 0.58, t, true);
      // Cuerdas de tensión cada compás y melodía de guitarra en la segunda frase
      if (s === 0) playStrings(fb.pad, 1.9, 0.65, t);
      if (phrase === 1 && s % 2 === 0) {
        var ln = fb.lead[(s / 2) % 8];
        if (ln) playNylonGuitar(ln, 0.38, 0.82, t);
      }

    } else {
      // BOSS: Metal sinfónico épico para Garravas y La Sofi
      var bb = BOSS_BARS[bar];
      // Doble bombo + tarola explosiva
      if (s === 0 || s === 2 || s === 6 || s === 8 || s === 10 || s === 14) playKick(t, s === 0 ? 1.15 : 0.88);
      if (s === 4 || s === 12) playSnare(t, 1.02);
      if (s === 0 && (bar === 0 || bar === 2)) playCrash(t, 0.88);
      if (s % 2 === 0) playHat(t, s === 14, 0.68);
      // Riff pesado de guitarra distorsionada + bajo sincronizado
      if (s % 2 === 0) {
        var rf = bb.riff[(s / 2) % 8];
        playDistGuitar(rf, 0.24, 0.96, t, s % 4 !== 0);
        playSubBass(rf * 0.5, 0.22, 0.95, t);
      }
      // Metales dramáticos y cuerdas oscuras
      if (s === 0) {
        playBrass(bb.brass, 1.45, 0.92, t);
        playStrings(bb.brass, 1.75, 0.72, t);
      }
      if (s === 8 && bar === 3) playBrass([98, 146.83, 246.94, 293.66], 0.9, 0.95, t);
    }
  }

  function pump() {
    state.raf = requestAnimationFrame(pump);
    if (!state.track || musicSource) return;
    var t = now();
    if (state.muted || ctx.state !== "running") { state.nextT = t; return; }
    if (state.nextT < t - 0.08) state.nextT = t;
    while (state.nextT < t + LOOKAHEAD) {
      playStep(state.track, state.step, state.nextT);
      state.step++;
      state.nextT += state.stepDur;
    }
  }

  // MÚSICA DESDE ARCHIVO (assets/audio/music_<pista>.*). data/music.json da los puntos de bucle (loopStart/loopEnd en
  // segundos; null = el archivo completo). Se carga SOLO la pista que se pide y se suelta la anterior: decodificada, una
  // pista ocupa 20-28 MiB (estéreo float a 44.1-48 kHz) y las tres juntas, 70-76 MiB. Sin archivo, el sintetizador de siempre.
  var musicCfgPromise = null, musicCfg = null, musicGain = null, musicWait = null;
  var musicStats = { track: null, source: null, loopStart: null, loopEnd: null, duration: 0, starts: 0, evicted: 0 };
  function loadMusicConfig() {
    if (!musicCfgPromise) musicCfgPromise = fetch("data/music.json", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { musicCfg = (j && j.tracks) || {}; return musicCfg; })
      .catch(function () { musicCfg = {}; return musicCfg; });
    return musicCfgPromise;
  }
  function musicUrls(track) {
    return ["assets/audio/music_" + track + ".wav", "assets/audio/music_" + track + ".ogg", "assets/audio/music_" + track + ".mp3"];
  }
  // suelta de la memoria las pistas que no suenan (se vuelven a cargar si se piden)
  function evictMusic(keep) {
    MUSIC_KEYS.forEach(function (k) {
      var key = "music_" + k;
      if (k !== keep && bufferCache[key]) { bufferCache[key] = undefined; delete loadPromises[key]; musicStats.evicted++; }
    });
  }
  function playMusicBuffer(track, buf) {
    var cfg = (musicCfg && musicCfg[track]) || {};
    var src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    var ls = cfg.loopStart, le = cfg.loopEnd;
    if (typeof ls === "number" && typeof le === "number" && le > ls + 1 && ls >= 0 && le <= buf.duration + 0.01) {
      src.loopStart = ls; src.loopEnd = Math.min(le, buf.duration);
    } else { ls = null; le = null; }
    var g = ctx.createGain(); g.gain.value = 1;
    src.connect(g); g.connect(musicBus); src.start(now());
    musicSource = src; musicGain = g;
    musicStats.track = track; musicStats.source = "archivo"; musicStats.loopStart = ls; musicStats.loopEnd = le;
    musicStats.duration = buf.duration; musicStats.starts++;
  }
  function startSynth(track) {
    state.step = 0;
    // Semicorchea real por BPM: menu = 88 BPM (170ms), fight = 126 BPM (119ms), boss = 138 BPM (108.7ms)
    state.stepDur = track === "fight" ? 0.1190 : track === "boss" ? 0.1087 : 0.1704;
    state.nextT = now() + 0.03;
    state.raf = requestAnimationFrame(pump);
    musicStats.track = track; musicStats.source = "sintetizador"; musicStats.loopStart = null; musicStats.loopEnd = null;
    musicStats.duration = 0; musicStats.starts++;
  }

  function startMusic(track) {
    if (!ensure()) return;
    // la misma pista ya suena (o se está cargando): no se reinicia desde el principio al cambiar de pantalla
    if (state.track === track && (musicSource || state.raf || musicWait === track)) return;
    stopMusic();
    state.track = track;

    var mKey = "music_" + track;
    var mBuf = bufferCache[mKey];
    if (mBuf) { evictMusic(track); playMusicBuffer(track, mBuf); return; }
    if (mBuf === false) { startSynth(track); return; }
    // primera vez: se espera al archivo (sin poner el sintetizador encima); si no hay archivo, entra el sintetizador
    musicWait = track; musicStats.track = track; musicStats.source = "cargando";
    Promise.all([loadMusicConfig(), loadAudioFile(mKey, musicUrls(track))]).then(function (r) {
      var loaded = r[1];
      if (musicWait === track) musicWait = null;
      if (state.track !== track) { evictMusic(state.track); return; }      // ya se pidió otra pista
      if (musicSource || state.raf) return;
      if (loaded) { evictMusic(track); playMusicBuffer(track, loaded); }
      else startSynth(track);
    });
  }

  function stopMusic() {
    if (musicSource) {
      // fundido corto (150 ms) en vez de un corte seco al cambiar de pista
      var src = musicSource, g = musicGain, t = now();
      try {
        if (g && ctx.state === "running") { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.15); src.stop(t + 0.16); }
        else src.stop();
      } catch (e) { state.lastError = "stopMusic: " + String(e); }
      musicSource = null; musicGain = null;
    }
    musicWait = null;
    if (state.raf) { cancelAnimationFrame(state.raf); state.raf = 0; }
    state.track = null;
    musicStats.source = null; musicStats.track = null;
  }

  // =========================================================================
  // VOCES DE PERSONAJE Y ANUNCIADOR (estilo KOF) — 100 % presentación
  // PGAudio.watch(match, defs) se llama una vez por paso de simulación DESPUÉS de PGSim.step: solo LEE el estado
  // (fase, estado/golpe/vida de cada luchador) y nunca escribe en match, defs ni PGRng. Sin datos o sin archivos, calla.
  // Datos: data/voices.json · archivos: assets/audio/voces/** y assets/audio/anunciador/** (listados en audio-index.json)
  // =========================================================================
  var voiceCfg = null, voiceCfgPromise = null;
  // derrota/victoria/burla solo existen en los bancos de FRASES (Audio v2); seleccion/intro las dice voiceLine() fuera
  // del combate. Sin respaldo, salvo derrota -> ko: un banco viejo grita su K.O. de siempre al perder la pelea.
  var VOICE_CATS = ["atk", "fuerte", "esp", "super", "dolor", "dolor_f", "ko", "derrota", "victoria", "burla", "seleccion", "intro"];
  var FIGHT_CATS = ["atk", "fuerte", "esp", "super", "dolor", "dolor_f", "ko", "derrota", "victoria", "burla"];
  var VOICE_FALLBACK = { fuerte: ["atk"], esp: ["fuerte", "atk"], "super": ["esp", "fuerte"], dolor_f: ["dolor"], ko: ["dolor_f", "dolor"],
                         derrota: ["ko", "dolor_f", "dolor"], atk: [], dolor: [], victoria: [], burla: [], seleccion: [], intro: [] };
  // prioridad para las FRASES LARGAS (> LONG_CLIP s) de los bancos de frases: mientras una suena, solo la corta una voz de
  // mayor prioridad, o el dolor a un grito propio (al que le pegan se le corta el grito, como en KOF). Las cortas, y todos
  // los bancos de gritos de antes, se cortan como siempre (comprobado: mismas voces, paso a paso, que el motor anterior).
  var VOICE_PRIO = { atk: 1, fuerte: 2, dolor: 2, esp: 3, dolor_f: 3, burla: 4, "super": 5, ko: 6, derrota: 6, victoria: 6 };
  var PAIN_CATS = { dolor: 1, dolor_f: 1, ko: 1, derrota: 1 };
  var FINAL_CATS = { ko: 1, derrota: 1, victoria: 1 };   // nunca se cortan (como el K.O. de siempre)
  var LONG_CLIP = 0.9;
  var HURT_STATES = { HITSTUN: 1, LAUNCHED: 1, GUARD_CRUSH: 1, THROWN: 1 };
  var ATTACK_STATES = { ATTACK: 1, AIR_ATTACK: 1, SPECIAL: 1, SUPER: 1 };
  var voiceStats = { played: 0, byCat: {}, byPlayed: {}, announcer: 0, byAnn: {}, skippedNoBuffer: 0, heldByLong: 0, lines: 0, byLine: {} };
  function newSide() {
    return { id: null, state: null, move: null, sf: -1, hp: null, ko: false, pend: null, pendSteps: 0, pendDone: true,
             lastVoice: -999, lastHurt: -999, rot: {}, pat: { atk: 0, fuerte: 0, dolor: 0 }, src: null, gain: null,
             cur: null, curLong: false, endT: 0, lastCat: {} };
  }
  var VW = { match: null, step: 0, annRound: -1, endDone: false, winPend: null, sides: [newSide(), newSide()] };

  function loadVoiceConfig() {
    if (!voiceCfgPromise) voiceCfgPromise = fetch("data/voices.json", { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("No se pudo leer data/voices.json");
      return r.json();
    }).then(function (cfg) { voiceCfg = cfg; return cfg; })
      .catch(function (e) { state.lastError = "voices: " + String(e); voiceCfg = null; return null; });
    return voiceCfgPromise;
  }
  function voicesOn() { return !!(voiceCfg && voiceCfg.enabled !== false); }
  function voiceOf(id) {
    if (!voiceCfg) return null;
    var c = (voiceCfg.characters && id && voiceCfg.characters[id]) || voiceCfg["default"] || null;
    if (!c || !voiceCfg.banks || !voiceCfg.banks[c.bank]) return null;
    return c;
  }
  function voiceKey(path) { return "vox:" + path; }
  function preloadVoice(id) {
    var vc = voiceOf(id); if (!vc || !ctx) return;
    var bank = voiceCfg.banks[vc.bank];
    FIGHT_CATS.forEach(function (cat) {
      (bank[cat] || []).forEach(function (path) { loadAudioFile(voiceKey(path), ["assets/audio/" + path]); });
    });
  }
  function preloadAnnouncer(cfg) {
    var a = cfg && cfg.announcer; if (!a || a.enabled === false || !a.clips || !ctx) return;
    Object.keys(a.clips).forEach(function (k) {
      loadAudioFile("ann:" + k, ["assets/audio/" + (a.dir || "anunciador") + "/" + a.clips[k]]);
    });
  }
  function annBuffer(key) {
    var a = voiceCfg && voiceCfg.announcer;
    if (!a || a.enabled === false || !a.clips || !a.clips[key]) return null;
    return bufferCache["ann:" + key] || null;
  }
  // Anunciador: un solo canal; una frase nueva corta la anterior con un fundido corto.
  var annSrc = null, annGain = null;
  function playAnnouncer(key, delay) {
    if (!ensure() || state.muted) return false;
    var buf = annBuffer(key); if (!buf) return false;
    if (ctx.state === "suspended") ctx.resume();
    var t = now() + (delay || 0);
    if (annSrc && annGain) { try { annGain.gain.setTargetAtTime(0, t, 0.025); annSrc.stop(t + 0.15); } catch (e) {} }
    var src = ctx.createBufferSource(); src.buffer = buf;
    var g = ctx.createGain(); g.gain.value = Number(voiceCfg.announcer.gain) || 1.0;
    src.connect(g); g.connect(voiceBus || sfxBus); src.start(t);
    annSrc = src; annGain = g;
    voiceStats.announcer++; voiceStats.byAnn[key] = (voiceStats.byAnn[key] || 0) + 1;
    if (/^round|^fight$/.test(key)) stopLine(0.08);   // "Round N"/"Fight" apagan la frase de presentación si aún suena
    return true;
  }

  // FRASES FUERA DEL COMBATE (selección de personaje y presentación en la pantalla VS): un solo canal; una frase nueva
  // corta la anterior; el anunciador la apaga. ids: lista en orden de preferencia (dice la frase el primero que la tenga).
  var lineSrc = null, lineGain = null, lineReq = 0, lineRot = {};
  function stopLine(tc) {
    if (lineSrc && lineGain && ctx) { var t = now(); try { lineGain.gain.setTargetAtTime(0, t, tc || 0.06); lineSrc.stop(t + (tc || 0.06) * 6); } catch (e) {} }
    lineSrc = null; lineGain = null;
  }
  function voiceLine(ids, ev) {
    if (!ensure() || state.muted) return false;
    var req = ++lineReq, t0 = now(), list = [].concat(ids || []);
    loadVoiceConfig().then(function (cfg) {
      if (!cfg || req !== lineReq || !voicesOn()) return null;
      var vc = null, bank = null, id = null;
      for (var i = 0; i < list.length && !bank; i++) {
        var c = voiceOf(list[i]), b = c && voiceCfg.banks[c.bank];
        if (b && b[ev] && b[ev].length) { vc = c; bank = b; id = list[i]; }
      }
      if (!bank) return null;
      var k = id + "|" + ev, r = lineRot[k] = ((lineRot[k] == null ? -1 : lineRot[k]) + 1) % bank[ev].length, path = bank[ev][r];
      return loadAudioFile(voiceKey(path), ["assets/audio/" + path]).then(function (buf) {
        if (!buf || req !== lineReq || now() - t0 > 1.5) return;   // la reemplazó otra frase o ya llegó tarde
        if (ctx.state === "suspended") ctx.resume();
        stopLine(0.03);
        var src = ctx.createBufferSource(); src.buffer = buf;
        if (src.playbackRate) src.playbackRate.value = clampVal((Number(vc.rate) || 1) * (Number(bank.rate) || 1), 0.7, 1.45);
        var g = ctx.createGain();
        g.gain.value = clampVal((Number(voiceCfg.gain) || 0.9) * (Number(bank.gain) || 1) * (Number(vc.gain) || 1), 0, 1.5);
        src.connect(g); g.connect(voiceBus || sfxBus); src.start(now());
        lineSrc = src; lineGain = g;
        src.onended = function () { if (lineSrc === src) { lineSrc = null; lineGain = null; } };
        voiceStats.lines++; voiceStats.byLine[ev] = (voiceStats.byLine[ev] || 0) + 1;
        voiceStats.lastLine = { id: id, ev: ev, path: path };
      });
    });
    return true;
  }

  function pickVoicePath(sd, bank, cat, noFallback) {
    var order = noFallback ? [cat] : [cat].concat(VOICE_FALLBACK[cat] || []);
    for (var i = 0; i < order.length; i++) {
      var list = bank[order[i]];
      if (!list || !list.length) continue;
      // rotación sin repetir el mismo clip dos veces seguidas
      var r = sd.rot[order[i]] = ((sd.rot[order[i]] == null ? -1 : sd.rot[order[i]]) + 1) % list.length;
      return { path: list[r], cat: order[i] };
    }
    return null;
  }
  function bankOfSide(sd) { var vc = voiceOf(sd.id); return vc ? voiceCfg.banks[vc.bank] : null; }
  // "espaciado" del banco (pasos de simulación entre dos frases de la misma categoría); sin él, siempre se puede
  function spacedOk(sd, cat) {
    var bk = bankOfSide(sd), e = bk && bk.espaciado && Number(bk.espaciado[cat]);
    return !e || (VW.step - (sd.lastCat[cat] == null ? -1e9 : sd.lastCat[cat])) >= e;
  }
  // Una voz por luchador: un grito nuevo corta el anterior (como en KOF). El K.O., la derrota y la victoria no se cortan;
  // una frase larga solo la corta algo más importante (VOICE_PRIO). opt: { delay: s, noFallback: true }
  function playVoice(side, cat, fighter, opt) {
    if (!ensure() || state.muted || !voicesOn()) return false;
    var sd = VW.sides[side]; var vc = voiceOf(sd.id); if (!vc) return false;
    var bank = voiceCfg.banks[vc.bank];
    var tn = now();
    if (bank.frases && sd.cur && sd.endT > tn + 0.05 && !FINAL_CATS[cat]) {
      var pc = VOICE_PRIO[sd.cur] || 0, pn = VOICE_PRIO[cat] || 0;
      if (FINAL_CATS[sd.cur] || (sd.curLong && !(pn > pc || (PAIN_CATS[cat] && !PAIN_CATS[sd.cur])))) { voiceStats.heldByLong++; return false; }
    }
    var pick = pickVoicePath(sd, bank, cat, opt && opt.noFallback); if (!pick) return false;
    var path = pick.path;
    var buf = bufferCache[voiceKey(path)];
    if (!buf) { voiceStats.skippedNoBuffer++; if (buf === undefined) loadAudioFile(voiceKey(path), ["assets/audio/" + path]); return false; }
    if (ctx.state === "suspended") ctx.resume();
    var t = tn + Math.max(0, (opt && opt.delay) || 0);
    if (sd.src && sd.gain) { try { sd.gain.gain.setTargetAtTime(0, t, 0.02); sd.src.stop(t + 0.12); } catch (e) {} }
    var src = ctx.createBufferSource(); src.buffer = buf;
    var micro = MICRO_VAR[(VW.step + side * 3) % MICRO_VAR.length];
    // las frases (bancos v2) no llevan la microvariación de tono: la misma persona no cambia de voz entre frase y frase
    // (el K.O. y la derrota, que en un banco viejo es su K.O., tampoco: igual que antes)
    var rate = (Number(vc.rate) || 1) * (Number(bank.rate) || 1) * ((cat === "ko" || cat === "derrota" || bank.frases) ? 1 : micro);
    rate = clampVal(rate, 0.7, 1.45);
    if (src.playbackRate) src.playbackRate.value = rate;
    var g = ctx.createGain();
    g.gain.value = clampVal((Number(voiceCfg.gain) || 0.9) * (Number(bank.gain) || 1) * (Number(vc.gain) || 1), 0, 1.5);
    src.connect(g);
    var target = voiceBus || sfxBus;
    var arenaW = (global.PGSim && global.PGSim.ARENA && global.PGSim.ARENA.W) ? global.PGSim.ARENA.W : 960;
    if (fighter && typeof fighter.x === "number" && typeof ctx.createStereoPanner === "function") {
      var sp = ctx.createStereoPanner();
      sp.pan.value = clampVal(((fighter.x - arenaW * 0.5) / (arenaW * 0.5)) * 0.4, -0.4, 0.4);
      g.connect(sp); sp.connect(target);
    } else {
      g.connect(target);
    }
    src.start(t);
    var dur = (buf.duration || 0) / rate;
    if (!FINAL_CATS[cat]) { sd.src = src; sd.gain = g; } else { sd.src = null; sd.gain = null; }
    sd.cur = cat; sd.curLong = dur > LONG_CLIP; sd.endT = t + dur;
    sd.lastVoice = VW.step; sd.lastCat[cat] = VW.step;
    voiceStats.played++; voiceStats.byCat[cat] = (voiceStats.byCat[cat] || 0) + 1;
    voiceStats.byPlayed[pick.cat] = (voiceStats.byPlayed[pick.cat] || 0) + 1;
    voiceStats.lastVoice = { side: side, id: sd.id, cat: cat, played: pick.cat, path: path, t: t, dur: dur };
    return true;
  }

  // Categoría de voz de un golpe según sus datos (sin inventar nada: solo banderas que ya existen en el char.json)
  function moveVoiceCat(mv, name) {
    if (!mv) return "atk";
    if (mv.hidden || mv.super) return "super";
    if (mv.special) return "esp";
    if (mv.type === "throw" || mv.type === "command_grab") return "fuerte";
    if ((mv.damage || 0) >= 18 || /heavy|fuerte|pesad/i.test(String(name || ""))) return "fuerte";
    return "atk";
  }
  // Frecuencia tipo KOF: especiales y súper siempre; fuertes 3 de 4; normales débiles 1 de 2 (con enfriamiento).
  function wantsVoice(sd, cat) {
    if (!spacedOk(sd, cat)) return false;
    var since = VW.step - sd.lastVoice;
    if (cat === "super") return true;
    if (cat === "esp") return since >= 6;
    if (cat === "fuerte") { sd.pat.fuerte = (sd.pat.fuerte + 1) % 4; return sd.pat.fuerte !== 0 && since >= 10; }
    sd.pat.atk = (sd.pat.atk + 1) % 2; return sd.pat.atk === 1 && since >= 16;
  }

  function watch(match, defs) {
    if (!match || !match.fighters) return;
    watchMoves(match);
    if (!voiceCfg) { if (ensure()) { loadVoiceConfig(); loadAtkConfig(); } return; }
    if (VW.match !== match) { VW.match = match; VW.step = 0; VW.annRound = -1; VW.endDone = false; VW.winPend = null; VW.sides = [newSide(), newSide()]; }
    VW.step++;
    // "Round N" al empezar la presentación normal de la ronda (después del encuentro de la ronda 1, si lo hay)
    var tm = (match.cfg && match.cfg.timing) || {};
    if (match.phase === "intro" && VW.annRound !== match.round &&
        (typeof match.phaseT !== "number" || match.phaseT <= (tm.roundIntro || 75))) {
      VW.annRound = match.round;
      playAnnouncer("round" + match.round, 0);
    }
    for (var s = 0; s < 2; s++) {
      var f = match.fighters[s]; if (!f) continue;
      var sd = VW.sides[s];
      var id = (defs && defs[s] && defs[s].id) || null;
      if (id !== sd.id) {   // luchador nuevo (inicio o relevo de equipo): precarga su banco y no grita este paso
        sd.id = id; sd.ko = (f.state === "KO"); preloadVoice(id); preloadAtk(id);
        sd.state = f.state; sd.move = f.move; sd.sf = f.stateFrame; sd.hp = f.hp; sd.pendDone = true;
        continue;
      }
      var st = f.state, prev = sd.state;
      if (match.phase === "intro") sd.ko = false;
      if (st === "KO" && prev !== "KO") {
        // el K.O. que TERMINA la pelea: el perdedor dice su frase de derrota (un banco sin ella grita su K.O. de siempre)
        sd.ko = true; playVoice(s, (match.over && match.winner === 1 - s) ? "derrota" : "ko", f);
      } else if (!sd.ko && st !== "KO") {
        var dmg = (typeof sd.hp === "number" && typeof f.hp === "number" && f.hp < sd.hp) ? (sd.hp - f.hp) : 0;
        if (HURT_STATES[st] && (!HURT_STATES[prev] || (st === "LAUNCHED" && prev !== "LAUNCHED") || (st === "GUARD_CRUSH" && prev !== "GUARD_CRUSH"))) {
          var big = (st === "LAUNCHED" || st === "GUARD_CRUSH" || st === "THROWN" || dmg >= 20);
          var gap = VW.step - sd.lastHurt;
          if (big ? gap >= 8 : gap >= 20) {
            sd.pat.dolor = (sd.pat.dolor + 1) % 3;
            if (big || sd.pat.dolor !== 0) {
              // la frase larga de daño se espacia (banco "espaciado"); mientras tanto, la interjección corta
              var hc = (big && spacedOk(sd, "dolor_f")) ? "dolor_f" : "dolor";
              playVoice(s, hc, f); sd.lastHurt = VW.step;
            }
          }
        }
        if (st === "THROW" && prev !== "THROW") { var ld = f._throw && f._throw.def, lv = ld && ld.super ? "super" : ld && ld.type === "command_grab" ? "esp" : "fuerte"; if (spacedOk(sd, lv)) playVoice(s, lv, f); }
        // activación del Modo MAX: la burla del personaje (solo bancos que la tienen)
        if (st === "MAXACT" && prev !== "MAXACT" && spacedOk(sd, "burla")) playVoice(s, "burla", f);
        if (ATTACK_STATES[st]) {
          var fresh = (f.move !== sd.move) || !ATTACK_STATES[prev] || (typeof f.stateFrame === "number" && f.stateFrame < sd.sf);
          if (fresh) { sd.pend = f.move; sd.pendSteps = 0; sd.pendDone = false; }
          sd.pendSteps++;
          if (!sd.pendDone && sd.pend) {
            var mv = defs && defs[s] && defs[s].moves ? defs[s].moves[sd.pend] : null;
            var cat = moveVoiceCat(mv, sd.pend);
            // normales: se espera la ventana de dos botones (un golpe normal puede volverse rodada o MAX y no debe gritar)
            var wait = (cat === "atk" || cat === "fuerte") ? ((tm.simulWindow || 3) + 1) : 1;
            if (sd.pendSteps >= wait) {
              sd.pendDone = true;
              if (cat === "atk" || cat === "fuerte") playAtkAire(s, f, sd.pend, mv, id);   // silbido del golpe normal
              if (wantsVoice(sd, cat)) playVoice(s, cat, f);
            }
          }
        } else {
          sd.pendDone = true;
        }
      }
      sd.state = st; sd.move = f.move; sd.sf = f.stateFrame; sd.hp = f.hp;
    }
    // FIN DE LA PELEA: si fue por tiempo, el perdedor dice su derrota (solo si tiene esa frase: antes callaba); el ganador
    // dice su victoria al hacer la pose, cuando el perdedor terminó de hablar (máximo 2.5 s de espera)
    if (match.over && match.phase === "ko" && !VW.endDone) {
      VW.endDone = true;
      var w = match.winner;
      if (w === 0 || w === 1) {
        if (match.roundEnd === "time" && match.fighters[1 - w]) playVoice(1 - w, "derrota", match.fighters[1 - w], { noFallback: true });
        VW.winPend = { side: w, step: VW.step };
      }
    }
    if (VW.winPend) {
      var ws = VW.winPend.side, wf = match.fighters[ws];
      if ((wf && wf.state === "WIN") || VW.step - VW.winPend.step >= 90) {
        var lsd = VW.sides[1 - ws], wait2 = clampVal((lsd.endT || 0) + 0.25 - now(), 0, 2.5);
        playVoice(ws, "victoria", wf, { delay: wait2 });
        VW.winPend = null;
      }
    }
  }

  // =========================================================================
  // EFECTOS GENERALES DEL PAQUETE AUDIO v2 — 100 % presentación
  // data/sonidos_extra.json: interruptores de los sonidos de movimiento (salto, aterrizaje, levantarse), de la doble
  // campanada que acompaña al "Fight!" y el AMBIENTE en bucle por escenario. Solo LEE el MatchState (nunca escribe en
  // match, defs ni PGRng). Sin ese JSON: movimiento y campanada siguen (mandan los archivos) y no hay ambiente (el mapa
  // escenario -> archivo solo vive ahí). Sin archivo, calla (sin sintetizado: ver SYNTH_FALLBACK).
  // =========================================================================
  var extraCfg = null, extraCfgPromise = null;
  var extraStats = { played: 0, byKey: {}, missed: 0 };
  var amb = { want: null, url: null, src: null, gain: null, loading: false, starts: 0, stops: 0, failed: 0 };
  var MW = { match: null, sides: [null, null] };
  function loadExtraConfig() {
    if (!extraCfgPromise) extraCfgPromise = fetch("data/sonidos_extra.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("No se pudo leer data/sonidos_extra.json"); return r.json(); })
      .then(function (j) { extraCfg = j || {}; return extraCfg; })
      .catch(function (e) { state.lastError = "sonidos_extra: " + String(e); extraCfg = {}; return extraCfg; });
    return extraCfgPromise;
  }
  function extraOn(section) {
    if (!extraCfg) { loadExtraConfig(); return false; }
    var c = extraCfg[section];
    return !(c && c.enabled === false);
  }
  function numOr(v, d, lo, hi) { return (typeof v === "number" && isFinite(v)) ? clampVal(v, lo, hi) : d; }

  // Salto (despega en JUMP/AIR_ATTACK), aterrizaje (vuelve al suelo desde esos estados, o de pie tras un golpe en el aire:
  // HITSTUN) y levantarse (entra en WAKEUP). La caída de un lanzado ya suena con "down"/"tech" del simulador y la del
  // K.O. con el suyo. El primer paso de cada luchador solo memoriza.
  function watchMoves(match) {
    if (MW.match !== match) { MW.match = match; MW.sides = [null, null]; }
    var on = extraOn("movimiento");   // la memoria se actualiza siempre: al activarse no suena un salto ya empezado
    for (var s = 0; s < 2; s++) {
      var f = match.fighters[s]; if (!f) continue;
      var m = MW.sides[s];
      if (!m || m.ref !== f) { MW.sides[s] = { ref: f, grounded: !!f.grounded, state: f.state }; continue; }
      var g = !!f.grounded, st = f.state;
      if (on) {
        if (m.grounded && !g && (st === "JUMP" || st === "AIR_ATTACK")) sfxQuiet("jump");
        else if (!m.grounded && g && (m.state === "JUMP" || m.state === "AIR_ATTACK" || m.state === "HITSTUN")) sfxQuiet("land");
        if (st === "WAKEUP" && m.state !== "WAKEUP") sfxQuiet("getup");
      }
      m.grounded = g; m.state = st;
    }
  }

  // PGAudio.ambience(idEscenario | null): bucle de ambiente del escenario (data/sonidos_extra.json -> ambiente.escenarios)
  // por el bus de música (lo regula el volumen de música). El mismo ambiente que ya suena no se reinicia (revancha).
  function ambience(stageId) {
    amb.want = stageId || null;
    if (!ensure()) return;
    if (!extraCfg) { var w = amb.want; loadExtraConfig().then(function () { if (amb.want === w) applyAmbience(); }); return; }
    applyAmbience();
  }
  function ambCfg() { return (extraCfg && extraCfg.ambiente) || {}; }
  function applyAmbience() {
    var c = ambCfg();
    var rel = (c.enabled !== false && c.escenarios && amb.want && typeof c.escenarios[amb.want] === "string") ? c.escenarios[amb.want] : null;
    var url = rel ? "assets/audio/" + rel : null;
    if (url && url === amb.url && (amb.src || amb.loading)) return;
    stopAmbience();
    if (!url) return;
    amb.url = url; amb.loading = true;
    loadAudioFile("amb:" + rel, [url]).then(function (buf) {
      if (amb.url !== url || !amb.loading) return;            // se pidió otro ambiente (o silencio) mientras cargaba
      amb.loading = false;
      if (!buf) { amb.failed++; amb.url = null; return; }
      var t = now(), gv = numOr(c.gain, 1, 0, 2), fin = numOr(c.fadeIn, 1.5, 0, 10);
      var src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gv, t + Math.max(0.01, fin));
      src.connect(g); g.connect(musicBus); src.start(t);
      amb.src = src; amb.gain = g; amb.starts++;
    });
  }
  function stopAmbience() {
    if (amb.src) {
      var src = amb.src, g = amb.gain, t = now(), fo = numOr(ambCfg().fadeOut, 0.6, 0, 10);
      try {
        if (g && ctx.state === "running" && fo > 0) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fo); src.stop(t + fo + 0.02); }
        else src.stop();
      } catch (e) { state.lastError = "ambience: " + String(e); }
      amb.stops++;
    }
    amb.src = null; amb.gain = null; amb.url = null; amb.loading = false;
  }

  var PGAudio = {
    init: function (config) { audioConfig = config || audioConfig; if (ctx) configureSfxVoices(); return ensure(); },
    resume: function () { if (ensure() && ctx.state === "suspended") return ctx.resume(); },
    sfx: sfx,
    impact: impact,
    haptic: haptic,
    events: dispatchEvents,
    describeHit: function (eventOrKind, match, defs) {
      var k = typeof eventOrKind === "string" ? eventOrKind : (eventOrKind && eventOrKind.t) || "light";
      var fx = null;
      if (match && match.fx && match.fx.length) {
        for (var i = match.fx.length - 1; i >= 0; i--) {
          if (match.fx[i] && match.fx[i].t === "hit" && match.fx[i].kind !== "fizzle") { fx = match.fx[i]; break; }
        }
      }
      return buildHitMeta(k, fx, match, defs, false, false);
    },
    getImpactStats: function () {
      return {
        total: impactStats.total,
        flurryHits: impactStats.flurryHits,
        finishers: impactStats.finishers,
        blocks: impactStats.blocks,
        clashes: impactStats.clashes,
        rekkaHits: impactStats.rekkaHits,
        superActivations: impactStats.superActivations,
        superImpacts: impactStats.superImpacts,
        hiddenImpacts: impactStats.hiddenImpacts,
        lastMeta: impactStats.lastMeta
      };
    },
    resetStats: function () {
      impactStats.total = 0; impactStats.flurryHits = 0; impactStats.finishers = 0;
      impactStats.blocks = 0; impactStats.clashes = 0; impactStats.rekkaHits = 0;
      impactStats.superActivations = 0; impactStats.superImpacts = 0; impactStats.hiddenImpacts = 0;
      impactStats.lastMeta = null;
      for (var s = 0; s < seqTrack.length; s++) { seqTrack[s].move = null; seqTrack[s].hits = 0; seqTrack[s].blocks = 0; seqTrack[s].frame = -999; seqTrack[s].projActive = false; }
    },
    watch: watch,
    voiceLine: voiceLine,
    stopVoiceLine: function () { stopLine(0.06); },
    getAtkStats: function () {
      return { configLoaded: !!atkCfg, played: atkStats.played, byKey: JSON.parse(JSON.stringify(atkStats.byKey)),
               byEvent: JSON.parse(JSON.stringify(atkStats.byEvent)), log: atkStats.log.slice(),
               personajes: (atkCfg && atkCfg.personajes) ? atkCfg.personajes.slice() : [] };
    },
    getMusicStats: function () { var o = {}; for (var k in musicStats) o[k] = musicStats[k]; o.cached = MUSIC_KEYS.filter(function (k) { return !!bufferCache["music_" + k]; }); return o; },
    getVoiceStats: function () {
      return { played: voiceStats.played, byCat: JSON.parse(JSON.stringify(voiceStats.byCat)), announcer: voiceStats.announcer,
               byPlayed: JSON.parse(JSON.stringify(voiceStats.byPlayed)), heldByLong: voiceStats.heldByLong,
               lines: voiceStats.lines, byLine: JSON.parse(JSON.stringify(voiceStats.byLine)),
               lastLine: voiceStats.lastLine || null, lastVoice: voiceStats.lastVoice || null,
               byAnn: JSON.parse(JSON.stringify(voiceStats.byAnn)), skippedNoBuffer: voiceStats.skippedNoBuffer,
               configLoaded: !!voiceCfg, variants: Object.keys(variantCache).reduce(function (o, k) { o[k] = variantCache[k].length; return o; }, {}) };
    },
    music: startMusic,
    stopMusic: stopMusic,
    ambience: ambience,
    getExtraStats: function () {
      return { configLoaded: !!extraCfg, played: extraStats.played, byKey: JSON.parse(JSON.stringify(extraStats.byKey)), missed: extraStats.missed,
               ambiente: { want: amb.want, url: amb.url, sounding: !!amb.src, loading: amb.loading, starts: amb.starts, stops: amb.stops, failed: amb.failed } };
    },
    loadAudioFile: loadAudioFile,
    getBuffer: function (key) { return bufferCache[key]; },
    getVoicePoolStats: function () { return { configured: Number(audioConfig && audioConfig.sfxVoiceCount) || 0, channels: sfxVoices.length, active: sfxVoices.filter(function (v) { return v.busy; }).length }; },
    setMuted: function (m) { state.muted = !!m; if (master) master.gain.value = state.muted ? 0 : state.vol; },
    isMuted: function () { return state.muted; },
    setVolume: function (v) { state.vol = Math.max(0, Math.min(1, v)); if (master && !state.muted) master.gain.value = state.vol; },
    setMusicVolume: function (v) { state.musicVol = Math.max(0, Math.min(1, v)); if (musicBus) musicBus.gain.value = state.musicVol; },
    getVolume: function () { return state.vol; },
    getMusicVolume: function () { return state.musicVol; }
  };
  global.PGAudio = PGAudio;
})(window);
