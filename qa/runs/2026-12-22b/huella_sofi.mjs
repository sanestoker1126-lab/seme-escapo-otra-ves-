// Peleas de Sofi (CPU contra CPU + botonazos al azar): 9.ª entrega contra la versión nueva con las reglas de antes (vestiaAuto:false).
// Compara la huella que usa el Reto Bluetooth (pg_net) cada 10 pasos. Uso: node huella_sofi.mjs VIEJA NUEVA N [reglas-nuevas]
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const [,, A, B, N, NUEVAS] = process.argv;
function motor(R) { const root = path.resolve(R) + '/', J = (p) => JSON.parse(fs.readFileSync(root + p, 'utf8')); const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakSet, WeakMap, Set, Map }; sb.window = sb; vm.createContext(sb);
  for (const s of ['engine/pg_rng.js', 'engine/pg_cinematics.js', 'engine/pg_sim.js', 'engine/pg_ai.js']) vm.runInContext(fs.readFileSync(root + s, 'utf8'), sb, { filename: s });
  const src = fs.readFileSync(root + 'engine/pg_net.js', 'utf8'), i = src.indexOf('function hash(m){'), j = src.indexOf('// -----', i); const hash = new Function(src.slice(i, j) + '; return hash;')();
  const ros = J('data/roster.json'); return { sb, hash, cfg: J('data/config.json'), def: (id) => { const c = ros.characters.find((x) => x.id === id); return J(c.dir + c.char); } }; }
const X = motor(A), Y = motor(B), rivales = ['tobi', 'calavera', 'mateo', 'diego_cancha', 'sofi']; let pasos = 0, malas = 0, trans = 0, aire = 0;
for (let k = 0; k < +N; k++) { const r = rivales[k % rivales.length], par = k % 2 ? [r, 'sofi'] : ['sofi', r], seed = 900 + k * 17; let rnd = seed; const azar = () => (rnd = (rnd * 1103515245 + 12345) >>> 0) / 4294967296;
  const S = [X, Y].map((E, q) => ({ E, D: par.map(E.def), m: E.sb.PGSim.createMatch(seed, structuredClone(E.cfg), q && !NUEVAS ? { vestiaAuto: false } : undefined) }));
  for (let g = 0; g < 60 * 300 && !S[0].m.over; g++) { const extra = azar() < 0.12 ? { b: Math.floor(azar() * 4), s: Math.floor(azar() * 2) } : null;
    if (g % 400 === 399) for (const z of S) z.m.fighters.forEach((f) => { f.meter = f.maxMeter; });
    for (const z of S) { const { m, D, E } = z, F = m.fighters, i = [E.sb.PGAI.decide(m, F[0], F[1], 3, D[0]), E.sb.PGAI.decide(m, F[1], F[0], 3, D[1])].map((o) => Object.assign({}, o)); if (extra) i[extra.s][['punchPress', 'kickPress', 'specialPress', 'superPress'][extra.b]] = true;
      E.sb.PGSim.step(m, D, i); m.events.length = 0; }
    pasos++; if (S[1].m.fighters.some((f) => f.transformed)) trans++; if (S[1].m.fighters.some((f) => f.state === 'JUMP' && f.transformed)) aire++;
    if (g % 10 === 0 && X.hash(S[0].m) !== Y.hash(S[1].m)) { malas++; if (malas <= 3) console.log(`  distinta: pelea ${k} (${par.join(' vs ')}), paso ${g}`); break; } } }
console.log(`${N} peleas, ${pasos} pasos · con Sofi transformada ${trans} pasos (saltando ${aire}) · peleas con huella distinta: ${malas}`);
