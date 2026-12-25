#!/usr/bin/env python3
"""Suelta los proyectiles que el arte YA dibuja en la mano. Idempotente. Uso (desde la raíz; Pillow y numpy):
    python3 -I tools/soltar_proyectiles.py [--check]

Pedido del usuario (2026-12-22): "No arroja ataques a distancia i tampoco realista ataques especiales". Revisados los 41 luchadores,
25 no lanzaban nada, y siete de ellos tenían un golpe que en sus propios datos se llama "Proyectil": la bola se quedaba pegada a la
mano y el golpe alcanzaba lo que el brazo. Este script:
 1) recorta esa bola del cuadro del propio luchador (hoja nueva assets/fx/proyectiles_arte.webp) y arma el cuerpo SIN bola para después
    de soltarla (hoja nueva <id>_lanza.png), así nunca se ve dos veces;
 2) cambia el golpe de sus datos por un proyectil de verdad que nace justo donde la bola está dibujada;
 3) para los que no tienen la bola en el cuerpo pero sí un efecto propio sin soltar (Warriza Wasa, Wasita, Don Garras) o de la
    librería sin uso (Wasirris: azul_proyectil), lanza ese efecto.
Los trajes oscuros de Gasu, Omar y Chimuelo lanzan la bola de SU dibujo (fxAlias en su char.json: solo cambia el dibujo; los golpes
siguen siendo idénticos a los del personaje, como exige tools/trajes_test.mjs).

Nada se dibuja de nuevo. Lo que falta de una bola porque lo tapaba la mano se completa con la misma bola girada media vuelta.
Tiempos, daño y velocidad: la clase de los proyectiles que ya había (DISEÑO). TODO: VERIFICAR jugando.
"""
import hashlib
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
TOOL = "tools/soltar_proyectiles.py"
C = "assets/combat/"
FXLIB = os.path.join(ROOT, "data/fx_library.json")
PAGE_REL = "assets/fx/proyectiles_arte.webp"
LIB = "proyectiles_arte"

# ---------------------------------------------------------------- máscaras (px de la celda, medidas con zoom sobre cada cuadro)
MANO_MARTA = [(150, 150), (176, 170), (183, 181), (192, 184), (197, 189), (203, 187), (207, 184), (213, 184), (214, 188), (210, 191), (208, 194),
              (209, 197), (214, 197.5), (218, 195.5), (224, 192.5), (228, 194.5), (229, 199), (227, 204.5), (222, 207.5), (215, 209), (206, 210), (183, 207), (150, 207)]
def arco(cx, cy, rx, ry, a0, a1, n=24):
    """Puntos de una elipse (grados, 0 = derecha, sentido del reloj en pantalla)."""
    return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + ry * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


# bola: carpeta, clip y posición del cuadro de donde sale; dentro = contorno; fuera = lo que se descarta (mano); rampa = tramo de x donde
# la cola se desvanece; centro = eje de giro / de media vuelta; giro = rotación fija; anim = cómo se mueve en vuelo
BOLAS = {
    "gasu_harlequin_bola": dict(de=("gasu_harlequin", "aabbc_especial1", 2), rampa=(146, 153), anim="llama", h=34, glow="#ff8a1f",
        dentro=[(146, 95), (149, 92), (150, 85.5), (158, 84), (166, 81), (178, 79), (193, 88), (193, 112), (166, 112), (154, 106), (149, 102), (146, 98)]),
    "gasu_harlequin_oscuro_bola": dict(de=("gasu_harlequin_oscuro", "aabbc_especial1", 1), giro=90, anim="llama", h=34, alto=37, glow="#3fe07a", centro=(104, 63), media=18.5,
        dentro=[(86, 26), (112, 26), (124, 50), (124, 84), (86, 84), (86, 69.5), (92, 69.5), (92, 56), (86, 56)]),
    "luchador_v2_bola": dict(de=("luchador_v2", "aabbc_especial1", 2), rampa=(107, 114), anim="llama", h=36, glow="#ff9a1f",
        dentro=[(107, 104), (111, 101), (111, 97), (113, 95), (118, 90), (121, 85), (126, 85), (140, 86), (151, 95), (152, 110), (140, 121), (124, 121), (115, 116), (109, 109), (107, 107)]),
    "luchador_v2_oscuro_bola": dict(de=("luchador_v2_oscuro", "aabbc_especial1", 1), centro=(130, 67.5), anim="gira4", h=36, alto=43, glow="#9a6bff", media=True,
        dentro=[(103, 36), (158, 36), (158, 95), (103, 95)], fuera=[(80, 61), (119, 61), (121, 66), (121, 76), (118, 81), (80, 81)]),
    # la de El Aedillo se voltea: el dibujo la tiene reventando hacia delante; en vuelo, las llamas quedan atrás y la cara redonda al frente
    "el_aedillo_bola": dict(de=("el_aedillo", "aabbc_especial1", 3), anim="llama", h=46, glow="#ff9a1f", voltear=True,
        dentro=arco(262, 207, 35, 33, 80, 280) + [(272, 166), (283, 164), (300, 176), (326, 196), (326, 214), (310, 236), (272, 248)]),
    "marta_tere_bola": dict(de=("marta_tere", "atk_especial1", 2), centro=(223.5, 185), anim="gira8", h=44, glow="#e0407f", media=True,
        dentro=[(186, 140), (258, 140), (258, 224), (204, 224), (204, 206), (199, 186), (186, 172)], fuera=MANO_MARTA),
    "chimuelo_bola": dict(de=("chimuelo", "atk_especial1", 2), rampa=(170, 187), anim="llama", h=37, glow="#ff9a1f",
        dentro=[(169, 163), (180, 156), (186, 151), (200, 141), (208, 135), (222, 138), (240, 143), (254, 155), (254, 172), (242, 183), (225, 191), (208, 189), (196, 182), (184, 178), (173, 176), (169, 171)]),
    "chimuelo_oscuro_bola": dict(de=("chimuelo_oscuro", "atk_especial1", 1), anim="llama", h=37, alto=31, glow="#ff9a1f",
        dentro=[(161.6, 128), (222, 128), (222, 168), (161.6, 168)]),
    "el_dengue_bola": dict(de=("el_dengue", "atk_especial1", 0), rampa=(144, 151), anim="llama", h=38, glow="#4fb4ff",
        dentro=[(144, 126), (145, 113), (152, 108), (176, 107), (190, 114), (192, 130), (188, 143), (178, 154), (160, 158), (150, 146), (144, 141)]),
    "el_prisionero_bola": dict(de=("el_prisionero", "atk_especial1", 1), centro=(218, 194.5), anim="gira4", h=42, glow="#2fd08a",
        dentro=[(188, 160), (252, 160), (252, 224), (188, 224)]),
    "diego_cancha_balon": dict(de=("diego_cancha", "special_punch_1", 1), centro=(184.5, 109.5), anim="gira4", h=36, glow="#c07bff",
        dentro=arco(184.5, 109.5, 21, 21, 0, 360)),
    "calavera_media_luna": dict(de=("calavera", "calavera_zarpazo", 3), anim="late", h=118, glow="#ff3f6f",
        dentro=[(90, 5), (118, 7), (160, 27), (183, 60), (185, 100), (178, 125), (170.5, 125), (166.5, 113), (159, 105), (150, 98), (140, 97), (138.5, 60), (126, 40), (108, 23), (90, 14)]),
}
# Los que YA lanzaban pero solo se veía una mancha de luz (sin dibujo): solo se les pone el dibujo; el golpe no cambia.
#   Cachorro: la onda azul que su propio dibujo lleva en el puño (cuadro 6) y la hoja de luz de su golpe al piso (cuadro 121).
BOLAS.update({
    "personaje_08_onda": dict(de=("personaje_08", "special_punch_1", 6), anim="late", h=60, glow="#5b9bff", azul=True,
        dentro=[(70, 28), (84, 28), (98, 40), (106, 56), (104, 72), (94, 84), (74, 86), (74, 78), (86, 73), (92.5, 66), (93.5, 60), (92.5, 55), (86, 50), (74, 44)]),
    "personaje_08_hoja": dict(de=("personaje_08", "seismic_strike", 4), anim="late", h=64, glow="#5b9bff", azul=True, pie=True,
        dentro=[(56, 43), (62, 43), (74, 58), (84, 74), (90, 92), (90, 106), (86, 120), (63, 120), (65, 104), (69, 93), (74, 89), (74, 80), (66, 72), (60, 60)]),
})
#   Semillas: su golpe se llama "Cometa" y no trae dibujo; usa el cometa de la librería (azul_proyectil, de Wasirris) con el rojo y el azul cambiados.
COMETA = dict(nombre="semillas_cometa", de="azul_proyectil", h=48, glow="#ff8a1f")
SOLO_DIBUJO = {"personaje_08": {"fireball": "personaje_08_onda", "seismic": "personaje_08_hoja"}, "semillas": {"flying_special": "semillas_cometa"},
               "cartel": {"especial_rafaga": ("esp_cartel_proyectil", 26)}}   # sus tres balas ya eran suyas, pero de 22x16 px: casi no se veían (su caja mide 24x20)
# animaciones que reutilizan un efecto que el luchador ya tenía en la librería (mismos píxeles; solo late al volar)
EFECTOS = {
    "warriza_wasa_anillo": dict(de="warriza_wasa_fx_energy_loop", h=60, glow="#ffc04a"),
    "wasita_aspa": dict(de="wasita_fx_slash", h=66, glow="#ffc04a"),        # su anillo de carga es casi negro: volando no se veía
    "don_garras_zarpa": dict(de="don_garras_fx_slash", h=84, glow="#ffb040"),
}
CAJA = {"y": (1, 1.04, 1, 0.96)}      # latido de tamaño de los que solo traen un cuadro

# ---------------------------------------------------------------- cuerpos sin la bola: carpeta -> (clip fuente, cuadros del clip nuevo)
# cada cuadro: posición en el clip fuente, o (posición, zona que se borra[, zona que se conserva])
def caja(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


SIN = {
    "gasu_harlequin": ("aabbc_especial1", [0, 1, (2, [(149.6, 76), (149.6, 93), (141, 94), (140, 98.5), (148.5, 98.8), (149.6, 104), (149.6, 114), (193, 114), (193, 76)])]),
    "gasu_harlequin_oscuro": ("aabbc_especial1", [0, 1, (2, caja(106, 28, 140, 58))]),
    "luchador_v2": ("aabbc_especial1", [0, 1, (2, [(100, 84), (100, 95), (110.6, 95.5), (110.6, 101), (106, 102.5), (106, 107), (109, 108.5), (110, 124), (155, 124), (155, 84)])]),
    "luchador_v2_oscuro": ("aabbc_especial1", [0, 1, (1, caja(100, 32, 162, 98), [(80, 61), (117.5, 61), (119, 66), (119, 74), (116, 76), (80, 76)])]),
    "el_aedillo": ("aabbc_especial1", [0, (2, [(114, 150), (114, 175), (123, 176), (134.5, 176), (135.5, 186), (133.5, 190), (131.5, 195), (128, 199), (131, 204), (136, 214), (196, 214), (196, 130), (138, 130), (120, 142)])]),
    "marta_tere": ("atk_especial1", [0, 1, (2, caja(184, 136, 262, 228), MANO_MARTA)]),
    "chimuelo": ("atk_especial1", [0, 1, (2, [(183, 132), (183, 157), (176, 159), (171, 163), (170, 171), (172, 178), (184, 192), (258, 192), (258, 132)])]),
    "chimuelo_oscuro": ("atk_especial1", [0, (1, caja(160.6, 124, 230, 172)), 3]),
    "el_prisionero": ("atk_especial1", [0, (1, caja(187, 156, 258, 228))]),
    "calavera": ("calavera_zarpazo", [0, 1, 2, (3, [(88, 3), (118, 5), (162, 25), (185, 58), (187, 102), (180, 127), (170.5, 127), (166.5, 113), (159, 105), (150, 98), (140, 97), (138, 60), (125, 40), (107, 24), (88, 16)]), 4]),
}
# ---------------------------------------------------------------- golpes: id -> datos. orden = cuadros de la hoja nueva (o del atlas original)
# punto = centro de la bola al nacer, en px de la celda del cuadro en que sale (se convierte con el ancla y la escala del luchador).
# El borde de abajo de la caja queda siempre por debajo de 96 px (alto de un rival agachado): agacharse no basta para esquivarla.
CLASE = dict(t=(10, 2, 16), dano=20, vel=8, vida=86)
GOLPES = {
    "gasu_harlequin": dict(m="proyectil_fuego", orden=[0, 1, 2, 2], sale=2, punto=(169, 96), caja=(48, 30), bola="gasu_harlequin_bola", chispa="explosion_fuego", trajes=["gasu_harlequin_oscuro"]),
    "luchador_v2": dict(m="proyectil_fuego", orden=[0, 1, 2, 2], sale=2, punto=(130, 103), caja=(42, 32), bola="luchador_v2_bola", chispa="explosion_fuego", trajes=["luchador_v2_oscuro"]),
    "el_aedillo": dict(m="proyectil_fuego", orden=[0, 0, 1, 1], sale=2, punto=(181, 173), caja=(54, 38), bola="el_aedillo_bola", chispa="explosion_fuego"),
    "marta_tere": dict(m="proyectil", orden=[0, 1, 2, 2], sale=2, punto=(223.5, 185), caja=(38, 38), bola="marta_tere_bola"),
    "chimuelo": dict(m="proyectil", orden=[0, 1, 2, 2], sale=2, punto=(212, 163), caja=(50, 32), bola="chimuelo_bola", chispa="explosion_fuego", trajes=["chimuelo_oscuro"],
                     orden_traje={"chimuelo_oscuro": [0, 0, 1, 2]}),
    "el_dengue": dict(m="proyectil", clip=("atk_especial1", [0, 0, 1, 1]), sale=2, punto=(186, 172), caja=(34, 34), bola="el_dengue_bola"),
    "el_prisionero": dict(m="proyectil", orden=[0, 0, 1, 1], sale=2, punto=(218, 194.5), caja=(38, 38), bola="el_prisionero_bola", tipo="heavy"),
    "diego_cancha": dict(m="tiro_libre", clip=("special_punch_1", [0, 1, 2, 0]), sale=2, punto=(202, 105), caja=(32, 32), bola="diego_cancha_balon",
                         doc="Tiro libre de basquetbol: el balón que el cuadro 73 dibuja en el aire sale de la mano en el 74."),
    "wasirris": dict(m="pulso_analitico", clip=("special_punch_1", [1, 4, 3, 3]), sale=2, punto=(300, 98), caja=(56, 32), bola="azul_proyectil", alto=42, chispa="azul_explosion",
                     doc="Pulso Analítico: enciende la mano (cuadro 76), empuja la palma (75) y sale el proyectil azul de su mismo juego de efectos (azul_proyectil, sin usar hasta hoy)."),
    "warriza_wasa": dict(m="palma_energia", clip=("atk_sp1", [0, 0, 1, 3]), sale=2, punto=(262, 141), caja=(44, 56), bola="warriza_wasa_anillo", chispa="warriza_wasa_fx_burst",
                         doc="El anillo de energía que tenía pegado a la palma sale volando."),
    "wasita": dict(m="palma_energia", clip=("atk_sp1", [0, 1, 2, 4]), sale=2, punto=(276, 124), caja=(44, 56), bola="wasita_aspa", chispa="wasita_fx_burst",
                   doc="Las palmas sueltan el aspa dorada de su propia hoja de efectos (solo acompañaba a otros golpes)."),
    "calavera": dict(m="fireball", orden=[0, 1, 2, 3, 4], sale=3, punto=(150, 65), caja=(46, 100), bola="calavera_media_luna", vel=8.5, vida=80, suena="blade",
                     doc="Doble zarpazo carmesí: levanta la garra (cuadro 2) y la media luna del segundo zarpazo SALE VOLANDO (antes se quedaba en la mano). De cerca nace encima del rival: también conecta pegados."),
}
# golpe NUEVO (no lo traía): Don Garras. Pose suya (puño fuerte) + zarpa de su hoja de efectos.
NUEVOS = {
    "don_garras": dict(m="zarpa_volante", nombre="Zarpa volante", clip=("atk_heavy", [0, 1, 1, 2]), sale=1, punto=(262, 140), caja=(48, 62), bola="don_garras_zarpa", chispa="don_garras_fx_burst", suena="blade",
                       motion="qcf", boton="punch", antes="uppercut", cancela=["super", "dm_oculto"],
                       doc="GOLPE NUEVO, nombre provisional: su puño fuerte (cuadro 22) suelta la zarpa dorada de su hoja de efectos, que solo acompañaba al gancho."),
}


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def char_path(d):
    return os.path.join(ROOT, C, d, d + ".char.json")


_c, _im = {}, {}


def char(d):
    if d not in _c:
        _c[d] = json.load(open(char_path(d), encoding="utf-8"))
    return _c[d]


def atlas_of(d, name):
    A = char(d)["atlases"][name]
    f = os.path.normpath(os.path.join(ROOT, C, d, A["file"]))
    if f not in _im:
        _im[f] = Image.open(f).convert("RGBA")
    cell = A.get("cell") or char(d)["frameSize"]
    return A, _im[f], cell["w"], cell["h"], A.get("columns") or _im[f].width // cell["w"]


def cell(d, clip, i):
    cl = char(d)["clips"][clip]
    _, im, w, h, n = atlas_of(d, cl["atlas"])
    k = cl["frames"][i]
    return im.crop((k % n * w, k // n * h, k % n * w + w, k // n * h + h))


def anchor(d, clip):
    c = char(d)
    a = c["atlases"][c["clips"][clip]["atlas"]].get("anchor") or c["anchor"]
    _, _, w, h, _ = atlas_of(d, c["clips"][clip]["atlas"])
    return a["x"] * w, a["y"] * h


def mask(size, pts, q=4):
    m = Image.new("L", (size[0] * q, size[1] * q), 0)
    ImageDraw.Draw(m).polygon([(x * q, y * q) for x, y in pts], fill=255)
    return np.array(m.resize(size, Image.BOX)).astype(np.float64) / 255


def drop_specks(a, least):
    """Borra las motas sueltas (grupos de menos de `least` px)."""
    solid, seen = a[:, :, 3] > 24, np.zeros(a.shape[:2], bool)
    H, W = solid.shape
    for y0, x0 in zip(*np.nonzero(solid)):
        if seen[y0, x0]:
            continue
        stack, comp = [(y0, x0)], []
        seen[y0, x0] = True
        while stack:
            y, x = stack.pop()
            comp.append((y, x))
            for yy in range(max(0, y - 1), min(H, y + 2)):
                for xx in range(max(0, x - 1), min(W, x + 2)):
                    if solid[yy, xx] and not seen[yy, xx]:
                        seen[yy, xx] = True
                        stack.append((yy, xx))
        if len(comp) < least:
            for y, x in comp:
                a[y, x] = 0
    a[a[:, :, 3] <= 24] = 0
    return a


def fill_holes(a, most=60):
    """Tapa los agujeritos del recorte de origen (huecos cerrados de menos de `most` px) con el color de alrededor."""
    empty, seen = a[:, :, 3] < 128, np.zeros(a.shape[:2], bool)
    H, W = empty.shape
    for y0, x0 in zip(*np.nonzero(empty)):
        if seen[y0, x0]:
            continue
        stack, comp, edge = [(y0, x0)], [], False
        seen[y0, x0] = True
        while stack:
            y, x = stack.pop()
            comp.append((y, x))
            edge = edge or y in (0, H - 1) or x in (0, W - 1)
            for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= yy < H and 0 <= xx < W and empty[yy, xx] and not seen[yy, xx]:
                    seen[yy, xx] = True
                    stack.append((yy, xx))
        if edge or len(comp) > most:
            continue
        left = set(comp)
        while left:
            ring = []
            for y, x in left:
                n = [a[yy, xx, :3] for yy in range(y - 1, y + 2) for xx in range(x - 1, x + 2) if (yy, xx) not in left]
                if n:
                    ring.append((y, x, np.mean(n, axis=0)))
            for y, x, v in ring:
                a[y, x] = [v[0], v[1], v[2], 255]
                left.discard((y, x))
    return a


def turn(im, deg):
    """Gira alrededor del centro del lienzo (cuadrado). Los cuartos de vuelta son exactos; los demás, bicúbicos con alfa premultiplicado."""
    q = {90: Image.ROTATE_90, 180: Image.ROTATE_180, 270: Image.ROTATE_270}
    if deg % 360 == 0:
        return im.copy()
    return im.transpose(q[deg % 360]) if deg % 360 in q else im.convert("RGBa").rotate(deg, Image.BICUBIC).convert("RGBA")


def ball(spec):
    d, clip, i = spec["de"]
    a = np.array(cell(d, clip, i)).astype(np.float64)
    k = mask((a.shape[1], a.shape[0]), spec["dentro"])
    if "fuera" in spec:
        k *= 1 - mask((a.shape[1], a.shape[0]), spec["fuera"])
    if "rampa" in spec:
        x0, x1 = spec["rampa"]
        k *= np.clip((np.arange(a.shape[1]) + 0.5 - x0) / (x1 - x0), 0, 1)[None, :]
    if spec.get("azul"):                        # solo la luz: azul o blanco azulado (fuera piel, guante, piedras y ropa)
        r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
        k *= ((b > r + 10) & (b >= g - 2)) | ((np.minimum(np.minimum(r, g), b) > 200) & (b >= r - 6))
    a[:, :, 3] = np.round(a[:, :, 3] * k)
    a = drop_specks(a, 7)
    if spec["anim"] == "llama":
        a = fill_holes(a)
    ys, xs = np.nonzero(a[:, :, 3])
    cx, cy = spec.get("centro") or ((xs.min() + xs.max() + 1) / 2, (ys.min() + ys.max() + 1) / 2)
    r = int(math.ceil(max(cx - xs.min(), xs.max() + 1 - cx, cy - ys.min(), ys.max() + 1 - cy))) + 1
    if "centro" in spec:
        r = int(math.ceil(max(np.hypot(xs + 0.5 - cx, ys + 0.5 - cy)))) + 1
    im = Image.new("RGBA", (2 * r, 2 * r), (0, 0, 0, 0))
    im.paste(Image.fromarray(a.astype(np.uint8), "RGBA"), (int(round(r - cx)), int(round(r - cy))))
    if spec.get("media"):                       # lo que tapaba la mano: la misma bola girada media vuelta, por debajo (con número: solo hasta ese radio)
        base = turn(im, 180)
        if spec["media"] is not True:
            b = np.array(base).astype(np.float64)
            b[:, :, 3] *= mask((2 * r, 2 * r), arco(r, r, spec["media"], spec["media"], 0, 360))
            base = Image.fromarray(b.astype(np.uint8), "RGBA")
        base.alpha_composite(im)
        im = base
    im = turn(im, spec.get("giro", 0))
    if spec.get("voltear"):
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    if spec["anim"] in ("gira4", "gira8"):
        n = int(spec["anim"][4:])
        return [turn(im, 360 - 360 * j // n) for j in range(n)], im.getchannel("A").getbbox(), True
    x0, y0, x1, y1 = im.getchannel("A").getbbox()
    im = im.crop((x0, y0, x1, y1))
    return ([im, im.transpose(Image.FLIP_TOP_BOTTOM)] if spec["anim"] == "llama" else [im]), (0, 0, im.width, im.height), False


def build_page(L):
    parts, anims = [], {}
    for name, spec in BOLAS.items():
        ims, bb, spins = ball(spec)
        alto = bb[3] - bb[1]
        sc = spec["h"] / float(spec.get("alto") or alto)
        ids = []
        for j, im in enumerate(ims):
            ids.append("%s_%d" % (name, j))
            parts.append((ids[-1], im))
        beat = [1.0] * len(ids)
        if spec["anim"] == "late":
            ids, beat = ids * 4, list(CAJA["y"])
        anims[name] = {"lib": LIB, "frames": ids, "fps": {"llama": 14, "gira4": 10, "gira8": 18, "late": 12}[spec["anim"]], "loop": True, "h": spec["h"],
                       "scales": [round(sc * b, 5) for b in beat], "anchors": [[0.5, 0.78 if spec.get("pie") else 0.5]] * len(ids), "use": "proyectil", "glow": spec["glow"]}
    o = L["anims"][COMETA["de"]]
    src = Image.open(os.path.join(ROOT, L["libs"][o["lib"]]["image"])).convert("RGBA")
    for j, f in enumerate(o["frames"]):
        r = L["libs"][o["lib"]]["frames"][f]
        c = src.crop((r[0], r[1], r[0] + r[2], r[1] + r[3])).split()
        parts.append(("%s_%d" % (COMETA["nombre"], j), Image.merge("RGBA", (c[2], c[1], c[0], c[3]))))
    k = COMETA["h"] / float(o["h"])
    anims[COMETA["nombre"]] = {"lib": LIB, "frames": ["%s_%d" % (COMETA["nombre"], j) for j in range(len(o["frames"]))], "fps": o["fps"], "loop": True, "h": COMETA["h"],
                               "scales": [round(x * k, 5) for x in o["scales"]], "anchors": o["anchors"], "use": "proyectil", "glow": COMETA["glow"]}
    for name, spec in EFECTOS.items():
        o = L["anims"][spec["de"]]
        r = L["libs"][o["lib"]]["frames"][o["frames"][0]]
        sc = spec["h"] / float(r[3])
        anims[name] = {"lib": o["lib"], "frames": [o["frames"][0]] * 4, "fps": 12, "loop": True, "h": spec["h"], "scales": [round(sc * b, 5) for b in CAJA["y"]],
                       "anchors": [[0.5, 0.5]] * 4, "use": "proyectil", "glow": spec["glow"]}
    W, x, y, rowh, pos = 512, 2, 2, 0, {}
    for n, im in sorted(parts, key=lambda p: (-p[1].height, p[0])):
        if x + im.width + 2 > W:
            x, y, rowh = 2, y + rowh + 2, 0
        pos[n] = (x, y, im)
        x += im.width + 2
        rowh = max(rowh, im.height)
    page, frames = Image.new("RGBA", (W, y + rowh + 2), (0, 0, 0, 0)), {}
    for n, _ in parts:
        px, py, im = pos[n]
        page.paste(im, (px, py))
        frames[n] = [px, py, im.width, im.height, 1.0, im.width, im.height]
    return page, frames, anims


def build_body(d):
    clip, items = SIN[d]
    cells = []
    for it in items:
        i, zona, deja = (it, None, None) if isinstance(it, int) else (it + (None, None))[:3]
        a = np.array(cell(d, clip, i)).astype(np.float64)
        if zona:
            size = (a.shape[1], a.shape[0])
            k = mask(size, zona) * (1 - mask(size, deja) if deja else 1)
            a[:, :, 3] = np.round(a[:, :, 3] * (1 - k))
            a = drop_specks(a, 14)
        cells.append(Image.fromarray(a.astype(np.uint8), "RGBA"))
    w, h = cells[0].size
    n = min(3, len(cells))
    at = Image.new("RGBA", (n * w, -(-len(cells) // n) * h), (0, 0, 0, 0))
    for i, im in enumerate(cells):
        at.paste(im, (i % n * w, i // n * h))
    return at, n, -(-len(cells) // n), (w, h)


def limpio(m):
    """Lo que un golpe conserva al volverse proyectil (nombre, de dónde salió, a qué se cancela)."""
    return {k: m[k] for k in ("name", "nameSrc", "seqNext") if k in m}


def move_of(d, g, base):
    c = char(d)
    s = c["renderScale"]
    src = g["clip"][0] if "clip" in g else SIN[d][0]
    ax, ay = anchor(d, src)
    ox, oy = round((g["punto"][0] - ax) * s), round((g["punto"][1] - ay) * s)
    t = g.get("t", CLASE["t"])
    dano, sale = g.get("dano", CLASE["dano"]), g["sale"]
    m = limpio(base)
    cancel = list(g.get("cancela") or base.get("cancelInto") or [])
    alto = g.get("alto") or (BOLAS.get(g["bola"]) or EFECTOS.get(g["bola"]))["h"]
    m.update({
        "clip": "lanza", "frames": {"startup": t[0], "active": t[1], "recovery": t[2]}, "activeIdx": [sale, sale],
        "hitFrames": [], "spawnFrame": sale,
        "spawns": {"speed": g.get("vel", CLASE["vel"]), "life": g.get("vida", CLASE["vida"]), "offsetX": ox, "offsetY": oy, "hitbox": {"w": g["caja"][0], "h": g["caja"][1]},
                   "damage": dano, "hitstun": 17, "blockstun": 12, "hitstop": 8, "pushHit": 5, "pushBlock": 3, "chipDamage": 2, "guardType": "high",
                   "kind": g.get("tipo", "energy"), "anim": g["bola"], "animH": alto},
        "guardType": "high", "damage": 0, "hitstun": 17, "blockstun": 12, "hitstop": 8, "pushHit": 5, "pushBlock": 3, "pushY": 0, "special": True, "meterCost": 0,
        "noTaunt": True, "cancelFrames": [t[0] + 1, t[0] + t[1] + 10], "cancelWindow": [sale, len(g["clip"][1] if "clip" in g else g["orden"]) - 1], "cancelInto": cancel})
    if g.get("chispa"):
        m["spawns"]["hitAnim"] = g["chispa"]
    if g.get("suena"):
        m["flavor"] = g["suena"]
    m["_antes"] = base.get("_antes") or ("hasta el 2026-12-22b: golpe de cerca, caja %s, daño %s, clip %s" % (json.dumps(base.get("hitbox")), base.get("damage"), base.get("clip")))
    m["_doc"] = (g.get("doc") or "La bola que ya estaba dibujada en la mano SALE VOLANDO (antes se quedaba pegada al brazo).") + " " + TOOL + ". Tiempos, daño y velocidad: DISEÑO. TODO: VERIFICAR jugando."
    return m


def set_clip(d, g):
    """Clip `lanza` del luchador (o de su traje), con hoja propia si hubo que borrar la bola."""
    c = char(d)
    old = c["clips"].get("lanza")
    if d in SIN:
        orden = (g.get("orden_traje") or {}).get(d) or g["orden"]
        src = c["clips"][SIN[d][0]]
        A, _, w, h, _ = atlas_of(d, src["atlas"])
        at, n, rows, _ = build_body(d)
        rel = d + "_lanza.png"
        clip = {"atlas": "lanza", "fps": 12, "loop": False, "frames": orden}
        c["atlases"]["lanza"] = {"file": rel, "columns": n, "rows": rows, "cell": {"w": w, "h": h}, "anchor": A.get("anchor") or c["anchor"], "sha256": "",
                                 "source": "cuadros de %s copiados; en el que suelta, sin la bola; %s" % (A["file"], TOOL)}
        return at, os.path.join(ROOT, C, d, rel), clip, old
    name, orden = g["clip"]
    src = c["clips"][name]
    return None, None, {"atlas": src["atlas"], "fps": 12, "loop": False, "frames": [src["frames"][i] for i in orden]}, old


def main():
    check, ok, out = "--check" in sys.argv, True, []

    def same_img(path, im):
        if not os.path.exists(path):
            return False
        o = np.array(Image.open(path).convert("RGBA"))
        n = np.array(im)
        return o.shape == n.shape and np.array_equal(np.where(o[:, :, 3:] > 0, o, 0), np.where(n[:, :, 3:] > 0, n, 0))

    def image(path, im, **kw):
        nonlocal ok
        if same_img(path, im):
            return
        ok = False
        out.append(os.path.relpath(path, ROOT))
        if not check:
            im.save(path, **kw)

    def text(path, obj, indent):
        nonlocal ok
        raw = open(path, encoding="utf-8").read()
        new = json.dumps(obj, ensure_ascii=False, indent=indent) + ("\n" if raw.endswith("\n") else "")
        if new != raw:
            ok = False
            out.append(os.path.relpath(path, ROOT))
            if not check:
                open(path, "w", encoding="utf-8").write(new)

    L = json.load(open(FXLIB, encoding="utf-8"))
    page, frames, anims = build_page(L)
    image(os.path.join(ROOT, PAGE_REL), page, lossless=True, quality=100, method=6, exact=False)
    L["libs"][LIB] = {"image": PAGE_REL, "runtime": True, "size": list(page.size), "source": "recortes de los cuadros de cada luchador (assets/combat/<id>/), arte del usuario; " + TOOL,
                      "owner": "varios", "confidence": "CONFIRMADO", "evidence": "Cada bola es la que su propio dibujo lleva en la mano. Nada dibujado de nuevo; lo que tapaba la mano se completa con la misma bola girada.",
                      "frames": frames}
    for k in [k for k, a in L["anims"].items() if a.get("use") == "proyectil" and k not in anims and (a["lib"] == LIB or k in ("wasita_anillo",))]:
        del L["anims"][k]                       # restos de una versión anterior de este script
    L["anims"].update(anims)
    text(FXLIB, L, 1)

    for d, g in list(GOLPES.items()) + list(NUEVOS.items()):
        c = char(d)
        M = c["moves"]
        base = M.get(g["m"]) or {}
        if d in NUEVOS:
            base = {"name": g["nombre"], "nameSrc": "descriptivo, PROVISIONAL (TODO: VERIFICAR con el usuario)", "_antes": "no existía"}
        M[g["m"]] = move_of(d, g, base)
        if d in NUEVOS:
            S = c["inputs"]["specials"]
            S[:] = [s for s in S if s["move"] != g["m"]]
            i = next((i for i, s in enumerate(S) if "_agarres" in s or "_ralf" in s), len(S))   # antes de lo que ponen agarres.py y golpes_ralf.py
            S.insert(i, {"motion": g["motion"], "button": g["boton"], "move": g["m"]})
            for k in ("punch", "kick", "heavy_punch", "heavy_kick"):
                L0 = M[k]["cancelInto"]
                if g["m"] not in L0:
                    L0.insert(L0.index(g["antes"]) + 1, g["m"])
        for dd in [d] + g.get("trajes", []):
            t = char(dd)
            at, path, clip, _ = set_clip(dd, g)
            t["clips"]["lanza"] = dict(clip, _doc="lanza su proyectil: " + TOOL)
            if at is not None:
                image(path, at, optimize=True)
                t["atlases"]["lanza"]["sha256"] = sha(path) if os.path.exists(path) else ""
            if dd != d:
                t["moves"][g["m"]] = M[g["m"]]
                t["fxAlias"] = {g["bola"]: dd + "_bola"}
            text(char_path(dd), t, 2)
    for d, golpes in SOLO_DIBUJO.items():
        for m, an in golpes.items():
            an, h = an if isinstance(an, tuple) else (an, anims[an]["h"])
            char(d)["moves"][m]["spawns"].update({"anim": an, "animH": h})
        text(char_path(d), char(d), 2)
    if check:
        print("OK: proyectiles, hojas y datos al día" if ok else "FALLA: cambiarían " + ", ".join(out))
        sys.exit(0 if ok else 1)
    print("escrito: " + (", ".join(out) or "nada (ya estaba al día)"))
    for d, g in list(GOLPES.items()) + list(NUEVOS.items()):
        s = char(d)["moves"][g["m"]]["spawns"]
        print("  %-16s %-16s sale en x=%-4d y=%-5d alto %d" % (d, g["m"], s["offsetX"], s["offsetY"], s["animH"]))


if __name__ == "__main__":
    main()
