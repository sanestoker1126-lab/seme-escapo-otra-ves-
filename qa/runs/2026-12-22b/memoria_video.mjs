// Megapíxeles por luchador y nivel de urgencia según PGLoader.matchSources (sin navegador: texturas de mentira con su hoja).
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const root = path.resolve(process.argv[2]) + '/', J = (p) => JSON.parse(fs.readFileSync(root + p, 'utf8'));
const w = { PIXI: {}, console }; w.window = w; vm.createContext(w); vm.runInContext(fs.readFileSync(root + 'engine/pg_loader.js', 'utf8'), w);
function size(f){ const b = fs.readFileSync(f); if (b.toString('latin1', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  const t = b.toString('latin1', 12, 16); if (t === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]; if (t === 'VP8L'){ const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; } return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; }
const lib = J('data/fx_library.json'), out = [], src = {}; const S = (f) => src[f] || (src[f] = (([a, b]) => ({ f, pixelWidth: a, pixelHeight: b }))(size(f)));
const chars = [];
for (const c of J('data/roster.json').characters){ if (!c.char || c.status !== 'playable') continue; const def = J(c.dir + c.char), clips = {};
  for (const [n, cl] of Object.entries(def.clips)) clips[n] = [{ source: S(root + c.dir + def.atlases[cl.atlas].file) }]; chars.push({ id: c.id, def, clips }); }
function fxOf(list){ const want = new Set(); for (const c of list) for (const id of w.PGLoader.fxRefsOf(c.def)) want.add(id); for (const h of Object.values(lib.hitsparks)) if (h && h.anim) want.add(h.anim);
  const anims = {}; for (const id of want){ const A = lib.anims[id]; if (!A) continue; const L = lib.libs[A.lib]; if (!L || L.runtime === false) continue; anims[id] = { tex: [{ source: S(root + L.image) }] }; } return { anims, hitsparks: lib.hitsparks }; }
// texturas de partículas (engine/pg_fx.js textures()): fijas, las mismas en toda pelea
const fxSrc = fs.readFileSync(root + 'engine/pg_fx.js', 'utf8'), fi = fxSrc.indexOf('function textures(){'), PART = [...fxSrc.slice(fi, fxSrc.indexOf('return TEX;\n  }', fi)).matchAll(/= cv\((\d+), (\d+)\)/g)].reduce((s, m) => s + m[1] * m[2] / 1e6, 0);
const mp = (l) => l.reduce((s, x) => s + x.pixelWidth * x.pixelHeight / 1e6, 0), q = (a, p) => { a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(1); };
const tot = [], fxs = [], none = []; for (let i = 0; i < chars.length; i++) for (let j = i; j < chars.length; j++){ const l = w.PGLoader.matchSources([chars[i], chars[j]], fxOf([chars[i], chars[j]])); tot.push(mp(l) + PART); none.push(mp(w.PGLoader.matchSources([chars[i], chars[j]], null))); }
console.log('parejas', tot.length, 'total Mpx por combate: mediana', q(tot, .5), 'p75', q(tot, .75), 'p90', q(tot, .9), 'max', q(tot, 1), '| sin FX: mediana', q(none, .5), 'max', q(none, 1));
for (const lim of [8, 12, 16, 20, 24, 32]) console.log('límite', lim, 'Mpx (', lim * 4, 'MB ): parejas completas', (100 * tot.filter((x) => x <= lim).length / tot.length).toFixed(0) + ' %');
for (const id of ['tobi', 'calavera', 'sofi', 'wasirris', 'valentina_niebla']){ const c = chars.find((x) => x.id === id); console.log(id, w.PGLoader.matchSources([c], null).map((s) => path.basename(s.f) + ' ' + (s.pixelWidth * s.pixelHeight / 1e6).toFixed(2)).join(' > ')); }
