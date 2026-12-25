"""Guiones de los agarres (13.ª). Lo usa tools/agarres.py, que los escribe en data/config.json → grab.guiones; el motor los lee en
engine/pg_sim.js (guionDe / pista / advGuion). Todo es DISEÑO mío inspirado en los agarres de lucha de los KOF: TODO: VERIFICAR jugando.

Clave: [cuadro, papel, x, y, giro, delante, ritmo]. x = px hacia adelante desde el punto de agarre. y = altura de los PIES del que agarra o del
CENTRO del agarrado (70 = de pie; 22 = acostado en el piso). giro en grados, + = hacia adelante. delante = 1 si el agarrado se dibuja encima.
ritmo de llegada a esa clave: "i" acelera (azotón), "o" frena (cargada). Papel con "-": mirando al otro lado."""
import math


def giro_gigante(t0, vueltas, paso=6, r=66):
    """El agarrado, acostado, da vueltas tomado de los pies: adelante -> por enfrente -> atrás -> por detrás."""
    a, v, t = [], [], t0
    for _ in range(vueltas):
        a += [[t, "toma", 0, 0, 0], [t + paso, "-toma", 0, 0, 0]]
        v += [[t, "presa", r, 84, 90, 1], [t + paso // 2, "presa", 0, 72, 90, 1], [t + paso // 2, "-presa", 0, 72, -90, 1],
              [t + paso, "-presa", -r, 84, -90, 0], [t + paso + paso // 2, "-presa", 0, 98, -90, 0], [t + paso + paso // 2, "presa", 0, 98, 90, 0]]
        t += 2 * paso
    return a, v, t


def rodar(t0, vueltas, x0, x1, por=12, r=17, y=50):
    """Los dos, hechos bola y abrazados, ruedan por el piso. Una clave cada cuarto de vuelta."""
    a, v, n = [], [], vueltas * 4
    for k in range(n + 1):
        f, t, x = math.radians(90 * k), t0 + round(k * por / 4), x0 + (x1 - x0) * k / n
        a.append([t, "bola", round(x + r * math.cos(f)), round(y + r * math.sin(f)), 90 * k])
        v.append([t, "bola", round(x - r * math.cos(f)), round(y - r * math.sin(f)), 90 * k, 1 if k % 4 < 2 else 0])
    return a, v, t0 + round(n * por / 4)


GUIONES = {}


def guion(gid, nombre, n, a, v, g, fin, **x):
    GUIONES[gid] = dict(nombre=nombre, n=n, a=a, v=v, g=g, fin=fin, **x)


# ---------- agarres normales (gratis, se escapan con GUARD + Puño o Patada en los primeros 7 cuadros) ----------
guion("azoton", "Azotón", 50,
      [[0, "toma", 0, 0, 0], [8, "toma", 0, 0, 0], [17, "carga", 4, 0, -4, 0, "o"], [22, "carga", 4, 0, -8], [28, "azota", 16, 0, 4, 0, "i"], [44, "azota", 14, 0, 0], [50, "idle", 12, 0, 0]],
      [[0, "hurt", 42, 70, 0, 1], [8, "presa", 36, 80, 12, 1], [17, "presa", 6, 172, 82, 1, "o"], [22, "presa", 2, 176, 90, 1], [28, "presa", 66, 22, 90, 1, "i"], [30, "presa", 66, 22, 90, 1]],
      [[28, 1, "p"]], [30, "piso"])

guion("suplex", "Suplex", 54,
      [[0, "toma", 0, 0, 0], [8, "toma", -2, 0, -6], [17, "carga", -4, 0, -14, 0, "o"], [25, "carga", -10, 0, -74, 0, "i"], [33, "carga", -10, 0, -74], [33, "-recovery_pose", -14, 0, 0], [54, "-recovery_pose", -14, 0, 0]],
      [[0, "hurt", 42, 70, 0, 1], [8, "presa", 32, 80, -16, 1], [17, "presa", 6, 166, -168, 1, "o"], [25, "presa", -78, 24, -268, 1, "i"], [27, "presa", -78, 24, -270, 1]],
      [[25, 1, "p"]], [27, "piso"])

guion("cadera", "Volcada de cadera", 46,
      [[0, "toma", 0, 0, 0], [7, "-azota", 8, 0, 0], [23, "-azota", 2, 0, 0], [38, "-azota", 0, 0, 0], [46, "-idle", 0, 0, 0]],
      [[0, "hurt", 42, 70, 0, 1], [7, "presa", 28, 86, -30, 1], [15, "presa", 0, 132, -130, 1, "o"], [23, "presa", -64, 24, -268, 1, "i"], [25, "presa", -64, 24, -270, 1]],
      [[23, 1, "p"]], [25, "piso"])

guion("rodillazos", "Rodillazos", 56,
      [[0, "toma", 0, 0, 0], [8, "toma", -4, 0, 0], [11, "rodilla", 8, 0, 0, 0, "o"], [16, "toma", -4, 0, 0], [20, "toma", -4, 0, 0], [23, "rodilla", 8, 0, 0, 0, "o"], [28, "toma", -4, 0, 0], [31, "toma", -6, 0, 0],
       [35, "rodilla", 14, 14, 0, 0, "o"], [43, "rodilla", 14, 0, 0, 0, "i"], [48, "idle", 10, 0, 0], [56, "idle", 8, 0, 0]],
      [[0, "hurt", 42, 70, 0, 0], [8, "hurt_body", 40, 70, 0, 0], [12, "hurt_body", 44, 78, 4, 0, "o"], [18, "hurt_body", 40, 70, 0, 0], [24, "hurt_body", 44, 78, 4, 0, "o"], [30, "hurt_body", 40, 70, 0, 0], [36, "hurt", 48, 90, 14, 0, "o"]],
      [[11, .28, "g"], [23, .28, "g"], [35, .44, "g"]], [36, "vuela", 6.5, -9])

guion("golpiza", "Golpiza", 60,
      [[0, "toma", 0, 0, 0], [8, "toma", -2, 0, 0], [11, "puno1", 4, 0, 0, 0, "o"], [16, "toma", -2, 0, 0], [19, "puno2", 4, 0, 0, 0, "o"], [24, "toma", -2, 0, 0], [27, "puno1", 4, 0, 0, 0, "o"], [32, "toma", -6, 0, 0], [39, "toma", -10, 0, -8],
       [43, "puno3", 14, 0, 0, 0, "i"], [54, "puno3", 14, 0, 0], [60, "idle", 10, 0, 0]],
      [[0, "hurt", 42, 70, 0, 0], [8, "hurt", 42, 70, 0, 0], [12, "hurt", 47, 70, 6, 0, "o"], [17, "hurt", 42, 70, 0, 0], [20, "hurt_body", 47, 70, 6, 0, "o"], [25, "hurt_body", 42, 70, 0, 0], [28, "hurt", 47, 70, 6, 0, "o"], [36, "hurt", 42, 70, 0, 0], [44, "hurt", 52, 74, 12, 0, "o"]],
      [[11, .2, "g"], [19, .2, "g"], [27, .2, "g"], [43, .4, "g"]], [44, "vuela", 9, -7])

# ---------- llaves de comando (1 carga, no se escapan) ----------
guion("quebradora", "Quebradora", 86,
      [[0, "toma", 0, 0, 0], [6, "toma", 0, 0, 0], [17, "carga", 2, 0, -2, 0, "o"], [24, "carga", 2, 0, -3], [28, "carga", 2, 0, 5, 0, "i"], [33, "carga", 2, 0, -3, 0, "o"], [38, "carga", 2, 0, 5, 0, "i"], [43, "carga", 2, 0, -3, 0, "o"], [48, "carga", 2, 0, 5, 0, "i"],
       [57, "carga", 0, 0, -9, 0, "o"], [64, "azota", 16, 0, 4, 0, "i"], [80, "azota", 14, 0, 0], [86, "idle", 12, 0, 0]],
      [[0, "hurt", 42, 70, 0, 1], [6, "presa", 34, 82, 14, 1], [17, "presa", 2, 146, 90, 0, "o"], [24, "presa", 2, 152, 90, 0], [28, "presa", 2, 138, 96, 0, "i"], [33, "presa", 2, 152, 90, 0, "o"], [38, "presa", 2, 138, 96, 0, "i"], [43, "presa", 2, 152, 90, 0, "o"], [48, "presa", 2, 138, 96, 0, "i"],
       [57, "presa", -4, 176, 90, 1, "o"], [64, "presa", 66, 22, 90, 1, "i"], [66, "presa", 66, 22, 90, 1]],
      [[28, .18, "g"], [38, .18, "g"], [48, .18, "g"], [64, .46, "p"]], [66, "piso"])

guion("martinete", "Martinete", 78,
      [[0, "toma", 0, 0, 0], [6, "toma", 0, 0, 0], [18, "toma", 2, 0, -4, 0, "o"], [25, "azota", 4, 0, 0], [37, "salta", 10, 84, 0, 0, "o"], [46, "azota", 16, 0, 0, 0, "i"], [70, "azota", 10, 0, 0], [78, "idle", 8, 0, 0]],
      [[0, "hurt", 42, 70, 0, 1], [6, "presa", 32, 84, 30, 1], [18, "presa", 26, 104, 180, 1, "o"], [25, "presa", 28, 94, 180, 1], [37, "presa", 34, 178, 180, 1, "o"], [46, "presa", 40, 72, 180, 1, "i"], [50, "-presa", 42, 74, 180, 1], [59, "-presa", 80, 22, 270, 1, "i"]],
      [[46, 1, "p"]], [60, "piso"])

_a, _v, _t = giro_gigante(20, 3)
guion("gigante", "Giro del gigante", 88,
      [[0, "toma", 0, 0, 0], [7, "azota", 8, 0, 0], [15, "azota", 6, 0, 0]] + _a + [[_t, "toma", 0, 0, 0], [_t + 5, "carga", 6, 0, 4], [_t + 22, "carga", 6, 0, 0], [88, "idle", 4, 0, 0]],
      [[0, "hurt", 42, 70, 0, 1], [7, "presa", 52, 40, 60, 1, "i"], [11, "presa", 62, 22, 90, 1], [15, "presa", 62, 22, 90, 1]] + _v + [[_t, "presa", 66, 84, 90, 1], [_t + 3, "presa", 76, 96, 100, 1]],
      [[_t + 3, 1, "g"]], [_t + 3, "vuela", 12, -8])

_a, _v, _t = rodar(14, 3, 26, 150)
guion("rodillo", "Rodillo", 98,
      [[0, "toma", 0, 0, 0], [6, "toma", 0, 0, 0]] + _a + [[_t + 10, "carga", 150, 30, 0, 0, "o"], [_t + 14, "carga", 150, 34, 0], [_t + 21, "azota", 158, 0, 0, 0, "i"], [_t + 38, "azota", 156, 0, 0], [98, "idle", 154, 0, 0]],
      [[0, "hurt", 42, 70, 0, 1], [6, "presa", 36, 70, 10, 1]] + _v + [[_t + 10, "presa", 152, 196, 82, 1, "o"], [_t + 14, "presa", 150, 200, 90, 1], [_t + 21, "presa", 212, 22, 90, 1, "i"], [_t + 23, "presa", 212, 22, 90, 1]],
      [[20, .16, "p"], [32, .16, "p"], [44, .16, "p"], [_t + 21, .52, "p"]], [_t + 23, "piso"])

guion("huracarrana", "Huracarrana", 62,
      [[0, "salta", -4, 0, 0], [9, "salta", 24, 96, 0, 0, "o"], [15, "salta", 30, 104, -24], [23, "cae", 8, 78, -140], [32, "azota", -20, 0, -360, 0, "i"], [50, "azota", -20, 0, -360], [50, "azota", -20, 0, 0], [62, "idle", -20, 0, 0]],
      [[0, "hurt", 42, 70, 0, 0], [9, "hurt", 42, 70, 0, 0], [15, "presa", 40, 76, -20, 0], [24, "presa", 14, 122, -150, 1, "o"], [32, "presa", 46, 24, -268, 1, "i"], [34, "presa", 46, 24, -270, 1]],
      [[32, 1, "p"]], [34, "piso"], piv=70)

guion("trapeada", "Trapeada", 104,
      [[0, "toma", 0, 0, 0], [6, "toma", 0, 0, 0], [15, "carga", 0, 0, -4, 0, "o"], [22, "-azota", -10, 0, 0, 0, "i"], [27, "-azota", -10, 0, 0], [35, "-carga", 0, 0, 0, 0, "o"], [42, "azota", 10, 0, 0, 0, "i"], [47, "azota", 10, 0, 0], [55, "carga", 0, 0, 0, 0, "o"], [62, "-azota", -10, 0, 0, 0, "i"], [67, "-azota", -10, 0, 0],
       [76, "-carga", 0, 0, 0, 0, "o"], [83, "azota", 14, 0, 4, 0, "i"], [97, "azota", 12, 0, 0], [104, "idle", 10, 0, 0]],
      [[0, "hurt", 42, 70, 0, 1], [6, "presa", 34, 86, 10, 1], [15, "presa", 0, 186, 0, 1, "o"], [22, "presa", -76, 22, -90, 1, "i"], [27, "presa", -76, 22, -90, 1], [35, "presa", 0, 190, 0, 1, "o"], [42, "presa", 76, 22, 90, 1, "i"], [47, "presa", 76, 22, 90, 1], [55, "presa", 0, 190, 0, 1, "o"], [62, "presa", -76, 22, -90, 1, "i"], [67, "presa", -76, 22, -90, 1],
       [76, "presa", 0, 200, 0, 1, "o"], [83, "presa", 78, 22, 90, 1, "i"], [85, "presa", 78, 22, 90, 1]],
      [[22, .2, "p"], [42, .2, "p"], [62, .2, "p"], [83, .4, "p"]], [85, "piso"])

# ---------- remate en el piso (gratis, Puño o Patada tras el azotón) ----------
guion("codazo", "Codazo al piso", 42,
      [[0, "salta", -56, 0, 0], [10, "salta", -26, 78, 0, 0, "o"], [13, "cae", -18, 82, 30], [20, "cae", -4, 14, 76, 0, "i"], [27, "cae", -4, 14, 76], [27, "azota", -20, 0, 0], [36, "azota", -40, 0, 0], [42, "idle", -52, 0, 0]],
      [[0, "down", 0, 70, 0, 0], [20, "down", 0, 70, 0, 0], [22, "down", 0, 80, 0, 0, "o"], [26, "down", 0, 70, 0, 0, "i"]],
      [[20, 1, "p"]], [27, "piso"], piv=40)
guion("rodillazo", "Rodilla al piso", 42,
      [[0, "salta", -54, 0, 0], [11, "rodilla", -26, 84, 0, 0, "o"], [14, "rodilla", -22, 86, 0], [21, "rodilla", -14, 12, 0, 0, "i"], [28, "rodilla", -14, 10, 0], [36, "azota", -44, 0, 0, 0, "o"], [42, "idle", -52, 0, 0]],
      [[0, "down", 0, 70, 0, 0], [21, "down", 0, 70, 0, 0], [23, "down", 0, 79, 0, 0, "o"], [27, "down", 0, 70, 0, 0, "i"]],
      [[21, 1, "p"]], [28, "piso"])
guion("pisoton", "Pisotón", 36,
      [[0, "idle", -52, 0, 0], [7, "rodilla", -26, 16, 0, 0, "o"], [13, "rodilla", -22, 10, 0, 0, "i"], [20, "rodilla", -22, 8, 0], [28, "idle", -46, 0, 0], [36, "idle", -52, 0, 0]],
      [[0, "down", 0, 70, 0, 0], [13, "down", 0, 70, 0, 0], [15, "down", 0, 77, 0, 0, "o"], [19, "down", 0, 70, 0, 0, "i"]],
      [[13, 1, "p"]], [21, "piso"])

# ---------- súper agarres (2 cargas) ----------
guion("castigo", "Castigo completo", 150,
      [[0, "toma", 0, 0, 0], [6, "toma", 0, 0, 0], [14, "carga", 0, 0, -4, 0, "o"], [20, "-azota", -10, 0, 0, 0, "i"], [24, "-azota", -10, 0, 0], [31, "-carga", 0, 0, 0, 0, "o"], [37, "azota", 10, 0, 0, 0, "i"], [41, "azota", 10, 0, 0], [48, "carga", 0, 0, 0, 0, "o"], [54, "-azota", -10, 0, 0, 0, "i"], [58, "-azota", -10, 0, 0], [65, "-carga", 0, 0, 0, 0, "o"], [71, "azota", 10, 0, 0, 0, "i"], [76, "azota", 10, 0, 0],
       [88, "toma", 4, 0, -4, 0, "o"], [94, "azota", 6, 0, 0], [110, "salta", 14, 150, 0, 0, "o"], [120, "azota", 20, 0, 0, 0, "i"], [142, "azota", 14, 0, 0], [150, "idle", 12, 0, 0]],
      [[0, "hurt", 42, 70, 0, 1], [6, "presa", 34, 86, 10, 1], [14, "presa", 0, 186, 0, 1, "o"], [20, "presa", -76, 22, -90, 1, "i"], [24, "presa", -76, 22, -90, 1], [31, "presa", 0, 190, 0, 1, "o"], [37, "presa", 76, 22, 90, 1, "i"], [41, "presa", 76, 22, 90, 1], [48, "presa", 0, 190, 0, 1, "o"], [54, "presa", -76, 22, -90, 1, "i"], [58, "presa", -76, 22, -90, 1], [65, "presa", 0, 190, 0, 1, "o"], [71, "presa", 76, 22, 90, 1, "i"], [76, "presa", 76, 22, 90, 1],
       [88, "presa", 30, 106, 180, 1, "o"], [94, "presa", 32, 96, 180, 1], [110, "presa", 38, 246, 180, 1, "o"], [120, "presa", 46, 72, 180, 1, "i"], [126, "-presa", 48, 74, 180, 1], [136, "-presa", 86, 22, 270, 1, "i"]],
      [[20, .13, "p"], [37, .13, "p"], [54, .13, "p"], [71, .13, "p"], [120, .48, "x"]], [137, "piso"])

_g, _a, _v = [], [], []
for _k in range(10):                                                           # diez golpes al tendido, cada 5 cuadros, de pie a su lado e inclinado sobre él
    _t = 26 + _k * 5
    _a += [[_t, "puno%d" % (_k % 2 + 1), -38, 0, 34, 0, "i"], [_t + 3, "puno%d" % (_k % 2 + 1), -46, 0, 24, 0, "o"]]
    _v += [[_t, "down", 50, 70, 0, 0], [_t + 1, "down", 53 if _k % 2 else 48, 65, 0, 0], [_t + 3, "down", 50, 70, 0, 0]]
    _g.append([_t, .054, "g"])
guion("rafaga", "Ráfaga al caído", 124,
      [[0, "embiste", -44, 0, 0], [8, "embiste", 0, 0, 0, 0, "i"], [16, "puno3", -10, 0, 10], [21, "puno3", -34, 0, 12, 0, "o"]] + _a + [[78, "carga", -40, 0, -6, 0, "o"], [87, "carga", -40, 0, -10], [92, "azota", -24, 0, 6, 0, "i"], [106, "azota", -26, 0, 0], [124, "idle", -34, 0, 0]],
      [[0, "hurt", 42, 70, 0, 0], [8, "hurt", 44, 70, 0, 0], [17, "presa", 50, 22, 90, 0, "i"], [20, "down", 50, 70, 0, 0]] + _v + [[78, "down", 50, 70, 0, 0], [92, "down", 50, 70, 0, 0], [96, "down", 50, 88, 0, 0, "o"], [102, "down", 50, 70, 0, 0, "i"]],
      [[8, .06, "g"]] + _g + [[92, .4, "x"]], [103, "piso"])
