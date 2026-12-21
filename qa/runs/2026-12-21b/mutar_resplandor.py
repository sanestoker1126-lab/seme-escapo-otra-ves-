# Mutantes de "Resplandores" para comprobar que las pruebas detectan cada regla rota.
# Corre tools/resplandor_test.mjs y tools/max_aura_taunts_test.mjs; un mutante cuenta como detectado si alguna falla.
# Uso: python3 -I mutar_resplandor.py <raíz del juego>   (restaura los archivos originales al terminar)
import subprocess, sys, os
ROOT = os.path.abspath(sys.argv[1])
F = {k: os.path.join(ROOT, v) for k, v in {"fx": "engine/pg_fx.js", "ren": "engine/pg_render.js", "game": "engine/pg_game.js",
                                           "fe": "engine/pg_frontend.js", "store": "engine/pg_store.js", "cfg": "data/config.json"}.items()}
orig = {k: open(p, encoding="utf8").read() for k, p in F.items()}
TESTS = ["tools/resplandor_test.mjs", "tools/max_aura_taunts_test.mjs"]
M = [
 ("fx", "partículas: no baja la opacidad", "p.a0 *= m.a; p.s0 *= m.s;", "p.s0 *= m.s;"),
 ("fx", "partículas: no baja el tamaño", "p.s0 *= m.s; p.s1 *= m.s;", ""),
 ("fx", "partículas: también bajan las chispas", "const COVER = { glow: 1, burst: 1, ring: 1, star: 1 };", "const COVER = { glow: 1, burst: 1, ring: 1, star: 1, spark: 1 };"),
 ("fx", "partículas: también la capa normal", '&& sp.blendMode === "add" && COVER[p.tex]', "&& COVER[p.tex]"),
 ("fx", "negativo en súper con Bajos", "if (this.glowK >= 0.9) this.impN", "if (this.glowK >= 0.5) this.impN"),
 ("fx", "K.O. sin negativo con Bajos", "else if (ev.ko) this.impN = 2; }", "}"),
 ("fx", "borde sin factor", "Math.min(0.85, this.edgeA) * this.glowK;", "Math.min(0.85, this.edgeA);"),
 ("fx", "halo del Oculto sin factor", "Hh.alpha = 0.34 * this.glowK;", "Hh.alpha = 0.34;"),
 ("fx", "líneas de velocidad sin factor", "S.alpha = 0.28 * Math.max(0.5, K) * this.glowK; }", "S.alpha = 0.28 * Math.max(0.5, K); }"),
 ("ren", "aura sin factor", "Math.max(0.35, this.fxK) * gk;", "Math.max(0.35, this.fxK);"),
 ("ren", "aura MAX quieto sin el 0.75 extra", "(maxOnly && this.glowK < 1 ? 0.75 : 1)", "1"),
 ("ren", "aura baja también con Normales", "(maxOnly && this.glowK < 1 ? 0.75 : 1)", "(maxOnly ? 0.75 : 1)"),
 ("ren", "ecos encima del cuerpo con Bajos", "minD = this.glowK < 1 ? 6 : -1;", "minD = -1;"),
 ("ren", "sin estela al moverse", "minD = this.glowK < 1 ? 6 : -1;", "minD = this.glowK < 1 ? 1e9 : -1;"),
 ("ren", "FX procedurales sin factor", "g.alpha = GLOW_PROC[fx.kind] ? this.glowK : 1;", "g.alpha = 1;"),
 ("ren", "guardia también baja", "GLOW_PROC[fx.kind] ? this.glowK : 1;", "this.glowK;"),
 ("ren", "partículas sin glowK", "if (this.fxPart) this.fxPart.glowK = this.glowK;", ""),
 ("ren", "glowK por defecto 0.6 (cambia Normales)", "Math.max(0, Math.min(1, +opts.glowK || 0)) : 1;", "Math.max(0, Math.min(1, +opts.glowK || 0)) : 0.6;"),
 ("game", "la partida ignora la opción", "glowK: glowFactor(cfg),", ""),
 ("game", "glowFactor de fábrica Normales", 'v = (g && g.default) || "low";', 'v = "full";'),
 ("store", "PGStore de fábrica Normales", 'glow: "low",', 'glow: "full",'),
 ("fe", "opción con orden cambiado", 'S.set("glow", ["full", "low", "min"][i]);', 'S.set("glow", ["low", "full", "min"][i]);'),
 ("cfg", "config: Bajos = 0.8", '"levels": { "full": 1, "low": 0.6, "min": 0.3 }', '"levels": { "full": 1, "low": 0.8, "min": 0.3 }'),
]
res = []
try:
    for key, name, a, b in M:
        o = orig[key]
        if o.count(a) != 1: res.append((name, "NO APLICA (texto encontrado %d veces)" % o.count(a))); continue
        open(F[key], "w", encoding="utf8").write(o.replace(a, b, 1))
        fallas = []; rcs = []
        for t in TESTS:
            r = subprocess.run(["node", t], cwd=ROOT, capture_output=True, text=True, timeout=600)
            rcs.append(r.returncode)
            fallas += [l for l in r.stdout.splitlines() if l.startswith("FALLA")]
            if r.returncode and not fallas: fallas.append("FALLA " + (r.stderr.strip()[-110:] or "rc=%d" % r.returncode))
        res.append((name, ("DETECTADO %d fallas: %s" % (len(fallas), fallas[0][6:95])) if any(rcs) else "NO DETECTADO"))
        open(F[key], "w", encoding="utf8").write(o)
finally:
    for k, p in F.items(): open(p, "w", encoding="utf8").write(orig[k])
for n, r in res: print("%-42s %s" % (n, r))
print("detectados %d de %d" % (sum(1 for _, r in res if r.startswith("DETECTADO")), len(res)))
