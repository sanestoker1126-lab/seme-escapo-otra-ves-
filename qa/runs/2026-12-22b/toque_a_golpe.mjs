// Del botón al IMPACTO, con el motor real (Node): pasos desde que se pulsa hasta que el rival entra en HITSTUN, y su tiempo
// real a 100 % y 80 %, a 55 px del rival (un especial de proyectil o de avance tarda además lo que tarde en llegar). Uso: node toque_a_golpe.mjs ROOT [ids]
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const root = path.resolve(process.argv[2]) + '/', ids = (process.argv[3] || 'tobi,calavera,mateo,diego_cancha').split(',');
const J = (p) => JSON.parse(fs.readFileSync(root + p, 'utf8')); const cfg = J('data/config.json'), roster = J('data/roster.json');
const def = (id) => { const c = roster.characters.find((x) => x.id === id); return J(c.dir + c.char); };
const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date }; sb.window = sb; vm.createContext(sb);
for (const s of ['engine/pg_rng.js', 'engine/pg_cinematics.js', 'engine/pg_sim.js', 'engine/pg_ai.js']) vm.runInContext(fs.readFileSync(root + s, 'utf8'), sb, { filename: s });
const { PGSim } = sb, N = () => ({ x: 0, down: false, up: false, block: false, upPress: false, punchPress: false, kickPress: false, specialPress: false, superPress: false });
function golpe(id, tempo, press, human, barra = 0, dist = 55) { const c = structuredClone(cfg); c.tempo.enabled = tempo; if (c.encounter) c.encounter.enabled = false;
  const D = [def(id), def(id)], m = PGSim.createMatch(11, c, human ? { human: [true, false] } : undefined); const st = (a) => PGSim.step(m, D, [Object.assign(N(), a || {}), N()]);
  let g = 0; while (m.phase !== 'fight' && g++ < 900) st(); m.fighters[0].x = 400; m.fighters[1].x = 400 + dist; for (let i = 0; i < 4; i++) st(); m.fighters[0].meter = barra;
  const f0 = m.fighters[0], f1 = m.fighters[1], hp = f1.hp; let mv = null, live = 0; for (let t = 0; t < 200; t++) { const fz = (m.hitstop > 0) || (m.superFreeze > 0); st(t === 0 ? press : (press.x ? { x: press.x } : null)); if (t === 0) mv = f0.move; if (!fz) live++; if (f1.state === 'HITSTUN' || f1.hp < hp) return { t: t + 1, live, mv, add: f0.tempoAdd }; } return { t: null, mv }; }
const ms = (n, v) => (n == null ? '—' : Math.round(n * 1000 / (60 * v)));
for (const id of ids) { console.log(id); for (const [nom, p, barra] of [['puño', { punchPress: true }], ['patada', { kickPress: true }], ['puño fuerte (→+P)', { punchPress: true, x: 1 }], ['patada fuerte (→+K)', { kickPress: true, x: 1 }], ['especial', { specialPress: true }, 100], ['súper', { superPress: true }, 200], ['Arcano Oculto', { specialPress: true }, 300]]) {
  const a = golpe(id, false, p, false, barra), b = golpe(id, true, p, false, barra), h = golpe(id, true, p, true, barra); console.log(`  ${nom.padEnd(20)} ${String(b.mv).padEnd(18)} datos ${a.t} pasos · antes ${b.t} pasos = ${ms(b.t, 1)} ms a 100 %, ${ms(b.t, .8)} ms a 80 %${h.t !== b.t ? ` · con respuesta rápida ${h.t} pasos = ${ms(h.t, .8)} ms` : ''}`); } }
