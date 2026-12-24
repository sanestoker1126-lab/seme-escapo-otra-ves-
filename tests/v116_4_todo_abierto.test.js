'use strict';
/* V116.4 · Pedido: «Deja desbloqueados los niveles». Un solo interruptor (CONFIG.todoAbierto) abre los once mundos, sus paradas,
   las 7 zonas de Zona Cero y Puente Grande, sin regalar avance, medallas ni logros. Aquí, lo que se puede ver sin navegador; los
   toques de verdad están en tests/navegador_menu.js y tests/navegador_zona_cero.js.
   Uso: node tests/v116_4_todo_abierto.test.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = path.join(__dirname, '..'), read = (f) => fs.readFileSync(path.join(R, f), 'utf8');
let n = 0, fail = 0;
function test(name, fn) { n++; try { fn(); console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ' · ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assert'); }
const html = read('Se_Me_Fue_El_Camion.html'), ui = read('js/app/ui.js'), main = read('js/app/main.js'), zona = read('zona_cero.html');
const nucleo = () => { const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } }; ctx.globalThis = ctx; vm.createContext(ctx);
  for (const m of html.matchAll(/<script src="(js\/core\/[^"?]+)/g)) vm.runInContext(read(m[1]), ctx, { filename: m[1] }); return ctx.CAMION; };

test('el interruptor viene encendido y es uno solo', () => {
  assert(nucleo().CONFIG.todoAbierto === true, 'CONFIG.todoAbierto');
  assert((read('js/core/config.js').match(/todoAbierto\s*:/g) || []).length === 1, 'declarado más de una vez');
});
test('menú: Zona Cero, sus siete zonas y Puente Grande preguntan al interruptor antes que a la partida', () => {
  assert(/const zonaUnlocked = \(save\) => C\.todoAbierto \|\| /.test(ui), 'Zona Cero');
  assert(/const puenteUnlocked = \(save\) => C\.todoAbierto \|\| missionUnlocked\(save, 'puente_grande'\) >= 1/.test(ui), 'Puente Grande');
  assert(/M\.id === 'zona_cero' \? \(C\.todoAbierto \? 7 :/.test(ui), 'las siete zonas');
  assert(!/missionUnlocked\(save, ?M\.id\) ?(>=|<) ?1/.test(ui.replace(/free \|\| missionUnlocked\(save, M\.id\) >= 1/, '')), 'queda un candado suelto');
  assert(/const zonaUnlocked = \(\) => C\.todoAbierto \|\| calzadaGanada\(\)/.test(main), 'main.js');
});
test('los mundos de la historia siguen en juego libre: ninguna parada pide haber llegado antes', () => {
  assert(/free \? M\.levels\.length : missionUnlocked\(save, M\.id\)/.test(ui), 'paradas'); assert(/const save = G\.save, free = true;/.test(ui), 'juego libre');
});
test('abrir no regala nada: una partida nueva sigue en cero, sin logros ni misiones ganadas', () => {
  const C = nucleo(), P = C.Progress, save = C.Game.defaultSave();
  const logros = P.check(save); assert(!logros.length, 'logros de regalo: ' + logros.map((a) => a.id)); assert(P.completion(save).pct === 0, 'avance: ' + P.completion(save).pct);
  assert(!Object.keys(save.cleared).length && save.missions.puente_grande === 0, 'misiones de regalo'); assert(!read('js/core/progress.js').includes('todoAbierto') && !read('js/core/game.js').includes('todoAbierto'), 'la partida no debe mirar el interruptor');
});
test('Zona Cero: abierta en cualquier orden; con ?candados=1 vuelve el orden de la historia y ?zona=N abre en esa', () => {
  const m = zona.match(/const ABIERTO=[^\n]+\nconst abierta=[^\n]+\n(?:\/\/[^\n]*\n)?function siguienteZona\(\)\{[^\n]+\}/); assert(m, 'no encuentro las reglas');
  const con = (search, progress, levelIndex) => { const x = { location: { search }, progress, levelIndex }; vm.createContext(x); vm.runInContext(m[0] + ';this.r={ab:[0,1,2,3,4,5,6].map(i=>abierta(i)),pide:ZONA_PEDIDA,sig:siguienteZona()};', x); return x.r; };
  const de = (l, unlocked = 1) => ({ unlocked, completed: [0, 1, 2, 3, 4, 5, 6].map((i) => l.includes(i)) });
  assert(con('', de([]), 0).ab.every(Boolean), 'abierta'); assert(con('?zona=5', de([]), 0).pide === 4 && con('', de([]), 0).pide === -1 && con('?zona=9', de([]), 0).pide === -1, 'zona pedida');
  assert(con('?candados=1', de([0, 1], 3), 1).ab.filter(Boolean).length === 3, 'con candados');
  assert(con('', de([6]), 6).sig === 0, 'después de la última sigue la primera que falta'); assert(con('', de([0, 1, 2, 4, 5, 6]), 2).sig === 3, 'la única que falta');
  assert(con('', de([0, 1, 2, 3, 4, 5, 6]), 2).sig === 3 && con('', de([0, 1, 2, 3, 4, 5, 6]), 6).sig === -1, 'con todo hecho'); assert(con('?candados=1', de([0], 2), 0).sig === 1, 'historia');
});
test('Zona Cero: el final de la campaña llega al completar las siete, no al ganar la séptima', () => {
  assert(/last=campana&&progress\.completed\.every\(Boolean\)&&\(!yaTodas\|\|levelIndex>=LEVELS\.length-1\)/.test(zona));
});
test('el menú palomea las zonas que de verdad se liberaron y le pasa a Zona Cero la que se tocó', () => {
  const m = ui.match(/function zonasLibres\(save\) \{[\s\S]*?\n    \}/); assert(m, 'zonasLibres');
  const con = (guardado, zona_cero) => { const x = { root: { localStorage: { getItem: () => guardado } }, save: { cleared: { zona_cero } } }; vm.createContext(x); return vm.runInContext('(' + m[0] + ')(save).map(Number).join("")', x); };
  assert(con(JSON.stringify({ completed: [false, false, true, false, true, false, false] }), 2) === '0010100', 'en desorden'); assert(con(null, 3) === '1110000', 'sin el detalle'); assert(con('no es json', 1) === '1000000', 'guardado roto');
  assert(con(JSON.stringify({ completed: [true, false, false, false, false, false, false] }), 4) === '1111000', 'el detalle trae menos que la partida'); assert(/openZonaCero\(tramo\)/.test(main) && /'zona=' \+ \(\(zona \| 0\) \+ 1\)/.test(main), 'zona tocada');
});
test('sin el interruptor siguen los letreros de cómo se abre cada cosa', () => {
  assert(ui.includes('PASA LA CALZADA · ATRÁPAME') && ui.includes('GANA LA PISTA 3<i> DE CROSS</i>') && ui.includes("'Bloqueada: '")); assert(/C\.todoAbierto \? '' : 'candados=1'/.test(main), 'la página se entera');
});

console.log('\nv116_4_todo_abierto: ' + (n - fail) + '/' + n);
process.exit(fail ? 1 : 0);
