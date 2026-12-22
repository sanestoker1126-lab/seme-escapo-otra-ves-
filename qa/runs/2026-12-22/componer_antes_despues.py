# Evidencia de la 9.ª entrega: arma las comparaciones antes/después a partir de dos capturas de antes_despues.mjs.
# Uso: python3 -I componer_antes_despues.py antes.png ahora.png DIR_SALIDA
import sys, os
from PIL import Image, ImageDraw, ImageFont
A, B, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
def font(n):
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',):
        if os.path.exists(p): return ImageFont.truetype(p, n)
    return ImageFont.load_default()
F = font(26)
a = Image.open(A).convert('RGB'); b = Image.open(B).convert('RGB')
assert a.size == b.size == (2401, 1081), (a.size, b.size)   # 873×393 a densidad 2.75
def label(im, text):
    W, H = im.size; o = Image.new('RGB', (W, H + 44), (12, 10, 18)); o.paste(im, (0, 44))
    ImageDraw.Draw(o).text((12, 8), text, font=F, fill=(255, 255, 255)); return o
def stack(ims, gap=12):
    W = max(i.size[0] for i in ims); o = Image.new('RGB', (W, sum(i.size[1] for i in ims) + gap * (len(ims) - 1)), (255, 255, 255)); y = 0
    for i in ims: o.paste(i, (0, y)); y += i.size[1] + gap
    return o
fa = label(a.resize((1200, 540), Image.LANCZOS), 'ANTES (8.ª entrega): se dibujaba a ×1 y el teléfono lo estiraba ×2.75')
fb = label(b.resize((1200, 540), Image.LANCZOS), 'AHORA (Calidad gráfica Alta): ×2, luz del escenario y sombras')
stack([fa, fb]).save(os.path.join(OUT, 'antes_despues_escena.jpg'), quality=90)
rows = []
for name, bx in {'Tobi': (700, 590, 1010, 1060), 'La Tapia': (1400, 600, 1700, 1060)}.items():
    w, h = bx[2] - bx[0], bx[3] - bx[1]; sz = (int(w * 1.5), int(h * 1.5))
    ca = label(a.crop(bx).resize(sz, Image.LANCZOS), name + ' · antes'); cb = label(b.crop(bx).resize(sz, Image.LANCZOS), name + ' · ahora')
    r = Image.new('RGB', (ca.size[0] * 2 + 12, ca.size[1]), (255, 255, 255)); r.paste(ca, (0, 0)); r.paste(cb, (ca.size[0] + 12, 0)); rows.append(r)
stack(rows).save(os.path.join(OUT, 'antes_despues_luchadores.jpg'), quality=92)
ha = label(a.crop((250, 0, 2150, 125)), 'marcador · antes'); hb = label(b.crop((250, 0, 2150, 125)), 'marcador · ahora (vida y poder con relieve)')
m = stack([ha, hb]); m.resize((m.size[0] * 2 // 3, m.size[1] * 2 // 3), Image.LANCZOS).save(os.path.join(OUT, 'antes_despues_marcador.jpg'), quality=92)
print('ok', OUT)
