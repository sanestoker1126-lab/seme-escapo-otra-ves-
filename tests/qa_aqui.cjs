/* Adaptador para correr tests/qa_*_cdp.js en cualquier equipo. Esas pruebas nacieron en una máquina con el navegador en
   /opt/meta-chromium y un archivo de política propio; aquí se cambian esas dos rutas al vuelo, sin tocar las pruebas.
   Uso: node -r ./tests/qa_aqui.cjs tests/qa_v110_cdp.js <carpeta-capturas>
   Navegador: variable QA_CHROME, o el primero que exista de la lista de abajo. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const CHROME = [process.env.QA_CHROME, '/opt/meta-chromium/chrome', '/opt/pw-browsers/chromium', '/usr/bin/google-chrome',
  '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => p && fs.existsSync(p));
if (!CHROME) { console.error('No encontré Chrome o Chromium. Pon su ruta en QA_CHROME.'); process.exit(3); }
const POLITICA = /webgl-allowed-domains\.txt$/;
const aTemp = (p) => typeof p === 'string' ? p.replace(/^\/tmp\//, os.tmpdir().replace(/\/?$/, '/')) : p;
const leer = fs.readFileSync, escribir = fs.writeFileSync, lanzar = cp.spawn;
fs.readFileSync = function (p, ...r) {
  if (typeof p === 'string' && POLITICA.test(p) && !fs.existsSync(p)) return Buffer.from('hatch-webgl-allowed-domains-v1\n');
  return leer.call(this, p, ...r);
};
fs.writeFileSync = function (p, ...r) { return escribir.call(this, /^\/tmp\/qa-/.test(String(p)) ? aTemp(p) : p, ...r); };
cp.spawn = function (cmd, args, opt) {
  if (cmd !== '/opt/meta-chromium/chrome') return lanzar.call(this, cmd, args, opt);
  const limpio = (args || []).filter((a) => !/^--hatch-/.test(a))
    .map((a) => a.replace(/^(--user-data-dir=)(\/tmp\/.*)$/, (_, k, d) => k + aTemp(d) + '-' + process.pid));
  const hijo = lanzar.call(this, CHROME, limpio, opt);
  // El navegador no debe sobrevivir a la prueba aunque esta termine con error.
  process.on('exit', () => { try { hijo.kill('SIGKILL'); } catch (e) { /* ya cerró */ } });
  return hijo;
};
