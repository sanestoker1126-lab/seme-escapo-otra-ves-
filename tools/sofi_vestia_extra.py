#!/usr/bin/env python3
"""Sofi en Modo Vestía: cuadros que el paquete original traía y el juego no usaba, y el cambio automático a media vida.
Idempotente. Uso (desde la raíz; Pillow y numpy):  python3 -I tools/sofi_vestia_extra.py [--check]

Pedido del usuario (2026-12-22): "vas a agregar a Sofía modo vestía, busca en los otros chat las frames, la agregas a media
sangre". El arte del juego ya era el mismo de los otros chats (repositorio King, bytes iguales); lo que faltaba:
 1) autoTransform: a la mitad de la vida se transforma sola, sin costo de barra, una vez por ronda (la simulación ya lo
    sabía hacer; se había apagado el 2026-11-19). El comando con 2 cargas sigue: sirve para transformarse antes.
 2) transformFrame: queda transformada en el cuadro donde el dibujo cambia de ropa (10), no al terminar el golpe. Así, si la
    interrumpen después, no vuelve a su forma normal.
 3) Ocho cuadros sin usar: guardia de pie (3), mareo (2) y salto con zarpazo / patada voladora (3). Sofi no tenía golpes
    aéreos por falta de cuadros; en Modo Vestía ahora sí (inputs.airVestia -> j_punch / j_kick).

Las celdas nuevas van DESPUÉS de las 54 que ya estaban: esas no se tocan (se comprueba). Mismas reglas de escala y limpieza
que tools/build_sofi_vestia_real.py (repositorio King): deshacer la escala por cuadro del paquete, quitar el blanco atrapado
de la hoja "hurt" y apoyar las botas en la fila del suelo. En el aire se alinea la CADERA con la del salto (jump_03), no las
botas: si no, el cuerpo brincaría hacia delante al estirar la pierna.
Asignación pose -> golpe, daños y tiempos: DISEÑO (los tiempos son los de data/normals.json, clases aire_p y aire_k). TODO: VERIFICAR jugando.
"""
import hashlib
import io
import json
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
SRC = os.path.join(ROOT, "sources/sofi_vestia_2026-11-08")
CHAR = os.path.join(ROOT, "assets/combat/sofi/sofi.char.json")
ATLAS = os.path.join(ROOT, "assets/combat/sofi/sofi_vestia_real.png")
NORMALS = os.path.join(ROOT, "data/normals.json")

CELL, COLS, FIRST, ROWS = 176, 8, 54, 8     # 54 celdas de siempre (0-53); las nuevas empiezan en la 54
FOOT_ROW = CELL - 7
STAND = 112.0 / 220.0                       # alto de pie: 220 px en la fuente -> 112 en el atlas de Sofi
VESTIA = 1.15                               # tamaño en Modo Vestía (pg_render y pg_sim)
# cuadro -> (x de la cadera respecto del ancla, cuánto baja la figura) solo en el aire; None = botas en el suelo
ORDER = [("guard_00", None), ("guard_01", None), ("guard_02", None), ("hurt_02", None), ("hurt_03", None),
         ("claw_special_13", (3, 3)), ("claw_special_14", (3, 6)), ("claw_special_15", (3, 5))]
CELDA = {n: FIRST + i for i, (n, _) in enumerate(ORDER)}
CLIPS = {
    "guard_stand_vestia": {"loop": False, "hold": True, "fps": 20, "src": ["guard_00", "guard_01", "guard_02"],
                           "_doc": "Guardia de pie (antes se dibujaba la agachada). Solo dibujo: pg_render la elige al bloquear de pie."},
    "dizzy_vestia": {"loop": True, "fps": 3, "src": ["hurt_02", "hurt_03"], "_doc": "Mareada. Solo dibujo (pg_render)."},
    "atk_airp_vestia": {"loop": False, "fps": 14, "src": ["claw_special_13", "claw_special_14"]},
    "atk_airk_vestia": {"loop": False, "fps": 14, "src": ["claw_special_13", "claw_special_15"]},
}


def sha(path):
    return hashlib.sha256(open(path, "rb").read()).hexdigest()


def dilate(m):
    p = np.pad(m, 1)
    return p[1:-1, 1:-1] | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]


def fix_white(im):
    """Borra el fondo blanco atrapado (hoja 'hurt'): manchas casi blancas de 6 px o más y su borde claro de 1 px."""
    a = np.array(im).astype(np.int32)
    rgb, alpha = a[:, :, :3], a[:, :, 3]
    lum, sat = rgb.mean(2), rgb.max(2) - rgb.min(2)
    white = (alpha > 0) & (lum > 232) & (sat < 26)
    h, w = white.shape
    seen, big = np.zeros((h, w), bool), np.zeros((h, w), bool)
    for sy, sx in zip(*np.nonzero(white)):
        if seen[sy, sx]:
            continue
        stack, comp = [(sy, sx)], []
        seen[sy, sx] = True
        while stack:
            y, x = stack.pop()
            comp.append((y, x))
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < h and 0 <= nx < w and white[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        if len(comp) >= 6:
            for y, x in comp:
                big[y, x] = True
    halo = dilate(big) & (lum > 185) & (sat < 40)
    a[:, :, 3] = np.where(big | halo, 0, alpha)
    return Image.fromarray(a.astype(np.uint8), "RGBA")


def figure(name, meta):
    m = meta[name]
    x, y, w, h = m["recorte"]
    im = Image.open(os.path.join(SRC, name + ".png")).convert("RGBA").crop((x, y, x + w, y + h))
    if m["fondoBlanco"]:
        im = fix_white(im)
    a = np.array(im).astype(np.float64)
    body = a[:, :, 3][a[:, :, 3] >= 150]
    med = float(np.median(body))
    if med < 254:                                                   # cuerpo opaco (la fuente se queda en ~250)
        a[:, :, 3] = np.minimum(255, np.round(a[:, :, 3] * 255.0 / med))
    im = Image.fromarray(a.astype(np.uint8), "RGBA")
    k = m["escalaRef"] / m["escala"] * STAND
    im = im.convert("RGBa").resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS).convert("RGBA")
    a = np.array(im)
    a[a[:, :, 3] < 8, 3] = 0
    im = Image.fromarray(a, "RGBA")
    return im.crop(im.getchannel("A").getbbox())


def boots_x(im):
    a = np.array(im).astype(np.int32)
    alpha, lum = a[:, :, 3], a[:, :, :3].mean(2)
    ys = np.nonzero(alpha.max(1) > 160)[0]
    bot = ys.max()
    band = max(3, int(round((bot - ys.min() + 1) * 0.07)))
    rows = slice(bot - band + 1, bot + 1)
    m = (alpha[rows] > 160) & (lum[rows] < 110)
    if m.sum() < 4:
        m = alpha[rows] > 160
    xs = np.nonzero(m.any(0))[0]
    return (xs.min() + xs.max() + 1) / 2


def skirt_x(im):
    """x mediana de la falda roja (la cadera); la diadema, también roja, queda en el 30 % de arriba y no cuenta."""
    a = np.array(im).astype(np.int32)
    red = (a[:, :, 3] > 128) & (a[:, :, 0] > 105) & (a[:, :, 1] < 55) & (a[:, :, 2] < 65)
    ys, xs = np.nonzero(red)
    return float(np.median(xs[ys > im.height * 0.3]))


def cell_of(name, air, meta):
    im = figure(name, meta)
    anchor, drop = (boots_x(im), 0) if air is None else (skirt_x(im) - air[0], air[1])
    x, y = int(round(CELL / 2 - anchor)), FOOT_ROW + 1 - im.height + drop
    if x < 0 or y < 0 or x + im.width > CELL or y + im.height > CELL:
        sys.exit("el cuadro %s no cabe en la celda" % name)
    cv = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    cv.alpha_composite(im, (x, y))
    return cv


def limb_box(cell, x0, scale, h_min):
    """Caja de golpe medida del dibujo, en px de la arena: de x0 (px de celda desde el ancla) a la punta de la extremidad.
    Filas: solo las que pasan del 60 % de la extremidad (así no cuentan los cuernos ni la rodilla)."""
    a = np.array(cell)[:, :, 3] > 128
    edge = np.array([(np.nonzero(r)[0].max() + 1 - CELL // 2) if r.any() else -999 for r in a])
    tip = edge.max()
    ys = np.nonzero(edge >= x0 + (tip - x0) * 0.6)[0]
    top, bot = (ys.min() - FOOT_ROW - 1) * scale, (ys.max() - FOOT_ROW) * scale
    if bot - top < h_min:
        mid = (top + bot) / 2
        top, bot = mid - h_min / 2, mid + h_min / 2
    return {"x": round(x0 * scale), "y": round(top), "w": round((tip - x0) * scale), "h": round(bot - top)}


def build():
    meta = json.load(open(os.path.join(SRC, "cuadros.json"), encoding="utf-8"))["cuadros"]
    old = Image.open(ATLAS).convert("RGBA")
    atlas = Image.new("RGBA", (COLS * CELL, ROWS * CELL), (0, 0, 0, 0))
    atlas.paste(old.crop((0, 0, COLS * CELL, 7 * CELL)), (0, 0))
    cells = {}
    for name, air in ORDER:
        i = CELDA[name]
        cells[name] = cell_of(name, air, meta)
        atlas.paste(cells[name], (i % COLS * CELL, i // COLS * CELL))
    # las 54 celdas de siempre, intactas
    a, b = np.array(old.crop((0, 0, COLS * CELL, 7 * CELL))), np.array(atlas.crop((0, 0, COLS * CELL, 7 * CELL)))
    a[6 * CELL:, 6 * CELL:] = 0
    b[6 * CELL:, 6 * CELL:] = 0
    if not np.array_equal(a, b):
        sys.exit("las celdas 0-53 cambiaron: no se escribe nada")
    return atlas, cells


def char_json(cells, atlas_sha):
    c = json.load(open(CHAR, encoding="utf-8"))
    norm = json.load(open(NORMALS, encoding="utf-8"))
    scale = c["renderScale"] * VESTIA
    A = c["atlases"]["vestia_real"]
    A["rows"], A["sha256"] = ROWS, atlas_sha
    A["extra"] = ("Celdas 54-61: ocho cuadros del mismo paquete que no se usaban (guardia de pie, mareo y golpes aéreos); "
                  "las agrega tools/sofi_vestia_extra.py desde sources/sofi_vestia_2026-11-08/.")
    c["atlases"]["vestia"]["sha256"] = sha(os.path.join(ROOT, "assets/combat/sofi", c["atlases"]["vestia"]["file"]))
    for name, k in CLIPS.items():
        q = {"loop": k["loop"]}
        if k.get("hold"):
            q["hold"] = True
        q.update({"atlas": "vestia_real", "fps": k["fps"], "frames": [CELDA[n] for n in k["src"]], "_src": k["src"]})
        if k.get("_doc"):
            q["_doc"] = k["_doc"]
        c["clips"][name] = q
    # 20 y 26 px = donde termina el tronco en cada dibujo (px de celda desde el ancla)
    punch = limb_box(cells["claw_special_14"], 20, scale, 34)
    kick = limb_box(cells["claw_special_15"], 26, scale, 30)
    M = c["moves"]

    def air(kind, clip, box, dmg, spark, name, note):
        F = norm["classes"][norm["map"][kind]] if "classes" in norm else norm[norm["map"][kind]]
        t = {k: F[k] for k in ("startup", "active", "recovery")}
        return {"clip": clip, "hitbox": box, "guardType": "overhead", "damage": dmg, "hitstun": 15, "blockstun": 10, "hitstop": 6,
                "pushHit": 3, "pushBlock": 3, "pushY": 0, "air": True, "requiresTransformed": True, "name": name, "nameSrc": "generico",
                "frames": t, "activeIdx": [1, 1], "hitAnimVestia": spark,
                "_doc": "Solo en Modo Vestía (inputs.airVestia): " + note + " Caja medida del dibujo; daño y aturdimiento, los de los demás "
                        "luchadores; tiempos de data/normals.json clase " + norm["map"][kind] + ". tools/sofi_vestia_extra.py. TODO: VERIFICAR jugando."}

    M["j_punch"] = air("j_punch", "atk_airp_vestia", punch, 12, "vestia_zarpazo", "Zarpazo aéreo", "zarpazo de salto.")
    M["j_kick"] = air("j_kick", "atk_airk_vestia", kick, 14, "vestia_impacto", "Patada voladora", "pierna estirada al frente.")
    inp = {}
    for k, v in c["inputs"].items():
        if k != "airVestia":
            inp[k] = v
        if k == "air":
            inp["airVestia"] = {"punch": "j_punch", "kick": "j_kick"}
    c["inputs"] = inp
    V = M["modo_vestia"]
    V["transformFrame"] = 10
    V["_docTransform"] = ("2026-12-22: queda transformada en el cuadro 10, donde el dibujo ya cambió de ropa (antes, al terminar el golpe: si la "
                          "interrumpían después de transformarse, volvía a su forma normal). El golpe de garras de la propia transformación "
                          "conserva su daño (sin el +20 %).")
    c.pop("_autoTransformAntes", None)
    otros = {k: v for k, v in (c.get("autoTransform") or {}).items() if k in ("charges", "_docCharges")}    # los agrega tools/sofi_ataques.py
    c["autoTransform"] = {"move": "modo_vestia", "hpBelow": 0.5,
                          "_doc": "2026-12-22 (pedido del usuario: 'la agregas a media sangre'): al quedar con la mitad de la vida o menos hace modo_vestia "
                                  "sola, sin costo de barra, una vez por ronda, en cuanto pisa el suelo y puede actuar. Ya estaba así el 2026-11-07; el "
                                  "2026-11-19 se cambió a súper con carga. El comando (2 cargas) sigue: sirve para transformarse antes. engine/pg_sim.js."}
    c["autoTransform"].update(otros)
    dis = c.get("_secret", {}).get("disabled", {})
    for k in ("j_punch", "j_kick"):
        if k in dis:
            dis[k] = "forma normal: sin cuadros de ataque aéreo en ninguna fuente. En Modo Vestía sí (2026-12-22, inputs.airVestia)"
    return c, punch, kick


def main():
    check = "--check" in sys.argv
    atlas, cells = build()
    # en memoria: --check no escribe nada en el juego (dos comprobaciones a la vez se pisaban el archivo temporal, 2026-12-23)
    buf = io.BytesIO()
    atlas.save(buf, "PNG", optimize=True)
    new_sha = hashlib.sha256(buf.getvalue()).hexdigest()
    same_px = Image.open(ATLAS).size == atlas.size and np.array_equal(np.array(Image.open(ATLAS).convert("RGBA")), np.array(atlas))
    c, punch, kick = char_json(cells, sha(ATLAS) if same_px else new_sha)
    text = json.dumps(c, ensure_ascii=False, indent=2)
    raw = open(CHAR, encoding="utf-8").read()
    if raw.endswith("\n"):
        text += "\n"
    ok = same_px and text == raw
    if check or ok:
        print("OK: atlas y datos al día" if ok else "FALLA: atlas %s, datos %s" % ("igual" if same_px else "distinto", "iguales" if text == raw else "distintos"))
        sys.exit(0 if ok else 1)
    if not same_px:
        tmp = ATLAS + ".tmp.png"
        open(tmp, "wb").write(buf.getvalue())
        os.replace(tmp, ATLAS)
    open(CHAR, "w", encoding="utf-8").write(text)
    print("atlas %dx%d · zarpazo aéreo %s · patada voladora %s" % (atlas.width, atlas.height, punch, kick))


if __name__ == "__main__":
    main()
