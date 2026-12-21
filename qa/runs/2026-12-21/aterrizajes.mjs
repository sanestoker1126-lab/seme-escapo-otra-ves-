// ¿En qué estado vuelve al suelo un luchador que despegó con un salto? (para saber qué aterrizajes no suenan y por qué)
import fs from "node:fs"; import vm from "node:vm";
const root = process.argv[2] + "/";
const J = p => JSON.parse(fs.readFileSync(root + p, "utf8"));
const cfg = J("data/config.json"), roster = J("data/roster.json");
const def = id => { const c = roster.characters.find(x => x.id === id); return J(c.dir + c.char); };
const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, Float32Array, WeakSet, Promise, Error, RegExp, Map, Set };
sb.window = sb; vm.createContext(sb);
for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js"]) vm.runInContext(fs.readFileSync(root + s, "utf8"), sb);
const { PGSim, PGAI } = sb, tot = {};
for (const [a, b, seed] of JSON.parse(process.argv[3])) {
  const D = [def(a), def(b)], m = PGSim.createMatch(seed, structuredClone(cfg)), air = [null, null], res = {};
  for (let t = 0; t < 60 * 60 * 6 && !m.over; t++) {
    const pre = m.fighters.map(f => ({ g: f.grounded, st: f.state }));
    PGSim.step(m, D, [PGAI.decide(m, m.fighters[0], m.fighters[1], 3, D[0]), PGAI.decide(m, m.fighters[1], m.fighters[0], 3, D[1])]);
    m.fighters.forEach((f, s) => {
      if (pre[s].g && !f.grounded && (f.state === "JUMP" || f.state === "AIR_ATTACK")) air[s] = [];
      if (air[s] && !f.grounded && air[s][air[s].length - 1] !== f.state) air[s].push(f.state);
      if (air[s] && !pre[s].g && f.grounded) { const k = "aterriza desde " + pre[s].st + (pre[s].st !== "JUMP" && pre[s].st !== "AIR_ATTACK" ? " (camino " + air[s].join(">") + ")" : ""); res[k] = (res[k] || 0) + 1; air[s] = null; }
    });
    m.events.length = 0;
  }
  console.log(`${a} vs ${b}:`, JSON.stringify(res));
  for (const [k, v] of Object.entries(res)) tot[k.replace(/ \(camino.*/, "")] = (tot[k.replace(/ \(camino.*/, "")] || 0) + v;
}
console.log("total:", JSON.stringify(tot));
