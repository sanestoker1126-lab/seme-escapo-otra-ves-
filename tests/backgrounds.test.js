/* V71 · Cobertura total de backgrounds: enumera TODO (24 tramos, especiales, Calzada 5, Cross 3,
   Puente, menú 10, cuartos y sets de cinemáticas + jefes) y falla si algo queda sin fondo o con
   placeholder, si un src no existe en disco, si un tramo de Guadalajara no declara zona/hito, si
   un arte pintado no declara panel+arena o si un respaldo caería a color plano silencioso.
   Uso: node tests/backgrounds.test.js */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'Se_Me_Fue_El_Camion.html'), 'utf8');
const files = [...html.matchAll(/<script src="(js\/core\/[^"?]+)/g)].map(m => m[1]);
const ctx = { console, Math, Date, JSON, performance: { now: () => Date.now() } };
ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
const NS = ctx.CAMION;
const tests = []; const test = (n, fn) => tests.push({ n, fn });
function assert(c, m) { if (!c) throw new Error(m); }
const exists = (p) => typeof p === 'string' && fs.existsSync(path.join(ROOT, p));
const PLACEHOLDER = /placeholder|todo|pendiente|sin-fondo|none|null/i;

function checkBg(bg, where) {
  assert(bg && typeof bg === 'object', where + ': sin declaración de background');
  assert(bg.kind && !PLACEHOLDER.test(bg.kind), where + ': kind inválido ' + bg.kind);
  assert(Array.isArray(bg.layers) && bg.layers.length >= 2, where + ': capas insuficientes');
  for (const l of bg.layers) assert(l && !PLACEHOLDER.test(l), where + ': capa placeholder ' + l);
  assert(bg.coverage === 'full', where + ': cobertura no completa (' + bg.coverage + ')');
  assert(bg.fallback === 'procedural-cache', where + ': respaldo caería a plano (' + bg.fallback + ')');
  assert(typeof bg.parallax === 'number' && bg.parallax > 0 && bg.parallax < 1, where + ': parallax inválido');
  if (bg.src) assert(exists(bg.src), where + ': src no existe en disco: ' + bg.src);
  if (bg.kind === 'painted-sheet' || bg.panel) {
    assert(bg.panel && bg.arena, where + ': arte pintado sin panel+arena');
  }
  if (bg.kind === 'gdl-image') {
    assert(bg.zone && bg.landmark, where + ': tramo GDL sin zona/hito');
    assert(bg.src && exists(bg.src), where + ': imagen propia GDL ausente');
  }
}

test('24 tramos principales con background completo declarado', () => {
  const defs = [];
  for (const m of NS.LEVELS.MISSIONS) for (const d of m.levels) defs.push(d);
  assert(defs.length === 24, '24 tramos, hay ' + defs.length);
  const ids = new Set();
  for (const d of defs) { assert(!ids.has(d.id), 'duplicado ' + d.id); ids.add(d.id); checkBg(d.background, 'tramo ' + d.id); }
  // Guadalajara: 14 tramos, cada uno con zona e hito propios y noche real donde toca.
  const gdl = defs.filter(d => d.background && d.background.kind === 'gdl-image');
  assert(gdl.length === 14, '14 tramos GDL, hay ' + gdl.length);
  assert(new Set(gdl.map(d => d.background.zone)).size === 14, 'zonas GDL únicas');
  assert(new Set(gdl.map(d => d.background.src)).size === 14, 'imagen propia única por tramo GDL');
  for (const id of ['gdl_noche', 'zapopan', 'plaza_jacarandas', 'metro']) {
    const d = defs.find(x => x.id === id);
    assert(d.background.night === true, id + ' debe declarar noche real');
  }
});

test('especiales Huentitán, Metro L3 y Puente Grande con fondo propio', () => {
  for (const [id, m] of Object.entries(NS.LEVELS.SPECIAL_MISSIONS)) {
    assert(m.levels.length >= 1, id + ' sin niveles');
    for (const d of m.levels) checkBg(d.background, 'especial ' + id + '/' + d.id);
  }
  const puente = NS.LEVELS.SPECIAL_MISSIONS.puente_grande.levels[0].background;
  assert(puente.layers.includes('muro-puerta'), 'Puente declara el muro y la puerta (V75)');
  assert(puente.layers.includes('skyline-far') && puente.layers.includes('asfalto'), 'Puente skyline+asfalto');
});

test('Calzada: 5 tramos alineados, 5º procedural, tarjetas declaradas', () => {
  const secs = NS.Chase.SECTIONS;
  assert(secs.length === 5, '5 tramos Calzada');
  const panos = new Set();
  for (const s of secs) {
    checkBg(s.background, 'calzada ' + s.id);
    assert(s.background.card, 'calzada ' + s.id + ' sin tarjeta');
    if (s.background.card.startsWith('procedural:')) {
      assert(['patrullas', 'zopilotes'].includes(s.background.card.slice(11)), 'tarjeta procedural conocida: ' + s.background.card);
    } else assert(exists(s.background.card), 'tarjeta no existe: ' + s.background.card);
    const key = s.background.src || s.background.motif;
    assert(!panos.has(key), 'panorama repetido entre tramos: ' + key); panos.add(key);
  }
  const trailer = secs[4].background;
  assert(trailer.kind === 'panorama-procedural' && trailer.motif === 'barranca-puente', '5º fondo procedural de barranca');
});

test('Cross: 3 pistas con motivo propio y respaldo completo', () => {
  const tracks = NS.Motocross.TRACKS;
  assert(tracks.length === 3, '3 pistas');
  const motifs = new Set();
  for (const t of tracks) {
    checkBg(t.background, 'cross ' + t.id);
    assert(t.background.motif, 'cross ' + t.id + ' sin motivo');
    assert(!motifs.has(t.background.motif), 'motivo repetido ' + t.background.motif);
    motifs.add(t.background.motif);
    assert(exists(t.background.src), 'panorama cross existe');
  }
});

test('cuartos y secretos con fondo declarado y variantes', () => {
  const rooms = NS.LEVELS.ROOM_BACKGROUNDS;
  for (const id of ['sotano', 'alcantarilla', 'gruta']) checkBg(rooms[id], 'cuarto ' + id);
  assert(rooms.alcantarilla.variants === 'por-tramo', 'alcantarilla varía por tramo');
  assert(rooms.gruta.variants === 'por-tramo', 'gruta varía por tramo');
});

test('menú: las 10 selecciones tienen arte hero y tarjeta en CSS', () => {
  const css = ['css/v65_premium.css', 'Se_Me_Fue_El_Camion.html']
    .map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const menuCss = fs.readdirSync(path.join(ROOT, 'css')).filter(f => f.endsWith('.css'))
    .map(f => fs.readFileSync(path.join(ROOT, 'css', f), 'utf8')).join('\n') + css;
  const ids = ['escuela', 'guadalajara', 'submarino', 'espacial', 'parafalls', 'calzada', 'motocross', 'huentitan', 'metro_l3', 'puente_grande'];
  for (const id of ids) {
    const hero = id === 'escuela' ? /#menu\{[^}]*--worldArt\s*:\s*url\(\s*['"]?([^'")]+)/
      : new RegExp('#menu\\[data-selection=' + id + '\\][^{]*\\{[^}]*--worldArt\\s*:\\s*url\\(\\s*[\'"]?([^\'")]+)');
    const card = new RegExp('#menu #missions \\.mission\\[data-m=' + id + '\\][^{]*\\{[^}]*(--cardArt|--art|--mission-art)\\s*:\\s*url\\(\\s*[\'"]?([^\'")]+)');
    const hm = menuCss.match(hero), cm = menuCss.match(card);
    assert(hm, 'menú ' + id + ' sin --worldArt (hero caería a otro arte)');
    assert(cm, 'menú ' + id + ' sin arte de tarjeta');
    for (const url of [hm[1], cm[2]]) {
      const rel = url.replace(/^\.\.\//, '').replace(/^\.\//, '');
      assert(exists(rel), 'menú ' + id + ' url no existe: ' + url);
    }
  }
});

test('cinemáticas: cada escena con fondo existente (salvo negro intencional) y sin repetición entre sets', () => {
  const T = NS.TOXIFAMILIA;
  const sets = { SCENES: T.SCENES, EPILOGUE: T.EPILOGUE, MARINO: T.MARINO, GDL_TRANSITION: T.GDL_TRANSITION,
    CALZADA: T.CALZADA, CALZADA_FIN: T.CALZADA_FIN, PUENTE_GRANDE: T.PUENTE_GRANDE, ESPACIO: T.ESPACIO, PARAFALLS: T.PARAFALLS };
  let total = 0;
  for (const [name, scenes] of Object.entries(sets)) {
    assert(Array.isArray(scenes) && scenes.length > 0, 'set ' + name + ' vacío');
    const seen = new Map();
    for (const s of scenes) {
      total++;
      if (s.background == null) {
        assert(s.id === 'pc_legend' || (Number.isInteger(s.arrival) && s.arrival >= 0 && s.arrival <= 4), name + '/' + s.id + ' sin fondo (solo pc_legend negro intencional o llegada sobre el primer tramo jugable)');
        continue;
      }
      const bgs = Array.isArray(s.background) ? s.background : [s.background];
      assert(bgs.length >= 1, name + '/' + s.id + ' fondo vacío');
      for (const b of bgs) assert(exists(b), name + '/' + s.id + ' fondo no existe: ' + b);
      const key = bgs.join('|');
      assert(!seen.has(key), name + ': fondo repetido entre ' + seen.get(key) + ' y ' + s.id);
      seen.set(key, s.id);
    }
  }
  assert(total >= 40, 'escenas de cine enumeradas: ' + total);
  // Puente y calzada_fin ya no usan arte marino ni de mercado.
  for (const s of [...T.PUENTE_GRANDE, ...T.CALZADA_FIN]) {
    const bgs = Array.isArray(s.background) ? s.background : [s.background];
    for (const b of bgs) assert(!/marino|architecture_mercado/.test(b), s.id + ' sigue con arte prestado: ' + b);
  }
});

test('jefes: 3 fondos distintos por jefe, uno por escena, existentes', () => {
  const ui = fs.readFileSync(path.join(ROOT, 'js/app/ui.js'), 'utf8');
  const block = ui.match(/const BOSS_BGS = \{([\s\S]*?)\n      \};/);
  assert(block, 'BOSS_BGS declarado en ui.js');
  for (const kind of ['dog', 'kid', 'poseidon', 'drone', 'guardian_rey']) {
    const m = block[1].match(new RegExp(kind + ": \\[([^\\]]+)\\]"));
    assert(m, 'jefe ' + kind + ' sin fondos');
    const srcs = [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]);
    assert(srcs.length === 3, kind + ': 3 fondos, hay ' + srcs.length);
    assert(new Set(srcs).size === 3, kind + ': fondos repetidos');
    for (const src of srcs) assert(exists(src), kind + ' fondo no existe: ' + src);
  }
});

test('sin respaldos de color plano silenciosos en el dibujo de fondos', () => {
  const render = fs.readFileSync(path.join(ROOT, 'js/app/render.js'), 'utf8');
  assert(render.includes('drawFallbackBand'), 'render usa respaldo texturizado');
  assert(render.includes('drawDepthGround'), 'suelos texturizados bajo láminas');
  const gdl = fs.readFileSync(path.join(ROOT, 'js/app/guadalajara_scene.js'), 'utf8');
  assert(gdl.includes('processedImage'), 'GDL usa imagen propia procesada como capa principal');
  assert(gdl.includes('sin espejo'), 'GDL declara dibujo sin espejo (texto al derecho)');
  // V116.2: entre tramos de la ciudad hay fundido (antes, un corte recto), pero sin espejo: solo lo usan los que tienen el fondo desenfocado, donde no hay letreros.
  // V116.3: la regla vive en sinEspejo(); los tramos cuya pintura sigue completa hacia abajo (ARENA) tampoco lo llevan.
  assert(render.includes('const sinEspejo = (prev) => !!prev.gdl && (ropt.adornos || !FONDO_CALMO[prev.sc.id] || conArena(prev.sc))')
    && render.includes('recto = sinEspejo(prev)')
    && render.includes('if (!recto) fc.transform(1, 0, 0, -1, 0, 2 * a)'), 'sin fundido espejo entre tramos GDL pintados');
  assert(/const FONDO_CALMO = \{ guadalajara: 1, centro_historico: 1, portales: 1, anden_tren_ligero: 1 \}/.test(render), 'fondo calmado solo en los cuatro tramos con pintura al centro');
  // V116.3: cada pintura que nombra render.js para los costados y los finales existe y va en la descarga sin conexión.
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  for (const f of ['finales/espacial_piso.webp', 'finales/espacial_nave.webp', 'finales/ciudad_calle.webp', 'guadalajara_pro_v2/nubes_guadalajara.webp']) {
    const base = path.basename(f);
    assert(exists('assets/scenes/' + f), 'falta la pintura ' + f);
    assert(render.includes(base), 'render no usa ' + base);
    assert(sw.includes(base), 'sw.js no guarda ' + base);
  }
  for (const m of render.matchAll(/GEN \+ '([\w.]+)'/g)) assert(exists('assets/scenes/generated/' + m[1]), 'falta la pintura ' + m[1]);
  const puente = fs.readFileSync(path.join(ROOT, 'puente_grande_sobrevive.html'), 'utf8');
  assert(puente.includes('pgDrawGate') && puente.includes('pgDrawBackdrop'), 'Puente dibuja muro y puerta (V75)');
});

let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('ok - ' + t.n); }
  catch (e) { fail++; console.log('FALLA - ' + t.n + ': ' + e.message); }
}
console.log('\nbackgrounds: ' + pass + '/' + tests.length);
process.exit(fail ? 1 : 0);
