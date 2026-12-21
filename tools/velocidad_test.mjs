// Prueba de "Velocidad del combate" (Opciones › Partida) y del número de golpes sobre el rival (2026-12-21, 7.ª entrega).
// Pedido del usuario: los ataques se ven muy rápidos → todo el juego 20 % más lento (decisión del usuario), y quitar el
// número de golpes que salía encima del rival porque tapaba la pelea.
// A) config y PGStore · B) speedFactor real de engine/pg_game.js · C) el bucle usa G.stepMs y el Reto Bluetooth usa la
// velocidad del anfitrión · D) la simulación NO lee la velocidad (misma huella) · E) el renderizador real no dibuja el
// número sobre el rival (y sí lo dibuja si se vuelve a encender). Los pasos por segundo reales se miden en Chromium:
// qa/runs/2026-12-21c/velocidad_navegador.mjs.  Uso: node tools/velocidad_test.mjs
import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";

const root = new URL("..", import.meta.url).pathname;
const read = p => fs.readFileSync(root + p, "utf8");
const J = p => JSON.parse(read(p));
const cfg = J("data/config.json"), roster = J("data/roster.json");
const defOf = id => { const c = roster.characters.find(x => x.id === id); return J(c.dir + c.char); };
let fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };

console.log("=== A) CONFIGURACIÓN ===");
{
  const g = cfg.gameSpeed;
  ok(!!g && g.default === "80" && g.levels && g.levels["100"] === 1 && g.levels["90"] === 0.9 && g.levels["80"] === 0.8 && /TODO: VERIFICAR/.test(g._doc || ""),
    "data/config.json gameSpeed: de fábrica \"80\", niveles 100 % · 90 % · 80 %, con TODO: VERIFICAR");
  const hc = cfg.render && cfg.render.hitCount;
  ok(!!hc && hc.enabled === false, "data/config.json render.hitCount.enabled = false (número sobre el rival apagado)");
  ok(/gameSpeed:\s*"80"/.test(read("engine/pg_store.js")), "PGStore.DEFAULTS.gameSpeed = \"80\" (también para quien ya tenía opciones guardadas)");
}

console.log("\n=== B) speedFactor (código real de engine/pg_game.js) ===");
const game = read("engine/pg_game.js");
{
  const src = (game.match(/function speedFactor\(cfg, v\)\{[\s\S]*?\n  \}/) || [])[0];
  ok(!!src, "pg_game.js define speedFactor(cfg, v)");
  if (src){
    const ctx = { isFinite, Math }; vm.createContext(ctx);
    const fn = vm.runInContext("(" + src.replace("function speedFactor", "function") + ")", ctx);
    const vals = [undefined, null, "100", "90", "80", "basura", 80].map(v => fn(cfg, v));
    ok(vals.join(",") === "0.8,0.8,1,0.9,0.8,0.8,0.8", `sin guardar/null/100/90/80/basura/80(número) = ${vals.join(", ")}`);
    const raro = fn({ gameSpeed: { default: "x", levels: { x: 0.1 } } }, "x"), cero = fn({ gameSpeed: { levels: { "80": 0 } } }, "80"), sin = fn({}, null);
    ok(raro === 0.5 && cero === 1 && sin === 0.8, `límites: 0.1 se recorta a ${raro}; 0 o inválido = ${cero}; sin bloque en config = ${sin}`);
  }
}

console.log("\n=== C) BUCLE, OPCIÓN Y RETO BLUETOOTH ===");
{
  ok(/G\.stepMs = STEP_MS \/ G\.speed;/.test(game) && /var stepMs = G\.stepMs \|\| STEP_MS;/.test(game) && /while \(G\.acc >= stepMs && steps < MAX_STEPS\)/.test(game) && /G\.acc -= stepMs;/.test(game),
    "el bucle descuenta G.stepMs = (1000/60) / velocidad por paso (80 % → 20.8 ms)");
  ok(!/G\.acc >= STEP_MS|G\.acc -= STEP_MS/.test(game), "ya no queda ningún paso fijo de 16.7 ms en el bucle");
  ok(/sel\.mode === "net" \? \(\(G\.netCfg && G\.netCfg\.gameSpeed\) \|\| "100"\) : PGStore\.get\("gameSpeed"\)/.test(game),
    "Reto Bluetooth: usa la velocidad que manda el anfitrión (100 % si su versión no la manda); fuera de red, la opción guardada");
  const fe = read("engine/pg_frontend.js");
  ok(/gameSpeed: L\.sp\[1\] \? \(self\.store\.get\("gameSpeed"\) \|\| "80"\) : "100"/.test(fe), "el anfitrión manda su gameSpeed en el mensaje de inicio (100 % si el invitado no tiene la opción)");
  ok(/opt\("Velocidad del combate"/.test(fe) && /\["100 %", "90 %", "80 %"\]/.test(fe) && /S\.set\("gameSpeed", \["100", "90", "80"\]\[i\]\)/.test(fe),
    "Opciones › Partida › Velocidad del combate: 100 % / 90 % / 80 % guarda \"100\" / \"90\" / \"80\" en ese orden");
}

// --- simulación real en Node ---
const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakSet, WeakMap, Set, Map };
sb.window = sb; vm.createContext(sb);
for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js"]) vm.runInContext(read(s), sb, { filename: s });
const { PGSim, PGAI } = sb;

console.log("\n=== D) LA SIMULACIÓN NO LEE LA VELOCIDAD ===");
{
  const fight = (speed) => {
    const c = structuredClone(cfg); c.gameSpeed.default = speed; for (const k of Object.keys(c.gameSpeed.levels)) c.gameSpeed.levels[k] = +speed / 100;
    const D = [defOf("tobi"), defOf("calavera")], m = PGSim.createMatch(4242, c);
    for (let t = 0; t < 60 * 60 * 4 && !m.over; t++){
      const a = PGAI.decide(m, m.fighters[0], m.fighters[1], 3, D[0]), b = PGAI.decide(m, m.fighters[1], m.fighters[0], 2, D[1]);
      PGSim.step(m, D, [a, b]); if (m.events) m.events.length = 0;
    }
    return crypto.createHash("sha256").update(JSON.stringify({ f: m.frame, t: m.timer, r: m.round, w: m.wins, hp: m.fighters.map(f => f.hp), x: m.fighters.map(f => Math.round(f.x * 100)), mt: m.fighters.map(f => f.meter) })).digest("hex");
  };
  const h100 = fight("100"), h80 = fight("80");
  ok(h100 === h80, `misma pelea con 100 % y 80 % (huella ${h80.slice(0, 12)}): solo cambia cuántos pasos se dan por segundo`);
  ok(!/gameSpeed/.test(read("engine/pg_sim.js")) && !/gameSpeed/.test(read("engine/pg_ai.js")), "pg_sim.js y pg_ai.js no mencionan gameSpeed");
}

console.log("\n=== E) NÚMERO DE GOLPES SOBRE EL RIVAL (renderizador real) ===");
{
  class P { constructor(x = 0, y = 0){ this.x = x; this.y = y; } set(x, y = x){ this.x = x; this.y = y; } copyFrom(o){ this.x = o.x; this.y = o.y; } }
  class Node { constructor(){ this.children = []; this.position = new P(); this.scale = new P(1, 1); this.pivot = new P(); this.anchor = new P(); this.visible = true; this.alpha = 1; this.rotation = 0; this.tint = 0xffffff; this.blendMode = "normal"; this.x = 0; this.y = 0; this.width = 0; this.height = 0; }
    addChild(...xs){ for (const x of xs) this.children.push(x); return xs[0]; } getChildIndex(x){ return this.children.indexOf(x); }
    swapChildren(){} removeChild(){} addChildAt(x){ this.children.unshift(x); return x; } destroy(){} }
  class Spr extends Node { constructor(t = null){ super(); this.texture = t; } }
  class Gfx extends Node { clear(){ return this; } }
  for (const k of ["rect", "roundRect", "ellipse", "circle", "star", "poly", "moveTo", "lineTo", "arc", "fill", "stroke"]) Gfx.prototype[k] = function(){ return this; };
  class Txt extends Node { constructor(o){ super(); this.text = (o && o.text) || ""; this.style = Object.assign({}, (o && o.style) || {}); } }
  class Stage { constructor(){ this.back = new Node(); this.front = new Node(); this.wetAlpha = 0; } update(){} }
  const rb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakSet, WeakMap, Set, Map,
    performance: { now: () => 1000 }, document: { getElementById: () => null }, innerWidth: 960, innerHeight: 540,
    addEventListener: () => {}, removeEventListener: () => {},
    PIXI: { Container: Node, Sprite: Spr, Graphics: Gfx, Text: Txt, Texture: { WHITE: { id: "WHITE" }, EMPTY: { id: "EMPTY" } } }, PGStage: Stage };
  rb.window = rb; vm.createContext(rb);
  for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_render.js"]) vm.runInContext(read(s), rb, { filename: s });
  const d = defOf("tobi");
  const loaded = () => { const clips = {}; for (const [k, v] of Object.entries(d.clips)) clips[k] = v.frames.map(fi => ({ id: `t:${k}:${fi}` }));
    return { def: d, clips, anchor: { x: 0.5, y: 1 }, frameSize: { w: 120, h: 180 }, portrait: null }; };
  const shown = (enabled) => {
    const c = structuredClone(cfg); c.render.hitCount.enabled = enabled; if (c.encounter) c.encounter.enabled = false;
    const ren = new rb.PGRender({ renderer: { width: 960, height: 540 }, stage: new Node() }, [loaded(), loaded()], { names: ["Tobi", "Tobi"] });
    const m = rb.PGSim.createMatch(5, c); m.phase = "fight"; m.phaseT = 0; m.tick = m.frame = 30;
    m.fx = [{ t: "hit", kind: "light", combo: 3, x: 480, y: 300, facing: 1, life: 10, life0: 12, owner: -1 }];
    ren.render(m); m.tick = m.frame = 31; ren.render(m);
    return ren.countLayer.children.filter(b => b.visible).length;
  };
  const off = shown(false), on = shown(true);
  ok(off === 0, `con render.hitCount.enabled=false no sale ningún número sobre el rival (visibles: ${off})`);
  ok(on === 1, `si se vuelve a encender, sale (visibles: ${on}): el apagado viene de la config, no de un golpe sin combo`);
  ok(/ct\.text=this\._lastCombo\[i\]\+" GOLPES"/.test(read("engine/pg_render.js")), "el contador del costado del HUD (golpes y daño del combo) sigue en el código");
}

console.log("\n" + (fails ? `FALLÓ (${fails} fallos)` : "TODO OK — velocidad del combate y número sobre el rival"));
process.exit(fails ? 1 : 0);
