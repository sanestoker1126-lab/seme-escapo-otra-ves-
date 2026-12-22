/* correr_todo.mjs — corre todas las suites de tools/ una tras otra y resume el resultado real de cada una.
   Uso:  node tools/correr_todo.mjs [--completo] [--navegador] [--guardar DIR]
     --completo   estilos_test sin --rapido (~2 min más)
     --navegador  incluye las pruebas en Chromium real (tools/navegador_humo.mjs, tools/reto_bt_navegador.mjs y
                  tools/acabado_navegador.mjs; Playwright)
     --guardar    escribe la salida completa de cada suite y el resumen en DIR (p. ej. qa/runs/2026-12-20);
                  con --navegador, también las capturas en DIR/capturas
   Código de salida: 0 si todas pasan (una suite "no ejecutada" por falta de herramienta no cuenta como fallo, pero se
   reporta como NO EJECUTADA), 1 si alguna falla. */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const gi = args.indexOf('--guardar'), OUT = gi >= 0 ? path.resolve(args[gi + 1]) : null;
const suites = [
  ['audit', []], ['vestia_test', []], ['golpes_nuevos_test', []], ['trajes_test', []], ['tempo_test', []],
  ['estilos_test', args.includes('--completo') ? [] : ['--rapido']],
  ['tobi_combo_test', []], ['toker_combo_test', []], ['special_flurry_test', []], ['sequence_audio_test', []],
  ['max_aura_taunts_test', []], ['cache_uncaught_test', []], ['impact_vfx_test', []], ['voces_test', []],
  ['musica_test', []], ['chispa_sonido_test', []], ['voces_v2_test', []], ['efectos_v2_test', []], ['barra_cargas_test', []], ['resplandor_test', []], ['velocidad_test', []], ['suavizado_test', []], ['acabado_test', []]
];
if (args.includes('--navegador')) suites.push(['navegador_humo', OUT ? ['--capturas', path.relative(ROOT, path.join(OUT, 'capturas'))] : []], ['reto_bt_navegador', []],
  ['acabado_navegador', OUT ? ['--capturas', path.relative(ROOT, path.join(OUT, 'capturas'))] : []]);
if (OUT) fs.mkdirSync(OUT, { recursive: true });

const rows = []; let fails = 0;
for (const [name, extra] of suites) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join('tools', name + '.mjs'), ...extra], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 });
  const secs = ((Date.now() - t0) / 1000).toFixed(1), out = (r.stdout || '') + (r.stderr || '');
  const rc = r.status == null ? 'señal ' + r.signal : r.status;
  const state = rc === 0 ? 'OK' : (/_navegador$|^navegador_/.test(name) && rc === 2) ? 'NO EJECUTADA' : 'FALLO';
  if (state === 'FALLO') fails++;
  // la línea de veredicto de cada suite (TODO OK, PROBLEMAS: n, FALLO...); si no hay, la última línea
  const lines = out.trim().split('\n').filter(Boolean);
  const last = [...lines].reverse().find((l) => /TODO OK|PASSED|PROBLEMAS:|FALLO|NO EJECUTADA/.test(l)) || lines.pop() || '';
  const row = `${state.padEnd(12)} rc=${String(rc).padEnd(3)} ${secs.padStart(6)} s  ${(name + ' ' + extra.join(' ')).trim().padEnd(26)} ${last.slice(0, 90)}`;
  rows.push(row); console.log(row);
  if (OUT) fs.writeFileSync(path.join(OUT, name + '.txt'), `$ node tools/${name}.mjs ${extra.join(' ')}\n${out}\nEXIT=${rc} · ${secs} s\n`);
}
const summary = `\nNode ${process.version} · ${new Date().toISOString()}\n` + (fails ? `${fails} SUITE(S) FALLARON` : 'TODAS LAS SUITES EJECUTADAS PASARON');
console.log(summary);
if (OUT) fs.writeFileSync(path.join(OUT, 'RESUMEN.txt'), rows.join('\n') + '\n' + summary + '\n');
process.exit(fails ? 1 : 0);
