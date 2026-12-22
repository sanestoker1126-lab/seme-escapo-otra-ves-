// Equilibrio con peleas CPU contra CPU en parejas ESPEJO (a,b)+(b,a): J1 hace de "jugador" de nivel L1; J2 es la CPU nivel L2.
// Uso: node equilibrio.mjs ROOT L1 L2 semillas human(0|1) '{"react":1.2,"aggro":1.3}'
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const [,, R, L1, L2, NS, HU, V] = process.argv, root = path.resolve(R) + '/', J = (p) => JSON.parse(fs.readFileSync(root + p, 'utf8'));
const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakSet, WeakMap, Set, Map }; sb.window = sb; vm.createContext(sb);
for (const s of ['engine/pg_rng.js', 'engine/pg_cinematics.js', 'engine/pg_sim.js', 'engine/pg_ai.js']) vm.runInContext(fs.readFileSync(root + s, 'utf8'), sb, { filename: s });
const ros = J('data/roster.json'), cfg0 = J('data/config.json'), DEF = {}, def = (id) => (DEF[id] ||= J(ros.characters.find((x) => x.id === id).dir + ros.characters.find((x) => x.id === id).char));
if (V && V !== '-') cfg0.ai.vsHuman = { [L2]: JSON.parse(V) }; else if (V === '-') delete cfg0.ai.vsHuman;
const base = [['tobi', 'calavera'], ['tobi', 'diego_cancha'], ['mateo', 'cadena'], ['luchador_v2', 'wasirris'], ['peleadora', 'mecanico'], ['tobi', 'el_prisionero']], P = base.concat(base.map(([a, b]) => [b, a]));
let w = 0, l = 0, n = 0, T = 0, hp = 0, atk = 0;
for (const [a, b] of P) for (let s = 0; s < +NS; s++) { const c = structuredClone(cfg0); if (c.encounter) c.encounter.enabled = false; const D = [def(a), def(b)], m = sb.PGSim.createMatch(5000 + s * 31, c, +HU ? { human: [true, false] } : undefined); let t = 0, pa = '';
  for (; t < 60 * 60 * 6 && !m.over; t++) { sb.PGSim.step(m, D, [sb.PGAI.decide(m, m.fighters[0], m.fighters[1], +L1, D[0]), sb.PGAI.decide(m, m.fighters[1], m.fighters[0], +L2, D[1])]); if (m.events) m.events.length = 0; const x = m.fighters[1].state, y = /ATTACK|SPECIAL|SUPER/.test(x) ? m.fighters[1].move : ''; if (y && y !== pa) atk++; pa = y; }
  n++; T += t; if (m.winner === 0) w++; else if (m.winner === 1) l++; }
console.log(`J1 n${L1} vs CPU n${L2} · respuesta rápida ${+HU ? 'SÍ' : 'no'} · ${V || '(config)'} → gana J1 ${(100 * w / n).toFixed(0)} % (${w}/${n}, empates ${n - w - l}) · ataques CPU/min ${(atk / (T / 3600)).toFixed(1)}`);
