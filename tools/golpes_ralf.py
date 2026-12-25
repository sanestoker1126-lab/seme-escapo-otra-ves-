#!/usr/bin/env python3
"""Golpes en estilo Ralf (13.ª, 2026-12-24, a petición: «golpes en estilos de pelea como los de Ralf, también de KOF»).

    python3 tools/golpes_ralf.py            # escribe los *.char.json
    python3 tools/golpes_ralf.py --check    # falla si falta algo por escribir

Con los MISMOS dibujos que cada quien ya puso para sus agarres (tabla Q de tools/agarres.py: puno1-3, embiste, salta, azota) arma cuatro golpes:
  rafaga_punos     machacar Puño (inputs.mash): lluvia de puños alternados; al soltar, el remate que lo manda lejos. Gratis.
  puno_bomba       botón Especial en el aire (inputs.airSpecial): se detiene y baja en diagonal con el puño; revienta al tocar el piso. 1 carga.
  embestida_punos  ←↙↓… corre pegando y remata (los ligeros) · 1 carga     } uno de los dos por luchador,
  punetazo_cargado se agacha, carga y suelta un puñetazo que rompe la guardia (los pesados) · 1 carga     } en ← ↙ ↓ ↘ → al revés + Patada
Se corre después de tools/agarres.py; es idempotente y los trajes salen igual. Daños y tiempos: DISEÑO, TODO: VERIFICAR jugando."""
import json
import os
import sys

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from agarres import Q, ROOT, celda, centro, hoja  # noqa: E402

TOOL = "tools/golpes_ralf.py"
CARGADO = {"personaje_08", "semillas", "cochibomba", "mateo", "garravas", "regente", "cadena", "morado", "carmesi", "mecanico", "morado_urbano", "gordo", "don_garras",
           "wasita", "personaje_complementario", "el_prisionero", "el_patron", "el_aedillo", "diego_cancha", "bigotes"}
NOMBRES = {"rafaga_punos": "Ráfaga de puños", "puno_bomba": "Puño bomba", "embestida_punos": "Embestida a puñetazos", "punetazo_cargado": "Puñetazo cargado"}
PROPIOS = {"mateo": {"rafaga_punos": "Ráfaga de estocadas", "puno_bomba": "Estocada en picada", "punetazo_cargado": "Estocada cargada"},
           "el_dengue": {"rafaga_punos": "Ráfaga de trapeadazos", "puno_bomba": "Trapeadazo en picada", "embestida_punos": "Embestida a trapeadazos"}}
NUEVOS = tuple(NOMBRES)


def rol(d, papeles, r):
    at, c = papeles[r].split("@")[0].split(":") if ":" in papeles[r] else ("base", papeles[r].split("@")[0])
    return hoja(d, at), int(c.split()[0])


def punta(d, folder, at, n):
    """Hasta dónde llega el puño: lo más adelantado del dibujo entre la cintura y la cabeza, en px de la arena desde los pies."""
    m, ax, ay = celda(d, folder, at, n)
    k = d["renderScale"]
    a, b = int(max(0, ay - 135 / k)), int(max(1, ay - 48 / k))
    xs = np.nonzero(m[a:b].sum(0) >= 3)[0]
    return (xs.max() + 1 - ax) * k if len(xs) else 0


def clip(d, papeles, orden, v, fps=14, centro_de=None, folder=None):
    """orden: papeles o «idle». Un solo clip puede juntar celdas de varias hojas (hojas)."""
    H, F = [], []
    for r in orden:
        if r == "idle":
            i = d["clips"].get("idle" + v) or d["clips"]["idle"]
            at, n = i.get("atlas", "base"), i["frames"][0]
        else:
            at, n = rol(d, papeles, r + v if r + v in papeles else r)
        H.append(at)
        F.append(n)
    c = {"atlas": H[0], "fps": fps, "frames": F, "loop": False}
    if len(set(H)) > 1:
        c["hojas"] = H
    if centro_de is not None:
        c["centro"] = centro(d, folder, H[centro_de], F[centro_de])
    c["_doc"] = TOOL + ": " + " · ".join(orden)
    return c


ORDEN = {"rafaga_punos": ["idle", "puno1", "puno2", "puno1", "puno2", "puno1", "puno2", "puno1", "puno3", "puno3", "idle"],
         "puno_bomba": ["salta", "puno3", "azota", "azota", "idle"],
         "embestida_punos": ["embiste", "puno1", "puno2", "puno1", "puno2", "puno1", "puno3", "puno3", "idle"],
         "punetazo_cargado": ["azota", "azota", "azota", "embiste", "puno3", "puno3", "idle"]}


def clips(d, folder, papeles):
    C = {}
    for v in ("", "_vestia") if "toma_vestia" in papeles else ("",):
        for m, o in ORDEN.items():
            C["ralf_" + m + v] = clip(d, papeles, o, v, centro_de=1 if m == "puno_bomba" else None, folder=folder)
    return C


def movs(d, folder, papeles, cid, tierra):
    t = [punta(d, folder, *rol(d, papeles, r)) for r in ("puno1", "puno2", "puno3")]
    corto, largo = max(62, min(t[0], t[1]) + 4), max(66, t[2] + 4)
    fin = [x["move"] for g in ("supers", "hidden") for x in d["inputs"].get(g, []) if x["move"] != "super_agarre"]
    nom = dict(NOMBRES, **PROPIOS.get(cid, {}))

    def caja(x1, y0, y1, x0=12):
        return {"x": x0, "y": y0, "w": round(x1) - x0, "h": y1 - y0}
    com = {"seco": .62, "nameSrc": "generico (TODO: VERIFICAR con el usuario)", "_ralf": TOOL + ": DISEÑO, TODO: VERIFICAR jugando"}
    M = {
        "rafaga_punos": dict({"clip": "ralf_rafaga_punos", "frames": {"startup": 5, "active": 40, "recovery": 18}, "activeIdx": [1, 8], "rafaga": {"hits": 8, "medio": .6}, "mash": {"min": 3, "gap": 16},
                              "hitbox": caja(corto, -124, -50), "guardType": "high", "damage": 40, "guardDamage": 26, "hitstun": 18, "blockstun": 11, "hitstop": 10, "pushHit": 9, "pushBlock": 3, "pushY": -7,
                              "launcher": True, "advance": 1.3, "advanceFrames": [1, 8], "cancelInto": fin, "cancelFrames": [6, 47], "name": nom["rafaga_punos"]}, **com),
        "puno_bomba": dict({"clip": "ralf_puno_bomba", "air": True, "special": True, "noTaunt": True, "frames": {"startup": 8, "active": 44, "recovery": 18}, "activeIdx": [1, 1], "rafaga": 0,
                            "picada": {"vx": 7.5, "vy": 11, "giro": 38, "onda": 58, "shake": 9}, "hitbox": {"x": 2, "y": -104, "w": 58, "h": 84}, "guardType": "overhead", "damage": 26, "guardDamage": 24,
                            "hitstun": 22, "blockstun": 15, "hitstop": 11, "pushHit": 6, "pushBlock": 4, "pushY": -7, "launcher": True, "cancelInto": [], "name": nom["puno_bomba"]}, **com),
    }
    if tierra == "embestida_punos":
        M[tierra] = dict({"clip": "ralf_embestida_punos", "special": True, "noTaunt": True, "frames": {"startup": 9, "active": 30, "recovery": 18}, "activeIdx": [1, 6], "rafaga": {"hits": 6, "medio": .6},
                          "hitbox": caja(corto, -124, -50), "guardType": "high", "damage": 34, "guardDamage": 24, "hitstun": 20, "blockstun": 13, "hitstop": 10, "pushHit": 9, "pushBlock": 4, "pushY": -8,
                          "launcher": True, "advance": 8.5, "advanceFrames": [0, 4], "cancelInto": fin, "cancelFrames": [10, 41], "name": nom[tierra]}, **com)
    elif tierra:
        M[tierra] = dict({"clip": "ralf_punetazo_cargado", "special": True, "noTaunt": True, "frames": {"startup": 24, "active": 4, "recovery": 24}, "activeIdx": [4, 4], "rafaga": 0,
                          "hitbox": caja(largo, -126, -48), "guardType": "high", "damage": 34, "guardDamage": 62, "hitstun": 24, "blockstun": 17, "hitstop": 15, "pushHit": 13, "pushBlock": 6, "pushY": -7,
                          "launcher": True, "advance": 11, "advanceFrames": [3, 4], "tope": round(largo) + 14, "cancelInto": fin, "cancelFrames": [25, 34], "name": nom[tierra]}, **com)
    if cid == "mateo":                                                    # pega con la espada: suena y salta como filo
        for v in M.values():
            v["flavor"] = "blade"
    return M


def quita(d):
    for k in [k for k in d["clips"] if k.startswith("ralf_")]:
        del d["clips"][k]
    for k in [k for k, v in d["moves"].items() if "_ralf" in v]:
        del d["moves"][k]
    for v in d["moves"].values():
        if "cancelInto" in v:
            v["cancelInto"] = [x for x in v["cancelInto"] if x not in NUEVOS]
    I = d["inputs"]
    for J in (I, I.get("vestia") or {}):
        if "specials" in J:
            J["specials"] = [x for x in J["specials"] if x.get("_ralf") is None]
    I.pop("mash", None)
    I.pop("airSpecial", None)


def aplica(folder, char, cid, base):
    path = os.path.join(ROOT, folder, char)
    antes = open(path, encoding="utf-8").read()
    d = json.loads(antes)
    F0, papeles = os.path.join(ROOT, folder), Q[cid]["papeles"]
    orden = list(d["moves"])
    quita(d)
    I = d["inputs"]
    libre = not any(x["motion"] == "hcb" and x["button"] == "kick" for x in I["specials"])
    tierra = ("punetazo_cargado" if cid in CARGADO else "embestida_punos") if libre else None
    C = clips(d, F0, papeles)
    for m in ("punetazo_cargado", "embestida_punos"):
        if m != tierra:
            for v in ("", "_vestia"):
                C.pop("ralf_" + m + v, None)
    d["clips"].update(C)
    if base is None:
        suyos = {x["move"] for x in I["specials"]}
        d["moves"].update(movs(d, F0, papeles, cid, tierra))
        I["mash"] = {"punch": "rafaga_punos"}
        I["airSpecial"] = "puno_bomba"
        if tierra:
            for J in [I] + ([I["vestia"]] if I.get("vestia") else []):
                i = next((i for i, x in enumerate(J["specials"]) if x.get("_agarres")), len(J["specials"]))
                J["specials"].insert(i, {"motion": "hcb", "button": "kick", "move": tierra, "_ralf": 1})
        if tierra == "embestida_punos":                                    # sale también encadenada desde los golpes que ya encadenaban a otro especial
            for k, v in d["moves"].items():
                if "_ralf" not in v and not v.get("special") and not v.get("super") and suyos & set(v.get("cancelInto") or []):
                    v["cancelInto"].append(tierra)
    else:
        for k in ("moves", "inputs"):
            d[k] = json.loads(json.dumps(base[k]))
    d["moves"] = {k: d["moves"][k] for k in orden + [k for k in d["moves"] if k not in orden] if k in d["moves"]}
    return path, antes, d


def main():
    check = "--check" in sys.argv[1:]
    roster = [c for c in json.load(open(os.path.join(ROOT, "data/roster.json"), encoding="utf-8"))["characters"] if c.get("status") == "playable"]
    malos, n, cuenta = [], 0, {}
    for c in roster:
        base = None
        for folder, char in [(c["dir"], c["char"])] + [(t["dir"], t["char"]) for t in c.get("trajes", [])]:
            path, antes, d = aplica(folder, char, c["id"], base)
            if base is None:
                base = json.loads(json.dumps(d))
                for m in NUEVOS:
                    cuenta[m] = cuenta.get(m, 0) + (m in d["moves"])
            n += 1
            if json.loads(antes) != d:
                malos.append(char)
                if not check:
                    open(path, "w", encoding="utf-8").write(json.dumps(d, ensure_ascii=False, indent=2) + "\n")
    print("%d luchadores y trajes · %s" % (n, " · ".join("%s %d" % x for x in cuenta.items())))
    if check and malos:
        sys.exit("FALTA: " + ", ".join(malos))
    print("sin cambios" if not malos else "escrito: %d archivos" % len(malos))


if __name__ == "__main__":
    main()
