/* La versión nueva instalada encima de la anterior: lo que la app tenía guardado se queda, y la partida debe verse igual.
   Uso: node android/herramientas/encima.cjs <carpeta de la versión anterior> <carpeta de la nueva> */
'use strict';
const { abrirApp, chromium } = require('./app.cjs'), path = require('path');
/* Una partida con todos los campos llenos. */
const llenar = () => {
  const s = CAMION_QA.G.save, U = CAMION.Upgrades, P = CAMION.Progress, T = CAMION.Motocross.TRACKS;
  s.unlocked = 14; s.bestTime = 512.5; s.bestScore = 48210; s.bestDepth = 930; s.wins = 4; s.epilogue = 1; s.bank = 1234;
  s.missions = { escuela: 3, guadalajara: 14, calzada: 5, submarino: 3, espacial: 1, parafalls: 3, motocross: 3, puente_grande: 1, huentitan: 1, metro_l3: 1 };
  U.level(s, U.CATALOG[0].id); s.upgrades = {}; U.CATALOG.forEach((u, i) => { s.upgrades[u.id] = i % 2 ? 1 : u.cost.length; });
  s.ranks = { escuela: 'S', guadalajara: 'A', calzada: 'B', submarino: 'A', espacial: 'B', parafalls: 'S', motocross: 'A', huentitan: 'B', metro_l3: 'C' };
  CAMION.STORY.ITEMS.forEach((i) => { s.items[i.id] = true; }); s.secrets = { aula_escolar: true, santuario: true, estacion: true };
  P.ensure(s); Object.assign(s.stats, { time: 7200, kills: 480, bosses: 21, deaths: 33, gems: 2600, cats: 12, takedowns: 40 });
  s.cleared = { escuela: 5, guadalajara: 3, calzada: 2, submarino: 2, espacial: 2, parafalls: 1, motocross: 3, puente_grande: 1, huentitan: 1, metro_l3: 1 };
  s.feats = { intacta: 1, dificil: 1 }; s.beaten = { pulpo_abismo: 1, marciano: 1 };
  s.contracts = { esc_1: { main: true, bonus: true }, gdl_3: { main: true, bonus: false } };
  s.chase = { wins: 2, bestScore: 9100, bestTakedowns: 17, bestTime: 301, lastRank: 'A' };
  s.motocross = { wins: 3, bestScore: 15200, bestCombo: 8, bestTricks: 22, trackScores: {}, trackRanks: {}, missionsDone: {}, lastRank: 'A' };
  T.forEach((t, i) => { s.motocross.trackScores[t.id] = 1000 * (i + 1); s.motocross.trackRanks[t.id] = 'B'; });
  s.escuelaPosada = { bestPct: 80, bestRank: 'A', bestPinatas: 3, bestLockers: 5, bestBells: 2, bestGoals: 1, bestStreak: 6 };
  s.guadalajaraTapatio = { bestPct: 70, bestRank: 'B', bestStalls: 9, bestMariachis: 4, bestStops: 3, bestCrates: 6, bestStreak: 5 };
  s.submarinoAbisal = { bestPct: 60, bestRank: 'B', bestPearls: 7, bestRings: 4, bestChests: 2, bestConches: 3, bestStreak: 4 };
  s.espacialOrbital = { bestPct: 90, bestRank: 'S', bestCells: 8, bestRings: 6, bestSats: 3, bestMeteors: 9, bestStreak: 7 };
  s.parafallsObby = { bestPct: 55, bestRank: 'C', bestBeacons: 4, bestRings: 5, bestDrops: 2, bestStreak: 3 };
  P.check(s);
  localStorage.setItem('camion-v36-save', JSON.stringify(s));
  localStorage.setItem('pg_sobrevive_best', '6'); localStorage.setItem('pg_sobrevive_time', '412'); localStorage.setItem('pg_sobrevive_difficulty', 'normal');
};
const lista = (p) => p.waitForFunction(() => window.CAMION_QA && CAMION_QA.G && document.getElementById('start') && !document.getElementById('start').disabled, null, { timeout: 40000 });
const todo = () => Object.fromEntries(Object.entries(localStorage).filter(([k]) => !/perf|quality-auto|camion-nivel/.test(k)).sort());
const leer = async (p) => ({ version: await p.evaluate(() => CAMION.CONFIG.version), claves: await p.evaluate(todo), partida: await p.evaluate(() => JSON.parse(JSON.stringify(CAMION_QA.G.save))) });
const dif = (x, y, r = '') => (x && y && typeof x === 'object' && typeof y === 'object') ? [...new Set([...Object.keys(x), ...Object.keys(y)])].flatMap((k) => dif(x[k], y[k], r + '/' + k)) : JSON.stringify(x) === JSON.stringify(y) ? [] : [r + ': ' + JSON.stringify(x) + ' → ' + JSON.stringify(y)];
(async () => {
  const b = await chromium.launch(), [antes, ahora] = process.argv.slice(2).map((d) => path.resolve(d));
  const v = await abrirApp(b, antes, { query: '?qa=1' }); await lista(v); await v.evaluate(llenar); await v.evaluate(() => localStorage.setItem('pg_sobrevive_meta', '{"monedas":320}'));
  await v.reload(); await lista(v); const A = await leer(v), estado = await v.context().storageState(); await v.context().close();
  const n = await abrirApp(b, ahora, { query: '?qa=1', estado }); await lista(n); const N = await leer(n);
  const perdidas = Object.keys(A.claves).filter((k) => !(k in N.claves)), cambian = Object.keys(A.claves).filter((k) => k !== 'camion-v36-save' && A.claves[k] !== N.claves[k]), D = dif(A.partida, N.partida);
  const mal = perdidas.length + cambian.length + D.length + n.errores.length; await b.close();
  console.log(A.version + ' → ' + N.version + ' · ' + Object.keys(A.claves).length + ' claves guardadas'); console.log((mal ? '✗ ' : '✓ ') + 'la partida se conserva' + (mal ? ': ' + JSON.stringify({ perdidas, cambian, partida: D.slice(0, 10), errores: n.errores.slice(0, 3) }) : '')); process.exit(mal ? 1 : 0);
})().catch((x) => { console.error(x); process.exit(2); });
