# Mutantes de "Velocidad del combate" y del número sobre el rival: tools/velocidad_test.mjs debe detectar cada uno.
# Uso: python3 -I mutar_velocidad.py <raíz del juego>   (restaura los archivos originales al terminar)
import subprocess, sys, os
ROOT = os.path.abspath(sys.argv[1])
F = {k: os.path.join(ROOT, v) for k, v in {"game": "engine/pg_game.js", "fe": "engine/pg_frontend.js", "store": "engine/pg_store.js",
                                           "ren": "engine/pg_render.js", "cfg": "data/config.json", "sim": "engine/pg_sim.js"}.items()}
orig = {k: open(p, encoding="utf8").read() for k, p in F.items()}
M = [
 ("game", "el bucle sigue a 60 pasos fijos", "var stepMs = G.stepMs || STEP_MS;", "var stepMs = STEP_MS;"),
 ("game", "paso multiplicado en vez de dividido", "G.stepMs = STEP_MS / G.speed;", "G.stepMs = STEP_MS * G.speed;"),
 ("game", "de fábrica 100 %", 'if (L[v] == null) v = (g && g.default) || "80";', 'if (L[v] == null) v = "100";'),
 ("game", "sin tope inferior", "Math.max(0.5, Math.min(1, k))", "Math.min(1, k)"),
 ("game", "red usa la opción local", '((G.netCfg && G.netCfg.gameSpeed) || "100")', 'PGStore.get("gameSpeed")'),
 ("fe", "el anfitrión no manda la velocidad", ', gameSpeed: self.store.get("gameSpeed") || "80" } };', " } };"),
 ("fe", "opción con orden cambiado", 'S.set("gameSpeed", ["100", "90", "80"][i]);', 'S.set("gameSpeed", ["80", "90", "100"][i]);'),
 ("store", "PGStore de fábrica 100", 'gameSpeed: "80",', 'gameSpeed: "100",'),
 ("cfg", "config: 80 % = 0.7", '"levels": { "100": 1, "90": 0.9, "80": 0.8 }', '"levels": { "100": 1, "90": 0.9, "80": 0.7 }'),
 ("cfg", "config: número sobre el rival encendido", '"enabled": false },\n', '"enabled": true },\n'),
 ("ren", "el renderizador ignora el interruptor", "if(HC && HC.enabled===false){", "if(false){"),
 ("sim", "la simulación lee la velocidad", "  function resetRound(match){", "  function resetRound(match){ if(CFG.gameSpeed && CFG.gameSpeed.default==='80') match.timer-=1;"),
]
res = []
try:
    for key, name, a, b in M:
        o = orig[key]
        if o.count(a) != 1: res.append((name, "NO APLICA (texto encontrado %d veces)" % o.count(a))); continue
        open(F[key], "w", encoding="utf8").write(o.replace(a, b, 1))
        r = subprocess.run(["node", "tools/velocidad_test.mjs"], cwd=ROOT, capture_output=True, text=True, timeout=600)
        f = [l for l in r.stdout.splitlines() if l.startswith("FALLA")]
        res.append((name, ("DETECTADO %d fallas: %s" % (len(f), f[0][6:95] if f else r.stderr.strip()[-100:])) if r.returncode else "NO DETECTADO"))
        open(F[key], "w", encoding="utf8").write(o)
finally:
    for k, p in F.items(): open(p, "w", encoding="utf8").write(orig[k])
for n, r in res: print("%-42s %s" % (n, r))
print("detectados %d de %d" % (sum(1 for _, r in res if r.startswith("DETECTADO")), len(res)))
