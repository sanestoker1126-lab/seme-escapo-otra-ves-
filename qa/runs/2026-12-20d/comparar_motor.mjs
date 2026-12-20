// Compara, paso a paso, qué archivos suenan con el motor de audio ANTERIOR y el NUEVO en peleas sin personajes del
// paquete v2 (deberían ser idénticos) y con uno del paquete (deben diferir solo en sus sonidos).
import fs from "node:fs"; import vm from "node:vm";
const [root, oldEngine] = [process.argv[2] + "/", process.argv[3]];
const J = p => JSON.parse(fs.readFileSync(root + p, "utf8"));
const cfg = J("data/config.json"), roster = J("data/roster.json");
const def = id => { const c = roster.characters.find(x => x.id === id); return J(c.dir + c.char); };
function durationOf(p) {
  const b = fs.readFileSync(p);
  if (b.toString("ascii", 0, 4) === "RIFF") { let o = 12, sr = 44100, ba = 2; while (o + 8 <= b.length) { const id = b.toString("ascii", o, o + 4), n = b.readUInt32LE(o + 4); if (id === "fmt ") { sr = b.readUInt32LE(o + 12); ba = b.readUInt16LE(o + 20); } if (id === "data") return n / ba / sr; o += 8 + n + (n & 1); } return 0; }
  let o = 0; while (o < b.length - 4 && !(b[o] === 0xff && (b[o + 1] & 0xe0) === 0xe0)) o++;
  const sr = [44100, 48000, 32000][(b[o + 2] >> 2) & 3], mono = ((b[o + 3] >> 6) & 3) === 3, x = o + 4 + (mono ? 17 : 32);
  const frames = b.readUInt32BE(x + 8), d = x + 141; return (frames * 1152 - ((b[d] << 4) | (b[d + 1] >> 4)) - (((b[d + 1] & 15) << 8) | b[d + 2])) / sr;
}
function make(engineSrc) {
  const rec = { log: [], now: 1, step: 0 };
  const param = (v = 0) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = (e = {}) => Object.assign({ connect() {}, disconnect() {} }, e);
  class AC { constructor() { this.state = "running"; this.destination = node(); this.sampleRate = 44100; } get currentTime() { return rec.now; } resume() { return Promise.resolve(); }
    createGain() { return node({ gain: param(1) }); } createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
    createConvolver() { return node(); } createWaveShaper() { return node(); } createStereoPanner() { return node({ pan: param() }); }
    createBiquadFilter() { return node({ frequency: param(), Q: param(), gain: param() }); } createOscillator() { return node({ frequency: param(), detune: param(), start() {}, stop() {} }); }
    createBuffer(c, l, s) { const d = new Float32Array(l); return { duration: l / s, getChannelData: () => d }; }
    createBufferSource() { const s = node({ playbackRate: param(1), start(t) { if (s.buffer && s.buffer.__path) rec.log.push(rec.step + " " + s.buffer.__path + " " + s.playbackRate.value.toFixed(4) + " " + (t === undefined ? 0 : (t - rec.now)).toFixed(3)); }, stop() {} }); return s; }
    decodeAudioData(ab) { return Promise.resolve({ __path: ab.__path, duration: durationOf(root + ab.__path) }); } }
  const fetchMock = u => { const p = root + String(u).split("?")[0]; if (!fs.existsSync(p)) return Promise.resolve({ ok: false });
    return Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(fs.readFileSync(p, "utf8"))), arrayBuffer: () => Promise.resolve({ __path: String(u).split("?")[0] }) }); };
  const sb = { console: { log() {}, warn() {}, error() {} }, Math, Object, Array, Number, String, Boolean, JSON, Date, Float32Array, WeakSet, Promise, Error, RegExp, Map, Set, AudioContext: AC, fetch: fetchMock, requestAnimationFrame: () => 0 };
  sb.window = sb; vm.createContext(sb);
  for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js"]) vm.runInContext(fs.readFileSync(root + s, "utf8"), sb);
  vm.runInContext(engineSrc, sb);
  return { sb, rec };
}
const settle = async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); };
async function run(engineSrc, a, b, seed) {
  const { sb, rec } = make(engineSrc); const { PGSim, PGAudio, PGAI } = sb;
  PGAudio.init(Object.assign({}, cfg.audio)); await settle();
  const D = [def(a), def(b)], m = PGSim.createMatch(seed, structuredClone(cfg));
  for (let t = 0; t < 60 * 60 * 6 && !m.over; t++) {
    rec.step = t;
    PGSim.step(m, D, [PGAI.decide(m, m.fighters[0], m.fighters[1], 3, D[0]), PGAI.decide(m, m.fighters[1], m.fighters[0], 3, D[1])]);
    if (m.events.length) PGAudio.events(m.events, m, D); PGAudio.watch(m, D); m.events.length = 0; rec.now += 1 / 60; if (t % 30 === 0) await settle();
  }
  return rec.log;
}
const oldSrc = fs.readFileSync(oldEngine, "utf8"), newSrc = fs.readFileSync(root + "engine/pg_audio.js", "utf8");
for (const [a, b, seed] of JSON.parse(process.argv[4])) {
  const A = await run(oldSrc, a, b, seed), B = await run(newSrc, a, b, seed);
  let first = -1; for (let i = 0; i < Math.max(A.length, B.length); i++) if (A[i] !== B[i]) { first = i; break; }
  const onlyNew = B.filter(x => !A.includes(x)), onlyOld = A.filter(x => !B.includes(x));
  console.log(`${a} vs ${b}: antes ${A.length} sonidos, ahora ${B.length}; ${first < 0 ? "IDÉNTICOS" : "primera diferencia en el #" + first + ": antes «" + A[first] + "» ahora «" + B[first] + "»"}`);
  if (first >= 0) { const kinds = s => s.reduce((o, x) => { const k = x.split(" ")[1].replace(/assets\/audio\//, "").replace(/_\d+\.(mp3|wav)$/, "").replace(/\.(mp3|wav)$/, ""); o[k] = (o[k] || 0) + 1; return o; }, {});
    console.log("   solo antes:", JSON.stringify(kinds(onlyOld)).slice(0, 400)); console.log("   solo ahora:", JSON.stringify(kinds(onlyNew)).slice(0, 400)); }
}
