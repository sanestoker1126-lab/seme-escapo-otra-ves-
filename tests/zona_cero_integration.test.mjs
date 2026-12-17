import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const game = read('zona_cero.html');
const appHtml = read('Se_Me_Fue_El_Camion.html');
const ui = read('js/app/ui.js');
const main = read('js/app/main.js');
const bridge = read('js/app/zona_cero_bridge.js');
const levels = read('js/core/levels.js');

test('Zona Cero conserva las siete zonas originales y el modo libre', () => {
  const section = game.match(/const LEVELS=\[(.*?)\];\s*const FREE_LEVEL=/s);
  assert.ok(section, 'se conserva la tabla de campaña y su modo libre');
  const ids = [...section[1].matchAll(/id:'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['centro', 'mercado', 'calzada', 'juarez', 'minerva', 'tlaquepaque', 'tonala']);
  assert.match(game, /const FREE_LEVEL=/);
  assert.match(game, /id:'libre'/);
  assert.match(game, /Campaña metropolitana: 7 zonas/);
  assert.match(game, /type:'zona_cero_victory',mission:'zona_cero',zone:currentLevel\(\)\.id/);
});

test('Zona Cero aparece como misión extra y su victoria se valida antes de guardar', () => {
  assert.match(ui, /const ZONA_CERO = SPECIALS\.zona_cero/);
  assert.match(ui, /start: 'zona_cero'/);
  assert.match(ui, /v === 'zona_cero'/);
  assert.match(main, /mission === 'zona_cero'/);
  assert.match(main, /G\.save\.missions\.zona_cero/);
  assert.match(main, /G\.save\.cleared\.zona_cero/);
  assert.match(levels, /zombie: true, external: true/);
  assert.match(bridge, /event\.source !== f\.contentWindow/);
  assert.match(bridge, /event\.origin !== localOrigin/);
  assert.match(bridge, /event\.data\.zone !== 'tonala'/);
});

test('el panel, puente y navegación Android están conectados', () => {
  assert.match(appHtml, /id="zonaCeroPanel"/);
  assert.match(appHtml, /id="zonaCeroBack"/);
  assert.match(appHtml, /id="zonaCeroFrame"/);
  assert.match(appHtml, /zona_cero_bridge\.js\?v=66\.4\.0/);
  assert.match(main, /contains\('zonaCeroOn'\)/);
  assert.match(main, /getElementById\('zonaCeroBack'\)/);
});

test('la página y el puente se incluyen en el precache web y Android', () => {
  const sw = read('sw.js');
  const android = read('android/construir_apk.py');
  const webBuild = read('scripts/copy-runtime-assets.mjs');
  assert.match(sw, /'zona_cero\.html'/);
  assert.match(sw, /new URL\('zona_cero\.html', SCOPE\)/);
  assert.match(android, /'zona_cero\.html'/);
  assert.match(webBuild, /'sw\.js', 'zona_cero\.html'/);
});

test('la página 3D permite zoom del navegador y no requiere recursos externos', () => {
  assert.match(game, /<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">/);
  assert.doesNotMatch(game, /user-scalable=no/);
  const tags = game.match(/<(?:script|link)\b[^>]*>/gi) || [];
  const external = tags.map((tag) => tag.match(/\b(?:src|href)=["']([^"']+)/i)?.[1]).filter(Boolean);
  assert.deepEqual(external, [], 'la página continúa autocontenida para uso offline');
});
