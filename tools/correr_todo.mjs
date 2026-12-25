/* correr_todo.mjs — corre todas las suites de tools/ y resume el resultado real de cada una.
   Uso:  node tools/correr_todo.mjs [--completo] [--navegador] [--guardar DIR] [--en-serie]
     Las de Node no dependen unas de otras: corren hasta 4 a la vez (≈1 min menos). Las de Chromium van después y de una en
     una, porque miden ritmos y se estorbarían. --en-serie: todas de una en una.
     --completo   estilos_test sin --rapido (~2 min más)
     --navegador  incluye las pruebas en Chromium real (tools/navegador_humo.mjs, tools/reto_bt_navegador.mjs,
                  tools/acabado_navegador.mjs, tools/respuesta_navegador.mjs, tools/distancia_navegador.mjs,
                  tools/pantallas_navegador.mjs y tools/agarres_navegador.mjs; Playwright)
     --guardar    escribe la salida completa de cada suite y el resumen en DIR (p. ej. qa/runs/2026-12-20);
                  con --navegador, también las capturas en DIR/capturas
   Código de salida: 0 si todas pasan (una suite "no ejecutada" por falta de herramienta no cuenta como fallo, pero se
   reporta como NO EJECUTADA), 1 si alguna falla. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const gi = args.indexOf('--guardar'), OUT = gi >= 0 ? path.resolve(args[gi + 1]) : null;
const suites = [
  ['distancia_test', []], ['variedad_test', []], ['agarres_test', []], ['audit', []], ['vestia_test', []], ['golpes_nuevos_test', []], ['trajes_test', []], ['tempo_test', []],
  ['estilos_test', args.includes('--completo') ? [] : ['--rapido']],
  ['tobi_combo_test', []], ['toker_combo_test', []], ['special_flurry_test', []], ['sequence_audio_test', []],
  ['max_aura_taunts_test', []], ['cache_uncaught_test', []], ['impact_vfx_test', []], ['voces_test', []],
  ['musica_test', []], ['chispa_sonido_test', []], ['voces_v2_test', []], ['efectos_v2_test', []], ['barra_cargas_test', []], ['resplandor_test', []], ['velocidad_test', []], ['suavizado_test', []], ['acabado_test', []], ['respuesta_test', []],
];
if (args.includes('--navegador')) suites.push(['navegador_humo', OUT ? ['--capturas', path.relative(ROOT, path.join(OUT, 'capturas'))] : []], ['reto_bt_navegador', []],
  ['acabado_navegador', OUT ? ['--capturas', path.relative(ROOT, path.join(OUT, 'capturas'))] : []],
  ['respuesta_navegador', OUT ? ['--capturas', path.relative(ROOT, path.join(OUT, 'capturas'))] : []],
  ['distancia_navegador', OUT ? ['--capturas', path.relative(ROOT, path.join(OUT, 'capturas'))] : []], ['pantallas_navegador', []],
  ['agarres_navegador', OUT ? ['--capturas', path.relative(ROOT, path.join(OUT, 'capturas'))] : []]);
if (OUT) fs.mkdirSync(OUT, { recursive: true });

const rows = []; let fails = 0;
const isBrowser = (name) => /_navegador$|^navegador_/.test(name);
function run(name, extra) {
  return new Promise((done) => {
    const t0 = Date.now(), ch = spawn(process.execPath, [path.join('tools', name + '.mjs'), ...extra], { cwd: ROOT }); let out = '';
    ch.stdout.on('data', (d) => { out += d; }); ch.stderr.on('data', (d) => { out += d; });
    ch.on('error', (e) => { out += '\n' + e.message; done({ rc: 'error', out, secs: '0.0' }); });
    ch.on('close', (code, signal) => done({ rc: code == null ? 'señal ' + signal : code, out, secs: ((Date.now() - t0) / 1000).toFixed(1) }));
  });
}
function report(i, name, extra, { rc, out, secs }) {
  const state = rc === 0 ? 'OK' : isBrowser(name) && rc === 2 ? 'NO EJECUTADA' : 'FALLO';
  if (state === 'FALLO') fails++;
  // la línea de veredicto de cada suite (TODO OK, PROBLEMAS: n, FALLO...); si no hay, la última línea
  const lines = out.trim().split('\n').filter(Boolean);
  const last = [...lines].reverse().find((l) => /TODO OK|PASSED|PROBLEMAS:|FALLO|FALLA|NO EJECUTADA/.test(l)) || lines.pop() || '';
  const row = `${state.padEnd(12)} rc=${String(rc).padEnd(3)} ${secs.padStart(6)} s  ${(name + ' ' + extra.join(' ')).trim().padEnd(26)} ${last.slice(0, 90)}`;
  rows[i] = row; console.log(row);
  if (OUT) fs.writeFileSync(path.join(OUT, name + '.txt'), `$ node tools/${name}.mjs ${extra.join(' ')}\n${out}\nEXIT=${rc} · ${secs} s\n`);
}
const jobs = suites.map(([name, extra], i) => ({ i, name, extra })), node = jobs.filter((j) => !isBrowser(j.name)), web = jobs.filter((j) => isBrowser(j.name));
const many = args.includes('--en-serie') ? 1 : Math.max(1, Math.min(4, os.cpus().length));
let next = 0; const worker = async () => { while (next < node.length) { const j = node[next++]; report(j.i, j.name, j.extra, await run(j.name, j.extra)); } };
await Promise.all(Array.from({ length: many }, worker));
for (const j of web) report(j.i, j.name, j.extra, await run(j.name, j.extra));
const summary = `\nNode ${process.version} · ${new Date().toISOString()}\n` + (fails ? `${fails} SUITE(S) FALLARON` : 'TODAS LAS SUITES EJECUTADAS PASARON');
console.log(summary);
if (OUT) fs.writeFileSync(path.join(OUT, 'RESUMEN.txt'), rows.join('\n') + '\n' + summary + '\n');
process.exit(fails ? 1 : 0);
