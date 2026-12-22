"""Tono AMBIENTE de cada escenario (data/stages.json -> "ambient"), medido de su imagen. 2026-12-22.
Lo usa la "luz de escenario" de los luchadores (engine/pg_quality.js rimFor, Calidad gráfica Alta): solo el MATIZ del
color (el canal mayor se lleva a 1), para teñir apenas a los luchadores (10 %) y dar color a la luz que les llega de
arriba. No cambia la simulación ni el arte (las imágenes no se tocan).
Medición: la imagen (o sus capas compuestas en orden) colocada como en el motor (art.x/art.y/scale), franja donde
pelean (arena x 40-920, y 270-480), SIN las lámparas (luminancia > 200: el color de las lámparas ya está en "lights").
Escenario sin imagen: el color "back" de su tema.
Uso: python3 tools/luz_luchadores_fondos.py [--check]   (desde la raíz; Pillow). --check: solo compara, no escribe."""
import json
import sys
from PIL import Image

RUTA = "data/stages.json"
X0, X1, Y0, Y1 = 40, 920, 270, 480          # franja de la arena donde están los cuerpos (suelo y=480, alto ~180)
DOC = ("tools/luz_luchadores_fondos.py: color medio de la franja donde pelean (arena x 40-920, y 270-480) sin "
       "lámparas (luminancia > 200); sin imagen, el 'back' del tema. Solo el matiz tiñe un poco a los luchadores y "
       "colorea la luz de arriba (engine/pg_quality.js rimFor, Calidad gráfica Alta).")


def composite(art):
    """Imagen RGBA del tamaño de la capa mayor, con las capas 'back' en orden (como pg_stage.js, sin parallax)."""
    if art.get("file"):
        return Image.open(art["file"]).convert("RGBA"), art.get("x", 0), art.get("y", 0), art.get("scale", 1)
    base = None
    for L in art.get("layers", []):
        if L.get("target", "back") != "back":
            continue
        im = Image.open(L["file"]).convert("RGBA")
        if base is None:
            base = Image.new("RGBA", im.size, (0, 0, 0, 255))
        if im.size != base.size:
            im = im.resize(base.size)
        base = Image.alpha_composite(base, im)
    return base, art.get("x", 0), art.get("y", 0), art.get("scale", 1)


def ambient(stage):
    art = stage.get("art") or {}
    if not (art.get("file") or art.get("layers")):
        return "#%06x" % (stage["theme"]["back"] & 0xFFFFFF), "tema"
    im, ax, ay, s = composite(art)
    w, h = im.size
    x0 = max(0, int((X0 - ax) / s)); x1 = min(w, int((X1 - ax) / s))
    y0 = max(0, int((Y0 - ay) / s)); y1 = min(h, int((Y1 - ay) / s))
    raw = im.crop((x0, y0, x1, y1)).convert("RGB").tobytes()
    n = r = g = b = 0
    for i in range(0, len(raw), 3):
        pr, pg, pb = raw[i], raw[i + 1], raw[i + 2]
        if 0.2126 * pr + 0.7152 * pg + 0.0722 * pb > 200:
            continue
        r += pr; g += pg; b += pb; n += 1
    if not n:
        return "#%06x" % (stage["theme"]["back"] & 0xFFFFFF), "tema"
    return "#%02x%02x%02x" % (round(r / n), round(g / n), round(b / n)), "imagen"


def main():
    check = "--check" in sys.argv
    txt = open(RUTA, encoding="utf-8").read()
    d = json.loads(txt)
    if json.dumps(d, ensure_ascii=False, indent=2) + "\n" != txt:
        print("AVISO: data/stages.json no tiene el formato de json.dump(indent=2); se reescribe con ese formato")
    diff = 0
    for st in d["stages"]:
        a, src = ambient(st)
        old = st.get("ambient")
        print(f"{st['id']:22s} {a}  ({src})" + ("" if old in (None, a) else f"  antes {old}"))
        if old != a or st.get("_ambientDoc") != DOC:
            diff += 1
            st["ambient"] = a
            st["_ambientDoc"] = DOC
    if check:
        print("OK: ambient al día" if not diff else f"DIFERENCIAS: {diff}")
        sys.exit(1 if diff else 0)
    if diff:
        open(RUTA, "w", encoding="utf-8").write(json.dumps(d, ensure_ascii=False, indent=2) + "\n")
    print(f"escritos: {diff}")


if __name__ == "__main__":
    main()
