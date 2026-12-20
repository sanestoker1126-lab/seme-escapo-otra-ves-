# CHANGELOG — Legend of Presos · El Escape de Puente Grande

Formato: lo más reciente arriba. Solo se anota lo comprobado con archivos o pruebas; lo no verificado lleva `TODO: VERIFICAR`.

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
