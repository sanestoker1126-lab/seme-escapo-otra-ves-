// CADA situación × Especial (1 carga) y × Puño: ¿sale?, ¿cuántos pasos después de poder actuar? node matriz.mjs CARPETA
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const root = path.resolve(process.argv[2]) + '/', J = (p) => JSON.parse(fs.readFileSync(root + p, 'utf8')), sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakMap, WeakSet, Map, Set }; sb.window = sb; vm.createContext(sb);
for (const s of ['engine/pg_rng.js', 'engine/pg_cinematics.js', 'engine/pg_sim.js']) vm.runInContext(fs.readFileSync(root + s, 'utf8'), sb, { filename: s });
const { PGSim } = sb, cfg = J('data/config.json'); if (cfg.encounter) cfg.encounter.enabled = false; const D = {}; for (const c of J('data/roster.json').characters) if (c.status === 'playable' && c.char) D[c.id] = J(c.dir + c.char);
const N = (o) => Object.assign({ x: 0, up: false, down: false, block: false }, o || {});
// cada situación: prep(i) = entrada del jugador en el paso i hasta apretar; en = estado que debe tener al apretar; rival(i)
const S = {
  'quieto': [() => N(), ['IDLE'], 4], 'caminando adelante': [() => N({ x: 1 }), ['WALK_F'], 10], 'caminando atrás': [() => N({ x: -1 }), ['WALK_B'], 10], 'agachado': [() => N({ down: true }), ['CROUCH'], 10],
  'GUARD de pie': [() => N({ block: true }), ['BLOCK'], 10], 'GUARD agachado': [() => N({ block: true, down: true }), ['BLOCK'], 10],
  'corriendo': [(i) => N({ x: i === 1 || i >= 4 ? 1 : 0 }), ['DASH'], 9], 'salto atrás (doble toque)': [(i) => N({ x: i === 1 || i >= 4 ? -1 : 0 }), ['BACKDASH'], 9],
  'rodada (P+K)': [(i) => N(i === 2 ? { punchPress: true, kickPress: true } : {}), ['ROLL'], 10], 'antes de despegar': [(i) => N({ up: true, upPress: i === 3 }), ['PREJUMP'], 5],
  'subiendo (salto)': [(i) => N({ up: true, upPress: i === 3 }), ['JUMP'], 14], 'cayendo (salto)': [(i) => N({ up: i < 30, upPress: i === 3 }), ['JUMP'], 32],
  'durante su puño': [(i) => N(i === 3 ? { punchPress: true } : {}), ['ATTACK'], 10], 'durante su patada fuerte': [(i) => N(i === 3 ? { x: 1, kickPress: true } : { x: 0 }), ['ATTACK'], 14],
  'durante golpe agachado': [(i) => N(i === 3 ? { down: true, kickPress: true } : { down: true }), ['ATTACK'], 10], 'en el golpe aéreo': [(i) => N({ up: true, upPress: i === 3, punchPress: i === 20 }), ['AIR_ATTACK'], 25],
  'recibiendo un golpe': [() => N(), ['HITSTUN'], -1, 'pega'], 'cubriendo un golpe (GUARD sigue)': [() => N({ block: true }), ['BLOCKSTUN'], -1, 'pega'], 'levantándose': [() => N(), ['WAKEUP'], -1, 'tumba'] };
const R = {};
for (const [bn, btn] of [['Especial', 'specialPress'], ['Puño', 'punchPress']]) for (const sit of Object.keys(S)) { const [prep, est, T, riv] = S[sit]; let sale = 0, n = 0, max = 0, no = []; const lag = [];
  for (const id of Object.keys(D)) { const E = [D[id], D.semillas], m = PGSim.createMatch(7, cfg, { human: [true, false] }); for (let i = 0; i < 400 && m.phase !== 'fight'; i++) PGSim.step(m, E, [N(), N()]); const [a, b] = m.fighters; a.x = 300; b.x = riv ? 370 : 460; a.meter = 100; let press = -1, free = -1, out = -1, mv0 = null, dejado = false;
    for (let i = 0; i < 220; i++) { let inp = press < 0 ? prep(i) : /GUARD/.test(sit) ? prep(i) : N({ up: /subiendo|cayendo|aéreo/.test(sit) && i < 30, down: /agachado/.test(sit) }); let r = N(); if (riv === 'pega' && i === 3) r = N({ kickPress: true }); if (riv === 'tumba' && i === 3) r = N({ down: true, kickPress: true });
      if (riv === 'tumba' && i === 0) { a.state = 'WAKEUP'; a.stateFrame = 0; a.wakeDur = 24; }
      const listo = est.indexOf(a.state) >= 0 && (T < 0 ? (a.state === 'HITSTUN' ? a.hitstun <= 6 : a.state === 'WAKEUP' ? a.stateFrame >= 18 : a.stateFrame >= 6) : i >= T); if (press < 0 && listo) { press = i; inp = Object.assign({}, inp); inp[btn] = true; mv0 = a.move; }
      const antes = a.move + ':' + a.moveFrame; PGSim.step(m, E, [inp, r]); if (press >= 0) { const nuevo = a.move && (a.move !== mv0 || (mv0 && a.moveFrame === 0 && i > press)) || a.state === 'THROW'; if (nuevo && out < 0) { out = i; } if (free < 0 && ['IDLE', 'WALK_F', 'WALK_B', 'CROUCH', 'BLOCK'].includes(a.state)) free = i; } }
    if (press < 0) { no.push(id + '?'); continue; } n++; if (out >= 0) { sale++; lag.push(out - press); } else no.push(id); }
  lag.sort((x, y) => x - y); R[sit] = R[sit] || {}; R[sit][bn] = `${sale}/${n}` + (lag.length ? ` (${lag[0]}–${lag[lag.length - 1]} pasos)` : '') + (no.length && no.length < 9 ? ' no: ' + no.join(',') : ''); }
console.log(process.argv[2]); for (const k in R) console.log('  ', k.padEnd(34), 'Especial', R[k].Especial.padEnd(26), '| Puño', R[k]['Puño']);
