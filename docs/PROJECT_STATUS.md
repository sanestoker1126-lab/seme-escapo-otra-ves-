# Estado del proyecto · 2026-12-24 (13.ª entrega)

Rama: `puente-grande-leyendas-de-presos-26`. Edición Consolidada + King, Android `versionName 2026.12.15b`
(`versionCode 4`). Entrada del juego: `game.html` (`index.html` es una copia idéntica para AI Studio).

## Qué hay
- **41 luchadores jugables** (13 marcados `provisional` en `data/roster.json`), `nina_kof` en `needs_data`,
  `mateo_alcaide` en `needs_atlas`; 3 trajes alternos. **11 escenarios.** Arcade Solo y Arcade Equipos con 6 combates
  cada uno; Equipos reutiliza los 6 capítulos de Solo (`data/story.json`: `"teams": "solo"`).
- Motor JS sin compilar + PixiJS v8 local, simulación determinista a 60 Hz. Sin dependencias para jugar.
- Android: dos proyectos Gradle que compilan el mismo WebView (`android/app/src/main/…`):
  - raíz (`settings.gradle` + `app/build.gradle`, wrapper Gradle 9.3.1, AGP 9.1.1): `./gradlew assembleDebug`;
  - `android/` (AGP 8.7.3, Gradle ≥ 8.9 del sistema): `ANDROID_HOME=… tools/build_android.sh`.
- **Audio (2.ª entrega del 2026-12-20):** golpes con muestra real (light, heavy, crush, head, block, down), anunciador
  estilo MUGEN (Round 1-3, Fight!, K.O., Double K.O., Time over) y voces de personaje estilo KOF para los 43 ids
  (`data/voices.json`). Todo CC0 salvo 3 archivos del usuario; nada de KOF/MUGEN. Detalle: `assets/audio/LEEME.txt`,
  créditos: `docs/LICENCIAS_AUDIO.md`.
- **Música (3.ª entrega del 2026-12-20):** las 3 pistas del usuario desde archivo (`assets/audio/music_*.mp3`, generadas
  por `tools/build_musica.py`); pelea y jefe con intro y bucle, el menú repite la canción completa (no tiene bucle
  limpio). Puntos de bucle en `data/music.json`. Siguen sintetizados los efectos de la lista de `assets/audio/LEEME.txt`
  (entre ellos el impacto de súper).
- **Audio v2 (4.ª entrega del 2026-12-20):** 8 personajes hablan con su propia voz del paquete del usuario (voz TTS,
  10 frases cada uno: ataque, especial, DM, daño, caída, derrota, victoria, burla, selección y presentación en la VS) y
  sus golpes suenan con los 17 efectos del paquete (`assets/audio/golpes_v2/`, reglas en `data/sonidos_ataque.json`):
  `el_prisionero`, `el_patron`, `gasu_harlequin` (El Verde), `luchador_v2` (El de la Chaqueta), `chimuelo` (El Naranja),
  y **por el diseño, sin confirmar**: `el_dengue` (El Limpiador), `marta_tere` (La Santa Muerte), `el_aedillo` (El de las
  Vendas). El resto del reparto suena igual que antes (comprobado paso a paso).
- **Los otros 10 efectos de Audio v2 (5.ª entrega del 2026-12-21), para todo el reparto:** menús (`ui`, `confirm`),
  elegir luchador (`pick`), una campanada en la VS (`round`), doble campanada con el «Fight!» (`roundstart`), crujido
  en cada counter (`counter`), salto, aterrizaje (también de pie tras un golpe en el aire) y levantarse, y un ambiente
  nocturno en bucle en `patio_verde` y `penal_puente_grande`. Interruptores, escenarios y volumen del ambiente en
  `data/sonidos_extra.json`. Con esto se usan los 27 efectos del paquete. Arreglado de paso: el saturador de impactos
  dejaba −41.5 dB de componente continua en la salida aunque no sonara nada (ahora 0 exacto).
- **Agarres con guion y golpes de peso (13.ª entrega, a petición, «como los de Clark y Ralf»):** los 41 tienen dos agarres normales distintos,
  llave de comando, súper agarre y remate en el piso (16 coreografías); ráfaga de puños al machacar, puño en picada desde el salto y, con →↘↓↙← + Patada,
  embestida (19 ligeros) o puñetazo cargado (20 pesados; Tobi y El Rabaneli conservan el suyo). En el teléfono, botón **LLAVE**. El rival cargado se dibuja con
  sus propios cuadros de caído, girados: **provisional**. Fuentes: `tools/agarres_guiones.py`, `tools/agarres.py`, `tools/golpes_ralf.py`.
- **Más movimientos (12.ª entrega, a petición):** 221 golpes nuevos con dibujos propios, cadenas de 4 toques, golpes de cerca, Especial con
  dirección y 8 especiales nuevos. En una ronda se ven 10.4 golpes con dibujo distinto (antes 5.9). Fuente: `tools/golpes_propios.py`.
- **Estados completos (12.ª entrega, a petición):** guardia de pie, rodar, recibir de pie, al cuerpo y agachado, caer, levantarse, mareo,
  correr y retroceder en los 41 y los 3 trajes. 39 luchadores tienen al menos uno **provisional** (`_derivado`: un cuadro suyo girado o
  doblado; sobre todo la rodada). Fuente: `tools/cuadros_estado.py`; originales en `sources/cuadros_2026-12-24/`.
- **Ataques a distancia y botón Especial (11.ª entrega, a petición; El Gordo Tacos desde la 12.ª):** 31 de 41 luchadores lanzan (antes 16); los 10 sin arte para
  ello no lanzan nada. Especial y Súper responden en todas las situaciones medidas, también con GUARD puesta (atacar suelta la
  guardia, como en KOF), encadenan tras un puño y eligen un ataque que llegue; sin carga, los botones se apagan y sale un aviso.
  ↓↘→ caminando ya no se confunde con el gancho; el Oculto sale por su comando con la barra llena. 21 golpes que se quedaban
  cortos dan un paso; ninguno atraviesa a un rival pegado; los golpes de salto se sostienen y bajan a la rodilla.
- **CPU (11.ª entrega):** ya no tiembla en el sitio, corre y entra saltando a propósito, usa lo que alcanza y lanza de lejos. Daños recalibrados
  (`balance.chars`) y `tools/equilibrio.mjs` para volver a medirlos.
- **Pantallas de teléfono (11.ª entrega):** «Pelear» se alcanza en todas las pantallas con el teléfono acostado; 24 pantallas
  revisadas en 6 tamaños (`tools/pantallas_navegador.mjs`).
- **Barra de 3 cargas (6.ª entrega del 2026-12-21, cambia el combate a petición del usuario; se llena 50 % más rápido desde la 11.ª):** la barra solo se llena
  al conectar golpes y agarres (tope 3 cargas); Especial cuesta 1 carga, Súper 2, Oculto 3 (por la lista de `inputs`
  en la que está cada golpe); con las 3 llenas, Especial o Súper sueltan el Oculto. MAX y cancelar la guardia, 1 carga.
  La barra pasa al round siguiente. El botón Súper solo lanza el primer súper que alcance. La CPU usa las mismas reglas
  y en Difícil ahorra para el Oculto. Detalle: `docs/CHANGELOG.md` y `data/config.json` → `meter._doc`.
- **Resplandores (6.ª entrega, solo dibujo):** Opciones › Pantalla › Resplandores, de fábrica «Bajos»: menos opacidad y
  tamaño en las manchas de luz de impacto, auras, estelas y halos; el negativo de pantalla completa solo en el K.O.
- **Velocidad del combate (7.ª entrega, a petición):** Opciones › Partida, de fábrica **80 %** (100 / 90 / 80). Misma
  simulación, menos pasos por segundo real (48 en vez de 60): todo va 20 % más pausado. Reto Bluetooth: la del anfitrión.
- **Sin número de golpes encima del rival (7.ª entrega):** `render.hitCount.enabled: false`; queda el contador del HUD.
- **Sin tirón a 80 % y dibujo al mismo ritmo (8.ª entrega, solo dibujo):** con velocidad < 100 % se dibuja entre el paso
  anterior y el actual (luchadores, proyectiles y cámara; la simulación recupera sus valores exactos antes de seguir), y
  partículas, resorte de cámara y efectos de pantalla corren a la velocidad del combate (`timeK`). A 100 %, todo igual.
- **Reto Bluetooth entre versiones (8.ª entrega; protocolo 6 desde la 13.ª):** protocolo `VERSION = 3` (la barra de 3 cargas cambió la simulación y
  seguía en 2); aviso de versión distinta **visible en la sala** (antes solo en consola); el anfitrión manda 100 % si el
  otro teléfono no tiene «Velocidad del combate».
- **Respuesta de los golpes (10.ª entrega, a petición):** los golpes de quien juega salen al apretar (sin la preparación
  alargada de `tempo`; la CPU la conserva); el dibujo sale en el mismo cuadro en que el juego avanza (antes, siempre uno
  tarde); las imágenes de los dos luchadores se suben antes de pelear. Opciones › Partida › «Respuesta de tus golpes»
  (Rápida / Con preparación) y Opciones › Pantalla › «Medidor de respuesta». La CPU se compensó para no quedar regalada
  (`ai.vsHuman`): se cubre y ataca más, sin pegar más rápido.
- **Sofi, Modo Vestía a media vida (10.ª entrega, a petición):** se transforma sola y gratis al 50 % de vida, una vez por ronda; el
  comando con 2 cargas sigue. 8 cuadros rescatados del paquete original: guardia, mareo y golpes aéreos del modo.
- **Calidad gráfica (9.ª entrega, solo dibujo):** Opciones › Pantalla, de fábrica **Automática** desde la 10.ª (era Alta): empieza
  en lo más barato y solo sube, en la presentación de la ronda, si el teléfono demuestra que aguanta. Primero la respuesta.
  - Alta: el lienzo se dibuja a la densidad real del teléfono con tope ×2 (hasta la 8.ª entrega iba siempre a ×1 y el
    teléfono lo estiraba, de ahí lo borroso), luz del escenario en el borde de los luchadores (dirección y color de las
    lámparas medidas del fondo), sombra de silueta, mancha suave bajo los pies y marcador con relieve.
  - Media: ×1.5 sin luz. Ahorro: ×1 sin luz ni silueta.
  - Red de seguridad de Alta y Media: si el combate no aguanta 55 cuadros/s durante ≈5 s, baja escalones sola, nunca sube, y lo recuerda
    en el teléfono 7 días (tocar un nivel lo olvida).
  - Números en `data/config.json` → `render.quality`; detalle en `docs/CHANGELOG.md`. No son gráficos de consola: eso
    pide arte nuevo.

## Pruebas (salida real en `qa/runs/2026-12-24b/`; 12.ª entrega en `qa/runs/2026-12-24/`; 11.ª entrega en `qa/runs/2026-12-22c/`; 10.ª entrega en `qa/runs/2026-12-22b/`; 9.ª entrega en `qa/runs/2026-12-22/`; 8.ª entrega en `qa/runs/2026-12-21d/`; 7.ª entrega en `qa/runs/2026-12-21c/`; 6.ª en `qa/runs/2026-12-21b/`; anteriores en `qa/runs/2026-12-21/`, `…20d/`, `…20c/`, `…20b/` y `qa/runs/2026-12-20/`)
| Suite | Resultado |
|---|---|
| `correr_todo --completo --navegador` (27 suites + 7 en Chromium, 13.ª entrega) | 33 de 34 a la primera; la que falló (`respuesta_test`) exigía que Fácil no tuviera ningún ajuste y esta entrega lo suaviza: se corrigió esa comprobación, no el juego, y pasó (`qa/runs/2026-12-24b/RESUMEN.txt`) |
| `agarres_test` (nueva, 13.ª entrega: motor real, los 41) | OK · 328 agarres por los dos lados, 78 contra la pared, zafarse, a quién se agarra, K.O., remate, costo, ráfaga según el ritmo, picada, embestida y cargado, 699 golpes con una chispa y un sonido cada uno, uso de la CPU |
| `mutar_agarres.py` (13.ª entrega) | OK · 40 de 40 errores metidos a propósito detectados (`mutantes_agarres.txt`) |
| `agarres_navegador` (nueva, Chromium real, teléfono simulado) | OK · los 41 agarran y son agarrados con su dibujo; con el dedo: LLAVE, ← + LLAVE, zafarse y machacar; botones en 16 pantallas |
| Equilibrio, 41 × 41 en Difícil con peleas no usadas en el ajuste (`equilibrio.txt`, 13.ª) | 1 de 41 fuera de 40–60 % (El Mecánico 38.1; de 38.1 a 58.1 %) |
| Dificultad (`dificultad.txt`, 13.ª; IA contra IA) | principiante en Fácil 79 %, medio en Normal 72 %, medio en Difícil 29 %, bueno en Difícil 80 % |
| APK (raíz, debug), 13.ª entrega (`qa/runs/2026-12-24b/apk.txt`) | OK · compila sin red, misma firma y versión, 786 archivos en `assets/` iguales a los del proyecto. **No probado en un teléfono** |
| `correr_todo --completo --navegador` (26 suites + 6 en Chromium, 12.ª entrega) | OK · las 32 pasan (`qa/runs/2026-12-24/RESUMEN.txt`; `navegador_humo` 190 s, `estilos_test` completo 143 s) |
| `variedad_test` (nueva, 12.ª entrega: datos y motor real con los 41 y los trajes) | OK · dibujos por botón, cadenas de 4 que conectan enteras (también en la esquina y contra la guardia), su daño en Comandos, alcance real, toques lentos, ↓/→/cerca, Especial con dirección, los 8 especiales nuevos, cada estado con su dibujo |
| `mutar_variedad.py` (12.ª entrega) | OK · 28 de 28 errores metidos a propósito detectados (`mutantes_variedad.txt`) |
| Variedad por ronda (`variedad.txt`) | con los botones 5.9 → 10.4 dibujos distintos; la CPU 5.7 → 9.8 |
| Equilibrio, 41 × 41 en Difícil con peleas no usadas en el ajuste (`equilibrio.txt`, 12.ª) | OK · 0 de 41 fuera de 40–60 % de victorias (de 42.5 a 59.4 %); la 11.ª, 3 de 41 |
| APK (raíz, debug), 12.ª entrega (`qa/runs/2026-12-24/apk.txt`) | OK · 131 654 070 bytes, misma firma `584ad313…`, mismo `applicationId` y versión; las 786 entradas de `assets/` iguales byte a byte al proyecto. **No probado en un teléfono** |
| `distancia_test` (nueva, 11.ª entrega: el motor real con los 41) | OK · quién lanza y que la bola llega; Especial/Súper en pleno golpe, en el aire, en guardia y con la bola en camino; ↓↘→ caminando y cubriéndose; Oculto por comando; alcance de especiales y súpers; golpes de salto; zonas muertas; la CPU lanza, corre y entra saltando |
| `mutar_distancia.py` (11.ª entrega) | OK · **53 de 53** errores metidos a propósito son detectados (50 en Node y 3 en Chromium) por la prueba que toca, y sin errores todo pasa (`mutantes_distancia.txt`) |
| `distancia_navegador` (nueva, Chromium real, teléfono 844×390) | OK · con toques de verdad: ESP lanza la bola, sale el aviso sin carga, el botón se apaga, ESP con GUARD puesta, «oculto» con la barra llena, pantalla Comandos |
| `pantallas_navegador` (nueva, Chromium real) | OK · 24 pantallas en 6 tamaños sin botones fuera, tapados ni letreros encimados; «Pelear» funciona tocando en 3 pantallas × 2 tamaños. Contra la 10.ª **falla** en los 6 tamaños (`pantallas_en_la_10a.txt`), o sea que sí ve el defecto |
| `vestia_test` (ampliada en la 11.ª) | OK · Modo Vestía: cinco ataques propios, lista de comandos por forma, estrella en la forma normal |
| Equilibrio, 41 × 41 en Difícil con peleas no usadas en el ajuste (`equilibrio.txt`) | 3 de 41 fuera de 40–60 % de victorias (Regente 61.3, Don Garravas 60.6, Wasirris 38.1); la 10.ª, medida igual, 29 de 41 (3.1–99.4) |
| `correr_todo --completo --navegador` (25 suites + 6 en Chromium, 11.ª entrega) | OK · las 31 pasan (`qa/runs/2026-12-22c/RESUMEN.txt`; `navegador_humo` 186 s, `estilos_test` completo 136 s) |
| `respuesta_test` (nueva, 10.ª entrega: los 41 luchadores con el motor real, quién cuenta como persona, orden de un cuadro con el código real del bucle, Automática con teléfonos sintéticos, migración de opciones, precarga, medidor, CPU compensada) | OK · 102 comprobaciones |
| `respuesta_navegador` (nueva, Chromium real) | OK · Automática en una pelea, escena y dibujo en el mismo cuadro 91 de 91, nada que subir en el primer golpe de cada tipo, medidor, opciones, memoria estable en 5 peleas, relevo y revancha de Equipos |
| `vestia_test` (ampliada: media vida, interrupciones, ronda 2, daño, golpes aéreos con chispa y sonido, reglas de antes, 12 peleas CPU, equipos, datos contra la hoja) | OK · 35 comprobaciones (antes 9) |
| Mutantes de la 10.ª entrega (`qa/runs/2026-12-22b/mutantes.txt`) | 49 de 49 detectados (48 en Node, 1 en Chromium) |
| Retraso de la tecla al dibujo, Chromium sin GPU (`latencia.txt`) | 9.ª de fábrica 130-141 ms → 10.ª de fábrica 16-27 ms. **No es lo que dará un teléfono** |
| Botón → impacto a 80 % (`golpes.txt`) | Tobi: puño 208 → 125 ms, patada 292 → 167, fuertes 375 → 188, especial 479 → 271 |
| 10.ª contra el código real de la 9.ª en el Reto Bluetooth, dos pestañas y los dos sentidos (`reto_versiones.txt`) | OK · sin desincronizar, reglas de antes en los dos, aviso en la sala |
| Huella contra la 9.ª con las reglas de antes (`huella.txt`) | 60 de 60 peleas de Sofi y 13 de 13 sin Sofi, iguales |
| Dificultad (`equilibrio.txt`, `sofi_equilibrio.txt`; IA contra IA) | jugador medio contra Normal 56 → 61 %, contra Difícil 8 → 18 %; contra Sofi sub-jefa 6 → 5 % |
| `correr_todo --completo --navegador` (24 suites + 4 en Chromium, 10.ª entrega) | OK · las 28 pasan (`qa/runs/2026-12-22b/RESUMEN.txt`; `navegador_humo` 208 s, `reto_bt_navegador` 63 s, `acabado_navegador` 70 s, `respuesta_navegador` 30 s) |
| APK (raíz, debug), 10.ª entrega (`qa/runs/2026-12-22b/apk.txt`) | OK · 115 749 585 bytes, misma firma `584ad313…`, mismo `applicationId` y versión; las 723 entradas de `assets/` iguales byte a byte al proyecto. **No probado en un teléfono** |
| `acabado_test` (nueva, 9.ª entrega: config = código, escalones por densidad, red de seguridad con tiempos sintéticos, memoria en el teléfono, el código real de `pg_game.js` en vm, luz, sombreador, renderizador con PIXI simulado, marcador) | OK · 112 comprobaciones · **huella de la simulación igual a la 8.ª entrega** (12 combates completos) |
| `acabado_navegador` (nueva, Chromium real, teléfono simulado 873×393 a densidad 2.75) | OK · lienzo 1746×786, sombreador compilado, borde solo hacia la lámpara, cambio notorio sobre el luchador en el 0.8 % de los píxeles de su recuadro, Ahorro ×1, red con teléfono lento simulado: baja sola en 22-24 s, lo recuerda al reabrir y lo olvida al tocar la opción |
| Mutantes de la calidad gráfica (`qa/runs/2026-12-22/mutantes_acabado.txt`) | 32 de 32 detectados por Node; los 8 marcados para Chromium, 8 de 8 también allí |
| Cuadros por segundo en Chromium sin GPU (`qa/runs/2026-12-22/medir_calidad.txt`) | Alta 17-19 · sin luz 17-20 · Media 31-34 · Ahorro 56-60 (3 corridas); con la red, Alta baja sola a ×1 en las 3 y termina a 59-60. **No es lo que dará un teléfono** (aquí se dibuja con el procesador) |
| `correr_todo --navegador` (23 suites + 3 en Chromium, 9.ª entrega) | OK · las 26 pasan (`qa/runs/2026-12-22/RESUMEN.txt`; `navegador_humo` 201 s, `reto_bt_navegador` 33 s, `acabado_navegador` 68 s) |
| APK (raíz, debug), 9.ª entrega (`qa/runs/2026-12-22/apk.txt`) | OK · 115 636 177 bytes, misma firma `584ad313…`, mismo `applicationId` y versión; 723 entradas en `assets/` (+ `engine/pg_quality.js`), todas iguales byte a byte al proyecto. **No probado en un teléfono** |
| `audit` (41 combates CPU vs CPU ×2, determinismo) | OK · 0 problemas · 3 avisos `[REF]` heredados (solo texto `source`) |
| `vestia`, `golpes_nuevos`, `trajes`, `tempo`, `estilos --rapido` | OK |
| `tobi_combo`, `toker_combo`, `special_flurry`, `sequence_audio`, `max_aura_taunts`, `cache_uncaught`, `impact_vfx` | OK |
| `voces_test` (voces, anunciador, determinismo con y sin audio) | OK |
| `musica_test` (nueva: bucles, sin reinicio, fundido, una pista en memoria, carrera de cargas, sintetizador de reserva) | OK · detecta 3 motores rotos a propósito |
| `chispa_sonido_test` (21 peleas IA vs IA, chispa + muestra real en cada golpe, en el mismo paso; desde la 4.ª entrega, la muestra propia si el atacante es del paquete v2) | OK · detecta 4 motores rotos a propósito (y 2 de los mutantes v2) |
| `voces_v2_test` (nueva: 4 peleas pack contra pack con duraciones reales, final por tiempo, reglas de muestra, eventos sin chispa, selección/VS/«Round 1») | OK · 47 comprobaciones · detecta 10 motores rotos a propósito (12 de 12 combinaciones mutante-prueba: `mutantes.txt`) |
| `efectos_v2_test` (nueva: 3 peleas IA vs IA con la configuración real, interruptores, JSON ausente, archivos ausentes, ambiente) | OK · 45 comprobaciones · detecta 18 motores rotos a propósito de 18 (`mutantes_efectos.txt`) |
| Entrega anterior completa (motor + datos + audio de `1216a98`) contra esta, paso a paso, en 5 peleas (`comparacion_efectos.txt`) | quitando los 5 archivos nuevos de combate (salto, aterrizaje, levantarse, doble campanada, crujido), **idénticas** |
| Motor de audio anterior contra el nuevo, paso a paso, en 5 peleas sin personajes del paquete (4.ª entrega, `qa/runs/2026-12-20d/comparacion_motor.txt`) | **idénticas** (qué suena, cuándo y con qué tono) |
| `navegador_humo` (Chromium real) | OK · 41/41 jugables y 11/11 escenarios cargan, golpe real, táctil emulado; decodifica golpes/anunciador/voces y suenan en combate; el menú y la pelea suenan desde archivo con su bucle; cada pista decodificada mide lo esperado a la muestra, 0 muestras saturadas, costura −31.5 / −38.9 dB; **v2:** decodifica los 113 archivos, clic real en la carta de El Patrón → su frase, uno sin paquete calla, VS → presentación y arranca el combate, pelea CPU pack contra pack → suenan `golpes_v2` solo de atacantes del paquete; **efectos generales (2d):** decodifica los 10, clic en una carta → `pick`, el ambiente suena en el patio y se apaga al salir o cambiar de escenario, doble campanada con el «Fight!», un salto/aterrizaje/levantada real; con OfflineAudioContext, silencio = 0 exacto y los 10 a ±0.2 dB del volumen fijado |
| Compilación Android (raíz, debug), 7.ª entrega (`qa/runs/2026-12-21c/apk.txt`) | OK · 115 618 024 bytes, misma firma `584ad313…`, mismo `applicationId` y versión; las 722 entradas de `assets/` iguales byte a byte al proyecto |
| Compilación Android (raíz, debug), 6.ª entrega (`qa/runs/2026-12-21b/apk.txt`) | OK · 115 616 948 bytes, misma firma `584ad313…`, mismo `applicationId` y versión; 722 entradas en `assets/`, **las 722 iguales byte a byte al proyecto** |
| Compilación Android (raíz, debug) con los 10 efectos | OK · 115 610 820 bytes, misma firma `584ad313…`, mismo `applicationId` y versión; 722 entradas en `assets/` (+10 WAV, +`data/sonidos_extra.json`), **las 722 iguales byte a byte al proyecto** (`qa/runs/2026-12-21/android_compilacion.txt`); **sin instalar en teléfono** |
| Regenerar el audio (`build_audio.py --check` con las fuentes de esta sesión, incluido Audio v2 desde `sources/audio_usuario/v2/`; `build_audio_index.py --check`) | OK · «al día» (`regenerar_audio.txt`). Antes de escribir, solo cambiaron los 10 archivos nuevos y los índices. La prueba con una descarga desde cero es de la 3.ª entrega (las fuentes externas no cambiaron) |
| Volumen de los 10 efectos a la salida del motor (Chromium, OfflineAudioContext; `niveles_efectos.txt`) | a ±0.2 dB de lo fijado (ventana máx. de 10 ms) contra el sonido que reemplaza, medido en la misma corrida |
| `correr_todo --navegador` (22 suites + 2 en Chromium, 8.ª entrega) | OK · las 24 pasan (`qa/runs/2026-12-21d/RESUMEN.txt`; `navegador_humo` 197 s, `reto_bt_navegador` 32 s) |
| `suavizado_test` (nueva, 8.ª entrega: funciones de suavizado reales, pelea completa suavizada = normal, bucle, reloj del dibujo en el renderizador real, protocolo) | OK · 22 mutantes: 20 los detecta Node; los 2 de la interfaz de la sala, solo Chromium (`qa/runs/2026-12-21d/mutantes_suavizado.txt`) |
| `reto_bt_navegador` (nueva: dos pestañas `?net=test`, mismo código de sala y lockstep que en Android) | OK · misma versión a 90 % del anfitrión sin desincronizar; invitado sin la opción → aviso y 100 % los dos; protocolo 2 → aviso visible. La 7.ª entrega falla 6 de esas comprobaciones (`reto_bt_control_beab261.txt`) |
| Tirón medido en Chromium a 80 % (`qa/runs/2026-12-21d/suavizado_navegador.txt`) | caminar: cuadros de pantalla sin avance 16.3 % / 16.7 % → 0 % (en otras corridas 12-21 %; la cuenta da 20 %); variación de la velocidad dibujada 47-48 % → 0 %; salto: cuadros congelados en el aire 20.7 % → 0 %; 107.5 px/s con y sin suavizado; 80 % ÷ 100 % = 0.800; la simulación ve siempre pasos de 2.24 px. Chromium sin pantalla no pinta a 60 Hz parejos (cuadros de 16.5 a 33.4 ms): por eso se mide la velocidad, no el avance por cuadro |
| APK (raíz, debug), 8.ª entrega (`qa/runs/2026-12-21d/apk.txt`) | OK · 115 620 856 bytes, misma firma `584ad313…`, mismo `applicationId` y versión; las 722 entradas de `assets/` iguales byte a byte al proyecto. **No probado en un teléfono** |
| `correr_todo --navegador` (21 suites + Chromium, 7.ª entrega) | OK · todas pasan (`qa/runs/2026-12-21c/`) |
| `velocidad_test` (nueva, 7.ª entrega: velocidad del combate y número sobre el rival) | OK · detecta 12 de 12 mutantes (`qa/runs/2026-12-21c/mutantes_velocidad.txt`) |
| Velocidad real en Chromium (`qa/runs/2026-12-21c/velocidad_navegador.txt`) | 48.1 / 54.1 / 60.2 pasos por segundo con 80 / 90 / 100 %; 0 números sobre el rival (la entrega anterior: hasta 2 con el mismo guion); consola limpia |
| `barra_cargas_test` (nueva, 6.ª entrega: costos por papel, Oculto con la barra llena, secuencias, llaves, botón Súper solo, paso de round, 88 peleas CPU sin movimientos sin pagar) | OK · detecta 21 de 23 mutantes (`mutantes_barra.txt`; los 2 restantes explicados ahí) |
| `resplandor_test` (nueva) + `max_aura_taunts_test` §4 (aura, ecos, FX procedurales) | OK · detecta 23 de 23 mutantes (`mutantes_resplandor.txt`; 2 solo por revisión de texto del código) |
| Opción «Resplandores» en Chromium real (`opcion_resplandores.txt` / `.jpg`) | OK · se ve en Opciones › Pantalla (al pie: el panel tiene scroll), marca «Bajos» de fábrica, guarda full/low/min y la partida siguiente usa 1 / 0.6 / 0.3; consola limpia |
| `correr_todo --navegador` (20 suites + Chromium, 6.ª entrega) | OK · todas pasan (`qa/runs/2026-12-21b/`) |
| Medición de la barra, 176 peleas CPU, antes y ahora (`barra_cargas.txt`) | especiales por luchador y round 3.97 → 0.77; rounds sin K.O. 8.0 % → 10.5 % |
| Medición de resplandores en Chromium, 15 capturas antes y ahora (`resplandor.txt`, `resplandor_antes_despues.jpg`) | remate del súper: 82.9 % de pantalla aclarada → 3.0 %; resto: media 4.6 % → 3.5 % |
| **Escuchar** golpes, voces, anunciador, los bucles de la música y los 10 efectos nuevos | **NO EJECUTADO** (aquí no se puede oír; se eligió midiendo) |
| Android físico, Reto Bluetooth, rendimiento real | **NO EJECUTADO** (no hay teléfono ni ADB) |
| `estilos_test` completo (sin `--rapido`) | OK en la 10.ª entrega (`qa/runs/2026-12-22b/estilos_test.txt`) |

## Riesgos conocidos (comprobados, no resueltos)
1. **Firma del APK de AI Studio.** El `app-debug.apk` que compiló AI Studio (SHA-256 `8075d44c…`) se firmó con un
   `debug.keystore` que no viene en el proyecto. Si ese APK está instalado en el teléfono, uno firmado con
   `android/firma-prueba.keystore` **no se instalará encima**: hay que desinstalar primero (se pierden los datos
   guardados del juego). `TODO: VERIFICAR` qué APK tiene instalado el teléfono.
2. **Texturas de más de 4096 px:** `assets/combat/personaje_08/personaje_08_combo_sequences.png` (4320×240) y
   `assets/combat/cartel/cartel_combo_sequences.png` (4160×432). En GPU con textura máxima 4096 podrían no cargar
   (el motor no comprueba `MAX_TEXTURE_SIZE`). Chromium aquí reporta 8192. `TODO: VERIFICAR` en el teléfono con
   `game.html?diag=1` (muestra la textura máxima). Arreglarlo exige partir la lámina y regenerar sus anclas con su
   script, no a mano.
3. **Sin modo offline en navegador:** `sw.js` borra cachés a propósito (arreglo de caché del 2026-12-18) y
   `data/offline_assets.json` es un inventario viejo que el motor no carga. En el APK no afecta (todo va empaquetado).
4. **Archivo fuente perdido:** `sources/entregas_2026-12-14/Ligero_parte_2.zip` aparece en
   `sources/entregas_2026-12-14/ORIGEN_SHA256.txt` pero no viene en el ZIP.
5. `game.html` menciona en un comentario `tools/sync_android.sh`, que no existe (la copia la hace `copyGame` en Gradle).
6. Chromium muestra 4 avisos de rendimiento «GL Driver Message: GPU stall due to ReadPixels». No son errores; el motor
   no llama `readPixels`/`getImageData`; origen sin confirmar.
7. **Audio sin escuchar.** Golpes, voces y anunciador se eligieron por medición (duración, pico, RMS, sílabas,
   espectrogramas). Puede haber clips que suenen mal o fuera de lugar: `TODO: VERIFICAR` de oído, en PC y en teléfono.
8. **Anunciador incompleto:** no hay «Round 4/5» ni «Final round» CC0 con la misma voz; en esas rondas solo suena
   «Fight!». El paquete «Voiceover Pack: Fighter» de Kenney (CC0) sí trae `round_4`, `round_5` y `final_round`, pero
   con otra voz y sin «K.O.»; no se mezcló para no cambiar de locutor a mitad de pelea.
9. **Voces mezcladas:** en 7 de 8 bancos el dolor o el K.O. vienen de otra persona que los gritos de ataque.
10. `light_3.wav` y `light_5.wav` acaban con un fundido de 15 ms desde unos −36 dB (los otros tres caen solos a −50 dB):
   la fuente de Kenney trae rebotes que la guarda anti-clic corta. No debería oírse en combate; `TODO: VERIFICAR`.
11. **Bucles de música elegidos midiendo:** en pelea y jefe la armonía y el ritmo coinciden por encima del percentil 99 de
   600 pares al azar, pero eso no garantiza que el salto no se note. El menú no tiene bucle limpio: en cada vuelta (59.8 s)
   se oye el final desvanecido y la canción vuelve a empezar. `TODO: VERIFICAR` de oído.
12. **Golpe a la cabeza repetitivo:** en peleas IA vs IA, el 86 % de los golpes que conectan son a la cabeza y suenan con
   `head.wav` (un solo archivo, del usuario, sin variantes; solo cambia el tono con el combo).
13. **Memoria y carga de la música:** cada pista decodificada ocupa 20-28 MiB (estéreo, float; según la frecuencia del
   teléfono). Solo se tiene una a la vez, así que cada cambio de pista la vuelve a bajar y decodificar: medido en Chromium
   en este contenedor (4 núcleos), 120-180 ms por pista; en teléfono **no medido**. Mientras carga no suena música.

14. **Barra de 3 cargas sin jugar (6.ª entrega; desde la 11.ª `gainHitMul` 1.2).** Se eligió midiendo peleas CPU contra CPU, no jugando:
   puede llenarse muy lento o muy rápido en manos de una persona. `TODO: VERIFICAR` jugando.
15. **Más rounds por tiempo:** con los especiales pagados, los rounds que no terminan en K.O. subieron de 8.0 % a 10.5 %
   (CPU contra CPU).
16. **Estilo «Media distancia» de la CPU** (medido en la 6.ª entrega; en la 11.ª cambió su juego de pies) pelea a la misma distancia que «Equilibrado» (97.8 contra 97.9 px). Al
   subirle la distancia ganaba solo 2-8 % de las peleas, contra 17 % ahora (antes de la barra: 27 %). Queda así.
17. **El ahorro de la CPU difícil** (guarda barra en la mitad de los rounds para llegar al Oculto) es una regla de diseño
   mía, no del usuario; sin ella la CPU no juntaba nunca 2 cargas.
18. **Modo Vestía:** desde la 10.ª entrega sale solo y gratis a media vida (lo pidió el usuario). El comando sigue y pide 2 cargas
   (regla «Súper 2»); eso el usuario no lo decidió explícitamente. Desde la 11.ª, al transformarse sola gana 1 carga:
   se aparta de «la barra solo se llena pegando» (`autoTransform.charges: 0` lo quita).
19. **«Bajos» de resplandores elegido midiendo capturas**: en el remate del Oculto el destello blanco todavía tapa parte
   del rival (bajó, no desapareció). Si molesta: «Mínimos». `TODO: VERIFICAR` en el teléfono.

20. **Velocidad al 80 % sin jugar (7.ª entrega).** Elegida por el usuario (20 %), medida en Chromium pero no sentida en un
   teléfono. El tirón de 48 pasos por segundo en 60 Hz (1 de cada 5 cuadros repetía) **se arregló en la 8.ª entrega**
   con el suavizado. Lo que cuesta: lo dibujado va hasta 1 paso atrás de la simulación (≤ 21 ms a 80 %; en promedio la
   mitad). Solo se mezcla la POSICIÓN: la pose (cuadro de animación) cambia en el paso, como antes. En pantallas de 90 o
   120 Hz no se midió. A 100 % no hay suavizado (también hay repeticiones en 90/120 Hz, como siempre). `TODO: VERIFICAR`
   en el teléfono; si se siente pegajoso, `gameSpeed.smooth: false`.
21. **Rondas más largas en tiempo real:** al 80 %, los 99 del reloj duran 124 s.
22. **Reto Bluetooth con versiones distintas (actualizado en la 8.ª entrega):** el anfitrión nuevo ya manda 100 % si el
   invitado no anuncia la opción, y un anfitrión viejo no manda velocidad (el invitado nuevo usa 100 %): el ritmo queda
   parejo en todas las combinaciones de versiones. **Desde la 11.ª, con otra versión la sala no arranca** (la simulación es otra). Pero **la simulación de las APK anteriores a la 6.ª entrega es otra** (barra de 3
   cargas): con ellas la pelea se desincroniza; ahora la sala lo avisa (protocolo 3 contra 2). Falso aviso: las APK de la
   6.ª y 7.ª entrega simulan igual que esta pero dicen protocolo 2, así que contra ellas también sale el aviso (y si
   el anfitrión es el nuevo, se juega a 100 %). Probado con dos pestañas del navegador, **no con dos teléfonos**: instalar la misma APK en los dos.
23. **Lo que no se alarga a 80 %:** la música, las voces y el destello negativo del impacto (2-3 cuadros de pantalla).
   Que la voz y el golpe vayan a ritmos distintos puede notarse en súpers largos. `TODO: VERIFICAR` jugando.
24. **Calidad Alta sin medir en un teléfono** (desde la 10.ª entrega ya no es la de fábrica). Dibuja hasta 4 veces más píxeles que Ahorro. Aquí, sin tarjeta gráfica,
   Alta da 17-19 cuadros/s contra 56-60 de Ahorro; en un teléfono, con su GPU, debería ser mucho mejor, pero **no está medido**.
   En un teléfono débil la primera pelea va lenta ≈25 s mientras la red baja (después arranca en lo recordado). Gasta
   más batería que Ahorro. `TODO: VERIFICAR` con `game.html?diag=1` (dice en qué escalón quedó).
25. **La red puede bajar de más:** si una bajada de cuadros de varios segundos termina justo durante la prueba de un
   escalón, se queda en ese escalón aunque el teléfono aguantara el anterior; no sube sola hasta que caduca (7 días) o
   se toca la opción. La luz del escenario se ajustó mirando capturas de este Chromium, no una pantalla de teléfono.

26. **Respuesta de los golpes sin sentir en un teléfono (10.ª entrega).** Medida en Chromium y con el motor, no con el dedo. Lo que falta
   por saber es cuánto añaden la pantalla táctil y la gráfica del teléfono: el Medidor de respuesta da la parte del juego, no la de
   la pantalla. `TODO: VERIFICAR`.
27. **El juego quedó algo más fácil contra la CPU** si juegas parejo, y mucho más en Fácil. La compensación se eligió con IA contra IA.
   `TODO: VERIFICAR` jugando; se ajusta en `data/config.json` → `ai.vsHuman`.
28. **La nitidez cambia a la vista** durante alrededor de medio segundo en las primeras presentaciones, mientras Automática prueba. Si el teléfono no
   aguanta, tras 2 intentos deja de probar (7 días o hasta tocar la opción).
29. **Precarga: hasta 64 MB de memoria de video fijos** por pelea. En un teléfono con poca memoria podría pesar: se baja con
   `render.warmMpx` (0 la apaga). `TODO: VERIFICAR`.
30. **Una «Alta» elegida a mano en la 9.ª entrega pasa una vez a Automática:** no se distingue de la de fábrica. Se vuelve a elegir en Opciones.
31. **Golpes nuevos de Sofi:** qué dibujo es cada golpe, sus daños (12 y 14) y sus tiempos son diseño mío con los valores del resto del reparto.
   Como rival normal es más dura que antes (IA media le gana 28 %, antes 40 %). `TODO: VERIFICAR` jugando.
32. **La 11.ª no se jugó en un teléfono ni la probó una persona.** Medido con el motor y en Chromium con un teléfono simulado.
33. **Atacar suelta la guardia (11.ª).** Quien machaque golpes mientras se cubre deja de estar cubierto. Es la regla de KOF.
34. **Equilibrio con la CPU jugando los dos lados.** Un luchador que la CPU usa mal puede quedar fuerte en manos de una persona, y al
   revés. Cambios grandes de daño por golpe contra la 10.ª: Wasita, Warriza y Cachorro pegan menos; Don Garravas, Mateo y Tobi, más.
35. **Tiempos, daños y nombres de los golpes nuevos son de diseño** (`TODO: VERIFICAR jugando`), y el cometa de Semillas es el de la
   librería recoloreado.
36. **Un toque → de hasta 6 cuadros antes de ↓↘→ saca el gancho.** Es la lectura de KOF; si estorba, `timing.cmdTapFrames`.
37. **Cadenas de 4 toques sin jugar (12.ª).** Que conecten y cuánto quitan está medido con el motor; si se sienten demasiado fáciles o
   largas, `config.chain` (`max`, `damage`, `knockdown`; `enabled: false` = como antes).
38. **39 luchadores tienen algún estado provisional (12.ª),** con cuadros suyos girados o doblados (`_derivado` en su `char.json`). Los más
   notorios: Marta Tere, Chimuelo, El Dengue, El Prisionero y El Patrón. Es una salida temporal: piden dibujos de verdad.
39. **Los nombres de 217 golpes nuevos son descripciones mías** (Corte Sombrío, Patada Voladora, Terremoto y Cuerpo Pesado vienen del paquete del usuario).
40. **Cuadros ampliados:** los encontrados de Regente (×1.12) y El Rabaneli (×1.18) venían más chicos y se ven algo más suaves; en los de
   lanzar tacos, El Gordo Tacos sale más delgado (así está dibujado).

## Correcciones a la auditoría de AI Studio (`docs/AUDIT_INITIAL_AI_STUDIO.md`)
- Dice 12 provisionales: en `data/roster.json` son 13 (`don_garras`, `warriza_wasa`, `wasita`, `el_aedillo`,
  `personaje_complementario`, `joven_kof`, `personaje_maestro`, `peleadora`, `marta_tere`, `chimuelo`, `el_dengue`,
  `el_prisionero`, `el_patron`).
- Dice que a Arcade Equipos le faltan los capítulos 4 y 5: no faltan; `engine/pg_game.js` (`copyBattle`, `storyBeat`)
  resuelve `teams.N` a `solo.N` y los 6 de Solo existen y no son de relleno.

## Nota sobre el plan de La Tapia (AI Studio, sin aprobar)
El plan dice que «Ánima Carmesí» y «Barrida Sísmica» no tienen ventana de cancelación y que hay que declarar
`cancelFrames`. Por lectura de `engine/pg_sim.js` (`inCancelWindow`, líneas 329-344) eso **no es así**: todo
movimiento con `frames` tiene ventana automática (de `startup+1` a `startup+activo+min(14, ⌈recuperación×0.72⌉)`:
cuadros 9-23 en Ánima Carmesí) y un `cancelFrames` explícito solo puede alargarla, nunca acortarla. Esa parte del plan
no cambiaría nada. El resto (ritmo `tempo`/`comboRamp` de La Tapia) es cambio de jugabilidad: espera tu decisión.

14. **Voces TTS de licencia desconocida.** El paquete Audio v2 dice que sus voces son síntesis de voz y no trae los
   términos del sintetizador. Los 80 MP3 de voz traen metadatos XMP: `trainedAlgorithmicMedia`, sistema «Muse»
   (versión 1), editor «Meta». Algunos servicios de IA no permiten usar lo que generan en un juego publicado o piden
   atribución: `TODO: VERIFICAR` los términos de ese servicio antes de publicar. Este repositorio es público.
15. **Tres voces asignadas por el diseño**, no por nombre ni por decisión del usuario: El Limpiador → `el_dengue`, La
   Santa Muerte → `marta_tere`, El de las Vendas → `el_aedillo` (`TODO: VERIFICAR`; cambiarlas es una línea en
   `data/voices.json` → `characters`).
16. **Una sola frase por categoría** en el paquete: en peleas CPU contra CPU la frase de especial se repitió hasta 35
   veces en una pelea (con 2.5 s de separación mínima). Se ajusta en `tools/audio/receta.json` → `espaciado`.
17. **Volúmenes del paquete elegidos midiendo:** voces a 0.8 y golpes a 0.6 para igualar a los genéricos (medido en RMS
   y picos, no escuchado). Los golpes ligeros de esos 8 no tienen voz (el paquete no trae frase para ellos).
18. **Efecto del paquete que no suena en peleas reales:** `proyectil` (sus especiales «de proyectil» no crean
   proyectiles en la simulación). La `victoria` puede seguir sonando al aparecer los resultados y la
   presentación de la VS se oye durante el encuentro previo hasta «Round 1» (máx. 3.7 s).
19. **Los 10 efectos generales cambian a TODO el reparto** (antes solo cambiaban los 8 del paquete): en una pelea CPU
   contra CPU suenan de 26 a 85 sonidos más que antes (saltos, aterrizajes, levantadas, crujidos y la doble campanada;
   `comparacion_efectos.txt`). Si cansan, `data/sonidos_extra.json` → `movimiento.enabled: false`.
20. **Volumen igualado por pico, no por sensación:** se igualó la ventana máxima de 10 ms al sonido reemplazado, pero
   `confirm`, `round` y `counter` duran más que los sintetizados (RMS 7-10 dB mayor con el mismo pico) y pueden
   sentirse más fuertes; el ambiente quedó unos 15 dB bajo la música, criterio propio (`TODO: VERIFICAR` de oído). El
   del ambiente se cambia sin regenerar (`ambiente.gain`); los otros, con `db` en la receta y `build_audio.py` (que pide
   las fuentes CC0 descargadas).
21. **El crujido de hueso reemplaza al «ting» del counter:** el aviso visual «COUNTER» sigue, pero el tono agudo que lo
   anunciaba desaparece. Y el ambiente de patio se puso en los dos escenarios de patio de noche por su imagen
   (`patio_verde` = «Patio del penal», `penal_puente_grande`); `TODO: VERIFICAR` si lo quieres en otros.

## Bloqueado por decisiones o material del usuario
1. **Nombres y canon** (tabla en `docs/AUDIT_INITIAL_AI_STUDIO.md` §4.C): `cartel`, `tatuado`, `luchador_v2`,
   `diego_cancha`, `pocheche`, `pocheche_tijeras`, `gordo`, `personaje_08`, `cadena`, `regente` y los 3 sin nombre
   (`joven_kof`, `personaje_maestro`, `peleadora`). Confirmados solo: Tobi = «El Sobrino» (protagonista) y
   `calavera` = «La Tapia».
2. **Audio pendiente:** los efectos que siguen sintetizados (lista en `assets/audio/LEEME.txt`; p. ej. no hay
   `super.wav`). Confirmar de oído las voces, los géneros provisionales (`data/voices.json`) y los bucles de la música
   (`TODO: VERIFICAR`). **Origen de tu música:** si no es tuya o de uso libre, este repositorio público la redistribuye.
   **Audio v2:** ¿a quién van La Jefa, La Halcona y El Sicario (o a nadie)?; ¿son correctas las 3 asignaciones por
   diseño (riesgo 15)?; ¿qué sintetizador de voz se usó y qué permite? Los 27 efectos del paquete ya se usan (5.ª
   entrega); falta confirmar de oído sus volúmenes y el ambiente (riesgos 19-21).
3. **Historia:** 8 cinemáticas individuales provisionales (`joven_kof`, `personaje_maestro`, `peleadora`, `marta_tere`,
   `chimuelo`, `el_dengue`, `el_prisionero`, `el_patron`). Equipos usa el texto de Solo: `TODO: VERIFICAR` si quieres
   capítulos propios (p. ej. el combate 3 de Equipos lo encabeza `carmesi`, no `calavera`). El reemplazo
   `don_pepe -> cartel` en Equipos sigue pendiente de tu visto bueno (`data/campaigns.json`, `_fixes`).
4. **Cuadros que faltan** (buscados el 2026-12-24 en el Drive, los repositorios y el catálogo público; no están). Hoy usan cuadros suyos
   girados o doblados (`_derivado`), provisionales:
   - Marta Tere, Chimuelo (y su traje), El Dengue, El Prisionero y El Patrón: caminar, correr, recibir golpe (alto, al cuerpo, agachado),
     caer, tirado, levantarse, mareo y rodar.
   - Wasita: agachado y guardia. La mayoría: rodar (31 de 41) y recibir agachado (28 de 41).
   - Sin arte de ataque a distancia: Tobi, Mateo, El Armandito, Don Garravas, El Gordo Chanclas, El Mecánico, Negrito Nito, El Paisa
     Sistem, Peleadora y El Patrón.
   - Los paquetes grandes del Drive (más de 10 MB) no se pudieron abrir desde esta sesión; podrían traer algo.
5. **Aprobar o descartar** el ritmo de La Tapia.
6. **Probar en Android físico** el APK firmado con la llave de prueba.

## Audio que mandó el usuario (2026-12-20)
`sudio.zip` (SHA-256 `22456d46…`) y `audio_escenario_diego_wasirris_2.zip` (`8cca9e58…`). Medido por canal, a su
frecuencia nativa, sin mezclar a mono («>1.0» = muestras por encima de 0 dBFS al decodificar).

| Archivo | Medición | Decisión |
|---|---|---|
| `audio/sfx_block.ogg`, `sfx_head.ogg`, `sfx_derribo_caida.mp3` | limpios (pico −0.7 / −14.3 / −1.4 dBFS, 0 muestras >1.0) | **Usados** (block, head, down); copia en `sources/audio_usuario/` |
| `audio/sfx_light.ogg` | DC 0.057, 84 muestras >1.0, 29 tramos recortados | No usado (DC y recorte) |
| `audio/sfx_heavy.ogg` | casi limpio (4 >1.0), pero ataque lento de 58 ms (sube como un «bum») | No usado: no suena a golpe seco |
| `sfx/*.wav` (6 `combat_*` y `special_dark_impact_01`) y `processed/*.ogg` (7) | técnicamente limpios (sin recorte; ataque de 1-2 ms); en el espectrograma: bandas armónicas parejas, barridos y envolvente que pulsa (rasgos de sonido sintetizado). Los `sfx/*.wav` son en realidad **OGG Vorbis con extensión .wav** | No usados por **preferencia** (golpe grabado de Kenney), no por defecto. Si los prefieres de oído, se cambian: copiarlos a `sources/audio_usuario/` y apuntarlos en `tools/audio/fuentes.json` y `receta.json` |
| `audio/sfx_body_impact.ogg`, `sfx_effort_grunt.ogg`, `sfx_energy.ogg`, `sfx_super.ogg` | leves (26 / 13 / 4 / 0 muestras >1.0) | No usados: fuera de lo pedido (golpes y voces); un solo gruñido no alcanza para un banco de voz |
| `audio/music_menu/fight/boss.ogg` | 60-92 s; 652 / 140 / 59 muestras >1.0; pico verdadero +2.8 / +1.5 / +1.7 dBTP; DC hasta 0.0067; terminan con 3.3-6.5 s por debajo de −30 dB (al repetirse en bucle quedaría un hueco) | **Usadas** (3.ª entrega): pasa-altos 20 Hz, −1 dBTP, pelea y jefe con bucle medido (sin el final), menú completo con su final; copia en `sources/audio_usuario/` |
| `street/entrada_g`, `remate_g`, `super_g` | 6.5-7 s, limpios; son cortinillas musicales | No usados (no son voces ni golpes) |
| `audio/intro_narration_es_mx.wav` | idéntico al que ya trae el juego | Sin cambio |
| gatos, camión, `cancion_fondo`, `princesa_sofia`, `boss_*_v37`, `guadalajara_*`, `ambiente_*` | del otro juego («Se me fue el camión») | No usados |
| Diego/Wasirris: `tema_escenario_callejero.wav` (123 s, 23.6 MB, 0 muestras >1.0), `sfx_diego_*`, `sfx_wasirris_*`, `sfx_parry_wasirris`, `sfx_inicio_round_callejero`, `sfx_ambiente_lluvia_cancha` (pico −26 dBFS) | `sfx_diego_golpe_potente` muy bajo (pico −23.6 dBFS); `sfx_wasirris_*` con 5-19 muestras >1.0 | No integrados. Desde la 4.ª entrega hay sonidos de ataque por personaje (`data/sonidos_ataque.json`), pero con **un solo juego de efectos** para todos los de la lista; darles a Diego y a Wasirris los suyos exige ampliarlo (una carpeta por personaje). Por escenario sigue sin haber nada. Pendiente de tu decisión |
| **Audio v2** (`Audio_v2_parte_1_1.zip` `837b0832…`, `Audio_v2_parte_2_1.zip` `1bf31bb0…`): 11 personajes × 10 frases (voz TTS) y 27 efectos sintetizados | las 80 frases archivadas duran 0.6-3.8 s; las de «daño» y «caída» empiezan con una interjección seguida de una pausa (base del recorte de `dolor`); efectos 3-5 dB más fuertes que los genéricos | **Usados**: 8 personajes y 17 efectos (4.ª entrega) y los otros 10 efectos (5.ª entrega, 2026-12-21; detalle arriba y en `docs/CHANGELOG.md`). Sin usar: La Jefa, La Halcona y El Sicario; no archivados |
