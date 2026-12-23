// Igual que conteo.mjs pero separa a los que tienen proyectil y permite cambiar la config por línea de comandos.
// node conteo2.mjs CARPETA HUMANO NIVEL SEMILLAS ids|todos|conproy '{"meter.gainHitMul":1.4}'
import fs from 'node:fs'; import vm from 'node:vm';
const root = process.argv[2].replace(/\/?$/, '/'), hum = process.argv[3] === '1', L = +process.argv[4] || 2, N = +process.argv[5] || 3, who = process.argv[6] || 'todos', J = (p) => JSON.parse(fs.readFileSync(root + p, 'utf8'));
const cfg = J('data/config.json'), roster = J('data/roster.json'), patch = JSON.parse(process.argv[7] || '{}');
for (const k in patch) { const a = k.split('.'); let o = cfg; for (const x of a.slice(0, -1)) o = o[x]; o[a[a.length - 1]] = patch[k]; }
const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakMap, Map, Set }; sb.window = sb; vm.createContext(sb);
for (const s of ['engine/pg_rng.js', 'engine/pg_cinematics.js', 'engine/pg_sim.js', 'engine/pg_ai.js']) vm.runInContext(fs.readFileSync(root + s, 'utf8'), sb, { filename: s });
const { PGSim, PGAI } = sb, c0 = structuredClone(cfg); if (c0.encounter) c0.encounter.enabled = false;
const D0 = {}; const def = (id) => D0[id] || (D0[id] = (() => { const c = roster.characters.find((x) => x.id === id); return J(c.dir + c.char); })());
let ids = roster.characters.filter((c) => c.dir && c.char && fs.existsSync(root + c.dir + c.char) && c.status !== 'needs_data').map((c) => c.id);
const shoots = (id) => { const d = def(id), I = d.inputs || {}; return [].concat(I.specials || [], (I.vestia || {}).specials || []).some((s) => (d.moves[s.move] || {}).spawns); };
if (who === 'conproy') ids = ids.filter(shoots); else if (who !== 'todos') ids = who.split(',');
const rivals = ['tobi', 'mateo', 'calavera'], row = {};
for (const id of ids) { const B = def(id), T = row[id] = { r: 0, s: 0, u: 0, h: 0, p: 0, f: 0, w: 0, n: 0, far: 0 }; for (const rv of rivals) for (let seed = 1; seed <= N; seed++) { const D = [def(rv), B], m = PGSim.createMatch(seed * 131, c0, hum ? { human: [true, false] } : {});
  let last = null; const projs = new Map();
  for (let i = 0; i < 60 * 99 * 3 && !m.over; i++) { const a = PGAI.decide(m, m.fighters[0], m.fighters[1], 2, D[0]), b = PGAI.decide(m, m.fighters[1], m.fighters[0], L, D[1]); PGSim.step(m, D, [a, b]); const f = m.fighters[1]; if (m.phase === 'fight') T.f++;
    const mv = f.move && B.moves[f.move]; if (mv && f.move !== last) { if (mv.hidden && !mv.transformsInto) T.h++; else if (mv.super) T.u++; else if (mv.special && !(mv.seqStage >= 2)) T.s++; } last = f.move;
    for (const p of m.projectiles) if (p.owner === 1 && !projs.has(p)) { projs.set(p, 1); T.p++; if (Math.abs(m.fighters[0].x - f.x) > 200) T.far++; } }
  T.r += m.round; T.n++; if (m.winner === 1) T.w++; } }
const sum = (L) => L.reduce((a, t) => { for (const k in t) a[k] = (a[k] || 0) + t[k]; return a; }, {}), per = (t, k) => (t[k] / t.r).toFixed(2);
const show = (n, t) => console.log(`${n.padEnd(26)} ${String(t.r).padStart(4)} rondas de ${(t.f / 60 / t.r).toFixed(0)} s · esp ${per(t, 's')} · súp ${per(t, 'u')} · ocu ${per(t, 'h')} · PROY ${per(t, 'p')} (de lejos ${per(t, 'far')}) · gana ${(100 * t.w / t.n).toFixed(0)} %`);
if (process.env.DET) for (const id of ids) show(id, row[id]);
const A = ids.filter(shoots), Z = ids.filter((x) => !shoots(x)); console.log(`— ${root} CPU nivel ${L}${hum ? ' contra respuesta rápida' : ''} ${process.argv[7] || ''}`); if (A.length) show(`${A.length} con proyectil`, sum(A.map((i) => row[i]))); if (Z.length) show(`${Z.length} sin proyectil`, sum(Z.map((i) => row[i])));
