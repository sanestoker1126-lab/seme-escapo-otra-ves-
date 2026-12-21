// Prueba de los 10 efectos generales del paquete "Audio v2" (interfaz, campanas, movimiento, crujido y ambiente).
// Con un WebAudio simulado que sirve los archivos REALES de assets/audio (como tools/voces_v2_test.mjs), verifica:
//  1. Datos: la receta (tools/audio/receta.json -> efectos_v2) usa los 10 originales que faltaban, cada uno registrado
//     en tools/audio/fuentes.json con su SHA-256; con sfx_v2 ya se usan los 27 efectos del paquete; sus salidas existen,
//     están en audio-index.json y son WAV mono 44.1 kHz 16 bit; data/sonidos_extra.json solo nombra escenarios de
//     data/stages.json y archivos que existen; el bucle de ambiente cierra sin salto (último -> primer cuadro).
//  2. Peleas IA contra IA: salto, aterrizaje y levantarse suenan en el MISMO paso en que el luchador despega, cae de un
//     salto (o de pie tras un golpe en el aire) o entra en WAKEUP (y en ningún otro); la caída de un lanzado no (ya
//     suena "down"/"tech"); la doble campanada sale una vez por ronda junto al "Fight!"; el
//     crujido suena con cada "counter"; nada de esto vibra; el match no cambia y la huella es la misma con y sin audio.
//  3. Interruptores de data/sonidos_extra.json (movimiento / inicioRonda en false) y su ausencia (404): sin ese JSON
//     siguen movimiento y campanada, y no hay ambiente.
//  4. Sin archivo: jump/land/getup/roundstart callan (nada sintetizado); pick cae al sintetizado de "ui".
//  5. PGAudio.ambience(): suena en bucle solo en patio_verde y penal_puente_grande, con fundido hasta ambiente.gain;
//     el mismo ambiente no se reinicia; otro escenario o null lo apagan con fundido; un cambio mientras carga no deja
//     un bucle huérfano.
//  6. Cero peticiones a archivos inexistentes (salvo el 404 provocado en 3) y consola limpia.
// Lo que NO prueba: que suene bien ni el volumen real (eso lo mide tools/navegador_humo.mjs en Chromium, sección 2d).
// Uso: node tools/efectos_v2_test.mjs
import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";

const root = new URL("..", import.meta.url).pathname;
const J = p => JSON.parse(fs.readFileSync(root + p, "utf8"));
const cfg = J("data/config.json"), roster = J("data/roster.json"), receta = J("tools/audio/receta.json");
const fuentes = J("tools/audio/fuentes.json").fuentes, extra = J("data/sonidos_extra.json"), stages = J("data/stages.json");
const index = new Set(J("assets/audio/audio-index.json").files);
const def = id => { const c = roster.characters.find(x => x.id === id); return J(c.dir + c.char); };
let fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };
const hash = o => crypto.createHash("sha256").update(JSON.stringify(o)).digest("hex");
const short = a => a.slice(0, 4).join(" | ") + (a.length > 4 ? ` | … (${a.length})` : "");
const sha = p => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

function wavInfo(p) {
  const b = fs.readFileSync(p);
  if (b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WAVE") return null;
  let o = 12, fmt = null;
  while (o + 8 <= b.length) {
    const id = b.toString("ascii", o, o + 4), n = b.readUInt32LE(o + 4);
    if (id === "fmt ") fmt = { ch: b.readUInt16LE(o + 10), sr: b.readUInt32LE(o + 12), ba: b.readUInt16LE(o + 20), bits: b.readUInt16LE(o + 22) };
    if (id === "data" && fmt) { const s = new Int16Array(b.buffer.slice(b.byteOffset + o + 8, b.byteOffset + o + 8 + n)); return Object.assign(fmt, { samples: s, dur: s.length / fmt.sr }); }
    o += 8 + n + (n & 1);
  }
  return null;
}

// ===== 1. datos =====
const EF = Object.entries(receta.efectos_v2 || {}).filter(([k]) => !k.startsWith("_"));
const NUEVOS = ["menu_mover", "menu_confirmar", "seleccion_personaje", "campana_round", "round_start", "hueso_crujido", "salto", "aterrizaje", "levantarse", "ambiente_patio_noche"];
{
  const srcs = EF.map(([, c]) => c.src);
  ok(EF.length === 10 && NUEVOS.every(n => srcs.includes(`usuario/v2/sfx/${n}.wav`)), `receta efectos_v2: los 10 efectos que faltaban (${EF.map(([k]) => k).join(", ")})`);
  const fu = Object.fromEntries(fuentes.map(f => [f.path, f]));
  const bad = srcs.filter(s => !fu[s] || sha(root + "sources/audio_usuario/" + s.slice("usuario/".length)) !== fu[s].sha256);
  ok(bad.length === 0, "cada original está archivado en sources/audio_usuario/v2/sfx/ con el SHA-256 de tools/audio/fuentes.json" + (bad.length ? " -> " + short(bad) : ""));
  const used = new Set([...srcs, ...Object.entries(receta.sfx_v2).filter(([k]) => !k.startsWith("_")).map(([, s]) => s)]);
  const pack = fs.readdirSync(root + "sources/audio_usuario/v2/sfx").filter(f => f.endsWith(".wav")).map(f => "usuario/v2/sfx/" + f);
  ok(pack.length === 27 && pack.every(p => used.has(p)), `ya se usan los ${pack.length} efectos del paquete (sfx_v2 + efectos_v2)` + (pack.filter(p => !used.has(p)).length ? " -> sin usar: " + pack.filter(p => !used.has(p)).join(", ") : ""));
  const badOut = [];
  for (const [rel] of EF) {
    const w = wavInfo(root + "assets/audio/" + rel);
    if (!index.has(rel)) badOut.push(rel + " fuera de audio-index.json");
    if (!w) { badOut.push(rel + " no es WAV"); continue; }
    if (w.ch !== 1 || w.sr !== 44100 || w.bits !== 16) badOut.push(`${rel}: ${w.ch} canal(es) ${w.sr} Hz ${w.bits} bit`);
    const pk = w.samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0) / 32768;
    if (pk >= 0.99 || pk < 0.01) badOut.push(`${rel}: pico ${pk.toFixed(3)}`);
  }
  ok(badOut.length === 0, "las 10 salidas existen, están en el índice y son WAV mono 44.1 kHz 16 bit sin recorte" + (badOut.length ? " -> " + short(badOut) : ""));
  const ids = new Set(stages.stages.map(s => s.id)), esc = extra.ambiente.escenarios;
  const badEsc = Object.entries(esc).filter(([id, rel]) => !ids.has(id) || !index.has(rel) || !fs.existsSync(root + "assets/audio/" + rel));
  ok(badEsc.length === 0 && Object.keys(esc).length === 2, `data/sonidos_extra.json: ambiente en ${Object.keys(esc).join(" y ")} (escenarios de data/stages.json, archivo en disco y en el índice)` + (badEsc.length ? " -> " + JSON.stringify(badEsc) : ""));
  const a = wavInfo(root + "assets/audio/ambiente/patio_noche.wav"), s = a.samples;
  let maxStep = 0, dc = 0; for (let i = 1; i < s.length; i++) maxStep = Math.max(maxStep, Math.abs(s[i] - s[i - 1]));
  for (const v of s) dc += v; dc /= s.length * 32768;
  const seam = Math.abs(s[s.length - 1] - s[0]);
  ok(Math.abs(a.dur - 6) < 0.01 && seam <= maxStep && Math.abs(dc) < 1e-3, `bucle de ambiente: ${a.dur.toFixed(3)} s, salto en la unión ${seam} <= paso máximo de la señal ${maxStep}, componente continua ${dc.toExponential(1)}`);
}

// ===== motor con WebAudio simulado (una instancia por escenario de prueba) =====
function engine({ extraJson, hide = [] } = {}) {
  const rec = { started: [], stopped: {}, requests: [], missing: [], now: 1.0, nid: 0, osc: 0, haptic: [], ramps: [] };
  const param = (v = 0) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime(x, t) { rec.ramps.push({ v: x, t }); }, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = (x = {}) => Object.assign({ connect() {}, disconnect() {} }, x);
  class Ctx {
    constructor() { this.sampleRate = 44100; this.state = "running"; this.destination = node(); }
    get currentTime() { return rec.now; }
    resume() { return Promise.resolve(); }
    createGain() { return node({ gain: param(1) }); }
    createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
    createConvolver() { return node({ buffer: null }); }
    createWaveShaper() { return node({ curve: null, oversample: "none" }); }
    createStereoPanner() { return node({ pan: param() }); }
    createBiquadFilter() { return node({ type: "lowpass", frequency: param(), Q: param(), gain: param() }); }
    createOscillator() { return node({ type: "sine", frequency: param(), detune: param(), start() { rec.osc++; }, stop() {} }); }
    createBuffer(ch, len, sr) { const d = new Float32Array(len); return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: () => d }; }
    createBufferSource() {
      const id = ++rec.nid;
      const s = node({ buffer: null, loop: false, playbackRate: param(1), onended: null,
        start(t) { rec.started.push({ id, path: (s.buffer && s.buffer.__path) || "", t: t === undefined ? rec.now : t, loop: s.loop }); },
        stop(t) { if (!(id in rec.stopped)) rec.stopped[id] = t === undefined ? rec.now : t; } });
      return s;
    }
    decodeAudioData(ab) { return Promise.resolve({ __path: ab.__path, duration: 1, numberOfChannels: 1, length: 44100, sampleRate: 44100 }); }
  }
  function fetchMock(url) {
    const u = String(url).split("?")[0], p = root + u;
    rec.requests.push(u);
    const j = (o) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(o) });
    if (u === "data/sonidos_extra.json" && extraJson !== undefined) {
      if (extraJson === null) { rec.missing.push(u); return Promise.resolve({ ok: false, status: 404, json: () => Promise.reject(new Error("404")) }); }
      return j(extraJson);
    }
    if (u === "assets/audio/audio-index.json") { const ix = J(u); ix.files = ix.files.filter(f => !hide.includes(f)); return j(ix); }
    if (!fs.existsSync(p)) { rec.missing.push(u); return Promise.resolve({ ok: false, status: 404, json: () => Promise.reject(new Error("404")) }); }
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(fs.readFileSync(p, "utf8"))), arrayBuffer: () => Promise.resolve({ __path: u }) });
  }
  const errors = [];
  const sb = {
    console: { log() {}, info() {}, warn: (...a) => errors.push("warn: " + a.join(" ")), error: (...a) => errors.push("error: " + a.join(" ")) },
    Math, Object, Array, Number, String, Boolean, JSON, Date, Float32Array, WeakSet, Promise, Error, RegExp, Map, Set,
    AudioContext: Ctx, fetch: fetchMock, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
    AndroidBridge: { playHaptic: (t) => rec.haptic.push(t) }
  };
  sb.window = sb; sb.self = sb;
  vm.createContext(sb);
  for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js", "engine/pg_audio.js"]) vm.runInContext(fs.readFileSync(root + s, "utf8"), sb, { filename: s });
  return { A: sb.PGAudio, S: sb.PGSim, AI: sb.PGAI, rec, errors };
}
const settle = async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); };
const started = (E, name, from = 0) => E.rec.started.slice(from).filter(s => s.path === "assets/audio/" + name);

// Pelea IA contra IA. Lleva aparte, desde el MatchState, cuándo debía sonar cada efecto (despegue, aterrizaje, WAKEUP, counter).
async function fight(E, p1, p2, seed, withAudio = true) {
  const D = [def(p1), def(p2)], m = E.S.createMatch(seed, structuredClone(cfg));
  const want = { jump: [], land: [], getup: [], counter: [], fight: [] };
  let mutated = 0;
  for (let t = 0; t < 60 * 60 * 6 && !m.over; t++) {
    const i0 = E.AI.decide(m, m.fighters[0], m.fighters[1], 3, D[0]), i1 = E.AI.decide(m, m.fighters[1], m.fighters[0], 3, D[1]);
    const pre = m.fighters.map(f => ({ g: f.grounded, st: f.state }));
    E.S.step(m, D, [i0, i1]);
    if (t > 0) m.fighters.forEach((f, s) => {
      const air = st => st === "JUMP" || st === "AIR_ATTACK";
      if (pre[s].g && !f.grounded && air(f.state)) want.jump.push(E.rec.now);
      else if (!pre[s].g && f.grounded && (air(pre[s].st) || pre[s].st === "HITSTUN")) want.land.push(E.rec.now);   // también de pie tras un golpe en el aire
      if (f.state === "WAKEUP" && pre[s].st !== "WAKEUP") want.getup.push(E.rec.now);
    });
    for (const ev of m.events) { if (ev.t === "counter") want.counter.push(E.rec.now); if (ev.t === "round") want.fight.push(E.rec.now); }
    if (withAudio) {
      const before = hash(m);
      if (m.events.length) E.A.events(m.events, m, D);
      E.A.watch(m, D);
      if (hash(m) !== before) mutated++;
      if (t % 30 === 0) await settle();
    }
    m.events.length = 0; E.rec.now += 1 / 60;
  }
  return { m, want, mutated, final: hash(m) };
}
const times = (E, name, from) => started(E, name, from).map(s => s.t);
const same = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-9);

// ===== 2. peleas con la configuración real =====
{
  const E = engine();
  E.A.init(Object.assign({}, cfg.audio)); await settle();
  const tot = { jump: 0, land: 0, getup: 0, counter: 0, rs: 0 };
  for (const [p1, p2, seed] of [["tobi", "calavera", 21], ["el_patron", "el_prisionero", 22], ["chimuelo", "gasu_harlequin", 23]]) {
    const s0 = E.rec.started.length, h0 = E.rec.haptic.length;
    const a = await fight(E, p1, p2, seed, true), b = await fight(engine(), p1, p2, seed, false);
    const tag = `${p1} vs ${p2}`;
    ok(a.m.over && a.mutated === 0 && a.final === b.final, `${tag}: termina, no toca el match y la huella es la misma con y sin audio (${a.final.slice(0, 12)})`);
    const got = { jump: times(E, "jump.wav", s0), land: times(E, "land.wav", s0), getup: times(E, "getup.wav", s0), counter: times(E, "counter.wav", s0) };
    for (const k of ["jump", "land", "getup", "counter"]) {
      // el sonido sale en el mismo paso; un salto y su aterrizaje no pueden faltar ni sobrar
      ok(same(got[k], a.want[k]), `${tag}: ${k}.wav suena ${got[k].length} veces, en los mismos pasos que pide el MatchState (${a.want[k].length})`);
      tot[k] += got[k].length;
    }
    const rs = times(E, "roundstart.wav", s0), fi = times(E, "anunciador/fight.wav", s0);
    ok(rs.length === a.want.fight.length && same(rs, fi) && rs.length >= 2, `${tag}: la doble campanada suena junto a cada "Fight!" (${rs.length} rondas)`);
    tot.rs += rs.length;
    const hz = E.rec.haptic.slice(h0).filter(t => ["jump", "land", "getup", "roundstart", "pick"].includes(t));
    ok(hz.length === 0, `${tag}: los sonidos nuevos no vibran` + (hz.length ? " -> " + short(hz) : ""));
  }
  ok(tot.jump > 0 && tot.land > 0 && tot.getup > 0, `en las 3 peleas hubo saltos (${tot.jump}), aterrizajes (${tot.land}) y levantadas (${tot.getup}); counters: ${tot.counter}`);
  ok(E.rec.missing.length === 0 && E.errors.length === 0, `peleas: cero peticiones a archivos inexistentes y consola limpia` + (E.rec.missing.length ? " -> " + short([...new Set(E.rec.missing)]) : "") + (E.errors.length ? " -> " + short(E.errors) : ""));
}

// ===== 3. interruptores y JSON ausente =====
{
  const off = structuredClone(extra); off.movimiento.enabled = false; off.inicioRonda.enabled = false;
  const E = engine({ extraJson: off }); E.A.init(Object.assign({}, cfg.audio)); await settle();
  const a = await fight(E, "tobi", "calavera", 21, true);
  const n = ["jump.wav", "land.wav", "getup.wav", "roundstart.wav"].map(x => started(E, x).length);
  ok(n.every(x => x === 0) && a.want.jump.length > 0 && started(E, "anunciador/fight.wav").length >= 2, `movimiento e inicioRonda en false: callan los 4 (${n.join("/")}) y el "Fight!" sigue`);
  E.A.ambience("patio_verde"); await settle();
  ok(started(E, "ambiente/patio_noche.wav").length === 1, "con esos dos en false el ambiente sigue funcionando");

  const N = engine({ extraJson: null }); N.A.init(Object.assign({}, cfg.audio)); await settle();
  const b = await fight(N, "tobi", "calavera", 21, true);
  N.A.ambience("patio_verde"); await settle();
  ok(same(times(N, "jump.wav"), b.want.jump) && started(N, "roundstart.wav").length >= 2 && started(N, "ambiente/patio_noche.wav").length === 0 && N.A.getExtraStats().configLoaded,
    `sin data/sonidos_extra.json (404): siguen salto (${b.want.jump.length}) y campanada; no hay ambiente`);
  ok(N.rec.missing.every(u => u === "data/sonidos_extra.json") && N.errors.length === 0, "  ese 404 es la única petición fallida y la consola sigue limpia");
}

// ===== 4. sin archivos =====
{
  const hide = ["jump.wav", "land.wav", "getup.wav", "roundstart.wav", "pick.wav"];
  const E = engine({ hide }); E.A.init(Object.assign({}, cfg.audio)); await settle();
  const s0 = E.rec.started.length, o0 = E.rec.osc;
  for (const k of ["jump", "land", "getup", "roundstart"]) E.A.sfx(k);
  ok(E.rec.started.length === s0 && E.rec.osc === o0, "sin archivo, sfx(jump/land/getup/roundstart) no suena nada (ni ruido sintetizado)");
  E.A.sfx("pick");
  const pk = E.rec.started.slice(s0);   // el sintetizado de "ui" = un tono + un golpecito de ruido (búfer sin ruta)
  ok(pk.every(x => x.path === "") && pk.length === 1 && E.rec.osc === o0 + 1, `sin pick.wav, "pick" suena el sintetizado de "ui" (${E.rec.osc - o0} oscilador, ${pk.length} ruido, 0 archivos)`);
  const a = await fight(E, "tobi", "calavera", 21, true);
  ok(a.want.jump.length > 0 && hide.every(h => started(E, h).length === 0) && E.rec.requests.every(u => !hide.some(h => u.endsWith("/" + h))),
    "en pelea tampoco: ni suenan ni se piden archivos que no están en el índice");
  const F = engine(); F.A.init(Object.assign({}, cfg.audio)); await settle();
  const f0 = F.rec.started.length; F.A.sfx("pick");
  ok(started(F, "pick.wav", f0).length === 1, "con su archivo, sfx(\"pick\") toca pick.wav");
}

// ===== 5. ambiente =====
{
  const E = engine(); E.A.init(Object.assign({}, cfg.audio)); await settle();
  // cambio mientras carga: ambience("patio_verde") y enseguida null -> no debe quedar un bucle sonando
  E.A.ambience("patio_verde"); E.A.ambience(null); await settle();
  ok(started(E, "ambiente/patio_noche.wav").length === 0 && !E.A.getExtraStats().ambiente.sounding, "patio_verde y enseguida null (mientras carga): no queda bucle huérfano");
  const r0 = E.rec.ramps.length;
  E.A.ambience("patio_verde"); await settle();
  const st = started(E, "ambiente/patio_noche.wav"), g = extra.ambiente.gain;
  const ramp = E.rec.ramps.slice(r0).find(r => Math.abs(r.v - g) < 1e-9);
  ok(st.length === 1 && st[0].loop === true && ramp && Math.abs(ramp.t - (E.rec.now + extra.ambiente.fadeIn)) < 1e-6,
    `patio_verde: ambiente/patio_noche.wav en bucle, fundido de entrada de ${extra.ambiente.fadeIn} s hasta gain ${g}`);
  E.A.ambience("patio_verde"); await settle();
  ok(started(E, "ambiente/patio_noche.wav").length === 1 && E.rec.stopped[st[0].id] === undefined, "pedir el mismo escenario (revancha) no lo reinicia");
  E.rec.now += 3;
  E.A.ambience("pemex_guadalajara"); await settle();
  const stopT = E.rec.stopped[st[0].id];
  ok(stopT !== undefined && Math.abs(stopT - (E.rec.now + extra.ambiente.fadeOut + 0.02)) < 1e-6 && started(E, "ambiente/patio_noche.wav").length === 1,
    `otro escenario sin ambiente (pemex_guadalajara): se apaga con fundido de ${extra.ambiente.fadeOut} s y no suena otro`);
  E.A.ambience("penal_puente_grande"); await settle();
  const st2 = started(E, "ambiente/patio_noche.wav");
  E.A.ambience(null); await settle();
  ok(st2.length === 2 && E.rec.stopped[st2[1].id] !== undefined && !E.A.getExtraStats().ambiente.sounding, "penal_puente_grande también lo tiene; ambience(null) (fin del combate) lo apaga");
  const sOther = stages.stages.map(s => s.id).filter(id => !(id in extra.ambiente.escenarios));
  const n0 = E.rec.started.length; for (const id of sOther) { E.A.ambience(id); await settle(); }
  ok(E.rec.started.length === n0, `los otros ${sOther.length} escenarios no tienen ambiente`);
  const s = E.A.getExtraStats().ambiente;
  ok(s.starts === 2 && s.stops === 2 && s.failed === 0, `estadísticas del ambiente: ${s.starts} arranques, ${s.stops} paradas, ${s.failed} fallos`);
  ok(E.rec.missing.length === 0 && E.errors.length === 0, "ambiente: cero peticiones a archivos inexistentes y consola limpia");
}

console.log(fails ? `\nPROBLEMAS: ${fails}` : "\nTODO OK");
process.exit(fails ? 1 : 0);
