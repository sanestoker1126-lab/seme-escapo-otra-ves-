// Prueba del SUAVIZADO del dibujo y del RELOJ DEL DIBUJO con "Velocidad del combate" < 100 % (2026-12-21, 8.ª entrega),
// y de la negociación de velocidad del Reto Bluetooth entre versiones.
// Problema que arregla: a 80 % hay 48 pasos de simulación por segundo y la pantalla pinta 60: 1 de cada 5 cuadros repetía
// la posición (tirón al caminar o saltar). Y las partículas, la cámara y los efectos de pantalla iban a ritmo real.
// A) config · B) lerpBegin/lerpCommit/lerpApply/lerpRestore (código real de engine/pg_game.js) · C) una pelea completa
// suavizada en cada paso termina IDÉNTICA a la normal (restauración exacta; con un control que sí la rompe) · D) el bucle
// los usa en el orden correcto y solo con velocidad < 100 % · E) el renderizador real escala su reloj (timeK) · F) Reto
// Bluetooth: protocolo 5, aviso visible de versión y 100 % contra una versión sin la opción.
// La medición del tirón en Chromium: qa/runs/2026-12-21d/suavizado_navegador.mjs; la sala Bluetooth con dos pestañas:
// tools/reto_bt_navegador.mjs.  Uso: node tools/suavizado_test.mjs
import fs from "node:fs";
import vm from "node:vm";

const root = new URL("..", import.meta.url).pathname;
const read = p => fs.readFileSync(root + p, "utf8");
const J = p => JSON.parse(read(p));
const cfg = J("data/config.json"), roster = J("data/roster.json");
const defOf = id => { const c = roster.characters.find(x => x.id === id); return J(c.dir + c.char); };
let fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };
const game = read("engine/pg_game.js"), fe = read("engine/pg_frontend.js"), net = read("engine/pg_net.js"), ren = read("engine/pg_render.js");

console.log("=== A) CONFIGURACIÓN ===");
{
  const g = cfg.gameSpeed;
  ok(!!g && g.smooth === true, "data/config.json gameSpeed.smooth = true (suavizado encendido de fábrica)");
  ok(/timeK/.test(g._doc || "") && /TODO: VERIFICAR/.test(g._doc || "") && /100 %/.test(g._doc || ""),
    "el _doc explica timeK, el suavizado, el 100 % contra versiones sin la opción y conserva TODO: VERIFICAR");
  ok(!/Todo va igual de pausado/.test(fe) && /chispas y cámara van igual de pausados; música y voces no/.test(fe),
    "la ayuda de la opción ya no dice «todo va igual de pausado» (no era exacto): dice qué sí y qué no");
}

console.log("\n=== B) FUNCIONES DE SUAVIZADO (código real de engine/pg_game.js) ===");
const src = (game.match(/  var LERP_MAX = [\s\S]*?\n  function lerpRestore\(L\)\{[^\n]*\n/) || [])[0];
ok(!!src, "pg_game.js define LERP_MAX y lerpNew/lerpBegin/lerpCommit/lerpApply/lerpRestore");
const Lx = {};
if (src){
  const ctx = { Math }; vm.createContext(ctx);
  vm.runInContext(src + "\nthis.F = { LERP_MAX, lerpNew, lerpBegin, lerpCommit, lerpApply, lerpRestore };", ctx);
  Object.assign(Lx, ctx.F);
}
const mk = () => ({ round: 1, fighters: [{ x: 100, y: 400 }, { x: 600.1, y: 400 }], camera: { x: 480, y: 270, zoom: 1, f: { x: 480, y: 270, zoom: 1 } }, projectiles: [] });
if (Lx.lerpNew){
  const { lerpNew, lerpBegin, lerpCommit, lerpApply, lerpRestore, LERP_MAX } = Lx;
  ok(LERP_MAX === 64, `LERP_MAX = ${LERP_MAX} px por paso`);
  // un paso: J1 avanza 10 px, J2 retrocede 3.3, la cámara se mueve 2, un proyectil avanza 8
  let A = lerpNew(), B = lerpNew(); const m = mk(), pr = { x: 200, y: 350 }; m.projectiles.push(pr);
  lerpBegin(B, m); m.fighters[0].x += 10; m.fighters[1].x -= 3.3; m.camera.x += 2; m.camera.f.x += 2; m.camera.zoom = 1.04; pr.x += 8;
  const nuevo = { x: 700, y: 350 }; m.projectiles.push(nuevo);           // nace en este paso: no tiene "anterior"
  [A, B] = [B, A]; lerpCommit(A, m);
  const cur = JSON.stringify(m);
  const n = lerpApply(A, m, 0.5);
  ok(n === 6 && m.fighters[0].x === 105 && Math.abs(m.fighters[1].x - 598.45) < 1e-9 && m.camera.x === 481 && m.camera.f.x === 481 && Math.abs(m.camera.zoom - 1.02) < 1e-12 && pr.x === 204,
    `a = 0.5 dibuja a la mitad: J1 ${m.fighters[0].x}, J2 ${m.fighters[1].x.toFixed(2)}, cámara ${m.camera.x}/${m.camera.zoom.toFixed(2)}, proyectil ${pr.x} (${n} valores; los que no se movieron no se tocan)`);
  ok(nuevo.x === 700, "un proyectil que nació en este paso se dibuja donde está (no se inventa de dónde venía)");
  lerpRestore(A);
  ok(JSON.stringify(m) === cur && Object.is(m.fighters[1].x, 600.1 - 3.3), "lerpRestore devuelve TODO exacto (mismos bits; sin redondeos de la mezcla)");
  ok(lerpApply(A, m, 0) === 6 && m.fighters[0].x === 100, "a = 0 dibuja el paso anterior"); lerpRestore(A);
  lerpApply(A, m, 7); ok(m.fighters[0].x === 110, "a > 1 se recorta a 1 (nunca adelanta a la simulación)"); lerpRestore(A);
  lerpApply(A, m, NaN); ok(m.fighters[0].x === 100, "a inválido (NaN) = 0"); lerpRestore(A);
  ok(lerpApply(A, mk(), 0.5) === 0, "otra partida (reinicio) = no se mezcla nada");
  // alguien lo movió fuera del paso (p. ej. Entrenamiento reacomoda en pausa): ese valor se dibuja tal cual
  m.fighters[0].x = 300; const n2 = lerpApply(A, m, 0.5);
  ok(n2 === 5 && m.fighters[0].x === 300, "un valor cambiado fuera del paso no se mezcla (se dibuja donde está)"); lerpRestore(A); m.fighters[0].x = 110;
  // salto real (> LERP_MAX): sin mezcla
  { let A2 = lerpNew(); const m2 = mk(); lerpBegin(A2, m2); m2.fighters[0].x += 65; lerpCommit(A2, m2);
    ok(lerpApply(A2, m2, 0.5) === 0 && m2.fighters[0].x === 165, "un salto de 65 px en un paso (teletransporte/acomodo) no se mezcla"); lerpRestore(A2);
    lerpBegin(A2, m2); m2.fighters[0].x += 64; lerpCommit(A2, m2); ok(lerpApply(A2, m2, 0.5) === 1, "64 px sí se mezcla (límite incluido)"); lerpRestore(A2); }
  // cambio de ronda durante el paso: sin mezcla
  { let A3 = lerpNew(); const m3 = mk(); lerpBegin(A3, m3); m3.round = 2; m3.fighters[0].x += 5; lerpCommit(A3, m3);
    ok(lerpApply(A3, m3, 0.5) === 0, "si el paso cambió de ronda, no se mezcla (posiciones de arranque)"); }
  // Reto Bluetooth: un paso que NO ocurrió (falta la entrada del rival) no borra el suavizado activo (doble búfer)
  { let A4 = lerpNew(), B4 = lerpNew(); const m4 = mk(); lerpBegin(B4, m4); m4.fighters[0].x += 4; [A4, B4] = [B4, A4]; lerpCommit(A4, m4);
    lerpBegin(B4, m4);   // se preparó el siguiente paso… y simStep() devolvió false: no hay commit
    ok(lerpApply(A4, m4, 0.25) === 1 && m4.fighters[0].x === 101, "paso fallido en red: el búfer activo sigue intacto (doble búfer)"); lerpRestore(A4); }
}

console.log("\n=== C) PELEA COMPLETA SUAVIZADA = PELEA NORMAL (simulación real) ===");
const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakSet, WeakMap, Set, Map };
sb.window = sb; vm.createContext(sb);
for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js"]) vm.runInContext(read(s), sb, { filename: s });
const { PGSim, PGAI } = sb;
if (Lx.lerpNew){
  const { lerpNew, lerpBegin, lerpCommit, lerpApply, lerpRestore } = Lx;
  const snap = (m) => JSON.stringify({ f: m.frame, t: m.timer, r: m.round, w: m.wins, ph: m.phase, F: m.fighters, P: m.projectiles, C: m.camera, fx: m.fx });
  const fight = (mode) => {   // mode: "normal" | "suave" | "sinRestaurar" (control: debe romper)
    const D = [defOf("tobi"), defOf("calavera")], m = PGSim.createMatch(9191, cfg);
    let A = lerpNew(), B = lerpNew(), mixed = 0, between = 0, rnd = 12345, steps = 0; const marks = [];
    for (let t = 0; t < 60 * 60 * 3 && !m.over; t++){
      if (mode !== "normal") lerpBegin(B, m);
      const a = PGAI.decide(m, m.fighters[0], m.fighters[1], 3, D[0]), b = PGAI.decide(m, m.fighters[1], m.fighters[0], 2, D[1]);
      PGSim.step(m, D, [a, b]); steps++; if (m.events) m.events.length = 0;
      if (mode !== "normal"){ [A, B] = [B, A]; lerpCommit(A, m);
        rnd = (rnd * 1103515245 + 12345) >>> 0; const al = (rnd >>> 8) / 16777216;   // a distinto en cada cuadro
        const n = lerpApply(A, m, al); if (n){ mixed++; for (let i = 0; i < A.n; i++) if (A.s[i]){ const v = A.o[i][A.k[i]], lo = Math.min(A.p[i], A.c[i]), hi = Math.max(A.p[i], A.c[i]); if (v >= lo && v <= hi) between++; else between = -1e9; } }
        if (mode === "suave") lerpRestore(A); }
      if (t % 30 === 0) marks.push(snap(m));
    }
    return { end: snap(m), marks, mixed, between, frames: m.frame, steps, over: m.over };
  };
  const N = fight("normal"), S = fight("suave"), R = fight("sinRestaurar");
  ok(S.mixed > 500, `el suavizado sí actuó: ${S.mixed} de ${S.steps} pasos dibujaron posiciones mezcladas`);
  ok(S.between > 0, "cada valor mezclado quedó ENTRE el paso anterior y el actual (nunca fuera)");
  const firstDiff = N.marks.findIndex((x, i) => x !== S.marks[i]);
  ok(N.end === S.end && firstDiff === -1 && N.marks.length === S.marks.length,
    `misma pelea con y sin suavizado: ${N.marks.length} cortes de estado completos (luchadores, proyectiles, cámara, FX) idénticos; ${N.steps} pasos (${N.over ? "pelea terminada" : "3 min de simulación"})`);
  ok(R.end !== N.end, "control: si NO se restaurara, la pelea cambiaría (la prueba sí detecta una restauración faltante)");
}

console.log("\n=== D) BUCLE DEL JUEGO (engine/pg_game.js) ===");
{
  ok(/G\.smooth = G\.speed < 1 && !\(cfg\.gameSpeed && cfg\.gameSpeed\.smooth === false\);/.test(game),
    "suavizado solo con velocidad < 100 % (a 100 % el dibujo es el de siempre) y apagable con gameSpeed.smooth = false");
  ok(/G\.lerpA = lerpNew\(\); G\.lerpB = lerpNew\(\);/.test(game), "cada partida empieza con búferes nuevos");
  ok(/if \(G\.smooth\) lerpBegin\(G\.lerpB, G\.match\);\n\s*if \(simStep\(\) === false\)\{[^\n]*\n\s*if \(G\.smooth\)\{ var lt = G\.lerpA; G\.lerpA = G\.lerpB; G\.lerpB = lt; lerpCommit\(G\.lerpA, G\.match\); \}/.test(game),
    "orden: guardar «anterior» → paso → (solo si el paso ocurrió) intercambiar y guardar «actual»");
  ok(/var lu = G\.smooth \? lerpApply\(G\.lerpA, G\.match, G\.acc \/ \(G\.stepMs \|\| STEP_MS\)\) : 0;\n\s*try \{ G\.render\.render\(G\.match\); \} finally \{ if \(lu\) lerpRestore\(G\.lerpA\); \}/.test(game),
    "dibujo con a = tiempo acumulado ÷ paso, y restauración en finally (aunque el render falle)");
  const iR = game.indexOf("try { G.render.render(G.match); }"), iC = game.indexOf("checkOver();", iR);
  ok(iR > 0 && iC > iR, "checkOver() corre después de restaurar (lee la simulación verdadera)");
  ok(/glowK: glowFactor\(cfg\), timeK: G\.speed,/.test(game), "el renderizador recibe timeK = velocidad del combate");
}

console.log("\n=== E) RELOJ DEL DIBUJO (renderizador real) ===");
{
  class P { constructor(x = 0, y = 0){ this.x = x; this.y = y; } set(x, y = x){ this.x = x; this.y = y; } copyFrom(o){ this.x = o.x; this.y = o.y; } }
  class Node { constructor(){ this.children = []; this.position = new P(); this.scale = new P(1, 1); this.pivot = new P(); this.anchor = new P(); this.visible = true; this.alpha = 1; this.rotation = 0; this.tint = 0xffffff; this.blendMode = "normal"; this.x = 0; this.y = 0; }
    addChild(...xs){ for (const x of xs) this.children.push(x); return xs[0]; } getChildIndex(x){ return this.children.indexOf(x); }
    swapChildren(){} removeChild(){} addChildAt(x){ this.children.unshift(x); return x; } destroy(){} }
  class Spr extends Node { constructor(t = null){ super(); this.texture = t; } }
  class Gfx extends Node { clear(){ return this; } }
  for (const k of ["rect", "roundRect", "ellipse", "circle", "star", "poly", "moveTo", "lineTo", "arc", "fill", "stroke"]) Gfx.prototype[k] = function(){ return this; };
  class Txt extends Node { constructor(o){ super(); this.text = (o && o.text) || ""; this.style = Object.assign({}, (o && o.style) || {}); } }
  class Stage { constructor(){ this.back = new Node(); this.front = new Node(); this.wetAlpha = 0; } update(){} }
  let T = 1000;
  const rb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakSet, WeakMap, Set, Map,
    performance: { now: () => T }, document: { getElementById: () => null }, innerWidth: 960, innerHeight: 540,
    addEventListener: () => {}, removeEventListener: () => {},
    PIXI: { Container: Node, Sprite: Spr, Graphics: Gfx, Text: Txt, Texture: { WHITE: { id: "WHITE" }, EMPTY: { id: "EMPTY" } } }, PGStage: Stage };
  rb.window = rb; vm.createContext(rb);
  for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_render.js"]) vm.runInContext(read(s), rb, { filename: s });
  const d = defOf("tobi");
  const loaded = () => { const clips = {}; for (const [k, v] of Object.entries(d.clips)) clips[k] = v.frames.map(fi => ({ id: `t:${k}:${fi}` }));
    return { def: d, clips, anchor: { x: 0.5, y: 1 }, frameSize: { w: 120, h: 180 }, portrait: null }; };
  const clock = (opts) => {   // dt que reciben partículas, director, cámara dinámica y efectos de pantalla en un cuadro de 16.7 ms
    T = 1000; const c = structuredClone(cfg); if (c.encounter) c.encounter.enabled = false;
    const r = new rb.PGRender({ renderer: { width: 960, height: 540 }, stage: new Node() }, [loaded(), loaded()], Object.assign({ names: ["Tobi", "Tobi"] }, opts));
    const rec = { part: [], dir: [], cam: [], scr: [] };
    r.fxPart = { update(dt){ rec.part.push(dt); } }; r.fxDir = { observe(m, dt){ rec.dir.push(dt); return null; } };
    r.fxCam = { update(m, cam, dt){ rec.cam.push(dt); return null; } }; r.fxScreen = { update(...a){ rec.scr.push(a[4]); } };
    const m = rb.PGSim.createMatch(5, c); m.phase = "fight"; m.phaseT = 0; m.tick = m.frame = 30;
    T = 1000 + 1000 / 60; r.render(m);
    return { k: r.timeK, part: rec.part[0], dir: rec.dir[0], cam: rec.cam[0], scr: rec.scr[0] };
  };
  const near = (a, b) => typeof a === "number" && Math.abs(a - b) < 1e-3;
  const c80 = clock({ timeK: 0.8 }), c100 = clock({}), c90 = clock({ timeK: 0.9 });
  ok(near(c80.part, 0.8) && near(c80.dir, 0.8) && near(c80.cam, 0.8) && near(c80.scr, 0.8),
    `a 80 % partículas/director/cámara/pantalla reciben dt = ${[c80.part, c80.dir, c80.cam, c80.scr].map(x => x && x.toFixed(3)).join(" / ")} (antes 1.000)`);
  ok(near(c100.part, 1) && near(c100.cam, 1) && c100.k === 1, `sin timeK (100 %) dt = ${c100.part && c100.part.toFixed(3)}: igual que antes`);
  ok(near(c90.part, 0.9), `a 90 % dt = ${c90.part && c90.part.toFixed(3)}`);
  const bad = [clock({ timeK: 0 }).k, clock({ timeK: -1 }).k, clock({ timeK: "x" }).k, clock({ timeK: 0.2 }).k, clock({ timeK: 3 }).k];
  ok(bad.join(",") === "1,1,1,0.5,1", `timeK inválido (0, -1, "x") = 1; se recorta a [0.5, 1] (0.2 → 0.5, 3 → 1): ${bad.join(", ")}`);
  ok(/\(nowMs - \(this\._lastNow\|\|nowMs\)\) \/ 16\.6667\)\) \* \(this\.timeK\|\|1\);/.test(ren), "el tope de dt [0.5, 2] se aplica ANTES de escalar (un cuadro perdido no acelera nada)");
}

console.log("\n=== F) RETO BLUETOOTH ENTRE VERSIONES (código) ===");
{
  ok(/var VERSION = 6;/.test(net), "protocolo 6 (los agarres con guion, la ráfaga y los golpes nuevos de 2026-12-24b cambian la simulación)");
  // 2026-12-22b: los mismos mensajes llevan además qk:1 (sabe simular la respuesta rápida de los golpes y a Sofi a media vida)
  ok((fe.match(/PGNet\.send\(\{ t: "pick", id: [^}]*, sp: 1, qk: 1 \}\)/g) || []).length === 3 && /PGNet\.send\(\{ t: "ready", on: L\.ready\[me\], id: L\.pick\[me\], sp: 1, qk: 1 \}\)/.test(fe) && /PGNet\.send\(\{ t: "hi", sp: 1, qk: 1 \}\)/.test(fe),
    "este teléfono anuncia sp:1 y qk:1 en todos sus pick, ready y hi");
  ok(/if \(m\.t === "pick" \|\| m\.t === "ready" \|\| m\.t === "hi"\)\{ L\.sp\[them\] = m\.sp === 1; L\.qk\[them\] = m\.qk === 1; \}/.test(fe), "lo del otro teléfono se lee de cada pick/ready/hi (una versión vieja no lo manda)");
  ok(/quick: \(L\.qk\[1\] && self\.store\.get\("hitResponse"\) !== "slow"\) \? 1 : 0, vestia: L\.qk\[1\] \? 1 : 0/.test(fe), "el anfitrión manda las reglas nuevas solo si el invitado las conoce");
  ok(/gameSpeed: L\.sp\[1\] \? \(self\.store\.get\("gameSpeed"\) \|\| "80"\) : "100"/.test(fe), "el anfitrión manda 100 % si el invitado no tiene la opción");
  ok(!/global\.alert && console\.warn/.test(fe) && /self\._netVer = d;/.test(fe) && /Instalen la misma APK en los dos teléfonos/.test(fe),
    "versiones distintas: aviso VISIBLE en la sala (antes solo iba a la consola)");
}

console.log("\n" + (fails ? `FALLÓ (${fails} fallos)` : "TODO OK — suavizado, reloj del dibujo y velocidad en el Reto Bluetooth"));
process.exit(fails ? 1 : 0);
