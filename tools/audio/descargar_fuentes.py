#!/usr/bin/env python3
"""Descarga las fuentes CC0 del audio (tools/audio/fuentes.json) a una carpeta y verifica el SHA-256 de cada una.

Uso:  python3 tools/audio/descargar_fuentes.py DIR
Después:  python3 tools/build_audio.py --fuentes DIR [--check]

- Freesound y "Hurt Sound Effects" (OpenGameArt): la URL directa de "archivo".
- "Male Gruntyelling Sounds" (OpenGameArt): el ZIP de "archivo"; se extrae el archivo que dice "nota".
- Kenney: kenney.nl da un enlace firmado por sesión (el mismo que pide el botón Download de la página);
  si eso cambia y falla, baja el ZIP a mano desde la página y ponlo en DIR/_zips/kenney_<nombre>.zip.
- usuario/: no se descarga; build_audio.py usa sources/audio_usuario/.
Solo escribe archivos de datos en DIR (rutas tomadas de fuentes.json, no del ZIP); no ejecuta nada de lo descargado.
Sale con 1 si alguna fuente falta o no coincide su SHA-256."""
import hashlib, http.cookiejar, io, json, os, re, sys, time, urllib.parse, urllib.request, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
UA = "Mozilla/5.0 (descargar_fuentes; legend-of-presos)"
jar = http.cookiejar.CookieJar()
web = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def get(url, referer=None, intentos=4):
    for i in range(intentos):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, **({"Referer": referer} if referer else {})})
            with web.open(req, timeout=120) as r:
                return r.read()
        except Exception as e:  # red: reintenta con espera creciente
            if i == intentos - 1: raise
            print("  reintento %d (%s)" % (i + 1, e)); time.sleep(2 ** (i + 1))


def kenney_zip(pagina, cache):
    slug = urllib.parse.urlparse(pagina).path.rstrip("/").split("/")[-1]
    local = os.path.join(cache, "kenney_%s.zip" % slug)
    if os.path.exists(local): return open(local, "rb").read()
    get(pagina)                                    # abre la sesión (cookie), como el navegador
    ident = ("assets/" + slug).encode().hex()       # el id que usa el botón Download de la página
    url = json.loads(get("https://kenney.nl/download-link/" + ident, referer=pagina)).get("url")
    if not url: raise RuntimeError("kenney.nl no dio enlace de descarga para " + slug)
    data = get(url, referer=pagina)
    open(local, "wb").write(data); return data


def main():
    if len(sys.argv) != 2: sys.exit(__doc__)
    dest = os.path.abspath(sys.argv[1]); cache = os.path.join(dest, "_zips"); os.makedirs(cache, exist_ok=True)
    fuentes = json.load(open(os.path.join(ROOT, "tools/audio/fuentes.json"), encoding="utf-8"))["fuentes"]
    zips, malos = {}, []
    for f in fuentes:
        rel = f["path"]; out = os.path.join(dest, *rel.split("/"))
        if rel.startswith("usuario/"): continue
        if os.path.exists(out) and hashlib.sha256(open(out, "rb").read()).hexdigest() == f["sha256"]:
            continue
        try:
            if rel.startswith("kenney_"):
                z = zips.get(f["pagina"]) or zipfile.ZipFile(io.BytesIO(kenney_zip(f["pagina"], cache)))
                zips[f["pagina"]] = z
                miembro = re.search(r"\(([^)]+)\)", f["archivo"]).group(1)          # "Audio/impactPunch_heavy_000.ogg"
                nombres = [n for n in z.namelist() if n.endswith("/" + miembro) or n == miembro]
                data = z.read(nombres[0])
            elif f["archivo"].lower().endswith(".zip"):
                if f["archivo"] not in zips:
                    local = os.path.join(cache, os.path.basename(urllib.parse.unquote(f["archivo"])))
                    if not os.path.exists(local): open(local, "wb").write(get(f["archivo"], referer=f["pagina"]))
                    zips[f["archivo"]] = zipfile.ZipFile(local)
                miembro = re.search(r'"([^"]+)"', f.get("nota", "")).group(1)      # dentro del ZIP: "yelling sounds/1yell1.wav"
                data = zips[f["archivo"]].read(miembro)
            else:
                data = get(f["archivo"], referer=f["pagina"])
        except Exception as e:
            malos.append("%s: %s" % (rel, e)); continue
        h = hashlib.sha256(data).hexdigest()
        if h != f["sha256"]:
            malos.append("%s: SHA-256 distinto (%s…, esperado %s…)" % (rel, h[:12], f["sha256"][:12])); continue
        os.makedirs(os.path.dirname(out), exist_ok=True); open(out, "wb").write(data)
        print("ok  %-48s %7d bytes" % (rel, len(data)))
    ok = sum(1 for f in fuentes if not f["path"].startswith("usuario/")) - len(malos)
    print("%d fuentes verificadas en %s" % (ok, dest))
    for m in malos: print("PROBLEMA:", m)
    sys.exit(1 if malos else 0)


if __name__ == "__main__":
    main()
