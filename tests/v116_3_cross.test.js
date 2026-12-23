/* V116.3 · Cross: cada pista con su mundo pintado, letreros que se leen y nada de puntos sobre el cielo.
   Uso: node tests/v116_3_cross.test.js */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const ROOT = path.resolve(__dirname, '..'), lee = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = lee('Se_Me_Fue_El_Camion.html'), ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
ctx.globalThis = ctx; vm.createContext(ctx);
for (const m of html.matchAll(/<script src="(js\/core\/[^"?]+)/g)) vm.runInContext(lee(m[1]), ctx, { filename: m[1] });
vm.runInContext(lee('js/app/motocross_render.js'), ctx, { filename: 'motocross_render.js' });
const { Motocross: X, MotocrossRender: R } = ctx.CAMION, render = lee('js/app/motocross_render.js'), fx = lee('js/app/fx_nextgen.js'), sw = lee('sw.js');
let ok = 0; const prueba = (n, f) => { f(); ok++; console.log('✓ ' + n); };

prueba('cada pista declara su propia pintura, existe, y la pista armada la lleva (antes no se copiaba)', () => {
  const src = X.TRACKS.map((t) => t.background.src);
  assert.strictEqual(new Set(src).size, 3, 'tres pistas, tres pinturas: ' + src);
  X.TRACKS.forEach((t, i) => {
    assert(fs.statSync(path.join(ROOT, t.background.src)).size > 20000, t.background.src);
    const S = X.createMotocross({ difficulty: 'normal' }); S.newRun({ track: i });
    assert.strictEqual(S.track.background && S.track.background.src, t.background.src, t.id + ' llega al dibujo');
    assert.strictEqual(S.track.background.motif, t.background.motif, t.id + ' con su motivo');
    assert(R.urls().includes(t.background.src), 'se carga al entrar');
    assert(sw.includes('"' + t.background.src + '"'), 'queda guardada para jugar sin internet');
  });
});

prueba('la tierra es una pintura, se guarda sin internet y tiene respaldo dibujado', () => {
  assert(R.urls().includes('assets/motocross/tierra.webp') && sw.includes('"assets/motocross/tierra.webp"'));
  assert(fs.existsSync(path.join(ROOT, 'assets/motocross/tierra.webp')));
  assert(render.includes('const pintada = tierraPintada(') && render.includes('if (!pintada) {'), 'mientras carga queda la de siempre');
});

prueba('ningún letrero tapa una lata, un cristal, un punto de control, una zanja o un banderín', () => {
  let n = 0;
  X.TRACKS.forEach((t, i) => {
    const T = X.buildTrack(i), L = R.lugarLetreros(T);
    for (const f of T.features) {
      const s = R.SIGNS[f.kind]; if (!s) continue;
      const x = L.get(f), y = T.groundY(x), w = (s[0].length * 13 + 16) / 2; n++;
      const q = t.id + ' ' + s[0] + ' en ' + Math.round(x);
      assert(!T.gapAt(x), q + ' sobre una zanja');
      for (const p of T.pickups) assert(!(Math.abs(p.x - x) < w + 12 && p.y - y > 32 && p.y - y < 84), q + ' tapado por ' + p.kind);
      for (const c of T.checkpoints) assert(!(x + w > c.x && x - w < c.x + 52), q + ' encima del punto de control');
      assert(x <= (f.kind === 'whoops' ? f.x : f.x - f.w * 0.42) + 1, q + ' se lee antes de llegar');
    }
  });
  assert(n >= 11, 'hay letreros: ' + n);
});

prueba('sin puntos ni bandas sobre el cielo pintado', () => {
  assert(render.includes('if (pal.floodlights && !hasBg) {'), 'las estrellas solo cuando no hay pintura');
  const post = fx.slice(fx.indexOf('function drawCrossPost'), fx.indexOf('function drawCrossPost') + 3600);
  assert(post.includes('if (opts.adornos && !calm && fxQual >= 0.78)'), 'las motas, solo con «Adornos dibujados»');
  assert(post.includes('hazSprite(') && !post.includes('ctx.lineTo(H * 0.42, H * 0.8)'), 'los haces llevan orilla suave');
});
console.log(ok + '/4 pruebas de Cross V116.3');
