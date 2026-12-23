'use strict';
/* V116.3 · Menú principal: cada mundo enseña su pintura y todo cabe en una pantalla. Aquí, lo que se puede ver sin navegador; el
   acomodo, las flechas, los toques y las pinturas medidas en la imagen están en tests/navegador_menu.js.
   Uso: node tests/v116_3_menu.test.js */
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(R, f), 'utf8');
let n = 0, fail = 0;
function test(name, fn) { n++; try { fn(); console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ' · ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assert'); }
const html = read('Se_Me_Fue_El_Camion.html'), ui = read('js/app/ui.js'), sw = read('sw.js'), menu = read('css/v116_menu.css');
const hojas = [...html.matchAll(/<link rel="stylesheet" href="(css\/[^"?]+)\?v=([\d.]+)"/g)].map((m) => m[1]);
const css = hojas.map((f) => [f, read(f)]);
const MUNDOS = ['escuela', 'guadalajara', 'calzada', 'zona_cero', 'submarino', 'espacial', 'parafalls', 'motocross', 'puente_grande', 'huentitan', 'metro_l3'];
/** La última pintura que declara el CSS para un mundo: es la que se ve. */
const pintura = (id, que) => { let u = ''; for (const [f, s] of css) for (const m of s.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const sel = m[1], toca = que === '--worldArt' ? (id === 'escuela' ? /(^|,)\s*#menu\s*$/.test(sel.replace(/\/\*[\s\S]*?\*\//g, '').trim()) : sel.includes('#menu[data-selection=' + id + ']')) : sel.includes('.mission[data-m=' + id + ']');
  const v = toca && m[2].match(new RegExp(que + "\\s*:\\s*url\\(['\"]?([^'\")]+)")); if (v) u = path.posix.join(path.posix.dirname(f), v[1]); } return u; };
/** Tamaño de un WebP sin abrir la imagen. */
const mide = (f) => { const b = fs.readFileSync(path.join(R, f)), t = b.toString('latin1', 12, 16); return t === 'VP8X' ? [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] : t === 'VP8L' ? [1 + ((b[22] << 8 | b[21]) & 0x3fff), 1 + ((b[24] << 16 | b[23] << 8 | b[22]) >> 6 & 0x3fff)] : [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; };

test('la hoja del menú va al final: manda sobre las anteriores', () => { assert(hojas[hojas.length - 1] === 'css/v116_menu.css', hojas.join(' ')); });
test('las 11 tarjetas y las 11 pinturas grandes existen, y ninguna sale borrosa', () => {
  for (const id of MUNDOS) {
    const c = pintura(id, '--cardArt'), g = pintura(id, '--worldArt'); assert(c && fs.existsSync(path.join(R, c)), id + ' sin tarjeta: ' + c); assert(g && fs.existsSync(path.join(R, g)), id + ' sin pintura: ' + g);
    const [w] = mide(c), [W, H] = mide(g); assert(w >= 720, id + ': tarjeta de ' + w + ' px'); assert(W >= 940 && H >= 500, id + ': pintura de ' + W + '×' + H);
  }
  assert(new Set(MUNDOS.map((id) => pintura(id, '--worldArt'))).size === 11, 'dos mundos con la misma pintura');
});
test('nada vuelve a taparlas: solo la hoja del menú pinta el fondo de las tarjetas', () => {
  for (const [f, s] of css.slice(css.findIndex((x) => x[0].includes('v60_pro')) + 1)) if (!f.includes('v116_menu')) for (const m of s.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g))
    if (/\.mission(?![\w-])[^ >]*\s*(,|$)/.test(m[1].trim()) && /(^|;)\s*background(-image)?\s*:/.test(m[2])) assert(false, f + ' pinta ' + m[1].trim().slice(0, 60));
  assert(/background:var\(--velo\),var\(--cardArt\) var\(--foco,50% 50%\)\/cover no-repeat/.test(menu), 'la tarjeta no usa su pintura');
});
test('JUGAR vive en su lugar: ya no es una barra fija que tapa tarjetas', () => {
  for (const [f, s] of css) for (const m of s.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/#start\s*(,|$)/.test(m[1].trim()) && /position\s*:\s*fixed/.test(m[2])) assert(false, f);
});
test('las cinco opciones llevan un dibujo propio y su nombre, sin emojis', () => {
  for (const [id, t] of [['btnStory', 'PELÍCULA'], ['btnHowto', 'CÓMO JUGAR'], ['btnOptions', 'OPCIONES'], ['btnProgress', 'LOGROS'], ['btnShop', 'MEJORAS']]) {
    const m = html.match(new RegExp('<button[^>]*id="' + id + '"[^>]*>([\\s\\S]*?)</button>')); assert(m, id + ' falta');
    assert(/<svg viewBox="0 0 24 24" aria-hidden="true"><path d="[^"]+"\/><\/svg>/.test(m[1]) && m[1].includes('<span>' + t + '</span>'), id); assert(!/\p{Extended_Pictographic}/u.test(m[1]), id + ' con emoji');
  }
});
test('tarjetas: nombre corto a la vista y completo para el lector de pantalla; la cerrada dice cómo se abre', () => {
  assert(ui.includes("missionName(M).replace(/( ·|:) .*$/, '')"), 'nombre corto'); assert(ui.includes("'Bloqueada: ' + missionName(M)"), 'lector de pantalla');
  assert(ui.includes('PASA LA CALZADA · ATRÁPAME') && ui.includes('GANA LA PISTA 3<i> DE CROSS</i>'), 'cómo se abre');
  const vm = require('vm'), ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } }; ctx.globalThis = ctx; vm.createContext(ctx);
  for (const m of html.matchAll(/<script src="(js\/core\/[^"?]+)/g)) vm.runInContext(read(m[1]), ctx, { filename: m[1] });
  assert(ctx.CAMION.Motocross.TRACKS.length === 3, 'la última pista de Cross ya no es la 3: corregir el letrero de Puente Grande');
});
test('Zona Cero: descripción corta en el menú y la completa guardada como detalle', () => {
  const d = ui.match(/const worldDescriptions = \{zona_cero:'([^']*)'/), l = ui.match(/const worldDetails = \{zona_cero:'([^']*)'/);
  assert(d && d[1].length < 170, 'corta: ' + (d && d[1].length)); assert(l && l[1].length > 700 && ui.includes("$('worldDesc').title = worldDetails[M.id] || ''"), 'completa');
});
test('sin internet: la hoja y todas las pinturas del menú están en la lista', () => {
  const lista = vmLista(); assert(sw.includes('"css/v116_menu.css?v='), 'hoja');
  for (const id of MUNDOS) for (const q of ['--cardArt', '--worldArt']) { const f = pintura(id, q); assert(lista.has(f), id + ' ' + f); }
});
function vmLista() {   // la lista que arma de verdad el service worker, no lo que parece por el texto
  const vm = require('vm'), out = new Set(), self = { registration: { scope: 'https://x/' }, addEventListener() {}, location: { origin: 'https://x' } };
  const src = sw.slice(0, sw.search(/self\.addEventListener\(/)); const names = [...src.matchAll(/^(?:const|let)\s+([A-Z][A-Z0-9_]*)\s*=/gm)].map((m) => m[1]);
  const v = vm.runInContext(src + '\n;[' + names.join(',') + ']', vm.createContext({ self, URL, console }));
  for (const a of v) if (a && typeof a !== 'string' && a.length) for (const x of a) if (typeof x === 'string') out.add(x.split('?')[0].replace(/^\.\//, ''));
  return out;
}
console.log(`\n${n - fail}/${n}`); process.exit(fail ? 1 : 0);
