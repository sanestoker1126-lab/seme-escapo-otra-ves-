/* Zona Cero integrada (V116.1). La unión toma la Zona Cero de la línea V65–V116: la página autónoma V52
   (zona_cero.html) en un iframe que main.js abre a pantalla completa tras pasar La Calzada (V77), con su puente
   de mensajes validado (V78) y +50 ◆ por zona nueva. Sustituye a la integración de la V64.5 (js/app/zona_cero_bridge.js,
   #zonaCeroPanel), que ya no existe. Uso: node --test tests/zona_cero_integration.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const game = read('zona_cero.html');
const appHtml = read('Se_Me_Fue_El_Camion.html');
const ui = read('js/app/ui.js');
const main = read('js/app/main.js');
const sw = read('sw.js');

test('Zona Cero conserva sus siete zonas de Guadalajara, Tlaquepaque y Tonalá y el modo libre', () => {
  for (const id of ['centro', 'mercado', 'calzada', 'juarez', 'minerva', 'tlaquepaque', 'tonala', 'libre'])
    assert.match(game, new RegExp("id:'" + id + "'"), 'zona ' + id);
  // La página avisa al juego cuántas zonas lleva (0–7), sin pasarse de 7.
  assert.match(game, /parent\.postMessage\(\{type:'zona-cero:progress',cleared:n\},'\*'\)/);
  assert.match(game, /Math\.max\(0,Math\.min\(7,n\|0\)\)/);
});

test('se abre como misión especial tras La Calzada y paga +50 ◆ por zona nueva una sola vez', () => {
  assert.match(ui, /const ZONA_CERO = \{ id: 'zona_cero'/);
  assert.match(ui, /start: 'zona_cero'/);
  assert.match(ui, /M\.id === 'zona_cero' \? zonaUnlocked\(save\)/);
  // V116.4: el menú le pasa la zona tocada, y todo está abierto desde el inicio; sin CONFIG.todoAbierto vuelve la condición de la historia.
  assert.match(main, /if \(mission === 'zona_cero'\) \{ openZonaCero\(tramo\); return; \}/);
  assert.match(main, /const calzadaGanada = \(\) => !!G\.save && \(\(G\.save\.cleared && G\.save\.cleared\.calzada > 0\)/);
  assert.match(main, /const zonaUnlocked = \(\) => C\.todoAbierto \|\| calzadaGanada\(\);/);
  assert.match(main, /fr\.src = 'zona_cero\.html'/);
  assert.match(main, /back\.onclick = closeZonaCero/);
  // V78: solo el iframe de Zona Cero puede cerrar el nivel o pagar cristales.
  assert.match(main, /\(d\.type === 'zona-cero:close' \|\| d\.type === 'zona-cero:progress'\) && \(!zonaFrame \|\| e\.source !== zonaFrame\.contentWindow\)\) return;/);
  assert.match(main, /const zones = Math\.max\(0, Math\.min\(7, d\.cleared \| 0\)\);/);
  assert.match(main, /const gain = \(zones - rewarded\) \* 50;/);
  assert.match(main, /G\.save\.zonaCeroRewarded = zones;/);
});

test('la integración vieja (V64.5) ya no queda referida', () => {
  assert.ok(!existsSync(resolve(root, 'js/app/zona_cero_bridge.js')), 'zona_cero_bridge.js retirado');
  for (const [nombre, txt] of [['HTML', appHtml], ['sw', sw], ['main', main], ['ui', ui], ['css', read('css/game.css')]])
    assert.doesNotMatch(txt, /zona_cero_bridge|zonaCeroPanel|zonaCeroBack/, nombre + ' aún nombra la integración V64.5');
});

test('la página y su arte entran en el precache web y en el paquete Android', () => {
  assert.match(sw, /'zona_cero\.html'/);
  assert.match(sw, /new URL\('zona_cero\.html', SCOPE\)/);
  for (const img of ['menu_centro', 'entrada_arcos', 'desbloqueo_minerva', 'fachadas_guadalajara']) {
    assert.match(sw, new RegExp("'assets/zona_cero/" + img + "\\.webp'"), 'precache ' + img);
    assert.ok(existsSync(resolve(root, 'assets/zona_cero/' + img + '.webp')), 'falta ' + img);
  }
  assert.match(read('android/construir_apk.py'), /'zona_cero\.html'/);
  assert.match(read('scripts/copy-runtime-assets.mjs'), /'sw\.js', 'zona_cero\.html'/);
});

test('la página 3D sigue autocontenida (sirve sin conexión)', () => {
  const tags = game.match(/<(?:script|link)\b[^>]*>/gi) || [];
  const external = tags.map((tag) => tag.match(/\b(?:src|href)=["']([^"']+)/i)?.[1]).filter(Boolean)
    .filter((u) => /^(?:https?:)?\/\//i.test(u));
  assert.deepEqual(external, [], 'la página continúa autocontenida para uso offline');
});
