"""mutar_agarres.py PROYECTO CARPETA_TEMPORAL - mete un error a la vez en una copia y comprueba que tools/agarres_test.mjs lo detecta.
Sin errores, la prueba debe pasar. Solo copia motor, datos y fichas. Cuatro a la vez."""
import json, os, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
W, T = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]); SOLO = [int(x) for x in sys.argv[3].split(",")] if len(sys.argv) > 3 else None; sim, ai, cfg = "engine/pg_sim.js", "engine/pg_ai.js", "data/config.json"
def copia(d):
    os.makedirs(d, exist_ok=True)
    for k in ("engine", "data"): shutil.copytree(os.path.join(W, k), os.path.join(d, k), dirs_exist_ok=True)
    for r, _, f in os.walk(os.path.join(W, "assets/combat")):
        for x in f:
            if x.endswith(".char.json"):
                q = os.path.join(d, os.path.relpath(os.path.join(r, x), W)); os.makedirs(os.path.dirname(q), exist_ok=True); shutil.copy(os.path.join(r, x), q)
def corre(d):
    try: p = subprocess.run(["node", os.path.join(W, "tools/agarres_test.mjs"), "--raiz", d], capture_output=True, text=True, timeout=110)
    except subprocess.TimeoutExpired: return 9, ["(no termina)"]
    return p.returncode, [l for l in (p.stdout + p.stderr).splitlines() if l.startswith("FALLA") or "Error" in l]
def texto(rel, a, b, n=None):
    def f(d):
        q = os.path.join(d, rel); s = open(q, encoding="utf-8").read(); assert s.count(a) >= 1, (rel, a[:70]); open(q, "w", encoding="utf-8").write(s.replace(a, b, 1) if n is None else s.replace(a, b))
    return f
def varios(*L):
    def f(d):
        for g in L: g(d)
    return f
def dato(cid, fn):
    def f(d):
        q = os.path.join(d, "assets/combat/%s/%s.char.json" % (cid, cid)); j = json.load(open(q, encoding="utf-8")); fn(j); json.dump(j, open(q, "w", encoding="utf-8"), ensure_ascii=False)
    return f
def conf(fn):
    def f(d):
        q = os.path.join(d, cfg); j = json.load(open(q, encoding="utf-8")); fn(j); json.dump(j, open(q, "w", encoding="utf-8"), ensure_ascii=False)
    return f
M = [
 ("no hay ventana para zafarse", texto(sim, "opp.techWin=command?0:CFG.grab.techWindow; clearBuffer(opp);", "opp.techWin=0; clearBuffer(opp);")),
 ("de la llave de comando también se zafan", texto(sim, "opp.techWin=command?0:CFG.grab.techWindow; clearBuffer(opp);", "opp.techWin=CFG.grab.techWindow; clearBuffer(opp);")),
 ("se agarra a quien va por el aire", texto(sim, "if(!f.grounded || !opp.grounded) return false;", "")),
 ("la rodada se escapa del agarre", texto(sim, "(opp.invuln>0 && opp.state!==S.ROLL)", "opp.invuln>0")),
 ("se agarra desde cualquier distancia", texto(sim, "if(!opp || Math.abs(opp.x-f.x) > range) return false;", "if(!opp) return false;")),
 ("contra la pared se salen del escenario", texto(sim, "sx=a<wl?wl-a:b>W-wl?W-wl-b:0;", "sx=0;")),
 ("el K.O. cae a mitad del agarre", texto(sim, "Math.max(last?min:Math.max(1,min), opp.hp-dmg)", "Math.max(min, opp.hp-dmg)")),
 ("el agarre no quita vida", texto(sim, "opp.hp=Math.max(last?min:Math.max(1,min), opp.hp-dmg);", "")),
 ("queda girado al soltarlo", texto(sim, "opp.rot=0; opp.piv=0; opp.grabbedBy=-1;", "opp.grabbedBy=-1;")),
 ("el remate sale solo", texto(sim, "&& inp && (inp.punchPress||inp.kickPress||f.bufP>0||f.bufK>0)", "")),
 ("el remate no sale nunca", texto(sim, "if(T.out && !ko && T.def.sigue && !T.seg", "if(false && T.out")),
 ("a media llave otro golpe los toca", texto(sim, "f.invuln=2; if(!T.out) opp.invuln=2;", "")),
 ("los golpes del agarre no sacan chispa", texto(sim, "pushFx(match,{t:'hit',x:hx,y:hy,kind:'grab'", "if(false) pushFx(match,{t:'hit',x:hx,y:hy,kind:'grab'")),
 ("los golpes del agarre no suenan", texto(sim, "match.events.push({t:fuerte||piso?'heavy':'light'}); if(piso)", "if(piso)")),
 ("el azotón se dibuja como golpe al cuerpo", texto(sim, "owner:-1,piso:piso?1:0,", "owner:-1,piso:0,")),
 ("un ritmo tranquilo cuenta como machacar", texto(sim, "else if(f.mash>0) f.mash--;   // el ritmo", "   // el ritmo")),
 ("la pulsación guardada no cuenta para la ráfaga", texto(sim, "f.mashOk=M.hold||10;", "f.mashOk=1;")),
 ("la ráfaga sigue aunque se deje de machacar", texto(sim, "if(mv.mash && fl && f.mashQ>(mv.mash.gap||16))", "if(false)")),
 ("la ráfaga sale también machacando Patada", varios(texto(sim, 'if(button==="punch" && (!(f.chainT>0)', 'if((!(f.chainT>0)'), texto(sim, "if(out.punchPress) machaca(f);", "if(out.punchPress||out.kickPress) machaca(f);"))),
 ("cada puño de la ráfaga con chispa grande", texto(sim, "scale:(flMid && mv.rafaga)?0.5:(mv.seco||1)", "scale:1")),
 ("el puño bomba sale gratis", texto(sim, "[In.airSpecial,V.airSpecial].forEach(function(n){ if(n) R[n]='special'; });", "")),
 ("el puño bomba no gira de vuelta al caer", texto(sim, "f.piso=1; f.vx=0; f.rot=0; f.piv=0;", "f.piso=1; f.vx=0;")),
 ("el puño bomba se cubre agachado", dato("semillas", lambda j: j["moves"]["puno_bomba"].update(guardType="mid"))),
 ("el puñetazo cargado se mete dentro del rival", texto(sim, "(mv.tope||(mv.rafaga?66:0))>Math.abs(opp.x-f.x)", "false")),
 ("la CPU no agarra nunca", texto(ai, "o.thr = (T.thr || 0) * (1 + (m.throw || 0) * 100);", "o.thr = 0;")),
 ("la CPU se zafa siempre", texto(ai, "mem.zaf = PGRng.next(mem) < (T.tech || 0) ? 1 : 0;", "mem.zaf = 1;")),
 ("la CPU no remata en el piso", texto(ai, "mem.rem = PGRng.next(mem) < (T.remate || 0) ? 1 : 0;", "mem.rem = 0;")),
 ("la CPU no usa la ráfaga", texto(ai, "if (Ms && Ms.punch && T.rafa", "if (false && T.rafa")),
 ("a uno le falta el segundo agarre", dato("tobi", lambda j: j["moves"].pop("throw2"))),
 ("los dos agarres normales son el mismo", dato("mateo", lambda j: j["moves"]["throw2"].update(guion=j["moves"]["throw"]["guion"]))),
 ("un papel con una celda que no existe", dato("cadena", lambda j: j["clips"]["ll_toma"].update(frames=[9999]))),
 ("un cuerpo encogido sin medidas", dato("sofi", lambda j: j["clips"]["ll_presa"].pop("medio"))),
 ("la llave cuesta lo mismo que nada", texto(sim, "return r ? (C[r]||0) : 0;", "return (mv.type==='command_grab') ? 0 : r ? (C[r]||0) : 0;")),
 ("una coreografía pega de más", conf(lambda j: j["grab"]["guiones"]["suplex"]["g"][-1].__setitem__(1, 1.6))),
 ("una coreografía suelta antes del golpe", conf(lambda j: j["grab"]["guiones"]["azoton"]["fin"].__setitem__(0, 6))),
 ("la llave normal pega más que la de comando", dato("gordo", lambda j: j["moves"]["throw"].update(damage=70))),
 ("con ← no se perdonan los pasos atrás", conf(lambda j: j["grab"].update(back=0))),
 ("con ← sale el mismo agarre de siempre", texto(sim, "(inp.punchPress && !at)?'throw':'throw2'", "inp.punchPress?'throw':'throw2'")),
 ("el alcance de más vale también sin ←", texto(sim, "at?(CFG.grab.back||0):0", "(CFG.grab.back||0)")),
 ("un traje con otros golpes", None),
]
def traje(d):
    q = os.path.join(d, "assets/combat/chimuelo_oscuro/chimuelo_oscuro.char.json"); j = json.load(open(q, encoding="utf-8")); j["moves"]["throw"]["damage"] = 99; json.dump(j, open(q, "w", encoding="utf-8"), ensure_ascii=False)
M[-1] = (M[-1][0], traje)
if SOLO: M = [M[i] for i in SOLO]
def uno(k):
    if k < 0: d = os.path.join(T, "base"); copia(d); return corre(d)
    n, f = M[k][0], M[k][1]; d = os.path.join(T, "m%02d" % k); copia(d)
    try: f(d)
    except AssertionError as e: return 5, ["NO SE PUDO METER " + str(e)]
    return corre(d)
with ThreadPoolExecutor(4) as ex: R = list(ex.map(uno, range(-1, len(M))))
print(("OK   " if R[0][0] == 0 else "FALLA") + " sin errores metidos la prueba pasa", R[0][1][:2]); mal = R[0][0] != 0; vis = 0
for (n, _), (rc, f) in zip(M, R[1:]):
    bien = rc != 0 and rc != 5; vis += bien; mal = mal or not bien; print(("OK    detecta: " if bien else "FALLA no ve: ") + n + " | " + (f[0][:130] if f else "-"))
print("%d de %d errores detectados" % (vis, len(M))); sys.exit(1 if mal else 0)
