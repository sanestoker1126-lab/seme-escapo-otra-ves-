// Prueba de las voces de personaje y el anunciador (2026-12-20).
// Corre peleas completas IA contra IA (PGAI, determinista) con un WebAudio simulado que sirve los archivos REALES de
// assets/audio y verifica:
//  1. Capa de presentación pura: PGAudio.watch() y PGAudio.events() no cambian el combate (huella SHA-256 del estado
//     igual con y sin audio) ni mutan el match durante la llamada.
//  2. Cada luchador grita con el banco de data/voices.json (hombre / mujer) y salen ataque, dolor y K.O.
//  3. El anunciador dice "Round N", "Fight", "K.O." y "Time over", y los golpes usan muestras con variantes.
//  4. Cero peticiones a archivos inexistentes (todo lo que se pide está en audio-index.json y en disco).
// Uso: node tools/voces_test.mjs
import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";

const root = new URL("..", import.meta.url).pathname;
const J = p => JSON.parse(fs.readFileSync(root + p, "utf8"));
const cfg = J("data/config.json"), roster = J("data/roster.json"), voices = J("data/voices.json");
const def = id => { const c = roster.characters.find(x => x.id === id); return J(c.dir + c.char); };

// --- WebAudio simulado: registra qué archivo suena en cada fuente ---
const rec = { started: [], requests: [], missing: [], now: 1.0 };
function param(v = 0) { return { value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} }; }
function node(extra = {}) { return Object.assign({ connect() {}, disconnect() {} }, extra); }
class MockAudioContext {
  constructor() { this.sampleRate = 44100; this.state = "running"; this.destination = node(); }
  get currentTime() { return rec.now; }
  resume() { return Promise.resolve(); }
  createGain() { return node({ gain: param(1) }); }
  createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
  createConvolver() { return node({ buffer: null }); }
  createWaveShaper() { return node({ curve: null, oversample: "none" }); }
  createStereoPanner() { return node({ pan: param() }); }
  createBiquadFilter() { return node({ type: "lowpass", frequency: param(), Q: param(), gain: param() }); }
  createOscillator() { return node({ type: "sine", frequency: param(), detune: param(), start() {}, stop() {} }); }
  createBuffer(ch, len, sr) { const d = new Float32Array(len); return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: () => d }; }
  createBufferSource() {
    const s = node({ buffer: null, loop: false, playbackRate: param(1), onended: null,
      start(t) { rec.started.push({ path: s.buffer && s.buffer.__path, t, rate: s.playbackRate.value }); }, stop() {} });
    return s;
  }
  decodeAudioData(ab) { return Promise.resolve({ __path: ab.__path, duration: 0.5, numberOfChannels: 1, length: 22050, sampleRate: 44100 }); }
}
function fetchMock(url) {
  const u = String(url).split("?")[0];
  rec.requests.push(u);
  const p = root + u;
  if (!fs.existsSync(p)) { rec.missing.push(u); return Promise.resolve({ ok: false, status: 404, json: () => Promise.reject(new Error("404")) }); }
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(fs.readFileSync(p, "utf8"))), arrayBuffer: () => Promise.resolve({ __path: u }) });
}
const errors = [];
const sb = {
  console: { log: console.log, warn: (...a) => errors.push("warn: " + a.join(" ")), error: (...a) => errors.push("error: " + a.join(" ")) },
  Math, Object, Array, Number, String, Boolean, JSON, Date, Float32Array, WeakSet, Promise, Error, RegExp, Map, Set,
  AudioContext: MockAudioContext, fetch: fetchMock, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}
};
sb.window = sb;
vm.createContext(sb);
for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js", "engine/pg_audio.js"]) {
  vm.runInContext(fs.readFileSync(root + s, "utf8"), sb, { filename: s });
}
const { PGSim, PGAudio, PGAI } = sb;
const settle = async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); };

let fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };
const hash = o => crypto.createHash("sha256").update(JSON.stringify(o)).digest("hex");

PGAudio.init(Object.assign({}, cfg.audio));
await settle();
const vs0 = PGAudio.getVoiceStats();
ok(vs0.configLoaded, "data/voices.json cargado");
ok((vs0.variants.light || 0) >= 1 && (vs0.variants.heavy || 0) >= 1, "variantes de golpe cargadas desde audio-index.json (light " + vs0.variants.light + ", heavy " + vs0.variants.heavy + ")");

// Pelea completa IA vs IA. withAudio=false: mismo combate sin ninguna llamada de audio (para comparar la huella).
async function fight(p1, p2, seed, { withAudio = true, timeOver = false, maxSteps = 60 * 60 * 6 } = {}) {
  const c = structuredClone(cfg);
  const D = [def(p1), def(p2)];
  const m = PGSim.createMatch(seed, c);
  let mutated = 0; const kinds = new Set();
  for (let t = 0; t < maxSteps && !m.over; t++) {
    if (timeOver && m.phase === "fight" && m.timer > 90) m.timer = 90;   // ronda corta para provocar "Time over"
    const i0 = PGAI.decide(m, m.fighters[0], m.fighters[1], 3, D[0]);
    const i1 = PGAI.decide(m, m.fighters[1], m.fighters[0], 3, D[1]);
    PGSim.step(m, D, [i0, i1]);
    for (const e of m.events) kinds.add(e.t);
    if (withAudio) {
      const before = hash(m);
      if (m.events.length) PGAudio.events(m.events, m, D);
      PGAudio.watch(m, D);
      if (hash(m) !== before) mutated++;
      if (t % 30 === 0) await settle();     // deja que terminen las cargas de archivos (como el navegador)
    }
    m.events.length = 0;
    rec.now += 1 / 60;
  }
  return { m, mutated, final: hash(m), kinds };
}

const voiceOf = id => (voices.characters[id] || voices.default).bank;
const pairs = [["tobi", "calavera", 101], ["valentina_niebla", "garravas", 202]];
for (const [p1, p2, seed] of pairs) {
  rec.started.length = 0;
  const before = PGAudio.getVoiceStats();
  const a = await fight(p1, p2, seed, { withAudio: true });
  const b = await fight(p1, p2, seed, { withAudio: false });
  const vs = PGAudio.getVoiceStats();
  const d = k => (vs.byCat[k] || 0) - (before.byCat[k] || 0);
  const da = k => (vs.byAnn[k] || 0) - (before.byAnn[k] || 0);
  ok(a.m.over, `${p1} vs ${p2}: la pelea termina (rondas ${a.m.round}, marcador ${a.m.wins.join("-")})`);
  ok(a.mutated === 0, `${p1} vs ${p2}: watch()/events() no cambian el match durante la llamada (${a.mutated} cambios)`);
  ok(a.final === b.final, `${p1} vs ${p2}: misma huella del combate con y sin audio (${a.final.slice(0, 12)})`);
  ok(d("atk") + d("fuerte") > 0 && d("esp") + d("super") >= 0, `${p1} vs ${p2}: gritos de ataque (atk ${d("atk")}, fuerte ${d("fuerte")}, esp ${d("esp")}, super ${d("super")})`);
  ok(d("dolor") + d("dolor_f") > 0, `${p1} vs ${p2}: voces de dolor (${d("dolor")} + ${d("dolor_f")})`);
  // el K.O. que termina la pelea pide "derrota"; un banco de gritos sin esa frase grita su K.O. de siempre
  ok(d("ko") + d("derrota") > 0, `${p1} vs ${p2}: grito de K.O. (${d("ko")} + ${d("derrota")} al perder la pelea)`);
  const rounds = a.m.round, rN = [1, 2, 3].filter(n => n <= rounds).every(n => da("round" + n) === 1);
  ok(rN && da("fight") === rounds && da("ko") + da("dblko") + da("timeover") >= 1, `${p1} vs ${p2}: anunciador en ${rounds} rondas (round1 ${da("round1")}, round2 ${da("round2")}, round3 ${da("round3")}, fight ${da("fight")}, ko ${da("ko")}, dblko ${da("dblko")}, timeover ${da("timeover")})`);
  const vp = rec.started.map(s => s.path || "").filter(p => p.includes("/voces/"));
  const banks = [voiceOf(p1), voiceOf(p2)];
  const fromBank = bk => vp.filter(p => p.includes("/voces/" + bk + "/")).length;
  const shared = vp.filter(p => p.includes("/voces/comun/")).length;
  const foreign = vp.filter(p => !banks.some(bk => p.includes("/voces/" + bk + "/")) && !p.includes("/voces/comun/"));
  ok(fromBank(banks[0]) > 0 && fromBank(banks[1]) > 0, `${p1} (${banks[0]}) y ${p2} (${banks[1]}) gritan con su propio banco (${fromBank(banks[0])} / ${fromBank(banks[1])}; comunes ${shared})`);
  ok(foreign.length === 0, `${p1} vs ${p2}: ninguna voz de un banco ajeno (${foreign.slice(0, 3).join(", ")})`);
  const hits = rec.started.map(s => s.path || "").filter(p => /assets\/audio\/(light|heavy|head|block|crush|down)(_\d+)?\.wav$/.test(p));
  const distinct = new Set(hits).size;
  // 2026-12-21: antes pedía >= 3 archivos distintos, pero eso dependía de qué golpes trae la pelea (con la barra en cargas
  // estas peleas ya no tienen derribos ni golpes "light": solo cabeza y guardia). Ahora: CADA tipo de golpe que hubo en la
  // pelea sonó con su archivo real, y hubo al menos 2 tipos.
  const HK = ["light", "heavy", "head", "block", "crush", "down"].filter(k => a.kinds.has(k));
  const miss = HK.filter(k => !hits.some(p => new RegExp("/" + k + "(_\\d+)?\\.wav$").test(p)));
  ok(hits.length > 0 && HK.length >= 2 && miss.length === 0, `${p1} vs ${p2}: golpes con muestra real (${hits.length} golpes; tipos ${HK.join("/")}${miss.length ? "; SIN ARCHIVO: " + miss.join(",") : ", todos con su archivo"}; ${distinct} archivos distintos)`);
}

// Ronda por tiempo: "Time over"
{
  const before = PGAudio.getVoiceStats();
  await fight("mateo", "sofi", 303, { withAudio: true, timeOver: true, maxSteps: 60 * 60 });
  const vs = PGAudio.getVoiceStats();
  ok((vs.byAnn.timeover || 0) > (before.byAnn.timeover || 0), `tiempo agotado: el anunciador dice "Time over" (${(vs.byAnn.timeover || 0) - (before.byAnn.timeover || 0)})`);
}

// Doble K.O.: el mismo evento "ko" con match.roundEnd === "double" -> "Double K.O."
{
  const b0 = PGAudio.getVoiceStats().byAnn.dblko || 0;
  PGAudio.events([{ t: "ko" }], { fx: [], fighters: [], roundEnd: "double" }, []);
  ok((PGAudio.getVoiceStats().byAnn.dblko || 0) === b0 + 1, `doble K.O.: el anunciador dice "Double K.O."`);
}

// Todo personaje del roster tiene banco válido y sus archivos existen y están en el índice
{
  const idx = new Set(J("assets/audio/audio-index.json").files);
  const bad = [];
  for (const c of roster.characters) {
    const v = voices.characters[c.id]; if (!v) { bad.push(c.id + ": sin voz"); continue; }
    const bank = voices.banks[v.bank]; if (!bank) { bad.push(c.id + ": banco " + v.bank + " no existe"); continue; }
    for (const cat of ["atk", "fuerte", "esp", "super", "dolor", "dolor_f", "ko", "derrota", "victoria", "burla", "seleccion", "intro"]) for (const p of bank[cat] || []) {
      if (!idx.has(p)) bad.push(p + " fuera de audio-index.json");
      if (!fs.existsSync(root + "assets/audio/" + p)) bad.push(p + " no existe");
    }
    if (!(v.rate >= 0.7 && v.rate <= 1.45)) bad.push(c.id + ": rate fuera de rango " + v.rate);
  }
  ok(bad.length === 0, `los ${roster.characters.length} personajes tienen banco de voz válido y archivos en disco e índice` + (bad.length ? " -> " + bad.slice(0, 4).join("; ") : ""));
}
ok(rec.missing.length === 0, `cero peticiones a archivos inexistentes (${rec.requests.length} peticiones${rec.missing.length ? "; faltan: " + [...new Set(rec.missing)].slice(0, 4).join(", ") : ""})`);
ok(errors.length === 0, `consola limpia (${errors.slice(0, 3).join(" | ")})`);
console.log(fails ? `\nPROBLEMAS: ${fails}` : "\nTODO OK");
process.exit(fails ? 1 : 0);
