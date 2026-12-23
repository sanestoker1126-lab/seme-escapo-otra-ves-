// CPU contra CPU: saltos y golpes de salto por luchador y ronda, por nivel
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const ROOT = path.resolve(process.argv[2]) + '/', J = (p) => JSON.parse(fs.readFileSync(ROOT + p, 'utf8'));
const sb = { console, Math, Date }; sb.window = sb; sb.globalThis = sb; vm.createContext(sb);
for (const s of ['pg_rng', 'pg_cinematics', 'pg_sim', 'pg_ai']) vm.runInContext(fs.readFileSync(ROOT + `engine/${s}.js`, 'utf8'), sb, { filename: s });
const { PGSim, PGAI } = sb, cfg = J('data/config.json'); if (cfg.encounter) cfg.encounter.enabled = false;
const ro = J('data/roster.json').characters.filter((c) => c.status === 'playable'), D = {}; for (const c of ro) D[c.id] = J(c.dir + c.char);
const ids = ro.map((c) => c.id);
for (const nivel of [1, 2, 3]) { let n = 0, jump = 0, aire = 0, hits = 0, t = 0, esp = 0; const por = {};
  for (let k = 0; k < ids.length; k++) { const a = ids[k], b = ids[(k * 7 + 5) % ids.length], defs = [D[a], D[b]], m = PGSim.createMatch(900 + k * 13, cfg, {}); let pj = [0, 0], lm = [null, null], ph = [900, 900];
    for (let i = 0; i < 9000 && m.phase !== 'ko'; i++) { PGSim.step(m, defs, [PGAI.decide(m, m.fighters[0], m.fighters[1], nivel, defs[0]), PGAI.decide(m, m.fighters[1], m.fighters[0], nivel, defs[1])]); t++;
      m.fighters.forEach((f, s) => { const j = f.state === 'JUMP' || f.state === 'AIR_ATTACK' ? 1 : 0; if (j && !pj[s]) { jump++; por[defs[s].id] = (por[defs[s].id] || 0) + 1; } pj[s] = j;
        const mv = f.state === 'AIR_ATTACK' || f.state === 'SPECIAL' ? f.move : null; if (mv && mv !== lm[s]) { if (f.state === 'AIR_ATTACK') aire++; else esp++; } lm[s] = mv; if (f.state === 'AIR_ATTACK' && f.contact && !f._c) hits++; f._c = f.state === 'AIR_ATTACK' && f.contact; }); }
    n += 2; }
  const v = Object.values(por); console.log(`nivel ${nivel}: por luchador y ronda ${(jump / n).toFixed(2)} saltos, ${(aire / n).toFixed(2)} golpes de salto (conectan ${(100 * hits / Math.max(1, aire)).toFixed(0)} %), especiales ${(esp / n).toFixed(1)}; ronda ${(t / (n / 2) / 48).toFixed(0)} s; sin saltar ${ids.length - v.length} de ${ids.length}`); }
