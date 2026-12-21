# Mutantes del motor de audio para comprobar que tools/efectos_v2_test.mjs detecta cada gancho roto.
# Uso: python3 mutar_efectos.py <raíz del juego>   (restaura el archivo original al terminar)
import subprocess, sys, os, shutil
ROOT = os.path.abspath(sys.argv[1]); P = os.path.join(ROOT, "engine/pg_audio.js")
orig = open(P, encoding="utf8").read()
M = [
 ("sin watchMoves", "    watchMoves(match);\n", ""),
 ("sin sonido de salto", 'if (m.grounded && !g && (st === "JUMP" || st === "AIR_ATTACK")) sfxQuiet("jump");', 'if (m.grounded && !g && st === "JUMP" && false) sfxQuiet("jump");'),
 ("aterrizaje mira el estado actual", '(m.state === "JUMP" || m.state === "AIR_ATTACK" || m.state === "HITSTUN")) sfxQuiet("land")', '(st === "JUMP" || st === "AIR_ATTACK" || st === "HITSTUN")) sfxQuiet("land")'),
 ("aterrizaje sin caer de pie golpeado", ' || m.state === "HITSTUN")) sfxQuiet("land")', ')) sfxQuiet("land")'),
 ("aterrizaje también de lanzado", ' || m.state === "HITSTUN")) sfxQuiet("land")', ' || m.state === "HITSTUN" || m.state === "LAUNCHED")) sfxQuiet("land")'),
 ("levantarse en cada cuadro", 'if (st === "WAKEUP" && m.state !== "WAKEUP") sfxQuiet("getup");', 'if (st === "WAKEUP") sfxQuiet("getup");'),
 ("movimiento con vibración", 'sfxQuiet("jump");', 'sfx("jump");'),
 ("sin campanada de inicio", 'if (extraOn("inicioRonda")) sfxQuiet("roundstart");', ''),
 ("campanada ignora el interruptor", 'if (extraOn("inicioRonda")) sfxQuiet("roundstart");', 'sfxQuiet("roundstart");'),
 ("movimiento ignora el interruptor", 'var on = extraOn("movimiento");', 'var on = (extraOn("movimiento"), true);'),
 ("sin tabla de respaldo", 'if (Object.prototype.hasOwnProperty.call(SYNTH_FALLBACK, type)) { if (SYNTH_FALLBACK[type]) synthSfx(SYNTH_FALLBACK[type]); }\n    else synthSfx(type);', 'synthSfx(type);'),
 ("sin el JSON, movimiento calla", 'return !(c && c.enabled === false);', 'return !!(c && c.enabled !== false);'),
 ("ambiente se reinicia", 'if (url && url === amb.url && (amb.src || amb.loading)) return;', ''),
 ("ambiente sin fundido de salida", 'if (g && ctx.state === "running" && fo > 0)', 'if (false)'),
 ("bucle huérfano al cambiar mientras carga", 'if (amb.url !== url || !amb.loading) return;', ''),
 ("ambiente sin bucle", 'src.buffer = buf; src.loop = true;\n      var g = ctx.createGain();', 'src.buffer = buf; src.loop = false;\n      var g = ctx.createGain();'),
 ("ambiente sin fundido de entrada", 'g.gain.linearRampToValueAtTime(gv, t + Math.max(0.01, fin));', 'g.gain.value = gv;'),
 ("ambiente en todos los escenarios", '? c.escenarios[amb.want] : null;', '? c.escenarios[amb.want] : (amb.want ? "ambiente/patio_noche.wav" : null);'),
]
res = []
try:
    for name, a, b in M:
        if orig.count(a) != 1: res.append((name, "NO APLICA (texto no encontrado %d veces)" % orig.count(a))); continue
        open(P, "w", encoding="utf8").write(orig.replace(a, b, 1))
        r = subprocess.run(["node", "tools/efectos_v2_test.mjs"], cwd=ROOT, capture_output=True, text=True, timeout=600)
        f = [l for l in r.stdout.splitlines() if l.startswith("FALLA")]
        res.append((name, ("DETECTADO rc=%d, %d fallas: %s" % (r.returncode, len(f), f[0][6:90] if f else r.stderr.strip()[-120:])) if r.returncode else "NO DETECTADO"))
finally:
    open(P, "w", encoding="utf8").write(orig)
for n, r in res: print("%-42s %s" % (n, r))
print("detectados %d de %d" % (sum(1 for _, r in res if r.startswith("DETECTADO")), len(res)))
