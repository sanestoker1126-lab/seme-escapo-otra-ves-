# Mutantes de la 11.ª entrega: errores metidos a propósito en el código y los datos nuevos (ataques a distancia, botón Especial, lector
# de comandos, guardia, golpes de salto, alcance, CPU y pantallas del teléfono). Cada uno debe hacer FALLAR a su prueba.
# Uso: python3 -I mutar_distancia.py CARPETA_DEL_JUEGO CARPETA_TEMPORAL [filtro]   (trabaja en 4 copias ligeras; no toca el juego)
import os, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from queue import Queue
ROOT, TMP = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]); SOLO = sys.argv[3] if len(sys.argv) > 3 else ""
F = {"sim": "engine/pg_sim.js", "ai": "engine/pg_ai.js", "touch": "engine/pg_touch.js", "audio": "engine/pg_audio.js", "net": "engine/pg_net.js", "fe": "engine/pg_frontend.js",
     "load": "engine/pg_loader.js", "cfg": "data/config.json", "css": "styles/game.css"}
D, NAVD, NAVP = "distancia_test", "distancia_navegador", "pantallas_navegador"
M = [  # archivo, nombre, (de, a), prueba que lo debe detectar
 # --- la guardia y el botón Especial
 ("sim", "con GUARD puesta no sale ningún golpe (como en la 10.ª)", ("if(attackButton(inp) || inp.specialPress || inp.superPress){ f.crouch=false; if(tryAttacks(f,opp,defs,match,inp)) continue; }", ""), D),
 ("sim", "con GUARD puesta solo salen los normales", ("if(attackButton(inp) || inp.specialPress || inp.superPress){ f.crouch=false;", "if(attackButton(inp)){ f.crouch=false;"), D),
 ("sim", "si el golpe no puede salir, pierde la guardia", ("f.crouch=false; if(tryAttacks(f,opp,defs,match,inp)) continue; }", "f.crouch=false; tryAttacks(f,opp,defs,match,inp); setState(f,S.IDLE); continue; }"), D),
 ("sim", "soltar GUARD y pegar pierde el golpe", ("S.CROUCH,S.BLOCK].indexOf(f.state)", "S.CROUCH].indexOf(f.state)"), D),
 ("sim", "Especial apretado en un golpe se pierde", ("if(!(H>N)) return N;", "return N;"), D),
 ("sim", "Especial apretado en la rodada se pierde", (" || st===S.ROLL ||", " ||"), D),
 ("sim", "Especial apretado en el salto atrás se pierde", (" || st===S.BACKDASH ||", " ||"), D),
 ("sim", "Especial no encadena tras un puño", ("if(sp) canceled = tryStartMove(f,sp,defs,match);", ""), D),
 ("sim", "Súper no encadena tras un puño", ("if(btnSup && !mv.special && CFG.meter && CFG.meter.cost){", "if(false){"), D),
 ("sim", "de lejos sale el primer especial aunque no llegue", ("if(dist<=firstR) return first;", "return first;"), D),
 ("sim", "de lejos una llave que no agarra", ("if(!first && canGrab(f,opp,mv))", "if(!first)"), D),
 ("sim", "con la bola en camino gasta otra carga al aire", ("if(!shot && wait && dist>farR) return null;", ""), D),
 ("sim", "Súper siempre el primero de la lista", ("if(dist>r0) for(let i=0", "if(false) for(let i=0"), D),
 ("sim", "sin carga no avisa", ("setNotice(match, kind, f.side); }   // no tapa", "0; }   // no tapa"), D),
 ("sim", "la CPU también saca el aviso", ("&& f.grounded && match.human && match.human[f.side] && CFG.meter", "&& f.grounded && CFG.meter"), D),
 ("sim", "el aviso tapa un letrero reciente", ("&& !(N.kind && N.kind!==kind && match.frame-N.frame<30)", ""), D),
 ("sim", "el oculto por comando pide modo MAX", ("if(f.maxMode || fullBar(f)){ const h=pickHidden", "if(f.maxMode){ const h=pickHidden"), D),
 ("sim", "Sofi transformada conserva sus ataques de antes", ("if(!In || !In.vestia || !f || !f.transformed) return In;", "return In;"), D),
 # --- proyectiles
 ("sim", "apretar dos veces cancela la bola antes de salir", [("if(isShot(mv) && !f._spawned) return false;", ""), ("if(isShot(mv)){ if(!f._spawned) return null;", "if(isShot(mv)){")], D),
 ("sim", "de lejos, el segundo toque pega al aire", ("if(!nb && !(f.contact && opp && Math.abs(opp.x-f.x)<=reachOf(defs,mv.seqNext))) return null; }", "}"), D),
 ("sim", "un súper que lanza espera a la bola anterior", ("if(mv.super||mv.hidden) return room;", ""), D),
 ("sim", "pegados, la bola nace detrás del rival", ("ox=(near>0 && near<(p.offsetX||40)) ? Math.max(near, 20) : (p.offsetX||40);", "ox=(p.offsetX||40);"), D),
 ("cfg", "quien lanza se queda congelado", ('"shotActive": 8', '"shotActive": 56'), D),
 ("sim", "la palma con niebla se repite al aire", ("f.tempoT+=mv.frames.startup+fl.active-f.moveFrame;", ""), D),
 ("sim", "la respuesta rápida recorta el avance", ("if(cut>0) f.rushK=rushFrames(mv,c,full)/cut;", ""), D),
 ("load", "el proyectil llega sin dibujo a la pelea", ("for (const d of defs) for (const id of PGLoader.fxRefsOf(d)) if (want.indexOf(id) < 0) want.push(id);", ""), NAVD),
 # --- lector de comandos
 ("sim", "caminar y ↓↘→ da el gancho", ("lejos=f.ledN>tap || f.ledGap>(T.cmdGapFrames!=null?T.cmdGapFrames:3) || !!f.ledRe;", "lejos=false;"), D),
 ("sim", "repetir ↓↘→ da el gancho", (" || !!f.ledRe;", ";"), D),
 ("sim", "→↓↘ caminando deja de dar el gancho", ("return !f.prsDn && lejos;", "return lejos;"), D),
 ("sim", "la media luna completa se cambia por otra cosa", ("if(f.ledDiag>0 && f.ledDiag<=tap) return false;", ""), D),
 ("sim", "↙ y ← sin comando gasta una carga", ('if(name==="qcb") return hasSeq(f,[isD, isBack]);', 'if(name==="qcb") return hasSeq(f,[isLowB, isBack]);'), D),
 ("sim", "mantener ↙ cuenta como comando", ("if(t!==prev && pattern[pi](t))", "if(pattern[pi](t))"), D),
 ("sim", "agachado un rato + golpe da un especial", ('if(name!=="dp" && f.prsDn>(CFG.timing.cmdDipFrames!=null?CFG.timing.cmdDipFrames:10)) return false;', ""), D),
 # --- saltos y cajas
 ("cfg", "el golpe de salto no se sostiene", ('"airHold": 14', '"airHold": 0'), D),
 ("cfg", "el golpe de salto pasa por encima", ('"airFloor": -56', '"airFloor": -140'), D),
 ("cfg", "los golpes atraviesan a un rival pegado", ('"nearX": 30', '"nearX": 90'), D),
 ("sim", "con un solo golpe aéreo, el otro botón no hace nada", ("(A && (A[button] || A.kick || A.punch))", "(A && A[button])"), D),
 # --- CPU
 ("ai", "la CPU tiembla: la carrera muere en un cuadro", ("if (!inRange && !(closeIsh && oppAttacking && r < T.react)) snap.x = towards; return snap; }", "return snap; }"), D),
 ("ai", "la CPU corre sin querer", ("PS.wouldDash(me, s.x, match.cfg)) s.x = 0;", "false) s.x = 0;"), D),
 ("ai", "la CPU casi no salta", ("if (mem.ji > 0 || dist < J[0] || dist > J[1]) return false;", "return false;"), D),
 ("ai", "decide en cada cuadro si se cubre de la bola", ("if (!mem.pj) mem.pj =", "mem.pj ="), D),
 ("ai", "sin carga no castiga", [("if (fp && dist < heavyReach(defs) + 20){", "if (false){"), ("if (inRange){ snap.punchPress = true; mem.cool = CL.punch; return snap; }\n    }", "}")], D),
 ("ai", "tira golpes que no llegan", ("dist <= mine.reach || PGRng.next(mem) >= (T.know || 0))", "true)"), D),
 ("ai", "gasta la carga en especiales que no llegan", ("PGRng.next(mem) < (T.know || 0)) ? list.filter(", "false) ? list.filter("), D),
 ("ai", "intenta lanzar con su bola en pantalla", ("if (P[i].owner === me.side) return true; return false; }", "if (false) return true; return false; }"), D),
 ("ai", "no se separa para lanzar", ("mem.far = FAR_WAIT;", "mem.far = 0;"), D),
 ("ai", "tras pegar con la bola sigue con algo que no llega", ("if (gap && PS && PS.reachOf && PS.reachOf(defs, n, match.cfg) < gap) continue;", ""), D),
 ("cfg", "la CPU casi no lanza", ('"zone": 0.018', '"zone": 0.0005'), D),
 # --- avisos en pantalla
 ("touch", "los botones no se apagan sin carga", ('e.classList.toggle("sin", !ok);', ""), D),
 ("touch", "prometen el oculto a quien no lo tiene", ("var full = !!ocu,", "var full = meter >= M.max,"), D),
 ("audio", "la garra voladora suena a energía", ("if (mv && mv.flavor) return mv.flavor;", ""), "sequence_audio_test"),
 # --- en Chromium
 ("fe", "«Pelear» vuelve a quedar fuera de la pantalla", ("P._fitBar = function(main){", "P._fitBar = function(main){ return;"), NAVP),
 ("css", "la pestaña Teclas vuelve a salirse", ("@media (max-width:480px){ .pg-tabs{gap:0} .pg-tab{flex:1 1 auto;padding-left:6px!important;padding-right:6px!important;font-size:14px} }", ""), NAVP),
]
M = [m for m in M if SOLO in m[1] or SOLO in m[3]]
free = Queue()
for i in range(4):
    d = os.path.join(TMP, f"m{i}"); shutil.rmtree(d, ignore_errors=True); os.makedirs(os.path.join(d, "assets"))
    for x in ("engine", "data", "tools", "styles"): shutil.copytree(os.path.join(ROOT, x), os.path.join(d, x))
    for x in ("game.html", "index.html", "package.json", "server.mjs", "sw.js", "manifest.webmanifest"): shutil.copy(os.path.join(ROOT, x), d)
    for x in os.listdir(os.path.join(ROOT, "assets")): os.symlink(os.path.join(ROOT, "assets", x), os.path.join(d, "assets", x))
    os.symlink(os.path.join(ROOT, "sources"), os.path.join(d, "sources"))
    free.put(d)
def run(d, test):
    r = subprocess.run(["node", f"tools/{test}.mjs"], cwd=d, capture_output=True, text=True, timeout=400, env=dict(os.environ, PARAR="1"))
    f = [l for l in r.stdout.splitlines() if l.startswith("FALLA")]
    return r.returncode, (f[0][6:150] if f else (r.stdout + r.stderr).strip()[-140:].replace("\n", " "))
def one(m):
    key, name, pairs, test = m; pairs = pairs if isinstance(pairs, list) else [pairs]; d = free.get(); p = os.path.join(d, F[key])
    try:
        o = s = open(p, encoding="utf8").read()
        for a, b in pairs:
            if s.count(a) != 1: return name, f"NO APLICA ({s.count(a)})", a[:80]
            s = s.replace(a, b)
        open(p, "w", encoding="utf8").write(s)
        try: rc, why = run(d, test)
        finally: open(p, "w", encoding="utf8").write(o)
        return name, ("NO EJECUTADA" if rc == 2 else "detectado" if rc else "SOBREVIVE"), (why if rc else test)
    finally: free.put(d)
if __name__ == "__main__":
    node = sorted({m[3] for m in M if "navegador" not in m[3]}); base = [run(free.queue[0], t)[0] for t in node]
    print("sin mutar:", f"pasan {', '.join(node)}" if not any(base) else f"FALLAN {base}", flush=True)
    with ThreadPoolExecutor(4) as ex: res = list(ex.map(one, [m for m in M if "navegador" not in m[3]]))
    res += [one(m) for m in M if "navegador" in m[3]]      # en Chromium y de uno en uno
    for r in res: print("%-62s %-14s %s" % r)
    bad = [r for r in res if r[1] != "detectado"]
    print(f"\n{len(res) - len(bad)} de {len(res)} detectados" + ("" if not bad else " · SIN DETECTAR: " + "; ".join(r[0] for r in bad)))
    sys.exit(1 if bad or any(base) else 0)
