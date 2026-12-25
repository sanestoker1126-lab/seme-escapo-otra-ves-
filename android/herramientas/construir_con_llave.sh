#!/bin/bash
# Construye y firma el APK con la llave que se entregó en un zip, sin enseñar la clave ni dejarla en el repositorio:
#   bash android/herramientas/construir_con_llave.sh <LLAVE_DE_FIRMA_2026-12.zip> [opciones de construir_apk.py]
# El zip lo sube la persona al chat. Antes: bash android/herramientas/instalar_kit.sh
# Conviene construir desde un commit y no desde la carpeta de trabajo:  mkdir /tmp/arbol && git archive HEAD | tar -x -C /tmp/arbol
set -euo pipefail
Z="$(realpath "${1:?falta el zip de la llave}")"; shift; cd "$(dirname "$0")/../.."
umask 077; T="$(mktemp -d)"
python3 -I - "$Z" "$T" <<'P'
import sys, zipfile, os, re
z = zipfile.ZipFile(sys.argv[1]); jks = [n for n in z.namelist() if n.endswith('.jks')]; txt = [n for n in z.namelist() if n.endswith('.txt')]
assert len(jks) == 1 and len(txt) == 1, 'ese zip no es el de la llave'
clave = re.search(r'^Clave [^\n]*:\s*\n\s*(\S+)\s*$', z.read(txt[0]).decode('utf-8').replace('\r', ''), re.M); assert clave, 'no encontré la clave en el texto'
open(os.path.join(sys.argv[2], 'llave.jks'), 'wb').write(z.read(jks[0])); open(os.path.join(sys.argv[2], 'clave'), 'w').write(clave.group(1))
P
export ANDROID_HOME="${ANDROID_HOME:-/root/android-sdk}" CAMION_KEYSTORE="$T/llave.jks" CAMION_KEY_ALIAS=camion
CAMION_KEYSTORE_PASS="$(cat "$T/clave")"; export CAMION_KEYSTORE_PASS CAMION_KEY_PASS="$CAMION_KEYSTORE_PASS"
S=0; python3 android/construir_apk.py "$@" || S=$?
: > "$T/llave.jks"; : > "$T/clave"   # la copia suelta no se queda
exit $S
