// ¿Cuánto más difícil es Sofi, sub-jefa del Arcade (vida ×1.35, daño ×1.2, CPU Normal), ahora que se transforma sola a media
// vida? IA contra IA: «jugador» = IA de nivel 1/2/3 con 12 luchadores distintos, mismas semillas en las tres reglas:
//   9a      = versión anterior (golpes con preparación, Sofi solo se transforma con el comando)
//   rápida  = solo la respuesta rápida del jugador (y su compensación de la CPU)
//   10a     = respuesta rápida + Sofi a media vida
// Es IA contra IA, no personas: sirve para comparar reglas, no para predecir a nadie. Uso: node sofi_equilibrio.mjs NIVEL SEMILLAS [vida daño]
// (vida y daño: multiplicadores de la sub-jefa que se prueban en la columna 10a; 9a y rápida usan siempre 1.35 / 1.2). SIN_JEFA=1: Sofi normal, sin multiplicadores.
import fs from 'node:fs'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../..', import.meta.url)), J = (p) => JSON.parse(fs.readFileSync(root + p, 'utf8')), cfg = J('data/config.json'), roster = J('data/roster.json');
const def = (id) => { const c = roster.characters.find((x) => x.id === id); return J(c.dir + c.char); };
const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date }; sb.window = sb; vm.createContext(sb); for (const s of ['engine/pg_rng.js', 'engine/pg_cinematics.js', 'engine/pg_sim.js', 'engine/pg_ai.js']) vm.runInContext(fs.readFileSync(root + s, 'utf8'), sb, { filename: s });
const { PGSim, PGAI } = sb, L = +process.argv[2] || 2, SEEDS = +process.argv[3] || 6, HP = +process.argv[4] || (process.env.SIN_JEFA ? 1 : 1.35), DM = +process.argv[5] || (process.env.SIN_JEFA ? 1 : 1.2), SOLO = process.argv[4] ? ['10a'] : null, BASE = process.env.SIN_JEFA ? [1, 1] : [1.35, 1.2], IDS = ['tobi', 'calavera', 'mateo', 'regente', 'cadena', 'nadia', 'diego_cancha', 'tatuado', 'gordo', 'morado', 'carmesi', 'cartel'], S = def('sofi');
const c0 = structuredClone(cfg); if (c0.encounter) c0.encounter.enabled = false;
const opts_hp = (o) => (o.mods ? o.mods[1].hp : BASE[0]);
function fight(id, seed, opts) { const D = [def(id), S], m = PGSim.createMatch(seed, c0, Object.assign({ mods: [{ hp: 1, damage: 1 }, { hp: BASE[0], damage: BASE[1] }] }, opts)); let tr = 0, r = m.round, t = 0; if (Math.abs(m.fighters[1].maxHp - 300 * opts_hp(opts)) > 1) throw new Error('modificador de vida no aplicado: ' + m.fighters[1].maxHp);
  for (let i = 0; i < 60 * 99 * 3 && !m.over; i++) { const a = PGAI.decide(m, m.fighters[0], m.fighters[1], L, D[0]), b = PGAI.decide(m, m.fighters[1], m.fighters[0], 2, D[1]); PGSim.step(m, D, [a, b]); m.events.length = 0; if (m.round !== r) { r = m.round; t = 0; } if (m.fighters[1].transformed && !t) { t = 1; tr++; } }
  return { win: m.winner === 0 ? 1 : m.winner === 1 ? 0 : 0.5, tr, rounds: m.round }; }
const out = {}; for (const [k, o] of [['9a', { vestiaAuto: false }], ['rápida', { human: [true, false], vestiaAuto: false }], ['10a', { human: [true, false], mods: [{ hp: 1, damage: 1 }, { hp: HP, damage: DM }] }]]) { if (SOLO && SOLO.indexOf(k) < 0) continue; let w = 0, n = 0, tr = 0, rd = 0; for (const id of IDS) for (let s = 1; s <= SEEDS; s++) { const r = fight(id, s * 911 + 13, o); w += r.win; n++; tr += r.tr; rd += r.rounds; } out[k] = `${(100 * w / n).toFixed(0)} % (${n} peleas; Sofi transformada en ${tr} de ${rd} rondas)`; }
console.log(`jugador nivel ${L} contra Sofi ${process.env.SIN_JEFA ? 'normal' : 'sub-jefa'}${SOLO ? ` (vida ×${HP}, daño ×${DM})` : ''}: ` + Object.entries(out).map(([k, v]) => k + ' ' + v).join(' · '));
