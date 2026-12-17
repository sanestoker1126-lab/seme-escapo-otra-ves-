#!/usr/bin/env python3
"""Construye el APK de ¡Se me fue el camión! (ver android/LEEME_ANDROID.txt).

Pasos: 1) revisa la lista de exclusiones contra el código; 2) copia el juego a app/src/main/assets/www; 3) comprueba
que toda ruta fija «assets/…» del código exista en lo copiado; 4) Gradle: pruebas (JVM + Robolectric) y APK firmado;
5) verifica el APK (firma, manifiesto, sin permiso de internet, contenido idéntico a lo copiado, multimedia sin
comprimir); 6) lo deja en android/dist/ con su SHA-256.

Firma: variables CAMION_KEYSTORE, CAMION_KEYSTORE_PASS, CAMION_KEY_ALIAS (camion) y CAMION_KEY_PASS, o el archivo
android/keystore.properties (storeFile=…, storePassword=…, keyAlias=…, keyPassword=…). Ninguno va al repositorio.
Uso: python3 android/construir_apk.py [--solo-preparar] [--sin-pruebas]
"""
import hashlib, os, re, shutil, subprocess, sys, zipfile

ANDROID = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(ANDROID)
WWW = os.path.join(ANDROID, 'app', 'src', 'main', 'assets', 'www')
ARCHIVOS_RAIZ = ['Se_Me_Fue_El_Camion.html', 'index.html', 'puente_grande_sobrevive.html', 'zona_cero.html', 'manifest.webmanifest',
                 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png']
CARPETAS = ['css', 'js', 'assets']
TEXTO_DATOS = ('.js', '.json', '.csv', '.svg', '.css', '.html')
SIN_COMPRIMIR = ('.png', '.webp', '.jpg', '.jpeg', '.mp3', '.ogg')
BASURA = ('.DS_Store', 'Thumbs.db', 'desktop.ini')


def fallar(msg):
    print('\n✗ ' + msg)
    sys.exit(1)


def leer_exclusiones():
    out = []
    for n, linea in enumerate(open(os.path.join(ANDROID, 'excluir_del_apk.txt'), encoding='utf-8'), 1):
        ruta, _, nota = linea.partition('#')
        ruta = ruta.strip()
        if ruta:
            out.append((ruta, nota.strip(), n))
    return out


def corpus_del_juego():
    """Todo lo que el juego lee como texto: sus páginas, su código y los datos dentro de assets/."""
    partes = []
    for f in ARCHIVOS_RAIZ:
        if not f.endswith(('.html', '.webmanifest')):
            continue
        partes.append(open(os.path.join(RAIZ, f), encoding='utf-8', errors='replace').read())
    for d in CARPETAS:
        for dp, _, fs in os.walk(os.path.join(RAIZ, d)):
            for f in fs:
                if (d != 'assets' and f.endswith(('.js', '.css', '.html'))) or (d == 'assets' and f.endswith(TEXTO_DATOS)):
                    partes.append(open(os.path.join(dp, f), encoding='utf-8', errors='replace').read())
    return '\n'.join(partes)


def revisar_exclusiones(excl, corpus):
    errores, avisos = [], []
    for ruta, nota, n in excl:
        if not os.path.isfile(os.path.join(RAIZ, ruta)):
            avisos.append('línea %d: %s ya no existe (se puede quitar de la lista)' % (n, ruta))
            continue
        base = os.path.basename(ruta)
        if ruta in corpus or re.search(r'(?<![\w-])' + re.escape(base) + r'(?![\w-])', corpus):
            errores.append('%s está excluido pero el código lo nombra: quítalo de excluir_del_apk.txt' % ruta)
            continue
        raiz_nombre, ext = os.path.splitext(base)
        for m in re.finditer(r'(?<![\w-])' + re.escape(raiz_nombre) + r'(?![\w-])', corpus):
            sigue = re.match(r'\.([A-Za-z0-9]+)', corpus[m.end():m.end() + 8])
            if sigue and '.' + sigue.group(1).lower() != ext.lower():
                continue                                   # p. ej. «portal_reveal.webp»: otra extensión explícita
            if 'revisado' not in nota:
                ctx = corpus[max(0, m.start() - 60):m.end() + 30].replace('\n', ' ')
                avisos.append('%s: «%s» aparece sin extensión fija (¿ruta armada?): …%s…' % (ruta, raiz_nombre, ctx))
            break
    return errores, avisos


def preparar(excl):
    excluidos = {r for r, _, _ in excl}
    if os.path.isdir(WWW):
        shutil.rmtree(WWW)
    copiados, peso = [], 0
    for f in ARCHIVOS_RAIZ:
        destino = os.path.join(WWW, f)
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        shutil.copy2(os.path.join(RAIZ, f), destino)
        copiados.append(f)
    for d in CARPETAS:
        for dp, dns, fs in os.walk(os.path.join(RAIZ, d)):
            dns[:] = sorted(x for x in dns if not x.startswith('.'))
            for f in sorted(fs):
                if f.startswith('.') or f in BASURA:
                    continue
                rel = os.path.relpath(os.path.join(dp, f), RAIZ).replace(os.sep, '/')
                if rel in excluidos:
                    continue
                destino = os.path.join(WWW, rel)
                os.makedirs(os.path.dirname(destino), exist_ok=True)
                shutil.copy2(os.path.join(RAIZ, rel), destino)
                copiados.append(rel)
    for rel in copiados:
        peso += os.path.getsize(os.path.join(WWW, rel))
    return copiados, peso


def revisar_rutas_fijas(corpus):
    """Cada «assets/….ext» escrito completo en el código debe estar en lo copiado."""
    errores, avisos = [], []
    vistos = set()
    for m in re.finditer(r"""(?<![\w/.$])(?:\.\./)?(assets/[A-Za-z0-9_./-]+\.(?:png|webp|jpe?g|svg|mp3|ogg|json|csv))(?![\w/])""", corpus):
        rel = m.group(1)
        if corpus[m.end():m.end() + 1] == ':' or re.search(r'"source"\s*:\s*"$', corpus[max(0, m.start() - 16):m.start()]):
            continue                    # procedencia de un cuadro («atlas.png:idle_000» en atlas.json y frames.csv), no una carga
        if rel in vistos:
            continue
        vistos.add(rel)
        if os.path.isfile(os.path.join(WWW, rel)):
            continue
        if os.path.isfile(os.path.join(RAIZ, rel)):
            errores.append('el código usa %s y quedó fuera del APK' % rel)
        else:
            avisos.append('el código menciona %s, que no existe en el repositorio' % rel)
    return errores, avisos, len(vistos)


def version():
    m = re.search(r"version:\s*'(\d+\.\d+\.\d+)'", open(os.path.join(RAIZ, 'js', 'core', 'config.js'), encoding='utf-8').read())
    if not m:
        fallar('no se encontró la versión en js/core/config.js')
    return m.group(1)


def entorno_gradle():
    env = dict(os.environ)
    props = os.path.join(ANDROID, 'keystore.properties')
    if os.path.isfile(props) and not env.get('CAMION_KEYSTORE'):
        p = dict(l.strip().split('=', 1) for l in open(props, encoding='utf-8') if '=' in l and not l.startswith('#'))
        archivo = p.get('storeFile', '')
        env['CAMION_KEYSTORE'] = archivo if os.path.isabs(archivo) else os.path.join(ANDROID, archivo)
        env['CAMION_KEYSTORE_PASS'] = p.get('storePassword', '')
        env['CAMION_KEY_ALIAS'] = p.get('keyAlias', 'camion')
        env['CAMION_KEY_PASS'] = p.get('keyPassword', p.get('storePassword', ''))
    sdk = env.get('ANDROID_HOME') or env.get('ANDROID_SDK_ROOT')
    local = os.path.join(ANDROID, 'local.properties')
    if sdk and not os.path.isfile(local):
        open(local, 'w', encoding='utf-8').write('sdk.dir=' + sdk + '\n')
    return env, sdk


def herramienta(sdk, nombre):
    bt = os.path.join(sdk, 'build-tools')
    for v in sorted(os.listdir(bt), reverse=True):
        p = os.path.join(bt, v, nombre)
        if os.path.exists(p):
            return p
    fallar('no encontré %s en %s' % (nombre, bt))


def verificar_apk(apk, sdk, copiados, ver):
    print('\n· Verificando el APK')
    firma = subprocess.run([herramienta(sdk, 'apksigner'), 'verify', '--verbose', '--print-certs', apk],
                           capture_output=True, text=True)
    if firma.returncode != 0 or 'Verifies' not in firma.stdout:
        fallar('la firma no verifica:\n' + firma.stdout + firma.stderr)
    esquemas = re.findall(r'Verified using (v[\d.]+) scheme[^:]*:\s*true', firma.stdout)
    if not esquemas:
        fallar('la firma no usa ningún esquema verificado:\n' + firma.stdout)
    print('  firma OK · esquemas ' + ', '.join(esquemas))
    huella = [l for l in firma.stdout.splitlines() if 'SHA-256 digest' in l]
    if huella:
        print('  certificado ' + huella[0].split(':', 1)[1].strip())
    badging = subprocess.run([herramienta(sdk, 'aapt2'), 'dump', 'badging', apk], capture_output=True, text=True).stdout
    paquete = re.search(r"package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'", badging)
    if not paquete or paquete.group(3) != ver:
        fallar('versión inesperada en el manifiesto: ' + (paquete.group(0) if paquete else '¿?'))
    permisos = re.findall(r"uses-permission: name='([^']+)'", badging)
    if 'android.permission.INTERNET' in permisos:
        fallar('el APK pide internet y no debería')
    print('  %s · versión %s (%s) · min %s · objetivo %s · permisos: %s' % (
        paquete.group(1), paquete.group(3), paquete.group(2), re.search(r"(?:minSdkVersion|sdkVersion):'(\d+)'", badging).group(1),
        re.search(r"targetSdkVersion:'(\d+)'", badging).group(1), ', '.join(permisos) or 'ninguno'))
    with zipfile.ZipFile(apk) as z:
        dentro = {i.filename[len('assets/www/'):]: i for i in z.infolist() if i.filename.startswith('assets/www/')}
        faltan = sorted(set(copiados) - set(dentro))
        sobran = sorted(set(dentro) - set(copiados))
        if faltan or sobran:
            fallar('el contenido del APK no coincide con lo copiado. Faltan: %s · Sobran: %s' % (faltan[:5], sobran[:5]))
        distintos = [r for r in copiados if dentro[r].file_size != os.path.getsize(os.path.join(WWW, r))]
        if distintos:
            fallar('archivos con otro tamaño dentro del APK: %s' % distintos[:5])
        comprimidos = [r for r in copiados if r.lower().endswith(SIN_COMPRIMIR) and dentro[r].compress_type != zipfile.ZIP_STORED]
        if comprimidos:
            fallar('multimedia comprimida otra vez dentro del APK: %s' % comprimidos[:5])
        mal = z.testzip()
        if mal:
            fallar('entrada dañada en el APK: ' + mal)
    print('  %d archivos del juego dentro, idénticos en tamaño; imágenes y audio sin recomprimir; ZIP íntegro' % len(copiados))
    alineado = subprocess.run([herramienta(sdk, 'zipalign'), '-c', '4', apk], capture_output=True, text=True)
    if alineado.returncode != 0:
        fallar('zipalign: el APK no está alineado\n' + alineado.stdout[-2000:])
    print('  alineación de 4 bytes OK')


def main():
    solo_preparar = '--solo-preparar' in sys.argv
    sin_pruebas = '--sin-pruebas' in sys.argv
    ver = version()
    print('¡Se me fue el camión! · APK %s' % ver)
    excl = leer_exclusiones()
    corpus = corpus_del_juego()
    errores, avisos = revisar_exclusiones(excl, corpus)
    for a in avisos:
        print('  ! ' + a)
    if errores:
        fallar('\n'.join(errores))
    copiados, peso = preparar(excl)
    peso_fuera = sum(os.path.getsize(os.path.join(RAIZ, r)) for r, _, _ in excl if os.path.isfile(os.path.join(RAIZ, r)))
    print('· Juego copiado: %d archivos, %.1f MB (fuera: %d archivos sin uso, %.1f MB)' % (
        len(copiados), peso / 1048576, len(excl), peso_fuera / 1048576))
    errores, avisos, n = revisar_rutas_fijas(corpus)
    for a in avisos:
        print('  ! ' + a)
    if errores:
        fallar('\n'.join(errores))
    print('· %d rutas fijas «assets/…» del código: todas dentro del APK' % n)
    if solo_preparar:
        return
    env, sdk = entorno_gradle()
    if not sdk:
        fallar('falta ANDROID_HOME (la carpeta del SDK de Android)')
    if not env.get('CAMION_KEYSTORE'):
        fallar('falta la llave de firma (CAMION_KEYSTORE… o android/keystore.properties): ver LEEME_ANDROID.txt')
    tareas = ([] if sin_pruebas else [':app:testReleaseUnitTest']) + [':app:assembleRelease']
    print('· Gradle: ' + ' '.join(tareas))
    r = subprocess.run([os.path.join(ANDROID, 'gradlew'), '--no-daemon', '--console=plain'] + tareas, cwd=ANDROID, env=env)
    if r.returncode != 0:
        fallar('Gradle terminó con error')
    apk = os.path.join(ANDROID, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk')
    if not os.path.isfile(apk):
        fallar('no se generó ' + apk)
    verificar_apk(apk, sdk, copiados, ver)
    os.makedirs(os.path.join(ANDROID, 'dist'), exist_ok=True)
    final = os.path.join(ANDROID, 'dist', 'SeMeFueElCamion-v%s.apk' % ver)
    shutil.copy2(apk, final)
    sha = hashlib.sha256(open(final, 'rb').read()).hexdigest()
    print('\n✓ %s · %.1f MB · SHA-256 %s' % (os.path.relpath(final, RAIZ), os.path.getsize(final) / 1048576, sha))


if __name__ == '__main__':
    main()
