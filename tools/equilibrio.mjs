#!/usr/bin/env node
// EQUILIBRIO: torneo CPU contra CPU de todos contra todos (por los dos lados) y, si se pide, ajuste de config.balance.chars.
// Sustituye a tools/qa_20261106/{balance_roster,calibrar_balance}.cjs, que no vienen en esta edición; mismo método (nivel 3, victorias
// por pelea completa a dos rondas). Es una aproximación con la IA, no con personas. No escribe config.json: imprime los valores.
//   node tools/equilibrio.mjs [--raiz .] [--semillas 1] [--nivel 3] [--solo id,id] [--hilos 4] [--json salida.json] [--parche '{"id":1.1}'] [--desde 1: primera semilla; para comprobar, usa otras]
//   node tools/equilibrio.mjs --calibrar id,id|todos [--vueltas 5] [--limite 1.25] [--limites '{"id":1.6}']      busca el multiplicador con el que cada
//     uno gana ~50 %. --limite: cuánto puede alejarse, por × o por ÷, del que trae config.json (el daño cambia la RAÍZ: 1.25 = ±12 %);
//     volver a 1 (sus daños tal cual) siempre se permite. La CPU usa mal a algunos: sin límite, para igualarlos pegarían muchísimo más en manos de una persona.
import fs from "node:fs"; import vm from "node:vm"; import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads"; import { fileURLToPath } from "node:url";

const TOPE = [0.45, 2.2];   // más allá de esto un luchador pega raro en manos de una persona aunque la IA lo use mal (el máximo anterior era 2.197)
function cargar(root) {
  const J = (p) => JSON.parse(fs.readFileSync(root + p, "utf8")), sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakMap, Map, Set }; sb.window = sb; vm.createContext(sb);
  for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js"]) vm.runInContext(fs.readFileSync(root + s, "utf8"), sb, { filename: s });
  const cfg = J("data/config.json"); if (cfg.encounter) cfg.encounter.enabled = false;
  const defs = {}; for (const c of J("data/roster.json").characters) if (c.status === "playable" && c.char && fs.existsSync(root + c.dir + c.char)) defs[c.id] = J(c.dir + c.char);
  return { cfg, defs, PGSim: sb.PGSim, PGAI: sb.PGAI };
}
function pelea(E, cfg, a, b, seed, nivel) {
  const { PGSim, PGAI, defs } = E, D = [defs[a], defs[b]], m = PGSim.createMatch(seed, cfg), hp = [0, 0], est = [{ s: 0, u: 0, h: 0, p: 0 }, { s: 0, u: 0, h: 0, p: 0 }], last = [null, null], vistos = new Set();
  for (let i = 0; i < 18000 && !m.over; i++) {
    const x = PGAI.decide(m, m.fighters[0], m.fighters[1], nivel, D[0]), y = PGAI.decide(m, m.fighters[1], m.fighters[0], nivel, D[1]); PGSim.step(m, D, [x, y]);
    for (let k = 0; k < 2; k++) { const f = m.fighters[k], mv = f.move && D[k].moves[f.move]; if (mv && f.move !== last[k]) { if (mv.hidden) est[k].h++; else if (mv.super) est[k].u++; else if (mv.special && !(mv.seqStage >= 2)) est[k].s++; } last[k] = f.move; }
    for (const p of m.projectiles) if (!vistos.has(p)) { vistos.add(p); est[p.owner].p++; } }
  return { w: m.winner, r: m.round, est };
}
if (!isMainThread) {
  const E = cargar(workerData.root);
  parentPort.on("message", ({ lote, chars, nivel }) => { const cfg = structuredClone(E.cfg); Object.assign(cfg.balance.chars, chars || {});
    parentPort.postMessage(lote.map(([a, b, s]) => { const r = pelea(E, cfg, a, b, s, nivel); return [a, b, r.w, r.r, r.est]; })); });
} else {
  const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i < 0 ? d : process.argv[i + 1]; };
  const root = (arg("raiz", fileURLToPath(new URL("..", import.meta.url)))).replace(/\/?$/, "/"), semillas = +arg("semillas", 1), desde = +arg("desde", 1), nivel = +arg("nivel", 3), hilos = +arg("hilos", 4);
  const E = cargar(root), ids = Object.keys(E.defs), W = Array.from({ length: hilos }, () => new Worker(fileURLToPath(import.meta.url), { workerData: { root } }));
  // un torneo: solo = quienes interesan (contra todos); sin él, todos contra todos
  async function torneo(chars, solo, ns = semillas) {
    const L = []; for (const a of ids) for (const b of ids) if (a !== b && (!solo || solo.includes(a) || solo.includes(b))) for (let s = desde; s < desde + ns; s++) L.push([a, b, s * 7919 + ids.indexOf(a) * 131 + ids.indexOf(b) * 17]);
    const T = {}; for (const i of ids) T[i] = { n: 0, w: 0, r: 0, s: 0, u: 0, h: 0, p: 0 };
    let at = 0; await Promise.all(W.map((w) => new Promise((res, rej) => { const next = () => { if (at >= L.length) return res(); const lote = L.slice(at, at += 24); w.postMessage({ lote, chars, nivel }); };
      w.removeAllListeners("message"); w.removeAllListeners("error"); w.on("error", rej); w.on("message", (R) => { for (const [a, b, win, r, est] of R) [a, b].forEach((id, k) => { const t = T[id]; t.n++; t.r += r; if (win === k) t.w++; else if (win !== 1 - k) t.w += 0.5; for (const q in est[k]) t[q] += est[k][q]; }); next(); }); next(); })));
    return T;
  }
  const pct = (t) => 100 * t.w / t.n, base = E.cfg.balance.chars, val = (c, i) => c[i] ?? base[i] ?? 1, cal = arg("calibrar", null), t0 = Date.now();
  if (cal) {
    const solo = cal === "todos" ? ids : cal.split(","), P = JSON.parse(arg("parche", "{}")), C = {}, hist = {}; for (const i of solo) { C[i] = val(P, i); hist[i] = []; }
    const F = +arg("limite", 0), Fi = JSON.parse(arg("limites", "{}")), tope = (i, x) => { const f = Fi[i] || F, b = base[i] ?? 1; return +Math.min(TOPE[1], Math.max(TOPE[0], f ? Math.min(Math.max(b * f, 1), Math.max(Math.min(b / f, 1), x)) : x)).toFixed(3); };
    for (let v = 1, V = +arg("vueltas", 5); v <= V; v++) { const T = await torneo(C, solo); let peor = 0;
      for (const i of solo) { const p = pct(T[i]); hist[i].push([C[i], p]); peor = Math.max(peor, Math.abs(p - 50)); }
      console.log(`vuelta ${v} (${((Date.now() - t0) / 1000).toFixed(0)} s): peor desvío ${peor.toFixed(1)} puntos · fuera de 40-60 %: ${solo.filter((i) => Math.abs(pct(T[i]) - 50) > 10).length} de ${solo.length}` + (v === V ? "\n" + solo.map((i) => `${i} ×${C[i]} → ${pct(T[i]).toFixed(1)} %`).join(" · ") : ""));
      // paso: la proporción de victorias crece como una curva logística del poder (~6.2 por unidad de ln m, medido con los valores del _doc)
      if (v < V) for (const i of solo) { const p = Math.min(0.98, Math.max(0.02, pct(T[i]) / 100)); if (Math.abs(p - 0.5) > 0.02) C[i] = tope(i, C[i] * Math.exp(-Math.log(p / (1 - p)) / 6.2 * (v < 4 ? 0.9 : 0.6))); } }
    console.log(JSON.stringify(C));
  } else {
    const solo = arg("solo", null), P = JSON.parse(arg("parche", "{}")), T = await torneo(P, solo && solo.split(",")), n = (t, k) => (t[k] / t.r).toFixed(2);
    const sale = (solo ? solo.split(",") : ids).sort((a, b) => pct(T[b]) - pct(T[a])), S = ids.reduce((a, i) => { for (const k in T[i]) a[k] = (a[k] || 0) + T[i][k]; return a; }, {});
    for (const i of sale) console.log(`${i.padEnd(24)} gana ${pct(T[i]).toFixed(1).padStart(5)} %  (×${val(P, i)}, ${T[i].n} peleas) · por ronda: esp ${n(T[i], "s")} súp ${n(T[i], "u")} ocu ${n(T[i], "h")} proy ${n(T[i], "p")}`);
    const X = sale.map((i) => pct(T[i])); console.log(`— ${root} nivel ${nivel}: ${S.n / 2} peleas en ${((Date.now() - t0) / 1000).toFixed(0)} s · de ${Math.min(...X).toFixed(1)} a ${Math.max(...X).toFixed(1)} % · fuera de 40-60 %: ${X.filter((x) => x < 40 || x > 60).length} de ${X.length} · por ronda: esp ${n(S, "s")} súp ${n(S, "u")} ocu ${n(S, "h")} proy ${n(S, "p")}`);
    if (arg("json", null)) fs.writeFileSync(arg("json"), JSON.stringify(Object.fromEntries(sale.map((i) => [i, { gana: +pct(T[i]).toFixed(1), n: T[i].n }]))));
  }
  for (const w of W) w.terminate();
}
