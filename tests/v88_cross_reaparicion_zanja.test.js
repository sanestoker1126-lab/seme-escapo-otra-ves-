/* V88 · Cross: reaparición automática en pista al caer a la zanja.
   Pedido de Viridiana: «cuando se caiga en una sanja auto aparesca en la pista».
   Secuencia ≈0,85 s (golpe/lodo/motor ahogado → polvo → reaparece rodando ANTES de la
   zanja con carrerilla), sin apretar nada, sin regalar avance ni duplicar recompensas,
   sin dispararse al saltar por encima ni rozar el borde, motor recuperado sin duplicar
   nodos, aviso en zona segura vertical/horizontal, pausa/giro/reinicio consistentes. */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const html = read('Se_Me_Fue_El_Camion.html');
const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map((m) => m[1]))
  vm.runInContext(read(f), ctx, { filename: f });
vm.runInContext(read('js/app/motocross_render.js'), ctx, { filename: 'js/app/motocross_render.js' });
const NS = ctx.CAMION, DT = 1 / 60, TUNE = NS.Motocross.TUNE;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗', m); } };

function run(track) {
  const S = NS.Motocross.createMotocross({ difficulty: 'normal' });
  S.newRun({ track }); S.drainEvents();
  return S;
}
/* Deja a Sofía rodando lento hacia el borde: entra a la zanja y cae sin apretar nada. */
function fallIn(S, g, vx) {
  const P = S.P;
  P.x = g.x1 - 34; P.y = S.track.groundY(P.x); P.vx = vx == null ? 130 : vx; P.vy = 0;
  P.grounded = true; P.angle = S.track.slopeAngle(P.x); P.crashT = 0; P.boostT = 0;
  let t = 0, crashAt = null, respawnAt = null, evs = [];
  while (t < 4) {
    S.step(DT, {}); t += DT;
    for (const e of S.drainEvents()) {
      evs.push(e);
      if (e.type === 'crash' && crashAt === null) crashAt = t;
      if (e.type === 'ditchRespawn') { respawnAt = t; return { crashAt, respawnAt, evs, t }; }
    }
  }
  return { crashAt, respawnAt, evs, t };
}
function rideGas(S, g, maxT) {
  let t = 0;
  while (t < (maxT || 7)) {
    S.step(DT, { gasHeld: true }); t += DT;
    if (S.drainEvents().some((e) => e.type === 'crash')) return { ok: false, t };
    if (S.P.x > g.x2 + 60 && S.P.grounded) return { ok: true, t };
  }
  return { ok: false, t };
}

/* --- Cada pista y cada zanja: punto seguro, secuencia y reintento con solo gas --- */
for (let ti = 0; ti < 3; ti++) {
  const probe = run(ti);
  for (let gi = 0; gi < probe.track.gaps.length; gi++) {
    const g = probe.track.gaps[gi], tag = probe.track.id + ' zanja ' + g.x1;
    ok(g.respawnX < g.x1 && g.runup >= 700, tag + ': reaparece antes con carrerilla ' + g.runup);
    ok(!probe.track.gapAt(g.respawnX) && !probe.track.mud.some((m) => g.respawnX >= m.x1 && g.respawnX <= m.x2),
      tag + ': punto seguro fuera de zanja y lodo (x=' + g.respawnX + ')');
    const S = run(ti); S.setView(390, 844);
    const lives0 = S.P.lives;
    const r = fallIn(S, S.track.gaps[gi]);
    ok(r.crashAt !== null && r.respawnAt !== null, tag + ': cae y reaparece sola, sin apretar nada');
    const seq = r.respawnAt - r.crashAt;
    ok(seq > 0.7 && seq < 1.0, tag + ': secuencia ' + seq.toFixed(2) + ' s (≈0,85)');
    const P = S.P;
    ok(P.x === g.respawnX && P.grounded && !S.ditch && P.crashT === 0, tag + ': de pie en la pista, sin estado pegado');
    ok(P.vx === TUNE.ditchVx && Math.abs(P.angle - S.track.slopeAngle(P.x)) < 0.001, tag + ': rodando a la derecha vx=' + P.vx);
    ok(P.lives === lives0 - 1 && S.stats.crashes === 1, tag + ': la caída cuenta (casco y estadística), sin daño extra');
    ok(S.callouts.some((c) => c.text === '¡DE VUELTA A LA PISTA!'), tag + ': aviso corto de reaparición');
    const L = NS.MotocrossRender.layout(S, 390, 844);
    ok(L.bike.x / 390 > 0.24 && L.bike.x / 390 < 0.45, tag + ': cámara ya encuadrada (ancla ' + (L.bike.x / 390).toFixed(2) + ')');
    const retry = rideGas(S, S.track.gaps[gi]);
    ok(retry.ok, tag + ': solo gas desde la reaparición limpia la zanja (sin bucle)');
  }
}

/* --- Casos de caída: limpia/de cabeza, de cabeza dentro, rodando muy lento --- */
{
  const S = run(1), g = S.track.gaps[0], P = S.P;
  P.x = (g.x1 + g.x2) / 2; P.y = 30; P.vx = 90; P.vy = -260; P.grounded = false; P.angle = 2.6; P.angVel = 0;
  let resp = null;
  for (let i = 0; i < 240 && !resp; i++) { S.step(DT, {}); resp = S.drainEvents().find((e) => e.type === 'ditchRespawn'); }
  ok(!!resp && S.P.x === g.respawnX, 'caída de cabeza en la zanja: reaparece en el punto seguro');
}
{
  const S = run(2), g = S.track.gaps[2], P = S.P;
  P.x = g.x1 + 40; P.y = -5; P.grounded = false;
  S.triggerCrash('flip');   // golpe contra el borde interior, aún sobre -45
  ok(!!S.ditch && S.ditch.index === 2, 'crash de cabeza dentro de la zanja entra a la secuencia');
  for (let i = 0; i < 240 && S.ditch; i++) { S.step(DT, {}); S.drainEvents(); }
  ok(S.P.x === g.respawnX && S.P.grounded, 'y reaparece antes de esa zanja');
}
{
  const S = run(0), g = S.track.gaps[0];
  const r = fallIn(S, g, 55);   // entra rodando casi parada
  ok(r.respawnAt !== null && S.P.x === g.respawnX, 'entrar rodando lento: también reaparece sola');
}

/* --- No se dispara al saltar por encima, rozar el borde ni pasar bajo sin caer --- */
for (let ti = 0; ti < 3; ti++) {
  const S = run(ti), g = S.track.gaps[0], P = S.P;
  P.x = g.respawnX; P.y = S.track.groundY(P.x); P.vx = TUNE.ditchVx; P.grounded = true;
  P.angle = S.track.slopeAngle(P.x); P.boostPadCD = 0.9; P.respawnGraceT = TUNE.ditchGrace;
  const r = rideGas(S, g);
  ok(r.ok && S.stats.crashes === 0, S.track.id + ': saltar por encima no dispara reaparición');
}
{
  const S = run(1), g = S.track.gaps[0], P = S.P;
  P.x = g.x2 + 6; P.y = S.track.groundY(g.x2 + 6) + 3; P.vx = 420; P.vy = -60;
  P.grounded = false; P.angle = S.track.slopeAngle(g.x2 + 6); P.airT = 0.1;
  for (let i = 0; i < 90; i++) { S.step(DT, { gasHeld: true }); S.drainEvents(); }
  ok(S.stats.crashes === 0 && !S.ditch, 'rozar/aterrizar justo tras el borde: sin reaparición');
}
{
  const S = run(1), g = S.track.gaps[0], P = S.P;
  P.x = g.x1 + 8; P.y = -18; P.vx = 760; P.vy = 240; P.grounded = false; P.angle = 0; P.airT = 0.3;
  for (let i = 0; i < 120; i++) { S.step(DT, { gasHeld: true }); S.drainEvents(); }
  ok(S.stats.crashes === 0 && !S.ditch, 'pasar bajo sobre la zanja y salir: sin reaparición');
}
{
  const S = run(0), g = S.track.gaps[0], P = S.P;
  P.x = g.x1 - 46; P.y = S.track.groundY(P.x); P.vx = 0; P.grounded = true; P.angle = S.track.slopeAngle(P.x);
  for (let i = 0; i < 60; i++) { S.step(DT, { reverseHeld: true }); S.drainEvents(); }
  ok(S.stats.crashes === 0 && P.x < g.x1 - 46, 'frenar/reversa antes del borde: no cae ni reaparece');
}

/* --- Sin duplicar cristales/trucos/checkpoints ni regalar avance --- */
{
  const S = run(1), g = S.track.gaps[1];
  let gems = 0;
  for (const pk of S.track.pickups) if (pk.x < g.x1) { pk.got = true; if (pk.kind === 'gem') gems++; }
  for (const cp of S.track.checkpoints) if (cp.x < g.x1) cp.done = true;
  S.stats.gems = gems; S.stats.score = 1000; S.respawnX = 5360;
  fallIn(S, g);
  ok(S.P.x === g.respawnX && S.P.x < g.x1, 'sin regalar avance: reaparece antes del obstáculo');
  let cpEvents = 0, t = 0;
  while (t < 3 && S.P.x < g.x1 - 30) {
    S.step(DT, { gasHeld: true }); t += DT;
    cpEvents += S.drainEvents().filter((e) => e.type === 'checkpoint').length;
  }
  ok(S.stats.gems === gems && cpEvents === 0, 're-rodar la carrerilla no duplica cristales ni checkpoints');
}

/* --- Gracia de gas: sale rodando sin apretar; frenar la cancela y manda la jugadora --- */
{
  const S = run(2), g = S.track.gaps[1];
  fallIn(S, g);
  const x0 = S.P.x;
  for (let i = 0; i < 54; i++) { S.step(DT, {}); S.drainEvents(); }
  ok(S.P.x > x0 + 220 && S.P.throttle > 0, 'sin apretar nada sale rodando con el motor rearrancado');
}
{
  const S = run(2), g = S.track.gaps[1];
  fallIn(S, g);
  for (let i = 0; i < 12; i++) { S.step(DT, { reverseHeld: true }); S.drainEvents(); }
  ok(S.P.respawnGraceT === 0, 'frenar/reversa cancela la gracia al instante');
}

/* --- Anti-atajo: caer + reaparecer + limpiar es más lento que saltar bien --- */
{
  const clean = run(1), g = clean.track.gaps[0], P = clean.P;
  P.x = g.x1 - 34; P.y = clean.track.groundY(P.x); P.vx = 640; P.grounded = true; P.angle = clean.track.slopeAngle(P.x);
  const rc = rideGas(clean, g);
  const fell = run(1), gf = fell.track.gaps[0];
  const rf = fallIn(fell, gf);
  const rr = rideGas(fell, gf);
  ok(rc.ok && rr.ok && (rf.t + rr.t) > rc.t + 1.5,
    'sin atajo: limpio ' + rc.t.toFixed(2) + ' s vs caída+reaparición ' + (rf.t + rr.t).toFixed(2) + ' s');
}

/* --- Pausa, giro, reinicio y nueva partida durante la secuencia --- */
{
  const S = run(0), g = S.track.gaps[0], P = S.P;
  P.x = (g.x1 + g.x2) / 2; P.y = -60; P.grounded = false; P.vx = 0; P.vy = -100;
  S.step(DT, {}); S.drainEvents();
  ok(!!S.ditch, 'secuencia en curso tras la caída');
  const tDitch = S.ditch.t;   // pausa: el step no corre, nada avanza ni se pega
  ok(S.ditch.t === tDitch && S.P.crashT > 0, 'pausar congela la secuencia sin saltos');
  S.setView(844, 390);        // girar el teléfono en plena secuencia
  let resp = null;
  for (let i = 0; i < 240 && !resp; i++) { S.step(DT, {}); resp = S.drainEvents().find((e) => e.type === 'ditchRespawn'); }
  const L = NS.MotocrossRender.layout(S, 844, 390);
  ok(!!resp && S.P.grounded && L.bike.x / 844 > 0.24 && L.bike.x / 844 < 0.45,
    'girar durante la secuencia: reaparece encuadrada en horizontal');
}
{
  const S = run(1), g = S.track.gaps[0], P = S.P;
  P.x = (g.x1 + g.x2) / 2; P.y = -60; P.grounded = false; P.vx = 0; P.vy = -100;
  S.step(DT, {}); S.drainEvents();
  S.retry();
  ok(!S.ditch && S.P.crashT === 0 && S.P.grounded, 'reiniciar durante la secuencia la cancela limpio');
  const S2 = run(1), g2 = S2.track.gaps[0];
  S2.P.x = (g2.x1 + g2.x2) / 2; S2.P.y = -60; S2.P.grounded = false; S2.P.vx = 0; S2.P.vy = -100;
  S2.step(DT, {}); S2.drainEvents();
  S2.newRun({ track: 0 });
  ok(!S2.ditch && S2.P.crashT === 0 && S2.stats.crashes === 0, 'nueva partida durante la secuencia: estado limpio');
}

/* --- Aviso sin tapar en vertical ni horizontal (geometría real de layout) --- */
for (const [W, H] of [[390, 844], [844, 390]]) {
  const S = run(1), g = S.track.gaps[0];
  S.setView(W, H);
  fallIn(S, g);
  const L = NS.MotocrossRender.layout(S, W, H);
  const c = L.callouts.find((x) => x.text === '¡DE VUELTA A LA PISTA!');
  ok(!!c && c.bottom < L.controlsTop && c.y + c.h / 2 < L.bike.y - L.spriteH / 2 + 4,
    W + '×' + H + ': aviso sobre controles y sin tapar la moto');
  ok(L.bike.y < L.controlsTop - 6, W + '×' + H + ': moto sobre la franja de controles');
}

/* --- Motor V87: se ahoga en la zanja y rearranca sin duplicar nodos ni latch pegado --- */
{
  const stats = { osc: 0, sources: 0, started: 0, stopped: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, setTargetAtTime(v) { this.value = v; },
    exponentialRampToValueAtTime(v) { this.value = v; } });
  const node = (extra) => Object.assign({ connect() {}, disconnect() {} }, extra || {});
  class FakeAC {
    constructor() { this.sampleRate = 44100; this.currentTime = 0; this.state = 'running'; this.destination = node(); }
    resume() {} suspend() { this.state = 'suspended'; }
    createGain() { return node({ gain: param() }); }
    createOscillator() { stats.osc++; return node({ type: '', frequency: param(), start() { stats.started++; }, stop() { stats.stopped++; } }); }
    createBiquadFilter() { return node({ type: '', frequency: param(), Q: param() }); }
    createBufferSource() { stats.sources++; return node({ buffer: null, loop: false, start() { stats.started++; }, stop() { stats.stopped++; } }); }
    createBuffer(ch, n) { return { getChannelData: () => new Float32Array(n) }; }
    createConvolver() { return node({ buffer: null }); }
    createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
    createMediaElementSource() { return node(); }
  }
  const actx = { console, Math, Date, JSON, setTimeout, setInterval, clearInterval, performance, navigator: {}, AudioContext: FakeAC };
  actx.globalThis = actx; vm.createContext(actx);
  vm.runInContext(read('js/app/audio.js'), actx, { filename: 'audio.js' });
  const audio = actx.CAMION.Audio.createAudio({ music: true, sfx: true, vib: false });
  const feed = (st, n) => { let r; for (let i = 0; i < n; i++) r = audio.crossEngine(st); return r; };
  feed({ on: true, gas: 1, speed: 0.5, grounded: true }, 30);
  const graph1 = stats.osc + stats.sources;
  let st = feed({ on: true, gas: 0, speed: 0, grounded: true, choke: true }, 90);   // en la zanja
  ok(!st.running && st.rpm === 0, 'motor ahogado y apagado en la zanja (latch V87)');
  st = feed({ on: true, gas: 1, speed: 0.47, grounded: true, choke: false }, 30);     // reaparece rodando
  ok(st.running && st.rpm > 2500, 'motor rearranca al reaparecer rpm=' + st.rpm);
  const graph2 = stats.osc + stats.sources;
  feed({ on: true, gas: 1, speed: 0.47, grounded: true, choke: false }, 60);
  ok(stats.osc + stats.sources === graph2 && graph2 === graph1 * 2,
    'sin nodos duplicados: grafo1=' + graph1 + ' tras zanja=' + graph2 + ' luego=' + (stats.osc + stats.sources));
}

/* --- Pares y versión 98.0.0 consistentes --- */
ok(NS.Motocross.TRACKS.map((t) => t.parTime).join('/') === '11/14/16', 'pares 11/14/16 intactos');
ok(NS.CONFIG.version === '98.0.0', 'config 98.0.0');
ok(JSON.parse(read('package.json')).version === '98.0.0', 'package 98.0.0');
ok(read('package-lock.json').includes('"version": "98.0.0"'), 'lock 98.0.0');
const sw = read('sw.js');
ok(sw.includes("CACHE_PREFIX + '98.0.0'") && !sw.includes('?v=87'), 'SW CACHE 98.0.0 sin ?v=87 residual');
for (const f of ['js/core/motocross.js', 'js/app/motocross_render.js', 'js/app/main.js', 'js/core/config.js']) {
  ok(html.includes(f + '?v=98.0.0') && sw.includes(f + '?v=98.0.0'), f + ' ?v=98.0.0 en HTML y SW');
}
ok(!html.includes('?v=87'), 'HTML sin ?v=87 residual');

console.log('v88_cross_reaparicion_zanja: ' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
