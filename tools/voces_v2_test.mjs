// Prueba de las voces y los sonidos de ataque del paquete "Audio v2" del usuario (2026-12-20).
// Peleas completas IA contra IA (PGAI, determinista) de los 8 personajes que tienen voz v2, con un WebAudio simulado que
// sirve los archivos REALES de assets/audio con su DURACIÓN real (leída de la cabecera WAV/MP3), y verifica:
//  1. Datos: los 8 ids usan su banco v2_* (con todas sus frases en disco y en audio-index.json); los 3 asignados por el
//     diseño llevan "TODO: VERIFICAR"; data/sonidos_ataque.json solo nombra muestras que existen.
//  2. Presentación pura: watch()/events() no cambian el match y la huella del combate es la misma con y sin audio.
//  3. Cada luchador habla SOLO con su banco; salen ataque/especial, dolor, K.O. o derrota, y al final la victoria del
//     ganador, que empieza cuando el perdedor terminó de hablar; la burla sale al activar el Modo MAX.
//  4. Reglas de las frases: espaciado mínimo por categoría, una frase larga solo la corta algo más importante (o el dolor
//     a un grito propio) y sin microvariación de tono.
//  5. Sonidos de ataque: cada golpe con la muestra que dicta data/sonidos_ataque.json (codazo, rodillazo, patada, golpe por
//     daño, guardia, lanzamiento, remate de súper) y los eventos sin chispa (agarre, proyectil, especial, súper, K.O.);
//     los personajes sin sonidos propios siguen con el genérico.
//  6. PGAudio.voiceLine(): frase de selección y de presentación (VS), una a la vez, y "Round 1" apaga la de presentación.
//  7. Cero peticiones a archivos inexistentes y consola limpia.
// Lo que NO prueba: que suene bien (nadie lo escuchó aquí) ni el arranque real en un navegador (tools/navegador_humo.mjs).
// Uso: node tools/voces_v2_test.mjs
import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";

const root = new URL("..", import.meta.url).pathname;
const J = p => JSON.parse(fs.readFileSync(root + p, "utf8"));
const cfg = J("data/config.json"), roster = J("data/roster.json"), voices = J("data/voices.json"), atkCfg = J("data/sonidos_ataque.json");
const index = new Set(J("assets/audio/audio-index.json").files);
const def = id => { const c = roster.characters.find(x => x.id === id); return J(c.dir + c.char); };

// --- duración real de un archivo de audio (cabecera; MP3 con su marco Info/LAME) ---
function durationOf(p) {
  const b = fs.readFileSync(p);
  if (b.toString("ascii", 0, 4) === "RIFF") {
    let o = 12, sr = 44100, ba = 2;
    while (o + 8 <= b.length) {
      const id = b.toString("ascii", o, o + 4), n = b.readUInt32LE(o + 4);
      if (id === "fmt ") { sr = b.readUInt32LE(o + 12); ba = b.readUInt16LE(o + 20); }
      if (id === "data") return n / ba / sr;
      o += 8 + n + (n & 1);
    }
    return 0;
  }
  let o = b.toString("ascii", 0, 3) === "ID3" ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0;
  while (o < b.length - 4 && !(b[o] === 0xff && (b[o + 1] & 0xe0) === 0xe0)) o++;
  const srs = [44100, 48000, 32000], sr = srs[(b[o + 2] >> 2) & 3], mono = ((b[o + 3] >> 6) & 3) === 3;
  const x = o + 4 + (mono ? 17 : 32), tag = b.toString("ascii", x, x + 4);
  if (tag !== "Info" && tag !== "Xing") throw new Error("MP3 sin marco Info: " + p);
  const frames = b.readUInt32BE(x + 8), d = x + 141, delay = (b[d] << 4) | (b[d + 1] >> 4), pad = ((b[d + 1] & 15) << 8) | b[d + 2];
  return (frames * 1152 - delay - pad) / sr;
}

// --- WebAudio simulado: qué archivo suena, cuándo, a qué velocidad y cuándo se detiene ---
const rec = { started: [], stopped: {}, requests: [], missing: [], now: 1.0, nid: 0 };
const durCache = {};
const param = (v = 0) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
const node = (extra = {}) => Object.assign({ connect() {}, disconnect() {} }, extra);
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
    const id = ++rec.nid;
    const s = node({ buffer: null, loop: false, playbackRate: param(1), onended: null,
      start(t) { rec.started.push({ id, path: (s.buffer && s.buffer.__path) || "", t: t === undefined ? rec.now : t, rate: s.playbackRate.value, dur: (s.buffer && s.buffer.duration) || 0 }); },
      stop(t) { if (!(id in rec.stopped)) rec.stopped[id] = t === undefined ? rec.now : t; } });
    return s;
  }
  decodeAudioData(ab) {
    const p = root + ab.__path, dur = durCache[p] ?? (durCache[p] = durationOf(p));
    return Promise.resolve({ __path: ab.__path, duration: dur, numberOfChannels: 1, length: Math.round(dur * 44100), sampleRate: 44100 });
  }
}
function fetchMock(url) {
  const u = String(url).split("?")[0], p = root + u;
  rec.requests.push(u);
  if (!fs.existsSync(p)) { rec.missing.push(u); return Promise.resolve({ ok: false, status: 404, json: () => Promise.reject(new Error("404")) }); }
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(JSON.parse(fs.readFileSync(p, "utf8"))), arrayBuffer: () => Promise.resolve({ __path: u }) });
}
const errors = [];
const sb = {
  console: { log() {}, info() {}, warn: (...a) => errors.push("warn: " + a.join(" ")), error: (...a) => errors.push("error: " + a.join(" ")) },
  Math, Object, Array, Number, String, Boolean, JSON, Date, Float32Array, WeakSet, Promise, Error, RegExp, Map, Set,
  AudioContext: MockAudioContext, fetch: fetchMock, requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}
};
sb.window = sb; sb.self = sb;
vm.createContext(sb);
for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js", "engine/pg_audio.js"]) {
  vm.runInContext(fs.readFileSync(root + s, "utf8"), sb, { filename: s });
}
const { PGSim, PGAudio, PGAI } = sb;
const settle = async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); };
let fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };
const hash = o => crypto.createHash("sha256").update(JSON.stringify(o)).digest("hex");
const short = a => a.slice(0, 4).join(" | ") + (a.length > 4 ? ` | … (${a.length})` : "");

// ===== 1. datos =====
const V2 = { el_prisionero: "v2_el_prisionero", el_patron: "v2_el_patron", gasu_harlequin: "v2_el_verde", luchador_v2: "v2_el_de_la_chaqueta",
  chimuelo: "v2_el_naranja", el_dengue: "v2_el_limpiador", marta_tere: "v2_la_santa_muerte", el_aedillo: "v2_el_de_las_vendas" };
const POR_DISENO = ["el_dengue", "marta_tere", "el_aedillo"];
const FRASES = ["fuerte", "esp", "super", "dolor", "dolor_f", "ko", "derrota", "victoria", "burla", "seleccion", "intro"];
{
  const bad = [];
  for (const [id, bk] of Object.entries(V2)) {
    const c = voices.characters[id], b = voices.banks[bk];
    if (!c || c.bank !== bk) { bad.push(`${id}: banco ${c && c.bank} (se esperaba ${bk})`); continue; }
    if (!b || !b.frases || !b.espaciado) { bad.push(`${bk}: sin "frases"/"espaciado"`); continue; }
    if ((b.atk || []).length) bad.push(`${bk}: atk debería ir vacío (no hay grito corto de ataque débil)`);
    for (const cat of FRASES) {
      if (!(b[cat] || []).length) bad.push(`${bk}: sin ${cat}`);
      for (const p of b[cat] || []) { if (!index.has(p)) bad.push(p + " fuera de audio-index.json"); if (!fs.existsSync(root + "assets/audio/" + p)) bad.push(p + " no existe"); }
    }
  }
  ok(bad.length === 0, `los 8 personajes con voz v2 usan su banco con las ${FRASES.length} categorías de frase en disco y en el índice` + (bad.length ? " -> " + short(bad) : ""));
  ok(POR_DISENO.every(id => /TODO: VERIFICAR/.test(voices.characters[id]._nota || "")), `las 3 voces asignadas por el diseño (${POR_DISENO.join(", ")}) llevan "TODO: VERIFICAR"`);
  const names = new Set([...atkCfg.golpe.map(g => g.usa), ...atkCfg.porNombre.map(g => g.usa), ...Object.values(atkCfg.eventos), atkCfg.aire.puno, atkCfg.aire.patada]);
  const missing = [...names].filter(n => !index.has(atkCfg.dir + "/" + n + ".wav") || !fs.existsSync(root + "assets/audio/" + atkCfg.dir + "/" + n + ".wav"));
  ok(missing.length === 0 && names.size >= 15, `data/sonidos_ataque.json: sus ${names.size} muestras existen en assets/audio/${atkCfg.dir}/ y en el índice` + (missing.length ? " -> faltan " + missing.join(", ") : ""));
  const same = JSON.stringify([...atkCfg.personajes].sort()) === JSON.stringify(Object.keys(V2).sort());
  ok(same, `sonidos de ataque propios para los mismos 8 personajes que tienen voz v2 (${atkCfg.personajes.length})`);
}

PGAudio.init(Object.assign({}, cfg.audio));
await settle();

// ===== 2-5. peleas =====
const PRIO = { atk: 1, fuerte: 2, dolor: 2, esp: 3, dolor_f: 3, burla: 4, super: 5, ko: 6, derrota: 6, victoria: 6 };
const PAIN = new Set(["dolor", "dolor_f", "ko", "derrota"]), FINAL = new Set(["ko", "derrota", "victoria"]);
const catOf = p => { const m = /\/([a-z_]+?)_\d+\.mp3$/.exec(p); return m ? m[1] : null; };
const bankOfPath = p => { const m = /voces\/([a-z0-9_]+)\//.exec(p); return m ? m[1] : null; };

async function fight(p1, p2, seed, { withAudio = true, timeOver = 0, maxSteps = 60 * 60 * 6 } = {}) {
  const D = [def(p1), def(p2)], m = PGSim.createMatch(seed, structuredClone(cfg));
  let mutated = 0, maxact = [0, 0];
  for (let t = 0; t < maxSteps && !m.over; t++) {
    if (timeOver && m.phase === "fight" && m.timer > timeOver) m.timer = timeOver;   // rondas cortas: se acaban por tiempo
    const i0 = PGAI.decide(m, m.fighters[0], m.fighters[1], 3, D[0]);
    const i1 = PGAI.decide(m, m.fighters[1], m.fighters[0], 3, D[1]);
    const st0 = m.fighters.map(f => f.state);
    PGSim.step(m, D, [i0, i1]);
    m.fighters.forEach((f, i) => { if (f.state === "MAXACT" && st0[i] !== "MAXACT") maxact[i]++; });
    if (withAudio) {
      const before = hash(m);
      if (m.events.length) PGAudio.events(m.events, m, D);
      PGAudio.watch(m, D);
      if (hash(m) !== before) mutated++;
      if (t % 30 === 0) await settle();
    }
    m.events.length = 0;
    rec.now += 1 / 60;
  }
  // los pasos de K.O. siguen después de match.over (la pose del ganador): se corren como hace el juego hasta el resultado
  for (let k = 0; k < 200 && m.phase === "ko" && m.phaseT > 0; k++) {
    PGSim.step(m, D, [{}, {}]);
    if (withAudio) { if (m.events.length) PGAudio.events(m.events, m, D); PGAudio.watch(m, D); }
    m.events.length = 0; rec.now += 1 / 60;
  }
  return { m, mutated, maxact, final: hash(m) };
}

const pairs = [["el_prisionero", "el_patron", 11], ["gasu_harlequin", "luchador_v2", 12], ["chimuelo", "el_dengue", 13], ["marta_tere", "el_aedillo", 14]];
const atkBad = [], atkKeys = {}, atkEv = {};
let heldTotal = 0;
for (const [p1, p2, seed] of pairs) {
  const s0 = rec.started.length, l0 = PGAudio.getAtkStats().log.length, v0 = PGAudio.getVoiceStats();
  const a = await fight(p1, p2, seed, { withAudio: true });
  const b = await fight(p1, p2, seed, { withAudio: false });
  const tag = `${p1} vs ${p2}`;
  ok(a.m.over && a.mutated === 0 && a.final === b.final, `${tag}: termina (marcador ${a.m.wins.join("-")}), no toca el match y la huella es la misma con y sin audio (${a.final.slice(0, 12)})`);
  const all = rec.started.slice(s0), vox = all.filter(s => s.path.includes("/voces/"));
  const ids = [p1, p2], banks = ids.map(id => V2[id]);
  const foreign = vox.filter(s => !banks.includes(bankOfPath(s.path)));
  ok(foreign.length === 0 && banks.every(bk => vox.some(s => bankOfPath(s.path) === bk)), `${tag}: cada uno habla solo con su banco (${banks.map(bk => bk + " " + vox.filter(s => bankOfPath(s.path) === bk).length).join(", ")})` + (foreign.length ? " -> ajenas: " + short(foreign.map(s => s.path)) : ""));
  const by = side => vox.filter(s => bankOfPath(s.path) === banks[side]).map(s => Object.assign({ cat: catOf(s.path) }, s));
  const cats = [0, 1].map(side => by(side).reduce((o, s) => (o[s.cat] = (o[s.cat] || 0) + 1, o), {}));
  ok([0, 1].every(s => (cats[s].fuerte || 0) + (cats[s].esp || 0) > 0 && (cats[s].dolor || 0) + (cats[s].dolor_f || 0) > 0),
    `${tag}: los dos gritan al atacar y al recibir (${ids.map((id, s) => id + " " + JSON.stringify(cats[s])).join(" · ")})`);
  // final: derrota del perdedor (o K.O. si empató) y victoria del ganador cuando el perdedor ya terminó
  const w = a.m.winner;
  if (w === 0 || w === 1) {
    const lose = by(1 - w).filter(s => s.cat === "derrota"), win = by(w).filter(s => s.cat === "victoria");
    const lastL = by(1 - w).filter(s => s.t <= (win[0] ? win[0].t : Infinity)).pop();
    const after = win.length === 1 && lastL && win[0].t >= lastL.t + lastL.dur - 0.05 - 1e-9;
    const capped = win.length === 1 && lastL && win[0].t - lastL.t >= 2.5;   // espera máxima
    ok(lose.length === 1 && win.length === 1 && (after || capped),
      `${tag}: ${ids[1 - w]} dice su derrota y ${ids[w]} su victoria al terminar (${lose.length} / ${win.length}; la victoria empieza ${win[0] && lastL ? (win[0].t - (lastL.t + lastL.dur)).toFixed(2) : "?"} s después de que el perdedor calla)`);
  } else ok(false, `${tag}: la pelea terminó sin ganador (winner ${w}): elige otra semilla para probar derrota/victoria`);
  // burla en cada activación del Modo MAX (respetando su espaciado)
  [0, 1].forEach(s => { if (a.maxact[s]) ok((cats[s].burla || 0) >= 1 && (cats[s].burla || 0) <= a.maxact[s], `${tag}: ${ids[s]} se burla al activar el Modo MAX (${cats[s].burla || 0} de ${a.maxact[s]} activaciones)`); });
  // reglas de frase: espaciado, prioridad de las largas, sin microvariación
  const badSp = [], badCut = [], badRate = [];
  for (const s of [0, 1]) {
    const L = by(s), esp = voices.banks[banks[s]].espaciado;
    for (const [cat, steps] of Object.entries(esp)) {
      const ts = L.filter(x => x.cat === cat).map(x => x.t);
      for (let i = 1; i < ts.length; i++) if (ts[i] - ts[i - 1] < steps / 60 - 1e-6) badSp.push(`${ids[s]} ${cat} ${(ts[i] - ts[i - 1]).toFixed(2)} s < ${(steps / 60).toFixed(2)} s`);
    }
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const A = L[i], B = L[j];
      if (B.t >= A.t + A.dur - 0.05) continue;
      const okCut = FINAL.has(B.cat) || (A.dur > 0.9 ? (PRIO[B.cat] > PRIO[A.cat] || (PAIN.has(B.cat) && !PAIN.has(A.cat))) : !FINAL.has(A.cat));
      if (!okCut) badCut.push(`${ids[s]}: ${B.cat} cortó ${A.cat} (${A.dur.toFixed(2)} s)`);
      break;   // la primera voz que se encima es la que la calla; las siguientes ya no cortan a esta (2026-12-22c: contaba una burla callada antes por el dolor)
    }
    for (const x of L) if (Math.abs(x.rate - 1) > 1e-9) badRate.push(`${x.path} a ${x.rate}`);
  }
  ok(badSp.length === 0, `${tag}: espaciado de las frases respetado (${Object.entries(voices.banks[banks[0]].espaciado).map(([k, v]) => k + " " + v / 60 + " s").join(", ")})` + (badSp.length ? " -> " + short(badSp) : ""));
  ok(badCut.length === 0, `${tag}: ninguna frase larga cortada por algo menos importante` + (badCut.length ? " -> " + short(badCut) : ""));
  ok(badRate.length === 0, `${tag}: frases sin microvariación de tono (velocidad 1)` + (badRate.length ? " -> " + short(badRate) : ""));
  heldTotal += PGAudio.getVoiceStats().heldByLong - v0.heldByLong;
  // sonidos de ataque de esta pelea: solo de estos dos y de los tipos esperados
  for (const e of PGAudio.getAtkStats().log.slice(l0)) {
    atkKeys[e.k] = (atkKeys[e.k] || 0) + 1; atkEv[e.ev] = (atkEv[e.ev] || 0) + 1;
    if (!ids.includes(e.id)) atkBad.push(`${tag}: ${e.k} de ${e.id}`);
  }
}
ok(heldTotal > 0, `la prioridad de frase larga actuó (${heldTotal} voces retenidas para no cortar una frase)`);
ok(atkBad.length === 0 && ["aire", "golpe", "guardia", "especial"].every(k => atkEv[k] > 0),
  `sonidos de ataque propios en las 4 peleas: ${JSON.stringify(atkEv)} · ${JSON.stringify(atkKeys)}` + (atkBad.length ? " -> " + short(atkBad) : ""));

// tiempo agotado: el perdedor con frase de derrota la dice aunque no haya K.O.
{
  // primera semilla (21..40) cuya pelea, con rondas de 4 s, termina por tiempo con ganador
  let s0 = 0, r = null, w = -1, seed = 21;
  for (; seed <= 40; seed++) {
    s0 = rec.started.length;
    r = await fight("el_patron", "el_prisionero", seed, { withAudio: true, timeOver: 240, maxSteps: 60 * 60 * 3 });
    w = r.m.winner;
    if (r.m.over && (w === 0 || w === 1) && r.m.roundEnd === "time") break;
  }
  if (seed <= 40) {
    const L = rec.started.slice(s0).filter(s => s.path.includes("/voces/"));
    const loserBank = V2[["el_patron", "el_prisionero"][1 - w]], winBank = V2[["el_patron", "el_prisionero"][w]];
    const d = L.filter(s => bankOfPath(s.path) === loserBank && catOf(s.path) === "derrota").length, v = L.filter(s => bankOfPath(s.path) === winBank && catOf(s.path) === "victoria").length;
    ok(d === 1 && v === 1, `tiempo agotado (semilla ${seed}, ${r.m.wins.join("-")}): el perdedor dice su derrota sin K.O. (${d}) y el ganador su victoria (${v})`);
  } else ok(false, "tiempo agotado: ninguna semilla de 21 a 40 terminó por tiempo con ganador");
}

// ===== 5. sonidos de ataque: regla por golpe y eventos sin chispa =====
{
  const D = [def("el_patron"), def("el_prisionero")], m = PGSim.createMatch(5, structuredClone(cfg));
  PGAudio.watch(m, D); await settle();                     // precarga (como al empezar una pelea)
  const last = () => { const L = PGAudio.getAtkStats().log; return L.length ? L[L.length - 1] : null; };
  const probe = (kind, meta) => { const n0 = PGAudio.getAtkStats().log.length; PGAudio.impact(kind, Object.assign({ kind, pan: 0, combo: 1 }, meta)); return PGAudio.getAtkStats().log.length > n0 ? last().k : null; };
  const cases = [
    ["el_patron heavy_punch «Codo giratorio»", "head", { charId: "el_patron", moveName: "heavy_punch", moveLabel: "Codo giratorio", dmg: 20 }, "codazo"],
    ["el_patron j_punch «Rodilla voladora»", "head", { charId: "el_patron", moveName: "j_punch", moveLabel: "Rodilla voladora", dmg: 12 }, "rodillazo"],
    ["el_patron kick «Teep patada frontal»", "light", { charId: "el_patron", moveName: "kick", moveLabel: "Teep patada frontal", dmg: 16 }, "patada"],
    ["el_prisionero heavy_punch «Cabezazo» (20)", "heavy", { charId: "el_prisionero", moveName: "heavy_punch", moveLabel: "Cabezazo", dmg: 20 }, "golpe_fuerte"],
    ["el_prisionero c_punch «Golpe al suelo» (10)", "light", { charId: "el_prisionero", moveName: "c_punch", moveLabel: "Golpe al suelo", dmg: 10 }, "golpe_ligero"],
    ["el_prisionero seq_1 (16)", "head", { charId: "el_prisionero", moveName: "seq_1", moveLabel: "Secuencia I", dmg: 16 }, "golpe_medio"],
    ["el_prisionero seq_3 remate (13)", "head", { charId: "el_prisionero", moveName: "seq_3", moveLabel: "Secuencia III (remate)", dmg: 13, isFinal: true }, "golpe_medio"],
    ["el_prisionero súper, golpe intermedio", "super", { charId: "el_prisionero", moveName: "impacto_final", moveLabel: "Terremoto final", dmg: 8, isSuper: true }, "golpe_medio"],
    ["el_prisionero súper, remate", "super", { charId: "el_prisionero", moveName: "impacto_final", moveLabel: "Terremoto final", dmg: 8, isSuper: true, isFinal: true }, "explosion_especial"],
    ["guardia de un golpe normal (12)", "block", { charId: "el_patron", moveName: "punch", moveLabel: "Jab / codo corto", dmg: 12, isBlock: true }, "bloqueo"],
    ["guardia de un especial", "block", { charId: "el_patron", moveName: "barrida", moveLabel: "Pisotón", dmg: 18, isBlock: true, isSpecialMove: true }, "impacto_guardia"],
    ["lanzamiento de un agarre (chispa «grab»)", "heavy", { charId: "el_prisionero", moveName: "", dmg: 0, fxKind: "grab" }, "caida_suelo"],
    ["tobi (sin sonidos propios)", "head", { charId: "tobi", moveName: "heavy_punch", moveLabel: "Codo giratorio", dmg: 20 }, null]
  ];
  const badC = cases.filter(([, kind, meta, want]) => probe(kind, meta) !== want).map(([n, kind, meta, want]) => `${n}: ${probe(kind, meta)} (se esperaba ${want})`);
  ok(badC.length === 0, `regla de muestra por golpe en ${cases.length} casos (codazo, rodillazo, patada, escalones por daño, remate, súper, guardia, lanzamiento, personaje sin sonidos)` + (badC.length ? " -> " + short(badC) : ""));
  // eventos sin chispa con el estado que deja el simulador
  const ev = (setup, list, want) => {
    const mm = PGSim.createMatch(5, structuredClone(cfg)); mm.fx.length = 0; setup(mm);
    const n0 = PGAudio.getAtkStats().log.length; PGAudio.events(list, mm, D);
    const got = PGAudio.getAtkStats().log.slice(n0).map(e => e.k + "@" + e.id);
    return want === null ? got.length === 0 : (got.length === 1 && got[0] === want);
  };
  const st = (mm, s, state, frame) => { mm.fighters[s].state = state; mm.fighters[s].stateFrame = frame; };
  const evCases = [
    ["activación de súper de el_prisionero", mm => st(mm, 1, "SUPER", 0), [{ t: "super" }], "dm_super@el_prisionero"],
    ["activación del Modo MAX (conserva su sonido)", mm => st(mm, 1, "MAXACT", 0), [{ t: "super" }], null],
    ["arranque de agarre de el_patron", mm => { st(mm, 0, "THROW", 0); st(mm, 1, "THROWN", 0); }, [{ t: "heavy" }], "agarre@el_patron"],
    ["proyectil de el_prisionero", mm => { mm.projectiles.push({ owner: 1, x: 500, cool: 0, hitEvery: 0 }); }, [{ t: "energy" }], "proyectil@el_prisionero"],
    ["arranque de especial de el_patron", mm => st(mm, 0, "SPECIAL", 0), [{ t: "special_angelic" }], "especial@el_patron"],
    ["K.O. que da el_prisionero", mm => { mm.roundWinner = 1; }, [{ t: "ko" }], "ko@el_prisionero"]
  ];
  const badE = evCases.filter(([, setup, list, want]) => !ev(setup, list, want)).map(([n]) => n);
  ok(badE.length === 0, `eventos sin chispa con el sonido del atacante (${evCases.length} casos: súper, Modo MAX, agarre, proyectil, especial, K.O.)` + (badE.length ? " -> fallan: " + badE.join("; ") : ""));
  const D2 = [def("tobi"), def("calavera")], mm = PGSim.createMatch(5, structuredClone(cfg)); mm.fx.length = 0; st(mm, 1, "SUPER", 0);
  const n0 = PGAudio.getAtkStats().log.length; PGAudio.events([{ t: "super" }, { t: "special_angelic" }, { t: "ko" }], mm, D2);
  ok(PGAudio.getAtkStats().log.length === n0, "los mismos eventos de personajes sin sonidos propios (tobi, calavera) suenan como antes");
}

// ===== 6. frases fuera del combate =====
{
  const lineAt = () => rec.started.filter(s => /seleccion_\d+\.mp3$|intro_\d+\.mp3$/.test(s.path));
  const n0 = lineAt().length, l0 = PGAudio.getVoiceStats().lines;
  PGAudio.voiceLine(["el_patron"], "seleccion"); await settle();
  const sel = lineAt().slice(n0);
  ok(sel.length === 1 && sel[0].path === "assets/audio/" + voices.banks.v2_el_patron.seleccion[0], `selección: El Patrón dice su frase (${sel.map(s => s.path.split("audio/")[1]).join(",")})`);
  PGAudio.voiceLine(["tobi", "el_prisionero"], "intro"); await settle();
  const intro = lineAt().slice(n0 + 1);
  ok(intro.length === 1 && intro[0].path.includes("v2_el_prisionero/intro_") && sel[0] && rec.stopped[sel[0].id] !== undefined,
    `VS: Tobi no tiene frase de presentación, la dice el rival (${intro.map(s => s.path.split("audio/")[1]).join(",")}) y corta la anterior`);
  PGAudio.voiceLine(["tobi", "calavera"], "intro"); await settle();
  ok(lineAt().length === n0 + 2 && PGAudio.getVoiceStats().lines === l0 + 2, "VS sin frases de presentación (tobi, calavera): calla");
  // "Round 1" apaga la presentación si todavía suena
  rec.now += 0.2;
  PGAudio.voiceLine(["el_patron"], "intro"); await settle();
  const it = lineAt().pop();
  const D = [def("el_patron"), def("tobi")], m = PGSim.createMatch(9, structuredClone(cfg)), a0 = PGAudio.getVoiceStats().byAnn.round1 || 0;
  let k = 0;
  for (; k < 600 && (PGAudio.getVoiceStats().byAnn.round1 || 0) === a0; k++) { PGSim.step(m, D, [{}, {}]); PGAudio.watch(m, D); m.events.length = 0; rec.now += 1 / 60; if (k % 30 === 0) await settle(); }
  const stopT = rec.stopped[it.id];
  ok((PGAudio.getVoiceStats().byAnn.round1 || 0) === a0 + 1 && stopT !== undefined && stopT < it.t + it.dur,
    `"Round 1" apaga la frase de presentación que aún sonaba (empezó ${it.t.toFixed(2)} s, dura ${it.dur.toFixed(2)} s, se apaga en ${stopT === undefined ? "nunca" : stopT.toFixed(2)})`);
}

ok(rec.missing.length === 0, `cero peticiones a archivos inexistentes (${rec.requests.length} peticiones)` + (rec.missing.length ? ": " + [...new Set(rec.missing)].slice(0, 4).join(", ") : ""));
ok(errors.length === 0, "consola limpia" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
console.log(fails ? `\nPROBLEMAS: ${fails}` : "\nTODO OK");
process.exit(fails ? 1 : 0);
