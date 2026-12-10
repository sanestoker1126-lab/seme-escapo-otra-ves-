"""Genera los íconos de la app Android a partir de icon-512.png (Sofía sobre el azul noche del juego).

- Recorta a Sofía con un relleno por inundación desde los bordes (el fondo conectado al borde se vuelve transparente;
  sus botas y su cabello oscuros, que no tocan el borde, se conservan).
- Ícono adaptable (Android 8+): capa frontal de 108 dp con toda la silueta dentro del círculo seguro de 66 dp (así
  ninguna máscara del lanzador la corta) y capa monocromática para los íconos temáticos de Android 13+.
- Íconos clásicos (Android 7): cuadrado redondeado y círculo con el mismo degradado del fondo adaptable.
Uso: python3 android/herramientas/generar_iconos.py   (desde la raíz del repositorio)
"""
import math, os, sys
from PIL import Image, ImageDraw, ImageFilter

RAIZ = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RES = os.path.join(RAIZ, 'android', 'app', 'src', 'main', 'res')
FONDO = (16, 23, 37)
CENTRO = (42, 63, 102)
DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}


def recorte():
    im = Image.open(os.path.join(RAIZ, 'icon-512.png')).convert('RGB')
    w, h = im.size
    marca = (255, 0, 255)
    tmp = im.copy()
    for xy in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2)]:
        if tmp.getpixel(xy) != marca:
            ImageDraw.floodfill(tmp, xy, marca, thresh=22)
    alfa = Image.new('L', (w, h), 255)
    px, pa = tmp.load(), alfa.load()
    for y in range(h):
        for x in range(w):
            if px[x, y] == marca:
                pa[x, y] = 0
    # Borde suave de 1 px (el antialias original se mezclaba con el azul).
    alfa = alfa.filter(ImageFilter.GaussianBlur(0.7))
    rgba = im.convert('RGBA')
    rgba.putalpha(alfa)
    caja = alfa.point(lambda v: 255 if v > 24 else 0).getbbox()
    return rgba.crop(caja)


def radio_max(fig):
    """Mayor distancia (en px de la figura) del centro de su caja a un píxel visible."""
    a = fig.getchannel('A').load()
    w, h = fig.size
    cx, cy = w / 2, h / 2
    r = 0
    for y in range(h):
        for x in range(w):
            if a[x, y] > 24:
                r = max(r, math.hypot(x + 0.5 - cx, y + 0.5 - cy))
    return r


def degradado(n):
    img = Image.new('RGB', (n, n), FONDO)
    p = img.load()
    cx, cy, rad = n * 0.5, n * 0.45, n * 0.6
    for y in range(n):
        for x in range(n):
            t = min(1.0, math.hypot(x - cx, y - cy) / rad)
            p[x, y] = tuple(round(CENTRO[i] + (FONDO[i] - CENTRO[i]) * t) for i in range(3))
    return img


def colocar(lienzo, fig, escala, centro):
    w, h = fig.size
    f = fig.resize((max(1, round(w * escala)), max(1, round(h * escala))), Image.LANCZOS)
    lienzo.alpha_composite(f, (round(centro[0] - f.size[0] / 2), round(centro[1] - f.size[1] / 2)))


def main():
    fig = recorte()
    r = radio_max(fig)
    print('figura', fig.size, 'radio máximo %.1f px' % r)
    for d, k in DENS.items():
        carpeta = os.path.join(RES, 'mipmap-' + d)
        os.makedirs(carpeta, exist_ok=True)
        # Adaptable: 108 dp; la silueta completa dentro del círculo de 66 dp (radio 33 dp).
        n = round(108 * k)
        escala = (33 * k) / r
        frente = Image.new('RGBA', (n, n), (0, 0, 0, 0))
        colocar(frente, fig, escala, (n / 2, n / 2))
        frente.save(os.path.join(carpeta, 'ic_launcher_foreground.png'), optimize=True)
        mono = Image.new('RGBA', (n, n), (255, 255, 255, 0))
        mono.putalpha(frente.getchannel('A'))
        mono.save(os.path.join(carpeta, 'ic_launcher_monochrome.png'), optimize=True)
        # Clásicos: 48 dp, figura algo mayor (sin máscara del sistema).
        m = round(48 * k)
        base = degradado(m).convert('RGBA')
        colocar(base, fig, (m * 0.42) / r, (m / 2, m / 2))
        for nombre, forma in (('ic_launcher', 'cuadro'), ('ic_launcher_round', 'circulo')):
            mascara = Image.new('L', (m * 4, m * 4), 0)
            dib = ImageDraw.Draw(mascara)
            if forma == 'cuadro':
                dib.rounded_rectangle([0, 0, m * 4 - 1, m * 4 - 1], radius=round(m * 4 * 0.2), fill=255)
            else:
                dib.ellipse([0, 0, m * 4 - 1, m * 4 - 1], fill=255)
            out = base.copy()
            out.putalpha(mascara.resize((m, m), Image.LANCZOS))
            out.save(os.path.join(carpeta, nombre + '.png'), optimize=True)
        print(d, 'adaptable', n, 'px · clásico', m, 'px')


if __name__ == '__main__':
    sys.exit(main())
