// En la 10.ª: súper que lanza, usado con la bola propia todavía en pantalla: ¿cobra las cargas sin lanzar nada? node superbola.mjs CARPETA
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const root = path.resolve(process.argv[2]) + '/', J = (p) => JSON.parse(fs.readFileSync(root + p, 'utf8')), sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakMap, Map, Set }; sb.window = sb; vm.createContext(sb);
for (const s of ['engine/pg_rng.js', 'engine/pg_cinematics.js', 'engine/pg_sim.js']) vm.runInContext(fs.readFileSync(root + s, 'utf8'), sb, { filename: s });
const cfg = J('data/config.json'); if (cfg.encounter) cfg.encounter.enabled = false; const S = sb.PGSim, D = {}; for (const c of J('data/roster.json').characters) if (c.status === 'playable' && c.char && fs.existsSync(root + c.dir + c.char)) D[c.id] = J(c.dir + c.char);
const N = () => ({ x: 0 });
for (const id of Object.keys(D)) { const d = D[id], sup = (d.inputs.supers || []).map((s) => s.move).filter((n) => d.moves[n] && d.moves[n].spawns), sp = (d.inputs.specials || []).find((s) => d.moves[s.move] && d.moves[s.move].spawns); if (!sup.length || !sp) continue;
  const m = S.createMatch(3, cfg, { human: [true, false] }), E = [d, D.tobi]; m.phase = 'fight'; const a = m.fighters[0], b = m.fighters[1]; for (let i = 0; i < 200 && m.phase !== 'fight'; i++) S.step(m, E, [N(), N()]); a.x = 120; b.x = 900; a.meter = cfg.meter.max;
  const M = { qcf: [[0, 1], [1, 1], [1, 0]], qcb: [[0, 1], [-1, 1], [-1, 0]] }[sp.motion]; const L = M.map(([x, y]) => ({ x, down: !!y })); L[2][sp.button + 'Press'] = true;
  const vistos = new Set(); let log = [], prev = null, meter0 = a.meter, t = 0, supT = -1;
  // 1) lanza la bola por comando; 2) en cuanto queda libre con la bola viva, botón Súper
  a.meter = cfg.meter.cost.special + cfg.meter.cost.super; for (; t < 260; t++) { b.x = 900; b.hp = 300; let inp = t < 3 ? L[t] : N(); const libre = t > 6 && a.state !== 'SPECIAL' && a.state !== 'SUPER' && a.grounded && m.projectiles.some((p) => p.owner === 0);
    if (supT < 0 && libre) { inp = { x: 0, superPress: true }; supT = t; meter0 = a.meter; } S.step(m, E, [inp, N()]); for (const p of m.projectiles) if (p.owner === 0 && !vistos.has(p)) { vistos.add(p); log.push(`t${t} bola ${p.move || ''} `); } if (a.move && a.move !== prev) log.push(`t${t} ${a.move}`); prev = a.move; }
  console.log(id, '· súper', sup.join(','), '· pulsado en t' + supT, '· cargas antes', meter0, 'después', a.meter, '· bolas en total', vistos.size, '·', log.join(' | ')); }
