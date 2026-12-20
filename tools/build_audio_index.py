#!/usr/bin/env python3
"""Regenera assets/audio/audio-index.json y data/offline_assets.json.

audio-index.json: todos los .wav/.ogg/.mp3 bajo assets/audio/ (rutas relativas a assets/audio/, en orden). El motor
(engine/pg_audio.js) SOLO pide los archivos que estén en esta lista: así no hay peticiones 404 en la consola.
offline_assets.json: todos los archivos bajo assets/ salvo assets/icons/ y los .txt (misma regla que tools/build_*.py).
Uso: python3 tools/build_audio_index.py [--check]   (--check no escribe; sale con 1 si algo no está al día)"""
import json, os, sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
AUD = os.path.join(ROOT, "assets", "audio")


def rel(p, base): return os.path.relpath(p, base).replace(os.sep, "/")


def main():
    check = "--check" in sys.argv[1:]
    audio = sorted(rel(os.path.join(r, f), AUD) for r, _, fs in os.walk(AUD) for f in fs
                   if f.lower().endswith((".wav", ".ogg", ".mp3")))
    off = sorted(rel(os.path.join(r, f), ROOT) for r, _, fs in os.walk(os.path.join(ROOT, "assets")) for f in fs
                 if not (rel(os.path.join(r, f), ROOT).startswith("assets/icons/") or f.endswith(".txt")))
    outs = {os.path.join(AUD, "audio-index.json"): (json.dumps({"files": audio}, indent=2, ensure_ascii=False) + "\n"),
            os.path.join(ROOT, "data", "offline_assets.json"): (json.dumps(off, indent=2, ensure_ascii=False) + "\n")}
    bad = []
    for p, txt in outs.items():
        old = open(p, encoding="utf-8").read() if os.path.exists(p) else None
        if old is not None and json.loads(old) == json.loads(txt): continue
        bad.append(rel(p, ROOT))
        if not check: open(p, "w", encoding="utf-8").write(txt)
    if check:
        print("al día" if not bad else "DESACTUALIZADO: " + ", ".join(bad)); sys.exit(1 if bad else 0)
    print("audio-index.json: %d archivos de audio · offline_assets.json: %d archivos%s"
          % (len(audio), len(off), (" · actualizados: " + ", ".join(bad)) if bad else " · ya estaban al día"))


if __name__ == "__main__":
    main()
