#!/bin/bash
# Todas las pruebas de código a la vez (unos 10 s, en vez de varios minutos):  bash tests/herramientas/todo.sh [carpeta para los registros]
# Corre la lista de npm run test:node más Cross, Zona Cero, combate y los contratos (éstos piden node_modules: npm ci).
cd "$(dirname "$0")/../.." || exit 1
O="${1:-$(mktemp -d)}"; mkdir -p "$O" || exit 1; : > "$O/res"
{ node -p 'JSON.parse(require("fs").readFileSync("package.json","utf8")).scripts["test:node"].split("&&").map((x) => x.trim()).join("\n")'
  echo "node tests/motocross.smoke.test.mjs"; echo "node --test tests/zona_cero_integration.test.mjs"; echo "node tests/combate_v67.test.js"; [ -d node_modules ] && echo "npm run -s test:contracts"; } > "$O/lista"
export O
xargs -P "$(nproc)" -d '\n' -I{} bash -c 'n=$(echo "{}" | sed "s#.*tests/##; s#[^A-Za-z0-9_.]#_#g"); timeout 400 {} > "$O/$n.log" 2>&1 < /dev/null; echo "$? $n" >> "$O/res"' < "$O/lista"
[ -d node_modules ] || echo "sin node_modules: faltan los contratos (npm ci y repetir)"
echo "fallan $(grep -vc '^0 ' "$O/res") de $(grep -c '' "$O/res") · registros en $O"; ! grep -v '^0 ' "$O/res"
