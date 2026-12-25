#!/bin/bash
# El kit de Android para construir el APK (alrededor de un minuto, 480 MB; el contenedor de cada chat empieza sin él):
#   bash android/herramientas/instalar_kit.sh [carpeta]        de fábrica, ANDROID_HOME o /root/android-sdk
set -euo pipefail
K="${1:-${ANDROID_HOME:-/root/android-sdk}}"; R=https://dl.google.com/android/repository
if [ ! -x "$K/cmdline-tools/latest/bin/sdkmanager" ]; then
  mkdir -p "$K/cmdline-tools"; T="$(mktemp -d)"
  Z="$(curl -sS -m 60 "$R/repository2-3.xml" | grep -oE 'commandlinetools-linux-[0-9]+_latest\.zip' | sort -t- -k3 -n | tail -1)"
  curl -sS -m 300 -o "$T/kit.zip" "$R/$Z"
  python3 -I -c 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; z.extractall(sys.argv[2])' "$T/kit.zip" "$T"
  mv "$T/cmdline-tools" "$K/cmdline-tools/latest"; chmod +x "$K"/cmdline-tools/latest/bin/*
fi
M="$K/cmdline-tools/latest/bin/sdkmanager"
{ yes 2>/dev/null || true; } | "$M" --sdk_root="$K" --licenses > /dev/null 2>&1 || true
"$M" --sdk_root="$K" platform-tools 'platforms;android-35' 'build-tools;35.0.0' > /dev/null
"$K/build-tools/35.0.0/apksigner" --version > /dev/null 2>&1 && echo "kit listo:  export ANDROID_HOME=$K"
