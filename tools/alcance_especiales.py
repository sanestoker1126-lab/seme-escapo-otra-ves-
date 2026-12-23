#!/usr/bin/env python3
"""Avance para los especiales que no llegaban al rival. Idempotente. Uso (desde la raíz; solo Python):
    python3 -I tools/alcance_especiales.py [--check]

Revisión del juego completo (2026-12-22c). Un especial llega de mediana a 164 px (de centro a centro) y un puño a unos 100. Veintiuno, por
comando, llegaban menos que un golpe gratis, aunque cuestan una carga: el «Pisotón» de El Patrón no conectaba a NINGUNA distancia. La
caja está bien (coincide con lo pintado, medido en los 605 golpes con caja): es que el dibujo es corto y el movimiento no avanzaba, y
los demás sí avanzan. Medido antes y después en qa/runs/2026-12-22c/alcance_especiales.txt; lo vigila tools/distancia_test.mjs.

advance = px por cuadro que avanza hasta su último cuadro de golpe (los demás especiales con avance usan de 4 a 7). Es el menor que hace
llegar: 118 px a un especial, 130 a un súper y 92 a un gancho antiaéreo (que en KOF es corto). No toca daños, tiempos, cajas ni dibujos.
DISEÑO. TODO: VERIFICAR jugando.
"""
import json
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
TOOL = "tools/alcance_especiales.py"
AVANCE = {
    "diego_cancha": {"uppercut": 0.75},
    "mateo": {"tajo_descendente": 0.75},
    "nadia": {"rodilla_ascendente": 0.75},
    "gasu_harlequin": {"ascendente_fuego": 1},
    "luchador_v2": {"barrida": 1},
    "don_garras": {"uppercut": 0.75},
    "sofi": {"empuje_navideno": 0.75, "giro_liston": 0.75},
    "el_aedillo": {"barrida": 0.75},
    "el_paisa_sistem": {"barrida": 0.75},
    "personaje_complementario": {"barrida": 0.75, "super": 0.75},
    "personaje_maestro": {"barrida": 0.75},
    "peleadora": {"golpe_palma": 0.75, "gancho_ascendente": 0.75},
    "chimuelo": {"barrida": 0.75},
    "el_dengue": {"barrida": 0.75},
    "el_prisionero": {"barrida": 1.5},
    "el_patron": {"proyectil": 0.75, "barrida": 1.75, "impacto_final": 1.25},
}


def main():
    check, malos, n = "--check" in sys.argv[1:], [], 0
    combat = os.path.join(ROOT, "assets/combat")
    for cid, movs in AVANCE.items():
        for folder in [cid] + [x for x in sorted(os.listdir(combat)) if x.startswith(cid + "_oscuro")]:   # el traje pega igual que el normal
            path = os.path.join(combat, folder, folder + ".char.json")
            antes = open(path, encoding="utf-8").read()
            d = json.loads(antes)
            for mv, px in movs.items():
                m = d["moves"][mv]
                if m.get("advance") and not str(m.get("_advance", "")).startswith(TOOL):
                    sys.exit("%s.%s ya avanzaba por su cuenta: revisar" % (folder, mv))
                m["advance"] = px
                m["_advance"] = TOOL + ": su dibujo es corto y no avanzaba, no llegaba al rival. DISEÑO, TODO: VERIFICAR jugando."
                n += 1
            nuevo = json.dumps(d, ensure_ascii=False, indent=2) + "\n"
            if nuevo != antes:
                malos.append(folder)
                if not check:
                    open(path, "w", encoding="utf-8").write(nuevo)
    if check and malos:
        sys.exit("FALTA: " + ", ".join(malos))
    print("%d movimientos · " % n + ("sin cambios" if not malos else "escrito: " + ", ".join(malos)))


main()
