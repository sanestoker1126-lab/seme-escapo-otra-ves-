# Estado del proyecto · 2026-12-20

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

## Pruebas (salida real en `qa/runs/2026-12-20/`)
| Suite | Resultado |
|---|---|
| `audit` (41 combates CPU vs CPU ×2, determinismo) | OK · 0 problemas · 3 avisos `[REF]` heredados (solo texto `source`) |
| `vestia`, `golpes_nuevos`, `trajes`, `tempo`, `estilos --rapido` | OK |
| `tobi_combo`, `toker_combo`, `special_flurry`, `sequence_audio`, `max_aura_taunts`, `cache_uncaught`, `impact_vfx` | OK |
| `navegador_humo` (Chromium real, nueva) | OK · 41/41 jugables y 11/11 escenarios cargan, golpe real, táctil emulado |
| Compilación Android (raíz debug+release y `tools/build_android.sh`) | OK tras el arreglo de firma; **sin instalar en teléfono** |
| Android físico, Reto Bluetooth, rendimiento real | **NO EJECUTADO** (no hay teléfono ni ADB) |
| `estilos_test` completo (sin `--rapido`) | no ejecutado en esta entrega |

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

## Bloqueado por decisiones o material del usuario
1. **Nombres y canon** (tabla en `docs/AUDIT_INITIAL_AI_STUDIO.md` §4.C): `cartel`, `tatuado`, `luchador_v2`,
   `diego_cancha`, `pocheche`, `pocheche_tijeras`, `gordo`, `personaje_08`, `cadena`, `regente` y los 3 sin nombre
   (`joven_kof`, `personaje_maestro`, `peleadora`). Confirmados solo: Tobi = «El Sobrino» (protagonista) y
   `calavera` = «La Tapia».
2. **22 WAV de audio** (19 efectos + 3 músicas, lista en `assets/audio/LEEME.txt`). Hoy suena el sintetizador.
3. **Historia:** 8 cinemáticas individuales provisionales (`joven_kof`, `personaje_maestro`, `peleadora`, `marta_tere`,
   `chimuelo`, `el_dengue`, `el_prisionero`, `el_patron`). Equipos usa el texto de Solo: `TODO: VERIFICAR` si quieres
   capítulos propios (p. ej. el combate 3 de Equipos lo encabeza `carmesi`, no `calavera`). El reemplazo
   `don_pepe -> cartel` en Equipos sigue pendiente de tu visto bueno (`data/campaigns.json`, `_fixes`).
4. **Poses faltantes** de los provisionales y trajes oscuros (sin hoja fuente no se inventan).
5. **Aprobar o descartar** el ritmo de La Tapia.
6. **Probar en Android físico** el APK firmado con la llave de prueba.
