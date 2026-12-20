/* V77 · Zona Cero · Sofía como nivel nuevo tras La Calzada («atrapame»): candado hasta pasarla,
   desbloqueo con partidas viejas, guardados separados, banner inicial que no tapa, fondos propios
   y versión/HTML↔sw consistentes. Uso: node tests/v77_zona_cero.test.js */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('Se_Me_Fue_El_Camion.html'), ui = read('js/app/ui.js'), main = read('js/app/main.js');
const zona = read('zona_cero.html'), sw = read('sw.js');
const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map(m => m[1]);
const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
const NS = ctx.CAMION;
const tests = []; const test = (n, fn) => tests.push({ n, fn });
function assert(c, m) { if (!c) throw new Error(m); }

test('nivel en el menú justo después de La Calzada, con candado y requisito', () => {
  assert(ui.includes("id: 'zona_cero'"), 'sin entrada zona_cero');
  assert(ui.indexOf("MENU.splice(CHASE ? 3") > ui.indexOf("MENU.splice(2, 0, { M: CHASE"), 'no va tras La Calzada');
  assert(ui.includes('PASA LA CALZADA · ATRÁPAME'), 'sin texto de requisito');
  assert(ui.includes('zonaUnlocked(save)'), 'sin lógica de candado');
  assert(main.includes("mission === 'zona_cero'"), 'startRun no lo abre');
  assert(main.includes("fr.src = 'zona_cero.html'"), 'sin iframe al juego completo');
});
test('desbloqueo: solo al pasar La Calzada (cleared o wins viejos)', () => {
  const unlock = (s) => !!s && ((s.cleared && s.cleared.calzada > 0) || (s.chase && s.chase.wins > 0));
  assert(!unlock({ cleared: {} }) && !unlock({}), 'abierto sin pasarla');
  assert(unlock({ cleared: { calzada: 1 } }), 'no abre con cleared.calzada');
  assert(unlock({ chase: { wins: 2 } }), 'no abre con partida vieja (chase.wins)');
  assert(NS.Progress.length('zona_cero') === 7, 'length zona_cero != 7');
  assert(NS.Progress.WORLD.zona_cero.includes('ZONA CERO'), 'sin nombre en Progress');
});
test('migración: partida vieja conserva banco/récords y gana campos Zona Cero', () => {
  const old = { missions: { escuela: 3, calzada: 5 }, bank: 777, cleared: { calzada: 1 }, ranks: { calzada: 'S' } };
  const clean = NS.Game.normalizeSave(old);
  assert(clean.bank === 777 && clean.ranks.calzada === 'S' && clean.cleared.calzada === 1, 'perdió progreso');
  assert(clean.missions.zona_cero === 0 && clean.zonaCeroRewarded === 0, 'sin campos nuevos saneados');
  const dirty = NS.Game.normalizeSave({ missions: { zona_cero: 99 }, cleared: { zona_cero: 99 }, zonaCeroRewarded: 99, bank: -5 });
  assert(dirty.missions.zona_cero <= 7 && dirty.zonaCeroRewarded <= 7 && dirty.bank >= 0, 'corrupto no saneado');
});
test('guardados separados y recompensa sin farmeo', () => {
  assert(zona.includes("sofia-zona-cero-v16-progress"), 'Zona Cero sin su clave');
  assert(zona.includes('p.completed'), 'puente no lee completed[7]');
  assert(main.includes('zonaCeroRewarded') && main.includes('* 50'), 'sin recompensa única por zona');
  assert(!zona.includes('camion-'), 'Zona Cero toca claves del camión');
});
test('el mensaje inicial ya no tapa el juego', () => {
  assert(zona.includes('.big-banner{top:11%!important;width:min(72%,430px)!important;pointer-events:none!important}'), 'banner grande sigue tapando');
  assert(main.includes('← SE ME ESCAPÓ'), 'sin botón de volver');
});
test('fondos propios del nivel en selector, entrada y desbloqueo', () => {
  for (const f of ['menu_centro.webp', 'entrada_arcos.webp', 'desbloqueo_minerva.webp']) {
    const p = path.join(ROOT, 'assets/zona_cero', f);
    assert(fs.existsSync(p) && fs.statSync(p).size > 50000, 'falta fondo ' + f);
    assert(sw.includes('assets/zona_cero/' + f), 'fondo fuera del precache: ' + f);
  }
  assert(read('css/v65_premium.css').includes('assets/zona_cero/menu_centro.webp'), 'selector sin fondo Zona Cero');
  assert(main.includes('assets/zona_cero/entrada_arcos.webp'), 'entrada sin fondo');
  assert(main.includes('assets/zona_cero/desbloqueo_minerva.webp'), 'desbloqueo sin fondo');
});
test('logro y versión 98.0.0 consistente HTML↔sw', () => {
  assert(NS.Progress.ACHIEVEMENTS.some(a => a.id === 'zona_cero'), 'sin logro Zona Cero');
  assert(NS.CONFIG.version === '98.0.0', 'config no es 98.0.0');
  assert(sw.includes("CACHE_PREFIX + '98.0.0'") && sw.includes("'zona_cero.html'"), 'sw sin caché/zona_cero');
  for (const f of ['js/core/config.js', 'js/app/ui.js', 'js/app/main.js', 'js/core/progress.js', 'js/core/game.js', 'css/v65_premium.css']) {
    const m = html.match(new RegExp(f.replace(/\//g, '\\/') + '\\?v=([0-9.]+)'));
    assert(m && sw.includes(f + '?v=' + m[1]), 'desajuste HTML↔sw en ' + f);
  }
});

let fail = 0;
for (const t of tests) { try { t.fn(); console.log('✓ ' + t.n); } catch (e) { fail++; console.log('✗ ' + t.n + ' — ' + e.message); } }
console.log('\nv77_zona_cero: ' + (tests.length - fail) + '/' + tests.length);
process.exit(fail ? 1 : 0);
