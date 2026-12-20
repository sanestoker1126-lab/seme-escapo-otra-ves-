"""Mutantes del motor de audio para comprobar que las pruebas nuevas los detectan."""
import os, shutil, subprocess, sys
W, M = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
MUT = [
 ("sin prioridad de frase larga", "if (FINAL_CATS[sd.cur] || (sd.curLong && !(pn > pc || (PAIN_CATS[cat] && !PAIN_CATS[sd.cur])))) {", "if (false) {", ["voces_v2_test"]),
 ("sin espaciado", "return !e || (VW.step - (sd.lastCat[cat] == null ? -1e9 : sd.lastCat[cat])) >= e;", "return true;", ["voces_v2_test"]),
 ("derrota nunca", 'playVoice(s, (match.over && match.winner === 1 - s) ? "derrota" : "ko", f);', 'playVoice(s, "ko", f);', ["voces_v2_test"]),
 ("victoria sin esperar", "playVoice(ws, \"victoria\", wf, { delay: wait2 });", "playVoice(ws, \"victoria\", wf, { delay: 0 });", ["voces_v2_test"]),
 ("regla codazo rota", "for (var i = 0; i < atkRules.length; i++) if (atkRules[i].re.test(txt)) return atkRules[i].usa;", "for (var i = 1; i < atkRules.length; i++) if (atkRules[i].re.test(txt)) return atkRules[i].usa;", ["voces_v2_test"]),
 ("evento con el lado equivocado", "return playAtkBuffer(name, 1, 1, panOf(match && match.fighters && match.fighters[side]), evName, id);", "return playAtkBuffer(name, 1, 1, 0, evName, defs && defs[0] && defs[0].id);", ["voces_v2_test"]),
 ("microvariación en frases", '((cat === "ko" || cat === "derrota" || bank.frases) ? 1 : micro)', '((cat === "ko" || cat === "derrota") ? 1 : micro)', ["voces_v2_test"]),
 ("Round no apaga la presentación", 'if (/^round|^fight$/.test(key)) stopLine(0.08);', '', ["voces_v2_test"]),
 ("todos con sonidos propios", "function atkOn(id) { return !!(atkCfg && atkCfg.enabled !== false && id && atkCfg.personajes && atkCfg.personajes.indexOf(id) >= 0); }", "function atkOn(id) { return !!(atkCfg && id); }", ["voces_v2_test", "chispa_sonido_test"]),
 ("golpe propio ignorado", "if (ak && playAtk(ak, m, kind)) return;", "", ["voces_v2_test", "chispa_sonido_test"]),
]
def tree(dst):
    if os.path.exists(dst): shutil.rmtree(dst)
    os.makedirs(dst)
    for n in os.listdir(W):
        if n in ("engine", "tools"): continue
        os.symlink(os.path.join(W, n), os.path.join(dst, n))
    shutil.copytree(os.path.join(W, "tools"), os.path.join(dst, "tools"))
    os.makedirs(os.path.join(dst, "engine"))
    for n in os.listdir(os.path.join(W, "engine")):
        if n != "pg_audio.js": os.symlink(os.path.join(W, "engine", n), os.path.join(dst, "engine", n))
src = open(os.path.join(W, "engine/pg_audio.js"), encoding="utf-8").read()
res = []
for name, a, b, tests in MUT:
    assert src.count(a) == 1, (name, src.count(a))
    d = os.path.join(M, "m"); tree(d)
    open(os.path.join(d, "engine/pg_audio.js"), "w", encoding="utf-8").write(src.replace(a, b))
    for t in tests:
        args = ["node", os.path.join(d, "tools", t + ".mjs")] + (["--rapido"] if t == "chispa_sonido_test" else [])
        r = subprocess.run(args, capture_output=True, text=True, timeout=900)
        fallas = [l for l in r.stdout.splitlines() if l.startswith("FALLA")]
        res.append((name, t, r.returncode, fallas[:2]))
        print("%-32s %-20s rc=%d %s" % (name, t, r.returncode, (" | ".join(x[:110] for x in fallas[:2])) or "NO DETECTADO"), flush=True)
print("detectados %d de %d" % (sum(1 for x in res if x[2] != 0), len(res)))
