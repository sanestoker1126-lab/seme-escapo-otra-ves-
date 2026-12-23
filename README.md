# Legend of Presos — El Escape de Puente Grande · Edición Consolidada

Juego de pelea 2D estilo KOF con simulación determinista a 60 cuadros por segundo de juego (de fábrica corre al 80 % del ritmo real: Opciones › Partida; PixiJS v8 local), ambientado en Guadalajara y el
CEFERESO N.º 2 de Puente Grande, Jalisco.

Base: `sanestoker1126-lab/King`, rama `ccr-f312e5dd-m4ve03`, commit `eb6dda094e6853ddfd9141bc0ad829ec088c9840` (16-11-2026).
Esta edición (2026.11.18) consolida sobre esa base todas las mejoras de presentación, combate y contenido.

**Actualización 2026.12.13:** se le sumó lo nuevo de esa misma rama de `King` hasta el commit `27bd23e` (12-12-2026)
que mejora el juego, se mejoró el Modo Vestía de La Sofi y los fondos. Detalle, decisiones y pendientes:
[`CAMBIOS_2026-12-13.md`](CAMBIOS_2026-12-13.md).

**Actualización 2026.12.20** (rama `puente-grande-leyendas-de-presos-26`): prueba en Chromium real, compilación
Android arreglada en copia limpia, manifiesto al día. Para seguir: [`CONTINUAR_AQUI.md`](CONTINUAR_AQUI.md),
[`docs/PROJECT_STATUS.md`](docs/PROJECT_STATUS.md) y [`docs/CHANGELOG.md`](docs/CHANGELOG.md).

## Cómo ejecutar

Proyecto web **Node.js sin dependencias externas** (Node ≥ 20):

| Comando | Qué hace |
|---|---|
| `npm start` / `npm run dev` | Servidor y vista previa en `http://localhost:3000` (o `PORT`) |
| `npm test` | Auditoría completa (ver abajo). Sale con código 1 si encuentra un problema |
| `npm run test:quick` | La misma auditoría con combates más cortos |
| `npm run test:vestia` | Prueba del Modo Vestía de La Sofi con el motor real (a media vida sola y gratis, comando, MAX, una vez por ronda, interrupciones, golpes aéreos, determinismo, datos contra la hoja) |
| `npm run test:golpes` | Golpes agachados, Gancho de cerca, guardia de pie, daño agachado, carrera animada y secuencias con arte propio |
| `npm run test:estilos` | Encuentro antes de la ronda 1 (duración, saltar, CPU quieta) y estilos de pelea de la CPU: mide qué hace cada estilo, equilibrio y determinismo (~2 min; `--rapido` ~10 s) |
| `npm run test:trajes` | Trajes alternos (solo visuales: mismos golpes, cuadros y combate idéntico con y sin traje) y los personajes nuevos El Prisionero y El Patrón |
| `npm run test:voces` | Voces de personaje y anunciador: determinismo con y sin audio, voces por ronda, K.O., Double K.O., Time over y los 43 personajes con banco válido |
| `npm run test:musica` | Música desde archivo: puntos de bucle de `data/music.json`, no se reinicia al repetir la pista, fundido al cambiar, una sola pista en memoria, carrera de cargas y sintetizador si falta el archivo |
| `npm run test:chispa` | Chispa + sonido por golpe en peleas IA vs IA de los 41 jugables: cada golpe que quita vida trae chispa dibujable y su muestra real en el mismo paso |
| `npm run test:voces2` | Voces propias (paquete Audio v2) de 8 personajes y sonidos de sus ataques: cada uno con su banco, derrota y victoria en orden, burla en MAX, espaciado, frases largas sin cortar, reglas de muestra por golpe, selección y VS |
| `npm run test:efectos2` | Los 10 efectos generales del paquete Audio v2: salto, aterrizaje y levantarse en el paso exacto, doble campanada con el «Fight!», crujido del counter, sin vibración, interruptores de `data/sonidos_extra.json`, sin archivo = silencio, ambiente en bucle solo en los dos patios |
| `npm run test:barra` | Barra de 3 cargas: Especial 1 · Súper 2 · Oculto 3, solo se llena al conectar golpes, Oculto con la barra llena (Especial o Súper), secuencias, llaves, paso de round y 88 peleas CPU sin movimientos sin pagar |
| `npm run test:resplandor` | Opción «Resplandores» (solo dibujo): manchas de luz de impacto, negativo solo en K.O., borde, líneas de velocidad, halo del Oculto y cableado opción → partida |
| `npm run test:velocidad` | «Velocidad del combate» (100/90/80 %, de fábrica 80 %): el bucle da menos pasos por segundo, la simulación no cambia (misma huella), Reto Bluetooth con la del anfitrión; y el número de golpes sobre el rival apagado |
| `npm run test:suavizado` | Suavizado del dibujo con velocidad < 100 % (sin tirón a 80 %), reloj del dibujo (partículas, cámara y efectos de pantalla a la velocidad del combate) y negociación de velocidad del Reto Bluetooth; una pelea suavizada termina idéntica a la normal |
| `npm run test:acabado` | «Calidad gráfica» (Alta/Media/Ahorro, solo dibujo): nitidez por densidad de pantalla, red de seguridad por cuadros/s con memoria en el teléfono, luz de escenario, silueta, marcador con relieve y la huella de la simulación (12 combates iguales a la 8.ª entrega) |
| `npm run test:acabado-navegador` | Lo mismo en Chromium real en un teléfono simulado: lienzo 1746×786, sombreador compilado, borde solo hacia la lámpara, red que baja sola con un teléfono lento simulado, lo recuerda al reabrir y lo olvida al tocar la opción |
| `npm run test:respuesta` | Respuesta de los golpes: los 41 luchadores pegan en el paso exacto de sus datos cuando los maneja una persona, el dibujo sale en el mismo cuadro, calidad Automática con teléfonos sintéticos, precarga de imágenes, medidor y CPU compensada |
| `npm run test:respuesta-navegador` | Lo mismo en Chromium real: pelea completa, opciones, medidor, memoria de video en 5 peleas seguidas, relevo y revancha de Equipos |
| `npm run test:retobt` | Reto Bluetooth en Chromium con dos pestañas (`?net=test`): velocidad del anfitrión, 100 % contra una versión sin la opción, aviso visible de versión distinta, Sofi a media vida en los dos teléfonos y contra una versión anterior, sin desincronizar |
| `npm run test:distancia` | Ataques a distancia y botón Especial (11.ª entrega): los 41 responden en 19 situaciones (también con GUARD puesta), lector de comandos, oculto por comando, alcance y cajas de cada especial, golpes de salto, CPU que lanza y no tiembla, avisos de carga |
| `npm run test:distancia-navegador` | Lo mismo en Chromium real con un teléfono simulado: proyectiles con su dibujo, botones apagados sin carga, aviso en pantalla y la pantalla Comandos |
| `npm run test:pantallas` | Las 24 pantallas del juego en 6 tamaños de teléfono, vertical y acostado: nada fuera de la pantalla ni encimado, y «Pelear» se alcanza con el dedo |
| `npm run equilibrio` | Torneo CPU contra CPU de los 41 y, con `-- --calibrar todos`, ajuste de `balance.chars` (imprime los valores; no escribe `config.json`) |
| `npm run musica` / `musica:check` | Regenera / comprueba la música (`tools/build_musica.py`: `sources/audio_usuario/music_*.ogg` → `assets/audio/music_*.mp3` + `data/music.json`) |
| `npm run audio` / `audio:check` | Regenera / comprueba `assets/audio/audio-index.json` y `data/offline_assets.json` (el audio completo: `tools/build_audio.py`, ver `docs/LICENCIAS_AUDIO.md`) |
| `npm run test:todo` | Todas las suites de `tools/` en Node, con resumen (`--navegador` añade Chromium real) |
| `npm run test:navegador` | Prueba de humo en Chromium real con Playwright (los 41 jugables, 11 escenarios, táctil emulado) |
| `npm run manifest:check` | Comprueba `MANIFEST_SHA256.txt` (`npm run manifest` lo regenera) |
| `npm run build` | Copia solo los archivos de ejecución a `dist/` para publicación estática |

Abrir `/` o `/game.html`. **No** abrir los HTML con `file://`. Con `?diag=1` se ve el panel de diagnóstico en pantalla.

## Qué incluye la Edición Consolidada

**Presentación**
- Cinemática de apertura «película» en 6 actos (`CineDirector`): escenarios parallax reales, luchadores animados, lluvia,
  reflectores de torre, estrobos de patrulla, destellos anamórficos, capítulos navegables y botón «Omitir película».
- Pantalla de inicio, menú principal y selector de luchadores rediseñados: paleta oscura Jalisco Noir / Puente Grande,
  carrusel compacto a 60 FPS (arrastre, rueda, ‹ ›) y vista de rejilla.
- Pantalla VS con insignias de expediente (REO · SECTOR) e iluminación carmesí/dorada.
- Modo Arcade con 6 capítulos de historia (`data/story.json`) presentados como escenas animadas antes de cada combate.

**Combate, Partículas, Cámara y Efectos Especiales (los 39 luchadores jugables)**
- Sistema físico de partículas (`engine/pg_fx.js`): pool reciclado en 4 capas (fondo/frente × normal/aditivo), chispas direccionales con estiramiento por velocidad, arcos de tajo en impactos fuertes, grietas y escombros con rebote al suelo en caídas, cristales de rotura de guardia, polvo al correr/rodar, plumas y estrellas celestiales, estela luminosa en proyectiles, cámara lenta de partículas durante el hitstop y brasas ambientales nocturnas.
- Cámara dinámica (`PGFx.Camera`): resorte críticamente amortiguado, seguimiento vertical en launchers/combos aéreos, *punch-zoom* y tirón de foco en impactos, rebote vertical en caídas al piso, plano holandés con acercamiento dramático en K.O. y sacudida orgánica suave sin mostrar jamás bordes vacíos.
- Efectos especiales de pantalla (`PGFx.Screen`): viñeta Jalisco Noir con pulso carmesí al bajar de 25 % de vida, franjas de cine dinámicas en súpers/ocultos/agarres, líneas de velocidad radiales en congelamientos y K.O., destellos de borde en contragolpes y remates ×3, halo celestial en Arcanos Ocultos, 5 estelas aditivas por luchador e *impact frames* (negativo breve) en súpers y K.O.
- Especiales secuenciales de 3 etapas (`seq_1 → seq_2 → seq_3`, comando ↓↙← + P y luego P/K al conectar).
- Normales de comando (→ + P / → + K), súper y Arcano Oculto (Modo MAX) para todos, con árboles `cancelInto` completos.
- Arcanos Ocultos con coro angelical sintetizado, estallido celestial, plumas de luz y banner de retrato (Cut-In).
- Audio (2026-12-20): golpes con muestra real, anunciador estilo MUGEN (Round, Fight!, K.O., Double K.O., Time over) y
  voces de personaje estilo KOF, todo CC0 o del usuario (créditos en `docs/LICENCIAS_AUDIO.md`; detalle en
  `assets/audio/LEEME.txt`). Música del usuario (menú, pelea y jefe) desde archivo, con intro y bucle en pelea y jefe
  (puntos de bucle medidos, **TODO: VERIFICAR de oído**); sin los archivos vuelve el sintetizador.
  Desde la 4.ª entrega, 8 personajes hablan con su propia voz del paquete Audio v2 del usuario (voz TTS: selección,
  presentación, ataques, daño, derrota, victoria, burla) y sus golpes suenan con los efectos del paquete
  (`data/sonidos_ataque.json`); el resto del reparto suena igual.
  Desde la 5.ª entrega (2026-12-21) se usan también los otros 10 efectos del paquete, para todo el reparto: menús,
  elegir luchador, campana de la VS, doble campanada con el «Fight!», crujido del counter, salto, aterrizaje, levantarse
  y un ambiente nocturno en bucle en los dos patios del penal (`data/sonidos_extra.json`; volúmenes medidos, **TODO:
  VERIFICAR de oído**).
- HUD renovado: barras segmentadas, marco obsidiana/carmesí/oro, indicador MAX.
- Clip de mareo animado (`dizzy`) en los 39 luchadores, hecho solo con cuadros existentes de cada atlas.
- La IA de la CPU usa las secuencias de 3 etapas.

**Respuesta de los golpes (10.ª entrega)** — tus golpes salen al apretar (la CPU conserva su preparación, se ven venir), el
dibujo ya no va un cuadro tarde y las imágenes se suben antes de pelear. Opciones › Partida › Respuesta de tus golpes; para
medir tu teléfono, Opciones › Pantalla › Medidor de respuesta.

**Sofi** — a media vida entra sola y gratis al Modo Vestía (una vez por ronda), con guardia, mareo y golpes aéreos propios.

**Calidad gráfica (9.ª entrega, solo dibujo)** — Opciones › Pantalla, de fábrica **Automática** desde la 10.ª (empieza en lo
más barato y sube solo si el teléfono aguanta). **Alta**: el lienzo se dibuja a la
densidad del teléfono (tope ×2; antes siempre ×1 y el teléfono lo estiraba), luz del escenario en el borde de los
luchadores, sombra de silueta y marcador con relieve. Si el teléfono no aguanta, baja sola y lo recuerda. Ahorro = ×1
sin luz ni silueta. No son gráficos de consola: para eso hace falta arte nuevo.

**Compatibilidad**
- El protocolo del Reto Bluetooth pasa a `VERSION = 2`: dos teléfonos con versiones distintas reciben aviso en vez de
  desincronizarse. (Corrección 2026-12-21: ese aviso solo iba a la consola, que en el teléfono no se ve; desde la
  8.ª entrega sale en la sala, y el protocolo es `VERSION = 3` por la barra de 3 cargas.)

## Auditoría (`npm test`)

`tools/audit.mjs` comprueba:
1. Sintaxis de todos los scripts del motor.
2. Que todos los JSON sean válidos (169 al 2026-12-21).
3. Que toda ruta de recurso citada en código, CSS, HTML y datos exista (los FX `runtime:false` y los inventarios
   heredados `runtime_manifest.json` / `offline_assets.json` no los carga el motor y se omiten).
4. Integridad de cada luchador: atlas, cuadros dentro de la hoja, clips de cada movimiento, `cancelInto`, entradas,
   súper, oculto y secuencia de 3 etapas.
5. Historia y escenarios.
6. Un combate CPU vs CPU por luchador, jugado dos veces con la misma semilla: sin errores, sin valores no numéricos,
   `MatchState` serializable e idéntico en ambas corridas (determinismo).

## Notas

- Se conservan `assets/`, `data/`, `engine/`, `styles/` y las entradas `index.html` / `game.html` con rutas relativas.
- El APK (WebView + Reto Bluetooth) está en `android/` y se compila con `./gradlew assembleDebug` desde la raíz o con
  `tools/build_android.sh`. La vista web no prueba Bluetooth nativo.
- Los cuadros de mareo generados reutilizan poses de golpe existentes: si llega arte de mareo dedicado, basta con
  reemplazar el clip `dizzy` del `.char.json` correspondiente.
