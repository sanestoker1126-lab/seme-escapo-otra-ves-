#!/usr/bin/env python3
"""Sofi: ataques a distancia (forma normal y Modo Vestía) y golpes especiales propios del Modo Vestía.
Idempotente. Uso (desde la raíz; Pillow y numpy):  python3 -I tools/sofi_ataques.py [--check]
Va DESPUÉS de tools/sofi_vestia_extra.py (usa sus funciones de escala y limpieza).

Pedido del usuario (2026-12-22): "No arroja ataques a distancia i tampoco realista ataques especiales". Medido antes: Sofi no
tenía NINGÚN proyectil (ni normal ni transformada), aunque su arte sí los trae:
 1) Forma normal: el especial "Estrella de caramelo" la dibuja lanzando la estrella (la tiene en las manos en el cuadro 52, brazo
    estirado en el 53 y ya sin ella en el 54), pero el juego la trataba como un golpe corto. Ahora la estrella sale volando: es
    LA MISMA del cuadro 52, recortada; gira en cinco pasos (72° / 5: una estrella de cinco puntas queda igual al dar un quinto
    de vuelta). El cuerpo no se toca.
 2) Modo Vestía: listas propias de especiales y súper (inputs.vestia, las lee PGSim.inputsOf) con seis cuadros de cuerpo y diez
    efectos del paquete original que no se usaban: garra voladora, embestida con estela, onda de garras por el piso, remolino y
    el súper con la columna de energía que recorre el piso.
 3) autoTransform.charges = 1: al transformarse sola gana una carga, para que pueda usar la garra enseguida.

Qué pose va con qué golpe, los daños, tiempos y velocidades y los NOMBRES de los golpes nuevos son DISEÑO (descriptivos,
provisionales): TODO: VERIFICAR con el usuario y jugando. Los puntos de salida se miden del dibujo.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.dont_write_bytecode = True
import sofi_vestia_extra as X  # noqa: E402

TOOL = "tools/sofi_ataques.py"
SRC, CHAR = X.SRC, X.CHAR
FXLIB = os.path.join(ROOT, "data/fx_library.json")
BASE = os.path.join(ROOT, "assets/combat/sofi/sofi_atlas.png")
ATLAS = os.path.join(ROOT, "assets/combat/sofi/sofi_vestia_ataques.png")
FXPAGE_REL = "assets/fx/sofi_ataques_fx.webp"
FXPAGE = os.path.join(ROOT, FXPAGE_REL)

# ---------------------------------------------------------------- cuerpo (Modo Vestía)
CELL, COLS = 220, 4                 # celda más ancha que la de 176: el cuadro de la embestida trae la estela detrás
FOOT = CELL - 7                     # última fila de la figura; el ancla queda una fila más abajo, como en los otros atlas
OLD = X.CELL                        # celdas ya usadas que se copian tal cual (mismos píxeles) para que cada clip viva en un solo atlas
# cuadro -> None = botas en el suelo · (x de la cadera respecto del ancla, cuánto baja) si va en el aire
NEW = [("claw_special_12", None), ("claw_special_16", None), ("claw_special_17", None), ("special_motion_07", (6, -4)),
       ("special_motion_08", None), ("transform_charge_01", None)]
COPY = [("claw_attack_01", 27), ("claw_attack_02", 30), ("claw_attack_03", 28), ("claw_special_03", 45),
        ("transform_charge_06", 52), ("transform_charge_07", 53)]     # nombre -> celda en sofi_vestia_real.png
CELDA = {n: i for i, n in enumerate([n for n, _ in NEW] + [n for n, _ in COPY])}
CLIPS = {
    "vestia_garra": (14, ["claw_special_12", "claw_attack_01", "claw_attack_02", "claw_attack_03", "claw_special_16"]),
    "vestia_embestida": (14, ["special_motion_08", "special_motion_07", "special_motion_07", "claw_attack_03", "claw_attack_02"]),
    "vestia_onda": (12, ["claw_special_17", "transform_charge_06", "transform_charge_07", "claw_special_17"]),
    "vestia_remolino": (12, ["transform_charge_01", "claw_special_03", "claw_attack_03", "claw_special_16"]),
}

# ---------------------------------------------------------------- efectos
STAR_CELL, STAR_BOX, STAR_CENTER = 52, (81, 55, 107, 81), (93.8, 68.2)   # celda del atlas base (144 px), caja y centro de la estrella (medidos con zoom)
STAR_R = ((8.7, 4.9), (9.7, 5.8))                                       # radios punta / entrante: del dibujo, y con el borde rosa entero
STAR_UP, STAR_STEPS = 6, 5
FX = {   # id de la animación -> (cuadros del paquete, fps, alto en la arena, voltear, ancla vertical, color del halo)
    "vestia_garra_voladora": ([16], 12, 50, True, 0.5, "#ff3f8f"),
    "vestia_onda_garras": ([18, 19, 20, 19], 14, 78, False, 1.0, "#ff3f8f"),
    "vestia_remolino": ([39, 40, 41, 40], 14, 128, False, 1.0, "#d04bff"),
    "vestia_columna": ([35, 36, 37, 36], 14, 190, False, 1.0, "#d04bff"),
}


def cell_new(name, air, meta):
    im = X.figure(name, meta)
    anchor, drop = (X.boots_x(im), 0) if air is None else (X.skirt_x(im) - air[0], air[1])
    x, y = int(round(CELL / 2 - anchor)), FOOT + 1 - im.height + drop
    if x < 0 or y < 0 or x + im.width > CELL or y + im.height > CELL:
        sys.exit("el cuadro %s no cabe en la celda (%d,%d %dx%d)" % (name, x, y, im.width, im.height))
    cv = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    cv.alpha_composite(im, (x, y))
    return cv


def cell_copy(i, old):
    c = old.crop((i % X.COLS * OLD, i // X.COLS * OLD, i % X.COLS * OLD + OLD, i // X.COLS * OLD + OLD))
    cv = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    cv.paste(c, ((CELL - OLD) // 2, CELL - OLD))
    return cv


def build_body(meta):
    old = Image.open(X.ATLAS).convert("RGBA")
    cells = {n: cell_new(n, air, meta) for n, air in NEW}
    cells.update({n: cell_copy(i, old) for n, i in COPY})
    rows = -(-len(cells) // COLS)
    atlas = Image.new("RGBA", (COLS * CELL, rows * CELL), (0, 0, 0, 0))
    for n, im in cells.items():
        atlas.paste(im, (CELDA[n] % COLS * CELL, CELDA[n] // COLS * CELL))
    return atlas, cells, rows


def star_mask(size, up, r_out, r_in):
    """Contorno de la estrella (cinco puntas, centro y radios medidos sobre el dibujo) con borde suave, a `up` veces su tamaño."""
    q, (cx, cy) = 4, (STAR_CENTER[0] - STAR_BOX[0], STAR_CENTER[1] - STAR_BOX[1])
    pts = [((cx + (r_in if k % 2 else r_out) * math.sin(math.radians(36 * k))) * up * q, (cy - (r_in if k % 2 else r_out) * math.cos(math.radians(36 * k))) * up * q)
           for k in range(10)]
    m = Image.new("L", (size[0] * q, size[1] * q), 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    return m.resize(size, Image.LANCZOS)


def star_frames():
    """La estrella del cuadro 52, recortada por su contorno: los píxeles de dedo o manga que caen dentro toman el rosa de su propio
    borde. Se amplía y se dibuja en cinco giros."""
    cell = Image.open(BASE).convert("RGBA").crop((STAR_CELL % 8 * 144, STAR_CELL // 8 * 144, STAR_CELL % 8 * 144 + 144, STAR_CELL // 8 * 144 + 144))
    a = np.array(cell.crop(STAR_BOX)).astype(np.int32)
    own = (a[:, :, 0] >= 215) & (a[:, :, 2] >= 165) & (a[:, :, 3] > 60)
    edge = own & (a[:, :, 1] < 130)                                       # el rosa del borde, promediado del propio dibujo
    pink = tuple(int(v) for v in a[edge][:, :3].mean(0).round())
    a[~own, :3] = pink
    a[:, :, 3] = 255
    size = ((STAR_BOX[2] - STAR_BOX[0]) * STAR_UP, (STAR_BOX[3] - STAR_BOX[1]) * STAR_UP)
    big = Image.fromarray(a.astype(np.uint8), "RGBA").resize(size, Image.BICUBIC)
    out = Image.new("RGBA", size, pink + (0,))
    out.putalpha(star_mask(size, STAR_UP, *STAR_R[1]))
    big.putalpha(star_mask(size, STAR_UP, *STAR_R[0]))
    out.alpha_composite(big)
    side = 2 * int(math.ceil((STAR_R[1][0] + 1) * STAR_UP))
    cv = Image.new("RGBA", (side, side), pink + (0,))
    cv.paste(out, (int(round(side / 2 - (STAR_CENTER[0] - STAR_BOX[0]) * STAR_UP)), int(round(side / 2 - (STAR_CENTER[1] - STAR_BOX[1]) * STAR_UP))))
    return [cv.convert("RGBa").rotate(-72.0 * k / STAR_STEPS, Image.BICUBIC).convert("RGBA") for k in range(STAR_STEPS)]


def build_fx(meta):
    """-> (página, cuadros {id: [x,y,w,h,1.0,w,h]}, animaciones)"""
    E = meta["efectos"]
    parts, anims = [], {}
    for k, im in enumerate(star_frames()):
        parts.append(("estrella_%d" % k, im))
    st = parts[0][1].getchannel("A").getbbox()
    anims["sofi_estrella"] = {"frames": ["estrella_%d" % k for k in range(STAR_STEPS)], "fps": 20, "loop": True, "h": 42,
                              "scales": [round(42.0 / (st[3] - st[1]), 5)] * STAR_STEPS, "anchors": [[0.5, 0.5]] * STAR_STEPS, "use": "proyectil", "glow": "#ff6fc4"}
    done = {}
    for name, (idx, fps, h, flip, ay, glow) in FX.items():
        real = {}
        for i in idx:                                                    # tamaño real relativo: alto / escala con que el paquete lo agrandó
            m = E["fx_claw_purple_crimson_%02d" % i]
            real[i] = m["recorte"][3] / m["escala"]
        # las columnas y los remolinos crecen de verdad; la onda se iguala (el paquete la dibuja de baja a alta en 3 cuadros)
        top = max(real.values())
        sc = []
        for i in idx:
            m = E["fx_claw_purple_crimson_%02d" % i]
            x, y, w, hh = m["recorte"]
            if i not in done:
                im = Image.open(os.path.join(SRC, "fx_claw_purple_crimson_%02d.png" % i)).convert("RGBA").crop((x, y, x + w, y + hh))
                if flip:
                    im = im.transpose(Image.FLIP_LEFT_RIGHT)
                done[i] = "f%02d" % i
                parts.append((done[i], im))
            sc.append(round(h * real[i] / top / hh, 5))
        anims[name] = {"frames": [done[i] for i in idx], "fps": fps, "loop": True, "scales": sc, "anchors": [[0.5, ay]] * len(idx),
                       "use": "proyectil_suelo" if ay == 1.0 else "proyectil", "h": h, "glow": glow}
        for k, v in anims[name].items():
            if isinstance(v, list) and len(v) != len(idx):
                sys.exit("animación %s: largo distinto en %s" % (name, k))
    # página: filas de hasta 1024 px, de la más alta a la más baja
    W, pad, x, y, rowh, pos = 1024, 2, 2, 2, 0, {}
    for n, im in sorted(parts, key=lambda p: (-p[1].height, p[0])):
        if x + im.width + pad > W:
            x, y, rowh = 2, y + rowh + pad, 0
        pos[n] = (x, y, im)
        x += im.width + pad
        rowh = max(rowh, im.height)
    page = Image.new("RGBA", (W, y + rowh + pad), (0, 0, 0, 0))
    frames = {}
    for n, _ in parts:
        px, py, im = pos[n]
        page.paste(im, (px, py))
        frames[n] = [px, py, im.width, im.height, 1.0, im.width, im.height]
    return page, frames, anims


def tip(cell, top, bot, scale):
    """Punto más adelantado del dibujo entre dos filas (px de celda): (x, y) en px de la arena desde el pie."""
    a = np.array(cell)[:, :, 3] > 128
    edge = np.array([(np.nonzero(r)[0].max() + 1) if r.any() else -1 for r in a])
    edge[:top] = -1
    edge[bot:] = -1
    y = int(edge.argmax())
    return (edge[y] - CELL / 2) * scale, (y - FOOT - 1) * scale


def shot(lib, h, box, off, speed, life, dmg, **k):
    s = {"speed": speed, "life": life, "offsetX": off[0], "offsetY": off[1], "hitbox": {"w": box[0], "h": box[1]}, "damage": dmg,
         "hitstun": 18, "blockstun": 12, "hitstop": 8, "pushHit": 5, "pushBlock": 3, "chipDamage": 2, "guardType": "high", "kind": "energy",
         "anim": lib, "animH": h}
    s.update(k)
    return s


def move(clip, name, t, idx, extra, doc):
    m = {"clip": clip, "frames": {"startup": t[0], "active": t[1], "recovery": t[2]}, "activeIdx": idx, "guardType": "high", "damage": 0,
         "hitstun": 18, "blockstun": 12, "hitstop": 8, "pushHit": 5, "pushBlock": 3, "pushY": 0, "special": True, "meterCost": 0,
         "requiresTransformed": True, "noTaunt": True, "flavor": "blade", "name": name, "nameSrc": "descriptivo, PROVISIONAL (TODO: VERIFICAR con el usuario)"}
    m.update(extra)
    m["_doc"] = doc + " " + TOOL + ". Tiempos, daño y empuje: DISEÑO. TODO: VERIFICAR jugando."
    return m


def char_json(cells, rows, atlas_sha):
    c = json.load(open(CHAR, encoding="utf-8"))
    k = c["renderScale"] * X.VESTIA
    c["atlases"]["vestia_ataques"] = {
        "file": os.path.basename(ATLAS), "columns": COLS, "rows": rows, "sha256": atlas_sha, "cell": {"w": CELL, "h": CELL},
        "anchor": {"x": 0.5, "y": round((CELL - 6) / CELL, 6)},
        "source": "Seis cuadros sin usar del paquete del Modo Vestía (sources/sofi_vestia_2026-11-08/) + seis celdas ya usadas de "
                  "sofi_vestia_real.png copiadas píxel por píxel; " + TOOL + "."}
    for n, (fps, src) in CLIPS.items():
        c["clips"][n] = {"atlas": "vestia_ataques", "fps": fps, "loop": False, "frames": [CELDA[s] for s in src], "_src": src}
    M = c["moves"]
    # ---- 1) forma normal: la estrella sale de la mano (cuadro 53: brazo estirado)
    base = Image.open(BASE).convert("RGBA").crop((53 % 8 * 144, 53 // 8 * 144, 53 % 8 * 144 + 144, 53 // 8 * 144 + 144))
    a = np.array(base)[:, :, 3] > 128
    hand = max(int(np.nonzero(r)[0].max()) + 1 for r in a[56:72] if r.any())
    s0 = c["renderScale"]
    sx, sy = round((hand - 72) * s0), round((66 - 138) * s0)             # 72,138 = ancla de la celda base; fila 66 = la mano
    old = M["estrella_caramelo"]
    zarpazo = json.loads(json.dumps(M.get("zarpazo_vestia") or old))     # la versión de cuerpo a cuerpo sigue en Modo Vestía
    M["estrella_caramelo"] = {
        "clip": "atk_sp2", "frames": {"startup": 10, "active": 2, "recovery": 16}, "activeIdx": [1, 1], "hitFrames": [], "spawnFrame": 1,
        "spawns": shot("sofi_estrella", 42, (34, 34), (sx, sy), 8, 88, 20, hitstun=16),
        "guardType": "high", "damage": 0, "hitstun": 16, "blockstun": 12, "hitstop": 8, "pushHit": 5, "pushBlock": 3, "pushY": 0,
        "special": True, "meterCost": 0, "noTaunt": True, "cancelFrames": [11, 22], "cancelInto": ["super_festiva", "dm_oculto"], "cancelWindow": [1, 3],
        "name": "Estrella de caramelo", "nameSrc": "etiqueta de la fuente (candy_star)", "hitAnimVestia": "vestia_zarpazo",
        "_doc": "2026-12-22: la estrella SALE VOLANDO (antes, golpe corto de 90 px de alcance). Es la del cuadro 52, recortada; sale donde está la "
                "mano en el 53. Tiempos y daño: los de los demás proyectiles del juego (DISEÑO). " + TOOL + ". TODO: VERIFICAR jugando."}
    # ---- 2) Modo Vestía
    zarpazo.update({"clip": "atk_sp2_vestia", "requiresTransformed": True, "name": "Zarpazo", "nameSrc": "descriptivo, PROVISIONAL (TODO: VERIFICAR con el usuario)",
                    "cancelInto": ["furia_vestia", "seq_2", "dm_oculto"],
                    "_doc": "Los tiempos, la caja y el daño que tenía 'estrella_caramelo' hasta el 2026-12-22b, con su dibujo de zarpazo. " + TOOL + "."})
    M["zarpazo_vestia"] = zarpazo
    # filas de la garra en cada cuadro (por debajo de los cuernos, que también sobresalen)
    gx, gy = tip(cells["claw_attack_02"], 138, 190, k)
    ox, _ = tip(cells["transform_charge_06"], 120, CELL, k)               # donde termina el estallido del piso
    rx, _ = tip(cells["claw_special_03"], 125, 175, k)
    into = ["furia_vestia", "dm_oculto"]
    M["garra_voladora"] = move("vestia_garra", "Garra voladora", (10, 2, 16), [2, 2], {
        "hitFrames": [], "spawnFrame": 2, "cancelFrames": [11, 22], "cancelInto": into,
        "spawns": shot("vestia_garra_voladora", 50, (72, 36), (round(gx + 14), round(gy)), 9, 84, 22, hitAnim="vestia_zarpazo", pushHit=6, chipDamage=3)},
        "Ataque a distancia: la garra con estela del paquete (efecto 16, volteado hacia delante) sale del zarpazo (cuadro claw_attack_02).")
    M["embestida_bestial"] = move("vestia_embestida", "Embestida bestial", (9, 6, 20), [2, 3], {
        "damage": 26, "hitbox": {"x": 6, "y": -128, "w": 76, "h": 70}, "advance": 11, "advanceFrames": [1, 2], "hitstun": 26, "blockstun": 16,
        "hitstop": 9, "pushHit": 6, "pushBlock": 4, "pushY": -7, "knockdown": True, "cancelFrames": [10, 18], "cancelWindow": [2, 4],
        "seqNext": "seq_2", "cancelInto": ["furia_vestia", "seq_2", "dm_oculto"], "hitAnimVestia": "vestia_garras"},
        "Carrera con la estela que trae el cuadro special_motion_07 y zarpazo al llegar.")
    M["onda_garras"] = move("vestia_onda", "Onda de garras", (12, 2, 18), [1, 1], {
        "hitFrames": [], "spawnFrame": 1, "guardType": "low", "cancelFrames": [13, 24], "cancelInto": into,
        "spawns": shot("vestia_onda_garras", 78, (60, 44), (round(ox * 0.75), -22), 7, 76, 20, ground=True, guardType="low", hitAnim="vestia_barrido")},
        "Ataque a distancia BAJO: golpea el piso (transform_charge_06) y la onda corre hacia el rival (efectos 18-20).")
    M["remolino_carmesi"] = move("vestia_remolino", "Remolino carmesí", (11, 2, 18), [1, 1], {
        "hitFrames": [], "spawnFrame": 1, "cancelFrames": [12, 24], "cancelInto": into,
        "spawns": shot("vestia_remolino", 128, (62, 112), (round(rx + 6), -58), 3.6, 60, 8, ground=True, hits=3, hitEvery=8, hitSlow=0.35,
                       hitstun=20, pushHit=3, pushBlock=2, chipDamage=1, strength=2, hitAnim="vestia_cruz")},
        "Remolino lento que avanza por el piso (efectos 39-41): cubre la media distancia.")
    F = M["super_festiva"]
    F["advance"], F["advanceFrames"] = 8, [0, 1]                          # el dibujo salta hacia delante y cae en picada; antes no se movía del sitio
    F["_docAdvance"] = ("2026-12-22: avanza mientras salta (alcance 100 -> unos 250 px): apretado a media distancia fallaba siempre. DISEÑO, " + TOOL +
                        ". TODO: VERIFICAR jugando.")
    M["furia_vestia"] = {
        "clip": "atk_super_vestia", "frames": {"startup": 8, "active": 4, "recovery": 28}, "activeIdx": [2, 2], "hitFrames": [], "spawnFrame": 2,
        "spawns": shot("vestia_columna", 190, (74, 150), (round(ox * 0.75), -75), 8.5, 96, 14, ground=True, hits=4, hitEvery=7, hitSlow=0.35, hitstun=24,
                       blockstun=14, hitstop=9, pushHit=6, launcher=True, pushY=-10, strength=4, hitAnim="vestia_estallido"),
        "guardType": "high", "damage": 0, "hitstun": 24, "blockstun": 14, "hitstop": 14, "pushHit": 6, "pushBlock": 3, "pushY": 0, "invuln": True,
        "invulnFrames": F["invulnFrames"], "meterCost": 100, "cinematic": dict(F["cinematic"]), "super": True, "cancelInto": [], "requiresTransformed": True, "noTaunt": True, "flavor": "blade",
        "name": F["name"] + ": Columna", "nameSrc": "el del súper de Sofi (super_festiva) + lo que se ve; PROVISIONAL (TODO: VERIFICAR con el usuario)",
        "_doc": "Súper del Modo Vestía: golpea el piso (transform_charge_06/07) y la columna de energía recorre el piso (efectos 35-37). " + TOOL +
                ". Tiempos, daño y velocidad: DISEÑO. TODO: VERIFICAR jugando."}
    new = ["garra_voladora", "embestida_bestial", "onda_garras", "remolino_carmesi", "zarpazo_vestia", "furia_vestia"]
    luegos = {"_agarres", "_ralf"}
    for n in ("punch", "kick", "heavy_punch", "heavy_kick"):
        ci = [q for q in M[n]["cancelInto"] if q not in new]
        M[n]["cancelInto"] = [q for q in ci if not luegos & set(M[q])] + new + [q for q in ci if luegos & set(M[q])]   # tools/agarres.py y golpes_ralf.py corren después
    for n in ("embestida_cuernos", "seq_1", "seq_2", "seq_3"):
        if n in M and M[n].get("cancelInto") is not None:
            ci = [q for q in M[n]["cancelInto"] if q != "furia_vestia"]
            M[n]["cancelInto"] = ci + (["furia_vestia"] if "super_festiva" in ci else [])
    I = c["inputs"]
    normales = {g: v for g, v in (I.get("vestia") or {}).items() if g in ("crouch", "near", "forwardClose", "chain")}   # los pone tools/golpes_propios.py
    luego = {g: [x for x in (I.get("vestia") or {}).get(g, []) if "_agarres" in x or "_ralf" in x] for g in ("specials", "supers")}   # tools/agarres.py y golpes_ralf.py
    I["vestia"] = {
        "specials": [{"motion": "qcf", "button": "punch", "move": "garra_voladora"}, {"motion": "qcf", "button": "kick", "move": "embestida_bestial"},
                     {"motion": "qcb", "button": "punch", "move": "onda_garras"}, {"motion": "qcb", "button": "kick", "move": "remolino_carmesi"},
                     {"motion": "dp", "button": "punch", "move": "zarpazo_vestia"}, {"motion": "dp", "button": "kick", "move": "embestida_cuernos"},
                     {"motion": "hcb", "button": "punch", "move": "seq_1"}] + luego["specials"],
        "supers": [{"motion": "qcf2", "button": "punch", "move": "furia_vestia"}] + luego["supers"], **normales}
    A = c["autoTransform"]
    A["charges"] = 1
    A["_docCharges"] = ("2026-12-22: al transformarse sola gana 1 carga (la barra solo se llena pegando, y a media vida casi nunca quedaba una: no podía "
                        "usar ninguno de sus ataques nuevos). DISEÑO; con 0 no gana nada.")
    return c


def main():
    check = "--check" in sys.argv
    meta = json.load(open(os.path.join(SRC, "cuadros.json"), encoding="utf-8"))
    atlas, cells, rows = build_body(meta["cuadros"])
    page, frames, anims = build_fx(meta)
    ok, out = True, []

    def image(path, im, **kw):
        nonlocal ok
        if os.path.exists(path):
            o = Image.open(path).convert("RGBA")
            if o.size == im.size and np.array_equal(np.where(np.array(o)[:, :, 3:] > 0, np.array(o), 0), np.where(np.array(im)[:, :, 3:] > 0, np.array(im), 0)):
                return
        ok = False
        out.append(os.path.relpath(path, ROOT))
        if not check:
            im.save(path, **kw)

    image(ATLAS, atlas, optimize=True)
    image(FXPAGE, page, lossless=True, quality=100, method=6, exact=False)
    L = json.load(open(FXLIB, encoding="utf-8"))
    L["libs"]["sofi_ataques_fx"] = {
        "image": FXPAGE_REL, "runtime": True, "size": list(page.size),
        "source": "estrella: assets/combat/sofi/sofi_atlas.png, cuadro 52 (arte del usuario); lo demás: diez efectos de POCHECHE_FX_PURPURA_CARMESI "
                  "(sources/sofi_vestia_2026-11-08/, mismo ZIP que el Modo Vestía)",
        "owner": "sofi", "confidence": "CONFIRMADO",
        "evidence": "Los trae el propio arte de Sofi. Recortados y escalados por " + TOOL + "; nada dibujado de nuevo.", "frames": frames}
    for n, d in anims.items():
        L["anims"][n] = dict([("lib", "sofi_ataques_fx")] + list(d.items()))
    c = char_json(cells, rows, X.sha(ATLAS) if os.path.exists(ATLAS) else "")
    for path, text in ((FXLIB, json.dumps(L, ensure_ascii=False, indent=1)), (CHAR, json.dumps(c, ensure_ascii=False, indent=2))):
        raw = open(path, encoding="utf-8").read()
        text += "\n" if raw.endswith("\n") else ""
        if text != raw:
            ok = False
            out.append(os.path.relpath(path, ROOT))
            if not check:
                open(path, "w", encoding="utf-8").write(text)
    if check:
        print("OK: arte y datos al día" if ok else "FALLA: cambiarían " + ", ".join(out))
        sys.exit(0 if ok else 1)
    print("escrito: " + (", ".join(out) or "nada (ya estaba al día)"))
    for n in ("estrella_caramelo", "garra_voladora", "onda_garras", "remolino_carmesi", "furia_vestia"):
        s = c["moves"][n]["spawns"]
        print("  %-18s sale en x=%d y=%d" % (n, s["offsetX"], s["offsetY"]))


if __name__ == "__main__":
    main()
