#!/bin/bash
# Todo lo que se le revisa a un APK antes de entregarlo (unos 6 minutos), sobre lo que de verdad lleva dentro:
#   bash android/herramientas/revisar.sh <apk> <commit del que se construyó> <commit de la versión anterior>
# Pide el kit (instalar_kit.sh) y Playwright. Deja los registros y el contenido del APK en una carpeta nueva, que dice al final.
set -uo pipefail
A="$(realpath "${1:?falta el apk}")"; C="${2:?falta el commit}"; V="${3:?falta el commit anterior}"; cd "$(dirname "$0")/../.." || exit 2
H="$PWD/android/herramientas"; T="$(mktemp -d)"; mkdir "$T/arbol" "$T/vieja"; git archive "$C" | tar -x -C "$T/arbol"; git archive "$V" | tar -x -C "$T/vieja"
export NODE_PATH="${NODE_PATH:-$(npm root -g)}"; W="$T/www"
python3 -I "$H/revisa_apk.py" "$A" "$T/arbol" "$W" | tee "$T/apk.log"; [ "${PIPESTATUS[0]}" = 0 ] || echo "apk" >> "$T/mal"
corre() { local n=$1; shift; if "$@" > "$T/$n.log" 2>&1; then echo "✓ $n · $(tail -1 "$T/$n.log" | cut -c1-150)"; else echo "✗ $n"; grep '✗' "$T/$n.log" | head -5; echo "$n" >> "$T/mal"; fi; }
humo() { corre "recorrido_$1" env ARBOL="$W" node tests/navegador_humo.js "parte=$1"; }
corre atras_menus node "$H/atras.cjs" "$W" menus & corre atras_niveles node "$H/atras.cjs" "$W" niveles & corre encima node "$H/encima.cjs" "$T/vieja" "$W" & wait
corre atras_puente node "$H/atras.cjs" "$W" puente & corre atras_historia node "$H/atras.cjs" "$W" historia & wait
corre atras_zona node "$H/atras.cjs" "$W" zona
humo 1a & humo 1b & humo 23 & wait; humo 4h & humo 4t & humo 56 & wait
echo "registros y contenido: $T"; if [ -e "$T/mal" ]; then echo "NO PASA: $(tr '\n' ' ' < "$T/mal")"; exit 1; fi; echo "PASA"
