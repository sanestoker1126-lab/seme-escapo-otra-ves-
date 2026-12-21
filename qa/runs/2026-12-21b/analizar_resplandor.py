# Métricas de resplandor sobre las capturas de medir_resplandor.mjs (zona de pelea: sin el HUD de arriba ni de abajo).
# Uso: python3 -I analizar_resplandor.py <carpeta antes> <carpeta después>
#  brillo  = luminancia media (0-100) de la zona de pelea
#  quemado = % de píxeles casi blancos (luminancia > 0.85) MENOS los de la captura de referencia (Tobi trae camisa blanca)
#  pico    = % de píxeles que se aclaran más de 0.25 respecto a la referencia (lo que "tapa" el efecto; incluye el movimiento)
import sys, os, json
import numpy as np
from PIL import Image
def lum(p):
    a = np.asarray(Image.open(p).convert('RGB'), dtype=np.float32) / 255.0
    a = a[70:490, :, :]
    return 0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]
def met(d, name, ref):
    L = lum(os.path.join(d, name + '.png')); R = lum(os.path.join(d, ref + '.png'))
    return 100 * L.mean(), 100 * ((L > 0.85).mean() - (R > 0.85).mean()), 100 * ((L - R) > 0.25).mean()
A, B = sys.argv[1], sys.argv[2]
names = sorted(n[:-4] for n in os.listdir(A) if n.endswith('.png') and '_ref' not in n)
rows = []; tot = {'A': np.zeros(3), 'B': np.zeros(3)}
print('%-14s %26s   %26s' % ('captura', 'ANTES brillo/quemado/pico', 'DESPUÉS brillo/quemado/pico'))
for n in names:
    ref = n.split('_')[0] + '_ref'
    if not os.path.exists(os.path.join(B, n + '.png')): continue
    a = met(A, n, ref); b = met(B, n, ref)
    tot['A'] += a; tot['B'] += b
    print('%-14s %8.1f %8.2f %8.2f   %8.1f %8.2f %8.2f' % (n, *a, *b))
k = len(names)
print('%-14s %8.1f %8.2f %8.2f   %8.1f %8.2f %8.2f' % ('MEDIA', *(tot['A'] / k), *(tot['B'] / k)))
ra = tot['A'] / k; rb = tot['B'] / k
print('cambio: quemado %+.0f %% · pico %+.0f %%' % (100 * (rb[1] - ra[1]) / max(1e-9, ra[1]), 100 * (rb[2] - ra[2]) / max(1e-9, ra[2])))
