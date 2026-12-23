// GUARD sostenido + cada botón (y soltarla en el mismo paso): ¿sale? node guardia_botones.mjs CARPETA
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const root = path.resolve(process.argv[2]) + '/', J = (p) => JSON.parse(fs.readFileSync(root + p, 'utf8')), sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakMap, WeakSet, Map, Set }; sb.window = sb; vm.createContext(sb);
for (const s of ['engine/pg_rng.js', 'engine/pg_cinematics.js', 'engine/pg_sim.js']) vm.runInContext(fs.readFileSync(root + s, 'utf8'), sb, { filename: s });
const { PGSim } = sb, cfg = J('data/config.json'); if (cfg.encounter) cfg.encounter.enabled = false; const D = {}; for (const c of J('data/roster.json').characters) if (c.status === 'playable' && c.char) D[c.id] = J(c.dir + c.char);
const N = (o) => Object.assign({ x: 0, up: false, down: false, block: false }, o || {}), R = {};
for (const [bn, btn] of [['Puño', 'punchPress'], ['Patada', 'kickPress'], ['Especial', 'specialPress'], ['Súper', 'superPress']])
  for (const [hn, hold, down, met] of [['GUARD sostenido', true, false, 200], ['GUARD + ABAJO sostenidos', true, true, 200], ['suelta GUARD en el mismo paso', false, false, 200], ['GUARD sostenido, SIN carga', true, false, 0]]) for (const id of Object.keys(D)) {
    const E = [D[id], D.semillas], m = PGSim.createMatch(7, cfg, { human: [true, false] }); for (let i = 0; i < 400 && m.phase !== 'fight'; i++) PGSim.step(m, E, [N(), N()]); const [a, b] = m.fighters; a.x = 300; b.x = 410; a.meter = met; let sal = -1, av = false, guarda = 0;
    for (let i = 0; i < 60; i++) { const inp = i < 10 || hold ? N({ block: true, down }) : N(); if (i === 10) inp[btn] = true; PGSim.step(m, E, [inp, N()]); if (i >= 10 && sal < 0 && (a.move || a.state === 'THROW')) sal = i - 10; if (m.notice && m.notice.kind && m.notice.frame > 0) av = true; if (i >= 10 && a.state === 'BLOCK') guarda++; }
    const k = sal < 0 ? 'NO SALE' + (av ? ' (con aviso)' : '') + (guarda >= 45 ? ', sigue en guardia' : ', PIERDE la guardia') : 'sale en ' + sal; const q = hn + ' + ' + bn; (R[q] ||= {})[k] = (R[q][k] || 0) + 1; }
console.log(process.argv[2]); for (const k in R) console.log('  ', k.padEnd(42), JSON.stringify(R[k]));
