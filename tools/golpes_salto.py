#!/usr/bin/env python3
"""Golpe de salto para los dos luchadores que no tenían ninguno. Idempotente. Uso (desde la raíz; Pillow y numpy):
    python3 -I tools/golpes_salto.py [--check]

Revisión del juego completo (2026-12-22): con Warriza Wasa y con Sofi en su forma normal, apretar Puño o Patada en el aire no hacía
nada. No traen una hoja de golpes aéreos, pero su propio dibujo de salto YA pega:
 - Warriza Wasa: su único cuadro aéreo (celda 24) es un puñetazo con el brazo estirado.
 - Sofi (forma normal): la zancada estirada (celda 9, jump_2) lleva el puño por delante. En Modo Vestía sigue usando los suyos (airVestia).
No se dibuja ni se copia nada: los clips nuevos apuntan a celdas que ya estaban en su hoja (las imágenes no cambian).

Caja: lo que el dibujo saca por delante de la silueta de su guardia (idle[0]), más data/normals.json hitboxPad. Tiempos: clase aire_p de
data/normals.json. Daño y aturdimiento: los del puño aéreo de los demás. DISEÑO. TODO: VERIFICAR jugando.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
TOOL = "tools/golpes_salto.py"
QUIEN = {
    "warriza_wasa": {"move": "j_punch", "clip": {"atlas": "base", "fps": 12, "frames": [24], "loop": False}, "impacto": 0, "damage": 13,
                     "doc": "Puñetazo de salto: su único dibujo aéreo, con el brazo estirado; entra desde la guardia."},
    "sofi": {"move": "j_salto", "clip": {"atlas": "base", "fps": 14, "frames": [5, 9], "loop": False}, "impacto": 1, "damage": 12,
             "doc": "Forma normal: de encogida a la zancada estirada, puño por delante. En Modo Vestía, inputs.airVestia."},
}


def celda(d, folder, clip, i):
    a = d["atlases"][clip["atlas"]]
    im = Image.open(os.path.join(folder, a["file"])).convert("RGBA")
    c = a.get("cell") or {"w": im.width // a["columns"], "h": im.height // a["rows"]}
    n = clip["frames"][i]
    x, y = n % a["columns"] * c["w"], n // a["columns"] * c["h"]
    m = np.array(im.crop((x, y, x + c["w"], y + c["h"])))[:, :, 3] > 128
    return m, a["anchor"]["x"] * c["w"], a["anchor"]["y"] * c["h"]


def caja(d, folder, clip, i, pad):
    """La mancha más grande que el golpe saca por delante de la silueta de la guardia, en px de la arena."""
    m, ax, ay = celda(d, folder, clip, i)
    base, bx, by = celda(d, folder, d["clips"]["idle"], 0)
    if (bx, by, base.shape) != (ax, ay, m.shape):
        sys.exit("celdas distintas entre idle y salto")
    frente = np.zeros_like(m)
    for y in range(m.shape[0]):                                   # por fila: solo cuenta lo que pasa del borde delantero de la guardia
        franja = base[max(0, y - 6):y + 7].any(0)
        borde = int(np.nonzero(franja)[0].max()) if franja.any() else int(ax)
        frente[y, max(borde, int(ax)) + 1:] = m[y, max(borde, int(ax)) + 1:]
    visto, mejor = np.zeros_like(m), []
    for sy, sx in zip(*np.nonzero(frente)):
        if visto[sy, sx]:
            continue
        pila, comp = [(sy, sx)], []
        visto[sy, sx] = True
        while pila:
            y, x = pila.pop()
            comp.append((y, x))
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < m.shape[0] and 0 <= nx < m.shape[1] and frente[ny, nx] and not visto[ny, nx]:
                    visto[ny, nx] = True
                    pila.append((ny, nx))
        if len(comp) > len(mejor):
            mejor = comp
    ys, xs = [p[0] for p in mejor], [p[1] for p in mejor]
    k = d["renderScale"]
    x0, x1, y0, y1 = (min(xs) - ax) * k - pad, (max(xs) + 1 - ax) * k + pad, (min(ys) - ay) * k - pad, (max(ys) + 1 - ay) * k + pad
    return {"x": round(x0), "y": round(y0), "w": round(x1) - round(x0), "h": round(y1) - round(y0)}


def main():
    check, malos = "--check" in sys.argv[1:], []
    N = json.load(open(os.path.join(ROOT, "data/normals.json"), encoding="utf-8"))
    T, pad = N["classes"]["aire_p"], N["hitboxPad"]
    for cid, q in QUIEN.items():
        folder = os.path.join(ROOT, "assets/combat", cid)
        path = os.path.join(folder, cid + ".char.json")
        antes = open(path, encoding="utf-8").read()
        d = json.loads(antes)
        d["clips"]["atk_airp"] = dict(q["clip"], _doc=q["doc"])
        d["moves"][q["move"]] = {
            "clip": "atk_airp", "hitbox": caja(d, folder, q["clip"], q["impacto"], pad), "guardType": "overhead", "damage": q["damage"],
            "hitstun": 15, "blockstun": 10, "hitstop": 6, "pushHit": 3, "pushBlock": 3, "pushY": 0, "air": True, "name": "Puño Aéreo", "nameSrc": "generico",
            "frames": {"startup": T["startup"], "active": T["active"], "recovery": T["recovery"]}, "activeIdx": [q["impacto"], q["impacto"]],
            "_doc": q["doc"] + " Caja medida del dibujo; tiempos de data/normals.json clase aire_p. " + TOOL + ". TODO: VERIFICAR jugando."}
        otra = (d["inputs"].get("air") or {}).get("kick")           # la patada aérea la pone tools/golpes_propios.py: se respeta
        d["inputs"]["air"] = {"punch": q["move"]}                   # con un solo golpe de salto, el motor lo saca con los dos botones
        if otra and "_propios" in d["moves"].get(otra, {}):
            d["inputs"]["air"]["kick"] = otra
        nuevo = json.dumps(d, ensure_ascii=False, indent=2) + "\n"
        print("%s: %s %s" % (cid, q["move"], json.dumps(d["moves"][q["move"]]["hitbox"])))
        if nuevo != antes:
            malos.append(cid)
            if not check:
                open(path, "w", encoding="utf-8").write(nuevo)
    if check and malos:
        sys.exit("FALTA: " + ", ".join(malos))
    print("sin cambios" if not malos else "escrito: " + ", ".join(malos))


main()
