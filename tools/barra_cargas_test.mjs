// Prueba de la BARRA EN 3 CARGAS (2026-12-21, decisión del usuario) con el motor real en Node, sin navegador.
// Uso: node tools/barra_cargas_test.mjs      (npm run test:barra)
// Reglas que comprueba (data/config.json -> meter):
//  A) la barra guarda 3 cargas (max = 3 × stock); especial 1 carga, súper 2, oculto 3; MAX y rodada de guardia 1.
//  B) solo se llena al CONECTAR golpes y agarres (golpe bloqueado = 0) y nunca pasa del tope.
//  C) sin la barra el especial / súper no sale; la llave de comando solo cobra si agarra; las etapas 2.ª y 3.ª de una
//     secuencia no cobran; el botón Súper solo saca el súper (2 cargas) sin comando.
//  D) con la barra LLENA, Especial o Súper sueltan el oculto (gasta las 3), también cancelando un golpe que conectó;
//     dentro de una secuencia en MAX, Especial sigue la secuencia y Súper suelta el oculto.
//  E) MAX con 1 carga · F) rodada de guardia con 1 carga · G) las cargas pasan a la ronda siguiente (carryRounds)
//  H) CPU contra CPU: nadie arranca un move sin pagarlo, la barra queda en [0, 300], los especiales bajan y la CPU
//     también suelta ocultos · I) determinismo.
import fs from "node:fs"; import vm from "node:vm"; import crypto from "node:crypto";
const root = new URL("..", import.meta.url).pathname;
const J = p => JSON.parse(fs.readFileSync(root + p, "utf8"));
const cfg = J("data/config.json"), roster = J("data/roster.json");
const def = id => { const c = roster.characters.find(x => x.id === id); return J(c.dir + c.char); };
const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date }; sb.window = sb; vm.createContext(sb);
for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js"]) vm.runInContext(fs.readFileSync(root + s, "utf8"), sb, { filename: s });
const { PGSim, PGAI } = sb; let fails = 0; const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };
const N = () => ({ x: 0, down: false, up: false, block: false, upPress: false, punchPress: false, kickPress: false, specialPress: false, superPress: false });
const M = cfg.meter, ST = M.stock, C = M.cost || {};
// comandos (x relativo: +1 = adelante)
const MOT = { qcf: [{ down: true }, { down: true, x: 1 }, { x: 1 }], qcb: [{ down: true }, { down: true, x: -1 }, { x: -1 }],
  hcf: [{ x: -1 }, { down: true, x: -1 }, { down: true }, { down: true, x: 1 }, { x: 1 }],
  qcf2: [{ down: true }, { down: true, x: 1 }, { x: 1 }, { down: true }, { down: true, x: 1 }, { x: 1 }] };

// arena: p1 contra p2 a `dist` px, ya en pelea. Devuelve helpers; log.moves = moves que arrancó el lado 0.
function arena(p1 = "tobi", p2 = "mateo", dist = 60, seed = 11, mod) {
  const c = structuredClone(cfg); if (c.encounter) c.encounter.enabled = false; if (mod) mod(c);
  const D = [def(p1), def(p2)], m = PGSim.createMatch(seed, c), log = { moves: [] };
  const abs = (f, i) => { const o = Object.assign(N(), i || {}); if (o.x) o.x = o.x * f.facing; return o; };
  const step = (i0, i1) => { PGSim.step(m, D, [abs(m.fighters[0], i0), abs(m.fighters[1], i1)]); const f = m.fighters[0];
    if (f.move && log.moves[log.moves.length - 1] !== f.move) log.moves.push(f.move); m.events.length = 0; };
  let g = 0; while (m.phase !== "fight" && g++ < 900) step();
  const W = c.arena.W / 2; m.fighters[0].x = W - dist / 2; m.fighters[1].x = W + dist / 2; step(); step();
  const P = { m, D, log, step, c, get f() { return m.fighters[0]; }, get o() { return m.fighters[1]; } };
  P.hold = (n, i0, i1) => { for (let k = 0; k < n; k++) step(i0, i1); };
  // comando + botón en el último paso; `after` cuadros sin tocar nada. Devuelve la barra justo al arrancar el move.
  P.cmd = (motion, btn, after = 0) => { const seq = motion ? MOT[motion].map(s => Object.assign({}, s)) : [{}];
    seq[seq.length - 1][btn] = true; let at = null; for (const s of seq) { step(s); if (at === null && P.f.move) at = P.f.meter; }
    if (at === null) at = P.f.meter; P.hold(after); return at; };
  return P;
}

// ---- A) config
ok(ST > 0 && M.max === 3 * ST, `3 cargas: meter.max ${M.max} = 3 × stock ${ST}`);
ok(C.special === ST && C.super === 2 * ST && C.hidden === 3 * ST, `costos: especial ${C.special} (1) · súper ${C.super} (2) · oculto ${C.hidden} (3)`);
ok(M.gainBlock === 0 && M.hiddenOnFull === true && M.maxCost === ST && cfg.guardCancel.cost === ST, `bloquear no da barra · oculto con barra llena · MAX y rodada de guardia = 1 carga`);

// ---- B) ganancia
{ const P = arena(); P.cmd(null, "punchPress", 20); const d = P.D[0].moves[P.log.moves[0]].damage;   // de cerca el Puño da otro golpe (inputs.near)
  ok(P.o.hp < P.o.maxHp && P.f.meter === Math.round(d * M.gainHitMul), `golpe conectado: barra 0 -> ${P.f.meter} (= daño ${d} × ${M.gainHitMul})`); }
{ const P = arena(); P.hold(4, null, { block: true, x: -1 }); P.step({ punchPress: true }, { block: true, x: -1 }); P.hold(20, null, { block: true, x: -1 });
  ok(P.o.hp === P.o.maxHp && P.f.meter === 0, `golpe BLOQUEADO: la barra no sube (${P.f.meter}, vida rival ${P.o.hp})`); }
{ const P = arena("tobi", "mateo", 40); P.step({ block: true, punchPress: true }); P.hold(90);
  ok(P.log.moves.length === 0 && P.f.meter === cfg.grab.meterGain && P.o.hp < P.o.maxHp, `agarre conectado: barra +${P.f.meter} (grab.meterGain ${cfg.grab.meterGain})`); }
{ const P = arena(); P.f.meter = M.max - 5; P.cmd(null, "punchPress", 20);
  ok(P.f.meter === M.max, `tope: ${M.max - 5} + golpe = ${P.f.meter} (nunca más de ${M.max})`); }

// ---- C) costos
{ const P = arena(); P.f.meter = ST; const at = P.cmd("qcf", "punchPress", 2);
  ok(P.log.moves[0] === "fireball" && at === 0, `especial por comando con 1 carga: sale y cobra (barra ${ST} -> ${at})`); }
{ const P = arena(); P.f.meter = ST - 1; P.cmd("qcf", "punchPress", 2);
  // el comando termina en adelante: sale adelante+Puño (el fuerte o, de cerca, el gancho), que es un normal y no cuesta carga
  const In = def("tobi").inputs, nm = [In.grounded.punch, In.forward.punch, In.forwardClose.punch], m0 = def("tobi").moves[P.log.moves[0]] || {};
  ok(!P.log.moves.includes("fireball") && nm.includes(P.log.moves[0]) && !m0.special && !m0.super && P.f.meter >= ST - 1, `sin carga completa (${ST - 1}) el comando da el golpe normal (${P.log.moves.join(",")})`); }
{ const P = arena(); P.f.meter = ST; const at = P.cmd(null, "specialPress", 2);
  ok(P.log.moves[0] === "fireball" && at === 0, `botón Especial con 1 carga: su especial y cobra (${P.log.moves.join(",")}, barra ${at})`); }
{ const P = arena(); P.f.meter = ST / 2; P.cmd(null, "specialPress", 10);
  ok(P.log.moves.length === 0 && P.f.meter === ST / 2, `botón Especial sin carga: no sale nada (${P.log.moves.join(",") || "nada"}, barra ${P.f.meter})`); }
{ const P = arena(); P.f.meter = 2 * ST; const at = P.cmd("qcf2", "punchPress", 2);
  ok(P.log.moves[0] === "super" && at === 0, `súper por comando con 2 cargas: sale y cobra 2 (${P.log.moves.join(",")}, barra ${at})`); }
{ const P = arena(); P.f.meter = 2 * ST - 1; P.cmd("qcf2", "punchPress", 2);
  ok(!P.log.moves.includes("super"), `súper con ${2 * ST - 1}: no sale (${P.log.moves.join(",")})`); }
{ const P = arena("tobi", "mateo", 160); P.f.meter = 2 * ST; const at = P.cmd(null, "superPress", 2);
  ok(P.log.moves[0] === "super" && at === 0, `botón Súper solo (sin comando) con 2 cargas: su súper (${P.log.moves.join(",")}, barra ${at})`); }
// 13.ª: pegado al rival el botón Súper alterna el agarre y el golpe; con ← siempre el agarre y con → siempre el golpe
{ const uso = (lado) => { const P = arena("tobi", "mateo", 60), v = []; for (let k = 0; k < 2; k++) { P.f.x = 400; P.o.x = 460; P.f.hp = P.o.hp = 300; P.f.meter = 2 * ST; P.step(lado ? { x: lado } : {}); P.step(Object.assign({ superPress: true }, lado ? { x: lado } : {})); for (let i = 0; i < 6 && !P.f.move && !P.f._throw; i++) P.step({}); v.push((P.f._throw ? "agarre" : P.f.move || "nada") + ":" + P.f.meter); P.hold(200); P.hold(120); } return v.join(" "); };
  const a = uso(0), b = uso(-1), c = uso(1); ok(a === "agarre:0 super:0" && b === "agarre:0 agarre:0" && c === "super:0 super:0", `Súper pegado al rival: solo «${a}» · con ← «${b}» · con → «${c}» (2 cargas cada uno)`); }
{ const P = arena("tobi", "mateo", 60); P.f.meter = ST; P.cmd("hcf", "kickPress", 0); const st = P.f.state, mt = P.f.meter; P.hold(90);
  ok(st === "THROW" && mt === 0, `llave de comando que AGARRA: cobra 1 carga (${st}, barra ${mt})`); }
{ const P = arena("tobi", "mateo", 300); P.f.meter = ST; P.cmd("hcf", "kickPress", 4);
  ok(P.f.state !== "THROW" && P.f.meter === ST, `llave de comando FUERA de alcance: no agarra ni cobra (${P.log.moves.join(",") || "nada"}, barra ${P.f.meter})`); }
{ const P = arena(); P.f.meter = ST; const at = P.cmd("qcb", "punchPress", 0); let mins = P.f.meter;
  for (let k = 0; k < 90; k++) { P.step(k % 6 === 0 ? { punchPress: true } : {}); mins = Math.min(mins, P.f.meter); }
  const seq = P.log.moves.filter(x => /^seq_/.test(x));
  ok(seq.join(",") === "seq_1,seq_2,seq_3" && at === 0 && mins === 0, `secuencia: la 1.ª etapa cobra 1 carga y la 2.ª y 3.ª nada (${seq.join(" → ")}, barra al final ${P.f.meter})`); }

// ---- D) oculto con la barra llena
{ const P = arena(); P.f.meter = M.max; const at = P.cmd(null, "specialPress", 2);
  ok(P.log.moves[0] === "dm_oculto" && at === 0, `barra llena + Especial = oculto y gasta las 3 (${P.log.moves.join(",")}, barra ${at})`); }
{ const P = arena(); P.f.meter = M.max; const at = P.cmd(null, "superPress", 2);
  ok(P.log.moves[0] === "dm_oculto" && at === 0, `barra llena + Súper = oculto (${P.log.moves.join(",")}, barra ${at})`); }
{ const P = arena(); P.f.meter = M.max - 1; const at = P.cmd(null, "specialPress", 2);
  ok(P.log.moves[0] === "fireball" && at === M.max - 1 - ST, `con ${M.max - 1} (2 cargas y algo) Especial da el especial normal (${P.log.moves.join(",")}, barra ${at})`); }
{ const P = arena(); P.f.meter = M.max; const at = P.cmd("qcf", "punchPress", 2);
  ok(P.log.moves[0] === "fireball" && at === M.max - ST, `barra llena + comando con Puño: el especial de siempre, no el oculto (${P.log.moves.join(",")}, barra ${at})`); }
{ const P = arena(); P.f.meter = M.max; P.step({ punchPress: true }); let k = 0; while (!P.f.contact && k++ < 20) P.step(); P.step({ superPress: true }); P.hold(20);   // (la pausa de impacto retrasa la cancelación)
  ok(P.log.moves.length === 2 && P.log.moves[1] === "dm_oculto", `barra llena: golpe que conecta + Súper = cancelación al oculto (${P.log.moves.join(",")})`); }
for (const [btn, want, not] of [["specialPress", "seq_2", "dm_oculto"], ["superPress", "dm_oculto", "seq_2"]]) {
  const P = arena(); P.f.meter = ST; P.f.maxMode = true; P.f.maxT = 999; P.cmd("qcb", "punchPress", 0);
  let k = 0; while (!P.f.contact && k++ < 30) P.step(); P.f.meter = M.max; P.step({ [btn]: true }); P.hold(20);
  ok(P.log.moves.includes(want) && !P.log.moves.includes(not), `MAX + barra llena en secuencia: ${btn === "specialPress" ? "Especial sigue la secuencia" : "Súper suelta el oculto"} (${P.log.moves.join(",")})`);
}

// ---- E) MAX
{ const P = arena(); P.f.meter = ST - 1; P.step({ punchPress: true, specialPress: true }); P.hold(2);
  ok(!P.f.maxMode, `MAX con ${ST - 1}: no se activa`); }
{ const P = arena(); P.f.meter = ST; P.step({ punchPress: true, specialPress: true }); P.hold(2);
  ok(P.f.maxMode && P.f.meter === 0, `MAX con 1 carga: se activa y cobra 1 (barra ${P.f.meter})`); }

// ---- F) rodada de cancelación de guardia
{ const P = arena("tobi", "mateo", 60); P.f.meter = ST; let roll = false, mt = null;
  for (let k = 0; k < 40 && !roll; k++) { const bs = P.f.state === "BLOCKSTUN"; P.step(bs ? { block: true, x: -1, punchPress: true, kickPress: true } : { block: true, x: -1 }, k === 2 ? { punchPress: true } : null);
    if (bs && P.f.state === "ROLL") { roll = true; mt = P.f.meter; } }
  ok(roll && mt === 0, `rodada de guardia con 1 carga: sale y cobra 1 (barra ${mt})`); }

// ---- G) las cargas pasan a la ronda siguiente
for (const carry of [true, false]) {
  const P = arena("tobi", "mateo", 60, 11, c => { c.meter.carryRounds = carry; }); P.f.meter = 250; P.o.hp = 1;
  P.cmd(null, "punchPress", 0); let k = 0; while (!(P.m.round === 2 && P.m.phase === "fight") && k++ < 2000) P.step();
  const want = carry ? Math.min(M.max, 250 + Math.round(P.D[0].moves[P.log.moves[0]].damage * M.gainHitMul)) : 0;
  ok(P.m.round === 2 && P.f.meter === want, `carryRounds ${carry}: barra en la ronda 2 = ${P.f.meter} (esperado ${want})`);
}

// ---- H) CPU contra CPU
{ const ids = roster.characters.filter(c => c.status === "playable").map(c => c.id).sort(), roles = {};
  const roleOf = (d, n) => { const I = d.inputs || {}; return (I.hidden || []).some(x => x.move === n) ? "hidden" : (I.supers || []).some(x => x.move === n) ? "super" : (I.specials || []).some(x => x.move === n) ? "special" : null; };
  let unpaid = 0, oob = 0, rounds = 0, nSp = 0, nHid = 0; const ex = [];
  for (let i = 0; i < 88; i++) {
    const a = ids[i % ids.length], b = ids[(i * 7 + 3) % ids.length], level = 1 + (i % 4), c = structuredClone(cfg);
    const D = [def(a), def(b)], m = PGSim.createMatch(1000 + i * 7919, c), prev = [{ mv: null, mf: 0, me: 0 }, { mv: null, mf: 0, me: 0 }];
    for (let t = 0; t < 60 * 99 * 3 && !m.over; t++) {
      PGSim.step(m, D, [PGAI.decide(m, m.fighters[0], m.fighters[1], level, D[0]), PGAI.decide(m, m.fighters[1], m.fighters[0], level, D[1])]);
      for (const e of m.events) if (e.t === "round") rounds++; m.events.length = 0;
      m.fighters.forEach((f, s) => { const p = prev[s];
        if (f.meter < 0 || f.meter > f.maxMeter) oob++;
        if (f.move && (f.move !== p.mv || f.moveFrame < p.mf)) { const r = roleOf(D[s], f.move);
          if (r) { if (r === "special") nSp++; if (r === "hidden") nHid++;
            // el move arrancó en este paso: la barra de antes tuvo que alcanzar (se cobra al arrancar; lo ganado en el mismo paso no cuenta)
            if (p.me < C[r] && !(D[s].autoTransform && D[s].autoTransform.move === f.move)) { unpaid++; if (ex.length < 3) ex.push(`${D[s].id}.${f.move} con ${p.me}`); } } }
        p.mv = f.move; p.mf = f.moveFrame | 0; p.me = f.meter; });
    }
  }
  const spr = nSp / Math.max(1, rounds) / 2;
  ok(unpaid === 0, `CPU contra CPU (88 peleas): ningún especial/súper/oculto sin pagar (${unpaid}${ex.length ? ": " + ex.join("; ") : ""})`);
  ok(oob === 0, `la barra nunca sale de [0, ${M.max}] (${oob} pasos fuera)`);
  ok(spr <= 1.5, `especiales por luchador y ronda: ${spr.toFixed(2)} (antes de las cargas ~3,98; tope de la prueba 1,5)`);
  ok(nHid >= 1, `la CPU también suelta ocultos con la barra llena (${nHid} en ${rounds} rondas)`);
}

// ---- I) determinismo
{ const run = () => { const P = arena("tobi", "mateo", 60, 23); P.f.meter = M.max; P.cmd(null, "specialPress", 60); P.cmd("qcf", "punchPress", 60);
    return crypto.createHash("sha1").update(JSON.stringify(P.m)).digest("hex"); };
  const a = run(), b = run(); ok(a === b, `determinismo (misma entrada = mismo MatchState ${a.slice(0, 12)})`); }

console.log(fails ? `FALLAS: ${fails}` : "TODO OK"); process.exit(fails ? 1 : 0);
