// Prueba REAL del Reto Bluetooth en Chromium con dos pestañas (transporte de prueba ?net=test del propio juego: el mismo
// código de sala, lockstep y huellas que en Android, pero por BroadcastChannel en vez de Bluetooth).
// 1) dos versiones iguales: el anfitrión (90 %) manda su velocidad, los dos juegan a 90 % y no se desincronizan.
// 2) invitado de una versión SIN la opción (se simula quitando sp:1 de sus mensajes): la sala del anfitrión lo avisa y
//    los dos juegan a 100 % (antes: anfitrión a 80 % y el invitado a tirones esperando).
// 3) "hello" de protocolo 2 (APK anterior): aviso visible en la sala y el reto no empieza (sus golpes no son los mismos).
// 4) 2026-12-22b, Sofi con dos versiones iguales: se transforma sola a media vida en los DOS teléfonos, en el mismo paso, y los
//    golpes de los dos salen con respuesta rápida; sin desincronización.
// 5) 2026-12-22b, Sofi contra un invitado de la versión anterior (sin sp ni qk): aviso en las DOS salas y los dos simulan con
//    las reglas de antes (no se transforma sola, golpes con preparación); sin desincronización.
// No prueba Bluetooth real (eso solo en dos teléfonos). Uso: node tools/reto_bt_navegador.mjs [puerto]
// Sale con 2 (NO EJECUTADA) si no hay Playwright/Chromium.
import { spawn } from "node:child_process"; import http from "node:http"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let chromium; try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch (e) { console.log("NO EJECUTADA: falta Playwright"); process.exit(2); }
const PORT = +(process.argv[2] || 8797), BASE = `http://127.0.0.1:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function up(){ for (let i = 0; i < 100; i++){ const ok = await new Promise((r) => http.get(BASE + "/game.html", (s) => { s.resume(); r(s.statusCode === 200); }).on("error", () => r(false))); if (ok) return true; await wait(200); } return false; }
const server = spawn(process.execPath, ["server.mjs"], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
let browser, fails = 0; const errs = [];
const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };

async function abrir(ctx, nombre, velocidad){
  const p = await ctx.newPage({ viewport: { width: 960, height: 540 } });
  p.on("console", (m) => { if (m.type() === "error" && !/GL Driver/.test(m.text())) errs.push(nombre + ": " + m.text()); });
  p.on("pageerror", (e) => errs.push(nombre + ": " + e.message));
  await p.goto(BASE + "/game.html?net=test", { waitUntil: "load", timeout: 90000 });
  await p.waitForFunction(() => window.__READY === true, null, { timeout: 90000 });
  await p.evaluate((v) => { window.PGStore.set("gameSpeed", v); window.__desync = []; window.PGNet.on("desync", (d) => window.__desync.push(d.frame)); window.__PGGAME.fe.netMenu(); }, velocidad);
  return p;
}
async function conectar(A, B){
  await A.click("#n-host"); await wait(300);
  await B.click("#n-scan"); await B.waitForSelector(".pg-netdev button", { timeout: 10000 }); await B.click(".pg-netdev button");
  for (const p of [A, B]) await p.waitForFunction(() => window.__PGGAME.fe._scene === "netlobby", null, { timeout: 15000 });
  await wait(500);
}
const nota = (p) => p.evaluate(() => { const n = document.querySelector(".pg-netnotice"); return n && !n.hidden ? n.textContent : ""; });
async function pelear(A, B){
  await A.click("#s-go"); await B.click("#s-go");
  for (const p of [A, B]) await p.waitForFunction(() => { const G = window.__PGGAME; return G.match && G.mode === "net" && G.match.phase === "fight"; }, null, { timeout: 90000 });
  const f0 = await Promise.all([A, B].map((p) => p.evaluate(() => window.__PGGAME.match.frame)));
  await wait(4000);
  return Promise.all([A, B].map((p) => p.evaluate((f) => { const G = window.__PGGAME; return { speed: G.speed, smooth: G.smooth, cfg: G.netCfg && G.netCfg.gameSpeed, frames: G.match.frame - f, desync: window.__desync.slice() }; }, 0)))
    .then((r) => r.map((x, i) => Object.assign(x, { frames: x.frames - f0[i] })));
}

try {
  if (!(await up())) throw new Error("server.mjs no respondió");
  try { browser = await chromium.launch(); } catch (e) { console.log("NO EJECUTADA: Chromium no arrancó: " + e.message); process.exit(2); }

  console.log("=== 1) MISMA VERSIÓN: manda la velocidad del anfitrión ===");
  { const ctx = await browser.newContext(); const A = await abrir(ctx, "anfitrión", "90"), B = await abrir(ctx, "invitado", "100");
    await conectar(A, B);
    ok((await nota(A)) === "" && (await nota(B)) === "", "sala sin avisos (misma versión, los dos con la opción)");
    const [a, b] = await pelear(A, B);
    console.log(`  anfitrión: velocidad ${a.speed} (cfg "${a.cfg}"), ${a.frames} pasos en 4 s · invitado: ${b.speed} (cfg "${b.cfg}"), ${b.frames} pasos`);
    ok(a.speed === 0.9 && b.speed === 0.9 && a.cfg === "90" && b.cfg === "90", "los dos juegan a 90 % (la del anfitrión; el invitado tenía 100 % guardado)");
    ok(a.smooth === true && b.smooth === true, "los dos con suavizado (velocidad < 100 %)");
    ok(a.frames > 150 && b.frames > 150 && Math.abs(a.frames - b.frames) < 30, `la pelea avanza en los dos al mismo ritmo (${a.frames} / ${b.frames} pasos en 4 s; 90 % ≈ 216)`);
    ok(a.desync.length === 0 && b.desync.length === 0, "sin desincronización (huellas iguales)");
    await ctx.close(); }

  console.log("\n=== 2) INVITADO DE UNA VERSIÓN SIN LA OPCIÓN ===");
  { const ctx = await browser.newContext(); const A = await abrir(ctx, "anfitrión", "80"), B = await abrir(ctx, "invitado-viejo", "80");
    // el invitado no anuncia sp:1 (como una APK sin «Velocidad del combate»)
    await B.evaluate(() => { const s = window.PGNet.send; window.PGNet.send = (o) => { if (o && "sp" in o){ o = Object.assign({}, o); delete o.sp; } return s(o); }; });
    await conectar(A, B);
    const nA = await nota(A);
    ok(/este reto va a 100 %/.test(nA), `la sala del anfitrión lo avisa: «${nA}»`);
    const [a, b] = await pelear(A, B);
    console.log(`  anfitrión: velocidad ${a.speed} (cfg "${a.cfg}"), ${a.frames} pasos · invitado: ${b.speed}, ${b.frames} pasos`);
    ok(a.speed === 1 && b.speed === 1 && a.cfg === "100", "el anfitrión (con 80 % guardado) manda 100 % y los dos juegan a 100 %");
    ok(a.smooth === false && b.smooth === false, "a 100 % sin suavizado: dibujo como siempre");
    ok(a.desync.length === 0 && b.desync.length === 0 && a.frames > 215 && b.frames > 215, `sin desincronización y a ritmo completo (100 % ≈ 240; 80 % daría ≈ 192) (${a.frames} / ${b.frames} pasos en 4 s)`);
    await ctx.close(); }

  console.log("\n=== 3) PROTOCOLO DISTINTO (APK anterior a la barra de 3 cargas) ===");
  { const ctx = await browser.newContext(); const A = await abrir(ctx, "anfitrión", "80"), B = await abrir(ctx, "invitado", "80");
    await conectar(A, B);
    await A.evaluate(() => window.PGNet._native("line", JSON.stringify({ t: "hello", v: 2 })));
    await wait(200);
    const nA = await nota(A);
    ok(/otra versión del juego \(2; la tuya: 6\)/.test(nA) && /no puede empezar/.test(nA) && /Instalen la misma APK/.test(nA), `aviso visible: «${nA}»`);
    // no arranca aunque los dos toquen ¡Listo!: los golpes no son los mismos y la pelea se rompería
    await B.click('#s-go'); await A.evaluate(() => document.querySelector('#s-go').click()); await wait(700);
    ok(await A.evaluate(() => document.querySelector('#s-go').disabled && window.__PGGAME.fe._scene === 'netlobby') && await B.evaluate(() => window.__PGGAME.fe._scene === 'netlobby'), 'con versiones distintas el reto no empieza');
    // reconectar limpia el aviso
    await A.evaluate(() => window.PGNet.close()); await B.evaluate(() => window.PGNet.close()); await wait(500);
    await A.evaluate(() => window.__PGGAME.fe.netMenu()); await B.evaluate(() => window.__PGGAME.fe.netMenu());
    await conectar(A, B);
    ok((await nota(A)) === "" && await A.evaluate(() => !document.querySelector('#s-go').disabled), "al conectar de nuevo con la misma versión, el aviso desaparece y se puede jugar");
    await ctx.close(); }

  // Sofi (la elige el invitado) baja a 45 % de vida en el MISMO paso de los dos teléfonos (dentro de la simulación, como un golpe)
  const herir = (p) => p.evaluate(() => { const S = window.PGSim.step; window.PGSim.step = function(m, d, i){ if (m.phase === "fight" && !window.__hecho){ window.__hecho = m.frame; m.fighters[1].hp = Math.floor(m.fighters[1].maxHp * 0.45); } const r = S.call(this, m, d, i); if (m.fighters[1].transformed && !window.__tr) window.__tr = m.frame; return r; }; });
  const estado = (p) => p.evaluate(() => { const m = window.__PGGAME.match; return { id: window.__PGGAME.ids[1], tr: window.__tr || 0, hecho: window.__hecho, humanos: m.human ? m.human.slice() : null, viejas: !!m.vestiaOld, meter: m.fighters[1].meter, desync: window.__desync.slice() }; });
  async function conSofi(A, B){ await B.click('.pg-cell[data-id="sofi"]'); await wait(300); for (const p of [A, B]) await herir(p); }
  console.log("\n=== 4) SOFI A MEDIA VIDA, MISMA VERSIÓN ===");
  { const ctx = await browser.newContext(); const A = await abrir(ctx, "anfitrión", "80"), B = await abrir(ctx, "invitado", "80");
    await conectar(A, B); await conSofi(A, B);
    ok((await nota(A)) === "" && (await nota(B)) === "", "sala sin avisos");
    await pelear(A, B); const [a, b] = await Promise.all([estado(A), estado(B)]);
    ok(a.id === "sofi" && a.tr > 0 && a.tr === b.tr && a.hecho === b.hecho, `se transforma en los dos teléfonos en el mismo paso (${a.tr} / ${b.tr}; vida a 45 % en el ${a.hecho})`);
    ok(JSON.stringify(a.humanos) === "[true,true]" && JSON.stringify(b.humanos) === "[true,true]" && !a.viejas && !b.viejas, "los dos con respuesta rápida de los golpes");
    ok(!a.desync.length && !b.desync.length, "sin desincronización (huellas iguales)"); await ctx.close(); }

  console.log("\n=== 5) SOFI CONTRA LA VERSIÓN ANTERIOR ===");
  { const ctx = await browser.newContext(); const A = await abrir(ctx, "anfitrión", "80"), B = await abrir(ctx, "invitado-viejo", "80");
    await B.evaluate(() => { const s = window.PGNet.send; window.PGNet.send = (o) => { if (o && ("sp" in o || "qk" in o)){ o = Object.assign({}, o); delete o.qk; } return s(o); }; });
    await conectar(A, B); await conSofi(A, B);
    const nA = await nota(A); ok(/versión anterior: en este reto los golpes salen con preparación y Sofi no se transforma sola/.test(nA) && !/100 %/.test(nA), `la sala lo avisa: «${nA}»`);
    await pelear(A, B); const [a, b] = await Promise.all([estado(A), estado(B)]);
    ok(a.tr === 0 && b.tr === 0 && a.viejas && b.viejas && a.humanos === null && b.humanos === null, "reglas de antes en los dos: no se transforma sola y los golpes salen con preparación");
    ok(a.hecho > 0 && a.hecho === b.hecho && !a.desync.length && !b.desync.length, "sin desincronización"); await ctx.close(); }

  ok(errs.length === 0, `consola sin errores (${errs.length})` + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
} catch (e) { ok(false, "excepción: " + (e && e.stack || e)); }
finally { if (browser) await browser.close(); server.kill(); }
console.log("\n" + (fails ? `FALLÓ (${fails} fallos)` : "TODO OK — Reto Bluetooth entre versiones (dos pestañas)"));
process.exit(fails ? 1 : 0);
