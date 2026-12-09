

## Comparación de rendimiento de la cuadrícula espacial

Se repitió el benchmark de cinco segundos por escena en Chromium 156 con `deviceScaleFactor: 1`, `412×915` y `915×412`. El baseline anterior corresponde al estado guardado antes de integrar la cuadrícula. La versión posterior incluye `SpatialGrid`, el controlador adaptativo y la resolución dinámica ya documentados, por lo que esta comparación mide el resultado del conjunto y no aísla matemáticamente sólo el coste de la cuadrícula.

En vertical, el gameplay pasó de 44,13 FPS a 58,16 FPS. El p95 de frame time pasó de 33,4 ms a 16,8 ms. La superficie del Canvas durante gameplay bajó de 960×720 a 729×547. En horizontal, el gameplay pasó de 58,61 FPS a 60,13 FPS, con p95 estable en 16,8 ms. No hubo errores de página en ninguna ejecución.

El título apenas cambió: 60,07 a 60,18 FPS en vertical y 60,05 a 60,19 FPS en horizontal. Esto es esperable porque el título no tiene enemigos ni colisiones de proyectiles. La mejora se concentra en el tramo activo, donde la cuadrícula evita barrer todos los enemigos para cada proyectil y reemplaza la separación global por consultas de celdas cercanas.

El JSON comparativo está en `reports/puente_benchmark_grid_comparison.json`. Los benchmarks posteriores están en `reports/puente_benchmark_grid_after_vertical/` y `reports/puente_benchmark_grid_after_horizontal/`.
