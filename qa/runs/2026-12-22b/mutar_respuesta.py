# Mutantes de la 10.ª entrega: errores metidos a propósito en el código nuevo (respuesta de los golpes, orden del dibujo,
# calidad Automática, precalentado, medidor, opciones, CPU compensada y Sofi a media vida). Cada uno debe hacer FALLAR a
# tools/respuesta_test.mjs, tools/vestia_test.mjs o tools/acabado_test.mjs (huella); el de la revancha, a
# tools/respuesta_navegador.mjs (Chromium). Uso: python3 -I mutar_respuesta.py CARPETA_DEL_JUEGO CARPETA_TEMPORAL
# (trabaja en 4 copias ligeras dentro de la temporal; no toca el juego)
import os, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from queue import Queue
ROOT, TMP = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
F = {"sim": "engine/pg_sim.js", "ai": "engine/pg_ai.js", "game": "engine/pg_game.js", "q": "engine/pg_quality.js", "load": "engine/pg_loader.js", "inp": "engine/pg_input.js",
     "touch": "engine/pg_touch.js", "store": "engine/pg_store.js", "cfg": "data/config.json", "fe": "engine/pg_frontend.js", "sofi": "assets/combat/sofi/sofi.char.json"}
R, V, A, NAV = "respuesta_test", "vestia_test", "acabado_test", "respuesta_navegador"
M = [  # archivo, nombre, (de, a), prueba que lo debe detectar
 ("sim", "la persona conserva la preparación larga", ("if(f.tempoAdd>0 && match.human && match.human[f.side])", "if(false)"), R),
 ("sim", "también acelera a la CPU", ("if(f.tempoAdd>0 && match.human && match.human[f.side])", "if(f.tempoAdd>0 && match.human)"), R),
 ("sim", "toca los golpes acelerados del combo", ("if(!H || !(add>0)) return add;", "if(!H) return add;"), R),
 ("sim", "sin opts.human aparece el campo (rompe la huella)", ("if(opts && opts.human) m.human=[!!opts.human[0], !!opts.human[1]];", "m.human=[!!(opts&&opts.human&&opts.human[0]), !!(opts&&opts.human&&opts.human[1])];"), A),
 ("cfg", "especiales sin preparación", ('"special": 0.25', '"special": 0'), R),
 ("cfg", "fuertes con media preparación", ('"heavy": 0,', '"heavy": 0.5,'), R),
 ("game", "en 1 contra CPU las dos partes son persona", ('return [true, G.mode === "versus" || !!G.teamVs];', "return [true, true];"), R),
 ("game", "la opción «Con preparación» no hace nada", ('if (PGStore.get("hitResponse") === "slow") return null;', ""), R),
 ("game", "Reto: acelera aunque el anfitrión no lo mande", ("return (G.netCfg && G.netCfg.quick) ? [true, true] : null;", "return [true, true];"), R),
 ("game", "Reto: Sofi nueva contra un teléfono viejo", ("if (G.mode === \"net\" && !(G.netCfg && G.netCfg.vestia)) o.vestiaAuto = false;", ""), R),
 ("game", "dibuja ANTES de simular (un cuadro tarde)", ("      gfxFeed(frameMs);\n", "      gfxFeed(frameMs); if (G.app) G.app.render();\n"), R),
 ("game", "la calidad cambia después de dibujar", ("      gfxFeed(frameMs);\n", ""), R),
 ("game", "Automática prueba en el Reto Bluetooth", ('m.phase === "intro" && G.mode !== "net"', 'm.phase === "intro"'), R),
 ("game", "Automática prueba mientras se pelea", ('(m && m.phase === "intro" && G.mode !== "net") ? m.phaseT * (G.stepMs || STEP_MS) : 0', "9999"), R),
 ("game", "la red mide en pausa", ("if (G.paused || G.resultShown) return;", ""), R),
 ("game", "no guarda lo aprendido", ("if (A.dirty){ A.dirty = false; PGQuality.remember(", "if (false){ PGQuality.remember("), R),
 ("game", "guarda en el teléfono cada cuadro", ("if (A.dirty){ A.dirty = false;", "if (true){"), R),
 ("game", "revancha de Equipos sin precalentar", ("    var prev = G.render ? G.render.chars.slice() : null;", "    var prev = null;"), NAV),
 ("q", "sube sin margen", ("AUTO = { margin: 1.3,", "AUTO = { margin: 1.0,"), R),
 ("q", "sube aunque no conserve los cuadros", ("if (done && fps >= ref * A.keep && fps >= this.C.gov.lowFps){", "if (done){"), R),
 ("q", "una pantalla de 120 cuenta como fallo", ("var ref = Math.min(this.base, A.capFps);", "var ref = this.base;"), R),
 ("q", "con tope de 30 también intenta subir", ("!(this.base >= this.C.gov.lowFps) || ", ""), R),
 ("q", "reintenta siempre (sin techo)", ("if (S.fails[c] >= A.strikes) S.ceil = S.idx;", ""), R),
 ("q", "saltar la presentación cuenta como fallo", ("this.mode = \"fin\"; return this._out(S.idx, 1);                       //", "S.fails[this.cand] = (S.fails[this.cand] || 0) + 1; this.mode = \"fin\"; return this._out(S.idx, 1);                       //"), R),
 ("q", "saltar la presentación deja la prueba puesta", ("if (this.mode === \"prueba\" && calm < Math.max(0, this.skip) + A.trialMs - this.acc){", "if (false){"), R),
 ("q", "al bajar no fija el techo", ("S.idx = this.gov.ok; S.ceil = S.idx; this.dirty = true;", "S.idx = this.gov.ok; this.dirty = true;"), R),
 ("q", "si nada ayuda, regresa a lo nítido", ("S.idx = this.n - 1; S.drops = (S.drops || 0) + 1;", "S.drops = (S.drops || 0) + 1;"), R),
 ("q", "medidor cuenta toques estando ocupado", ("this.tap = tapAt; this.ok = this.free;", "this.tap = tapAt; this.ok = true;"), R),
 ("q", "medidor cuenta el mismo toque dos veces", ("if (tapAt && tapAt !== this.tap)", "if (tapAt)"), R),
 ("load", "precalienta sin orden de urgencia", ("return [...new Set([].concat(...T))];", "return [...new Set([].concat(...T.reverse()))];"), R),
 ("load", "precalienta sin tope de memoria", ("if (s.destroyed || out.mpx + a > maxMpx)", "if (s.destroyed)"), R),
 ("load", "lo subido no queda fijo", ("TS.initSource(s); s.autoGarbageCollect = false;", "TS.initSource(s);"), R),
 ("load", "el relevo suelta también lo que se usa", ("if (keep.indexOf(s) < 0) s.autoGarbageCollect = true;", "s.autoGarbageCollect = true;"), R),
 ("inp", "caminar cuenta como golpe en el medidor", ("if(ATTACK_ACTS[act]) this.tapAt=", "this.tapAt="), R),
 ("store", "«Alta» vieja no pasa a Automática", ('if (o.gfx === "alta") o.gfx = "auto"; o.gfxV = 2;', "o.gfxV = 2;"), R),
 ("store", "Media elegida a mano también se pierde", ('if (o.gfx === "alta") o.gfx = "auto";', 'o.gfx = "auto";'), R),
 ("store", "Alta elegida ahora vuelve a perderse", ("if (!(saved && saved.gfxV >= 2)){", "if (true){"), R),
 ("ai", "la CPU se compensa también sin persona", ("if (!H || !H[side] || !V) return T;", "if (!V) return T;"), R),
 ("ai", "la CPU se cubre siempre (sin tope)", ("if (o.react > 0.95) o.react = 0.95;\n    C[ck] = o; return o;", "C[ck] = o; return o;"), R),
 ("sim", "Sofi: no se transforma sola", ("f.hp <= f.maxHp*(defs.autoTransform.hpBelow||0.5)", "false"), V),
 ("sofi", "Sofi: a un tercio de vida", ('"hpBelow": 0.5', '"hpBelow": 0.33'), V),
 # dos guardias hacen lo mismo (aquí y en tryStartMove): se quitan las dos
 ("sim", "Sofi: se transforma en el aire", [("if(f.ragePending && f.grounded && !f.transformed){", "if(f.ragePending && !f.transformed){"), ("if(air){ if(!mv.air) return false;", "if(air){ if(!mv.air && !mv.transformsInto) return false;")], V),
 ("sim", "Sofi: se repite tras el comando", [("!f.ragedUsed && !f.transformed && f.hp>0", "!f.ragedUsed && f.hp>0"), ("if(f.ragePending && f.grounded && !f.transformed){", "if(f.ragePending && f.grounded){"), ("if(mv.transformsInto && f.transformed) return false;", "")], V),
 ("sim", "Sofi: cobra barra", ("tryStartMove(f, defs.autoTransform.move, defs, match, true)", "tryStartMove(f, defs.autoTransform.move, defs, match, false)"), V),
 ("sim", "Sofi: cambia solo al terminar (se pierde si la golpean)", ("(finished || (mv.transformFrame!=null && !match.vestiaOld && idx>=mv.transformFrame))", "finished"), V),
 ("sim", "Sofi: las garras ganan 20 % de daño", ("((att.transformed && !mv.transformsInto)?", "((att.transformed)?"), V),
 ("sim", "Sofi: coro y pilar del Arcano al transformarse", ("if(mv.hidden && !mv.transformsInto){", "if(mv.hidden || mv.transformsInto){"), V),
 ("sim", "Sofi: golpes aéreos en su forma normal", ("(f.transformed && !(match&&match.vestiaOld) && defs.inputs.airVestia)", "defs.inputs.airVestia"), V),
 ("sim", "Sofi: reglas nuevas contra un teléfono viejo", ("if(opts && opts.vestiaAuto===false) m.vestiaOld=true;", ""), V),
]
free = Queue()
for i in range(4):
    d = os.path.join(TMP, f"m{i}"); shutil.rmtree(d, ignore_errors=True); os.makedirs(os.path.join(d, "assets", "combat"))
    for x in ("engine", "data", "tools", "styles"): shutil.copytree(os.path.join(ROOT, x), os.path.join(d, x))
    for x in ("game.html", "index.html", "package.json", "server.mjs", "sw.js", "manifest.webmanifest"): shutil.copy(os.path.join(ROOT, x), d)
    for x in os.listdir(os.path.join(ROOT, "assets")):
        if x != "combat": os.symlink(os.path.join(ROOT, "assets", x), os.path.join(d, "assets", x))
    for x in os.listdir(os.path.join(ROOT, "assets", "combat")):
        if x == "sofi": shutil.copytree(os.path.join(ROOT, "assets/combat/sofi"), os.path.join(d, "assets/combat/sofi"))
        else: os.symlink(os.path.join(ROOT, "assets/combat", x), os.path.join(d, "assets/combat", x))
    free.put(d)
def run(d, test):
    r = subprocess.run(["node", f"tools/{test}.mjs"], cwd=d, capture_output=True, text=True, timeout=120)
    f = [l for l in r.stdout.splitlines() if l.startswith("FALLA ")]
    return r.returncode, (f[0][6:120] if f else (r.stdout + r.stderr).strip()[-120:].replace("\n", " "))
def one(m):
    key, name, pairs, test = m; pairs = pairs if isinstance(pairs, list) else [pairs]; d = free.get(); p = os.path.join(d, F[key])
    try:
        o = s = open(p, encoding="utf8").read()
        for a, b in pairs:
            if s.count(a) != 1: return name, f"NO APLICA ({s.count(a)})", ""
            s = s.replace(a, b)
        open(p, "w", encoding="utf8").write(s)
        try: rc, why = run(d, test)
        finally: open(p, "w", encoding="utf8").write(o)
        return name, ("detectado" if rc else "SOBREVIVE"), (why if rc else test)
    finally: free.put(d)
base = [run(free.queue[0], t)[0] for t in (R, V, A)]
print("sin mutar:", "las tres pruebas pasan" if base == [0, 0, 0] else f"FALLAN {base}")
with ThreadPoolExecutor(4) as ex: res = list(ex.map(one, [m for m in M if m[3] != NAV]))
res += [one(m) for m in M if m[3] == NAV]      # en Chromium y a solas: mide ritmos
for r in res: print("%-58s %-14s %s" % r)
bad = [r for r in res if r[1] != "detectado"]
print(f"\n{len(res) - len(bad)} de {len(res)} detectados" + ("" if not bad else " · SIN DETECTAR: " + "; ".join(r[0] for r in bad)))
sys.exit(1 if bad or base != [0, 0, 0] else 0)
