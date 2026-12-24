"""mutar_variedad.py PROYECTO CARPETA_TEMPORAL - mete un error a la vez en una copia y comprueba que tools/variedad_test.mjs lo detecta.
Sin errores, la prueba debe pasar. Solo copia motor, datos y fichas."""
import json, os, shutil, subprocess, sys
W, T = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
sim, fro = "engine/pg_sim.js", None
def copia(d):
    os.makedirs(d, exist_ok=True)
    for k in ("engine", "data"):
        shutil.copytree(os.path.join(W, k), os.path.join(d, k), dirs_exist_ok=True)
    for r, _, f in os.walk(os.path.join(W, "assets/combat")):
        for x in f:
            if x.endswith(".char.json"):
                q = os.path.join(d, os.path.relpath(os.path.join(r, x), W)); os.makedirs(os.path.dirname(q), exist_ok=True); shutil.copy(os.path.join(r, x), q)
def corre(d):
    p = subprocess.run(["node", os.path.join(W, "tools/variedad_test.mjs"), "--raiz", d], capture_output=True, text=True, timeout=90)
    return p.returncode, [l for l in (p.stdout + p.stderr).splitlines() if l.startswith("FALLA") or "Error" in l]
def texto(rel, a, b):
    def f(d):
        q = os.path.join(d, rel); s = open(q, encoding="utf-8").read(); assert s.count(a) >= 1, (rel, a[:70]); open(q, "w", encoding="utf-8").write(s.replace(a, b, 1))
    return f
def dato(cid, fn):
    def f(d):
        q = os.path.join(d, "assets/combat/%s/%s.char.json" % (cid, cid)); j = json.load(open(q, encoding="utf-8")); fn(j); json.dump(j, open(q, "w", encoding="utf-8"), ensure_ascii=False)
    return f
def burla(fn):
    def f(d):
        q = os.path.join(d, "data/activation_taunts.json"); j = json.load(open(q, encoding="utf-8")); fn(j["characters"]); json.dump(j, open(q, "w", encoding="utf-8"), ensure_ascii=False)
    return f
def pon(o, k, v): o[k] = v
M = [
 ("la cadena no sigue al apretar otra vez", texto(sim, "function chainNext(f, defs, button, dirMove, opp){", "function chainNext(f, defs, button, dirMove, opp){ return null;")),
 ("con toques lentos la cadena se corta", texto(sim, "function linkNext(f, defs, button, opp){", "function linkNext(f, defs, button, opp){ return null;")),
 ("la cadena se salta un golpe y se queda en tres", texto(sim, "return sirve(L[f.chainN]) ? L[f.chainN] : (L.find(sirve)||null);", "for(let i=f.chainN;i<L.length;i++) if(sirve(L[i])) return L[i]; return null;")),
 ("el paso no cuenta lo que resbala el rival", texto(sim, "(Math.max(0,opp.vx*f.facing)+Math.max(0,-f.vx*f.facing))*r/(1-r)", "0")),
 ("en la esquina no cuenta que quien pega resbala", texto(sim, "+Math.max(0,-f.vx*f.facing)", "")),
 ("el puño largo de Cachorro no deja seguir", texto(sim, "Math.min(mv.frames.active,3) : mv.frames.active", "mv.frames.active : mv.frames.active")),
 ("Comandos enseña un daño de cadena que no es", texto(sim, "if(hits) d = R ?", "if(false) d = R ?")),
 ("el alcance cuenta de más lo que avanza el golpe", texto(sim, "const paso=mv.advance*CFG.physics.friction;", "const paso=mv.advance;")),
 ("los golpes de cerca nunca salen", texto(sim, "return !!defs.moves[name] && dist<=reachOf(defs,name,true)-CLOSE_MARGIN;", "return false;")),
 ("los golpes de cerca salen también de lejos", texto(sim, "if(nr && nr[button] && dist<=(In.nearRange||72) && deCerca(defs,nr[button],dist))", "if(nr && nr[button])")),
 ("Especial ignora la dirección", texto(sim, "want=dir?espRoles(defs,f)[dir]:null", "want=null")),
 ("golpeado agachado mide como agachado", texto(sim, "h=hb.crouchHitH||hb.crouchH;", "h=hb.crouchH;")),
 ("la rodada se congela en un cuadro", texto(sim, 'if(f.clip==="roll") f.clipTime++', 'if(f.clip==="nunca") f.clipTime++')),
 ("la rodada usa el dibujo del salto", texto(sim, 'ROLL:"roll"', 'ROLL:"jump_mobility"')),
 ("↓ + botón ya no da el golpe agachado", texto(sim, "if(cr && cr[button] && inp && inp.down) return cr[button];", "")),
 ("una cadena repite el mismo golpe", dato("tobi", lambda j: j["inputs"]["chain"].__setitem__("punch", ["punch", "punch", "heavy_punch", "gancho_libre"]))),
 ("una cadena de solo tres golpes", dato("sofi", lambda j: j["inputs"]["chain"]["kick"].pop())),
 ("un botón apunta a un golpe que no existe", dato("cartel", lambda j: j["inputs"]["forward"].__setitem__("punch", "no_existe"))),
 ("un cuadro fuera de la hoja", dato("regente", lambda j: j["clips"]["roll"]["frames"].__setitem__(1, 999))),
 ("un golpe nuevo sin botón", dato("tobi", lambda j: j["inputs"].__setitem__("specials", [s for s in j["inputs"]["specials"] if s["move"] != "torbellino"]))),
 ("un especial nuevo que no pega", dato("pocheche", lambda j: j["moves"]["cuerpo_pesado"]["hitbox"].update(x=-300, w=10))),
 ("sin clip de guardia de pie", dato("cadena", lambda j: j["clips"].pop("guard_stand"))),
 ("la guardia de pie es la agachada", dato("tobi", lambda j: j["clips"].__setitem__("guard_stand", dict(j["clips"]["crouch_guard"])))),
 ("parado con el dibujo de tirado", dato("gordo", lambda j: j["clips"].__setitem__("idle", dict(j["clips"]["down"])))),
 ("golpeado de pie con el dibujo de tirado", dato("morado", lambda j: j["clips"].__setitem__("hurt", dict(j["clips"]["down"])))),
 ("la guardia agachada vuelve a empezar", dato("tobi", lambda j: j["clips"]["crouch_guard"].update(hold=False, loop=False, frames=j["clips"]["crouch_guard"]["frames"] * 2))),
 ("activa un especial levantándose del piso", burla(lambda c: c["nadia"].__setitem__("special", {"clip": "recovery_pose", "frames": [0, 1, 2]}))),
 ("activa con un cuadro que no existe", burla(lambda c: c["tatuado"].__setitem__("super", {"clip": "victory_pose", "frames": [0, 9]}))),
]
base = os.path.join(T, "base"); copia(base); rc, f = corre(base); print(("OK   " if rc == 0 else "FALLA") + " sin errores metidos la prueba pasa", f[:2]); mal = rc != 0
for i, (n, fn) in enumerate(M, 1):
    d = os.path.join(T, "m%02d" % i); shutil.copytree(base, d, dirs_exist_ok=True); fn(d); rc, f = corre(d); mal |= rc == 0
    print("%s %2d. %-46s %s" % ("DETECTADO" if rc else "SE ESCAPA", i, n, (f[0][:120] if f else "")))
print("TODO DETECTADO: %d de %d" % (len(M), len(M)) if not mal else "HAY ERRORES SIN DETECTAR"); sys.exit(1 if mal else 0)
