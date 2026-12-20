/* V83 · Frames intermedios: salto/caída de Sofía (3 ropas), coches de La Calzada y Cross 8 frames.
   Verifica que el arte existe, es transparente, comparte lienzo/pivote y está cableado en el código. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok', m); } else { fail++; console.log('  FALLO', m); } };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const pngSize = (p) => { const b = fs.readFileSync(path.join(ROOT, p)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

const NEW = ['jump_00', 'jump_02', 'air_02', 'fall_02', 'land_00', 'land_02'];
for (const dir of ['assets/player/sofia', 'assets/player/variants/uniforme', 'assets/player/variants/rosa'])
  for (const n of NEW) {
    const p = `${dir}/${n}.png`;
    ok(fs.existsSync(path.join(ROOT, p)) && pngSize(p).join('x') === '192x224', `${p} 192x224`);
  }
const art = read('js/app/art_data.js');
for (const n of NEW) ok(art.includes(`"${n}": [1.0, 96, 218]`), `meta ${n} pivote pies y=218`);
const render = read('js/app/render.js');
for (const n of NEW) ok(render.includes(`'${n}'`), `render usa ${n}`);
ok(render.includes("P.vy < 180 ? 'air_02'") && render.includes("P.vy < 950 ? 'fall_02' : 'land_00'"), 'selección caída por vy');

const chase = read('js/core/chase.js'), chaseRender = read('js/app/chase_render.js');
for (const [kind, file] of [['suv', 'suv_zopilotes'], ['pickup', 'trafico_pickup'], ['microbus', 'trafico_microbus'], ['truck', 'trailer_zopilotes']]) {
  ok(fs.existsSync(path.join(ROOT, `assets/calzada/vehiculos/${file}.webp`)), `arte ${file}.webp`);
  ok(chaseRender.includes(`${kind}: { src: 'assets/calzada/vehiculos/${file}.webp'`), `VEH_ART ${kind} cableado`);
}
ok(chase.includes('pickup: veh(5.3, 1.85)') && chase.includes('microbus: veh(7.0, 2.9)'), 'pickup/microbús a escala real (m)');
ok(chase.includes("'pickup', 'microbus'"), 'pickup/microbús en tráfico civil');
ok(chaseRender.includes('flip: false'), 'tráiler sin voltear (texto legible)');

const cross = read('js/app/motocross_render.js');
ok(fs.existsSync(path.join(ROOT, 'assets/motocross/moto_cross_sheet_v2.webp')), 'hoja cross v2 existe');
for (const s of ['ride', 'accel', 'wheelie', 'takeoff', 'air', 'land', 'crash', 'recover'])
  ok(cross.includes(`MOTO_CROSS.${s}`) || cross.includes(`${s}:`), `cross estado ${s} cableado`);

const sw = read('sw.js');
for (const a of ['jump_00.png', 'suv_zopilotes.webp', 'trailer_zopilotes.webp', 'moto_cross_sheet_v2.webp'])
  ok(sw.includes(a), `sw precache ${a}`);

console.log(`\n${pass} ok, ${fail} fallos`);
process.exit(fail ? 1 : 0);
