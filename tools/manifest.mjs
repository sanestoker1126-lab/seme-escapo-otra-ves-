/* manifest.mjs — genera o comprueba MANIFEST_SHA256.txt (formato de `sha256sum`, se verifica también con
   `sha256sum -c MANIFEST_SHA256.txt`).
   Uso:  node tools/manifest.mjs           -> reescribe MANIFEST_SHA256.txt con todos los archivos del proyecto
         node tools/manifest.mjs --check   -> compara: archivos que faltan, que cambiaron y que no están listados
   Quedan fuera (igual que en .gitignore): .git/, node_modules/, dist/, cachés de Python (__pycache__/), cachés y salidas de Gradle (.gradle/, build/),
   local.properties, APK/AAB, debug.keystore de la máquina y el propio MANIFEST_SHA256.txt. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 'MANIFEST_SHA256.txt';
const SKIP_DIR = new Set(['.git', 'node_modules', 'dist', '.gradle', 'build', '__pycache__']);
const SKIP_FILE = (rel) => rel === OUT || rel === 'local.properties' || rel === 'debug.keystore' ||
  /\.(apk|aab|log)$/i.test(rel) || /(^|\/)\.DS_Store$/.test(rel);

function walk(dir, acc) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name), rel = path.relative(ROOT, abs).split(path.sep).join('/');
    if (e.isDirectory()) { if (!SKIP_DIR.has(e.name)) walk(abs, acc); }
    else if (e.isFile() && !SKIP_FILE(rel)) acc.push(rel);
  }
  return acc;
}
const sha = (rel) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex');
// orden por bytes (igual que `LC_ALL=C sort`), estable entre sistemas
const files = walk(ROOT, []).sort((a, b) => (Buffer.compare(Buffer.from(a), Buffer.from(b))));

if (!process.argv.includes('--check')) {
  const lines = files.map((f) => `${sha(f)}  ${f}`);
  fs.writeFileSync(path.join(ROOT, OUT), lines.join('\n') + '\n');
  console.log(`${OUT}: ${lines.length} archivos`);
  process.exit(0);
}

const listed = new Map();
for (const line of fs.readFileSync(path.join(ROOT, OUT), 'utf8').split('\n')) {
  const m = /^([0-9a-f]{64}) [ *](.+)$/.exec(line.trim()); if (m) listed.set(m[2], m[1]);
}
const missing = [], changed = [], extra = [];
for (const [f, h] of listed) {
  if (!fs.existsSync(path.join(ROOT, f))) missing.push(f);
  else if (sha(f) !== h) changed.push(f);
}
for (const f of files) if (!listed.has(f)) extra.push(f);
const show = (t, a) => { if (a.length) console.log(`${t} (${a.length}):\n  ` + a.join('\n  ')); };
show('FALTAN', missing); show('CAMBIARON', changed); show('NO LISTADOS', extra);
const bad = missing.length + changed.length + extra.length;
console.log(bad ? `MANIFIESTO CON ${bad} DIFERENCIA(S)` : `MANIFIESTO OK: ${listed.size} archivos verificados`);
process.exit(bad ? 1 : 0);
