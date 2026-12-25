/* V116.5 · Nada se queda pegado al cambiar de nivel, nada tapa el juego y lo que antes eran figuras lisas lleva pintura.
   node tests/v116_5_pulido.test.js */
'use strict';
const fs = require('fs'), path = require('path'), { test } = require('node:test'), assert = require('node:assert');
const RAIZ = process.env.ARBOL || path.join(__dirname, '..'), lee = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const ui = lee('js/app/ui.js'), main = lee('js/app/main.js'), render = lee('js/app/render.js'), puente = lee('puente_grande_sobrevive.html'), sw = lee('sw.js');

test('al salir de un nivel se quita lo que solo ese nivel pone', () => {
  const f = /function sueltaNivel\(\) \{([\s\S]*?)\n    \}/.exec(ui); assert.ok(f);
  for (const id of ['builderHud', 'bossBar', 'poseidonMeter', 'hudBuffs']) assert.ok(f[1].includes("'" + id + "'"), id);
  for (const c of ['bossBarOn', 'poseidonFight', 'lowHp', 'comboOn']) assert.ok(f[1].includes("'" + c + "'"), c);
  const cuerpo = (n) => { const i = main.indexOf('function ' + n + '('); assert.ok(i > 0, n); return main.slice(i, i + 900); };
  for (const n of ['startChase', 'startCross', 'toMenu', 'openZonaCero']) assert.match(cuerpo(n), /ui\.sueltaNivel\(\)/, n);
  assert.equal((main.match(/ui\.sueltaNivel\(\)/g) || []).length, 5, 'y también al abrir Puente Grande');
});
test('nada tapa el juego: avisos dentro de la placa y sin letreros encima de Sofía', () => {
  assert.equal((render.match(/renglonPlaca\((RX|S|D|M), summary/g) || []).length, 4);
  assert.ok(!/strokeText\((RX|S|D|M)\.callout/.test(render));
  assert.match(render, /function pillLabel\([^)]*\) \{\n    if \(!ropt\.adornos\) return;/);
  assert.match(render, /if \(ropt\.adornos && plaqueY/);
  assert.match(lee('js/app/chase_render.js'), /function bossCard\(S, L, dtReal\) \{\n    if \(!adornos\) return;/);
});
test('los cuartos escondidos usan pinturas que existen y que se guardan para jugar sin conexión', () => {
  const m = /CUARTO_PINTADO = \{([\s\S]*?)\n  \};/.exec(render); assert.ok(m);
  const base = { PV2: 'assets/scenes/guadalajara_pro_v2/', GN: 'assets/scenes/generated/' }, ids = [...m[1].matchAll(/(\w+): \[(?:(PV2|GN) \+ )?'([^']+)'/g)];
  assert.equal(ids.length, 17);
  for (const [, id, b, f] of ids) { const r = (b ? base[b] : '') + f; assert.ok(fs.existsSync(path.join(RAIZ, r)), id + ': ' + r); assert.ok(sw.includes(r), 'sin conexión faltaría ' + r); }
});
test('el Asilo, el guardia y el Verdugo llevan arte pintado, a su altura y con todos sus cuadros', () => {
  assert.ok(fs.existsSync(path.join(RAIZ, 'assets/puente_grande/enemies/atlas_asilo.webp'))); assert.ok(sw.includes('atlas_asilo.webp'));
  for (const k of ['zombi_cam', 'zombi_corr', 'zombi_escup', 'zombi_enfermero', 'zombi_abom', 'bruto', 'el_carnicero', 'madre_asilo', 'el_nigromante', 'rey_ceniza', 'verdugo'])
    assert.match(puente, new RegExp('\\b' + k + ": \\{ img: 'atlas_asilo', esc: 1\\.\\d+, pie: 0\\.0\\d+, anims: pgAnimaAsilo\\(\\d+\\) \\}"), k);
  for (const a of ['walk', 'idle', 'aviso', 'golpe', 'hurt', 'dead']) assert.ok(new RegExp('pgAnimaAsilo[\\s\\S]{0,600}' + a + ': \\{ frames').test(puente), a);
});
test('la oscuridad del tramo de noche deja ver pisos y enemigos', () => {
  assert.ok(!/rgba\(3,4,14,0\.7\)/.test(render)); assert.equal((render.match(/rgba\(8,10,28,0\.42\)/g) || []).length, 3);
});
