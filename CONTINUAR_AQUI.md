# CONTINUAR AQUÍ · Legend of Presos — El Escape de Puente Grande

Estado al 2026-12-24 (13.ª entrega). Rama de GitHub: `puente-grande-leyendas-de-presos-26` (solo este juego; no comparte historia con
las otras ramas del repositorio, que son otro juego).

## Lee primero (en este orden, y no más)
1. `docs/PROJECT_STATUS.md` — qué hay, qué se probó, riesgos y lo que espera decisión del usuario.
2. `docs/CHANGELOG.md` — qué cambió en cada entrega.
3. Solo si hace falta: `README.md`, `CAMBIOS_2026-12-13.md`, `docs/AUDIT_INITIAL_AI_STUDIO.md` (tiene 2 datos
   corregidos en PROJECT_STATUS).

## Jugar
```bash
npm start                      # http://localhost:3000/game.html   (game.html?diag=1 = panel de diagnóstico)
```
No abras los HTML con `file://`.

## Probar
```bash
npm run test:todo              # las 27 suites en Node, hasta 4 a la vez (≈40 s); con --navegador, + 7 en Chromium de una en una (≈8 min)
node tools/correr_todo.mjs --navegador --guardar qa/runs/AAAA-MM-DD   # + Chromium real, guarda la evidencia
npm run test:navegador         # solo la de Chromium (necesita Playwright; PG_CHROMIUM=/ruta si hace falta)
npm run manifest:check         # integridad contra MANIFEST_SHA256.txt
```
Esperado: todo `OK`; `audit` con 0 problemas y 3 avisos `[REF]` heredados.

## Golpes y estados (todo sale de estas herramientas; no edites a mano los `char.json`)
```bash
python3 -I tools/cuadros_estado.py [--check] [--solo id,id]    # guardia, rodar, recibir, caer… y hojas <id>_cuadros.png / <id>_hallados.png
python3 -I tools/golpes_propios.py [--check]                   # golpes, cadenas y especiales con cuadros propios (después de la anterior)
python3 -I tools/agarres.py [--check] [--solo id,id]           # agarres con guion, remate y papeles ll_* (después de la anterior)
python3 -I tools/golpes_ralf.py [--check]                      # ráfaga, puño bomba, embestida y puñetazo cargado (la última)
node tools/variedad.mjs [--raiz OTRA_VERSION]                  # cuántos golpes distintos se ven por ronda
node tools/equilibrio.mjs --desde 60 --semillas 2              # victorias CPU contra CPU (≈30 s)
```
Un agarre es un **guion** (`tools/agarres_guiones.py` → `data/config.json` `grab.guiones`): pistas de posición y giro de los dos, golpes
y cómo termina; el luchador solo aporta sus dibujos (`ll_toma`, `ll_alza`, `ll_azota`, `ll_presa`…). Prueba: `npm run test:agarres`.
Los originales que tocan quedan en `_antesCuadros` y `_antesPropios` dentro de cada `char.json`. Piden Python con Pillow y NumPy.

## Audio (voces, anunciador, golpes, música)
```bash
python3 tools/audio/descargar_fuentes.py ../fuentes_audio      # baja las fuentes CC0 (no viven en el repo) y verifica SHA-256
python3 tools/build_audio.py --fuentes ../fuentes_audio [--check]
npm run musica:check                                           # música: sources/audio_usuario/music_*.ogg -> assets/audio/music_*.mp3 + data/music.json
npm run audio:check                                            # audio-index.json y offline_assets.json al día
```
Los puntos de bucle de la música se cambian en `tools/audio/musica.json` (`bucle: [inicio, fin]` o `null`) y luego
`npm run musica`; `data/music.json` es generado.
Qué voz usa cada personaje: `data/voices.json` → `characters` (se edita a mano; lo demás lo genera `build_audio.py`).
Paquete Audio v2 del usuario (voces TTS de 8 personajes y sus 27 efectos): originales en `sources/audio_usuario/v2/`; bancos
y recortes en `tools/audio/receta.json` (se edita a mano: `banks.v2_*`, `sfx_v2` y `efectos_v2`); qué efecto suena en
cada golpe de esos 8: `data/sonidos_ataque.json` (a mano). Los 10 efectos generales (menús, selección, campanas, counter,
salto/aterrizaje/levantarse y ambiente) valen para todos: sus interruptores, el volumen del ambiente y qué escenario lo
lleva, en `data/sonidos_extra.json` (a mano); el volumen de los demás, `db` en `efectos_v2` + `build_audio.py`.
Pruebas propias: `npm run test:voces2` y `npm run test:efectos2`.
Créditos y licencias: `docs/LICENCIAS_AUDIO.md`. Nunca metas audio de KOF/MUGEN u otro juego comercial: el repo es público.

## Barra de poder y resplandores (6.ª entrega)
Costos, ganancia y reglas de la barra: `data/config.json` → `meter` (su `_doc` explica cada clave). El costo sale de la
lista de `inputs` del personaje donde está el golpe (`specials` / `supers` / `hidden`), no de `meterCost`. Cambiar
`gainHitMul` cambia el combate: vuelve a medir con `node qa/runs/2026-12-21b/medir_barra.mjs . 176` y corre
`npm run test:barra`. Los niveles de «Resplandores» están en `data/config.json` → `render.glow` (solo dibujo);
prueba: `npm run test:resplandor`; capturas antes/después: `qa/runs/2026-12-21b/medir_resplandor.mjs`.
Velocidad del combate (7.ª entrega): `data/config.json` → `gameSpeed` (niveles y el de fábrica) y `G.stepMs` en
`engine/pg_game.js`; la simulación no la lee. Medición real en Chromium: `qa/runs/2026-12-21c/velocidad_navegador.mjs`.
El número de golpes sobre el rival se apaga/enciende en `render.hitCount.enabled`.
Suavizado y reloj del dibujo (8.ª entrega): con velocidad < 100 % `engine/pg_game.js` dibuja entre el paso anterior y el
actual (`lerpBegin/lerpCommit/lerpApply/lerpRestore`; solo posiciones de luchadores, proyectiles y cámara; se restauran
exactas antes de seguir) y `engine/pg_render.js` multiplica su `dt` por `timeK` (= velocidad). Se apaga con
`gameSpeed.smooth: false`. Pruebas: `npm run test:suavizado`; tirón medido en Chromium:
`qa/runs/2026-12-21d/suavizado_navegador.mjs`. Reto Bluetooth: protocolo `VERSION = 6` en `engine/pg_net.js` (desde la 13.ª entrega: con otra versión la sala no arranca); la sala
anuncia `sp: 1` (aplica la velocidad del anfitrión) y avisa de versiones distintas; prueba con dos pestañas:
`npm run test:retobt`. Si vuelves a cambiar la simulación, sube `VERSION`.

## Respuesta de los golpes (10.ª entrega)
- Quien juega no arrastra la preparación alargada de `tempo`: `data/config.json` → `tempo.human` (0 = sin cuadros extra, 1 = todos) por
  fuerza del golpe; `engine/pg_sim.js` `quickAdd`. Quién es persona lo decide `humans()` en `engine/pg_game.js`. Sin `match.human` la
  partida es bit a bit la de antes.
- La CPU se compensa en `ai.vsHuman` (react = cubrirse, aggro = atacar). Si cambias `tempo.human`, vuelve a medir con
  `qa/runs/2026-12-22b/equilibrio.mjs`.
- Orden de un cuadro (`startLoop`): calidad → pasos → escena → dibujo. No vuelvas a encender el reloj de Pixi (`app.ticker`): dibujaba un
  cuadro tarde. Cambiar la resolución vacía el lienzo; por eso va antes de dibujar (`gfxFeed`).
- Precarga de imágenes: `PGLoader.matchSources/warm/cool`, tope `render.warmMpx` (millones de píxeles; 0 la apaga).
- Pruebas: `npm run test:respuesta` y `npm run test:respuesta-navegador`. Mediciones: `qa/runs/2026-12-22b/latencia.mjs`, `orden.mjs`,
  `subidas.mjs`, `toque_a_golpe.mjs`. En un teléfono: Opciones › Pantalla › Medidor de respuesta.

## Ataques a distancia, botón Especial y CPU (11.ª entrega)
Todo lo nuevo se genera con herramientas repetibles (`--check` comprueba sin escribir); no edites esos `char.json` a mano:
- `tools/soltar_proyectiles.py`: quién lanza, desde qué cuadro y con qué dibujo (`data/fx_library.json`). 11 luchadores no tienen arte
  de proyectil: no inventes uno, pídeselo al usuario.
- `tools/sofi_ataques.py`: estrella de Sofi y los ataques del Modo Vestía (`inputs.vestia` = sus listas cuando está transformada).
- `tools/alcance_especiales.py`: paso adelante (`advance`) de los 21 golpes que se quedaban cortos.
- `tools/golpes_salto.py`: golpes de salto que se sostienen.
Reglas del motor (`engine/pg_sim.js`, claves en `data/config.json` → `timing` y `hit`, cada una explicada en su `_doc`): Especial y Súper se
guardan 40 cuadros; atacar suelta la guardia; `specialByButton` elige un especial que llegue; el oculto sale por comando o botón con la
barra llena; `nearX` y `airFloor` ajustan las cajas. La CPU (`engine/pg_ai.js`) mueve los pies en pasos sostenidos, corre a propósito y
guarda cargas para lanzar (`ai.levels.*.far/know/run/hop/leap`, `ai.range`).
- Equilibrio: `node tools/equilibrio.mjs` (torneo) y `--calibrar todos --semillas 3 --limite 1.25` (con 1 semilla el ajuste persigue el
  azar: 80 peleas por luchador se mueven ±11 puntos). Dificultad: `qa/runs/2026-12-22b/equilibrio.mjs`.
- Pruebas: `npm run test:distancia`, `test:distancia-navegador`, `test:pantallas`. Mutantes: `qa/runs/2026-12-22c/mutar_distancia.py`.
- Al cambiar la simulación: sube `VERSION` en `engine/pg_net.js` y vuelve a sacar la huella (`node tools/acabado_test.mjs --huella`).

## Sofi, Modo Vestía (10.ª entrega)
`assets/combat/sofi/sofi.char.json` → `autoTransform` (movimiento y a qué vida), `modo_vestia.transformFrame`, `inputs.airVestia`. Los 8
cuadros nuevos los pone `python3 -I tools/sofi_vestia_extra.py` (`--check` para comprobar) desde `sources/sofi_vestia_2026-11-08/`; no
regeneres la hoja completa. Prueba: `npm run test:vestia`. En el Reto Bluetooth estas reglas solo se usan si los dos teléfonos anuncian
`qk: 1`; si cambias otra vez la simulación, añade otra señal o sube `VERSION`, y prueba contra la versión anterior con
`qa/runs/2026-12-22b/reto_versiones.mjs`.

## Calidad gráfica (9.ª entrega; Automática desde la 10.ª)
Opciones › Pantalla › Calidad gráfica (Automática de fábrica / Alta / Media / Ahorro). Todo es solo dibujo; los números están en
`data/config.json` → `render.quality` y son los mismos que los de fábrica de `engine/pg_quality.js`. La prueba exige que
coincidan: si cambias uno, cambia los dos.
- `steps`: escalones de la red de seguridad (resolución máxima del lienzo y si va la luz de escenario).
- `levels`: en qué escalón arranca cada nivel y si lleva silueta.
- `auto`: cuándo sube y baja Automática (`engine/pg_quality.js`, clase `Auto`).
- `governor`: cuándo baja la red de Alta y Media; `rim`: fuerza, ancho y caída de la luz; `sil`: la silueta.
La luz usa las lámparas de `data/stages.json` → `lights` y el tono `ambient`, que es medido: si cambias el arte de un
escenario, corre `python3 tools/luz_luchadores_fondos.py` y luego `--check`. La red guarda lo aprendido en
`localStorage` (`pg_gfx_red_v1`); para que vuelva a probar, toca un nivel en Opciones. `game.html?diag=1` dice en qué
escalón quedó.
Pruebas: `npm run test:acabado` (incluye la huella de la simulación: si cambias la simulación A PROPÓSITO, actualiza
`HUELLA` con `node tools/acabado_test.mjs --huella`) y `npm run test:acabado-navegador`. Medición en Chromium:
`qa/runs/2026-12-22/medir_calidad.mjs`. Con la luz NO subas la fuerza sin verla en un teléfono: con 0.42 / 2.2 px ya se
veía como contorno.

## Compilar el APK
```bash
echo "sdk.dir=/ruta/al/sdk" > local.properties && ./gradlew assembleDebug    # sale en app/build/outputs/apk/
ANDROID_HOME=/ruta/al/sdk tools/build_android.sh                              # alternativa: proyecto android/
```
Firma de prueba `android/firma-prueba.keystore` (no sirve para Play Store). No cambies `applicationId` ni la firma.
Nunca digas que hay APK sin haberlo compilado; nunca digas que funciona en Android sin probarlo en un teléfono.

## Al terminar un cambio
1. Corre las pruebas y guarda la salida en `qa/runs/<fecha>/`.
2. Anota en `docs/CHANGELOG.md` y `docs/PROJECT_STATUS.md`.
3. `npm run manifest` y luego `npm run manifest:check`.

## Reglas
No inventes nombres, historia, poses ni audio. Sin cuadros propios = movimiento desactivado. Si no sabes:
`TODO: VERIFICAR`. Canon confirmado: Tobi = «El Sobrino» (protagonista); `calavera` = «La Tapia» (mujer).
