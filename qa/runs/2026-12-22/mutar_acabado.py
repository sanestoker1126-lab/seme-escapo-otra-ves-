# Mutantes de la "Calidad gráfica" (9.ª entrega): red de seguridad y memoria (engine/pg_quality.js), conexión en el
# bucle (engine/pg_game.js), luz de escenario / silueta / marcador (engine/pg_render.js), opción (engine/pg_frontend.js),
# valores (data/config.json), tono ambiente (data/stages.json), carga (game.html) y la simulación (engine/pg_sim.js).
# Cada mutante se prueba con tools/acabado_test.mjs (Node) y, si se marca "nav", también con tools/acabado_navegador.mjs
# (Chromium real), para ver qué detecta solo un texto y qué detecta una prueba que juega.
# Uso: python3 -I mutar_acabado.py <COPIA del juego>   (trabaja en la copia y restaura cada archivo al terminar)
import subprocess, sys, os
ROOT = os.path.abspath(sys.argv[1])
F = {k: os.path.join(ROOT, v) for k, v in {"q": "engine/pg_quality.js", "game": "engine/pg_game.js", "ren": "engine/pg_render.js",
     "fe": "engine/pg_frontend.js", "cfg": "data/config.json", "st": "data/stages.json", "html": "game.html", "sim": "engine/pg_sim.js"}.items()}
orig = {k: open(p, encoding="utf8").read() for k, p in F.items()}
M = [
 ("q", "una ventana lenta basta (sin confirm)", [("if (++this.slow < this.g.confirm) return -1;", "if (++this.slow < 1) return -1;")], None),
 ("q", "no descarta el calentamiento", [("if (this.skip > 0){ this.skip -= ms; return -1; }", "if (false){ this.skip -= ms; return -1; }")], None),
 ("q", "media sin recortar cuadros largos", [("n = Math.max(1, Math.floor(a.length * (1 - (trim || 0))))", "n = a.length")], None),
 ("q", "no ignora pausas largas (maxMs)", [("if (!(ms >= this.g.minMs && ms <= this.g.maxMs)) return -1;", "if (!(ms >= this.g.minMs)) return -1;")], None),
 ("q", "regresa sin bloquear", [('this.idx = this.ok = this.base; this.mode = "locked";', 'this.idx = this.ok = this.base; this.mode = "watch";')], None),
 ("q", "cualquier mejora cuenta (sin gain)", [("if (fps >= this.g.lowFps || fps >= this.before * this.g.gain){", "if (fps >= this.g.lowFps || fps >= this.before){")], None),
 ("q", "lo recordado no caduca", [("if (!(age >= 0 && age < days * 864e5)) return null;", "if (!(age >= 0)) return null;")], None),
 ("q", "recuerda en otra pantalla", [("r.dpr !== dpr || ", "")], None),
 ("q", "forget no borra", [("try { if (store) store.removeItem(KEY); } catch (e) {}", "try { } catch (e) {}")], "nav"),
 ("q", "forget no reinicia la sesión", [("function forget(store){ resets++;", "function forget(store){")], "nav"),
 ("game", "app.init sin resolución (como antes)", [(", resolution: gfxBootRes(), autoDensity: true", "")], "nav"),
 ("game", "escribe en el teléfono cada cuadro", [("if (S.idx === Q.ok && S.locked === lk){ if (PGQuality.state && PGQuality.state.mode !== Q.mode) PGQuality.state.mode = Q.mode; return; }", "")], None),
 ("game", "no usa lo recordado", [("idx: M ? Math.max(start, M.idx) : start,", "idx: start,")], "nav"),
 ("game", "la red mide en pausa y en resultados", [("if (G.qGov && !G.paused && !G.resultShown){", "if (G.qGov){")], None),
 ("game", "sin red de seguridad", [("var qn = G.qGov.feed(frameMs); if (qn >= 0) gfxStep(qn); else gfxSync();", "gfxSync();")], "nav"),
 ("ren", "borde con «1 − a» (contorno entero)", [("float e1 = clamp(c.a - (0.65", "float e1 = clamp(1.0 - (0.65")], None),
 ("ren", "sombreador con uInputSize (no enlaza)", [("uniform vec4 uInputPixel;", "uniform vec4 uInputSize;"), ("o * uInputPixel.zw", "o * uInputSize.zw")], "nav"),
 ("ren", "sin la red del sombreador", [("if (on && !(this._rimF[0] && this._rimF[1])) on = false;", "")], None),
 ("ren", "silueta sin voltear", [("s.scale.y=-sp.scale.y*S.h;", "s.scale.y=sp.scale.y*S.h;")], None),
 ("ren", "sombras encima del reflejo mojado", [("this.world.addChild(this.stage.back, this.floorLayer, this.reflLayer, this.auraLayer);", "this.world.addChild(this.stage.back, this.reflLayer, this.floorLayer, this.auraLayer);")], None),
 ("ren", "mancha suave en la capa del aura (como antes)", [("s._blob = true; this.floorLayer.addChild(s); return s;", "s._blob = true; this.auraLayer.addChild(s); return s;"), ("return mk(34,10.2,0x000000,this.floorLayer);", "return mk(34,10.2,0x000000);")], None),
 ("ren", "silueta hacia la luz", [("s.skew.x = -Math.sign(dx)", "s.skew.x = Math.sign(dx)")], None),
 ("ren", "silueta también en el aire", [("Math.max(0, 1-lift/S.fade)", "1")], None),
 ("ren", "filtro de luz a resolución 1", [('resolution: "inherit", padding: 8', "resolution: 1, padding: 8")], None),
 ("ren", "vida sin relieve", [("this.hpFill=[this._bar(0xf4efe6,1),this._bar(0xf4efe6,1)]", "this.hpFill=[this._bar(0xf4efe6),this._bar(0xf4efe6)]")], None),
 ("cfg", "config distinto del código (lowFps 50)", [('"lowFps": 55', '"lowFps": 50')], None),
 ("cfg", "Ahorro con silueta", [('"ahorro": { "start": 3, "sil": false }', '"ahorro": { "start": 3, "sil": true }')], "nav"),
 ("cfg", "Ahorro arranca en ×2", [('"ahorro": { "start": 3,', '"ahorro": { "start": 0,')], None),
 ("st", "tono ambiente que no es el medido", [('"ambient": "#232221"', '"ambient": "#000000"')], None),
 ("html", "game.html sin pg_quality.js", [('  <script src="engine/pg_quality.js"></script>\n', "")], None),
 ("fe", "tocar la opción no olvida", [("try { if (window.PGQuality) PGQuality.forget(window.localStorage); } catch (e) {}", "")], "nav"),
 ("sim", "la simulación cambia (gravedad ×1.01)", [("f.vy+=CFG.physics.gravity;", "f.vy+=CFG.physics.gravity*1.01;")], None),
]
def run(cmd):
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=900)
    f = [l for l in r.stdout.splitlines() if l.startswith("FALLA")]
    return r.returncode, (f[0][6:110] if f else (r.stdout + r.stderr).strip()[-110:])
res = []
try:
    for key, name, pairs, br in M:
        o = orig[key]; s = o; bad = [a for a, _ in pairs if s.count(a) != 1]
        if bad: res.append((name, "NO APLICA (%d)" % s.count(bad[0]), "")); print("%-42s %s" % res[-1][:2], flush=True); continue
        for a, b in pairs: s = s.replace(a, b, 1)
        open(F[key], "w", encoding="utf8").write(s)
        rc, why = run(["node", "tools/acabado_test.mjs"])
        brs = ""
        if br == "nav":
            rc2, why2 = run(["node", "tools/acabado_navegador.mjs"])
            brs = ("Chromium DETECTA: " + why2) if rc2 == 1 else ("Chromium NO EJECUTADA" if rc2 == 2 else "Chromium NO detecta")
        res.append((name, ("DETECTADO (" + why + ")") if rc else "NO DETECTADO por Node", brs))
        open(F[key], "w", encoding="utf8").write(o)
        print("%-42s %s %s" % res[-1], flush=True)
finally:
    for k, p in F.items(): open(p, "w", encoding="utf8").write(orig[k])
print("\nRESUMEN")
for n, r, b in res: print("%-42s %s%s" % (n, r, ("\n" + " " * 43 + b) if b else ""))
print("detectados por tools/acabado_test.mjs (Node): %d de %d" % (sum(1 for _, r, _ in res if r.startswith("DETECTADO")), len(res)))
nb = [b for _, _, b in res if b]
print("con prueba de Chromium: %d detectados de %d" % (sum(1 for b in nb if "DETECTA:" in b), len(nb)))
