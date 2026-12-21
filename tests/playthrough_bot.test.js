/* V70 · Bot de tramos HONESTO: bot greedy consciente de sólidos (elige plataforma siguiente hacia
   abajo, salta bordes, patea enemigos cercanos). NO completa los mundos: se atasca en el columpio
   de la escuela, en arenas de jefe y en rutas que piden dash/lectura humana. Sirve como regresión
   de «el inicio de cada mundo sigue siendo jugable» con progreso/tiempo/daños medidos y mínimos
   que hoy sí cumple (con margen). No declarar completado lo no completado.
   Medido 2026-12-15 (150 s simulados): escuela progreso 4 % · guadalajara 3.9 % (llega al tramo 2
   y muere) · parafalls 11.8 %.
   Uso: node tests/playthrough_bot.test.js */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'Se_Me_Fue_El_Camion.html'), 'utf8');
const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map(m => m[1]);
const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
const NS = ctx.CAMION, DT = 1 / 60;
function assert(c, m) { if (!c) throw new Error(m); }

function bot(mission, seconds) {
  const G = NS.Game.createGame({ save: NS.Game.normalizeSave({}), difficulty: 'normal', assist: { contracts: false } });
  G.newRun({ mission }); G.drainEvents();
  const W = G.world, P = G.P;
  const exitY = W.bounds.streetY || W.bounds.worldEnd;
  let hurts = 0, maxY = P.y, stuck = 0, lastX = P.x, lastY = P.y, jumpCD = 0;
  const plats = W.platforms.filter(p => p.region === 'main');
  for (let i = 0; i < seconds * 60; i++) {
    if (G.state === 'victory' || G.state === 'gameover') break;
    let best = null, bestScore = 1e18;
    for (const p of plats) {
      const dy = p.y - (P.y + P.h / 2);
      if (P.ground ? (dy < 26 || dy > 640) : (dy < -60 || dy > 640)) continue;
      if (P.ground && p === P.ground) continue;
      const cx = Math.max(p.x1, Math.min(p.x2, P.x));
      const dx = Math.abs(cx - P.x);
      if (dx > 340) continue;
      const score = dx * 1.6 - Math.min(dy, 460) * 0.55;
      if (score < bestScore) { bestScore = score; best = p; }
    }
    const inp = {};
    let tx = P.x;
    if (best) tx = Math.max(best.x1 + 16, Math.min(best.x2 - 16, P.x));
    if (best && (P.x < best.x1 + 10 || P.x > best.x2 - 10)) tx = (best.x1 + best.x2) / 2;
    if (tx > P.x + 8) inp.right = true; else if (tx < P.x - 8) inp.left = true;
    const ground = P.ground;
    const needJump = best && ground && best !== ground && best.y < ground.y - 24;
    const edgeJump = ground && best && best !== ground &&
      ((inp.right && P.x > ground.x2 - 26) || (inp.left && P.x < ground.x1 + 26));
    if (jumpCD > 0) jumpCD--;
    if ((needJump || edgeJump) && jumpCD <= 0) { inp.jumpPressed = true; inp.jumpHeld = true; jumpCD = 22; }
    if (!P.ground && P.vy < -60) inp.jumpHeld = true;
    if (stuck > 150) { inp.jumpPressed = true; inp.dashPressed = true; stuck = 0; }
    G.step(DT, inp);
    for (const e of G.drainEvents()) if (e.type === 'hurt') hurts++;
    if (P.y > maxY) maxY = P.y;
    if (Math.abs(P.x - lastX) < 2 && Math.abs(P.y - lastY) < 2) stuck++; else stuck = 0;
    lastX = P.x; lastY = P.y;
  }
  return { state: G.state, tramo: G.tramo, progress: maxY / exitY, hurts,
    lives: G.run.lives, t: G.run.t, gems: G.run.gems, kills: G.run.kills };
}

const CASES = [
  { mission: 0, name: 'escuela', minProgress: 0.03, minGems: 2 },
  { mission: 1, name: 'guadalajara', minProgress: 0.025, minGems: 5 },
  { mission: 4, name: 'parafalls', minProgress: 0.08, minGems: 15 }
];
let fail = 0;
for (const c of CASES) {
  const r = bot(c.mission, 150);
  console.log(`  bot ${c.name}: progreso ${(r.progress * 100).toFixed(1)} % · tramo ${r.tramo + 1} · ` +
    `tiempo ${r.t.toFixed(0)} s · daños ${r.hurts} · vidas ${r.lives} · cristales ${r.gems} · estado ${r.state} (NO completa)`);
  try {
    assert(r.progress >= c.minProgress, `progreso ${(r.progress * 100).toFixed(1)} % < mínimo ${c.minProgress * 100} %`);
    assert(r.gems >= c.minGems, `cristales ${r.gems} < ${c.minGems}`);
    console.log('  ok  bot ' + c.name + ' cumple mínimos medidos');
  } catch (e) { fail++; console.log('  FALLO  bot ' + c.name + ' — ' + e.message); }
}
console.log(`playthrough_bot: ${CASES.length - fail}/${CASES.length}`);
process.exit(fail ? 1 : 0);
