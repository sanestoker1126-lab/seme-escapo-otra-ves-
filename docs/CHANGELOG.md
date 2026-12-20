# CHANGELOG — Legend of Presos · El Escape de Puente Grande

Formato: lo más reciente arriba. Solo se anota lo comprobado con archivos o pruebas; lo no verificado lleva `TODO: VERIFICAR`.

## 2026-12-20 (3.ª entrega) · Música del usuario con bucles, voces sin silencio inicial y prueba de chispa + sonido por golpe

Pedido: «Continúa» (pendiente de audio de la guía: corregir DC/clipping/bucles, regenerar los índices y prueba de
chispa + sonido por golpe). **La simulación no cambia** (todo es presentación; huella igual con y sin audio). Nada de
esto se ha **escuchado**: los puntos de bucle se eligieron midiendo (**TODO: VERIFICAR** de oído).

**Añadido**
- Música desde archivo: `music_menu.mp3`, `music_fight.mp3`, `music_boss.mp3` (MP3 192 kbps estéreo) hechas de los
  `music_*.ogg` del usuario (`sudio.zip`; originales en `sources/audio_usuario/`). `tools/build_musica.py`
  (`npm run musica` / `musica:check`) las genera según `tools/audio/musica.json` y escribe `data/music.json`:
  - pelea: intro 0–23.71 s una vez y bucle 23.71 → 76.07 s (52.36 s = 96 tiempos a 110 BPM); jefe: intro 0–23.75 s y
    bucle 23.75 → 70.71 s. Elegidos por armonía (croma) y ritmo (ataques) contra 600 pares al azar: en los dos
    superan el percentil 99 de los pares al azar. El punto se afina ±20 ms por ataques y ±2 ms por la forma de onda del
    bajo; en la costura se copia lo que sigue al punto de regreso y se funde 120 ms (diferencia medida −31.5 dB y
    −38.9 dB).
  - menú: **sin bucle limpio** (el mejor candidato tenía la armonía pero no el ritmo, y un salto de 2–5 dB): se repite
    la canción completa (59.8 s), así que en cada vuelta se oye su final desvanecido.
  - las tres: pasa-altos 20 Hz (componente continua de hasta 0.0067 → 0.0000) y volumen a −1 dBTP (los originales
    llegaban a +1.5…+2.8 dBTP: 59 a 652 muestras por encima de 1.0 al decodificar). Se usa MP3 escrito a archivo
    (con cabecera Info/LAME) para que el largo decodificado sea exacto y los puntos de bucle caigan donde deben.
- `engine/pg_audio.js`: lee `data/music.json` y aplica `loopStart`/`loopEnd`; carga **solo** la pista que se pide y
  suelta la anterior (una pista decodificada ocupa 20-28 MiB; las tres juntas, 70-76 MiB); pedir
  la pista que ya suena o que se está cargando no la reinicia; fundido de 150 ms al cambiar; si se pide otra pista antes
  de que termine de cargar la primera, suena la última. La música ya no se precarga al arrancar. Sin archivo, el
  sintetizador de siempre. `PGAudio.getMusicStats()` para las pruebas.
- `tools/musica_test.mjs` (`npm run test:musica`, 14 comprobaciones; probada con 3 motores rotos a propósito: los
  detecta).
- `tools/chispa_sonido_test.mjs` (`npm run test:chispa`): 21 peleas IA vs IA de los 41 jugables; en cada paso con daño
  hay chispa y sonido; toda chispa tiene sonido y todo sonido de golpe tiene chispa; la chispa se puede dibujar (sprite
  de `fx_library.json` con la regla de `PGRenderer._fxAnim`, o destello de PGFx en bloqueo/choque); cada golpe hace
  sonar su muestra real en el mismo instante. Probada con 4 motores rotos a propósito (sin sonido de cabeza, bloqueo sin
  chispa, sin sprite, muestra retrasada 0.12 s): los 4 fallan.
- `tools/navegador_humo.mjs`: en Chromium real el menú suena desde su archivo; cada pista decodificada mide lo que dice
  `data/music.json` (exacto a la muestra), no satura y su costura es continua; en la pelea suena la pista de pelea con
  su bucle y el menú se suelta de la memoria.

**Cambiado**
- `README.md`, `CONTINUAR_AQUI.md`: scripts nuevos (`test:musica`, `test:chispa`, `musica`, `musica:check`); la auditoría
  revisa 167 JSON (nuevo `data/music.json`); `npm run test:todo` corre 16 suites en Node.
- `docs/LICENCIAS_AUDIO.md` y `assets/audio/LEEME.txt`: la música y sus 3 archivos de origen.

**Arreglado**
- Las 136 voces empezaban con **25 ms de silencio** de más y decodificadas medían 33–48 ms de más: `ffmpeg` escribía el MP3 a una tubería y
  así no puede poner la cabecera Info/LAME que le dice al decodificador cuánto relleno quitar (medido en Chromium: con
  cabecera el primer sonido cae en la muestra 0; sin ella, en la 1105). `tools/build_audio.py` ahora escribe a archivo.
  Ejemplo: `voces/h_grito_a/atk_1.mp3` pasa de 0.366 s (primer sonido a 35 ms) a 0.315 s (a 10 ms).

**Hallazgos medidos (no cambiados)**
- En 21 peleas IA vs IA, 1949 de los 2265 golpes que conectan (86 %) son «a la cabeza» y suenan con `head.wav`, **un solo
  archivo** (el del usuario; sin variantes): puede sonar repetitivo. `TODO: VERIFICAR` jugando.
- El impacto de súper no tiene archivo propio (`super.wav`): suena solo el sintetizador (58 impactos en esas peleas).
- La ruptura de guardia no salió en esas 21 peleas; su muestra se comprueba con el evento directo.

## 2026-12-20 (2.ª entrega) · Voces de personaje estilo KOF, anunciador y golpes con sonido real

Pedido: «añádele las voces y los sonidos de los impactos… como los de KOF / MUGEN». **No se usó audio de KOF, MUGEN
ni de ningún juego comercial** (derechos de SNK; el repositorio es público): todo es CC0 salvo 3 archivos del usuario.
Créditos, licencias y cómo regenerar: `docs/LICENCIAS_AUDIO.md`. **La simulación no cambia**: misma huella de
determinismo con y sin audio (`tools/voces_test.mjs`). Los clips se eligieron **midiendo** (duración, pico, RMS, sílabas,
espectrogramas): **nadie los ha escuchado todavía** (`TODO: VERIFICAR` de oído).

**Añadido**
- Golpes con muestra real (`assets/audio/`, WAV 16 bit mono): `light` ×5 y `heavy` ×5 (Kenney «Impact Sounds»),
  `crush` ×3 (Kenney, cristal), `head`, `block` y `down` (archivos del usuario de `sudio.zip`). El motor alterna las
  variantes y deja el sintetizador debajo al 35 % (`audio.synthUnderSample` en `data/config.json`; 0 = solo muestra).
- Anunciador (`assets/audio/anunciador/`): Round 1/2/3, Fight!, K.O., Double K.O. y Time over — «Fight Voiceover» de
  dynajinn, un paquete CC0 hecho para MUGEN. «Fight!» sustituye la campanita y «Time over» los metales del tiempo.
- Voces de personaje (`assets/audio/voces/`, 136 MP3): 8 bancos (6 de hombre, 2 de mujer) con gritos de golpe débil,
  fuerte, especial, súper, dolor, dolor fuerte y K.O. `data/voices.json` asigna banco y tono a los 43 ids del roster.
  Capa nueva `PGAudio.watch(match, defs)` en `engine/pg_audio.js`: **solo lee** el combate (no escribe nada), una voz
  por luchador, con pausas para no gritar en cada golpe (1 paso = 1/60 s): súper siempre; especial si pasaron ≥ 6 pasos
  desde su última voz; fuerte 3 de cada 4 (≥ 10 pasos); débil 1 de cada 2 (≥ 16 pasos); dolor fuerte ≥ 8 pasos; dolor
  leve 2 de cada 3 (≥ 20 pasos).
- `tools/audio/descargar_fuentes.py` (baja las 85 fuentes CC0 y verifica su SHA-256), `tools/build_audio.py` (corta,
  limpia DC y clics, normaliza; `--check`), `tools/build_audio_index.py` (`npm run audio` / `audio:check`),
  `tools/audio/fuentes.json` (88 fuentes con SHA-256, autor, página y licencia) y `tools/audio/receta.json`.
- `tools/voces_test.mjs` (`npm run test:voces`): determinismo con y sin audio, 0 escrituras al combate, voces y
  anunciador en cada ronda, K.O., Double K.O., Time over, los 43 personajes con banco válido y 0 archivos faltantes.
- `tools/navegador_humo.mjs`: en Chromium real comprueba que se decodifican golpes, anunciador y voces y que suenan en
  un combate.
- `docs/LICENCIAS_AUDIO.md`; `sources/audio_usuario/` (los 3 archivos del usuario que se usan).

**Cambiado**
- `engine/pg_audio.js`: variantes por clave (`light_2.wav`…), bus de voces, anunciador y `watch`; `engine/pg_game.js`:
  llama `PGAudio.watch` después de los eventos (en local y en el Reto Bluetooth). `assets/audio/LEEME.txt` al día.
- `README.md`: decía «155 JSON»; la auditoría revisa hoy 166.

**Arreglado**
- `gradlew` y `tools/build_android.sh` estaban en git sin permiso de ejecución (venían así en el ZIP): en un clon de
  Linux/Mac `./gradlew` daba «Permission denied». Ahora son ejecutables.

**Límites conocidos (no resueltos)**
- El paquete del anunciador no trae «Round 4», «Round 5» ni «Final round»: en la ronda extra y en las rondas 4-5 de
  Equipos solo se oye «Fight!». «Perfect» sigue sintetizado.
- Los gritos de ataque de cada banco son de una sola persona, pero en 7 de 8 bancos el dolor o el K.O. son de otra:
  puede notarse el cambio de voz. Varios personajes comparten banco con otro tono (no son voces de actor propias).
- Voz de mujer provisional para Peleadora, Marta Tere, La Sofi (el arte es una niña: no hay voz infantil CC0) y Nina
  KOF; «El Armandito» (`nadia`) con voz de hombre por el nombre. `TODO: VERIFICAR` (lista en `data/voices.json`).
- Música (menú, pelea, jefe) y los demás efectos (energía, súper, mareo, contragolpe, menús) siguen sintetizados.
- APK compilado con el audio dentro, **no instalado ni probado en un teléfono**.

## 2026-12-20 · Rama `puente-grande-leyendas-de-presos-26` (base: ZIP «el mero bueno», 19-dic-2026 21:21)

Origen: ZIP subido en 4 partes, unido y comprobado (`unzip -t`: sin errores, 613 entradas). SHA-256 del ZIP unido:
`5ca6b47a0aa6c3393dc6a6f054ddc7460c579b9cfdc58c2eb3997225f85f76cb`.
**No se tocó jugabilidad, datos de combate, nombres, historia ni arte.** Cambios:

**Arreglado**
- `app/build.gradle`: `assembleDebug` fallaba en una copia limpia (`Keystore file '…/debug.keystore' not found for
  signing config 'debugConfig'`; probado). `debug.keystore` es de cada máquina y no viene en el proyecto. Ahora, si
  falta, se firma con `android/firma-prueba.keystore` (la llave de prueba que ya usa `android/app/build.gradle`).
  `applicationId`, `versionCode` y llaves sin cambios. Evidencia: `qa/runs/2026-12-20/android_compilacion.txt`.
- `index.html` volvió a ser idéntico a `game.html` (le faltaba la limpieza de cachés del APK añadida el 2026-12-18;
  `AI_STUDIO_IMPORT.md` dice que deben ser iguales).
- `MANIFEST_SHA256.txt` regenerado: el anterior no cuadraba (14 archivos cambiados, 35 sin listar —26 sin contar la
  caché `.gradle/`—, 1 inexistente:
  `sources/entregas_2026-12-14/Ligero_parte_2.zip`). Ahora lista solo lo que existe y se comprueba con
  `npm run manifest:check` o `sha256sum -c MANIFEST_SHA256.txt`.
- `.gitignore`: fuera cachés y salidas de Gradle (`.gradle/`, `build/`), `local.properties`, `*.apk`, `*.aab` y el
  `debug.keystore` de cada máquina. Se quitó del proyecto la carpeta `.gradle/` (caché binaria de la compilación de AI
  Studio; Gradle la regenera).

**Añadido**
- `tools/navegador_humo.mjs` (`npm run test:navegador`): primera prueba en un **Chromium real** (todas las demás usan un
  DOM falso). Arranque sin errores/404, Enter hasta el menú, los 41 jugables y los 11 escenarios cargan y arrancan
  combate, un golpe real conecta, y en teléfono emulado aparecen los controles táctiles y Puño llega al controlador.
- `tools/correr_todo.mjs` (`npm run test:todo`): corre todas las suites y guarda salida + `RESUMEN.txt`.
- `tools/manifest.mjs` (`npm run manifest` / `manifest:check`).
- `package.json`: scripts para las 7 suites que existían sin script (`test:tobi`, `test:toker`, `test:rafagas`,
  `test:audio`, `test:aura`, `test:cache`, `test:vfx`).
- `CONTINUAR_AQUI.md`, `docs/PROJECT_STATUS.md`, este `docs/CHANGELOG.md`.
- `qa/runs/2026-12-20/`: salida real de las 14 suites y de la compilación Android.

## 2026-12-18 / 2026-12-19 · Trabajo en Google AI Studio (según los archivos y `qa/runs/` que trae el ZIP)
- Auditoría inicial (`docs/AUDIT_INITIAL_AI_STUDIO.md`, `qa/runs/2026-12-18/fase0_fase1_resultados.txt`).
- Ritmo `tempo` + `comboRamp` para Tobi y Toker (`tobi.char.json`, `diego_cancha.char.json`): neutral de menos a
  más y aceleración desde el 4.º golpe conectado. Marcado `TODO: VERIFICAR jugando en Android`.
- Ráfagas multigolpe en especiales/súper/oculto, audio dinámico por golpe, aura MAX ceñida al cuerpo y burlas de
  activación (`data/activation_taunts.json`), partículas de impacto por estilo, limpieza de caché del WebView/APK.
- Compilación Android desde la raíz (`settings.gradle`, `build.gradle`, `app/build.gradle`, wrapper Gradle 9.3.1).
- Pruebas nuevas: `tobi_combo_test`, `toker_combo_test`, `special_flurry_test`, `sequence_audio_test`,
  `max_aura_taunts_test`, `cache_uncaught_test`, `impact_vfx_test`.
- Quedó **sin aprobar ni aplicar** un plan para el ritmo de La Tapia (`.aistudio/artifacts/brain/…/implementation_plan.md`).

## 2026-12-13 y anteriores
Ver `CAMBIOS_2026-12-13.md` y `README.md` (Edición Consolidada sobre `sanestoker1126-lab/King`).
