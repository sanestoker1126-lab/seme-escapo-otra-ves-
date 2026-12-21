#!/usr/bin/env python3
"""Construye el audio del juego (golpes, anunciador y voces de personaje) a partir de tools/audio/receta.json.

Uso:  python3 tools/build_audio.py --fuentes DIR [--check]

DIR guarda las fuentes originales con la ruta que dice tools/audio/fuentes.json (freesound/..., oga_gritos/...,
oga_dolor/..., kenney_impactos/...). Esas fuentes CC0 NO viven en el repositorio: las baja y verifica
tools/audio/descargar_fuentes.py DIR (créditos y licencias: docs/LICENCIAS_AUDIO.md). Las del usuario (usuario/...) sí: sources/audio_usuario/
(usuario/v2/... = sources/audio_usuario/v2/..., paquete Audio v2). Se verifica el SHA-256 de todas antes de usarlas.

Por clip: corte de la ventana de la receta -> filtro pasa-altos (quita retumbe y desvío DC) -> recorte del silencio
inicial y final -> fundido corto de entrada/salida -> normalización (voces por RMS con techo de pico; golpes y anunciador
por pico) -> WAV 16 bit mono 44.1 kHz (golpes, anunciador y efectos sfx_v2, sin retardo de códec) o MP3 96 kbps mono
(voces). Los bancos con "frases" (paquete Audio v2) usan el perfil "frase": mismo proceso, fundido de entrada de 5 ms
para no comerse la primera consonante; sus opciones "frases" y "espaciado" pasan tal cual a data/voices.json.
Efectos generales del paquete (receta "efectos_v2"): perfil sfx, más una ganancia "db" medida por archivo; el ambiente
se arma como bucle sin hueco ("bucle": tramo + fundido de igual potencia). Un .wav de la raíz de assets/audio/ que la
receta ya no produce solo se avisa (ahí también viven la narración y otros archivos que no salen de la receta).
Escribe data/voices.json (bancos y anunciador; conserva "characters", "default" y las claves "_..." que ya existan) y
al final regenera assets/audio/audio-index.json y data/offline_assets.json con tools/build_audio_index.py.
Requiere: ffmpeg (con libmp3lame) y numpy.  --check: no escribe; sale con 1 si algo generado no coincide."""
import argparse, hashlib, io, json, os, subprocess, sys, tempfile, wave
import numpy as np

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
SR = 44100
REC = os.path.join(ROOT, "tools/audio/receta.json")
FUE = os.path.join(ROOT, "tools/audio/fuentes.json")
VOICES = os.path.join(ROOT, "data/voices.json")
AUD = os.path.join(ROOT, "assets/audio")
CATS = ["atk", "fuerte", "esp", "super", "dolor", "dolor_f", "ko", "derrota", "victoria", "burla", "seleccion", "intro"]
BANK_OPTS = ("frases", "espaciado", "gain", "rate")   # opciones de banco que se copian tal cual a voices.json
# perfil de proceso por tipo de clip: pasa-altos (Hz), umbral de inicio (dB bajo el pico), umbral de cola (dB bajo el
# pico de la envolvente), fundidos (s), normalización
PERFIL = {
    "voz":        {"hp": 80, "ini": -30, "cola": -42, "fin": 0.035, "fout": 0.030, "rms": -16.0, "pico": -1.5},
    "anunciador": {"hp": 60, "ini": -32, "cola": -48, "fin": 0.002, "fout": 0.050, "rms": None,  "pico": -1.0},
    "golpe":      {"hp": 25, "ini": -24, "cola": -50, "fin": 0.0005, "fout": 0.015, "rms": None, "pico": -3.0, "anticlic": True},
    "frase":      {"hp": 80, "ini": -30, "cola": -42, "fin": 0.005, "fout": 0.030, "rms": -16.0, "pico": -1.5},
    # efectos de ataque del paquete v2: umbral de inicio bajo (-40 dB) para no cortar el arranque de los silbidos
    "sfx":        {"hp": 25, "ini": -40, "cola": -55, "fin": 0.001, "fout": 0.020, "rms": None, "pico": -3.0},
}


def decode(path, hp):
    cmd = ["ffmpeg", "-v", "error", "-i", path, "-af", "highpass=f=%d" % hp, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def envelope(x, hop=441):
    n = max(1, -(-len(x) // hop))          # techo: el último cuadro parcial también cuenta
    fr = np.pad(x, (0, n * hop - len(x))).reshape(n, hop)
    return np.sqrt((fr ** 2).mean(axis=1)) + 1e-12


def process(x, p):
    if len(x) < 64:
        raise ValueError("clip vacío")
    pk = np.abs(x).max()
    on = np.where(np.abs(x) > pk * 10 ** (p["ini"] / 20))[0]
    a = max(0, on[0] - int(0.003 * SR))
    env = envelope(x)
    loud = np.where(env > env.max() * 10 ** (p["cola"] / 20))[0]
    b = min(len(x), (loud[-1] + 1) * 441 + int(0.02 * SR))
    # guarda anti-clic en la cola (solo golpes): con envolvente de 1 ms, ya caída la señal (-40 dB bajo el máximo), un
    # cuadro que sube >9 dB sobre la mediana de los 10 ms previos y a los 3 ms ya volvió es un clic del archivo original (varios golpes de
    # Kenney lo traen al final): se corta 2 ms antes y el fundido de salida lo suaviza.
    # Con -28 dB cortaba light_3 en un rebote propio del golpe (impactPunch_medium_002, a -37 dB) y la cola acababa a
    # -31 dB; con -40 dB solo cambia light_3 (0.174 -> 0.208 s) y ningún otro archivo.
    if p.get("anticlic"):
        h = 44; n1 = len(x) // h
        e1 = np.sqrt((x[: n1 * h].reshape(n1, h) ** 2).mean(axis=1)) + 1e-12
        d1 = 20 * np.log10(e1 / e1.max()); top = int(np.argmax(e1))
        for k in range(top + 10, min(n1, b // h)):
            base = np.median(d1[k - 10:k])
            # clic = pico de 1-2 ms que vuelve enseguida a la base (un rebote o el decaimiento natural dura más)
            if base < -40 and d1[k] - base > 9 and k + 3 < n1 and d1[k + 3] - base < 4:
                b = min(b, max(a + 441, k * h - 88)); break
    y = x[a:b].copy()
    y -= y.mean()
    fi, fo = max(1, int(p["fin"] * SR)), max(1, int(p["fout"] * SR))
    fi, fo = min(fi, len(y) // 4), min(fo, len(y) // 3)
    y[:fi] *= 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, fi))
    y[len(y) - fo:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, fo))
    peak = np.abs(y).max()
    g_peak = 10 ** (p["pico"] / 20) / peak
    g = g_peak
    if p["rms"] is not None:
        e = envelope(y)
        act = e[e > e.max() * 10 ** (-30 / 20)]
        rms = np.sqrt((act ** 2).mean())
        g = min(g_peak, 10 ** (p["rms"] / 20) / rms)
    return y * g


def bucle(x, b):
    y = x[int(b["desde"] * SR): int(b["hasta"] * SR)].copy()
    y -= y.mean()
    c = int(b["cruce"] * SR); n = len(y) - c
    if c <= 0 or n <= c: raise ValueError("bucle: tramo demasiado corto para el cruce")
    t = np.linspace(0, np.pi / 2, c, endpoint=False)
    z = y[:n].copy()
    # el final del tramo (y[n:]) se desvanece sobre el principio: al repetir, z[n-1] = y[n-1] va seguido de z[0] = y[n]
    z[:c] = y[:c] * np.sin(t) + y[n:n + c] * np.cos(t)
    return z * (10 ** (-3.0 / 20) / np.abs(z).max())


def to_wav_bytes(y):
    pcm = np.clip(np.round(y * 32767), -32768, 32767).astype("<i2").tobytes()
    bio = io.BytesIO()
    with wave.open(bio, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm)
    return bio.getvalue()


def to_mp3_bytes(y):
    # A un ARCHIVO y no a una tubería: así ffmpeg escribe la cabecera Info/LAME con el retardo y el relleno del
    # codificador, y Chromium/ffmpeg los recortan (probado: sin ella cada voz empezaba con 25 ms de silencio).
    with tempfile.TemporaryDirectory() as tmp:
        out = os.path.join(tmp, "v.mp3")
        cmd = ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame",
               "-b:a", "96k", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", out]
        subprocess.run(cmd, input=y.astype(np.float32).tobytes(), capture_output=True, check=True)
        return open(out, "rb").read()


def verify_decoded(data, ext, label, problems):
    cmd = ["ffmpeg", "-v", "error", "-f", ext, "-i", "-", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    z = np.frombuffer(subprocess.run(cmd, input=data, capture_output=True, check=True).stdout, dtype=np.float32)
    pk = float(np.abs(z).max()) if len(z) else 0.0
    if not len(z) or pk < 0.05: problems.append("%s: casi vacío (pico %.3f)" % (label, pk))
    if pk > 0.999: problems.append("%s: satura al decodificar (pico %.3f)" % (label, pk))
    if abs(float(z.mean())) > 0.01: problems.append("%s: desvío DC %.4f" % (label, float(z.mean())))
    return len(z) / SR, pk


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fuentes", required=True)
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    rec = json.load(open(REC, encoding="utf-8"))
    fue = {f["path"]: f for f in json.load(open(FUE, encoding="utf-8"))["fuentes"]}
    cache, problems, out = {}, [], {}

    def src(path, kind):
        key = (path, kind)
        if key not in cache:
            fp = os.path.join(args.fuentes, path)
            if path.startswith("usuario/") and not os.path.exists(fp):
                fp = os.path.join(ROOT, "sources/audio_usuario", path[len("usuario/"):])
            if path not in fue: raise SystemExit("fuente sin registro en fuentes.json: " + path)
            sha = hashlib.sha256(open(fp, "rb").read()).hexdigest()
            if sha != fue[path]["sha256"]: raise SystemExit("SHA-256 distinto (¿otra versión del archivo?): " + path)
            cache[key] = decode(fp, PERFIL[kind]["hp"])
        return cache[key]

    def clip(c, kind):
        x = src(c["src"], kind)
        if c.get("win"):
            a, b = c["win"]; x = x[int(a * SR): int(b * SR)]
        return process(x, PERFIL[kind])

    # 1) golpes: assets/audio/<clave>.wav, <clave>_2.wav ...
    for key, lst in rec["impacts"].items():
        for i, s in enumerate(lst):
            name = "%s.wav" % key if i == 0 else "%s_%d.wav" % (key, i + 1)
            out["assets/audio/" + name] = ("wav", to_wav_bytes(clip({"src": s}, "golpe")))
    # 1b) efectos de ataque del paquete v2: assets/audio/golpes_v2/<clave>.wav (los usa data/sonidos_ataque.json)
    for key, s in rec.get("sfx_v2", {}).items():
        if key.startswith("_"): continue
        out["assets/audio/golpes_v2/%s.wav" % key] = ("wav", to_wav_bytes(clip({"src": s}, "sfx")))
    # 1c) efectos generales del paquete v2: assets/audio/<salida> (ui.wav, confirm.wav, jump.wav, ambiente/...). "db" es una
    # corrección de volumen medida (ver la receta); "bucle" arma un bucle sin hueco: el tramo [desde, hasta] s, con su
    # último "cruce" s fundido (igual potencia) sobre el principio, normalizado a pico -3 dBFS.
    for rel, c in rec.get("efectos_v2", {}).items():
        if rel.startswith("_"): continue
        if c.get("bucle"):
            y = bucle(src(c["src"], "sfx"), c["bucle"])
        else:
            y = clip({"src": c["src"]}, "sfx")
        out["assets/audio/" + rel] = ("wav", to_wav_bytes(y * 10 ** (c.get("db", 0) / 20)))
    # 2) anunciador: assets/audio/anunciador/<clave>.wav
    ann = {}
    for key, c in rec["announcer"].items():
        out["assets/audio/anunciador/%s.wav" % key] = ("wav", to_wav_bytes(clip(c, "anunciador")))
        ann[key] = "%s.wav" % key
    # 3) voces: assets/audio/voces/<banco>/<cat>_<n>.mp3 (un mismo trozo usado en dos categorías se escribe una vez)
    # Rutas relativas a assets/audio/. Un trozo que usan varios bancos (p. ej. el dolor prestado) se escribe UNA vez
    # en voces/comun/; uno que solo usa su banco va a voces/<banco>/<cat>_<n>.mp3.
    users = {}
    for bank, spec in rec["banks"].items():
        for cat in CATS:
            for c in spec.get(cat, []): users.setdefault(json.dumps(c, sort_keys=True), set()).add(bank)
    banks, done, ncomun = {}, {}, 0
    for bank, spec in rec["banks"].items():
        b = {"_doc": spec.get("_doc", "")}
        for k in BANK_OPTS:
            if k in spec: b[k] = spec[k]
        perfil = "frase" if spec.get("frases") else "voz"
        for cat in CATS:
            files = []
            for i, c in enumerate(spec.get(cat, [])):
                sig = json.dumps(c, sort_keys=True)
                if sig not in done:
                    if len(users[sig]) > 1:
                        ncomun += 1; path = "voces/comun/%s_%d.mp3" % (cat, ncomun)
                    else:
                        path = "voces/%s/%s_%d.mp3" % (bank, cat, i + 1)
                    out["assets/audio/" + path] = ("mp3", to_mp3_bytes(clip(c, perfil)))
                    done[sig] = path
                files.append(done[sig])
            b[cat] = files
        banks[bank] = b

    report = []
    for rel, (ext, data) in sorted(out.items()):
        dur, pk = verify_decoded(data, ext, rel, problems)
        report.append("%-46s %6.3f s  pico %5.1f dBFS  %6d bytes" % (rel, dur, 20 * np.log10(max(pk, 1e-9)), len(data)))

    old = json.load(open(VOICES, encoding="utf-8")) if os.path.exists(VOICES) else {}
    voices = {k: v for k, v in old.items() if k.startswith("_")}
    voices.setdefault("_doc", "Voces de personaje y anunciador (capa de presentación de engine/pg_audio.js; no toca la simulación).")
    for k in ("enabled", "gain"):
        if k in old: voices[k] = old[k]
    voices.setdefault("enabled", True); voices.setdefault("gain", 0.9)
    oa = old.get("announcer", {})
    voices["announcer"] = {"enabled": oa.get("enabled", True), "gain": oa.get("gain", 1.0), "dir": "anunciador", "clips": ann}
    voices["banks"] = banks
    voices["default"] = old.get("default", {"bank": "h_grito_a", "rate": 1.0})
    voices["characters"] = old.get("characters", {})
    vtxt = (json.dumps(voices, ensure_ascii=False, indent=1) + "\n").encode("utf-8")

    stale = []
    for sub in ("anunciador", "voces", "golpes_v2", "ambiente"):
        d = os.path.join(AUD, sub)
        for r, _, fs in os.walk(d):
            for f in fs:
                rel = os.path.relpath(os.path.join(r, f), ROOT).replace(os.sep, "/")
                if rel not in out: stale.append(rel)
    # En la raíz de assets/audio/ conviven archivos generados (golpes, efectos_v2) con otros que no salen de la receta
    # (narración, música): un .wav de la raíz que la receta ya no produce solo se AVISA; no se borra ni hace fallar --check.
    manual = {"intro_narration_es_mx.wav"}
    for f in sorted(os.listdir(AUD)):
        if f.endswith(".wav") and f not in manual and "assets/audio/" + f not in out:
            print("AVISO: assets/audio/%s no sale de la receta (¿obsoleto?); no se toca" % f)
    diff = [rel for rel, (_, data) in out.items()
            if not os.path.exists(os.path.join(ROOT, rel)) or open(os.path.join(ROOT, rel), "rb").read() != data]
    if not os.path.exists(VOICES) or open(VOICES, "rb").read() != vtxt: diff.append("data/voices.json")
    for line in report: print(line)
    for pr in problems: print("PROBLEMA:", pr)
    if problems: sys.exit(1)
    if args.check:
        print("al día" if not diff and not stale else "DESACTUALIZADO: " + ", ".join(diff + stale))
        sys.exit(0 if not diff and not stale else 1)
    for rel, (_, data) in out.items():
        p = os.path.join(ROOT, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, "wb").write(data)
    open(VOICES, "wb").write(vtxt)
    for rel in stale: os.remove(os.path.join(ROOT, rel))
    print("escritos %d archivos de audio + data/voices.json; borrados %d obsoletos" % (len(out), len(stale)))
    subprocess.run([sys.executable, os.path.join(ROOT, "tools/build_audio_index.py")], check=True)


if __name__ == "__main__":
    main()
