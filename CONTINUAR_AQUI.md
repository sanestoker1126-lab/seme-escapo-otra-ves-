# CONTINUAR AQUÍ · Legend of Presos — El Escape de Puente Grande

Estado al 2026-12-22 (9.ª entrega). Rama de GitHub: `puente-grande-leyendas-de-presos-26` (solo este juego; no comparte historia con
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
npm run test:todo              # las 23 suites en Node (≈70 s); con --navegador, + 3 en Chromium (≈5 min)
node tools/correr_todo.mjs --navegador --guardar qa/runs/AAAA-MM-DD   # + Chromium real, guarda la evidencia
npm run test:navegador         # solo la de Chromium (necesita Playwright; PG_CHROMIUM=/ruta si hace falta)
npm run manifest:check         # integridad contra MANIFEST_SHA256.txt
```
Esperado: todo `OK`; `audit` con 0 problemas y 3 avisos `[REF]` heredados.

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
`qa/runs/2026-12-21d/suavizado_navegador.mjs`. Reto Bluetooth: protocolo `VERSION = 3` en `engine/pg_net.js`; la sala
anuncia `sp: 1` (aplica la velocidad del anfitrión) y avisa de versiones distintas; prueba con dos pestañas:
`npm run test:retobt`. Si vuelves a cambiar la simulación, sube `VERSION`.

## Calidad gráfica (9.ª entrega)
Opciones › Pantalla › Calidad gráfica (Alta de fábrica / Media / Ahorro). Todo es solo dibujo; los números están en
`data/config.json` → `render.quality` y son los mismos que los de fábrica de `engine/pg_quality.js`. La prueba exige que
coincidan: si cambias uno, cambia los dos.
- `steps`: escalones de la red de seguridad (resolución máxima del lienzo y si va la luz de escenario).
- `levels`: en qué escalón arranca cada nivel y si lleva silueta.
- `governor`: cuándo baja la red; `rim`: fuerza, ancho y caída de la luz; `sil`: la silueta.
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
