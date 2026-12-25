// Prueba "chispa + sonido por golpe" (2026-12-20). Peleas completas IA contra IA (PGAI, determinista) de TODOS los
// jugables, con un WebAudio simulado que sirve los archivos REALES de assets/audio. En CADA paso de simulación:
//  1. Todo paso en que un luchador pierde vida trae, en ese mismo paso, una chispa de golpe (match.fx t:"hit") y un
//     evento de sonido de golpe (light/heavy/head/super/block/crush).
//  2. Toda chispa de golpe tiene su sonido en el mismo paso (las de bloqueo con "block"; las demás con un golpe), y al
//     revés: todo sonido de golpe tiene su chispa (salvo el agarre en el instante de agarrar, que en KOF no echa chispa, y la
//     ACTIVACIÓN del súper, que es fanfarria y no golpe).
//  3. La chispa se puede DIBUJAR: el sprite sale de fx_library.json con la misma regla que PGRenderer._fxAnim
//     (anim propia del movimiento o hitsparks[tipo]); el bloqueo y el choque son destellos procedurales de PGFx.
//  4. Cada evento de golpe hace sonar en ese paso una MUESTRA real de su tipo (light_*.wav, heavy_*.wav, head.wav,
//     block.wav, crush_*.wav), que empieza en el instante actual del contexto (sin retraso).
//     El impacto de súper no tiene archivo propio: se informa cuántos quedan solo con el sintetizador.
//     Los personajes de data/sonidos_ataque.json usan SU muestra (assets/audio/golpes_v2/*.wav) en lugar de la genérica:
//     en todo paso con un solo atacante posible se exige la del atacante si es uno de ellos, y la genérica si no lo es.
// Lo que NO prueba: que suene bien (nadie lo escuchó aquí) ni el dibujo de las partículas de PGFx (eso lo cubre
// tools/impact_vfx_test.mjs con su arnés de PixiJS).
// Uso: node tools/chispa_sonido_test.mjs [--rapido]
import fs from "node:fs";
import vm from "node:vm";

const root = new URL("..", import.meta.url).pathname;
const J = p => JSON.parse(fs.readFileSync(root + p, "utf8"));
const cfg = J("data/config.json"), roster = J("data/roster.json"), fxLib = J("data/fx_library.json");
const hiddenFx = J("data/hidden_particle_fx.json");
const RAPIDO = process.argv.includes("--rapido");
const def = id => {
  const c = roster.characters.find(x => x.id === id), d = J(c.dir + c.char);
  const own = hiddenFx.characters && hiddenFx.characters[id];
  d.hiddenParticles = own ? Object.assign({}, hiddenFx.defaults || {}, own) : null;
  return d;
};

// --- WebAudio simulado: registra qué archivo suena en cada fuente y cuándo ---
const rec = { started: [], requests: [], missing: [], now: 1.0 };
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
    const s = node({ buffer: null, loop: false, playbackRate: param(1), onended: null,
      start(t) { rec.started.push({ path: (s.buffer && s.buffer.__path) || "", t: t === undefined ? rec.now : t }); }, stop() {} });
    return s;
  }
  decodeAudioData(ab) { return Promise.resolve({ __path: ab.__path, duration: 0.5, numberOfChannels: 1, length: 22050, sampleRate: 44100 }); }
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

// misma regla que PGRenderer._fxAnim: anim declarada por el movimiento o la del hitspark por TIPO
const spriteOf = fx => {
  if (fx.anim && fxLib.anims[fx.anim]) return fx.anim;
  const hs = fxLib.hitsparks[fx.kind];
  return hs && hs.anim && fxLib.anims[hs.anim] ? hs.anim : null;
};
const PROCEDURAL = new Set(["block", "clash"]);          // destellos de PGFx sin sprite (fx_library: hitsparks.block = null)
const SAMPLE = { light: /\/light(_\d+)?\.wav$/, heavy: /\/heavy(_\d+)?\.wav$/, head: /\/head\.wav$/, block: /\/block\.wav$/, crush: /\/crush(_\d+)?\.wav$/ };
const atkCfg = J("data/sonidos_ataque.json"), PACK = new Set(atkCfg.personajes);
const ATK_RE = new RegExp("/" + atkCfg.dir + "/[a-z_]+\\.wav$");
// muestras que puede usar un golpe que CONECTA (o se bloquea) de un personaje con sonidos propios
const ATK_HIT = new Set([...atkCfg.golpe.map(g => g.usa), ...atkCfg.porNombre.map(r => r.usa),
  atkCfg.eventos.bloqueo, atkCfg.eventos.bloqueoFuerte, atkCfg.eventos.lanzamiento, atkCfg.eventos.superFinal, atkCfg.eventos.agarre]);
const HIT_EV = new Set(["light", "heavy", "head", "super", "block", "crush"]);

PGAudio.init(Object.assign({}, cfg.audio));
await settle();
const missingSamples = Object.keys(SAMPLE).filter(k => !PGAudio.getBuffer(k));
ok(missingSamples.length === 0, "muestras de golpe cargadas desde audio-index.json antes de pelear" + (missingSamples.length ? ": faltan " + missingSamples.join(", ") : ""));

const T = { steps: 0, dmgSteps: 0, sparks: 0, sparkKinds: {}, sprites: {}, procedural: 0, ev: {}, samples: {}, superSynth: 0, grabStarts: 0,
  atk: 0, atkKeys: {}, atkChecked: 0, genericChecked: 0, atkFallback: 0, propias: {} };
const bad = { dmgNoSpark: [], dmgNoSound: [], sparkNoSound: [], soundNoSpark: [], noSprite: [], evNoSample: [], late: [], wrongAtk: [], foreignAtk: [] };
const note = (arr, s) => { if (arr.length < 6) arr.push(s); else arr.push(null); };

async function fight(p1, p2, seed, maxSteps) {
  const D = [def(p1), def(p2)], m = PGSim.createMatch(seed, structuredClone(cfg)), seen = new WeakSet();
  for (const fx of m.fx) seen.add(fx);
  for (let t = 0; t < maxSteps && !m.over; t++) {
    const hp0 = m.fighters.map(f => f.hp), st0 = m.fighters.map(f => f.state), round0 = m.round;
    const i0 = PGAI.decide(m, m.fighters[0], m.fighters[1], 3, D[0]);
    const i1 = PGAI.decide(m, m.fighters[1], m.fighters[0], 3, D[1]);
    PGSim.step(m, D, [i0, i1]);
    T.steps++;
    const where = `${p1} vs ${p2} paso ${t}`;
    const sparks = m.fx.filter(fx => fx && fx.t === "hit" && fx.kind !== "fizzle" && !seen.has(fx));
    for (const fx of m.fx) if (fx) seen.add(fx);
    const evs = m.events.map(e => e && e.t).filter(Boolean);
    const hitEvs = evs.filter(e => HIT_EV.has(e));
    const dmg = m.round === round0 && m.fighters.some((f, i) => f.hp < hp0[i]);
    // agarre que empieza: THROWN; o los dos se agarran en el mismo paso y se zafan ahí mismo (TECH sin haber pasado por THROWN, 13.ª)
    const alAgarrar = m.fighters.filter((f, i) => f.state === "THROWN" && st0[i] !== "THROWN").length, zafan = m.fighters.every((f, i) => f.state === "TECH" && st0[i] !== "TECH" && st0[i] !== "THROWN" && st0[i] !== "THROW") ? 1 : 0;
    const grabStarts = alAgarrar + zafan;
    T.grabStarts += grabStarts;
    // 1) daño => chispa + sonido en el mismo paso
    if (dmg) {
      T.dmgSteps++;
      if (!sparks.length) note(bad.dmgNoSpark, `${where} (eventos ${evs.join(",") || "ninguno"})`);
      if (!hitEvs.length) note(bad.dmgNoSound, `${where} (eventos ${evs.join(",") || "ninguno"})`);
    }
    // 2) chispa => sonido; 3) chispa dibujable
    // el choque de dos proyectiles (clash) no es un golpe: suena con el evento "block" del motor (pg_sim stepProjectiles)
    const blockSparks = sparks.filter(fx => fx.kind === "block" || fx.kind === "clash").length, hitSparks = sparks.length - blockSparks;
    const blockEvs = hitEvs.filter(e => e === "block").length, strikeEvs = hitEvs.length - blockEvs;
    if (blockSparks > blockEvs || (hitSparks > 0 && strikeEvs === 0)) note(bad.sparkNoSound, `${where} (chispas ${sparks.map(f => f.kind).join(",")} · eventos ${evs.join(",")})`);
    const superHits = Math.min(sparks.filter(fx => fx.kind === "super").length, hitEvs.filter(e => e === "super").length);
    const strikesNeedingSpark = hitEvs.filter(e => e === "light" || e === "heavy" || e === "head" || e === "crush").length + superHits - grabStarts;
    if (blockEvs > blockSparks || strikesNeedingSpark > hitSparks) note(bad.soundNoSpark, `${where} (eventos ${evs.join(",")} · chispas ${sparks.map(f => f.kind).join(",") || "ninguna"})`);
    for (const fx of sparks) {
      T.sparks++; T.sparkKinds[fx.kind] = (T.sparkKinds[fx.kind] || 0) + 1;
      if (PROCEDURAL.has(fx.kind)) { T.procedural++; continue; }
      const a = spriteOf(fx);
      if (!a) note(bad.noSprite, `${where}: chispa "${fx.kind}" anim ${fx.anim || "(ninguna)"}`);
      else T.sprites[a] = (T.sprites[a] || 0) + 1;
    }
    // 4) sonido real por evento, en este instante
    const n0 = rec.started.length, l0 = PGAudio.getAtkStats().log.length;
    if (m.events.length) PGAudio.events(m.events, m, D);
    PGAudio.watch(m, D);
    const now = rec.started.slice(n0);
    const atkNow = PGAudio.getAtkStats().log.slice(l0);
    // muestras propias de un golpe que conecta (o se bloquea): cuentan como la muestra real de ese evento
    const atkHits = atkNow.filter(a => a.ev === "golpe" || a.ev === "guardia" || a.ev === "agarre");
    for (const a of atkNow) { T.atk++; T.atkKeys[a.k] = (T.atkKeys[a.k] || 0) + 1;
      if (!PACK.has(a.id) || !D.some(d => d.id === a.id)) note(bad.foreignAtk, `${where}: ${a.k} (${a.ev}) de "${a.id}"`); }
    const superImpacts = sparks.filter(fx => fx.kind === "super").length;
    for (const e of hitEvs) T.ev[e] = (T.ev[e] || 0) + 1;
    let spareAtk = atkHits.length;
    for (const k of Object.keys(SAMPLE)) {
      const want = hitEvs.filter(e => e === k).length, got = now.filter(s => SAMPLE[k].test(s.path)).length;
      T.samples[k] = (T.samples[k] || 0) + got;
      const use = Math.min(spareAtk, Math.max(0, want - got)); spareAtk -= use; T.propias[k] = (T.propias[k] || 0) + use;
      if (got + use < want) note(bad.evNoSample, `${where}: ${want} "${k}" y suenan ${got} muestras (${now.map(s => s.path.split("/").pop()).join(",") || "nada"})`);
    }
    // ¿la muestra es la del ATACANTE? Solo en pasos sin duda: un único luchador perdió vida y nadie más golpeó
    const hurt = m.fighters.map((f, i) => f.hp < hp0[i]);
    if (dmg && hurt.filter(Boolean).length === 1 && hitEvs.filter(e => e !== "super").length === 1 && t > 120) {
      const attId = D[hurt[0] ? 1 : 0].id, genericNow = now.filter(s => Object.values(SAMPLE).some(r => r.test(s.path))).length;
      const mine = atkHits.filter(a => a.id === attId);
      if (PACK.has(attId)) {
        T.atkChecked++;
        if (!mine.length && genericNow) T.atkFallback++;     // su muestra aún no cargaba: sonó la genérica (se informa)
        else if (!mine.length || !mine.every(a => ATK_HIT.has(a.k))) note(bad.wrongAtk, `${where}: golpe de ${attId} sin su muestra (${now.map(s => s.path.split("/").pop()).join(",") || "nada"})`);
      } else {
        T.genericChecked++;
        if (mine.length || !genericNow) note(bad.wrongAtk, `${where}: golpe de ${attId} (sin sonidos propios) suena ${now.map(s => s.path.split("/").pop()).join(",") || "nada"}`);
      }
    }
    T.superSynth += Math.max(0, Math.min(superImpacts, hitEvs.filter(e => e === "super").length) - atkHits.filter(a => a.ev === "golpe").length);
    for (const s of now) if ((Object.values(SAMPLE).some(r => r.test(s.path)) || ATK_RE.test(s.path)) && !(s.t >= rec.now - 1e-9 && s.t <= rec.now + 0.02)) note(bad.late, `${where}: ${s.path} empieza en ${s.t.toFixed(3)} (ahora ${rec.now.toFixed(3)})`);
    m.events.length = 0;
    rec.now += 1 / 60;
    if (t % 30 === 0) await settle();
  }
  return m;
}

const ids = roster.characters.filter(c => c.status === "playable").map(c => c.id);
const pairs = [];
for (let i = 0; i < ids.length; i += 2) pairs.push([ids[i], ids[i + 1] || ids[0], 500 + i]);
// --rapido: las 4 primeras parejas + la primera con UN personaje de sonidos propios y la primera con DOS
const nPack = p => p.slice(0, 2).filter(id => PACK.has(id)).length;
const list = RAPIDO ? [...pairs.slice(0, 4), pairs.find(p => nPack(p) === 1), pairs.find(p => nPack(p) === 2)].filter(Boolean) : pairs;
const t0 = Date.now();
let ended = 0;
// tope = la pelea más larga posible por reglas (4 rondas a tiempo agotado ≈ 411 s; antes 5 min, que no alcanzaba si todas las
// rondas llegan al tiempo: pasó con la barra en cargas de 2026-12-21, menos especiales = más rondas a tiempo)
for (const [a, b, seed] of list) { const m = await fight(a, b, seed, 60 * 60 * 7); if (m.over) ended++; else console.log(`  sin terminar: ${a} vs ${b} (ronda ${m.round}, fase ${m.phase})`); }
ok(ended === list.length, `${list.length} peleas IA vs IA terminadas (${new Set(list.flatMap(p => p.slice(0, 2))).size} luchadores, ${T.steps} pasos, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);

const fmt = (arr) => arr.filter(Boolean).join(" | ") + (arr.includes(null) ? ` | … (${arr.length} en total)` : "");
ok(T.dmgSteps > 100 && bad.dmgNoSpark.length === 0, `${T.dmgSteps} pasos con daño: todos con chispa de golpe en el mismo paso` + (bad.dmgNoSpark.length ? " -> " + fmt(bad.dmgNoSpark) : ""));
ok(bad.dmgNoSound.length === 0, `pasos con daño: todos con evento de sonido de golpe` + (bad.dmgNoSound.length ? " -> " + fmt(bad.dmgNoSound) : ""));
ok(T.sparks > 0 && bad.sparkNoSound.length === 0, `${T.sparks} chispas ${JSON.stringify(T.sparkKinds)}: todas con su sonido en el mismo paso` + (bad.sparkNoSound.length ? " -> " + fmt(bad.sparkNoSound) : ""));
ok(bad.soundNoSpark.length === 0, "todo sonido de golpe tiene su chispa en el mismo paso (agarres al agarrar y activaciones de súper aparte)" + (bad.soundNoSpark.length ? " -> " + fmt(bad.soundNoSpark) : ""));
ok(bad.noSprite.length === 0, `chispas dibujables: ${T.sparks - T.procedural} con sprite de fx_library ${JSON.stringify(T.sprites)} + ${T.procedural} destellos procedurales (bloqueo/choque)` + (bad.noSprite.length ? " -> " + fmt(bad.noSprite) : ""));
ok(bad.evNoSample.length === 0 && Object.keys(SAMPLE).every(k => (T.ev[k] || 0) === 0 || T.samples[k] + (T.propias[k] || 0) >= T.ev[k]),
  `cada evento de golpe suena con su muestra real: eventos ${JSON.stringify(T.ev)} · muestras genéricas ${JSON.stringify(T.samples)} · propias del atacante ${JSON.stringify(T.propias)}` + (bad.evNoSample.length ? " -> " + fmt(bad.evNoSample) : ""));
ok(bad.late.length === 0, "las muestras de golpe empiezan en el instante del golpe (sin retraso)" + (bad.late.length ? " -> " + fmt(bad.late) : ""));
const packIn = [...new Set(list.flatMap(p => p.slice(0, 2)))].filter(id => PACK.has(id));
ok(bad.wrongAtk.length === 0 && T.atkChecked > 20 && T.genericChecked > 20 && T.atkFallback <= 2,
  `cada golpe suena con la muestra de SU atacante: ${T.atkChecked} golpes de ${packIn.join(", ")} con la suya, ${T.genericChecked} de los demás con la genérica (${T.atkFallback} con la genérica porque la suya aún no cargaba)` + (bad.wrongAtk.length ? " -> " + fmt(bad.wrongAtk) : ""));
ok(bad.foreignAtk.length === 0 && T.atk > 0, `muestras propias solo de personajes de data/sonidos_ataque.json que están peleando (${T.atk}: ${JSON.stringify(T.atkKeys)})` + (bad.foreignAtk.length ? " -> " + fmt(bad.foreignAtk) : ""));
// la ruptura de guardia es rara en IA contra IA: se comprueba aparte con el evento y la chispa que emite PGSim (crush + chispa "heavy")
if (!T.ev.crush) {
  const m = PGSim.createMatch(1, structuredClone(cfg)), D = [def(ids[0]), def(ids[1])], n0 = rec.started.length;
  m.fx.push({ t: "hit", x: 600, y: 300, kind: "heavy", facing: 1, life: 20, life0: 20, owner: -1 });
  PGAudio.events([{ t: "crush" }], m, D);
  const got = rec.started.slice(n0).filter(x => SAMPLE.crush.test(x.path)).map(x => x.path.split("/").pop());
  ok(got.length === 1, `ruptura de guardia (no salió en estas peleas; evento directo): suena ${got.join(",") || "nada"}`);
}
console.log(`INFO  impactos de súper sin muestra (solo sintetizador; los personajes con sonidos propios sí la tienen): ${T.superSynth} · agarres (evento "heavy" sin chispa al agarrar, como en KOF): ${T.grabStarts}`);
ok(rec.missing.length === 0, `cero peticiones a archivos inexistentes (${rec.requests.length} peticiones)` + (rec.missing.length ? ": " + [...new Set(rec.missing)].slice(0, 4).join(", ") : ""));
ok(errors.length === 0, "consola limpia" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
console.log(fails ? `\nPROBLEMAS: ${fails}` : "\nTODO OK");
process.exit(fails ? 1 : 0);
