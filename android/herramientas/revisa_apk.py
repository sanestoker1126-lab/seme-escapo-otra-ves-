"""Un APK ya construido, por fuera y por dentro:  python3 -I android/herramientas/revisa_apk.py <apk> <carpeta del commit> <carpeta nueva>
Revisa la firma, la versión, los permisos y la alineación, y que cada archivo del juego dentro del APK sea idéntico al del commit y no falte ninguno.
Deja en <carpeta nueva> el juego tal como va dentro, para probarlo con atras.cjs y encima.cjs."""
import hashlib, os, re, subprocess, sys, zipfile
apk, arbol, salida = sys.argv[1:4]
B = os.path.join(os.environ.get('ANDROID_HOME', '/root/android-sdk'), 'build-tools', '35.0.0')
LLAVES = {'dedcf0c593d85a3af46bd1cd58730105df26b40a611f3fbb456f62921e7be2b3': 'la de los 116.x', '782bb18d': 'la de los 64.x'}
ver = re.search(r"version:\s*'(\d+)\.(\d+)\.(\d+)'", open(os.path.join(arbol, 'js/core/config.js'), encoding='utf-8').read()); n = [int(x) for x in ver.groups()]
version, codigo = '.'.join(map(str, n)), str(n[0] * 10000 + n[1] * 100 + n[2])
corre = lambda p, *a: subprocess.run([os.path.join(B, p), *a], capture_output=True, text=True)
mal = 0
def ch(c, m):
    global mal
    mal += not c; print(('✓ ' if c else '✗ ') + m)
f = corre('apksigner', 'verify', '--verbose', '--print-certs', apk); t = f.stdout + f.stderr
cert = (re.search(r'certificate SHA-256 digest: ([0-9a-f]{64})', t) or [None, ''])[1]
de = next((v for k, v in LLAVES.items() if cert.startswith(k)), None)
ch(f.returncode == 0 and de == 'la de los 116.x', f'firmado con {de or "una llave DESCONOCIDA: no se instala encima de nada"} ({cert[:8]})')
ch('(APK Signature Scheme v2): true' in t, 'firma v2')
b = corre('aapt2', 'dump', 'badging', apk).stdout
ch("name='com.semefueelcamion.juego'" in b and f"versionCode='{codigo}'" in b and f"versionName='{version}'" in b, f'paquete, versión {version} y código {codigo}')
permisos = [l.split("'")[1] for l in b.split('\n') if l.startswith('uses-permission')]
ch(not any('INTERNET' in p for p in permisos), 'no pide internet; permisos: ' + (', '.join(permisos) or 'ninguno'))
ch(corre('zipalign', '-c', '-P', '16', '4', apk).returncode == 0, 'alineado')
z = zipfile.ZipFile(apk); ch(z.testzip() is None, 'el zip está sano')
P = 'assets/www/'; dentro = [x for x in z.namelist() if x.startswith(P) and not x.endswith('/')]; distintos = []
os.makedirs(salida, exist_ok=False); raiz = os.path.realpath(salida) + os.sep
for x in dentro:
    d, rel = z.read(x), x[len(P):]; o, q = os.path.join(arbol, rel), os.path.join(salida, rel)
    if not os.path.realpath(q).startswith(raiz): sys.exit('ruta rara dentro del APK: ' + x)
    os.makedirs(os.path.dirname(q), exist_ok=True); open(q, 'wb').write(d)
    if not os.path.exists(o) or open(o, 'rb').read() != d: distintos.append(rel)
ch(dentro and not distintos, f'{len(dentro)} archivos del juego idénticos a los del commit' + (' → ' + ', '.join(distintos[:6]) if distintos else ''))
fuera = {l.split('#')[0].split()[0] for l in open(os.path.join(arbol, 'android/excluir_del_apk.txt'), encoding='utf-8') if l.split('#')[0].strip()}
faltan = [os.path.relpath(os.path.join(dp, x), arbol) for c in ('assets', 'css', 'js') for dp, _, fs in os.walk(os.path.join(arbol, c)) for x in fs if not x.startswith('.')]
faltan = [r for r in faltan if r not in fuera and P + r not in z.NameToInfo]
ch(not faltan, 'no falta nada de assets, css ni js' + (f' → {len(faltan)}: ' + ', '.join(faltan[:8]) if faltan else ''))
print(os.path.getsize(apk), 'bytes'); print('SHA-256', hashlib.sha256(open(apk, 'rb').read()).hexdigest()); sys.exit(1 if mal else 0)
