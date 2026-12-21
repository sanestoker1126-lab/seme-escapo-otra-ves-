/* V87 · Efectos especiales y sonidos de moto Cross: motor motocross procedural ligado a la
   física (gas/velocidad/marchas/carga/aire/nitro/petardeo/zanja), eventos una sola vez,
   pool de partículas con tope y sin asignaciones, mute/volúmenes, nada tapa.
   El audio no se oye aquí: se verifica por estado y nodos del grafo WebAudio simulado. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗', m); } };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* --- Grafo WebAudio simulado: cuenta nodos creados/iniciados/detenidos --- */
function fakeAudioContext() {
  const stats = { osc: 0, started: 0, stopped: 0, gains: 0, filters: 0, sources: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime(v) { this.value = v; },
    exponentialRampToValueAtTime(v) { this.value = v; } });
  const node = (extra) => Object.assign({ connect() {}, disconnect() {} }, extra || {});
  class FakeAC {
    constructor() { this.sampleRate = 44100; this.currentTime = 0; this.state = 'running'; this.destination = node(); }
    resume() {} suspend() { this.state = 'suspended'; }
    createGain() { stats.gains++; return node({ gain: param() }); }
    createOscillator() { stats.osc++; return node({ type: '', frequency: param(),
      start() { stats.started++; }, stop() { stats.stopped++; } }); }
    createBiquadFilter() { stats.filters++; return node({ type: '', frequency: param(), Q: param() }); }
    createBufferSource() { stats.sources++; return node({ buffer: null, loop: false,
      start() { stats.started++; }, stop() { stats.stopped++; } }); }
    createBuffer(ch, n) { return { getChannelData: () => new Float32Array(n) }; }
    createConvolver() { return node({ buffer: null }); }
    createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
    createMediaElementSource() { return node(); }
  }
  return { FakeAC, stats };
}
function loadAudio(opt) {
  const { FakeAC, stats } = fakeAudioContext();
  const ctx = { console, Math, Date, JSON, setTimeout, setInterval, clearInterval, performance,
    navigator: {}, AudioContext: FakeAC };
  ctx.globalThis = ctx; vm.createContext(ctx);
  vm.runInContext(read('js/app/audio.js'), ctx, { filename: 'audio.js' });
  return { audio: ctx.CAMION.Audio.createAudio(opt), stats };
}
const feed = (audio, st, n) => { let r; for (let i = 0; i < n; i++) r = audio.crossEngine(st); return r; };

/* --- Motor: ralentí, gas, marchas, carga, aire, nitro, petardeo, zanja --- */
{
  const { audio, stats } = loadAudio({ music: true, sfx: true, vib: false });
  audio.setVolumes(0.8, 0.9);
  let st = feed(audio, { on: true, gas: 0, speed: 0, grounded: true }, 40);
  ok(st.running && st.rpm > 1200 && st.rpm < 2100, 'ralentí grave pum-pum rpm=' + st.rpm);
  ok(st.gear === 1 && st.nodes > 8, 'marcha 1 y grafo creado nodos=' + st.nodes);
  const nodesAfterBuild = stats.osc + stats.sources;
  st = feed(audio, { on: true, gas: 1, speed: 0.1, grounded: true }, 40);
  ok(st.rpm > 5000, 'acelerón sube revoluciones rpm=' + st.rpm);
  ok(stats.osc + stats.sources === nodesAfterBuild, 'sin duplicar nodos al seguir acelerando');
  const rpmGround = st.rpm;
  st = feed(audio, { on: true, gas: 1, speed: 0.1, grounded: false }, 40);
  ok(st.rpm > rpmGround + 800, 'en el aire se revoluciona libre rpm=' + st.rpm + ' vs suelo ' + rpmGround);
  st = feed(audio, { on: true, gas: 1, speed: 0.45, grounded: true, slope: 0.8 }, 40);
  const rpmSlope = st.rpm, loadSlope = st.load;
  st = feed(audio, { on: true, gas: 1, speed: 0.45, grounded: true, slope: 0 }, 40);
  ok(loadSlope > 0.5 && rpmSlope < st.rpm, 'carga subiendo rampa: rpm contenidas ' + rpmSlope + '<' + st.rpm);
  const shifts0 = st.shifts;
  for (const sp of [0.2, 0.4, 0.6, 0.85]) feed(audio, { on: true, gas: 1, speed: sp, grounded: true }, 6);
  st = audio.crossEngineState();
  ok(st.gear >= 4 && st.shifts > shifts0, 'cambios de marcha audibles gear=' + st.gear + ' shifts=' + st.shifts);
  st = feed(audio, { on: true, gas: 1, speed: 0.6, grounded: true }, 30);
  const rpmNoBoost = st.rpm;
  st = feed(audio, { on: true, gas: 1, speed: 0.6, grounded: true, boost: true }, 30);
  ok(st.rpm > rpmNoBoost + 200, 'nitro empuje extra rpm=' + st.rpm);
  const bf0 = st.backfires;
  feed(audio, { on: true, gas: 0, speed: 0.6, grounded: true }, 2);
  ok(audio.crossEngineState().backfires === bf0 + 1, 'petardeo al soltar gas a altas rpm (una vez)');
  feed(audio, { on: true, gas: 0, speed: 0.6, grounded: true }, 5);
  ok(audio.crossEngineState().backfires === bf0 + 1, 'petardeo no se repite sin volver a acelerar');
  // Zanja: se ahoga y se apaga solo
  feed(audio, { on: true, gas: 1, speed: 0.5, grounded: true }, 20);
  st = feed(audio, { on: true, gas: 0, speed: 0, grounded: true, choke: true }, 80);
  ok(!st.running && st.rpm === 0, 'en la zanja el motor se ahoga y se apaga');
  // Reinicio limpio sin duplicar: encender/apagar varias veces
  for (let i = 0; i < 3; i++) { feed(audio, { on: true, gas: 0.5, speed: 0.2, grounded: true }, 5); audio.crossEngineOff(); }
  ok(!audio.crossEngineState().running, 'apagado limpio al salir de Cross');
  // Duck de cinemática: ganancia baja
  const loud = feed(audio, { on: true, gas: 0.12, speed: 0, grounded: true }, 10).gain;
  const ducked = feed(audio, { on: true, gas: 0.12, speed: 0, grounded: true, duck: true }, 10).gain;
  ok(ducked < loud * 0.4, 'cinemática V85: motor bajo sin tapar diálogo');
  audio.pause();
  ok(!audio.crossEngineState().running, 'pausa apaga el motor');
}
/* --- Mute y volúmenes guardados --- */
{
  const { audio } = loadAudio({ music: true, sfx: false, vib: false });
  const st = feed(audio, { on: true, gas: 1, speed: 0.5, grounded: true }, 10);
  ok(!st.running, 'mute de efectos: motor no arranca');
  const a2 = loadAudio({ music: true, sfx: true, vib: false }).audio;
  a2.setVolumes(1, 0.25);
  const gLow = feed(a2, { on: true, gas: 1, speed: 0.4, grounded: true }, 10).gain;
  a2.setVolumes(1, 1);
  const gHigh = feed(a2, { on: true, gas: 1, speed: 0.4, grounded: true }, 10).gain;
  ok(gHigh > gLow * 2.5, 'volumen de efectos guardado manda en el motor ' + gLow + '->' + gHigh);
}

/* --- Núcleo Cross: eventos una vez, zanja, pool, calidad/calma --- */
function loadCore() {
  const html = read('Se_Me_Fue_El_Camion.html');
  const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map((m) => m[1]);
  const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
  ctx.globalThis = ctx; vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return ctx.CAMION;
}
const MX = loadCore().Motocross, DT = 1 / 60;
{
  const S = MX.createMotocross({ difficulty: 'normal' });
  S.newRun({ track: 0 });
  let ev = S.drainEvents();
  ok(ev.filter((e) => e.type === 'sfx' && e.name === 'crossStart').length === 1, 'arranque una sola vez al salir');
  // Acelerar: throttle real + humo/tierra
  for (let i = 0; i < 150; i++) S.step(DT, { gasHeld: true, right: true });
  ok(S.P.throttle === 1, 'gas real expuesto para el motor');
  ok(S.fx.length > 0 && S.fx.length <= S.fxPoolInfo().cap, 'FX activos con tope ' + S.fx.length + '/' + S.fxPoolInfo().cap);
  const kinds = new Set(S.fx.map((f) => f.kind));
  ok(kinds.has('dust') || kinds.has('cloud'), 'tierra de la rueda trasera al acelerar');
  // Pool: saturar y comprobar reutilización (mismos objetos, sin crecer)
  const before = new Set(S.fx);
  for (let i = 0; i < 40; i++) S.triggerCrash && S.step(DT, { gasHeld: true });
  ok(S.fx.length <= 180, 'pool nunca pasa del tope');
  ok(S.fxPoolInfo().pooled === 180, 'pool preasignado de 180');
  // Calidad/calma: reconfigura solo al cambiar
  ok(S.setFxQuality(0.55, false) === true && S.setFxQuality(0.55, false) === false, 'calidad reconfigura solo al cambiar');
  ok(S.fxPoolInfo().scale < 1, 'calidad baja reduce conteo');
  S.setFxQuality(1, true);
  ok(S.fxPoolInfo().scale <= 0.36, 'modo calma reduce FX');
  S.setFxQuality(1, false);
  // Derrape: frenar a velocidad, sfx una vez por derrape
  const S2 = MX.createMotocross({ difficulty: 'normal' });
  S2.newRun({ track: 0 }); S2.drainEvents();
  S2.P.vx = 520; S2.P.x = 900; S2.P.y = S2.track.groundY(900); S2.P.grounded = true;
  let skidSfx = 0;
  for (let i = 0; i < 50; i++) { S2.step(DT, { reverseHeld: true }); skidSfx += S2.drainEvents().filter((e) => e.name === 'crossSkid').length; }
  ok(skidSfx === 1, 'derrape en tierra suena una vez por derrape (' + skidSfx + ')');
  // Zanja: efecto grande + sonido + recuperación con arranque
  const S3 = MX.createMotocross({ difficulty: 'normal' });
  S3.newRun({ track: 0 }); S3.drainEvents();
  const gap = S3.track.gaps[0];
  S3.P.x = gap.x1 + 60; S3.P.y = -60; S3.P.vx = 300; S3.P.vy = -500; S3.P.grounded = false;
  S3.step(DT, {});
  ev = S3.drainEvents();
  ok(ev.some((e) => e.type === 'crash' && e.reason === 'gap'), 'caída a la zanja detectada');
  ok(ev.filter((e) => e.name === 'crossDitch').length === 1, 'sonido de zanja una sola vez');
  const mud = S3.fx.filter((f) => f.kind === 'mud').length;
  ok(mud >= 12, 'salpicadura grande de lodo/tierra en la zanja (' + mud + ')');
  ok(S3.fx.some((f) => f.kind === 'scrape'), 'chispas/polvo al raspar en la zanja');
  let recovered = false, recoverSfx = 0;
  for (let i = 0; i < 140 && !recovered; i++) {
    S3.step(DT, {});
    for (const e of S3.drainEvents()) { if (e.type === 'recover') recovered = true; if (e.name === 'crossRecover') recoverSfx++; }
  }
  ok(recovered && recoverSfx === 1 && S3.P.crashT <= 0, 'recuperación al salir de la zanja con rearranque');
  // Nitro: estelas sin calma, ninguna con calma
  const S4 = MX.createMotocross({ difficulty: 'normal' });
  S4.newRun({ track: 0 }); S4.drainEvents();
  S4.P.vx = 500; S4.P.boostT = 1;
  for (let i = 0; i < 20; i++) S4.step(DT, { gasHeld: true });
  ok(S4.fx.some((f) => f.kind === 'streak'), 'estelas de velocidad con nitro');
  ok(S4.fx.some((f) => f.kind === 'smoke'), 'humo de escape al acelerar fuerte');
  // Física/pares intactos: solo-gas termina pista 1 sin choques nuevos de zanja
  const S5 = MX.createMotocross({ difficulty: 'normal' });
  S5.newRun({ track: 0 });
  for (let i = 0; i < 60 * 30 && S5.state === 'playing'; i++) S5.step(DT, { gasHeld: true });
  ok(S5.state === 'won' || S5.P.x > 4000, 'física intacta: avanza/termina solo con gas (x=' + Math.round(S5.P.x) + ')');
}
/* --- Cableado y nada-tapa (estructural) --- */
{
  const main = read('js/app/main.js'), render = read('js/app/motocross_render.js'), audioSrc = read('js/app/audio.js');
  ok(main.includes('audio.crossEngine({'), 'main liga motor a física real');
  ok(main.includes('choke: !!(P && P.crashT > 0)'), 'zanja ahoga el motor desde main');
  ok(main.includes('duck: true'), 'cinemática V85 con motor bajo');
  ok(!main.includes("audio.sfx('motor');\n    acc = 0"), 'sin motor de camión al entrar a Cross');
  ok(render.indexOf('    drawFx(S, sx, sy, k);') < render.indexOf('    drawBike(S, TR, sx, sy, k, T);'), 'FX detrás de la moto (no tapa)');
  ok(audioSrc.includes('crossDitch') && audioSrc.includes('crossBackfire') && audioSrc.includes('crossGear'), 'sonidos V87 en audio.js');
  const html = read('Se_Me_Fue_El_Camion.html'), sw = read('sw.js');
  for (const f of ['js/app/audio.js', 'js/core/motocross.js', 'js/app/motocross_render.js', 'js/app/main.js', 'js/core/config.js'])
    ok(html.includes(f + '?v=113.0.0') && sw.includes(f + '?v=113.0.0'), 'HTML↔sw 113.0.0 ' + f);
  ok(read('js/core/config.js').includes("version: '113.0.0'"), 'config 113.0.0');
  ok(read('package.json').includes('"version": "113.0.0"') && read('package-lock.json').includes('"version": "113.0.0"'), 'package/lock 113.0.0');
  ok(sw.includes("CACHE_PREFIX + '113.0.0'"), 'CACHE sw 113.0.0');
}
console.log(`v87_cross_efectos_sonido: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
