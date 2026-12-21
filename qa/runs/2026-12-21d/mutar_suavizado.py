# Mutantes del suavizado (pg_game.js), del reloj del dibujo (pg_render.js) y de la velocidad en el Reto Bluetooth
# (pg_frontend.js / pg_net.js). Cada mutante se prueba con las suites de Node (suavizado_test, velocidad_test) y, si se
# indica, con la prueba de Chromium que lo cubre por COMPORTAMIENTO: "sv" = qa/runs/2026-12-21d/suavizado_navegador.mjs,
# "bt" = tools/reto_bt_navegador.mjs. Así se ve qué detecta solo un texto y qué detecta una prueba que juega.
# Uso: python3 -I mutar_suavizado.py <copia del juego>   (trabaja en la copia y restaura cada archivo al terminar)
import subprocess, sys, os, tempfile
ROOT = os.path.abspath(sys.argv[1])
F = {k: os.path.join(ROOT, v) for k, v in {"game": "engine/pg_game.js", "fe": "engine/pg_frontend.js", "net": "engine/pg_net.js",
                                           "ren": "engine/pg_render.js", "cfg": "data/config.json"}.items()}
orig = {k: open(p, encoding="utf8").read() for k, p in F.items()}
M = [
 ("game", "no restaura tras dibujar", "finally { if (lu) lerpRestore(G.lerpA); }", "finally { }", None),
 ("game", "suavizado también a 100 %", "G.smooth = G.speed < 1 &&", "G.smooth = G.speed <= 1 &&", "sv"),
 ("game", "suavizado nunca", "G.smooth = G.speed < 1 &&", "G.smooth = false &&", "sv"),
 ("game", "prepara en el búfer activo", "if (G.smooth) lerpBegin(G.lerpB, G.match);", "if (G.smooth) lerpBegin(G.lerpA, G.match);", "sv"),
 ("game", "a invertida (1 - a)", "lerpApply(G.lerpA, G.match, G.acc / (G.stepMs || STEP_MS))", "lerpApply(G.lerpA, G.match, 1 - G.acc / (G.stepMs || STEP_MS))", "sv"),
 ("game", "a sin recorte", "a = !(a > 0) ? 0 : a > 1 ? 1 : a;", "a = +a;", None),
 ("game", "sin límite de salto", "!(d <= LERP_MAX && d >= -LERP_MAX)", "false", None),
 ("game", "mezcla aunque lo movieran fuera", "if (o[k] !== c || d === 0", "if (d === 0", None),
 ("game", "restaurar no hace nada", "L.o[i][L.k[i]] = L.c[i]; L.s[i] = 0; } }", "L.s[i] = 0; } }", None),
 ("game", "sin chequeo de ronda", "if (!m || m.round !== L.round){ L.n = 0; return; }", "if (!m){ L.n = 0; return; }", None),
 ("game", "no suaviza la cámara", 'if (cam){ n = lerpPut(L, n, cam, "x");', 'if (false){ n = lerpPut(L, n, cam, "x");', None),
 ("game", "no suaviza proyectiles", 'for (i = 0; i < P.length; i++){ n = lerpPut(L, n, P[i], "x");', 'for (i = 0; i < 0; i++){ n = lerpPut(L, n, P[i], "x");', None),
 ("game", "renderizador sin timeK", "glowK: glowFactor(cfg), timeK: G.speed,", "glowK: glowFactor(cfg),", "sv"),
 ("ren", "dt del dibujo sin escalar", "/ 16.6667)) * (this.timeK||1);", "/ 16.6667));", None),
 ("ren", "timeK sin recorte", "Math.max(0.5, Math.min(1, +opts.timeK))", "+opts.timeK", None),
 ("cfg", "config smooth=false", '"smooth": true', '"smooth": false', "sv"),
 ("fe", "anfitrión ignora la versión del invitado", 'gameSpeed: L.sp[1] ? (self.store.get("gameSpeed") || "80") : "100"', 'gameSpeed: self.store.get("gameSpeed") || "80"', "bt"),
 ("fe", "cree que todos tienen la opción", "L.sp[them] = m.sp === 1;", "L.sp[them] = true;", "bt"),
 ("fe", "no anuncia sp en ready", '{ t: "ready", on: L.ready[me], id: L.pick[me], sp: 1 }', '{ t: "ready", on: L.ready[me], id: L.pick[me] }', "bt"),
 ("fe", "aviso siempre oculto", "note.textContent = t; note.hidden = !t;", "note.textContent = t; note.hidden = true;", "bt"),
 ("fe", "aviso no se limpia al reconectar", 'if (d.state === "connected") self._netVer = null;', "", "bt"),
 ("net", "protocolo sigue en 2", "var VERSION = 3;", "var VERSION = 2;", "bt"),
]
def run(cmd):
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=900)
    f = [l for l in r.stdout.splitlines() if l.startswith("FALLA")]
    return r.returncode, (f[0][6:90] if f else (r.stdout + r.stderr).strip()[-90:])
res = []
try:
    for key, name, a, b, br in M:
        o = orig[key]
        if o.count(a) != 1: res.append((name, "NO APLICA (%d)" % o.count(a), "")); continue
        open(F[key], "w", encoding="utf8").write(o.replace(a, b, 1))
        node = []
        for t in ["tools/suavizado_test.mjs", "tools/velocidad_test.mjs"]:
            rc, why = run(["node", t])
            if rc: node.append(os.path.basename(t)[:-4] + ": " + why)
        brs = ""
        if br == "sv":
            out = tempfile.mkdtemp(prefix="sv_"); rc, why = run(["node", "qa/runs/2026-12-21d/suavizado_navegador.mjs", ROOT, out, "8811"])
            brs = ("Chromium DETECTA: " + why) if rc else "Chromium NO detecta"
        elif br == "bt":
            rc, why = run(["node", "tools/reto_bt_navegador.mjs", "8812"])
            brs = ("Chromium DETECTA: " + why) if rc else "Chromium NO detecta"
        res.append((name, ("DETECTADO (" + node[0] + ")") if node else "NO DETECTADO por Node", brs))
        open(F[key], "w", encoding="utf8").write(o)
        print("%-40s %s %s" % res[-1], flush=True)
finally:
    for k, p in F.items(): open(p, "w", encoding="utf8").write(orig[k])
print("\nRESUMEN")
for n, r, b in res: print("%-40s %s%s" % (n, r, ("\n" + " " * 41 + b) if b else ""))
print("detectados por las suites de Node: %d de %d" % (sum(1 for _, r, _ in res if r.startswith("DETECTADO")), len(res)))
nb = [b for _, _, b in res if b]
print("con prueba de Chromium: %d detectados de %d" % (sum(1 for b in nb if "DETECTA:" in b), len(nb)))
