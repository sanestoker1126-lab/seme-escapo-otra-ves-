// 2026-12-22b (10.ª entrega): de fábrica pasa a «auto» (sus pruebas propias: tools/respuesta_test.mjs); aquí se siguen probando
// las fijas (alta/media/ahorro), que se comportan igual que en la 9.ª.
// Prueba del ACABADO GRÁFICO (2026-12-22, 9.ª entrega) — Opciones › Pantalla › "Calidad gráfica": nitidez a la densidad
// del teléfono con RED DE SEGURIDAD por cuadros/s que recuerda lo aprendido, LUZ DE ESCENARIO en los luchadores, sombra de
// SILUETA + mancha suave y MARCADOR con relieve. Todo es SOLO DIBUJO: la sección I comprueba que la simulación da la misma
// huella que la 8.ª entrega.
// A) config = valores del código · B) escalones según la pantalla · C) red de seguridad (tiempos de cuadro sintéticos) ·
// D) memoria en el teléfono · E) conexión real en pg_game.js (código real en vm), opciones y diagnóstico · F) luz de
// escenario (rimFor) y sombreador · G) renderizador real con PIXI simulado · H) marcador · I) huella de la simulación.
// Lo que necesita una gráfica real (resolución del lienzo, sombreador compilado, memoria tras recargar, opción en pantalla):
// tools/acabado_navegador.mjs.   Uso: node tools/acabado_test.mjs [--huella]
import fs from "node:fs";
import vm from "node:vm";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname;
const read = p => fs.readFileSync(root + p, "utf8");
const J = p => JSON.parse(read(p));
const cfg = J("data/config.json"), roster = J("data/roster.json"), stages = J("data/stages.json");
let fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };
// JSON con las llaves ordenadas: compara objetos sin depender del orden en que se escribieron
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x)) ? Object.fromEntries(Object.keys(x).sort().map(kk => [kk, x[kk]])) : x);
const near = (a, b, e = 1e-9) => typeof a === "number" && Math.abs(a - b) <= e;
const game = read("engine/pg_game.js"), fe = read("engine/pg_frontend.js"), ren = read("engine/pg_render.js"), qsrc = read("engine/pg_quality.js");
const quality = (ctx) => { ctx.window = ctx; vm.createContext(ctx); vm.runInContext(qsrc, ctx, { filename: "engine/pg_quality.js" }); return ctx.PGQuality; };
const Q = quality({ Math, JSON, console });

console.log("=== A) CONFIGURACIÓN (data/config.json render.quality = valores de engine/pg_quality.js) ===");
{
  const q = cfg.render && cfg.render.quality;
  ok(!!q && q.default === "auto", "render.quality existe y el nivel de fábrica es «auto» (hasta la 9.ª era «alta»)");
  ok(!!q && canon(q.steps) === canon(Q.STEPS), `escalones iguales en config y código: ${q && JSON.stringify(q.steps)}`);
  ok(!!q && canon(q.levels) === canon(Q.LEVELS), "niveles auto/alta/media/ahorro iguales en config y código");
  for (const [a, b] of [["governor", "GOV"], ["rim", "RIM"], ["sil", "SIL"]]) ok(!!q && canon(q[a]) === canon(Q[b]), `${a} igual en config y código`);
  ok(/TODO: VERIFICAR/.test((q && q._doc) || ""), "el _doc conserva TODO: VERIFICAR (cuadros/s y gusto en teléfono real)");
  const Cf = Q.conf(cfg), Cn = Q.conf(null);
  ok(canon(Cf.gov) === canon(Cn.gov) && canon(Cf.rim) === canon(Cn.rim) && canon(Cf.sil) === canon(Cn.sil),
    "un config.json sin render.quality (versión vieja) da exactamente lo mismo");
  ok(Q.conf({ render: { quality: { governor: { lowFps: 40 } } } }).gov.lowFps === 40 && Q.conf({ render: { quality: { rim: { k: "x" } } } }).rim.k === Q.RIM.k,
    "un número del config gana; un valor que no es número se ignora");
  const sl = stages.stages || [];
  ok(sl.length === 11 && sl.every(s => /^#[0-9a-f]{6}$/i.test(s.ambient || "") && typeof s._ambientDoc === "string"),
    `los ${sl.length} escenarios traen «ambient» medido de su imagen (#rrggbb) y su _ambientDoc`);
  const py = spawnSync("python3", ["-I", "tools/luz_luchadores_fondos.py", "--check"], { cwd: root, encoding: "utf8" });
  const pyOut = ((py.stdout || "") + (py.stderr || "")).trim();
  if (py.error || /No module named/.test(pyOut)) console.log("AVISO no se pudo correr tools/luz_luchadores_fondos.py --check (falta Python o PIL): " + (py.error ? py.error.message : pyOut.slice(-80)));
  else ok(py.status === 0 && /ambient al día/.test(pyOut), `tools/luz_luchadores_fondos.py --check: «${pyOut.split("\n").pop()}» (el tono guardado = el medido de las imágenes)`);
}

console.log("\n=== B) ESCALONES SEGÚN LA PANTALLA ===");
{
  const lad = d => Q.ladder(cfg, d).map(s => s.res + (s.rim ? "+luz" : "")).join(" ");
  ok(lad(2.75) === "2+luz 1.5+luz 1.5 1", `teléfono de densidad 2.75: ${lad(2.75)}`);
  ok(lad(3) === lad(2.75) && lad(2) === lad(2.75), "densidad 3 y 2: lo mismo (tope 2: más no se nota en 2D y cuesta mucho más)");
  ok(lad(1.5) === "1.5+luz 1.5 1", `densidad 1.5: sin escalones repetidos (${lad(1.5)})`);
  ok(lad(1) === "1+luz 1", `monitor de densidad 1: ${lad(1)} (nunca por debajo de 1)`);
  ok([NaN, 0, -2, undefined, "x"].every(d => lad(d) === lad(1)), "densidad inválida = 1");
  const si = (lv, d) => Q.startIndex(cfg, lv, d);
  ok(si("alta", 2.75) === 0 && si("media", 2.75) === 2 && si("ahorro", 2.75) === 3, "arranque en 2.75: alta 0 (2 + luz) · media 2 (1.5) · ahorro 3 (1)");
  ok(si("alta", 1) === 0 && si("media", 1) === 1 && si("ahorro", 1) === 1, "arranque en densidad 1: alta con luz · media y ahorro sin luz");
  ok(Q.level(cfg, "ultra") === "auto" && Q.level(cfg, "media") === "media" && Q.level(cfg, undefined) === "auto", "nivel guardado inválido = el de fábrica (auto)");
  ok(Q.silFor(cfg, "alta") && Q.silFor(cfg, "media") && !Q.silFor(cfg, "ahorro"), "sombra de silueta: alta y media sí, ahorro no");
  const L = Q.ladder(cfg, 2.75);
  ok(L.every((s, i) => i === 0 || (s.res <= L[i - 1].res && !(s.rim && !L[i - 1].rim))), "cada escalón cuesta igual o menos que el anterior");
}

console.log("\n=== C) RED DE SEGURIDAD (tiempos de cuadro sintéticos) ===");
const N = Q.ladder(cfg, 2.75).length, fps = f => 1000 / f;
function run(gen, secs, idx0, mode){
  const G = new Q.Governor(cfg, N, idx0 || 0, mode), ret = []; let t = 0;
  while (t < secs * 1000){ const ms = gen(G.idx, t); t += ms; const r = G.feed(ms); if (r >= 0) ret.push(r); }
  return { G, ret, log: G.log.map(x => x.a + " " + x.idx).join(" | ") };
}
{
  let r = run(() => fps(60), 120);
  ok(r.G.idx === 0 && r.G.mode === "watch" && !r.G.log.length, "teléfono que aguanta (60 cuadros/s, 2 min): no toca nada");
  r = run(() => fps(120), 60);
  ok(r.G.idx === 0 && !r.G.log.length, "pantalla de 120 Hz a 120 cuadros/s: no toca nada");
  r = run(i => fps([22, 40, 45, 60][i]), 60);
  ok(r.G.idx === 3 && r.G.ok === 3 && r.G.mode === "off" && r.log === "prueba 1 | ayudó 1 | prueba 2 | ayudó 2 | prueba 3 | se queda 3",
    `gráfica débil (22/40/45/60 por escalón): baja hasta el que aguanta: ${r.log}`);
  r = run(i => fps([45, 58, 60, 60][i]), 60);
  ok(r.G.idx === 1 && r.G.mode === "watch" && r.log === "prueba 1 | se queda 1", `gráfica media (45 → 58): baja UN escalón y se queda: ${r.log}`);
  r = run(() => fps(30), 60);
  ok(r.G.idx === 0 && r.G.mode === "locked" && r.ret.join(",") === "1,2,3,0", `tope de 30 por ahorro de batería: prueba los 3, ninguno mejora, REGRESA a 0: ${r.log}`);
  { let any = false; for (let k = 0; k < 3000; k++) if (r.G.feed(fps(20)) >= 0) any = true;
    ok(!any && r.G.idx === 0, "ya bloqueada: aunque siga lenta no vuelve a probar"); }
  r = run(i => fps([40, 41, 42, 42.5][i]), 60);
  ok(r.G.idx === 0 && r.G.mode === "locked", `cuello en el procesador (40 → 42.5 al bajar, menos de ×${Q.GOV.gain}): regresa a 0: ${r.log}`);
  r = run((i, t) => (t > 10000 && t < 13000) ? fps(35) : fps(60), 60);
  ok(!r.G.log.length && r.G.idx === 0, "un especial pesado de 3 s a 35 cuadros/s: no baja nada");
  r = run((i, t) => (t % 20000) < 3000 ? fps(35) : fps(60), 180);
  ok(!r.G.log.length, "un especial de 3 s cada 20 s durante 3 min: no baja nada");
  r = run((i, t) => (t > 10000 && t < 17000) ? fps(35) : fps(60), 60);
  ok(r.G.idx === 1 && r.G.mode === "watch", `7 s seguidos a 35 cuadros/s: sí prueba un escalón (lentitud sostenida): ${r.log}`);
  { let n = 0; r = run(i => i === 0 ? ((n++ % 10) < 3 ? 33.333 : 16.667) : 16.667, 60);
    ok(r.G.idx === 1, `cuadros de 16.7/33.3 ms (sincronía vertical, ≈46 cuadros/s): detecta la lentitud: ${r.log}`); }
  { let n = 0; r = run(() => (++n % 50 === 0) ? 120 : fps(60), 90);
    ok(!r.G.log.length, "una pausa de 120 ms cada 50 cuadros (recolector de basura; cae en cada ventana): no baja"); }
  { let n = 0; r = run(() => (++n % 10 === 0) ? 400 : fps(60), 90);
    ok(!r.G.log.length, "pausas de 400 ms cada 10 cuadros (pestaña oculta, el sistema): se ignoran"); }
  { const G = new Q.Governor(cfg, N, 0); for (let k = 0; k < 14; k++) G.feed(50); const b0 = G.buf.length; G.feed(50);
    ok(b0 === 0 && G.buf.length === 1, `los primeros ${Q.GOV.warmupMs} ms no cuentan (arranque, cambio de escalón)`); }
  { const G = new Q.Governor(cfg, N, 0); for (let k = 0; k < 3000; k++) G.feed(1);
    ok(G.buf.length === 0 && G.skip === Q.GOV.warmupMs, "cuadros de 1 ms (dos rAF juntos) se ignoran"); }
  ok(new Q.Governor(cfg, N, 3).mode === "off" && new Q.Governor(cfg, N, 0, "locked").mode === "locked" && new Q.Governor(cfg, 1, 0).mode === "off" && new Q.Governor(cfg, N, 9).idx === N - 1,
    "ahorro (último escalón) = apagada · «locked» se respeta · índice fuera de rango se recorta");
  r = run(i => fps([22, 40, 45, 60][i]), 7.5);
  ok(r.G.mode === "trial" && r.G.idx === 1 && r.G.ok === 0, `si la pelea acaba a media prueba, lo comprobado sigue siendo el escalón ${r.G.ok}`);
  r = run((i, t) => t < 30000 ? fps([22, 40, 45, 60][i]) : fps(60), 120);
  ok(r.G.idx === 3, "nunca sube sola: aunque después vaya rápido se queda en el escalón que aguantó");
  { const G = new Q.Governor(cfg, N, 0), a = []; for (let k = 0; k < 3000; k++){ const x = G.feed(fps(60)); a.push(G.buf.length); }
    ok(Math.max(...a) <= Math.ceil(Q.GOV.windowMs / fps(60)) + 1, "la ventana no crece sin límite (se vacía en cada medición)"); }
}

console.log("\n=== D) LO APRENDIDO SE GUARDA EN EL TELÉFONO (localStorage) ===");
class Mem { constructor(){ this.m = new Map(); this.sets = 0; } getItem(k){ return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v){ this.sets++; this.m.set(k, String(v)); } removeItem(k){ this.m.delete(k); } }
{
  const L = Q.ladder(cfg, 2.75), now = Date.UTC(2026, 11, 22), m = new Mem();
  ok(Q.KEY === "pg_gfx_red_v1" && Q.remember(m, "alta", 2.75, L, 3, "watch", now), `remember escribe en «${Q.KEY}»`);
  const rec = JSON.parse(m.getItem(Q.KEY));
  ok(rec.v === 1 && rec.level === "alta" && rec.dpr === 2.75 && rec.step === 3 && rec.mode === "watch" && rec.n === 4 && rec.t === now, `registro: ${m.getItem(Q.KEY)}`);
  const back = Q.recall(m, cfg, "alta", 2.75, L, now + 3600e3);
  ok(!!back && back.idx === 3 && back.mode === "watch", "mismo nivel y pantalla: se usa");
  ok(Q.recall(m, cfg, "media", 2.75, L, now) === null, "otro nivel: no se usa");
  ok(Q.recall(m, cfg, "alta", 3, Q.ladder(cfg, 3), now) === null, "otra densidad de pantalla: no se usa");
  ok(Q.recall(m, cfg, "alta", 2.75, L, now + 8 * 864e5) === null && Q.recall(m, cfg, "alta", 2.75, L, now + 6.9 * 864e5) !== null,
    `caduca a los ${Q.GOV.keepDays} días del último cambio (vuelve a probar)`);
  ok(Q.recall(m, cfg, "alta", 2.75, L, now - 1000) === null, "fecha guardada en el futuro (reloj cambiado): no se usa");
  ok(Q.recall(m, cfg, "alta", 2.75, L.slice(0, 3), now) === null, "otra escalera (config cambiada): no se usa");
  Q.remember(m, "alta", 2.75, L, 0, "locked", now);
  ok(Q.recall(m, cfg, "alta", 2.75, L, now).mode === "locked", "«bloqueada» también se recuerda (tope de 30: no repite la prueba cada arranque)");
  Q.remember(m, "alta", 2.75, L, 2, "trial", now);
  ok(Q.recall(m, cfg, "alta", 2.75, L, now).mode === "watch", "un modo raro se guarda como «watch»");
  const rc = Q.resetCount(); Q.forget(m);
  ok(m.getItem(Q.KEY) === null && Q.resetCount() === rc + 1, "forget borra y cuenta el reinicio");
  const m2 = new Mem(); m2.setItem(Q.KEY, "{no es json");
  ok(Q.recall(m2, cfg, "alta", 2.75, L, now) === null, "registro roto: se ignora sin error");
  m2.setItem(Q.KEY, JSON.stringify({ v: 1, level: "alta", dpr: 2.75, n: 4, step: 7, mode: "watch", t: now }));
  ok(Q.recall(m2, cfg, "alta", 2.75, L, now) === null, "escalón que ya no existe: no se usa");
  const bad = { getItem(){ throw new Error("bloqueado"); }, setItem(){ throw new Error("lleno"); }, removeItem(){ throw new Error("x"); } };
  let threw = false, rr = null, ww = null;
  try { rr = Q.recall(bad, cfg, "alta", 2.75, L, now); ww = Q.remember(bad, "alta", 2.75, L, 1, "watch", now); Q.forget(bad); Q.forget(null); Q.recall(null, cfg, "alta", 2.75, L, now); }
  catch (e){ threw = true; }
  ok(!threw && rr === null && ww === false, "almacenamiento que falla (WebView sin localStorage, lleno): null / false y nunca lanza error");
}

console.log("\n=== E) CONEXIÓN EN pg_game.js (código real en vm), OPCIONES Y DIAGNÓSTICO ===");
const block = (game.match(/  function gfxBootRes\(\)\{[\s\S]*?\n  \/\/ "Resplandores"/) || [])[0];
ok(!!block, "pg_game.js define gfxBootRes/gfxStore/gfxSetup/gfxRes/gfxState/gfxStep/gfxSync");
function gameCtx(store, dpr, opts){
  const ctx = { Math, JSON, Date, console, devicePixelRatio: dpr, localStorage: store, PGStore: { get: k => opts[k] } };
  ctx.global = ctx; quality(ctx);
  const calls = [];
  ctx.G = { app: { renderer: { resolution: 1, width: 873, height: 393, resize(w, h, res){ calls.push(res); this.resolution = res; } } },
            render: { rim: null, setRim(on){ this.rim = !!on; return !!on; } } };
  vm.runInContext(block.replace(/\n  \/\/ "Resplandores"$/, "") + "\nthis.F = { gfxBootRes, gfxSetup, gfxStep, gfxSync };", ctx);
  return { ctx, G: ctx.G, F: ctx.F, calls, opts };
}
function play(E, gen, secs){   // lo mismo que hace el bucle: feed -> gfxStep si pide escalón; si no, gfxSync
  let t = 0; while (t < secs * 1000){ const ms = gen(E.G.qGov.idx, t); t += ms; const qn = E.G.qGov.feed(ms); if (qn >= 0) E.F.gfxStep(qn); else E.F.gfxSync(); }
}
if (block){
  const store = new Mem(), E = gameCtx(store, 2.75, { gfx: "alta" });
  const gx = E.F.gfxSetup(cfg), S = E.G.qSess, st = E.ctx.PGQuality.state;
  ok(E.G.app.renderer.resolution === 2 && gx.rim === true && gx.sil === true && gx.level === "alta" && S.from === "nuevo",
    "primera pelea en Alta (densidad 2.75): lienzo ×2, luz y silueta, sin nada recordado");
  ok(!!st && st.res === 2 && st.level === "alta" && st.mode === "watch", `PGQuality.state para ?diag=1: ${E.ctx.PGQuality.describe()}`);
  play(E, () => fps(60), 60);
  ok(store.sets === 0, "un minuto a 60 cuadros/s: no escribe nada en el teléfono (ni cada cuadro)");
  play(E, i => fps([22, 40, 45, 60][i]), 40);
  const saved = JSON.parse(store.getItem(E.ctx.PGQuality.KEY) || "{}");
  ok(E.G.app.renderer.resolution === 1 && E.G.render.rim === false && saved.step === 3 && saved.mode === "watch",
    `teléfono débil: baja a ×1 sin luz y lo guarda (${store.getItem(E.ctx.PGQuality.KEY)})`);
  ok(store.sets === 3 && E.calls.join(",") === "2,1.5,1", `escribe solo al cambiar lo comprobado (${store.sets} veces) y cambia el lienzo solo cuando cambia la resolución (${E.calls.join(" → ")})`);
  ok(E.ctx.PGQuality.state.res === 1 && E.ctx.PGQuality.state.rim === false && E.ctx.PGQuality.state.mode === "off", `estado: ${E.ctx.PGQuality.describe()}`);
  const nLog = E.G.qGov.log.length; E.F.gfxSetup(cfg);
  ok(E.G.app.renderer.resolution === 1 && E.G.qGov.idx === 3 && E.G.qSess === S && nLog === 6 && S.log.length === nLog, `siguiente pelea de la sesión: sigue en ×1 y conserva el registro (${nLog} pasos)`);
  const E2 = gameCtx(store, 2.75, { gfx: "alta" }), sets0 = store.sets; const gx2 = E2.F.gfxSetup(cfg);
  ok(E2.G.qSess.from === "recordado" && E2.G.app.renderer.resolution === 1 && gx2.rim === false && E2.G.qGov.idx === 3 && store.sets === sets0,
    "al volver a abrir el juego: arranca ya en ×1 sin luz (recordado), sin repetir la prueba ni reescribir");
  E2.ctx.PGQuality.forget(store); E2.F.gfxSetup(cfg);
  ok(E2.G.qSess.from === "nuevo" && E2.G.app.renderer.resolution === 2 && E2.G.qGov.idx === 0 && store.getItem(E2.ctx.PGQuality.KEY) === null,
    "tocar otra vez «Alta» en Opciones (forget): la siguiente pelea vuelve a probar desde ×2");
  E2.opts.gfx = "ahorro"; const gx3 = E2.F.gfxSetup(cfg);
  ok(E2.G.app.renderer.resolution === 1 && E2.G.qGov.mode === "off" && gx3.sil === false && gx3.rim === false, "Ahorro: ×1, sin luz, sin silueta y la red apagada");
  const s3 = new Mem(), E3 = gameCtx(s3, 2.75, { gfx: "alta" }); E3.F.gfxSetup(cfg); play(E3, () => fps(30), 40);
  const E4 = gameCtx(s3, 2.75, { gfx: "alta" }); E4.F.gfxSetup(cfg);
  ok(E3.G.qGov.mode === "locked" && E4.G.qGov.mode === "locked" && E4.G.app.renderer.resolution === 2 && E4.G.qGov.idx === 0,
    "tope de 30: regresa a ×2 con luz, y al reabrir ya no vuelve a probar (bloqueada recordada)");
  const E5 = gameCtx(new Mem(), 1, { gfx: "alta" }); E5.F.gfxSetup(cfg);
  ok(E5.G.app.renderer.resolution === 1 && E5.calls.length === 0, "monitor de densidad 1: el lienzo no se toca");
  ok(gameCtx(new Mem(), 2.75, { gfx: "alta" }).F.gfxBootRes() === 2 && gameCtx(new Mem(), 2.75, { gfx: "ahorro" }).F.gfxBootRes() === 1 && gameCtx(new Mem(), 3, { gfx: "media" }).F.gfxBootRes() === 1.5,
    "resolución del arranque (menús): alta ×2 · media ×1.5 · ahorro ×1");
}
ok(/await app\.init\(\{[^}]*resolution: gfxBootRes\(\), autoDensity: true \}\);/.test(game), "app.init con resolution: gfxBootRes() y autoDensity (antes: siempre 1, imagen estirada)");
ok(/var gfx = gfxSetup\(cfg\);[\s\S]{0,300}G\.render = new PGRender\(G\.app, \[p0, p1\], \{ gfx: gfx,/.test(game), "cada pelea: gfxSetup antes de crear el renderizador, que recibe gfx");
// 2026-12-22b: se mide al EMPEZAR el cuadro (gfxFeed), no después de dibujar: cambiar la resolución vacía el lienzo
ok(/function gfxFeed\(frameMs\)\{\n\s*if \(G\.paused \|\| G\.resultShown\) return;/.test(game) && /\} else if \(G\.qGov\)\{ var qn = G\.qGov\.feed\(frameMs\); if \(qn >= 0\) gfxStep\(qn\); else gfxSync\(\); \}/.test(game) && /var frameMs = now - G\.last;\n\s*gfxFeed\(frameMs\);/.test(game),
  "el bucle mide el cuadro real (now − anterior) y no mide en pausa ni en la pantalla de resultado");
ok(/PGQuality\.state\.rim = !!G\.render\._rimOn;/.test(game), "el diagnóstico dice la luz que DE VERDAD quedó (si la gráfica no compila el sombreador: no)");
ok(/opt\("Calidad gráfica", "Automática = [^"]*Alta = siempre nítida[^"]*Ahorro = nitidez normal, sin luz ni silueta \(menos batería\)\. Tocar otra vez un nivel lo vuelve a probar", seg\(\["Automática", "Alta", "Media", "Ahorro"\]/.test(fe),
  "Opciones › Pantalla: «Calidad gráfica» Automática/Alta/Media/Ahorro con ayuda que dice qué hace (y que Ahorro no es exactamente «como antes»)");
ok(/S\.set\("gfx", GQ\[i\]\); try \{ if \(window\.PGQuality\) PGQuality\.forget\(window\.localStorage\); \} catch \(e\) \{\}/.test(fe),
  "tocar un nivel olvida lo aprendido (aunque sea el mismo nivel: el botón avisa en cada toque)");
ok(/b\.addEventListener\("click", function\(\)\{ host\.querySelectorAll\("button"\)[^\n]{0,160}?self\._sfx\("ui"\); cb\(i\); \}\);/.test(fe), "el selector llama al tocar CUALQUIER botón, también el ya marcado");
ok(/gfx: "auto",/.test(read("engine/pg_store.js")), "pg_store.js: de fábrica «auto»");
for (const h of ["game.html", "index.html"]){ const s = read(h); const a = s.indexOf('src="engine/pg_quality.js"'), b = s.indexOf('src="engine/pg_render.js"');
  ok(a > 0 && b > a, `${h} carga pg_quality.js antes de pg_render.js`); }
ok(/PGQuality\.describe\(\)/.test(read("engine/pg_diag.js")), "?diag=1 muestra la calidad gráfica (nivel, ×resolución, luz, red y su registro)");

console.log("\n=== F) LUZ DE ESCENARIO (rimFor) Y SOMBREADOR ===");
{
  const R0 = Q.rimOut(), o = Q.rimFor(cfg, [{ x: 100, y: 100, r: 300, a: 0.8, tint: 0xffc080 }], "#202020", 400, 400, R0);
  ok(o === R0, "rimFor escribe en el objeto que recibe (sin basura por cuadro)");
  ok(o.dx < 0 && o.dy < 0 && near(Math.hypot(o.dx, o.dy), 1, 1e-9) && near(o.dx, o.dy, 1e-9), "lámpara arriba a la izquierda: dirección unitaria hacia ella");
  ok(o.lit && near(o.col[0], 1) && near(o.col[1], 0xc0 / 255) && near(o.col[2], 0x80 / 255), "color = el de la lámpara");
  const Ls = [{ x: 0, y: 100, r: 300, a: 0.8, tint: 0xffffff }, { x: 960, y: 100, r: 300, a: 0.8, tint: 0xffffff }], o2 = Q.rimOut();
  let prev = null, jump = 0; for (let x = 100; x <= 860; x += 2){ Q.rimFor(cfg, Ls, null, x, 380, o2); if (prev !== null) jump = Math.max(jump, Math.abs(o2.dx - prev)); prev = o2.dx; }
  ok(jump < 0.05, `al caminar entre dos lámparas la dirección cambia suave (salto máximo ${jump.toFixed(3)} cada 2 px)`);
  const o3 = Q.rimFor(cfg, [], "#263b79", 480, 380, Q.rimOut());
  ok(o3.dx === 0 && o3.dy === -1 && !o3.lit && near(o3.k, Q.RIM.k * Q.RIM.minK), "sin lámparas: luz tenue desde arriba (k·minK)");
  ok(o3.amb[2] === 1 && o3.amb[0] < o3.amb[1] && o3.amb[1] < 1 && o3.amb[0] >= 1 - Q.RIM.amb, `ambiente azul nocturno: solo tiñe (≤ ${Q.RIM.amb * 100} %): ${o3.amb.map(v => v.toFixed(3)).join(", ")}`);
  ok(Q.rimFor(cfg, [], null, 0, 0, Q.rimOut()).amb.every(v => v === 1), "sin ambiente medido: neutro");
  const kNear = Q.rimFor(cfg, [{ x: 480, y: 200, r: 150, a: 0.8, tint: 0xffffff }], null, 480, 380, Q.rimOut()).k;
  const kFar = Q.rimFor(cfg, [{ x: 480, y: -2000, r: 150, a: 0.8, tint: 0xffffff }], null, 480, 380, Q.rimOut()).k;
  ok(kNear > kFar && kFar >= Q.RIM.k * Q.RIM.minK - 1e-9 && kNear <= Q.RIM.k + 1e-9, `lámpara cerca más fuerte que lejos (${kNear.toFixed(3)} > ${kFar.toFixed(3)}), dentro de [k·minK, k]`);
  ok(Q.RIM.k <= 0.4 && Q.RIM.topK <= 0.1 && Q.RIM.px <= 2, `luz discreta (k ${Q.RIM.k}, arriba ${Q.RIM.topK}, ${Q.RIM.px} px): con 0.42/0.16/2.2 se veía como contorno`);
  const frag = (ren.match(/const RIM_FRAG = `([\s\S]*?)`;/) || [])[1] || "";
  ok(frag.length > 0, "pg_render.js define el sombreador RIM_FRAG");
  ok(!/uInputSize/.test(frag) && /uInputPixel/.test(frag), "usa uInputPixel (uInputSize tiene otra precisión en el vértice: Chromium no enlazaba el programa)");
  ok(/c\.a - \(0\.65 \* aAt\(uDir\) \+ 0\.35 \* aAt\(uDir \* 2\.0\)\)/.test(frag) && !/1\.0 - aAt/.test(frag), "borde = c.a − alfa hacia la lámpara (con «1 − a» se encendía todo el contorno)");
  ok(/finalColor = vec4\(min\(rgb, vec3\(c\.a\)\), c\.a\);/.test(frag) && /if \(c\.a < 0\.004\)\{ finalColor = c; return; \}/.test(frag), "la alfa no cambia y el color no pasa de la alfa (premultiplicado)");
  ok(/uniform float uFall;/.test(frag) && /smoothstep\(0\.18, 0\.85, ny\)/.test(frag) && /u\.uFall = C\.rim\.fall \* Math\.max\(0, -q\.dy\);/.test(ren), "la luz baja hacia los pies solo si la lámpara está arriba");
  ok(/PIXI\.GlProgram\.from\(\{ vertex: RIM_VERT, fragment: RIM_FRAG/.test(ren) && /mk\(gl\.VERTEX_SHADER, prog\.vertex\)/.test(ren) && /mk\(gl\.FRAGMENT_SHADER, prog\.fragment\)/.test(ren),
    "la autoprueba compila las fuentes YA PROCESADAS por PixiJS (las que de verdad usa)");
  ok(/console\.warn\("Luz de escenario apagada/.test(ren) && /if \(on && !\(this\._rimF\[0\] && this\._rimF\[1\]\)\) on = false;/.test(ren), "si la gráfica no lo acepta: aviso y luz apagada (los luchadores nunca quedan invisibles)");
  ok(/resolution: "inherit"/.test(ren) && /if \("resolution" in this\.cmf\) this\.cmf\.resolution = "inherit";/.test(read("engine/pg_fx.js")),
    "los filtros dibujan a la resolución del lienzo (con 1 de fábrica, un filtro emborronaba lo que tocaba)");
}

console.log("\n=== G) RENDERIZADOR REAL CON PIXI SIMULADO (silueta, luz y degradados sin lienzo 2D) ===");
{
  class P { constructor(x = 0, y = 0){ this.x = x; this.y = y; } set(x, y = x){ this.x = x; this.y = y; } copyFrom(o){ this.x = o.x; this.y = o.y; } }
  class Node { constructor(){ this.children = []; this.position = new P(); this.scale = new P(1, 1); this.pivot = new P(); this.anchor = new P(); this.skew = new P(); this.visible = true; this.alpha = 1; this.rotation = 0; this.tint = 0xffffff; this.blendMode = "normal"; this.x = 0; this.y = 0; }
    addChild(...xs){ for (const x of xs) this.children.push(x); return xs[0]; } getChildIndex(x){ return this.children.indexOf(x); }
    swapChildren(){} removeChild(){} addChildAt(x){ this.children.unshift(x); return x; } destroy(){} }
  class Spr extends Node { constructor(t = null){ super(); this.texture = t; } }
  class Gfx extends Node { clear(){ return this; } }
  for (const k of ["rect", "roundRect", "ellipse", "circle", "star", "poly", "moveTo", "lineTo", "arc", "fill", "stroke"]) Gfx.prototype[k] = function(){ return this; };
  class Txt extends Node { constructor(o){ super(); this.text = (o && o.text) || ""; this.style = Object.assign({}, (o && o.style) || {}); } }
  class Stage { constructor(){ this.back = new Node(); this.front = new Node(); this.wetAlpha = 0; this.lightInfo = [{ x: 60, y: 60, r: 220, a: 0.8, tint: 0xffd6a0 }]; this.ambient = 0x232221; } update(){} }
  let T = 1000;
  const rb = { console, Math, Object, Array, Number, String, Boolean, JSON, Date, WeakSet, WeakMap, Set, Map,
    performance: { now: () => T }, document: { getElementById: () => null }, innerWidth: 960, innerHeight: 540,
    addEventListener: () => {}, removeEventListener: () => {},
    PIXI: { Container: Node, Sprite: Spr, Graphics: Gfx, Text: Txt, Texture: { WHITE: { id: "WHITE" }, EMPTY: { id: "EMPTY" } } }, PGStage: Stage };
  rb.window = rb; vm.createContext(rb);
  for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_quality.js", "engine/pg_render.js"]) vm.runInContext(read(s), rb, { filename: s });
  const c = roster.characters.find(x => x.id === "tobi"), d = J(c.dir + c.char);
  const loaded = () => { const clips = {}; for (const [k, v] of Object.entries(d.clips)) clips[k] = v.frames.map(fi => ({ id: `t:${k}:${fi}` }));
    return { def: d, clips, anchor: { x: 0.5, y: 1 }, frameSize: { w: 120, h: 180 }, portrait: null }; };
  const cc = structuredClone(cfg); if (cc.encounter) cc.encounter.enabled = false;
  const mk = gfx => new rb.PGRender({ renderer: { width: 960, height: 540, resolution: 2 }, stage: new Node() }, [loaded(), loaded()], Object.assign({ names: ["Tobi", "Tobi"] }, gfx ? { gfx } : {}));
  const frame = (r, m) => { T += 1000 / 60; r.render(m); };
  const match = () => { const m = rb.PGSim.createMatch(5, cc); m.phase = "fight"; m.phaseT = 0; m.tick = m.frame = 30; return m; };
  let threw = null, r1, r2, r3;
  try {
    const m1 = match(); r1 = mk(null); frame(r1, m1); frame(r1, m1);
    const m2 = match(); r2 = mk({ cfg, rim: true, sil: true, level: "alta" }); frame(r2, m2); frame(r2, m2);
    const S = rb.PGQuality.conf(cfg).sil;
    ok(r1.silSh.every(s => !s.visible) && r1._rimOn === false, "sin gfx (como en las demás pruebas): ni silueta ni luz");
    ok(r2._rimOn === false && r2.setRim(true) === false, "gfx.rim pedida pero sin PIXI.Filter (gráfica sin soporte): luz apagada, sin error");
    const sp = r2.sprites[0], sh = r2.silSh[0];
    ok(r2.silSh.every(s => s.visible) && sh.texture === sp.texture && sh.scale.y < 0 && near(Math.abs(sh.scale.y) / Math.abs(sp.scale.y), S.h, 1e-9) && near(sh.alpha, S.a, 1e-9),
      `silueta: el cuadro vivo del luchador, volteado hacia el frente, ${S.h * 100} % de alto y opacidad ${S.a}`);
    { const W = r2.world, FL = r2.floorLayer, inF = x => !!FL && FL.children.includes(x) && !r2.auraLayer.children.includes(x);
      const iS = (r2.silSh.every(inF) && r2._pool.shadow.every(inF)) ? W.getChildIndex(FL) : -1, iR = W.getChildIndex(r2.reflLayer), iA = W.getChildIndex(r2.auraLayer), iB = W.getChildIndex(r2.stage.back);
      ok(iB >= 0 && iB < iS && iS < iR && iR < iA, `capas: fondo (${iB}) < sombras del piso: silueta y mancha (${iS}) < reflejo del piso mojado (${iR}) < aura (${iA}): las sombras no apagan el reflejo`); }
    ok(r2._rimQ[0].dx < 0 && r2._rimQ[0].lit && r2._rimQ[1].dx < 0, `con la lámpara a la izquierda la luz viene de la izquierda (dx ${r2._rimQ[0].dx.toFixed(2)}, ${r2._rimQ[1].dx.toFixed(2)})`);
    ok(r2.silSh.every(s => s.skew.x > 0 && s.skew.x <= S.lean + 1e-9), `y la silueta se inclina hacia el otro lado (${r2.silSh.map(s => s.skew.x.toFixed(2)).join(", ")} ≤ ${S.lean})`);
    const ground = m2.fighters[0].y; m2.fighters[0].y = ground - 35; frame(r2, m2); const aHalf = r2.silSh[0].alpha;
    m2.fighters[0].y = ground - 80; frame(r2, m2); const vHigh = r2.silSh[0].visible; m2.fighters[0].y = ground;
    ok(near(aHalf, S.a * (1 - 35 / S.fade), 1e-9) && vHigh === false, `al saltar se desvanece (35 px: ${aHalf.toFixed(3)}) y a ${S.fade} px ya no se ve`);
    const m3 = match(); r3 = mk({ cfg, rim: false, sil: false, level: "ahorro" }); frame(r3, m3);
    ok(r3.silSh.every(s => !s.visible), "Ahorro: sin silueta");
    ok(r2.hpFill && r2.hpFill[0].texture === rb.PIXI.Texture.WHITE && r2.mFill[1].texture === rb.PIXI.Texture.WHITE,
      "sin lienzo 2D (o en Node) las barras caen a blanco liso, como antes, sin error");
  } catch (e){ threw = e; }
  ok(!threw, "construir y dibujar con y sin gfx no lanza error" + (threw ? ": " + threw.stack.split("\n").slice(0, 3).join(" | ") : ""));
  let dThrew = null; try { if (r2) r2.destroy(); if (r1) r1.destroy(); } catch (e){ dThrew = e; }
  ok(!dThrew, "destroy() con y sin filtros no lanza error" + (dThrew ? ": " + dThrew.message : ""));
}

console.log("\n=== H) MARCADOR CON RELIEVE ===");
ok(/_bar\(color, grad\)\{ const t=\(grad && barTexture\(\)\) \|\| PIXI\.Texture\.WHITE;/.test(ren), "las barras con relieve usan la textura de degradado (sin lienzo 2D: blanco liso como antes)");
ok(/this\.hpRed=\[this\._bar\(0xb81422,1\),this\._bar\(0xb81422,1\)\]; this\.hpFill=\[this\._bar\(0xf4efe6,1\),this\._bar\(0xf4efe6,1\)\];/.test(ren) && /this\.mFill=\[this\._bar\(0xe61e2e,1\),this\._bar\(0xe5a93b,1\)\];/.test(ren),
  "vida, daño reciente y poder con relieve; colores iguales que antes");
ok(/function barTexture\(\)\{ return BARG \|\| \(BARG = /.test(ren) && /function blobTexture\(\)\{ return BLOB \|\| \(BLOB = /.test(ren), "las texturas de degradado y de mancha se crean una sola vez");
ok(/const BLOB_SX = \(2 \* 34 \* 1\.3\) \/ 64, BLOB_SY = \(2 \* 10\.2 \* 1\.3\) \/ 64, BLOB_A = 1\.3;/.test(ren), "la mancha suave conserva el tamaño de la elipse de antes (34 × 10.2) con el borde degradado");

console.log("\n=== I) HUELLA DE LA SIMULACIÓN (12 combates CPU contra CPU completos) ===");
{
  // Medida el 2026-12-22 con el commit 5f33293 (8.ª entrega, antes de esta) y con este código: iguales. Si cambias la
  // simulación A PROPÓSITO (daños, tiempos, IA), actualiza HUELLA con: node tools/acabado_test.mjs --huella
  const HUELLA = "46b3088ea1680486efd8a16ab66fda26456ceb7e";   // 13.ª entrega (2026-12-24b): agarres con guion y golpes de peso, a propósito
  const hfx = J("data/hidden_particle_fx.json");
  const sb = { console: { log(){}, info(){}, warn(){}, error: console.error }, Math, Object, Array, Number, String, Boolean, JSON, Date };
  sb.window = sb; sb.self = sb; vm.createContext(sb);
  for (const s of ["engine/pg_rng.js", "engine/pg_cinematics.js", "engine/pg_sim.js", "engine/pg_ai.js"]) vm.runInContext(read(s), sb, { filename: s });
  const playable = roster.characters.filter(c => c.status === "playable"), defs = {};
  for (const c of playable){ try { defs[c.id] = J(c.dir + c.char); } catch (e){} }
  const withFx = id => { const dd = structuredClone(defs[id]); const own = hfx.characters && hfx.characters[id]; dd.hiddenParticles = own ? Object.assign({}, hfx.defaults || {}, own) : null; return dd; };
  const ids = Object.keys(defs), all = crypto.createHash("sha1"), lines = [];
  for (let i = 0; i < Math.min(ids.length, 12); i++){
    const a = ids[i], b = ids[(i * 7 + 3) % ids.length], seed = 1000 + i * 7919, level = 1 + (i % 4);
    const D = [withFx(a), withFx(b)], m = sb.PGSim.createMatch(seed, structuredClone(cfg));
    for (let t = 0; t < 60 * 99 * 3; t++){
      const i0 = sb.PGAI.decide(m, m.fighters[0], m.fighters[1], level, D[0]), i1 = sb.PGAI.decide(m, m.fighters[1], m.fighters[0], level, D[1]);
      sb.PGSim.step(m, D, [i0, i1]); if (m.events) m.events.length = 0;
      if (m.phase === "matchEnd" || m.phase === "end" || m.over) break;
    }
    const h = crypto.createHash("sha1").update(JSON.stringify(m, (k, v) => (k === "cfg" ? undefined : v))).digest("hex");
    all.update(h); lines.push(`${a} vs ${b} semilla ${seed} nivel ${level}: cuadro ${m.frame} ${m.phase} ${JSON.stringify(m.wins)} ${h.slice(0, 16)}`);
  }
  const total = all.digest("hex");
  if (process.argv.includes("--huella")) console.log(lines.join("\n") + "\nHUELLA = " + total);
  ok(ids.length >= 12 && total === HUELLA, `huella ${total.slice(0, 16)}… = la guardada (${lines.length} combates): la calidad gráfica no toca la simulación`);
}

console.log(fails ? `\n${fails} FALLA(S)` : "\nTODO OK — calidad gráfica (nitidez, red de seguridad con memoria, luz de escenario, sombras y marcador) sin tocar la simulación");
process.exit(fails ? 1 : 0);
