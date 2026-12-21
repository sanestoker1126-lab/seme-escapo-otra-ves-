// Mide, en combates CPU vs CPU (mismo arnés que tools/audit.mjs), cuántos especiales / súpers / ocultos arranca cada
// luchador por ronda y cuánta barra gana. Uso: node medir_barra.mjs <raíz del proyecto> [combates]
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm";
const root = path.resolve(process.argv[2] || ".") + "/";
const N = +(process.argv[3] || 44);
const cfg = JSON.parse(fs.readFileSync(root + "data/config.json", "utf8")); if (process.env.GHM) cfg.meter.gainHitMul = +process.env.GHM;
const roster = JSON.parse(fs.readFileSync(root + "data/roster.json", "utf8"));
const list = (roster.characters || roster.roster || roster).filter ? (roster.characters || roster.roster || roster) : [];
const hiddenFx = JSON.parse(fs.readFileSync(root + "data/hidden_particle_fx.json", "utf8"));
const ids = fs.readdirSync(root + "assets/combat").filter(d => fs.existsSync(`${root}assets/combat/${d}/${d}.char.json`)).sort();
const defs = {}; for (const id of ids) defs[id] = JSON.parse(fs.readFileSync(`${root}assets/combat/${id}/${id}.char.json`, "utf8"));
const sb = { console: { log() {}, info() {}, warn() {}, error: console.error }, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakMap, Map, Set };
sb.window = sb; sb.self = sb; vm.createContext(sb);
for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js"]) vm.runInContext(fs.readFileSync(root + s, "utf8"), sb, { filename: s });
const { PGSim, PGAI } = sb;
function withFx(id) { const d = structuredClone(defs[id]); const own = hiddenFx.characters[id]; d.hiddenParticles = own ? Object.assign({}, hiddenFx.defaults || {}, own) : null; return d; }
function role(d, n) { const I = d.inputs || {}; if ((I.hidden || []).some(x => x.move === n)) return "hidden"; if ((I.supers || []).some(x => x.move === n)) return "super"; if ((I.specials || []).some(x => x.move === n)) return "special"; return null; }
const tot = { timeRounds: 0, frames: 0, unfinished: 0, special: 0, super: 0, hidden: 0, max: 0, rounds: 0, gain: 0, fighters: 0, maxMeterSeen: 0, spentSpecialWithout: 0 };
const byLevel = {};
for (let i = 0; i < N; i++) {
  const a = ids[i % ids.length], b = ids[(i * 7 + 3) % ids.length], seed = 1000 + i * 7919, level = 1 + (i % 4);
  const D = [withFx(a), withFx(b)], m = PGSim.createMatch(seed, structuredClone(cfg));
  const prev = [{ move: null, mf: 0, st: "", meter: 0 }, { move: null, mf: 0, st: "", meter: 0 }];
  let rounds = 0, lastPhase = "";
  const L = byLevel[level] || (byLevel[level] = { special: 0, super: 0, hidden: 0, rounds: 0, gain: 0, fr: 0, m1: 0, m2: 0, m3: 0 });
  for (let t = 0; t < 60 * 99 * 3; t++) {
    const i0 = PGAI.decide(m, m.fighters[0], m.fighters[1], level, D[0]);
    const i1 = PGAI.decide(m, m.fighters[1], m.fighters[0], level, D[1]);
    PGSim.step(m, D, [i0, i1]);
    if (m.events) m.events.length = 0;
    m.fighters.forEach((f, s) => {
      const p = prev[s];
      if (f.move && (f.move !== p.move || f.moveFrame < p.mf)) { const r = role(D[s], f.move); if (r) { tot[r]++; L[r]++; } }
      if (f.state === "THROW" && p.st !== "THROW" && f._throw && f._throw.def && f._throw.def.type === "command_grab") { tot.special++; L.special++; }
      if (f.state === "MAXACT" && p.st !== "MAXACT") tot.max++;
      if (f.meter > p.meter && !(m.phase === "intro" && f.meter === 0)) { tot.gain += f.meter - p.meter; L.gain += f.meter - p.meter; }
      tot.maxMeterSeen = Math.max(tot.maxMeterSeen, f.meter); if (m.phase === "fight") { L.fr++; if (f.meter >= 100) L.m1++; if (f.meter >= 200) L.m2++; if (f.meter >= 300) L.m3++; }
      p.move = f.move; p.mf = f.moveFrame | 0; p.st = f.state; p.meter = f.meter;
    });
    if (m.phase !== lastPhase && m.phase === "ko") { rounds++; if (m.roundEnd !== "ko") tot.timeRounds++; }
    lastPhase = m.phase;
    if (m.phase === "matchEnd" || m.phase === "end" || m.over) break;
  }
  tot.frames += m.frame; if (!(m.phase === "matchEnd" || m.phase === "end" || m.over)) tot.unfinished++;
  if (lastPhase !== "ko" && rounds === 0) rounds = 1;
  tot.rounds += rounds; L.rounds += rounds; tot.fighters += 2;
}
const pr = (x, r) => (x / r / 2).toFixed(2);   // por luchador y ronda
console.log(`raíz: ${root}`); console.log(`rondas que NO terminan en K.O. (tiempo/empate): ${tot.timeRounds} de ${tot.rounds} · peleas sin terminar en 297 s: ${tot.unfinished} · duración media ${(tot.frames/N/60).toFixed(1)} s`);
console.log(`combates: ${N} · rondas: ${tot.rounds} · por LUCHADOR y RONDA: especiales ${pr(tot.special, tot.rounds)} · súpers ${pr(tot.super, tot.rounds)} · ocultos ${pr(tot.hidden, tot.rounds)} · MAX ${pr(tot.max, tot.rounds)} · barra ganada ${pr(tot.gain, tot.rounds)} · barra máx. vista ${tot.maxMeterSeen}`);
for (const lv of Object.keys(byLevel).sort()) { const L = byLevel[lv]; console.log(`  nivel ${lv}: rondas ${L.rounds} · especiales ${pr(L.special, L.rounds)} · súpers ${pr(L.super, L.rounds)} · ocultos ${pr(L.hidden, L.rounds)} · barra ganada ${pr(L.gain, L.rounds)} · tiempo con ≥1 carga ${(100*L.m1/L.fr).toFixed(1)}% · ≥2 ${(100*L.m2/L.fr).toFixed(1)}% · llena ${(100*L.m3/L.fr).toFixed(1)}%`); }
