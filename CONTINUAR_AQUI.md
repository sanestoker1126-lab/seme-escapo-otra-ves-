# CONTINUAR AQUÍ · Legend of Presos — El Escape de Puente Grande

Estado al 2026-12-20. Rama de GitHub: `puente-grande-leyendas-de-presos-26` (solo este juego; no comparte historia con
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
npm run test:todo              # las 13 suites en Node (≈30 s)
node tools/correr_todo.mjs --navegador --guardar qa/runs/AAAA-MM-DD   # + Chromium real, guarda la evidencia
npm run test:navegador         # solo la de Chromium (necesita Playwright; PG_CHROMIUM=/ruta si hace falta)
npm run manifest:check         # integridad contra MANIFEST_SHA256.txt
```
Esperado: todo `OK`; `audit` con 0 problemas y 3 avisos `[REF]` heredados.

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
