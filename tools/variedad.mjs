/* variedad.mjs — ¿cuántos golpes DISTINTOS se ven de verdad en una pelea? (2026-12-23, a petición: «que tengan más movimientos
   cada personaje porque solo se ve que dan dos o tres diferentes»). Mide, no aprueba ni reprueba.
   Uso: node tools/variedad.mjs [--raiz CARPETA] [--ids a,b] [--semillas N] [--json archivo]
     --raiz: motor y datos de otra versión, para comparar antes y después
   Dos maneras de jugar, por luchador y por ronda (cortada a 30 s):
     dedo  quien juega en el teléfono sin comandos: se acerca y toca Puño, Patada y Especial (a ratos con → o ↓ puesto)
     cpu   la CPU en Normal contra otra CPU
   Un golpe cuenta como distinto por su DIBUJO (hoja + cuadros del clip), no por su nombre: dos nombres con el mismo dibujo
   se ven iguales. «top3» = qué parte de los golpes son los tres dibujos más repetidos. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const av = process.argv.slice(2), op = (k, d) => { const i = av.indexOf(k); return i >= 0 ? av[i + 1] : d; };
const ROOT = path.resolve(op('--raiz', fileURLToPath(new URL('..', import.meta.url)))) + '/', J = (p) => JSON.parse(fs.readFileSync(ROOT + p, 'utf8'));
const sb = { console, Math, Date }; sb.window = sb; sb.globalThis = sb; vm.createContext(sb);
for (const s of ['pg_rng', 'pg_cinematics', 'pg_sim', 'pg_ai']) vm.runInContext(fs.readFileSync(ROOT + `engine/${s}.js`, 'utf8'), sb, { filename: s });
const { PGSim, PGAI } = sb, cfg = J('data/config.json'); if (cfg.encounter) cfg.encounter.enabled = false;
const ro = J('data/roster.json').characters.filter((c) => c.status === 'playable'), D = {}; for (const c of ro) D[c.id] = J(c.dir + c.char);
const ids = op('--ids', '') ? op('--ids', '').split(',') : ro.map((c) => c.id), N = +op('--semillas', 2), RIV = ['tobi', 'calavera', 'gordo', 'nadia'], S = 30 * 60;
const dib = (d, m) => { const k = d.moves[m] && d.moves[m].clip, c = d.clips[k]; return c ? (c.hojas ? JSON.stringify(c.hojas) : c.atlas || 'base') + ':' + JSON.stringify(c.frames) : m; };
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const idle = () => ({ x: 0, up: false, down: false, block: false });
// el dedo: camina hacia el rival; de cerca, ráfagas de 2 a 5 toques al MISMO botón (así se juega en el teléfono), con → a ratos
function dedo(seed) { const r = rng(seed); let q = [], hold = 0, x = 0, dn = false; return (f, o) => { const s = idle(), d = Math.abs(o.x - f.x), fw = o.x > f.x ? 1 : -1; if (!q.length) { if (d > 95) { s.x = fw; if (r() < 0.01 && f.meter >= 100) s.specialPress = true; return s; }
    const b = r() < 0.5 ? 'punchPress' : 'kickPress', n = 2 + Math.floor(r() * 4), dir = r(); x = dir < 0.35 ? fw : 0; dn = dir > 0.85; const esp = f.meter >= 100 && r() < 0.35; for (let i = 0; i < n; i++) { q.push(b); for (let k = 0; k < 9 + Math.floor(r() * 5); k++) q.push(null); } if (esp) { q.push('specialPress'); for (let k = 0; k < 20; k++) q.push(null); } for (let k = 0; k < 12 + Math.floor(r() * 26); k++) q.push('pausa'); }
  const t = q.shift(); if (t === 'pausa') return s; s.x = x; s.down = dn; if (t) s[t] = true; return s; }; }
const out = {};
for (const id of ids) { const R = { dedo: { n: 0, r: 0, d: 0, top: 0, all: {} }, cpu: { n: 0, r: 0, d: 0, top: 0, all: {} } };
  for (const modo of ['dedo', 'cpu']) for (const rv of RIV) for (let k = 0; k < N; k++) { const defs = [D[id], D[rv]], m = PGSim.createMatch(500 + k * 37 + rv.length, cfg, { human: [modo === 'dedo', false] }), [f, o] = m.fighters, hum = modo === 'dedo' ? dedo(900 + k * 13 + rv.length) : null, C = {}; let last = null, lf = -1, t = 0;
      for (let i = 0; i < S + 400 && t < S && !(m.phase === 'ko' && m.round >= 1 && t > 60); i++) { const F = m.fighters; PGSim.step(m, defs, [hum ? (m.phase === 'fight' ? hum(F[0], F[1]) : idle()) : PGAI.decide(m, F[0], F[1], 2, defs[0]), PGAI.decide(m, F[1], F[0], 2, defs[1])]); if (m.phase === 'fight') t++;
        const a = F[0], mv = a.state === 'THROW' ? 'throw' : a.move; if (mv && (mv !== last || (a.moveFrame != null && a.moveFrame < lf))) { const g = a.state === 'THROW' ? 'agarre' : dib(defs[0], mv); C[g] = (C[g] || 0) + 1; R[modo].all[mv] = (R[modo].all[mv] || 0) + 1; } last = mv; lf = a.moveFrame == null ? -1 : a.moveFrame; }
      const v = Object.values(C).sort((a, b) => b - a), tot = v.reduce((a, b) => a + b, 0); if (tot) { R[modo].r++; R[modo].n += tot; R[modo].d += v.length; R[modo].top += (v[0] + (v[1] || 0) + (v[2] || 0)) / tot; } }
  out[id] = R; }
const pc = (R) => ({ dist: R.d / R.r, golpes: R.n / R.r, top3: 100 * R.top / R.r }), rows = ids.map((id) => [id, pc(out[id].dedo), pc(out[id].cpu)]).sort((a, b) => a[1].dist - b[1].dist);
console.log('luchador                 dedo: dibujos/ronda  top3   golpes | cpu: dibujos/ronda  top3   golpes');
for (const [id, a, b] of rows) console.log(id.padEnd(26), a.dist.toFixed(1).padStart(8), (a.top3.toFixed(0) + ' %').padStart(10), a.golpes.toFixed(0).padStart(7), '   |', b.dist.toFixed(1).padStart(10), (b.top3.toFixed(0) + ' %').padStart(10), b.golpes.toFixed(0).padStart(7));
const med = (L) => { const s = [...L].sort((a, b) => a - b); return s[s.length >> 1]; }, avg = (L) => L.reduce((a, b) => a + b, 0) / L.length;
for (const [n, i] of [['dedo', 1], ['cpu', 2]]) console.log(`${n}: ${avg(rows.map((r) => r[i].dist)).toFixed(1)} dibujos distintos por ronda (mediana ${med(rows.map((r) => r[i].dist)).toFixed(1)}); los tres más repetidos son el ${avg(rows.map((r) => r[i].top3)).toFixed(0)} % de los golpes`);
if (op('--json', '')) fs.writeFileSync(op('--json', ''), JSON.stringify(out));
