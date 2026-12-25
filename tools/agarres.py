#!/usr/bin/env python3
"""Agarres con guion (13.ª, 2026-12-24, a petición: «añade agarres como los de Clark de KOF»).

    python3 tools/agarres.py            # escribe data/config.json (grab.guiones) y los *.char.json
    python3 tools/agarres.py --check    # falla si falta algo por escribir
    python3 tools/agarres.py --solo tobi,semillas

Cada luchador pone SUS dibujos en los papeles de un agarre (clips ll_<papel>: toma, carga, azota, salta, cae, rodilla, puno1-3, embiste) y su cuerpo
cuando lo agarran a él (ll_presa: su propio cuadro acostado; ll_bola). El movimiento lo pone el guion (tools/agarres_guiones.py). No dibuja nada: solo
celdas de sus hojas, elegidas a ojo. Se corre después de tools/cuadros_estado.py y tools/golpes_propios.py; es idempotente y los trajes salen igual."""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from agarres_guiones import GUIONES  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOL = "tools/agarres.py"
Image.MAX_IMAGE_PIXELS = None
_IM, _AN = {}, {}
PAPELES = ("toma", "carga", "azota", "salta", "cae", "rodilla", "puno1", "puno2", "puno3", "embiste", "bola", "presa")
DEL_MOTOR = {"idle", "hurt", "hurt_body", "down", "recovery_pose"}


def F(t, t2, c, s, r, nombres=None, **papeles):
    """t = GUARD+Puño · t2 = GUARD+Patada · c = llave de comando (1 carga) · s = súper agarre (2 cargas) · r = remate en el piso."""
    return dict(t=t, t2=t2, c=c, s=s, r=r, nombres=nombres or {}, papeles=papeles)


# papel = "celda celda" de la hoja base u "hoja:celda" (basta el principio del nombre de la hoja). "@-60" al final = ese dibujo ya viene inclinado 60° hacia adelante
Q = {
    "personaje_08": F("azoton", "suplex", "gigante", "castigo", "codazo", toma="spe:55", carga="poses:12", azota="29", salta="spe:30", cae="spe:97", rodilla="56", puno1="47", puno2="50", puno3="spe:5", embiste="75", bola="cua:5"),
    "wasirris": F("cadera", "rodillazos", "gigante", "rafaga", "pisoton", toma="41", carga="79", azota="45", salta="30", cae="39", rodilla="48", puno1="37", puno2="28", puno3="5", embiste="13", bola="23"),
    "valentina_niebla": F("rodillazos", "cadera", "huracarrana", "rafaga", "rodillazo", toma="36", carga="45", azota="42", salta="28", cae="39", rodilla="ene:5", puno1="ene:1", puno2="36", puno3="esp:0", embiste="19", bola="cua:2", presa="54@25"),
    "diego_cancha": F("azoton", "rodillazos", "martinete", "rafaga", "codazo", nombres={"c": "Clavada"}, toma="36", carga="79", azota="43", salta="32", cae="31", rodilla="gol:6", puno1="gol:1", puno2="gol:4", puno3="41", embiste="12", bola="33"),
    "tobi": F("azoton", "golpiza", "quebradora", "rafaga", "codazo", toma="47", carga="poses:23", azota="73", salta="40", cae="75@-55", rodilla="56", puno1="46", puno2="hal:7", puno3="50", embiste="74", bola="cua:5"),
    "semillas": F("suplex", "golpiza", "martinete", "castigo", "codazo", toma="hal:6", carga="poses:22", azota="cua:13", salta="18", cae="17", rodilla="36", puno1="29", puno2="32", puno3="hal:4", embiste="16", bola="cua:6"),
    "cochibomba": F("azoton", "rodillazos", "trapeada", "castigo", "codazo", toma="30", carga="85", azota="25", salta="22", cae="86@-60", rodilla="37", puno1="28", puno2="34", puno3="30", embiste="65", bola="cua:1"),
    "mateo": F("golpiza", "cadera", "quebradora", "rafaga", "pisoton", nombres={"t": "Estocadas", "s": "Lluvia de estocadas"}, toma="51", carga="41", azota="43", salta="35", cae="53", rodilla="56", puno1="25", puno2="31", puno3="22", embiste="17", bola="cua:2"),
    "nadia": F("rodillazos", "cadera", "huracarrana", "rafaga", "pisoton", toma="67", carga="res:0", azota="75", salta="40", cae="38", rodilla="64", puno1="54", puno2="hal:2", puno3="hal:3", embiste="27", bola="cua:7"),
    "garravas": F("azoton", "golpiza", "trapeada", "castigo", "pisoton", toma="35", carga="51", azota="61", salta="53", cae="20", rodilla="53", puno1="6", puno2="8", puno3="18", embiste="50", bola="60"),
    "regente": F("golpiza", "azoton", "quebradora", "rafaga", "pisoton", toma="38", carga="39", azota="57", salta="28", cae="hal:8", rodilla="45", puno1="36", puno2="38", puno3="72", embiste="hal:6", bola="25"),
    "cadena": F("golpiza", "azoton", "gigante", "castigo", "pisoton", toma="26", carga="res:1", azota="9", salta="13", cae="11", rodilla="12", puno1="26", puno2="24", puno3="36", embiste="11", bola="63"),
    "calavera": F("cadera", "rodillazos", "huracarrana", "rafaga", "pisoton", toma="52", carga="54", azota="15", salta="13", cae="14", rodilla="26", puno1="19", puno2="20", puno3="aabbc:6", embiste="22", bola="cua:2"),
    "morado": F("golpiza", "azoton", "martinete", "rafaga", "pisoton", toma="35", carga="11", azota="71", salta="18", cae="73", rodilla="37", puno1="40", puno2="42", puno3="65", embiste="16", bola="cua:2"),
    "cartel": F("golpiza", "cadera", "rodillo", "rafaga", "rodillazo", toma="47", carga="78", azota="42", salta="37", cae="56", rodilla="51", puno1="45", puno2="47", puno3="74", embiste="22", bola="cua:2"),
    "carmesi": F("suplex", "rodillazos", "quebradora", "castigo", "codazo", toma="19", carga="43", azota="44", salta="25", cae="29", rodilla="mel:10", puno1="19", puno2="mel:8", puno3="31", embiste="8", bola="cua:2"),
    "mecanico": F("golpiza", "azoton", "quebradora", "castigo", "pisoton", toma="37", carga="71", azota="67", salta="31", cae="32", rodilla="48", puno1="37", puno2="29", puno3="43", embiste="23", bola="cua:2"),
    "tatuado": F("golpiza", "suplex", "quebradora", "rafaga", "codazo", toma="58", carga="76", azota="60", salta="15", cae="74@-60", rodilla="38", puno1="19", puno2="20", puno3="50", embiste="73", bola="cua:2"),
    "morado_urbano": F("rodillazos", "azoton", "martinete", "rafaga", "pisoton", toma="19", carga="63", azota="29", salta="13", cae="12@-45", rodilla="25", puno1="16", puno2="21", puno3="17", embiste="11", bola="cua:2"),
    "bigotes": F("golpiza", "azoton", "gigante", "rafaga", "codazo", toma="29", carga="100", azota="57", salta="163", cae="75", rodilla="152", puno1="28", puno2="29", puno3="esp:2", embiste="18", bola="64"),
    "pocheche": F("azoton", "golpiza", "trapeada", "castigo", "codazo", toma="hal:5", carga="hal:22", azota="35", salta="31", cae="30", rodilla="45", puno1="37", puno2="39", puno3="hal:7", embiste="24", bola="cua:8"),
    "pocheche_tijeras": F("golpiza", "rodillazos", "rodillo", "rafaga", "codazo", toma="47", carga="59", azota="33", salta="27", cae="31", rodilla="39", puno1="36", puno2="47", puno3="46", embiste="14", bola="cua:2"),
    "gasu_harlequin": F("cadera", "rodillazos", "rodillo", "rafaga", "rodillazo", toma="36", carga="aabbc_g:21", azota="22", salta="28", cae="aabbc_g:14", rodilla="aabbc_g:4", puno1="aabbc_g:2", puno2="aabbc_g:8", puno3="aabbc_g:26", embiste="14", bola="cua:2"),
    "negrito_nito": F("rodillazos", "cadera", "huracarrana", "rafaga", "rodillazo", toma="18", carga="55", azota="51", salta="13", cae="14", rodilla="21", puno1="17", puno2="18", puno3="26", embiste="7", bola="cua:4"),
    "luchador_v2": F("rodillazos", "suplex", "huracarrana", "rafaga", "codazo", toma="17", carga="aabbc_g:20", azota="22", salta="12", cae="aabbc_g:21@-50", rodilla="aabbc_g:3", puno1="aabbc_g:1", puno2="aabbc_g:7", puno3="16", embiste="8", bola="cua:2"),
    "gordo": F("azoton", "suplex", "martinete", "castigo", "codazo", toma="31", carga="76", azota="58", salta="65", cae="40", rodilla="41", puno1="28", puno2="26", puno3="34", embiste="37", bola="50"),
    "don_garras": F("golpiza", "cadera", "martinete", "rafaga", "codazo", toma="22", carga="35", azota="32", salta="28", cae="25", rodilla="24", puno1="21", puno2="22", puno3="36", embiste="14", bola="cua:3"),
    "warriza_wasa": F("golpiza", "rodillazos", "rodillo", "rafaga", "pisoton", toma="30", carga="28", azota="13", salta="23", cae="24", rodilla="23", puno1="17", puno2="18", puno3="20", embiste="10", bola="cua:3"),
    "wasita": F("cadera", "golpiza", "rodillo", "rafaga", "codazo", toma="31", carga="29", azota="cua:1", salta="21", cae="22", rodilla="20", puno1="16", puno2="30", puno3="32", embiste="14", bola="cua:4"),
    "sofi": F("cadera", "golpiza", "gigante", "castigo", "pisoton", toma="54", carga="10", azota="6", salta="5", cae="9", rodilla="25", puno1="17", puno2="18", puno3="21", embiste="50", bola="cua:2", presa="5@0",   # la cargan encogida (cuadro de salto); en el piso queda con su dibujo tendido
              toma_vestia="vestia_r:44", carga_vestia="vestia_r:26", azota_vestia="vestia_r:40", salta_vestia="vestia_r:12", cae_vestia="vestia_r:14", rodilla_vestia="vestia_r:32", puno1_vestia="vestia_r:44", puno2_vestia="vestia_r:27", puno3_vestia="vestia_r:45", embiste_vestia="vestia_r:47", bola_vestia="vestia_r:13", presa_vestia="vestia_r:14@0"),
    "el_aedillo": F("golpiza", "cadera", "martinete", "rafaga", "codazo", toma="aabbc_g:2", carga="aabbc_g:21", azota="36", salta="aabbc_g:13", cae="aabbc_g:14", rodilla="aabbc_g:4", puno1="aabbc_g:2", puno2="aabbc_g:8", puno3="aabbc_g:20", embiste="8", bola="cua:2"),
    "el_paisa_sistem": F("rodillazos", "golpiza", "gigante", "rafaga", "rodillazo", toma="61", carga="201", azota="195", salta="97", cae="98", rodilla="113", puno1="129", puno2="123", puno3="170", embiste="153", bola="141"),
    "personaje_complementario": F("cadera", "azoton", "trapeada", "castigo", "rodillazo", toma="47", carga="45", azota="71", salta="25", cae="22", rodilla="51", puno1="47", puno2="64", puno3="59", embiste="13", bola="cua:9"),
    "joven_kof": F("golpiza", "cadera", "martinete", "rafaga", "pisoton", toma="gol:32", carga="gol:35", azota="sue:12", salta="50", cae="gol:28", rodilla="gol:13", puno1="gol:2", puno2="gol:9", puno3="gol:36", embiste="lar:4", bola="cua:2"),
    "personaje_maestro": F("golpiza", "suplex", "quebradora", "rafaga", "codazo", toma="gol:24", carga="gol:27", azota="sue:15", salta="sue:3", cae="gol:30", rodilla="gol:12", puno1="gol:2", puno2="gol:9", puno3="gol:28", embiste="gol:36", bola="cua:3"),
    "peleadora": F("rodillazos", "cadera", "huracarrana", "rafaga", "rodillazo", toma="gol:24", carga="gol:26", azota="sue:15", salta="sue:3", cae="gol:30", rodilla="gol:12", puno1="gol:2", puno2="gol:9", puno3="gol:28", embiste="gol:36", bola="cua:3"),
    "marta_tere": F("rodillazos", "cadera", "rodillo", "rafaga", "pisoton", toma="gol:2", carga="gol:21", azota="gol:25", salta="gol:13", cae="gol:14", rodilla="gol:4", puno1="gol:2", puno2="gol:8", puno3="gol:20", embiste="cua:3", bola="cua:8"),
    "chimuelo": F("cadera", "golpiza", "rodillo", "rafaga", "pisoton", toma="gol:2", carga="gol:21", azota="gol:18", salta="gol:13", cae="gol:14", rodilla="gol:4", puno1="gol:2", puno2="gol:8", puno3="gol:20", embiste="cua:3", bola="cua:9"),
    "el_dengue": F("golpiza", "azoton", "trapeada", "rafaga", "pisoton", nombres={"t": "Trapeadazos", "c": "Trapeada", "s": "Trapeada a fondo"}, toma="gol:20", carga="gol:21", azota="gol:22", salta="gol:13", cae="gol:14", rodilla="gol:4", puno1="gol:2", puno2="gol:20", puno3="gol:8", embiste="gol:1", bola="cua:5"),
    "el_prisionero": F("azoton", "rodillazos", "gigante", "castigo", "pisoton", toma="gol:21", carga="gol:20", azota="gol:26", salta="gol:13", cae="gol:12", rodilla="gol:4", puno1="gol:2", puno2="gol:21", puno3="gol:7", embiste="gol:12", bola="cua:6"),
    "el_patron": F("golpiza", "rodillazos", "quebradora", "rafaga", "pisoton", toma="gol:2", carga="gol:22", azota="1", salta="gol:13", cae="gol:14", rodilla="gol:4", puno1="gol:2", puno2="gol:3", puno3="gol:26", embiste="cua:4", bola="cua:8"),
}

REMATES = {"codazo": "Codazo al piso", "rodillazo": "Rodilla al piso", "pisoton": "Pisotón"}
CINE_G = {"kind": "grab", "zoom": 1.45, "freeze": 22, "dur": 40}
CINE_S = {"kind": "super", "zoom": 1.8, "freeze": 44, "dur": 72}


def hoja(d, pref):
    L = [k for k in d["atlases"] if k == pref] or [k for k in d["atlases"] if k.startswith(pref)]
    if len(L) != 1:
        sys.exit("%s: la hoja «%s» no es una sola: %s" % (d["id"], pref, L))
    return L[0]


def celda(d, folder, atlas, n):
    """Silueta de una celda y dónde tiene los pies (como la dibuja engine/pg_loader.js)."""
    a = d["atlases"][atlas]
    k = os.path.join(folder, a["file"])
    if k not in _IM:
        _IM[k] = Image.open(k).convert("RGBA")
    im = _IM[k]
    c = a.get("cell") or d.get("frameSize") or {"w": im.width // a["columns"], "h": im.height // a["rows"]}
    w, h = int(c["w"]), int(c["h"])
    if n >= a["columns"] * a["rows"]:
        sys.exit("%s: %s no tiene celda %d" % (d["id"], atlas, n))
    x, y = n % a["columns"] * w, n // a["columns"] * h
    an = a.get("anchor") or d["anchor"]
    if a.get("anchorsFile"):
        ka = os.path.join(folder, a["anchorsFile"])
        if ka not in _AN:
            _AN[ka] = json.load(open(ka, encoding="utf-8")).get("anchors") or []
        q = _AN[ka][n] if n < len(_AN[ka]) else None
        if q and not q.get("blank"):
            an = q
    m = np.array(im.crop((x, y, x + w, y + h)))[:, :, 3] > 128
    if m.sum() < 250:
        sys.exit("%s: %s %d está vacía" % (d["id"], atlas, n))
    return m, an["x"] * w, an["y"] * h


def centro(d, folder, atlas, n):
    """Centro del cuerpo respecto a los pies, en px de la arena: [adelante, arriba]. Se ignora el 2 % de cada orilla (motas, puntas de tela)."""
    m, ax, ay = celda(d, folder, atlas, n)
    ys, xs = np.nonzero(m)
    x0, x1 = np.percentile(xs, [2, 98])
    y0, y1 = np.percentile(ys, [2, 98])
    k = d["renderScale"]
    return [round(((x0 + x1) / 2 - ax) * k), round((ay - (y0 + y1) / 2) * k)]


def medio(d, folder, atlas, n):
    """Media anchura y media altura del dibujo, en px de la arena (para que un cuerpo que no está acostado no se hunda en el piso)."""
    ys, xs = np.nonzero(celda(d, folder, atlas, n)[0])
    k = d["renderScale"] / 2
    return [round((np.percentile(xs, 98) - np.percentile(xs, 2)) * k), round((np.percentile(ys, 98) - np.percentile(ys, 2)) * k)]


def clip(d, folder, papel, txt):
    giro = 0
    if "@" in txt:
        txt, g = txt.split("@")
        giro = int(g)
    at, cel = txt.split(":") if ":" in txt else ("base", txt)
    at = hoja(d, at)
    cel = [int(x) for x in cel.split()]
    return pon(d, folder, papel, at, cel, giro)


def pon(d, folder, papel, at, cel, giro, extra=""):
    c = {"atlas": at, "fps": 14, "frames": cel, "loop": False, "centro": centro(d, folder, at, cel[0])}
    if giro:
        c["giro"] = giro
    c["_doc"] = TOOL + ": papel «%s» de un agarre, celda de su propia hoja%s" % (papel, extra)
    return c


def papeles(d, folder, q, traje):
    """Los clips ll_<papel>. En un traje son las mismas celdas si su hoja tiene la misma cuadrícula (lo garantiza golpes_propios.py)."""
    C = {}
    for p, txt in q["papeles"].items():
        C["ll_" + p] = clip(d, folder, p, txt)
    if "presa" not in q["papeles"]:                                        # su cuerpo cuando lo cargan: su dibujo tendido, puesto de pie con giro 90
        k = d["clips"]["down"]
        C["ll_presa"] = pon(d, folder, "presa", k.get("atlas", "base"), [k["frames"][-1]], 90, " (tendido; giro 90 = de pie)")
    if "presa_vestia" in q["papeles"] and "@" not in q["papeles"]["presa_vestia"]:
        C["ll_presa_vestia"]["giro"] = 90
    for p, tirado in (("ll_presa", "down"), ("ll_presa_vestia", "down_vestia")):   # cargado con un dibujo que no es el tendido: hasta dónde llega y dónde queda el cuerpo al soltarlo
        if p in C and not C[p].get("giro") == 90:
            k = d["clips"][tirado]
            C[p]["medio"] = medio(d, folder, C[p]["atlas"], C[p]["frames"][0])
            C[p]["tendido"] = centro(d, folder, k.get("atlas", "base"), k["frames"][-1])
    for p in ("toma", "carga", "azota", "salta", "cae", "rodilla", "puno1", "puno2", "puno3", "embiste", "bola", "presa"):
        if "ll_" + p not in C:
            sys.exit("%s: falta el papel %s" % (d["id"], p))
    return C


def movs(d, q):
    M, N = d["moves"], q["nombres"]

    def nom(k, g):
        return N.get(k) or GUIONES[g]["nombre"]
    base = {"clip": "ll_toma", "nameSrc": "generico (TODO: VERIFICAR con el usuario)", "_agarres": TOOL + ": DISEÑO, TODO: VERIFICAR jugando"}
    cae = lambda g: GUIONES[g]["fin"][1] == "piso"                          # noqa: E731  solo hay remate si el rival queda tendido ahí mismo
    R = {}
    t = dict((M.get("throw") or {}), type="throw")
    # el mismo alcance y daño para todos (como mínimo): tres traían 12 y 14 de daño, y su llave cuesta una carga como las demás
    R["throw"] = dict(t, **dict(base, guion=q["t"], range=max(70, t.get("range") or 0), damage=max(30, t.get("damage") or 0), name=nom("t", q["t"])))
    R["throw2"] = dict(base, type="throw", guion=q["t2"], range=R["throw"]["range"], damage=R["throw"]["damage"], hitstop=10, name=nom("t2", q["t2"]))
    c = dict((M.get("command_grab") or {}), type="command_grab")
    suyo = c.get("name") if c.get("name") not in (None, "Llave de Comando") else None    # el nombre que ya traía manda
    R["command_grab"] = dict(c, **dict(base, guion=q["c"], range=max(86, c.get("range") or 0), damage=max(40, c.get("damage") or 0), hitstop=13, cinematic=CINE_G, special=True, name=N.get("c") or suyo or GUIONES[q["c"]]["nombre"]))
    if suyo and not N.get("c"):
        R["command_grab"]["nameSrc"] = c.get("nameSrc", "datos")
    R["super_agarre"] = dict(base, type="command_grab", super=True, guion=q["s"], range=88, damage=60, hitstop=16, cinematic=CINE_S, name=nom("s", q["s"]))
    R["remate_piso"] = dict(base, type="remate", guion=q["r"], range=0, damage=8, hitstop=9, meterGain=0, name=REMATES[q["r"]])
    for k in ("throw", "throw2", "command_grab"):
        for x in ("tossX", "tossY", "tossFrame", "hold", "cancelInto"):     # del agarre anterior; el guion los sustituye
            R[k].pop(x, None)
        if cae(R[k]["guion"]):
            R[k]["sigue"] = "remate_piso"
    return R


def quita(d):
    """Deja el archivo como estaba antes de esta herramienta."""
    prev = d.pop("_antesAgarres", None)
    for k in [k for k in d["clips"] if k.startswith("ll_")]:
        del d["clips"][k]
    for k in [k for k, v in d["moves"].items() if "_agarres" in v]:
        del d["moves"][k]
    if prev:
        d["moves"].update(json.loads(json.dumps(prev["moves"])))
    I = d["inputs"]
    for g in ("specials", "supers"):
        if g in I:
            I[g] = [x for x in I[g] if x.get("_agarres") is None]
    fuera = {"super_agarre"} | (set() if "command_grab" in d["moves"] else {"command_grab"})
    for v in d["moves"].values():
        if v.get("cancelInto"):
            v["cancelInto"] = [x for x in v["cancelInto"] if x not in fuera]
    return prev


def encadena(d):
    """Desde un golpe normal que conecta se entra a la llave (y al súper agarre) igual que a sus demás especiales y súpers."""
    M, I = d["moves"], d["inputs"]
    esp = {x["move"] for x in I["specials"]} - {"command_grab"}
    sup = {x["move"] for x in I.get("supers", [])} - {"super_agarre"}
    for v in M.values():
        L = v.get("cancelInto")
        if not L or v.get("air") or v.get("special") or v.get("super") or v.get("hidden") or v.get("type") or "_ralf" in v:
            continue
        for n, de in (("command_grab", esp), ("super_agarre", sup)):
            if n not in L and de & set(L):
                L.insert(next((i for i, x in enumerate(L) if "_ralf" in M.get(x, {})), len(L)), n)    # antes de lo que pone golpes_ralf.py


def aplica(folder, char, q, base):
    path = os.path.join(ROOT, folder, char)
    antes = open(path, encoding="utf-8").read()
    d = json.loads(antes)
    F0 = os.path.join(ROOT, folder)
    orden = list(d["moves"])
    quita(d)
    d["clips"].update(papeles(d, F0, q, base is not None))
    if base is None:
        prev = {k: d["moves"][k] for k in ("throw", "command_grab") if k in d["moves"]}
        nuevos = movs(d, q)
        d["_antesAgarres"] = {"moves": prev}
        d["moves"].update(nuevos)
        I = d["inputs"]
        if not any(x["move"] == "command_grab" for x in I["specials"]):
            if any(x["motion"] == "hcf" and x["button"] == "kick" for x in I["specials"]):
                sys.exit("%s: ←↙↓↘→ + Patada ya tiene especial" % d["id"])
            I["specials"].append({"motion": "hcf", "button": "kick", "move": "command_grab", "_agarres": 1})
        for g in ("specials", "supers", "hidden"):
            if any(x.get("motion") == "hcf" and x["button"] == "punch" for x in I.get(g, [])):
                sys.exit("%s: ←↙↓↘→ + Puño ya está ocupado" % d["id"])
        I.setdefault("supers", []).append({"motion": "hcf", "button": "punch", "move": "super_agarre", "_agarres": 1})
        V = I.get("vestia")
        if V:                                                              # las listas del modo transformado son otras
            for g in ("specials", "supers"):
                V[g] = [x for x in V.get(g, []) if x.get("_agarres") is None]
            V["specials"].append({"motion": "hcf", "button": "kick", "move": "command_grab", "_agarres": 1})
            V["supers"].append({"motion": "hcf", "button": "punch", "move": "super_agarre", "_agarres": 1})
        encadena(d)
    else:                                                                  # el traje pelea IGUAL que el original
        for k in ("moves", "inputs", "_antesAgarres"):
            d[k] = json.loads(json.dumps(base[k]))
    d["moves"] = {k: d["moves"][k] for k in orden + [k for k in d["moves"] if k not in orden] if k in d["moves"]}
    usa(d, q)
    return path, antes, d


def usa(d, q):
    """Todo papel que pide un guion suyo, o uno de cualquiera (cuando lo agarran a él), existe."""
    for k in (q["t"], q["t2"], q["c"], q["s"], q["r"]):
        for x in GUIONES[k]["a"]:
            r = x[1].lstrip("-")
            if "ll_" + r not in d["clips"] and r not in DEL_MOTOR:
                sys.exit("%s: el guion %s pide «%s»" % (d["id"], k, r))


def config(check):
    """grab.guiones de data/config.json, como texto (el archivo está formateado a mano)."""
    path = os.path.join(ROOT, "data/config.json")
    s = open(path, encoding="utf-8").read()
    j = lambda x: json.dumps(x, ensure_ascii=False, separators=(", ", ":"))  # noqa: E731
    L = []
    for g, q in GUIONES.items():
        L.append('      "%s": {%s}' % (g, ", ".join('"%s": %s' % (k, j(v)) for k, v in q.items())))
    bloque = '    "guiones": {\n' + ",\n".join(L) + "\n    }\n"
    i = s.index('  "grab": {\n')
    fin = s.index("\n  }", i) + 1
    g = s[i:fin]
    if '    "guiones": {\n' in g:
        a = g.index('    "guiones": {\n')
        g = g[:a] + bloque
    else:
        g = g.rstrip("\n").rstrip(",") + ",\n" + bloque
    n = s[:i] + g + s[fin:]
    json.loads(n)
    if n != s and not check:
        open(path, "w", encoding="utf-8").write(n)
    return n != s


def main():
    a = sys.argv[1:]
    check, solo = "--check" in a, (a[a.index("--solo") + 1].split(",") if "--solo" in a else None)
    malos = ["config.json"] if config(check) else []
    roster = [c for c in json.load(open(os.path.join(ROOT, "data/roster.json"), encoding="utf-8"))["characters"] if c.get("status") == "playable"]
    faltan = [c["id"] for c in roster if c["id"] not in Q]
    if faltan:
        sys.exit("sin datos: " + ", ".join(faltan))
    n = 0
    for c in roster:
        if solo and c["id"] not in solo:
            continue
        base = None
        for folder, char in [(c["dir"], c["char"])] + [(t["dir"], t["char"]) for t in c.get("trajes", [])]:
            path, antes, d = aplica(folder, char, Q[c["id"]], base)
            if base is None:
                base = json.loads(json.dumps(d))
            n += 1
            if json.loads(antes) != d:
                malos.append(char)
                if not check:
                    open(path, "w", encoding="utf-8").write(json.dumps(d, ensure_ascii=False, indent=2) + "\n")
    print("%d guiones, %d luchadores y trajes" % (len(GUIONES), n))
    if check and malos:
        sys.exit("FALTA: " + ", ".join(malos))
    print("sin cambios" if not malos else "escrito: %d archivos" % len(malos))


if __name__ == "__main__":
    main()
