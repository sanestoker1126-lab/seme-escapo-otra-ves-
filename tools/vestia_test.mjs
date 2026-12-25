// Prueba del Modo Vestía (La Sofi) con el motor real en Node, sin navegador. Uso: node tools/vestia_test.mjs
// 1) ↓↘→↓↘→ + Patada con barra llena -> modo_vestia; al terminar: transformed, letrero 'vestia', evento y FX.
// 2) Ya transformada: el mismo comando NO repite la Vestía (una vez por ronda).
// 3) En MAX sin transformar: el comando da la Vestía (no el Arcano); en MAX ya transformada: da el Arcano (dm_oculto).
// 4) Determinismo: dos corridas iguales dan el mismo MatchState.
// 5) Barra en 3 cargas (2026-12-21): el Arcano cuesta las 3 también en MAX; con la barra llena, Especial lo suelta solo si
//    ya está transformada (requiresTransformed); sin transformar, Súper da su súper normal.
// 6) A MEDIA VIDA (2026-12-22): se transforma sola al quedar con la mitad o menos, sin costo, una vez por ronda, en cuanto
//    pisa el suelo y puede actuar; queda transformada en el cuadro donde cambia de ropa (si la interrumpen después, sigue).
// 7) Golpes aéreos solo en Modo Vestía (inputs.airVestia). 8) Reto contra un teléfono viejo (vestiaAuto:false): reglas de antes.
// 9) Peleas completas CPU contra CPU y por equipos. 10) Cuadros y cajas: lo que los datos piden existe en la hoja.
import fs from "node:fs"; import vm from "node:vm"; import crypto from "node:crypto";
const root = new URL("..", import.meta.url).pathname;
const J = p => JSON.parse(fs.readFileSync(root + p, "utf8"));
const cfg = J("data/config.json"), roster = J("data/roster.json");
const def = id => { const c = roster.characters.find(x => x.id === id); return J(c.dir + c.char); };
const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date }; sb.window = sb; vm.createContext(sb);
for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js"]) vm.runInContext(fs.readFileSync(root + s, "utf8"), sb, { filename: s });
const { PGSim } = sb; let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };
const N = () => ({ x: 0, down: false, up: false, block: false, upPress: false, punchPress: false, kickPress: false, specialPress: false, superPress: false });
const QCF2K = [{ down: true }, { down: true, x: 1 }, { x: 1 }, { down: true }, { down: true, x: 1 }, { x: 1, kickPress: true }];
function run(setup, seed = 7) {
  const D = [def("sofi"), def("tobi")], m = PGSim.createMatch(seed, structuredClone(cfg)); const log = { moves: [], ev: [], notice: [], fx: [] };
  const step = (inp0) => { PGSim.step(m, D, [Object.assign(N(), inp0 || {}), N()]); const f = m.fighters[0];
    if (f.move && log.moves[log.moves.length - 1] !== f.move) log.moves.push(f.move);
    for (const e of m.events) log.ev.push(e.t); m.events.length = 0;
    if (m.notice.kind && log.notice[log.notice.length - 1] !== m.notice.kind) log.notice.push(m.notice.kind);
    for (const x of m.fx) if (x.kind === "vestia_burst" && !log.fx.includes(x)) log.fx.push(x); };
  let g = 0; while (m.phase !== "fight" && g++ < 600) step();
  const cmd = () => { for (const s of QCF2K) { step({ x: s.x ? m.fighters[0].facing : 0, down: !!s.down, kickPress: !!s.kickPress }); step(); } for (let i = 0; i < 160; i++) step(); };
  setup(m, cmd, step); return { m, log, hash: crypto.createHash("sha1").update(JSON.stringify(m)).digest("hex") };
}
// 1 y 2
let r = run((m, cmd) => { m.fighters[0].meter = m.fighters[0].maxMeter; cmd(); m.fighters[0].meter = m.fighters[0].maxMeter; cmd(); });
ok(r.log.moves.filter(x => x === "modo_vestia").length === 1, `Vestía una sola vez por ronda (moves: ${r.log.moves.join(",")})`);
ok(r.m.fighters[0].transformed === true, "queda transformada");
ok(r.log.ev.includes("vestia") && r.log.notice.includes("vestia") && r.log.fx.length === 1, `letrero, evento y estallido (ev ${[...new Set(r.log.ev)].join(",")})`);
// 3
r = run((m, cmd) => { const f = m.fighters[0]; f.meter = f.maxMeter; f.maxMode = true; f.maxT = 9999; cmd(); });
ok(r.log.moves[0] === "modo_vestia" && !r.log.moves.includes("dm_oculto"), `MAX sin transformar -> Vestía (moves: ${r.log.moves.join(",")})`);
r = run((m, cmd) => { const f = m.fighters[0]; f.transformed = true; f.maxMode = true; f.maxT = 9999; f.meter = f.maxMeter; cmd(); });
ok(r.log.moves[0] === "dm_oculto", `MAX ya transformada y barra llena -> Arcano Oculto (moves: ${r.log.moves.join(",")})`);
// 5
r = run((m, cmd) => { const f = m.fighters[0]; f.transformed = true; f.maxMode = true; f.maxT = 9999; f.meter = 200; cmd(); });
ok(!r.log.moves.includes("dm_oculto"), `MAX transformada con 2 cargas: sin Arcano (cuesta 3) (moves: ${r.log.moves.join(",")})`);
r = run((m, cmd, step) => { const f = m.fighters[0]; f.transformed = true; f.meter = f.maxMeter; step({ specialPress: true }); for (let i = 0; i < 30; i++) step(); });
ok(r.log.moves[0] === "dm_oculto" && r.m.fighters[0].meter < 300, `barra llena + Especial, transformada -> Arcano (moves: ${r.log.moves.join(",")})`);
r = run((m, cmd, step) => { const f = m.fighters[0]; f.meter = f.maxMeter; step({ superPress: true }); for (let i = 0; i < 30; i++) step(); });
ok(r.log.moves[0] === "super_festiva" && !r.log.moves.includes("dm_oculto"), `barra llena + Súper SIN transformar -> su súper (no el Arcano) (moves: ${r.log.moves.join(",")})`);
// 4
const a = run((m, cmd) => { m.fighters[0].meter = m.fighters[0].maxMeter; cmd(); }), b = run((m, cmd) => { m.fighters[0].meter = m.fighters[0].maxMeter; cmd(); });
ok(a.hash === b.hash, "determinismo (misma entrada = mismo MatchState)");
// 6 · media vida
const HALF = 0.5, V = def("sofi").moves.modo_vestia, STEP = 60 / def("sofi").clips.modo_vestia.fps;
function libre(opts, cb, seed = 11, ids = ["sofi", "tobi"]) {   // partida en pelea; cb(m, paso) con entradas por lado
  const D = ids.map(def), m = PGSim.createMatch(seed, structuredClone(cfg), opts || undefined), log = { ev: [], moves: [], tr: -1 };
  const paso = (a, b) => { PGSim.step(m, D, [Object.assign(N(), a || {}), Object.assign(N(), b || {})]); const f = m.fighters[0];
    for (const e of m.events) log.ev.push(e.t); m.events.length = 0; if (f.move && log.moves[log.moves.length - 1] !== f.move) log.moves.push(f.move); if (f.transformed && log.tr < 0) log.tr = m.tick; };
  let g = 0; while (m.phase !== "fight" && g++ < 600) paso(); log.ev.length = 0; cb(m, paso, log, D); return { m, log, f: m.fighters[0] };
}
const vida = (f, k) => { f.hp = Math.floor(f.maxHp * k); };
r = libre(null, (m, paso) => { vida(m.fighters[0], HALF); m.fighters[0].hp += 1; for (let i = 0; i < 60; i++) paso(); });
ok(!r.f.transformed && !r.log.moves.length, `con más de la mitad de la vida (${r.f.hp}/${r.f.maxHp}) no se transforma`);
r = libre(null, (m, paso, log) => { const f = m.fighters[0]; vida(f, HALF); f.meter = 0; paso(); log.start = f.move; log.inv = f.invuln; log.t0 = m.tick; for (let i = 0; i < 260; i++) paso(); });
ok(r.log.start === "modo_vestia" && r.log.inv === V.invulnFrames, `a la mitad exacta (${r.f.hp}/${r.f.maxHp}) arranca sola en el primer paso libre, invencible ${r.log.inv} pasos`);
const PREMIO = (def("sofi").autoTransform.charges || 0) * cfg.meter.stock;   // 2026-12-22c: al transformarse sola gana cargas (autoTransform.charges) para usar ya sus ataques nuevos
ok(r.f.transformed && PREMIO === 100 && r.f.meter === PREMIO && r.log.moves.join() === "modo_vestia", `queda transformada, sin gastar barra, con ${PREMIO / 100} carga de regalo (barra ${r.f.meter}) y una sola vez`);
ok(!r.log.ev.includes("angelic") && r.log.ev.filter(e => e === "super").length === 1 && r.log.ev.includes("vestia"), `presentación propia: súper + rugido, sin coro del Arcano (${[...new Set(r.log.ev)].join(",")})`);
{ const freeze = V.cinematic.freeze, esperado = V.transformFrame * STEP; const d = r.log.tr - r.log.t0 - freeze;
  ok(Math.abs(d - esperado) <= 2, `cambia en el cuadro ${V.transformFrame} del dibujo: ${d} pasos tras la pausa (esperado ${esperado} ± 2)`); }
// en el aire o aturdida: espera
r = libre(null, (m, paso, log) => { const f = m.fighters[0]; paso({ upPress: true, up: true }); for (let i = 0; i < 10; i++) paso({ up: true }); vida(f, 0.3); log.aire = !f.grounded; for (let i = 0; i < 200 && !f.move; i++){ paso(); if (!f.grounded && f.move) log.mal = true; } });
ok(r.log.aire && !r.log.mal && r.f.move === "modo_vestia" && r.f.grounded, "si cae a la mitad en el aire, espera a pisar el suelo");
r = libre(null, (m, paso, log) => { const [f, o] = m.fighters; o.x = f.x + 60; f.hp = Math.floor(f.maxHp * HALF) + 3; for (let i = 0; i < 40 && f.state !== "HITSTUN"; i++) paso({}, i === 0 ? { punchPress: true } : {}); log.st = f.state; for (let i = 0; i < 60 && !f.move; i++) paso(); });
ok(r.log.st === "HITSTUN" && r.f.move === "modo_vestia", "si la mitad llega por un golpe, primero termina de recibirlo y luego se transforma");
// interrumpida DESPUÉS de cambiar de ropa: sigue transformada (antes volvía a su forma normal y perdía el modo toda la ronda)
r = libre(null, (m, paso, log) => { const [f, o] = m.fighters; vida(f, HALF); for (let i = 0; i < 400 && !(f.move === "modo_vestia" && f.invuln === 0 && f.clipTime >= V.invulnFrames); i++) paso();
  log.antes = f.transformed; o.x = f.x + 58; o.facing = -1; o.invuln = 40; for (let i = 0; i < 60 && f.state === "SUPER"; i++) paso({}, i === 0 ? { punchPress: true } : {}); log.st = f.state; for (let i = 0; i < 200; i++) paso(); });
ok(r.log.antes === true && r.log.st === "HITSTUN" && r.f.transformed && r.log.moves.filter(x => x === "modo_vestia").length === 1, `golpeada a media transformación (${r.log.st}): conserva el Modo Vestía y no lo repite`);
// ya transformada con el comando: al llegar a la mitad no se repite
r = libre(null, (m, paso) => { const f = m.fighters[0]; f.transformed = true; vida(f, 0.3); for (let i = 0; i < 80; i++) paso(); });
ok(!r.log.moves.length && !r.f.ragePending, "si ya se transformó con el comando, a media vida no se repite");
// ronda 2: otra vez
r = libre(null, (m, paso, log) => { vida(m.fighters[0], HALF); for (let i = 0; i < 300; i++) paso(); log.r1 = m.fighters[0].transformed; m.fighters[1].hp = 0; m.fighters[1].hp = 1; m.timer = 1;
  for (let i = 0; i < 900 && !(m.round === 2 && m.phase === "fight"); i++) paso(); log.r2ini = m.fighters[0].transformed; log.ronda = m.round; vida(m.fighters[0], HALF); for (let i = 0; i < 300; i++) paso(); });
ok(r.log.r1 && r.log.ronda === 2 && r.log.r2ini === false && r.f.transformed, "ronda 2: empieza normal y se vuelve a transformar a media vida");
// daño de las garras de la transformación: igual que con el comando de antes (sin el +20 %)
const garras = (opts) => { let dmg = 0; libre(opts, (m, paso) => { const [f, o] = m.fighters; if (opts){ f.meter = 200; } else vida(f, HALF); o.x = f.x + 62; const h0 = o.hp;
  if (opts) for (const s of QCF2K) { paso({ x: s.x ? f.facing : 0, down: !!s.down, kickPress: !!s.kickPress }); paso(); } for (let i = 0; i < 260; i++){ paso(); if (f.move === "modo_vestia") dmg = h0 - o.hp; } }); return dmg; };
{ const a6 = garras(null), b6 = garras({ vestiaAuto: false }); ok(a6 > 0 && a6 === b6, `las garras de la transformación hacen el mismo daño que antes (${a6} y ${b6})`); }
// 7 · golpes aéreos
const aereo = (boton, tr, opts, dist = 110, espera = 24) => libre(opts || null, (m, paso, log) => { const [f, o] = m.fighters; f.transformed = tr; o.x = f.x + dist; const h0 = o.hp; paso({ upPress: true, up: true, x: 1 }); for (let i = 0; i < espera; i++) paso({ up: true, x: 1 });
  for (let i = 0; i < 40 && !f.grounded; i++){ const n = log.ev.length, h = o.hp; paso(i === 0 ? { [boton]: true } : {}); if (o.hp < h && !log.golpe) log.golpe = { ev: log.ev.slice(n), fx: m.fx.filter(x => x.t === "hit" && x.life > 0).map(x => x.kind) }; } log.dmg = h0 - o.hp; });
{ const p = aereo("punchPress", true), k = aereo("kickPress", true), n = aereo("kickPress", false), np = aereo("punchPress", false);
  ok(p.log.moves[0] === "j_punch" && k.log.moves[0] === "j_kick", `en Modo Vestía pega en el aire (${p.log.moves[0]}, ${k.log.moves[0]})`);
  ok(k.log.dmg > 0, `la patada voladora conecta al caer sobre el rival (daño ${k.log.dmg})`);
  const z = [80, 110, 140].flatMap(d => [18, 22, 26, 30].map(e => aereo("punchPress", true, null, d, e))).find(r => r.log.dmg > 0);
  ok(z && z.log.moves[0] === "j_punch", `el zarpazo aéreo también conecta (daño ${z ? z.log.dmg : 0})`);
  // chispa con dibujo y sonido en el MISMO paso del golpe (el sonido de cada tipo lo reproduce tools/chispa_sonido_test.mjs)
  const spark = J("data/fx_library.json").hitsparks, SND = ["light", "heavy", "head"];
  for (const [n, g] of [["zarpazo", z && z.log.golpe], ["patada", k.log.golpe]]) ok(g && g.fx.some(x => spark[x] && spark[x].anim) && g.ev.some(e => SND.includes(e)), `${n}: chispa (${g && g.fx.join()}) y sonido (${g && g.ev.join()}) en el paso del golpe`);
  // 2026-12-22c: en su forma normal pega en el aire con su propio dibujo de salto (tools/golpes_salto.py); los del modo, nunca.
  // 2026-12-23: y la patada tiene el suyo (tools/golpes_propios.py)
  ok(np.log.moves.join() === "j_salto" && n.log.moves.join() === "j_patada", `en su forma normal cada botón saca su golpe de salto propio (${np.log.moves}, ${n.log.moves}); los del Modo Vestía no salen`); }
// 8 · reglas de antes (Reto contra un teléfono viejo)
r = libre({ vestiaAuto: false }, (m, paso) => { vida(m.fighters[0], 0.3); for (let i = 0; i < 200; i++) paso(); });
ok(!r.f.transformed && !r.log.moves.length, "vestiaAuto:false -> no se transforma sola");
ok(aereo("kickPress", true, { vestiaAuto: false }).log.moves.every(m => m === "j_patada"), "vestiaAuto:false -> en el aire, ninguno de los golpes del Modo Vestía");
r = libre({ vestiaAuto: false }, (m, paso, log) => { const f = m.fighters[0]; f.meter = 200; for (const s of QCF2K) { paso({ x: s.x ? f.facing : 0, down: !!s.down, kickPress: !!s.kickPress }); paso(); } log.t0 = m.tick; for (let i = 0; i < 300; i++){ paso(); if (f.transformed && log.fin == null) log.fin = f.move; } });
ok(r.f.transformed && r.log.fin === null, "vestiaAuto:false -> con el comando queda transformada al TERMINAR el golpe, como antes");
// 9 · peleas completas de la CPU
{ const { PGAI } = sb, juega = (seed, opts, ids) => { const D = ids.map(def), byId = Object.fromEntries(ids.map((id, i) => [id, D[i]]));
    const m = PGSim.createMatch(seed, structuredClone(cfg), opts || undefined); let cambios = 0, prev = [false, false], bajo = 0, prevR = 1, pase = [false, false];
    for (let g = 0; g < 60 * 400 && !m.over; g++){ const T = m.teams, d = T ? [byId[T[0].ids[T[0].cur]], byId[T[1].ids[T[1].cur]]] : D.slice(0, 2);
      if (m.round !== prevR){ prevR = m.round; prev = [false, false]; pase = [false, false]; }
      PGSim.step(m, d, [PGAI.decide(m, m.fighters[0], m.fighters[1], 3, d[0]), PGAI.decide(m, m.fighters[1], m.fighters[0], 3, d[1])]); m.events.length = 0;
      for (const s of [0, 1]) if (d[s].id === "sofi"){ const f = m.fighters[s]; if (f.transformed && !prev[s]) cambios++; prev[s] = f.transformed; if (!pase[s] && f.hp > 0 && f.hp <= f.maxHp / 2){ pase[s] = true; bajo++; } } }
    return { m, cambios, bajo, hash: crypto.createHash("sha1").update(JSON.stringify(m)).digest("hex") }; };
  let cam = 0, baj = 0, fin = 0; const n = 12; for (let i = 0; i < n; i++){ const x = juega(100 + i, null, i % 2 ? ["tobi", "sofi"] : ["sofi", "tobi"]); cam += x.cambios; baj += x.bajo; fin += x.m.over ? 1 : 0; }
  ok(fin === n && baj >= n / 2 && cam >= baj * 0.8, `CPU contra CPU: ${n} peleas terminan; Sofi llegó a media vida ${baj} rondas y se transformó ${cam}`);
  ok(juega(77, null, ["sofi", "tobi"]).hash === juega(77, null, ["sofi", "tobi"]).hash, "pelea completa determinista (misma semilla = mismo estado final)");
  const eq = juega(5, { teams: [["sofi"], ["tobi", "calavera", "mateo"]] }, ["sofi", "tobi", "calavera", "mateo"]);
  ok(eq.m.over && eq.cambios >= 1, `equipos (Sofi sola contra tres): termina en la ronda ${eq.m.round}, transformaciones ${eq.cambios}`); }
// 10 · datos contra la hoja
{ const c = def("sofi"), A = c.atlases.vestia_real, dir = root + "assets/combat/sofi/", b = fs.readFileSync(dir + A.file), w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  ok(w === A.columns * A.cell.w && h === A.rows * A.cell.h && crypto.createHash("sha256").update(b).digest("hex") === A.sha256, `hoja ${w}×${h} = ${A.columns}×${A.rows} celdas y su SHA-256 es el de los datos`);
  const cv = Object.entries(c.clips).filter(([, x]) => (x.hojas || [x.atlas]).includes("vestia_real")), max = Math.max(...cv.flatMap(([, x]) => x.frames.filter((n, j) => ((x.hojas && x.hojas[j]) || x.atlas) === "vestia_real")));
  ok(max < A.columns * A.rows && ["guard_stand_vestia", "dizzy_vestia", "atk_airp_vestia", "atk_airk_vestia"].every(k => c.clips[k]), `${cv.length} clips de Modo Vestía; el cuadro mayor (${max}) cabe en la hoja`);
  ok(c.autoTransform.hpBelow === 0.5 && c.autoTransform.move === "modo_vestia" && c.inputs.airVestia.punch === "j_punch" && c.inputs.airVestia.kick === "j_kick" && JSON.stringify(c.inputs.air) === '{"punch":"j_salto","kick":"j_patada"}', "datos: media vida (0.5); los golpes aéreos del modo, solo en airVestia"); }
console.log(fails ? `FALLAS: ${fails}` : "TODO OK"); process.exit(fails ? 1 : 0);
