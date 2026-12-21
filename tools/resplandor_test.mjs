// Prueba de "Resplandores" (Opciones › Pantalla, 2026-12-21; solo dibujo).
// El usuario pidió bajar "un poco" los resplandores de los especiales porque tapaban el juego.
// Verifica con el PGFx REAL (mock mínimo de PIXI): manchas de luz aditivas (glow/burst/ring/star) bajan de
// opacidad y tamaño; chispas, humo, sangre y capas normales NO cambian; el negativo de pantalla completa queda
// solo para el K.O.; borde, líneas de velocidad y halo del Oculto bajan; y el cableado opción → partida.
// La parte del renderizador (aura MAX, ecos de estela, FX procedurales) está en tools/max_aura_taunts_test.mjs §4.
// Uso: node tools/resplandor_test.mjs
import fs from "node:fs";
import vm from "node:vm";

const root = new URL("..", import.meta.url).pathname;
const read = p => fs.readFileSync(root + p, "utf8");
const cfg = JSON.parse(read("data/config.json"));

let fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };

// --- mock mínimo de PIXI v8 + canvas 2D (lo justo para construir PGFx.Particles y PGFx.Screen) ---
const ctx2d = () => { const g = { addColorStop(){} }; return new Proxy({ createRadialGradient: () => g, createLinearGradient: () => g }, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true }); };
class Container { constructor(){ this.children = []; this.parent = null; } addChild(...xs){ for (const x of xs){ x.parent = this; this.children.push(x); } return xs[0]; } addChildAt(x){ x.parent = this; this.children.unshift(x); } }
class Sprite { constructor(tex = null){ this.texture = tex; this.visible = true; this.alpha = 1; this.tint = 0xffffff; this.blendMode = "normal"; this.x = this.y = this.rotation = 0; this.width = this.height = 0;
  this.anchor = { x: 0, y: 0, set(a, b = a){ this.x = a; this.y = b; } }; this.scale = { x: 1, y: 1, set(a, b = a){ this.x = a; this.y = b; } }; } }
class Point { constructor(x = 0, y = 0){ this.x = x; this.y = y; } set(x, y){ this.x = x; this.y = y; } }
class ColorMatrixFilter { negative(){} }
let tid = 0;
const sb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakSet, Set, Map,
  document: { createElement: () => ({ width: 0, height: 0, getContext: ctx2d }) },
  PIXI: { Container, Sprite, Point, ColorMatrixFilter, Texture: { WHITE: { id: "WHITE" }, from: () => ({ id: "t" + (tid++) }) } } };
sb.window = sb;
vm.createContext(sb);
for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_fx.js"]) vm.runInContext(read(s), sb, { filename: s });
const { PGFx } = sb;

console.log("=== A) FACTOR glowMul ===");
{
  const m1 = PGFx.glowMul(1), m6 = PGFx.glowMul(0.6), m3 = PGFx.glowMul(0.3), mN = PGFx.glowMul(undefined), mX = PGFx.glowMul(7);
  ok(m1.a === 1 && m1.s === 1 && mN.a === 1 && mN.s === 1 && mX.a === 1, "glowMul(1) y sin valor = sin cambio; valores > 1 se recortan a 1");
  ok(Math.abs(m6.a - 0.6) < 1e-9 && Math.abs(m6.s - 0.88) < 1e-9 && Math.abs(m3.a - 0.3) < 1e-9 && Math.abs(m3.s - 0.79) < 1e-9,
    `Bajos: opacidad ×${m6.a} tamaño ×${m6.s.toFixed(2)} · Mínimos: opacidad ×${m3.a} tamaño ×${m3.s.toFixed(2)}`);
}

console.log("\n=== B) PARTÍCULAS: solo las manchas de luz aditivas bajan ===");
{
  const spawnAll = (glowK) => {
    const P = new PGFx.Particles("full"); P.glowK = glowK;
    const o = {
      glow: P.spawn({ tex: "glow", x: 0, y: 0, life: 10, s0: 60, s1: 100, a: 0.95 }),
      burst: P.spawn({ tex: "burst", x: 0, y: 0, life: 10, s0: 48, s1: 120, a: 0.96 }),
      ring: P.spawn({ tex: "ring", x: 0, y: 0, life: 10, s0: 20, s1: 128, a: 0.9 }),
      star: P.spawn({ tex: "star", x: 0, y: 0, life: 10, s0: 34, s1: 60, a: 1 }),
      spark: P.spawn({ tex: "spark", x: 0, y: 0, life: 10, s0: 3, s1: 1, a: 1 }),
      bolt: P.spawn({ tex: "bolt", x: 0, y: 0, life: 10, s0: 12, s1: 4, a: 0.96 }),
      glowBack: P.spawn({ tex: "glow", layer: "back", x: 0, y: 0, life: 10, s0: 60, s1: 100, a: 0.5 }),      // capa normal (no aditiva)
      bloodGlow: P.spawn({ tex: "glow", layer: "front", x: 0, y: 0, life: 10, s0: 8, s1: 18, a: 0.34 }),      // bruma de sangre
      smoke: P.spawn({ tex: "smoke", layer: "front", x: 0, y: 0, life: 10, s0: 20, s1: 40, a: 0.5 })
    };
    return o;
  };
  const N = spawnAll(1), B = spawnAll(0.6), M = spawnAll(0.3);
  const same = (a, b) => a.a0 === b.a0 && a.s0 === b.s0 && a.s1 === b.s1;
  const cover = ["glow", "burst", "ring", "star"], keep = ["spark", "bolt", "glowBack", "bloodGlow", "smoke"];
  ok(cover.every(k => Math.abs(B[k].a0 - N[k].a0 * 0.6) < 1e-9 && Math.abs(B[k].s0 - N[k].s0 * 0.88) < 1e-9 && Math.abs(B[k].s1 - N[k].s1 * 0.88) < 1e-9),
    `Bajos: glow/burst/ring/star opacidad ×0.6 y tamaño ×0.88 (glow ${N.glow.a0}→${B.glow.a0.toFixed(3)}, ${N.glow.s1}→${B.glow.s1.toFixed(1)} px)`);
  ok(cover.every(k => Math.abs(M[k].a0 - N[k].a0 * 0.3) < 1e-9 && Math.abs(M[k].s1 - N[k].s1 * 0.79) < 1e-9), "Mínimos: opacidad ×0.3 y tamaño ×0.79");
  ok(keep.every(k => same(B[k], N[k]) && same(M[k], N[k])), "chispas, rayos, capas normales, bruma de sangre y humo NO cambian");
  // la opacidad dibujada (sp.alpha) sale de a0: un cuadro de update lo confirma
  const P = new PGFx.Particles("full"); P.glowK = 0.6; const p = P.spawn({ tex: "glow", x: 0, y: 0, life: 10, s0: 60, s1: 100, a: 1, fadePow: 1 });
  P.update(1); ok(Math.abs(p.sp.alpha - 0.6 * 0.9) < 1e-9, `alfa dibujado tras 1 cuadro = ${p.sp.alpha.toFixed(3)} (0.6 × 0.9 de desvanecido)`);
}

console.log("\n=== C) PANTALLA: negativo solo en K.O., borde/velocidad/halo bajan ===");
{
  const mk = (glowK) => { const S = new PGFx.Screen(new Container(), "full"); S.glowK = glowK; return S; };
  const world = { filters: null, toGlobal: (p, o) => o };
  const F = [{ hp: 100, maxHp: 100 }, { hp: 100, maxHp: 100 }];
  const match = (cine) => ({ cinematic: cine || null, superFreeze: cine ? 10 : 0, phase: "fight", fighters: F });
  const ev = (o) => Object.assign({ punch: 0, ko: false, koX: 0, koY: 0, impact: 0, edgeCol: 0, edgeAmp: 0 }, o);
  const neg = (glowK, e) => { const S = mk(glowK); world.filters = null; S.update(match(), world, 960, 540, 1, 1, ev(e)); return !!(world.filters && world.filters.length); };
  ok(neg(1, { impact: 1 }) && neg(1, { impact: 2 }) && neg(1, { impact: 2, ko: true }), "Normales: negativo en remate de súper, de oculto y en K.O. (como antes)");
  ok(!neg(0.6, { impact: 1 }) && !neg(0.6, { impact: 2 }) && !neg(0.3, { impact: 2 }), "Bajos/Mínimos: sin negativo de pantalla completa en súper ni oculto");
  ok(neg(0.6, { impact: 2, ko: true }) && neg(0.3, { impact: 2, ko: true }), "Bajos/Mínimos: el K.O. conserva su negativo");
  { const S = mk(0.6); world.filters = null; S.update(match(), world, 960, 540, 1, 1, ev({ impact: 2, ko: true }));
    S.update(match(), world, 960, 540, 1, 1, ev({})); const f2 = !!(world.filters && world.filters.length);
    S.update(match(), world, 960, 540, 1, 1, ev({})); const f3 = !!(world.filters && world.filters.length);
    ok(f2 && !f3, `K.O. con Bajos: negativo de 2 cuadros y se limpia (cuadro2=${f2}, cuadro3=${f3})`); }
  const edgeA = (glowK) => { const S = mk(glowK); S.update(match(), world, 960, 540, 1, 1, ev({ edgeAmp: 0.5, edgeCol: 0xff0000 })); return S.edge.alpha; };
  ok(Math.abs(edgeA(1) - 0.5) < 1e-9 && Math.abs(edgeA(0.6) - 0.3) < 1e-9, `borde de color: ${edgeA(1)} → ${edgeA(0.6).toFixed(2)} (Bajos)`);
  const cineA = (glowK) => { const S = mk(glowK); S.update(match({ kind: "hidden", actor: 0 }), world, 960, 540, 1, 1, ev({})); return [S.speed.alpha, S.holy.alpha]; };
  const [sp1, ho1] = cineA(1), [sp6, ho6] = cineA(0.6);
  ok(Math.abs(sp6 - sp1 * 0.6) < 1e-9 && Math.abs(ho6 - ho1 * 0.6) < 1e-9 && ho1 === 0.34,
    `Oculto: líneas de velocidad ${sp1.toFixed(2)}→${sp6.toFixed(3)}, halo celestial ${ho1}→${ho6.toFixed(3)}`);
}

console.log("\n=== D) CABLEADO: opción → PGStore → partida ===");
{
  const g = cfg.render && cfg.render.glow;
  ok(!!g && g.default === "low" && g.levels && g.levels.full === 1 && g.levels.low === 0.6 && g.levels.min === 0.3 && /TODO: VERIFICAR/.test(g._doc || ""),
    "data/config.json render.glow: de fábrica 'low', niveles full 1 · low 0.6 · min 0.3, con TODO: VERIFICAR");
  const store = read("engine/pg_store.js");
  ok(/glow:\s*"low"/.test(store), "PGStore.DEFAULTS.glow = \"low\" (quien ya tenía opciones guardadas también recibe Bajos)");
  const fe = read("engine/pg_frontend.js");
  ok(/opt\("Resplandores"/.test(fe) && /\["Normales", "Bajos", "Mínimos"\]/.test(fe) && /S\.set\("glow", \["full", "low", "min"\]\[i\]\)/.test(fe),
    "Opciones › Pantalla › Resplandores: Normales/Bajos/Mínimos guarda full/low/min en ese orden");
  // glowFactor real de engine/pg_game.js, evaluado con un PGStore falso
  const gm = read("engine/pg_game.js"), src = (gm.match(/function glowFactor\(cfg\)\{[\s\S]*?\n  \}/) || [])[0];
  ok(!!src && /glowK: glowFactor\(cfg\)/.test(gm), "pg_game.js pasa glowK: glowFactor(cfg) a PGRender");
  if (src){
    let stored = null; const ctx = { PGStore: { get: () => stored }, isFinite, Math }; vm.createContext(ctx);
    const fn = vm.runInContext("(" + src.replace("function glowFactor", "function") + ")", ctx);
    const vals = [null, "full", "low", "min", "basura"].map(v => { stored = v; return fn(cfg); });
    stored = null; const sinCfg = fn({});
    ok(vals.join(",") === "0.6,1,0.6,0.3,0.6" && sinCfg === 0.6, `glowFactor: sin guardar/full/low/min/basura = ${vals.join(", ")}; sin config = ${sinCfg}`);
  }
  const rn = read("engine/pg_render.js");
  ok(/fxPart\.glowK = this\.glowK/.test(rn) && /fxScreen\.glowK = this\.glowK/.test(rn) && /gl\.alpha=0\.52\*this\.glowK/.test(rn) && /\(cam\.flash\|\|0\)\*this\.fxK\*this\.glowK/.test(rn),
    "PGRender reparte glowK a partículas, pantalla, halo de proyectil y destello blanco");
}

console.log("\n" + (fails ? `FALLÓ (${fails} fallos)` : "TODO OK — resplandores reducibles sin tocar la simulación"));
process.exit(fails ? 1 : 0);
