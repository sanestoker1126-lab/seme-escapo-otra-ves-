# Mutantes de la barra en 3 cargas para comprobar que tools/barra_cargas_test.mjs detecta cada regla rota.
# Uso: python3 mutar_barra.py <raíz del juego>   (restaura los archivos originales al terminar)
import subprocess, sys, os
ROOT = os.path.abspath(sys.argv[1])
F = {k: os.path.join(ROOT, v) for k, v in {"sim": "engine/pg_sim.js", "ai": "engine/pg_ai.js", "cfg": "data/config.json"}.items()}
orig = {k: open(p, encoding="utf8").read() for k, p in F.items()}
M = [
 ("sim", "especiales gratis (costo 0)", "    const r=rolesOf(defs)[name];\n    return r ? (C[r]||0) : 0;", "    const r=rolesOf(defs)[name];\n    return r && r!=='special' ? (C[r]||0) : 0;"),
 ("sim", "súper cuesta 1 carga", "    const r=rolesOf(defs)[name];\n    return r ? (C[r]||0) : 0;", "    const r=rolesOf(defs)[name];\n    return r==='super' ? C.special : r ? (C[r]||0) : 0;"),
 ("sim", "oculto cuesta 2 cargas", "    const r=rolesOf(defs)[name];\n    return r ? (C[r]||0) : 0;", "    const r=rolesOf(defs)[name];\n    return r==='hidden' ? C.super : r ? (C[r]||0) : 0;"),
 ("sim", "las etapas de la secuencia cobran", "      (In.hidden||[]).forEach(function(s){ R[s.move]='hidden'; });", "      (In.hidden||[]).forEach(function(s){ R[s.move]='hidden'; });\n      for(const n in defs.moves) if(defs.moves[n].seqNext && !R[defs.moves[n].seqNext]) R[defs.moves[n].seqNext]='special';"),
 ("sim", "sin oculto con barra llena", "if((inp.specialPress || inp.superPress) && fullBar(f)){", "if(false && (inp.specialPress || inp.superPress) && fullBar(f)){"),
 ("sim", "oculto con 2 cargas", "f.meter >= Math.max(1, M.cost.hidden||f.maxMeter);", "f.meter >= Math.max(1, M.cost.super);"),
 ("sim", "solo Especial suelta el oculto", "if((inp.specialPress || inp.superPress) && fullBar(f)){", "if(inp.specialPress && fullBar(f)){"),
 ("sim", "sin cancelación al oculto", "        if(g===0 && groups.length>1 && btnFull) return s.move;", ""),
 ("sim", "Especial en secuencia suelta el oculto", "(btnSup || (!mv.seqNext && (inp.specialPress || f.bufS>0)))", "(btnSup || inp.specialPress || f.bufS>0)"),
 ("sim", "la llave cobra aunque no agarre", "const ok=tryGrab(f, match.fighters[1-f.side], match, mv); if(ok && cost) f.meter-=cost; return ok;", "if(cost) f.meter-=cost; return tryGrab(f, match.fighters[1-f.side], match, mv);"),
 ("sim", "la llave no cobra", "if(ok && cost) f.meter-=cost; return ok;", "return ok;"),
 ("sim", "botón Súper solo no hace nada", "    if(!sup && CFG.meter && CFG.meter.cost) sup=", "    if(false) sup="),
 ("sim", "las cargas no pasan de ronda", "if(!TS && CFG.meter && CFG.meter.carryRounds)", "if(false)"),
 ("sim", "carryRounds ignora el interruptor", "if(!TS && CFG.meter && CFG.meter.carryRounds)", "if(!TS)"),
 ("sim", "bloqueo da 1 en ráfagas", "const blkMeter = !CFG.meter.gainBlock ? 0 :", "const blkMeter = !CFG.meter.gainBlock ? 1 :"),
 ("sim", "golpe no da barra", "if(!isProj) att.meter=Math.min(att.maxMeter, att.meter+Math.round(base*CFG.meter.gainHitMul));", ""),
 ("sim", "sin tope de barra", "if(!isProj) att.meter=Math.min(att.maxMeter, att.meter+Math.round(base*CFG.meter.gainHitMul));", "if(!isProj) att.meter=att.meter+Math.round(base*CFG.meter.gainHitMul);"),
 ("cfg", "bloquear da barra (gainBlock 3)", '"gainBlock": 0,', '"gainBlock": 3,'),
 ("cfg", "barra de 1 carga (max 100)", '"max": 300,\n    "stock": 100,', '"max": 100,\n    "stock": 100,'),
 ("cfg", "MAX a media carga", '"maxCost": 100,', '"maxCost": 50,'),
 ("cfg", "rodada de guardia a media carga", "\"enabled\": true,\n    \"cost\": 100", "\"enabled\": true,\n    \"cost\": 50"),
 ("ai", "la CPU nunca usa el oculto", "  function fullBar(match, me){ var PS = global.PGSim; return !!(PS && PS.isFullBar && PS.isFullBar(me, match.cfg)); }", "  function fullBar(match, me){ return false; }"),
 ("ai", "la CPU ignora el costo (pulsa sin barra)", "    if (cost > 0 && saving(match, me)) return false;\n    return me.meter >= cost", "    return true"),
]
res = []
try:
    for key, name, a, b in M:
        o = orig[key]
        if o.count(a) != 1: res.append((name, "NO APLICA (texto encontrado %d veces)" % o.count(a))); continue
        open(F[key], "w", encoding="utf8").write(o.replace(a, b, 1))
        r = subprocess.run(["node", "tools/barra_cargas_test.mjs"], cwd=ROOT, capture_output=True, text=True, timeout=600)
        f = [l for l in r.stdout.splitlines() if l.startswith("FALLA")]
        res.append((name, ("DETECTADO rc=%d, %d fallas: %s" % (r.returncode, len(f), f[0][6:95] if f else r.stderr.strip()[-120:])) if r.returncode else "NO DETECTADO"))
        open(F[key], "w", encoding="utf8").write(o)
finally:
    for k, p in F.items(): open(p, "w", encoding="utf8").write(orig[k])
for n, r in res: print("%-44s %s" % (n, r))
print("detectados %d de %d" % (sum(1 for _, r in res if r.startswith("DETECTADO")), len(res)))
