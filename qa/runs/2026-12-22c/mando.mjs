// ¿Qué sale al hacer el comando del proyectil según lo que venías haciendo? node mando.mjs CARPETA
import fs from "node:fs"; import vm from "node:vm";
const ROOT = process.argv[2].replace(/\/?$/, "/"), J = (p) => JSON.parse(fs.readFileSync(ROOT + p, "utf8"));
const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakMap, WeakSet, Map, Set }; sb.window = sb; vm.createContext(sb);
for (const s of ["pg_rng", "pg_cinematics", "pg_sim"]) vm.runInContext(fs.readFileSync(ROOT + `engine/${s}.js`, "utf8"), sb, { filename: s });
const { PGSim } = sb, cfg = J("data/config.json"), roster = J("data/roster.json"), play = roster.characters.filter((c) => c.status === "playable"); const D0 = {}, def = (id) => (D0[id] ||= (() => { const c = play.find((x) => x.id === id); return J(c.dir + c.char); })());
const c0 = structuredClone(cfg); c0.encounter.enabled = false; const N = (o) => Object.assign({ x: 0, up: false, down: false, block: false }, o || {});
const CMD = { qcf: [[0, 1], [1, 1], [1, 0]], qcb: [[0, 1], [-1, 1], [-1, 0]], dp: [[1, 0], [0, 1], [1, 1]], hcb: [[1, 0], [0, 1], [-1, 1], [-1, 0]], hcf: [[-1, 0], [0, 1], [1, 1], [1, 0]] };
const antes = { quieto: 0, "caminando →": 1, "caminando / cubriéndose ←": -1 }, dur = [3, 20];
for (const [nom, dir] of Object.entries(antes)) for (const n of dir ? dur : [0]) for (const hold of [1, 3]) { const R = { ok: 0, otro: {}, nada: 0, t: 0 }; for (const c of play) { const d = Object.assign({}, def(c.id)); delete d.autoTransform; for (const s of d.inputs.specials || []) { const mv = d.moves[s.move]; if (!mv || !CMD[s.motion] || (s.motion !== "qcf" && s.motion !== "qcb")) continue;
  const D = [d, def("tobi")], m = PGSim.createMatch(7, c0, { human: [true, false] }); for (let i = 0; i < 400 && m.phase !== "fight"; i++) PGSim.step(m, D, [N(), N()]); const [f, o] = m.fighters; f.x = 420; o.x = 820; f.meter = 100;
  for (let i = 0; i < n; i++) { PGSim.step(m, D, [N({ x: dir }), N()]); }
  const q = []; CMD[s.motion].forEach(([x, dn], k, a) => { for (let h = 0; h < hold; h++) q.push({ x, down: !!dn }); if (k === a.length - 1) q[q.length - 1][s.button + "Press"] = true; }); let g = null; for (let i = 0; i < 14 + q.length && !g; i++) { PGSim.step(m, D, [N(q.shift()), N()]); if (f.move) g = f.move; }
  R.t++; if (g === s.move) R.ok++; else if (!g) R.nada++; else { const k = d.moves[g].special ? "otro especial" : "golpe normal"; R.otro[k] = (R.otro[k] || 0) + 1; } } }
  console.log((nom + (n ? ` ${n} pasos` : "")).padEnd(38), `(${hold} pasos por dirección)`, "sale lo pedido", R.ok, "de", R.t, "| nada", R.nada, "|", JSON.stringify(R.otro)); }
