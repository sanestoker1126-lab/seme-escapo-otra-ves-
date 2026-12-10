# Migración de Guadalajara Tapatío a TypeScript

## Objetivo

Migrar `js/core/guadalajara_tapatio.js` sin cambiar el comportamiento del juego. La primera etapa tipa las fronteras entre el módulo Tapatío y el sistema principal. El runtime JavaScript puede seguir funcionando mientras se reemplaza la lógica por partes.

## Archivos nuevos

- `guadalajara_tapatio.contracts.ts`: interfaces de mundo, jugador, enemigos, entradas, eventos, estado, resumen y guardado.
- `guadalajara_tapatio.ts`: fachada compatible con la API JavaScript actual.

## Orden recomendado

1. Añadir TypeScript al proceso de build sin cambiar las referencias del HTML.
2. Importar `guadalajara_tapatio.contracts.ts` en una prueba de tipos.
3. Crear un adaptador que entregue `G`, `G.P`, `G.world`, `G.run` y `G.tramo` con los contratos definidos.
4. Sustituir `build()` por una implementación TypeScript y comparar su estado inicial con el módulo JavaScript.
5. Portar partículas y notas: `spawnPetals`, `spawnNotes` y `tick` de efectos.
6. Portar las interacciones en este orden: puestos, mariachis, paradas, huacales y toldos.
7. Portar la progresión Ruta 6: `ROUTE_BEATS`, `routeBeats`, `gdlBeat` y la recompensa por completar los cinco actos.
8. Portar `summary()` y `applyVictory()` al final, cuando los contadores ya estén verificados.
9. Cambiar la importación del sistema principal de la fachada a la implementación TypeScript.
10. Eliminar el módulo JavaScript solo después de probar una partida completa.

## Compatibilidad de eventos

El contrato conserva estos nombres para que `game.js` y `render.js` no tengan que cambiar durante el primer portado:

`gdlBeat`, `gdlStall`, `gdlMariachi`, `gdlStop`, `gdlCrate`, `gdlAwningBounce` y `gdlFiesta`.

Cada payload tiene una interfaz propia. Esto evita los objetos sin forma fija que usa el módulo JavaScript actual.

## Separación importante

`GuadalajaraGamePort` describe únicamente lo que necesita el módulo. No debe importar toda la clase de juego. El mundo, jugador, enemigos y guardado se entregan mediante interfaces pequeñas. Así el módulo se puede probar con dobles de prueba sin arrancar Canvas ni el DOM.

## Pruebas mínimas de aceptación

- `build()` crea 17 puestos, 17 mariachis, 17 paradas, 17 huacales y 17 toldos cuando el mundo tiene 17 escenas válidas.
- `step()` no modifica estados cuando `room` está activo.
- Una parada solo cuenta una vez.
- La barra de Fiesta Tapatía activa `gdlFiesta` exactamente al llegar a 100.
- Entrar en los tramos 0, 4, 8, 12 y 16 emite cada acto una sola vez.
- `summary()` devuelve rango, porcentaje, actos y recompensa sin depender del DOM.
- `applyVictory()` actualiza el récord sin perder campos de guardado desconocidos.

## Pruebas de contratos

El archivo `tests/guadalajara_tapatio.contracts.test.ts` contiene un runner mínimo sin dependencias externas. Sus fixtures comprueban que las interfaces aceptan las entidades principales del nivel: actos de Ruta 6, puestos, mariachis, paradas, huacales, toldos, líneas de luces, pétalos, enemigos y entradas.

También valida la fachada compatible con JavaScript. Las pruebas cubren el estado inicial, el filtrado de eventos públicos, la adaptación de `build()`, el evento `gdlStop` al derrotar un enemigo y la suma de la recompensa de `applyVictory()`.

Para comprobar tipos sin emitir archivos:

```bash
tsc --noEmit --strict --target ES2022 --module ES2022 \
  typescript/guadalajara_tapatio.contracts.ts \
  typescript/guadalajara_tapatio.ts \
  typescript/tests/guadalajara_tapatio.contracts.test.ts
```

Para compilar y ejecutar el runner con Node.js:

```bash
rm -rf /tmp/gdl-ts-tests && mkdir -p /tmp/gdl-ts-tests
tsc --strict --target ES2022 --module commonjs --outDir /tmp/gdl-ts-tests \
  typescript/guadalajara_tapatio.contracts.ts \
  typescript/guadalajara_tapatio.ts \
  typescript/tests/guadalajara_tapatio.contracts.test.ts
node /tmp/gdl-ts-tests/tests/guadalajara_tapatio.contracts.test.js
```

## Build del proyecto web y PWA

El proyecto usa Vite para empaquetar las tres entradas HTML (`index.html`, `Se_Me_Fue_El_Camion.html` y `puente_grande_sobrevive.html`). El runtime JavaScript sigue usando scripts clásicos durante la migración, por lo que el paso posterior `scripts/copy-runtime-assets.mjs` conserva `js/`, `assets/`, `css/`, `sw.js` y los iconos dentro de `dist/`.

```bash
npm install
npm run build
npm test
```

`npm run build` ejecuta primero `tsc --noEmit` en modo estricto. Después genera el paquete Vite y copia los recursos que todavía se cargan dinámicamente. `npm test` compila y ejecuta el runner de contratos en un subdirectorio CommonJS temporal.
