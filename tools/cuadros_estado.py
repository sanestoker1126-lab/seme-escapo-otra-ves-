#!/usr/bin/env python3
"""Cada estado de cada luchador con el dibujo que le toca. Idempotente. Uso (desde la raíz; Pillow y numpy):
    python3 -I tools/cuadros_estado.py [--check] [--solo id,id]          (después: python3 -I tools/golpes_propios.py)

Pedido del usuario (2026-12-24): «revisa el drive para ver si tenemos frames de los personajes que podamos agregarles para que tengan completos
sus movimientos». Se compararon el Drive, el catálogo público y sus otros repositorios con lo que el juego dibuja en cada estado:
 1. HOJAS ENCONTRADAS (HOJAS): cinco, de luchadores que ya están, con cuadros que el juego no tenía. Copia intacta en sources/cuadros_2026-12-24/.
 2. ESTADOS MAL ASIGNADOS: a casi todos la guardia de pie los dibujaba agachados, y varios se levantaban festejando, corrían dándose la vuelta o
    recibían un golpe de pie ya tirados en el piso. Aquí se dice qué celda va en cada estado (Q); la mayoría ya estaban en su propia hoja.
 3. LO QUE NO EXISTE EN NINGUNA HOJA se deriva de un cuadro SUYO: girarlo (rodar, quedar tendido), doblarlo hacia atrás (recibir) o quitarle un
    pedazo de la celda vecina. No se dibuja nada nuevo. Esos clips llevan «_derivado» y son PROVISIONALES: TODO: VERIFICAR / sustituir cuando el
    usuario tenga el cuadro de verdad.

Escribe assets/combat/<id>/<id>_cuadros.png (atlas «cuadros», mismo tamaño de píxel que su hoja base) y los clips de estado de cada char.json; lo que
había queda en _antesCuadros. No toca golpes, cajas ni tiempos: la levantada conserva su duración exacta (engine/pg_sim.js wake la mide del clip).
Los trajes reciben los mismos clips (mismo número de cuadros, tools/trajes_test.mjs) hechos con SU arte."""
import hashlib
import json
import math
import os
import sys

import numpy as np
from PIL import Image

sys.dont_write_bytecode = True
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
TOOL = "tools/cuadros_estado.py"
SRC = "sources/cuadros_2026-12-24/"
UM = 40                                                                       # alfa a partir de la cual un píxel es figura

# hoja encontrada -> archivo, SHA-256 y escala (px de la hoja base del luchador / px de esta hoja; medida en la misma pose)
HOJAS = {
    "tobi": ("tobi_atlas_01.webp", "c0770662622bc71fc3a1738276b978d8a47cc715061bd8319a4f9c26615e9647", .755),
    "semillas": ("semillas_atlas_01.webp", "419b46cdcb804dce459649968a5419aff095ea3f0dbf340d9a929cf1f2c76c34", .667),
    "nadia": ("nadia_atlas_02.webp", "a525ede4a0bd5c2f0122fa2871d16d6c4ad3faf97d2b493770217599f38d6fff", .5),
    "regente": ("regente_atlas_02.webp", "a5194f701d969d0643d734e76efb7d5f648fabc35c425f01efa7da8a7c7f06b0", .42),
    "pocheche": ("rabaneli_hd_atlas_00.webp", "0d9ffe08560c73f31907f09ba3c717c4d2aedfad88ab45487ffadeff6add560a", .4),
}

# Paquetes de especiales en rejilla de 120 px (Drive): archivo, SHA-256, columnas, escala, punto de apoyo en la celda (el que declara su JSON)
PAQUETES = {
    "regente": ("regente_especiales_120.png", "ef5869866bc8c179ddf4e8d087d590801f96a97fb450d61edb0aafdf6fc19dfe", 8, 1.12, (60, 116)),
    "pocheche": ("rabaneli_especiales_120.png", "9c07476f160e1d9c45c67ac4c893bc7b47eb2653e3434e292178230c1d68edbd", 8, 1.18, (60, 116)),
}
CELDA_PAQUETE = 120

# Omar Harfucho: sus cuatro hojas viejas miran a la IZQUIERDA y el motor dibuja a todos mirando a la derecha: parado, caminando y al recibir golpes le daba
# la espalda al rival (sus golpes nuevos sí miran bien). El original queda intacto en SRC y el juego recibe las mismas celdas volteadas, sin repintar nada.
ESPEJO = {
    "assets/combat/luchador_v2/luchador_v2_atlas.png": "5d4d85c59a2ed27bf04659a071bd7a9e8d549daea445031099e9c91421e6f267",
    "assets/combat/luchador_v2/luchador_v2_melee_attacks.png": "75671c2f24291d1b2abd4ebaeed9c2b6ad6c878c5f39bfaa5ac3a5828d8749b7",
    "assets/combat/luchador_v2/luchador_v2_result_poses.png": "cc8eeae1fe250b2bc692763b68e16f563cb093b8832345ba8419d4495de74c94",
    "assets/combat/luchador_v2/luchador_v2_combo_sequences.png": "365082188898647e4c471f537b43a398732efaa47dde1528b77769bcb4c356bb",
}
CELDA_ESPEJO = 192

# Cómo se reproduce cada estado si la receta no dice otra cosa
MODO = {
    "idle": dict(fps=8, loop=True), "walk": dict(fps=10, loop=True), "walk_back": dict(fps=10, loop=True), "run": dict(fps=12, loop=True),
    "backdash": dict(fps=12, loop=False, hold=True), "roll": dict(loop=False, hold=True), "crouch_guard": dict(fps=15, loop=False, hold=True),
    "guard_stand": dict(fps=15, loop=False, hold=True), "hurt": dict(fps=12, loop=False, hold=True), "hurt_body": dict(fps=12, loop=False, hold=True),
    "hurt_crouch": dict(fps=12, loop=False, hold=True), "damage_fall": dict(fps=10, loop=False), "ko_fall": dict(fps=10, loop=False, hold=True),
    "down": dict(fps=10, loop=False, hold=True, lying=True), "recovery_pose": dict(loop=False), "dizzy": dict(fps=6, loop=True),
    "victory_pose": dict(fps=8, loop=False, hold=True), "activacion": dict(fps=8, loop=False, hold=True)}   # activacion: pose al cargar un especial o súper (data/activation_taunts.json); antes ocho se dibujaban levantándose del piso
ROLL = 26                                                                     # = data/config.json timing.rollDur: la rodada reparte sus cuadros en ese tiempo


# ---------- receta: una celda es un número (hoja base), "atlas:n", "h:fila.columna" (hoja encontrada) o una de esas pasada por estas funciones ----------
def G(c, grados, alza=0):
    """Girada en el sentido del reloj (rueda hacia el rival); negativo = cae de espaldas. Se apoya en el piso; alza = px por encima."""
    return ("G", c, grados, alza)


def D(c, px):
    """Doblada desde los pies: la cabeza se va px hacia el rival (+) o hacia atrás (-); los pies no se mueven."""
    return ("D", c, px)


def A(c, f):
    """Aplastada: el alto por f, con los pies en el piso."""
    return ("A", c, f)


def P(c, f):
    """Pies juntos: el ancho de las piernas por f, de la cintura para abajo."""
    return ("P", c, f)


def L(c, junto=2):
    """Limpia: solo el cuerpo y lo que lo toca a menos de «junto» px (fuera pedazos de la celda vecina)."""
    return ("L", c, junto)


def E(c, k):
    """Otra escala (hojas que dibujan a la misma persona a distinto tamaño)."""
    return ("E", c, k)


def V(c, dx, dy=0):
    """Movida dx px hacia el rival y dy hacia abajo."""
    return ("V", c, dx, dy)


def R(c, x0, x1, y0=-999, y1=999):
    """Recorte: solo lo que hay entre x0 y x1 (y entre y0 e y1), en px desde el pie."""
    return ("R", c, x0, x1, y0, y1)


def M(c):
    """Volteada (cuadros sueltos dibujados hacia el otro lado: quien cae hacia atrás queda con la cabeza lejos del rival)."""
    return ("M", c)


def K(c, f):
    """Rodillas dobladas: las piernas a f de su alto y un poco más abiertas; de la cintura para arriba no cambia."""
    return ("K", c, f)


def B(c, n=10):
    """Sin relleno: fuera las manchas blancas de n px o más que quedaron entre los brazos y las piernas al recortar la hoja."""
    return ("B", c, n)


def F(c, n=12):
    """El brillo que la celda cortó en seco a los lados se desvanece en sus últimos n px (arco de Regente, piedras de El Rabaneli)."""
    return ("F", c, n)


def S(c):
    """Apoyada: lo más bajo del cuerpo toca el piso (cuadros de salto usados en tierra)."""
    return ("S", c)


def C(*cells, **modo):
    return dict(modo, cells=list(cells))


Q = {
    "personaje_08": dict(clips={
        "idle": C(0, 3, 4, 6, 7, 8),
        "crouch_guard": [28, 40],
        "guard_stand": [64],
        "backdash": C(V(33, 0), 32, 32, 28),
        "roll": [29, G(32, 90), G(32, 180), G(32, 270), 34],
        "hurt": ["poses_extra:0", "poses_extra:1"],
        "hurt_body": [66],
        "hurt_crouch": [65, 70],
        "damage_fall": [67, G(67, -28, 6), 68, 68],
        "down": [M("poses_extra:7")],
        "recovery_pose": C(M("poses_extra:7"), M("poses_extra:5"), 69, 70, 28, 0),
        "dizzy": C(66, 70, 66, 64)}),
    "wasirris": dict(clips={
        "crouch_guard": [23],
        "guard_stand": [52],
        "run": [12, 13, 18],
        "roll": [61, 68, 69, 23],
        "backdash": C(21, 21, 23),
        "damage_fall": [55, 56, 58, M(59)],
        "down": [M(59)]}),
    "valentina_niebla": dict(clips={
        "walk": C(9, 10, 11, fps=8),
        "run": [13, 15, 19],
        "crouch_guard": [22],
        "guard_stand": [41],
        "backdash": C(52, 43),
        "roll": [22, G(69, 90), G(69, 180), G(69, 270), 60],
        "hurt": [54],
        "dizzy": C(0, 54, 1, 54, fps=7),
        "damage_fall": [57, M(59), 58]}),
    "diego_cancha": dict(clips={
        "walk": C(9, 10, 13, 10, fps=8),
        "run": [11, 12, 13],
        "crouch_guard": [23, 24],
        "guard_stand": [S(53)],
        "roll": [67, 68, 69, 70],
        "damage_fall": [55, 56, 57],
        "recovery_pose": C(60, 61, 62),
        "backdash": C(30, 30, 33)}),
    "tobi": dict(clips={
        "crouch_guard": [28, 31],
        "guard_stand": [64],
        "backdash": C("h:0.1", "h:0.2", "h:0.3", "h:0.5"),
        "roll": ["h:4.1", "h:4.2", "h:4.3", "h:4.4", "h:4.5"],
        "hurt": ["h:2.0", "h:2.1"],
        "hurt_body": ["h:3.1"],
        "hurt_crouch": ["h:3.2", "h:3.3"],
        "damage_fall": [66, 67, 68, 68],
        "down": ["reacciones:0"]},
        golpes=["h:8.5", "h:8.1", "h:8.6", "h:8.2", "h:8.3", "h:8.4", "h:7.0", "h:7.2", "h:7.1", "h:7.4", "h:9.0", "h:9.2", "h:9.1", "h:9.5", M("h:9.5"), "h:9.3", "h:9.4", "h:3.5"]),
    "semillas": dict(clips={
        "guard_stand": ["h:3.0"],
        "backdash": C("h:0.1", "h:0.2", "h:0.3", "h:0.4"),
        "roll": ["h:6.1", "h:6.2", "h:6.3", "h:6.4", "h:6.5"],
        "crouch_guard": [23, 25],
        "hurt": ["h:4.1", "h:2.0"],
        "hurt_body": ["h:4.2"],
        "hurt_crouch": ["h:4.3"],
        "damage_fall": ["h:2.0", "h:2.1", "h:2.2", "h:2.3"],
        "down": ["h:2.4"],
        "recovery_pose": C("h:1.0", "h:1.1", "h:1.2", "h:1.3", "h:1.4", "h:1.5", "h:1.6")},
        golpes=["h:3.0", "h:3.3", "h:3.5", "h:5.4", "h:5.1", "h:5.0", "h:5.5", "h:3.1", "h:3.4", "h:3.2"]),
    "cochibomba": dict(clips={
        "run": [64, 65, 66, 65],
        "crouch_guard": [19, 47],
        "guard_stand": [46],
        "backdash": C(20, 20, 19),
        "roll": [55, G(55, 90), G(55, 180), G(55, 270), 47],
        "damage_fall": [48, 49, 51, M(52)],
        "recovery_pose": C(M(52), 53, 47),
        "dizzy": C(48, 0, 49, 0),
        "down": [M(52)],
        "victory_pose": C(36, 32, S(22), fps=6)}),
    "mateo": dict(clips={
        "guard_stand": [29],
        "backdash": C(56, 56, 44),
        "roll": [44, G(53, 90), G(53, 180), G(53, 270), 43]}),
    "nadia": dict(clips={
        "guard_stand": ["h:3.0"],
        "backdash": C("h:0.1", "h:0.2", "h:0.4", "h:0.6"),
        "crouch_guard": [41, 66],
        "roll": [41, G(40, 90), G(40, 180), G(40, 270), 41],
        "activacion": ["h:3.6", "h:3.0", 79]},
        golpes=["h:3.0", "h:3.1", "h:3.3", "h:3.2", "h:3.6", "h:3.4", "h:3.5"]),
    "garravas": dict(clips={
        "crouch_guard": [29, 60],
        "guard_stand": [56],
        "backdash": C(60, 29, 48),
        "roll": [29, 61, 61, 60],
        "hurt_crouch": [57, 58],
        "damage_fall": [49, G(49, -35, 6), 70, 70],
        "down": [70]}),
    "regente": dict(clips={
        "guard_stand": ["h:0.0"],
        "backdash": C("h:0.2", "h:0.2", "h:0.1"),
        "crouch_guard": [25, 47],
        "roll": ["h:0.2", "h:0.3", "h:0.4", "h:0.5", "h:0.6"],
        "activacion": ["h:0.0", "h:0.1", 61, 60]},
        golpes=[F("p:1"), F("p:2"), F("p:3"), F("p:4"), "p:5", "p:6", F("p:9"), "p:10", "p:11", "p:12", "p:14"]),
    "cadena": dict(clips={
        "run": [11, 12, 13, 14],
        "crouch_guard": [14, 8],
        "guard_stand": [L(7)],
        "backdash": C(13, 13, 14),
        "roll": [8, 63, 64, 65, 9],
        "hurt": [L(78, 1)],
        "hurt_body": [83],
        "damage_fall": [76, 78, 79, 80],
        "dizzy": C(72, 73, fps=7)}),
    "calavera": dict(clips={
        "run": [16, 61, 63, 60],
        "crouch_guard": [15, 12],
        "guard_stand": [23],
        "backdash": C(13, 13, 9),
        "roll": [12, G(12, 90), G(12, 180), G(12, 270), 9],
        "hurt": [41],
        "hurt_body": [40],
        "damage_fall": [41, L(42), M(L(43)), 44],
        "down": [44],
        "recovery_pose": C(44, 48, S(L(46)), 0)}),
    "morado": dict(clips={
        "run": C(70, 68, fps=8),
        "crouch_guard": [71, 75],
        "guard_stand": [28],
        "backdash": C(17, 17, 71),
        "roll": [74, G(75, 90), G(75, 180), G(75, 270), 74],
        "hurt": [66],
        "hurt_body": [68],
        "hurt_crouch": [77],
        "damage_fall": [64, G(66, -35, 6), G(66, -75, 4), M(86)],
        "down": [M(87)],
        "dizzy": C(23, 66, 24, 68, fps=7),
        "victory_pose": C(22, 11, 12),
        "idle": C(23, 30, fps=4),
        "walk": C(21, 26, 19, 26, fps=7),
        "recovery_pose": C(M(87), 84, 82, 79, 23)}),
    "cartel": dict(clips={
        "crouch_guard": [29, 32],
        "guard_stand": [43],
        "backdash": C(18, 19, 32),
        "run": [20, 21, 22, 23, 24, 25],
        "roll": [28, G(38, 90), G(38, 180), G(38, 270), 42],
        "hurt": [64],
        "hurt_body": [65],
        "damage_fall": [64, L(67), L(68), L(69)],
        "down": [L(69)],
        "recovery_pose": C(L(69), 70, 71, 26, 2)}),
    "carmesi": dict(clips={
        "run": [8, 9, 10],
        "crouch_guard": [16, 44],
        "guard_stand": [45],
        "backdash": C(12, 11),
        "roll": [17, G(44, 90), G(44, 180), G(44, 270), 44],
        "hurt": [37, 38],
        "damage_fall": [46, 39, 40, 41],
        "recovery_pose": C(41, 42, 17, 30)}),
    "mecanico": dict(clips={
        "walk": C(9, 10, 11, 12, 13, 16),
        "crouch_guard": [28, 66],
        "guard_stand": [62],
        "backdash": C(32, 32, 28),
        "roll": [66, G(66, 90), G(66, 180), G(66, 270), 66],
        "hurt": [63, 64],
        "hurt_body": [35],
        "hurt_crouch": [68],
        "damage_fall": [63, 64, 65, 58],
        "recovery_pose": C(59, 68, 66, 61)}),
    "tatuado": dict(clips={
        "run": [6, 7, 8],
        "crouch_guard": [17, 10],
        "guard_stand": [11],
        "backdash": C(12, 16),
        "roll": [10, S(L(13)), G(L(13), 90), G(L(13), 180), 9],
        "hurt": [63],
        "hurt_body": [64],
        "hurt_crouch": [75],
        "damage_fall": [63, 66, G(66, -30, 2), M(68)],
        "down": [M(68)],
        "recovery_pose": C(M(68), 69, 70, 71),
        "dizzy": C(63, 78, 64, 78),
        "victory_pose": C(80, 79, 76, fps=5)}),
    "morado_urbano": dict(clips={
        "walk": C(1, 2, fps=6),
        "crouch_guard": [8, 9],
        "guard_stand": [7],
        "backdash": C(10, 10, 5),
        "roll": [15, G(R(9, -200, 200, -999, -3), 90), G(R(9, -200, 200, -999, -3), 180), G(R(9, -200, 200, -999, -3), 270), 9],
        "hurt": [D(32, -16)],
        "damage_fall": [D(32, -20), G(R(32, -200, 200, -999, -3), -40, 6), G(R(32, -200, 200, -999, -3), -75, 4), 59],
        "recovery_pose": C(59, 54, 8, 0),
        "dizzy": C(D(32, -12), 32, D(32, 10), 32)}),
    "bigotes": dict(clips={
        "crouch_guard": [57, 58],
        "guard_stand": [50],
        "backdash": C(40, 41, 42),
        "roll": [58, 43, 44, 45, 46],
        "damage_fall": [114, 115, 116, 130, 131],
        "down": [130],
        "dizzy": C(L(120), L(121), L(122), L(123), L(124), L(125))}),
    "pocheche": dict(clips={
        "walk": C(9, 10, 11, 12, 13, 14, 15),
        "run": ["h:0.10", "h:1.2", "h:1.1", "h:1.5"],
        "backdash": C("h:1.3", "h:0.12", "h:0.12"),
        "roll": ["h:4.0", G("h:2.9", 90), G("h:2.9", 180), G("h:2.9", 270), "h:4.2"],
        "crouch_guard": ["h:2.10", "h:3.12"],
        "guard_stand": ["h:0.11"],
        "hurt": ["h:0.13"],
        "hurt_body": ["h:2.5"],
        "hurt_crouch": ["h:4.4"],
        "damage_fall": ["h:0.13", "h:0.1", "h:3.5", "h:4.3"],
        "down": ["h:4.7"],
        "recovery_pose": C("h:4.7", "h:4.5", "h:4.1", "h:2.10"),
        "dizzy": C("h:0.13", "h:0.14", "h:2.11", "h:0.14")},
        golpes=["h:1.10", "h:1.11", "h:1.9", "h:1.7", "h:1.8", "h:2.8", "h:2.3", "h:3.1", "h:3.2", E("h:2.12", 1.17), E("h:3.4", 1.17), E("h:2.13", 1.17), E("h:3.9", 1.17), E("h:3.11", 1.17), E("h:3.8", 1.17), "h:3.12", "h:4.1", "h:4.0", "p:1", "p:2", F("p:3"), "p:6", "p:17", "p:18", F("p:19"), F("p:20"), "p:22"]),
    "pocheche_tijeras": dict(clips={
        "crouch_guard": [20, 19],
        "guard_stand": [43],
        "backdash": C(31, 31, 32),
        "roll": [18, G(18, 90), G(18, 180), G(18, 270), 19],
        "damage_fall": [52, 53, 54, V(R(55, -96, 22), 31)],
        "down": [V(R(55, -96, 22), 31)],
        "recovery_pose": C(V(R(55, -96, 22), 31), 57, 34, 32),
        "victory_pose": C(59, 60, fps=6)}),
    "gasu_harlequin": dict(clips={
        "idle": C(5, 6, 7, 6, fps=6),
        "crouch_guard": [22, 23],
        "guard_stand": [39],
        "backdash": C(30, 30, 33),
        "roll": [23, G(23, 90), G(23, 180), G(23, 270), 22],
        "hurt": [60],
        "hurt_crouch": [D(23, -9)],
        "damage_fall": [60, 64, 63, 61],
        "down": [61],
        "recovery_pose": C(61, 66, 65, 25),
        "dizzy": C(D(0, -10), 0, D(0, 10), 0),
        "victory_pose": C(67, 68)},
        traje={
        "idle": C("traje_base:0", "traje_base:0", "traje_base:0", "traje_base:0", fps=6),
        "walk": ["aabbc_golpes:0", P("aabbc_golpes:0", .75), P("aabbc_golpes:0", .5), P("aabbc_golpes:0", .5), P("aabbc_golpes:0", .75)],
        "run": ["aabbc_golpes:20", "aabbc_golpes:4", "aabbc_golpes:4", "aabbc_golpes:20", "aabbc_golpes:20", "aabbc_golpes:4", "aabbc_golpes:4"],
        "crouch_guard": ["traje_base:2", "traje_base:2"],
        "guard_stand": ["aabbc_golpes:3"],
        "backdash": C("traje_base:1", "traje_base:1", "traje_base:2"),
        "roll": ["traje_base:2", G("aabbc_golpes:9", 90), G("aabbc_golpes:9", 180), G("aabbc_golpes:9", 270), "aabbc_golpes:9"],
        "hurt": [D("aabbc_golpes:0", -24)],
        "hurt_crouch": [D("traje_base:2", -9)],
        "damage_fall": [D("aabbc_golpes:19", -22), G("traje_base:1", -40, 8), G("traje_base:1", -75, 6), G(P("aabbc_golpes:19", .5), -88)],
        "down": [G(P("aabbc_golpes:19", .5), -88)],
        "recovery_pose": C(G(P("aabbc_golpes:19", .5), -88), "aabbc_golpes:9", "aabbc_golpes:25", "aabbc_golpes:20"),
        "dizzy": C(D("aabbc_golpes:19", -14), "aabbc_golpes:19", D("aabbc_golpes:19", 14), "aabbc_golpes:19"),
        "victory_pose": C("aabbc_golpes:19", "aabbc_golpes:21")}),
    "negrito_nito": dict(clips={
        "walk": C(5, 4, P(4, .55), 4, fps=8),
        "run": [5, 6, 7],
        "crouch_guard": [9, 8],
        "guard_stand": [36],
        "backdash": C(14, 14, 10),
        "roll": [8, G(51, 90), G(51, 180), G(51, 270), 45],
        "hurt": [38],
        "hurt_crouch": [D(8, -9)],
        "damage_fall": [38, S(L(39)), 40, 41],
        "down": [41],
        "recovery_pose": C(41, 42, 44, 45, 46),
        "dizzy": C(D(47, -10), 47, D(47, 10), 47)}),
    "luchador_v2": dict(clips={
        "idle": C(0, 1, 47, 1, fps=6),
        "run": C(8, 9, fps=8),
        "crouch_guard": [21, 11],
        "guard_stand": [23],
        "backdash": C(30, 30, 9),
        "roll": [11, G(11, 90), G(11, 180), G(11, 270), 60],
        "hurt": [27],
        "hurt_body": [29],
        "hurt_crouch": [46],
        "damage_fall": [27, M(54), 55, M(57)],
        "down": [M(57)],
        "recovery_pose": C(M(57), M(58), 59, 60, 63),
        "dizzy": C(M(28), 29, fps=4),
        "victory_pose": C("aabbc_golpes:5", "aabbc_golpes:18", "aabbc_golpes:20")},
        traje={
        "idle": C("traje_base:0", "traje_base:0", "traje_base:0", "traje_base:0", fps=6),
        "walk": ["aabbc_golpes:2", P("aabbc_golpes:2", .75), P("aabbc_golpes:2", .5), P("aabbc_golpes:2", .75)],
        "run": C("aabbc_golpes:13", "aabbc_golpes:11", fps=8),
        "crouch_guard": ["traje_base:2", "traje_base:2"],
        "guard_stand": ["aabbc_golpes:5"],
        "backdash": C("traje_base:1", "traje_base:1", "traje_base:2"),
        "roll": ["traje_base:2", G("aabbc_golpes:22", 90), G("aabbc_golpes:22", 180), G("aabbc_golpes:22", 270), "aabbc_golpes:22"],
        "hurt": [D("aabbc_golpes:5", -24)],
        "hurt_body": [D("aabbc_golpes:24", 6)],
        "hurt_crouch": [D("traje_base:2", -9)],
        "damage_fall": [D("aabbc_golpes:5", -22), G("traje_base:1", -40, 8), G("traje_base:1", -75, 6), G(P("aabbc_golpes:5", .5), -88)],
        "down": [G(P("aabbc_golpes:5", .5), -88)],
        "recovery_pose": C(G(P("aabbc_golpes:5", .5), -88), G(P("aabbc_golpes:5", .5), -88), "aabbc_golpes:22", "aabbc_golpes:24", "aabbc_golpes:19"),
        "dizzy": C(D("aabbc_golpes:19", -10), D("aabbc_golpes:19", 10), fps=4),
        "victory_pose": C("aabbc_golpes:5", "aabbc_golpes:18", "aabbc_golpes:20")}),
    "gordo": dict(clips={
        "run": [L(16), L(19), B(L(20))],
        "crouch_guard": [50, 68],
        "guard_stand": [13],
        "backdash": C(65, 65, 67),
        "roll": [67, 60, L(52), 65, 67],
        "hurt": [R(L(48, 0), -58, 200)],
        "hurt_body": [39],
        "hurt_crouch": [D(68, -9)],
        "damage_fall": [R(L(48, 0), -58, 200), 65, M(61), M(63)],
        "down": [M(63)],
        "recovery_pose": C(M(63), 57, 58, 68),
        "dizzy": C(D(11, -10), 11, D(11, 10), 11),
        "walk": [B(3), B(4), B(5), B(6), B(7), B(8)],
        "victory_pose": C(73, 71, B(72), 74, 76, B(77), 75)}),
    "don_garras": dict(clips={
        "crouch_guard": [20, 18],
        "guard_stand": [D(3, -8)],
        "backdash": C(27, 27, 20),
        "roll": [18, G(32, 90), G(32, 180), G(32, 270), 18],
        "hurt": [30],
        "hurt_body": [31],
        "hurt_crouch": [32],
        "damage_fall": [30, G(30, -30, 6), G(30, -62, 8), M(33)],
        "down": [M(33)],
        "recovery_pose": C(M(33), 32, 18, 20),
        "dizzy": C(D(0, -10), 0, D(0, 10), 0),
        "victory_pose": C(0, 34, 35, fps=6)}),
    "warriza_wasa": dict(clips={
        "crouch_guard": [13, 12],
        "guard_stand": [D(4, -8)],
        "backdash": C(24, 24, 13),
        "roll": [12, G(12, 90), G(12, 180), G(12, 270), 12],
        "hurt": [25],
        "hurt_crouch": [D(12, -9)],
        "damage_fall": [25, G(25, -28, 6), 26, 27],
        "down": [27],
        "recovery_pose": C(27, 26, 12, 13),
        "dizzy": C(D(0, -10), 0, D(0, 10), 0),
        "activacion": [5, 2, 28]}),
    "wasita": dict(clips={
        "crouch_guard": [K(5, .75), K(5, .45)],
        "guard_stand": [D(5, -8)],
        "backdash": C(22, 22, 5),
        "roll": [K(5, .45), G(22, 90), G(22, 180), G(22, 270), K(5, .45)],
        "hurt": [24],
        "hurt_body": [26],
        "hurt_crouch": [K(26, .5)],
        "damage_fall": [24, 25, 27, E(28, 1.3)],
        "down": [E(28, 1.3)],
        "recovery_pose": C(E(28, 1.3), 27, K(5, .45), K(5, .75)),
        "dizzy": C(D(0, -10), 0, D(0, 10), 0),
        "activacion": [5, 4, 29]}),
    "sofi": dict(clips={
        "walk": C(2, 1, 3, 1),
        "guard_stand": [35],
        "backdash": C(5, 5, 4),
        "roll": [7, G(5, 90), G(5, 180), G(5, 270), 8],
        "hurt": [32],
        "hurt_body": [36],
        "hurt_crouch": [8],
        "damage_fall": [33, 34, L(37), 39],
        "down": [39],
        "recovery_pose": C(41, 42, 43, 48),
        "dizzy": C(D(15, -10), 15, D(15, 10), 15),
        "victory_pose": C(65, 67, 66, fps=6)}),
    "el_aedillo": dict(clips={
        "run": [6, 7, 8],
        "guard_stand": [18],
        "backdash": C(11, 11, 18),
        "roll": [10, G(12, 90), G(12, 180), G(12, 270), 10],
        "hurt": [31],
        "hurt_body": [41],
        "hurt_crouch": [D(10, -9)],
        "damage_fall": [31, 32, M(33), 34],
        "down": [34],
        "recovery_pose": C(34, M(35), M(36), 37),
        "dizzy": C(D(3, -10), 3, D(3, 10), 3)}),
    "el_paisa_sistem": dict(clips={
        "walk_back": [162, 163, 164, 165, 166, 167],
        "crouch_guard": [65, 66, 67],
        "guard_stand": [62, 63, 64],
        "backdash": C(75, 76, 77, 78),
        "roll": [138, 139, 140, 141, 142],
        "hurt": [69, 70, 71],
        "hurt_body": [82, 83],
        "recovery_pose": C(119, 54, 55)}),
    "personaje_complementario": dict(clips={
        "run": [S(12), S(L(13)), S(L(14)), S(L(15)), S(16)],
        "crouch_guard": [17, E(57, 1.1)],
        "guard_stand": [48],
        "backdash": C(E(21, 1.15), E(21, 1.15), 17),
        "roll": [17, G(E(21, 1.15), 90), G(E(21, 1.15), 180), G(E(21, 1.15), 270), 17],
        "hurt": [S(E(27, 1.15)), S(E(28, 1.15))],
        "hurt_body": [S(E(29, 1.15))],
        "hurt_crouch": [71],
        "damage_fall": [E(30, 1.15), E(31, 1.15), E(32, 1.15), E(34, 1.15)],
        "ko_fall": [S(E(29, 1.15)), S(E(30, 1.15)), S(E(31, 1.15)), S(E(32, 1.15)), S(E(33, 1.15)), S(E(34, 1.15)), S(E(35, 1.15))],
        "down": [S(E(35, 1.15))],
        "recovery_pose": C(S(E(36, 1.15)), S(E(37, 1.15)), S(E(38, 1.15)), S(E(39, 1.15)), S(E(40, 1.15))),
        "dizzy": C(S(E(27, 1.15)), S(E(28, 1.15)), S(E(29, 1.15)), S(E(28, 1.15)), fps=7)},
        golpes=[E("@gordo:109", 1.3), E("@gordo:110", 1.3), E("@gordo:112", 1.3), R(E("@gordo:112", 1.3), -999, 31), E("@gordo:113", 1.3)]),
    "joven_kof": dict(clips={
        "roll": [16, G(21, 90), G(21, 180), G(21, 270), 17],
        "hurt_body": [28]}),
    "personaje_maestro": dict(clips={
        "guard_stand": [40],
        "backdash": C("suelo:1", "suelo:1", 16),
        "roll": [16, G(18, 90), G(18, 180), G(18, 270), 17],
        "hurt_body": [25],
        "hurt_crouch": [D(17, -9)]}),
    "peleadora": dict(clips={
        "guard_stand": [39],
        "backdash": C("suelo:1", "suelo:1", 16),
        "roll": [16, G(17, 90), G(17, 180), G(17, 270), 17],
        "hurt_body": [24],
        "hurt_crouch": [D(17, -9)]}),
    "marta_tere": dict(clips={
        "walk": C(0, P(0, .75), P(0, .5), P(0, .75), fps=8),
        "run": C("golpes:12", S("golpes:14"), fps=8),
        "crouch_guard": ["golpes:24", 1],
        "guard_stand": ["golpes:6"],
        "backdash": C(2, 2, 1),
        "roll": [1, G(2, 90), G(2, 180), G(2, 270), 1],
        "hurt": [D(0, -24)],
        "hurt_body": [K(D(0, 14), .78)],
        "hurt_crouch": [D(1, -9)],
        "damage_fall": [D(0, -28), G(2, -40, 8), G(2, -75, 6), G(P("golpes:7", .5), -88)],
        "down": [G(P("golpes:7", .5), -88)],
        "recovery_pose": C(G(P("golpes:7", .5), -88), "golpes:17", "golpes:24", "golpes:20"),
        "dizzy": C(D("golpes:7", -10), "golpes:7", D("golpes:7", 10), "golpes:7"),
        "victory_pose": C("golpes:7", "golpes:21", fps=6)}),
    "chimuelo": dict(clips={
        "walk": C(0, P(0, .75), P(0, .5), P(0, .75), fps=8),
        "run": C(B("golpes:12"), S("golpes:14"), fps=8),
        "crouch_guard": ["golpes:24", 1],
        "guard_stand": ["golpes:6"],
        "backdash": C(B(2), B(2), 1),
        "roll": [1, G(B(2), 90), G(B(2), 180), G(B(2), 270), 1],
        "hurt": [D(0, -24)],
        "hurt_body": [K(D(0, 14), .78)],
        "hurt_crouch": [D(1, -9)],
        "damage_fall": [D(0, -28), G(B(2), -40, 8), G(B(2), -75, 6), G(P("golpes:19", .5), -88)],
        "down": [G(P("golpes:19", .5), -88)],
        "recovery_pose": C(G(P("golpes:19", .5), -88), "golpes:17", "golpes:24", "golpes:19"),
        "dizzy": C(D("golpes:19", -10), "golpes:19", D("golpes:19", 10), "golpes:19"),
        "victory_pose": C("golpes:19", "golpes:21", fps=6)},
        traje={
        "walk": C(0, P(0, .75), P(0, .5), P(0, .75), fps=8),
        "run": C("golpes:12", S("golpes:14"), fps=8),
        "crouch_guard": ["golpes:24", 1],
        "guard_stand": ["golpes:6"],
        "backdash": C(2, 2, 1),
        "roll": [1, G(2, 90), G(2, 180), G(2, 270), 1],
        "hurt": [D(0, -24)],
        "hurt_body": [K(D(0, 14), .78)],
        "hurt_crouch": [D(1, -9)],
        "damage_fall": [D("golpes:19", -22), G(2, -40, 8), G(2, -75, 6), G(P("golpes:19", .5), -88)],
        "down": [G(P("golpes:19", .5), -88)],
        "recovery_pose": C(G(P("golpes:19", .5), -88), "golpes:9", "golpes:24", "golpes:19"),
        "dizzy": C(D("golpes:19", -10), "golpes:19", D("golpes:19", 10), "golpes:19"),
        "victory_pose": C("golpes:19", "golpes:21", fps=6)}),
    "el_dengue": dict(clips={
        "walk": C(0, P(0, .75), P(0, .5), P(0, .75), fps=8),
        "run": C("golpes:10", "golpes:12", fps=8),
        "crouch_guard": ["golpes:24", "golpes:9"],
        "guard_stand": ["golpes:6"],
        "backdash": C(2, 2, 1),
        "roll": [1, G(2, 90), G(2, 180), G(2, 270), 1],
        "hurt": [D(0, -24)],
        "hurt_body": [K(D(0, 14), .78)],
        "hurt_crouch": [D(1, -9)],
        "damage_fall": [D("golpes:0", -22), G(2, -40, 8), G(2, -75, 6), G(P("golpes:0", .5), -88)],
        "down": [G(P("golpes:0", .5), -88)],
        "recovery_pose": C(G(P("golpes:0", .5), -88), "golpes:9", "golpes:24", "golpes:0"),
        "dizzy": C(D("golpes:0", -10), "golpes:0", D("golpes:0", 10), "golpes:0"),
        "victory_pose": C("golpes:0", "golpes:21", fps=6)}),
    "el_prisionero": dict(clips={
        "walk": C(0, P(0, .75), P(0, .5), P(0, .75), fps=8),
        "run": C("golpes:12", "golpes:13", fps=8),
        "crouch_guard": ["golpes:24", 1],
        "guard_stand": ["golpes:19"],
        "backdash": C(2, 2, 1),
        "roll": [1, G("golpes:13", 90), "golpes:22", G("golpes:13", 270), 1],
        "hurt": [D(0, -24)],
        "hurt_body": [K(D(0, 14), .78)],
        "hurt_crouch": [D(1, -9)],
        "damage_fall": [D("golpes:6", -22), G(2, -40, 8), G(2, -75, 6), G(P("golpes:6", .5), -88)],
        "down": [G(P("golpes:6", .5), -88)],
        "recovery_pose": C(G(P("golpes:6", .5), -88), "golpes:17", "golpes:24", "golpes:6"),
        "dizzy": C(D("golpes:6", -10), "golpes:6", D("golpes:6", 10), "golpes:6"),
        "victory_pose": C("golpes:6", "golpes:20", fps=6)}),
    "el_patron": dict(clips={
        "walk": C(0, P(0, .75), P(0, .5), P(0, .75), fps=8),
        "run": C("golpes:12", S("golpes:14"), fps=8),
        "crouch_guard": ["golpes:23", 1],
        "guard_stand": ["golpes:21"],
        "backdash": C(2, 2, 1),
        "roll": [1, G("golpes:18", 90), G("golpes:18", 180), G("golpes:18", 270), 1],
        "hurt": [D(0, -24)],
        "hurt_body": [K(D(0, 14), .78)],
        "hurt_crouch": [D(1, -9)],
        "damage_fall": [D("golpes:21", -22), G(2, -40, 8), G(2, -75, 6), G(P("golpes:21", .5), -88)],
        "down": [G(P("golpes:21", .5), -88)],
        "recovery_pose": C(G(P("golpes:21", .5), -88), "golpes:17", "golpes:23", "golpes:21"),
        "dizzy": C(D("golpes:21", -10), "golpes:21", D("golpes:21", 10), "golpes:21"),
        "victory_pose": C("golpes:21", "golpes:3", fps=5)}),
}


# ---------- imágenes ----------
_IM, _AN, _SEG, _OTRO = {}, {}, {}, {}


def abre(path):
    if path not in _IM:
        _IM[path] = Image.open(path).convert("RGBA")
    return _IM[path]


def componentes(m):
    """Manchas conexas (8 vecinos) por tramos de fila. Devuelve etiquetas (0 = nada) y el tamaño de cada una."""
    H, W = m.shape
    par = [0]

    def raiz(x):
        while par[x] != x:
            par[x] = par[par[x]]
            x = par[x]
        return x
    tramos, previos = [], []
    for y in range(H):
        d = np.diff(np.concatenate(([0], m[y].astype(np.int8), [0])))
        ahora = []
        for a, b in zip(np.where(d == 1)[0], np.where(d == -1)[0]):
            i = len(par)
            par.append(i)
            ahora.append((a, b, i))
            tramos.append((y, a, b, i))
            for p, q, j in previos:
                if p < b + 1 and q + 1 > a:
                    par[raiz(i)] = raiz(j)
        previos = ahora
    num, et, tam = {}, np.zeros((H, W), np.int32), [0]
    for y, a, b, i in tramos:
        k = raiz(i)
        if k not in num:
            num[k] = len(num) + 1
            tam.append(0)
        et[y, a:b] = num[k]
        tam[num[k]] += int(b - a)
    return et, tam


def caja_de(et, k):
    ys, xs = np.nonzero(et == k)
    return [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1]


def hueco(p, q):
    return max(max(p[0], q[0]) - min(p[2], q[2]), 0) + max(max(p[1], q[1]) - min(p[3], q[3]), 0)


def segmenta(cid):
    """Separa las figuras de una hoja transparente sin cuadrícula y las numera fila.columna. Lo suelto (polvo, estrellas, rayas) se queda con el
    cuerpo más cercano; se recorta por MANCHA, no por rectángulo: en estas hojas los rectángulos de dos vecinos se pisan."""
    if cid in _SEG:
        return _SEG[cid]
    f, sha, _ = HOJAS[cid]
    path = os.path.join(ROOT, SRC, f)
    if hashlib.sha256(open(path, "rb").read()).hexdigest() != sha:
        sys.exit("%s%s no es el archivo original (SHA-256 distinto)" % (SRC, f))
    im = np.array(abre(path))
    et, tam = componentes(im[:, :, 3] > UM)
    ys, xs = np.nonzero(et)
    v = et[ys, xs]
    n = len(tam)
    B = np.full((n, 4), [10 ** 6, 10 ** 6, 0, 0])
    np.minimum.at(B[:, 0], v, xs)
    np.minimum.at(B[:, 1], v, ys)
    np.maximum.at(B[:, 2], v, xs + 1)
    np.maximum.at(B[:, 3], v, ys + 1)
    orden = sorted(range(1, n), key=lambda k: -tam[k])
    fig = [dict(cuerpo=[int(x) for x in B[k]], ids=[k]) for k in orden if tam[k] >= 1500]
    for k in orden:
        if 6 <= tam[k] < 1500:
            t = min(fig, key=lambda g: hueco(g["cuerpo"], B[k]))
            if hueco(t["cuerpo"], B[k]) <= 45:
                t["ids"].append(k)
    fig.sort(key=lambda g: (g["cuerpo"][1] + g["cuerpo"][3]) / 2)
    filas = []
    for g in fig:
        b = g["cuerpo"]
        for F in filas:
            if min(b[3], F["y1"]) - max(b[1], F["y0"]) > .5 * min(b[3] - b[1], F["y1"] - F["y0"]):
                F["g"].append(g)
                F["y0"], F["y1"] = min(F["y0"], b[1]), max(F["y1"], b[3])
                break
        else:
            filas.append(dict(y0=b[1], y1=b[3], g=[g]))
    filas.sort(key=lambda F: F["y0"])
    r = {}
    for i, F in enumerate(filas):
        F["g"].sort(key=lambda g: g["cuerpo"][0])
        for j, g in enumerate(F["g"]):
            r["%d.%d" % (i, j)] = g
    _SEG[cid] = (im, et, B, r)
    return _SEG[cid]


def figura(cid, rc):
    """Una figura de la hoja encontrada: (rgba, máscara del cuerpo)."""
    im, et, B, r = segmenta(cid)
    if rc not in r:
        sys.exit("%s: la hoja no tiene la figura %s" % (cid, rc))
    ids = r[rc]["ids"]
    b = [min(B[k][0] for k in ids) - 3, min(B[k][1] for k in ids) - 3, max(B[k][2] for k in ids) + 3, max(B[k][3] for k in ids) + 3]
    b = [int(max(0, b[0])), int(max(0, b[1])), int(min(im.shape[1], b[2])), int(min(im.shape[0], b[3]))]
    t, e = im[b[1]:b[3], b[0]:b[2]].copy(), et[b[1]:b[3], b[0]:b[2]]
    m = np.isin(e, ids)
    for _ in range(2):                                                        # el borde suave (alfa bajo) que toca a la figura
        g = m.copy()
        g[1:] |= m[:-1]
        g[:-1] |= m[1:]
        g[:, 1:] |= m[:, :-1]
        g[:, :-1] |= m[:, 1:]
        m = g & ((e == 0) | np.isin(e, ids))
    t[~m] = 0
    if cid in LIMPIA_HOJA:
        t = LIMPIA_HOJA[cid](t)
    return t


def paquete(cid, n):
    """Celda n de un paquete de 120 px, a la escala de la hoja base."""
    f, sha, cols, k, (fx, fy) = PAQUETES[cid]
    path = os.path.join(ROOT, SRC, f)
    if hashlib.sha256(open(path, "rb").read()).hexdigest() != sha:
        sys.exit("%s%s no es el archivo original (SHA-256 distinto)" % (SRC, f))
    w = CELDA_PAQUETE
    x, y = n % cols * w, n // cols * w
    return escala(np.array(abre(path))[y:y + w, x:x + w].copy(), k, k), fx * k, fy * k


def sin_filo_cian(t):
    """La hoja grande de El Rabaneli trae un contorno cian de recorte: se come desde afuera, solo píxeles de ese color."""
    t = t.copy()
    r, g, b = (t[:, :, i].astype(int) for i in range(3))
    cian = (np.minimum(g, b) - r > 18) & (np.minimum(g, b) > 45)
    for _ in range(9):
        f = t[:, :, 3] <= UM
        borde = np.zeros_like(f)
        borde[1:] |= f[:-1]
        borde[:-1] |= f[1:]
        borde[:, 1:] |= f[:, :-1]
        borde[:, :-1] |= f[:, 1:]
        q = borde & cian & ~f
        if not q.any():
            break
        t[q] = 0
    t[(np.minimum(g, b) - r > 50) & (np.minimum(g, b) > 90)] = 0              # y los huecos encerrados (entre la cadena y el pantalón): nada suyo es cian
    return t


LIMPIA_HOJA = {"pocheche": sin_filo_cian}


def pre(t):
    x = t.astype(np.float32)
    x[:, :, :3] *= x[:, :, 3:] / 255
    return x


def despre(x):
    a = np.clip(x[:, :, 3:], 0, 255)
    rgb = np.where(a > 0, x[:, :, :3] * 255 / np.maximum(a, 1e-6), 0)
    r = np.concatenate([np.clip(rgb, 0, 255), a], 2).round().astype(np.uint8)
    r[r[:, :, 3] < 6] = 0
    return r


def por_canal(t, f):
    """Aplica una operación de PIL sin halos: con el color multiplicado por su alfa."""
    x = pre(t)
    return despre(np.stack([np.asarray(f(Image.fromarray(x[:, :, i], "F"))) for i in range(4)], 2))


def escala(t, kx, ky):
    w, h = max(1, round(t.shape[1] * kx)), max(1, round(t.shape[0] * ky))
    if (w, h) == (t.shape[1], t.shape[0]):
        return t
    return por_canal(t, lambda q: q.resize((w, h), Image.LANCZOS))


def cuerpo(t, junto=0):
    """Máscara de la mancha principal (con «junto»: también lo que queda a esa distancia de ella)."""
    et, tam = componentes(t[:, :, 3] > UM)
    if len(tam) < 2:
        sys.exit("celda vacía")
    k = max(range(1, len(tam)), key=lambda i: tam[i])
    m = et == k
    if junto:
        cerca = m.copy()
        for _ in range(junto):
            g = cerca.copy()
            g[1:] |= cerca[:-1]
            g[:-1] |= cerca[1:]
            g[:, 1:] |= cerca[:, :-1]
            g[:, :-1] |= cerca[:, 1:]
            cerca = g
        m = np.isin(et, [i for i in np.unique(et[cerca]) if i])
    return m


class Luchador:
    def __init__(self, cid, d, folder):
        self.cid, self.d, self.folder = cid, d, folder
        i = d["clips"]["idle"]
        t, px, py = self.del_atlas(i.get("atlas", "base"), i["frames"][0])
        m = cuerpo(t)
        self.corre = float(np.nonzero(m)[1].mean()) - px                      # el centro del cuerpo respecto al punto de apoyo, en guardia
        self.alto = py - np.nonzero(m.any(1))[0].min()

    def del_atlas(self, atlas, n):
        a = self.d["atlases"][atlas]
        im = abre(os.path.join(self.folder, a["file"]))
        c = a.get("cell") or (self.d.get("frameSize") if atlas == "base" else None) or {"w": im.width // a["columns"], "h": im.height // a["rows"]}
        w, h = int(c["w"]), int(c["h"])
        x, y = n % a["columns"] * w, n // a["columns"] * h
        an = a.get("anchor") or self.d["anchor"]
        if a.get("anchorsFile"):
            p = os.path.join(self.folder, a["anchorsFile"])
            if p not in _AN:
                _AN[p] = json.load(open(p, encoding="utf-8")).get("anchors") or []
            q = _AN[p][n] if n < len(_AN[p]) else None
            if q and not q.get("blank"):
                an = q
        return np.array(im.crop((x, y, x + w, y + h))), an["x"] * w, an["y"] * h

    def centra(self, t, piso=None):
        """Punto de apoyo de una figura sin celda: el centro del cuerpo queda donde lo tiene su guardia y lo más bajo toca el piso."""
        m = cuerpo(t)
        return t, float(np.nonzero(m)[1].mean()) - self.corre, float(np.nonzero(m.any(1))[0].max() + 1 if piso is None else piso)

    def celda(self, c):
        """(rgba, px, py, derivada) de una celda de la receta."""
        if isinstance(c, int):
            return self.del_atlas("base", c) + (False,)
        if isinstance(c, str) and c[0] == "@":                                # dibujos suyos que quedaron en la hoja base de otro luchador
            q, n = c[1:].split(":")
            if q not in _OTRO:
                f = os.path.join(ROOT, "assets/combat", q)
                _OTRO[q] = Luchador(q, json.load(open(os.path.join(f, q + ".char.json"), encoding="utf-8")), f)
            return _OTRO[q].del_atlas("base", int(n)) + (False,)
        if isinstance(c, str):
            a, n = c.split(":")
            if a == "h":
                k = HOJAS[self.cid][2]
                t = figura(self.cid, n)
                return self.centra(escala(t, k, k)) + (False,)
            if a == "p":
                return paquete(self.cid, int(n)) + (False,)
            return self.del_atlas(a, int(n)) + (False,)
        op, x = c[0], self.celda(c[1])
        t, px, py, der = x
        if op == "L":
            t = t.copy()
            t[~self.suave(cuerpo(t, c[2]), t)] = 0
            return t, px, py, der
        if op == "R":
            yy, xx = np.mgrid[:t.shape[0], :t.shape[1]]
            t = t.copy()
            t[(xx - px < c[2]) | (xx - px > c[3]) | (yy - py < c[4]) | (yy - py > c[5])] = 0
            return t, px, py, der
        if op == "S":
            return t, px, float(np.nonzero(cuerpo(t).any(1))[0].max() + 1), der
        if op == "V":
            return t, px - c[2], py - c[3], der
        if op == "F":
            t = t.copy()
            xs = np.nonzero((t[:, :, 3] > UM).any(0))[0]
            k = np.clip(np.minimum((np.arange(t.shape[1]) - xs.min() + 1) / c[2], (xs.max() + 1 - np.arange(t.shape[1])) / c[2]), 0, 1)
            t[:, :, 3] = np.round(t[:, :, 3] * k[None, :]).astype(np.uint8)
            return t, px, py, der
        if op == "M":
            return t[:, ::-1].copy(), t.shape[1] - px, py, der
        if op == "B":
            q = t[:, :, :3].astype(int)
            et, tam = componentes((t[:, :, 3] > UM) & (q.min(2) >= 215) & (q.max(2) - q.min(2) <= 24))
            m = np.isin(et, [i for i in range(1, len(tam)) if tam[i] >= c[2]])
            v = m.copy()
            v[1:] |= m[:-1]
            v[:-1] |= m[1:]
            v[:, 1:] |= m[:, :-1]
            v[:, :-1] |= m[:, 1:]
            t = t.copy()
            t[m | (v & (q.min(2) >= 150))] = 0
            return t, px, py, der
        if op == "K":
            cad = float(self.alto) * .5                                       # la cadera
            baja = cad * (1 - c[2])
            x2 = pre(t)
            n = 12
            x2 = np.pad(x2, ((0, 0), (n, n), (0, 0)))
            px += n
            xs = np.arange(x2.shape[1])
            r = np.zeros_like(x2)
            for y in range(x2.shape[0]):
                dd = py - y - .5                                              # px sobre el piso, en la salida
                de = dd / c[2] if dd <= cad * c[2] else dd + baja             # y en el original
                yo = py - de - .5
                e = math.floor(yo)
                fr = yo - e
                if e < 0 or e + 1 >= x2.shape[0]:
                    continue
                k = min(1.0, max(0.0, de / cad))
                an = 1 + (1 - c[2]) * .3 * (1 - k)
                q = (xs - px) / an + px
                fila = x2[e] * (1 - fr) + x2[e + 1] * fr
                for i in range(4):
                    r[y, :, i] = np.interp(q, xs, fila[:, i], left=0, right=0)
            return despre(r), px, py, True
        if op == "E":
            return escala(t, c[2], c[2]), px * c[2], py * c[2], der
        if op == "A":
            t2 = escala(t, 1, c[2])
            return t2, px, py * t2.shape[0] / t.shape[0], True
        if op == "G":
            g = c[2] % 360
            m = cuerpo(t)
            if g % 90 == 0:
                t2 = np.rot90(t, k=-(g // 90))
            else:
                t2 = por_canal(np.pad(t, ((2, 2), (2, 2), (0, 0))), lambda q: q.rotate(-g, Image.BICUBIC, expand=True))
            t2, px2, py2 = self.centra(np.ascontiguousarray(t2))
            return t2, px2 + self.corre, py2 + c[3], True                     # girando, el centro del cuerpo va sobre el punto de apoyo
        if op == "D":
            H = float(self.alto)
            n = int(abs(c[2])) + 2
            t2 = np.pad(t, ((0, 0), (n, n), (0, 0)))
            x2 = pre(t2)
            for y in range(t2.shape[0]):
                k = max(0.0, (py - y) / H)
                dx = c[2] * k ** 1.6
                e = math.floor(dx)
                fr = dx - e
                fila = np.roll(x2[y], e, 0) * (1 - fr) + np.roll(x2[y], e + 1, 0) * fr
                x2[y] = fila
            return despre(x2), px + n, py, True
        if op == "P":
            H = float(self.alto)
            x2 = np.zeros_like(pre(t))
            s = pre(t)
            xs = np.arange(t.shape[1])
            for y in range(t.shape[0]):
                k = min(1.0, max(0.0, (py - y) / (H * .5)))
                f = c[2] + (1 - c[2]) * k
                q = (xs - px) / f + px
                for i in range(4):
                    x2[y, :, i] = np.interp(q, xs, s[y, :, i], left=0, right=0)
            return despre(x2), px, py, True
        sys.exit("operación desconocida: %r" % (op,))

    @staticmethod
    def suave(m, t):
        g = m.copy()
        for _ in range(2):
            h = g.copy()
            h[1:] |= g[:-1]
            h[:-1] |= g[1:]
            h[:, 1:] |= g[:, :-1]
            h[:, :-1] |= g[:, 1:]
            g = h & ((t[:, :, 3] <= UM) | m)
        return g


def nombre(c):
    """Cómo se escribe una celda en «_src»."""
    if isinstance(c, int):
        return "base:%d" % c
    if isinstance(c, str):
        return c
    que = {"G": "girada", "D": "doblada", "A": "aplastada", "P": "pies juntos", "L": "limpia", "E": "escala", "V": "movida", "R": "recortada", "S": "apoyada", "M": "volteada", "K": "rodillas dobladas", "F": "bordes desvanecidos",
           "B": "sin relleno blanco"}[c[0]]
    return "%s %s(%s)" % (nombre(c[1]), que, ", ".join(str(v) for v in c[2:]))


def simples(cells):
    """El atlas si todas las celdas salen tal cual de una misma hoja del juego; si no, None (van a «cuadros»)."""
    at = {"base" if isinstance(c, int) else c.split(":")[0] if isinstance(c, str) else None for c in cells}
    return at.pop() if len(at) == 1 and None not in at and not any(x in ("h", "p") or x[0] == "@" for x in at) else None


def fps_para(n, pasos):
    """fps con los que n cuadros duran exactamente «pasos» pasos (ceil(60 / fps * n), como lo cuenta el motor)."""
    f = 60 * n / pasos
    for q in (round(f), round(f, 1), round(f, 2), round(f, 3), round(f, 4) + .0001):
        if q and math.ceil(60 / q * n) == pasos:
            return int(q) if q == int(q) else q
    sys.exit("no hay fps para %d cuadros en %d pasos" % (n, pasos))


def hoja(X, celdas):
    """Una hoja nueva con esas celdas, en ese orden: (imagen, columnas/filas/celda/apoyo, cuáles son derivadas)."""
    rec = []
    for t, px, py, der in [X.celda(x) for x in celdas]:
        ys, xs = np.nonzero(t[:, :, 3])
        rec.append((t, px, py, xs.min(), ys.min(), xs.max() + 1, ys.max() + 1, der))
    l = math.ceil(max(r[1] - r[3] for r in rec)) + 2
    rr = math.ceil(max(r[5] - r[1] for r in rec)) + 2
    l = rr = max(l, rr)                                                       # el punto de apoyo queda en medio de la celda
    up = math.ceil(max(r[2] - r[4] for r in rec)) + 2
    dn = max(2, math.ceil(max(r[6] - r[2] for r in rec)) + 2)
    cw, ch = l + rr, up + dn
    cols = min(len(rec), max(1, 2040 // cw))
    rows = -(-len(rec) // cols)
    lienzo = np.zeros((rows * ch, cols * cw, 4), np.uint8)
    for i, (t, px, py, x0, y0, x1, y1, der) in enumerate(rec):
        ox, oy = i % cols * cw + l - round(px), i // cols * ch + up - round(py)
        lienzo[oy + y0:oy + y1, ox + x0:ox + x1] = t[y0:y1, x0:x1]
    return Image.fromarray(lienzo, "RGBA"), {"columns": cols, "rows": rows, "cell": {"w": cw, "h": ch}, "anchor": {"x": .5, "y": round(up / ch, 6)}}, [r[7] for r in rec]


def aplica(cid, path, q, espera, base=None):
    """Escribe los clips de estado (y el atlas si hace falta). base = char.json ya hecho del luchador, si esto es un traje."""
    antes = open(path, encoding="utf-8").read()
    d = json.loads(antes)
    folder = os.path.dirname(path)
    for k, v in (d.pop("_antesCuadros", None) or {}).items():
        if v is None:
            d["clips"].pop(k, None)
        else:
            d["clips"][k] = v
    d["atlases"].pop("cuadros", None)
    d["atlases"].pop("hallados", None)
    if not q:
        return antes, json.dumps(d, ensure_ascii=False, indent=2) + "\n", []
    X = Luchador(cid, d, folder)
    clips, extra, guarda = {}, [], {}
    receta = dict(q["clips"])
    if "hurt_crouch" not in receta and "hurt_crouch" not in d["clips"]:        # recibir agachado sin arte propio: su agachada, echada hacia atrás
        r = receta.get("crouch_guard")
        if r:
            c = (r["cells"] if isinstance(r, dict) else r)[-1]
        else:
            r = d["clips"]["crouch_guard"]
            c = r["frames"][-1] if r.get("atlas", "base") == "base" else "%s:%d" % (r["atlas"], r["frames"][-1])
        receta["hurt_crouch"] = [D(c, -9)]
    for k, r in receta.items():
        r = dict(r) if isinstance(r, dict) else dict(cells=list(r))
        cells = r.pop("cells")
        m = dict(MODO[k], **r)
        orig = d["clips"].get(k)
        if k == "roll":
            m["fps"] = math.ceil(60 * len(cells) / ROLL)
        if k == "recovery_pose":
            T = math.ceil(60 / (orig.get("fps") or 10) * len(orig["frames"])) if orig else espera
            m["fps"] = fps_para(len(cells), T)
        at = simples(cells)
        c = {"atlas": at or "cuadros", "fps": m["fps"], "frames": None, "loop": m["loop"]}
        for x in ("hold", "lying"):
            if m.get(x):
                c[x] = True
        if at:
            c["frames"] = [x if isinstance(x, int) else int(x.split(":")[1]) for x in cells]
            c["_doc"] = TOOL
        else:
            c["frames"] = []
            for x in cells:
                if x not in extra:
                    extra.append(x)
                c["frames"].append(extra.index(x))
            c["_src"] = [nombre(x) for x in cells]
            c["_doc"] = TOOL
        clips[k] = c
        guarda[k] = orig
    imgs = []
    if extra:
        img, at, der = hoja(X, extra)
        for k, c in clips.items():
            if c["atlas"] == "cuadros" and any(der[i] for i in c["frames"]):
                c["_derivado"] = "PROVISIONAL: sale de un cuadro suyo girado, doblado o ajustado; no hay arte propio de este estado. TODO: VERIFICAR / sustituir"
        d["atlases"]["cuadros"] = dict(
            {"file": os.path.basename(path).replace(".char.json", "") + "_cuadros.png"}, **at, sha256=None,
            source=TOOL + (": hoja encontrada %s%s y celdas propias" % (SRC, HOJAS[cid][0]) if any("h:" in nombre(x) for x in extra) else ": celdas propias, limpias o derivadas"))
        imgs.append(("cuadros", img))
    if q.get("golpes"):                                                       # dibujos de golpe que el juego no tenía: los usa tools/golpes_propios.py por su nombre
        img, at, _ = hoja(X, q["golpes"])
        d["atlases"]["hallados"] = dict({"file": os.path.basename(path).replace(".char.json", "") + "_hallados.png"}, **at, sha256=None,
                                        celdas=[nombre(x) for x in q["golpes"]], source=TOOL + ": golpes encontrados (%s)" % SRC)
        imgs.append(("hallados", img))
    d["_antesCuadros"] = guarda
    for k, c in clips.items():
        d["clips"][k] = c
    if base is not None:                                                      # el traje: mismos clips, mismo número de cuadros, fps y vuelta
        for k in set(clips) | {k for k in base["_antesCuadros"]}:
            x, y = base["clips"][k], d["clips"].get(k)
            if not y or (len(x["frames"]), x["fps"], bool(x["loop"])) != (len(y["frames"]), y["fps"], bool(y["loop"])):
                sys.exit("%s: el clip %s no coincide con el del luchador" % (d["id"], k))
    return antes, d, imgs


def espeja(check):
    """Escribe las hojas de ESPEJO: cada celda del original archivado, volteada. Devuelve las que faltaban."""
    malos = []
    for dst, sha in ESPEJO.items():
        src = os.path.join(ROOT, SRC, os.path.basename(dst))
        if hashlib.sha256(open(src, "rb").read()).hexdigest() != sha:
            sys.exit("%s no es el archivo original (SHA-256 distinto)" % src)
        t = np.array(Image.open(src).convert("RGBA"))
        n = CELDA_ESPEJO
        if t.shape[0] % n or t.shape[1] % n:
            sys.exit("%s: no es una rejilla de %d px" % (src, n))
        r = np.empty_like(t)
        for y in range(0, t.shape[0], n):
            for x in range(0, t.shape[1], n):
                r[y:y + n, x:x + n] = t[y:y + n, x:x + n][:, ::-1]
        p = os.path.join(ROOT, dst)
        if not np.array_equal(np.array(Image.open(p).convert("RGBA")), r):
            malos.append(os.path.basename(p))
            if not check:
                open(p, "wb").write(png(Image.fromarray(r, "RGBA")))
    return malos


def png(img):
    import io
    b = io.BytesIO()
    img.save(b, "PNG", optimize=True)
    return b.getvalue()


def main():
    a = sys.argv[1:]
    check, solo = "--check" in a, (a[a.index("--solo") + 1].split(",") if "--solo" in a else None)
    roster = [c for c in json.load(open(os.path.join(ROOT, "data/roster.json"), encoding="utf-8"))["characters"] if c.get("status") == "playable"]
    espera = json.load(open(os.path.join(ROOT, "data/config.json"), encoding="utf-8"))["knockdown"]["wakeupFallback"]
    malos, nc, na = espeja(check), 0, 0
    for c in roster:
        if solo and c["id"] not in solo:
            continue
        q = Q.get(c["id"])
        base = None
        for i, (folder, char) in enumerate([(c["dir"], c["char"])] + [(t["dir"], t["char"]) for t in c.get("trajes", [])]):
            path = os.path.join(ROOT, folder, char)
            r = q if i == 0 or not q else dict(clips=q["traje"])
            antes, d, imgs = aplica(c["id"], path, r, espera, base if i else None)
            if isinstance(d, dict):
                if i == 0:
                    base = json.loads(json.dumps(d))
                nc += len(d["_antesCuadros"])
                for at, img in imgs:
                    na += 1
                    p = os.path.join(ROOT, folder, d["atlases"][at]["file"])
                    igual = os.path.exists(p) and (lambda o: o.size == img.size and o.tobytes() == img.tobytes())(Image.open(p).convert("RGBA"))
                    if not igual:
                        malos.append(os.path.basename(p))
                        if not check:
                            open(p, "wb").write(png(img))
                    d["atlases"][at]["sha256"] = hashlib.sha256(open(p, "rb").read()).hexdigest() if os.path.exists(p) else None
                d = antes if json.loads(antes) == d else json.dumps(d, ensure_ascii=False, indent=2) + "\n"   # solo cambió el orden (golpes_propios.py también escribe aquí): no se toca
            if d != antes:
                malos.append(char)
                if not check:
                    open(path, "w", encoding="utf-8").write(d)
    print("%d clips de estado, %d hojas de cuadros" % (nc, na))
    if check and malos:
        sys.exit("FALTA: " + ", ".join(malos))
    print("sin cambios" if not malos else "escrito: %d archivos" % len(malos))


if __name__ == "__main__":
    main()
