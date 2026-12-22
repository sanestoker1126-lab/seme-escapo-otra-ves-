/* V116.1.1 · Lo que se corrigió después de unir las dos líneas y mirar Puente Grande a tamaño real:
   balas que pegan donde se dibuja al enemigo, esquiva de un solo golpe, escudo completo, dibujos sólidos, fuego de verdad,
   calidad automática para todos y dibujos nuevos al actualizar. Rápida, sin navegador: lo que se ve en pantalla lo revisa
   tests/navegador_calidad_puente.js. */
'use strict';
const fs = require('fs'), path = require('path');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('✓ ' + n); } else { fail++; console.log('✗ ' + n); } };
const puente = R('puente_grande_sobrevive.html'), main = R('js/app/main.js'), bridge = R('js/app/puente_grande_bridge.js'), sw = R('sw.js');
const vm = require('vm'), ctx = { console, Math }; ctx.globalThis = ctx; ctx.self = ctx; vm.createContext(ctx);
vm.runInContext(R('js/app/spatial_grid.js'), ctx, { filename: 'spatial_grid.js' });
const Grid = ctx.SpatialGrid;

/* 1 · Puntería: 16 direcciones y 3 distancias, disparo al torso como lo hace fireWeapon. Hasta la V113 la prueba fina usaba
   un punto en los pies y acertaban 6 de 48. */
const caja = (e) => ({ x: e.x, y: e.y - e.h * 0.48, radius: Math.max(e.r || 0, e.h * 0.34) });
ok(puente.includes('const torsoBox = e => ({ x: e.x, y: e.y - e.h * 0.48, radius: Math.max(e.r || 0, e.h * 0.34) });') &&
  (puente.match(/enemyGrid\.rebuild\(enemies, torsoBox,/g) || []).length === 2, 'la rejilla guarda la caja del torso que se dibuja');
let dio = 0, total = 0;
for (const dist of [90, 170, 260]) for (let i = 0; i < 16; i++) {
  const a = i * Math.PI / 8 + 0.07, e = { x: 500 + Math.cos(a) * dist, y: 400 + Math.sin(a) * dist * 0.8, h: 60, r: 16 };
  const g = new Grid(128); g.rebuild([e], caja, () => true);
  let x = 500, y = 374, toca = false; const dx = e.x - x, dy = e.y - e.h * 0.48 - y, m = Math.hypot(dx, dy);
  for (let k = 0; k < 110 && !toca; k++) { const px = x, py = y; x += dx / m * 7.5; y += dy / m * 7.5; g.forEachProjectileHit({ prevX: px, prevY: py, x, y, r: 5 }, () => { toca = true; return false; }); }
  total++; if (toca) dio++;
}
ok(dio === 48 && total === 48, 'la bala que apunta al torso pega: ' + dio + ' de ' + total);
{ const a = { x: 100, y: 100, h: 60, r: 16 }, b = { x: 104, y: 100, h: 60, r: 16 }, g = new Grid(128); g.rebuild([a, b], caja, () => true);
  g.resolveEnemySeparation([a, b], { dt: 1, strength: 0.35, radius: 128 }); ok(b.x - a.x > 15, 'dos enemigos encimados se separan: ' + (b.x - a.x).toFixed(1) + ' px'); }

ok(puente.includes('if (b.tocados && b.tocados.has(e)) return;') && !/_skullMark/.test(puente), 'cada proyectil golpea una vez a cada enemigo y la calavera salta a otro');

/* 1b · Vida de los enemigos: sube con las hordas en los dos modos y el primer minuto no cansa. Si alguien vuelve a las tablas
   de antes con esta puntería, la Calle en Normal se gana parada (medido con partidas simuladas: CAMBIOS_V116_1_1.txt). */
{ const tabla = (n) => new Function('return [' + puente.match(new RegExp('\nconst ' + n + ' = \\[([\\s\\S]*?)\\n\\];'))[1] + ']')();
  const tipos = new Function('return {' + puente.match(/\nconst ETYPES = \{([\s\S]*?)\n\};/)[1] + '}')();
  const media = (w) => { const t = w.types.filter((k) => k !== 'bruto'); return w.hpx * t.reduce((a, k) => a + tipos[k].hp, 0) / t.length; };
  const entrada = (l) => l.map((w) => media(w) * 60 / w.rate);   // vida que entra por segundo en Normal
  const [calle, asilo, jc, ja] = ['WAVES', 'WAVES_ASH', 'BOSSES', 'BOSSES_ASH'].map(tabla);
  for (const [n, l] of [['Calle', calle], ['Asilo', asilo]]) { const e = entrada(l);
    ok(l.length === 9 && e.every((v, i) => !i || v > e[i - 1]), n + ': cada horda trae más vida por segundo que la anterior · ' + e.map((v) => Math.round(v)).join(', ')); }
  ok(tipos.rata.hp * calle[0].hpx <= 7 && tipos.zombi_cam.hp * asilo[0].hpx <= 14, 'primer minuto: una bala por rata y dos por zombi, con la pistola de nivel 1');
  ok([...jc, ...ja].every((b) => tipos[b.kind].boss && tipos[b.kind].hp === b.hp) && [jc, ja].every((l) => l.every((b, i) => !i || b.hp > l[i - 1].hp)), 'cada jefe tiene la vida de su tabla y más que el anterior'); }

/* 2 · Esquiva y escudo */
ok(/P\.dashT = 10; P\.dashId\+\+;/.test(puente) && puente.includes('e._dashHit === P.dashId') && !puente.includes('e._dashHit === GAME.tick'), 'la esquiva golpea una vez a cada enemigo');
ok((puente.match(/if \(P\.shieldT > 0\) \{ P\.shieldT = 0; P\.iframes = 50;/g) || []).length === 2, 'el escudo detiene golpes y escupitajos');

/* 3 · Dibujos: cuadros cortados fuera, sin rectángulos de luz y sin soldados que hacen de fuego */
const linea = puente.slice(puente.indexOf('const MAN = ') + 12), MAN = JSON.parse(linea.slice(0, linea.indexOf('\n')).trim().replace(/;$/, ''));
const malos = { cjng: ['2,306,82,104', '152,306,86,104', '108,941,104,95', '2,836,104,103'], muni: ['538,412,70,104'], parca: ['431,624,52,104', '744,1039,104,67'] };
ok(Object.entries(malos).every(([g, fs]) => Object.keys(MAN[g].anims).filter((a) => ['walk', 'hurt', 'dead', 'idle'].includes(a))
  .every((a) => MAN[g].anims[a].frames.length && !MAN[g].anims[a].frames.some((f) => fs.includes(f.join(','))))), 'cuadros agrandados o cortados fuera de las animaciones');
ok(!/Atlas\.draw\('powers', 'fire/.test(puente) && /function pgBolaFuego/.test(puente) && /function pgFuegoCharco/.test(puente), 'el fuego se dibuja como fuego');
ok((puente.match(/Atlas\.flash\(/g) || []).length === 2 && !/fillRect\(px - 16, py - 56, 32, 56\)/.test(puente) && !/fillRect\(px - e\.h\*0\.3, py - hh/.test(puente), 'el golpe ilumina la figura, no un rectángulo');

/* 4 · Calidad gráfica */
ok(puente.includes("enabled: PG_OPTS.calidad === 'auto'") && /calidad:\['auto','alta','rendimiento'\]/.test(bridge) && /uhdFactory \? 'auto' : 'alta'/.test(main), 'Puente Grande sigue la opción «Calidad gráfica»');
ok(!/image-rendering:pixelated/.test(puente.slice(0, puente.indexOf('const MAN = '))) && puente.includes('* cssW / W)) * ADAPTIVE.quality'), 'Puente Grande se dibuja al tamaño de la pantalla');
ok(/let uhdFactory = opt\.quality === '4k' && store\.get\('camion-opt-quality', null\) === null/.test(main) && /if \(k === 'quality'\) uhdFactory = false;/.test(main), 'el 4K de fábrica puede bajar solo; el elegido no');
{ const i = main.indexOf('adaptQuality(frameElapsed, now);   // V116.1.1: antes de dibujar'), j = main.indexOf('R.draw(', i); ok(i > 0 && j > i, 'la calidad se ajusta antes de dibujar'); }

/* 5 · Actualización: el service worker pregunta al servidor en vez de repetir la copia vieja del navegador */
ok(sw.includes("const fresco = (url) => new Request(url, { cache: 'no-cache' });") && !/cache\.add\(url\)/.test(sw.replace(/\/\*[\s\S]*?\*\//g, '')), 'la versión nueva no se queda con dibujos viejos');

/* 6 · Regla de Viridiana (V105/V107) y textos con acentos */
ok(!/fugitivo vivio|area que arde|vida maxima|Craneo que|MUNICION/.test(puente), 'textos de Puente Grande con acentos');

console.log(`v116_1_1_puente_y_calidad: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
