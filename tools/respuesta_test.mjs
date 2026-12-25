// Prueba de la RESPUESTA DE LOS GOLPES (2026-12-22b, 10.ª entrega). El usuario: «ahora se sienten muy tardados en responder
// los golpes». Tres causas medidas (qa/runs/2026-12-22b): la preparación alargada de `tempo` × el 80 % de velocidad, el dibujo
// que salía un cuadro tarde, y la calidad Alta en teléfonos que no la aguantan. Aquí se vigila que no vuelvan:
// A) datos · B) golpes con el motor real, TODOS los luchadores: el de la persona sale con el arranque de sus datos; el de la
// CPU conserva su preparación · C) quién cuenta como persona según el modo (código real de pg_game.js) · D) orden real del
// bucle: calidad → pasos → escena → dibujo en el MISMO cuadro · E) calidad Automática con teléfonos sintéticos · F) su
// conexión en pg_game.js · G) opciones guardadas de versiones viejas · H) precalentado de hojas · I) medidor · J) la CPU
// compensada · K) interfaz.   Uso: node tools/respuesta_test.mjs
// Los milisegundos de verdad (navegador) se miden aparte: qa/runs/2026-12-22b/latencia.txt. TODO: VERIFICAR en teléfono real.
import fs from "node:fs"; import vm from "node:vm"; import crypto from "node:crypto";
const root = new URL("..", import.meta.url).pathname, read = p => fs.readFileSync(root + p, "utf8"), J = p => JSON.parse(read(p));
const cfg = J("data/config.json"), roster = J("data/roster.json");
let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x)) ? Object.fromEntries(Object.keys(x).sort().map(kk => [kk, x[kk]])) : x);
const load = (files, extra) => { const c = Object.assign({ console, Math, Object, Array, Number, String, Boolean, JSON, Date, Map, Set }, extra || {}); c.window = c.global = c; vm.createContext(c);
  for (const f of files) vm.runInContext(read(f), c, { filename: f }); return c; };
const SIM = load(["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js"]), { PGSim, PGAI } = SIM;
const Q = load(["engine/pg_quality.js"]).PGQuality;
const game = read("engine/pg_game.js"), fe = read("engine/pg_frontend.js");
const cut = (re, what) => { const m = game.match(re); ok(!!m, "pg_game.js define " + what); return m ? m[0] : ""; };
const playable = roster.characters.filter(c => c.char && c.status === "playable"), defs = {};
const def = id => defs[id] || (defs[id] = (c => J(c.dir + c.char))(roster.characters.find(x => x.id === id)));

console.log("=== A) DATOS ===");
{
  const H = cfg.tempo.human, V = cfg.ai.vsHuman, q = cfg.render.quality;
  ok(!!H && H.light === 0 && H.heavy === 0 && H.air === 0, "tempo.human: ligeros, fuertes y aéreos de la persona sin preparación extra");
  ok(!!H && H.special === 0.25 && H.super === 0.25, "tempo.human: en especiales y súpers queda un cuarto (la pose se alcanza a ver)");
  ok(["light", "heavy", "special", "super", "air"].every(k => cfg.tempo[k] && cfg.tempo[k].mul > 1), "la preparación de la CPU (tempo) sigue: se quitó solo a quien juega");
  const facil = (V && V["1"]) || {}, suave = (k) => facil[k] == null || facil[k] <= 1;   // Fácil puede agarrar menos (13.ª entrega), nunca atacar ni cubrirse más
  ok(!!V && Object.keys(facil).every(suave) && facil.react == null && facil.aggro == null && V["2"].react > 1 && V["3"].aggro > 1, "ai.vsHuman: Normal y Difícil compensadas; Fácil no se endurece en nada");
  ok(q.default === "auto" && Q.isAuto(cfg, "auto") && !Q.isAuto(cfg, "alta") && !Q.isAuto(cfg, "ahorro"), "calidad de fábrica: Automática (las otras no se mueven solas hacia arriba)");
  ok(canon(q.auto) === canon(Q.AUTO), "parámetros de Automática iguales en config y código");
  ok(typeof cfg.render.warmMpx === "number" && cfg.render.warmMpx > 0 && cfg.render.warmMpx <= 24, `precalentado: tope ${cfg.render.warmMpx} Mpx (${cfg.render.warmMpx * 4} MB de memoria de video)`);
  for (const [n, d] of [["tempo.human", H], ["ai.vsHuman", V]]) ok(/TODO: VERIFICAR/.test(d._doc), n + " conserva TODO: VERIFICAR jugando");
}

console.log("\n=== B) GOLPES CON EL MOTOR REAL (todos los luchadores) ===");
const N = () => ({ x: 0, down: false, up: false, block: false, upPress: false, punchPress: false, kickPress: false, specialPress: false, superPress: false });
// aprieta en el paso 0 y devuelve el paso en que el rival (quieto) recibe el golpe, los cuadros extra y la huella
function golpe(id, press, opts, tempoOn){
  const c = structuredClone(cfg); if (c.encounter) c.encounter.enabled = false; if (tempoOn === false) c.tempo.enabled = false;
  const D = [def(id), def(id)], m = PGSim.createMatch(11, c, opts), st = a => PGSim.step(m, D, [Object.assign(N(), a || {}), N()]);
  let g = 0; while (m.phase !== "fight" && g++ < 900) st();
  m.fighters[0].x = 400; m.fighters[1].x = 455; for (let i = 0; i < 4; i++) st();
  m.fighters[0].meter = (press.superPress ? 2 : 1) * 100;
  const f = m.fighters[0], o = m.fighters[1], hp = o.hp; let move = null, add = null, hit = -1;
  for (let t = 0; t < 70 && hit < 0; t++){ st(t === 0 ? press : press.x ? { x: press.x } : null); if (t === 0){ move = f.move; add = f.tempoAdd || 0; } if (o.hp < hp || o.state === "HITSTUN") hit = t; }
  return { move, add, hit, hash: crypto.createHash("sha1").update(JSON.stringify([m.fighters, m.frame])).digest("hex") };
}
{
  const P = [["puño", { punchPress: true }], ["patada", { kickPress: true }], ["puño fuerte", { punchPress: true, x: 1 }], ["patada fuerte", { kickPress: true, x: 1 }]];
  const human = { human: [true, false] }; let n = 0, conn = 0, bad = [], saved = 0, cpuBad = [], sp = 0, spBad = [];
  for (const c of playable) for (const [nom, p] of P){
    const h = golpe(c.id, p, human), d = golpe(c.id, p, undefined, false), old = golpe(c.id, p, undefined); if (!h.move) continue; n++;
    if (h.add !== 0 || h.move !== d.move || h.hit !== d.hit) bad.push(`${c.id} ${nom}: ${h.hit} / datos ${d.hit} (extra ${h.add})`);
    if (h.hit >= 0){ conn++; saved += old.hit - h.hit; }
    const cpu = golpe(c.id, p, { human: [false, true] }); if (cpu.hit !== old.hit || cpu.add !== old.add) cpuBad.push(c.id + " " + nom);
  }
  ok(n >= playable.length * 2 && conn > n * 0.8 && !bad.length, `${playable.length} luchadores, ${n} golpes normales de la persona (${conn} conectan a esa distancia): pegan en el paso exacto de sus datos, 0 cuadros extra${bad.length ? " — MAL: " + bad.slice(0, 4).join("; ") : ""}`);
  ok(saved / Math.max(1, conn) >= 2, `antes pegaban ${(saved / Math.max(1, conn)).toFixed(1)} pasos después en promedio (≈${Math.round(saved / Math.max(1, conn) * 1000 / 48)} ms a 80 %)`);
  ok(!cpuBad.length, `el lado que no es persona conserva su preparación en los ${n} golpes${cpuBad.length ? " — MAL: " + cpuBad.slice(0, 4).join("; ") : ""}`);
  for (const c of playable) for (const p of [{ specialPress: true }, { superPress: true }]){
    const h = golpe(c.id, p, human), old = golpe(c.id, p, undefined); if (!h.move || !old.add || old.add < 0) continue; sp++;
    if (h.add !== Math.round(old.add * 0.25) || h.move !== old.move) spBad.push(`${c.id} ${h.move}: ${old.add} -> ${h.add}`);
  }
  ok(sp > 20 && !spBad.length, `${sp} especiales y súpers de la persona: un cuarto de la preparación extra${spBad.length ? " — MAL: " + spBad.slice(0, 4).join("; ") : ""}`);
  ok(PGSim.quickAdd(-3, "x", { frames: { startup: 5 } }, false, cfg, null) === -3, "los golpes acelerados del combo (cuadros negativos) no se tocan");
  const a = golpe("tobi", { punchPress: true }, undefined), b = golpe("tobi", { punchPress: true }, {}), z = golpe("tobi", { punchPress: true }, { human: [false, false] });
  ok(a.hash === b.hash && a.hash === z.hash, "sin persona declarada la pelea es idéntica a la de antes (Reto contra un teléfono con versión vieja)");
}

console.log("\n=== C) QUIÉN CUENTA COMO PERSONA (código real de pg_game.js) ===");
{
  const src = cut(/  function humans\(\)\{[\s\S]*?\n  \}\n  function matchOpts\(teams\)\{[\s\S]*?\n[^\n]*return Object\.keys\(o\)\.length \? o : null; \}\n/, "humans y matchOpts");
  const run = (G, hr) => { const c = { G, PGStore: { get: k => k === "hitResponse" ? hr : null }, Object }; vm.createContext(c); vm.runInContext(src + "\nthis.r = matchOpts(null);", c); run.opts = c.r; return c.r && c.r.human ? Array.from(c.r.human) : null; };
  const t = (G, hr, want, msg) => { const r = run(G, hr); ok(JSON.stringify(r) === JSON.stringify(want), `${msg}: ${JSON.stringify(r)}`); };
  t({ mode: "arcade" }, "fast", [true, false], "Arcade: 1P persona, 2P CPU");
  t({ mode: "training" }, "fast", [true, false], "Entrenamiento: 1P");
  t({ mode: "versus" }, "fast", [true, true], "Versus en el mismo aparato: los dos");
  t({ mode: "team", teamVs: false }, "fast", [true, false], "Equipos contra la CPU: 1P");
  t({ mode: "team", teamVs: true }, "fast", [true, true], "Equipos entre dos personas: los dos");
  t({ mode: "arcade" }, "slow", null, "Opciones › Respuesta = Con preparación: como antes");
  t({ mode: "net", netCfg: { quick: 1, vestia: 1 } }, "slow", [true, true], "Reto Bluetooth: manda lo que acordaron los teléfonos, no la opción local");
  t({ mode: "net", netCfg: { vestia: 1 } }, "fast", null, "Reto contra versión vieja (no manda quick): como antes en los dos");
  const va = G => { run(G, "fast"); return run.opts ? run.opts.vestiaAuto : undefined; };
  ok(va({ mode: "net", netCfg: {} }) === false && va({ mode: "net" }) === false && va({ mode: "net", netCfg: { quick: 1, vestia: 1 } }) === undefined && va({ mode: "arcade" }) === undefined,
    "Sofi a media vida: solo se apaga en el Reto contra un teléfono que no la conoce");
}

console.log("\n=== D) ORDEN REAL DE UN CUADRO (startLoop) ===");
{
  const src = cut(/  function startLoop\(\)\{[\s\S]*?\n  \}\n/, "startLoop");
  function mk(o){
    const log = []; let raf = null, now = 1000;
    const G = { stepMs: 1000 / 48, smooth: true, paused: false, resultShown: false, match: { x: 0 }, meter: {}, lerpA: { n: "A" }, lerpB: { n: "B" },
      render: { render: () => log.push("escena") }, app: { render: () => log.push("dibujo") } };
    Object.assign(G, o || {});
    const c = { G, STEP_MS: 1000 / 60, MAX_STEPS: 5, Math, performance: { now: () => now }, requestAnimationFrame: f => { raf = f; return 1; }, gfxFeed: ms => log.push("calidad"),
      simStep: () => { log.push("paso"); return G._net === 0 ? false : undefined; }, lerpBegin(){}, lerpCommit(){}, lerpApply: () => { log.push("mezcla"); return 1; }, lerpRestore: () => log.push("restaura"),
      meterFrame: () => log.push("medidor"), checkOver: () => log.push("fin") };
    vm.createContext(c); vm.runInContext(src + "\nstartLoop();", c);
    return { G, c, log, frame(ms){ log.length = 0; now += ms; const f = raf; raf = null; f(now); return log.slice(); }, get raf(){ return raf; } };
  }
  const A = mk(), f1 = A.frame(21);
  ok(f1.join(" ") === "calidad paso mezcla escena restaura dibujo medidor fin", `cuadro con paso: ${f1.join(" → ")}`);
  const f2 = A.frame(16.7);
  ok(f2.join(" ") === "calidad mezcla escena restaura dibujo medidor fin", `cuadro sin paso (60 cuadros/s a 48 pasos/s): se dibuja igual (${f2.join(" → ")})`);
  const f3 = A.frame(62.5); ok(f3.filter(x => x === "paso").length === 3 && f3.filter(x => x === "dibujo").length === 1, "cuadro lento de 62 ms: 3 pasos y UN dibujo, el del último paso");
  A.G.paused = true; const f4 = A.frame(16.7); ok(!f4.includes("paso") && f4.includes("dibujo") && !f4.includes("medidor"), "en pausa se sigue dibujando, sin pasos ni medidor");
  A.G.paused = false; A.frame(1); A.G.render = null; const f5 = A.frame(21); ok(!f5.includes("dibujo"), "sin combate (render cerrado) no dibuja");
  A.G.running = false; A.frame(16); ok(A.raf === null, "al parar, el bucle no se vuelve a pedir");
  const B = mk(); B.G.render.render = () => { throw new Error("x"); }; let threw = false; try { B.frame(21); } catch (e){ threw = true; }
  ok(threw && B.log.includes("restaura") && B.raf !== null, "si la escena falla, la simulación recupera sus valores y el bucle sigue vivo");
  const D = mk({ _net: 0 }), f6 = D.frame(40); ok(f6.filter(x => x === "paso").length === 1 && f6.includes("dibujo"), "Reto Bluetooth esperando al otro: un intento y se dibuja lo que hay");
  ok(!/ticker\.start\(\)/.test(game) && (game.match(/app\.ticker\.stop\(\)/g) || []).length === 1, "el reloj de Pixi queda apagado: nadie más dibuja (antes dibujaba él, un cuadro tarde)");
  ok((game.match(/G\.app\.render\(\)/g) || []).length === 1, "un solo dibujo por cuadro en todo pg_game.js");
}

console.log("\n=== E) CALIDAD AUTOMÁTICA CON TELÉFONOS SINTÉTICOS ===");
const LAD = Q.ladder(cfg, 2.75), MPX = 873 * 393 / 1e6;
// teléfono de mentira: ms de la gráfica = base + porMpx·pixeles (la luz cuesta 15 % más); la pantalla muestra múltiplos de 1000/hz
const phone = o => (idx, k, calm) => { const s = LAD[idx], res = s.res * k, cost = o.base + o.per * MPX * res * res * (s.rim ? 1.15 : 1), hz = o.idle && calm > 0 ? o.idle : o.hz || 60, v = 1000 / hz; return v * Math.max(1, Math.ceil(cost / v - 1e-6)); };
const newS = () => ({ idx: 3, ceil: 0, fails: {}, drops: 0, fps: 0 });
function pelea(S, ph, plan){       // plan: [[ms de presentación, ms de pelea], …] (rondas). En la presentación la calma baja de a paso
  const A = new Q.Auto(cfg, LAD, S), ev = []; let idx = S.idx, k = 1, t = 0, dirty = 0;
  for (const [intro, fight] of plan) for (const [len, calmOn] of [[intro, true], [fight, false]]){ let e = 0; while (e < len){ const calm = calmOn ? Math.max(1, len - e) : 0, ms = ph(idx, k, calm); e += ms; t += ms;
    const r = A.feed(ms, calm); if (r){ idx = r.idx; k = r.k; ev.push({ t, idx, k, fight: !calmOn, calm }); } if (A.dirty){ A.dirty = false; dirty++; } } }
  return { A, S, ev, idx, k, dirty, up: ev.filter(e => e.fight && LAD[e.idx].res * e.k > 1 && e.k > 1).length };
}
const ROUNDS = [[5200, 30000], [1560, 30000], [1560, 30000]];
{
  const g = pelea(newS(), phone({ base: 2, per: 2 }), ROUNDS);
  ok(g.S.idx === 0 && g.k === 1 && g.ev.every(e => !e.fight || e.k === 1), `teléfono que va sobrado: queda en ×2 con luz tras la primera pelea (${g.A.log.map(x => x.a + " " + x.idx).join(" → ")})`);
  ok(g.ev.length && g.ev.every(e => !e.fight), "y no cambia nada mientras se pelea");
  const w = pelea(newS(), phone({ base: 8, per: 24 }), ROUNDS.concat(ROUNDS));
  ok(w.S.idx === 3 && w.S.ceil === 3 && w.S.fails[2] === 2, `teléfono débil: se queda en ×1 y tras 2 intentos fallidos ya no prueba (${w.A.log.map(x => x.a + " " + x.idx + " (" + x.fps + ")").join(" → ")})`);
  ok(w.ev.every(e => !e.fight) && w.idx === 3 && w.k === 1, "sus peleas corren siempre en ×1, a 60 cuadros/s");
  const md = pelea(newS(), phone({ base: 5, per: 8 }), ROUNDS);
  ok(md.S.idx > 0 && md.S.idx < 3 && md.k === 1, `teléfono medio: se queda en un escalón intermedio (×${LAD[md.S.idx].res}${LAD[md.S.idx].rim ? " con luz" : ""})`);
  const mg = phone({ base: 5, per: 8 })(md.S.idx, 1, 0); ok(mg <= 1000 / 60 + 1e-6, "y ahí mantiene 60 cuadros/s peleando");
  const p120 = pelea(newS(), phone({ base: 2, per: 2, hz: 120, idle: 60 }), ROUNDS.concat(ROUNDS));
  ok(p120.S.idx === 0, "pantalla de 120 que baja sola a 60 cuando nadie la toca: no cuenta como fallo, sube igual");
  const p120b = pelea(Object.assign(newS(), { fps: 120 }), phone({ base: 2, per: 2, hz: 120, idle: 60 }), ROUNDS);
  ok(p120b.S.idx === 0 && !p120b.S.fails[2], "lo mismo cuando ya se sabía que peleando iba a 120");
  // se queda corto por poco (uno de cada 6 cuadros llega doble: ≈56 cuadros/s): no se corta antes de tiempo, pero al final NO se acepta
  let nj = 0; const justo = (idx, k) => idx < 3 && ++nj % 6 === 0 ? 2000 / 60 : 1000 / 60, pj = pelea(newS(), justo, ROUNDS.concat(ROUNDS));
  ok(pj.S.idx === 3 && pj.S.fails[2] === 2 && pj.ev.every(e => !e.fight), "teléfono que se queda corto por poco (≈56 de 60): tampoco sube");
  const p90 = pelea(newS(), phone({ base: 2, per: 12, hz: 90 }), ROUNDS.concat(ROUNDS));
  ok(phone({ base: 2, per: 12, hz: 90 })(p90.S.idx, 1, 0) <= 1000 / 55, `pantalla de 90: nunca se queda por debajo de 55 cuadros/s (escalón ${p90.S.idx})`);
  const p30 = pelea(newS(), phone({ base: 2, per: 1, hz: 30 }), ROUNDS.concat(ROUNDS));
  ok(p30.S.idx === 3 && p30.ev.every(e => e.k === 1 && !(e.idx < 3)), "tope de 30 (ahorro de batería): no intenta subir");
}
{ // saltarse la presentación a media prueba
  const S = newS(), A = new Q.Auto(cfg, LAD, S), ph = phone({ base: 2, per: 2 }); let idx = 3, k = 1, e = 0, cancel = null;
  while (e < 900){ const ms = ph(idx, k, 1), r = A.feed(ms, 5200 - e); e += ms; if (r){ idx = r.idx; k = r.k; } }
  const testing = A.mode === "prueba" && k > 1; let calm = 600; while (calm > 0){ const ms = ph(idx, k, 1), r = A.feed(ms, calm); if (r){ idx = r.idx; k = r.k; cancel = calm; } calm -= ms; }
  ok(testing && cancel > 300 && k === 1 && idx === 3 && !S.fails[2], `si saltan la presentación a media prueba se cancela ahí mismo (quedaban ${Math.round(cancel)} ms), no al empezar a pelear, y sin castigo`);
}
{ // la pelea se pone lenta (se calentó): baja sola, rápido, y ese es el techo
  const S = Object.assign(newS(), { idx: 0, fps: 60 }), A = new Q.Auto(cfg, LAD, S), hot = phone({ base: 8, per: 12 }); let idx = 0, k = 1, t = 0, first = 0; const ev = [];
  while (t < 15000){ const ms = hot(idx, k, 0), r = A.feed(ms, 0); t += ms; if (r){ if (!first) first = t; idx = r.idx; k = r.k; ev.push(idx); } }
  ok(first > 0 && first < 4000 && hot(idx, 1, 0) <= 1000 / 55, `peleando va lento: afloja a los ${(first / 1000).toFixed(1)} s y termina a 60 cuadros/s (escalones ${ev.join(" → ")})`);
  ok(S.idx === idx && S.ceil === S.idx, "lo que tuvo que bajar queda como techo (no lo vuelve a probar hasta que caduque)");
  const S2 = Object.assign(newS(), { idx: 0, fps: 60 }), B = new Q.Auto(cfg, LAD, S2); let i2 = 0; for (t = 0; t < 2500;){ const ms = t < 1500 ? 40 : 1000 / 60, r = B.feed(ms, 0); t += ms; if (r) i2 = r.idx; }
  ok(i2 === 0, "un tirón de 1.5 s (un especial pesado) no la hace bajar");
  const S3 = Object.assign(newS(), { idx: 1, fps: 60 }), D = new Q.Auto(cfg, LAD, S3); let i3 = 1; for (t = 0; t < 30000;){ const ms = 1000 / 30, r = D.feed(ms, 0); t += ms; if (r) i3 = r.idx; }
  ok(i3 === 3 && S3.idx === 3, "si nada ayuda (el cuello no es la gráfica) se queda en lo más barato: manda la respuesta");
}
{ // memoria en el teléfono
  const M = new Map(), st = { getItem: k => M.has(k) ? M.get(k) : null, setItem: (k, v) => M.set(k, v), removeItem: k => M.delete(k) }, t0 = 1e12;
  ok(Q.remember(st, "auto", 2.75, LAD, 1, "watch", t0, 1) && (r => r && r.idx === 1 && r.ceil === 1)(Q.recall(st, cfg, "auto", 2.75, LAD, t0 + 1e6)), "recuerda el escalón y el techo");
  ok(Q.recall(st, cfg, "alta", 2.75, LAD, t0 + 1e6) === null && Q.recall(st, cfg, "auto", 2, LAD, t0 + 1e6) === null && Q.recall(st, cfg, "auto", 2.75, LAD, t0 + 8 * 864e5) === null, "no vale para otro nivel ni otra pantalla, y caduca a los 7 días");
  M.set(Q.KEY, JSON.stringify({ v: 1, level: "auto", dpr: 2.75, n: 4, step: 1, mode: "watch", t: t0 })); ok(Q.recall(st, cfg, "auto", 2.75, LAD, t0 + 5).ceil === 0, "guardado sin techo (versión anterior): puede volver a probar todo");
  const r2 = Q.recall(st, cfg, "auto", 2.75, LAD, t0 + 5); r2 && (r2.ceil = 9); M.set(Q.KEY, JSON.stringify({ v: 1, level: "auto", dpr: 2.75, n: 4, step: 1, mode: "watch", t: t0, ceil: 9 })); ok(Q.recall(st, cfg, "auto", 2.75, LAD, t0 + 5).ceil === 1, "un techo imposible se recorta al escalón guardado");
}

console.log("\n=== F) CONEXIÓN DE LA CALIDAD EN pg_game.js (código real) ===");
{
  const src = cut(/  function gfxBootRes\(\)\{[\s\S]*?\n  \/\/ "Resplandores"/, "el bloque de calidad (gfxBootRes … gfxSync)").replace(/\n  \/\/ "Resplandores"$/, "");
  const mk = (gfx, mode) => { const M = new Map(), sets = []; const st = { getItem: k => M.has(k) ? M.get(k) : null, setItem: (k, v) => { sets.push(v); M.set(k, v); }, removeItem: k => M.delete(k) };
    const c = load(["engine/pg_quality.js"], { devicePixelRatio: 2.75, localStorage: st, PGStore: { get: () => gfx } }); c.STEP_MS = 1000 / 60; const res = [];
    c.G = { mode, stepMs: 1000 / 48, paused: false, resultShown: false, match: { phase: "intro", phaseT: 251 }, app: { renderer: { resolution: 1, width: 873, height: 393, resize(w, h, r){ res.push(r); this.resolution = r; } } }, render: { setRim: on => !!on } };
    vm.runInContext(src + "\nthis.F = { gfxBootRes, gfxSetup, gfxFeed, gfxSync };", c); return { c, G: c.G, F: c.F, res, sets, M }; };
  const E = mk("auto", "arcade"), gx = E.F.gfxSetup(cfg), ph = phone({ base: 2, per: 2 });
  ok(!!E.G.qAuto && E.G.qGov === null && gx.level === "auto" && gx.rim === false && gx.sil === true && E.G.app.renderer.resolution === 1 && E.F.gfxBootRes() === 1, "Automática arranca en ×1, sin luz y con silueta");
  const play = (E, ms) => { let t = 0, kNow = 1; while (t < ms && E.G.match.phaseT > 0){ const s = E.c.PGQuality.state, d = ph(s.idx, s.k, 1); E.F.gfxFeed(d); t += d; E.G.match.phaseT = Math.max(0, E.G.match.phaseT - d / E.G.stepMs); } };
  play(E, 1e9);
  ok(E.G.qSess.idx < 3 && E.res.some(r => r === 1.95) && E.G.app.renderer.resolution === LAD[E.G.qSess.idx].res, `en la presentación prueba y sube: lienzo ${E.res.join(" → ")}`);
  ok(E.sets.length >= 1 && E.sets.length <= 3 && JSON.parse(E.sets[E.sets.length - 1]).step === LAD[E.G.qSess.idx].step, `guarda solo al comprobar un escalón (${E.sets.length} veces, no cada cuadro)`);
  E.G.match.phase = "fight"; E.G.match.phaseT = 0; const n0 = E.res.length; for (let i = 0; i < 600; i++) E.F.gfxFeed(1000 / 60); ok(E.res.length === n0 && E.c.PGQuality.state.k === 1, "peleando a 60 cuadros/s no toca el lienzo");
  E.G.paused = true; const f0 = E.G.qSess.fps; for (let i = 0; i < 200; i++) E.F.gfxFeed(200); ok(E.G.qSess.fps === f0 && E.res.length === n0, "en pausa no mide"); E.G.paused = false; E.G.resultShown = true; for (let i = 0; i < 200; i++) E.F.gfxFeed(200); ok(E.res.length === n0, "ni en la pantalla de resultado"); E.G.resultShown = false;
  const S = E.G.qSess; E.F.gfxSetup(cfg); ok(E.G.qSess === S && E.G.app.renderer.resolution === LAD[S.idx].res, "la siguiente pelea empieza en el escalón ya comprobado");
  const R = mk("auto", "net"); R.F.gfxSetup(cfg); play(R, 1e9); ok(R.res.length === 0 && R.G.qSess.idx === 3, "en el Reto Bluetooth no prueba en la presentación (el otro teléfono esperaría)");
  const A = mk("alta", "arcade"); A.F.gfxSetup(cfg); ok(A.G.qAuto === null && !!A.G.qGov && A.G.app.renderer.resolution === 2, "Alta elegida a mano: ×2 desde el principio, con la red de seguridad de antes");
  ok(/await app\.init\(\{[^}]*resolution: gfxBootRes\(\), autoDensity: true \}\);/.test(game), "el lienzo del menú arranca con esa resolución");
}

console.log("\n=== G) OPCIONES GUARDADAS ===");
{
  const open = saved => { const M = new Map(); if (saved !== undefined) M.set("pg_combate_opts_v1", typeof saved === "string" ? saved : JSON.stringify(saved));
    const c = load(["engine/pg_store.js"], { localStorage: { getItem: k => M.has(k) ? M.get(k) : null, setItem: (k, v) => M.set(k, v), removeItem: k => M.delete(k) } }); return c.PGStore; };
  ok(open().get("gfx") === "auto" && open().get("hitResponse") === "fast" && open().get("meter") === false, "teléfono nuevo: Automática, respuesta rápida, medidor apagado");
  const v9 = open({ gfx: "alta", gameSpeed: "80", volume: 0.3, unlocked: ["x"] });
  ok(v9.get("gfx") === "auto" && v9.get("volume") === 0.3 && v9.isUnlocked("x") && v9.get("hitResponse") === "fast", "de la 9.ª entrega con «alta» (era la de fábrica): pasa a Automática y conserva lo demás");
  ok(open({ gfx: "media" }).get("gfx") === "media" && open({ gfx: "ahorro" }).get("gfx") === "ahorro", "Media y Ahorro, elegidas a mano, se respetan");
  ok(open({ gfx: "alta", gfxV: 2 }).get("gfx") === "alta", "«Alta» elegida en esta versión se respeta");
  const s = open({ gfx: "alta" }); s.set("gfx", "alta"); ok(s.get("gfx") === "alta" && s.get("gfxV") === 2, "y volver a elegir Alta queda guardada como elegida");
  ok(open("{roto").get("gfx") === "auto" && open("null").get("gfx") === "auto", "un guardado dañado no rompe el juego (opciones de fábrica)");
}

console.log("\n=== H) PRECALENTADO DE HOJAS (engine/pg_loader.js) ===");
{
  const L = load(["engine/pg_loader.js"], { PIXI: { Assets: {} } }).PGLoader, src = (n, w, h) => ({ n, pixelWidth: w, pixelHeight: h, autoGarbageCollect: true }), tx = s => [{ source: s }];
  const base = src("base", 1000, 1000), hit = src("golpes", 1000, 500), esp = src("especial", 2000, 1000), fin = src("victoria", 500, 500), ves = src("vestia", 1000, 1000), sp = src("chispas", 512, 512), pow = src("fuego", 1024, 1024);
  const ch = { def: { moves: { punch: { clip: "p" }, fb: { clip: "s", special: true }, mixto: { clip: "m", super: true }, mixto2: { clip: "m" }, tr: { clip: "t", transformsInto: true } } }, clips: { idle: tx(base), p: tx(hit), s: tx(esp), m: tx(hit), t: tx(ves), result_victory: tx(fin), walk_vestia: tx(ves), nada: [] } };
  const fx = { anims: { a: { tex: tx(sp) }, b: { tex: tx(pow) } }, hitsparks: { golpe: { anim: "a" } } };
  const order = L.matchSources([ch, ch], fx).map(s => s.n); ok(order.join(" ") === "base golpes chispas especial vestia fuego victoria", `orden de urgencia y sin repetir (los dos lados usan el mismo luchador): ${order.join(" > ")}`);
  ok(L.matchSources([ch], fx, { chispa: tx(sp)[0], nada: null }).map(s => s.n).join(" ").startsWith("chispas base golpes"), "las texturas chicas de partículas van antes que todo");
  ok(L.matchSources([ch, null], null).length === 5, "sin efectos de sprite (Simples) ni segundo luchador: no falla");
  const up = [], R = { texture: { initSource: s => up.push(s.n) } }, all = L.matchSources([ch], fx), w = L.warm(R, all, 3.02);
  ok(up.join(" ") === "base golpes chispas vestia victoria" && w.skipped === 2 && w.mpx <= 3.02, `con tope de 3.02 Mpx sube lo urgente que cabe (${up.join(", ")}) y deja ${w.skipped} para cuando se dibujen`);
  ok(base.autoGarbageCollect === false && esp.autoGarbageCollect === true, "lo subido queda fijo durante la pelea; lo que no cupo sigue como antes");
  L.cool([base, hit], [hit]); ok(base.autoGarbageCollect === true && hit.autoGarbageCollect === false, "relevo de equipo: se suelta solo lo que ya nadie usa");
  ok(L.warm(null, all, 16).n === 0 && L.warm(R, all, 0).n === 0 && L.warm({}, all, 16).n === 0, "sin gráfica o con tope 0: no hace nada");
  ok(/    warmUp\(null\);\n/.test(game) && game.indexOf("warmUp(null);") < game.indexOf("    startLoop();\n"), "la pelea lo hace antes de arrancar el bucle");
  ok((game.match(/if \(prev\) warmUp\(prev\);/g) || []).length === 2, "y en los relevos y la revancha de Equipos");
}

console.log("\n=== I) MEDIDOR DE RESPUESTA ===");
{
  const M = new Q.Meter(); let t = 1000, upd = 0; const fr = (free, atk, tap) => { t += 16; if (M.frame(16, t, free, atk, tap)) upd++; };
  for (let i = 0; i < 40; i++) fr(true, false, 0); ok(upd === 1 && Math.round(M.fps) === 63 && /^63 cuadros\/s · nitidez ×1\.5 · golpe —$/.test(M.text(1.5)), `sin golpes todavía: «${M.text(1.5)}»`);
  let tap = t + 6; fr(false, true, tap); ok(M.hits.length === 1 && M.hits[0] === 10, "toque libre → ataque dibujado en ese cuadro: 10 ms");
  fr(false, true, tap); fr(true, false, tap); ok(M.hits.length === 1, "el mismo toque no se cuenta dos veces");
  fr(false, true, 0); const busy = t + 3; fr(false, true, busy); fr(true, false, busy); fr(false, true, busy); ok(M.hits.length === 1, "toque mientras ya pegaba (esperó a que acabara el otro golpe): no cuenta");
  fr(true, false, busy); tap = t + 4; fr(true, false, tap); fr(false, true, tap); ok(M.hits.length === 2 && M.hits[1] === 28, "si el paso cayó en el cuadro siguiente, se mide completo (28 ms)");
  fr(true, false, tap); tap = t + 4; fr(false, false, tap); fr(false, true, tap); ok(M.hits.length === 2, "lo golpearon antes de que saliera: no cuenta");
  for (let i = 0; i < 20; i++){ fr(true, false, tap); tap = t + 8; fr(false, true, tap); } ok(M.hits.length === 9 && M.median() === 8, "se queda con los 9 últimos y muestra la mediana");
  const inp = load(["engine/pg_input.js"], { performance: { now: () => 5 } }).PGInput, C = new inp.Controller(), H = {}; C.attachKeyboard({ addEventListener: (e, f) => { H[e] = f; }, removeEventListener(){} });
  const key = (k, ts) => H.keydown({ key: k, timeStamp: ts, preventDefault(){} }); key("a", 10); ok(C.tapAt === 0, "caminar no cuenta como toque de ataque"); key("j", 20); key("j", 30); ok(C.tapAt === 20, "tecla mantenida (repetición): cuenta la primera vez");
  ok(/if \(G\.meter && !G\.paused\) meterFrame\(frameMs\);/.test(game) && /G\.match=null; G\.meter=null; meterSetup\(\);/.test(game), "se mide después de dibujar y se quita al salir de la pelea");
}

console.log("\n=== J) LA CPU COMPENSADA (engine/pg_ai.js) ===");
{
  // mismos dos luchadores y semillas; se cuenta qué hace la CPU (2P) contra una persona con respuesta rápida o sin ella
  // (golpes, no entradas a atacar: desde el 2026-12-24 encadena hasta cuatro sin salir del estado)
  function cpu(level, human, seeds){ let atk = 0, blk = 0, steps = 0; for (let s = 1; s <= seeds; s++){ const c = structuredClone(cfg); if (c.encounter) c.encounter.enabled = false; const D = [def("mateo"), def("calavera")], m = PGSim.createMatch(s * 77, c, human ? { human: [true, false] } : undefined); let prev = null, pf = 1e9;
    for (let i = 0; i < 1500 && !m.over; i++){ const a = PGAI.decide(m, m.fighters[0], m.fighters[1], 2, D[0]), b = PGAI.decide(m, m.fighters[1], m.fighters[0], level, D[1]); PGSim.step(m, D, [a, b]); m.events.length = 0; steps++;
      const f = m.fighters[1]; if (f.move && (f.move !== prev || f.moveFrame < pf)) atk++; if (b.block) blk++; prev = f.move; pf = f.moveFrame || 0; } } return { atk: atk / steps * 2880, blk }; }
  const base = cpu(2, false, 24), comp = cpu(2, true, 24); ok(comp.atk > base.atk, `Normal contra respuesta rápida pega más seguido (${base.atk.toFixed(1)} → ${comp.atk.toFixed(1)} por minuto)`);
  const src = (read("engine/pg_ai.js").match(/  function versus\([\s\S]*?\n  \}\n/) || [])[0]; ok(!!src, "pg_ai.js define versus");
  const c = { Object, isFinite }; vm.createContext(c); vm.runInContext(src + "\nthis.versus = versus;", c); const T = { react: 0.8, aggro: 0.1, gap: 7 }, AI = { vsHuman: { "2": { react: 1.3, aggro: 1.8 } } };
  const r = c.versus(AI, 2, T, { human: [true, false] }, 0); ok(r.react === 0.95 && Math.abs(r.aggro - 0.18) < 1e-12 && r.gap === 7 && T.react === 0.8, "multiplica reacción y agresividad (tope 0.95) sin tocar los datos originales");
  ok(c.versus(AI, 2, T, { human: [true, false] }, 1) === T && c.versus(AI, 2, T, {}, 0) === T && c.versus(AI, 1, T, { human: [true, true] }, 0) === T, "sin persona, contra otra CPU o en Fácil: igual que antes");
}

console.log("\n=== K) INTERFAZ ===");
ok(/opt\("Respuesta de tus golpes", "Rápida = [^"]*", seg\(\["Rápida", "Con preparación"\]/.test(fe), "Opciones › Partida: «Respuesta de tus golpes» (Rápida / Con preparación)");
ok(/seg\(\["Automática", "Alta", "Media", "Ahorro"\], gq, function\(i\)\{ S\.set\("gfx", GQ\[i\]\);/.test(fe) && /GQ = \["auto", "alta", "media", "ahorro"\]/.test(fe), "Opciones › Pantalla: «Calidad gráfica» con Automática primero");
ok(/si el teléfono no aguanta, los golpes tardan más en verse/.test(fe), "la ayuda dice lo que cuesta poner Alta en un teléfono que no aguanta");
ok(/opt\("Medidor de respuesta", "[^"]*sin contar lo que tarde la pantalla[^"]*", sw\("meter"\)\)/.test(fe), "Opciones › Pantalla: «Medidor de respuesta», y dice lo que NO mide");
ok(/#pg-meter\{[^}]*pointer-events:none/.test(read("styles/game.css")), "el medidor no recibe toques (no estorba a los controles)");
ok(read("game.html") === read("index.html"), "index.html = game.html");
console.log(fails ? `\nFALLAS: ${fails}` : "\nTODO OK"); process.exit(fails ? 1 : 0);
