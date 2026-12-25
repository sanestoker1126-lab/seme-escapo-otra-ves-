#!/usr/bin/env python3
"""Más movimientos por personaje, con SUS dibujos. Idempotente. Uso (desde la raíz; Pillow y numpy):
    python3 -I tools/golpes_propios.py [--check] [--solo id,id] [--lista]

Pedido del usuario (2026-12-23): «que tengan más movimientos cada personaje, por qué solo se ve que dan dos o tres diferentes».
Medido antes de tocar nada (tools/variedad.mjs): los tres dibujos más repetidos eran el 80 % de los golpes de una persona en el
teléfono y el 85 % de los de la CPU. Dos causas: tocar Puño repetía el mismo puño, y muchos personajes traen golpes dibujados que
ningún botón sacaba. Este programa escribe en cada char.json:
 1. GOLPES NUEVOS (moves/clips) con celdas de su propia hoja: las que nadie usaba y, donde no hay, las de un golpe suyo que solo salía
    pagando carga. No se dibuja ni se copia ninguna imagen: los clips apuntan a celdas que ya estaban.
 2. ENTRADAS: abajo + botón (inputs.crouch), pegado al rival (inputs.near, inputs.forwardClose) y adelante + patada para quien no tenía.
 3. CADENA DE TOQUES (inputs.chain): qué golpe sigue al volver a tocar el botón cuando el anterior conectó (engine/pg_sim.js chainNext).
 4. ARREGLOS (arregla): golpes que ya estaban y conectaban con un dibujo que no pega (la pierna ya de vuelta, la guardia) o cuyo clip
    pasaba dos golpes en 14 pasos: se elige el cuadro del golpe y se mide su caja. Tiempos y daño no cambian. El original queda en
    _antesPropios del mismo char.json.
 5. SALTO (salto): el clip del salto pasa a 12 cuadros por segundo, así que en pantalla se ven 8: uno para tomar vuelo y siete en el aire.
    En 27 luchadores esos siete incluían poses de pie, agachadas, puñetazos o un golpe al piso. Se eligen sus propios cuadros en el aire.
 6. ESPECIALES (esp): ocho, en cuatro luchadores, con los cuadros encontrados en el Drive y en los repositorios del usuario (hojas
    <id>_hallados.png de tools/cuadros_estado.py). Cuestan una carga y salen con su comando o con Especial + dirección.
 7. PASO AL FRENTE (hereda): el golpe nuevo que ocupa adelante + botón conserva daño, tiempos de aturdimiento y avance del que sustituye.

Caja: la punta del dibujo de impacto (el puño, el pie, la rodilla), buscada a la altura que toca a su clase (BANDA) + data/normals.json
hitboxPad. Tiempos: las clases de data/normals.json; rapido, bajo, barrida y remate son de aquí. Nombres: descripciones genéricas. DISEÑO.
TODO: VERIFICAR jugando y con el usuario. Celdas descartadas a la vista: con otra persona, cortadas o con pedazos de la vecina.
Los trajes (roster: trajes) reciben las mismas entradas y cadenas; ninguno de sus luchadores base recibe celdas que el traje no tenga.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.dont_write_bytecode = True
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
TOOL = "tools/golpes_propios.py"
N = json.load(open(os.path.join(ROOT, "data/normals.json"), encoding="utf-8"))
PAD = N["hitboxPad"]
CLASES = dict(N["classes"])
CLASES["rapido"] = dict(startup=5, active=3, recovery=11, advHit=3, advBlock=-1, damage=14, hitstop=7, pushHit=3, pushBlock=3)       # rodilla o codo de cerca
CLASES["barrida"] = dict(startup=7, active=3, recovery=18, advHit=2, advBlock=-6, damage=14, hitstop=8, pushHit=4, pushBlock=3)       # baja y derriba; bloqueada, se castiga
CLASES["kick"] = dict(CLASES["kick"], damage=16)                                                                                     # la clase no trae daño
CLASES["bajo"] = dict(startup=5, active=3, recovery=10, advHit=3, advBlock=-1, damage=11, hitstop=6, pushHit=3, pushBlock=3)          # puño agachado
CLASES["remate"] = dict(startup=9, active=3, recovery=20, advHit=2, advBlock=-6, damage=22, hitstop=10, pushHit=6, pushBlock=5)       # cierra la cadena

# Altura (en cuerpos: 0 = piso, 1 = coronilla de la guardia) donde se busca la punta del golpe, para no medir la pierna de apoyo
CLASES["aire_p"] = dict(startup=4, active=7, recovery=3, damage=12, hitstop=6, pushHit=3, pushBlock=3)                                    # como los demás golpes de salto
CLASES["aire_k"] = dict(startup=6, active=8, recovery=3, damage=13, hitstop=6, pushHit=3, pushBlock=3)
BANDA = {"jab": (.42, 1.1), "fuerte": (.42, 1.1), "remate": (.42, 1.1), "kick": (.25, 1.35), "patada_fuerte": (.25, 1.35), "aire_p": (.35, 1.2), "aire_k": (.1, 1.35), "rapido": (.22, .72),
         "bajo": (.1, .72), "barrida": (0, .42)}
LARGO, MIN_W, MIN_H, MAX_H, MIN_TIP = 38, 26, 24, .5, 42            # px de la arena que ocupa la punta hacia atrás; tamaños mínimo y máximo (del cuerpo)

# golpe nuevo: g(nombre, clase, [celdas], (primer índice de impacto, último), atlas, **extra).
# prestado:   de(nombre, clase, "move de donde sale el dibujo", **extra): mismo clip y su caja (mide=1: medida aquí); daño y tiempos de golpe normal
# extra: advance, overhead, low, crouch, damage, banda=(abajo, arriba), gancho=1 (brazo arriba: del centro a la punta y hasta arriba), caja={x,y,w,h} a mano
def g(name, clase, cells, imp, atlas="base", fps=14, **x):
    return dict(x, name=name, clase=clase, cells=cells, imp=imp, atlas=atlas, fps=fps)


def de(name, clase, move, **x):
    return dict(x, name=name, clase=clase, de=move)


# especial nuevo: esp(nombre, [celdas], (impacto), "especial suyo del que copia tiempos y daño", (movimiento, botón), **lo que cambia). Cuesta su carga como los demás.
# lanza=(golpe de otro luchador del que copia la bola, cuadro en que sale, x, y)
def esp(name, cells, imp, como, entrada, atlas="hallados", fps=14, **x):
    return dict(x, name=name, clase="especial", cells=cells, imp=imp, como=como, entrada=entrada, atlas=atlas, fps=fps)


# arreglo de un golpe que ya estaba: a([celdas] o None = las que tenía, (impacto), atlas, caja=0: no tocar la caja). Conserva sus tiempos y su daño
def a(cells, imp, atlas=None, caja=1, fps=14, **x):
    return dict(x, cells=cells, imp=imp, atlas=atlas, mide=caja, fps=fps)


Q = {
    "personaje_08": dict(moves={
        "recto": g("Recto", "fuerte", [48, 49, 50, 51], (2, 2)),
        "rodillazo": g("Rodillazo", "rapido", [55, 56, 59], (1, 1)),
        "patada_saltada": g("Patada saltada", "patada_fuerte", [91, 92, 93, 94, 95, 96, 97, 98], (3, 4), "specials", advance=2.5),
        "patada_vuelo": g("Patada en vuelo", "patada_fuerte", [29, 30, 31, 33], (2, 2), "specials", advance=3),
        "azote_piso": g("Azote al piso", "remate", [99, 100, 104, 105, 106], (2, 2), "specials", overhead=1, caja=dict(x=6, y=-62, w=52, h=62))},
        arregla={"j_punch": a([45, 47, 48], (1, 1)), "j_kick": a([29, 30, 31, 33], (2, 2), "specials"), "punch": a([45, 46, 47, 48], (2, 2)), "kick": a([54, 55, 57, 59], (2, 2)), "heavy_kick": a(None, (3, 4))},
        salto=[29, 30, 30, 31, 32, 32, 33, 33],
        inputs={"forward.punch": "recto", "forward.kick": "patada_vuelo", "near.kick": "rodillazo", "forwardClose.punch": "azote_piso", "forwardClose.kick": "patada_saltada"},
        chain={"punch": ["punch", "recto", "patada_saltada", "azote_piso"], "kick": ["kick", "rodillazo", "patada_vuelo", "patada_saltada"]}),
    "wasirris": dict(moves={
        "palma": g("Palma", "fuerte", [4, 5, 4], (1, 1)),
        "rodillazo": g("Rodillazo", "rapido", [42, 48, 42], (1, 1)),
        "patada_manos": g("Patada de manos", "remate", [51, 70, 51], (1, 1), banda=(.3, 1.1)),
        "barrida_libre": g("Barrida", "barrida", [48, 45, 48], (1, 1), low=1)},
        arregla={"j_punch": a([25, 39, 30], (1, 1)), "j_kick": a([30, 46, 30], (1, 1)), "punch": a([36, 37, 36], (1, 1)), "kick": a([48, 46, 48], (1, 1)), "heavy_punch": a(None, (3, 3)), "heavy_kick": a(None, (1, 1))},
        salto=[23, 25, 51, 30, 30, 25, 25, 23],
        inputs={"forward.kick": "patada_manos", "forwardClose.punch": "palma", "near.kick": "rodillazo", "crouch.kick": "barrida_libre"},
        chain={"punch": ["punch", "heavy_punch", "palma", "patada_manos"], "kick": ["kick", "rodillazo", "palma", "barrida_libre"]}),
    "valentina_niebla": dict(moves={
        "recto": g("Palma recta", "fuerte", [50, 36, 50], (1, 1), advance=2.5),
        "palma": g("Palma alta", "fuerte", [50, 51, 50], (1, 1)),
        "rodillazo": g("Rodillazo", "rapido", [51, 52, 53], (1, 1)),
        "patada_volada": g("Patada volada", "patada_fuerte", [42, 30, 42], (1, 1), advance=3),
        "patada_vertical": g("Patada vertical", "remate", [53, 54, 55, 54], (2, 2), gancho=1)},
        arregla={"j_punch": a([28, 39, 32], (1, 1)), "j_kick": a([29, 30, 32], (1, 1)), "heavy_kick": a(None, (3, 3))},
        salto=[27, 28, 28, 29, 32, 31, 31, 35],
        inputs={"forward.punch": "recto", "near.kick": "rodillazo", "forwardClose.punch": "palma", "forwardClose.kick": "patada_vertical", "forward.kick": "patada_volada"},
        chain={"punch": ["punch", "recto", "rodillazo", "patada_vertical"], "kick": ["kick", "rodillazo", "patada_volada", "patada_vertical"]}),
    "diego_cancha": dict(moves={
        "barrida_libre": g("Barrida", "barrida", [17, 20, 21, 22], (1, 1), low=1),
        "rodillazo": g("Rodillazo", "rapido", [38, 39, 38], (1, 1)),
        "golpe_arco": g("Golpe en arco", "fuerte", [51, 52, 53], (1, 1)),
        "patada_volada": g("Patada volada", "patada_fuerte", [38, 40, 42], (1, 1), advance=2.5, banda=(0, .6)),
        "azote_piso": g("Azote al piso", "remate", [51, 78, 22], (1, 1), overhead=1, caja=dict(x=8, y=-46, w=56, h=46))},
        arregla={"j_punch": a([28, 32, 31], (1, 1)), "j_kick": a([28, 40, 30], (1, 1), banda=(0, .6)), "heavy_kick": a(None, (2, 2))},
        salto=[33, 27, 28, 34, 31, 30, 30, 33],
        inputs={"crouch.kick": "barrida_libre", "near.kick": "rodillazo", "forwardClose.punch": "golpe_arco", "forwardClose.kick": "patada_volada"},
        chain={"punch": ["punch", "heavy_punch", "golpe_arco", "azote_piso"], "kick": ["kick", "rodillazo", "patada_volada", "heavy_kick"]}),
    "tobi": dict(moves={
        "carga_hombro": g("Carga de hombro", "fuerte", [73, 74, 75, 76, 77], (2, 3), advance=3),
        "gancho_libre": g("Gancho", "remate", [73, 78, 79, 77], (1, 2), gancho=1),
        "rodillazo": g("Rodillazo", "rapido", [55, 56, 60], (1, 1)),
        "rodillazo_paso": g("Rodillazo con paso", "patada_fuerte", [55, 59, 60], (1, 1), advance=3, banda=(.22, .72)),
        "palma": g("Palma", "fuerte", ["h:7.0", "h:7.2", "h:7.0"], (1, 1), "hallados"),
        "patada_corta": g("Patada corta", "kick", ["h:7.0", "h:7.4", "h:7.0"], (1, 1), "hallados", banda=(.2, 1)),
        "puno_bajo": g("Puño bajo", "bajo", ["h:8.5", "h:8.1", "h:8.6"], (1, 1), "hallados", low=1, banda=(0, .5)),
        "barrida_libre": g("Barrida", "barrida", ["h:8.5", "h:8.2", "h:8.3", "h:8.4", "h:8.6"], (2, 3), "hallados", low=1, caja=dict(x=40, y=-62, w=78, h=62)),
        "golpe_impulso": esp("Golpe con impulso", ["h:9.0", "h:9.2", "h:9.1", "h:7.1", "h:7.0"], (1, 2), "fireball", ("hcb", "punch"), advance=5),
        "torbellino": esp("Torbellino", ["h:7.0", "h:9.5", "h:9.5 volteada()", "h:9.5", "h:9.5 volteada()", "h:7.0"], (1, 4), "flying_special", ("dp", "kick"), advance=2, caja=dict(x=-58, y=-122, w=120, h=100)),
        "azote_tierra": esp("Azote a la tierra", ["h:9.3", "h:9.4", "h:3.5"], (1, 1), "seismic", ("hcb", "kick"), low=1, knockdown=1, damage=22, caja=dict(x=-36, y=-50, w=124, h=50))},
        arregla={"heavy_kick": a(None, (3, 3)), "uppercut": a([73, 78, 79, 77], (1, 2), caja=0)},
        salto=[37, 39, 40, 41, 41, 42, 42, 43],
        inputs={"crouch.kick": "barrida_libre", "crouch.punch": "puno_bajo", "near.punch": "palma", "forward.kick": "rodillazo_paso", "near.kick": "rodillazo", "forwardClose.punch": "gancho_libre", "forwardClose.kick": "carga_hombro"},
        chain={"punch": ["punch", "palma", "heavy_punch", "gancho_libre"], "kick": ["kick", "rodillazo", "patada_corta", "barrida_libre"]}),
    "semillas": dict(moves={
        "martillazo": g("Martillazo", "fuerte", [31, 30, 28], (1, 1), advance=2.5),
        "gancho_libre": g("Gancho", "remate", [33, 35, 28], (1, 1), gancho=1),
        "patada_frente": g("Patada de frente", "kick", [36, 39, 36], (1, 1), advance=2),
        "rodillazo": g("Rodillazo", "rapido", [28, 36, 28], (1, 1)),
        "barrida_libre": de("Barrida", "barrida", "seismic", low=1, mide=1),
        "palma_alta": g("Palma alta", "fuerte", ["h:3.0", "h:3.3", "h:3.5"], (1, 1), "hallados"),
        "manotazo": g("Manotazo", "fuerte", ["h:5.4", "h:5.1", "h:3.0"], (1, 1), "hallados", advance=2),
        "doble_empujon": g("Empujón a dos manos", "remate", ["h:5.0", "h:5.5", "h:5.0"], (1, 1), "hallados", advance=2.5),
        "pisoton": g("Patada corta", "kick", ["h:3.1", "h:3.4", "h:3.0"], (1, 1), "hallados", banda=(0, .5))},
        salto=[19, 16, 17, 17, 17, 16, 16, 18],
        inputs={"forwardClose.kick": "pisoton", "near.punch": "palma_alta", "crouch.kick": "barrida_libre", "near.kick": "rodillazo", "forwardClose.punch": "gancho_libre", "forward.kick": "patada_frente", "forward.punch": "martillazo"},
        chain={"punch": ["punch", "manotazo", "palma_alta", "doble_empujon"], "kick": ["kick", "pisoton", "patada_frente", "barrida_libre"]}),
    "cochibomba": dict(moves={
        "rodada": g("Rodada", "remate", [54, 55, 56, 57, 58, 59, 60, 61, 62], (3, 6), advance=3.5, banda=(.1, .8)),
        "palmada_piso": g("Palmada al piso", "bajo", [54, 61, 62], (1, 1), low=1, banda=(0, .5)),
        "gancho_libre": g("Gancho", "fuerte", [31, 32, 31], (1, 1), gancho=1),
        "rodillazo": g("Rodillazo", "rapido", [36, 37, 36], (1, 1)),
        "barrida_libre": g("Barrida", "barrida", [42, 43, 44], (1, 1), low=1)},
        arregla={"heavy_punch": a([33, 30, 35], (1, 1)), "j_punch": a([20, 23, 20], (1, 1), banda=(0, .7)), "j_kick": a([21, 22, 20], (1, 1), banda=(0, .5)), "heavy_kick": a(None, (2, 2))},
        salto=[19, 20, 21, 22, 22, 20, 20, 19],
        inputs={"crouch.punch": "palmada_piso", "crouch.kick": "barrida_libre", "forwardClose.punch": "gancho_libre", "near.kick": "rodillazo", "forward.kick": "rodada"},
        chain={"punch": ["punch", "heavy_punch", "gancho_libre", "rodada"], "kick": ["kick", "rodillazo", "gancho_libre", "barrida_libre"]}),
    "mateo": dict(moves={
        "tajo_subida": de("Tajo ascendente", "fuerte", "tajo_ascendente"),
        "tajo_bajada": de("Tajo descendente", "remate", "tajo_descendente", overhead=1),
        "patada_lateral": de("Patada voladora", "patada_fuerte", "patada_voladora", advance=2),
        "estocada_baja": g("Estocada baja", "bajo", [45, 46, 45], (1, 1), low=1, banda=(0, .5)),
        "corte_bajo": g("Corte bajo", "barrida", [43, 33, 45], (1, 1), low=1, banda=(.1, .5))},
        inputs={"forwardClose.punch": "tajo_subida", "forward.kick": "patada_lateral", "crouch.punch": "estocada_baja", "crouch.kick": "corte_bajo"},
        chain={"punch": ["punch", "heavy_punch", "tajo_subida", "tajo_bajada"], "kick": ["kick", "patada_lateral", "tajo_subida", "corte_bajo"]}),
    "nadia": dict(moves={
        "palma": g("Palma", "fuerte", [59, 60, 45], (1, 1), advance=2.5),
        "patada_frente": g("Patada de frente", "rapido", [45, 63, 45], (1, 1)),
        "patada_alta": g("Patada alta", "remate", [45, 53, 45], (1, 1), banda=(.25, 1.35)),
        "puno_bajo": g("Puño bajo", "bajo", [44, 39, 44], (1, 1)),
        "gancho_libre": g("Gancho", "remate", [47, 48, 45], (1, 1), gancho=1),
        "reves": g("Revés", "fuerte", ["h:3.1", "h:3.3", "h:3.0"], (1, 1), "hallados"),
        "zarpazo": g("Zarpazo", "fuerte", ["h:3.1", "h:3.2", "h:3.6"], (1, 1), "hallados", advance=2)},
        arregla={"heavy_kick": a(None, (1, 1))},
        salto=[41, 36, 47, 47, 47, 40, 40, 41],
        inputs={"near.punch": "reves", "forward.punch": "palma", "near.kick": "patada_frente", "crouch.punch": "puno_bajo", "forwardClose.punch": "gancho_libre", "forwardClose.kick": "patada_alta"},
        chain={"punch": ["punch", "reves", "zarpazo", "gancho_libre"], "kick": ["kick", "patada_frente", "palma", "patada_alta"]}),
    "garravas": dict(moves={
        "patada_garra": g("Patada garra", "patada_fuerte", [4, 30, 23, 4], (2, 2)),
        "zarpazo_alto": g("Zarpazo", "fuerte", [51, 29, 29], (1, 1), overhead=1, banda=(.15, .8)),
        "zarpa_baja": g("Zarpa baja", "bajo", [29, 18, 29], (1, 1), banda=(.2, .8)),
        "coletazo": g("Coletazo", "barrida", [48, 50, 48], (1, 1), low=1),
        "gancho_libre": de("Gancho", "remate", "uppercut")},
        inputs={"forward.kick": "patada_garra", "crouch.punch": "zarpa_baja", "crouch.kick": "coletazo", "forwardClose.punch": "gancho_libre", "forwardClose.kick": "zarpazo_alto"},
        chain={"punch": ["punch", "heavy_punch", "zarpazo_alto", "gancho_libre"], "kick": ["kick", "zarpa_baja", "patada_garra", "coletazo"]}),
    "regente": dict(moves={
        "recto": g("Recto", "fuerte", [41, 38, 41], (1, 1)),
        "gancho_alto": g("Gancho alto", "fuerte", [40, 39, 40], (1, 1), gancho=1),
        "rodillazo": g("Rodillazo", "rapido", [41, 45, 41], (1, 1)),
        "patada_alta": g("Patada alta", "patada_fuerte", [45, 43, 45], (1, 1)),
        "palma_fuego": g("Palma de fuego", "remate", [73, 74, 41], (1, 1)),
        "barrida_libre": de("Barrida", "barrida", "seismic", low=1, mide=1),
        "corte_sombrio": esp("Corte Sombrío", ["p:1 bordes desvanecidos(12)", "p:2 bordes desvanecidos(12)", "p:3 bordes desvanecidos(12)", "p:4 bordes desvanecidos(12)", "p:5", "p:6"], (2, 3), "fireball", ("hcb", "punch"), advance=3,
                             caja=dict(x=0, y=-128, w=76, h=122), src="nombre del paquete de especiales del usuario (Drive)"),
        "patada_voladora": esp("Patada Voladora", ["p:9 bordes desvanecidos(12)", "p:10", "p:11", "p:12", "p:14"], (3, 3), "fireball", ("dp", "kick"), advance=5, avanza=[0, 3], src="nombre del paquete de especiales del usuario (Drive)")},
        arregla={"heavy_punch": a(None, (1, 1))},
        salto=[33, 27, 28, 28, 29, 29, 29, 31],
        inputs={"forward.punch": "recto", "crouch.kick": "barrida_libre", "near.kick": "rodillazo", "forwardClose.punch": "gancho_alto"},
        chain={"punch": ["punch", "recto", "gancho_alto", "palma_fuego"], "kick": ["kick", "rodillazo", "patada_alta", "barrida_libre"]}),
    "cadena": dict(moves={
        "cadena_recta": g("Cadena recta", "fuerte", [36, 69, 36], (1, 1)),
        "cadenazo": g("Bola con cadena", "fuerte", [46, 32, 45, 46], (1, 2)),
        "bolazo": g("Bolazo en arco", "remate", [52, 61, 60], (1, 1)),
        "rodada": g("Rodada", "remate", [63, 64, 65], (0, 1), advance=3, banda=(.1, .8))},
        arregla={"j_kick": a([12, 11, 12], (1, 1), caja=0, fija=dict(x=14, y=-46, w=48, h=42))},
        salto=[10, 11, 11, 12, 12, 11, 11, 10],
        inputs={"forward.punch": "cadena_recta", "forwardClose.punch": "cadenazo", "forwardClose.kick": "rodada"},
        chain={"punch": ["punch", "cadena_recta", "cadenazo", "bolazo"], "kick": ["kick", "heavy_kick", "cadenazo", "rodada"]}),
    "calavera": dict(moves={
        "codazo": g("Codazo", "fuerte", [48, 49, 52], (1, 1)),
        "rodillazo": g("Rodillazo", "rapido", [25, 24, 25], (1, 1)),
        "patada_frente": g("Patada de frente", "kick", [37, 38, 37], (1, 1), advance=2),
        "codo_bajo": g("Codo bajo", "bajo", [48], (0, 0)),
        "gancho_alto": g("Gancho alto", "remate", [48, 50, 59, 59], (2, 3), gancho=1)},
        arregla={"j_punch": a([13, 14, 13], (1, 1), "base")},
        salto=[9, 13, 13, 13, 13, 13, 13, 9],
        inputs={"forward.punch": "codazo", "near.kick": "rodillazo", "crouch.punch": "codo_bajo", "forwardClose.punch": "gancho_alto", "forwardClose.kick": "patada_frente"},
        chain={"punch": ["punch", "codazo", "patada_frente", "gancho_alto"], "kick": ["kick", "rodillazo", "patada_frente", "heavy_kick"]}),
    "morado": dict(moves={
        "recto": g("Recto bajo", "fuerte", [64, 65, 64], (1, 1), banda=(.35, 1)),
        "embestida_libre": g("Embestida", "fuerte", [60, 61, 63, 68], (2, 2), advance=3, banda=(.35, 1)),
        "patada_alta": g("Patada alta", "remate", [53, 54, 52, 53], (2, 2), banda=(.25, 1.35)),
        "golpe_bajo": g("Golpe bajo", "bajo", [71, 73, 75], (1, 1), low=1),
        "barrida_libre": g("Barrida", "barrida", [71, 72, 75], (1, 1), low=1)},
        arregla={"j_punch": a([53, 67, 53], (1, 1), banda=(.3, 1.1)), "j_kick": a([53, 52, 54], (1, 1)), "punch": a([36, 40, 36], (1, 1))},
        salto=[76, 54, 53, 53, 54, 54, 54, 76],
        inputs={"forward.punch": "recto", "crouch.punch": "golpe_bajo", "crouch.kick": "barrida_libre", "forwardClose.punch": "embestida_libre", "forwardClose.kick": "patada_alta"},
        chain={"punch": ["punch", "recto", "embestida_libre", "patada_alta"], "kick": ["kick", "patada_alta", "recto", "barrida_libre"]}),
    "cartel": dict(moves={
        "recto": g("Recto", "fuerte", [48, 47, 49], (1, 1)),
        "rodillazo": g("Rodillazo", "rapido", [50, 51, 50], (1, 1)),
        "golpe_bajo": g("Golpe bajo", "bajo", [29, 33, 29], (1, 1), low=1, caja=dict(x=8, y=-62, w=40, h=46)),
        "patada_volada": g("Patada volada", "remate", [56, 58, 56], (1, 1), advance=2.5, banda=(.25, 1.1))},
        arregla={"j_punch": a([59, 61, 59], (1, 1)), "j_kick": a([56, 58, 56], (1, 1)), "heavy_kick": a(None, (2, 2))},
        salto=[35, 36, 37, 38, 38, 39, 40, 41],
        inputs={"forward.punch": "recto", "near.kick": "rodillazo", "crouch.punch": "golpe_bajo", "forwardClose.kick": "patada_volada"},
        chain={"punch": ["punch", "recto", "rodillazo", "patada_volada"], "kick": ["kick", "rodillazo", "golpe_bajo", "patada_volada"]}),
    "carmesi": dict(moves={
        "patada_corta": g("Patada corta", "rapido", [18, 26, 18], (1, 1), banda=(.1, .72)),
        "patada_frente": g("Patada de frente", "kick", [23, 24, 18], (1, 1)),
        "patada_volada": g("Patada volada", "patada_fuerte", [25, 29, 26], (1, 1), advance=2.5),
        "golpe_rojo": g("Golpe rojo", "remate", [30, 32, 33], (1, 2)),
        "gancho_libre": g("Gancho rojo", "fuerte", [30, 31, 30], (1, 1), banda=(.3, 1.1))},
        arregla={"j_punch": a([25, 28, 25], (1, 1)), "j_kick": a([25, 29, 25], (1, 1)), "heavy_kick": a(None, (1, 2))},
        salto=[17, 23, 25, 25, 25, 23, 23, 17],
        inputs={"forward.punch": "gancho_libre", "near.kick": "patada_corta", "forwardClose.punch": "golpe_rojo", "forwardClose.kick": "patada_frente"},
        chain={"punch": ["punch", "gancho_libre", "patada_frente", "golpe_rojo"], "kick": ["kick", "patada_corta", "patada_volada", "heavy_kick"]}),
    "mecanico": dict(moves={
        "rodillazo": g("Rodillazo", "rapido", [36, 45, 36], (1, 1)),
        "llavazo": g("Llavazo", "fuerte", [39, 41, 42, 43], (1, 2)),
        "golpe_arco": g("Llavazo en arco", "remate", [43, 51, 36], (1, 1)),
        "llavazo_piso": g("Llavazo al piso", "remate", [42, 44, 43], (1, 1), overhead=1, banda=(.1, 1)),
        "patada_giro": g("Patada en giro", "patada_fuerte", [48, 54, 55], (1, 1))},
        arregla={"punch": a(None, (1, 1)), "j_punch": a([31, 41, 33], (1, 1)), "j_kick": a([30, 32, 31], (1, 1), banda=(0, .9)), "heavy_kick": a(None, (1, 1))},
        salto=[34, 30, 30, 33, 33, 31, 31, 35],
        inputs={"forward.punch": "llavazo", "forward.kick": "patada_giro", "near.kick": "rodillazo", "forwardClose.punch": "llavazo_piso"},
        chain={"punch": ["punch", "llavazo", "rodillazo", "llavazo_piso"], "kick": ["kick", "rodillazo", "patada_giro", "golpe_arco"]}),
    "pocheche": dict(moves={
        "rodillazo": g("Rodillazo", "rapido", [36, 45, 36], (1, 1)),
        "llavazo_piso": g("Azote al piso", "remate", [55, 44, 36], (1, 1), overhead=1, banda=(.1, 1)),
        "patada_giro": g("Patada en giro", "patada_fuerte", [48, 54, 55], (1, 1)),
        "palma": g("Palma", "fuerte", ["h:1.10", "h:1.11", "h:1.9"], (1, 1), "hallados"),
        "mazazo": g("Mazazo", "fuerte", ["h:2.3", "h:3.1", "h:3.2"], (1, 1), "hallados", advance=2),
        "empujon": g("Empujón a dos manos", "remate", ["h:1.7", "h:1.8", "h:2.8"], (1, 1), "hallados", advance=2),
        "patada_frente": g("Patada de frente", "kick", ["h:2.12 escala(1.17)", "h:3.4 escala(1.17)", "h:2.13 escala(1.17)"], (1, 1), "hallados"),
        "patada_lado": g("Patada de lado", "patada_fuerte", ["h:3.9 escala(1.17)", "h:3.11 escala(1.17)", "h:3.8 escala(1.17)"], (1, 1), "hallados"),
        "puno_bajo": g("Puño bajo", "bajo", ["h:3.12", "h:4.1", "h:4.0"], (1, 1), "hallados", low=1, banda=(0, .5)),
        "terremoto": esp("Terremoto", ["p:17", "p:18", "p:19 bordes desvanecidos(12)", "p:20 bordes desvanecidos(12)", "p:22"], (2, 3), "seismic", ("dp", "kick"), low=1, knockdown=1, damage=24, caja=dict(x=-44, y=-54, w=116, h=54), src="nombre del paquete de especiales del usuario (Drive)"),
        "cuerpo_pesado": esp("Cuerpo Pesado", ["p:1", "p:2", "p:3 bordes desvanecidos(12)", "p:6"], (3, 3), "fireball", ("hcb", "kick"), advance=6, avanza=[0, 3], src="nombre del paquete de especiales del usuario (Drive)")},
        arregla={"punch": a(None, (1, 1)), "j_punch": a([30, 31, 33], (1, 1), banda=(.6, 1.35)), "j_kick": a([30, 32, 33], (1, 1), banda=(0, .6)), "heavy_punch": a(None, (1, 1)), "heavy_kick": a(None, (1, 1))},
        salto=[34, 30, 30, 33, 33, 31, 31, 35],
        inputs={"crouch.punch": "puno_bajo", "forwardClose.kick": "patada_frente", "near.punch": "palma", "forward.kick": "patada_lado", "near.kick": "rodillazo", "forwardClose.punch": "llavazo_piso"},
        chain={"punch": ["punch", "palma", "mazazo", "empujon"], "kick": ["kick", "rodillazo", "patada_frente", "patada_giro"]}),
    "tatuado": dict(moves={
        "palmas": g("Palmas", "fuerte", [47, 45, 46, 47], (1, 2)),
        "reves": g("Revés", "fuerte", [30, 31, 51, 47], (2, 2)),
        "estirada": g("Golpe estirado", "fuerte", [49, 50, 47], (1, 1), advance=2),
        "azote_piso": g("Azote al piso", "remate", [27, 28, 52, 53], (2, 2), overhead=1, caja=dict(x=4, y=-56, w=46, h=56)),
        "patada_alta": de("Patada alta", "remate", "seismic", mide=1, banda=(.25, 1.35)),
        "rodillazo": g("Rodillazo", "rapido", [18, 39, 18], (1, 1))},
        arregla={"j_kick": a([14, 16, 15], (1, 1), banda=(0, .7)), "heavy_kick": a(None, (1, 1))},
        salto=[10, 14, 14, 15, 15, 16, 16, 17],
        inputs={"forward.punch": "estirada", "near.kick": "rodillazo", "forwardClose.punch": "palmas", "forwardClose.kick": "patada_alta"},
        chain={"punch": ["punch", "palmas", "rodillazo", "azote_piso"], "kick": ["kick", "rodillazo", "reves", "patada_alta"]}),
    "morado_urbano": dict(moves={
        "puno_bajo": g("Puño bajo", "bajo", [8, 31, 8], (1, 1), low=1, banda=(0, .6)),
        "embestida_libre": g("Embestida", "remate", [42, 43, 44], (1, 1), advance=3),
        "rodillazo": g("Rodillazo", "rapido", [7, 25, 7], (1, 1)),
        "patada_alta": g("Patada alta", "patada_fuerte", [25, 27, 25], (1, 1), gancho=1),
        "barrida_libre": de("Barrida", "barrida", "seismic", low=1, mide=1)},
        arregla={"j_kick": a([11, 13, 14], (1, 1), banda=(.2, .8)), "heavy_kick": a(None, (1, 1))},
        salto=[14, 11, 11, 10, 10, 11, 11, 15],
        inputs={"near.kick": "rodillazo", "crouch.punch": "puno_bajo", "crouch.kick": "barrida_libre", "forwardClose.punch": "embestida_libre", "forwardClose.kick": "patada_alta"},
        chain={"punch": ["punch", "heavy_punch", "patada_alta", "embestida_libre"], "kick": ["kick", "rodillazo", "heavy_kick", "barrida_libre"]}),
    "bigotes": dict(moves={
        "patada_alta": g("Patada alta", "patada_fuerte", [81, 82, 83, 84, 85, 86], (2, 4)),
        "antorcha": g("Golpe con fuego", "fuerte", [168, 169, 170, 171], (2, 2)),
        "gancho_alto": g("Gancho alto", "fuerte", [30, 31, 30], (1, 1), gancho=1),
        "azote_piso": g("Azote de fuego", "remate", [161, 162, 163, 164, 165, 166, 167], (3, 3), overhead=1, caja=dict(x=4, y=-64, w=42, h=64)),
        "zarpa_baja": g("Golpe bajo", "bajo", [128, 129, 128], (1, 1), low=1, banda=(0, .45)),
        "barrida_libre": g("Barrida", "barrida", [56, 88, 89, 58], (1, 2), low=1)},
        arregla={"kick": a(None, (3, 3)), "j_punch": a(None, (1, 1)), "j_kick": a([73, 83, 74], (1, 1)), "heavy_kick": a(None, (3, 3))},
        salto=[64, 66, 67, 68, 68, 75, 76, 77],
        inputs={"forward.punch": "antorcha", "forward.kick": "patada_alta", "crouch.punch": "zarpa_baja", "crouch.kick": "barrida_libre", "forwardClose.punch": "gancho_alto"},
        chain={"punch": ["punch", "gancho_alto", "antorcha", "azote_piso"], "kick": ["kick", "patada_alta", "gancho_alto", "barrida_libre"]}),
    "pocheche_tijeras": dict(moves={
        "directo": g("Directo", "fuerte", [43, 47, 43], (1, 1), banda=(.35, 1)),
        "rodillazo": g("Rodillazo", "rapido", [35, 39, 35], (1, 1)),
        "patada_volada": g("Patada volada", "remate", [29, 30, 31], (1, 1), advance=2.5, banda=(.25, 1.1))},
        arregla={"punch": a(None, (1, 1)), "j_punch": a([28, 31, 29], (1, 1), banda=(.35, 1)), "heavy_kick": a(None, (1, 1))},
        salto=[33, 27, 28, 28, 29, 31, 31, 34],
        inputs={"forward.punch": "directo", "near.kick": "rodillazo", "forwardClose.kick": "patada_volada"},
        chain={"punch": ["punch", "directo", "rodillazo", "patada_volada"], "kick": ["kick", "heavy_kick", "directo", "patada_volada"]}),
    "gasu_harlequin": dict(moves={
        "rodillazo_salto": g("Rodillazo saltado", "patada_fuerte", [12, 14, 0], (1, 1), "aabbc_golpes", advance=3, banda=(.2, .58)),
        "rodillazo": g("Rodillazo", "rapido", [10, 4, 10], (1, 1), "aabbc_golpes"),
        "gancho_alto": g("Gancho alto", "fuerte", [20, 22, 23], (1, 1), "aabbc_golpes", gancho=1),
        "patada_volada": g("Patada volada", "remate", [15, 16, 12], (1, 1), "aabbc_golpes", advance=2.5, banda=(.25, 1.35)),
        "barrida_libre": de("Barrida", "barrida", "barrida", low=1)},
        salto=[27, 28, 28, 29, 30, 31, 32, 33],
        inputs={"near.kick": "rodillazo", "forwardClose.punch": "gancho_alto", "forwardClose.kick": "patada_volada"},
        chain={"punch": ["punch", "heavy_punch", "gancho_alto", "patada_volada"], "kick": ["kick", "rodillazo", "rodillazo_salto", "barrida_libre"]}),
    "negrito_nito": dict(moves={
        "recto": g("Recto", "fuerte", [25, 26, 24], (1, 1)),
        "patada_lateral": g("Patada lateral", "patada_fuerte", [16, 22, 16], (1, 1)),
        "rodillazo": g("Rodillazo", "rapido", [36, 38, 36], (1, 1)),
        "giro": g("Giro", "remate", [33, 34, 35], (1, 2), advance=2, banda=(.1, .9)),
        "patada_arco": g("Patada en arco", "remate", [28, 30, 31], (1, 2), banda=(.25, 1.35))},
        arregla={"punch": a(None, (1, 1)), "j_punch": a([13, 17, 14], (1, 1)), "heavy_kick": a(None, (2, 3))},
        salto=[11, 12, 13, 13, 14, 14, 15, 11],
        inputs={"forward.punch": "recto", "near.kick": "rodillazo", "forwardClose.punch": "giro", "forwardClose.kick": "patada_lateral"},
        chain={"punch": ["punch", "recto", "patada_lateral", "giro"], "kick": ["kick", "rodillazo", "heavy_kick", "patada_arco"]}),
    "luchador_v2": dict(moves={
        "rodillazo_salto": g("Rodillazo saltado", "patada_fuerte", [12, 14, 0], (1, 1), "aabbc_golpes", advance=3, banda=(.2, .58)),
        "rodillazo": g("Rodillazo", "rapido", [0, 9, 0], (1, 1), "aabbc_golpes"),
        "barrida_libre": de("Barrida", "barrida", "barrida", low=1)},
        salto=[13, 12, 12, 12, 12, 12, 12, 13],
        inputs={"forwardClose.kick": "rodillazo_salto", "near.kick": "rodillazo"},
        chain={"punch": ["punch", "close_punch", "heavy_punch", "heavy_kick"], "kick": ["kick", "rodillazo", "heavy_kick", "barrida_libre"]}),
    "gordo": dict(moves={
        "manotazo": g("Manotazo", "fuerte", [23, 28, 22], (1, 1)),
        "panzazo_piso": g("Panzazo", "remate", [52, 54, 56], (1, 1), advance=2.5, overhead=1, caja=dict(x=6, y=-58, w=62, h=58)),
        "rodillazo": g("Rodillazo", "rapido", [22, 41, 22], (1, 1)),
        "rodada_baja": g("Rodada baja", "barrida", [59, 51, 42], (1, 1), low=1, advance=2)},
        arregla={"j_kick": a([65, 66, 65], (1, 1), banda=(0, .6)), "punch": a([43, 34, 22], (1, 1)), "heavy_punch": a(None, (1, 1))},
        salto=[59, 65, 66, 66, 66, 65, 65, 59],
        inputs={"forward.punch": "manotazo", "near.kick": "rodillazo", "crouch.kick": "rodada_baja", "forwardClose.kick": "panzazo_piso"},
        chain={"punch": ["punch", "manotazo", "rodillazo", "panzazo_piso"], "kick": ["kick", "rodillazo", "heavy_kick", "rodada_baja"]}),
    "don_garras": dict(moves={
        "palma_baja": g("Palma baja", "bajo", [20, 25, 20], (1, 1)),
        "zarpa_frente": g("Zarpa al frente", "fuerte", [4, 36, 4], (1, 1), banda=(.4, .9), advance=3),
        "rodillazo": g("Rodillazo", "rapido", [4, 24, 4], (1, 1)),
        "rodillazo_paso": g("Rodillazo con paso", "patada_fuerte", [12, 24, 4], (1, 1), advance=3, banda=(.22, .72)),
        "barrida_libre": g("Patada baja", "barrida", [20, 26, 20], (1, 1), low=1, banda=(0, .5)),
        "gancho_libre": g("Gancho", "remate", [36, 28, 29, 4], (1, 2), banda=(.35, 1.1))},
        arregla={"heavy_kick": a(None, (1, 1)), "super": a(None, (1, 1), caja=0)},
        inputs={"forward.punch": "zarpa_frente", "forward.kick": "rodillazo_paso", "near.kick": "rodillazo", "crouch.punch": "palma_baja", "crouch.kick": "barrida_libre",
                "forwardClose.punch": "gancho_libre"},
        chain={"punch": ["punch", "zarpa_frente", "rodillazo", "gancho_libre"], "kick": ["kick", "rodillazo", "palma_baja", "barrida_libre"]}),
    "warriza_wasa": dict(moves={
        "j_kick": g("Patada aérea", "aire_k", [24, 22, 24], (1, 1)),
        "rodillazo": g("Rodillazo", "rapido", [16, 23, 16], (1, 1)),
        "palma_libre": g("Palma", "remate", [16, 29, 30, 16], (1, 2)),
        "puno_salto": g("Puño saltado", "fuerte", [16, 24, 16], (1, 1), advance=2),
        "patada_alta": g("Patada alta", "patada_fuerte", [23, 21, 23], (1, 1))},
        arregla={"kick": a([16, 23, 22, 16], (2, 2))},
        inputs={"air.kick": "j_kick", "near.kick": "rodillazo", "forward.punch": "puno_salto", "forward.kick": "patada_alta", "forwardClose.punch": "palma_libre"},
        chain={"punch": ["punch", "heavy_punch", "puno_salto", "palma_libre"], "kick": ["kick", "rodillazo", "palma_libre", "patada_alta"]}),
    "wasita": dict(moves={
        "rodillazo": g("Rodillazo", "rapido", [4, 20, 4], (1, 1)),
        "palma_libre": g("Palma", "remate", [30, 31, 32, 4], (1, 2)),
        "palma_corta": g("Palma corta", "fuerte", [17, 30, 17], (1, 1), advance=2.5),
        "patada_volada": g("Patada volada", "patada_fuerte", [21, 23, 21], (1, 1), advance=2, banda=(.2, .9)),
        "rodillazo_salto": g("Rodillazo saltado", "fuerte", [21, 22, 21], (1, 1), advance=2, banda=(.22, .8))},
        arregla={"kick": a([4, 20, 19, 4], (2, 2)), "heavy_punch": a(None, (1, 1)), "seq_2": a(None, (1, 1), caja=0)},
        inputs={"forward.punch": "palma_corta", "forward.kick": "patada_volada", "near.kick": "rodillazo", "forwardClose.punch": "palma_libre", "forwardClose.kick": "rodillazo_salto"},
        chain={"punch": ["punch", "rodillazo_salto", "patada_volada", "palma_libre"], "kick": ["kick", "rodillazo", "palma_corta", "patada_volada"]}),
    "sofi": dict(moves={
        "zarpa_frente_v": g("Zarpazo de frente", "fuerte", [43, 45, 35], (1, 1), "vestia_real"),
        "zarpa_baja_v": g("Zarpazo bajo", "bajo", [40, 42, 40], (1, 1), "vestia_real", low=1),
        "barrida_v": g("Barrida", "barrida", [40, 41, 40], (1, 1), "vestia_real", low=1),
        "rodilla_v": g("Rodillazo", "rapido", [31, 32, 34], (1, 1), "vestia_real"),
        "embestida_v": g("Embestida corta", "remate", [46, 47, 48, 49], (2, 2), "vestia_real", advance=3, banda=(.35, 1)),
        "j_patada": g("Patada aérea", "aire_k", [5, 26, 9], (1, 1)),
        "palma": g("Palma", "fuerte", [11, 12, 11], (1, 1)),
        "puno_arriba": g("Puño arriba", "remate", [13, 10, 13], (1, 1), gancho=1),
        "rodillazo": g("Rodillazo", "rapido", [24, 25, 24], (1, 1)),
        "giro_libre": de("Giro con listón", "remate", "giro_liston", mide=1, banda=(.2, 1))},
        inputs={"air.kick": "j_patada", "near.kick": "rodillazo", "forwardClose.punch": "puno_arriba"},
        chain={"punch": ["punch", "heavy_punch", "palma", "puno_arriba"], "kick": ["kick", "rodillazo", "heavy_kick", "giro_libre"]},
        vestia=dict(crouch={"punch": "zarpa_baja_v", "kick": "barrida_v"}, near={"kick": "rodilla_v"}, forwardClose={"punch": "embestida_v"},
                    chain={"punch": ["punch", "zarpa_frente_v", "zarpa_baja_v", "embestida_v"], "kick": ["kick", "rodilla_v", "heavy_kick", "barrida_v"]})),
    "el_aedillo": dict(moves={
        "rodillazo_salto": g("Rodillazo saltado", "patada_fuerte", [12, 14, 0], (1, 1), "aabbc_golpes", advance=3, banda=(.2, .58)),
        "rodillazo": g("Rodillazo", "rapido", [0, 4, 0], (1, 1), "aabbc_golpes"),
        "barrida_libre": de("Patada baja", "barrida", "barrida", low=1)},
        salto=[10, 13, 12, 12, 13, 13, 11, 10],
        inputs={"forwardClose.kick": "rodillazo_salto", "near.kick": "rodillazo"},
        chain={"punch": ["punch", "close_punch", "heavy_punch", "heavy_kick"], "kick": ["kick", "rodillazo", "c_kick", "barrida_libre"]}),
    "el_paisa_sistem": dict(moves={
        "puno_bajo": g("Puño agachado", "bajo", [30, 31, 32, 33, 34, 35], (3, 3)),
        "patada_baja": g("Patada agachada", "kick", [24, 25, 26, 27, 28, 29], (3, 3), low=1, crouch=1, damage=14, banda=(0, .5)),
        "hombro": de("Embestida de hombro", "fuerte", "embestida_hombro", advance=2.5),
        "talon": de("Talón en giro", "patada_fuerte", "talon_giro"),
        "gancho_libre": de("Gancho", "remate", "uppercut"),
        "barrida_libre": de("Barrida", "barrida", "barrida", low=1)},
        arregla={"j_punch": a(None, (3, 3))},
        salto=[100, 101, 102, 103, 103, 104, 104, 105],
        inputs={"crouch.punch": "puno_bajo", "crouch.kick": "patada_baja", "forwardClose.punch": "gancho_libre", "forwardClose.kick": "talon"},
        chain={"punch": ["punch", "heavy_punch", "hombro", "gancho_libre"], "kick": ["kick", "talon", "heavy_kick", "barrida_libre"]}),
    "personaje_complementario": dict(moves={
        "j_punch": g("Puño aéreo", "aire_p", [23, 26, 23], (1, 1)),
        "hombro": de("Embestida de hombro", "fuerte", "embestida", advance=2.5),
        "barrida_libre": de("Barrida", "barrida", "barrida", low=1),
        "rodillazo": g("Rodillazo", "rapido", [49, 51, 49], (1, 1)),
        "rodillazo_salto": g("Rodillazo saltado", "remate", [57, 58, 57], (1, 1), advance=2, banda=(.15, .8)),
        "taco_energia": esp("Taco de energía", ["@gordo:109 escala(1.3)", "@gordo:110 escala(1.3)", "@gordo:112 escala(1.3)", "@gordo:112 escala(1.3) recortada(-999, 31, -999, 999)", "@gordo:113 escala(1.3)"], (3, 3), "embestida", ("qcf", "kick"), frames=dict(startup=10, active=2, recovery=16),
                            lanza=("gordo", "taco", 3, 62, -104), bola=dict(hitbox=dict(w=44, h=42)), caja=dict(x=10, y=-124, w=60, h=40))},
        arregla={"heavy_punch": a(None, (1, 1)), "seq_1": a([60, 61, 62, 63], (2, 3), "base", caja=0), "seq_2": a([50, 52, 53, 55, 49], (1, 3), "base", caja=0)},
        salto=[17, 19, 20, 20, 25, 23, 23, 17],
        inputs={"air.punch": "j_punch", "forward.punch": "hombro", "near.kick": "rodillazo", "crouch.kick": "barrida_libre", "forwardClose.punch": "rodillazo_salto"},
        chain={"punch": ["punch", "hombro", "rodillazo", "rodillazo_salto"], "kick": ["kick", "rodillazo", "hombro", "barrida_libre"]}),
    "joven_kof": dict(moves={
        "j_punch": g("Rodillazo aéreo", "aire_p", [27, 28, 27], (1, 1), "golpes", banda=(.3, .9)),
        "rodillazo": g("Rodillazo", "rapido", [12, 13, 12], (1, 1), "golpes"),
        "patada_baja": g("Patada baja", "kick", [13, 14, 16], (1, 1), "golpes", banda=(.1, .8)),
        "patada_volada": g("Patada volada", "patada_fuerte", [28, 29, 30, 31], (1, 2), "golpes", advance=2.5),
        "cruzado": g("Cruzado", "fuerte", [35, 36, 37], (1, 1), "golpes"),
        "barrida_libre": de("Barrida", "barrida", "barrida", low=1)},
        inputs={"air.punch": "j_punch", "crouch.kick": "barrida_libre", "near.kick": "rodillazo", "forwardClose.punch": "cruzado", "forwardClose.kick": "patada_volada"},
        chain={"punch": ["punch", "heavy_punch", "rodillazo", "heavy_kick"], "kick": ["kick", "patada_baja", "patada_volada", "barrida_libre"]}),
    "personaje_maestro": dict(moves={
        "j_punch": g("Rodillazo aéreo", "aire_p", [30], (0, 0), "golpes", banda=(.3, .9)),
        "rodillazo": g("Rodillazo", "rapido", [11, 12, 16], (1, 1), "golpes"),
        "patada_baja": g("Patada baja", "kick", [12, 13, 15], (1, 1), "golpes", banda=(.1, .8)),
        "patada_volada": g("Patada volada", "patada_fuerte", [30, 31, 32, 30], (1, 2), "golpes", advance=2.5),
        "golpe_giro": de("Golpe en giro", "fuerte", "seq_1", mide=1),
        "barrida_libre": de("Barrida", "barrida", "barrida", low=1)},
        inputs={"air.punch": "j_punch", "crouch.kick": "barrida_libre", "near.kick": "rodillazo", "forwardClose.punch": "golpe_giro", "forwardClose.kick": "patada_volada"},
        chain={"punch": ["punch", "heavy_punch", "rodillazo", "heavy_kick"], "kick": ["kick", "patada_baja", "patada_volada", "barrida_libre"]}),
    "peleadora": dict(moves={
        "j_punch": g("Rodillazo aéreo", "aire_p", [30], (0, 0), "golpes", banda=(.3, .9)),
        "rodillazo": g("Rodillazo", "rapido", [11, 12, 16], (1, 1), "golpes"),
        "patada_baja": g("Patada baja", "kick", [12, 13, 15], (1, 1), "golpes", banda=(.1, .8)),
        "patada_volada": g("Patada volada", "patada_fuerte", [30, 31, 32, 30], (1, 2), "golpes", advance=2.5),
        "palma_libre": de("Palma", "fuerte", "golpe_palma"),
        "gancho_libre": de("Gancho", "remate", "gancho_ascendente"),
        "barrida_libre": de("Barrida", "barrida", "barrida", low=1)},
        inputs={"air.punch": "j_punch", "crouch.kick": "barrida_libre", "near.kick": "rodillazo", "forwardClose.punch": "gancho_libre", "forwardClose.kick": "patada_volada"},
        chain={"punch": ["punch", "heavy_punch", "palma_libre", "gancho_libre"], "kick": ["kick", "patada_baja", "patada_volada", "barrida_libre"]}),
    "marta_tere": dict(moves={
        "rodillazo_salto": g("Rodillazo saltado", "patada_fuerte", [12, 14, 0], (1, 1), "golpes", advance=3, banda=(.2, .58)),
        "rodillazo": g("Rodillazo", "rapido", [0, 4, 0], (1, 1), "golpes"),
        "barrida_libre": de("Barrida", "barrida", "barrida", low=1)},
        inputs={"forwardClose.kick": "rodillazo_salto", "near.kick": "rodillazo"},
        chain={"punch": ["punch", "close_punch", "rodillazo", "heavy_punch"], "kick": ["kick", "rodillazo", "heavy_kick", "barrida_libre"]}),
    "chimuelo": dict(moves={
        "rodillazo_salto": g("Rodillazo saltado", "patada_fuerte", [12, 14, 0], (1, 1), "golpes", advance=3, banda=(.2, .58)),
        "rodillazo": g("Rodillazo", "rapido", [0, 4, 0], (1, 1), "golpes"),
        "barrida_libre": de("Barrida", "barrida", "barrida", low=1)},
        inputs={"forwardClose.kick": "rodillazo_salto", "near.kick": "rodillazo"},
        chain={"punch": ["punch", "close_punch", "heavy_punch", "heavy_kick"], "kick": ["kick", "rodillazo", "heavy_kick", "barrida_libre"]}),
    "el_dengue": dict(moves={
        "rodillazo_salto": g("Trapeador en salto", "patada_fuerte", [12, 14, 0], (1, 1), "golpes", advance=3, banda=(0, .5)),
        "rodillazo": g("Rodillazo", "rapido", [0, 4, 0], (1, 1), "golpes"),
        "barrida_libre": de("Patada al bote", "barrida", "barrida", low=1)},
        inputs={"forwardClose.kick": "rodillazo_salto", "near.kick": "rodillazo"},
        chain={"punch": ["punch", "close_punch", "rodillazo", "heavy_punch"], "kick": ["kick", "rodillazo", "heavy_kick", "barrida_libre"]}),
    "el_prisionero": dict(moves={
        "rodillazo_salto": g("Cadena en salto", "patada_fuerte", [12, 14, 0], (1, 1), "golpes", advance=3, banda=(.3, 1)),
        "rodillazo": g("Rodillazo", "rapido", [0, 4, 0], (1, 1), "golpes"),
        "barrida_libre": g("Barrida", "barrida", [24, 27, 24], (1, 1), "golpes", low=1)},
        arregla={"heavy_punch": a(None, (2, 2)), "close_punch": a(None, (2, 2))},
        inputs={"forwardClose.kick": "rodillazo_salto", "near.kick": "rodillazo"},
        chain={"punch": ["punch", "close_punch", "heavy_punch", "heavy_kick"], "kick": ["kick", "rodillazo", "heavy_kick", "barrida_libre"]}),
    "el_patron": dict(moves={
        "rodillazo_salto": g("Rodillazo saltado", "patada_fuerte", [12, 14, 0], (1, 1), "golpes", advance=3, banda=(.2, .58)),
        "rodillazo": g("Rodillazo", "rapido", [0, 4, 0], (1, 1), "golpes"),
        "gancho_libre": de("Gancho", "remate", "ascendente"),
        "barrida_libre": g("Barrida", "barrida", [17, 27, 17], (1, 1), "golpes", low=1)},
        arregla={"heavy_punch": a([1, 3, 0], (1, 1), "golpes"), "barrida": a([17, 4, 27, 12, 6, 17], (2, 2), "golpes", banda=(0, .42))},
        inputs={"forwardClose.kick": "rodillazo_salto", "near.kick": "rodillazo"},
        chain={"punch": ["punch", "close_punch", "heavy_punch", "gancho_libre"], "kick": ["kick", "rodillazo", "heavy_kick", "barrida_libre"]}),
}


# ---------- medir la caja en el dibujo ----------
_IM, _AN = {}, {}


def celda(d, folder, atlas, n):
    a = d["atlases"][atlas]
    k = os.path.join(folder, a["file"])
    if k not in _IM:
        _IM[k] = Image.open(k).convert("RGBA")
    im = _IM[k]
    c = a.get("cell") or d.get("frameSize") or {"w": im.width // a["columns"], "h": im.height // a["rows"]}
    w, h = int(c["w"]), int(c["h"])
    x, y = n % a["columns"] * w, n // a["columns"] * h
    an = a.get("anchor") or d["anchor"]
    if a.get("anchorsFile"):                                               # el pie de CADA cuadro, como lo dibuja engine/pg_loader.js (en muchas hojas está 8-14 px arriba del borde de la celda)
        ka = os.path.join(folder, a["anchorsFile"])
        if ka not in _AN:
            _AN[ka] = json.load(open(ka, encoding="utf-8")).get("anchors") or []
        q = _AN[ka][n] if n < len(_AN[ka]) else None
        if q and not q.get("blank"):
            an = q
    return np.array(im.crop((x, y, x + w, y + h)))[:, :, 3] > 128, an["x"] * w, an["y"] * h


def grande(m):
    """Solo la mancha principal: fuera motas sueltas y rayas del corte."""
    visto, mejor = np.zeros_like(m), []
    for sy, sx in zip(*np.nonzero(m)):
        if visto[sy, sx]:
            continue
        pila, comp = [(sy, sx)], []
        visto[sy, sx] = True
        while pila:
            y, x = pila.pop()
            comp.append((y, x))
            for ny in (y - 1, y, y + 1):
                for nx in (x - 1, x, x + 1):
                    if 0 <= ny < m.shape[0] and 0 <= nx < m.shape[1] and m[ny, nx] and not visto[ny, nx]:
                        visto[ny, nx] = True
                        pila.append((ny, nx))
        if len(comp) > len(mejor):
            mejor = comp
    r = np.zeros_like(m)
    if mejor:
        ys, xs = zip(*mejor)
        r[list(ys), list(xs)] = True
    return r


def caja(d, folder, atlas, cells, q):
    """La punta de lo que pega en el dibujo de impacto. Px de la arena, relativos a los pies, con hitboxPad."""
    idle = d["clips"]["idle"]
    base, _, by = celda(d, folder, idle.get("atlas", "base"), idle["frames"][0])
    k = d["renderScale"]
    alto = by - np.nonzero(base.any(1))[0].min()                          # alto del cuerpo de pie, en px de la hoja
    lo, hi = q.get("banda") or BANDA[q["clase"]]
    mejor = None
    for n in cells:
        m, ax, ay = celda(d, folder, atlas, n)
        m = grande(m)
        filas = [y for y in range(m.shape[0]) if m[y].any() and lo * alto <= ay - y <= hi * alto]
        if not filas:
            continue
        mx = {y: int(np.nonzero(m[y])[0].max()) for y in filas}
        punta = max(mx.values())
        if punta - ax <= 0:
            continue
        if q.get("gancho"):
            y0, y1, x0, x1 = min(filas), int(ay - .45 * alto), ax, max(punta + 1, ax + 40 / k)
        else:
            c = max(filas, key=lambda y: mx[y])
            y0 = y1 = c
            while y0 - 1 in mx and mx[y0 - 1] - ax >= .72 * (punta - ax):
                y0 -= 1
            while y1 + 1 in mx and mx[y1 + 1] - ax >= .72 * (punta - ax):
                y1 += 1
            y1 += 1
            tope = MAX_H * alto
            if y1 - y0 > tope:                                            # un arco no hace la caja más alta que medio cuerpo
                y0, y1 = max(y0, c - tope / 2), min(y1, c + tope / 2)
            x0, x1 = punta + 1 - LARGO / k, punta + 1
        b = [(x0 - ax) * k, (y0 - ay) * k - PAD, (x1 - ax) * k + PAD, (y1 - ay) * k + PAD]
        mejor = b if mejor is None else [min(mejor[0], b[0]), min(mejor[1], b[1]), max(mejor[2], b[2]), max(mejor[3], b[3])]
    if mejor is None:
        return None
    x0, y0, x1, y1 = mejor
    x1 = max(x1, MIN_TIP)                                                 # aunque el dibujo pegue pegado al cuerpo, alcanza a quien está a un paso (65 px entre centros; dos cuerpos se separan a 37): la rodilla de Marta Tere se dibuja 29 px atrás
    if x1 - x0 < MIN_W:
        x0 = x1 - MIN_W
    if y1 - y0 < MIN_H:
        c = (y0 + y1) / 2
        y0, y1 = c - MIN_H / 2, c + MIN_H / 2
    if y1 > 0:
        y0, y1 = min(y0, -MIN_H), 0
    return {"x": round(x0), "y": round(y0), "w": round(x1) - round(x0), "h": round(y1) - round(y0)}


def indices(d, atlas, cells):
    """Las celdas de «hallados» (tools/cuadros_estado.py) se piden por su nombre, no por su número."""
    if not any(isinstance(c, str) for c in cells):
        return list(cells)
    L = d["atlases"][atlas]["celdas"]
    for c in cells:
        if c not in L:
            sys.exit("%s: la hoja «%s» no tiene la celda %s" % (d["id"], atlas, c))
    return [L.index(c) for c in cells]


COPIA_ESP = ("damage", "hitstun", "blockstun", "hitstop", "pushHit", "pushBlock", "pushY", "special", "meterCost", "cancelInto", "frames", "stun")


def especial(d, folder, mid, q, previos):
    """Un especial con un dibujo que el juego no tenía: tiempos, daño y costo de otro especial SUYO; dibujo y caja, los nuevos."""
    src = previos[q["como"]]
    cells = indices(d, q["atlas"], q["cells"])
    clip = "propio_" + mid
    d["clips"][clip] = {"atlas": q["atlas"], "fps": q["fps"], "frames": cells, "loop": False, "_doc": TOOL + ": arte encontrado, %s" % ", ".join(map(str, q["cells"]))}
    hb = dict(q["caja"]) if q.get("caja") else caja(d, folder, q["atlas"], cells[q["imp"][0]:q["imp"][1] + 1], dict(q, clase="fuerte"))
    if hb is None:
        sys.exit("%s.%s: no hay punta que medir" % (d["id"], mid))
    mv = {"clip": clip, "hitbox": hb, "guardType": "low" if q.get("low") else "overhead" if q.get("overhead") else "high"}
    for k in COPIA_ESP:
        if k in src:
            mv[k] = json.loads(json.dumps(src[k]))
    for k in ("damage", "frames", "pushY", "hitstun", "stun"):
        if k in q:
            mv[k] = q[k]
    for k in ("knockdown", "launcher"):
        if q.get(k):
            mv[k] = True
    mv["noTaunt"] = True                                                      # trae dibujada su propia preparación: la pose de activación la taparía
    mv["activeIdx"] = list(q["imp"])
    f = mv["frames"]
    mv["cancelFrames"] = [f["startup"] + 1, f["startup"] + f["active"] + 2]
    if q.get("advance"):
        mv["advance"], mv["advanceFrames"] = q["advance"], q.get("avanza") or [0, q["imp"][0]]
    if q.get("lanza"):
        otro, cual, cuadro, x, y = q["lanza"]
        o = json.load(open(os.path.join(ROOT, "assets/combat", otro, otro + ".char.json"), encoding="utf-8"))["moves"][cual]["spawns"]
        mv["spawns"], mv["spawnFrame"] = dict(o, offsetX=x, offsetY=y, **(q.get("bola") or {})), cuadro
        mv["hitFrames"] = []                                                  # el brazo no pega: pega lo que lanza
    mv["name"], mv["nameSrc"] = q["name"], q.get("src", "generico (TODO: VERIFICAR con el usuario)")
    mv["_propios"] = "%s: arte encontrado el 2026-12-24 (sources/cuadros_2026-12-24/). Tiempos y daño como «%s». DISEÑO, TODO: VERIFICAR jugando" % (TOOL, src.get("name", q["como"]))
    return mv


def golpe(d, folder, mid, q, previos):
    if q["clase"] == "especial":
        return especial(d, folder, mid, q, previos)
    c = CLASES[q["clase"]]
    S, A, R = c["startup"], c["active"], c["recovery"]
    if "de" in q:
        src = previos[q["de"]]
        clip, idx, hb = src["clip"], list(src.get("activeIdx") or [src["hitFrames"][0], src["hitFrames"][-1]]), dict(src["hitbox"])
        if q.get("mide"):
            cl = d["clips"][clip]
            hb = caja(d, folder, cl.get("atlas", "base"), cl["frames"][idx[0]:idx[1] + 1], q)
        if q.get("caja"):
            hb = dict(q["caja"])
        como = "mismo dibujo%s que «%s» (%s), con fuerza de golpe normal" % ("" if q.get("mide") or q.get("caja") else " y caja", src.get("name", q["de"]), q["de"])
    else:
        clip, idx, cel = "propio_" + mid, list(q["imp"]), indices(d, q["atlas"], q["cells"])
        d["clips"][clip] = {"atlas": q["atlas"], "fps": q["fps"], "frames": cel, "loop": False, "_doc": TOOL + (": celdas de su propia hoja" if cel == q["cells"] else ": arte encontrado, " + ", ".join(map(str, q["cells"])))}
        hb = caja(d, folder, q["atlas"], cel[idx[0]:idx[1] + 1], q)
        if q.get("caja"):
            hb = dict(q["caja"])
        como = "celdas %s de %s; impacto [%d, %d]" % (q["cells"], q["atlas"], idx[0], idx[1])
    if hb is None:
        sys.exit("%s.%s: no hay punta que medir a esa altura; hace falta banda o caja a mano" % (d["id"], mid))
    dmg = q.get("damage", c["damage"])
    if q["clase"].startswith("aire"):
        return {"clip": clip, "hitbox": hb, "guardType": "overhead", "damage": dmg, "hitstun": 15, "blockstun": 10, "hitstop": c["hitstop"], "pushHit": c["pushHit"],
                "pushBlock": c["pushBlock"], "pushY": 0, "air": True, "frames": {"startup": S, "active": A, "recovery": R}, "activeIdx": idx, "cancelInto": [], "name": q["name"],
                "nameSrc": "generico", "_propios": "%s: %s. Clase %s. DISEÑO, TODO: VERIFICAR jugando" % (TOOL, como, q["clase"])}
    mv = {"clip": clip, "hitbox": hb, "guardType": "overhead" if q.get("overhead") else "low" if q.get("low") else "high", "damage": dmg,
          "hitstun": c["advHit"] + A - 1 + R, "blockstun": c["advBlock"] + A - 1 + R, "hitstop": c["hitstop"], "pushHit": c["pushHit"], "pushBlock": c["pushBlock"],
          "pushY": -5 if q["clase"] == "barrida" else 0, "frames": {"startup": S, "active": A, "recovery": R}, "activeIdx": idx, "cancelFrames": [S + 1, S + A + 2],
          "cancelInto": list(d["_cancel"]), "name": q["name"], "nameSrc": "generico (TODO: VERIFICAR con el usuario)"}
    if q["clase"] == "barrida":
        mv["knockdown"] = True
        mv["cancelInto"] = []
    if q["clase"] in ("barrida", "bajo") or q.get("crouch"):
        mv["crouch"] = True
    if q.get("advance"):
        mv["advance"], mv["advanceFrames"] = q["advance"], [0, idx[0]]
    mv["_propios"] = "%s: %s. Clase %s. DISEÑO, TODO: VERIFICAR jugando" % (TOOL, como, q["clase"])
    return mv


def aplica_traje(path, base, q):
    """El traje pelea IGUAL que el original (tools/trajes_test.mjs): mismos golpes, cajas y entradas; solo cambian los dibujos, que salen de las
    celdas equivalentes de su propia hoja (misma cuadrícula)."""
    antes = open(path, encoding="utf-8").read()
    d = json.loads(antes)
    prev = (d.pop("_antesPropios", None) or {}).get("clips") or {}
    for k, v in prev.items():
        d["clips"][k]["frames"] = v
    for k in [k for k in d["clips"] if k.startswith("propio_")]:
        del d["clips"][k]
    copia = json.loads(json.dumps(base))
    d["moves"], d["inputs"] = copia["moves"], copia["inputs"]
    for k, c in copia["clips"].items():
        if not k.startswith("propio_"):
            continue
        x, y = base["atlases"][c["atlas"]], d["atlases"].get(c["atlas"])
        if not y or (x["columns"], x["rows"]) != (y["columns"], y["rows"]) or c["atlas"] == "base" and d["clips"]["idle"].get("atlas") != "base":
            sys.exit("%s: %s usa celdas que su traje no tiene" % (d["id"], k))
        d["clips"][k] = c
    if q.get("salto"):
        j, crouch = d["clips"]["jump_mobility"], d["clips"]["crouch_guard"]["frames"][0]
        d["_antesPropios"] = {"clips": {"jump_mobility": list(j["frames"])}}
        aire = j["frames"][len(j["frames"]) // 2]
        j["frames"] = [crouch] + [aire] * (len(q["salto"]) - 2) + [crouch]
    return antes, json.dumps(d, ensure_ascii=False, indent=2) + "\n", d


def hereda(d, viejo, nuevo):
    """ADELANTE + botón conserva el paso al frente del golpe que sustituye. Los de fábrica avanzaban 4-5 px por cuadro y pegaban a 167-199 px;
    con el dibujo nuevo y sin su avance, 23 se quedaban en 83-135 y la CPU (y quien juega) fallaba: Cachorro pasó de ganar la mitad a ninguna."""
    if not viejo or viejo == nuevo or viejo not in d["moves"]:
        return
    o, v = d["moves"][viejo], d["moves"][nuevo]
    if (o.get("advance") or 0) >= 3:
        for k in ("frames", "damage", "hitstun", "blockstun", "hitstop", "pushHit", "pushBlock", "advance"):
            if k in o:
                v[k] = json.loads(json.dumps(o[k]))
        v["advanceFrames"] = [0, v["activeIdx"][1]]
        v["_paso"] = "tiempos, daño y avance de %s, al que sustituye en adelante + botón" % viejo
        return
    pasos = v["frames"]["startup"] + v["frames"]["active"]
    falta = o["hitbox"]["x"] + o["hitbox"]["w"] - (v["hitbox"]["x"] + v["hitbox"]["w"]) - (v.get("advance") or 0) * pasos
    if falta > 8:
        v["advance"] = min(3, (v.get("advance") or 0) + -(-2 * falta // pasos) / 2)
        v["advanceFrames"] = [0, v["activeIdx"][1]]


def aplica(cid, path, q):
    antes = open(path, encoding="utf-8").read()
    d = json.loads(antes)
    folder = os.path.dirname(path)
    I = d["inputs"]
    # quitar lo que esta herramienta puso antes (idempotente aunque cambie la lista)
    propios = [m for m, v in d["moves"].items() if "_propios" in v]
    prev = d.pop("_antesPropios", None) or {}
    for m, v in (prev.pop("moves", None) or {}).items():
        for c, x in v.items():
            if x is None:
                d["moves"][m].pop(c, None)
            else:
                d["moves"][m][c] = x
    for k, v in prev.items():
        if k == "clips":
            continue
        grp, b = k.split(".")
        if v is None:
            I.get(grp, {}).pop(b, None)
            if grp in I and not I[grp]:
                del I[grp]
        else:
            I.setdefault(grp, {})[b] = v
    for m in propios:
        del d["moves"][m]
    for k in [k for k in d["clips"] if k.startswith("propio_")]:
        del d["clips"][k]
    I["specials"] = [x for x in I["specials"] if x["move"] not in propios]
    for v in d["moves"].values():
        if v.get("cancelInto"):
            v["cancelInto"] = [x for x in v["cancelInto"] if x not in propios]
    I.pop("chain", None)
    I.pop("nearRange", None)
    esp = [s["move"] for s in I["specials"]] + [s["move"] for s in I.get("supers", [])] + [s["move"] for s in I.get("hidden", [])]
    ref = d["moves"][(I.get("forward") or {}).get("kick") or I["forward"]["punch"]].get("cancelInto") or []
    d["_cancel"] = [m for m in ref if m in esp]
    saltos = prev.get("clips") or {}
    for k, v in saltos.items():
        d["clips"][k]["frames"] = v
    if q.get("salto"):
        clipsal = {"jump_mobility": list(d["clips"]["jump_mobility"]["frames"])}
        d["clips"]["jump_mobility"]["frames"] = list(q["salto"])
    else:
        clipsal = None
    toca = {}
    for mid, r in (q.get("arregla") or {}).items():
        mv = d["moves"][mid]
        toca[mid] = {c: mv.get(c) for c in ("clip", "activeIdx", "hitFrames", "hitbox", "_arreglo")}
        if r["cells"]:
            at = r["atlas"] or d["clips"][mv["clip"]].get("atlas", "base")
            d["clips"]["propio_" + mid] = {"atlas": at, "fps": r["fps"], "frames": r["cells"], "loop": False, "_doc": TOOL + ": arreglo, celdas de su propia hoja"}
            mv["clip"] = "propio_" + mid
        mv["activeIdx"] = list(r["imp"])
        if mv.get("hitFrames"):
            mv["hitFrames"] = list(range(r["imp"][0], r["imp"][1] + 1))
        cl = d["clips"][mv["clip"]]
        if r.get("fija"):
            mv["hitbox"] = dict(r["fija"])
        if r["mide"]:
            hb = caja(d, folder, cl.get("atlas", "base"), cl["frames"][r["imp"][0]:r["imp"][1] + 1], dict(r, clase=r.get("clase") or ("fuerte" if "punch" in mid else "kick")))
            if hb is None:
                sys.exit("%s.%s: arreglo sin punta que medir" % (cid, mid))
            mv["hitbox"] = hb
        mv["_arreglo"] = "%s: impacto en el cuadro que pega%s%s. El original está en _antesPropios" % (TOOL, " y caja medida ahí" if r["mide"] else "", ", clip más corto" if r["cells"] else "")
    previos = {k: v for k, v in d["moves"].items()}
    # lo que agregan después tools/agarres.py y golpes_ralf.py va siempre al final de las listas
    luego = {"super_agarre"} | {k for k, v in previos.items() if "_ralf" in v} | (set() if "command_grab" in (d.get("_antesAgarres") or {}).get("moves", {}) else {"command_grab"})
    for mid, mq in q["moves"].items():
        if mid in d["moves"]:
            sys.exit("%s: ya existe un golpe %s" % (cid, mid))
        d["moves"][mid] = golpe(d, folder, mid, mq, previos)
        if mq["clase"] == "especial":
            mo, bo = mq["entrada"]
            if any(x["motion"] == mo and x["button"] == bo for x in I["specials"]):
                sys.exit("%s.%s: %s+%s ya tiene especial" % (cid, mid, mo, bo))
            i = next((i for i, x in enumerate(I["specials"]) if "_agarres" in x or "_ralf" in x), len(I["specials"]))   # antes de los que ponen agarres.py y golpes_ralf.py
            I["specials"].insert(i, {"motion": mo, "button": bo, "move": mid})
            for v in d["moves"].values():                                     # se encadena desde lo mismo que el especial del que copia
                if mq["como"] in (v.get("cancelInto") or []) and mid not in v["cancelInto"]:
                    L = v["cancelInto"]
                    j = next((j for j, x in enumerate(L) if x in luego), len(L))
                    v["cancelInto"] = L[:j] + [mid] + L[j:]
    del d["_cancel"]
    guarda = {}
    for k, m in (q.get("inputs") or {}).items():
        grp, b = k.split(".")
        guarda[k] = (I.get(grp) or {}).get(b)
        I.setdefault(grp, {})[b] = m
    for b in ("punch", "kick"):
        hereda(d, guarda.get("forward." + b), I["forward"].get(b))
    I["chain"] = {k: list(v) for k, v in q["chain"].items()}
    if "vestia" in I:                                                      # listas del modo transformado (el motor las lee con inputsOf)
        for k in ("crouch", "near", "forwardClose", "chain"):
            I["vestia"].pop(k, None)
        for k, v in (q.get("vestia") or {}).items():
            I["vestia"][k] = {b: (list(x) if isinstance(x, list) else x) for b, x in v.items()}
    if toca:
        guarda["moves"] = toca
    if clipsal:
        guarda["clips"] = clipsal
    if guarda:
        d["_antesPropios"] = guarda
    for b, L in list(I["chain"].items()) + list((I.get("vestia") or {}).get("chain", {}).items()):
        vistos = {}
        for m in L:
            if m not in d["moves"]:
                sys.exit("%s: la cadena pide %s y no existe" % (cid, m))
            v, cl = d["moves"][m], d["clips"][d["moves"][m]["clip"]]
            i0 = (v.get("activeIdx") or [len(cl["frames"]) // 2])[0]
            q0 = (cl.get("atlas", "base"), cl["frames"][min(i0, len(cl["frames"]) - 1)])
            if q0 in vistos:
                sys.exit("%s: en la cadena de %s, %s y %s pegan con el mismo dibujo %s" % (cid, b, vistos[q0], m, q0))
            vistos[q0] = m
    return antes, json.dumps(d, ensure_ascii=False, indent=2) + "\n", d


def main():
    a = sys.argv[1:]
    check, solo = "--check" in a, (a[a.index("--solo") + 1].split(",") if "--solo" in a else None)
    roster = [c for c in json.load(open(os.path.join(ROOT, "data/roster.json"), encoding="utf-8"))["characters"] if c.get("status") == "playable"]
    faltan, malos, total = [c["id"] for c in roster if c["id"] not in Q], [], 0
    if faltan:
        sys.exit("sin datos: " + ", ".join(faltan))
    for c in roster:
        if solo and c["id"] not in solo:
            continue
        original = None
        for folder, char in [(c["dir"], c["char"])] + [(t["dir"], t["char"]) for t in c.get("trajes", [])]:
            path = os.path.join(ROOT, folder, char)
            if original is None:
                antes, nuevo, d = aplica(c["id"], path, Q[c["id"]])
                original = json.loads(nuevo)
                total += len(Q[c["id"]]["moves"])
            else:
                antes, nuevo, d = aplica_traje(path, original, Q[c["id"]])
            if "--lista" in a:
                for m in Q[c["id"]]["moves"]:
                    v = d["moves"][m]
                    print("%-26s %-16s %-22s %s %s" % (c["id"], m, v["name"], v["hitbox"], v["guardType"]))
            if nuevo != antes and json.loads(nuevo) != json.loads(antes):                # el puro orden de las claves no cuenta (cuadros_estado.py también escribe aquí)
                malos.append(char)
                if not check:
                    open(path, "w", encoding="utf-8").write(nuevo)
    print("%d golpes en %d luchadores" % (total, len(roster) if not solo else len(solo)))
    if check and malos:
        sys.exit("FALTA: " + ", ".join(malos))
    print("sin cambios" if not malos else ("escrito: %d archivos" % len(malos)))


main()
