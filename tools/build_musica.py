#!/usr/bin/env python3
"""Construye la música del juego (assets/audio/music_<pista>.mp3 y data/music.json) desde tools/audio/musica.json.

Uso:  python3 tools/build_musica.py [--check]
Fuentes: sources/audio_usuario/music_*.ogg (del usuario; SHA-256 verificado contra tools/audio/fuentes.json).

Por pista: decodifica estéreo 44.1 kHz -> pasa-altos 20 Hz (quita el desvío DC) ->
  con bucle [S, L]: afina L (±20 ms por el ritmo, ±2 ms por la fase del bajo) y hornea la costura: los 150 ms antes de L
    son copia exacta de los 150 ms antes de S y los 120 ms previos cruzan suavemente de una a otra; el archivo acaba en L.
    Así el salto L -> S es continuo aunque un decodificador MP3 corra todo el audio unos milisegundos.
  sin bucle: quita la cola por debajo de -60 dB y cierra con un fundido de 30 ms.
-> ganancia para pico verdadero -1 dBTP (ebur128 de ffmpeg) -> MP3 192 kbps estéreo (bitexact).
Verifica decodificando el MP3: 0 muestras >= 0.999, |DC| < 0.002 y, con bucle, que los 100 ms antes de L y antes de S
coincidan (diferencia < -20 dB). Escribe data/music.json (puntos de bucle en segundos), borra music_* con otra
extensión (el motor prefiere .wav/.ogg a .mp3) y regenera assets/audio/audio-index.json con tools/build_audio_index.py.
Requiere ffmpeg (libmp3lame) y numpy.  --check: no escribe; sale con 1 si algo no coincide."""
import argparse, hashlib, json, os, re, subprocess, sys, tempfile
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REC = os.path.join(ROOT, "tools/audio/musica.json")
FUE = os.path.join(ROOT, "tools/audio/fuentes.json")
OUT_JSON = os.path.join(ROOT, "data/music.json")
AUD = os.path.join(ROOT, "assets/audio")
SR, XF, MARGEN, PICO = 44100, 0.120, 0.150, -1.0


def decode(fp):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", fp, "-af", "highpass=f=20", "-ac", "2", "-ar", str(SR),
                          "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def mp3(y):
    # a un archivo (no a una tubería) para que lleve la cabecera Info/LAME: Chromium recorta así el retardo del codificador
    with tempfile.TemporaryDirectory() as tmp:
        out = os.path.join(tmp, "m.mp3")
        cmd = ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "libmp3lame",
               "-b:a", "192k", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", out]
        subprocess.run(cmd, input=y.astype(np.float32).tobytes(), capture_output=True, check=True)
        return open(out, "rb").read()


def decode_bytes(data):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-f", "mp3", "-i", "-", "-f", "f32le", "-"], input=data,
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)


def true_peak(y):
    p = subprocess.run(["ffmpeg", "-nostats", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
                        "-af", "ebur128=peak=true", "-f", "null", "-"], input=y.astype(np.float32).tobytes(),
                       capture_output=True)
    m = re.findall(r"Peak:\s+(-?[\d.]+|-inf) dBFS", p.stderr.decode("utf-8", "replace"))
    return float(m[-1]) if m and m[-1] != "-inf" else -120.0


def flux(m, a, b, hop=64, n=1024):
    seg = m[a:b]; fr = (len(seg) - n) // hop
    idx = np.arange(n)[None, :] + hop * np.arange(fr)[:, None]
    S = np.abs(np.fft.rfft(seg[idx] * np.hanning(n), axis=1))
    return np.r_[0, np.maximum(np.diff(np.log1p(S), axis=0), 0).sum(1)]


def ncorr(a, b):
    a = a - a.mean(); b = b - b.mean()
    return float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-12))


def afinar(m, S, L):
    """Fin L con el mismo ritmo y fase del bajo que el inicio S. Devuelve (L, ajuste_ms, corr_ritmo, corr_bajo)."""
    hop, w = 64, int(3.0 * SR); D = (int(0.020 * SR) // hop) * hop
    fS = flux(m, S - w, S + w); fL = flux(m, L - w - D, L + w + D); k0 = D // hop
    best = max((ncorr(fS, fL[k0 + k: k0 + k + len(fS)]), k) for k in range(-k0, k0 + 1))
    L1 = L + best[1] * hop

    def lp(x):
        X = np.fft.rfft(x); X[np.fft.rfftfreq(len(x), 1 / SR) > 200] = 0
        return np.fft.irfft(X, len(x))
    h, R = int(0.3 * SR), int(0.002 * SR)
    a = lp(m[S - h:S + h]); bw = lp(m[L1 - h - R:L1 + h + R])
    bass = max((ncorr(a, bw[R + r: R + r + 2 * h]), r) for r in range(-R, R + 1))
    L2 = L1 + bass[1] if bass[0] >= 0.5 else L1        # sin un bajo claro, se queda la alineación por ritmo
    return L2, (L2 - L) / SR * 1000, best[0], bass[0]


def construir(nombre, p, fue):
    rel = p["src"]; fp = os.path.join(ROOT, "sources/audio_usuario", os.path.basename(rel))
    if rel not in fue: raise SystemExit("fuente sin registro en fuentes.json: " + rel)
    if hashlib.sha256(open(fp, "rb").read()).hexdigest() != fue[rel]["sha256"]:
        raise SystemExit("SHA-256 distinto (¿otra versión del archivo?): " + rel)
    x = decode(fp); m = x.mean(1); info = {}
    if p.get("bucle"):
        S = int(round(p["bucle"][0] * SR)); L, ajuste, cr, cb = afinar(m, S, int(round(p["bucle"][1] * SR)))
        nx, nm = int(XF * SR), int(MARGEN * SR)
        y = x[:L].copy()
        y[L - nm:L] = x[S - nm:S]
        a = 0.5 * (1 + np.cos(np.pi * np.arange(nx) / nx))[:, None]          # 1 -> 0
        y[L - nm - nx:L - nm] = x[L - nm - nx:L - nm] * a + x[S - nm - nx:S - nm] * (1 - a)
        info.update(loopStart=round(S / SR, 6), loopEnd=round(L / SR, 6))
        nota = "bucle %.3f -> %.3f s (ajuste %+.1f ms · ritmo %.2f · bajo %.2f)" % (S / SR, L / SR, ajuste, cr, cb)
    else:
        h = int(0.05 * SR); n = len(m) // h
        env = np.sqrt((m[: n * h].reshape(n, h) ** 2).mean(1)); top = env.max()
        last = int(np.nonzero(env > top * 10 ** (-60 / 20))[0][-1])
        end = min(len(x), (last + 1) * h); nf = int(0.030 * SR)
        y = x[:end].copy(); y[-nf:] *= np.linspace(1, 0, nf)[:, None]
        info.update(loopStart=None, loopEnd=None)
        nota = "canción completa (se quitan %.2f s de cola bajo -60 dB)" % ((len(x) - end) / SR)
    tp0 = true_peak(y); g_db = PICO - tp0
    for intento in range(5):
        z = y * 10 ** (g_db / 20); data = mp3(z); d = decode_bytes(data)
        if int((np.abs(d) >= 0.999).sum()) == 0: break
        g_db -= 0.5
    over = int((np.abs(d) >= 0.999).sum()); dc = float(np.abs(d.mean(0)).max())
    problemas = []
    if over: problemas.append("%s: %d muestras >= 0.999" % (nombre, over))
    if dc >= 0.002: problemas.append("%s: DC %.4f" % (nombre, dc))
    if abs(len(d) - len(z)) > 2: problemas.append("%s: el MP3 decodificado mide %d muestras y no %d" % (nombre, len(d), len(z)))
    costura = None
    if info["loopEnd"] is not None:
        S, L, k = int(round(info["loopStart"] * SR)), len(z), int(0.1 * SR)
        diff = d[L - k:L] - d[S - k:S]
        costura = 20 * np.log10(np.sqrt((diff ** 2).mean()) / (np.sqrt((d[S - k:S] ** 2).mean()) + 1e-12) + 1e-12)
        if costura > -20: problemas.append("%s: la costura del bucle difiere %.1f dB" % (nombre, costura))
    info.update(file="music_%s.mp3" % nombre, duracion=round(len(z) / SR, 6))
    linea = "music_%-6s %6.2f s · %s · pico verdadero %+.1f -> %+.1f dBTP (%+.1f dB) · >=0.999: %d · DC %.4f%s · %d bytes" % (
        nombre, len(z) / SR, nota, tp0, tp0 + g_db, g_db, over, dc,
        "" if costura is None else " · costura %.1f dB" % costura, len(data))
    return data, info, linea, problemas


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--check", action="store_true"); args = ap.parse_args()
    rec = json.load(open(REC, encoding="utf-8"))
    fue = {f["path"]: f for f in json.load(open(FUE, encoding="utf-8"))["fuentes"]}
    out, tracks, problemas = {}, {}, []
    for nombre, p in rec["pistas"].items():
        data, info, linea, pr = construir(nombre, p, fue)
        out["assets/audio/" + info["file"]] = data; tracks[nombre] = info; problemas += pr; print(linea)
    doc = {"_doc": "GENERADO por tools/build_musica.py desde tools/audio/musica.json (no editar a mano). loopStart/loopEnd: "
                   "segundos dentro del archivo; null = se repite el archivo completo. engine/pg_audio.js los usa al tocar la pista.",
           "tracks": tracks}
    jtxt = (json.dumps(doc, ensure_ascii=False, indent=1) + "\n").encode("utf-8")
    viejos = [os.path.relpath(os.path.join(AUD, f), ROOT) for f in sorted(os.listdir(AUD))
              if re.match(r"^music_[a-z]+\.(wav|ogg|mp3)$", f) and "assets/audio/" + f not in out]
    diff = [r for r, b in out.items() if not os.path.exists(os.path.join(ROOT, r)) or open(os.path.join(ROOT, r), "rb").read() != b]
    if not os.path.exists(OUT_JSON) or open(OUT_JSON, "rb").read() != jtxt: diff.append("data/music.json")
    for pr in problemas: print("PROBLEMA:", pr)
    if problemas: sys.exit(1)
    if args.check:
        print("al día" if not diff and not viejos else "DESACTUALIZADO: " + ", ".join(diff + viejos))
        sys.exit(0 if not diff and not viejos else 1)
    for r, b in out.items(): open(os.path.join(ROOT, r), "wb").write(b)
    open(OUT_JSON, "wb").write(jtxt)
    for r in viejos: os.remove(os.path.join(ROOT, r))
    print("escritas %d pistas + data/music.json; borrados %d archivos viejos" % (len(out), len(viejos)))
    sys.stdout.flush()
    subprocess.run([sys.executable, os.path.join(ROOT, "tools/build_audio_index.py")], check=True)


if __name__ == "__main__":
    main()
