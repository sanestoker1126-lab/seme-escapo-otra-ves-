// A) sin opts.human, ¿la simulación nueva es BIT A BIT la de la 9.ª? (estado completo cada 20 pasos, menos cfg)
// B) con respuesta rápida solo en J1: ¿cuánto cambia el porcentaje de victorias y de golpes bloqueados? (CPU contra CPU)
// Uso: node huella.mjs VIEJA NUEVA parte(A|B) semillas
import fs from 'node:fs'; import vm from 'node:vm'; import crypto from 'node:crypto'; import path from 'node:path';
const [,, R1, R2, PART, NS] = process.argv; const N = +(NS || 6);
function eng(r) { const root = path.resolve(r) + '/', J = (p) => JSON.parse(fs.readFileSync(root + p, 'utf8')); const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakSet, WeakMap, Set, Map }; sb.window = sb; vm.createContext(sb);
  for (const s of ['engine/pg_rng.js', 'engine/pg_cinematics.js', 'engine/pg_sim.js', 'engine/pg_ai.js']) vm.runInContext(fs.readFileSync(root + s, 'utf8'), sb, { filename: s });
  const ros = J('data/roster.json'); return { S: sb.PGSim, A: sb.PGAI, cfg: J('data/config.json'), ids: ros.characters.filter((c) => fs.existsSync(root + c.dir + c.char)).map((c) => c.id), def: (id) => { const c = ros.characters.find((x) => x.id === id); return J(c.dir + c.char); } }; }
function fight(E, a, b, seed, la, lb, human, wantHash) { const D = [E.def(a), E.def(b)], c = structuredClone(E.cfg); if (c.encounter) c.encounter.enabled = false; const m = human ? E.S.createMatch(seed, c, { human }) : E.S.createMatch(seed, c); const h = crypto.createHash('sha256'); let blk = 0, hit = 0, p1 = m.fighters[1].state, n = 0;
  for (let t = 0; t < 60 * 60 * 6 && !m.over; t++) { const i0 = E.A.decide(m, m.fighters[0], m.fighters[1], la, D[0]), i1 = E.A.decide(m, m.fighters[1], m.fighters[0], lb, D[1]); E.S.step(m, D, [i0, i1]); n++; if (m.events) m.events.length = 0;
    const s1 = m.fighters[1].state; if (s1 !== p1) { if (s1 === 'BLOCKSTUN') blk++; if (s1 === 'HITSTUN' || s1 === 'LAUNCHED') hit++; } p1 = s1;
    if (wantHash && t % 20 === 0) h.update(JSON.stringify({ ...m, cfg: 0 })); }
  if (wantHash) h.update(JSON.stringify({ ...m, cfg: 0 })); return { hash: wantHash ? h.digest('hex') : '', win: m.winner, blk, hit, n }; }
const O = eng(R1), W = eng(R2);
if (PART === 'A') { let same = 0, tot = 0, steps = 0; const ids = W.ids; for (let k = 0; k < N; k++) { const a = ids[(k * 7) % ids.length], b = ids[(k * 11 + 3) % ids.length], x = fight(O, a, b, 100 + k, 3, 2, null, true), y = fight(W, a, b, 100 + k, 3, 2, null, true); tot++; steps += x.n; if (x.hash === y.hash) same++; else console.log('DISTINTA', a, b); } console.log(`A) sin human: ${same}/${tot} peleas idénticas bit a bit (${steps} pasos)`); }
else { const P = [['tobi', 'calavera'], ['calavera', 'tobi'], ['mateo', 'cadena'], ['luchador_v2', 'wasirris'], ['tobi', 'diego_cancha'], ['peleadora', 'mecanico']].filter(([a, b]) => W.ids.includes(a) && W.ids.includes(b));
  for (const lv of [1, 2, 3]) { const r = {}; for (const [nom, hu] of [['antes', null], ['rápida J1', [true, false]]]) { let w = 0, d = 0, n = 0, blk = 0, hit = 0; for (const [a, b] of P) for (let s = 0; s < N; s++) { const x = fight(W, a, b, 9000 + s * 17, 2, lv, hu, false); n++; if (x.win === 0) w++; else if (x.win !== 1) d++; blk += x.blk; hit += x.hit; } r[nom] = { w, d, n, blk, hit }; }
    const q = (x) => `gana J1 ${(100 * x.w / x.n).toFixed(0)} % (${x.w}/${x.n}), la CPU bloquea ${(100 * x.blk / (x.blk + x.hit)).toFixed(0)} % de los golpes`; console.log(`B) J1 = jugador medio contra CPU nivel ${lv}: ANTES ${q(r['antes'])} · AHORA ${q(r['rápida J1'])}`); } }
